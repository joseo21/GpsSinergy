import { avisarCierreAOtrasPestanas, borrarDatosDeSesion, irAlIngreso, salida } from "../../services/auth/cierreDeSesion.js"
import { cargarPreferencias, leerPreferencia } from "../../services/preferences/apiPreferencesAdapter.js"
import { PREFERENCIA_ULTIMA_EMPRESA, ultimaEmpresaElegida } from "../empresa/empresaElegida.js"
import { empresaAlEntrar, rutaDeEntrada } from "../../utils/empresa/empresaAlEntrar.js"
import { computed, ref } from "vue"
import { empresaActiva } from "../../services/reports/empresaActiva.js"
import { marcarCatalogosDe } from "../../services/reports/empresasACargar.js"

import { createApiAuthAdapter } from "../../services/auth/apiAuthAdapter.js"
import { recargarAcceso } from "../../services/access/apiAccessAdapter.js"
import { recargarEtiquetas } from "../../services/activos/apiAssetTagsAdapter.js"
import { recargarGeocercas } from "../../services/activos/apiGeofencesAdapter.js"
import { recargarReportes } from "../../services/reports/apiReportsAdapter.js"
import { recargarUsuarios } from "../../services/users/apiUsersAdapter.js"

/**
 * Sesion contra la API.
 *
 * Mantiene los 12 exports del composable original para que los once
 * archivos que lo consumen no cambien. Diferencias de fondo:
 *
 *   - El usuario y sus permisos vienen del servidor, no de la lista mock.
 *   - login() ahora es asincrono. Sigue devolviendo { ok, message }.
 *   - La sesion no se guarda en sessionStorage: vive en cookies httpOnly
 *     que el navegador no puede leer.
 *   - La auditoria de login la registra el servidor. Un registro que el
 *     propio usuario puede editar no es auditoria.
 *
 * IMPERSONACION: deshabilitada. La version mock cambiaba de usuario
 * localmente, algo que con permisos reales seria una escalada de
 * privilegios trivial. Necesita un endpoint del servidor que emita un
 * token de suplantacion con su propio registro de auditoria; hasta
 * entonces las funciones existen pero no hacen nada.
 */

const {
  usuario,
  cuentaSuspendida,
  login: loginApi,
  logout: logoutApi,
  restaurar,
} = createApiAuthAdapter()

const restaurando = ref(true)

/**
 * El guard del router corre antes de que sepamos si hay sesion. Sin
 * esperar esta promesa, una recarga de pagina mandaria al login a
 * cualquiera que tenga cookie valida.
 */
export const sesionLista = restaurar()
  .then(async () => {
    // Al recargar la pagina, restaurar() repone la sesion pero NO trae
    // empresas/activos/catalogo: eso solo ocurria dentro de login(). Sin
    // este llamado, un F5 con sesion valida deja al usuario en
    // "Invitado" pese a que /api/auth/me responde bien.
    // No confiar en el valor retornado: el camino de refresh() asigna
    // usuario.value pero puede resolver a undefined. Lo que importa es
    // si quedo sesion, no que devolvio la promesa.
    // Las etiquetas pueden ir en paralelo: se piden por empresa y esa
    // lista sale de los accesos del usuario, que restaurar() ya dejo
    // puestos, no del catalogo que trae recargarAcceso().
    //
    // LA PANTALLA ESPERA SOLO LO QUE DECIDE LOS PERMISOS (23-11-2026): el
    // guardia del router espera esta promesa, y esperaba TAMBIEN usuarios,
    // etiquetas, geocercas e informes --unos 25 pedidos--, asi que Flota no
    // empezaba a dibujarse hasta que llegaban todos (medido desde la oficina:
    // 2,3 s solo en eso). Ahora se espera el acceso (catalogo y empresas) y
    // lo demas se pide detras. Los catalogos son de la empresa de la
    // direccion: si la pagina no es de una empresa («/», el ingreso), los
    // pide App.vue al llegar a una, y no se piden los de todas.
    if (usuario.value) {
      // Y LAS PREFERENCIAS (17-12-2026): de ahí sale la última empresa, que
      // decide adónde lleva el router.
      await Promise.all([recargarAcceso(), cargarPreferencias()])
      // Solo si la empresa de la direccion es de sus accesos: si no, el router
      // la redirige con su aviso y los catalogos se piden al llegar.
      const propia = (usuario.value?.accesses || []).some((a) => String(a?.companyId) === empresaActiva())
      const enUnaEmpresa = Boolean(empresaActiva()) && propia
      if (enUnaEmpresa) marcarCatalogosDe(empresaActiva())
      Promise.all([
        recargarUsuarios(),
        ...(enUnaEmpresa ? [recargarEtiquetas(), recargarGeocercas(), recargarReportes()] : []),
      ]).catch(() => {})
    }
  })
  .finally(() => {
    restaurando.value = false
  })

const authenticatedUser = computed(() => usuario.value)
const currentUser = computed(() => usuario.value)
const impersonatedUser = computed(() => null)

const currentAccesses = computed(() => usuario.value?.accesses || [])

const isPlatformAdmin = computed(() => Boolean(usuario.value?.isPlatformAdmin))
const authenticatedUserIsPlatformAdmin = isPlatformAdmin
const isImpersonating = computed(() => false)

const isAuthenticated = computed(() => Boolean(usuario.value))

const currentRole = computed(() => {
  if (isPlatformAdmin.value) {
    return { id: "platform-admin", name: "Administrador de plataforma" }
  }
  const acceso = currentAccesses.value[0]
  if (!acceso) return null
  return { id: String(acceso.role ?? acceso.roleId ?? ""), name: acceso.roleName || "" }
})

/*
 * AL ENTRAR SE ABRE LA ÚLTIMA EMPRESA (17-12-2026): la de sus preferencias en
 * el servidor si todavía tiene acceso; si no, la primera con Flota
 * (`utils/empresa/empresaAlEntrar.js`).
 */
const entrada = computed(() => empresaAlEntrar({
  ultima: leerPreferencia(PREFERENCIA_ULTIMA_EMPRESA, "") || ultimaEmpresaElegida.value,
  accesos: currentAccesses.value,
  suspendidas: usuario.value?.empresasSuspendidas || [],
}))

const defaultAuthenticatedRoute = computed(() => rutaDeEntrada(entrada.value.companyId))

/** El aviso del ingreso («tu última empresa está suspendida»), una vez. */
export const avisoAlEntrar = ref("")

const login = async ({ identifier, password } = {}) => {
  try {
    // Otra cuenta, otros catalogos: se vuelven a pedir al llegar a la empresa.
    marcarCatalogosDe("")
    await loginApi(identifier, password)
    // Al entrar cambia el universo de datos visible: hay que recargarlo.
    // Las etiquetas, las geocercas y los informes NO: son por empresa, y la
    // empresa la dice la direccion a la que se va despues del ingreso. Los
    // pide App.vue al llegar ahi (23-11-2026); pedirlos aca seria pedirlos
    // de todas las empresas y despues otra vez de una.
    await Promise.all([recargarAcceso(), recargarUsuarios(), cargarPreferencias()])
    avisoAlEntrar.value = entrada.value.aviso
    return { ok: true }
  } catch (error) {
    return { ok: false, message: error.message || "Usuario o contraseña incorrectos." }
  }
}

const logout = async () => {
  salida.enCurso = true
  marcarCatalogosDe("")
  try {
    await logoutApi()
  } catch {
    // Sin red igual se sale: lo del navegador se borra y la sesión vence sola.
  }
  borrarDatosDeSesion()
  avisarCierreAOtrasPestanas()
  irAlIngreso()
}

// Impersonacion: pendiente de endpoint en el servidor.
const canImpersonateUser = () => false
const startImpersonation = () => ({ ok: false, message: "No disponible" })
const stopImpersonation = () => ({ returnPath: null })

export function useAuthSession() {
  return {
    authenticatedUser,
    currentUser,
    currentAccesses,
    currentRole,
    isAuthenticated,
    isPlatformAdmin,
    isImpersonating,
    defaultAuthenticatedRoute,
    login,
    logout,
    canImpersonateUser,
    startImpersonation,
    stopImpersonation,
    // Extras que el original no tenia
    restaurando,
    sesionLista,
    cuentaSuspendida,
    impersonatedUser,
    authenticatedUserIsPlatformAdmin,
  }
}

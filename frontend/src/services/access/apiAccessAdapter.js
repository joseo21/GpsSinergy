import { ref, shallowRef } from "vue"

import { pedirAutenticado } from "../auth/apiAuthAdapter.js"

/**
 * Adaptador de acceso contra la API.
 *
 * Reemplaza a createMockAccessAdapter manteniendo el contrato: cuatro
 * refs reactivos que useAccessControl consume.
 *
 *   companies       -> /api/companies
 *   applications    -> /api/catalog
 *   assets          -> /api/assets
 *   moduleFunctions -> /api/catalog
 *
 * Un detalle importante: /api/assets ya viene filtrado por los permisos
 * del usuario, resuelto en SQL con activos_autorizados(). El filtro de
 * visibleAssets en el frontend pasa a ser cosmetico sobre un conjunto ya
 * autorizado. La seguridad esta en el servidor; el frontend solo decide
 * que muestra.
 *
 * Los refs son compartidos a nivel de modulo, igual que en el mock: si
 * cada llamada creara los suyos, cada componente pediria la lista de
 * nuevo y verian datos distintos entre si.
 */

const companies = ref([])
const applications = ref([])
const assets = shallowRef([])
const moduleFunctions = ref([])
const modules = ref([])
const roles = ref([])

const cargando = ref(false)
const error = ref(null)

/**
 * Va por pedirAutenticado en vez de fetch directo: comparte el reintento
 * unico tras refrescar del adaptador de auth. El access token dura 15
 * minutos, asi que sin esto cualquier recarga pasado ese rato vaciaba el
 * catalogo con un 401 en lugar de renovar la sesion.
 */
const pedir = (ruta) => pedirAutenticado(ruta)

/**
 * Los tres endpoints se piden en paralelo y se resuelven por separado.
 *
 * Con Promise.all, un solo endpoint caido dejaba vacios los tres refs y
 * la app entera se quedaba sin empresas aunque /api/companies hubiera
 * respondido bien. Con allSettled cada respuesta buena se aplica y las
 * que fallan dejan el valor anterior en pie: un fallo transitorio no
 * borra lo que ya estaba en pantalla.
 */
export const recargarAcceso = async () => {
  cargando.value = true
  error.value = null

  const [catalogo, listaEmpresas, listaActivos] = await Promise.allSettled([
    pedir("/api/catalog"),
    pedir("/api/companies"),
    pedir("/api/assets"),
  ])

  const fallos = []

  if (catalogo.status === "fulfilled") {
    const datos = catalogo.value || {}
    modules.value = datos.modules || []
    moduleFunctions.value = datos.moduleFunctions || []
    applications.value = datos.applications || []
    roles.value = datos.roles || []
  } else {
    fallos.push(`/api/catalog: ${catalogo.reason?.message || catalogo.reason}`)
  }

  if (listaEmpresas.status === "fulfilled") {
    companies.value = listaEmpresas.value || []
  } else {
    fallos.push(`/api/companies: ${listaEmpresas.reason?.message || listaEmpresas.reason}`)
  }

  if (listaActivos.status === "fulfilled") {
    assets.value = listaActivos.value || []
  } else {
    fallos.push(`/api/assets: ${listaActivos.reason?.message || listaActivos.reason}`)
  }

  if (fallos.length) {
    error.value = fallos.join(" | ")
    console.error("[acceso] no se pudo cargar:", error.value)
  }

  cargando.value = false

  return { companies, applications, assets, moduleFunctions }
}

export const createApiAccessAdapter = () => {
  // La carga NUNCA se dispara sola al instanciar el adaptador: el router
  // (via useAccessControl) lo hace en cuanto arranca la app, antes de
  // que exista sesion. La carga real la ordena useAuthSession: una vez
  // via sesionLista (recarga de pagina) y una vez tras login() exitoso.
  return {
    companies,
    applications,
    assets,
    moduleFunctions,
    modules,
    roles,
    cargando,
    error,
    recargar: recargarAcceso,
  }
}

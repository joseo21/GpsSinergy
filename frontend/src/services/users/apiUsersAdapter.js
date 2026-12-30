import { avisarPedido } from "../../utils/red/pedidoCortado.js"
import { computed, ref } from "vue"

import { pedirAutenticado, usuarioActual } from "../auth/apiAuthAdapter.js"
import { createApiAccessAdapter } from "../access/apiAccessAdapter.js"
import { alcanceDesdeScopeType, normalizarAccesos } from "../access/accessScopeMapping.js"
import { idDesnudo } from "../../utils/ids.js"

/**
 * Adaptador de usuarios contra la API.
 *
 * Reemplaza a createMockUsersAdapter manteniendo los catorce nombres que
 * useUserAccessManagement y AppHeader desestructuran.
 *
 *   users    -> /api/users
 *   accesses -> los accesos que vienen dentro de cada usuario, aplanados
 *
 * El catalogo (companies, applications, modules, moduleFunctions, roles,
 * assets) se toma del adaptador de acceso en vez de volver a pedirlo: son
 * los mismos refs de modulo, ya cargados por recargarAcceso(), y pedirlos
 * dos veces solo daria dos copias que se desincronizan.
 *
 * LIMITES CONOCIDOS, a la espera de endpoints:
 *   - createAccess y deleteAccess no existen en la API. Un acceso se crea
 *     hoy junto con el usuario (POST /api/users) y se edita con PATCH
 *     /api/users/{id}. Ambas funciones avisan en vez de fingir que
 *     guardaron.
 *   - El editor de permisos genera ids de usuario y de acceso en el
 *     cliente; el servidor asigna los suyos. Por eso despues de crear o
 *     editar se recarga la lista: lo que vale es lo que devolvio la API.
 *
 * La carga NO se dispara al instanciar el adaptador: eso ocurriria antes
 * de que exista sesion y el 401 resultante haria que pedirAutenticado
 * intentara un refresco que, al fallar, deja la sesion en null justo
 * mientras restaurar() la esta reponiendo. La ordena useAuthSession.
 */

const { companies, applications, modules, moduleFunctions, roles, assets } =
  createApiAccessAdapter()

const users = ref([])

/**
 * Ref y no computed a proposito: useUserAccessManagement reescribe
 * accesses.value al montarse para normalizar cada acceso contra el
 * catalogo, y a un computed no se le puede asignar.
 */
const accesses = ref([])

const cargando = ref(false)
const error = ref(null)

/**
 * Catalogo de acciones para la matriz de permisos. Sale de las acciones
 * declaradas en module_functions, que son las unicas que la API sabe
 * evaluar: inventar una aca solo pinta una casilla que el servidor
 * siempre va a rechazar.
 */
const ETIQUETAS_DE_ACCION = {
  view: "Ver",
  create: "Crear",
  edit: "Editar",
  delete: "Eliminar",
  execute: "Ejecutar",
  export: "Exportar",
}

const ORDEN_DE_ACCION = ["view", "create", "edit", "delete", "execute", "export"]

const permissions = computed(() => {
  const vistas = new Set()

  moduleFunctions.value.forEach((funcion) => {
    ;(funcion.actions || []).forEach((accion) => vistas.add(accion))
  })

  const encontradas = Array.from(vistas)
  const ordenadas = [
    ...ORDEN_DE_ACCION.filter((accion) => vistas.has(accion)),
    ...encontradas.filter((accion) => !ORDEN_DE_ACCION.includes(accion)),
  ]

  return ordenadas.map((accion) => ({
    id: accion,
    name: ETIQUETAS_DE_ACCION[accion] || accion,
  }))
})

/** Alcances en el vocabulario que entiende useAccessControl. */
const scopes = ref([
  { id: "all-assets", name: "Todos los activos", description: "Acceso a toda la flota." },
  {
    id: "selected-assets",
    name: "Activos especificos",
    description: "Acceso a activos seleccionados.",
  },
  {
    id: "asset-tags",
    name: "Etiquetas de activos",
    description: "Acceso a activos que compartan etiquetas operativas.",
  },
])

/** "jose olate" -> { nombre: "jose", apellido: "olate" } */
const partirNombre = (nombreCompleto) => {
  const partes = String(nombreCompleto || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)

  return {
    nombre: partes[0] || "",
    apellido: partes.slice(1).join(" ") || null,
  }
}

const tenantDesdeCompanyId = (companyId) => {
  const digitos = String(companyId || "").replace(/\D/g, "")

  return digitos ? Number(digitos) : null
}

const aplicar = (lista) => {
  users.value = lista
  accesses.value = lista.flatMap((usuario) => normalizarAccesos(usuario.accesses))
}

/*
 * SOLO QUIEN PUEDE VER USUARIOS LOS PIDE (30-12-2026, pendiente
 * informes-403): la plataforma, o un acceso activo con `users-view`. Antes la
 * sesion los pedia para todos y un Visualizador recibia 403 cuatro veces al
 * abrir Informes. Sin el permiso la lista queda vacia, igual que con el 403.
 */
export const puedeVerUsuarios = (u = usuarioActual()) => {
  if (!u) return false
  if (u.isPlatformAdmin) return true
  return (u.accesses || []).some((a) =>
    String(a?.status || "active") === "active" &&
    (a.functions || []).some((f) => f?.functionId === "users-view" && f.enabled && f.permissions?.view))
}

export const recargarUsuarios = async () => {
  if (!puedeVerUsuarios()) {
    aplicar([])
    return
  }
  cargando.value = true
  error.value = null
  try {
    aplicar((await pedirAutenticado("/api/users")) || [])
  } catch (e) {
    // Un 403 aca es lo esperado para quien no tiene users-view: la lista
    // queda vacia y la UI de usuarios no se dibuja. No es una falla.
    error.value = e.message
    avisarPedido("[usuarios] lista no disponible:", e, "warn")
  } finally {
    cargando.value = false
  }
  return users.value
}

export const createApiUsersAdapter = () => {
  /*
   * CREAR Y EDITAR DEVUELVEN LA PROMESA Y TIRAN SI FALLA (11-11-2026).
   * Antes se tragaban el error en la consola y el editor ya se habia
   * cerrado, asi que un 409 por correo repetido o un 400 por una clave
   * corta no se enteraba nadie. Ahora el editor espera, y si falla se
   * queda abierto con el motivo.
   *
   * Y el alta MANDA LA EMPRESA Y EL ROL elegidos: sin `tenantId` la API
   * usa la empresa de QUIEN crea, y sin `roleId`, Visualizador.
   */
  const createUser = async (usuario = {}) => {
    const { nombre, apellido } = partirNombre(usuario.name)

    try {
      await pedirAutenticado("/api/users", {
        method: "POST",
        body: JSON.stringify({
          email: String(usuario.email || "").trim(),
          nombre,
          apellido,
          telefono: String(usuario.telefono || "").trim() || null,
          password: usuario.password,
          tenantId: tenantDesdeCompanyId(usuario.companyId),
          roleId: usuario.roleId ? Number(usuario.roleId) : null,
          alcance: "todos",
          assetTagIds: [],
          assetIds: [],
        }),
      })
    } catch (e) {
      error.value = e.message
      throw e
    }

    return recargarUsuarios()
  }

  /*
   * `roleId` y `alcance` VIAJAN SIEMPRE JUNTOS: la API, al recibir uno,
   * reescribe las etiquetas y los equipos del alcance con lo que llegue
   * --vacio si no llega nada--, asi que cambiar solo el rol de alguien
   * acotado por etiquetas le borraba las etiquetas.
   */
  const updateUser = async (id, cambios = {}) => {
    const cuerpo = {}

    if (cambios.name !== undefined) Object.assign(cuerpo, partirNombre(cambios.name))
    if (cambios.email !== undefined) cuerpo.email = cambios.email
    if (cambios.telefono !== undefined) cuerpo.telefono = cambios.telefono
    if (cambios.status !== undefined) cuerpo.status = cambios.status
    if (cambios.password) cuerpo.password = cambios.password
    if (cambios.roleId !== undefined || cambios.scope !== undefined) {
      cuerpo.roleId = cambios.roleId !== undefined ? Number(cambios.roleId) : null
      cuerpo.alcance = alcanceDesdeScopeType(cambios.scope?.type)
      cuerpo.assetTagIds = (cambios.scope?.assetTagIds || []).map(String)
      cuerpo.assetIds = (cambios.scope?.assetIds || []).map(idDesnudo)
    }

    try {
      await pedirAutenticado(`/api/users/${id}`, {
        method: "PATCH",
        body: JSON.stringify(cuerpo),
      })
    } catch (e) {
      error.value = e.message
      throw e
    }

    return recargarUsuarios()
  }

  /*
   * LOS ACCESOS A CADA EMPRESA (multiempresa, 23-12-2026): agregar, cambiar y
   * quitar van a sus endpoints y DEVUELVEN LA PROMESA, asi la pantalla espera
   * y muestra el motivo si la API rechaza (el ultimo acceso, una empresa
   * ajena, un rol que no es de esa empresa). Hasta esa fecha no tenian
   * endpoint y se mostraban deshabilitados.
   */
  const conRecarga = async (pedido) => {
    try {
      await pedido()
    } catch (e) {
      error.value = e.message
      throw e
    }
    return recargarUsuarios()
  }

  const createAccess = (userId, companyId, roleId = null) =>
    conRecarga(() =>
      pedirAutenticado(`/api/users/${userId}/accesos`, {
        method: "POST",
        body: JSON.stringify({ companyId, roleId: roleId ? Number(roleId) : null }),
      }),
    )

  // `roleId` y `alcance` van juntos, igual que en el PATCH del usuario.
  const updateAccess = (userId, companyId, cambios = {}) =>
    conRecarga(() =>
      pedirAutenticado(`/api/users/${userId}/accesos/${companyId}`, {
        method: "PATCH",
        body: JSON.stringify({
          roleId: cambios.roleId !== undefined ? Number(cambios.roleId) : null,
          alcance: alcanceDesdeScopeType(cambios.scope?.type),
          assetTagIds: (cambios.scope?.assetTagIds || []).map(String),
          assetIds: (cambios.scope?.assetIds || []).map(idDesnudo),
        }),
      }),
    )

  const deleteAccess = (userId, companyId) =>
    conRecarga(() => pedirAutenticado(`/api/users/${userId}/accesos/${companyId}`, { method: "DELETE" }))

  /** Lo que implica quitarlo, para decirlo antes de confirmar. */
  const accessConsequences = (userId, companyId) =>
    pedirAutenticado(`/api/users/${userId}/accesos/${companyId}/consecuencias`)

  /**
   * Guarda la matriz de permisos de un usuario.
   *
   * Se manda lo que la matriz MUESTRA, no un delta armado en el cliente:
   * el servidor lo compara contra el rol y guarda solo la diferencia. Asi
   * un cambio de rol posterior le llega al usuario en todo lo que no se
   * le ajusto a mano, y el frontend no tiene que llevar la cuenta de que
   * vino del rol y que de un ajuste.
   */
  const saveUserPermissions = (userId, acceso = {}) => {
    const id = String(userId ?? "").trim()

    if (!id) return Promise.resolve(null)

    return pedirAutenticado(`/api/users/${id}/permissions`, {
      method: "PUT",
      body: JSON.stringify({
        companyId: acceso.companyId || null,
        modules: (acceso.modules || []).map((modulo) => ({
          moduleId: modulo.moduleId,
          enabled: modulo.enabled !== false,
        })),
        functions: (acceso.functions || [])
          .filter((funcion) => funcion.enabled !== false)
          .map((funcion) => ({
            functionId: funcion.functionId,
            permissions: funcion.permissions || {},
          })),
        // Cuales geocercas, cuales plantillas: "todos" no viaja acotado,
        // el servidor borra la fila y vuelve al valor por defecto.
        objectScopes: acceso.objectScopes || {},
      }),
    })
      .then(recargarUsuarios)
      .catch((e) => {
        error.value = e.message
        avisarPedido("[usuarios] no se pudieron guardar los permisos:", e)
        throw e
      })
  }

  return {
    users,
    accesses,
    companies,
    applications,
    modules,
    moduleFunctions,
    permissions,
    scopes,
    roles,
    assets,
    cargando,
    error,
    recargar: recargarUsuarios,
    createUser,
    updateUser,
    createAccess,
    updateAccess,
    deleteAccess,
    accessConsequences,
    saveUserPermissions,
  }
}

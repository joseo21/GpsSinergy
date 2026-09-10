import { computed, ref } from "vue"

import { pedirAutenticado } from "../auth/apiAuthAdapter.js"
import { createApiAccessAdapter } from "../access/apiAccessAdapter.js"
import { alcanceDesdeScopeType, normalizarAccesos } from "../access/accessScopeMapping.js"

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

export const recargarUsuarios = async () => {
  cargando.value = true
  error.value = null
  try {
    aplicar((await pedirAutenticado("/api/users")) || [])
  } catch (e) {
    // Un 403 aca es lo esperado para quien no tiene users-view: la lista
    // queda vacia y la UI de usuarios no se dibuja. No es una falla.
    error.value = e.message
    console.warn("[usuarios] lista no disponible:", e.message)
  } finally {
    cargando.value = false
  }
  return users.value
}

export const createApiUsersAdapter = () => {
  /**
   * El editor llama a esta funcion de forma sincrona y no espera el
   * resultado, asi que la promesa se resuelve sola y recarga la lista
   * cuando la API confirma. El id que trae el borrador se descarta: lo
   * asigna el servidor.
   */
  const createUser = (usuario = {}) => {
    const { nombre, apellido } = partirNombre(usuario.name)

    return pedirAutenticado("/api/users", {
      method: "POST",
      body: JSON.stringify({
        email: String(usuario.email || usuario.username || "").trim(),
        nombre,
        apellido,
        telefono: usuario.telefono || null,
        password: usuario.password,
        tenantId: tenantDesdeCompanyId(usuario.companyId),
        roleId: usuario.roleId ?? null,
        alcance: alcanceDesdeScopeType(usuario.scope?.type),
        assetTagIds: usuario.scope?.assetTagIds || [],
        assetIds: usuario.scope?.assetIds || [],
      }),
    })
      .then(recargarUsuarios)
      .catch((e) => {
        error.value = e.message
        console.error("[usuarios] no se pudo crear:", e)
      })
  }

  const updateUser = (id, cambios = {}) => {
    const cuerpo = {}

    if (cambios.name !== undefined) Object.assign(cuerpo, partirNombre(cambios.name))
    if (cambios.email !== undefined) cuerpo.email = cambios.email
    if (cambios.telefono !== undefined) cuerpo.telefono = cambios.telefono
    if (cambios.status !== undefined) cuerpo.status = cambios.status
    if (cambios.password) cuerpo.password = cambios.password
    if (cambios.roleId !== undefined) cuerpo.roleId = cambios.roleId
    if (cambios.scope?.type !== undefined) {
      cuerpo.alcance = alcanceDesdeScopeType(cambios.scope.type)
      cuerpo.assetTagIds = cambios.scope.assetTagIds || []
      cuerpo.assetIds = cambios.scope.assetIds || []
    }

    return pedirAutenticado(`/api/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify(cuerpo),
    })
      .then(recargarUsuarios)
      .catch((e) => {
        error.value = e.message
        console.error("[usuarios] no se pudo actualizar:", e)
      })
  }

  // Sin endpoint en la API. Avisar es preferible a un no-op silencioso:
  // el editor cambiaria en pantalla y se perderia en la siguiente carga.
  const sinEndpoint = (operacion) => {
    const mensaje = `[usuarios] ${operacion} no esta implementado en la API todavia`
    error.value = mensaje
    console.error(mensaje)
    return Promise.reject(new Error(mensaje))
  }

  const createAccess = () => sinEndpoint("crear un acceso suelto")
  const deleteAccess = () => sinEndpoint("eliminar un acceso")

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
        console.error("[usuarios] no se pudieron guardar los permisos:", e)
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
    deleteAccess,
    saveUserPermissions,
  }
}

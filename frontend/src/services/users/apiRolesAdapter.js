import { avisarPedido } from "../../utils/red/pedidoCortado.js"
import { computed, ref } from "vue"

import { pedirAutenticado } from "../auth/apiAuthAdapter.js"

/**
 * Roles contra /api/roles.
 *
 * Un rol es un conjunto de permisos con nombre: funcion + accion, no solo
 * funcion. `functions` viene en el mismo formato que la matriz del
 * editor de usuarios, para que la misma grilla sirva para las dos cosas
 * -- ver que da un rol y ver que tiene un usuario -- sin traducir nada en
 * el medio.
 *
 * Los de fabrica (`system`) son de solo lectura. Para variarlos esta
 * `duplicateRole`, que crea uno propio de la empresa con esos permisos ya
 * cargados: asi nadie deja Administrador sin permisos y se cierra la
 * puerta a si mismo.
 *
 * El ref es de modulo, como los demas adaptadores: si cada llamada creara
 * el suyo, dos componentes verian listas distintas.
 */

const roles = ref([])
const cargando = ref(false)
const error = ref(null)

let cargaInicial = null

const normalizarRol = (rol = {}) => {
  return {
    id: String(rol.id ?? ""),
    name: String(rol.name ?? "").trim(),
    description: String(rol.description ?? "").trim(),
    system: rol.system === true,
    companyId: rol.companyId || null,
    functions: Array.isArray(rol.functions) ? rol.functions : [],
  }
}

export const recargarRoles = async () => {
  cargando.value = true
  error.value = null

  try {
    roles.value = ((await pedirAutenticado("/api/roles")) || []).map(normalizarRol)
  } catch (e) {
    error.value = e.message
    avisarPedido("[roles] no se pudieron cargar:", e)
  } finally {
    cargando.value = false
  }

  return roles.value
}

export const asegurarRoles = () => {
  if (!cargaInicial) cargaInicial = recargarRoles()

  return cargaInicial
}

export const createApiRolesAdapter = () => {
  const rolesPorId = computed(() => {
    return new Map(roles.value.map((rol) => [String(rol.id), rol]))
  })

  const getRole = (roleId) => rolesPorId.value.get(String(roleId)) || null

  const createRole = async ({ name, description, companyId, functions } = {}) => {
    const creado = await pedirAutenticado("/api/roles", {
      method: "POST",
      body: JSON.stringify({
        name,
        description: description || null,
        companyId: companyId || null,
        functions: functions || [],
      }),
    })

    await recargarRoles()

    return creado ? normalizarRol(creado) : null
  }

  const updateRole = async (roleId, cambios = {}) => {
    const actualizado = await pedirAutenticado(`/api/roles/${roleId}`, {
      method: "PATCH",
      body: JSON.stringify(cambios),
    })

    await recargarRoles()

    return actualizado ? normalizarRol(actualizado) : null
  }

  const deleteRole = async (roleId) => {
    await pedirAutenticado(`/api/roles/${roleId}`, {
      method: "DELETE",
    })

    await recargarRoles()
  }

  /**
   * Copia un rol con otro nombre. Es el camino para variar uno de
   * fabrica, que no se edita.
   */
  const duplicateRole = (roleId, { name, companyId } = {}) => {
    const origen = getRole(roleId)

    if (!origen) {
      return Promise.reject(new Error("El rol que se quiere duplicar no existe"))
    }

    return createRole({
      name: name || `${origen.name} (copia)`,
      description: origen.description,
      companyId,
      functions: origen.functions,
    })
  }

  return {
    roles,
    cargando,
    error,
    getRole,
    recargar: recargarRoles,
    createRole,
    updateRole,
    deleteRole,
    duplicateRole,
  }
}

import { normalizeAccess } from "./userAccessStateUtils.js"

/**
 * Un rol y un acceso son la misma matriz.
 *
 * Los dos responden "que funciones, con que acciones". El acceso ademas
 * dice de que usuario y con que alcance, pero la grilla de permisos no
 * mira nada de eso. Convirtiendo el rol a la forma del acceso, la misma
 * `UserModulePermissionGrid` sirve para las dos pantallas: se ve igual
 * editar un rol que editar los permisos de una persona, que es
 * justamente lo que uno espera.
 *
 * `normalizeAccess` rellena las funciones que el rol no menciona y saca
 * las acciones de cada funcion del catalogo, asi que la conversion es
 * darle la lista y dejarlo trabajar.
 */

export const roleToAccessMatrix = ({ role, modules = [], moduleFunctions = [] }) => {
  return normalizeAccess({
    access: {
      id: `role-${role?.id ?? "nuevo"}`,
      functions: (role?.functions || []).map((funcion) => ({
        functionId: funcion.functionId,
        enabled: true,
        permissions: funcion.permissions || {},
      })),
    },
    modules,
    moduleFunctions,
  })
}

/**
 * El camino de vuelta: de la matriz a lo que espera la API.
 *
 * Solo viajan las funciones con alguna accion prendida. Una funcion
 * habilitada pero sin ninguna accion no es un permiso a medias, es la
 * ausencia de permiso, y mandarla obligaria al servidor a distinguir
 * entre "no vino" y "vino vacia" para llegar al mismo resultado.
 */
export const accessMatrixToRoleFunctions = (access = {}) => {
  return (access.functions || [])
    .filter((funcion) => funcion.enabled !== false)
    .map((funcion) => ({
      functionId: funcion.functionId,
      permissions: Object.fromEntries(
        Object.entries(funcion.permissions || {}).filter(([, activo]) => activo === true),
      ),
    }))
    .filter((funcion) => Object.keys(funcion.permissions).length > 0)
}

/** Cuantos permisos concretos -- funcion + accion -- da un rol. */
export const countRolePermissions = (role = {}) => {
  return (role.functions || []).reduce((total, funcion) => {
    return total + Object.values(funcion.permissions || {}).filter(Boolean).length
  }, 0)
}

/**
 * A cuantos usuarios les toca cada rol. Se cuenta sobre los accesos y no
 * sobre los usuarios: alguien con acceso a dos empresas puede tener un
 * rol distinto en cada una.
 */
export const countRoleUsage = (accesses = []) => {
  return accesses.reduce((conteo, acceso) => {
    const roleId = String(acceso?.role ?? "")

    if (!roleId) return conteo

    conteo.set(roleId, (conteo.get(roleId) || 0) + 1)

    return conteo
  }, new Map())
}

const ETIQUETA_POR_ORIGEN = {
  system: "De fabrica",
  company: "De la empresa",
  global: "Global",
}

/**
 * De donde sale un rol, en una palabra. Importa porque decide que se
 * puede hacer con el: los de fabrica no se editan y los globales solo
 * los toca un administrador de plataforma.
 */
export const getRoleOrigin = (role = {}) => {
  if (role.system) return "system"

  return role.companyId ? "company" : "global"
}

export const getRoleOriginLabel = (role = {}) => {
  return ETIQUETA_POR_ORIGEN[getRoleOrigin(role)] || "Global"
}

export const canEditRole = ({ role, isPlatformAdmin = false } = {}) => {
  const origen = getRoleOrigin(role || {})

  if (origen === "system") return false
  if (origen === "global") return Boolean(isPlatformAdmin)

  return true
}

/**
 * Un rol asignado no se borra: primero hay que mover a esos usuarios.
 * Borrarlo dejaria accesos apuntando a un rol inexistente, que es
 * exactamente el estado en el que nadie sabe que permisos tiene quien.
 */
export const canDeleteRole = ({ role, isPlatformAdmin = false, usageCount = 0 } = {}) => {
  return canEditRole({ role, isPlatformAdmin }) && usageCount === 0
}

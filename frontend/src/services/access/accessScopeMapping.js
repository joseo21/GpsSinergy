/**
 * Vocabulario del alcance operativo: API <-> frontend.
 *
 * La API guarda el alcance en la columna `accesses.alcance`, cuyo CHECK
 * (schema_permisos.sql) admite 'todos', 'etiquetas', 'activos' y 'ninguno',
 * y lo emite tal cual dentro de `scope.type`. El frontend usa los ids del
 * catalogo de alcances: 'all-assets', 'selected-assets' y 'asset-tags'.
 *
 * Sin esta traduccion, useAccessControl.accessAllowsAsset no reconoce
 * ningun alcance y visibleAssets queda vacio para todo el que no sea
 * administrador de plataforma, que es el unico que esquiva ese filtro.
 *
 * Se traduce en los dos puntos por donde entran accesos: la sesion
 * (apiAuthAdapter) y la lista de usuarios (apiUsersAdapter). El adaptador
 * de acceso no ve accesos: solo trae empresas, aplicaciones y activos.
 */

const ALCANCE_A_TIPO = {
  todos: "all-assets",
  etiquetas: "asset-tags",
  activos: "selected-assets",
  ninguno: "none",
}

const TIPO_A_ALCANCE = {
  "all-assets": "todos",
  "asset-tags": "etiquetas",
  "selected-assets": "activos",
  none: "ninguno",
}

/**
 * Idempotente a proposito: un valor que ya viene en el vocabulario del
 * frontend se devuelve sin tocar, asi da igual si el acceso paso una o
 * dos veces por aca.
 */
export const scopeTypeDesdeApi = (alcance) => {
  const valor = String(alcance ?? "")

  if (TIPO_A_ALCANCE[valor]) return valor

  return ALCANCE_A_TIPO[valor] || "none"
}

/** La vuelta: lo que espera la API al crear o editar un usuario. */
export const alcanceDesdeScopeType = (scopeType) => {
  const valor = String(scopeType ?? "")

  if (ALCANCE_A_TIPO[valor]) return valor

  return TIPO_A_ALCANCE[valor] || "ninguno"
}

export const normalizarAcceso = (acceso) => {
  if (!acceso) return acceso

  const scope = acceso.scope || {}

  return {
    ...acceso,
    scope: {
      ...scope,
      type: scopeTypeDesdeApi(scope.type ?? acceso.alcance),
    },
  }
}

export const normalizarAccesos = (accesos) => {
  return Array.isArray(accesos) ? accesos.map(normalizarAcceso) : []
}

/** Usuario de la API con sus accesos ya traducidos. */
export const normalizarUsuario = (usuario) => {
  if (!usuario) return usuario

  return {
    ...usuario,
    accesses: normalizarAccesos(usuario.accesses),
  }
}

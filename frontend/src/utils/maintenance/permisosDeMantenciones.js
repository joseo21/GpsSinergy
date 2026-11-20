/*
 * SUS PERMISOS, TRADUCIDOS A LOS NUESTROS (20-11-2026).
 *
 * Su orquestador pregunta por `maintenance-plans` y `maintenance-orders`,
 * que en nuestro catalogo no existen: los dos son `maintenance-manage`, y
 * mirar es `maintenance-view`. Y pregunta solo por `edit` para crear, editar
 * Y borrar, mientras la API pide cada una por separado (`exigir_permiso` de
 * `/api/maintenance-*`): para no mostrar un boton que la API rechazaria,
 * su «editar» exige las TRES.
 *
 * `CONECTADAS` son las funciones cuyas escrituras ya tienen API, por
 * etapa: lo que no esta conectado no se ofrece. Lo que no funciona no se
 * muestra.
 *
 *     etapa 1   ninguna (solo lectura)
 *     etapa 3   tipos y planes
 *     etapa 4   + ordenes de trabajo
 */
const SUYAS = { "maintenance-plans": "maintenance-manage", "maintenance-orders": "maintenance-manage" }

export const CONECTADAS = new Set(["maintenance-plans"])

export const permisosDeMantenciones = (canAccessFunction, { conectadas = CONECTADAS } = {}) =>
  (funcion, empresa, accion = "view") => {
    const nuestra = SUYAS[funcion] || funcion
    if (accion === "view" || accion === "export") return Boolean(canAccessFunction(nuestra, empresa, accion))
    if (SUYAS[funcion] && !conectadas.has(funcion)) return false
    if (SUYAS[funcion] && accion === "edit") {
      return ["create", "edit", "delete"].every((a) => canAccessFunction(nuestra, empresa, a))
    }
    return Boolean(canAccessFunction(nuestra, empresa, accion))
  }

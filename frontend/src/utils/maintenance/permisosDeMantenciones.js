/*
 * SUS PERMISOS, TRADUCIDOS A LOS NUESTROS (20-11-2026).
 *
 * Su orquestador pregunta por `maintenance-plans` y `maintenance-orders`,
 * que en nuestro catálogo no existen: los dos son `maintenance-manage`
 * (crear, editar y borrar planes, tipos y órdenes) y mirar es
 * `maintenance-view`. Lo mismo que exige la API (`exigir_permiso` de
 * `/api/maintenance-*`).
 *
 * `escriturasConectadas` es la etapa: mientras sea falso, ninguna escritura
 * se ofrece --la API todavía no tiene cierre, renovación ni evidencias-- y el
 * módulo es de solo lectura. Lo que no funciona no se muestra.
 */
const SUYAS = { "maintenance-plans": "maintenance-manage", "maintenance-orders": "maintenance-manage" }

export const ESCRITURAS_CONECTADAS = false

export const permisosDeMantenciones = (canAccessFunction, { escriturasConectadas = ESCRITURAS_CONECTADAS } = {}) =>
  (funcion, empresa, accion = "view") => {
    const nuestra = SUYAS[funcion] || funcion
    if (accion !== "view" && accion !== "export" && !escriturasConectadas) return false
    return Boolean(canAccessFunction(nuestra, empresa, accion))
  }

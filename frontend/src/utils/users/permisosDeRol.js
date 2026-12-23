/*
 * LA MATRIZ DE PERMISOS Y EL ROL (23-12-2026).
 *
 * Dos defectos que aparecieron al arreglar «Guardar permisos», los dos medidos
 * en produccion con la cuenta de prueba:
 *
 *   1. Elegir otro rol dejaba la matriz con los permisos del rol ANTERIOR, y al
 *      guardar se registraban como ajustes propios de la persona contra el rol
 *      nuevo («5 permisos quitados» que nadie eligio).
 *   2. Un modulo en el que el rol no da nada se mandaba APAGADO, y el servidor
 *      lo guarda como ajuste («3 modulos apagados»). No cambia nada hoy, pero
 *      si el rol despues gana ese modulo, la persona queda sin el.
 *
 * `role.functions` es lo que manda /api/catalog: [{functionId, permissions}].
 */
const funcionesDelRol = (rol) => new Map((rol?.functions || []).map((f) => [String(f.functionId), f.permissions || {}]))

/** La matriz que da el rol, en la forma de un acceso del frontend. */
export const matrizDelRol = (rol, moduleFunctions = [], modules = []) => {
  const delRol = funcionesDelRol(rol)
  const functions = moduleFunctions.map((mf) => {
    const dadas = delRol.get(String(mf.id)) || {}
    const acciones = mf.actions?.length ? mf.actions : Object.keys(dadas)
    const permissions = Object.fromEntries(acciones.map((a) => [a, Boolean(dadas[a])]))
    return { functionId: mf.id, enabled: Object.values(permissions).some(Boolean), permissions }
  })
  const moduloDe = new Map(moduleFunctions.map((mf) => [String(mf.id), String(mf.moduleId)]))
  const encendidos = new Set(functions.filter((f) => f.enabled).map((f) => moduloDe.get(String(f.functionId))))
  return {
    functions,
    modules: modules.map((m) => ({ moduleId: m.id, enabled: encendidos.has(String(m.id)) })),
  }
}

/** Los modulos para guardar: apagado SOLO donde el rol da algo. */
export const modulosParaGuardar = (modulos = [], rol, moduleFunctions = []) => {
  // Sin el rol a la vista no se decide nada: se manda lo que dice la matriz.
  if (!rol) return modulos.map((m) => ({ moduleId: m.moduleId, enabled: m.enabled !== false }))
  const delRol = funcionesDelRol(rol)
  const conAlgo = new Set(
    moduleFunctions
      .filter((mf) => Object.values(delRol.get(String(mf.id)) || {}).some(Boolean))
      .map((mf) => String(mf.moduleId)),
  )
  return modulos.map((m) => ({
    moduleId: m.moduleId,
    enabled: m.enabled !== false || !conAlgo.has(String(m.moduleId)),
  }))
}

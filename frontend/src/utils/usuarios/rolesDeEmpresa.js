/*
 * LOS ROLES QUE SE PUEDEN DAR EN UNA EMPRESA (multiempresa, 23-12-2026): los
 * de fabrica (sin empresa) y los propios de esa empresa. Es la regla de la
 * API (`_rol_de_la_empresa`): ofrecer el rol propio de OTRA empresa en el
 * acceso a Robin terminaba en «Ese rol no es de esta empresa».
 */
export const rolesDeLaEmpresa = (roles = [], companyId = "") =>
  (roles || []).filter((r) => !r?.companyId || String(r.companyId) === String(companyId || ""))

/*
 * El rol con que nace un acceso agregado: Visualizador, el de menos permisos.
 * Se cambia despues en el detalle, donde estan los permisos. Sin Visualizador,
 * el primer rol de fabrica; sin ninguno, nada (y la API dira «Falta el rol»).
 */
export const rolPorDefecto = (roles = []) => {
  const deFabrica = (roles || []).filter((r) => !r?.companyId)
  const visualizador = deFabrica.find((r) => String(r?.name || "").trim().toLowerCase() === "visualizador")
  return (visualizador || deFabrica[0] || null)?.id ?? null
}

/*
 * UN ROL POR SU ID (28-12-2026, users-3): una sola funcion para los cinco
 * lugares que lo buscaban, comparando como texto (el id llega como numero o
 * como texto segun de donde venga). `getRoleLabel` comparaba con `===`.
 */
export const rolPorId = (roles = [], id) =>
  id === null || id === undefined || id === "" ? null : (roles || []).find((r) => String(r?.id) === String(id)) || null

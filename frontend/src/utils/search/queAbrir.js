/*
 * QUE ABRE LA BARRA DE BUSQUEDA GLOBAL (11-12-2026). Una regla, y pura:
 *
 *   un resultado RESALTADO (mouse o flechas)  ese
 *   uno solo                                  ese
 *   varios, ninguno resaltado                 NADA: se despliega el panel con
 *                                             los resultados (29-12-2026,
 *                                             search-0; hasta esa fecha iba a
 *                                             la pantalla del tipo filtrada,
 *                                             y Enter cambiaba de modulo)
 *   ninguno                                   nada («Abrir» deshabilitado)
 *
 * Hasta esa fecha «Abrir» y Enter abrian SIEMPRE el primero de la lista:
 * con «CAN» (15 vehiculos) abria BYGY90.
 */

const empresaDe = (resultado, empresaActual) =>
  String(resultado?.companyId || empresaActual || "").trim()

/** La pantalla de un tipo, filtrada por el texto escrito. */
export const destinoDeLaBusqueda = ({ tipo, consulta, empresaActual, resultados = [] }) => {
  const q = encodeURIComponent(String(consulta || "").trim())
  const empresa = String(empresaActual || "").trim() || empresaDe(resultados.find((r) => r.type === tipo))
  if (tipo === "asset") return empresa ? `/app/${empresa}/activos?buscar=${q}` : ""
  if (tipo === "report") return empresa ? `/app/${empresa}/informes?buscar=${q}` : ""
  if (tipo === "user") return empresa ? `/app/${empresa}/usuarios?buscar=${q}` : `/usuarios?buscar=${q}`
  if (tipo === "company") return `/empresas?buscar=${q}`
  if (tipo === "audit") return empresa ? `/app/${empresa}/auditoria?buscar=${q}` : `/auditoria?buscar=${q}`
  if (tipo === "driver") return empresa ? `/app/${empresa}/conductores?buscar=${q}` : ""
  // Los espacios de trabajo no tienen una pantalla que liste: el primero.
  return resultados.find((r) => r.type === tipo)?.path || ""
}

/**
 * La direccion a abrir, o "" si no hay nada que abrir.
 * `tipoFiltro` es la solapa elegida en la lista («all» si ninguna): con
 * varios resultados manda; si no, el tipo del primero (los activos van
 * primero en la lista).
 */
export const queAbrir = ({ resultados = [], resaltado = -1, tipoFiltro = "all", consulta = "", empresaActual = "" }) => {
  if (!resultados.length) return ""
  if (resaltado >= 0 && resaltado < resultados.length) return resultados[resaltado].path || ""
  if (resultados.length === 1) return resultados[0].path || ""
  // Varios sin resaltar: quien llama despliega el panel; no se cambia de modulo.
  void tipoFiltro; void consulta; void empresaActual
  return ""
}

/** El siguiente resaltado con las flechas: da la vuelta en los extremos. */
export const moverResaltado = (actual, total, paso) => {
  if (!total) return -1
  if (actual < 0) return paso > 0 ? 0 : total - 1
  return (actual + paso + total) % total
}

/*
 * ¿LA RED ESTA LIBRE? (23-11-2026)
 *
 * Lo que se baja POR ADELANTADO --pantallas, modales, secciones que todavia
 * nadie abrio-- espera a que no haya descargas en curso. Antes esperaba a que
 * el PROCESADOR estuviera libre (`requestIdleCallback`), que en una conexion
 * lenta lo esta enseguida: medido desde la oficina, ~30 archivos de modales y
 * secciones bajaban junto con /api/assets, y todo llegaba en bloque a los 6 s.
 *
 * Libre = ninguna descarga termino en los ultimos `RED_OCUPADA_MS`, la
 * pestaña esta a la vista, y la persona no pidio ahorrar datos ni esta en 2G.
 * Es aproximado a proposito: alcanza para no pisar la carga de lo que se ve.
 */
export const RED_OCUPADA_MS = 2000

export const redLibre = () => {
  if (typeof window === "undefined") return false
  if (window.navigator?.connection?.saveData) return false
  if (/(^|-)2g$/.test(window.navigator?.connection?.effectiveType || "")) return false
  if (typeof document !== "undefined" && document.visibilityState === "hidden") return false
  const descargas = window.performance?.getEntriesByType?.("resource") || []
  const ultima = descargas.reduce((max, d) => Math.max(max, d.responseEnd || 0), 0)
  return window.performance.now() - ultima > RED_OCUPADA_MS
}

/** Corre `tarea` cuando la red este libre. Devuelve como cancelar. */
export const cuandoLaRedEsteLibre = (tarea, { cadaMs = 1000 } = {}) => {
  if (typeof window === "undefined") return () => {}
  let id = null
  let cancelado = false
  const mirar = () => {
    id = null
    if (cancelado) return
    if (redLibre()) tarea()
    else id = window.setTimeout(mirar, cadaMs)
  }
  id = window.setTimeout(mirar, cadaMs)
  return () => {
    cancelado = true
    if (id !== null) window.clearTimeout(id)
  }
}

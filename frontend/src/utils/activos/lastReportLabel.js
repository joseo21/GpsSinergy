/**
 * La hora del ultimo reporte, sin que "11:03:11" pueda ser de hace tres dias.
 *
 * Un equipo mudo desde el lunes se veia igual que uno que reporto hace un
 * minuto: la columna mostraba solo la hora. El dato mas importante de esa
 * celda -- si el equipo esta vivo -- era justamente el que faltaba.
 *
 *   hoy          11:03:11
 *   ayer         Ayer 11:03
 *   este ano     20-09 11:03
 *   otro ano     20-09-2025
 *
 * TODO SE CALCULA EN LA HORA DE CHILE, no en UTC ni en la del navegador.
 * Un reporte de las 22:00 del lunes en Santiago son las 01:00 del martes en
 * UTC: sin fijar la zona, la pantalla diria "hoy" el martes a la manana
 * sobre algo que para el operador paso anoche.
 */

import { antiguedadEnPalabras } from "../formatoHora.js"

const ZONA = "America/Santiago"

const FORMATO = new Intl.DateTimeFormat("es-CL", {
  timeZone: ZONA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  // h23 y no `hour12: false`: con hour12 algunos motores devuelven "24" para
  // la medianoche y quedaria "24:05:11".
  hourCycle: "h23",
})

const partesEnChile = (fecha) => {
  const partes = {}

  FORMATO.formatToParts(fecha).forEach((parte) => {
    if (parte.type !== "literal") partes[parte.type] = parte.value
  })

  return partes
}

const diaDe = (partes) => `${partes.year}-${partes.month}-${partes.day}`

/**
 * El dia anterior, en dias de calendario y no en horas.
 *
 * Restarle 24 horas a `ahora` falla los dias de cambio de horario, y en
 * Chile el cambio cae en septiembre y en abril: la noche en que el reloj
 * salta, "hace 24 horas" cae en el mismo dia o se saltea uno, y "Ayer"
 * aparece sobre un reporte de hoy o al reves. Restar un dia sobre la fecha
 * ya resuelta en Chile no depende de cuanto duro ese dia.
 */
const diaAnterior = (partes) => {
  const fecha = new Date(Date.UTC(Number(partes.year), Number(partes.month) - 1, Number(partes.day)))

  fecha.setUTCDate(fecha.getUTCDate() - 1)

  const mes = String(fecha.getUTCMonth() + 1).padStart(2, "0")
  const dia = String(fecha.getUTCDate()).padStart(2, "0")

  return `${fecha.getUTCFullYear()}-${mes}-${dia}`
}

export const parseReportDate = (valor) => {
  if (!valor) return null
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : valor

  const fecha = new Date(valor)

  return Number.isNaN(fecha.getTime()) ? null : fecha
}

/** La etiqueta corta de la celda. */
export const formatLastReportLabel = (valor, { ahora = new Date(), fallback = "-" } = {}) => {
  const fecha = parseReportDate(valor)

  if (!fecha) return fallback

  const p = partesEnChile(fecha)
  const hoy = partesEnChile(parseReportDate(ahora) || new Date())

  if (diaDe(p) === diaDe(hoy)) return `${p.hour}:${p.minute}:${p.second}`
  if (diaDe(p) === diaAnterior(hoy)) return `Ayer ${p.hour}:${p.minute}`
  if (p.year === hoy.year) return `${p.day}-${p.month} ${p.hour}:${p.minute}`

  return `${p.day}-${p.month}-${p.year}`
}

/**
 * LA CELDA «ULT. REPORTE» DE FLOTA (29-12-2026, decision de José):
 * «28-12-2026 14:05 · hace 5 min», con el nivel de antiguedad del terminal:
 * hasta una hora «normal», desde una hora «ambar», desde un dia «rojo».
 */
export const celdaDeUltimoReporte = (valor, { ahora = new Date() } = {}) => {
  const fecha = parseReportDate(valor)

  if (!fecha) return null

  const p = partesEnChile(fecha)
  const segundos = Math.max(0, ((parseReportDate(ahora) || new Date()).getTime() - fecha.getTime()) / 1000)

  return {
    texto: `${p.day}-${p.month}-${p.year} ${p.hour}:${p.minute} · ${antiguedadEnPalabras(segundos)}`,
    nivel: segundos >= 86400 ? "rojo" : segundos >= 3600 ? "ambar" : "normal",
  }
}

/** La fecha y hora completas, para el tooltip. Nunca es relativa. */
export const formatLastReportTitle = (valor, { fallback = "-" } = {}) => {
  const fecha = parseReportDate(valor)

  if (!fecha) return fallback

  const p = partesEnChile(fecha)

  return `${p.day}-${p.month}-${p.year} ${p.hour}:${p.minute}:${p.second}`
}

/**
 * Solo la hora, en Chile. Para las columnas que vienen en par con una
 * columna Fecha: ahi una etiqueta relativa repetiria el dia al lado del
 * dia, o peor, diria "Ayer" en la columna Hora.
 */
export const formatClockTime = (valor, { fallback = "-" } = {}) => {
  const fecha = parseReportDate(valor)

  if (!fecha) return fallback

  const p = partesEnChile(fecha)

  return `${p.hour}:${p.minute}:${p.second}`
}

/**
 * El instante real del ultimo reporte de un activo, para ORDENAR.
 *
 * Ordenar por la etiqueta ordenaba "Ayer 23:50" antes que "08:12" de hoy,
 * porque comparaba texto. Y antes de este cambio era peor sin que se notara:
 * la etiqueta era solo la hora, asi que la columna ordenaba por hora del dia
 * y mezclaba dias distintos.
 */
export const getLastReportTime = (activo = {}) => {
  const fecha = parseReportDate(
    activo.timestamp ||
      activo.lastTelemetryAt ||
      activo.lastReport ||
      activo.lastReportAt ||
      activo.reportedAt ||
      activo.updatedAt ||
      activo.updated_at,
  )

  return fecha ? fecha.getTime() : null
}

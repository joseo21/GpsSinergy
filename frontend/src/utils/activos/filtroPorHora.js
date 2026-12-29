/*
 * EL FILTRO POR HORA DEL ITINERARIO (28-12-2026, funcion autorizada «d»).
 *
 * Deja los eventos cuya hora DE CHILE cae entre «desde» y «hasta» (HH:MM),
 * en cualquier dia del periodo: «08:00 a 18:00» de una semana son las horas de
 * trabajo de los siete dias. «Desde» incluido y «hasta» excluido, como el resto
 * de los periodos. Si «desde» es mayor que «hasta» el horario cruza la
 * medianoche (22:00 a 06:00). Sin las dos horas no filtra.
 */
import { formatearHoraCorta } from "../formatoHora.js"

const minutosDe = (hhmm) => {
  const m = /^(\d{2}):(\d{2})$/.exec(String(hhmm || ""))
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

/** Los minutos desde la medianoche de Chile de un instante, o null. */
export const minutoDelDia = (timestamp) => {
  if (!timestamp) return null
  return minutosDe(formatearHoraCorta(timestamp, ""))
}

export const horarioActivo = (desde, hasta) => {
  const a = minutosDe(desde)
  const b = minutosDe(hasta)
  return a !== null && b !== null && a !== b
}

export const dentroDelHorario = (timestamp, desde, hasta) => {
  if (!horarioActivo(desde, hasta)) return true
  const m = minutoDelDia(timestamp)
  if (m === null) return false
  const a = minutosDe(desde)
  const b = minutosDe(hasta)
  return a < b ? m >= a && m < b : m >= a || m < b
}

export const filtrarPorHora = (filas, desde, hasta) =>
  horarioActivo(desde, hasta) ? (filas || []).filter((f) => dentroDelHorario(f?.timestamp, desde, hasta)) : filas || []

/**
 * Los tramos de `/api/viajes`, en la forma y con las palabras que leen las
 * pantallas: el itinerario, el informe de recorrido y el de viajes y
 * detenciones. Las palabras van en UN lugar: si el itinerario dijera
 * «parada» y el informe «detención» del mismo hecho, parecerian dos cosas.
 *
 * LA DETENCION DEDUCIDA DE UN HUECO NO SE PRESENTA IGUAL (decision del
 * 30-10-2026): el equipo se callo y volvio a menos de 300 m, asi que se
 * sabe que no se movio, pero no hay puntos que lo muestren. Dice
 * «detenido · equipo sin reportar» con su duracion.
 */

import { duracion } from "../alertas/alertaTextos.js"

export const TIPO_DETENCION = "detencion"
export const TIPO_VIAJE = "viaje"

const aFecha = (iso) => (iso ? new Date(iso) : null)

/** Las detenciones con la forma que el itinerario y el PDF de recorrido ya usaban. */
export const detencionesDeViajes = (tramos = []) =>
  tramos
    .filter((t) => t.tipo === TIPO_DETENCION)
    .map((t) => ({
      desde: aFecha(t.inicio),
      hasta: aFecha(t.fin),
      minutes: (t.duracionS || 0) / 60,
      lat: t.posicion?.inicio?.lat ?? null,
      lng: t.posicion?.inicio?.lng ?? null,
      address: t.direccion || "",
      deducida: Boolean(t.deducida),
      sinReportarMinutes: (t.sinReportarS || 0) / 60,
      motorMinutes: (t.motorS || 0) / 60,
      maniobras: t.maniobras || 0,
      viene: Boolean(t.viene),
      sigue: Boolean(t.sigue),
      enCurso: Boolean(t.enCurso),
      texto: textoDeTramo(t),
    }))

const minutos = (s) => duracion(Math.max(0, Math.round(Number(s) || 0)))

/**
 * Lo que dice un tramo, en una linea:
 *   «Detenido · equipo sin reportar 1 h 10 min»
 *   «Detenido 2 h 5 min · motor encendido 12 min · 2 maniobras»
 *   «Viaje 180,1 km · 2 h 7 min · velocidad máxima 98 km/h»
 */
export const textoDeTramo = (t) => {
  if (t.tipo === TIPO_DETENCION) {
    if (t.deducida) return `Detenido · equipo sin reportar ${minutos(t.sinReportarS || t.duracionS)}`
    const partes = [`Detenido ${minutos(t.duracionS)}`]
    if (t.motorS > 0) partes.push(`motor encendido ${minutos(t.motorS)}`)
    if (t.sinReportarS > 0) partes.push(`${minutos(t.sinReportarS)} sin reportar`)
    if (t.maniobras > 0) partes.push(`${t.maniobras} ${t.maniobras === 1 ? "maniobra" : "maniobras"}`)
    return partes.join(" · ")
  }
  const km = t.kmCan ?? t.kmGps
  const partes = [`Viaje${km !== null && km !== undefined ? ` ${Number(km).toLocaleString("es-CL", { maximumFractionDigits: 1 })} km` : ""}`,
                  minutos(t.duracionS)]
  if (t.velMax) partes.push(`velocidad máxima ${t.velMax} km/h`)
  if (t.sinDatosS > 0) partes.push(`${minutos(t.sinDatosS)} sin datos`)
  return partes.join(" · ")
}

/** El borde: «desde antes», «sigue», «en curso». Vacio si no toca ninguno. */
export const bordeDeTramo = (t) => {
  if (t.enCurso) return "en curso"
  return [t.viene ? "desde antes" : "", t.sigue ? "sigue" : ""].filter(Boolean).join(" · ")
}

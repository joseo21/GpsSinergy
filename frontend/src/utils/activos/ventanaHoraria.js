/*
 * LA FECHA Y HORA DEL ITINERARIO, PARA TODO (30-12-2026, pendientes 77601450 y
 * be43e51b). El periodo va del dia «Desde» a su hora hasta el dia «Hasta» a su
 * hora (ese minuto incluido), en hora de CHILE; 00:00 a 23:59 es el periodo
 * completo. Vale para TODO el itinerario: los puntos (mapa, tabla, KPI,
 * graficos y exportaciones) y los viajes y detenciones, que se recortan a la
 * ventana --uno que empieza antes o termina despues queda marcado
 * `viene`/`sigue`--.
 */
import { inicioDelDiaDeChile } from "../diaDeChile.js"
import { TIPO_DETENCION, TIPO_VIAJE } from "./viajesDelServidor.js"

const minutosDe = (hhmm) => {
  const m = /^(\d{2}):(\d{2})$/.exec(String(hhmm || ""))
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

export const HORA_DESDE_DEFECTO = "00:00"
export const HORA_HASTA_DEFECTO = "23:59"

/** ¿Las horas recortan algo? (00:00 a 23:59, o vacias, es el periodo completo) */
export const hayFiltroDeHora = (horaDesde, horaHasta) => {
  const a = minutosDe(horaDesde || HORA_DESDE_DEFECTO), b = minutosDe(horaHasta || HORA_HASTA_DEFECTO)
  return a !== null && b !== null && !(a === 0 && b === 1439)
}

/*
 * DESDE EL 30-12-2026 (pendiente be43e51b) LA VENTANA ES CONTINUA: del dia
 * «Desde» a su hora hasta el dia «Hasta» a su hora (ese minuto incluido). Asi
 * lo pide el filtro de fecha y hora del itinerario. Devuelve una lista de una
 * ventana (o null sin filtro) para que `recortarViajes` no cambie.
 */
export const ventanasDelPeriodo = ({ desde, hasta, horaDesde, horaHasta } = {}) => {
  if (!desde || !hasta || !hayFiltroDeHora(horaDesde, horaHasta)) return null
  const a = minutosDe(horaDesde || HORA_DESDE_DEFECTO), b = minutosDe(horaHasta || HORA_HASTA_DEFECTO)
  const d = inicioDelDiaDeChile(desde), h = inicioDelDiaDeChile(hasta)
  if (!d || !h) return null
  return [{ inicio: d.getTime() + a * 60000, fin: h.getTime() + (b + 1) * 60000 }]
}

/** Si el instante cae en alguna ventana (sin ventanas: siempre). */
export const dentroDeVentanas = (instante, ventanas) => {
  if (!ventanas) return true
  const t = instante instanceof Date ? instante.getTime() : Date.parse(instante || "")
  return !Number.isNaN(t) && ventanas.some((v) => t >= v.inicio && t < v.fin)
}

/** «Desde» va antes que «Hasta». */
export const errorDeVentana = (args) => {
  const v = ventanasDelPeriodo(args)
  return v && v[0].fin <= v[0].inicio ? "La fecha y hora «Hasta» tiene que ser posterior a «Desde»." : ""
}

const ms = (v) => {
  const t = v instanceof Date ? v.getTime() : Date.parse(v || "")
  return Number.isNaN(t) ? null : t
}

/** Los viajes y detenciones recortados a las ventanas, con el resumen rehecho. */
export const recortarViajes = (viajes, ventanas) => {
  if (!viajes || !ventanas) return viajes
  const tramos = []
  for (const t of viajes.tramos || []) {
    const a = ms(t.inicio), b = ms(t.fin)
    if (a === null || b === null) continue
    for (const v of ventanas) {
      if (b <= v.inicio || a >= v.fin) continue
      const ini = Math.max(a, v.inicio), fin = Math.min(b, v.fin)
      const fraccion = b > a ? (fin - ini) / (b - a) : 1
      const prop = (x) => (x ? Math.round(x * fraccion) : x)
      tramos.push({
        ...t,
        inicio: new Date(ini).toISOString(),
        fin: new Date(fin).toISOString(),
        duracionS: Math.round((fin - ini) / 1000),
        ...(t.km !== undefined && t.km !== null ? { km: Math.round(Number(t.km) * fraccion * 10) / 10 } : {}),
        sinDatosS: prop(t.sinDatosS), motorS: prop(t.motorS), sinReportarS: prop(t.sinReportarS),
        viene: Boolean(t.viene) || a < v.inicio,
        sigue: Boolean(t.sigue) || b > v.fin,
        recortado: a < v.inicio || b > v.fin,
      })
    }
  }
  const suma = (tipo, f) => tramos.filter((t) => t.tipo === tipo).reduce((s, t) => s + f(t), 0)
  return {
    ...viajes,
    tramos,
    resumen: [{
      segundosEnMarcha: suma(TIPO_VIAJE, (t) => Math.max(0, (t.duracionS || 0) - (t.sinDatosS || 0))),
      segundosDetenido: suma(TIPO_DETENCION, (t) => t.duracionS || 0),
    }],
  }
}

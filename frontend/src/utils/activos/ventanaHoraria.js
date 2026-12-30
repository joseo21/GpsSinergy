/*
 * LA HORA DEL ITINERARIO, PARA TODO (30-12-2026, pendiente 77601450).
 *
 * El mismo criterio que el filtro por hora de la tabla (28-12-2026,
 * `filtroPorHora.js`): la hora de CHILE entre «Desde» (incluida) y «Hasta»
 * (excluida), CADA DIA del periodo; si «Desde» es mayor que «Hasta» el horario
 * cruza la medianoche. Sin las dos horas, el dia completo. Lo que cambia es que
 * ahora vale para TODO el itinerario: los puntos (mapa, tabla, KPI, graficos y
 * exportaciones) y los viajes y detenciones, que se recortan a cada ventana
 * --uno que empieza antes o termina despues queda marcado `viene`/`sigue`--.
 */
import { inicioDelDiaDeChile, sumarDias } from "../diaDeChile.js"
import { dentroDelHorario, horarioActivo } from "./filtroPorHora.js"
import { TIPO_DETENCION, TIPO_VIAJE } from "./viajesDelServidor.js"

const minutosDe = (hhmm) => {
  const m = /^(\d{2}):(\d{2})$/.exec(String(hhmm || ""))
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

export { dentroDelHorario, horarioActivo }

/** Las ventanas [inicio, fin) de cada dia del periodo (ms), o null sin horario. */
export const ventanasDelPeriodo = ({ desde, hasta, horaDesde, horaHasta } = {}) => {
  if (!horarioActivo(horaDesde, horaHasta) || !desde || !hasta) return null
  const a = minutosDe(horaDesde), b = minutosDe(horaHasta)
  const ventanas = []
  // Si cruza la medianoche, la del dia anterior al primero tambien muerde el periodo.
  let dia = a > b ? sumarDias(desde, -1) : String(desde).slice(0, 10)
  for (let i = 0; i < 400 && dia <= String(hasta).slice(0, 10); i += 1, dia = sumarDias(dia, 1)) {
    const base = inicioDelDiaDeChile(dia)
    if (!base) break
    const inicio = base.getTime() + a * 60000
    const fin = a < b ? base.getTime() + b * 60000 : inicioDelDiaDeChile(sumarDias(dia, 1)).getTime() + b * 60000
    ventanas.push({ inicio, fin })
  }
  return ventanas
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

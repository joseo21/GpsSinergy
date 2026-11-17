/**
 * VIAJES Y DETENCIONES: el modelo del informe.
 *
 * Entra la respuesta de `/api/informes/viajes` y sale todo lo que dibujan
 * el PDF, el Excel y la vista previa. Los tramos son los MISMOS que el
 * itinerario muestra del mismo vehiculo y el mismo dia: los dos los piden
 * a la misma puerta del servidor (`viajes.del_periodo`). Aca no se decide
 * que es un viaje ni que es una detencion; se agrupa y se cuenta.
 *
 * CADA TRAMO DICE DE DONDE SALE: «nocturno» lo guardo el calculo de la
 * noche; «calculado» es un dia que la noche todavia no habia pasado --el
 * de hoy-- y se calculo al pedir el informe con la misma funcion.
 */

import { duracion } from "../../alertas/alertaTextos.js"
import { TIPO_DETENCION, TIPO_VIAJE, bordeDeTramo, textoDeTramo } from "../../activos/viajesDelServidor.js"

export { bordeDeTramo, textoDeTramo }

/* Una detencion con el motor encendido mas de esto es ralenti para mirar. */
export const MOTOR_LARGO_S = 30 * 60

/*
 * LAS TRES PRESENTACIONES DEL PDF (decisiones del 30-10-2026): 109
 * paginas para cuatro dias de la flota no se leen, y un mes serian
 * cientos.
 *
 *   resumen    una fila por vehiculo y dia. La de defecto hasta 7 dias.
 *   vehiculo   una fila por vehiculo para todo el periodo, con sus
 *              totales. La sugerida cuando el periodo pasa de 7 dias.
 *   detalle    cada tramo, como estaba. El unico con tope de tramos.
 *
 * LAS SUMAS LAS HACE EL SERVIDOR (`viajes.Agregador`) en las tres, con las
 * mismas funciones que arman los tramos del Detalle: el Resumen no trae
 * los tramos y no tiene tope. Los tramos viajan solo si entran en el tope,
 * para la hoja «Tramos» del Excel.
 */
export const PRESENTACION_RESUMEN = "resumen"
export const PRESENTACION_VEHICULO = "vehiculo"
export const PRESENTACION_DETALLE = "detalle"
export const PRESENTACIONES = [PRESENTACION_RESUMEN, PRESENTACION_VEHICULO, PRESENTACION_DETALLE]
export const presentacionValida = (p) => (PRESENTACIONES.includes(p) ? p : PRESENTACION_RESUMEN)

/* Desde cuantos dias se sugiere «Por vehiculo». */
export const DIAS_PARA_POR_VEHICULO = 7

const diasDelPeriodo = (desde, hasta) => {
  const a = Date.parse(`${String(desde).slice(0, 10)}T12:00:00Z`)
  const b = Date.parse(`${String(hasta).slice(0, 10)}T12:00:00Z`)
  return Number.isFinite(a) && Number.isFinite(b) ? Math.round((b - a) / 86400000) + 1 : 0
}

/** La presentacion sugerida para un periodo de fechas. */
export const presentacionSugerida = (desde, hasta) =>
  (diasDelPeriodo(desde, hasta) > DIAS_PARA_POR_VEHICULO ? PRESENTACION_VEHICULO : PRESENTACION_RESUMEN)

/** Y para el rango de una programacion, que no tiene fechas fijas. */
export const presentacionSugeridaDeRango = (rangeType) =>
  (["last-30-days", "current-month"].includes(rangeType) ? PRESENTACION_VEHICULO : PRESENTACION_RESUMEN)

/*
 * Filas por pagina del PDF, medidas sobre la muestra de produccion del
 * 26 al 29-10-2026: 3.168 tramos en 109 paginas de detalle, y las tablas
 * del resumen y por vehiculo son de la misma altura de fila. Sirven para
 * AVISAR antes de generar, no para recortar nada.
 */
export const TRAMOS_POR_PAGINA = 30
/* Desde aca el aviso dice que el detalle sale muy largo. */
export const PAGINAS_LARGO = 60

/**
 * Cuantas paginas, mas o menos, tiene la tabla de cada presentacion.
 * `filasDeResumen` son vehiculo x dia; `tramos`, la estimacion del servidor.
 */
export const paginasEstimadas = ({ tramos = 0, vehiculos = 0, filasDeResumen = 0 } = {}) => ({
  // Cada vehiculo agrega su cabecera y su subtotal.
  detalle: Math.max(1, Math.ceil((tramos + 2 * vehiculos) / TRAMOS_POR_PAGINA)),
  resumen: Math.max(1, Math.ceil((filasDeResumen + 2 * vehiculos) / TRAMOS_POR_PAGINA)),
  vehiculo: Math.max(1, Math.ceil((vehiculos + 1) / TRAMOS_POR_PAGINA)),
})

const km = (t) => Number(t.kmCan ?? t.kmGps ?? 0)

export const kmEnPalabras = (v) =>
  `${Number(v || 0).toLocaleString("es-CL", { maximumFractionDigits: 1 })} km`

export const tiempo = (s) => duracion(Math.max(0, Math.round(Number(s) || 0)))

/** «26-10 12:51», de un «2026-10-26T12:51:00» que ya es hora de Chile. */
export const diaYHora = (local) => {
  const t = String(local || "")
  return t.length < 16 ? "" : `${t.slice(8, 10)}-${t.slice(5, 7)} ${t.slice(11, 16)}`
}

export const diaLargo = (local) => {
  const t = String(local || "")
  return t.length >= 10 ? `${t.slice(8, 10)}-${t.slice(5, 7)}-${t.slice(0, 4)}` : ""
}

/* El lugar de una detencion: su direccion, o sus coordenadas. */
const lugarDe = (t) => t.direccion
  || (t.posicion?.inicio ? `${t.posicion.inicio.lat.toFixed(4)}, ${t.posicion.inicio.lng.toFixed(4)}` : "")

/*
 * ── Por vehiculo y dia: las filas del Resumen ──
 *
 * TODO SALE DEL SERVIDOR (`viajes.por_dia`), que cuenta sobre las partes
 * de cada dia: los viajes y las detenciones en el dia en que EMPEZARON, y
 * los km y el motor en el dia en que OCURRIERON.
 */
const filaDeDia = (r) => {
  const x = {
    fecha: r.fecha,
    viajes: r.viajes || 0,
    km: Number(r.km || 0),
    segundosEnMarcha: r.segundosEnMarcha || 0,
    segundosDetenido: r.segundosDetenido || 0,
    detenciones: r.detenciones || 0,
    motorS: r.motorS || 0,
    deducidas: r.deducidas || 0,
    calculado: r.fuente === "calculado",
  }
  /*
   * UN DIA SIN REPORTES NO ES UN DIA QUIETO: sin puntos, sin tiempo y sin
   * viajes, «0 s en marcha y 0 s detenido» se leeria como un vehiculo que
   * no se movio. Puede contar una detencion igual --la de un equipo
   * callado mas de un dia, que empieza ahi sin ningun punto--: se cuenta
   * (si no, los dias no sumarian el subtotal) y la fila lo dice.
   */
  x.sinReportes = !r.puntos && !x.viajes && !x.segundosEnMarcha && !x.segundosDetenido
  return x
}

export const buildTripsStopsModel = ({
  tramos = [], resumen = [], porVehiculo = [], lugares = { total: 0, lista: [] }, puntos = [],
  motorLargas = { total: 0, lista: [] }, tramosTotal = null, tramosIncluidos = true,
  topeTramos = null, desde = "", hasta = "", minDetencionS = 600, corteM = 300, parametros = {},
} = {}) => {
  const filas = tramos.map((t) => ({
    ...t,
    km: t.tipo === TIPO_VIAJE ? km(t) : null,
    texto: textoDeTramo(t),
    borde: bordeDeTramo(t),
    lugar: t.tipo === TIPO_DETENCION ? lugarDe(t) : "",
    origen: t.tipo === TIPO_VIAJE ? (t.direccion || "") : "",
    destino: t.tipo === TIPO_VIAJE ? (t.direccionFin || "") : "",
  }))

  /* ── Por vehiculo: las sumas del servidor, sus dias y sus tramos ── */
  const diasPorEquipo = new Map()
  for (const r of resumen) {
    const k = String(r.equipoId)
    if (!diasPorEquipo.has(k)) diasPorEquipo.set(k, [])
    diasPorEquipo.get(k).push(filaDeDia(r))
  }
  const filasPorEquipo = new Map()
  for (const f of filas) {
    const k = String(f.equipoId)
    if (!filasPorEquipo.has(k)) filasPorEquipo.set(k, [])
    filasPorEquipo.get(k).push(f)
  }
  const porVehiculoModelo = porVehiculo.map((v) => ({
    ...v,
    km: Number(v.km || 0),
    dias: (diasPorEquipo.get(String(v.equipoId)) || []).sort((a, b) => a.fecha.localeCompare(b.fecha)),
    filas: filasPorEquipo.get(String(v.equipoId)) || [],
  }))

  /* ── Por dia: viajes y km de la flota ── */
  const porDia = []
  if (desde && hasta) {
    const d = new Date(`${desde}T12:00:00Z`)
    const fin = new Date(`${hasta}T12:00:00Z`)
    while (d <= fin) {
      porDia.push({ fecha: d.toISOString().slice(0, 10), viajes: 0, km: 0 })
      d.setUTCDate(d.getUTCDate() + 1)
    }
  }
  const di = new Map(porDia.map((x, i) => [x.fecha, i]))
  for (const r of resumen) {
    const i = di.get(r.fecha)
    if (i === undefined) continue
    porDia[i].viajes += r.viajes || 0
    porDia[i].km += Number(r.km || 0)
  }

  /* ── El ranking: mas kilometros primero ── */
  const ranking = porVehiculoModelo.map(({ filas: _f, dias: _d, ...x }) => x)
    .sort((a, b) => b.km - a.km || b.viajes - a.viajes
                    || String(a.vehiculo).localeCompare(String(b.vehiculo), "es"))

  const suma = (k) => porVehiculoModelo.reduce((s, x) => s + (Number(x[k]) || 0), 0)
  const totals = {
    viajes: suma("viajes"),
    detenciones: suma("detenciones"),
    vehiculos: porVehiculoModelo.length,
    km: suma("km"),
    segundosEnMarcha: suma("segundosEnMarcha"),
    segundosDetenido: suma("segundosDetenido"),
    motorS: suma("motorS"),
    segundosEnDetenciones: suma("segundosEnDetenciones"),
    deducidas: suma("deducidas"),
    sinReportarS: suma("sinReportarS"),
    calculados: suma("calculados"),
    motorLargas: motorLargas.total || 0,
  }

  return {
    desde, hasta, parametros, minDetencionS, corteM,
    filas, porVehiculo: porVehiculoModelo, porDia, ranking, totals,
    dondeSeDetienen: lugares.lista || [],
    totalLugares: lugares.total || 0,
    filasDeResumen: porVehiculoModelo.reduce((s, x) => s + x.dias.length, 0),
    puntos,
    motorLargas: motorLargas.lista || [],
    tramosTotal: tramosTotal ?? filas.length,
    tramosIncluidos: tramosIncluidos !== false,
    topeTramos,
  }
}

/**
 * CUANTO VA A SALIR DE LARGO, antes de generar, con la estimacion del
 * servidor (`tramos`, `vehiculos`, `filasDeResumen`, `topeTramos`). El
 * Detalle de cuatro dias de la flota son ~110 paginas y el de un mes,
 * ~600: se dice siempre en el Detalle --y si no entra en el tope, que no
 * va a salir--, y en las otras dos solo si el Detalle seria largo, para
 * que se sepa por que conviene.
 */
export const avisoDeLargoDeViajes = (e, presentacion) => {
  if (e?.tramos === undefined || e?.tramos === null) return ""
  const n = (v) => Number(v || 0).toLocaleString("es-CL")
  const p = paginasEstimadas({ tramos: e.tramos, vehiculos: e.vehiculos, filasDeResumen: e.filasDeResumen })
  const paginas = (k) => (k === 1 ? "una página" : `unas ${n(k)} páginas`)
  if (presentacion === PRESENTACION_DETALLE) {
    if (e.topeTramos && e.tramos > e.topeTramos) {
      return `El detalle no entra: son unos ${n(e.tramos)} tramos y el tope es de ${n(e.topeTramos)}. ` +
        "Elegí «Resumen» o «Por vehículo», que no tienen tope, o menos vehículos."
    }
    return p.detalle >= PAGINAS_LARGO
      ? `El detalle va a salir muy largo: unos ${n(e.tramos)} tramos, ${paginas(p.detalle)}. ` +
        `El resumen son ${paginas(p.resumen)}, y por vehículo ${paginas(p.vehiculo)}.`
      : `Unos ${n(e.tramos)} tramos, ${paginas(p.detalle)}.`
  }
  if (p.detalle < PAGINAS_LARGO) return ""
  const propia = presentacion === PRESENTACION_VEHICULO ? p.vehiculo : p.resumen
  const nombre = presentacion === PRESENTACION_VEHICULO ? "Por vehículo" : "Resumen"
  return `${nombre}: ${paginas(propia)} (el detalle serían ${n(p.detalle)}).`
}

/* ── Los hallazgos ────────────────────────────────────────────────── */

const pct = (a, b) => (b ? Math.round((a * 100) / b) : 0)
const n = (v) => Number(v || 0).toLocaleString("es-CL")

export const buildTripsStopsObservations = (model) => {
  const salida = []
  const t = model.totals

  if (t.motorS && t.segundosEnDetenciones) {
    const peor = [...model.porVehiculo].sort((a, b) => b.motorS - a.motorS)[0]
    salida.push(`El ${pct(t.motorS, t.segundosEnDetenciones)} % del tiempo detenido fue con el motor ` +
                `encendido (${tiempo(t.motorS)}); ${peor.vehiculo} suma ${tiempo(peor.motorS)}.`)
  }
  if (t.motorLargas) {
    const x = model.motorLargas[0]
    salida.push(`${n(t.motorLargas)} ${t.motorLargas === 1 ? "detención tuvo" : "detenciones tuvieron"} ` +
                `el motor encendido ${tiempo(MOTOR_LARGO_S)} o más; la más larga, ${x.vehiculo} el ` +
                `${diaYHora(x.inicioLocal)}${x.lugar ? ` en ${x.lugar}` : ""} (${tiempo(x.motorS)}).`)
  }
  const quietos = model.porVehiculo.filter((x) => !x.viajes && x.detenciones)
  if (quietos.length) {
    salida.push(`${n(quietos.length)} ${quietos.length === 1 ? "vehículo no hizo" : "vehículos no hicieron"} ` +
                `ningún viaje en el período: ${quietos.slice(0, 4).map((x) => x.vehiculo).join(", ")}` +
                `${quietos.length > 4 ? ` y ${n(quietos.length - 4)} más` : ""}.`)
  }
  const r = model.ranking.filter((x) => x.km > 0)
  if (r.length >= 5) {
    let acumulado = 0
    let k = 0
    while (k < r.length && acumulado * 2 < t.km) { acumulado += r[k].km; k += 1 }
    if (k * 5 <= r.length) {
      salida.push(`${n(k)} ${k === 1 ? "vehículo hizo" : "vehículos hicieron"} la mitad de los kilómetros.`)
    }
  }
  // Un lugar donde se detuvo UN vehiculo UNA vez no es un hallazgo.
  const repetidos = model.dondeSeDetienen.filter((x) => x.detenciones >= 2)
  if (repetidos.length) {
    const x = repetidos[0]
    salida.push(`Donde más tiempo pasan detenidos: ${x.lugar} (${tiempo(x.segundos)}, ` +
                `${n(x.detenciones)} ${x.detenciones === 1 ? "detención" : "detenciones"} de ` +
                `${n(x.vehiculos)} ${x.vehiculos === 1 ? "vehículo" : "vehículos"}).`)
  }
  if (t.deducidas) {
    salida.push(`${n(t.deducidas)} ${t.deducidas === 1 ? "detención se deduce" : "detenciones se deducen"} ` +
                `de un hueco del equipo: se calló y volvió a menos de ${n(model.corteM)} m. Van marcadas ` +
                "«equipo sin reportar».")
  }
  if (t.calculados) {
    salida.push(`${n(t.calculados)} ${t.calculados === 1 ? "tramo se calculó" : "tramos se calcularon"} al ` +
                "pedir el informe: el cálculo nocturno todavía no había pasado por esos días.")
  }
  return salida
}

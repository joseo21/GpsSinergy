/**
 * EXCESOS DE VELOCIDAD: el modelo que consumen las dos versiones.
 *
 * El calculo NO esta aca. Lo hace el servidor --la MISMA funcion que llena
 * `excesos_velocidad` de noche-- y esto solo acomoda lo que llega. Hay una
 * prueba del lado del servidor que corre las dos vias sobre los mismos
 * dias reales y compara tramo por tramo.
 */

import { formatearHoraCorta, partesEnChile } from "../../formatoHora.js"

/*
 * La gravedad llega calculada y guardada con cada exceso. No se recalcula
 * aca: si los umbrales cambiaran, un informe viejo cambiaria de contenido.
 */
export const GRAVEDADES = ["grave", "moderado", "leve"]

export const ETIQUETA_GRAVEDAD = {
  grave: "Grave",
  moderado: "Moderado",
  leve: "Leve",
}

export const DETALLE_GRAVEDAD = {
  grave: "más de 20 km/h sobre el límite",
  moderado: "entre 10 y 20 km/h sobre el límite",
  leve: "hasta 10 km/h sobre el límite",
}

const numero = (v) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

const soloFecha = (v) => String(v || "").slice(0, 10)

/* Orden de gravedad, para ordenar y para los cortes de pagina. */
const PESO = { grave: 0, moderado: 1, leve: 2 }

const deFila = (f) => ({
  deviceId: String(f.device_id ?? f.deviceId ?? ""),
  vehiculo: f.vehiculo || `Equipo ${f.device_id}`,
  patente: f.patente || "",
  fecha: soloFecha(f.fecha),
  inicio: f.inicio_ts || null,
  horaInicio: horaCorta(f.inicio_ts),
  fin: f.fin_ts || null,
  duracionS: numero(f.duracion_s),
  limite: numero(f.limite_kmh),
  velMax: numero(f.vel_max),
  velPromedio: f.vel_promedio === null || f.vel_promedio === undefined
    ? null
    : numero(f.vel_promedio),
  excesoMax: numero(f.exceso_max_kmh),
  gravedad: f.gravedad || "leve",
  km: numero(f.km_recorridos),
  direccionInicio: f.direccion_ini || null,
  direccionMaxima: f.direccion_fin || null,
  /*
   * Un camion y su remolque, los dos con GPS, son UN exceso. Los dos se
   * muestran --el remolque efectivamente lo vio-- pero solo uno cuenta en
   * los totales.
   */
  cuenta: f.cuenta !== false,
  mismoViajeQue: f.mismo_viaje_que ?? null,
})

/*
 * LA HORA ES LA DE CHILE (23-12-2026). La API manda `inicio_ts` en UTC
 * («2026-12-23T02:59:17+00:00») y esto cortaba el texto: un exceso de las
 * 23:59 del 22-12 salia «22 dic · 02:59», despues de la emision del PDF, y la
 * distribucion horaria quedaba corrida tres horas. La fecha (`fecha`) ya era
 * el dia de Chile; ahora la hora tambien.
 */
const horaDe = (iso) => {
  const p = partesEnChile(iso)
  return p ? Number(p.hour) : null
}
const horaCorta = (iso) => (iso ? formatearHoraCorta(iso, "") : "")

/*
 * LA DURACION DE UN EXCESO CON SEGUNDOS CUANDO ES CORTA (23-12-2026): en
 * minutos redondeados, 20 s decia «0 min» y 30 y 45 s decian «1 min», asi que
 * no se podia comprobar la duracion minima de 30 s. Hasta 10 minutos se
 * escribe con segundos; despues, en minutos y horas como el resto.
 */
export const duracionDeExceso = (segundos) => {
  const s = Math.max(0, Math.round(Number(segundos) || 0))
  if (s < 60) return `${s} s`
  if (s < 600) return s % 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s / 60} min`
  const min = Math.round(s / 60), h = Math.floor(min / 60), r = min % 60
  return !h ? `${r} min` : r ? `${h} h ${r} min` : `${h} h`
}

export const buildSpeedingModel = ({
  excesos = [],
  desde,
  hasta,
  parametros = {},
  sinTipo = [],
} = {}) => {
  const todos = excesos.map(deFila)
  /* Los totales cuentan una vez por viaje, no una por equipo que lo vio. */
  const filas = todos.filter((e) => e.cuenta)

  const porGravedad = {}
  for (const g of GRAVEDADES) porGravedad[g] = filas.filter((e) => e.gravedad === g)

  /* Una fila por vehiculo, para el ranking y el resumen. */
  const porVehiculo = new Map()
  for (const e of filas) {
    let v = porVehiculo.get(e.deviceId)
    if (!v) {
      v = {
        deviceId: e.deviceId,
        vehiculo: e.vehiculo,
        patente: e.patente,
        limite: e.limite,
        total: 0,
        grave: 0,
        moderado: 0,
        leve: 0,
        segundos: 0,
        velMax: 0,
        excesoMax: 0,
      }
      porVehiculo.set(e.deviceId, v)
    }
    v.total += 1
    v[e.gravedad] += 1
    v.segundos += e.duracionS
    v.velMax = Math.max(v.velMax, e.velMax)
    v.excesoMax = Math.max(v.excesoMax, e.excesoMax)
  }

  /*
   * EL RANKING SE ORDENA POR GRAVEDAD, no por cantidad. Un vehiculo con
   * tres excesos graves esta peor que uno con cuarenta leves, y ordenar
   * por cantidad lo escondería en la pagina tres.
   */
  const vehiculos = Array.from(porVehiculo.values()).sort(
    (a, b) =>
      b.grave - a.grave ||
      b.moderado - a.moderado ||
      b.excesoMax - a.excesoMax ||
      b.total - a.total,
  )

  /* El detalle, con los GRAVES primero. */
  const detalle = filas.slice().sort(
    (a, b) =>
      PESO[a.gravedad] - PESO[b.gravedad] ||
      b.excesoMax - a.excesoMax ||
      String(a.inicio).localeCompare(String(b.inicio)),
  )

  /* Por dia, para la tendencia. */
  const porDia = new Map()
  for (const e of filas) {
    let d = porDia.get(e.fecha)
    if (!d) porDia.set(e.fecha, (d = { fecha: e.fecha, total: 0, grave: 0, moderado: 0, leve: 0 }))
    d.total += 1
    d[e.gravedad] += 1
  }

  /*
   * La distribucion horaria, separada por gravedad: los excesos de las
   * tres de la mañana y los de la hora pico se corrigen distinto.
   */
  const porHora = Array.from({ length: 24 }, (_, h) => ({
    hora: h, total: 0, grave: 0, moderado: 0, leve: 0,
  }))
  for (const e of filas) {
    const h = horaDe(e.inicio)
    if (h === null || h < 0 || h > 23) continue
    porHora[h].total += 1
    porHora[h][e.gravedad] += 1
  }

  const segundos = filas.reduce((s, e) => s + e.duracionS, 0)
  const peor = filas.reduce((p, e) => (!p || e.excesoMax > p.excesoMax ? e : p), null)

  return {
    desde: soloFecha(desde),
    hasta: soloFecha(hasta),
    parametros,
    rows: filas,
    all: todos,
    duplicados: todos.filter((e) => !e.cuenta),
    byGravity: porGravedad,
    vehicles: vehiculos,
    detail: detalle,
    byDay: Array.from(porDia.values()).sort((a, b) => a.fecha.localeCompare(b.fecha)),
    byHour: porHora,
    sinTipo,
    totals: {
      total: filas.length,
      grave: porGravedad.grave.length,
      moderado: porGravedad.moderado.length,
      leve: porGravedad.leve.length,
      vehiculos: vehiculos.length,
      segundos,
      minutos: segundos / 60,
      peor,
      velMax: filas.reduce((m, e) => Math.max(m, e.velMax), 0),
    },
  }
}

/** Las observaciones que el informe escribe solo, sobre lo que ya muestra. */
export const buildSpeedingObservations = (model) => {
  const obs = []
  const t = model?.totals
  if (!t) return obs

  if (!t.total) {
    obs.push("No se registraron excesos de velocidad en el período, con los parámetros usados.")
    return obs
  }

  if (t.grave) {
    const eq = new Set(model.byGravity.grave.map((e) => e.vehiculo)).size
    obs.push(
      `${t.grave} exceso${t.grave === 1 ? "" : "s"} grave${t.grave === 1 ? "" : "s"} ` +
        `(más de 20 km/h sobre el límite) en ${eq} ${eq === 1 ? "vehículo" : "vehículos"}. ` +
        "Son los que conviene revisar primero.",
    )
  }

  if (t.peor) {
    /*
     * La velocidad maxima es un PICO y la duracion es la del TRAMO. Decir
     * "143 km/h durante 55 minutos" se lee como que fue 55 minutos a 143,
     * que es otra cosa y mucho peor. El tramo duro 55 minutos por encima
     * del limite; dentro de el, el pico fue 143.
     */
    const minutos = Math.round(t.peor.duracionS / 60)

    obs.push(
      `El mayor fue ${t.peor.vehiculo}${t.peor.patente ? ` (${t.peor.patente})` : ""} ` +
        `el ${t.peor.fecha}: alcanzó ${Math.round(t.peor.velMax)} km/h, con límite ` +
        `${t.peor.limite} (${Math.round(t.peor.excesoMax)} km/h por encima), en un exceso ` +
        `de ${minutos} ${minutos === 1 ? "minuto" : "minutos"}.`,
    )
  }

  /*
   * El aviso de "sin minimo" va arriba y no al pie: cambia como hay que
   * leer todo el informe.
   */
  if (model.parametros?.duracion === 0) {
    obs.push(
      "Sin duración mínima: pueden aparecer lecturas aisladas del GPS que no corresponden " +
        "a un exceso real. Una sola lectura alta no es un exceso sostenido.",
    )
  }

  if (model.duplicados.length) {
    obs.push(
      `${model.duplicados.length} exceso${model.duplicados.length === 1 ? "" : "s"} ` +
        "fue registrado por dos equipos del mismo viaje (un vehículo y su remolque). " +
        "Se cuenta una sola vez.",
    )
  }

  if (model.sinTipo.length) {
    const n = model.sinTipo.length
    obs.push(
      `${n} ${n === 1 ? "vehículo no tiene" : "vehículos no tienen"} tipo asignado y ` +
        `${n === 1 ? "no fue evaluado" : "no fueron evaluados"}: sin tipo no hay límite ` +
        "que aplicar, y suponer uno produciría sanciones sobre un supuesto.",
    )
  }

  return obs
}

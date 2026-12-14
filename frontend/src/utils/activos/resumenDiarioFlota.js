/*
 * EL RESUMEN DEL DIA DE ITINERARIOS (14-12-2026): lo puro.
 *
 * Una fila por vehiculo y dia, de `/api/flota/resumen-diario` (la MISMA tabla
 * que el informe de kilometraje). Hasta esa fecha se armaba con los puntos
 * del recorrido: los km salian de la linea entre puntos --592 km donde el dia
 * tuvo 718--, el historial llega con tope y 180 dias daban 15.966 km de
 * 62.539, y habia UNA fila por vehiculo para todo el periodo.
 *
 * Los totales son la SUMA de las filas, y se muestran en formato chileno.
 */
import { formatearHoraCorta } from "../formatoHora.js"
import { conUnidad, formatearNumero } from "../numeros/numeroChileno.js"
import { vehiculoEnUnaLinea } from "./nombreDeVehiculo.js"

export const MAX_DIAS_RESUMEN = 180

const aFecha = (iso) => {
  const [a, m, d] = String(iso || "").slice(0, 10).split("-").map(Number)
  return a && m && d ? Date.UTC(a, m - 1, d) : null
}

/** Dias del periodo, contando los dos extremos. */
export const diasDelPeriodo = (desde, hasta) => {
  const a = aFecha(desde)
  const b = aFecha(hasta)
  if (a === null || b === null || b < a) return 0
  return Math.round((b - a) / 864e5) + 1
}

/** El motivo para NO pedir, o "" si el periodo se puede pedir. */
export const motivoDePeriodo = (desde, hasta, maximo = MAX_DIAS_RESUMEN) => {
  if (!desde || !hasta) return "Elige el periodo"
  const n = diasDelPeriodo(desde, hasta)
  if (!n) return "El fin del periodo es anterior al inicio"
  if (n > maximo) return `El periodo máximo es ${maximo} días`
  return ""
}

/** «2026-12-01» -> «01-12-2026». */
export const diaChileno = (iso) => {
  const t = String(iso || "").slice(0, 10)
  const [a, m, d] = t.split("-")
  return a && m && d ? `${d}-${m}-${a}` : "-"
}

/**
 * El vehiculo como en toda la plataforma (`nombreDeVehiculo.js`): el nombre de
 * Flota y la patente SOLO si existe. Nunca vacio ni «Sin patente».
 */
export const nombreCorto = (asset = {}) =>
  vehiculoEnUnaLinea(asset) || String(asset.displayName || asset.id || "").trim() || "Vehículo"

/** «Resumen del 07-12-2026 al 13-12-2026 · TKVT91-404 - PUERTA». */
export const tituloDelResumen = (desde, hasta, assets = []) => {
  const quien = assets.length === 0 ? "sin vehículos"
    : assets.length <= 2 ? assets.map(nombreCorto).join(", ")
      : `${assets.length} vehículos`
  return `Resumen del ${diaChileno(desde)} al ${diaChileno(hasta)} · ${quien}`
}

const minutos = (m) => {
  const total = Math.round(Number(m) || 0)
  const h = Math.floor(total / 60)
  const r = total % 60
  if (h <= 0) return `${r} min`
  return r ? `${formatearNumero(h)} h ${r} min` : `${formatearNumero(h)} h`
}

const hora = (ts) => {
  if (!ts) return "-"
  const d = new Date(ts)
  return Number.isNaN(d.getTime()) ? "-" : formatearHoraCorta(d)
}

export const kmChileno = (km) => conUnidad(Number(km) || 0, "km", { decimales: Number(km) >= 100 ? 0 : 1 }) || "0 km"

/**
 * Las filas de la tabla. `assets` son los elegidos: dan el nombre, y el
 * orden de las series del grafico. Un dia de la API de un vehiculo que no
 * esta entre los elegidos no entra.
 */
export const filasDelResumen = (dias = [], assets = [], idDe = (a) => a?.id) => {
  const porId = new Map(assets.map((a, i) => [String(idDe(a)), { a, i }]))
  return dias
    .filter((d) => porId.has(String(d.device_id)))
    .map((d) => {
      const { a, i } = porId.get(String(d.device_id))
      const km = Number(d.km_gps) || 0
      const puntos = Number(d.paquetes) || 0
      return {
        id: `${d.device_id}-${String(d.fecha).slice(0, 10)}`,
        deviceId: d.device_id,
        fecha: String(d.fecha).slice(0, 10),
        assetLabel: nombreCorto(a),
        dateLabel: diaChileno(d.fecha),
        distanceKm: km,
        distanceLabel: kmChileno(km),
        startTime: d.ts_ini ? new Date(d.ts_ini).getTime() : null,
        endTime: d.ts_fin ? new Date(d.ts_fin).getTime() : null,
        startLabel: hora(d.ts_ini),
        endLabel: hora(d.ts_fin),
        movingMinutes: Number(d.minutos_movimiento) || 0,
        movingLabel: minutos(d.minutos_movimiento),
        pointsCount: puntos,
        pointsLabel: `${formatearNumero(puntos)} pts`,
        parcial: Boolean(d.parcial),
        seriesIndex: i,
      }
    })
    .sort((x, y) => x.seriesIndex - y.seriesIndex || x.fecha.localeCompare(y.fecha))
}

/** La suma de las filas: lo que dicen las tarjetas de arriba. */
export const totalesDelResumen = (filas = []) => {
  const km = filas.reduce((t, f) => t + f.distanceKm, 0)
  const puntos = filas.reduce((t, f) => t + f.pointsCount, 0)
  const mov = filas.reduce((t, f) => t + f.movingMinutes, 0)
  return {
    km, kmLabel: kmChileno(km),
    puntos, puntosLabel: formatearNumero(puntos) || "0",
    movimiento: mov, movimientoLabel: minutos(mov),
    vehiculos: new Set(filas.map((f) => f.deviceId)).size,
    dias: new Set(filas.map((f) => f.fecha)).size,
  }
}

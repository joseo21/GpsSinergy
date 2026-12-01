/**
 * Visitas a geocercas: trae, arma y genera EL archivo.
 *
 * Mismo camino único que los otros informes del servidor: se genera una
 * vez, la pantalla muestra esos bytes y la descarga entrega los mismos. Y
 * el programado llama a `buildGeofenceVisitsReport` con la `respuesta` ya
 * traída por `/internal/`, así que sale idéntico al pedido a mano.
 */

import { conEquipos, periodoConVehiculos } from "../../utils/reports/vehiculosDelInforme.js"
import { formatearEmision } from "../../utils/formatoHora.js"
import {
  buildGeofenceVisitsModel,
  buildGeofenceVisitsObservations,
} from "../../utils/reports/geofenceVisits/geofenceVisitsModel.js"
import { empresaActiva } from "./empresaActiva.js"
import { etiquetaDePeriodo, nombreDeArchivo } from "./dailyKmReportService.js"

export const VERSION_BASICO = "basico"
export const VERSION_PROFESIONAL = "profesional"

const soloFecha = (v) => {
  if (!v) return ""
  if (v instanceof Date) {
    const p = (n) => String(n).padStart(2, "0")
    return `${v.getFullYear()}-${p(v.getMonth() + 1)}-${p(v.getDate())}`
  }
  return String(v).slice(0, 10)
}

/* EL ID VIAJA DESNUDO: `asset-6` y `geofence-7` son de la pantalla. */
const lista = (ids) => (ids || [])
  .map((x) => String(x).replace(/^(asset|geofence|group)-/, "")).filter(Boolean)

/*
 * Import DINÁMICO de la sesión, igual que en los otros informes:
 * `apiAuthAdapter` arrastra Vue, y el generador programado importa este
 * módulo en Node, donde Vue no está.
 */
const pedir = async (ruta) => {
  const { pedirAutenticado } = await import("../auth/apiAuthAdapter.js")
  return pedirAutenticado(ruta)
}

const consulta = ({ desde, hasta, geocercas, grupos, equipos, empresa } = {}) => {
  const q = new URLSearchParams()
  if (desde) q.set("desde", soloFecha(desde))
  if (hasta) q.set("hasta", soloFecha(hasta))
  if (geocercas?.length) q.set("geocercas", lista(geocercas).join(","))
  if (grupos?.length) q.set("grupos", lista(grupos).join(","))
  if (equipos?.length) q.set("equipos", lista(equipos).join(","))
  const id = empresa || empresaActiva()
  if (id) q.set("empresa", id)
  return q
}

/** Las geocercas --activas o no--, sus grupos y los vehículos que se ven. */
export const traerOpcionesDeVisitas = ({ empresa } = {}) =>
  pedir(`/api/informes/visitas-geocercas/opciones?${consulta({ empresa })}`)

/** Cuántos cruces y cuánto hay que calcular, ANTES de generar. */
export const estimarVisitasDeGeocercas = (pedido) =>
  pedir(`/api/informes/visitas-geocercas/estimacion?${consulta(pedido)}`)

export const traerVisitasDeGeocercas = (pedido) => {
  if (!pedido?.desde || !pedido?.hasta) throw new Error("El informe necesita un período con inicio y fin")
  return pedir(`/api/informes/visitas-geocercas?${consulta(pedido)}`)
}

export const buildGeofenceVisitsReport = async ({
  desde, hasta, geocercas = [], grupos = [], equipos = [], empresa,
  clientLabel = "", version = VERSION_PROFESIONAL,
  respuesta = null, ahora = new Date(),
} = {}) => {
  const d = respuesta
    || (await traerVisitasDeGeocercas({ desde, hasta, geocercas, grupos, equipos, empresa }))
  const model = buildGeofenceVisitsModel(d)
  const t = model.totals
  const n = (v) => Number(v || 0).toLocaleString("es-CL")

  return {
    version,
    title: "Visitas a geocercas",
    periodLabel: periodoConVehiculos(etiquetaDePeriodo(soloFecha(d.desde || desde), soloFecha(d.hasta || hasta)), d.vehiculosDelInforme),
    clientLabel,
    issuedAtLabel: formatearEmision(ahora),
    issuedAt: ahora,
    subtitle:
      `${n(t.geocercas)} ${t.geocercas === 1 ? "geocerca" : "geocercas"} · ` +
      `${n(t.visitas)} ${t.visitas === 1 ? "visita" : "visitas"}` +
      (t.recorridos ? ` · ${n(t.recorridos)} ${t.recorridos === 1 ? "recorrido" : "recorridos"} de ruta` : "") +
      ` · ${n(t.vehiculos)} ${t.vehiculos === 1 ? "vehículo" : "vehículos"}`,
    filename: nombreDeArchivo(
      "visitas_a_geocercas", soloFecha(d.desde || desde), soloFecha(d.hasta || hasta), version,
    ),
    model,
    observations: buildGeofenceVisitsObservations(model),
  }
}

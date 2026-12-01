/**
 * Viajes y detenciones: trae, arma y genera EL archivo.
 *
 * Mismo camino único que los otros informes del servidor: se genera una
 * vez, la pantalla muestra esos bytes y la descarga entrega los mismos. Y
 * el programado llama a `buildTripsStopsReport` con la `respuesta` ya
 * traída por `/internal/`, así que sale idéntico al pedido a mano.
 */

import { conEquipos, periodoConVehiculos } from "../../utils/reports/vehiculosDelInforme.js"
import { formatearEmision } from "../../utils/formatoHora.js"
import {
  PRESENTACION_DETALLE,
  PRESENTACION_RESUMEN,
  PRESENTACION_VEHICULO,
  buildTripsStopsModel,
  buildTripsStopsObservations,
  presentacionValida,
} from "../../utils/reports/tripsStops/tripsStopsModel.js"
import { empresaActiva } from "./empresaActiva.js"
import { etiquetaDePeriodo, nombreDeArchivo } from "./dailyKmReportService.js"

export const VERSION_BASICO = "basico"
export const VERSION_PROFESIONAL = "profesional"
export { PRESENTACION_DETALLE, PRESENTACION_RESUMEN, PRESENTACION_VEHICULO }

const soloFecha = (v) => {
  if (!v) return ""
  if (v instanceof Date) {
    const p = (n) => String(n).padStart(2, "0")
    return `${v.getFullYear()}-${p(v.getMonth() + 1)}-${p(v.getDate())}`
  }
  return String(v).slice(0, 10)
}

/* EL ID VIAJA DESNUDO: `asset-6` es de la pantalla. */
const lista = (ids) => (ids || []).map((x) => String(x).replace(/^asset-/, "")).filter(Boolean)

/*
 * Import DINÁMICO de la sesión, igual que en los otros informes:
 * `apiAuthAdapter` arrastra Vue, y el generador programado importa este
 * módulo en Node, donde Vue no está.
 */
const pedir = async (ruta) => {
  const { pedirAutenticado } = await import("../auth/apiAuthAdapter.js")
  return pedirAutenticado(ruta)
}

const consulta = ({ desde, hasta, equipos, empresa, presentacion } = {}) => {
  const q = new URLSearchParams()
  if (desde) q.set("desde", soloFecha(desde))
  if (hasta) q.set("hasta", soloFecha(hasta))
  if (equipos?.length) q.set("equipos", lista(equipos).join(","))
  // El servidor arma las sumas igual en las tres; la presentacion le dice
  // si el Detalle es obligatorio (y entonces si el tope de tramos manda).
  if (presentacion) q.set("presentacion", presentacionValida(presentacion))
  const id = empresa || empresaActiva()
  if (id) q.set("empresa", id)
  return q
}

/** Los vehiculos que la persona ve: lo que la programacion ofrece. */
export const traerOpcionesDeViajes = ({ empresa } = {}) =>
  pedir(`/api/informes/viajes/opciones?${consulta({ empresa })}`)

/** Cuanto hay que calcular de lo que el nocturno no cubrio, ANTES de generar. */
export const estimarViajes = (pedido) =>
  pedir(`/api/informes/viajes/estimacion?${consulta(pedido)}`)

export const traerViajes = (pedido) => {
  if (!pedido?.desde || !pedido?.hasta) throw new Error("El informe necesita un período con inicio y fin")
  return pedir(`/api/informes/viajes?${consulta(pedido)}`)
}

export const buildTripsStopsReport = async ({
  desde, hasta, equipos = [], empresa,
  clientLabel = "", version = VERSION_PROFESIONAL,
  presentacion = PRESENTACION_RESUMEN,
  respuesta = null, ahora = new Date(),
} = {}) => {
  const d = respuesta || (await traerViajes({ desde, hasta, equipos, empresa, presentacion }))
  const model = buildTripsStopsModel(d)
  const t = model.totals
  const n = (v) => Number(v || 0).toLocaleString("es-CL")

  return {
    version,
    // Decide solo el PDF: el Excel lleva siempre el detalle completo.
    presentacion: presentacionValida(presentacion),
    title: "Viajes y detenciones",
    periodLabel: periodoConVehiculos(etiquetaDePeriodo(soloFecha(d.desde || desde), soloFecha(d.hasta || hasta)), d.vehiculosDelInforme),
    clientLabel,
    issuedAtLabel: formatearEmision(ahora),
    issuedAt: ahora,
    subtitle:
      `${n(t.viajes)} ${t.viajes === 1 ? "viaje" : "viajes"} · ` +
      `${n(t.detenciones)} ${t.detenciones === 1 ? "detención" : "detenciones"} · ` +
      `${n(t.vehiculos)} ${t.vehiculos === 1 ? "vehículo" : "vehículos"}`,
    filename: nombreDeArchivo(
      "viajes_y_detenciones", soloFecha(d.desde || desde), soloFecha(d.hasta || hasta), version,
    ),
    model,
    observations: buildTripsStopsObservations(model),
  }
}

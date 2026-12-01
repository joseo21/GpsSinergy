/**
 * Eventos de reglas: trae, arma y genera EL archivo.
 *
 * Mismo camino único que los otros informes del servidor: se genera una
 * vez, la pantalla muestra esos bytes y la descarga entrega los mismos. Y
 * el programado llama a `buildRuleEventsReport` con la `respuesta` ya
 * traída por `/internal/`, así que sale idéntico al pedido a mano.
 */

import { conEquipos, periodoConVehiculos } from "../../utils/reports/vehiculosDelInforme.js"
import { formatearEmision } from "../../utils/formatoHora.js"
import {
  buildRuleEventsModel,
  buildRuleEventsObservations,
} from "../../utils/reports/ruleEvents/ruleEventsModel.js"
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

const consulta = ({ desde, hasta, reglas, equipos, empresa } = {}) => {
  const q = new URLSearchParams()
  if (desde) q.set("desde", soloFecha(desde))
  if (hasta) q.set("hasta", soloFecha(hasta))
  if (reglas?.length) q.set("reglas", lista(reglas).join(","))
  if (equipos?.length) q.set("equipos", lista(equipos).join(","))
  const id = empresa || empresaActiva()
  if (id) q.set("empresa", id)
  return q
}

/** Las reglas de la empresa --activas o no-- y los vehículos que se ven. */
export const traerOpcionesDeEventos = ({ empresa } = {}) =>
  pedir(`/api/informes/eventos-reglas/opciones?${consulta({ empresa })}`)

/** Cuántas alertas y cuántos días a calcular, ANTES de generar. */
export const estimarEventosDeReglas = (pedido) =>
  pedir(`/api/informes/eventos-reglas/estimacion?${consulta(pedido)}`)

export const traerEventosDeReglas = (pedido) => {
  if (!pedido?.desde || !pedido?.hasta) throw new Error("El informe necesita un período con inicio y fin")
  if (!pedido?.reglas?.length) throw new Error("Elegí al menos una regla")
  return pedir(`/api/informes/eventos-reglas?${consulta(pedido)}`)
}

export const buildRuleEventsReport = async ({
  desde, hasta, reglas = [], equipos = [], empresa,
  clientLabel = "", version = VERSION_PROFESIONAL,
  respuesta = null, ahora = new Date(),
} = {}) => {
  const d = respuesta || (await traerEventosDeReglas({ desde, hasta, reglas, equipos, empresa }))
  const model = buildRuleEventsModel(d)
  const t = model.totals
  const nombres = model.reglas.map((r) => r.nombre)

  return {
    version,
    title: "Eventos de reglas",
    periodLabel: periodoConVehiculos(etiquetaDePeriodo(soloFecha(d.desde || desde), soloFecha(d.hasta || hasta)), d.vehiculosDelInforme),
    clientLabel,
    issuedAtLabel: formatearEmision(ahora),
    issuedAt: ahora,
    subtitle:
      `${nombres.length} ${nombres.length === 1 ? "regla" : "reglas"} · ` +
      `${t.eventos.toLocaleString("es-CL")} ${t.eventos === 1 ? "evento" : "eventos"} · ` +
      `${t.vehiculos} ${t.vehiculos === 1 ? "vehículo" : "vehículos"}`,
    filename: nombreDeArchivo(
      "eventos_de_reglas", soloFecha(d.desde || desde), soloFecha(d.hasta || hasta), version,
    ),
    model,
    observations: buildRuleEventsObservations(model),
  }
}

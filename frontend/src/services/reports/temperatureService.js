/**
 * Temperatura de carga: trae, arma y genera EL archivo.
 *
 * Mismo camino único que los otros informes: se genera una vez, la
 * pantalla muestra esos bytes y la descarga entrega los mismos.
 */

import { conEquipos, periodoConVehiculos } from "../../utils/reports/vehiculosDelInforme.js"
import {
  formatearEmision, formatearFechaHoraCorta, partesEnChile,
} from "../../utils/formatoHora.js"
import {
  INTERVALOS_REGISTRO,
  INTERVALO_POR_DEFECTO,
  buildTemperatureObservations,
  buildTemperatureReportModel,
} from "../../utils/reports/temperature/temperatureReportModel.js"
import { nombreDeArchivo } from "./dailyKmReportService.js"
import { empresaActiva } from "./empresaActiva.js"

const n1 = (valor) =>
  new Intl.NumberFormat("es-CL", {
    minimumFractionDigits: 1, maximumFractionDigits: 1,
  }).format(Number(valor) || 0)

const n0 = (valor) =>
  new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 }).format(Number(valor) || 0)

export const VERSION_BASICO = "basico"
export const VERSION_PROFESIONAL = "profesional"

/* El piso de la excursión que ofrece el formulario. */
export const PISOS_DE_EXCURSION = [0, 5, 10, 15, 30, 60]
export const PISO_POR_DEFECTO = 15

export { INTERVALOS_REGISTRO, INTERVALO_POR_DEFECTO }

/*
 * EL TIPO DE REPORTE, en el resumen de la primera página.
 *
 * Es el nombre con el que el cliente conoce este informe en la
 * plataforma que venía usando. Se copia literal a propósito: quien
 * recibe el PDF tiene que reconocer el documento sin que nadie se lo
 * explique.
 */
export const TIPO_DE_REPORTE = "Control y trazabilidad de temperatura"

export const hoyEnChile = (ahora = new Date()) => {
  const p = partesEnChile(ahora)
  return p ? `${p.year}-${p.month}-${p.day}` : ""
}

/* "2026-10-02" -> "02-10-2026". La fecha de la base YA es un dia de
 * Chile: pasarla por `new Date()` la toma como medianoche UTC, que aca
 * es el dia anterior a las 21:00. */
const fechaDeDia = (v) => {
  const texto = String(v || "").slice(0, 10)
  const [a, m, d] = texto.split("-")

  return a && m && d ? `${d}-${m}-${a}` : texto
}

const soloFecha = (v) => {
  if (!v) return ""
  if (v instanceof Date) {
    const p = (n) => String(n).padStart(2, "0")
    return `${v.getFullYear()}-${p(v.getMonth() + 1)}-${p(v.getDate())}`
  }
  return String(v).slice(0, 10)
}

export const traerTemperatura = async ({
  desde, hasta, minimo = null, maximo = null, piso = PISO_POR_DEFECTO,
  intervalo = INTERVALO_POR_DEFECTO, empresa, equipos = [],
} = {}) => {
  const d1 = soloFecha(desde)
  const d2 = soloFecha(hasta)
  if (!d1 || !d2) throw new Error("El informe necesita un período con inicio y fin")

  const query = new URLSearchParams({
    desde: d1, hasta: d2, piso: String(piso), intervalo: String(intervalo),
  })
  /*
   * El rango viaja SOLO si están los dos. Un mínimo sin máximo no es
   * medio rango: es un pedido incompleto, y el servidor lo rechaza en
   * vez de completarlo por su cuenta.
   */
  if (minimo !== null && minimo !== undefined && minimo !== ""
      && maximo !== null && maximo !== undefined && maximo !== "") {
    query.set("minimo", String(minimo))
    query.set("maximo", String(maximo))
  }
  const id = empresa || empresaActiva()
  if (id) query.set("empresa", id)
  conEquipos(query, equipos)

  const { pedirAutenticado } = await import("../auth/apiAuthAdapter.js")

  return pedirAutenticado(`/api/informes/temperatura?${query}`)
}

export const buildTemperatureReport = async ({
  desde, hasta, minimo = null, maximo = null, piso = PISO_POR_DEFECTO,
  intervalo = INTERVALO_POR_DEFECTO, empresa, equipos = [],
  grupo = "",
  clientLabel = "", version = VERSION_PROFESIONAL,
  respuesta = null, ahora = new Date(),
} = {}) => {
  const d = respuesta
    || (await traerTemperatura({
      desde, hasta, minimo, maximo, piso, intervalo, empresa, equipos,
    }))

  const model = buildTemperatureReportModel({
    vehiculos: d.vehiculos || [],
    sondas: d.sondas || [],
    horas: d.horas || [],
    excursiones: d.excursiones || [],
    puertas: d.puertas || {},
    umbrales: d.umbrales || null,
    rangoPedido: d.rangoPedido || null,
    desde: d.desde || desde,
    hasta: d.hasta || hasta,
    intervalos: d.intervalos || null,
  })

  const t = model.totals
  const pedidoHasta = soloFecha(d.hasta || hasta)
  const incluyeDiaEnCurso = Boolean(pedidoHasta) && pedidoHasta >= hoyEnChile(ahora)

  return {
    version,
    incluyeDiaEnCurso,
    title: "Temperatura de carga",
    /*
     * EL PERIODO EN dd-mm-aaaa, y no "2 de octubre de 2026 al 8 de
     * octubre de 2026" como el resto de los informes. En este informe
     * TODA fecha va en dd-mm-aaaa y 24 horas: es la correccion del
     * tercer defecto del informe que el cliente ya conoce, que las da
     * en UTC y en formato estadounidense, y media correccion --el
     * cuerpo en un formato y el encabezado en otro-- no es ninguna.
     */
    periodLabel: periodoConVehiculos(`${fechaDeDia(d.desde || desde)} al ${fechaDeDia(d.hasta || hasta)}`, d.vehiculosDelInforme),
    clientLabel,
    issuedAtLabel: formatearEmision(ahora),
    /*
     * LA HORA DE GENERACIÓN, dd-mm-aaaa y 24 horas, hora de Chile.
     *
     * Sale del instante del informe y no de un `new Date()` adentro del
     * dibujo: la vista previa y la descarga son los MISMOS bytes, y con
     * el reloj leído dos veces se separan por los segundos que haya
     * entre un render y el otro.
     */
    generadoLabel: formatearFechaHoraCorta(ahora),
    tipoLabel: TIPO_DE_REPORTE,
    /*
     * LAS DOS FECHAS DEL RESUMEN, con la hora del primer y del ultimo
     * intervalo de la grilla. Salen de la grilla y no del pedido: si el
     * informe incluye el dia en curso, el ultimo intervalo es el que
     * cerro hace un rato y no la medianoche que todavia no llego.
     */
    desdeLabel: model.intervalo.desde || fechaDeDia(d.desde || desde),
    hastaLabel: model.intervalo.hasta || fechaDeDia(d.hasta || hasta),
    intervaloLabel: `${model.intervalo.minutos} minutos`,
    marcas: (d.intervalos || {}).marcas || [],
    issuedAt: ahora,
    /*
     * EL ALCANCE, en el encabezado: este informe cubre SOLO los
     * vehículos con sonda de temperatura de carga. Sin eso se lee como
     * si la flota entera estuviera medida.
     */
    subtitle:
      `${t.vehiculos} ${t.vehiculos === 1 ? "vehículo" : "vehículos"} con sonda · ` +
      `${t.sondas} ${t.sondas === 1 ? "sonda" : "sondas"} · ` +
      `${n0(t.horasConDato)} h medidas` +
      (t.pctDentro !== null ? ` · ${n1(t.pctDentro)}% dentro de rango` : "") +
      (grupo ? ` · grupo: ${grupo}` : ""),
    filename: nombreDeArchivo(
      "temperatura_carga", d.desde || desde, d.hasta || hasta, version,
    ),
    model,
    observations: [
      // El día en curso lo avisa `notasDe` del PDF, que lo muestran las
      // DOS versiones. Repetirlo acá lo imprimía dos veces seguidas en
      // el profesional, que es el único que suma las observaciones.
      ...(t.sondas === 0
        ? ["Ninguno de los vehículos de la empresa reportó sonda de temperatura " +
           "de carga en el período."]
        : []),
      ...buildTemperatureObservations(model),
    ],
  }
}

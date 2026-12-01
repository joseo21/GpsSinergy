/**
 * Consumo de combustible: trae, arma y genera EL archivo.
 *
 * Mismo camino unico que los otros informes: se genera una vez, la
 * pantalla muestra esos bytes y la descarga entrega los mismos.
 */

import { conEquipos, periodoConVehiculos } from "../../utils/reports/vehiculosDelInforme.js"
import { formatearEmision, partesEnChile } from "../../utils/formatoHora.js"
import {
  buildFuelObservations,
  buildFuelReportModel,
} from "../../utils/reports/fuel/fuelReportModel.js"
import { etiquetaDePeriodo, nombreDeArchivo } from "./dailyKmReportService.js"
import { empresaActiva } from "./empresaActiva.js"

/* es-CL: "3.574,3" y no "3574.3". El subtitulo lo lee un cliente. */
const n1 = (valor) =>
  new Intl.NumberFormat("es-CL", {
    minimumFractionDigits: 1, maximumFractionDigits: 1,
  }).format(Number(valor) || 0)

const n2 = (valor) =>
  new Intl.NumberFormat("es-CL", {
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).format(Number(valor) || 0)

export const VERSION_BASICO = "basico"
export const VERSION_PROFESIONAL = "profesional"

export const hoyEnChile = (ahora = new Date()) => {
  const p = partesEnChile(ahora)
  return p ? `${p.year}-${p.month}-${p.day}` : ""
}

const soloFecha = (v) => {
  if (!v) return ""
  if (v instanceof Date) {
    const p = (n) => String(n).padStart(2, "0")
    return `${v.getFullYear()}-${p(v.getMonth() + 1)}-${p(v.getDate())}`
  }
  return String(v).slice(0, 10)
}

export const traerConsumo = async ({ desde, hasta, precio = null, empresa, equipos = [] } = {}) => {
  const d1 = soloFecha(desde)
  const d2 = soloFecha(hasta)
  if (!d1 || !d2) throw new Error("El informe necesita un período con inicio y fin")

  const query = new URLSearchParams({ desde: d1, hasta: d2 })
  // Vacio = sin costo, solo litros. Cero no es "sin precio": es un precio.
  if (precio) query.set("precio", String(precio))
  const id = empresa || empresaActiva()
  if (id) query.set("empresa", id)
  conEquipos(query, equipos)

  /*
   * Import DINAMICO: `apiAuthAdapter` arrastra Vue, y el generador de
   * informes programados importa este modulo en Node, donde Vue no esta
   * instalado. El generador trae los datos por `/internal/`, pero igual
   * tiene que poder cargar el modulo.
   */
  const { pedirAutenticado } = await import("../auth/apiAuthAdapter.js")

  return pedirAutenticado(`/api/informes/consumo?${query}`)
}

export const buildFuelReport = async ({
  desde, hasta, precio = null, empresa, equipos = [],
  grupo = "",
  clientLabel = "", version = VERSION_PROFESIONAL,
  respuesta = null, ahora = new Date(),
} = {}) => {
  const d = respuesta || (await traerConsumo({ desde, hasta, precio, empresa, equipos }))

  const model = buildFuelReportModel({
    dias: d.dias || [],
    vehiculos: d.vehiculos || [],
    eventos: d.eventos || [],
    sinNivel: d.sinNivel || {},
    umbrales: d.umbrales || null,
    desde: d.desde || desde,
    hasta: d.hasta || hasta,
    // El periodo anterior entra CRUDO: el modelo lo restringe a los
    // vehiculos que estan en los dos periodos, que es lo unico que se
    // puede comparar. Pasarle un total ya calculado afuera impediria eso.
    anteriorDias: d.anterior?.dias || null,
    precio: d.precio || null,
  })

  const t = model.totals
  const pedidoHasta = soloFecha(d.hasta || hasta)
  const incluyeDiaEnCurso = Boolean(pedidoHasta) && pedidoHasta >= hoyEnChile(ahora)

  return {
    version,
    incluyeDiaEnCurso,
    title: "Consumo de combustible",
    periodLabel: periodoConVehiculos(etiquetaDePeriodo(d.desde || desde, d.hasta || hasta), d.vehiculosDelInforme),
    clientLabel,
    issuedAtLabel: formatearEmision(ahora),
    issuedAt: ahora,
    /*
     * LOS FILTROS Y EL ALCANCE, en el encabezado: este informe cubre
     * SOLO los vehiculos con contador CAN, y un informe de consumo que
     * no dice eso se lee como si la flota entera estuviera medida.
     */
    subtitle:
      `${t.assets} ${t.assets === 1 ? "vehículo" : "vehículos"} con medición CAN · ` +
      `${n1(t.litros)} L · ${n1(t.km)} km` +
      (t.rendimiento !== null ? ` · ${n2(t.rendimiento)} km/L` : "") +
      (grupo ? ` · grupo: ${grupo}` : ""),
    filename: nombreDeArchivo(
      "consumo_combustible", d.desde || desde, d.hasta || hasta, version,
    ),
    model,
    observations: [
      ...(incluyeDiaEnCurso
        ? ["El día de hoy está incluido y va a seguir sumando consumo hasta " +
           "que cierre, así que su cifra todavía no es la definitiva."]
        : []),
      ...(t.assets === 0
        ? ["Ninguno de los vehículos de la empresa reportó contador de " +
           "combustible por CAN en el período, así que no hay litros que informar."]
        : []),
      ...buildFuelObservations(model),
    ],
  }
}

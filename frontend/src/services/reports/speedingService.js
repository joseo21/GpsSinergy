/**
 * Excesos de velocidad: trae, arma y genera EL archivo.
 *
 * Mismo camino unico que el kilometraje: se genera una vez, la pantalla
 * muestra esos bytes y la descarga entrega los mismos.
 */

import { conEquipos, periodoConVehiculos } from "../../utils/reports/vehiculosDelInforme.js"
import { formatearEmision } from "../../utils/formatoHora.js"
import {
  buildSpeedingModel,
  buildSpeedingObservations,
} from "../../utils/reports/speeding/speedingModel.js"
import { empresaActiva } from "./empresaActiva.js"
import { etiquetaDePeriodo, nombreDeArchivo } from "./dailyKmReportService.js"

export const VERSION_BASICO = "basico"
export const VERSION_PROFESIONAL = "profesional"

/* Las unicas duraciones que acepta la API. La pantalla ofrece estas. */
export const DURACIONES = [
  { valor: 0, etiqueta: "Sin mínimo" },
  { valor: 30, etiqueta: "30 segundos" },
  { valor: 60, etiqueta: "1 minuto" },
  { valor: 120, etiqueta: "2 minutos" },
  { valor: 300, etiqueta: "5 minutos" },
]

const soloFecha = (v) => {
  if (!v) return ""
  if (v instanceof Date) {
    const p = (n) => String(n).padStart(2, "0")
    return `${v.getFullYear()}-${p(v.getMonth() + 1)}-${p(v.getDate())}`
  }
  return String(v).slice(0, 10)
}

export const traerExcesos = async ({ desde, hasta, limite, duracion = 30, empresa, equipos = [] } = {}) => {
  const d1 = soloFecha(desde)
  const d2 = soloFecha(hasta)
  if (!d1 || !d2) throw new Error("El informe necesita un período con inicio y fin")

  const query = new URLSearchParams({ desde: d1, hasta: d2, duracion: String(duracion) })
  // Sin `limite` la API usa los configurados por tipo de vehiculo.
  if (limite) query.set("limite", String(limite))
  const id = empresa || empresaActiva()
  if (id) query.set("empresa", id)
  conEquipos(query, equipos)

  /*
   * Import DINAMICO y no arriba del archivo. `apiAuthAdapter` arrastra Vue,
   * y el generador de reportes programados importa este modulo en Node,
   * donde Vue no esta instalado: un import estatico lo tiraba con
   * "Cannot find package 'vue'". El generador trae los datos por
   * `/internal/` y nunca llama a esta funcion, pero igual tenia que poder
   * cargar el modulo.
   */
  const { pedirAutenticado } = await import("../auth/apiAuthAdapter.js")

  return pedirAutenticado(`/api/informes/excesos?${query}`)
}

export const buildSpeedingReport = async ({
  desde, hasta, limite = null, duracion = 30, empresa, equipos = [],
  clientLabel = "", version = VERSION_PROFESIONAL,
  respuesta = null, ahora = new Date(),
} = {}) => {
  const d = respuesta || (await traerExcesos({ desde, hasta, limite, duracion, empresa, equipos }))

  const model = buildSpeedingModel({
    excesos: d.excesos || [],
    desde: d.desde || desde,
    hasta: d.hasta || hasta,
    parametros: d.parametros || { limite, duracion },
    sinTipo: d.sinTipo || [],
  })

  const t = model.totals

  return {
    version,
    title: "Excesos de velocidad",
    periodLabel: periodoConVehiculos(etiquetaDePeriodo(soloFecha(d.desde || desde), soloFecha(d.hasta || hasta)), d.vehiculosDelInforme),
    clientLabel,
    issuedAtLabel: formatearEmision(ahora),
    // La fecha de emision tambien como instante, no solo como texto: el
    // libro de Excel la escribe en sus metadatos, y con `new Date()` ahi
    // adentro el mismo informe generado dos veces da archivos distintos.
    // Un artefacto no determinista no se puede comparar, y compararlo es
    // como se encontro que al programado le faltaba el logo.
    issuedAt: ahora,
    subtitle:
      `${t.total} ${t.total === 1 ? "exceso" : "excesos"} · ` +
      `${t.grave} grave${t.grave === 1 ? "" : "s"} · ${t.vehiculos} ` +
      `${t.vehiculos === 1 ? "vehículo" : "vehículos"}`,
    filename: nombreDeArchivo(
      "excesos_velocidad", soloFecha(d.desde || desde), soloFecha(d.hasta || hasta), version,
    ),
    model,
    observations: buildSpeedingObservations(model),
    // Cuando el periodo sale de la ventana en linea no hay parametros que
    // elegir, y el informe tiene que decir por que.
    aviso: d.avisoFueraDeLinea || null,
  }
}

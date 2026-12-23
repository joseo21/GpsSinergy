/**
 * Kilometraje diario: arma el informe y lo exporta.
 *
 * Dos versiones que el usuario elige:
 *
 *   basico        una fila por dia y vehiculo, con direcciones y
 *                 subtotales. Es el listado.
 *   profesional   el informe de cliente, con indicadores, graficos,
 *                 calendario y hallazgos.
 *
 * Las dos leen EL MISMO modelo. Que la version profesional recalculara
 * algo por su cuenta seria la forma de que el total del listado y el de
 * la portada no coincidan.
 */

import { periodoConVehiculos } from "../../utils/reports/vehiculosDelInforme.js"
import {
  buildDailySummaryModel,
  buildObservations,
} from "../../utils/reports/daily/dailySummaryModel.js"
import { formatearEmision } from "../../utils/formatoHora.js"
import { traerResumenDiario } from "./dailySummaryService.js"

export const VERSION_BASICO = "basico"
export const VERSION_PROFESIONAL = "profesional"

const MESES_LARGOS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
]

const etiquetaDeFecha = (clave) => {
  const [a, m, d] = String(clave).split("-")
  return `${Number(d)} de ${MESES_LARGOS[Number(m) - 1]} de ${a}`
}

export const etiquetaDePeriodo = (desde, hasta) => {
  if (!desde || !hasta) return ""
  return desde === hasta
    ? etiquetaDeFecha(desde)
    : `${etiquetaDeFecha(desde)} al ${etiquetaDeFecha(hasta)}`
}

/* La fecha de emision sale del formateador unico: hora de Chile siempre. */
export const emitidoAhora = (ahora = new Date()) => formatearEmision(ahora)

/*
 * El nombre con que se guarda. Lleva LAS DOS fechas: un archivo que dice
 * solo la de inicio no se distingue de otro del mismo dia con otro rango,
 * y asi es como terminan tres informes distintos con el mismo nombre en
 * la carpeta de descargas.
 */
export const nombreDeArchivo = (base, desde, hasta, version) =>
  `${base}_${version}_${desde}_${hasta}`

/**
 * Trae los datos y arma el informe.
 *
 * `resumenes` permite pasar las filas ya traidas (lo usan las pruebas y
 * el generador programado, que no tiene sesion de navegador).
 */
export const buildDailyKmReport = async ({
  desde,
  hasta,
  empresa,
  clientLabel = "",
  version = VERSION_PROFESIONAL,
  resumenes = null,
  // Los vehiculos ELEGIDOS (sin eleccion, todos los que se ven), y para el
  // programado --que trae las filas por `/internal/`-- cuantos son.
  equipos = [],
  vehiculosDelInforme,
  // Los consultados sin ningun dato en el periodo (el programado los trae
  // por `/internal/`; la pantalla, en la misma respuesta).
  sinDatos = [],
  assets = [],
  ahora = new Date(),
} = {}) => {
  const datos = resumenes
    ? { desde, hasta, filas: resumenes, calculadoAlVuelo: [], vehiculosDelInforme, sinDatos }
    : await traerResumenDiario({ desde, hasta, empresa, equipos })

  const model = buildDailySummaryModel({
    resumenes: datos.filas,
    sinDatos: datos.sinDatos || [],
    desde: datos.desde,
    hasta: datos.hasta,
    assets,
  })

  return {
    version,
    title: "Kilometraje diario",
    periodLabel: periodoConVehiculos(etiquetaDePeriodo(datos.desde, datos.hasta), datos.vehiculosDelInforme),
    clientLabel,
    issuedAtLabel: emitidoAhora(ahora),
    // La fecha de emision tambien como instante, no solo como texto: el
    // libro de Excel la escribe en sus metadatos, y con `new Date()` ahi
    // adentro el mismo informe generado dos veces da archivos distintos.
    // Un artefacto no determinista no se puede comparar, y compararlo es
    // como se encontro que al programado le faltaba el logo.
    issuedAt: ahora,
    subtitle:
      `${model.totals.assets} ${model.totals.assets === 1 ? "vehículo" : "vehículos"} · ` +
      `${model.totals.moved} con recorrido · ${model.totals.days} ` +
      `${model.totals.days === 1 ? "día" : "días"}`,
    filename: nombreDeArchivo("kilometraje_diario", datos.desde, datos.hasta, version),
    model,
    observations: buildObservations(model),
    calculadoAlVuelo: datos.calculadoAlVuelo,
  }
}

/*
 * La generacion del archivo vive en `dailyKmArtifacts.js`, y la pantalla y
 * la descarga usan ESOS bytes. Este modulo arma el informe; no dibuja.
 *
 * Antes habia aca un `buildDailyKmPdfDoc` y un `exportDailyKmExcel` que
 * generaban por su cuenta, mientras la pantalla mostraba una tabla armada
 * aparte. Dos caminos que hay que mantener iguales a mano terminan
 * distintos: la pantalla mostraba 100 filas y el archivo 573.
 */

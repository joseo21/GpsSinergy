/**
 * Los dos informes nuevos, de punta a punta.
 *
 * Junta las tres piezas: el modelo (cuentas puras), las imagenes (mapa y
 * grafico, que necesitan canvas) y el dibujo del PDF. Cada una se puede
 * mirar por separado; esto solo las ordena.
 *
 * jspdf y chart.js se cargan a pedido: pesan mas que la pantalla entera
 * y un informe se pide de vez en cuando.
 */

import {
  buildRouteReportMetrics,
  buildSpeedRanges,
  buildStops,
  normalizeRoutePoints,
} from "../../utils/reports/route/routeReportModel.js"
import { buildRouteSpeedMapImage } from "../../utils/reports/route/routeSpeedMapImage.js"
import {
  asignarVelocidades,
  snapRouteToStreets,
} from "../../utils/reports/route/routeStreetSnapping.js"
import {
  buildDailyMileageModel,
  buildPeriodComparison,
  buildPreviousPeriod,
} from "../../utils/reports/route/dailyMileageModel.js"
import { identificacionDeActivo, nombreDeActivo } from "../../utils/reports/route/assetLabels.js"
import { resolveReverseGeocodedSources } from "../location/reverseGeocodingService.js"
import { downloadBlob } from "../itinerarios/itineraryExportFormatUtils.js"
import { formatearFecha, formatearHoraCorta } from "../../utils/formatoHora.js"

/* Fecha y hora salen del formateador unico: 24 horas y hora de Chile. */

/** Cuantas detenciones se geocodifican: cada una es una llamada de red. */
const MAX_DIRECCIONES = 25

const etiquetaDePeriodo = (desde, hasta) => {
  const inicio = new Date(`${String(desde).slice(0, 10)}T00:00:00`)
  const fin = new Date(`${String(hasta).slice(0, 10)}T00:00:00`)

  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fin.getTime())) return ""

  return inicio.getTime() === fin.getTime()
    ? formatearFecha(inicio)
    : `${formatearFecha(inicio)} — ${formatearFecha(fin)}`
}

const nombreDeArchivo = (prefijo, etiqueta, desde) => {
  const limpio = String(etiqueta || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()

  return `${prefijo}${limpio ? `-${limpio}` : ""}-${String(desde).slice(0, 10)}`
}

/**
 * Las direcciones de las detenciones.
 *
 * Se resuelven despues de calcular y no durante: geocodificar es red, y
 * mezclarlo con el calculo obligaria a que todo el modelo sea asincrono
 * para algo que es decoracion del informe. Si falla, quedan las
 * coordenadas, que siguen siendo una ubicacion.
 */
const resolverDirecciones = async (detenciones) => {
  const aResolver = detenciones.slice(0, MAX_DIRECCIONES)

  if (!aResolver.length) return detenciones

  try {
    const resueltas = await resolveReverseGeocodedSources(
      aResolver.map((detencion) => ({ ...detencion, address: "" })),
      { limit: MAX_DIRECCIONES },
    )

    return detenciones.map((detencion, indice) => {
      return indice < resueltas.length
        ? { ...detencion, address: resueltas[indice]?.address || "" }
        : detencion
    })
  } catch {
    return detenciones
  }
}

/**
 * El grafico de velocidad en el tiempo, con la maxima anotada.
 *
 * Se dibuja aca y no en un componente porque el informe se puede pedir
 * sin que la pantalla del grafico exista.
 */
const construirGraficoDeVelocidad = async (puntos, maximo) => {
  if (puntos.length < 2 || typeof document === "undefined") return ""

  try {
    const modulo = await import("chart.js/auto")
    const Chart = modulo.default || modulo.Chart
    const canvas = document.createElement("canvas")

    canvas.width = 1400
    canvas.height = 420

    const contexto = canvas.getContext("2d")

    contexto.fillStyle = "#ffffff"
    contexto.fillRect(0, 0, canvas.width, canvas.height)

    // Con miles de puntos la linea se vuelve una mancha y el PNG pesa de
    // mas: se muestrea, pero el punto mas rapido se conserva siempre.
    const paso = Math.max(1, Math.ceil(puntos.length / 600))
    const muestra = puntos.filter((punto, indice) => indice % paso === 0 || punto === maximo)

    const chart = new Chart(canvas, {
      type: "line",
      data: {
        labels: muestra.map((punto) => formatearHoraCorta(punto.fecha)),
        datasets: [
          {
            data: muestra.map((punto) => Math.round(punto.speed)),
            borderColor: "#2f6fd0",
            backgroundColor: "rgba(47, 111, 208, 0.12)",
            borderWidth: 1.6,
            pointRadius: muestra.map((punto) => (punto === maximo ? 5 : 0)),
            pointBackgroundColor: "#ff6600",
            pointBorderColor: "#ffffff",
            pointBorderWidth: 2,
            fill: true,
            tension: 0.25,
          },
        ],
      },
      options: {
        responsive: false,
        animation: false,
        devicePixelRatio: 1,
        plugins: { legend: { display: false } },
        scales: {
          x: {
            grid: { display: false },
            ticks: { maxTicksLimit: 12, color: "#64748b", font: { size: 16, weight: "700" } },
          },
          y: {
            beginAtZero: true,
            grid: { color: "#e6ebf3" },
            ticks: { color: "#64748b", font: { size: 16, weight: "700" } },
          },
        },
      },
      plugins: [
        {
          id: "etiquetaDeMaxima",
          afterDatasetsDraw(instancia) {
            const indice = muestra.indexOf(maximo)

            if (indice === -1) return

            const punto = instancia.getDatasetMeta(0).data[indice]

            if (!punto) return

            const { ctx } = instancia
            const texto = `${Math.round(maximo.speed)} km/h`

            ctx.save()
            ctx.font = "700 18px system-ui, sans-serif"
            ctx.textAlign = "center"
            ctx.fillStyle = "#ff6600"
            ctx.fillText(texto, punto.x, Math.max(20, punto.y - 14))
            ctx.restore()
          },
        },
      ],
    })

    try {
      chart.update("none")

      return chart.toBase64Image("image/png", 1)
    } finally {
      chart.destroy()
    }
  } catch {
    return ""
  }
}

export const buildRouteDetailReport = async ({ asset, points = [], dateFrom, dateTo } = {}) => {
  const puntos = normalizeRoutePoints(points)
  const metrics = buildRouteReportMetrics(puntos)
  const speedRanges = buildSpeedRanges(puntos)
  const stops = await resolverDirecciones(buildStops(puntos))

  const etiqueta = nombreDeActivo(asset)
  const periodo = etiquetaDePeriodo(dateFrom, dateTo)
  const conRegistros = metrics.firstAt
    ? `Registros GPS desde ${formatearHoraCorta(metrics.firstAt)} del ${formatearFecha(metrics.firstAt)} hasta ${formatearHoraCorta(metrics.lastAt)} del ${formatearFecha(metrics.lastAt)}.`
    : "Sin registros GPS en el período consultado."

  /*
   * El trazado se ajusta a las calles antes de dibujarlo. Si OSRM no
   * pudo con algun tramo, ese pedazo queda en linea recta y el informe lo
   * dice: degradar en silencio seria mentir sobre la precision del mapa.
   */
  const ajuste = await snapRouteToStreets(puntos)
  const trazado = ajuste.snapped ? asignarVelocidades(ajuste.points, puntos) : puntos

  const [mapImage, speedChartImage] = await Promise.all([
    buildRouteSpeedMapImage(puntos, { track: trazado }),
    construirGraficoDeVelocidad(puntos, metrics.topSpeedPoint),
  ])

  const avisoDeTrazado = (() => {
    if (!ajuste.snapped)
      return "No se pudo ajustar a calles: el trazado une los puntos GPS en línea recta."

    const partes = []

    if (ajuste.failedSegments) {
      partes.push(
        `${ajuste.failedSegments} de ${ajuste.requests} tramos no se pudieron ajustar y quedaron en línea recta`,
      )
    }

    if (ajuste.skippedJumps) {
      partes.push(
        `${ajuste.skippedJumps} ${ajuste.skippedJumps === 1 ? "salto largo sin reportes" : "saltos largos sin reportes"} se dibujan rectos`,
      )
    }

    return partes.join(" · ")
  })()

  const LOG_MAXIMO = 200
  const bitacora = puntos.map((punto) => ({
    fecha: punto.fecha,
    speed: punto.speed,
    lat: punto.lat,
    lng: punto.lng,
    isTopSpeed: punto === metrics.topSpeedPoint,
  }))

  /*
   * La bitacora completa de un dia son miles de filas y doscientas
   * paginas de PDF, que no se leen ni se imprimen. Se muestran las
   * primeras y se dice cuantas hay: el detalle completo es trabajo del
   * Excel, que para eso se puede filtrar y ordenar.
   *
   * La fila de la velocidad maxima se conserva aunque caiga fuera del
   * tope: es el dato que el resto del informe viene anunciando.
   */
  const logRecortado = bitacora.slice(0, LOG_MAXIMO)
  const maximaAdentro = logRecortado.some((fila) => fila.isTopSpeed)
  const filaMaxima = bitacora.find((fila) => fila.isTopSpeed)

  if (!maximaAdentro && filaMaxima) logRecortado.push(filaMaxima)

  return {
    title: "Informe de recorrido",
    assetLabel: etiqueta,
    assetIdentity: identificacionDeActivo(asset),
    trackNotice: avisoDeTrazado,
    logTotal: bitacora.length,
    logLimit: LOG_MAXIMO,
    periodLabel: periodo,
    subtitle: `${identificacionDeActivo(asset)} · Período consultado ${periodo}. ${conRegistros}`,
    filename: nombreDeArchivo("recorrido", etiqueta, dateFrom),
    metrics,
    speedRanges,
    stops,
    log: logRecortado,
    mapImage,
    speedChartImage,
  }
}

/**
 * `report` es el informe que la vista previa ya armo.
 *
 * Recalcularlo aca era pedirle a OSRM el mismo recorrido dos veces,
 * geocodificar las mismas detenciones dos veces y dibujar el mapa dos
 * veces -- y sobre todo era dejar abierta la puerta a que la pantalla y
 * el PDF salieran distintos. Exportar es imprimir lo que se esta viendo.
 */
export const exportRouteDetailPdf = async ({ report: informePrevio, ...opciones } = {}) => {
  const report = informePrevio || (await buildRouteDetailReport(opciones))
  const [{ jsPDF }, { autoTable }, { renderRouteDetailPdf }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    import("../itinerarios/routeDetailPdf.js"),
  ])

  const doc = await renderRouteDetailPdf({ jsPDF, autoTable, report })

  doc.save(`${report.filename}.pdf`)

  return report
}

/* Navy y naranja de la marca. Cada grafico lleva UNA serie, asi que no
 * hay pares de color que distinguir: el color identifica al grafico, no
 * a una categoria dentro de el. */
const NAVY = "#102372"
const NARANJA = "#ff6600"
const TINTA = "#64748b"

const conCanvas = async (ancho, alto, dibujar) => {
  if (typeof document === "undefined") return ""

  try {
    const modulo = await import("chart.js/auto")
    const Chart = modulo.default || modulo.Chart
    const canvas = document.createElement("canvas")

    canvas.width = ancho
    canvas.height = alto

    const contexto = canvas.getContext("2d")

    contexto.fillStyle = "#ffffff"
    contexto.fillRect(0, 0, ancho, alto)

    const chart = dibujar(Chart, canvas)

    try {
      chart.update("none")

      return chart.toBase64Image("image/png", 1)
    } finally {
      chart.destroy()
    }
  } catch (error) {
    console.error("[informe] no se pudo dibujar el gráfico:", error)

    return ""
  }
}

/* La etiqueta encima de cada barra: el numero exacto, sin obligar a
 * estimarlo contra la grilla. */
const etiquetasArriba = (formato) => ({
  id: "etiquetasArriba",
  afterDatasetsDraw(instancia) {
    const { ctx } = instancia

    instancia.getDatasetMeta(0).data.forEach((barra, indice) => {
      const valor = instancia.data.datasets[0].data[indice]

      if (!valor) return

      ctx.save()
      ctx.font = "700 15px system-ui, sans-serif"
      ctx.textAlign = "center"
      ctx.fillStyle = TINTA
      ctx.fillText(formato(valor), barra.x, barra.y - 7)
      ctx.restore()
    })
  },
})

const etiquetasALaDerecha = (formato) => ({
  id: "etiquetasALaDerecha",
  afterDatasetsDraw(instancia) {
    const { ctx } = instancia

    instancia.getDatasetMeta(0).data.forEach((barra, indice) => {
      const valor = instancia.data.datasets[0].data[indice]

      if (!valor) return

      ctx.save()
      ctx.font = "700 15px system-ui, sans-serif"
      ctx.textAlign = "left"
      ctx.textBaseline = "middle"
      ctx.fillStyle = TINTA
      ctx.fillText(formato(valor), barra.x + 8, barra.y)
      ctx.restore()
    })
  },
})

const ejes = (horizontal = false) => ({
  [horizontal ? "y" : "x"]: {
    grid: { display: false },
    ticks: { color: TINTA, font: { size: 15, weight: "700" }, autoSkip: false },
  },
  [horizontal ? "x" : "y"]: {
    beginAtZero: true,
    grid: { color: "#e6ebf3" },
    ticks: { color: TINTA, font: { size: 14, weight: "700" } },
    // El maximo se estira para que la etiqueta del valor no quede
    // pisando el borde del lienzo.
    grace: "12%",
  },
})

const km1 = (valor) => `${Number(valor).toLocaleString("es-CL", { maximumFractionDigits: 1 })} km`

/** La tendencia: cuanto recorrio TODA la flota cada dia del periodo. */
const construirGraficoDeTendencia = (modelo) => {
  const dias = modelo.fleetKmPerDay

  if (dias.length < 2) return ""

  return conCanvas(1400, 420, (Chart, canvas) => {
    return new Chart(canvas, {
      type: "bar",
      data: {
        labels: dias.map((dia) => `${dia.weekday} ${dia.label}`),
        datasets: [
          {
            data: dias.map((dia) => Number(dia.km.toFixed(1))),
            backgroundColor: NAVY,
            borderRadius: 4,
            maxBarThickness: 64,
          },
        ],
      },
      options: {
        responsive: false,
        animation: false,
        devicePixelRatio: 1,
        layout: { padding: { top: 26 } },
        plugins: { legend: { display: false } },
        scales: ejes(),
      },
      plugins: [etiquetasArriba(km1)],
    })
  })
}

/** El ranking: quien recorrio mas. Diez filas, que es lo que se lee. */
const construirGraficoDeRanking = (modelo) => {
  const top = modelo.rows.slice(0, 10)

  if (top.length < 2) return ""

  return conCanvas(1400, Math.max(320, 70 + top.length * 46), (Chart, canvas) => {
    return new Chart(canvas, {
      type: "bar",
      data: {
        labels: top.map((fila) => fila.label),
        datasets: [
          {
            data: top.map((fila) => Number(fila.totalKm.toFixed(1))),
            backgroundColor: NARANJA,
            borderRadius: 4,
            maxBarThickness: 26,
          },
        ],
      },
      options: {
        indexAxis: "y",
        responsive: false,
        animation: false,
        devicePixelRatio: 1,
        layout: { padding: { right: 130 } },
        plugins: { legend: { display: false } },
        scales: ejes(true),
      },
      plugins: [etiquetasALaDerecha(km1)],
    })
  })
}

/**
 * El informe completo de kilometraje.
 *
 * Es asincrono porque dibuja: la pantalla, el PDF y el Excel muestran
 * las MISMAS imagenes, calculadas una sola vez aca. Que cada salida
 * arme su propio grafico es como terminaron siendo distintos el informe
 * de recorrido en pantalla y en PDF.
 *
 * `getPreviousReportsForAsset` es opcional: si quien llama pudo traer el
 * historial del periodo anterior, el informe compara; si no, lo dice.
 */
export const buildDailyMileageReport = async ({
  assets = [],
  getReportsForAsset,
  getPreviousReportsForAsset = null,
  dateFrom,
  dateTo,
  includeWithoutMovement = true,
} = {}) => {
  const model = buildDailyMileageModel({ assets, getReportsForAsset, dateFrom, dateTo })
  const periodo = etiquetaDePeriodo(dateFrom, dateTo)
  const anterior = buildPreviousPeriod(dateFrom, dateTo)

  const modeloPrevio =
    typeof getPreviousReportsForAsset === "function" && anterior
      ? buildDailyMileageModel({
          assets,
          getReportsForAsset: getPreviousReportsForAsset,
          dateFrom: anterior.dateFrom,
          dateTo: anterior.dateTo,
        })
      : null

  const comparison = buildPeriodComparison(model, modeloPrevio)

  const [fleetTrendImage, rankingImage] = await Promise.all([
    construirGraficoDeTendencia(model),
    construirGraficoDeRanking(model),
  ])

  return {
    title: "Kilometraje diario",
    periodLabel: periodo,
    subtitle: `${model.totals.assets} ${model.totals.assets === 1 ? "vehículo" : "vehículos"} · ${model.totals.moved} con recorrido · Período consultado ${periodo}`,
    filename: nombreDeArchivo("kilometraje-diario", "", dateFrom),
    model,
    comparison,
    previousPeriodLabel: anterior ? etiquetaDePeriodo(anterior.dateFrom, anterior.dateTo) : "",
    includeWithoutMovement,
    fleetTrendImage,
    rankingImage,
  }
}

export const exportDailyMileagePdf = async ({ report: informePrevio, ...opciones } = {}) => {
  const report = informePrevio || (await buildDailyMileageReport(opciones))
  const [{ jsPDF }, { autoTable }, { renderDailyMileagePdf }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    import("../itinerarios/dailyMileagePdf.js"),
  ])

  const doc = await renderDailyMileagePdf({ jsPDF, autoTable, report })

  doc.save(`${report.filename}.pdf`)

  return report
}

/** Para las pruebas y para quien quiera el archivo sin bajarlo. */
export const buildRouteDetailPdfBlob = async (opciones) => {
  const report = await buildRouteDetailReport(opciones)
  const [{ jsPDF }, { autoTable }, { renderRouteDetailPdf }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    import("../itinerarios/routeDetailPdf.js"),
  ])
  const doc = await renderRouteDetailPdf({ jsPDF, autoTable, report })

  return { report, blob: doc.output("blob") }
}

export { downloadBlob }

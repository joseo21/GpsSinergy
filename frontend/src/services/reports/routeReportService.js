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
import { buildDailyMileageModel } from "../../utils/reports/route/dailyMileageModel.js"
import { resolveReverseGeocodedSources } from "../location/reverseGeocodingService.js"
import { downloadBlob } from "../itinerarios/itineraryExportFormatUtils.js"

const FECHA = new Intl.DateTimeFormat("es-CL", { dateStyle: "short" })
const HORA = new Intl.DateTimeFormat("es-CL", { hour: "2-digit", minute: "2-digit" })

/** Cuantas detenciones se geocodifican: cada una es una llamada de red. */
const MAX_DIRECCIONES = 25

const nombreDeActivo = (activo) => {
  return (
    activo?.patente ||
    activo?.patent ||
    activo?.nombrePantalla ||
    activo?.vehiculo ||
    activo?.name ||
    activo?.imei ||
    "Activo"
  )
}

const etiquetaDePeriodo = (desde, hasta) => {
  const inicio = new Date(`${String(desde).slice(0, 10)}T00:00:00`)
  const fin = new Date(`${String(hasta).slice(0, 10)}T00:00:00`)

  if (Number.isNaN(inicio.getTime()) || Number.isNaN(fin.getTime())) return ""

  return inicio.getTime() === fin.getTime()
    ? FECHA.format(inicio)
    : `${FECHA.format(inicio)} — ${FECHA.format(fin)}`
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
        labels: muestra.map((punto) => HORA.format(punto.fecha)),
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
    ? `Registros GPS desde ${HORA.format(metrics.firstAt)} del ${FECHA.format(metrics.firstAt)} hasta ${HORA.format(metrics.lastAt)} del ${FECHA.format(metrics.lastAt)}.`
    : "Sin registros GPS en el período consultado."

  const [mapImage, speedChartImage] = await Promise.all([
    buildRouteSpeedMapImage(puntos),
    construirGraficoDeVelocidad(puntos, metrics.topSpeedPoint),
  ])

  return {
    title: "Informe de recorrido",
    assetLabel: etiqueta,
    periodLabel: periodo,
    subtitle: `${etiqueta} · Período consultado ${periodo}. ${conRegistros}`,
    filename: nombreDeArchivo("recorrido", etiqueta, dateFrom),
    metrics,
    speedRanges,
    stops,
    log: puntos.map((punto) => ({
      fecha: punto.fecha,
      speed: punto.speed,
      lat: punto.lat,
      lng: punto.lng,
      isTopSpeed: punto === metrics.topSpeedPoint,
    })),
    mapImage,
    speedChartImage,
  }
}

export const exportRouteDetailPdf = async (opciones) => {
  const report = await buildRouteDetailReport(opciones)
  const [{ jsPDF }, { autoTable }, { renderRouteDetailPdf }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    import("../itinerarios/routeDetailPdf.js"),
  ])

  const doc = await renderRouteDetailPdf({ jsPDF, autoTable, report })

  doc.save(`${report.filename}.pdf`)

  return report
}

export const buildDailyMileageReport = ({
  assets = [],
  getReportsForAsset,
  dateFrom,
  dateTo,
} = {}) => {
  const model = buildDailyMileageModel({ assets, getReportsForAsset, dateFrom, dateTo })
  const periodo = etiquetaDePeriodo(dateFrom, dateTo)

  return {
    title: "Kilometraje diario",
    periodLabel: periodo,
    subtitle: `${model.totals.assets} ${model.totals.assets === 1 ? "vehículo" : "vehículos"} · Período consultado ${periodo}`,
    filename: nombreDeArchivo("kilometraje-diario", "", dateFrom),
    model,
  }
}

export const exportDailyMileagePdf = async (opciones) => {
  const report = buildDailyMileageReport(opciones)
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

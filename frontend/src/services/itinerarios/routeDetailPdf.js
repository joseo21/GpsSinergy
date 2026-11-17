/**
 * INFORME DE RECORRIDO, por vehiculo.
 *
 * Pagina 1: que paso -- metricas, resumen y el mapa del trazado.
 * Pagina 2: como paso -- velocidad en el tiempo, tiempo por rango,
 * detenciones largas y la bitacora completa.
 *
 * El orden no es decorativo: quien abre el informe quiere primero saber
 * si hubo algo raro (velocidad maxima, cuanto anduvo) y recien despues
 * ir a buscar donde y cuando.
 */

import {
  MARGEN_INFORME as MARGEN,
  addMetricRow,
  addNote,
  addRouteReportFooter,
  addRouteReportHeader,
  addSectionTitle,
  addSummaryStrip,
  cargarAltoLogo,
  cargarLogo,
  estilosDeTabla,
  formatDuracion,
  formatFechaHora,
  formatHora,
  formatKm,
} from "./routeReportPdf.js"
import { PDF_COLORS } from "./itineraryExportService.js"

const nf = (decimales = 0) =>
  new Intl.NumberFormat("es-CL", {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  })

const ACENTOS = {
  velocidad: [214, 88, 24],
  distancia: [16, 35, 114],
  promedio: [37, 99, 235],
  puntos: [100, 116, 139],
}

/**
 * El mapa, con su escala de color al costado.
 *
 * La escala va dibujada en el PDF y no dentro de la imagen: asi se lee
 * nitida a cualquier tamano y no depende de la resolucion del canvas.
 */
const addMapa = ({ doc, image, x, y, width, height, maxSpeed }) => {
  const anchoEscala = 16
  const anchoMapa = width - anchoEscala - 3

  doc.setFillColor(251, 253, 255)
  doc.setDrawColor(...PDF_COLORS.border)
  doc.setLineWidth(0.2)
  doc.roundedRect(x, y, anchoMapa, height, 1.6, 1.6, "FD")

  if (image) {
    try {
      const propiedades = doc.getImageProperties(image)
      const proporcion = propiedades.width / propiedades.height
      let anchoImagen = anchoMapa - 3
      let altoImagen = anchoImagen / proporcion

      if (altoImagen > height - 3) {
        altoImagen = height - 3
        anchoImagen = altoImagen * proporcion
      }

      doc.addImage(
        image,
        "PNG",
        x + (anchoMapa - anchoImagen) / 2,
        y + (height - altoImagen) / 2,
        anchoImagen,
        altoImagen,
        undefined,
        "FAST",
      )
    } catch {
      // Si la imagen no se pudo pegar, queda el recuadro y la escala.
    }
  } else {
    doc.setTextColor(...PDF_COLORS.slate)
    doc.setFont("helvetica", "italic")
    doc.setFontSize(8)
    doc.text("Mapa no disponible", x + anchoMapa / 2, y + height / 2, { align: "center" })
  }

  // La escala: de azul (lento) a naranja (rapido), con los extremos
  // rotulados para que el color signifique algo.
  const escalaX = x + anchoMapa + 3
  const escalaY = y + 6
  const escalaAlto = height - 14
  const pasos = 40

  doc.setTextColor(...PDF_COLORS.slate)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(5.8)
  doc.text("km/h", escalaX, y + 3.5)

  for (let paso = 0; paso < pasos; paso += 1) {
    const proporcion = paso / (pasos - 1)
    // El mismo degrade que pinta el trazado: #2f6fd0 -> #ff6600.
    const r = Math.round(47 + (255 - 47) * proporcion)
    const g = Math.round(111 + (102 - 111) * proporcion)
    const b = Math.round(208 + (0 - 208) * proporcion)

    doc.setFillColor(r, g, b)
    doc.rect(
      escalaX,
      escalaY + escalaAlto - (paso + 1) * (escalaAlto / pasos),
      4,
      escalaAlto / pasos + 0.1,
      "F",
    )
  }

  doc.setDrawColor(...PDF_COLORS.border)
  doc.setLineWidth(0.2)
  doc.rect(escalaX, escalaY, 4, escalaAlto)

  doc.setTextColor(...PDF_COLORS.text)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(5.8)
  doc.text(nf(0).format(Math.max(0, Math.round(maxSpeed || 0))), escalaX + 5, escalaY + 2)
  doc.text("0", escalaX + 5, escalaY + escalaAlto)

  return y + height
}

export const renderRouteDetailPdf = async ({ jsPDF, autoTable, report }) => {
  const {
    title = "Informe de recorrido",
    periodLabel = "",
    assetLabel = "",
    subtitle = "",
    metrics,
    speedRanges,
    stops = [],
    log = [],
    mapImage = "",
    speedChartImage = "",
    trackNotice = "",
    logTotal = 0,
    logLimit = 0,
  } = report

  const [brandImage, altoLogo] = await Promise.all([cargarLogo(), cargarAltoLogo()])
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true })
  const ancho = doc.internal.pageSize.getWidth()
  const util = ancho - MARGEN * 2

  const cabecera = () => addRouteReportHeader(doc, { title, period: periodLabel, brandImage, altoLogo })

  cabecera()

  // ---------------------------------------------------------------
  // PAGINA 1
  // ---------------------------------------------------------------
  doc.setTextColor(...PDF_COLORS.navy)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(16)
  doc.text(assetLabel || title, MARGEN, 42)

  doc.setTextColor(...PDF_COLORS.slate)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(8)
  doc.splitTextToSize(subtitle, util).forEach((linea, indice) => {
    doc.text(linea, MARGEN, 48 + indice * 4)
  })

  let cursor = addMetricRow({
    doc,
    x: MARGEN,
    y: 57,
    width: util,
    cards: [
      {
        label: "Velocidad máxima",
        value: nf(0).format(Math.round(metrics.topSpeed)),
        unit: "km/h",
        accent: ACENTOS.velocidad,
      },
      {
        label: "Distancia GPS",
        value: nf(1).format(metrics.distanceKm),
        unit: "km",
        accent: ACENTOS.distancia,
      },
      {
        label: "Vel. promedio en marcha",
        value: nf(1).format(metrics.averageMovingSpeed),
        unit: "km/h",
        accent: ACENTOS.promedio,
      },
      {
        label: "Puntos GPS",
        value: nf(0).format(metrics.points),
        unit: "registros",
        accent: ACENTOS.puntos,
      },
    ],
  })

  cursor = addSummaryStrip({
    doc,
    x: MARGEN,
    y: cursor + 4,
    width: util,
    items: [
      { label: "Distancia por día", value: formatKm(metrics.distancePerDayKm) },
      { label: "Tiempo en marcha", value: formatDuracion(metrics.movingMinutes) },
      { label: "Tiempo detenido", value: formatDuracion(metrics.stoppedMinutes) },
    ],
  })

  const puntoMasRapido = metrics.topSpeedPoint

  cursor = addNote({
    doc,
    x: MARGEN,
    y: cursor + 1,
    width: util,
    lines: [
      puntoMasRapido
        ? `La velocidad máxima de ${nf(0).format(Math.round(metrics.topSpeed))} km/h se registró el ${formatFechaHora(puntoMasRapido.fecha)} en ${puntoMasRapido.lat.toFixed(5)}, ${puntoMasRapido.lng.toFixed(5)}.`
        : "",
      "La distancia se estima sumando los tramos entre puntos GPS consecutivos: con reportes espaciados, una curva cerrada se recorta en línea recta y el total queda por debajo del recorrido real.",
    ],
  })

  cursor = addSectionTitle({
    doc,
    x: MARGEN,
    y: cursor + 6,
    width: util,
    title: "Trazado del recorrido",
    subtitle: trackNotice || "ajustado a calles · color según velocidad",
  })

  addMapa({
    doc,
    image: mapImage,
    x: MARGEN,
    y: cursor + 1,
    width: util,
    height: 110,
    maxSpeed: metrics.topSpeed,
  })

  // ---------------------------------------------------------------
  // PAGINA 2
  // ---------------------------------------------------------------
  doc.addPage()
  cabecera()

  cursor = addSectionTitle({
    doc,
    x: MARGEN,
    y: 42,
    width: util,
    title: "Velocidad en el tiempo",
    subtitle: puntoMasRapido ? `máxima a las ${formatHora(puntoMasRapido.fecha)}` : "",
  })

  if (speedChartImage) {
    try {
      doc.addImage(speedChartImage, "PNG", MARGEN, cursor + 1, util, 52, undefined, "FAST")
    } catch {
      // Sigue el informe sin el grafico.
    }
  }

  cursor += 56

  cursor = addSectionTitle({
    doc,
    x: MARGEN,
    y: cursor + 4,
    width: util,
    title: "Tiempo por rango de velocidad",
    subtitle: speedRanges.skippedMinutes
      ? `${formatDuracion(speedRanges.skippedMinutes)} sin señal, excluidos`
      : "",
  })

  autoTable(doc, {
    startY: cursor + 1,
    margin: { left: MARGEN, right: MARGEN, top: 36, bottom: 16 },
    tableWidth: util,
    head: [["Rango (km/h)", "Tiempo", "Porcentaje"]],
    body: speedRanges.ranges.map((rango) => [
      rango.label,
      formatDuracion(rango.minutes),
      `${nf(1).format(rango.share * 100)} %`,
    ]),
    columnStyles: {
      0: { cellWidth: util * 0.5 },
      1: { cellWidth: util * 0.25, halign: "center" },
      2: { cellWidth: util * 0.25, halign: "center" },
    },
    ...estilosDeTabla(),
    didDrawPage: cabecera,
  })

  cursor = doc.lastAutoTable.finalY + 6

  cursor = addSectionTitle({
    doc,
    x: MARGEN,
    y: cursor,
    width: util,
    title: "Detenciones de 10 minutos o más",
    subtitle: `${stops.length} ${stops.length === 1 ? "detención" : "detenciones"}`,
  })

  autoTable(doc, {
    startY: cursor + 1,
    margin: { left: MARGEN, right: MARGEN, top: 36, bottom: 16 },
    tableWidth: util,
    head: [["Desde", "Hasta", "Duración", "Dirección"]],
    body: stops.length
      ? stops.map((detencion) => [
          formatFechaHora(detencion.desde),
          formatHora(detencion.hasta),
          // La deducida de un hueco del equipo no se presenta igual que una
          // con puntos: lo dice al lado de la duracion.
          detencion.deducida
            ? `${formatDuracion(detencion.minutes)} · equipo sin reportar`
            : formatDuracion(detencion.minutes),
          detencion.address
            || (Number.isFinite(detencion.lat) ? `${detencion.lat.toFixed(5)}, ${detencion.lng.toFixed(5)}` : "—"),
        ])
      : [["-", "-", "-", "No hubo detenciones de diez minutos o más en el período."]],
    columnStyles: {
      0: { cellWidth: util * 0.2, halign: "center" },
      1: { cellWidth: util * 0.12, halign: "center" },
      2: { cellWidth: util * 0.14, halign: "center" },
      3: { cellWidth: util * 0.54 },
    },
    ...estilosDeTabla(),
    didDrawPage: cabecera,
  })

  cursor = doc.lastAutoTable.finalY + 6

  const recortada = logTotal > log.length

  addSectionTitle({
    doc,
    x: MARGEN,
    y: cursor,
    width: util,
    title: "Bitácora de posiciones GPS",
    subtitle: recortada
      ? `mostrando ${nf(0).format(logLimit)} de ${nf(0).format(logTotal)} · exportá a Excel para el detalle completo`
      : `${nf(0).format(log.length)} registros`,
  })

  const indiceMaximo = log.findIndex((fila) => fila.isTopSpeed)

  autoTable(doc, {
    startY: cursor + 7,
    margin: { left: MARGEN, right: MARGEN, top: 36, bottom: 16 },
    tableWidth: util,
    showHead: "everyPage",
    head: [["#", "Fecha y hora", "Velocidad", "Latitud", "Longitud"]],
    body: log.map((fila, indice) => [
      indice + 1,
      formatFechaHora(fila.fecha),
      `${nf(0).format(Math.round(fila.speed))} km/h`,
      fila.lat.toFixed(5),
      fila.lng.toFixed(5),
    ]),
    columnStyles: {
      0: { cellWidth: util * 0.08, halign: "center" },
      1: { cellWidth: util * 0.3, halign: "center" },
      2: { cellWidth: util * 0.18, halign: "center" },
      3: { cellWidth: util * 0.22, halign: "center" },
      4: { cellWidth: util * 0.22, halign: "center" },
    },
    ...estilosDeTabla(6.8),
    // La fila de la velocidad maxima queda marcada: es el dato que el
    // resto del informe viene anunciando y hay que poder encontrarlo.
    didParseCell: (datos) => {
      if (datos.section !== "body" || datos.row.index !== indiceMaximo) return

      datos.cell.styles.fillColor = [255, 240, 230]
      datos.cell.styles.textColor = [176, 74, 16]
      datos.cell.styles.fontStyle = "bold"
    },
    didDrawPage: cabecera,
  })

  addRouteReportFooter(doc)

  return doc
}

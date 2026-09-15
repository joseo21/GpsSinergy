/**
 * INFORME DE KILOMETRAJE DIARIO, toda la flota.
 *
 * Una fila por vehiculo y una columna por dia. La barra de recorrido
 * relativo al final de cada fila es lo que permite comparar de un
 * vistazo: con doce filas de numeros, "quien anduvo mas" obliga a leer
 * la columna entera; con la barra, se ve.
 *
 * Va apaisado porque una matriz de treinta dias en vertical no entra.
 */

import {
  MARGEN_INFORME as MARGEN,
  addMetricRow,
  addNote,
  addRouteReportFooter,
  addRouteReportHeader,
  addSectionTitle,
  addSummaryStrip,
  cargarLogo,
  estilosDeTabla,
  formatKm,
} from "./routeReportPdf.js"
import { PDF_COLORS } from "./itineraryExportService.js"

const nf = (decimales = 0) =>
  new Intl.NumberFormat("es-CL", {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  })

const ACENTOS = {
  vehiculos: [16, 35, 114],
  distancia: [214, 88, 24],
  promedio: [37, 99, 235],
  quietos: [100, 116, 139],
}

export const renderDailyMileagePdf = async ({ jsPDF, autoTable, report }) => {
  const { title = "Kilometraje diario", periodLabel = "", subtitle = "", model } = report

  const brandImage = await cargarLogo()
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true })
  const ancho = doc.internal.pageSize.getWidth()
  const util = ancho - MARGEN * 2

  const cabecera = () => addRouteReportHeader(doc, { title, period: periodLabel, brandImage })

  cabecera()

  doc.setTextColor(...PDF_COLORS.navy)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(16)
  doc.text(title, MARGEN, 42)

  doc.setTextColor(...PDF_COLORS.slate)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(8)
  doc.text(subtitle, MARGEN, 48)

  const { totals } = model

  let cursor = addMetricRow({
    doc,
    x: MARGEN,
    y: 54,
    width: util,
    cards: [
      {
        label: "Vehículos",
        value: nf(0).format(totals.assets),
        unit: totals.assets === 1 ? "activo" : "activos",
        accent: ACENTOS.vehiculos,
      },
      {
        label: "Distancia total",
        value: nf(1).format(totals.totalKm),
        unit: "km",
        accent: ACENTOS.distancia,
      },
      {
        label: "Promedio por vehículo",
        value: nf(1).format(totals.averageKm),
        unit: "km",
        accent: ACENTOS.promedio,
      },
      {
        label: "Sin movimiento",
        value: nf(0).format(totals.withoutMovement),
        unit: totals.withoutMovement === 1 ? "vehículo" : "vehículos",
        accent: ACENTOS.quietos,
      },
    ],
  })

  cursor = addSummaryStrip({
    doc,
    x: MARGEN,
    y: cursor + 4,
    width: util,
    items: [
      { label: "Distancia por día", value: formatKm(totals.kmPerDay) },
      { label: "Días del período", value: String(totals.days) },
      {
        label: "Vehículos con recorrido",
        value: String(totals.assets - totals.withoutMovement),
      },
    ],
  })

  cursor = addSectionTitle({
    doc,
    x: MARGEN,
    y: cursor + 7,
    width: util,
    title: "Resumen por patente",
    subtitle: "la barra compara contra el vehículo que más recorrió",
  })

  const anchoPatente = 34
  const anchoTotal = 20
  const anchoBarra = 30
  const anchoDia = Math.max(
    9,
    (util - anchoPatente - anchoTotal - anchoBarra) / Math.max(1, model.days.length),
  )

  const columnStyles = {
    0: { cellWidth: anchoPatente, halign: "left", fontStyle: "bold" },
  }

  model.days.forEach((dia, indice) => {
    columnStyles[indice + 1] = { cellWidth: anchoDia, halign: "right" }
  })

  columnStyles[model.days.length + 1] = {
    cellWidth: anchoTotal,
    halign: "right",
    fontStyle: "bold",
  }
  columnStyles[model.days.length + 2] = { cellWidth: anchoBarra }

  autoTable(doc, {
    startY: cursor + 1,
    margin: { left: MARGEN, right: MARGEN, top: 36, bottom: 16 },
    tableWidth: util,
    showHead: "everyPage",
    head: [["Patente", ...model.days.map((dia) => dia.label), "Total", "Recorrido"]],
    body: model.rows.map((fila) => [
      fila.label,
      ...fila.kmPerDay.map((km) => (km > 0 ? nf(1).format(km) : "-")),
      nf(1).format(fila.totalKm),
      "",
    ]),
    columnStyles,
    ...estilosDeTabla(6.6),
    /*
     * La barra se dibuja encima de la celda vacia de la ultima columna.
     * autotable no sabe dibujar barras, y meter caracteres de bloque
     * daria una escala escalonada que miente sobre la proporcion.
     */
    didDrawCell: (datos) => {
      if (datos.section !== "body" || datos.column.index !== model.days.length + 2) return

      const fila = model.rows[datos.row.index]

      if (!fila) return

      const margenInterno = 1.5
      const anchoDisponible = datos.cell.width - margenInterno * 2
      const alto = 2.4
      const y = datos.cell.y + datos.cell.height / 2 - alto / 2

      doc.setFillColor(...PDF_COLORS.border)
      doc.roundedRect(datos.cell.x + margenInterno, y, anchoDisponible, alto, 0.8, 0.8, "F")

      if (fila.share <= 0) return

      doc.setFillColor(...PDF_COLORS.orange)
      doc.roundedRect(
        datos.cell.x + margenInterno,
        y,
        Math.max(1, anchoDisponible * fila.share),
        alto,
        0.8,
        0.8,
        "F",
      )
    },
    didDrawPage: cabecera,
  })

  const mudos = model.rows.filter((fila) => !fila.reported)

  addNote({
    doc,
    x: MARGEN,
    y: doc.lastAutoTable.finalY + 2,
    width: util,
    lines: [
      "La distancia se estima sumando los tramos entre puntos GPS consecutivos de cada día.",
      mudos.length
        ? `${mudos.length} ${mudos.length === 1 ? "vehículo no envió" : "vehículos no enviaron"} ningún punto en el período (${mudos.map((fila) => fila.label).join(", ")}): su cero es falta de datos, no falta de movimiento.`
        : "",
    ],
  })

  addRouteReportFooter(doc)

  return doc
}

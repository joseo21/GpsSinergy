/**
 * EXCESOS DE VELOCIDAD: las dos versiones del informe.
 *
 * Todo se ordena por GRAVEDAD, no por cantidad ni por fecha. Con la
 * entrada en el limite exacto el volumen crece --medido: 3.265 excesos en
 * una semana, el 81 % leves-- y sin ese orden los 83 graves que importan
 * quedan sepultados.
 *
 * Aca no se calcula nada: el servidor detecta con la MISMA funcion que
 * llena `excesos_velocidad`, y hay prueba de que las dos vias coinciden
 * tramo por tramo.
 */

import {
  addMetricRow,
  addNote,
  addRouteReportFooter,
  addRouteReportHeader,
  addSectionTitle,
  addSummaryStrip,
  cargarLogo,
  estilosDeTabla,
  formatDuracion,
} from "../itinerarios/routeReportPdf.js"
import { PDF_COLORS } from "../itinerarios/itineraryExportService.js"
import {
  DETALLE_GRAVEDAD,
  ETIQUETA_GRAVEDAD,
  GRAVEDADES,
} from "../../utils/reports/speeding/speedingModel.js"

const MARGEN = 14
const TOPE_RANKING = 20

/*
 * Los tres colores de gravedad.
 *
 * No son una rampa secuencial: son ESTADOS, y por eso llevan la paleta de
 * estado del sistema y no pasos de un mismo tono. El rojo se reserva para
 * grave; usarlo en otro lado le saca el significado.
 *
 * Cada uno viaja siempre con su etiqueta escrita: nadie tiene que deducir
 * que significa un color, y asi el informe se lee igual impreso en blanco
 * y negro o por alguien que no distingue rojo de verde.
 *
 * Validados con el verificador de paletas: todos los pares se separan bien
 * con daltonismo (peor 13,0 de 8 requerido) y a vision normal (18,4 de
 * 15), y los tres despegan del papel. El gris de "leve" queda por debajo
 * del piso de saturacion --"lee gris"-- y es a proposito: es el estado SIN
 * alarma, el 81 % de las filas, y tiene que retroceder. El rojo se reserva
 * para grave; usarlo en otro lado le sacaria el significado.
 */
const COLOR_GRAVEDAD = {
  grave: [179, 46, 46],
  moderado: [214, 122, 23],
  leve: [100, 116, 139],
}

const nf = (d = 0) =>
  new Intl.NumberFormat("es-CL", { minimumFractionDigits: d, maximumFractionDigits: d })

const n0 = (v) => nf(0).format(Number(v) || 0)
const texto = (v, pd = "—") => String(v ?? "").trim() || pd

const MESES = ["ene", "feb", "mar", "abr", "may", "jun",
               "jul", "ago", "sep", "oct", "nov", "dic"]

const fechaCorta = (c) => {
  const [, m, d] = String(c).split("-")
  return `${d} ${MESES[Number(m) - 1] || ""}`
}

const hora = (iso) => {
  const t = String(iso || "")
  const i = t.indexOf("T")
  return i > 0 ? t.slice(i + 1, i + 6) : ""
}

const nuevaPagina = (doc, cabecera) => {
  doc.addPage()
  cabecera()
  return 38
}

const asegurar = ({ doc, cursor, alto, cabecera }) => {
  const limite = doc.internal.pageSize.getHeight() - 18
  return cursor + alto > limite ? nuevaPagina(doc, cabecera) : cursor
}

/** La linea que explica con que parametros se calculo. Nunca falta. */
const lineaDeParametros = (model) => {
  const p = model.parametros || {}
  const limite = p.limite
    ? `límite ${p.limite} km/h para todos los vehículos`
    : "límites configurados por tipo de vehículo"
  const dur = p.duracion === 0
    ? "sin duración mínima"
    : p.duracion >= 60
      ? `duración mínima ${p.duracion / 60} min`
      : `duración mínima ${p.duracion} s`

  return `${limite} · ${dur} · termina al bajar 5 km/h del límite`
}

/* ───────────────────────── BASICO ───────────────────────── */

export const renderSpeedingBasicPdf = async ({ jsPDF, autoTable, report }) => {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" })
  const logo = await cargarLogo()
  const ancho = doc.internal.pageSize.getWidth() - MARGEN * 2
  const model = report.model
  const t = model.totals

  const cabecera = () =>
    addRouteReportHeader(doc, {
      title: "Excesos de velocidad",
      period: report.periodLabel,
      brandImage: logo,
    })

  cabecera()
  let cursor = 38

  doc.setTextColor(...PDF_COLORS.slate)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(7)
  doc.text(lineaDeParametros(model), MARGEN, cursor)
  cursor += 5

  cursor = addSummaryStrip({
    doc, x: MARGEN, y: cursor, width: ancho,
    items: [
      { label: "Graves", value: n0(t.grave) },
      { label: "Moderados", value: n0(t.moderado) },
      { label: "Leves", value: n0(t.leve) },
      { label: "Vehículos", value: n0(t.vehiculos) },
    ],
  })
  cursor += 3

  if (report.aviso) {
    cursor = addNote({ doc, x: MARGEN, y: cursor, width: ancho, lines: [report.aviso] })
  }

  cursor = addSectionTitle({
    doc, x: MARGEN, y: cursor, width: ancho,
    title: "Excesos registrados",
    subtitle: "los graves primero",
  })

  autoTable(doc, {
    ...estilosDeTabla(6.8),
    startY: cursor,
    margin: { left: MARGEN, right: MARGEN },
    // "Máxima alcanzada" y no "Máxima": la columna de al lado es la
    // duracion del TRAMO, y leidas juntas se confunden en "fue todo ese
    // rato a esa velocidad".
    head: [["Gravedad", "Fecha", "Hora", "Vehículo", "Patente", "Dónde empezó",
            "Duración del exceso", "Límite", "Máxima alcanzada", "Exceso"]],
    body: model.detail.map((e) => [
      ETIQUETA_GRAVEDAD[e.gravedad],
      fechaCorta(e.fecha),
      hora(e.inicio),
      e.vehiculo,
      texto(e.patente),
      texto(e.direccionInicio, "Sin dirección"),
      formatDuracion(e.duracionS / 60),
      `${e.limite}`,
      `${Math.round(e.velMax)}`,
      `+${Math.round(e.excesoMax)}`,
    ]),
    columnStyles: {
      0: { cellWidth: 20 }, 1: { cellWidth: 16 }, 2: { cellWidth: 13, halign: "center" },
      4: { cellWidth: 18 }, 5: { cellWidth: "auto" },
      6: { cellWidth: 20, halign: "right" }, 7: { cellWidth: 15, halign: "right" },
      8: { cellWidth: 16, halign: "right" }, 9: { cellWidth: 16, halign: "right" },
    },
    // El color va en la celda de gravedad, que lleva su etiqueta escrita:
    // el color acompaña a la palabra, no la reemplaza.
    didParseCell: (datos) => {
      if (datos.section !== "body" || datos.column.index !== 0) return
      const g = GRAVEDADES.find((x) => ETIQUETA_GRAVEDAD[x] === datos.cell.raw)
      if (g) {
        datos.cell.styles.textColor = COLOR_GRAVEDAD[g]
        datos.cell.styles.fontStyle = g === "grave" ? "bold" : "normal"
      }
    },
    didDrawPage: cabecera,
  })

  addRouteReportFooter(doc, { nota: "Fechas y horas en hora de Chile (America/Santiago)" })
  return doc
}

/* ─────────────────────── PROFESIONAL ─────────────────────── */

/** Barras apiladas por gravedad: una columna por dia o por hora. */
const dibujarApilado = ({ doc, x, y, width, height, datos, etiqueta, titulo }) => {
  doc.setFillColor(...PDF_COLORS.white)
  doc.setDrawColor(...PDF_COLORS.border)
  doc.setLineWidth(0.2)
  doc.roundedRect(x, y, width, height, 1.4, 1.4, "FD")

  const maximo = datos.reduce((m, d) => Math.max(m, d.total), 0)
  if (!(maximo > 0)) {
    doc.setTextColor(...PDF_COLORS.slate)
    doc.setFont("helvetica", "italic")
    doc.setFontSize(7)
    doc.text("Sin excesos en el período", x + width / 2, y + height / 2, { align: "center" })
    return
  }

  // La base deja lugar para DOS lineas abajo: las etiquetas del eje y la
  // referencia de colores. Con 8 se pisaban.
  const base = y + height - 12
  const alto = height - 18
  const paso = (width - 10) / datos.length
  const ancho = Math.max(0.8, Math.min(paso * 0.74, 7))

  datos.forEach((d, i) => {
    const bx = x + 5 + i * paso + (paso - ancho) / 2
    let abajo = base
    // Grave abajo: es lo que se mira primero y queda sobre la linea base.
    for (const g of ["grave", "moderado", "leve"]) {
      const n = d[g] || 0
      if (!n) continue
      const h = (n / maximo) * alto
      doc.setFillColor(...COLOR_GRAVEDAD[g])
      doc.rect(bx, abajo - h, ancho, h, "F")
      abajo -= h
    }

    const cada = datos.length <= 12 ? 1 : datos.length <= 24 ? 2 : Math.ceil(datos.length / 12)
    if (i % cada === 0 || i === datos.length - 1) {
      doc.setTextColor(...PDF_COLORS.slate)
      doc.setFont("helvetica", "normal")
      doc.setFontSize(5.2)
      doc.text(etiqueta(d), bx + ancho / 2, base + 3.4, { align: "center" })
    }
  })

  // La referencia, con las palabras: el color no viaja solo.
  let lx = x + 5
  doc.setFont("helvetica", "normal")
  doc.setFontSize(5.2)
  for (const g of GRAVEDADES) {
    doc.setFillColor(...COLOR_GRAVEDAD[g])
    doc.rect(lx, y + height - 4.6, 3, 3, "F")
    lx += 3.8
    doc.setTextColor(...PDF_COLORS.slate)
    doc.text(ETIQUETA_GRAVEDAD[g], lx, y + height - 2.2)
    lx += doc.getTextWidth(ETIQUETA_GRAVEDAD[g]) + 4
  }

  if (titulo) {
    doc.setTextColor(...PDF_COLORS.slate)
    doc.setFontSize(5.4)
    doc.text(titulo, x + width - 4, y + height - 2.2, { align: "right" })
  }
}

export const renderSpeedingProPdf = async ({ jsPDF, autoTable, report }) => {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" })
  const logo = await cargarLogo()
  const ancho = doc.internal.pageSize.getWidth() - MARGEN * 2
  const model = report.model
  const t = model.totals

  const cabecera = () =>
    addRouteReportHeader(doc, {
      title: "Excesos de velocidad",
      period: report.periodLabel,
      brandImage: logo,
    })

  cabecera()
  let cursor = 38

  doc.setTextColor(...PDF_COLORS.slate)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(7)
  doc.text(
    [report.clientLabel, `Emitido ${report.issuedAtLabel}`].filter(Boolean).join("  ·  "),
    MARGEN, cursor,
  )
  doc.text(lineaDeParametros(model), MARGEN, cursor + 3.6)
  cursor += 9

  if (report.aviso) {
    cursor = addNote({ doc, x: MARGEN, y: cursor, width: ancho, lines: [report.aviso] })
    cursor += 1
  }

  /* ── 1. Indicadores: la gravedad adelante ── */
  cursor = addMetricRow({
    doc, x: MARGEN, y: cursor, width: ancho,
    cards: [
      { label: "Graves", value: n0(t.grave), unit: "+20 km/h", accent: COLOR_GRAVEDAD.grave },
      { label: "Moderados", value: n0(t.moderado), unit: "10-20", accent: COLOR_GRAVEDAD.moderado },
      { label: "Leves", value: n0(t.leve), unit: "hasta 10", accent: COLOR_GRAVEDAD.leve },
      { label: "Vehículos", value: n0(t.vehiculos), accent: PDF_COLORS.navy },
      { label: "Tiempo total excedido", value: formatDuracion(t.minutos), accent: PDF_COLORS.orange },
    ],
  })
  cursor += 8

  /* ── 2. Por día y por hora, los dos apilados por gravedad ── */
  const mitad = (ancho - 4) / 2
  const altoGrafico = Math.max(42, doc.internal.pageSize.getHeight() - cursor - 30)

  const yTitulos = cursor
  addSectionTitle({
    doc, x: MARGEN, y: yTitulos, width: mitad,
    title: "Excesos por día", subtitle: `${model.byDay.length} días con excesos`,
  })
  addSectionTitle({
    doc, x: MARGEN + mitad + 4, y: yTitulos, width: mitad,
    title: "Distribución horaria", subtitle: "hora de inicio",
  })
  cursor = yTitulos + 6

  dibujarApilado({
    doc, x: MARGEN, y: cursor, width: mitad, height: altoGrafico,
    datos: model.byDay, etiqueta: (d) => fechaCorta(d.fecha),
  })
  dibujarApilado({
    doc, x: MARGEN + mitad + 4, y: cursor, width: mitad, height: altoGrafico,
    datos: model.byHour, etiqueta: (d) => String(d.hora).padStart(2, "0"),
    titulo: "hora del día",
  })

  /* ── 3. Ranking por gravedad ── */
  cursor = nuevaPagina(doc, cabecera)
  cursor = addSectionTitle({
    doc, x: MARGEN, y: cursor, width: ancho,
    title: "Vehículos, ordenados por gravedad",
    subtitle: model.vehicles.length > TOPE_RANKING
      ? `los ${TOPE_RANKING} primeros de ${model.vehicles.length}`
      : `${model.vehicles.length} con excesos`,
  })

  autoTable(doc, {
    ...estilosDeTabla(7),
    startY: cursor,
    margin: { left: MARGEN, right: MARGEN },
    head: [["Vehículo", "Patente", "Límite", "Graves", "Moderados", "Leves", "Total",
            "Tiempo total excedido", "Máxima alcanzada", "Peor exceso"]],
    body: model.vehicles.slice(0, TOPE_RANKING).map((v) => [
      v.vehiculo, texto(v.patente), `${v.limite}`,
      n0(v.grave), n0(v.moderado), n0(v.leve), n0(v.total),
      formatDuracion(v.segundos / 60),
      `${Math.round(v.velMax)} km/h`,
      `+${Math.round(v.excesoMax)} km/h`,
    ]),
    columnStyles: {
      2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" },
      5: { halign: "right" }, 6: { halign: "right" }, 7: { halign: "right" },
      8: { halign: "right" }, 9: { halign: "right" },
    },
    didParseCell: (d) => {
      // La columna de graves en rojo cuando hay alguno: es la que decide
      // el orden de la tabla y tiene que saltar a la vista.
      if (d.section === "body" && d.column.index === 3 && Number(d.cell.raw) > 0) {
        d.cell.styles.textColor = COLOR_GRAVEDAD.grave
        d.cell.styles.fontStyle = "bold"
      }
    },
    didDrawPage: cabecera,
  })


  /* ── 4. El detalle, en pagina propia: son cientos de filas ── */
  cursor = nuevaPagina(doc, cabecera)
  cursor = addSectionTitle({
    doc, x: MARGEN, y: cursor, width: ancho,
    title: "Detalle de los excesos",
    subtitle: "los graves primero",
  })

  autoTable(doc, {
    ...estilosDeTabla(6.4),
    startY: cursor,
    margin: { left: MARGEN, right: MARGEN },
    head: [["Gravedad", "Fecha", "Hora", "Vehículo", "Patente", "Dónde empezó",
            "Dónde alcanzó la máxima", "Duración del exceso", "Límite",
            "Máxima alcanzada", "Exceso", "Km"]],
    body: model.detail.map((e) => [
      ETIQUETA_GRAVEDAD[e.gravedad],
      fechaCorta(e.fecha), hora(e.inicio), e.vehiculo, texto(e.patente),
      texto(e.direccionInicio, "Sin dirección"),
      texto(e.direccionMaxima, "Sin dirección"),
      formatDuracion(e.duracionS / 60),
      `${e.limite}`, `${Math.round(e.velMax)}`, `+${Math.round(e.excesoMax)}`,
      nf(1).format(e.km),
    ]),
    columnStyles: {
      0: { cellWidth: 17 }, 1: { cellWidth: 14 }, 2: { cellWidth: 11, halign: "center" },
      4: { cellWidth: 16 }, 5: { cellWidth: "auto" }, 6: { cellWidth: "auto" },
      7: { cellWidth: 18, halign: "right" }, 8: { cellWidth: 13, halign: "right" },
      9: { cellWidth: 14, halign: "right" }, 10: { cellWidth: 14, halign: "right" },
      11: { cellWidth: 12, halign: "right" },
    },
    didParseCell: (d) => {
      if (d.section !== "body" || d.column.index !== 0) return
      const g = GRAVEDADES.find((x) => ETIQUETA_GRAVEDAD[x] === d.cell.raw)
      if (g) {
        d.cell.styles.textColor = COLOR_GRAVEDAD[g]
        d.cell.styles.fontStyle = g === "grave" ? "bold" : "normal"
      }
    },
    didDrawPage: cabecera,
  })
  cursor = doc.lastAutoTable.finalY + 5

  /* ── 5. Observaciones ── */
  if (report.observations?.length) {
    cursor = asegurar({ doc, cursor, alto: 14 + report.observations.length * 6, cabecera })
    cursor = addSectionTitle({
      doc, x: MARGEN, y: cursor, width: ancho,
      title: "Observaciones", subtitle: "generadas sobre los datos de este informe",
    })
    doc.setTextColor(...PDF_COLORS.text)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(7.2)
    for (const linea of report.observations) {
      const partes = doc.splitTextToSize(`•  ${linea}`, ancho - 4)
      cursor = asegurar({ doc, cursor, alto: partes.length * 3.6 + 2, cabecera })
      doc.text(partes, MARGEN + 2, cursor)
      cursor += partes.length * 3.6 + 1.6
    }
  }

  /* Los que no se evaluaron, al pie y no escondidos. */
  if (model.sinTipo.length) {
    cursor = asegurar({ doc, cursor, alto: 16, cabecera })
    cursor = addSectionTitle({
      doc, x: MARGEN, y: cursor, width: ancho,
      title: "Vehículos no evaluados",
      subtitle: "sin tipo asignado: no hay límite que aplicar",
    })
    addNote({
      doc, x: MARGEN, y: cursor, width: ancho,
      lines: model.sinTipo.map(
        (v) => `${v.vehiculo || v.deviceId}${v.patente ? ` (${v.patente})` : ""}`,
      ),
    })
  }

  addRouteReportFooter(doc, { nota: "Fechas y horas en hora de Chile (America/Santiago)" })
  return doc
}

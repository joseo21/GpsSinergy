/**
 * VIAJES Y DETENCIONES: las dos versiones del informe.
 *
 *   básico        por vehículo, la secuencia de detenciones y viajes con
 *                 hora, duración, lugar y kilómetros, y su subtotal.
 *   profesional   indicadores, viajes y km por día, los vehículos con más
 *                 kilómetros, el mapa de dónde se detienen, los lugares
 *                 con más tiempo detenido, las detenciones largas con el
 *                 motor encendido y los hallazgos; después, la tabla del
 *                 básico.
 *
 * Y CADA VERSIÓN TIENE TRES PRESENTACIONES (decisiones del 30-10-2026):
 * el RESUMEN, con una fila por vehículo y día; POR VEHÍCULO, con una fila
 * por vehículo para todo el período; y el DETALLE con cada tramo. Cambia
 * la tabla y nada más: el resto de las páginas es igual.
 *
 * LA DETENCIÓN DEDUCIDA DE UN HUECO DEL EQUIPO NO SE PRESENTA IGUAL
 * (decisión del 30-10-2026): va en cursiva, con fondo gris y la palabra
 * «equipo sin reportar». El color acompaña a la palabra, no la reemplaza.
 */

import {
  MARGEN_DE_TABLA,
  addMetricRow,
  addNote,
  addRouteReportFooter,
  addRouteReportHeader,
  addSectionTitle,
  addSummaryStrip,
  cargarLogo,
  estilosDeTabla,
} from "../itinerarios/routeReportPdf.js"
import { PDF_COLORS } from "../itinerarios/itineraryExportService.js"
import {
  PRESENTACION_DETALLE,
  PRESENTACION_VEHICULO,
  diaLargo,
  diaYHora,
  kmEnPalabras,
  tiempo,
} from "../../utils/reports/tripsStops/tripsStopsModel.js"
import { dibujarBarrasPorDia, dibujarEsquema } from "./pdfEsquemas.js"

const MARGEN = 14
const TOPE_RANKING = 10
const TOPE_LUGARES = 12
const FONDO_DEDUCIDA = [241, 245, 249]
const FONDO_DETENCION = [255, 247, 237]
const COLOR_DEDUCIDA = [148, 163, 184]

const n0 = (v) => Number(v || 0).toLocaleString("es-CL")

const nuevaPagina = (doc, cabecera) => {
  doc.addPage()
  cabecera()
  return 38
}

const asegurar = ({ doc, cursor, alto, cabecera }) => {
  const limite = doc.internal.pageSize.getHeight() - 18
  return cursor + alto > limite ? nuevaPagina(doc, cabecera) : cursor
}

/* ── La tabla ─────────────────────────────────────────────────────── */

const finDeFila = (f) => {
  if (f.enCurso) return "en curso"
  return String(f.finLocal).slice(0, 10) === String(f.inicioLocal).slice(0, 10)
    ? String(f.finLocal).slice(11, 16) : diaYHora(f.finLocal)
}

const lugarDeFila = (f) => {
  if (f.tipo === "detencion") return f.lugar || "—"
  // «a» y no una flecha: la flecha no esta en la tabla WinAnsi del PDF.
  if (f.origen || f.destino) return `${f.origen || "?"} a ${f.destino || "?"}`
  return "—"
}

const subtotal = (x) => [
  x.vehiculo,
  `${n0(x.viajes)} ${x.viajes === 1 ? "viaje" : "viajes"}, ${kmEnPalabras(x.km)}`,
  `${tiempo(x.segundosEnMarcha)} en marcha`,
  `${tiempo(x.segundosDetenido)} detenido` + (x.motorS ? ` (${tiempo(x.motorS)} con motor)` : ""),
].join(" · ")

const COLUMNAS = ["Inicio", "Fin", "Duración", "Qué", "Lugar"]

const tablaDeTramos = ({ doc, autoTable, model, cursor, cabecera }) => {
  const cuerpo = []
  const meta = []
  for (const x of model.porVehiculo) {
    cuerpo.push([{ content: x.vehiculo, colSpan: COLUMNAS.length }])
    meta.push({ tipo: "vehiculo" })
    for (const f of x.filas) {
      cuerpo.push([
        (f.viene ? "antes · " : "") + diaYHora(f.inicioLocal),
        finDeFila(f) + (f.sigue && !f.enCurso ? " · sigue" : ""),
        tiempo(f.duracionS),
        f.texto + (f.fuente === "calculado" ? " · calculado" : ""),
        lugarDeFila(f),
      ])
      meta.push({ tipo: "fila", fila: f })
    }
    cuerpo.push([{ content: subtotal(x), colSpan: COLUMNAS.length }])
    meta.push({ tipo: "subtotal" })
  }
  const estilos = estilosDeTabla(6.4)
  autoTable(doc, {
    ...estilos,
    styles: { ...estilos.styles, cellPadding: { top: 1.1, bottom: 1.1, left: 1.4, right: 1.4 } },
    startY: cursor,
    margin: MARGEN_DE_TABLA,
    head: [COLUMNAS],
    body: cuerpo,
    columnStyles: {
      0: { cellWidth: 27 }, 1: { cellWidth: 25 }, 2: { cellWidth: 18, halign: "right" },
      3: { cellWidth: 92 }, 4: { cellWidth: "auto" },
    },
    didParseCell: (d) => {
      if (d.section !== "body") return
      const m = meta[d.row.index]
      if (m.tipo === "vehiculo") {
        d.cell.styles.fillColor = [232, 236, 245]
        d.cell.styles.textColor = PDF_COLORS.navy
        d.cell.styles.fontStyle = "bold"
        d.cell.styles.fontSize = 7
        return
      }
      if (m.tipo === "subtotal") {
        d.cell.styles.fillColor = PDF_COLORS.white
        d.cell.styles.textColor = PDF_COLORS.slate
        d.cell.styles.fontStyle = "italic"
        d.cell.styles.halign = "right"
        return
      }
      if (m.fila.deducida) {
        d.cell.styles.fillColor = FONDO_DEDUCIDA
        d.cell.styles.textColor = [71, 85, 105]
        d.cell.styles.fontStyle = "italic"
      } else if (m.fila.tipo === "detencion") {
        d.cell.styles.fillColor = FONDO_DETENCION
      }
    },
    didDrawPage: cabecera,
  })
  return doc.lastAutoTable.finalY
}

/* ── El resumen: una fila por vehiculo y dia ─────────────────────── */

const COLUMNAS_RESUMEN = ["Día", "Viajes", "Km", "En marcha", "Detenido", "Detenciones",
                          "Motor encendido detenido", "Equipo sin reportar"]

/* Un cero va como raya: «0 km · 0 s» en cada dia quieto tapa los que no lo son. */
const celdasDeResumen = (x) => [
  n0(x.viajes), x.km ? kmEnPalabras(x.km) : "—",
  x.segundosEnMarcha ? tiempo(x.segundosEnMarcha) : "—",
  x.segundosDetenido ? tiempo(x.segundosDetenido) : "—",
  n0(x.detenciones), x.motorS ? tiempo(x.motorS) : "—",
  x.deducidas ? `${n0(x.deducidas)} ${x.deducidas === 1 ? "detención" : "detenciones"}` : "—",
]

const tablaDeResumen = ({ doc, autoTable, model, cursor, cabecera }) => {
  const cuerpo = []
  const meta = []
  for (const x of model.porVehiculo) {
    cuerpo.push([{ content: x.vehiculo, colSpan: COLUMNAS_RESUMEN.length }])
    meta.push({ tipo: "vehiculo" })
    for (const d of x.dias) {
      cuerpo.push(d.sinReportes
        ? [diaLargo(d.fecha), {
            content: "sin reportes del equipo" + (d.detenciones
              ? ` · ${n0(d.detenciones)} ${d.detenciones === 1 ? "detención" : "detenciones"} sin puntos, ` +
                "contada en este día"
              : ""),
            colSpan: COLUMNAS_RESUMEN.length - 1,
          }]
        : [diaLargo(d.fecha) + (d.calculado ? " · calculado" : ""), ...celdasDeResumen(d)])
      meta.push({ tipo: "fila", dia: d })
    }
    if (x.dias.length > 1) {
      cuerpo.push([`Total ${x.vehiculo}`, ...celdasDeResumen(x)])
      meta.push({ tipo: "subtotal" })
    }
  }
  if (model.porVehiculo.length > 1) {
    cuerpo.push([`Total, ${n0(model.totals.vehiculos)} vehículos`, ...celdasDeResumen(model.totals)])
    meta.push({ tipo: "total" })
  }
  const estilos = estilosDeTabla(6.8)
  autoTable(doc, {
    ...estilos,
    styles: { ...estilos.styles, cellPadding: { top: 1.1, bottom: 1.1, left: 1.4, right: 1.4 } },
    startY: cursor,
    margin: MARGEN_DE_TABLA,
    head: [COLUMNAS_RESUMEN],
    body: cuerpo,
    columnStyles: {
      0: { cellWidth: 46 }, 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" },
      4: { halign: "right" }, 5: { halign: "right" }, 6: { halign: "right" }, 7: { halign: "right" },
    },
    didParseCell: (d) => {
      if (d.section !== "body") return
      const m = meta[d.row.index]
      if (m.tipo === "vehiculo") {
        d.cell.styles.fillColor = [232, 236, 245]
        d.cell.styles.textColor = PDF_COLORS.navy
        d.cell.styles.fontStyle = "bold"
        d.cell.styles.fontSize = 7
      } else if (m.tipo === "subtotal" || m.tipo === "total") {
        d.cell.styles.fillColor = m.tipo === "total" ? [232, 236, 245] : PDF_COLORS.white
        d.cell.styles.textColor = PDF_COLORS.navy
        d.cell.styles.fontStyle = "bold"
      } else if (m.dia.sinReportes) {
        d.cell.styles.textColor = PDF_COLORS.slate
        d.cell.styles.fontStyle = "italic"
      } else if (m.dia.deducidas && d.column.index === 7) {
        // La deducida se marca con la palabra y el fondo, igual que en el detalle.
        d.cell.styles.fillColor = FONDO_DEDUCIDA
        d.cell.styles.fontStyle = "italic"
      }
    },
    didDrawPage: cabecera,
  })
  return doc.lastAutoTable.finalY
}

/* ── Por vehiculo: una fila por vehiculo para todo el periodo ─────── */

const COLUMNAS_VEHICULO = ["Vehículo", ...COLUMNAS_RESUMEN.slice(1), "Vel. máx."]

const tablaPorVehiculo = ({ doc, autoTable, model, cursor, cabecera }) => {
  const velMax = (x) => (x.velMax ? `${n0(x.velMax)} km/h` : "—")
  const cuerpo = model.porVehiculo.map((x) => [x.vehiculo, ...celdasDeResumen(x), velMax(x)])
  const total = model.porVehiculo.length > 1
  if (total) {
    const vm = model.porVehiculo.reduce((m, x) => Math.max(m, x.velMax || 0), 0)
    cuerpo.push([`Total, ${n0(model.totals.vehiculos)} vehículos`, ...celdasDeResumen(model.totals),
                 vm ? `${n0(vm)} km/h` : "—"])
  }
  const estilos = estilosDeTabla(6.8)
  autoTable(doc, {
    ...estilos,
    styles: { ...estilos.styles, cellPadding: { top: 1.1, bottom: 1.1, left: 1.4, right: 1.4 } },
    startY: cursor,
    margin: MARGEN_DE_TABLA,
    head: [COLUMNAS_VEHICULO],
    body: cuerpo,
    columnStyles: Object.fromEntries(COLUMNAS_VEHICULO.map((_, i) =>
      [i, i === 0 ? { cellWidth: 52 } : { halign: "right" }])),
    didParseCell: (d) => {
      if (d.section !== "body") return
      if (total && d.row.index === cuerpo.length - 1) {
        d.cell.styles.fillColor = [232, 236, 245]
        d.cell.styles.textColor = PDF_COLORS.navy
        d.cell.styles.fontStyle = "bold"
      } else if (d.column.index === 7 && model.porVehiculo[d.row.index]?.deducidas) {
        d.cell.styles.fillColor = FONDO_DEDUCIDA
        d.cell.styles.fontStyle = "italic"
      }
    },
    didDrawPage: cabecera,
  })
  return doc.lastAutoTable.finalY
}

const NOTA_POR_VEHICULO =
  "Una fila por vehículo con los totales del período. Cada día, en el Excel o en la presentación " +
  "«Resumen»; cada tramo, en «Detalle»."

const NOTA_DEL_RESUMEN =
  "Un viaje o una detención que cruza la medianoche se cuenta una vez, en el día en que empezó; los " +
  "kilómetros, el tiempo y el motor son los de cada día. Cada tramo, en el Excel o en la presentación «Detalle»."

/* La tabla que toca segun la presentacion, con lo que la explica. */
const tablaPrincipal = ({ doc, autoTable, model, report, cursor, cabecera, ancho }) => {
  if (report.presentacion === PRESENTACION_DETALLE) {
    cursor = leyenda({ doc, x: MARGEN, y: cursor + 1, model }) + 2
    return tablaDeTramos({ doc, autoTable, model, cursor, cabecera })
  }
  const porVehiculo = report.presentacion === PRESENTACION_VEHICULO
  doc.setFont("helvetica", "normal")
  doc.setFontSize(6.2)
  doc.setTextColor(...PDF_COLORS.slate)
  const lineas = doc.splitTextToSize(porVehiculo ? NOTA_POR_VEHICULO : NOTA_DEL_RESUMEN, ancho)
  doc.text(lineas, MARGEN, cursor + 1)
  const tabla = porVehiculo ? tablaPorVehiculo : tablaDeResumen
  return tabla({ doc, autoTable, model, cursor: cursor + lineas.length * 2.8 + 1.5, cabecera })
}

const leyenda = ({ doc, x, y, model }) => {
  doc.setFont("helvetica", "normal")
  doc.setFontSize(6.2)
  let lx = x
  for (const [fondo, texto] of [
    [FONDO_DETENCION, `Detención: ${model.minDetencionS / 60} min o más por debajo de 3 km/h`],
    [PDF_COLORS.white, `Viaje: entre dos detenciones; un movimiento de menos de ${n0(model.corteM)} m no corta una detención`],
    [FONDO_DEDUCIDA, "Equipo sin reportar: el equipo se calló y volvió al mismo lugar"],
  ]) {
    doc.setFillColor(...fondo)
    doc.setDrawColor(...PDF_COLORS.border)
    doc.rect(lx, y - 2.4, 4, 3, "FD")
    lx += 5
    doc.setTextColor(...PDF_COLORS.slate)
    doc.text(texto, lx, y)
    lx += doc.getTextWidth(texto) + 5
  }
  return y + 3
}

const encabezadoDelInforme = ({ doc, report, cursor }) => {
  doc.setTextColor(...PDF_COLORS.slate)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(7)
  doc.text([report.clientLabel, `Emitido ${report.issuedAtLabel}`, report.subtitle]
    .filter(Boolean).join("  ·  "), MARGEN, cursor)
  return cursor + 5
}

/* ───────────────────────── BASICO ───────────────────────── */

export const renderTripsStopsBasicPdf = async ({ jsPDF, autoTable, report }) => {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" })
  const logo = await cargarLogo()
  const ancho = doc.internal.pageSize.getWidth() - MARGEN * 2
  const model = report.model
  const t = model.totals

  const cabecera = () =>
    addRouteReportHeader(doc, { title: "Viajes y detenciones", period: report.periodLabel, aviso: report.sinDatos,
                                brandImage: logo })
  cabecera()
  let cursor = encabezadoDelInforme({ doc, report, cursor: 38 })
  cursor = addSummaryStrip({
    doc, x: MARGEN, y: cursor, width: ancho,
    items: [
      { label: "Viajes", value: n0(t.viajes) },
      { label: "Kilómetros", value: kmEnPalabras(t.km) },
      { label: "En marcha", value: tiempo(t.segundosEnMarcha) },
      { label: "Detenciones", value: n0(t.detenciones) },
    ],
  })
  cursor += 3.5

  if (!model.porVehiculo.length) {
    addNote({ doc, x: MARGEN, y: cursor, width: ancho,
              lines: ["Los vehículos pedidos no tienen viajes ni detenciones en el período."] })
  } else {
    tablaPrincipal({ doc, autoTable, model, report, cursor, cabecera, ancho })
  }

  addRouteReportFooter(doc, {
    nota: "Los mismos viajes y detenciones que muestra el itinerario · hora de Chile",
  })
  return doc
}

/* ─────────────────────── PROFESIONAL ─────────────────────── */

export const renderTripsStopsProPdf = async ({ jsPDF, autoTable, report }) => {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" })
  const logo = await cargarLogo()
  const ancho = doc.internal.pageSize.getWidth() - MARGEN * 2
  const altoPagina = doc.internal.pageSize.getHeight()
  const model = report.model
  const t = model.totals

  const cabecera = () =>
    addRouteReportHeader(doc, { title: "Viajes y detenciones", period: report.periodLabel, aviso: report.sinDatos,
                                brandImage: logo })
  cabecera()
  let cursor = encabezadoDelInforme({ doc, report, cursor: 38 })

  /* ── 1. Indicadores ── */
  cursor = addMetricRow({
    doc, x: MARGEN, y: cursor, width: ancho,
    cards: [
      { label: "Viajes", value: n0(t.viajes), unit: `${n0(t.vehiculos)} vehículos`, accent: PDF_COLORS.navy },
      { label: "Kilómetros", value: kmEnPalabras(t.km), unit: "en los viajes", accent: PDF_COLORS.teal },
      { label: "En marcha", value: tiempo(t.segundosEnMarcha), unit: "3 km/h o más", accent: PDF_COLORS.green },
      { label: "Detenido", value: tiempo(t.segundosDetenido), unit: `${n0(t.detenciones)} detenciones`,
        accent: PDF_COLORS.orange },
      { label: "Detenido con motor", value: tiempo(t.motorS),
        unit: t.segundosEnDetenciones ? `${Math.round((t.motorS * 100) / t.segundosEnDetenciones)} % de lo detenido` : "",
        accent: PDF_COLORS.orange },
    ],
  }) + 7

  /* ── 2. Por dia y el ranking ── */
  const izq = ancho * 0.56
  const der = ancho - izq - 4
  const alto = Math.max(50, altoPagina - cursor - 24)
  addSectionTitle({ doc, x: MARGEN, y: cursor, width: izq, title: "Viajes por día",
                    subtitle: `${model.porDia.length} días` })
  addSectionTitle({ doc, x: MARGEN + izq + 4, y: cursor, width: der,
                    title: "Vehículos con más kilómetros",
                    subtitle: model.ranking.length > TOPE_RANKING
                      ? `los ${TOPE_RANKING} primeros de ${model.ranking.length}` : "" })
  cursor += 6
  dibujarBarrasPorDia({
    doc, x: MARGEN, y: cursor, width: izq, height: alto, dias: model.porDia,
    vacio: "Sin viajes en el período",
    series: [{ clave: "viajes", color: PDF_COLORS.navy, rotulo: "viajes" }],
  })
  autoTable(doc, {
    ...estilosDeTabla(6.6),
    startY: cursor,
    margin: { ...MARGEN_DE_TABLA, left: MARGEN + izq + 4 },
    tableWidth: der,
    head: [["Vehículo", "Viajes", "Km", "En marcha", "Detenido"]],
    body: model.ranking.slice(0, TOPE_RANKING).map((x) => [
      x.vehiculo, n0(x.viajes), kmEnPalabras(x.km), tiempo(x.segundosEnMarcha), tiempo(x.segundosDetenido),
    ]),
    columnStyles: { 1: { halign: "right", cellWidth: 12 }, 2: { halign: "right", cellWidth: 20 },
                    3: { halign: "right", cellWidth: 20 }, 4: { halign: "right", cellWidth: 20 } },
    didDrawPage: cabecera,
  })

  /* ── 3. Donde se detienen, y los hallazgos ── */
  cursor = nuevaPagina(doc, cabecera)
  const anchoMapa = ancho * 0.6
  const anchoHallazgos = ancho - anchoMapa - 5
  addSectionTitle({ doc, x: MARGEN, y: cursor, width: anchoMapa, title: "Dónde se detienen",
                    subtitle: "un punto por lugar; en naranja, con motor encendido 30 min o más" })
  addSectionTitle({ doc, x: MARGEN + anchoMapa + 5, y: cursor, width: anchoHallazgos,
                    title: "Hallazgos", subtitle: "sobre los datos de este informe" })
  cursor += 6
  const altoMapa = Math.min(100, altoPagina - cursor - 22)
  dibujarEsquema({
    doc, x: MARGEN, y: cursor, width: anchoMapa, height: altoMapa,
    geocercas: [], puntos: model.puntos, sinPuntos: "Ninguna detención tiene posición",
    rotuloDeGeocerca: () => "",
    ordenDePuntos: (pts) => [...pts].sort((a, b) => Number(a.motor) - Number(b.motor)),
    colorDePunto: (p) => (p.deducida
      ? { borde: COLOR_DEDUCIDA, relleno: PDF_COLORS.white }
      : { borde: PDF_COLORS.white, relleno: p.motor ? PDF_COLORS.orange : PDF_COLORS.navy }),
  })
  let hy = cursor + 3
  doc.setFont("helvetica", "normal")
  doc.setFontSize(7)
  const hallazgos = report.observations?.length ? report.observations
    : ["Nada que señalar: ninguna de las reglas de hallazgos se cumple en este período."]
  for (const linea of hallazgos) {
    const partes = doc.splitTextToSize(linea, anchoHallazgos - 6)
    doc.setFillColor(...PDF_COLORS.orange)
    doc.circle(MARGEN + anchoMapa + 6.5, hy - 1, 0.8, "F")
    doc.setTextColor(...PDF_COLORS.text)
    doc.text(partes, MARGEN + anchoMapa + 9, hy)
    hy += partes.length * 3.3 + 2.2
  }
  cursor += altoMapa + 8

  /* ── 4. Los lugares con mas tiempo detenido ── */
  if (model.dondeSeDetienen.length) {
    cursor = asegurar({ doc, cursor, alto: 24, cabecera })
    cursor = addSectionTitle({ doc, x: MARGEN, y: cursor, width: ancho,
                               title: "Los lugares con más tiempo detenido",
                               subtitle: model.totalLugares > TOPE_LUGARES
                                 ? `los ${TOPE_LUGARES} primeros de ${n0(model.totalLugares)}` : "" })
    autoTable(doc, {
      ...estilosDeTabla(6.8),
      startY: cursor,
      margin: MARGEN_DE_TABLA,
      head: [["Lugar", "Detenciones", "Vehículos", "Tiempo detenido", "Con motor"]],
      body: model.dondeSeDetienen.slice(0, TOPE_LUGARES).map((x) => [
        x.lugar, n0(x.detenciones), n0(x.vehiculos), tiempo(x.segundos), tiempo(x.motorS),
      ]),
      columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" },
                      4: { halign: "right" } },
      didDrawPage: cabecera,
    })
  }

  /* ── 5. La tabla del basico, en la presentacion pedida ── */
  if (model.porVehiculo.length) {
    cursor = nuevaPagina(doc, cabecera)
    const [titulo, subtitulo] = {
      [PRESENTACION_DETALLE]: ["Detalle", "por vehículo, en orden"],
      [PRESENTACION_VEHICULO]: ["Por vehículo", "una fila por vehículo para todo el período"],
    }[report.presentacion] || ["Resumen por vehículo y día", "una fila por día"]
    cursor = addSectionTitle({ doc, x: MARGEN, y: cursor, width: ancho,
                               title: titulo, subtitle: subtitulo })
    tablaPrincipal({ doc, autoTable, model, report, cursor, cabecera, ancho })
  }

  addRouteReportFooter(doc, {
    nota: "Los mismos viajes y detenciones que muestra el itinerario · hora de Chile",
  })
  return doc
}

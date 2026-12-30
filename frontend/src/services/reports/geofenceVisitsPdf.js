/**
 * VISITAS A GEOCERCAS: las dos versiones del informe.
 *
 *   básico        el resumen por geocerca y la tabla de visitas, agrupada
 *                 por vehículo, con su subtotal.
 *   profesional   indicadores, visitas por día, los vehículos con más
 *                 tiempo dentro, el mapa con las geocercas, los hallazgos
 *                 y el tiempo en cada geocerca; después, la tabla del
 *                 básico.
 *
 * CADA VISITA DICE DE DÓNDE SALE: la que tiene un cruce calculado al pedir
 * el informe --un día que el cálculo nocturno no había cubierto-- lleva el
 * fondo gris Y la palabra «calculada» en el estado. El color acompaña a la
 * palabra, no la reemplaza: el informe se lee igual impreso en blanco y
 * negro.
 *
 * El mapa y las barras son los de `pdfEsquemas.js`, los mismos del informe
 * de eventos de reglas.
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
import { duracion } from "../../utils/alertas/alertaTextos.js"
import {
  FUENTES_DE_VISITA,
  avisosDeForma,
  diaYHora,
  tiempoDeVisita,
} from "../../utils/reports/geofenceVisits/geofenceVisitsModel.js"
import { dibujarBarrasPorDia, dibujarEsquema } from "./pdfEsquemas.js"

const MARGEN = 14
const TOPE_RANKING = 10
const FONDO_CALCULADA = [241, 245, 249]
const COLOR_CALCULADA = [148, 163, 184]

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

const llegadaDeFila = (v) => {
  if (!v.llegadaLocal) return "sin registro"
  return v.llegadaAntes ? `antes · ${diaYHora(v.llegadaLocal)}` : diaYHora(v.llegadaLocal)
}

const salidaDeFila = (v) => {
  if (v.salidaLocal) {
    return v.llegadaLocal && !v.llegadaAntes
      && String(v.salidaLocal).slice(0, 10) === String(v.llegadaLocal).slice(0, 10)
      ? String(v.salidaLocal).slice(11, 16) : diaYHora(v.salidaLocal)
  }
  if (v.abiertaAlCierre) return v.ruta ? "sigue en la ruta" : "sigue dentro"
  return "sin registro"
}

const estadoDeFila = (v) => [
  v.estadoTexto,
  // La entera, si no es la del período: «ya estaba dentro» mide desde el
  // inicio del período, y la visita entera es otro dato.
  v.duracionS !== null && v.segundosEnPeriodo !== null && v.duracionS !== v.segundosEnPeriodo
    ? `entera ${tiempoDeVisita(v.duracionS)}` : "",
  v.fuente === "calculado" ? "calculada" : "",
].filter(Boolean).join(" · ")

const subtotal = (x) => {
  const partes = [x.vehiculo]
  if (x.visitas) partes.push(`${n0(x.visitas)} ${x.visitas === 1 ? "visita" : "visitas"}, ${duracion(x.segundosDentro)} dentro`)
  if (x.recorridos) partes.push(`${n0(x.recorridos)} ${x.recorridos === 1 ? "recorrido" : "recorridos"} de ruta, ${duracion(x.segundosEnRuta)} en ruta`)
  if (x.abiertas) partes.push(`${n0(x.abiertas)} ${x.abiertas === 1 ? "abierta" : "abiertas"} al cierre`)
  return partes.join(" · ")
}

const COLUMNAS = ["Geocerca", "Llegada", "Salida", "Tiempo en el período", "Estado"]

const tablaDeVisitas = ({ doc, autoTable, model, cursor, cabecera }) => {
  const cuerpo = []
  const meta = []
  for (const x of model.porVehiculo) {
    cuerpo.push([{ content: x.vehiculo, colSpan: COLUMNAS.length }])
    meta.push({ tipo: "vehiculo" })
    for (const v of x.filas) {
      cuerpo.push([v.geocerca, llegadaDeFila(v), salidaDeFila(v),
                   tiempoDeVisita(v.segundosEnPeriodo), estadoDeFila(v)])
      meta.push({ tipo: "fila", fila: v })
    }
    cuerpo.push([{ content: subtotal(x), colSpan: COLUMNAS.length }])
    meta.push({ tipo: "subtotal" })
  }
  const estilos = estilosDeTabla(6.5)
  autoTable(doc, {
    ...estilos,
    styles: { ...estilos.styles, cellPadding: { top: 1.1, bottom: 1.1, left: 1.4, right: 1.4 } },
    startY: cursor,
    margin: MARGEN_DE_TABLA,
    head: [COLUMNAS],
    body: cuerpo,
    columnStyles: {
      0: { cellWidth: 52 }, 1: { cellWidth: 30 }, 2: { cellWidth: 24 },
      3: { cellWidth: 26, halign: "right" }, 4: { cellWidth: "auto" },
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
      if (m.fila.fuente === "calculado") {
        d.cell.styles.fillColor = FONDO_CALCULADA
        d.cell.styles.textColor = [71, 85, 105]
      }
      if (m.fila.abiertaAlCierre && d.column.index === 2) {
        d.cell.styles.textColor = PDF_COLORS.orange
        d.cell.styles.fontStyle = "bold"
      }
    },
    didDrawPage: cabecera,
  })
  return doc.lastAutoTable.finalY
}

/** Qué significa el fondo, con la palabra: el color no viaja solo. */
const leyenda = ({ doc, x, y }) => {
  doc.setFont("helvetica", "normal")
  doc.setFontSize(6.2)
  let lx = x
  for (const [fondo, f] of [[PDF_COLORS.white, FUENTES_DE_VISITA.nocturno],
                            [FONDO_CALCULADA, FUENTES_DE_VISITA.calculado]]) {
    doc.setFillColor(...fondo)
    doc.setDrawColor(...PDF_COLORS.border)
    doc.rect(lx, y - 2.4, 4, 3, "FD")
    lx += 5
    const texto = `${f.rotulo}: ${f.explicacion}`
    doc.setTextColor(...PDF_COLORS.slate)
    doc.text(texto, lx, y)
    lx += doc.getTextWidth(texto) + 5
  }
  return y + 3
}

/** Las geocercas del informe en una línea, con lo que no tiene datos. */
const lineaDeGeocercas = (model) => {
  const gs = model.porGeocerca
  const nombres = gs.slice(0, 12).map((g) => `${g.nombre}${g.ruta ? " (ruta)" : ""}${g.activa ? "" : " (desactivada)"}`)
  return nombres.join("  ·  ") + (gs.length > 12 ? `  ·  y ${n0(gs.length - 12)} más` : "")
}

const encabezadoDelInforme = ({ doc, report, ancho, cursor }) => {
  doc.setTextColor(...PDF_COLORS.slate)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(7)
  doc.text([report.clientLabel, `Emitido ${report.issuedAtLabel}`, report.subtitle]
    .filter(Boolean).join("  ·  "), MARGEN, cursor)
  const partes = doc.splitTextToSize(lineaDeGeocercas(report.model), ancho)
  doc.text(partes, MARGEN, cursor + 3.6)
  return cursor + 3.6 + partes.length * 3.2 + 2
}

/** El tiempo en cada geocerca: lo comparten las dos versiones. */
const tablaDeGeocercas = ({ doc, autoTable, model, cursor, cabecera, completa }) => {
  const head = completa
    ? ["Geocerca", "Tipo", "Visitas", "Vehículos", "Siguen abiertas", "Tiempo en el período",
       "Mediana", "Más larga", "Días calculados / sin datos"]
    : ["Geocerca", "Tipo", "Visitas", "Vehículos", "Siguen abiertas", "Tiempo en el período"]
  // La cuenta y QUIENES (asset-reports-7): hasta 4 nombres y «+N».
  const vehiculosDe = (g) => {
    const q = g.quienes || []
    if (!q.length) return n0(g.vehiculos)
    return `${n0(g.vehiculos)}: ${q.slice(0, 4).join(", ")}${q.length > 4 ? ` +${q.length - 4}` : ""}`
  }
  autoTable(doc, {
    ...estilosDeTabla(6.8),
    startY: cursor,
    margin: MARGEN_DE_TABLA,
    head: [head],
    body: model.porGeocerca.map((g) => {
      const base = [g.nombre + (g.activa ? "" : " (desactivada)"),
                    g.ruta ? "ruta" : "área", n0(g.visitas), vehiculosDe(g),
                    n0(g.abiertas), duracion(g.segundos)]
      return completa
        ? [...base, g.medianaS === null ? "—" : tiempoDeVisita(g.medianaS),
           g.maximaS === null ? "—" : tiempoDeVisita(g.maximaS),
           `${n0(g.dias?.calculado || 0)} / ${n0(g.dias?.sinDatos || 0)}`]
        : base
    }),
    columnStyles: Object.fromEntries([2, 4, 5, 6, 7, 8].map((i) => [i, { halign: "right" }])),
    didDrawPage: cabecera,
  })
  return doc.lastAutoTable.finalY
}

/* ───────────────────────── BASICO ───────────────────────── */

export const renderGeofenceVisitsBasicPdf = async ({ jsPDF, autoTable, report }) => {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" })
  const logo = await cargarLogo()
  const ancho = doc.internal.pageSize.getWidth() - MARGEN * 2
  const model = report.model
  const t = model.totals

  const cabecera = () =>
    addRouteReportHeader(doc, { title: "Visitas a geocercas", period: report.periodLabel, aviso: report.sinDatos,
                                brandImage: logo })
  cabecera()
  let cursor = encabezadoDelInforme({ doc, report, ancho, cursor: 38 })

  cursor = addSummaryStrip({
    doc, x: MARGEN, y: cursor, width: ancho,
    items: [
      { label: "Visitas", value: n0(t.visitas) },
      { label: "Tiempo dentro", value: t.segundosDentro ? duracion(t.segundosDentro) : "—" },
      { label: "Recorridos de ruta", value: n0(t.recorridos) },
      { label: "Vehículos", value: n0(t.vehiculos) },
    ],
  })

  // EL AVISO DE LA FORMA EDITADA va tambien en el basico, que no tiene
  // hallazgos: es lo que dice que un dia se midio con otra forma.
  const avisos = avisosDeForma(model)
  if (avisos.length) {
    cursor = addNote({ doc, x: MARGEN, y: cursor + 3, width: ancho, lines: avisos })
  }

  if (!model.visitas.length) {
    addNote({ doc, x: MARGEN, y: cursor + 3, width: ancho,
              lines: ["Ningún vehículo pedido entró ni salió de las geocercas elegidas en el período."] })
  } else {
    cursor = addSectionTitle({ doc, x: MARGEN, y: cursor + 3, width: ancho,
                               title: "Por geocerca", subtitle: "recortado al período" })
    cursor = tablaDeGeocercas({ doc, autoTable, model, cursor, cabecera, completa: false }) + 6
    cursor = asegurar({ doc, cursor, alto: 30, cabecera })
    cursor = addSectionTitle({ doc, x: MARGEN, y: cursor, width: ancho,
                               title: "Visitas", subtitle: "agrupadas por vehículo" })
    cursor = leyenda({ doc, x: MARGEN, y: cursor + 1 }) + 2
    tablaDeVisitas({ doc, autoTable, model, cursor, cabecera })
  }

  addRouteReportFooter(doc, {
    nota: "Visitas armadas con los cruces de cada geocerca · el tiempo se recorta al período · hora de Chile",
  })
  return doc
}

/* ─────────────────────── PROFESIONAL ─────────────────────── */

export const renderGeofenceVisitsProPdf = async ({ jsPDF, autoTable, report }) => {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" })
  const logo = await cargarLogo()
  const ancho = doc.internal.pageSize.getWidth() - MARGEN * 2
  const altoPagina = doc.internal.pageSize.getHeight()
  const model = report.model
  const t = model.totals

  const cabecera = () =>
    addRouteReportHeader(doc, { title: "Visitas a geocercas", period: report.periodLabel, aviso: report.sinDatos,
                                brandImage: logo })
  cabecera()
  let cursor = encabezadoDelInforme({ doc, report, ancho, cursor: 38 })

  /* ── 1. Indicadores ── */
  const tarjetas = [
    { label: "Visitas", value: n0(t.visitas),
      unit: `${n0(t.geocercasConVisitas)} de ${n0(t.geocercas)} geocercas`, accent: PDF_COLORS.navy },
    { label: "Tiempo dentro", value: t.segundosDentro ? duracion(t.segundosDentro) : "—",
      unit: "recortado al período", accent: PDF_COLORS.teal },
    { label: "Visita mediana", value: t.medianaS === null ? "—" : tiempoDeVisita(t.medianaS),
      unit: "las que se saben enteras", accent: PDF_COLORS.orange },
    { label: "Siguen abiertas", value: n0(t.abiertas), unit: "al cierre del período",
      accent: PDF_COLORS.green },
  ]
  if (t.recorridos) {
    tarjetas.push({ label: "Recorridos de ruta", value: n0(t.recorridos),
                    unit: t.segundosEnRuta ? `${duracion(t.segundosEnRuta)} en ruta` : "",
                    accent: PDF_COLORS.teal })
  } else {
    tarjetas.push({ label: "Vehículos", value: n0(t.vehiculos), accent: PDF_COLORS.teal })
  }
  cursor = addMetricRow({ doc, x: MARGEN, y: cursor, width: ancho, cards: tarjetas }) + 7

  /* ── 2. Por día y el ranking ── */
  const izq = ancho * 0.58
  const der = ancho - izq - 4
  const alto = Math.max(50, altoPagina - cursor - 24)
  addSectionTitle({ doc, x: MARGEN, y: cursor, width: izq, title: "Visitas por día",
                    subtitle: `${model.porDia.length} días · por el día de llegada` })
  addSectionTitle({ doc, x: MARGEN + izq + 4, y: cursor, width: der,
                    title: "Vehículos con más tiempo dentro",
                    subtitle: model.ranking.length > TOPE_RANKING
                      ? `los ${TOPE_RANKING} primeros de ${model.ranking.length}` : "" })
  cursor += 6
  dibujarBarrasPorDia({
    doc, x: MARGEN, y: cursor, width: izq, height: alto, dias: model.porDia,
    vacio: "Sin visitas en el período",
    series: [{ clave: "visitas", color: PDF_COLORS.navy, rotulo: "visitas a áreas" },
             { clave: "recorridos", color: PDF_COLORS.teal, rotulo: "recorridos de ruta" }],
  })
  autoTable(doc, {
    ...estilosDeTabla(6.6),
    startY: cursor,
    margin: { ...MARGEN_DE_TABLA, left: MARGEN + izq + 4 },
    tableWidth: der,
    head: [["Vehículo", "Visitas", "Tiempo dentro", "Recorridos"]],
    body: model.ranking.slice(0, TOPE_RANKING).map((x) => [
      x.vehiculo, n0(x.visitas), x.segundosDentro ? duracion(x.segundosDentro) : "—",
      x.recorridos ? n0(x.recorridos) : "—",
    ]),
    columnStyles: { 1: { halign: "right", cellWidth: 14 }, 2: { halign: "right", cellWidth: 22 },
                    3: { halign: "right", cellWidth: 18 } },
    didDrawPage: cabecera,
  })

  /* ── 3. Dónde, y los hallazgos ── */
  cursor = nuevaPagina(doc, cabecera)
  const anchoMapa = ancho * 0.62
  const anchoHallazgos = ancho - anchoMapa - 5
  addSectionTitle({ doc, x: MARGEN, y: cursor, width: anchoMapa, title: "Las geocercas",
                    subtitle: "cada punto es donde empezó una visita" })
  addSectionTitle({ doc, x: MARGEN + anchoMapa + 5, y: cursor, width: anchoHallazgos,
                    title: "Hallazgos", subtitle: "sobre los datos de este informe" })
  cursor += 6
  const altoMapa = Math.min(105, altoPagina - cursor - 22)
  dibujarEsquema({
    doc, x: MARGEN, y: cursor, width: anchoMapa, height: altoMapa,
    geocercas: model.geocercas, puntos: model.puntos, sinPuntos: "Ninguna visita tiene posición",
    rotuloDeGeocerca: (g) => {
      const x = model.porGeocerca.find((p) => p.geofenceId === String(g.id))
      return x?.visitas ? `${g.nombre} · ${n0(x.visitas)} ${x.ruta ? "recorridos" : "visitas"}` : g.nombre
    },
    ordenDePuntos: (pts) => [...pts].sort((a, b) =>
      (a.fuente === "calculado" ? -1 : 0) - (b.fuente === "calculado" ? -1 : 0)),
    colorDePunto: (p) => (p.fuente === "calculado"
      ? { borde: COLOR_CALCULADA, relleno: PDF_COLORS.white }
      : { borde: PDF_COLORS.white, relleno: p.ruta ? PDF_COLORS.teal : PDF_COLORS.navy }),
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

  /* ── 4. El tiempo en cada geocerca ── */
  cursor = asegurar({ doc, cursor, alto: 24, cabecera })
  cursor = addSectionTitle({ doc, x: MARGEN, y: cursor, width: ancho, title: "Tiempo en cada geocerca",
                             subtitle: "recortado al período: no cuenta horas fuera de él" })
  tablaDeGeocercas({ doc, autoTable, model, cursor, cabecera, completa: true })

  /* ── 5. El detalle: la tabla del básico ── */
  if (model.visitas.length) {
    cursor = nuevaPagina(doc, cabecera)
    cursor = addSectionTitle({ doc, x: MARGEN, y: cursor, width: ancho, title: "Detalle de las visitas",
                               subtitle: "agrupado por vehículo" })
    cursor = leyenda({ doc, x: MARGEN, y: cursor + 1 }) + 2
    tablaDeVisitas({ doc, autoTable, model, cursor, cabecera })
  }

  addRouteReportFooter(doc, {
    nota: "Visitas armadas con los cruces de cada geocerca · el tiempo se recorta al período · hora de Chile",
  })
  return doc
}

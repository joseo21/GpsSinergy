/**
 * EVENTOS DE REGLAS: las dos versiones del informe.
 *
 *   básico        la tabla, agrupada por vehículo, con su subtotal.
 *   profesional   indicadores, eventos por día, ranking de vehículos, el
 *                 mapa de dónde ocurrieron, el tiempo en cada geocerca y
 *                 los hallazgos; después, la tabla del básico.
 *
 * CADA FILA DICE DE DÓNDE SALE, y es lo que hace que el informe se pueda
 * creer: «Alerta» es la bandeja tal cual, «Retroactiva» es la regla
 * aplicada a datos anteriores, «Calculada» es lo que el motor dice de un
 * día en que la regla no avisaba. Las tres se distinguen por el fondo de
 * la fila Y por la palabra en la columna de atención: el color acompaña a
 * la palabra, no la reemplaza, y el informe se lee igual impreso en
 * blanco y negro.
 *
 * EL MAPA ES UN ESQUEMA SIN CALLES: vive en `pdfEsquemas.js`, junto con
 * las barras por día, porque lo comparte el informe de visitas.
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
import { dibujarBarrasPorDia, dibujarEsquema } from "./pdfEsquemas.js"
import { COLORES, duracion } from "../../utils/alertas/alertaTextos.js"
import {
  ATENCION_MASIVA,
  FUENTES,
  diaYHora,
  duracionDeFila,
  soloHora,
} from "../../utils/reports/ruleEvents/ruleEventsModel.js"

const MARGEN = 14
const TOPE_RANKING = 10

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const COLOR_DE_NIVEL = Object.fromEntries(Object.entries(COLORES).map(([k, v]) => [k, rgb(v)]))

/* El fondo de la fila según de dónde sale. El de la bandeja, el normal. */
const FONDO_DE_FUENTE = {
  calculada: [241, 245, 249],
  retroactiva: [245, 243, 255],
}
const COLOR_CALCULADOS = [148, 163, 184]

const NIVEL_CORTO = { critica: "Crít.", advertencia: "Adv.", informativa: "Info." }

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

const inicioDeFila = (f) => {
  if (f.esVisita && !f.inicioLocal) return "antes de los datos"
  if (f.esVisita && f.aperturaAntes) return `antes, ${diaYHora(f.inicioLocal)}`
  return diaYHora(f.inicioLocal)
}

const finDeFila = (f) => {
  if (f.esVisita && !f.finLocal) return f.ruta ? "sigue fuera" : "sigue dentro"
  if (!f.finLocal || !(Number(f.duracionS) > 0 || f.esVisita)) return "—"
  return String(f.finLocal).slice(0, 10) === String(f.inicioLocal || "").slice(0, 10)
    ? soloHora(f.finLocal)
    : diaYHora(f.finLocal)
}

const detalleDeFila = (f) =>
  f.superpuesta ? `${f.detalleTexto} · se superpone con la anterior` : f.detalleTexto

const subtotal = (v) => {
  const partes = [`${v.vehiculo} · ${n0(v.eventos)} ${v.eventos === 1 ? "evento" : "eventos"}`]
  if (v.segundos) {
    partes.push(`${duracion(v.segundos)}${v.superpuestas ? " (sin contar superpuestos dos veces)" : ""}`)
  }
  if (v.visitas) {
    partes.push(`${n0(v.visitas)} ${v.visitas === 1 ? "visita" : "visitas"}, ` +
                `${duracion(v.segundosDentro)} dentro`)
  }
  if (v.abiertas) partes.push(`${n0(v.abiertas)} ${v.abiertas === 1 ? "abierta" : "abiertas"}`)
  return partes.join(" · ")
}

const COLUMNAS = ["Regla", "Inicio", "Fin", "Duración", "Lugar", "Detalle", "Nivel", "Atención"]

/** La tabla del básico, que el profesional repite al final. */
const tablaDeEventos = ({ doc, autoTable, model, cursor, cabecera }) => {
  const cuerpo = []
  const meta = []
  for (const v of model.porVehiculo) {
    cuerpo.push([{ content: v.vehiculo, colSpan: COLUMNAS.length }])
    meta.push({ tipo: "vehiculo" })
    for (const f of v.filas) {
      cuerpo.push([
        f.regla, inicioDeFila(f), finDeFila(f),
        f.esVisita ? duracionDeFila(f.duracionS ?? f.segundosEnPeriodo) : duracionDeFila(f.duracionS),
        f.lugar || "Sin dirección", detalleDeFila(f), NIVEL_CORTO[f.nivel] || f.nivel,
        f.atencionTexto,
      ])
      meta.push({ tipo: "fila", fila: f })
    }
    cuerpo.push([{ content: subtotal(v), colSpan: COLUMNAS.length }])
    meta.push({ tipo: "subtotal" })
  }

  /*
   * UNA FILA, UN RENGLON. Con la regla en 30 mm, «exceso de velocidad
   * 100 KM/H» partia 1.255 de 1.691 filas en dos y el basico salia de 100
   * paginas (medido sobre el 20 al 28-10-2026). Las columnas se midieron
   * contra los textos reales: la regla, el lugar y la atencion.
   */
  const estilos = estilosDeTabla(6.3)
  autoTable(doc, {
    ...estilos,
    styles: { ...estilos.styles, cellPadding: { top: 1.1, bottom: 1.1, left: 1.4, right: 1.4 } },
    startY: cursor,
    margin: MARGEN_DE_TABLA,
    head: [COLUMNAS],
    body: cuerpo,
    columnStyles: {
      0: { cellWidth: 38 }, 1: { cellWidth: 19 }, 2: { cellWidth: 16 },
      3: { cellWidth: 15, halign: "right" }, 4: { cellWidth: 50 }, 5: { cellWidth: "auto" },
      6: { cellWidth: 10, halign: "center" }, 7: { cellWidth: 42 },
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
      const fondo = FONDO_DE_FUENTE[m.fila.fuente]
      if (fondo) d.cell.styles.fillColor = fondo
      if (m.fila.fuente === "calculada") d.cell.styles.textColor = [71, 85, 105]
      if (d.column.index === 6) {
        d.cell.styles.textColor = COLOR_DE_NIVEL[m.fila.nivel] || PDF_COLORS.text
        d.cell.styles.fontStyle = "bold"
      }
    },
    didDrawPage: cabecera,
  })
  return doc.lastAutoTable.finalY
}

/** Qué significa cada fondo, con la palabra: el color no viaja solo. */
const leyenda = ({ doc, x, y }) => {
  doc.setFont("helvetica", "normal")
  doc.setFontSize(6.2)
  let lx = x
  const muestra = (fondo, texto) => {
    doc.setFillColor(...fondo)
    doc.setDrawColor(...PDF_COLORS.border)
    doc.rect(lx, y - 2.4, 4, 3, "FD")
    lx += 5
    doc.setTextColor(...PDF_COLORS.slate)
    doc.text(texto, lx, y)
    lx += doc.getTextWidth(texto) + 5
  }
  muestra(PDF_COLORS.white, `${FUENTES.alerta.rotulo}: ${FUENTES.alerta.explicacion}`)
  muestra(FONDO_DE_FUENTE.retroactiva, `${FUENTES.retroactiva.rotulo}: la regla aplicada a datos anteriores`)
  muestra(FONDO_DE_FUENTE.calculada, `${FUENTES.calculada.rotulo}: la regla no avisaba, lo calcula el motor`)
  doc.setTextColor(...PDF_COLORS.slate)
  doc.text(ATENCION_MASIVA, x, y + 3.4)
  return y + 6
}

const lineaDeReglas = (model) =>
  model.reglas.map((r) => {
    const calc = r.diasCalculados?.length
      ? ` (${r.diasCalculados.length} ${r.diasCalculados.length === 1 ? "día calculado" : "días calculados"})`
      : ""
    return `${r.nombre} · ${String(r.tipoRotulo || r.tipo).toLowerCase()}` +
      `${r.activa ? "" : " · inactiva"}${calc}`
  }).join("   |   ")

const encabezadoDelInforme = ({ doc, report, ancho, cursor }) => {
  doc.setTextColor(...PDF_COLORS.slate)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(7)
  doc.text(
    [report.clientLabel, `Emitido ${report.issuedAtLabel}`, report.subtitle]
      .filter(Boolean).join("  ·  "),
    MARGEN, cursor,
  )
  const partes = doc.splitTextToSize(lineaDeReglas(report.model), ancho)
  doc.text(partes, MARGEN, cursor + 3.6)
  return cursor + 3.6 + partes.length * 3.2 + 2
}

/* ───────────────────────── BASICO ───────────────────────── */

export const renderRuleEventsBasicPdf = async ({ jsPDF, autoTable, report }) => {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" })
  const logo = await cargarLogo()
  const ancho = doc.internal.pageSize.getWidth() - MARGEN * 2
  const model = report.model
  const t = model.totals

  const cabecera = () =>
    addRouteReportHeader(doc, { title: "Eventos de reglas", period: report.periodLabel, aviso: report.sinDatos,
                                brandImage: logo })
  cabecera()
  let cursor = encabezadoDelInforme({ doc, report, ancho, cursor: 38 })

  cursor = addSummaryStrip({
    doc, x: MARGEN, y: cursor, width: ancho,
    items: [
      { label: "Eventos", value: n0(t.eventos) },
      { label: "De la bandeja", value: n0(t.deLaBandeja) },
      { label: "Calculados", value: n0(t.calculados) },
      { label: "Vehículos", value: n0(t.vehiculos) },
    ],
  })
  cursor = leyenda({ doc, x: MARGEN, y: cursor + 4.5 }) + 2

  if (!model.filas.length) {
    addNote({ doc, x: MARGEN, y: cursor, width: ancho,
              lines: ["Ninguna de las reglas elegidas tuvo eventos en el período y los vehículos pedidos."] })
  } else {
    tablaDeEventos({ doc, autoTable, model, cursor, cabecera })
  }

  addRouteReportFooter(doc, {
    nota: "Las filas «Alerta» son las de la bandeja de alertas del mismo período · hora de Chile",
  })
  return doc
}

/* ─────────────────────── PROFESIONAL ─────────────────────── */

/** Eventos por día: los de la bandeja abajo, los calculados encima. */
const dibujarPorDia = ({ doc, x, y, width, height, dias }) =>
  dibujarBarrasPorDia({
    doc, x, y, width, height, dias, vacio: "Sin eventos en el período",
    series: [{ clave: "bandeja", color: PDF_COLORS.navy, rotulo: "de la bandeja" },
             { clave: "calculados", color: COLOR_CALCULADOS, rotulo: "calculados" }],
  })

const dibujarMapa = ({ doc, x, y, width, height, model }) =>
  dibujarEsquema({
    doc, x, y, width, height, geocercas: model.geocercas, puntos: model.puntos,
    rotuloDeGeocerca: (g) => {
      const visitas = model.porGeocerca.find((v) => v.geofenceId === String(g.id))
      return visitas ? `${g.nombre} · ${n0(visitas.visitas)} ${visitas.ruta ? "excursiones" : "visitas"}`
        : g.nombre
    },
    // Lo calculado primero y lo de la bandeja encima: es lo que se aviso.
    ordenDePuntos: (pts) => [...pts].sort((a, b) =>
      (a.fuente === "calculada" ? -1 : 0) - (b.fuente === "calculada" ? -1 : 0)),
    colorDePunto: (p) => (p.fuente === "calculada"
      ? { borde: COLOR_CALCULADOS, relleno: PDF_COLORS.white }
      : { borde: PDF_COLORS.white, relleno: COLOR_DE_NIVEL[p.nivel] || PDF_COLORS.navy }),
  })

export const renderRuleEventsProPdf = async ({ jsPDF, autoTable, report }) => {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" })
  const logo = await cargarLogo()
  const anchoPagina = doc.internal.pageSize.getWidth()
  const ancho = anchoPagina - MARGEN * 2
  const altoPagina = doc.internal.pageSize.getHeight()
  const model = report.model
  const t = model.totals

  const cabecera = () =>
    addRouteReportHeader(doc, { title: "Eventos de reglas", period: report.periodLabel, aviso: report.sinDatos,
                                brandImage: logo })
  cabecera()
  let cursor = encabezadoDelInforme({ doc, report, ancho, cursor: 38 })

  /* ── 1. Indicadores ── */
  const tarjetas = [
    { label: "Eventos", value: n0(t.eventos),
      unit: t.calculados ? `${n0(t.calculados)} calculados` : "de la bandeja",
      accent: PDF_COLORS.navy },
    { label: "Alertas atendidas", value: t.pctAtendidas === null ? "—" : `${t.pctAtendidas} %`,
      unit: t.alertas ? `${n0(t.sinAtender)} sin atender` : "sin alertas",
      accent: PDF_COLORS.green },
    { label: "Hasta la primera atención", value: t.medianaPrimeraAtencionS === null
        ? "—" : duracion(t.medianaPrimeraAtencionS), unit: "mediana", accent: PDF_COLORS.orange },
    { label: "Críticas", value: n0(t.porNivel.critica), accent: COLOR_DE_NIVEL.critica },
  ]
  if (t.visitas || t.excursiones) {
    tarjetas.push({ label: t.visitas ? "Visitas a geocercas" : "Excursiones de ruta",
                    value: n0(t.visitas || t.excursiones),
                    unit: `${n0(t.abiertas)} ${t.abiertas === 1 ? "abierta" : "abiertas"}`,
                    accent: PDF_COLORS.teal })
  } else {
    tarjetas.push({ label: "Vehículos", value: n0(t.vehiculos), accent: PDF_COLORS.teal })
  }
  cursor = addMetricRow({ doc, x: MARGEN, y: cursor, width: ancho, cards: tarjetas }) + 7

  /* ── 2. Por día y el ranking ── */
  const izq = ancho * 0.58
  const der = ancho - izq - 4
  const alto = Math.max(50, altoPagina - cursor - 24)
  addSectionTitle({ doc, x: MARGEN, y: cursor, width: izq, title: "Eventos por día",
                    subtitle: `${model.porDia.length} días` })
  addSectionTitle({ doc, x: MARGEN + izq + 4, y: cursor, width: der,
                    title: "Vehículos con más eventos",
                    subtitle: model.ranking.length > TOPE_RANKING
                      ? `los ${TOPE_RANKING} primeros de ${model.ranking.length}` : "" })
  cursor += 6
  dibujarPorDia({ doc, x: MARGEN, y: cursor, width: izq, height: alto, dias: model.porDia })
  autoTable(doc, {
    ...estilosDeTabla(6.6),
    startY: cursor,
    margin: { ...MARGEN_DE_TABLA, left: MARGEN + izq + 4 },
    tableWidth: der,
    head: [["Vehículo", "Eventos", "Tiempo", "Visitas"]],
    body: model.ranking.slice(0, TOPE_RANKING).map((v) => [
      v.vehiculo, n0(v.eventos), v.segundos ? duracion(v.segundos) : "—",
      v.visitas ? n0(v.visitas) : "—",
    ]),
    columnStyles: { 1: { halign: "right", cellWidth: 15 }, 2: { halign: "right", cellWidth: 20 },
                    3: { halign: "right", cellWidth: 14 } },
    didDrawPage: cabecera,
  })

  /* ── 3. Dónde ocurrieron, y los hallazgos ── */
  cursor = nuevaPagina(doc, cabecera)
  const anchoMapa = ancho * 0.62
  const anchoHallazgos = ancho - anchoMapa - 5
  addSectionTitle({ doc, x: MARGEN, y: cursor, width: anchoMapa, title: "Dónde ocurrieron",
                    subtitle: `${n0(model.puntos.length)} con posición` })
  addSectionTitle({ doc, x: MARGEN + anchoMapa + 5, y: cursor, width: anchoHallazgos,
                    title: "Hallazgos", subtitle: "sobre los datos de este informe" })
  cursor += 6
  const altoMapa = Math.min(105, altoPagina - cursor - 22)
  dibujarMapa({ doc, x: MARGEN, y: cursor, width: anchoMapa, height: altoMapa, model })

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
  if (model.porGeocerca.length) {
    cursor = asegurar({ doc, cursor, alto: 24, cabecera })
    cursor = addSectionTitle({ doc, x: MARGEN, y: cursor, width: ancho,
                               title: "Tiempo en cada geocerca",
                               subtitle: "recortado al período: no cuenta horas fuera de él" })
    autoTable(doc, {
      ...estilosDeTabla(6.8),
      startY: cursor,
      margin: MARGEN_DE_TABLA,
      head: [["Geocerca", "Tipo", "Visitas", "Vehículos", "Siguen abiertas", "Tiempo en el período",
              "Mediana", "Más larga", "Más lejos del eje"]],
      body: model.porGeocerca.map((g) => [
        g.nombre, g.ruta ? "ruta: excursiones fuera" : "área: tiempo dentro",
        n0(g.visitas), n0(g.vehiculos), n0(g.abiertas), duracion(g.segundos),
        g.medianaS === null ? "—" : duracion(g.medianaS),
        g.maximaS === null ? "—" : duracion(g.maximaS),
        g.ruta ? (g.masLejosM === null ? "—"
          : g.masLejosM >= model.distanciaTopeM ? `más de ${model.distanciaTopeM / 1000} km`
            : `${n0(Math.round(g.masLejosM))} m`) : "—",
      ]),
      columnStyles: { 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" },
                      5: { halign: "right" }, 6: { halign: "right" }, 7: { halign: "right" },
                      8: { halign: "right" } },
      didDrawPage: cabecera,
    })
  }

  /* ── 5. El detalle: la tabla del básico ── */
  cursor = nuevaPagina(doc, cabecera)
  cursor = addSectionTitle({ doc, x: MARGEN, y: cursor, width: ancho, title: "Detalle de los eventos",
                             subtitle: "agrupado por vehículo" })
  cursor = leyenda({ doc, x: MARGEN, y: cursor + 1 }) + 2
  if (model.filas.length) tablaDeEventos({ doc, autoTable, model, cursor, cabecera })

  addRouteReportFooter(doc, {
    nota: "Las filas «Alerta» son las de la bandeja de alertas del mismo período · hora de Chile",
  })
  return doc
}

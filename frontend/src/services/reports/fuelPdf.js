/**
 * CONSUMO DE COMBUSTIBLE: las dos versiones del informe.
 *
 *   BASICO       una fila por vehiculo y dia, agrupada por vehiculo con
 *                subtotal y total general. Vertical.
 *   PROFESIONAL  indicadores de flota, consumo por dia, ranking por
 *                eficiencia, comparacion con el periodo anterior,
 *                hallazgos, y las cargas y caidas de nivel. Apaisado.
 *
 * Aca NO se calcula nada: los numeros llegan de
 * `utils/reports/fuel/fuelReportModel.js`.
 *
 * Los graficos se dibujan con primitivas de jsPDF y no con un canvas: el
 * generador de informes programados corre en Node y ahi no hay canvas.
 *
 * Nada de caracteres fuera de cp1252 en los textos: la fuente base del
 * PDF no los tiene y salen como basura. Lo vigila `textoDePdf.test.js`.
 */

import {
  MARGEN_DE_TABLA,
  addMetricCard,
  addNote,
  addRouteReportFooter,
  addRouteReportHeader,
  addSectionTitle,
  cargarLogo,
  estilosDeTabla,
} from "../itinerarios/routeReportPdf.js"
import { PDF_COLORS } from "../itinerarios/itineraryExportService.js"
import { formatearFecha, formatearHoraCorta } from "../../utils/formatoHora.js"
import { TOPE_RANKING } from "../../utils/reports/fuel/fuelReportModel.js"
import { rangoDeRendimiento } from "../../utils/reports/fuel/fuelEfficiencyRanges.js"

const MARGEN = 14
const VERDE = [11, 122, 50]
const ROJO = [179, 46, 46]

/* Cuantas filas de eventos entran en el PDF. El resto esta en el Excel. */
const TOPE_EVENTOS = 25

/*
 * La rampa del consumo: UN tono, de claro a oscuro.
 *
 * Calida porque el consumo es lo que se quiere BAJAR: cuanto mas oscura
 * la barra, mas litros. Un azul "frio" para un gasto se lee al reves. Es
 * la misma decision que la rampa de ralenti.
 */
const RAMPA = [
  [253, 216, 168],
  [249, 176, 100],
  [233, 126, 42],
  [166, 78, 10],
]

const nf = (digitos) =>
  new Intl.NumberFormat("es-CL", {
    minimumFractionDigits: digitos, maximumFractionDigits: digitos,
  })

const F1 = nf(1)
const F0 = nf(0)
const F2 = nf(2)

/** Litros. Siempre con un decimal: el contador sube de a 0,1 L. */
const l1 = (valor) => (valor === null || valor === undefined ? "-" : `${F1.format(valor)} L`)
const km0 = (valor) => (valor === null || valor === undefined ? "-" : `${F0.format(valor)} km`)
const r2 = (valor) => (valor === null || valor === undefined ? "-" : F2.format(valor))
const pct = (valor) => (valor === null || valor === undefined ? "-" : `${F0.format(valor)}%`)

/*
 * La variacion contra el periodo anterior. El signo va con un mas o un
 * menos ASCII: el menos tipografico (U+2212) no esta en la fuente base
 * del PDF y sale como una comilla.
 */
const variacion = (valor) =>
  valor === null || valor === undefined
    ? ""
    : `${valor > 0 ? "+" : ""}${F1.format(valor)}% vs. período anterior`

const hora = (ts) => (ts ? formatearHoraCorta(ts, "-") : "-")

/*
 * Una fecha "2026-10-06" ya es un dia de CHILE: viene del
 * `AT TIME ZONE 'America/Santiago'` de la consulta.
 *
 * Pasarla por `new Date()` la toma como medianoche UTC, que en Chile es
 * el dia anterior a las 21:00, y el informe mostraba TODAS las fechas
 * corridas un dia para atras. Se arma al mediodia UTC, que cae en el
 * mismo dia en cualquier zona de Chile.
 */
const fecha = (valor) => {
  if (!valor) return "-"
  const texto = String(valor)
  const [a, m, d] = texto.slice(0, 10).split("-").map(Number)
  if (!a || !m || !d) return texto
  // Con hora: es un instante, no un dia. Se formatea tal cual.
  if (texto.length > 10) return formatearFecha(valor, "-")
  return formatearFecha(new Date(Date.UTC(a, m - 1, d, 12)), "-")
}

const asegurar = ({ doc, cursor, alto, cabecera }) => {
  if (cursor + alto <= doc.internal.pageSize.getHeight() - 18) return cursor
  doc.addPage()
  cabecera()
  return 38
}

/*
 * El alcance del informe, arriba y no en el pie.
 *
 * Un informe de consumo que no dice que cubre SOLO los equipos con
 * contador CAN se lee como si la flota entera estuviera medida, y los
 * vehiculos que faltan parecen vehiculos que no consumieron.
 */
const ALCANCE =
  "Este informe cubre únicamente los vehículos que reportan contador de combustible " +
  "por CAN. Los litros son la diferencia entre la última y la primera lectura del " +
  "contador, no la suma de las lecturas."

const notasDe = (report) => {
  const m = report.model
  const c = m.comparacion

  return [
    ALCANCE,
    m.totals.litrosSinRecorrido > 0
      ? `${l1(m.totals.litrosSinRecorrido)} se gastaron en vehículos que casi no se ` +
        "movieron, así que no tienen rendimiento comparable. Están en el total y " +
        "fuera del promedio."
      : "",
    c && !c.deTodos
      ? `La comparación con el período anterior se hace sobre los ${c.equipos} ` +
        `${c.equipos === 1 ? "vehículo" : "vehículos"} que reportaron en los dos ` +
        `períodos, de ${m.totals.assets}: el resto no tiene con qué compararse.`
      : "",
    report.incluyeDiaEnCurso
      ? "El día de hoy está incluido y va a seguir sumando consumo hasta que cierre."
      : "",
  ]
}

/** Las tarjetas de indicadores, iguales en las dos versiones. */
const tarjetasDe = (report) => {
  const t = report.model.totals
  const c = report.model.comparacion
  const precio = report.model.precio

  return [
    {
      label: "Combustible",
      value: F1.format(t.litros),
      unit: "L",
      accent: PDF_COLORS.orange,
      nota: variacion(c?.litros),
      notaColor: c?.litros === null || c?.litros === undefined
        ? PDF_COLORS.slate
        : c.litros <= 0 ? VERDE : ROJO,
    },
    {
      label: "Recorrido medido",
      value: F0.format(t.km),
      unit: "km",
      nota: variacion(c?.km),
      notaColor: PDF_COLORS.slate,
    },
    {
      label: "Rendimiento",
      value: t.rendimiento === null ? "-" : F2.format(t.rendimiento),
      unit: "km/L",
      nota: variacion(c?.rendimiento),
      // Mas km por litro es MEJOR, asi que el verde va con el signo
      // positivo. En la tarjeta de litros es al revés, y por eso cada
      // una decide su color en vez de compartir una regla por el signo.
      notaColor: c?.rendimiento === null || c?.rendimiento === undefined
        ? PDF_COLORS.slate
        : c.rendimiento >= 0 ? VERDE : ROJO,
    },
    {
      label: "Consumo",
      value: t.litrosPor100 === null ? "-" : F1.format(t.litrosPor100),
      unit: "L/100 km",
      nota: `${t.assets} ${t.assets === 1 ? "vehículo" : "vehículos"} con medición CAN`,
      notaColor: PDF_COLORS.slate,
    },
    {
      label: "Costo estimado",
      value: t.costo === null ? "sin precio" : F0.format(t.costo),
      unit: t.costo === null ? "" : (precio?.moneda || "CLP"),
      accent: t.costo === null ? PDF_COLORS.border : PDF_COLORS.navy,
      nota: t.costo === null
        ? "cargá el precio del litro para verlo"
        : precio?.registradoEn
          ? `a ${F0.format(precio.precioLitro)}/L del ${fecha(precio.registradoEn)}`
          : `a ${F0.format(precio.precioLitro)}/L`,
      notaColor: PDF_COLORS.slate,
    },
  ]
}

const tarjetasDeResumen = ({ doc, x, y, width, tarjetas }) => {
  const alto = 26
  const sep = 3
  const ancho = (width - sep * (tarjetas.length - 1)) / tarjetas.length

  tarjetas.forEach((t, i) => {
    const cx = x + (ancho + sep) * i
    addMetricCard({
      doc, x: cx, y, width: ancho, height: alto,
      label: t.label, value: t.value, unit: t.unit,
      accent: t.accent || PDF_COLORS.navy,
    })

    if (t.nota) {
      doc.setFont("helvetica", "normal")
      doc.setFontSize(5.8)
      doc.setTextColor(...(t.notaColor || PDF_COLORS.slate))
      // Hasta dos renglones y recortado al ancho de la tarjeta: jsPDF no
      // recorta, sigue dibujando sobre la tarjeta de al lado.
      const lineas = doc.splitTextToSize(t.nota, ancho - 8).slice(0, 2)
      lineas.forEach((linea, j) => {
        doc.text(linea, cx + 5.5, y + alto - 3.5 - (lineas.length - 1 - j) * 2.8)
      })
    }
  })

  return y + alto + 4
}

/* ───────────────────────── BASICO ───────────────────────── */

export const renderFuelBasicPdf = async ({ jsPDF, autoTable, report }) => {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" })
  const logo = await cargarLogo()
  const ancho = doc.internal.pageSize.getWidth() - MARGEN * 2
  const m = report.model
  const t = m.totals

  const cabecera = () =>
    addRouteReportHeader(doc, {
      title: report.title,
      period: report.periodLabel, aviso: report.sinDatos,
      brandImage: logo,
    })

  cabecera()
  let cursor = 38

  cursor = tarjetasDeResumen({
    doc, x: MARGEN, y: cursor, width: ancho, tarjetas: tarjetasDe(report),
  })
  cursor = addNote({ doc, x: MARGEN, y: cursor, width: ancho, lines: notasDe(report) })
  cursor += 6

  if (!m.assets.length) {
    addSectionTitle({
      doc, x: MARGEN, y: cursor, width: ancho,
      title: "Sin vehículos con medición de combustible",
      subtitle: "Ninguno de los equipos de la empresa reportó contador CAN en el período.",
    })
    addRouteReportFooter(doc)
    return doc
  }

  /*
   * UNA TABLA POR VEHICULO, una fila por dia, con su subtotal.
   *
   * A diferencia de horas de motor --donde el basico es una fila por
   * vehiculo porque el detalle diario daba 29 paginas-- aca el detalle
   * por dia ES lo pedido: el consumo de un dia se compara con la hoja de
   * ruta de ese dia, y para eso hace falta la fila del dia.
   */
  m.assets.forEach((v) => {
    cursor = asegurar({ doc, cursor, alto: 26, cabecera })

    addSectionTitle({
      doc, x: MARGEN, y: cursor, width: ancho,
      title: v.vehiculo,
      subtitle:
        `${v.dias.length} ${v.dias.length === 1 ? "día" : "días"} con medición · ` +
        `${l1(v.litros)} · ${km0(v.kmComb)}` +
        (v.rendimiento === null ? "" : ` · ${r2(v.rendimiento)} km/L`),
    })
    cursor += 7

    autoTable(doc, {
      ...estilosDeTabla(7.4),
      startY: cursor,
      margin: MARGEN_DE_TABLA,
      head: [["Fecha", "Última lectura", "Kilometraje", "Consumo", "km/L", "Estanque"]],
      body: v.dias.map((d) => [
        fecha(d.fecha),
        hora(d.tsFin),
        d.km === null ? "-" : km0(d.km),
        l1(d.litros),
        r2(d.rendimiento),
        d.nivelFin === null ? "sin dato" : pct(d.nivelFin),
      ]),
      foot: [[
        "Subtotal",
        "",
        km0(v.kmComb),
        l1(v.litros),
        r2(v.rendimiento),
        v.nivelFin === null ? "sin dato" : pct(v.nivelFin),
      ]],
      showFoot: "lastPage",
      columnStyles: {
        0: { cellWidth: 30 },
        1: { cellWidth: 30, halign: "center" },
        2: { cellWidth: 34, halign: "right" },
        3: { cellWidth: 30, halign: "right" },
        4: { cellWidth: 24, halign: "right" },
        5: { cellWidth: "auto", halign: "right" },
      },
      didDrawPage: cabecera,
    })

    cursor = doc.lastAutoTable.finalY + 6
  })

  /* El total general, aparte y marcado. */
  cursor = asegurar({ doc, cursor, alto: 16, cabecera })
  doc.setFillColor(...PDF_COLORS.navy)
  doc.roundedRect(MARGEN, cursor, ancho, 11, 1.4, 1.4, "F")
  doc.setTextColor(...PDF_COLORS.white)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(8.4)
  doc.text("TOTAL DEL PERÍODO", MARGEN + 4, cursor + 7)
  doc.setFontSize(10)
  doc.text(
    `${l1(t.litros)} · ${km0(t.km)}` +
      (t.rendimiento === null ? "" : ` · ${r2(t.rendimiento)} km/L`),
    MARGEN + ancho - 4, cursor + 7.4, { align: "right" },
  )

  addRouteReportFooter(doc)
  return doc
}

/* ──────────────────── PROFESIONAL ──────────────────── */

/** Las barras de consumo por dia. */
const serieDeConsumo = ({ doc, x, y, width, height, dias }) => {
  const maximo = Math.max(...dias.map((d) => d.litros), 1)
  const paso = width / Math.max(dias.length, 1)
  const anchoBarra = Math.min(paso * 0.62, 7)

  doc.setDrawColor(...PDF_COLORS.border)
  doc.setLineWidth(0.2)
  doc.line(x, y + height, x + width, y + height)

  dias.forEach((d, i) => {
    const alto = maximo > 0 ? (d.litros / maximo) * (height - 4) : 0
    const cx = x + paso * i + (paso - anchoBarra) / 2
    const tono = RAMPA[Math.min(RAMPA.length - 1, Math.floor((d.litros / maximo) * RAMPA.length))]

    doc.setFillColor(...tono)
    doc.rect(cx, y + height - alto, anchoBarra, alto, "F")
  })

  /*
   * Las etiquetas del eje: una cada tres dias cuando hay muchos.
   * Treinta fechas de seis caracteres no entran en el ancho y se
   * superponen hasta quedar ilegibles.
   */
  const cada = dias.length > 16 ? Math.ceil(dias.length / 10) : 1
  doc.setFont("helvetica", "normal")
  doc.setFontSize(5.4)
  doc.setTextColor(...PDF_COLORS.slate)
  dias.forEach((d, i) => {
    if (i % cada) return
    doc.text(d.fecha.slice(5), x + paso * i + paso / 2, y + height + 3.4, { align: "center" })
  })

  /* El maximo, arriba a la izquierda, para que la altura signifique algo. */
  doc.setFontSize(5.8)
  doc.text(`máx. ${l1(maximo)}`, x, y - 1)

  return y + height + 6
}

/** El ranking en barras horizontales. */
const barrasDeRanking = ({ doc, x, y, width, filas }) => {
  const alto = 4.6
  const sep = 1.4
  const anchoEtiqueta = 46
  const anchoValor = 26
  const anchoBarra = width - anchoEtiqueta - anchoValor
  const maximo = Math.max(...filas.map((f) => f.rendimiento), 0.01)

  filas.forEach((f, i) => {
    const cy = y + (alto + sep) * i
    const largo = (f.rendimiento / maximo) * anchoBarra
    const rango = rangoDeRendimiento(f.assetType)
    /*
     * Rojo cuando el rendimiento esta por debajo de lo esperable para su
     * tipo. No es "el ultimo del ranking": el ultimo de una flota que
     * anda bien no tiene nada de malo.
     */
    const bajo = rango.kmPorLitro && f.rendimiento < rango.kmPorLitro[0]

    doc.setFont("helvetica", "normal")
    doc.setFontSize(6.4)
    doc.setTextColor(...PDF_COLORS.text)
    doc.text(
      doc.splitTextToSize(f.vehiculo, anchoEtiqueta - 2)[0],
      x, cy + alto - 1.2,
    )

    doc.setFillColor(...(bajo ? ROJO : PDF_COLORS.navy))
    doc.rect(x + anchoEtiqueta, cy, Math.max(largo, 0.6), alto, "F")

    doc.setFontSize(6.2)
    doc.setTextColor(...PDF_COLORS.text)
    doc.text(
      `${r2(f.rendimiento)} km/L · ${l1(f.litros)}`,
      x + anchoEtiqueta + anchoBarra + 2, cy + alto - 1.2,
    )
  })

  return y + (alto + sep) * filas.length + 2
}

export const renderFuelProPdf = async ({ jsPDF, autoTable, report }) => {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" })
  const logo = await cargarLogo()
  const ancho = doc.internal.pageSize.getWidth() - MARGEN * 2
  const m = report.model
  const t = m.totals

  const cabecera = () =>
    addRouteReportHeader(doc, {
      title: `${report.title} — informe profesional`,
      period: report.periodLabel, aviso: report.sinDatos,
      brandImage: logo,
    })

  cabecera()
  let cursor = 38

  cursor = tarjetasDeResumen({
    doc, x: MARGEN, y: cursor, width: ancho, tarjetas: tarjetasDe(report),
  })
  /*
   * LOS AVISOS VAN ARRIBA, no al pie.
   *
   * Vivian al final de "Metodologia y notas", que se saco entera: al
   * cliente no le interesa como calculamos, pero si le interesa que dos
   * de sus vehiculos no miden nivel. Eso no es metodologia, es un dato
   * del informe, asi que sube al bloque de notas de la primera pagina.
   */
  cursor = addNote({
    doc, x: MARGEN, y: cursor, width: ancho,
    lines: [...notasDe(report), ...report.observations],
  })
  cursor += 6

  if (!m.assets.length) {
    addSectionTitle({
      doc, x: MARGEN, y: cursor, width: ancho,
      title: "Sin vehículos con medición de combustible",
      subtitle: "Ninguno de los equipos de la empresa reportó contador CAN en el período.",
    })
    addRouteReportFooter(doc)
    return doc
  }

  /* Consumo por dia y ranking, en dos columnas. */
  const mitad = (ancho - 8) / 2

  addSectionTitle({
    doc, x: MARGEN, y: cursor, width: mitad,
    title: "Consumo por día",
    subtitle: `${m.dia.length} ${m.dia.length === 1 ? "día" : "días"} con medición`,
  })
  addSectionTitle({
    doc, x: MARGEN + mitad + 8, y: cursor, width: mitad,
    title: "Rendimiento por vehículo",
    subtitle: m.ranking.length > TOPE_RANKING
      ? `los ${TOPE_RANKING} de ${m.ranking.length}`
      : `${m.ranking.length} ${m.ranking.length === 1 ? "vehículo" : "vehículos"}`,
  })
  cursor += 8

  const yGraficos = cursor
  /*
   * El alto del grafico se calcula para que las dos columnas terminen
   * juntas. Con un alto fijo, la columna del ranking quedaba 60 mm mas
   * abajo que la del grafico y la pagina tenia un hueco blanco enorme.
   */
  const altoRanking = 6 * Math.min(m.ranking.length, TOPE_RANKING) + 2
  const finSerie = serieDeConsumo({
    doc, x: MARGEN, y: yGraficos + 2, width: mitad,
    height: Math.max(34, altoRanking - 8), dias: m.dia,
  })
  const finRanking = barrasDeRanking({
    doc, x: MARGEN + mitad + 8, y: yGraficos, width: mitad,
    filas: m.ranking.slice(0, TOPE_RANKING),
  })
  cursor = Math.max(finSerie, finRanking) + 4

  /* El bloque de los que consumen sin moverse. */
  if (m.sinRecorrido.length) {
    cursor = asegurar({ doc, cursor, alto: 24, cabecera })
    addSectionTitle({
      doc, x: MARGEN, y: cursor, width: ancho,
      title: "Consumo sin recorrido",
      subtitle: "fuera del ranking y del promedio; sus litros sí están en el total",
    })
    cursor += 8

    autoTable(doc, {
      ...estilosDeTabla(7.2),
      startY: cursor,
      margin: MARGEN_DE_TABLA,
      head: [["Vehículo", "Días", "Consumo", "Recorrido", "L/100 km"]],
      body: m.sinRecorrido.map((v) => [
        v.vehiculo, String(v.dias.length),
        l1(v.litros), km0(v.kmComb),
        // Sin recorrido, L/100 km da numeros como 8.193: son 93 L en un
        // kilometro. El dato existe y no dice nada, asi que no se muestra.
        "no se puede calcular",
      ]),
      columnStyles: {
        0: { cellWidth: "auto" },
        1: { cellWidth: 16, halign: "right" },
        2: { cellWidth: 28, halign: "right" },
        3: { cellWidth: 28, halign: "right" },
        4: { cellWidth: 40, halign: "right" },
      },
      didDrawPage: cabecera,
    })
    cursor = doc.lastAutoTable.finalY + 6
  }

  /* El detalle por vehiculo. */
  cursor = asegurar({ doc, cursor, alto: 30, cabecera })
  addSectionTitle({
    doc, x: MARGEN, y: cursor, width: ancho,
    title: "Detalle por vehículo",
    subtitle: "los litros son la diferencia del contador, no la suma de las lecturas",
  })
  cursor += 8

  autoTable(doc, {
    ...estilosDeTabla(7),
    startY: cursor,
    margin: MARGEN_DE_TABLA,
    head: [[
      "Vehículo", "Días", "Consumo", "Recorrido", "km/L", "L/100 km", "Estanque",
    ]],
    body: m.assets.map((v) => [
      v.vehiculo,
      String(v.dias.length),
      l1(v.litros),
      km0(v.kmComb),
      v.sinRecorrido ? "sin recorrido" : r2(v.rendimiento),
      v.sinRecorrido || v.litrosPor100 === null ? "-" : F1.format(v.litrosPor100),
      v.nivelFin === null ? "sin dato" : pct(v.nivelFin),
    ]),
    foot: [[
      "TOTAL", String(m.dia.length), l1(t.litros), km0(t.km),
      t.rendimiento === null ? "-" : r2(t.rendimiento),
      t.litrosPor100 === null ? "-" : F1.format(t.litrosPor100),
      "",
    ]],
    showFoot: "lastPage",
    columnStyles: {
      0: { cellWidth: "auto" },
      1: { cellWidth: 16, halign: "right" },
      2: { cellWidth: 30, halign: "right" },
      3: { cellWidth: 30, halign: "right" },
      4: { cellWidth: 26, halign: "right" },
      5: { cellWidth: 26, halign: "right" },
      6: { cellWidth: 24, halign: "right" },
    },
    didDrawPage: cabecera,
  })
  cursor = doc.lastAutoTable.finalY + 6

  /* Hallazgos. */
  if (m.hallazgos.length) {
    cursor = asegurar({ doc, cursor, alto: 24, cabecera })
    addSectionTitle({
      doc, x: MARGEN, y: cursor, width: ancho,
      title: "Hallazgos",
      subtitle: "cada uno sale de un número de más arriba",
    })
    cursor += 7

    m.hallazgos.forEach((h) => {
      cursor = asegurar({ doc, cursor, alto: 14, cabecera })
      doc.setFont("helvetica", "bold")
      doc.setFontSize(7.4)
      doc.setTextColor(...PDF_COLORS.navy)
      doc.text(h.titulo, MARGEN, cursor)
      cursor += 3.6

      doc.setFont("helvetica", "normal")
      doc.setFontSize(7)
      doc.setTextColor(...PDF_COLORS.text)
      doc.splitTextToSize(h.detalle, ancho).forEach((linea) => {
        doc.text(linea, MARGEN, cursor)
        cursor += 3.2
      })
      cursor += 2.4
    })
  }

  /* Cargas y caidas. */
  /*
   * LAS CAIDAS VAN PRIMERO, y despues las cargas por fecha.
   *
   * Ordenado solo por fecha, con 86 eventos y un tope de 25, las cuatro
   * caidas --que son lo unico que alguien va a querer mirar-- quedaban
   * fuera del PDF y solo aparecian en el Excel. El tope tiene que
   * recortar lo abundante, no lo importante.
   */
  const porFecha = (uno, otro) => (uno.desde < otro.desde ? -1 : 1)
  const todos = m.assets.flatMap((v) =>
    v.eventos.map((e) => ({ ...e, vehiculo: v.vehiculo, capacidad: v.capacidadEstanqueL })),
  )
  const eventos = [
    ...todos.filter((e) => e.tipo === "caida").sort(porFecha),
    ...todos.filter((e) => e.tipo !== "caida").sort(porFecha),
  ]

  cursor = asegurar({ doc, cursor, alto: 30, cabecera })
  addSectionTitle({
    doc, x: MARGEN, y: cursor, width: ancho,
    title: "Cargas de combustible y caídas de nivel",
    subtitle:
      `${t.cargas} ${t.cargas === 1 ? "carga" : "cargas"} y ` +
      `${t.caidas} ${t.caidas === 1 ? "caída" : "caídas"} con el vehículo detenido`,
  })
  cursor += 8

  if (!eventos.length) {
    doc.setFont("helvetica", "normal")
    doc.setFontSize(7.4)
    doc.setTextColor(...PDF_COLORS.slate)
    doc.text(
      "No se detectaron cargas ni caídas de nivel en el período.",
      MARGEN, cursor,
    )
    cursor += 6
  } else {
    autoTable(doc, {
      ...estilosDeTabla(7),
      startY: cursor,
      margin: MARGEN_DE_TABLA,
      head: [[
        "Tipo", "Vehículo", "Desde", "Hasta", "Nivel", "Cambio", "Duración", "Lecturas",
      ]],
      body: eventos.slice(0, TOPE_EVENTOS).map((e) => [
        e.tipo === "carga" ? "Carga" : "Caída",
        e.vehiculo,
        `${fecha(e.desde)} ${hora(e.desde)}`,
        hora(e.hasta),
        `${F0.format(e.nivelIni)}% a ${F0.format(e.nivelFin)}%`,
        // En litros SOLO si la ficha tiene la capacidad del estanque.
        // Con una capacidad "tipica de camion" el numero seria una
        // estimacion nuestra disfrazada de medicion.
        e.litros === null
          ? `${F0.format(e.puntos)} puntos`
          : `${F0.format(e.puntos)} puntos · ${l1(e.litros)}`,
        // "0 min" se lee como un error. La subida ocurrio entre dos
        // paquetes del mismo minuto, que es lo que dice "< 1 min".
        e.minutos < 1 ? "< 1 min" : `${F0.format(e.minutos)} min`,
        String(e.lecturas),
      ]),
      didParseCell: (datos) => {
        if (datos.section !== "body") return
        if (eventos[datos.row.index]?.tipo === "caida") {
          datos.cell.styles.textColor = ROJO
        }
      },
      columnStyles: {
        0: { cellWidth: 18 },
        1: { cellWidth: "auto" },
        2: { cellWidth: 38 },
        3: { cellWidth: 18, halign: "center" },
        4: { cellWidth: 30, halign: "right" },
        5: { cellWidth: 42, halign: "right" },
        6: { cellWidth: 22, halign: "right" },
        7: { cellWidth: 20, halign: "right" },
      },
      didDrawPage: cabecera,
    })
    cursor = doc.lastAutoTable.finalY + 4

    if (eventos.length > TOPE_EVENTOS) {
      doc.setFont("helvetica", "italic")
      doc.setFontSize(6.8)
      doc.setTextColor(...PDF_COLORS.slate)
      doc.text(
        `Se muestran ${TOPE_EVENTOS} de ${eventos.length}: las caídas primero y ` +
          "después las cargas por fecha. La lista completa está en la hoja " +
          "«Cargas y caídas» del Excel.",
        MARGEN, cursor,
      )
      cursor += 5
    }
  }

  addRouteReportFooter(doc)
  return doc
}

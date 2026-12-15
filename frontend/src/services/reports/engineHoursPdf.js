/**
 * HORAS DE MOTOR Y RALENTI: las dos versiones del informe.
 *
 *   BASICO       una fila por dia y vehiculo, agrupada por vehiculo con
 *                subtotales y total general. Vertical.
 *   PROFESIONAL  indicadores, ralenti por dia, los DOS rankings, el
 *                calendario y las secciones que van aparte. Apaisado,
 *                porque un calendario de treinta dias en vertical no entra.
 *
 * Aca NO se calcula nada: los numeros llegan de
 * `utils/reports/engine/engineHoursModel.js`.
 *
 * Los graficos se dibujan con primitivas de jsPDF y no con un canvas: el
 * generador de informes programados corre en Node y ahi no hay canvas.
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
import { etiquetaDeUmbral } from "../../utils/reports/engine/engineHoursModel.js"

const MARGEN = 14
const TOPE_RANKING = 15

/* Desde que proporcion una fila del resumen se resalta. */
const RALENTI_A_REVISAR_PCT = 25

/*
 * Cuantas filas de las secciones aparte entran en el PDF.
 *
 * "Dias sin un minuto de motor" trae 84 casos: tres paginas de una lista
 * que nadie lee entera y que esta completa en el Excel. El PDF muestra
 * las primeras y dice cuantas quedan.
 */
const TOPE_SECCION_APARTE = 25

/*
 * La rampa del ralenti: UN tono, de claro a oscuro, como la del
 * kilometraje y por la misma razon --el azul de marca queda fuera de la
 * banda de luminosidad para una marca de dato. Aca el tono es calido
 * porque el ralenti es lo que se quiere BAJAR: en el calendario, cuanto
 * mas oscura la celda, peor el dia. Un azul "frio" para un problema se
 * lee al reves.
 */
const RAMPA_RALENTI = [
  [253, 216, 168],
  [249, 176, 100],
  [233, 126, 42],
  [166, 78, 10],
]

const GRIS_SIN_MOTOR = [226, 232, 240]

/* es-CL: coma decimal y punto de miles. El mismo formateador para todo
 * el informe, para que "3.574,3" se escriba igual en cualquier lado. */
const nf = (d) => new Intl.NumberFormat("es-CL", {
  minimumFractionDigits: d, maximumFractionDigits: d,
})
const h1 = (v) => nf(1).format(Number(v) || 0)
const n0 = (v) => nf(0).format(Number(v) || 0)

const pct = (v) => (v === null || v === undefined ? "—" : `${h1(v)}%`)

/**
 * UN SOLO FORMATO DE HORAS EN TODO EL INFORME: "1.234,5 h".
 *
 * Antes convivian dos --"3.574,3 h" en los indicadores y "3574 h 17 min"
 * en las tablas, este sin separador de miles-- y el mismo numero se leia
 * distinto segun donde estuviera. Decimal y no "h min" porque es lo que
 * se puede comparar de un vistazo entre filas y lo que se suma.
 *
 * Debajo de una hora se dice en minutos: "0,2 h" no se entiende.
 */
const dur = (minutos) => {
  const m = Number(minutos) || 0
  if (m < 60) return `${Math.round(m)} min`
  return `${h1(m / 60)} h`
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun",
               "jul", "ago", "sep", "oct", "nov", "dic"]

const fechaCorta = (clave) => {
  const [, m, d] = String(clave).split("-")
  return `${d} ${MESES[Number(m) - 1] || ""}`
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

/* El color de una celda del calendario segun su % de ralenti. */
const colorDeRalenti = (pctRalenti) => {
  if (pctRalenti === null || pctRalenti === undefined) return GRIS_SIN_MOTOR
  if (pctRalenti < 15) return RAMPA_RALENTI[0]
  if (pctRalenti < 30) return RAMPA_RALENTI[1]
  if (pctRalenti < 50) return RAMPA_RALENTI[2]
  return RAMPA_RALENTI[3]
}

const tintaSobre = (relleno) => {
  const [r, g, b] = relleno
  const luz = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luz > 0.6 ? PDF_COLORS.text : PDF_COLORS.white
}

/*
 * Como se compone el tiempo de motor. Va en la pagina 1 y no solo en el
 * pie porque es lo que evita que alguien reste a mano y no le cierre.
 *
 * Con guion ASCII y no con el menos tipografico (U+2212): la fuente base
 * del PDF no lo tiene y sale como una comilla.
 */
const EXPLICACION =
  "Motor encendido = motor en marcha + ralentí + tiempo con el motor puesto y el equipo sin reportar. " +
  "El tiempo sin reporte no se cuenta como ralentí y va en su propia sección."

/*
 * Las lineas que van bajo los indicadores. La del dia en curso solo
 * aparece si hace falta, y va en LAS DOS versiones: el basico no imprime
 * observaciones, asi que si viviera solo ahi el cliente del basico no se
 * enteraria.
 */
const notasDe = (report) => [
  /* El basico no tiene seccion de metodologia, asi que lo que se excluyo
   * va aca. En el profesional vive en "Metodología y notas". */
  report.version === "basico" ? lineaDeExclusiones(report) : "",
  /*
   * El umbral va ACA y no en el pie. El pie comparte renglon con el texto
   * de marca a la izquierda y el numero de pagina a la derecha, y al
   * centrar la nota se superponia con el de la izquierda --se ve en el
   * render: "...telemetria GPSRalenti desde 5 min". Arriba hay ancho
   * entero y lo lee el que mira los numeros.
   */
  `Ralentí contado ${etiquetaDeUmbral(report.model.umbral)}.`,
  EXPLICACION,
  report.incluyeDiaEnCurso
    ? `El día de hoy no está incluido: el ralentí se calcula durante la noche, ` +
      `así que este informe llega hasta el ${report.ultimoDiaConDatos}.`
    : "",
]

/* ───────────────────────── BASICO ───────────────────────── */

export const renderEngineHoursBasicPdf = async ({ jsPDF, autoTable, report }) => {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" })
  const logo = await cargarLogo()
  const ancho = doc.internal.pageSize.getWidth() - MARGEN * 2
  const model = report.model
  const t = model.totals

  const cabecera = () =>
    addRouteReportHeader(doc, {
      title: "Horas de motor y ralentí",
      period: report.periodLabel, aviso: report.sinDatos,
      brandImage: logo,
    })

  cabecera()
  let cursor = 38

  cursor = tarjetasDeResumen({
    doc, x: MARGEN, y: cursor, width: ancho, tarjetas: tarjetasDe(report),
  })
  cursor = addNote({ doc, x: MARGEN, y: cursor, width: ancho, lines: notasDe(report) })
  cursor += 7

  /*
   * UNA SOLA TABLA, UNA FILA POR VEHICULO.
   *
   * Antes era una tabla por vehiculo con una fila por dia: sobre la flota
   * real salian 29 paginas, y este informe tiene que leerse en menos de un
   * minuto. El detalle diario es del profesional; aca la pregunta es
   * "cuanto trabajo cada camion y cuanto de eso fue ralenti".
   */
  autoTable(doc, {
    ...estilosDeTabla(7.6),
    startY: cursor,
    margin: MARGEN_DE_TABLA,
    head: [["Vehículo", "Días", "Motor encendido", "Motor en marcha", "Ralentí", "% ralentí"]],
    body: model.rows.map((f) => [
      f.label,
      String(f.diasConMotor),
      dur(f.minutosMotor),
      dur(f.minutosMarcha),
      dur(f.minutosRalenti),
      pct(f.pctRalenti),
    ]),
    columnStyles: {
      0: { cellWidth: "auto" },
      1: { cellWidth: 14, halign: "right" },
      2: { cellWidth: 30, halign: "right" },
      3: { cellWidth: 30, halign: "right" },
      4: { cellWidth: 26, halign: "right" },
      5: { cellWidth: 20, halign: "right" },
    },
    didDrawPage: cabecera,
  })

  cursor = doc.lastAutoTable.finalY + 5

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
    `${h1(t.horasMotor)} h motor · ${h1(t.horasRalenti)} h ralentí · ${pct(t.pctRalenti)}`,
    MARGEN + ancho - 4, cursor + 7.4, { align: "right" },
  )

  addRouteReportFooter(doc)
  return doc
}

/* ──────────────────── PROFESIONAL ──────────────────── */

const VERDE = [11, 122, 50]
const ROJO = [179, 46, 46]

/**
 * La fila de tarjetas del resumen, con la variacion debajo.
 *
 * La variacion va en VERDE cuando MEJORA, no cuando el numero baja: lo
 * bueno es menos ralenti, y pintar por el signo del numero dejaria en
 * rojo una semana que anduvo mejor.
 */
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
      doc.setFont("helvetica", "bold")
      doc.setFontSize(6)
      doc.setTextColor(...(t.notaColor || PDF_COLORS.slate))

      /*
       * AJUSTADA AL ANCHO DE LA TARJETA, hasta dos renglones.
       *
       * jsPDF no recorta: un texto mas largo que la tarjeta se sigue
       * dibujando encima de la de al lado. Paso con "93 vehiculo-dias
       * excluidos (ver Metodologia y notas)", que terminaba pisando el
       * valor de la tarjeta vecina.
       */
      const lineas = doc.splitTextToSize(t.nota, ancho - 8).slice(0, 2)
      lineas.forEach((linea, j) => {
        doc.text(linea, cx + 5.5, y + alto - 3.5 - (lineas.length - 1 - j) * 2.8)
      })
    }
  })

  return y + alto + 5
}

/** Las tarjetas que le tocan a cada version. */
const tarjetasDe = (report) => {
  const t = report.model.totals
  const r = report.model.resumen
  const c = r.comparacion

  const base = [
    {
      label: "Horas de motor",
      value: h1(t.horasMotor), unit: "h",
      nota: `${h1(t.horasMotorPorVehiculoDia)} h por vehículo y día con datos`,
    },
    { label: "Horas de ralentí", value: h1(t.horasRalenti), unit: "h" },
    {
      label: "% de ralentí",
      value: pct(t.pctRalenti),
      accent: PDF_COLORS.orange,
      /*
       * CON PALABRAS, no solo con color. Este informe se imprime y se
       * manda a clientes: en blanco y negro, el verde y el rojo son el
       * mismo gris, y una flecha sola no dice si eso es bueno. Ademas la
       * fuente base del PDF no tiene los triangulos Unicode --salian como
       * "%1/4"--, asi que tampoco eran una opcion.
       */
      nota: c
        ? `${c.mejora ? "bajó" : "subió"} ${h1(Math.abs(c.puntos))} pp vs ${pct(c.pctAnterior)}`
        : "sin datos del período anterior",
      notaColor: c ? (c.mejora ? VERDE : ROJO) : PDF_COLORS.slate,
    },
    {
      label: "Vehículos con datos",
      value: `${r.calidad.conDatos} de ${r.calidad.total}`,
      nota:
        `${r.calidad.ignicionPegada + r.calidad.sinMotor + r.calidad.conHueco} vehículo-días ` +
        `excluidos (ver ${report.version === "basico" ? "las notas" : "Metodología y notas"})`,
    },
  ]

  // Misma comparacion literal que el Excel, para no arrastrar
  // `engineHoursService` hasta el dibujante.
  if (report.version === "basico") return base

  return [
    ...base,
    {
      label: "Día con más ralentí",
      value: r.diaPeor ? fechaCorta(r.diaPeor.fecha) : "—",
      nota: r.diaPeor ? `${h1(r.diaPeor.horasRalenti)} h` : "",
    },
    {
      label: "Combustible en ralentí",
      value: r.costo ? n0(r.costo.litros) : "—",
      unit: "L",
      accent: PDF_COLORS.orange,
      /*
       * Sin precio NO se inventa un costo: se dice que falta. Un numero
       * con un precio puesto por nosotros seria peor, porque nadie
       * sabria que es inventado.
       */
      nota: r.costo?.costo
        ? `$${n0(r.costo.costo)} ${r.costo.moneda}`
        : "sin precio cargado",
      notaColor: r.costo?.costo ? PDF_COLORS.text : PDF_COLORS.slate,
    },
  ]
}

/**
 * QUE QUEDO FUERA Y CUANTO, en una linea.
 *
 * Las tres listas --sin reporte, sin motor, sin identificar-- se sacaron
 * del PDF el 07-10-2026: eran paginas de filas que nadie lee entera y que
 * el Excel ya trae completas. Pero el dato no puede desaparecer en
 * silencio: si los totales excluyen algo, el informe tiene que decir
 * cuanto y donde mirarlo.
 */
const lineaDeExclusiones = (report) => {
  const a = report.model.attention
  const horasHueco = a.withGap.reduce((s, d) => s + d.minutosHueco, 0) / 60
  const equipos = new Set(a.unidentified.map((d) => d.deviceId)).size

  const partes = []
  if (a.noEngine.length) {
    partes.push(`${n0(a.noEngine.length)} vehículo-días sin motor`)
  }
  if (horasHueco > 0) partes.push(`${h1(horasHueco)} h sin reporte`)
  if (equipos) {
    partes.push(`${n0(equipos)} ${equipos === 1 ? "equipo" : "equipos"} sin identificar`)
  }

  if (!partes.length) return ""

  const lista =
    partes.length > 1
      ? `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}`
      : partes[0]

  return `Se excluyeron ${lista}. El detalle está en la hoja «Fuera del cálculo» del Excel.`
}

/** De dónde salió el precio. Un costo que no lo dice no se puede discutir. */
const pieDelCosto = (report) => {
  const c = report.model.resumen.costo
  if (!c) return ""

  const consumos = c.parametros
    .map((p) => `${p.assetType} ${h1(p.litrosHora)} L/h`)
    .join(" · ")

  if (!c.costo) {
    return `Litros estimados con: ${consumos}. Sin precio del litro cargado no se calcula el costo.`
  }

  const cuando = c.precioDe
    ? ` (guardado el ${String(c.precioDe).slice(0, 10)})`
    : " (ingresado al pedir el informe)"

  return (
    `Estimación. Consumo: ${consumos}. ` +
    `Precio: $${n0(c.precioLitro)} ${c.moneda} por litro${cuando}.`
  )
}



/** La serie de ralenti por dia, con barras. */
const serieDeRalenti = ({ doc, x, y, width, serie }) => {
  const alto = 42
  const ejeAncho = 12
  const x0 = x + ejeAncho
  const anchoUtil = width - ejeAncho
  const maximo = Math.max(1, ...serie.map((d) => d.horasRalenti))
  const paso = anchoUtil / Math.max(1, serie.length)
  const anchoBarra = Math.min(paso * 0.78, 16)
  const promedio = serie.reduce((s, d) => s + d.horasRalenti, 0) / Math.max(1, serie.length)

  /* EJE Y en horas: sin escala, la altura de una barra no dice nada. */
  doc.setDrawColor(...PDF_COLORS.border)
  doc.setLineWidth(0.15)
  doc.setFontSize(5.4)
  doc.setFont("helvetica", "normal")
  doc.setTextColor(...PDF_COLORS.slate)

  for (let i = 0; i <= 4; i += 1) {
    const valor = (maximo / 4) * i
    const yy = y + alto - (alto - 6) * (i / 4)
    doc.line(x0, yy, x + width, yy)
    doc.text(h1(valor), x0 - 1.5, yy + 1, { align: "right" })
  }

  serie.forEach((d, i) => {
    const h = (d.horasRalenti / maximo) * (alto - 6)
    const cx = x0 + paso * i + paso / 2
    doc.setFillColor(...RAMPA_RALENTI[2])
    doc.roundedRect(cx - anchoBarra / 2, y + alto - h, anchoBarra, h, 0.6, 0.6, "F")
  })

  /* LA LINEA DE PROMEDIO, por encima de las barras. */
  const yProm = y + alto - (promedio / maximo) * (alto - 6)
  doc.setDrawColor(...PDF_COLORS.navy)
  doc.setLineWidth(0.4)
  doc.setLineDashPattern([1.2, 1.2], 0)
  doc.line(x0, yProm, x + width, yProm)
  doc.setLineDashPattern([], 0)
  doc.setFontSize(5.4)
  doc.setTextColor(...PDF_COLORS.navy)
  doc.setFont("helvetica", "bold")
  // A la IZQUIERDA, pegada al eje: a la derecha se montaba sobre la
  // ultima barra, que es justo donde suele haber una.
  doc.text(`promedio ${h1(promedio)} h`, x0 + 1.5, yProm - 1.4)

  /*
   * FECHA Y VALOR EN TODAS LAS BARRAS. Antes solo en tres: con siete dias
   * entran todas, y saber el valor exacto es la mitad del grafico.
   */
  serie.forEach((d, i) => {
    const cx = x0 + paso * i + paso / 2
    const h = (d.horasRalenti / maximo) * (alto - 6)

    doc.setFontSize(5.2)
    doc.setFont("helvetica", "bold")
    doc.setTextColor(...PDF_COLORS.text)
    doc.text(h1(d.horasRalenti), cx, y + alto - h - 1.4, { align: "center" })

    doc.setFont("helvetica", "normal")
    doc.setTextColor(...PDF_COLORS.slate)
    doc.text(fechaCorta(d.fecha), cx, y + alto + 4, { align: "center" })
  })

  return y + alto + 8
}

export const renderEngineHoursProPdf = async ({ jsPDF, autoTable, report }) => {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" })
  const logo = await cargarLogo()
  const ancho = doc.internal.pageSize.getWidth() - MARGEN * 2
  const model = report.model
  const t = model.totals

  const cabecera = () =>
    addRouteReportHeader(doc, {
      title: "Horas de motor y ralentí",
      period: report.periodLabel, aviso: report.sinDatos,
      brandImage: logo,
    })

  cabecera()
  let cursor = 38

  cursor = tarjetasDeResumen({
    doc, x: MARGEN, y: cursor, width: ancho, tarjetas: tarjetasDe(report),
  })
  cursor = addNote({ doc, x: MARGEN, y: cursor, width: ancho, lines: notasDe(report) })
  cursor += 7

  /*
   * HALLAZGOS CLAVE arriba, no al final. Son las tres o cuatro frases que
   * contestan "como venimos" sin leer el resto del informe.
   */
  if (report.observations.length) {
    cursor = asegurar({ doc, cursor, alto: 24, cabecera })
    cursor = addSectionTitle({
      doc, x: MARGEN, y: cursor, width: ancho, title: "Hallazgos clave",
    })
    cursor = addNote({
      doc, x: MARGEN, y: cursor, width: ancho,
      lines: report.observations.slice(0, 5),
    })
    cursor += 6
  }

  /* VEHICULOS A REVISAR: corto, los dos criterios lado a lado. */
  const res = model.resumen
  if (res.peoresPorcentaje.length || res.peoresHoras.length) {
    cursor = asegurar({ doc, cursor, alto: 46, cabecera })
    cursor = addSectionTitle({
      doc, x: MARGEN, y: cursor, width: ancho,
      title: "Vehículos a revisar",
      subtitle: "Los dos criterios dan listas distintas: el que más acumula no es el peor en proporción",
    })

    const mitadVR = (ancho - 6) / 2
    const yVR = cursor

    autoTable(doc, {
      ...estilosDeTabla(7),
      startY: yVR,
      margin: { ...MARGEN_DE_TABLA, right: MARGEN + mitadVR + 6 },
      tableWidth: mitadVR,
      head: [["Mayor % de ralentí", "%", "Motor"]],
      body: res.peoresPorcentaje.map((f) => [f.label, pct(f.pctRalenti), dur(f.minutosMotor)]),
      columnStyles: { 0: { cellWidth: "auto" }, 1: { cellWidth: 18, halign: "right" },
                      2: { cellWidth: 24, halign: "right" } },
      didDrawPage: cabecera,
    })
    const finVR = doc.lastAutoTable.finalY

    autoTable(doc, {
      ...estilosDeTabla(7),
      startY: yVR,
      margin: { ...MARGEN_DE_TABLA, left: MARGEN + mitadVR + 6 },
      tableWidth: mitadVR,
      head: [["Más horas de ralentí", "Ralentí", "%"]],
      body: res.peoresHoras.map((f) => [f.label, dur(f.minutosRalenti), pct(f.pctRalenti)]),
      columnStyles: { 0: { cellWidth: "auto" }, 1: { cellWidth: 24, halign: "right" },
                      2: { cellWidth: 18, halign: "right" } },
      didDrawPage: cabecera,
    })

    cursor = Math.max(finVR, doc.lastAutoTable.finalY) + 6
  }

  /* Ralenti por dia. */
  if (model.serie.length > 1) {
    cursor = asegurar({ doc, cursor, alto: 52, cabecera })
    cursor = addSectionTitle({
      doc, x: MARGEN, y: cursor, width: ancho,
      title: "Ralentí por día",
      subtitle: `${model.serie.length} días`,
    })
    cursor = serieDeRalenti({ doc, x: MARGEN, y: cursor, width: ancho, serie: model.serie })
  }

  /*
   * LOS DOS RANKINGS, ENTEROS Y CON TITULO.
   *
   * Antes se reservaban 60 mm para 20 filas que necesitan ~90: las tablas
   * se partian entre tres paginas y las continuaciones quedaban sin
   * titulo. Y los rotulos se dibujaban DESPUES de las tablas, con la `y`
   * de antes del salto, asi que aterrizaban en la ultima pagina sobre lo
   * que hubiera ahi -- de ahi el "POR HORAS" tachado por la linea del
   * calendario.
   *
   * Ahora: 15 filas, se reserva el alto REAL, los titulos van ANTES, y si
   * no entran los dos al lado se ponen uno debajo del otro. Nunca
   * partidos.
   */
  /*
   * 7 mm por fila y no 5,2: a 7 pt con el relleno de autoTable una fila
   * mide ~6,5 mm. Con la estimacion corta el bloque "entraba" y despues
   * se partia igual, que es el defecto que esto venia a arreglar.
   */
  const alto1 = 12 + TOPE_RANKING * 7 + 8
  const limitePagina = doc.internal.pageSize.getHeight() - 18
  const mitad = (ancho - 6) / 2
  const entranJuntos = cursor + alto1 <= limitePagina

  const rankings = [
    {
      titulo: "Top por horas de ralentí",
      head: ["Vehículo", "Ralentí", "% ralentí"],
      filas: model.ranking.porHoras,
      cuerpo: (f) => [f.label, dur(f.minutosRalenti), pct(f.pctRalenti)],
      anchos: { 1: 26, 2: 20 },
    },
    {
      titulo: "Top por % de ralentí",
      head: ["Vehículo", "% ralentí", "Motor"],
      filas: model.ranking.porPorcentaje,
      cuerpo: (f) => [f.label, pct(f.pctRalenti), dur(f.minutosMotor)],
      anchos: { 1: 20, 2: 26 },
    },
  ]

  if (entranJuntos) {
    const y0 = cursor
    let masBajo = y0

    rankings.forEach((r, i) => {
      const izquierda = i === 0
      const x = izquierda ? MARGEN : MARGEN + mitad + 6

      addSectionTitle({
        doc, x, y: y0, width: mitad,
        title: r.titulo,
        subtitle: `${Math.min(r.filas.length, TOPE_RANKING)} de ${r.filas.length}`,
      })

      autoTable(doc, {
        ...estilosDeTabla(7),
        startY: y0 + 9,
        margin: izquierda
          ? { ...MARGEN_DE_TABLA, right: MARGEN + mitad + 6 }
          : { ...MARGEN_DE_TABLA, left: MARGEN + mitad + 6 },
        tableWidth: mitad,
        head: [r.head],
        body: r.filas.slice(0, TOPE_RANKING).map(r.cuerpo),
        columnStyles: { 0: { cellWidth: "auto" }, ...Object.fromEntries(
          Object.entries(r.anchos).map(([k, v]) => [k, { cellWidth: v, halign: "right" }]),
        ) },
        didDrawPage: cabecera,
      })
      masBajo = Math.max(masBajo, doc.lastAutoTable.finalY)
    })

    cursor = masBajo + 8
  } else {
    /* No entraban al lado: una debajo de la otra, cada una completa. */
    for (const r of rankings) {
      cursor = asegurar({ doc, cursor, alto: alto1, cabecera })
      cursor = addSectionTitle({
        doc, x: MARGEN, y: cursor, width: ancho,
        title: r.titulo,
        subtitle: `${Math.min(r.filas.length, TOPE_RANKING)} de ${r.filas.length}`,
      })
      autoTable(doc, {
        ...estilosDeTabla(7),
        startY: cursor,
        margin: MARGEN_DE_TABLA,
        head: [r.head],
        body: r.filas.slice(0, TOPE_RANKING).map(r.cuerpo),
        columnStyles: { 0: { cellWidth: "auto" }, ...Object.fromEntries(
          Object.entries(r.anchos).map(([k, v]) => [k, { cellWidth: v, halign: "right" }]),
        ) },
        didDrawPage: cabecera,
      })
      cursor = doc.lastAutoTable.finalY + 8
    }
  }

  /*
   * EL CALENDARIO, A ANCHO COMPLETO.
   *
   * Antes el nombre se llevaba 42 mm y las celdas quedaban en un 35% del
   * ancho, con 85 vehiculos repartidos en cuatro paginas. Ahora: solo los
   * que TUVIERON ralenti --el resto no aporta nada a un mapa de calor de
   * ralenti y esta completo en el Excel--, ordenados por ralenti total,
   * filas mas compactas y la celda ocupando lo que sobra.
   */
  const conRalenti = model.rows
    .filter((f) => f.minutosRalenti > 0)
    .sort((a, b) => b.minutosRalenti - a.minutosRalenti)

  if (model.days.length && conRalenti.length) {
    const anchoNombre = 46
    const celda = (ancho - anchoNombre) / Math.max(1, model.days.length)
    const altoCelda = 3.8

    cursor = asegurar({ doc, cursor, alto: 34, cabecera })
    cursor = addSectionTitle({
      doc, x: MARGEN, y: cursor, width: ancho,
      title: "Calendario de ralentí — % del tiempo de motor, por día",
      subtitle: `${conRalenti.length} de ${model.rows.length} vehículos tuvieron ralentí · el resto está en el Excel`,
    })

    /* LA LEYENDA DE LA ESCALA. Sin esto, el color no se puede leer. */
    const tramos = [
      { c: RAMPA_RALENTI[0], t: "menos de 15%" },
      { c: RAMPA_RALENTI[1], t: "15 a 30%" },
      { c: RAMPA_RALENTI[2], t: "30 a 50%" },
      { c: RAMPA_RALENTI[3], t: "más de 50%" },
      { c: GRIS_SIN_MOTOR, t: "sin datos ese día" },
    ]
    let lx = MARGEN
    doc.setFontSize(5.6)
    doc.setFont("helvetica", "normal")
    for (const tr of tramos) {
      doc.setFillColor(...tr.c)
      doc.rect(lx, cursor - 1.2, 3.4, 3, "F")
      doc.setTextColor(...PDF_COLORS.slate)
      doc.text(tr.t, lx + 4.4, cursor + 1.2)
      lx += 4.4 + doc.getTextWidth(tr.t) + 6
    }
    cursor += 6

    /* Las fechas, arriba de las columnas. */
    doc.setFontSize(5)
    doc.setTextColor(...PDF_COLORS.slate)
    const saltoFecha = model.days.length > 14 ? 2 : 1
    model.days.forEach((f, i) => {
      if (i % saltoFecha) return
      doc.text(fechaCorta(f), MARGEN + anchoNombre + celda * i + celda / 2, cursor - 1,
               { align: "center" })
    })

    for (const fila of conRalenti) {
      cursor = asegurar({ doc, cursor, alto: altoCelda + 2, cabecera })
      doc.setFontSize(5.8)
      doc.setTextColor(...PDF_COLORS.text)
      doc.text(fila.label.slice(0, 30), MARGEN, cursor + altoCelda - 1)

      const porFecha = new Map(fila.dias.map((d) => [d.fecha, d]))
      model.days.forEach((f, i) => {
        const d = porFecha.get(f)
        const relleno = d && d.minutosMotor > 0 ? colorDeRalenti(d.pctRalenti) : GRIS_SIN_MOTOR
        doc.setFillColor(...relleno)
        doc.rect(MARGEN + anchoNombre + celda * i, cursor, celda - 0.3, altoCelda, "F")
        if (celda >= 7 && d && d.pctRalenti !== null) {
          doc.setFontSize(4.2)
          doc.setTextColor(...tintaSobre(relleno))
          doc.text(String(Math.round(d.pctRalenti)),
                   MARGEN + anchoNombre + celda * i + (celda - 0.3) / 2,
                   cursor + altoCelda - 1.1, { align: "center" })
        }
      })
      cursor += altoCelda + 0.4
    }
    cursor += 6
  }

  /* Resumen por vehiculo. */
  cursor = asegurar({ doc, cursor, alto: 30, cabecera })
  cursor = addSectionTitle({
    doc, x: MARGEN, y: cursor, width: ancho,
    title: "Resumen por vehículo",
    subtitle: `${t.assets} ${t.assets === 1 ? "vehículo" : "vehículos"}`,
  })

  autoTable(doc, {
    ...estilosDeTabla(7),
    startY: cursor,
    margin: MARGEN_DE_TABLA,
    head: [["Vehículo", "Días", "Motor encendido", "Motor en marcha", "Ralentí",
            "% ralentí", "Episodios", "Más largo"]],
    body: model.rows.map((f) => [
      f.label,
      String(f.diasConMotor),
      dur(f.minutosMotor),
      dur(f.minutosMarcha),
      dur(f.minutosRalenti),
      pct(f.pctRalenti),
      n0(f.episodiosRalenti),
      dur(f.ralentiMasLargoMin),
    ]),
    foot: [[
      "Total", "", dur(t.minutosMotor), dur(t.minutosMarcha), dur(t.minutosRalenti),
      pct(t.pctRalenti), n0(t.episodiosRalenti), "",
    ]],
    /*
     * El Total UNA sola vez, al final. Repetido en cada pagina parecia un
     * subtotal de esa pagina y daba numeros que no cerraban con las filas
     * de arriba. El encabezado si se repite: sin el, las columnas de la
     * pagina 2 en adelante no se pueden leer.
     */
    showFoot: "lastPage",
    showHead: "everyPage",
    footStyles: {
      fillColor: PDF_COLORS.light, textColor: PDF_COLORS.navy,
      fontStyle: "bold", fontSize: 7,
    },
    /* Las que pasan del 25% de ralenti, marcadas: es la fila que hay que
     * mirar, y en una tabla de 85 se pierde. */
    didParseCell: (datos) => {
      if (datos.section !== "body") return
      const fila = model.rows[datos.row.index]
      if (fila && fila.pctRalenti !== null && fila.pctRalenti > RALENTI_A_REVISAR_PCT) {
        datos.cell.styles.fillColor = [253, 237, 220]
        datos.cell.styles.textColor = PDF_COLORS.text
        if (datos.column.index === 0) datos.cell.styles.fontStyle = "bold"
      }
    },
    columnStyles: {
      0: { cellWidth: "auto" },
      1: { cellWidth: 14, halign: "right" },
      2: { cellWidth: 28, halign: "right" },
      3: { cellWidth: 28, halign: "right" },
      4: { cellWidth: 26, halign: "right" },
      5: { cellWidth: 20, halign: "right" },
      6: { cellWidth: 20, halign: "right" },
      7: { cellWidth: 24, halign: "right" },
    },
    didDrawPage: cabecera,
  })
  cursor = doc.lastAutoTable.finalY + 6

  /* Lo que va aparte y no cuenta en el ralenti de la flota. */
  /*
   * LO QUE VA APARTE, COMO TABLAS.
   *
   * Antes eran lineas sueltas con `addNote`, que escribe hacia abajo sin
   * mirar el limite de la hoja: con 84 dias sin motor la lista se montaba
   * sobre el pie. Una tabla pagina sola y respeta el margen inferior.
   */
  const aparte = [
    {
      titulo: "Ignición encendida sin recorrido",
      subtitulo: "Más de 20 h de motor con menos de 1 km: es una falla del equipo o de la operación",
      filas: model.attention.stuckIgnition,
      head: ["Vehículo", "Fecha", "Detalle"],
      cuerpo: (d) => [d.label, fechaCorta(d.fecha), `${dur(d.minutosMotor)} de motor con ${h1(d.km)} km`],
    },
    {
      titulo: "Equipos a revisar técnicamente",
      subtitulo:
        `Más del ${model.umbralesFalla.ralentiPct}% en ralentí y menos de ` +
        `${model.umbralesFalla.marchaMin} min en marcha, ` +
        "sin contador CAN que lo explique: puede ser una falla de instalación",
      filas: model.attention.technical,
      head: ["Vehículo", "Ralentí", "Detalle"],
      cuerpo: (f) => [
        f.label, pct(f.pctRalenti),
        `${dur(f.minutosMotor)} de motor y sólo ${dur(f.minutosMarcha)} en marcha`,
      ],
    },
    {
      titulo: "Días sin detalle de ralentí",
      subtitulo: "Anteriores al registro por episodios: su telemetría ya no está",
      filas: model.attention.withoutDetail,
      head: ["Vehículo", "Fecha", "Detalle"],
      cuerpo: (d) => [
        d.label, fechaCorta(d.fecha),
        `el resumen sumaba ${dur(d.minutosRalentiResumen)}, sin detalle por episodio`,
      ],
    },
  ]

  for (const bloque of aparte) {
    if (!bloque.filas.length) continue

    cursor = asegurar({ doc, cursor, alto: 30, cabecera })
    cursor = addSectionTitle({
      doc, x: MARGEN, y: cursor, width: ancho,
      title: bloque.titulo,
      subtitle: `${bloque.filas.length} ${bloque.filas.length === 1 ? "caso" : "casos"} · ${bloque.subtitulo}`,
    })

    autoTable(doc, {
      ...estilosDeTabla(7),
      startY: cursor,
      margin: MARGEN_DE_TABLA,
      head: [bloque.head],
      body: bloque.filas.slice(0, TOPE_SECCION_APARTE).map(bloque.cuerpo),
      columnStyles: {
        0: { cellWidth: 55 },
        1: { cellWidth: 22 },
        2: { cellWidth: "auto" },
      },
      showHead: "everyPage",
      didDrawPage: cabecera,
    })
    cursor = doc.lastAutoTable.finalY + 3

    if (bloque.filas.length > TOPE_SECCION_APARTE) {
      cursor = addNote({
        doc, x: MARGEN, y: cursor, width: ancho,
        lines: [
          `… y ${bloque.filas.length - TOPE_SECCION_APARTE} casos más. ` +
            "La lista completa está en la hoja «Fuera del cálculo» del Excel.",
        ],
      })
    }
    cursor += 7
  }

  /*
   * METODOLOGIA Y NOTAS: todas las aclaraciones juntas al final.
   *
   * Antes estaban repartidas --el umbral arriba, la aritmetica bajo los
   * indicadores, el costo en su propia seccion-- y la ultima se llevaba
   * una pagina entera para una linea.
   */
  const notas = [
    `Ralentí: se cuentan los ratos de motor encendido con el vehículo detenido de ` +
      `${etiquetaDeUmbral(model.umbral).replace("desde ", "")} o más.`,
    "Motor encendido = motor en marcha + ralentí + tiempo con el motor puesto y el equipo " +
      "sin reportar. El tiempo sin reporte no se cuenta como ralentí.",
    "Quedan fuera del cálculo: los equipos que no miden motor (sensores de rampla, GPS " +
      "portátiles), los días con la ignición pegada, los días sin un minuto de motor, los " +
      "días sin detalle por episodio y el tiempo con el motor puesto y el equipo sin reportar.",
    lineaDeExclusiones(report),
    pieDelCosto(report),
    "Fechas y horas en hora de Chile (America/Santiago).",
  ].filter(Boolean)

  cursor = asegurar({ doc, cursor, alto: 14 + notas.length * 7, cabecera })
  cursor = addSectionTitle({
    doc, x: MARGEN, y: cursor, width: ancho, title: "Metodología y notas",
  })
  addNote({ doc, x: MARGEN, y: cursor, width: ancho, lines: notas })

  addRouteReportFooter(doc)
  return doc
}

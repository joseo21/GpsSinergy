/**
 * KILOMETRAJE DIARIO: las dos versiones del informe.
 *
 *   BASICO       una fila por dia y vehiculo, agrupada por vehiculo con
 *                subtotales. Vertical. Es el que se manda por mail cuando
 *                alguien pregunta "cuanto anduvo el camion esta semana".
 *   PROFESIONAL  el informe de cliente: indicadores, tendencia de la
 *                flota, ranking, calendario de actividad, resumen por
 *                vehiculo, detalle diario y hallazgos. Apaisado, porque
 *                un calendario de treinta dias en vertical no entra.
 *
 * Aca NO se calcula nada. Los numeros llegan de
 * `utils/reports/daily/dailySummaryModel.js`, que a su vez solo acomoda
 * lo que ya trae `resumen_diario` del servidor.
 *
 * Los graficos se dibujan con primitivas de jsPDF y no con un canvas: el
 * generador de reportes programados (`reportes/`) corre en Node y ahi no
 * hay canvas. Un grafico que solo existe en el navegador haria que el
 * informe programado saliera distinto del que se ve en pantalla.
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
  formatDuracion,
} from "../itinerarios/routeReportPdf.js"
import { PDF_COLORS } from "../itinerarios/itineraryExportService.js"
import { formatearHoraCorta } from "../../utils/formatoHora.js"
import {
  DIA_CON_MOVIMIENTO,
  DIA_SIN_MOVIMIENTO,
  DIA_SIN_REPORTE,
  RALENTI_PROLONGADO_MIN,
} from "../../utils/reports/daily/dailySummaryModel.js"

const MARGEN = 14
const TOPE_RANKING = 20

/*
 * La rampa del calendario: UN tono, de claro a oscuro.
 *
 * No es el azul de marca (#102372): validado con el verificador de
 * paletas, ese tono tiene luminosidad 0,303 y queda fuera de la banda
 * para una marca de dato -- sobre papel blanco los dos pasos oscuros no
 * se distinguen entre si. El tono de marca sigue en la cabecera, los
 * titulos y el encabezado de las tablas, que es texto y no dato.
 *
 * Cuatro pasos y no seis porque el paso mas claro tiene que despegarse
 * del papel (2:1 contra el blanco) y eso comprime el rango util. Pasa
 * las cuatro comprobaciones ordinales: un solo tono (3 grados de
 * dispersion), luminosidad monotona, saltos de luminosidad visibles y el
 * extremo claro a 2,16:1 contra la hoja.
 */
const RAMPA_KM = [
  [147, 174, 234],
  [91, 123, 216],
  [52, 80, 192],
  [29, 48, 128],
]

/*
 * Los dos estados que NO son un valor de la rampa.
 *
 * "Reporto y no se movio" es un cero medido y lleva gris claro. "No
 * reporto" no es un cero: no hay dato, y va en blanco con un guion.
 * Pintar los dos iguales fue justo el error que el calendario viene a
 * arreglar -- uno se resuelve en el equipo y el otro en la operacion.
 */
const COLOR_SIN_MOVIMIENTO = [226, 232, 240]
const COLOR_SIN_REPORTE = [255, 255, 255]

const nf = (decimales = 0) =>
  new Intl.NumberFormat("es-CL", {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  })

const km1 = (valor) => nf(1).format(Number(valor) || 0)

/*
 * EL REDONDEO Y LA HORA, DICHOS EN EL INFORME (23-12-2026). Cada dia se
 * muestra con una decima; el subtotal y el total suman los kilometros SIN
 * redondear, asi que pueden diferir en una decima de sumar lo que se ve. Y un
 * dia «parcial» (hoy, que no cerro) dice hasta que hora de Chile se conto,
 * que es la hora en que se genero el informe.
 */
const NOTA_DE_PIE = "Fechas y horas en hora de Chile (America/Santiago)"
const NOTA_DE_REDONDEO =
  "Cada día se muestra con una décima de km; los subtotales y el total suman los kilómetros sin redondear, " +
  "así que pueden diferir en una décima de la suma de lo que se ve."
const etiquetaDeDia = (d, report) =>
  fechaCorta(d.fecha) +
  (d.parcial ? ` (parcial, hasta ${formatearHoraCorta(report.issuedAt || new Date(), "")})` : "")
const continuacion = (doc, nombre) => {
  doc.setTextColor(...PDF_COLORS.navy)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(8)
  doc.text(`${nombre} (continuación)`, MARGEN, 34)
}
const texto = (valor, porDefecto = "—") => {
  const limpio = String(valor ?? "").trim()
  return limpio || porDefecto
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun",
               "jul", "ago", "sep", "oct", "nov", "dic"]

const fechaCorta = (clave) => {
  const [, m, d] = String(clave).split("-")
  return `${d} ${MESES[Number(m) - 1] || ""}`
}

// En hora de Chile (23-12-2026): la API manda ts_ini/ts_fin en UTC y cortar
// el texto daba 03:18 para un dia que empezo a las 00:18.
const horaDe = (iso) => formatearHoraCorta(iso, "—")

/**
 * El tramo de la rampa que le toca a un valor.
 *
 * Por CUARTILES del maximo y no lineal: en una flota donde un camion
 * hace 1.300 km y el resto 80, una escala lineal pinta a todos del paso
 * mas claro y el calendario no dice nada.
 */
const colorDeKm = (km, maximo) => {
  if (!(km > 0)) return COLOR_SIN_MOVIMIENTO
  if (!(maximo > 0)) return RAMPA_KM[0]

  const parte = km / maximo
  if (parte <= 0.25) return RAMPA_KM[0]
  if (parte <= 0.5) return RAMPA_KM[1]
  if (parte <= 0.75) return RAMPA_KM[2]
  return RAMPA_KM[3]
}

/* Si el relleno es oscuro, el numero encima va en blanco. */
const tintaSobre = (relleno) => {
  const [r, g, b] = relleno
  const luz = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luz > 0.6 ? PDF_COLORS.text : PDF_COLORS.white
}

const nuevaPagina = (doc, cabecera) => {
  doc.addPage()
  cabecera()
  return 38
}

/**
 * Reserva alto antes de dibujar.
 *
 * Sin esto un bloque se corta al pie de la hoja y la mitad aparece en la
 * siguiente sin titulo.
 */
const asegurar = ({ doc, cursor, alto, cabecera }) => {
  const limite = doc.internal.pageSize.getHeight() - 18
  return cursor + alto > limite ? nuevaPagina(doc, cabecera) : cursor
}

/* ───────────────────────── BASICO ───────────────────────── */

/**
 * Una fila por dia y vehiculo, agrupada por vehiculo.
 *
 * Las filas de cada vehiculo van juntas con su subtotal, y al final el
 * total general. Agrupar en la TABLA y no solo ordenar: un listado plano
 * de 600 filas obliga a sumar a mano para saber cuanto hizo cada camion,
 * que es justo la pregunta.
 */
export const renderDailyKmBasicPdf = async ({ jsPDF, autoTable, report }) => {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" })
  const logo = await cargarLogo()
  const ancho = doc.internal.pageSize.getWidth() - MARGEN * 2
  const model = report.model

  const cabecera = () =>
    addRouteReportHeader(doc, {
      title: "Kilometraje diario",
      period: report.periodLabel, aviso: report.sinDatos,
      brandImage: logo,
    })

  cabecera()
  let cursor = 38

  cursor = addSummaryStrip({
    doc,
    x: MARGEN,
    y: cursor,
    width: ancho,
    items: [
      { label: "Vehículos", value: String(model.totals.assets) },
      { label: "Con recorrido", value: String(model.totals.moved) },
      { label: "Días", value: String(model.totals.days) },
      { label: "Total", value: `${km1(model.totals.totalKm)} km` },
    ],
  })
  cursor += 3

  /*
   * Una tabla por vehiculo, no una sola con el nombre repetido en cada
   * fila. Asi el subtotal cae pegado a sus filas y autotable puede
   * cortar entre vehiculos en vez de partir uno al medio.
   */
  const conDatos = model.rows.filter((f) => f.dias.some((d) => d.estado !== DIA_SIN_REPORTE))

  for (const fila of conDatos) {
    const dias = fila.dias.filter((d) => d.estado !== DIA_SIN_REPORTE)

    cursor = asegurar({ doc, cursor, alto: 24, cabecera })
    cursor = addSectionTitle({
      doc,
      x: MARGEN,
      y: cursor,
      width: ancho,
      title: fila.label,
      subtitle: `${km1(fila.totalKm)} km · ${fila.activeDays} de ${model.totals.days} días con recorrido`,
    })

    autoTable(doc, {
      ...estilosDeTabla(7.2),
      startY: cursor,
      margin: MARGEN_DE_TABLA,
      head: [["Fecha", "Dirección de inicio", "Dirección de fin", "Km"]],
      body: dias.map((d) => [
        etiquetaDeDia(d, report),
        texto(d.direccionInicio, "Sin dirección"),
        texto(d.direccionFin, "Sin dirección"),
        d.km > 0 ? km1(d.km) : "0,0",
      ]),
      foot: [["Subtotal", "", "", km1(fila.totalKm)]],
      // El subtotal UNA vez, al final del vehiculo (23-12-2026): con el valor
      // de fabrica de autotable se repetia al pie de cada pagina de su tabla.
      showFoot: "lastPage",
      footStyles: {
        fillColor: PDF_COLORS.light,
        textColor: PDF_COLORS.navy,
        fontStyle: "bold",
        fontSize: 7.2,
      },
      columnStyles: {
        0: { cellWidth: 30 },
        1: { cellWidth: "auto" },
        2: { cellWidth: "auto" },
        3: { cellWidth: 20, halign: "right" },
      },
      // Si la tabla de un vehiculo sigue en otra pagina, esa pagina dice de
      // quien es (23-12-2026): antes empezaba con filas sueltas sin nombre.
      didDrawPage: (data) => {
        cabecera()
        if (data.pageNumber > 1) continuacion(doc, fila.label)
      },
    })

    cursor = doc.lastAutoTable.finalY + 5
  }

  /* El total general, aparte y marcado: es el numero que se busca. */
  cursor = asegurar({ doc, cursor, alto: 16, cabecera })
  doc.setFillColor(...PDF_COLORS.navy)
  doc.roundedRect(MARGEN, cursor, ancho, 11, 1.4, 1.4, "F")
  doc.setTextColor(...PDF_COLORS.white)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(8.4)
  doc.text("TOTAL DEL PERÍODO", MARGEN + 4, cursor + 7)
  doc.setFontSize(11)
  doc.text(`${km1(model.totals.totalKm)} km`, MARGEN + ancho - 4, cursor + 7.4, {
    align: "right",
  })
  cursor += 13
  cursor = addNote({ doc, x: MARGEN, y: cursor, width: ancho, lines: [NOTA_DE_REDONDEO] }) + 2

  if (model.idleRows.length) {
    cursor = asegurar({ doc, cursor, alto: 20, cabecera })
    cursor = addSectionTitle({
      doc,
      x: MARGEN,
      y: cursor,
      width: ancho,
      title: "Sin recorrido en el período",
      subtitle: `${model.idleRows.length} ${model.idleRows.length === 1 ? "vehículo" : "vehículos"}`,
    })
    addNote({
      doc,
      x: MARGEN,
      y: cursor,
      width: ancho,
      lines: model.idleRows.map((f) => {
        const como = f.reportedDays > 0
          ? `reportó ${f.reportedDays} ${f.reportedDays === 1 ? "día" : "días"} sin moverse`
          : f.motivoSinDatos || "no envió ningún dato"
        return `${f.label}: ${como}.`
      }),
    })
  }

  addRouteReportFooter(doc, { nota: NOTA_DE_PIE })
  return doc
}

/* ─────────────────────── PROFESIONAL ─────────────────────── */

/**
 * La tendencia de la flota: una barra por dia.
 *
 * Dibujada con primitivas y no con un canvas, para que el informe
 * programado que corre en Node salga igual al de la pantalla.
 */
const dibujarTendencia = ({ doc, x, y, width, height, dias }) => {
  doc.setFillColor(...PDF_COLORS.white)
  doc.setDrawColor(...PDF_COLORS.border)
  doc.setLineWidth(0.2)
  doc.roundedRect(x, y, width, height, 1.4, 1.4, "FD")

  const maximo = dias.reduce((mayor, d) => Math.max(mayor, d.km), 0)
  if (!(maximo > 0)) {
    doc.setTextColor(...PDF_COLORS.slate)
    doc.setFont("helvetica", "italic")
    doc.setFontSize(7)
    doc.text("Sin recorrido en el período", x + width / 2, y + height / 2, { align: "center" })
    return
  }

  const base = y + height - 7
  const alto = height - 13
  const paso = (width - 10) / dias.length
  const anchoBarra = Math.max(0.8, Math.min(paso * 0.72, 6))

  /* Una linea de referencia en el promedio: sin ella las barras dicen
   * cual es el dia mas alto pero no si el periodo fue bueno. */
  const promedio = dias.reduce((s, d) => s + d.km, 0) / dias.length
  const yProm = base - (promedio / maximo) * alto
  doc.setDrawColor(...PDF_COLORS.orange)
  doc.setLineWidth(0.25)
  doc.setLineDashPattern([1, 1], 0)
  doc.line(x + 4, yProm, x + width - 4, yProm)
  doc.setLineDashPattern([], 0)
  doc.setTextColor(...PDF_COLORS.orange)
  doc.setFont("helvetica", "bold")
  doc.setFontSize(5.6)
  // A la izquierda y no a la derecha: ahi se montaba sobre la ultima
  // barra, que es justo la que mas se mira.
  doc.text(`promedio ${km1(promedio)} km`, x + 5, yProm - 1.4)

  dias.forEach((dia, i) => {
    const h = Math.max(0.4, (dia.km / maximo) * alto)
    const bx = x + 5 + i * paso + (paso - anchoBarra) / 2

    doc.setFillColor(...(dia.finDeSemana ? RAMPA_KM[0] : RAMPA_KM[2]))
    doc.rect(bx, base - h, anchoBarra, h, "F")

    /*
     * La etiqueta de cada dia solo si entra. Con treinta dias se pisan y
     * un eje ilegible es peor que uno con los extremos marcados.
     */
    const cada = dias.length <= 10 ? 1 : dias.length <= 20 ? 2 : Math.ceil(dias.length / 10)
    if (i % cada === 0 || i === dias.length - 1) {
      doc.setTextColor(...PDF_COLORS.slate)
      doc.setFont("helvetica", "normal")
      doc.setFontSize(5.2)
      doc.text(String(dia.dia), bx + anchoBarra / 2, base + 3.4, { align: "center" })
    }
  })

  doc.setTextColor(...PDF_COLORS.slate)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(5.4)
  doc.text(
    "Barra clara: sábado y domingo",
    x + 5,
    y + height - 1.4,
  )
}

/** El ranking, en barras horizontales: los TOPE_RANKING primeros. */
const dibujarRanking = ({ doc, x, y, width, height, filas }) => {
  doc.setFillColor(...PDF_COLORS.white)
  doc.setDrawColor(...PDF_COLORS.border)
  doc.setLineWidth(0.2)
  doc.roundedRect(x, y, width, height, 1.4, 1.4, "FD")

  const top = filas.slice(0, TOPE_RANKING)
  if (!top.length) {
    doc.setTextColor(...PDF_COLORS.slate)
    doc.setFont("helvetica", "italic")
    doc.setFontSize(7)
    doc.text("Ningún vehículo con recorrido", x + width / 2, y + height / 2, { align: "center" })
    return
  }

  const maximo = top[0].totalKm || 1
  const anchoEtiqueta = 42
  const anchoValor = 20
  const anchoBarra = width - anchoEtiqueta - anchoValor - 8
  const alto = Math.min(7.5, (height - 8) / top.length)

  top.forEach((fila, i) => {
    const fy = y + 4 + i * alto

    doc.setTextColor(...PDF_COLORS.text)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(Math.min(7.2, alto * 0.95))
    const etiqueta = fila.label
    doc.text(
      etiqueta.length > 24 ? `${etiqueta.slice(0, 23)}…` : etiqueta,
      x + 4,
      fy + alto * 0.72,
    )

    doc.setFillColor(...PDF_COLORS.light)
    doc.rect(x + anchoEtiqueta, fy + alto * 0.2, anchoBarra, alto * 0.56, "F")
    doc.setFillColor(...RAMPA_KM[2])
    doc.rect(
      x + anchoEtiqueta,
      fy + alto * 0.2,
      Math.max(0.4, (fila.totalKm / maximo) * anchoBarra),
      alto * 0.56,
      "F",
    )

    doc.setTextColor(...PDF_COLORS.navy)
    doc.setFont("helvetica", "bold")
    doc.setFontSize(Math.min(7.2, alto * 0.95))
    doc.text(km1(fila.totalKm), x + width - 4, fy + alto * 0.72, { align: "right" })
  })
}

/**
 * Agrupa los dias en semanas, para periodos de mas de un mes.
 *
 * Con sesenta columnas la celda del calendario queda de un milimetro y
 * el numero no entra. La semana conserva la forma -- vehiculos por
 * tiempo -- con una resolucion que si se puede leer.
 */
export const agruparEnSemanas = (dias) => {
  const semanas = []

  for (const dia of dias) {
    // La semana empieza el lunes: `diaSemana` 0 es domingo.
    const inicioSemana = semanas.length === 0 || dia.diaSemana === 1
    if (inicioSemana) semanas.push({ desde: dia.key, hasta: dia.key, indices: [] })
    const s = semanas[semanas.length - 1]
    s.hasta = dia.key
    s.indices.push(dias.indexOf(dia))
  }

  return semanas.map((s) => ({
    ...s,
    etiqueta: `${fechaCorta(s.desde)}–${fechaCorta(s.hasta)}`,
  }))
}

/**
 * El calendario de actividad: una fila por vehiculo, una columna por dia
 * (o por semana), pintada segun los kilometros.
 *
 * Se parte en varias paginas cuando no entra. No se recorta la flota: el
 * vehiculo que falta es siempre el que alguien iba a buscar.
 */
const dibujarCalendario = ({ doc, cursor, cabecera, model, ancho, porSemana }) => {
  const columnas = porSemana ? agruparEnSemanas(model.days) : null
  const nCols = porSemana ? columnas.length : model.days.length

  const anchoEtiqueta = 36
  /*
   * La celda se estira hasta llenar el ancho. Con el tope viejo de 9 mm
   * un periodo de una semana dejaba dos tercios de la hoja en blanco; el
   * tope de 18 evita que un periodo de un solo dia dibuje una celda de
   * media hoja.
   */
  const anchoCelda = Math.min(18, (ancho - anchoEtiqueta) / Math.max(nCols, 1))
  const altoCelda = 4.6
  const anchoGrilla = anchoEtiqueta + anchoCelda * nCols
  const x0 = MARGEN + Math.max(0, (ancho - anchoGrilla) / 2)

  /* El maximo de una celda, para la rampa. Por celda y no por vehiculo:
   * la escala del color tiene que ser la misma en toda la grilla. */
  const valorDe = (fila, i) =>
    porSemana
      ? columnas[i].indices.reduce((s, j) => s + (fila.kmPerDay[j] || 0), 0)
      : fila.kmPerDay[i] || 0

  const estadoDe = (fila, i) => {
    if (!porSemana) return fila.estados[i]
    const estados = columnas[i].indices.map((j) => fila.estados[j])
    if (estados.includes(DIA_CON_MOVIMIENTO)) return DIA_CON_MOVIMIENTO
    if (estados.includes(DIA_SIN_MOVIMIENTO)) return DIA_SIN_MOVIMIENTO
    return DIA_SIN_REPORTE
  }

  let maximo = 0
  for (const fila of model.rows) {
    for (let i = 0; i < nCols; i += 1) maximo = Math.max(maximo, valorDe(fila, i))
  }

  let y = cursor
  let primera = true

  const encabezado = () => {
    doc.setFont("helvetica", "bold")
    doc.setFontSize(porSemana ? 4.8 : 5)
    doc.setTextColor(...PDF_COLORS.slate)

    for (let i = 0; i < nCols; i += 1) {
      const cx = x0 + anchoEtiqueta + i * anchoCelda + anchoCelda / 2
      if (porSemana) {
        doc.text(columnas[i].etiqueta, cx, y + 3, { align: "center" })
      } else {
        const dia = model.days[i]
        doc.text(String(dia.dia), cx, y + 3, { align: "center" })
        if (dia.dia === 1 || i === 0) {
          doc.setFontSize(4.4)
          doc.text(MESES[dia.mes - 1], cx, y, { align: "center" })
          doc.setFontSize(5)
        }
      }
    }
    y += 4.6
  }

  for (const fila of model.rows) {
    if (primera || y + altoCelda > doc.internal.pageSize.getHeight() - 22) {
      if (!primera) {
        y = nuevaPagina(doc, cabecera)
        y = addSectionTitle({
          doc, x: MARGEN, y, width: ancho,
          title: "Calendario de actividad (continuación)",
          subtitle: "",
        })
      }
      encabezado()
      primera = false
    }

    doc.setFont("helvetica", "normal")
    doc.setFontSize(5.4)
    doc.setTextColor(...PDF_COLORS.text)
    const etiqueta = fila.label
    doc.text(
      etiqueta.length > 21 ? `${etiqueta.slice(0, 20)}…` : etiqueta,
      x0,
      y + altoCelda * 0.7,
    )

    for (let i = 0; i < nCols; i += 1) {
      const cx = x0 + anchoEtiqueta + i * anchoCelda
      const estado = estadoDe(fila, i)
      const km = valorDe(fila, i)
      const relleno =
        estado === DIA_SIN_REPORTE
          ? COLOR_SIN_REPORTE
          : estado === DIA_SIN_MOVIMIENTO
            ? COLOR_SIN_MOVIMIENTO
            : colorDeKm(km, maximo)

      doc.setFillColor(...relleno)
      doc.setDrawColor(...PDF_COLORS.border)
      doc.setLineWidth(0.1)
      doc.rect(cx, y, anchoCelda, altoCelda, "FD")

      if (estado === DIA_SIN_REPORTE) {
        // Un guion y no una celda vacia: "no hay dato" tiene que
        // distinguirse de "no se dibujo nada".
        doc.setTextColor(...PDF_COLORS.border)
        doc.setFont("helvetica", "normal")
        doc.setFontSize(4.6)
        doc.text("–", cx + anchoCelda / 2, y + altoCelda * 0.72, { align: "center" })
      } else if (km > 0 && anchoCelda >= 6) {
        doc.setTextColor(...tintaSobre(relleno))
        doc.setFont("helvetica", "normal")
        doc.setFontSize(anchoCelda >= 12 ? 5.6 : 4.3)
        doc.text(String(Math.round(km)), cx + anchoCelda / 2, y + altoCelda * 0.72, {
          align: "center",
        })
      }
    }

    y += altoCelda
  }

  /* La referencia de colores. Sin esto la grilla es decorativa. */
  y += 3
  const leyenda = [
    [COLOR_SIN_REPORTE, "sin reporte"],
    [COLOR_SIN_MOVIMIENTO, "reportó sin moverse"],
    [RAMPA_KM[0], "poco"],
    [RAMPA_KM[1], ""],
    [RAMPA_KM[2], ""],
    [RAMPA_KM[3], `hasta ${km1(maximo)} km`],
  ]
  let lx = x0
  doc.setFont("helvetica", "normal")
  doc.setFontSize(5.2)
  for (const [color, etiqueta] of leyenda) {
    doc.setFillColor(...color)
    doc.setDrawColor(...PDF_COLORS.border)
    doc.setLineWidth(0.1)
    doc.rect(lx, y, 3.4, 3.4, "FD")
    lx += 4.2
    if (etiqueta) {
      doc.setTextColor(...PDF_COLORS.slate)
      doc.text(etiqueta, lx, y + 2.6)
      lx += doc.getTextWidth(etiqueta) + 5
    }
  }

  return y + 6
}

/* Mas de un mes: el calendario pasa a semanas. Con sesenta columnas la
 * celda queda de un milimetro y el numero no entra. */
export const CALENDARIO_POR_SEMANA_DESDE = 31

/**
 * El informe de cliente, apaisado.
 *
 * El orden no es decorativo: primero lo que se mira de un vistazo
 * (indicadores y tendencia), despues lo que se compara (ranking y
 * calendario), despues lo que se consulta (resumen y detalle) y al final
 * lo que hay que accionar (hallazgos y observaciones).
 */
export const renderDailyKmProPdf = async ({ jsPDF, autoTable, report }) => {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" })
  const logo = await cargarLogo()
  const ancho = doc.internal.pageSize.getWidth() - MARGEN * 2
  const model = report.model
  const t = model.totals

  const cabecera = () =>
    addRouteReportHeader(doc, {
      title: "Kilometraje diario",
      period: report.periodLabel, aviso: report.sinDatos,
      brandImage: logo,
    })

  cabecera()
  let cursor = 38

  /* Quien pidio el informe y cuando: un PDF que circula por mail sin eso
   * no se sabe de que cliente ni de que dia es. */
  doc.setTextColor(...PDF_COLORS.slate)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(7)
  doc.text(
    [report.clientLabel, `Emitido ${report.issuedAtLabel}`].filter(Boolean).join("  ·  "),
    MARGEN,
    cursor,
  )
  cursor += 5

  /* ── 1. Indicadores ── */
  cursor = addMetricRow({
    doc,
    x: MARGEN,
    y: cursor,
    width: ancho,
    cards: [
      { label: "Recorrido total", value: km1(t.totalKm), unit: "km", accent: PDF_COLORS.navy },
      { label: "Promedio por día", value: km1(t.kmPerDay), unit: "km", accent: PDF_COLORS.blue },
      {
        label: "Vehículos con recorrido",
        value: `${t.moved} de ${t.assets}`,
        accent: PDF_COLORS.teal,
      },
      {
        label: "Tiempo en movimiento",
        value: formatDuracion(t.movingMinutes),
        accent: PDF_COLORS.orange,
      },
      {
        label: "Velocidad máxima",
        value: String(t.maxSpeed || 0),
        unit: "km/h",
        accent: PDF_COLORS.red,
      },
    ],
  })
  // +8 y no +3: `addSectionTitle` dibuja su texto con la linea base en
  // `y`, o sea hacia ARRIBA, y pegado a las tarjetas se les monta encima.
  cursor += 8

  /* ── 2. Tendencia y ranking, uno al lado del otro ── */
  const mitad = (ancho - 4) / 2
  /*
   * Los graficos ocupan lo que queda de la hoja. Con un alto fijo chico
   * la primera pagina quedaba con la mitad de abajo en blanco y el
   * ranking de 20 vehiculos en renglones de milimetro y medio, que no se
   * leen. Es apaisado justamente para tener este espacio.
   */
  const altoGrafico = Math.max(
    44,
    doc.internal.pageSize.getHeight() - cursor - 32,
  )

  cursor = asegurar({ doc, cursor, alto: altoGrafico + 10, cabecera })
  const yTitulos = cursor
  addSectionTitle({
    doc, x: MARGEN, y: yTitulos, width: mitad,
    title: "Kilómetros por día — flota",
    subtitle: `${t.days} ${t.days === 1 ? "día" : "días"}`,
  })
  addSectionTitle({
    doc, x: MARGEN + mitad + 4, y: yTitulos, width: mitad,
    title: `Ranking de vehículos`,
    subtitle: model.activeRows.length > TOPE_RANKING
      ? `primeros ${TOPE_RANKING} de ${model.activeRows.length}`
      : `${model.activeRows.length} con recorrido`,
  })
  cursor = yTitulos + 6

  dibujarTendencia({
    doc, x: MARGEN, y: cursor, width: mitad, height: altoGrafico,
    dias: model.fleetKmPerDay,
  })
  dibujarRanking({
    doc, x: MARGEN + mitad + 4, y: cursor, width: mitad, height: altoGrafico,
    filas: model.activeRows,
  })

  /* ── 3. Calendario de actividad ── */
  // Pagina propia: la grilla de 100 vehiculos no comparte hoja con nada.
  const porSemana = t.days > CALENDARIO_POR_SEMANA_DESDE
  cursor = nuevaPagina(doc, cabecera)
  cursor = addSectionTitle({
    doc, x: MARGEN, y: cursor, width: ancho,
    title: "Calendario de actividad",
    subtitle: porSemana
      ? `por semana — el período tiene ${t.days} días`
      : `${t.assets} ${t.assets === 1 ? "vehículo" : "vehículos"} × ${t.days} ${t.days === 1 ? "día" : "días"}`,
  })
  cursor = dibujarCalendario({ doc, cursor, cabecera, model, ancho, porSemana })

  /* ── 4. Resumen por vehículo: TODOS, sin tope ── */
  cursor = asegurar({ doc, cursor, alto: 30, cabecera })
  cursor = addSectionTitle({
    doc, x: MARGEN, y: cursor, width: ancho,
    title: "Resumen por vehículo",
    subtitle: `${model.rows.length} ${model.rows.length === 1 ? "vehículo" : "vehículos"}`,
  })

  autoTable(doc, {
    ...estilosDeTabla(6.8),
    startY: cursor,
    margin: MARGEN_DE_TABLA,
    head: [[
      "Vehículo", "Km", "Días con\nrecorrido", "Días sin\nreporte",
      "En movimiento", "Ralentí", "Vel. máx", "Vel. prom",
    ]],
    body: model.rows.map((f) => [
      f.label,
      km1(f.totalKm),
      `${f.activeDays} de ${t.days}`,
      f.silentDays ? String(f.silentDays) : "—",
      formatDuracion(f.movingMinutes),
      formatDuracion(f.idleMinutes),
      f.maxSpeed ? `${f.maxSpeed} km/h` : "—",
      f.averageSpeed ? `${Math.round(f.averageSpeed)} km/h` : "—",
    ]),
    foot: [[
      "Total", km1(t.totalKm), "", "",
      formatDuracion(t.movingMinutes), formatDuracion(t.idleMinutes),
      t.maxSpeed ? `${t.maxSpeed} km/h` : "—",
      t.averageSpeed ? `${Math.round(t.averageSpeed)} km/h` : "—",
    ]],
    footStyles: {
      fillColor: PDF_COLORS.light, textColor: PDF_COLORS.navy,
      fontStyle: "bold", fontSize: 6.8,
    },
    columnStyles: {
      0: { cellWidth: "auto" },
      1: { halign: "right" }, 2: { halign: "center" }, 3: { halign: "center" },
      4: { halign: "right" }, 5: { halign: "right" },
      6: { halign: "right" }, 7: { halign: "right" },
    },
    didDrawPage: cabecera,
  })
  cursor = doc.lastAutoTable.finalY + 3
  cursor = addNote({ doc, x: MARGEN, y: cursor, width: ancho, lines: [NOTA_DE_REDONDEO] }) + 3

  /* ── 5. Hallazgos: días anómalos y ralentí prolongado ── */
  if (model.attention.anomalous.length) {
    cursor = asegurar({ doc, cursor, alto: 28, cabecera })
    cursor = addSectionTitle({
      doc, x: MARGEN, y: cursor, width: ancho,
      title: "Días con recorrido muy por encima de lo habitual",
      subtitle: "más de 3 veces el promedio del propio vehículo y más de 100 km",
    })
    autoTable(doc, {
      ...estilosDeTabla(6.8),
      startY: cursor,
      margin: MARGEN_DE_TABLA,
      head: [["Fecha", "Vehículo", "Km ese día", "Su promedio", "Veces"]],
      body: model.attention.anomalous
        .slice()
        .sort((a, b) => b.km - a.km)
        .map((d) => [
          fechaCorta(d.fecha),
          d.label,
          km1(d.km),
          km1(d.promedioPropio),
          `${(d.km / (d.promedioPropio || 1)).toFixed(1)}×`,
        ]),
      columnStyles: { 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" } },
      didDrawPage: cabecera,
    })
    cursor = doc.lastAutoTable.finalY + 5
  }

  if (model.attention.prolongedIdle.length) {
    cursor = asegurar({ doc, cursor, alto: 28, cabecera })
    cursor = addSectionTitle({
      doc, x: MARGEN, y: cursor, width: ancho,
      title: "Ralentí prolongado",
      subtitle: `motor encendido más de ${RALENTI_PROLONGADO_MIN / 60} h sin movimiento`,
    })
    autoTable(doc, {
      ...estilosDeTabla(6.8),
      startY: cursor,
      margin: MARGEN_DE_TABLA,
      head: [["Fecha", "Vehículo", "Ralentí", "En movimiento", "Km del día"]],
      body: model.attention.prolongedIdle
        .slice()
        .sort((a, b) => b.minutosRalenti - a.minutosRalenti)
        .map((d) => [
          fechaCorta(d.fecha),
          d.label,
          formatDuracion(d.minutosRalenti),
          formatDuracion(d.minutosMovimiento),
          km1(d.km),
        ]),
      columnStyles: { 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" } },
      didDrawPage: cabecera,
    })
    cursor = doc.lastAutoTable.finalY + 5
  }

  if (model.attention.stuckIgnition.length) {
    cursor = asegurar({ doc, cursor, alto: 26, cabecera })
    cursor = addSectionTitle({
      doc, x: MARGEN, y: cursor, width: ancho,
      title: "Ignición encendida sin recorrido",
      subtitle: "a revisar en el equipo, no en la operación",
    })
    autoTable(doc, {
      ...estilosDeTabla(6.8),
      startY: cursor,
      margin: MARGEN_DE_TABLA,
      head: [["Fecha", "Equipo", "Motor encendido", "Km del día", "Reportes"]],
      body: model.attention.stuckIgnition.map((d) => [
        fechaCorta(d.fecha),
        d.label,
        formatDuracion(d.minutosMotor),
        km1(d.km),
        String(d.reportes),
      ]),
      columnStyles: { 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" } },
      didDrawPage: cabecera,
    })
  }

  /* ── 6. Detalle diario ── */
  cursor = nuevaPagina(doc, cabecera)
  cursor = addSectionTitle({
    doc, x: MARGEN, y: cursor, width: ancho,
    title: "Detalle diario",
    subtitle: `${model.detail.length} ${model.detail.length === 1 ? "día-vehículo" : "días-vehículo"} con reporte`,
  })

  autoTable(doc, {
    ...estilosDeTabla(6.4),
    startY: cursor,
    margin: MARGEN_DE_TABLA,
    head: [["Fecha", "Vehículo", "Desde", "Hasta", "Dirección de inicio",
            "Dirección de fin", "Km"]],
    body: model.detail.map((d) => [
      etiquetaDeDia(d, report),
      d.label,
      horaDe(d.horaInicio),
      horaDe(d.horaFin),
      texto(d.direccionInicio, "Sin dirección"),
      texto(d.direccionFin, "Sin dirección"),
      d.km > 0 ? km1(d.km) : "0,0",
    ]),
    columnStyles: {
      0: { cellWidth: 18 },
      2: { cellWidth: 11, halign: "center" }, 3: { cellWidth: 11, halign: "center" },
      4: { cellWidth: "auto" }, 5: { cellWidth: "auto" },
      6: { cellWidth: 16, halign: "right" },
    },
    didDrawPage: cabecera,
  })
  cursor = doc.lastAutoTable.finalY + 5

  /* ── 7. Observaciones ── */
  if (report.observations?.length) {
    cursor = asegurar({ doc, cursor, alto: 14 + report.observations.length * 5, cabecera })
    cursor = addSectionTitle({
      doc, x: MARGEN, y: cursor, width: ancho,
      title: "Observaciones",
      subtitle: "generadas sobre los datos de este informe",
    })

    doc.setTextColor(...PDF_COLORS.text)
    doc.setFont("helvetica", "normal")
    doc.setFontSize(7.2)
    for (const linea of report.observations) {
      const partidas = doc.splitTextToSize(`•  ${linea}`, ancho - 4)
      cursor = asegurar({ doc, cursor, alto: partidas.length * 3.6 + 2, cabecera })
      doc.text(partidas, MARGEN + 2, cursor)
      cursor += partidas.length * 3.6 + 1.6
    }
  }

  addRouteReportFooter(doc, {
    // La hora importa: un informe de kilometraje diario se lee distinto
    // si los dias se cortaron a medianoche de Chile o de UTC.
    nota: NOTA_DE_PIE,
  })

  return doc
}

/* El formateador de fechas del modelo: una sola implementacion para
 * el PDF y el Excel. */
import { fechaEnPalabras } from "../../utils/reports/engine/engineHoursModel.js"

/**
 * Horas de motor y ralenti en Excel, las dos versiones.
 *
 * El Excel no es una copia del PDF: el PDF es para leer y este es para
 * seguir trabajando. Los tiempos van en HORAS DECIMALES como numero --no
 * como "12 h 30 min"-- porque una celda de texto no se suma ni se
 * promedia, y los porcentajes como fraccion con formato de porcentaje,
 * que es lo que entiende una tabla dinamica.
 *
 * La marca es la misma del PDF: no son dos diseños, es el mismo informe
 * en otro formato.
 */

const COLORES = {
  navy: "FF102372",
  orange: "FFFF6600",
  white: "FFFFFFFF",
  light: "FFF8FAFC",
  border: "FFD8DEE8",
  slate: "FF64748B",
}

const HORAS = "#,##0.0"
const PCT = "0.0%"

const titulo = (hoja, texto, subtitulo, columnas) => {
  const ultima = hoja.getColumn(Math.max(1, columnas)).letter

  hoja.mergeCells(`A1:${ultima}2`)
  const celda = hoja.getCell("A1")
  celda.value = texto
  celda.font = { color: { argb: COLORES.navy }, bold: true, size: 18 }
  celda.alignment = { vertical: "middle", horizontal: "left", indent: 1 }
  celda.border = { left: { style: "thick", color: { argb: COLORES.orange } } }
  hoja.getRow(1).height = 26
  hoja.getRow(2).height = 14

  hoja.mergeCells(`A3:${ultima}3`)
  const sub = hoja.getCell("A3")
  sub.value = subtitulo
  sub.font = { color: { argb: COLORES.slate }, size: 10 }
  sub.alignment = { vertical: "middle", horizontal: "left", indent: 1 }
  hoja.getRow(3).height = 16
}

const encabezado = (hoja, fila, titulos) => {
  const r = hoja.getRow(fila)
  titulos.forEach((t, i) => {
    const c = r.getCell(i + 1)
    c.value = t
    c.font = { color: { argb: COLORES.white }, bold: true, size: 10 }
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORES.navy } }
    c.alignment = { vertical: "middle", horizontal: "center", wrapText: true }
  })
  r.height = 24
  return fila + 1
}

const marcarTotal = (fila, columnas) => {
  for (let i = 1; i <= columnas; i += 1) {
    const c = fila.getCell(i)
    c.font = { bold: true, color: { argb: COLORES.navy } }
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORES.light } }
    c.border = { top: { style: "thin", color: { argb: COLORES.border } } }
  }
}

/* Minutos a horas decimales: lo que se puede sumar en una planilla. */
const h = (minutos) => Math.round(((Number(minutos) || 0) / 60) * 100) / 100

/* El porcentaje como FRACCION: Excel lo multiplica por 100 al mostrarlo. */
const frac = (p) => (p === null || p === undefined ? null : p / 100)

const sub = (report) =>
  `${report.periodLabel}${report.clientLabel ? ` · ${report.clientLabel}` : ""} · ` +
  `Emitido ${report.issuedAtLabel}` +
  /*
   * El aviso del dia en curso tambien aca: el Excel es el archivo que
   * alguien pega en su propia planilla, y ahi el PDF ya no esta para
   * aclararlo.
   */
  (report.incluyeDiaEnCurso
    ? ` · Hoy no está incluido: llega hasta el ${report.ultimoDiaConDatos}`
    : "")

/* ─────────────────── BASICO ─────────────────── */

const hojaBasico = (libro, report) => {
  const model = report.model
  const hoja = libro.addWorksheet("Horas de motor", {
    views: [{ state: "frozen", ySplit: 5, showGridLines: false }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })

  hoja.columns = [
    { width: 30 }, { width: 8 }, { width: 17 }, { width: 17 }, { width: 14 }, { width: 12 },
  ]

  titulo(hoja, "Horas de motor y ralentí", sub(report), 6)

  /*
   * UNA FILA POR VEHICULO, como el PDF. El detalle dia por dia vive en el
   * profesional: este informe es el de la pregunta rapida.
   */
  let fila = encabezado(hoja, 5, [
    "Vehículo", "Días", "Motor encendido (h)", "Motor en marcha (h)",
    "Ralentí (h)", "% ralentí",
  ])

  for (const v of model.rows) {
    const r = hoja.getRow(fila)
    r.values = [
      v.label, v.diasConMotor,
      h(v.minutosMotor), h(v.minutosMarcha), h(v.minutosRalenti), frac(v.pctRalenti),
    ]
    for (const i of [3, 4, 5]) r.getCell(i).numFmt = HORAS
    r.getCell(6).numFmt = PCT
    fila += 1
  }

  fila += 1

  const t = model.totals
  const total = hoja.getRow(fila)
  total.values = [
    "TOTAL DEL PERÍODO", "",
    h(t.minutosMotor), h(t.minutosMarcha), h(t.minutosRalenti), frac(t.pctRalenti),
  ]
  for (const i of [3, 4, 5]) total.getCell(i).numFmt = HORAS
  total.getCell(6).numFmt = PCT
  for (let i = 1; i <= 6; i += 1) {
    const c = total.getCell(i)
    c.font = { bold: true, size: 12, color: { argb: COLORES.white } }
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORES.navy } }
  }

  return hoja
}

/* ──────────────── PROFESIONAL ──────────────── */

/**
 * El bloque de resumen al tope de la hoja: indicadores, comparacion,
 * hallazgos y como se estimo el combustible.
 *
 * Los numeros van como NUMEROS --horas decimales, porcentaje como
 * fraccion-- igual que el resto del libro: una celda de texto no se suma
 * ni se grafica, y este archivo es para seguir trabajando.
 */
const bloqueDeResumen = (hoja, report, desde) => {
  const t = report.model.totals
  const r = report.model.resumen
  const c = r.comparacion
  let fila = desde

  const titulito = (texto) => {
    const celda = hoja.getCell(`A${fila}`)
    celda.value = texto
    celda.font = { bold: true, size: 11, color: { argb: COLORES.navy } }
    fila += 1
  }

  const dato = (etiqueta, valor, formato) => {
    hoja.getCell(`A${fila}`).value = etiqueta
    hoja.getCell(`A${fila}`).font = { color: { argb: COLORES.slate }, size: 10 }
    const v = hoja.getCell(`B${fila}`)
    v.value = valor
    v.font = { bold: true, size: 11, color: { argb: COLORES.navy } }
    if (formato) v.numFmt = formato
    fila += 1
  }

  titulito("Resumen del período")
  dato("Horas de motor", h(t.minutosMotor), HORAS)
  dato("Horas de motor por vehículo al día", t.horasMotorPorVehiculoDia, HORAS)
  dato("Horas de ralentí", h(t.minutosRalenti), HORAS)
  dato("% de ralentí", frac(t.pctRalenti), PCT)
  dato(
    "Comparación con el período anterior",
    c ? `${c.mejora ? "bajó" : "subió"} ${Math.abs(c.puntos)} pp` : "sin datos del período anterior",
  )
  dato("Vehículos con datos", `${r.calidad.conDatos} de ${r.calidad.total}`)
  dato(
    "Días excluidos del cálculo",
    r.calidad.ignicionPegada + r.calidad.sinMotor + r.calidad.conHueco,
  )
  if (r.diaPeor) {
    // En palabras y con la misma funcion que el resto del informe: el
    // "2026-09-29" es como lo guarda la base, no como se lee.
    dato("Día con más ralentí", fechaEnPalabras(r.diaPeor.fecha))
    dato("Horas de ralentí ese día", r.diaPeor.horasRalenti, HORAS)
  }
  if (r.costo) {
    dato("Litros estimados en ralentí", r.costo.litros)
    dato(
      "Costo estimado",
      r.costo.costo ?? "sin precio del litro cargado",
      r.costo.costo ? '"$"#,##0' : undefined,
    )
  }

  fila += 1
  if (report.observations.length) {
    titulito("Hallazgos clave")
    for (const o of report.observations.slice(0, 5)) {
      hoja.mergeCells(`A${fila}:F${fila}`)
      const celda = hoja.getCell(`A${fila}`)
      celda.value = o
      celda.alignment = { wrapText: true, vertical: "top" }
      hoja.getRow(fila).height = 26
      fila += 1
    }
  }

  return fila + 1
}

const hojaResumen = (libro, report) => {
  const model = report.model
  const t = model.totals
  const hoja = libro.addWorksheet("Resumen", {
    views: [{ state: "frozen", ySplit: 5, showGridLines: false }],
  })

  hoja.columns = [
    { width: 30 }, { width: 10 }, { width: 17 }, { width: 17 },
    { width: 14 }, { width: 12 }, { width: 12 }, { width: 14 },
  ]

  titulo(hoja, "Horas de motor y ralentí", sub(report), 8)

  let fila = encabezado(hoja, bloqueDeResumen(hoja, report, 5), [
    "Vehículo", "Días", "Motor encendido (h)", "Motor en marcha (h)",
    "Ralentí (h)", "% ralentí", "Episodios", "Más largo (h)",
  ])

  for (const f of model.rows) {
    const r = hoja.getRow(fila)
    r.values = [
      f.label, f.diasConMotor,
      h(f.minutosMotor), h(f.minutosMarcha), h(f.minutosRalenti),
      frac(f.pctRalenti), f.episodiosRalenti, h(f.ralentiMasLargoMin),
    ]
    for (const i of [3, 4, 5, 8]) r.getCell(i).numFmt = HORAS
    r.getCell(6).numFmt = PCT
    fila += 1
  }

  const total = hoja.getRow(fila)
  total.values = [
    "Total", "", h(t.minutosMotor), h(t.minutosMarcha), h(t.minutosRalenti),
    frac(t.pctRalenti), t.episodiosRalenti, "",
  ]
  for (const i of [3, 4, 5]) total.getCell(i).numFmt = HORAS
  total.getCell(6).numFmt = PCT
  marcarTotal(total, 8)

  return hoja
}

const hojaDetalle = (libro, report) => {
  const hoja = libro.addWorksheet("Detalle diario", {
    views: [{ state: "frozen", ySplit: 1, showGridLines: false }],
  })

  hoja.columns = [
    { width: 13 }, { width: 28 }, { width: 17 }, { width: 17 },
    { width: 14 }, { width: 12 }, { width: 12 }, { width: 14 }, { width: 11 },
  ]

  encabezado(hoja, 1, [
    "Fecha", "Vehículo", "Motor encendido (h)", "Motor en marcha (h)",
    "Ralentí (h)", "% ralentí", "Episodios", "Más largo (h)", "Km",
  ])

  let fila = 2
  for (const v of report.model.rows) {
    for (const d of v.dias) {
      const r = hoja.getRow(fila)
      r.values = [
        d.fecha, v.label,
        h(d.minutosMotor), h(d.minutosMarcha), h(d.minutosRalenti),
        frac(d.pctRalenti), d.episodiosRalenti, h(d.ralentiMasLargoMin), d.km,
      ]
      for (const i of [3, 4, 5, 8]) r.getCell(i).numFmt = HORAS
      r.getCell(6).numFmt = PCT
      r.getCell(9).numFmt = HORAS
      fila += 1
    }
  }

  hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: 9 } }
  return hoja
}

const hojaCalendario = (libro, report) => {
  const model = report.model
  const hoja = libro.addWorksheet("Calendario", {
    views: [{ state: "frozen", xSplit: 1, ySplit: 1, showGridLines: false }],
  })

  hoja.columns = [{ width: 28 }, ...model.days.map(() => ({ width: 9 }))]

  encabezado(hoja, 1, ["Vehículo", ...model.days])

  let fila = 2
  for (const f of model.rows) {
    const porFecha = new Map(f.dias.map((d) => [d.fecha, d]))
    const r = hoja.getRow(fila)
    r.values = [
      f.label,
      /*
       * Los dias sin motor van VACIOS y no en cero: un cero se promedia y
       * "no hubo motor" no es "0% de ralenti".
       */
      ...model.days.map((fecha) => {
        const d = porFecha.get(fecha)
        return d && d.minutosMotor > 0 ? frac(d.pctRalenti) : null
      }),
    ]
    for (let i = 0; i < model.days.length; i += 1) r.getCell(2 + i).numFmt = PCT
    fila += 1
  }

  const total = hoja.getRow(fila)
  total.values = ["Flota", ...model.serie.map((d) => frac(d.pctRalenti))]
  for (let i = 0; i < model.days.length; i += 1) total.getCell(2 + i).numFmt = PCT
  marcarTotal(total, 1 + model.days.length)

  return hoja
}

const hojaAparte = (libro, report) => {
  const a = report.model.attention
  /*
   * Esta hoja es el UNICO lugar donde quedan tres de estas listas: el
   * 07-10-2026 salieron del PDF --eran paginas de filas que nadie lee
   * entera-- y el informe remite aca. Si la hoja no se creara, el dato
   * desapareceria.
   */
  if (!a.withGap.length && !a.stuckIgnition.length && !a.noEngine.length
      && !a.withoutDetail.length && !a.unidentified.length
      && !a.technical.length && !report.observations.length) {
    return null
  }

  const hoja = libro.addWorksheet("Fuera del cálculo", { views: [{ showGridLines: false }] })
  hoja.columns = [{ width: 13 }, { width: 28 }, { width: 16 },
                  { width: 16 }, { width: 16 }]

  let fila = 1
  const bloque = (nombre, cabeceras, filas) => {
    if (!filas.length) return
    hoja.getCell(`A${fila}`).value = nombre
    hoja.getCell(`A${fila}`).font = { bold: true, size: 12, color: { argb: COLORES.navy } }
    fila += 1
    fila = encabezado(hoja, fila, cabeceras)
    for (const f of filas) {
      hoja.getRow(fila).values = f
      fila += 1
    }
    fila += 1
  }

  bloque(
    "Motor encendido con el equipo sin reportar",
    ["Fecha", "Vehículo", "Sin datos (h)", "Tramos", "Motor del día (h)"],
    a.withGap.map((d) => [
      d.fecha, d.label, h(d.minutosHueco), d.episodiosHueco, h(d.minutosMotor),
    ]),
  )

  bloque(
    "Ignición encendida sin recorrido",
    ["Fecha", "Vehículo", "Motor (h)", "Km del día", "Reportes"],
    a.stuckIgnition.map((d) => [
      d.fecha, d.label, h(d.minutosMotor), Number(d.km.toFixed(1)), d.paquetes,
    ]),
  )

  bloque(
    "Días sin detalle de ralentí",
    ["Fecha", "Vehículo", "Ralentí del resumen (h)", "Motor (h)", "Km del día"],
    a.withoutDetail.map((d) => [
      d.fecha, d.label, h(d.minutosRalentiResumen), h(d.minutosMotor),
      Number(d.km.toFixed(1)),
    ]),
  )

  bloque(
    "Equipos a revisar técnicamente",
    ["Vehículo", "% ralentí", "Motor (h)", "En marcha (h)", ""],
    a.technical.map((f) => [
      f.label, frac(f.pctRalenti), h(f.minutosMotor), h(f.minutosMarcha), "",
    ]),
  )

  bloque(
    "Equipos sin identificar",
    ["Fecha", "Equipo", "Motor (h)", "Ralentí (h)", "% ralentí"],
    a.unidentified.map((d) => [
      d.fecha, d.label, h(d.minutosMotor), h(d.minutosRalenti), frac(d.pctRalenti),
    ]),
  )

  bloque(
    "Días sin un minuto de motor",
    ["Fecha", "Vehículo", "Reportes", "Km del día", ""],
    a.noEngine.map((d) => [d.fecha, d.label, d.paquetes, Number(d.km.toFixed(1)), ""]),
  )

  if (report.observations.length) {
    hoja.getCell(`A${fila}`).value = "Observaciones"
    hoja.getCell(`A${fila}`).font = { bold: true, size: 12, color: { argb: COLORES.navy } }
    fila += 1
    for (const o of report.observations) {
      hoja.mergeCells(`A${fila}:E${fila}`)
      const c = hoja.getCell(`A${fila}`)
      c.value = o
      c.alignment = { wrapText: true, vertical: "top" }
      hoja.getRow(fila).height = 30
      fila += 1
    }
  }

  return hoja
}

/** El libro completo, segun la version del informe. */
export const buildEngineHoursWorkbook = async (report) => {
  const ExcelJS = (await import("exceljs")).default || (await import("exceljs"))
  const libro = new ExcelJS.Workbook()

  libro.creator = "Sinergy Group"
  /*
   * `created` Y `modified`: ExcelJS escribe las dos en el libro y
   * `modified` toma `now()` si no se fija, asi que el MISMO informe
   * generado dos veces daba archivos distintos. Eso rompe la unica forma
   * de comparar un artefacto programado con uno manual -- que es como se
   * encontro que al programado le faltaba el logo.
   */
  libro.created = libro.modified = report.issuedAt || new Date()

  if (report.version === "basico") {
    hojaBasico(libro, report)
  } else {
    hojaResumen(libro, report)
    hojaDetalle(libro, report)
    hojaCalendario(libro, report)
    hojaAparte(libro, report)
  }

  return libro
}

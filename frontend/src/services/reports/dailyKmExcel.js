/**
 * Kilometraje diario en Excel, las dos versiones.
 *
 * El Excel no es una copia del PDF: el PDF es para leer y este es para
 * seguir trabajando. Por eso los numeros van como NUMEROS y no como
 * texto formateado -- un "1.234,5 km" en una celda no se puede sumar --
 * y el calendario va como matriz, que es lo que alguien pega en su
 * propia planilla.
 *
 * La marca es la misma del PDF: no son dos diseños, es el mismo informe
 * en otro formato.
 */

import { formatearHoraCorta } from "../../utils/formatoHora.js"

const COLORES = {
  navy: "FF102372",
  orange: "FFFF6600",
  white: "FFFFFFFF",
  light: "FFF8FAFC",
  border: "FFD8DEE8",
  slate: "FF64748B",
}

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

const KM = "#,##0.0"
const texto = (v, pordefecto = "—") => {
  const limpio = String(v ?? "").trim()
  return limpio || pordefecto
}

/* ─────────────────── BASICO ─────────────────── */

const hojaBasico = (libro, report) => {
  const model = report.model
  const hoja = libro.addWorksheet("Kilometraje diario", {
    views: [{ state: "frozen", ySplit: 5, showGridLines: false }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })

  hoja.columns = [
    { width: 13 }, { width: 28 },
    { width: 44 }, { width: 44 }, { width: 12 },
  ]

  titulo(
    hoja,
    "Kilometraje diario",
    `${report.periodLabel}${report.clientLabel ? ` · ${report.clientLabel}` : ""} · Emitido ${report.issuedAtLabel}`,
    5,
  )

  let fila = encabezado(hoja, 5, [
    "Fecha", "Vehículo", "Dirección de inicio", "Dirección de fin", "Km",
  ])

  for (const v of model.rows) {
    const dias = v.dias.filter((d) => d.estado !== "sin-reporte")
    if (!dias.length) continue

    for (const d of dias) {
      const r = hoja.getRow(fila)
      r.values = [
        d.fecha,
        v.label,
        texto(d.direccionInicio, "Sin dirección"),
        texto(d.direccionFin, "Sin dirección"),
        d.km,
      ]
      r.getCell(5).numFmt = KM
      fila += 1
    }

    const sub = hoja.getRow(fila)
    sub.values = [`Subtotal ${v.label}`, "", "", "", v.totalKm]
    sub.getCell(5).numFmt = KM
    marcarTotal(sub, 5)
    fila += 2
  }

  const total = hoja.getRow(fila)
  total.values = ["TOTAL DEL PERÍODO", "", "", "", model.totals.totalKm]
  total.getCell(5).numFmt = KM
  for (let i = 1; i <= 5; i += 1) {
    const c = total.getCell(i)
    c.font = { bold: true, size: 12, color: { argb: COLORES.white } }
    c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORES.navy } }
  }

  return hoja
}

/* ──────────────── PROFESIONAL ──────────────── */

const hojaResumen = (libro, report) => {
  const model = report.model
  const t = model.totals
  const hoja = libro.addWorksheet("Resumen", {
    views: [{ state: "frozen", ySplit: 5, showGridLines: false }],
  })

  hoja.columns = [
    { width: 30 }, { width: 12 }, { width: 14 }, { width: 13 },
    { width: 15 }, { width: 12 }, { width: 11 }, { width: 11 },
  ]

  titulo(
    hoja,
    "Kilometraje diario",
    `${report.periodLabel}${report.clientLabel ? ` · ${report.clientLabel}` : ""} · Emitido ${report.issuedAtLabel}`,
    8,
  )

  let fila = encabezado(hoja, 5, [
    "Vehículo", "Km", "Días con recorrido", "Días sin reporte",
    "Minutos en movimiento", "Minutos ralentí", "Vel. máx", "Vel. prom",
  ])

  for (const f of model.rows) {
    const r = hoja.getRow(fila)
    r.values = [
      f.label, f.totalKm, f.activeDays, f.silentDays,
      Math.round(f.movingMinutes), Math.round(f.idleMinutes),
      f.maxSpeed || null, f.averageSpeed ? Math.round(f.averageSpeed) : null,
    ]
    r.getCell(2).numFmt = KM
    fila += 1
  }

  const total = hoja.getRow(fila)
  total.values = [
    "Total", t.totalKm, "", "",
    Math.round(t.movingMinutes), Math.round(t.idleMinutes),
    t.maxSpeed || null, t.averageSpeed ? Math.round(t.averageSpeed) : null,
  ]
  total.getCell(2).numFmt = KM
  marcarTotal(total, 8)

  return hoja
}

const hojaDetalle = (libro, report) => {
  const hoja = libro.addWorksheet("Detalle diario", {
    views: [{ state: "frozen", ySplit: 1, showGridLines: false }],
  })

  hoja.columns = [
    { width: 13 }, { width: 28 }, { width: 10 }, { width: 10 },
    { width: 44 }, { width: 44 }, { width: 11 }, { width: 13 }, { width: 12 },
  ]

  encabezado(hoja, 1, [
    "Fecha", "Vehículo", "Desde", "Hasta",
    "Dirección de inicio", "Dirección de fin", "Km",
    "Min. movimiento", "Min. ralentí",
  ])

  let fila = 2
  for (const d of report.model.detail) {
    const r = hoja.getRow(fila)
    r.values = [
      d.fecha, d.label,
      // En hora de Chile (23-12-2026): la API manda ts_ini/ts_fin en UTC.
      formatearHoraCorta(d.horaInicio, ""),
      formatearHoraCorta(d.horaFin, ""),
      texto(d.direccionInicio, "Sin dirección"),
      texto(d.direccionFin, "Sin dirección"),
      d.km, Math.round(d.minutosMovimiento), Math.round(d.minutosRalenti),
    ]
    r.getCell(7).numFmt = KM
    fila += 1
  }

  /* Autofiltro sobre todo: el detalle es la hoja que alguien filtra por
   * vehiculo o por fecha para mirar un caso. */
  hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: 9 } }

  return hoja
}

const hojaCalendario = (libro, report) => {
  const model = report.model
  const hoja = libro.addWorksheet("Calendario", {
    views: [{ state: "frozen", xSplit: 2, ySplit: 1, showGridLines: false }],
  })

  hoja.columns = [
    { width: 28 },
    ...model.days.map(() => ({ width: 9 })),
  ]

  encabezado(hoja, 1, ["Vehículo", ...model.days.map((d) => d.key)])

  let fila = 2
  for (const f of model.rows) {
    const r = hoja.getRow(fila)
    r.values = [
      f.label,
      /*
       * Los dias sin reporte van VACIOS y no en cero. Un cero en una
       * planilla se promedia y se suma; "no hay dato" no.
       */
      ...f.estados.map((estado, i) => (estado === "sin-reporte" ? null : f.kmPerDay[i])),
    ]
    for (let i = 0; i < model.days.length; i += 1) r.getCell(2 + i).numFmt = KM
    fila += 1
  }

  const total = hoja.getRow(fila)
  total.values = ["Total flota", ...model.fleetKmPerDay.map((d) => d.km)]
  for (let i = 0; i < model.days.length; i += 1) total.getCell(2 + i).numFmt = KM
  marcarTotal(total, 1 + model.days.length)

  return hoja
}

const hojaHallazgos = (libro, report) => {
  const a = report.model.attention
  if (!a.anomalous.length && !a.prolongedIdle.length && !a.stuckIgnition.length
      && !report.observations.length) {
    return null
  }

  const hoja = libro.addWorksheet("Hallazgos", { views: [{ showGridLines: false }] })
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
    "Días con recorrido muy por encima de lo habitual",
    ["Fecha", "Vehículo", "Km ese día", "Su promedio", "Veces"],
    a.anomalous.map((d) => [
      d.fecha, d.label,
      Number(d.km.toFixed(1)), Number(d.promedioPropio.toFixed(1)),
      Number((d.km / (d.promedioPropio || 1)).toFixed(1)),
    ]),
  )

  bloque(
    "Ralentí prolongado",
    ["Fecha", "Vehículo", "Min. ralentí", "Min. movimiento", "Km del día"],
    a.prolongedIdle.map((d) => [
      d.fecha, d.label,
      Math.round(d.minutosRalenti), Math.round(d.minutosMovimiento),
      Number(d.km.toFixed(1)),
    ]),
  )

  bloque(
    "Ignición encendida sin recorrido",
    ["Fecha", "Equipo", "Min. motor", "Km del día", "Reportes"],
    a.stuckIgnition.map((d) => [
      d.fecha, d.label,
      Math.round(d.minutosMotor), Number(d.km.toFixed(1)), d.reportes,
    ]),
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
export const buildDailyKmWorkbook = async (report) => {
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
    hojaHallazgos(libro, report)
  }

  return libro
}

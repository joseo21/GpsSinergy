/**
 * El Excel del informe de consumo.
 *
 * El basico lleva una hoja con una fila por vehiculo y dia, igual que el
 * PDF. El profesional lleva resumen, detalle por vehiculo, el detalle
 * diario completo y las cargas y caidas -- esta ultima completa, porque
 * en el PDF entran las primeras veinticinco.
 *
 * Nada de `new Date()` adentro: el libro escribe la fecha de emision en
 * sus metadatos, y con la hora del momento el mismo informe generado dos
 * veces daria archivos distintos.
 */

const COLORES = {
  navy: "FF102372",
  orange: "FFFF6600",
  white: "FFFFFFFF",
  light: "FFF8FAFC",
  border: "FFD8DEE8",
  slate: "FF64748B",
  rojo: "FFB32E2E",
}

const LITROS = "#,##0.0"
const KM = "#,##0"
const REND = "#,##0.00"
const PORCIENTO = "0\\%"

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

const formatear = (hoja, columna, formato) => {
  hoja.getColumn(columna).numFmt = formato
}

/* El subtitulo de cada hoja: el periodo y el alcance, siempre. */
const subtituloDe = (report) =>
  `${report.periodLabel} · ${report.model.totals.assets} ` +
  `${report.model.totals.assets === 1 ? "vehículo" : "vehículos"} con medición CAN · ` +
  `emitido ${report.issuedAtLabel}`

/* ───────────────────────── BASICO ───────────────────────── */

const hojaBasico = (libro, report) => {
  const hoja = libro.addWorksheet("Consumo", { views: [{ showGridLines: false }] })
  hoja.columns = [
    { width: 30 }, { width: 14 }, { width: 14 }, { width: 14 },
    { width: 14 }, { width: 12 }, { width: 12 },
  ]

  titulo(hoja, report.title, subtituloDe(report), 7)

  let fila = 5
  fila = encabezado(hoja, fila, [
    "Vehículo", "Fecha", "Última lectura", "Kilometraje", "Consumo (L)", "km/L", "Estanque",
  ])

  report.model.assets.forEach((v) => {
    v.dias.forEach((d) => {
      hoja.getRow(fila).values = [
        v.vehiculo,
        d.fecha,
        d.tsFin ? new Date(d.tsFin) : null,
        d.km,
        d.litros,
        d.rendimiento,
        d.nivelFin,
      ]
      hoja.getCell(`C${fila}`).numFmt = "hh:mm"
      fila += 1
    })

    const subtotal = hoja.getRow(fila)
    subtotal.values = [
      `Subtotal ${v.vehiculo}`, "", "", v.kmComb, v.litros, v.rendimiento, v.nivelFin,
    ]
    marcarTotal(subtotal, 7)
    fila += 2
  })

  const t = report.model.totals
  const total = hoja.getRow(fila)
  total.values = ["TOTAL DEL PERÍODO", "", "", t.km, t.litros, t.rendimiento, null]
  marcarTotal(total, 7)

  formatear(hoja, 4, KM)
  formatear(hoja, 5, LITROS)
  formatear(hoja, 6, REND)
  formatear(hoja, 7, PORCIENTO)
  hoja.views = [{ showGridLines: false, state: "frozen", ySplit: 5 }]
}

/* ──────────────────── PROFESIONAL ──────────────────── */

const hojaResumen = (libro, report) => {
  const hoja = libro.addWorksheet("Resumen", { views: [{ showGridLines: false }] })
  hoja.columns = [{ width: 42 }, { width: 20 }, { width: 46 }]

  titulo(hoja, `${report.title} — resumen`, subtituloDe(report), 3)

  const t = report.model.totals
  const c = report.model.comparacion
  let fila = 5

  fila = encabezado(hoja, fila, ["Indicador", "Valor", "Nota"])

  const filas = [
    ["Combustible del período (L)", t.litros, c?.litros === null || c?.litros === undefined
      ? "" : `${c.litros > 0 ? "+" : ""}${c.litros}% vs. período anterior`],
    ["Recorrido medido (km)", t.km, "solo los días en que el equipo reportó combustible"],
    ["Rendimiento (km/L)", t.rendimiento, "total sobre total, no el promedio de los promedios"],
    ["Consumo (L/100 km)", t.litrosPor100, ""],
    ["Vehículos con medición CAN", t.assets, "de toda la flota, los únicos que miden litros"],
    ["Litros sin recorrido comparable", t.litrosSinRecorrido,
      "vehículos que queman combustible casi sin moverse"],
    ["Cargas detectadas", t.cargas,
      "con el vehículo detenido: velocidad cero y sin avanzar, salvo en la lectura " +
      "que cierra la carga"],
    ["Caídas de nivel con el vehículo detenido", t.caidas,
      "detenido con tolerancia al ruido del GPS (hasta 3 km/h y 50 m); " +
      "casos para mirar, no una acusación"],
    ["Costo estimado", t.costo,
      t.costo === null
        ? "sin precio del litro cargado: el informe muestra solo litros"
        : `a ${report.model.precio?.precioLitro}/L` +
          (report.model.precio?.registradoEn
            ? ` registrado el ${String(report.model.precio.registradoEn).slice(0, 10)}`
            : " de esta solicitud")],
  ]

  filas.forEach(([etiqueta, valor, nota]) => {
    const r = hoja.getRow(fila)
    r.values = [etiqueta, valor, nota]
    r.getCell(1).font = { bold: true }
    r.getCell(3).font = { color: { argb: COLORES.slate }, size: 9 }
    r.getCell(3).alignment = { wrapText: true, vertical: "top" }
    fila += 1
  })

  hoja.getCell(`B${5 + 1}`).numFmt = LITROS
  hoja.getCell(`B${5 + 2}`).numFmt = KM
  hoja.getCell(`B${5 + 3}`).numFmt = REND
  hoja.getCell(`B${5 + 4}`).numFmt = LITROS
  hoja.getCell(`B${5 + 6}`).numFmt = LITROS
  hoja.getCell(`B${5 + 9}`).numFmt = KM

  fila += 2
  hoja.getCell(`A${fila}`).value = "Hallazgos"
  hoja.getCell(`A${fila}`).font = { bold: true, size: 12, color: { argb: COLORES.navy } }
  fila += 1

  report.model.hallazgos.forEach((h) => {
    hoja.getCell(`A${fila}`).value = h.titulo
    hoja.getCell(`A${fila}`).font = { bold: true }
    hoja.mergeCells(`B${fila}:C${fila}`)
    hoja.getCell(`B${fila}`).value = h.detalle
    hoja.getCell(`B${fila}`).alignment = { wrapText: true, vertical: "top" }
    hoja.getRow(fila).height = 30
    fila += 1
  })

  if (report.observations.length) {
    fila += 1
    hoja.getCell(`A${fila}`).value = "Observaciones"
    hoja.getCell(`A${fila}`).font = { bold: true, size: 12, color: { argb: COLORES.navy } }
    fila += 1
    report.observations.forEach((o) => {
      hoja.mergeCells(`A${fila}:C${fila}`)
      hoja.getCell(`A${fila}`).value = o
      hoja.getCell(`A${fila}`).alignment = { wrapText: true, vertical: "top" }
      hoja.getRow(fila).height = 28
      fila += 1
    })
  }
}

const hojaVehiculos = (libro, report) => {
  const hoja = libro.addWorksheet("Por vehículo", { views: [{ showGridLines: false }] })
  hoja.columns = [
    { width: 30 }, { width: 14 }, { width: 10 }, { width: 14 },
    { width: 16 }, { width: 12 }, { width: 12 }, { width: 12 },
    { width: 14 },
  ]

  titulo(hoja, "Consumo por vehículo", subtituloDe(report), 9)

  let fila = 5
  fila = encabezado(hoja, fila, [
    "Vehículo", "Tipo", "Días", "Consumo (L)", "Recorrido (km)",
    "km/L", "L/100 km", "Estanque", "Capacidad (L)",
  ])

  report.model.assets.forEach((v) => {
    const r = hoja.getRow(fila)
    r.values = [
      v.vehiculo, v.assetType || "", v.dias.length,
      v.litros, v.kmComb,
      v.sinRecorrido ? null : v.rendimiento,
      v.sinRecorrido ? null : v.litrosPor100,
      v.nivelFin,
      v.capacidadEstanqueL,
    ]
    if (v.sinRecorrido) {
      r.getCell(6).value = "sin recorrido"
      r.getCell(6).font = { color: { argb: COLORES.slate }, italic: true }
    }
    fila += 1
  })

  const t = report.model.totals
  const total = hoja.getRow(fila)
  total.values = [
    "TOTAL", "", report.model.dia.length, t.litros, t.km,
    t.rendimiento, t.litrosPor100, null, null,
  ]
  marcarTotal(total, 9)

  formatear(hoja, 4, LITROS)
  formatear(hoja, 5, KM)
  formatear(hoja, 6, REND)
  formatear(hoja, 7, LITROS)
  formatear(hoja, 8, PORCIENTO)
  hoja.views = [{ showGridLines: false, state: "frozen", ySplit: 5 }]
}

const hojaDetalle = (libro, report) => {
  const hoja = libro.addWorksheet("Detalle diario", { views: [{ showGridLines: false }] })
  hoja.columns = [
    { width: 30 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 },
    { width: 12 }, { width: 12 }, { width: 12 }, { width: 12 },
  ]

  titulo(hoja, "Consumo día por día", subtituloDe(report), 9)

  let fila = 5
  fila = encabezado(hoja, fila, [
    "Vehículo", "Fecha", "Última lectura", "Kilometraje", "Consumo (L)",
    "km/L", "Estanque", "Lecturas del contador", "Paquetes",
  ])

  report.model.assets.forEach((v) => {
    v.dias.forEach((d) => {
      hoja.getRow(fila).values = [
        v.vehiculo, d.fecha, d.tsFin ? new Date(d.tsFin) : null,
        d.km, d.litros, d.rendimiento, d.nivelFin, d.lecturas, d.paquetes,
      ]
      hoja.getCell(`C${fila}`).numFmt = "hh:mm"
      fila += 1
    })
  })

  formatear(hoja, 4, KM)
  formatear(hoja, 5, LITROS)
  formatear(hoja, 6, REND)
  formatear(hoja, 7, PORCIENTO)
  hoja.views = [{ showGridLines: false, state: "frozen", ySplit: 5 }]
  hoja.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5, column: 9 } }
}

const hojaEventos = (libro, report) => {
  const hoja = libro.addWorksheet("Cargas y caídas", { views: [{ showGridLines: false }] })
  hoja.columns = [
    { width: 12 }, { width: 30 }, { width: 20 }, { width: 20 }, { width: 12 },
    { width: 12 }, { width: 12 }, { width: 14 }, { width: 12 }, { width: 14 },
  ]

  titulo(
    hoja, "Cargas de combustible y caídas de nivel",
    `${subtituloDe(report)} · las dos con el vehículo detenido ` +
      "(la carga en cero, la caída con hasta 3 km/h y 50 m de tolerancia) · " +
      "umbrales: carga desde " +
      `${report.model.umbrales?.cargaMinPts ?? "-"} puntos en ` +
      `${report.model.umbrales?.cargaVentanaMin ?? "-"} min; caída desde ` +
      `${report.model.umbrales?.caidaMinPts ?? "-"} puntos a no más de ` +
      `${report.model.umbrales?.caidaPtsMin ?? "-"} puntos por minuto`,
    10,
  )

  let fila = 5
  fila = encabezado(hoja, fila, [
    "Tipo", "Vehículo", "Desde", "Hasta", "Nivel inicial", "Nivel final",
    "Cambio (puntos)", "Cambio (L)", "Duración (min)", "Lecturas",
  ])

  const eventos = report.model.assets
    .flatMap((v) => v.eventos.map((e) => ({ ...e, vehiculo: v.vehiculo })))
    .sort((uno, otro) => (uno.desde < otro.desde ? -1 : 1))

  eventos.forEach((e) => {
    const r = hoja.getRow(fila)
    r.values = [
      e.tipo === "carga" ? "Carga" : "Caída",
      e.vehiculo,
      new Date(e.desde), new Date(e.hasta),
      e.nivelIni, e.nivelFin, e.puntos, e.litros, e.minutos, e.lecturas,
    ]
    r.getCell(3).numFmt = "dd-mm-yyyy hh:mm"
    r.getCell(4).numFmt = "dd-mm-yyyy hh:mm"
    if (e.tipo === "caida") {
      r.getCell(1).font = { bold: true, color: { argb: COLORES.rojo } }
    }
    fila += 1
  })

  if (!eventos.length) {
    hoja.getCell(`A${fila}`).value =
      "No se detectaron cargas ni caídas de nivel en el período."
    hoja.getCell(`A${fila}`).font = { color: { argb: COLORES.slate }, italic: true }
    fila += 1
  }

  /* Los que no tienen nivel utilizable, con el motivo medido. */
  const sinNivel = report.model.atencion.sinNivel
  if (sinNivel.length) {
    fila += 2
    hoja.getCell(`A${fila}`).value = "Vehículos sin nivel de estanque utilizable"
    hoja.getCell(`A${fila}`).font = { bold: true, size: 12, color: { argb: COLORES.navy } }
    fila += 1
    fila = encabezado(hoja, fila, ["Vehículo", "Motivo"])
    sinNivel.forEach((v) => {
      hoja.getRow(fila).values = [v.vehiculo, v.motivoSinNivel]
      fila += 1
    })
  }

  formatear(hoja, 5, PORCIENTO)
  formatear(hoja, 6, PORCIENTO)
  formatear(hoja, 8, LITROS)
  hoja.views = [{ showGridLines: false, state: "frozen", ySplit: 5 }]
}

export const buildFuelWorkbook = async (report) => {
  const ExcelJS = (await import("exceljs")).default || (await import("exceljs"))
  const libro = new ExcelJS.Workbook()

  libro.creator = "Sinergy Group"
  /*
   * `created` Y `modified`: ExcelJS escribe las dos y `modified` toma
   * `now()` si no se fija, asi que el MISMO informe generado dos veces
   * daba archivos distintos. Eso rompe la unica forma de comparar un
   * artefacto programado con uno manual.
   */
  libro.created = libro.modified = report.issuedAt || new Date()

  if (report.version === "basico") {
    hojaBasico(libro, report)
  } else {
    hojaResumen(libro, report)
    hojaVehiculos(libro, report)
    hojaDetalle(libro, report)
    hojaEventos(libro, report)
  }

  return libro
}

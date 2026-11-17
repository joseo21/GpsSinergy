/**
 * El Excel del informe de temperatura de carga.
 *
 * El basico lleva el REGISTRO completo --una fila por intervalo,
 * vehiculo y sonda-- y ademas la hoja por dia, que es el resumen del
 * mismo dato. El profesional lleva resumen, una hoja por sonda con sus
 * tiempos, el detalle diario y las excursiones -- esta ultima COMPLETA,
 * porque en el PDF entran las primeras veinticinco.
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

const GRADOS = "#,##0.0"
const HORAS = "#,##0.0"
const PORCIENTO = "0.0\\%"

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
  `${report.periodLabel} · ${report.model.totals.sondas} ` +
  `${report.model.totals.sondas === 1 ? "sonda" : "sondas"} en ` +
  `${report.model.totals.vehiculos} ` +
  `${report.model.totals.vehiculos === 1 ? "vehículo" : "vehículos"} · ` +
  `emitido ${report.issuedAtLabel}`

/*
 * "2026-10-02" -> "02-10-2026". En ESTE informe toda fecha va en
 * dd-mm-aaaa, tambien en el Excel: el PDF y la planilla del mismo
 * informe no pueden escribir la fecha de dos maneras. La fecha de la
 * base YA es un dia de Chile, asi que no se pasa por `new Date()`.
 */
const fechaDeDia = (valor) => {
  const [a, m, d] = String(valor || "").slice(0, 10).split("-")

  return a && m && d ? `${d}-${m}-${a}` : String(valor || "")
}

const rangoTexto = (s) =>
  s.conRango ? `${s.minC} a ${s.maxC}` : "sin rango definido"

const hojaBasico = (libro, report) => {
  const hoja = libro.addWorksheet("Por día", { views: [{ showGridLines: false }] })
  hoja.columns = [
    { width: 30 }, { width: 22 }, { width: 14 }, { width: 12 },
    { width: 12 }, { width: 12 }, { width: 16 },
  ]

  titulo(hoja, report.title, subtituloDe(report), 7)

  let fila = 5
  fila = encabezado(hoja, fila, [
    "Vehículo", "Sonda", "Fecha", "Mínima", "Máxima", "Promedio", "Última lectura",
  ])

  report.model.assets.forEach((v) => {
    v.sondas.forEach((s) => {
      s.dias.forEach((d) => {
        hoja.getRow(fila).values = [
          v.vehiculo, s.etiqueta, fechaDeDia(d.fecha), d.min, d.max,
          Math.round(d.prom * 10) / 10,
          d.ultima || "",
        ]
        fila += 1
      })
    })
  })

  formatear(hoja, 4, GRADOS)
  formatear(hoja, 5, GRADOS)
  formatear(hoja, 6, GRADOS)
  hoja.views = [{ showGridLines: false, state: "frozen", ySplit: 5 }]
  hoja.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5, column: 7 } }
}

/* Que dice de un intervalo: sin dato, sin con que medirlo, o si se fue. */
const estadoDeCelda = (celda, sonda) => {
  if (!celda) return "sin datos"
  if (!sonda.conRango) return "sin rango definido"

  return celda.fuera ? "fuera de rango" : "dentro de rango"
}

/**
 * EL REGISTRO, COMPLETO: una fila por intervalo, vehiculo y sonda.
 *
 * En el PDF el registro va pivoteado --una columna por sonda-- porque
 * asi se LEE. Aca va en formato largo, una fila por sonda, porque asi se
 * FILTRA y se suma: una hoja con columnas distintas segun el vehiculo no
 * se puede ordenar ni poner en una tabla dinamica.
 *
 * Y va completo, sin tope: el PDF es la presentacion y esta hoja es el
 * registro. Un informe de trazabilidad que recorta el registro no sirve
 * para lo que se pide.
 */
const hojaRegistro = (libro, report) => {
  const hoja = libro.addWorksheet("Registro", { views: [{ showGridLines: false }] })
  hoja.columns = [
    { width: 30 }, { width: 20 }, { width: 22 }, { width: 12 },
    { width: 12 }, { width: 22 }, { width: 14 },
  ]

  titulo(hoja, `${report.tipoLabel}`,
         `${subtituloDe(report)} · intervalo de ${report.intervaloLabel}`, 7)

  let fila = 5
  fila = encabezado(hoja, fila, [
    "Vehículo", "Fecha / Hora", "Sonda", "Mínima", "Máxima", "Estado", "Puerta",
  ])

  report.model.assets.forEach((v) => {
    v.registro.filas.forEach((f) => {
      if (f.tipo === "vacio") {
        hoja.getRow(fila).values = [
          v.vehiculo, f.marca, "", null, null,
          f.intervalos === 1
            ? "sin datos"
            : `sin datos (${f.intervalos} intervalos, hasta ${f.ultima})`,
          "",
        ]
        hoja.getRow(fila).font = { italic: true, color: { argb: COLORES.slate } }
        fila += 1
        return
      }

      f.celdas.forEach((c, i) => {
        const sonda = v.sondas[i]
        hoja.getRow(fila).values = [
          v.vehiculo, f.marca, sonda.etiqueta,
          c ? c.min : null, c ? c.max : null,
          estadoDeCelda(c, sonda),
          v.puerta?.viva ? (f.puerta ? "se abrió" : "no") : "sin señal",
        ]
        if (c && c.fuera) {
          hoja.getRow(fila).font = { bold: true, color: { argb: COLORES.rojo } }
        }
        fila += 1
      })
    })
  })

  formatear(hoja, 4, GRADOS)
  formatear(hoja, 5, GRADOS)
  hoja.views = [{ showGridLines: false, state: "frozen", ySplit: 5 }]
  hoja.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5, column: 7 } }
}

const hojaResumen = (libro, report) => {
  const hoja = libro.addWorksheet("Resumen", { views: [{ showGridLines: false }] })
  hoja.columns = [{ width: 42 }, { width: 18 }, { width: 60 }]

  titulo(hoja, "Temperatura de carga — resumen", subtituloDe(report), 3)

  const t = report.model.totals
  let fila = 5
  fila = encabezado(hoja, fila, ["Indicador", "Valor", "Nota"])

  const filas = [
    ["Vehículos con sonda", t.vehiculos, "de toda la flota, los únicos que miden carga"],
    ["Sondas medidas", t.sondas,
      t.sinRango ? `${t.sinRango} sin rango definido` : "todas con rango"],
    ["Horas medidas", Math.round(t.horasConDato * 10) / 10,
      "tiempo con dato; el resto no cuenta ni dentro ni fuera"],
    ["Horas sin datos", Math.round(t.horasSinDato * 10) / 10,
      "el equipo no reportó: no es tiempo en rango"],
    ["Tiempo dentro de rango", t.pctDentro === null ? null : Math.round(t.pctDentro * 10) / 10,
      "sobre el tiempo medido"],
    ["Excursiones", t.excursiones,
      `desde ${report.model.umbrales?.pisoMinutos ?? 15} min fuera de rango`],
    ["Excursiones con la puerta abierta", t.conPuerta,
      "solo en los vehículos con señal de puerta"],
    ["La peor", t.peor ? t.peor.pico : null,
      t.peor ? `${t.peor.fila.vehiculo}, ${t.peor.fila.etiqueta}` : "ninguna"],
  ]

  filas.forEach(([etiqueta, valor, nota]) => {
    const r = hoja.getRow(fila)
    r.values = [etiqueta, valor, nota]
    r.getCell(1).font = { bold: true }
    r.getCell(3).font = { color: { argb: COLORES.slate }, size: 9 }
    r.getCell(3).alignment = { wrapText: true, vertical: "top" }
    fila += 1
  })

  hoja.getCell("B9").numFmt = PORCIENTO
  hoja.getCell("B12").numFmt = GRADOS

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

const hojaSondas = (libro, report) => {
  const hoja = libro.addWorksheet("Por sonda", { views: [{ showGridLines: false }] })
  hoja.columns = [
    { width: 30 }, { width: 22 }, { width: 20 }, { width: 14 }, { width: 14 },
    { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 },
  ]

  titulo(hoja, "Tiempo dentro y fuera de rango", subtituloDe(report), 9)

  let fila = 5
  fila = encabezado(hoja, fila, [
    "Vehículo", "Sonda", "Rango (°C)", "Horas medidas", "Horas sin datos",
    "Dentro (%)", "Excursiones", "Mínima", "Máxima",
  ])

  report.model.sondas.forEach((s) => {
    const r = hoja.getRow(fila)
    r.values = [
      s.vehiculo, s.etiqueta, rangoTexto(s),
      Math.round(s.horasConDato * 10) / 10,
      Math.round(s.horasSinDato * 10) / 10,
      s.conRango ? Math.round(s.pctDentro * 10) / 10 : null,
      s.conRango ? s.excursiones.length : null,
      s.min, s.max,
    ]
    if (s.conRango && s.pctDentro < 95) {
      r.getCell(6).font = { bold: true, color: { argb: COLORES.rojo } }
    }
    fila += 1
  })

  formatear(hoja, 4, HORAS)
  formatear(hoja, 5, HORAS)
  formatear(hoja, 6, PORCIENTO)
  formatear(hoja, 8, GRADOS)
  formatear(hoja, 9, GRADOS)
  hoja.views = [{ showGridLines: false, state: "frozen", ySplit: 5 }]
}

const hojaDetalle = (libro, report) => {
  const hoja = libro.addWorksheet("Detalle diario", { views: [{ showGridLines: false }] })
  hoja.columns = [
    { width: 30 }, { width: 22 }, { width: 14 }, { width: 12 }, { width: 12 },
    { width: 12 }, { width: 16 }, { width: 14 }, { width: 12 },
  ]

  titulo(hoja, "Temperatura día por día", subtituloDe(report), 9)

  let fila = 5
  fila = encabezado(hoja, fila, [
    "Vehículo", "Sonda", "Fecha", "Mínima", "Máxima", "Promedio",
    "Última lectura", "Cobertura (%)", "Lecturas",
  ])

  report.model.sondas.forEach((s) => {
    s.dias.forEach((d) => {
      hoja.getRow(fila).values = [
        s.vehiculo, s.etiqueta, fechaDeDia(d.fecha), d.min, d.max,
        Math.round(d.prom * 10) / 10,
        d.ultima || "",
        Math.round(d.cobertura * 1000) / 10,
        d.lecturas,
      ]
      fila += 1
    })
  })

  formatear(hoja, 4, GRADOS)
  formatear(hoja, 5, GRADOS)
  formatear(hoja, 6, GRADOS)
  formatear(hoja, 8, PORCIENTO)
  hoja.views = [{ showGridLines: false, state: "frozen", ySplit: 5 }]
  hoja.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5, column: 9 } }
}

const hojaExcursiones = (libro, report) => {
  const hoja = libro.addWorksheet("Excursiones", { views: [{ showGridLines: false }] })
  hoja.columns = [
    { width: 30 }, { width: 22 }, { width: 20 }, { width: 20 }, { width: 14 },
    { width: 12 }, { width: 10 }, { width: 20 }, { width: 14 }, { width: 12 },
  ]

  titulo(
    hoja, "Excursiones fuera de rango",
    `${subtituloDe(report)} · desde ` +
      `${report.model.umbrales?.pisoMinutos ?? 15} min fuera, con ` +
      `${report.model.umbrales?.margenVueltaC ?? 0.5} °C de margen de vuelta`,
    10,
  )

  let fila = 5
  fila = encabezado(hoja, fila, [
    "Vehículo", "Sonda", "Desde", "Hasta", "Duración (min)", "Alcanzó (°C)",
    "Sentido", "Rango (°C)", "Puerta abierta", "Lecturas",
  ])

  const todas = report.model.sondas
    .flatMap((s) => s.excursiones.map((e) => ({ ...e, fila: s })))
    .sort((uno, otro) => (uno.desde < otro.desde ? -1 : 1))

  todas.forEach((e) => {
    const r = hoja.getRow(fila)
    r.values = [
      e.fila.vehiculo, e.fila.etiqueta,
      new Date(e.desde), new Date(e.hasta),
      Math.round(e.minutos), e.pico,
      e.sentido === "alta" ? "alta" : "baja",
      rangoTexto(e.fila),
      e.puertaAbierta ? "sí" : (e.fila.puertaViva ? "no" : "sin señal"),
      e.lecturas,
    ]
    r.getCell(3).numFmt = "dd-mm-yyyy hh:mm"
    r.getCell(4).numFmt = "dd-mm-yyyy hh:mm"
    r.getCell(1).font = { bold: true, color: { argb: COLORES.rojo } }
    fila += 1
  })

  if (!todas.length) {
    hoja.getCell(`A${fila}`).value =
      "No se detectaron excursiones fuera de rango en el período."
    hoja.getCell(`A${fila}`).font = { color: { argb: COLORES.slate }, italic: true }
    fila += 1
  }

  formatear(hoja, 6, GRADOS)
  hoja.views = [{ showGridLines: false, state: "frozen", ySplit: 5 }]
}

export const buildTemperatureWorkbook = async (report) => {
  const ExcelJS = (await import("exceljs")).default || (await import("exceljs"))
  const libro = new ExcelJS.Workbook()

  libro.creator = "Sinergy Group"
  /*
   * `created` Y `modified`: ExcelJS escribe las dos y `modified` toma
   * `now()` si no se fija, asi que el MISMO informe generado dos veces
   * daba archivos distintos.
   */
  libro.created = libro.modified = report.issuedAt || new Date()

  if (report.version === "basico") {
    hojaRegistro(libro, report)
    hojaBasico(libro, report)
  } else {
    hojaResumen(libro, report)
    hojaSondas(libro, report)
    hojaDetalle(libro, report)
    hojaExcursiones(libro, report)
  }

  return libro
}

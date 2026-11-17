/**
 * El Excel del REGISTRO DE TEMPERATURA.
 *
 * Una hoja de resumen y DESPUES UNA HOJA POR VEHICULO, cada una con sus
 * propias columnas de sonda. Pivotear todos los vehiculos en una sola
 * hoja no se puede: cada uno tiene las sondas que tiene, y una hoja con
 * columnas que cambian de significado segun la fila no se filtra ni se
 * suma.
 *
 * Esta hoja lleva el registro COMPLETO, tambien cuando el PDF no lo
 * lleva: ese es justamente el trato por arriba de las 2.000 filas.
 *
 * Nada de `new Date()` adentro: el libro escribe la fecha de emision en
 * sus metadatos, y con la hora del momento el mismo informe generado
 * dos veces daria archivos distintos.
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

/*
 * El nombre de una hoja de Excel no admite : \ / ? * [ ] y se corta en
 * 31 caracteres. Y no puede repetirse: dos vehiculos cuyos nombres
 * empiecen igual chocarian al truncarlos.
 */
const nombreDeHoja = (vehiculo, usados) => {
  const limpio = String(vehiculo || "Vehículo").replace(/[:\\/?*[\]]/g, " ").trim()
  let base = limpio.slice(0, 31) || "Vehículo"
  let n = 2
  while (usados.has(base)) {
    const sufijo = ` (${n})`
    base = `${limpio.slice(0, 31 - sufijo.length)}${sufijo}`
    n += 1
  }
  usados.add(base)

  return base
}

const subtituloDe = (report) =>
  `${report.periodLabel} · ${report.model.totals.vehiculos} ` +
  `${report.model.totals.vehiculos === 1 ? "vehículo" : "vehículos"} · ` +
  `${report.model.totals.filas.toLocaleString("es-CL")} lecturas · ` +
  `emitido ${report.issuedAtLabel}`

const hojaResumen = (libro, report) => {
  const hoja = libro.addWorksheet("Resumen", { views: [{ showGridLines: false }] })
  hoja.columns = [{ width: 34 }, { width: 26 }, { width: 14 }, { width: 14 },
                  { width: 22 }]

  titulo(hoja, report.tipoLabel, subtituloDe(report), 5)

  let fila = 5
  const dato = (etiqueta, valor) => {
    hoja.getRow(fila).values = [etiqueta, valor]
    hoja.getCell(`A${fila}`).font = { bold: true, color: { argb: COLORES.slate } }
    fila += 1
  }
  dato("Tipo de informe", report.tipoLabel)
  dato("Fecha desde", report.desdeLabel)
  dato("Fecha hasta", report.hastaLabel)
  dato("Generado", `${report.generadoLabel} (hora de Chile)`)
  dato("Lecturas", report.model.totals.filas)
  fila += 1

  fila = encabezado(hoja, fila, [
    "Vehículo", "Sonda", "Rango", "Lecturas", "Celdas sin dato",
  ])
  report.model.assets.forEach((v) => {
    v.sondas.forEach((s) => {
      hoja.getRow(fila).values = [
        v.vehiculo, s.etiqueta,
        s.minC === null || s.minC === undefined
          ? "sin rango definido"
          : `${s.minC} a ${s.maxC} °C`,
        s.lecturas,
        v.registro.sinDato,
      ]
      fila += 1
    })
  })

  fila += 1
  report.observations.forEach((o) => {
    hoja.getCell(`A${fila}`).value = o
    hoja.getCell(`A${fila}`).font = { italic: true, color: { argb: COLORES.slate } }
    fila += 1
  })
}

const hojaDeVehiculo = (libro, report, asset, usados) => {
  const hoja = libro.addWorksheet(nombreDeHoja(asset.vehiculo, usados),
                                  { views: [{ showGridLines: false }] })
  const sondas = asset.sondas
  hoja.columns = [{ width: 30 }, { width: 22 },
                  ...sondas.map(() => ({ width: 16 }))]

  titulo(hoja, asset.vehiculo, subtituloDe(report), 2 + sondas.length)

  let fila = 5
  fila = encabezado(hoja, fila, [
    "Vehículo", "Fecha / Hora", ...sondas.map((s) => `${s.etiqueta} (°C)`),
  ])
  const primera = fila

  asset.registro.filas.forEach((f) => {
    const r = hoja.getRow(fila)
    r.values = [
      asset.vehiculo, f.marca,
      ...f.celdas.map((c) => (c ? c.grados : "sin dato")),
    ]
    f.celdas.forEach((c, i) => {
      if (!c) return
      if (c.fuera) {
        r.getCell(3 + i).font = { bold: true, color: { argb: COLORES.rojo } }
      } else if (c.arrastrada) {
        // El valor arrastrado en gris, igual que en el PDF: es el dato,
        // pero no llego del equipo en ese instante.
        r.getCell(3 + i).font = { color: { argb: COLORES.slate } }
      }
    })
    fila += 1
  })

  sondas.forEach((_, i) => {
    hoja.getColumn(3 + i).numFmt = GRADOS
  })
  hoja.views = [{ showGridLines: false, state: "frozen", ySplit: primera - 1 }]
  hoja.autoFilter = {
    from: { row: primera - 1, column: 1 },
    to: { row: primera - 1, column: 2 + sondas.length },
  }
}

export const buildTemperatureLogWorkbook = async (report) => {
  const ExcelJS = (await import("exceljs")).default || (await import("exceljs"))
  const libro = new ExcelJS.Workbook()

  libro.creator = "Sinergy Group"
  libro.created = libro.modified = report.issuedAt || new Date()

  hojaResumen(libro, report)
  const usados = new Set()
  report.model.assets.forEach((v) => hojaDeVehiculo(libro, report, v, usados))

  return libro
}

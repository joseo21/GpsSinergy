/**
 * Viajes y detenciones en Excel: una fila por tramo, sin agrupar y
 * filtrable, el resumen por vehículo y día y el resumen por vehículo.
 *
 * EL DETALLE VA SIEMPRE QUE ENTRE, sea cual sea la presentación del PDF
 * (decisiones del 30-10-2026): el Resumen y «Por vehículo» no traen los
 * tramos si pasan del tope --son los que no lo tienen--, y entonces la hoja
 * «Tramos» lo dice en vez de quedar vacía.
 *
 * Los números van como NÚMEROS (segundos, kilómetros): el Excel es para
 * seguir trabajando, y «2 h 15 min» en una celda no se puede sumar.
 */

const COLORES = {
  navy: "FF102372", orange: "FFFF6600", white: "FFFFFFFF", slate: "FF64748B",
  detencion: "FFFFF7ED", deducida: "FFF1F5F9",
}

const titulo = (hoja, texto, subtitulo, columnas) => {
  const ultima = hoja.getColumn(Math.max(1, columnas)).letter
  hoja.mergeCells(`A1:${ultima}2`)
  const c = hoja.getCell("A1")
  c.value = texto
  c.font = { color: { argb: COLORES.navy }, bold: true, size: 18 }
  c.alignment = { vertical: "middle", horizontal: "left", indent: 1 }
  c.border = { left: { style: "thick", color: { argb: COLORES.orange } } }
  hoja.getRow(1).height = 26
  hoja.mergeCells(`A3:${ultima}3`)
  const s = hoja.getCell("A3")
  s.value = subtitulo
  s.font = { color: { argb: COLORES.slate }, size: 10 }
  s.alignment = { vertical: "middle", horizontal: "left", indent: 1 }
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

const fechaHora = (local) => (local ? String(local).slice(0, 16).replace("T", " ") : "")

const hojaTramos = (libro, report) => {
  const m = report.model
  const hoja = libro.addWorksheet("Tramos", {
    views: [{ state: "frozen", ySplit: 5, showGridLines: false }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })
  const columnas = [
    ["Vehículo", 26], ["Tipo", 11], ["Inicio", 17], ["Fin", 17], ["Duración (s)", 12],
    ["Km", 10], ["Vel. máx. (km/h)", 11], ["Motor encendido (s)", 12], ["Sin reportar (s)", 12],
    ["Equipo sin reportar", 12], ["Maniobras", 10], ["Lugar u origen", 40], ["Destino", 40],
    ["Desde antes", 10], ["Sigue", 9], ["De dónde sale", 12],
  ]
  hoja.columns = columnas.map(([, w]) => ({ width: w }))
  titulo(hoja, "Viajes y detenciones",
         `${report.periodLabel}${report.clientLabel ? ` · ${report.clientLabel}` : ""} · ` +
         `${m.totals.vehiculos} vehículos`, columnas.length)
  if (!m.tramosIncluidos) {
    const c = hoja.getCell("A5")
    c.value = `Son ${Number(m.tramosTotal).toLocaleString("es-CL")} tramos, más de los ` +
      `${Number(m.topeTramos || 0).toLocaleString("es-CL")} que entran en un informe. Las hojas «Por día» ` +
      "y «Vehículos» tienen todo el período; cada tramo, pidiendo el Detalle de menos vehículos o " +
      "de un período más corto."
    c.alignment = { wrapText: true, vertical: "top" }
    hoja.mergeCells(`A5:${hoja.getColumn(columnas.length).letter}7`)
    return hoja
  }
  let fila = encabezado(hoja, 5, columnas.map(([t]) => t))
  for (const f of m.filas) {
    const r = hoja.getRow(fila)
    const det = f.tipo === "detencion"
    r.values = [
      f.vehiculo, det ? "detención" : "viaje", fechaHora(f.inicioLocal), fechaHora(f.finLocal),
      f.duracionS, det ? null : f.km, det ? null : f.velMax ?? null,
      det ? f.motorS : null, det ? f.sinReportarS : null, det ? (f.deducida ? "sí" : "") : "",
      det ? f.maniobras : null, det ? f.lugar : f.origen, det ? "" : f.destino,
      f.viene ? "sí" : "", f.enCurso ? "en curso" : f.sigue ? "sí" : "",
      f.fuente === "calculado" ? "calculado" : "nocturno",
    ]
    const fondo = f.deducida ? COLORES.deducida : det ? COLORES.detencion : null
    if (fondo) {
      r.eachCell({ includeEmpty: true }, (c) => {
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fondo } }
      })
    }
    fila += 1
  }
  hoja.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5, column: columnas.length } }
  return hoja
}

const hojaPorDia = (libro, report) => {
  const m = report.model
  const hoja = libro.addWorksheet("Por día", {
    views: [{ state: "frozen", ySplit: 5, showGridLines: false }],
  })
  const columnas = [
    ["Vehículo", 26], ["Día", 12], ["Viajes", 9], ["Km", 10], ["En marcha (s)", 14],
    ["Detenido (s)", 14], ["Detenciones", 12], ["Motor encendido detenido (s)", 16],
    ["Equipo sin reportar", 12], ["De dónde sale", 12],
  ]
  hoja.columns = columnas.map(([, w]) => ({ width: w }))
  titulo(hoja, "Por vehículo y día",
         "un viaje o una detención que cruza la medianoche se cuenta en el día en que empezó; " +
         "los km, el tiempo y el motor, en el día en que ocurrieron",
         columnas.length)
  let fila = encabezado(hoja, 5, columnas.map(([t]) => t))
  for (const x of m.porVehiculo) {
    for (const d of x.dias) {
      hoja.getRow(fila).values = [
        x.vehiculo, d.fecha, d.viajes, Math.round(d.km * 10) / 10, d.segundosEnMarcha,
        d.segundosDetenido, d.detenciones, d.motorS, d.deducidas,
        d.sinReportes ? "sin reportes del equipo" : d.calculado ? "calculado" : "nocturno",
      ]
      fila += 1
    }
  }
  hoja.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5, column: columnas.length } }
  return hoja
}

const hojaVehiculos = (libro, report) => {
  const m = report.model
  const hoja = libro.addWorksheet("Vehículos", { views: [{ showGridLines: false }] })
  hoja.columns = [{ width: 26 }, { width: 9 }, { width: 11 }, { width: 14 }, { width: 14 },
                  { width: 12 }, { width: 16 }, { width: 12 }, { width: 14 }, { width: 12 }]
  titulo(hoja, "Por vehículo", "en segundos y kilómetros", 10)
  let fila = encabezado(hoja, 5, ["Vehículo", "Viajes", "Km", "En marcha (s)", "Detenido (s)",
                                  "Detenciones", "Detenido con motor (s)", "Vel. máx. (km/h)",
                                  "Equipo sin reportar", "Sin reportar (s)"])
  for (const x of m.ranking) {
    hoja.getRow(fila).values = [x.vehiculo, x.viajes, Math.round(x.km * 10) / 10, x.segundosEnMarcha,
                                x.segundosDetenido, x.detenciones, x.motorS, x.velMax,
                                x.deducidas, x.sinReportarS]
    fila += 1
  }
  return hoja
}

const hojaLugares = (libro, report) => {
  const m = report.model
  if (!m.dondeSeDetienen.length) return null
  const hoja = libro.addWorksheet("Lugares", { views: [{ showGridLines: false }] })
  hoja.columns = [{ width: 60 }, { width: 12 }, { width: 10 }, { width: 16 }, { width: 16 }]
  titulo(hoja, "Dónde se detienen",
         m.totalLugares > m.dondeSeDetienen.length
           ? `los ${m.dondeSeDetienen.length.toLocaleString("es-CL")} lugares con más tiempo de ` +
             `${m.totalLugares.toLocaleString("es-CL")}, en segundos`
           : "por lugar (~110 m), en segundos", 5)
  let fila = encabezado(hoja, 5, ["Lugar", "Detenciones", "Vehículos", "Tiempo detenido (s)", "Con motor (s)"])
  for (const x of m.dondeSeDetienen) {
    hoja.getRow(fila).values = [x.lugar, x.detenciones, x.vehiculos, x.segundos, x.motorS]
    fila += 1
  }
  return hoja
}

const hojaHallazgos = (libro, report) => {
  if (!report.observations?.length) return null
  const hoja = libro.addWorksheet("Hallazgos", { views: [{ showGridLines: false }] })
  hoja.columns = [{ width: 110 }]
  titulo(hoja, "Hallazgos", "generados sobre los datos de este informe", 1)
  let fila = 5
  for (const o of report.observations) {
    const c = hoja.getCell(`A${fila}`)
    c.value = o
    c.alignment = { wrapText: true, vertical: "top" }
    hoja.getRow(fila).height = 30
    fila += 1
  }
  return hoja
}

export const buildTripsStopsWorkbook = async (report) => {
  const ExcelJS = (await import("exceljs")).default || (await import("exceljs"))
  const libro = new ExcelJS.Workbook()
  libro.creator = "Sinergy Group"
  // Los dos fijos: con `now()` el mismo informe daria dos archivos distintos.
  libro.created = libro.modified = report.issuedAt || new Date()

  hojaTramos(libro, report)
  hojaPorDia(libro, report)
  hojaVehiculos(libro, report)
  if (report.version !== "basico") {
    hojaLugares(libro, report)
    hojaHallazgos(libro, report)
  }
  return libro
}

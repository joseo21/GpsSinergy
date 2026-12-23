/**
 * Excesos de velocidad en Excel.
 *
 * Los numeros van como NUMEROS: el Excel es para seguir trabajando, y un
 * "+53 km/h" en una celda no se puede ordenar ni promediar.
 */

const COLORES = {
  navy: "FF102372", orange: "FFFF6600", white: "FFFFFFFF",
  light: "FFF8FAFC", slate: "FF64748B",
  grave: "FFB32E2E", moderado: "FFD67A17", leve: "FF64748B",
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

const ETIQUETA = { grave: "Grave", moderado: "Moderado", leve: "Leve" }
const texto = (v, pd = "—") => String(v ?? "").trim() || pd

const lineaDeParametros = (p = {}) => {
  const limite = p.limite
    ? `límite ${p.limite} km/h para todos`
    : "límites configurados por tipo"
  const dur = p.duracion === 0
    ? "sin duración mínima"
    : p.duracion >= 60 ? `mínimo ${p.duracion / 60} min` : `mínimo ${p.duracion} s`
  return `${limite} · ${dur} · termina al bajar 5 km/h del límite`
}

const hojaDetalle = (libro, report, nombre = "Excesos") => {
  const m = report.model
  const hoja = libro.addWorksheet(nombre, {
    views: [{ state: "frozen", ySplit: 5, showGridLines: false }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })

  hoja.columns = [
    { width: 12 }, { width: 12 }, { width: 9 }, { width: 26 },
    { width: 40 }, { width: 40 }, { width: 11 }, { width: 9 }, { width: 10 },
    { width: 10 }, { width: 9 },
  ]

  titulo(
    hoja,
    "Excesos de velocidad",
    `${report.periodLabel}${report.clientLabel ? ` · ${report.clientLabel}` : ""} · ` +
      `${lineaDeParametros(m.parametros)}`,
    11,
  )

  let fila = encabezado(hoja, 5, [
    "Gravedad", "Fecha", "Hora", "Vehículo",
    "Dónde empezó", "Dónde alcanzó la máxima",
    "Duración del exceso (s)", "Límite (km/h)", "Máxima alcanzada (km/h)", "Exceso (km/h)", "Km",
  ])

  for (const e of m.detail) {
    const r = hoja.getRow(fila)
    r.values = [
      ETIQUETA[e.gravedad], e.fecha,
      e.horaInicio,
      e.vehiculo,
      texto(e.direccionInicio, "Sin dirección"),
      texto(e.direccionMaxima, "Sin dirección"),
      e.duracionS, e.limite, e.velMax, e.excesoMax, e.km,
    ]
    // El color acompaña a la palabra, que siempre esta escrita.
    r.getCell(1).font = { color: { argb: COLORES[e.gravedad] }, bold: e.gravedad === "grave" }
    fila += 1
  }

  hoja.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5, column: 11 } }
  return hoja
}

const hojaVehiculos = (libro, report) => {
  const m = report.model
  const hoja = libro.addWorksheet("Por vehículo", {
    views: [{ state: "frozen", ySplit: 5, showGridLines: false }],
  })
  hoja.columns = [
    { width: 28 }, { width: 9 }, { width: 10 }, { width: 12 },
    { width: 9 }, { width: 9 }, { width: 14 }, { width: 10 }, { width: 12 },
  ]
  titulo(hoja, "Excesos por vehículo", "ordenado por gravedad", 9)

  let fila = encabezado(hoja, 5, [
    "Vehículo", "Límite (km/h)", "Graves", "Moderados", "Leves", "Total",
    "Tiempo total excedido (s)", "Máxima alcanzada (km/h)", "Peor exceso (km/h)",
  ])
  for (const v of m.vehicles) {
    hoja.getRow(fila).values = [
      v.vehiculo, v.limite,
      v.grave, v.moderado, v.leve, v.total, Math.round(v.segundos),
      v.velMax, v.excesoMax,
    ]
    fila += 1
  }
  return hoja
}

const hojaHorario = (libro, report) => {
  const hoja = libro.addWorksheet("Distribución horaria", { views: [{ showGridLines: false }] })
  hoja.columns = [{ width: 10 }, { width: 10 }, { width: 12 }, { width: 10 }, { width: 10 }]
  titulo(hoja, "Distribución horaria", "por hora de inicio y gravedad", 5)

  let fila = encabezado(hoja, 5, ["Hora", "Graves", "Moderados", "Leves", "Total"])
  for (const h of report.model.byHour) {
    hoja.getRow(fila).values = [
      `${String(h.hora).padStart(2, "0")}:00`, h.grave, h.moderado, h.leve, h.total,
    ]
    fila += 1
  }
  return hoja
}

const hojaNotas = (libro, report) => {
  const m = report.model
  if (!report.observations?.length && !m.sinTipo.length) return null

  const hoja = libro.addWorksheet("Observaciones", { views: [{ showGridLines: false }] })
  hoja.columns = [{ width: 110 }]
  titulo(hoja, "Observaciones", lineaDeParametros(m.parametros), 1)

  let fila = 5
  for (const o of report.observations || []) {
    const c = hoja.getCell(`A${fila}`)
    c.value = o
    c.alignment = { wrapText: true, vertical: "top" }
    hoja.getRow(fila).height = 30
    fila += 1
  }
  if (m.sinTipo.length) {
    fila += 1
    hoja.getCell(`A${fila}`).value = "Vehículos no evaluados (sin tipo asignado)"
    hoja.getCell(`A${fila}`).font = { bold: true, color: { argb: COLORES.navy } }
    fila += 1
    for (const v of m.sinTipo) {
      hoja.getCell(`A${fila}`).value =
        `${v.vehiculo || v.deviceId}`
      fila += 1
    }
  }
  return hoja
}

export const buildSpeedingWorkbook = async (report) => {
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
    hojaDetalle(libro, report)
  } else {
    hojaVehiculos(libro, report)
    hojaDetalle(libro, report, "Detalle")
    hojaHorario(libro, report)
    hojaNotas(libro, report)
  }

  return libro
}

/**
 * Visitas a geocercas en Excel: una fila por visita, sin agrupar y
 * filtrable, y el resumen por geocerca.
 *
 * Los números van como NÚMEROS (los segundos, los metros): el Excel es
 * para seguir trabajando, y «2 h 15 min» en una celda no se puede sumar.
 */

import { FUENTES_DE_VISITA } from "../../utils/reports/geofenceVisits/geofenceVisitsModel.js"

const COLORES = {
  navy: "FF102372", orange: "FFFF6600", white: "FFFFFFFF", slate: "FF64748B",
  calculado: "FFF1F5F9",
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

/* «2026-10-26 12:51» y no la T del ISO: se lee y se ordena igual. */
const fechaHora = (local) => (local ? String(local).slice(0, 16).replace("T", " ") : "")

const hojaVisitas = (libro, report) => {
  const m = report.model
  const hoja = libro.addWorksheet("Visitas", {
    views: [{ state: "frozen", ySplit: 5, showGridLines: false }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })
  const columnas = [
    ["Vehículo", 26], ["Geocerca", 28], ["Tipo", 8], ["Llegada", 17], ["Salida", 17],
    ["En el período (s)", 13], ["Entera (s)", 12], ["Estado", 34], ["De dónde sale", 13],
  ]
  hoja.columns = columnas.map(([, w]) => ({ width: w }))
  titulo(hoja, "Visitas a geocercas",
         `${report.periodLabel}${report.clientLabel ? ` · ${report.clientLabel}` : ""} · ` +
         `${m.totals.geocercas} geocercas`, columnas.length)
  let fila = encabezado(hoja, 5, columnas.map(([t]) => t))
  for (const v of m.visitas) {
    const r = hoja.getRow(fila)
    r.values = [
      v.vehiculo, v.geocerca, v.ruta ? "ruta" : "área",
      v.llegadaAntes ? `antes (${fechaHora(v.llegadaLocal)})` : fechaHora(v.llegadaLocal),
      v.salidaLocal ? fechaHora(v.salidaLocal) : v.abiertaAlCierre ? (v.ruta ? "sigue en la ruta" : "sigue dentro") : "",
      v.segundosEnPeriodo ?? null, v.duracionS ?? null, v.estadoTexto,
      FUENTES_DE_VISITA[v.fuente]?.rotulo || v.fuente,
    ]
    const fondo = COLORES[v.fuente]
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

const hojaGeocercas = (libro, report) => {
  const m = report.model
  const hoja = libro.addWorksheet("Geocercas", { views: [{ showGridLines: false }] })
  hoja.columns = [{ width: 28 }, { width: 8 }, { width: 10 }, { width: 10 }, { width: 11 },
                  { width: 16 }, { width: 13 }, { width: 13 }, { width: 13 },
                  { width: 13 }, { width: 13 }, { width: 17 }, { width: 30 }]
  titulo(hoja, "Tiempo en cada geocerca", "recortado al período, en segundos", 13)
  let fila = encabezado(hoja, 5, ["Geocerca", "Tipo", "Visitas", "Vehículos", "Siguen abiertas",
                                  "Tiempo en el período (s)", "Mediana (s)", "Más larga (s)",
                                  "Días del nocturno", "Días calculados", "Días sin datos",
                                  "Forma actual desde", "Días con la forma anterior",
                                  "Vehículos que la visitaron"])
  for (const g of m.porGeocerca) {
    hoja.getRow(fila).values = [g.nombre, g.ruta ? "ruta" : "área", g.visitas, g.vehiculos,
                                g.abiertas, g.segundos, g.medianaS, g.maximaS,
                                g.dias?.nocturno ?? null, g.dias?.calculado ?? null,
                                g.dias?.sinDatos ?? null,
                                g.formaActualDesde ? String(g.formaActualDesde).slice(0, 16).replace("T", " ") : "",
                                (g.diasConFormaAnterior || []).join(", "),
                                (g.quienes || []).join(", ")]
    fila += 1
  }
  fila += 1
  for (const [clave, f] of Object.entries(FUENTES_DE_VISITA)) {
    const c = hoja.getCell(`A${fila}`)
    c.value = `${f.rotulo}: ${f.explicacion}`
    c.font = { color: { argb: COLORES.slate }, italic: true }
    if (COLORES[clave]) c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: COLORES[clave] } }
    fila += 1
  }
  return hoja
}

const hojaVehiculos = (libro, report) => {
  const m = report.model
  const hoja = libro.addWorksheet("Vehículos", { views: [{ showGridLines: false }] })
  hoja.columns = [{ width: 26 }, { width: 10 }, { width: 16 }, { width: 12 }, { width: 16 },
                  { width: 12 }, { width: 12 }]
  titulo(hoja, "Por vehículo", "recortado al período, en segundos", 7)
  let fila = encabezado(hoja, 5, ["Vehículo", "Visitas", "Tiempo dentro (s)", "Recorridos de ruta",
                                  "Tiempo en ruta (s)", "Geocercas", "Siguen abiertas"])
  for (const x of m.ranking) {
    hoja.getRow(fila).values = [x.vehiculo, x.visitas, x.segundosDentro, x.recorridos,
                                x.segundosEnRuta, x.geocercas, x.abiertas]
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

export const buildGeofenceVisitsWorkbook = async (report) => {
  const ExcelJS = (await import("exceljs")).default || (await import("exceljs"))
  const libro = new ExcelJS.Workbook()
  libro.creator = "Sinergy Group"
  // Los dos fijos: con `now()` el mismo informe daria dos archivos distintos.
  libro.created = libro.modified = report.issuedAt || new Date()

  hojaVisitas(libro, report)
  hojaGeocercas(libro, report)
  if (report.version !== "basico") {
    hojaVehiculos(libro, report)
    hojaHallazgos(libro, report)
  }
  return libro
}

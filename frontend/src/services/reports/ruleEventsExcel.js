/**
 * Eventos de reglas en Excel: la misma tabla, una fila por evento, sin
 * agrupar y filtrable.
 *
 * Los números van como NÚMEROS (la duración en segundos, la distancia en
 * metros): el Excel es para seguir trabajando, y «2 h 15 min» en una celda
 * no se puede sumar ni ordenar.
 */

import { ATENCION_MASIVA, FUENTES } from "../../utils/reports/ruleEvents/ruleEventsModel.js"

const COLORES = {
  navy: "FF102372", orange: "FFFF6600", white: "FFFFFFFF", slate: "FF64748B",
  calculada: "FFF1F5F9", retroactiva: "FFF5F3FF",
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

const hojaEventos = (libro, report) => {
  const m = report.model
  const hoja = libro.addWorksheet("Eventos", {
    views: [{ state: "frozen", ySplit: 5, showGridLines: false }],
    pageSetup: { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })
  const columnas = [
    ["Vehículo", 26], ["Regla", 28], ["Tipo", 16], ["De dónde sale", 13], ["Inicio", 17],
    ["Fin", 17], ["Duración (s)", 11], ["Lugar", 36], ["Detalle", 44], ["Nivel", 12],
    ["Atención", 34], ["Superpuesta", 11], ["Distancia al eje (m)", 12],
  ]
  hoja.columns = columnas.map(([, w]) => ({ width: w }))
  titulo(hoja, "Eventos de reglas",
         `${report.periodLabel}${report.clientLabel ? ` · ${report.clientLabel}` : ""} · ` +
         `${m.reglas.map((r) => r.nombre).join(", ")}`, columnas.length)
  let fila = encabezado(hoja, 5, columnas.map(([t]) => t))
  const tipoDe = new Map(m.reglas.map((r) => [String(r.id), r.tipoRotulo || r.tipo]))

  for (const f of m.filas) {
    const r = hoja.getRow(fila)
    r.values = [
      f.vehiculo, f.regla, tipoDe.get(String(f.reglaId)) || f.tipo,
      FUENTES[f.fuente]?.rotulo || f.fuente,
      f.esVisita && !f.inicioLocal ? "antes de los datos" : fechaHora(f.inicioLocal),
      f.esVisita && !f.finLocal ? (f.ruta ? "sigue fuera" : "sigue dentro") : fechaHora(f.finLocal),
      f.esVisita ? (f.duracionS ?? f.segundosEnPeriodo ?? null) : Number(f.duracionS) || 0,
      f.lugar || "", f.detalleTexto || "", f.nivelRotulo || f.nivel, f.atencionTexto,
      f.superpuesta ? "sí" : "", f.distanciaEjeM ?? null,
    ]
    const fondo = COLORES[f.fuente]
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

const hojaReglas = (libro, report) => {
  const hoja = libro.addWorksheet("Reglas", { views: [{ showGridLines: false }] })
  hoja.columns = [{ width: 34 }, { width: 22 }, { width: 10 }, { width: 10 }, { width: 12 },
                  { width: 12 }, { width: 60 }]
  titulo(hoja, "Las reglas del informe", "de dónde sale cada día", 7)
  let fila = encabezado(hoja, 5, ["Regla", "Tipo", "Activa hoy", "Eventos", "Días cubiertos",
                                  "Días calculados", "Días calculados (fechas)"])
  for (const r of report.model.reglas) {
    hoja.getRow(fila).values = [
      r.nombre, r.tipoRotulo || r.tipo, r.activa ? "sí" : "no", r.eventos,
      (r.dias?.cubierto || 0) + (r.dias?.retroactivo || 0),
      (r.dias?.inactiva || 0) + (r.dias?.pendiente || 0),
      (r.diasCalculados || []).join(", "),
    ]
    fila += 1
  }
  fila += 1
  for (const [clave, f] of Object.entries(FUENTES)) {
    hoja.getCell(`A${fila}`).value = `${f.rotulo}: ${f.explicacion}`
    hoja.getCell(`A${fila}`).font = { color: { argb: COLORES.slate }, italic: true }
    if (COLORES[clave]) {
      hoja.getCell(`A${fila}`).fill = { type: "pattern", pattern: "solid",
                                        fgColor: { argb: COLORES[clave] } }
    }
    fila += 1
  }
  hoja.getCell(`A${fila}`).value = ATENCION_MASIVA
  hoja.getCell(`A${fila}`).font = { color: { argb: COLORES.slate }, italic: true }
  return hoja
}

const hojaGeocercas = (libro, report) => {
  const m = report.model
  if (!m.porGeocerca.length) return null
  const hoja = libro.addWorksheet("Geocercas", { views: [{ showGridLines: false }] })
  hoja.columns = [{ width: 28 }, { width: 10 }, { width: 10 }, { width: 11 }, { width: 14 },
                  { width: 16 }, { width: 13 }, { width: 13 }, { width: 16 }]
  titulo(hoja, "Tiempo en cada geocerca", "recortado al período, en segundos", 9)
  let fila = encabezado(hoja, 5, ["Geocerca", "Tipo", "Visitas", "Vehículos", "Siguen abiertas",
                                  "Tiempo en el período (s)", "Mediana (s)", "Más larga (s)",
                                  "Más lejos del eje (m)"])
  for (const g of m.porGeocerca) {
    hoja.getRow(fila).values = [g.nombre, g.ruta ? "ruta" : "área", g.visitas, g.vehiculos,
                                g.abiertas, g.segundos, g.medianaS, g.maximaS, g.masLejosM]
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

export const buildRuleEventsWorkbook = async (report) => {
  const ExcelJS = (await import("exceljs")).default || (await import("exceljs"))
  const libro = new ExcelJS.Workbook()
  libro.creator = "Sinergy Group"
  // Los dos fijos: con `now()` el mismo informe daria dos archivos distintos.
  libro.created = libro.modified = report.issuedAt || new Date()

  hojaEventos(libro, report)
  hojaReglas(libro, report)
  if (report.version !== "basico") {
    hojaGeocercas(libro, report)
    hojaHallazgos(libro, report)
  }
  return libro
}

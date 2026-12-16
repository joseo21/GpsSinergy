/**
 * «EXPORTAR EXCEL» DE LA BANDEJA (16-12-2026, decision del usuario).
 *
 * Las alertas que muestra el filtro --la pestaña, la busqueda, el vehiculo y
 * Desde/Hasta--, todas las paginas, con el MISMO filtro que la lista (lo arma
 * la API con `_cond_de_alertas`). Fechas en hora de Chile y dd-mm-aaaa,
 * numeros en formato chileno. Tope de `TOPE_EXCEL`: mas que eso se acota el
 * filtro, y el libro lo dice.
 */
import { traerAlertas } from "./alertasService.js"
import { descargarArchivo } from "../../utils/descargarArchivo.js"
import { formatearFechaHoraCorta } from "../../utils/formatoHora.js"
import { duracion, nombreDeEquipo, rotuloDeNivel } from "../../utils/alertas/alertaTextos.js"
import { nombreDeDescarga } from "../../utils/reports/nombreDeDescarga.js"
import { diaChileno } from "../../utils/bandeja/periodoDeLaBandeja.js"

export const TOPE_EXCEL = 5000

const ESTADO = { sin_atender: "Sin iniciar", en_curso: "En curso", cerrada: "Atendida" }

export const filasDeAlertas = (alertas = []) =>
  alertas.map((a) => [
    formatearFechaHoraCorta(a.inicio, ""),
    nombreDeEquipo(a) || a.equipo || "",
    a.patente || "",
    a.reglaNombre || "",
    rotuloDeNivel(a.nivel) || "",
    ESTADO[a.estado] || a.estado || "",
    Number(a.duracionS) > 0 ? duracion(a.duracionS) : "",
    formatearFechaHoraCorta(a.emitida, ""),
  ])

export const COLUMNAS = ["Ocurrió", "Vehículo", "Patente", "Regla", "Nivel", "Estado", "Duración", "Se supo"]

export const exportarAlertasExcel = async ({ empresaId, empresa, filtro, total }) => {
  const alertas = (await traerAlertas({
    empresaId, ...filtro, estado: filtro.estado || "", limite: TOPE_EXCEL,
  })) || []
  const ExcelJS = (await import("exceljs")).default || (await import("exceljs"))
  const libro = new ExcelJS.Workbook()
  const hoja = libro.addWorksheet("Alertas")
  const periodo = filtro.fechaDesde || filtro.fechaHasta
    ? `Del ${diaChileno(filtro.fechaDesde) || "inicio"} al ${diaChileno(filtro.fechaHasta) || "hoy"}`
    : "Todas las fechas"
  hoja.addRow([`Alertas · ${empresa || ""}`])
  hoja.addRow([`${periodo} · ${alertas.length.toLocaleString("es-CL")} alertas${filtro.buscar ? ` · búsqueda «${filtro.buscar}»` : ""}`])
  if (Number(total) > alertas.length) {
    hoja.addRow([`El filtro tiene ${Number(total).toLocaleString("es-CL")} alertas y el Excel trae las ${TOPE_EXCEL.toLocaleString("es-CL")} más recientes: acotá el período para tener todas.`])
  }
  hoja.addRow([])
  const encabezado = hoja.addRow(COLUMNAS)
  encabezado.font = { bold: true, color: { argb: "FFFFFFFF" } }
  encabezado.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF102372" } } })
  for (const fila of filasDeAlertas(alertas)) hoja.addRow(fila)
  hoja.columns.forEach((col, i) => { col.width = [18, 34, 12, 30, 14, 12, 12, 18][i] || 14 })
  const bytes = await libro.xlsx.writeBuffer()
  const nombre = nombreDeDescarga({ informe: "Alertas", empresa, desde: filtro.fechaDesde, hasta: filtro.fechaHasta, extension: "xlsx" })
  descargarArchivo(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), nombre)
  return { cuantas: alertas.length, nombre }
}

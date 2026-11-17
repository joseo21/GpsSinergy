/**
 * CONDUCTORES A EXCEL Y PDF (paquete 8, 12-11-2026).
 *
 * Exporta LO QUE SE VE --la lista con sus filtros--, con fechas absolutas
 * en dd-mm-aaaa: en un archivo que alguien abre la semana que viene,
 * «vence en 12 días» no se sabe desde cuando. El estado va igual, porque
 * es lo que se esta mirando, al lado de la fecha que lo hace verificable.
 *
 * El Excel lleva ademas una hoja con el HISTORIAL de licencias: las
 * renovaciones son justamente lo que la base guarda y la pantalla no.
 * `exceljs` y `jspdf` se importan al usarse: pesan mas que la vista.
 */
import { descargarArchivo } from "../../utils/descargarArchivo.js"
import { ESTADOS, estadoVisible } from "../../utils/conductores/conductores.js"
import { formatearDia, formatearEmision } from "../../utils/formatoHora.js"

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

export const COLUMNAS = [
  { key: "nombre", label: "Conductor", width: 28 },
  { key: "rut", label: "RUT", width: 14 },
  { key: "telefono", label: "Teléfono", width: 16 },
  { key: "clases", label: "Clases", width: 12 },
  { key: "vence", label: "Vence", width: 12 },
  { key: "estado", label: "Estado", width: 14 },
  { key: "municipalidad", label: "Municipalidad", width: 18 },
]

export const filasDeConductores = (conductores = []) =>
  conductores.map((c) => ({
    nombre: c.nombre,
    rut: c.rut,
    telefono: c.telefono || "-",
    clases: c.licencia?.clases?.join(", ") || "-",
    vence: c.licencia ? formatearDia(c.licencia.vence) : "-",
    estado: ESTADOS[estadoVisible(c)].rotulo,
    municipalidad: c.licencia?.municipalidad || "-",
  }))

const nombreDeArchivo = (empresa, ext) =>
  `conductores${empresa ? `-${empresa}` : ""}-${formatearEmision().replace(/[/: ]/g, "-")}.${ext}`

export const exportarConductoresExcel = async (conductores, { empresa = "" } = {}) => {
  const { default: ExcelJS } = await import("exceljs")
  const libro = new ExcelJS.Workbook()

  const hoja = libro.addWorksheet("Conductores")
  hoja.columns = COLUMNAS.map((c) => ({ header: c.label, key: c.key, width: c.width }))
  filasDeConductores(conductores).forEach((f) => {
    const fila = hoja.addRow(f)
    if (f.estado === "Vencida") fila.font = { bold: true, color: { argb: "FF9A2A2A" } }
  })

  const historial = libro.addWorksheet("Historial de licencias")
  historial.columns = [
    { header: "Conductor", key: "nombre", width: 28 },
    { header: "RUT", key: "rut", width: 14 },
    { header: "Clases", key: "clases", width: 12 },
    { header: "Otorgada", key: "otorgada", width: 12 },
    { header: "Vence", key: "vence", width: 12 },
    { header: "Cómo entró", key: "motivo", width: 14 },
    { header: "Vigente", key: "vigente", width: 10 },
  ]
  conductores.forEach((c) =>
    [c.licencia, ...(c.historial || [])].filter(Boolean).forEach((l) =>
      historial.addRow({
        nombre: c.nombre,
        rut: c.rut,
        clases: l.clases.join(", "),
        otorgada: l.otorgada ? formatearDia(l.otorgada) : "-",
        vence: formatearDia(l.vence),
        motivo: l.motivo === "renovacion" ? "Renovación" : "Alta",
        vigente: l.vigente ? "Sí" : "No",
      }),
    ),
  )

  for (const h of [hoja, historial]) {
    const encabezado = h.getRow(1)
    encabezado.font = { bold: true, color: { argb: "FFFFFFFF" } }
    encabezado.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF102372" } }
    h.autoFilter = { from: "A1", to: { row: 1, column: h.columns.length } }
    h.views = [{ state: "frozen", ySplit: 1 }]
  }

  const buffer = await libro.xlsx.writeBuffer()
  descargarArchivo(new Blob([buffer], { type: XLSX_MIME }), nombreDeArchivo(empresa, "xlsx"))
}

export const exportarConductoresPdf = async (conductores, { empresa = "", nombreEmpresa = "" } = {}) => {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")])
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" })

  doc.setFont("helvetica", "bold")
  doc.setFontSize(14)
  doc.setTextColor(16, 35, 114)
  doc.text("Conductores y licencias", 14, 16)
  doc.setFont("helvetica", "normal")
  doc.setFontSize(9)
  doc.setTextColor(82, 107, 148)
  doc.text(`${nombreEmpresa ? `${nombreEmpresa} · ` : ""}Emitido el ${formatearEmision()} · ${conductores.length} conductores`, 14, 22)

  autoTable(doc, {
    startY: 27,
    head: [COLUMNAS.map((c) => c.label)],
    body: filasDeConductores(conductores).map((f) => COLUMNAS.map((c) => f[c.key])),
    styles: { fontSize: 8.5, cellPadding: 2 },
    headStyles: { fillColor: [16, 35, 114], textColor: 255 },
    didParseCell: (d) => {
      if (d.section === "body" && d.column.index === 5 && d.cell.raw === "Vencida") {
        d.cell.styles.textColor = [154, 42, 42]
        d.cell.styles.fontStyle = "bold"
      }
    },
  })

  descargarArchivo(new Blob([doc.output("arraybuffer")], { type: "application/pdf" }), nombreDeArchivo(empresa, "pdf"))
}

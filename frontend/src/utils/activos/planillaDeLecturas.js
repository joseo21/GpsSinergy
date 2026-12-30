/*
 * LA PLANILLA DE LECTURAS INICIALES (30-12-2026, pedido de José): sus columnas,
 * y como se lee una fila de Excel. La API vuelve a validar todo (numeros en
 * formato chileno, fechas, a que vehiculo corresponde): aca solo se arma la
 * fila con lo que vino, sin decidir nada.
 */
export const COLUMNAS_DE_LECTURAS = [
  { clave: "patente", titulo: "Patente", ancho: 14 },
  { clave: "nombre", titulo: "Nombre", ancho: 32 },
  { clave: "imei", titulo: "IMEI", ancho: 20 },
  { clave: "odometroKm", titulo: "Odómetro (km)", ancho: 16 },
  { clave: "horometroH", titulo: "Horómetro (h, opcional)", ancho: 22 },
  { clave: "fecha", titulo: "Fecha de lectura (dd-mm-aaaa)", ancho: 28 },
  { clave: "hora", titulo: "Hora (HH:MM, opcional)", ancho: 22 },
]

const sinTildes = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim()

/** La clave de una columna por su titulo, tolerante: «Odometro (km)», «odómetro», «IMEI». */
export const claveDeTitulo = (titulo) => {
  const t = sinTildes(titulo)
  if (!t) return ""
  if (t.startsWith("patente")) return "patente"
  if (t.startsWith("nombre") || t.startsWith("activo")) return "nombre"
  if (t.startsWith("imei")) return "imei"
  if (t.startsWith("odometro")) return "odometroKm"
  if (t.startsWith("horometro")) return "horometroH"
  if (t.startsWith("fecha")) return "fecha"
  if (t.startsWith("hora")) return "hora"
  return ""
}

const dos = (n) => String(n).padStart(2, "0")

/*
 * El valor de una celda de ExcelJS como lo escribio la persona. Una celda de
 * FECHA llega como Date a la medianoche UTC del dia escrito: se toman sus
 * partes UTC (en hora de Chile seria el dia anterior). Una de HORA llega como
 * Date del 30-12-1899: se toman horas y minutos UTC.
 */
export const valorDeCelda = (v, clave = "") => {
  if (v === null || v === undefined) return ""
  if (v instanceof Date) {
    if (clave === "hora") return `${dos(v.getUTCHours())}:${dos(v.getUTCMinutes())}`
    return `${dos(v.getUTCDate())}-${dos(v.getUTCMonth() + 1)}-${v.getUTCFullYear()}`
  }
  if (typeof v === "object") {
    if (Array.isArray(v.richText)) return v.richText.map((p) => p.text).join("").trim()
    if ("result" in v) return valorDeCelda(v.result, clave)
    if ("text" in v) return String(v.text).trim()
  }
  if (typeof v === "number") return v
  return String(v).trim()
}

/** Las filas de la hoja (matriz de valores, la primera es el encabezado). */
export const filasDePlanilla = (matriz = []) => {
  const [encabezado = [], ...resto] = matriz
  const claves = encabezado.map((t) => claveDeTitulo(valorDeCelda(t)))
  const filas = []
  resto.forEach((valores, i) => {
    const fila = { fila: i + 2 }
    claves.forEach((clave, j) => {
      if (clave) fila[clave] = valorDeCelda(valores?.[j], clave)
    })
    // Una fila sin numeros ni fecha (los vehiculos que la planilla trae y nadie
    // lleno) no es un pedido: se salta.
    if (fila.odometroKm === "" && fila.horometroH === "" && fila.fecha === "") return
    if (["patente", "nombre", "imei", "odometroKm", "horometroH", "fecha", "hora"].every((k) => fila[k] === undefined || fila[k] === "")) return
    filas.push(fila)
  })
  return filas
}

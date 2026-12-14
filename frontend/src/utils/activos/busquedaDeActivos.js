/*
 * BUSCAR VARIOS ACTIVOS (14-12-2026). El texto del buscador de Flota se parte
 * por coma, punto y coma o espacio, y un activo entra si coincide con ALGUNO
 * de los terminos -- por patente, nombre, IMEI o conductor, y los campos que
 * ya se buscaban--. Un termino sin letras ni numeros («-») no cuenta: si no,
 * «HWFY29 - CAN» traeria la flota entera.
 */
export const normalizarTexto = (valor) =>
  String(valor ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()

export const terminosDeBusqueda = (texto) =>
  normalizarTexto(texto)
    .split(/[\s,;]+/)
    .filter((termino) => /[a-z0-9]/.test(termino))

const CAMPOS = [
  "vehiculo", "name", "nombrePantalla", "patente", "imei", "conductor",
  "trackerModelLabel", "trackerManufacturer", "protocol", "estado", "datosUlt",
  "fechaIngreso", "descripcion",
]

export const coincideConAlguno = (activo = {}, terminos = []) => {
  if (!terminos.length) return true
  const textos = CAMPOS.map((campo) => normalizarTexto(activo?.[campo])).filter(Boolean)
  return terminos.some((termino) => textos.some((texto) => texto.includes(termino)))
}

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

/*
 * SIN IMPORTAR GUIONES (16-12-2026): «HW-FY29», «hw fy29» dentro de un termino
 * y «HWFY29» son la misma patente. Se compara tambien sin nada que no sea letra
 * o numero, CAMPO POR CAMPO (juntar los campos inventaria coincidencias entre
 * el final de uno y el principio del otro).
 */
const compactar = (texto) => texto.replace(/[^a-z0-9]/g, "")
const coincideTermino = (texto, termino) => {
  if (texto.includes(termino)) return true
  const corto = compactar(termino)
  return Boolean(corto) && compactar(texto).includes(corto)
}

/* Los campos donde se busca, ya normalizados, uno por linea. */
export const textoDeBusqueda = (activo = {}) =>
  CAMPOS.map((campo) => normalizarTexto(activo?.[campo])).filter(Boolean).join("\n")

/* La misma regla sobre un texto ya armado con `textoDeBusqueda` (o cualquier
 * texto, una linea por campo). */
export const coincideTextoConAlguno = (texto = "", terminos = []) => {
  if (!terminos.length) return true
  const lineas = normalizarTexto(texto).split("\n").filter(Boolean)
  return terminos.some((termino) => lineas.some((linea) => coincideTermino(linea, termino)))
}

export const coincideConAlguno = (activo = {}, terminos = []) =>
  coincideTextoConAlguno(textoDeBusqueda(activo), terminos)

/*
 * LA FRASE COMPLETA PRIMERO (23-12-2026, etiquetas). «BYGY90 - CAN» se parte
 * en «bygy90» y «can», y con la regla de ALGUNO entraban todos los activos con
 * «CAN» en el nombre. Si algun texto coincide con la frase ENTERA (sin guiones
 * ni espacios), entran solo esos; si ninguno, se busca por terminos como
 * siempre (asi pegar varias patentes sigue andando).
 */
export const filtrarPorFrase = (lista = [], texto = "", textoDe = (x) => x) => {
  const terminos = terminosDeBusqueda(texto)
  if (!terminos.length) return lista
  const frase = compactar(normalizarTexto(texto))
  if (terminos.length > 1 && frase) {
    const enteros = lista.filter((x) =>
      normalizarTexto(textoDe(x)).split("\n").some((linea) => compactar(linea).includes(frase)),
    )
    if (enteros.length) return enteros
  }
  return lista.filter((x) => coincideTextoConAlguno(textoDe(x), terminos))
}

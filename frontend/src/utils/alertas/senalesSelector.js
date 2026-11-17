/**
 * LO QUE EL SELECTOR DE SEÑALES DECIDE, SIN VUE (28-10-2026).
 *
 * Vive acá y no dentro de un `.vue` porque lo necesitan DOS vistas --el
 * panel «Variables disponibles» del editor de scripts y el selector de
 * una regla, que es tarjetas más una ventana-- y una copia se separa
 * sola: lo que se perdería al separarse es justo lo que costó medir --en
 * cuántos equipos no sirve una señal y por qué, y qué se puede preguntar
 * sobre cada clase--.
 *
 * NADA DE ESTO DECIDE QUÉ SE OFRECE. Eso lo manda el servidor con cada
 * señal (`clase`, `operadores`, `equipos`, `motivo`); acá sólo se le dan
 * palabras y se filtra por lo que alguien escribió en el buscador.
 */

/**
 * LA UNIDAD, O «dos estados» CUANDO NO HAY UNIDAD QUE PONER.
 *
 * Una señal digital no tiene unidad --no hay km/h de una puerta-- y
 * dejar el lugar vacío hace que la tarjeta se lea como si faltara un
 * dato. Decir «dos estados» ahí es además lo que explica que el editor
 * muestre dos botones en vez de un campo de número.
 */
export const unidadEnPalabras = (s) => {
  if (!s) return ""
  if (s.unidad) return s.unidad
  if (s.clase === "digital") return "dos estados"
  if (s.clase === "texto") return "texto"

  return ""
}

/**
 * SI SE PUEDE ELEGIR.
 *
 * Dos reglas distintas y las dos del servidor:
 *
 *   - `valida` es del VEHÍCULO --«esta sonda de este equipo llega sin su
 *     ID»-- así que en modo catálogo NO bloquea: el catálogo habla de la
 *     flota, donde la misma señal sirve en otros equipos. Lo que dice es
 *     en cuántos no sirve, al lado y sin bloquear;
 *   - `operadores` vacío sí bloquea, y es la señal de TEXTO: `_num()`
 *     devuelve None para un string, así que cualquier operador daría
 *     «sin dato» y la regla quedaría activa sin poder disparar nunca.
 *
 * En modo SCRIPT una de texto SÍ se puede usar: una fórmula tiene
 * `limpiar()`, `partir()` y `numero()` para trabajar con texto.
 */
export const puedeElegirse = (s, { esRegla = false, porCatalogo = false } = {}) => {
  if (!s) return false
  if (esRegla && Array.isArray(s.operadores) && !s.operadores.length) return false

  return porCatalogo || Boolean(s.valida)
}

/** El motivo de una fila que no se puede elegir, escrito por el servidor. */
export const motivoDeLaFila = (s) => (s?.motivo || s?.motivoClase || "")

/** El chip de la clase, cuando no es la numérica de siempre. */
const CHIP_DE_CLASE = { digital: "dos estados", texto: "texto" }
export const chipDeClase = (s, esRegla) =>
  (esRegla ? CHIP_DE_CLASE[s?.clase] : "") || ""

/**
 * EN CUÁNTOS EQUIPOS LLEGA, con el total al lado.
 *
 * «13» y «13 de 102» no dicen lo mismo, y el segundo es el que decide si
 * una señal sirve para una regla de flota.
 */
export const cuantosEquipos = (s, flota) => {
  if (s?.equipos === null || s?.equipos === undefined) return ""
  const total = Number(flota) || 0

  return total ? `${s.equipos} de ${total}` : `${s.equipos}`
}

/**
 * EL VALOR TAL COMO LLEGÓ, con su unidad. Un booleano se dice en
 * palabras: «true» no es una lectura para quien mira la pantalla.
 */
export const comoValor = (s) => {
  if (!s || s.valor === null || s.valor === undefined) return "sin dato"
  if (typeof s.valor === "boolean") return s.valor ? "sí" : "no"

  const n = typeof s.valor === "number"
    ? s.valor.toLocaleString("es-CL", { maximumFractionDigits: 3 })
    : String(s.valor)

  return s.unidad ? `${n} ${s.unidad}` : n
}

/**
 * EL BUSCADOR MIRA LAS TRES COSAS QUE ALGUIEN PUEDE ESCRIBIR: el nombre
 * en castellano, el nombre técnico y la unidad. Sin el técnico, quien se
 * sabe `digital_input_2` no lo encuentra; sin la unidad, buscar «km/h»
 * no trae nada.
 */
export const coincide = (s, q) => {
  const texto = String(q || "").trim().toLowerCase()
  if (!texto) return true

  return `${s?.etiqueta || ""} ${s?.nombre || ""} ${s?.unidad || ""}`
    .toLowerCase()
    .includes(texto)
}

/**
 * LAS TARJETAS, resueltas del catálogo.
 *
 * El servidor manda `destacadas` como NOMBRES ya ordenados --por en
 * cuántos equipos llegan-- y no como objetos: las señales completas ya
 * viajan en `senales`, y mandarlas dos veces dejaría dos copias que se
 * pueden contradecir. Acá se juntan las dos cosas.
 */
export const tarjetasDelCatalogo = (catalogo) => {
  const porNombre = new Map(
    (catalogo?.senales || []).map((s) => [s.nombre, s]))

  return (catalogo?.destacadas || [])
    .map((nombre) => porNombre.get(nombre))
    .filter(Boolean)
}

/**
 * LAS CATEGORÍAS CON SU CANTIDAD, en el orden del servidor.
 *
 * El orden es parte del contrato del catálogo (`senales_catalogo.GRUPOS`)
 * y no una decisión de la pantalla: arriba lo que casi todos los equipos
 * mandan, abajo lo de nicho.
 *
 * LA CUENTA ES SOBRE LO BUSCADO, no sobre el total: con «temp» escrito,
 * una categoría que dice 12 y muestra 2 se lee como que la ventana
 * perdió diez.
 */
export const categoriasConCuenta = (catalogo, q = "") => {
  const senales = (catalogo?.senales || []).filter((s) => coincide(s, q))

  return (catalogo?.grupos || [])
    .map((g) => ({
      id: g.id,
      nombre: g.nombre,
      cuantas: senales.filter((s) => s.grupo === g.id).length,
    }))
    .filter((g) => g.cuantas)
}

/** Las señales de una categoría --o de todas-- ya filtradas. */
export const senalesDeCategoria = (catalogo, categoria, q = "") =>
  (catalogo?.senales || [])
    .filter((s) => (!categoria || s.grupo === categoria) && coincide(s, q))

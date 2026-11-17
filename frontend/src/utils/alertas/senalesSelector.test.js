import assert from "node:assert/strict"
import { test } from "node:test"

import {
  categoriasConCuenta,
  chipDeClase,
  coincide,
  comoValor,
  cuantosEquipos,
  motivoDeLaFila,
  puedeElegirse,
  senalesDeCategoria,
  tarjetasDelCatalogo,
  unidadEnPalabras,
} from "./senalesSelector.js"

const CATALOGO = {
  flota: 102,
  destacadas: ["speed", "ignition", "no_existe", "dallas_temp_1"],
  grupos: [
    { id: "gps", nombre: "GPS y movimiento" },
    { id: "temperatura", nombre: "Temperatura" },
    { id: "otras", nombre: "Otras" },
  ],
  senales: [
    { nombre: "speed", etiqueta: "Velocidad", unidad: "km/h", grupo: "gps",
      clase: "numerica", equipos: 100, operadores: ["mayor"] },
    { nombre: "ignition", etiqueta: "Ignición", unidad: "", grupo: "gps",
      clase: "digital", equipos: 100, operadores: ["activa", "inactiva"] },
    { nombre: "dallas_temp_1", etiqueta: "Sonda de carga 1", unidad: "C",
      grupo: "temperatura", clase: "numerica", equipos: 17,
      descartados: 4, motivo: "llega siempre en cero", operadores: ["mayor"] },
    { nombre: "iccid1", etiqueta: "ICCID", unidad: "", grupo: "otras",
      clase: "texto", equipos: 3, operadores: [],
      motivoClase: "Llega como texto" },
  ],
}

test("la unidad, o «dos estados» cuando no hay unidad que poner", () => {
  assert.equal(unidadEnPalabras({ unidad: "km/h", clase: "numerica" }), "km/h")
  // Una puerta no tiene unidad, y el lugar vacío se lee como un dato que
  // falta -- además de que es lo que explica los dos botones.
  assert.equal(unidadEnPalabras({ unidad: "", clase: "digital" }), "dos estados")
  assert.equal(unidadEnPalabras({ unidad: "", clase: "texto" }), "texto")
  assert.equal(unidadEnPalabras({ unidad: "", clase: "numerica" }), "")
  assert.equal(unidadEnPalabras(null), "")
})

test("una señal de TEXTO no se puede elegir para una regla, y sí para un script", () => {
  const texto = { clase: "texto", operadores: [], valida: true }

  assert.equal(puedeElegirse(texto, { esRegla: true, porCatalogo: true }), false)
  // En modo script sí: una fórmula tiene `limpiar()` y `numero()`.
  assert.equal(puedeElegirse(texto, { esRegla: false, porCatalogo: false }), true)
})

test("`valida` es del vehículo, así que el catálogo no bloquea por ella", () => {
  const sinValida = { clase: "numerica", operadores: ["mayor"] }

  // SIN ESTO NINGUNA FILA ERA CLICABLE: las del catálogo no traen
  // `valida`, y todas caían en «no se inserta» -- el panel quedaba con
  // cero opciones, visto contra la API real el 27-10-2026.
  assert.equal(puedeElegirse(sinValida, { esRegla: true, porCatalogo: true }), true)
  assert.equal(puedeElegirse(sinValida, { esRegla: true, porCatalogo: false }), false)
})

test("el motivo sale del servidor, sea del vehículo o de la clase", () => {
  assert.equal(motivoDeLaFila({ motivo: "sin su ID" }), "sin su ID")
  assert.equal(motivoDeLaFila({ motivoClase: "llega como texto" }), "llega como texto")
  assert.equal(motivoDeLaFila({}), "")
})

test("el chip de clase sólo aparece en modo regla y sólo si no es numérica", () => {
  assert.equal(chipDeClase({ clase: "digital" }, true), "dos estados")
  assert.equal(chipDeClase({ clase: "numerica" }, true), "")
  assert.equal(chipDeClase({ clase: "digital" }, false), "")
})

test("cuántos equipos, con el total al lado", () => {
  assert.equal(cuantosEquipos({ equipos: 13 }, 102), "13 de 102")
  assert.equal(cuantosEquipos({ equipos: 13 }, 0), "13")
  assert.equal(cuantosEquipos({}, 102), "")
})

test("un booleano se dice en palabras: «true» no es una lectura", () => {
  assert.equal(comoValor({ valor: true }), "sí")
  assert.equal(comoValor({ valor: false }), "no")
  assert.equal(comoValor({ valor: 1408, unidad: "cV" }), "1.408 cV")
  assert.equal(comoValor({ valor: null }), "sin dato")
})

test("el buscador mira el nombre, el nombre técnico y la unidad", () => {
  const s = { etiqueta: "Entrada digital 2", nombre: "digital_input_2", unidad: "" }

  assert.equal(coincide(s, "entrada"), true)
  // Quien se sabe el nombre técnico tiene que poder escribirlo.
  assert.equal(coincide(s, "digital_input"), true)
  assert.equal(coincide(s, "puerta"), false)
  assert.equal(coincide(s, ""), true)
  assert.equal(coincide({ etiqueta: "Velocidad", unidad: "km/h" }, "km/h"), true)
})

test("las tarjetas salen del catálogo y descartan las que no existen", () => {
  const tarjetas = tarjetasDelCatalogo(CATALOGO)

  // `destacadas` viaja como NOMBRES ya ordenados; `no_existe` no está en
  // el catálogo de esta empresa y no puede dejar una tarjeta vacía.
  assert.deepEqual(tarjetas.map((s) => s.nombre),
    ["speed", "ignition", "dallas_temp_1"])
  assert.equal(tarjetasDelCatalogo(null).length, 0)
})

test("las categorías cuentan SOBRE LO BUSCADO y las vacías no salen", () => {
  const todas = categoriasConCuenta(CATALOGO)
  assert.deepEqual(todas.map((g) => [g.id, g.cuantas]),
    [["gps", 2], ["temperatura", 1], ["otras", 1]])

  // Con «temp» escrito, una categoría que dijera 2 y mostrara 0 se lee
  // como que la ventana perdió señales.
  const buscando = categoriasConCuenta(CATALOGO, "temp")
  assert.deepEqual(buscando.map((g) => [g.id, g.cuantas]), [["temperatura", 1]])
})

test("las señales de una categoría, y sin categoría son todas", () => {
  assert.deepEqual(
    senalesDeCategoria(CATALOGO, "gps").map((s) => s.nombre),
    ["speed", "ignition"])
  assert.equal(senalesDeCategoria(CATALOGO, "").length, 4)
  assert.deepEqual(
    senalesDeCategoria(CATALOGO, "", "sonda").map((s) => s.nombre),
    ["dallas_temp_1"])
})

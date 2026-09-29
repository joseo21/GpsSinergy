import assert from "node:assert/strict"
import test from "node:test"

import {
  conModeloActual,
  modelosDelDiccionario,
  modelosSinDiccionario,
  opcionesDeModelo,
} from "./modelosConDiccionario.js"

/* El diccionario real de produccion al 29-09-2026: dos modelos, sin comodin. */
const DEFINICIONES = [
  { modelo: "FMC130", avl_id: 239, nombre: "ignition" },
  { modelo: "FMC130", avl_id: 240, nombre: "movement" },
  { modelo: "FMC650", avl_id: 239, nombre: "ignition" },
]

/* El catalogo escrito a mano: cinco modelos, y FMC650 NO esta. */
const CATALOGO = [
  { value: "teltonika-fmb920", manufacturer: "Teltonika", label: "FMB920" },
  { value: "teltonika-fmc130", manufacturer: "Teltonika", label: "FMC130" },
  { value: "concox-gt06n", manufacturer: "Concox", label: "GT06N" },
  { value: "queclink-gv300", manufacturer: "Queclink", label: "GV300" },
  { value: "ruptela-eco5", manufacturer: "Ruptela", label: "Eco5" },
]

test("los modelos salen del diccionario, sin repetir", () => {
  assert.deepEqual(modelosDelDiccionario(DEFINICIONES), ["FMC130", "FMC650"])
})

test("el comodin no es un modelo que alguien pueda elegir", () => {
  const con = [...DEFINICIONES, { modelo: "*", avl_id: 16 }]

  assert.deepEqual(modelosDelDiccionario(con), ["FMC130", "FMC650"])
})

test("solo se ofrecen los modelos que se pueden traducir", () => {
  const opciones = opcionesDeModelo({ definiciones: DEFINICIONES, catalogo: CATALOGO })

  assert.deepEqual(opciones.map((o) => o.modeloNormalizado), ["FMC130", "FMC650"])
  assert.ok(
    !opciones.some((o) => /GT06N|GV300|Eco5|FMB920/i.test(o.label)),
    "un modelo sin diccionario no se puede ofrecer",
  )
})

test("un modelo con diccionario y sin catalogo se ofrece igual", () => {
  // El caso real: FMC650 es el que MAS definiciones tiene (127 en produccion)
  // y nunca estuvo en el catalogo, asi que no se podia dar de alta.
  const opciones = opcionesDeModelo({ definiciones: DEFINICIONES, catalogo: CATALOGO })
  const f650 = opciones.find((o) => o.modeloNormalizado === "FMC650")

  assert.ok(f650, "FMC650 tiene que poder elegirse")
  assert.equal(f650.label, "FMC650")
  assert.ok(f650.description.length > 10, "aunque no este en el catalogo, lleva descripcion")
})

test("el catalogo aporta la etiqueta cuando la tiene", () => {
  const opciones = opcionesDeModelo({ definiciones: DEFINICIONES, catalogo: CATALOGO })
  const f130 = opciones.find((o) => o.modeloNormalizado === "FMC130")

  assert.equal(f130.manufacturer, "Teltonika")
  assert.equal(f130.value, "teltonika-fmc130", "conserva el valor que guarda el formulario")
})

test("se puede decir cuales quedaron afuera y por que", () => {
  const afuera = modelosSinDiccionario({ definiciones: DEFINICIONES, catalogo: CATALOGO })

  assert.deepEqual(afuera.sort(), ["Eco5", "FMB920", "GT06N", "GV300"])
})

test("sin diccionario cargado no se ofrece nada: mejor vacio que mal", () => {
  assert.deepEqual(opcionesDeModelo({ definiciones: [], catalogo: CATALOGO }), [])
})

test("el modelo ya guardado de un equipo se sigue ofreciendo, avisando", () => {
  const opciones = opcionesDeModelo({ definiciones: DEFINICIONES, catalogo: CATALOGO })
  const conActual = conModeloActual(opciones, "concox-gt06n")

  assert.equal(conActual.length, opciones.length + 1)

  const agregado = conActual.at(-1)

  assert.equal(agregado.value, "concox-gt06n", "conserva el valor guardado, no lo cambia")
  assert.match(agregado.label, /sin diccionario/i)
  assert.equal(agregado.sinDiccionario, true)
})

test("un equipo con modelo que SI tiene diccionario no se duplica", () => {
  const opciones = opcionesDeModelo({ definiciones: DEFINICIONES, catalogo: CATALOGO })

  assert.equal(conModeloActual(opciones, "teltonika-fmc130").length, opciones.length)
  assert.equal(conModeloActual(opciones, "FMC130").length, opciones.length)
})

test("un equipo sin modelo no agrega una opcion vacia", () => {
  const opciones = opcionesDeModelo({ definiciones: DEFINICIONES, catalogo: CATALOGO })

  assert.equal(conModeloActual(opciones, null).length, opciones.length)
  assert.equal(conModeloActual(opciones, "").length, opciones.length)
})

import assert from "node:assert/strict"
import test from "node:test"

import {
  borradorDe,
  borradorDeRenovacion,
  borradorVacio,
  cambiosDeDatos,
  claveDeDiseno,
  contarPorVencimiento,
  contarPorEstado,
  cuerpoDeAlta,
  cuerpoDeRenovacion,
  erroresDeBorrador,
  erroresDeRenovacion,
  estadoVisible,
  filtrarConductores,
  ordenarPorAtencion,
  plazoEnPalabras,
  renovacionesDe,
  ultimaRenovacion,
} from "./conductores.js"

const lista = [
  { id: 1, nombre: "Ana Rojas", rut: "12.345.678-5", activo: true, estado: "vigente", diasParaVencer: 400, licencia: { clases: ["B"] } },
  { id: 2, nombre: "Beto Díaz", rut: "9.876.545-K", activo: true, estado: "vencida", diasParaVencer: -3, licencia: { clases: ["A4", "B"] } },
  { id: 3, nombre: "Carla Soto", rut: "7.654.321-6", activo: true, estado: "por-vencer", diasParaVencer: 12, licencia: { clases: ["A2"] } },
  { id: 4, nombre: "Dario Paz", rut: "5.555.555-5", activo: false, estado: "vigente", diasParaVencer: 900, licencia: { clases: ["B"] } },
]

test("el alta valida el RUT y la licencia; editar no la toca", () => {
  const e = erroresDeBorrador({ ...borradorVacio(), nombre: "X", rut: "12345678-6" }, { alta: true })
  assert.match(e.rut, /dígito verificador/)
  assert.equal(e.clases, "Elegí al menos una clase")
  assert.equal(e.vence, "Falta el vencimiento")
  assert.deepEqual(erroresDeBorrador({ nombre: "X", email: "" }), {}, "editar no pide RUT ni licencia")
  assert.ok(erroresDeBorrador({ nombre: "X", email: "no-es-correo" }).email)
  assert.deepEqual(Object.keys(borradorDe(lista[0])).sort(), ["email", "nombre", "notas", "telefono"],
    "el borrador de edición no tiene ningún campo de la licencia")
})

test("el cuerpo del alta va en la forma de la API", () => {
  const cuerpo = cuerpoDeAlta({ ...borradorVacio(), rut: "123456785", nombre: " Ana ", clases: ["B", "A2"], vence: "2030-01-01" }, "company-001")
  assert.equal(cuerpo.rut, "12.345.678-5")
  assert.equal(cuerpo.nombre, "Ana")
  assert.deepEqual(cuerpo.licencia.clases, ["A2", "B"], "en el orden de la tabla")
  assert.equal(cuerpo.telefono, null, "lo vacío viaja como null")
})

test("el PATCH lleva solo lo que cambió", () => {
  const original = { nombre: "Ana", telefono: "1", email: "", notas: "" }
  assert.deepEqual(cambiosDeDatos({ ...original }, original), {})
  assert.deepEqual(cambiosDeDatos({ ...original, telefono: " 2 " }, original), { telefono: "2" })
  assert.deepEqual(cambiosDeDatos({ ...original, telefono: "" }, original), { telefono: null })
})

test("la renovación arranca con las clases actuales y tiene que vencer después", () => {
  const b = borradorDeRenovacion({ licencia: { clases: ["A2", "B"], vence: "2026-12-01" } })
  assert.deepEqual(b.clases, ["A2", "B"])
  assert.equal(b.vence, "", "el vencimiento se escribe: no se copia el viejo")
  assert.match(erroresDeRenovacion({ ...b, vence: "2026-12-01" }, "2026-12-01").vence, /después/)
  assert.deepEqual(erroresDeRenovacion({ ...b, vence: "2032-12-01" }, "2026-12-01"), {})
  assert.deepEqual(cuerpoDeRenovacion({ ...b, vence: "2032-12-01" }).clases, ["A2", "B"])
})

test("los dados de baja se ven solo con su filtro", () => {
  assert.deepEqual(filtrarConductores(lista).map((c) => c.id), [1, 2, 3])
  assert.deepEqual(filtrarConductores(lista, { estado: "baja" }).map((c) => c.id), [4])
  assert.equal(estadoVisible(lista[3]), "baja")
})

test("se busca por nombre y por RUT escrito de cualquier forma", () => {
  assert.deepEqual(filtrarConductores(lista, { busqueda: "carla" }).map((c) => c.id), [3])
  assert.deepEqual(filtrarConductores(lista, { busqueda: "9876545k" }).map((c) => c.id), [2])
  assert.deepEqual(filtrarConductores(lista, { busqueda: "12.345" }).map((c) => c.id), [1])
  assert.deepEqual(filtrarConductores(lista, { clase: "A4" }).map((c) => c.id), [2])
})

test("primero lo que pide atención", () => {
  assert.deepEqual(ordenarPorAtencion(lista).map((c) => c.id), [2, 3, 1, 4])
  assert.deepEqual(contarPorEstado(lista), { vigente: 1, "por-vencer": 1, vencida: 1, "sin-licencia": 0, baja: 1 })
})

test("el plazo en palabras", () => {
  assert.equal(plazoEnPalabras(12), "vence en 12 días")
  assert.equal(plazoEnPalabras(1), "vence en 1 día")
  assert.equal(plazoEnPalabras(0), "vence hoy")
  assert.equal(plazoEnPalabras(-3), "venció hace 3 días")
})

test("EL FILTRO DE VENCIMIENTO: estados y plazos de calendario desde mañana", () => {
  const c = (id, estado, dias, activo = true) => ({ id, activo, estado, diasParaVencer: dias, licencia: dias === null ? null : { vence: "x" } })
  const l = [
    c(1, "vencida", -3),
    c(2, "por-vencer", 0),
    c(3, "por-vencer", 5),
    c(4, "por-vencer", 20),
    c(5, "vigente", 400),
    c(6, "sin-licencia", null),
    c(7, "vigente", 10, false),
  ]
  const n = contarPorVencimiento(l)
  assert.equal(n[""], 6, "todas, sin los dados de baja")
  assert.equal(n.atencion, 4, "requieren atención: vencidas y por vencer")
  assert.equal(n.hoy, 1)
  assert.equal(n.prox7, 1, "7 días desde mañana: ni la de hoy ni la vencida")
  assert.equal(n.prox30, 2)
  assert.equal(n.vigente, 1)
  assert.equal(n["sin-licencia"], 1)
  assert.equal(n.baja, 1, "el dado de baja solo en su opción, aunque su licencia venza en 10 días")
  assert.deepEqual(filtrarConductores(l, { estado: "prox30" }).map((x) => x.id), [3, 4])
})

test("la última renovación y el historial salen de las licencias de verdad", () => {
  const alta = { id: 1, motivo: "alta", clases: ["B"], vence: "2024-01-01", creadaEn: "2020-01-01T10:00:00Z" }
  const r1 = { id: 2, motivo: "renovacion", clases: ["A2"], vence: "2026-01-01", otorgada: "2023-12-20", creadaEn: "2023-12-21T10:00:00Z" }
  const r2 = { id: 3, motivo: "renovacion", clases: ["A2", "A4"], vence: "2032-01-01", otorgada: null, creadaEn: "2026-11-13T10:00:00Z" }
  const c = { licencia: r2, historial: [r1, alta] }
  assert.equal(ultimaRenovacion(c), "2026-11-13", "sin fecha otorgada, el día en que se registró")
  assert.equal(ultimaRenovacion({ licencia: alta, historial: [] }), null, "el alta no es una renovación")
  const filas = renovacionesDe(c)
  assert.deepEqual(filas.map((f) => [f.licencia.id, f.anterior.id]), [[3, 2], [2, 1]], "la más reciente primero, con la que reemplazó")
  assert.equal(claveDeDiseno("por-vencer"), "soon")
  assert.equal(claveDeDiseno("baja"), "unknown")
})

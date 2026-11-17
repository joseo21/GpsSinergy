/**
 * El modelo del registro de lecturas.
 *
 * Los casos salen de lo medido en HXHR49 el 05-10-2026: dos sondas, una
 * que cambia en casi cada paquete y otra que no, y la serie guardando
 * los cambios. De ahí sale el 91 % de filas con una sola sonda, que es
 * lo que este modelo tiene que resolver bien.
 */

import assert from "node:assert/strict"
import test from "node:test"

import {
  TOPE_FILAS_PDF,
  buildTemperatureLogModel,
  buildTemperatureLogObservations,
  filasDeVehiculo,
} from "./temperatureLogModel.js"

const vehiculo = (over = {}) => ({
  deviceId: 125,
  vehiculo: "HXHR49 - 330 - TEMP",
  sondas: [
    { sonda: 1, etiqueta: "Sonda delantera", minC: 2, maxC: 8, lecturas: 2, previa: null },
    { sonda: 2, etiqueta: "Sonda trasera", minC: null, maxC: null, lecturas: 2, previa: null },
  ],
  marcas: ["05-10-2026 00:00:05", "05-10-2026 00:00:10",
           "05-10-2026 00:00:15", "05-10-2026 00:00:20"],
  segundos: [5, 10, 15, 20],
  lecturas: { 1: [[0, 4.2], [2, 4.3]], 2: [[1, -13.5], [3, -13.6]] },
  ...over,
})

test("cada instante es una fila, con una columna por sonda", () => {
  const r = filasDeVehiculo(vehiculo())

  assert.equal(r.filas.length, 4)
  assert.equal(r.filas[0].marca, "05-10-2026 00:00:05")
  assert.equal(r.filas[0].celdas.length, 2)
})

test("la celda sin lectura se completa con el valor en vigencia", () => {
  const r = filasDeVehiculo(vehiculo())

  /* 00:00:10 sólo trae la sonda 2; la 1 marcaba 4,2 desde el segundo 5. */
  assert.equal(r.filas[1].celdas[0].grados, 4.2)
  assert.equal(r.filas[1].celdas[0].arrastrada, true)
  assert.equal(r.filas[1].celdas[1].grados, -13.5)
  assert.equal(r.filas[1].celdas[1].arrastrada, false)
  /* Tres: la sonda 1 en las filas 2 y 4, la sonda 2 en la 3. En la
   * primera fila la sonda 2 no tiene de dónde arrastrar. */
  assert.equal(r.arrastradas, 3)
})

test("antes de la primera lectura no se inventa nada: la celda es nula", () => {
  const r = filasDeVehiculo(vehiculo())

  /* La sonda 2 no tiene valor propio ni previo en la primera fila. */
  assert.equal(r.filas[0].celdas[1], null)
  assert.equal(r.sinDato, 1)
})

test("el valor en vigencia que manda el servidor llena las primeras filas", () => {
  const v = vehiculo()
  v.sondas[1].previa = { c: -13.0, s: -120 }
  const r = filasDeVehiculo(v)

  assert.equal(r.filas[0].celdas[1].grados, -13)
  assert.equal(r.filas[0].celdas[1].arrastrada, true)
  assert.equal(r.sinDato, 0)
})

test("el arrastre CADUCA a la media hora: después es sin dato", () => {
  const v = vehiculo({
    marcas: ["05-10-2026 00:00:05", "05-10-2026 01:00:05"],
    segundos: [5, 3605],
    lecturas: { 1: [[0, 4.2]], 2: [[1, -13.5]] },
  })
  const r = filasDeVehiculo(v)

  /*
   * La sonda 1 habló a los 5 segundos y no volvió a hablar en una hora:
   * a la segunda fila ya no se sabe qué marcaba. Arrastrarlo sería
   * inventar una medición que nadie hizo.
   */
  assert.equal(r.filas[1].celdas[0], null)
  assert.equal(r.sinDato, 2)
})

test("justo en el borde de la media hora todavía se arrastra", () => {
  const v = vehiculo({
    marcas: ["05-10-2026 00:00:00", "05-10-2026 00:30:00"],
    segundos: [0, 1800],
    lecturas: { 1: [[0, 4.2]], 2: [[1, -13.5]] },
  })
  const r = filasDeVehiculo(v)

  assert.equal(r.filas[1].celdas[0].grados, 4.2)
})

test("fuera de rango se marca, y sólo en la sonda que tiene rango", () => {
  const v = vehiculo({
    lecturas: { 1: [[0, 9.4]], 2: [[0, 40]] },
  })
  const r = filasDeVehiculo(v)

  assert.equal(r.filas[0].celdas[0].fuera, true)
  /* La sonda 2 no tiene rango: 40 °C no se puede llamar "fuera". */
  assert.equal(r.filas[0].celdas[1].fuera, false)
})

test("los puntos del gráfico van con su SEGUNDO, no con su posición", () => {
  const r = filasDeVehiculo(vehiculo())

  /*
   * Es lo que hace que el eje de tiempo sea real: dos lecturas
   * separadas por una hora no pueden quedar al lado de dos separadas
   * por cinco segundos.
   */
  assert.deepEqual(r.puntos[0].map((p) => p.seg), [5, 15])
  assert.deepEqual(r.puntos[1].map((p) => p.seg), [10, 20])
})

test("la tabla entra en el PDF hasta el tope y no más", () => {
  const filas = (n) => ({
    ...vehiculo(),
    marcas: Array.from({ length: n }, (_, i) => `05-10-2026 00:00:${i}`),
    segundos: Array.from({ length: n }, (_, i) => i),
    lecturas: { 1: Array.from({ length: n }, (_, i) => [i, 4.2]), 2: [] },
  })

  const justo = buildTemperatureLogModel({ vehiculos: [filas(TOPE_FILAS_PDF)] })
  assert.equal(justo.totals.entraEnElPdf, true)

  const uno_mas = buildTemperatureLogModel({ vehiculos: [filas(TOPE_FILAS_PDF + 1)] })
  assert.equal(uno_mas.totals.entraEnElPdf, false)
})

test("el tope se mide sobre TODOS los vehículos, no sobre cada uno", () => {
  const chico = {
    ...vehiculo(),
    marcas: Array.from({ length: 1200 }, (_, i) => `05-10-2026 00:00:${i}`),
    segundos: Array.from({ length: 1200 }, (_, i) => i),
    lecturas: { 1: Array.from({ length: 1200 }, (_, i) => [i, 4.2]), 2: [] },
  }
  const model = buildTemperatureLogModel({ vehiculos: [chico, { ...chico, deviceId: 2 }] })

  /* Dos vehículos de 1.200 filas son 2.400: el PDF no las lleva. */
  assert.equal(model.totals.filas, 2400)
  assert.equal(model.totals.entraEnElPdf, false)
})

test("sobre el tope, el informe dice cuántas son y dónde están", () => {
  const model = buildTemperatureLogModel({
    vehiculos: [{
      ...vehiculo(),
      marcas: Array.from({ length: 2500 }, (_, i) => `05-10-2026 00:00:${i}`),
      segundos: Array.from({ length: 2500 }, (_, i) => i),
      lecturas: { 1: Array.from({ length: 2500 }, (_, i) => [i, 4.2]), 2: [] },
    }],
  })
  const avisos = buildTemperatureLogObservations(model)

  assert.ok(
    avisos.some((o) => o.includes("2.500") && o.includes("Excel")),
    avisos.join(" | "),
  )
})

test("el aviso del arrastre aparece cuando hubo arrastre", () => {
  const model = buildTemperatureLogModel({ vehiculos: [vehiculo()] })
  const avisos = buildTemperatureLogObservations(model)

  assert.ok(
    avisos.some((o) => o.includes("último valor registrado por la sonda")),
    avisos.join(" | "),
  )
})

test("un período sin lecturas no rompe el modelo", () => {
  const model = buildTemperatureLogModel({})

  assert.equal(model.totals.filas, 0)
  assert.equal(model.totals.vehiculos, 0)
  assert.equal(model.totals.entraEnElPdf, true)
})

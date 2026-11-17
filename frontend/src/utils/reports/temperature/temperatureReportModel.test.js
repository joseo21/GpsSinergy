/**
 * El modelo del informe de temperatura.
 *
 * Los casos salen de lo medido en la flota el 08-10-2026: dos sondas del
 * mismo vehiculo en regimenes distintos, una rampla que dejo de reportar
 * 263 de 360 horas, y sondas sin rango que igual tienen que informarse.
 */

import assert from "node:assert/strict"
import test from "node:test"

import {
  buildTemperatureObservations,
  buildTemperatureReportModel,
  diasDeSonda,
  registroDeVehiculo,
} from "./temperatureReportModel.js"

const hora = (fecha, hh, prom, extra = {}) => ({
  deviceId: 1, sonda: 1, fecha, hh, prom,
  min: prom - 1, max: prom + 1, lecturas: 60, segundos: 3600,
  ultima: `${String(hh).padStart(2, "0")}:59:00`,
  ...extra,
})

const sonda = (over = {}) => ({
  deviceId: 1, sonda: 1, etiqueta: "", minC: -2, maxC: 8, origenRango: "ficha",
  segundosDentro: 3600, segundosFuera: 0, segundosHueco: 0, lecturas: 100,
  ...over,
})

test("el dia sale de sus horas, con el promedio pesado por tiempo", () => {
  const dias = diasDeSonda([
    hora("2026-10-01", 10, 0, { segundos: 3600 }),
    hora("2026-10-01", 11, 10, { segundos: 1800 }),
  ])

  assert.equal(dias.length, 1)
  assert.equal(dias[0].min, -1)
  assert.equal(dias[0].max, 11)
  /* 3600 s en 0 y 1800 en 10: ponderado da 3,33; el simple daria 5. */
  assert.ok(Math.abs(dias[0].prom - 10 / 3) < 0.01, String(dias[0].prom))
})

test("la ultima lectura del dia es la de su hora mas tardia", () => {
  const dias = diasDeSonda([
    hora("2026-10-01", 23, 5),
    hora("2026-10-01", 9, 5),
  ])

  assert.equal(dias[0].ultima, "23:59:00")
})

test("la cobertura dice cuanto del dia tuvo dato", () => {
  const dias = diasDeSonda([hora("2026-10-01", 10, 5, { segundos: 3600 })])

  assert.ok(Math.abs(dias[0].cobertura - 1 / 24) < 0.001, String(dias[0].cobertura))
})

test("sin etiqueta la sonda se llama Sonda N, no dallas_temp_N", () => {
  const m = buildTemperatureReportModel({
    vehiculos: [{ deviceId: 1, vehiculo: "THYP53" }],
    sondas: [sonda({ sonda: 2, etiqueta: "" })],
    horas: [hora("2026-10-01", 10, 5, { sonda: 2 })],
  })

  assert.equal(m.sondas[0].etiqueta, "Sonda 2")
})

test("el porcentaje dentro de rango se mide sobre el tiempo MEDIDO", () => {
  /*
   * GRHY60 estuvo 263 de 360 horas sin reportar. Si el porcentaje se
   * midiera sobre el periodo, aparecia con 27 % dentro de rango cuando
   * estuvo dentro TODO el tiempo que se la pudo medir.
   */
  const m = buildTemperatureReportModel({
    vehiculos: [{ deviceId: 1, vehiculo: "GRHY60" }],
    sondas: [sonda({ segundosDentro: 97 * 3600, segundosFuera: 0,
                     segundosHueco: 263 * 3600 })],
    horas: [hora("2026-10-01", 10, 5)],
  })

  assert.equal(m.sondas[0].pctDentro, 100)
  assert.equal(Math.round(m.sondas[0].horasSinDato), 263)
})

test("una sonda sin rango se informa igual, pero sin excursiones", () => {
  const m = buildTemperatureReportModel({
    vehiculos: [{ deviceId: 1, vehiculo: "THYP53" }],
    sondas: [sonda({ minC: null, maxC: null, origenRango: null })],
    horas: [hora("2026-10-01", 10, 5)],
  })

  assert.equal(m.sondas[0].conRango, false)
  assert.equal(m.sondas[0].pctDentro, null, "sin rango no es 0 %, es que no se puede decir")
  assert.equal(m.totals.sinRango, 1)
  assert.equal(m.sondas[0].dias.length, 1, "la temperatura se informa igual")
})

test("la peor es la que mas se alejo de SU rango, no la mas alta", () => {
  /*
   * Una camara de congelado a -8 C --con rango -25 a -15-- esta siete
   * grados fuera; una de fresco a +9 con rango 2 a 8, uno solo. La peor
   * es la primera aunque su numero sea mas bajo.
   */
  const m = buildTemperatureReportModel({
    vehiculos: [{ deviceId: 1, vehiculo: "HXHR49" }],
    sondas: [
      sonda({ sonda: 1, minC: -25, maxC: -15 }),
      sonda({ sonda: 2, minC: 2, maxC: 8 }),
    ],
    horas: [hora("2026-10-01", 10, 5), hora("2026-10-01", 10, 5, { sonda: 2 })],
    excursiones: [
      { deviceId: 1, sonda: 1, sentido: "alta", pico: -8, minutos: 60,
        desde: "2026-10-01T10:00:00Z", hasta: "2026-10-01T11:00:00Z" },
      { deviceId: 1, sonda: 2, sentido: "alta", pico: 9, minutos: 60,
        desde: "2026-10-01T10:00:00Z", hasta: "2026-10-01T11:00:00Z" },
    ],
  })

  assert.equal(m.totals.peor.pico, -8)
  assert.equal(m.totals.peor.lejos, 7)
})

test("sin señal de puerta no es lo mismo que la puerta no se abrio", () => {
  const m = buildTemperatureReportModel({
    vehiculos: [{ deviceId: 1, vehiculo: "JC4388" }],
    sondas: [sonda()],
    horas: [hora("2026-10-01", 10, 5)],
    puertas: { 1: { viva: false, etiqueta: "Puerta" } },
  })

  assert.equal(m.sondas[0].puertaViva, false)
  const avisos = buildTemperatureObservations(m)
  assert.ok(avisos.some((o) => o.includes("sin señal de puerta")), avisos.join(" | "))
})

test("el hallazgo de las sondas rotas nombra a las que no reportaron", () => {
  const m = buildTemperatureReportModel({
    vehiculos: [{ deviceId: 1, vehiculo: "GRHY60" }],
    sondas: [sonda({ segundosDentro: 97 * 3600, segundosHueco: 263 * 3600 })],
    horas: [hora("2026-10-01", 10, 5)],
    puertas: { 1: { viva: true } },
  })

  const h = m.hallazgos.find((x) => x.titulo.includes("sin reportar"))
  assert.ok(h, m.hallazgos.map((x) => x.titulo).join(" | "))
  assert.ok(h.detalle.includes("GRHY60"), h.detalle)
})

test("un vehiculo sin sondas no entra al informe", () => {
  const m = buildTemperatureReportModel({
    vehiculos: [{ deviceId: 9, vehiculo: "SIN SONDA" }],
    sondas: [],
    horas: [],
  })

  assert.deepEqual(m.assets, [])
  assert.equal(m.totals.vehiculos, 0)
})

/* ── EL REGISTRO ───────────────────────────────────────────────────── */

const MARCAS = [
  "02-10-2026 00:00", "02-10-2026 01:00", "02-10-2026 02:00",
  "02-10-2026 03:00", "02-10-2026 04:00",
]

const vehiculo = (over = {}) => ({
  deviceId: 1,
  vehiculo: "JH4658 - 322",
  puerta: { viva: true, etiqueta: "Puerta", nivelAbierto: false },
  sondas: [
    { deviceId: 1, sonda: 1, etiqueta: "Sonda delantera", conRango: true, minC: -2, maxC: 8 },
    { deviceId: 1, sonda: 2, etiqueta: "Sonda trasera", conRango: false, minC: null, maxC: null },
  ],
  ...over,
})

test("el registro pone una fila por intervalo, con las dos sondas", () => {
  const r = registroDeVehiculo({
    asset: vehiculo(),
    marcas: MARCAS,
    filas: [
      { deviceId: 1, sonda: 1, i: 0, min: 2, max: 3, prom: 2.5 },
      { deviceId: 1, sonda: 2, i: 0, min: 20, max: 21, prom: 20.5 },
      { deviceId: 1, sonda: 1, i: 1, min: 2, max: 2, prom: 2 },
    ],
    puerta: [],
  })

  assert.equal(r.filas.length, 3)   // dos con dato y el vacio del final
  assert.deepEqual(r.filas[0].celdas.map((c) => c && c.min), [2, 20])
  /* La sonda que no reporto en ese intervalo queda nula, no en cero. */
  assert.equal(r.filas[1].celdas[1], null)
})

test("los intervalos sin datos seguidos se juntan en una sola fila", () => {
  const r = registroDeVehiculo({
    asset: vehiculo(),
    marcas: MARCAS,
    filas: [{ deviceId: 1, sonda: 1, i: 0, min: 2, max: 3, prom: 2.5 }],
    puerta: [],
  })

  assert.equal(r.filas.length, 2)
  assert.equal(r.filas[1].tipo, "vacio")
  assert.equal(r.filas[1].intervalos, 4)
  assert.equal(r.filas[1].marca, "02-10-2026 01:00")
  assert.equal(r.filas[1].ultima, "02-10-2026 04:00")
  assert.equal(r.sinDatos, 4)
})

test("un hueco en el medio no se come las filas de los costados", () => {
  const r = registroDeVehiculo({
    asset: vehiculo(),
    marcas: MARCAS,
    filas: [
      { deviceId: 1, sonda: 1, i: 0, min: 2, max: 3, prom: 2.5 },
      { deviceId: 1, sonda: 1, i: 4, min: 5, max: 5, prom: 5 },
    ],
    puerta: [],
  })

  assert.deepEqual(r.filas.map((f) => f.tipo), ["dato", "vacio", "dato"])
  assert.equal(r.filas[1].intervalos, 3)
})

test("el valor fuera de rango se marca, y solo en la sonda que se fue", () => {
  const r = registroDeVehiculo({
    asset: vehiculo(),
    marcas: MARCAS,
    filas: [
      /* La delantera se fue a 9 con el rango en -2 a 8. */
      { deviceId: 1, sonda: 1, i: 0, min: 7, max: 9, prom: 8 },
      /* La trasera no tiene rango: no se puede decir si estuvo fuera. */
      { deviceId: 1, sonda: 2, i: 0, min: 30, max: 31, prom: 30.5 },
    ],
    puerta: [],
  })

  assert.equal(r.filas[0].celdas[0].fuera, true)
  assert.equal(r.filas[0].celdas[1].fuera, false)
})

test("se marca tambien el intervalo que solo TOCO el afuera", () => {
  const r = registroDeVehiculo({
    asset: vehiculo(),
    marcas: MARCAS,
    /* El promedio queda adentro: el pico de la hora, no. */
    filas: [{ deviceId: 1, sonda: 1, i: 0, min: 1, max: 8.4, prom: 3 }],
    puerta: [],
  })

  assert.equal(r.filas[0].celdas[0].fuera, true)
})

test("la puerta se muestra donde la señal esta viva, y nada donde no", () => {
  const filas = [{ deviceId: 1, sonda: 1, i: 0, min: 2, max: 3, prom: 2.5 }]

  const viva = registroDeVehiculo({
    asset: vehiculo(), marcas: MARCAS, filas, puerta: [0],
  })
  assert.equal(viva.filas[0].puerta, true)

  const clavada = registroDeVehiculo({
    asset: vehiculo({ puerta: { viva: false } }), marcas: MARCAS, filas, puerta: [0],
  })
  /* null y no false: de un DIN clavado no se sabe si la puerta se abrio. */
  assert.equal(clavada.filas[0].puerta, null)
})

test("los puntos del grafico llevan el indice de la grilla, no el orden", () => {
  const r = registroDeVehiculo({
    asset: vehiculo(),
    marcas: MARCAS,
    filas: [
      { deviceId: 1, sonda: 1, i: 0, min: 2, max: 3, prom: 2.5 },
      { deviceId: 1, sonda: 1, i: 4, min: 5, max: 5, prom: 5 },
    ],
    puerta: [],
  })

  /*
   * Es lo que hace que el eje de tiempo sea proporcional: dos lecturas
   * separadas por cuatro horas tienen que quedar separadas por cuatro
   * horas en el dibujo, no una al lado de la otra.
   */
  assert.deepEqual(r.puntos[0].map((p) => p.i), [0, 4])
})

test("las filas de otro vehiculo no entran en su registro", () => {
  const r = registroDeVehiculo({
    asset: vehiculo(),
    marcas: MARCAS,
    filas: [{ deviceId: 99, sonda: 1, i: 0, min: 2, max: 3, prom: 2.5 }],
    puerta: [],
  })

  assert.equal(r.conDatos, 0)
  assert.equal(r.filas.length, 1)
  assert.equal(r.filas[0].tipo, "vacio")
})

test("el modelo le cuelga su registro a cada vehiculo y guarda el paso", () => {
  const model = buildTemperatureReportModel({
    vehiculos: [{ deviceId: 1, vehiculo: "JH4658 - 322", assetType: "trailer" }],
    sondas: [sonda()],
    horas: [hora("2026-10-01", 10, 3)],
    puertas: { 1: { viva: true, etiqueta: "Puerta", nivelAbierto: false } },
    intervalos: {
      minutos: 30,
      marcas: ["01-10-2026 10:00", "01-10-2026 10:30"],
      filas: [{ deviceId: 1, sonda: 1, i: 0, min: 2, max: 4, prom: 3 }],
      puerta: { 1: [0] },
    },
  })

  assert.equal(model.intervalo.minutos, 30)
  assert.equal(model.intervalo.marcas, 2)
  assert.equal(model.assets[0].registro.conDatos, 1)
  assert.equal(model.assets[0].registro.filas[0].puerta, true)
})

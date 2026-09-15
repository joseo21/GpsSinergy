import assert from "node:assert/strict"
import test from "node:test"

import {
  eventosCan,
  eventosDeCombustible,
  eventosDeSenal,
  reportaLaVariable,
} from "./assetReportEventUtils.js"

const enMinuto = (minuto, extra = {}) => ({
  timestamp: new Date(2026, 8, 9, 10, minuto).toISOString(),
  ...extra,
})

/**
 * La regla que atraviesa todo el modulo: muchos equipos mandan 0 en las
 * variables que no miden. Tratar ese 0 como lectura daria cientos de
 * fallas graves inventadas.
 */
test("una variable siempre en cero se considera no reportada", () => {
  const items = [
    { reporte: { canEngineTemp: 0 } },
    { reporte: { canEngineTemp: 0 } },
    { reporte: { canBatteryVoltage: 12.4 } },
  ]

  assert.equal(reportaLaVariable(items, "canEngineTemp"), false)
  assert.equal(reportaLaVariable(items, "canBatteryVoltage"), true)
  assert.equal(reportaLaVariable(items, "noExiste"), false)
})

// --- SENAL ---------------------------------------------------------

test("un hueco largo sin reportar genera un evento", () => {
  const eventos = eventosDeSenal([
    enMinuto(0, { gpsSatellites: 14 }),
    enMinuto(45, { gpsSatellites: 14 }),
  ])

  assert.equal(eventos.length, 1)
  assert.equal(eventos[0].tipo, "sin-reporte")
  assert.equal(eventos[0].duracion, "45 min")
})

/**
 * Los equipos de la flota reportan al menos cada 20 minutos. Con un
 * umbral mas bajo el reporte se llenaria de ruido normal.
 */
test("un hueco dentro del ritmo normal no genera evento", () => {
  const eventos = eventosDeSenal([
    enMinuto(0, { gpsSatellites: 14 }),
    enMinuto(20, { gpsSatellites: 14 }),
  ])

  assert.deepEqual(eventos, [])
})

test("la senal baja se informa al entrar y al salir, no en cada punto", () => {
  const eventos = eventosDeSenal([
    enMinuto(0, { gpsSatellites: 14 }),
    enMinuto(1, { gpsSatellites: 3 }),
    enMinuto(2, { gpsSatellites: 2 }),
    enMinuto(3, { gpsSatellites: 4 }),
    enMinuto(4, { gpsSatellites: 15 }),
  ])

  assert.deepEqual(
    eventos.map((e) => e.tipo),
    ["senal-baja", "senal-recuperada"],
  )
})

test("un equipo que no reporta satelites no genera eventos de senal", () => {
  const eventos = eventosDeSenal([
    enMinuto(0, { gpsSatellites: 0 }),
    enMinuto(1, { gpsSatellites: 0 }),
  ])

  assert.deepEqual(eventos, [])
})

// --- COMBUSTIBLE ---------------------------------------------------

test("una subida grande del nivel es una carga", () => {
  const eventos = eventosDeCombustible([
    enMinuto(0, { fuelPercent: 20 }),
    enMinuto(10, { fuelPercent: 75 }),
  ])

  assert.equal(eventos.length, 1)
  assert.equal(eventos[0].tipo, "carga")
  assert.match(eventos[0].detalle, /Subio de 20% a 75%/)
})

test("el consumo normal no genera eventos", () => {
  const eventos = eventosDeCombustible([
    enMinuto(0, { fuelPercent: 60 }),
    enMinuto(30, { fuelPercent: 58 }),
    enMinuto(60, { fuelPercent: 55 }),
  ])

  assert.deepEqual(eventos, [])
})

/**
 * Una bajada grande pero lenta es consumo. Lo que hay que mirar es la
 * bajada RAPIDA: fuga, consumo anormal o robo.
 */
test("una caida grande y rapida se informa; la lenta no", () => {
  const rapida = eventosDeCombustible([
    enMinuto(0, { fuelPercent: 60 }),
    enMinuto(5, { fuelPercent: 40 }),
  ])

  assert.equal(rapida.length, 1)
  assert.equal(rapida[0].tipo, "caida")

  const lenta = eventosDeCombustible([
    enMinuto(0, { fuelPercent: 60 }),
    enMinuto(120, { fuelPercent: 40 }),
  ])

  assert.deepEqual(lenta, [])
})

test("un equipo sin sensor de combustible no genera eventos", () => {
  const eventos = eventosDeCombustible([
    enMinuto(0, { fuelPercent: 0 }),
    enMinuto(10, { fuelPercent: 0 }),
  ])

  assert.deepEqual(eventos, [])
})

// --- CAN -----------------------------------------------------------

test("un codigo de falla nuevo se informa una vez", () => {
  const eventos = eventosCan([
    enMinuto(0, { canDtcCount: 0 }),
    enMinuto(1, { canDtcCount: 2 }),
    enMinuto(2, { canDtcCount: 2 }),
  ])

  assert.equal(eventos.length, 1)
  assert.equal(eventos[0].tipo, "falla")
  assert.equal(eventos[0].valor, 2)
})

test("la bateria baja solo cuenta con el motor encendido", () => {
  const apagado = eventosCan([
    enMinuto(0, { canBatteryVoltage: 12.4, ignition: false }),
    enMinuto(1, { canBatteryVoltage: 10.8, ignition: false }),
  ])

  assert.deepEqual(apagado, [])

  const encendido = eventosCan([
    enMinuto(0, { canBatteryVoltage: 12.4, ignition: true }),
    enMinuto(1, { canBatteryVoltage: 10.8, ignition: true }),
  ])

  assert.equal(encendido.length, 1)
  assert.equal(encendido[0].tipo, "bateria-baja")
})

/**
 * El caso que motiva la regla del cero: un FMC130 manda 0 en temperatura
 * y presion de aceite siempre. Sin la guarda, cada punto seria una falla.
 */
test("un equipo que no mide temperatura no genera alertas de temperatura", () => {
  const eventos = eventosCan([
    enMinuto(0, { canEngineTemp: 0, canBatteryVoltage: 12.4, ignition: true }),
    enMinuto(1, { canEngineTemp: 0, canBatteryVoltage: 12.4, ignition: true }),
  ])

  assert.deepEqual(eventos, [])
})

test("la temperatura alta se informa al superar el umbral, una vez", () => {
  const eventos = eventosCan([
    enMinuto(0, { canEngineTemp: 90 }),
    enMinuto(1, { canEngineTemp: 112 }),
    enMinuto(2, { canEngineTemp: 115 }),
    enMinuto(3, { canEngineTemp: 88 }),
    enMinuto(4, { canEngineTemp: 110 }),
  ])

  assert.deepEqual(
    eventos.map((e) => e.tipo),
    ["temperatura-alta", "temperatura-alta"],
  )
})

test("sin reportes no hay eventos de ningun tipo", () => {
  assert.deepEqual(eventosDeSenal([]), [])
  assert.deepEqual(eventosDeCombustible([]), [])
  assert.deepEqual(eventosCan([]), [])
})

test("un reporte sin fecha valida se descarta en vez de romper", () => {
  const eventos = eventosDeSenal([{ timestamp: "no es fecha", gpsSatellites: 2 }])

  assert.deepEqual(eventos, [])
})

/**
 * La columna "combustible" se lee al lado del evento: tiene que mostrar
 * el nivel que quedo, no el de la lectura anterior.
 */
test("una carga muestra el nivel resultante en la columna", () => {
  const [carga] = eventosDeCombustible([
    enMinuto(0, { fuelPercent: 20 }),
    enMinuto(10, { fuelPercent: 75 }),
  ])

  assert.equal(carga.combustible, "75%")
})

/**
 * Un reporte vacio tiene dos causas muy distintas: "no paso nada" -- que
 * es una buena noticia -- y "el equipo no mide esto", que explica por que
 * nunca va a pasar nada.
 */
test("se distingue lo que el equipo no mide de lo que no ocurrio", async () => {
  const { variablesNoReportadas } = await import("./assetReportEventUtils.js")

  // Un FMC130: manda 0 en todo lo de motor, pero si mide bateria.
  const fmc130 = [
    enMinuto(0, { canDtcCount: 0, canEngineTemp: 0, canBatteryVoltage: 12.4 }),
    enMinuto(1, { canDtcCount: 0, canEngineTemp: 0, canBatteryVoltage: 12.6 }),
  ]

  assert.deepEqual(variablesNoReportadas("can", fmc130), [
    "códigos de falla",
    "temperatura de motor",
  ])

  // Un equipo completo: no falta nada, el reporte vacio significa que no
  // ocurrio ningun evento.
  const completo = [
    enMinuto(0, { canDtcCount: 1, canEngineTemp: 88, canBatteryVoltage: 12.4 }),
    enMinuto(1, { canDtcCount: 1, canEngineTemp: 90, canBatteryVoltage: 12.6 }),
  ]

  assert.deepEqual(variablesNoReportadas("can", completo), [])

  // Un reporte que no depende de variables del equipo.
  assert.deepEqual(variablesNoReportadas("stops", fmc130), [])
})

/**
 * El reporte de encendido emitia una fila por cada posicion -- 6124 para
 * un vehiculo en una semana -- repitiendo el estado del contacto. Lo que
 * interesa es cuando cambio y cuanto estuvo asi.
 */
test("encendido informa los cambios de contacto, no cada posicion", async () => {
  const { eventosDeEncendido } = await import("./assetReportEventUtils.js")

  const eventos = eventosDeEncendido([
    enMinuto(0, { ignition: false }),
    enMinuto(5, { ignition: false }),
    enMinuto(10, { ignition: true }),
    enMinuto(20, { ignition: true }),
    enMinuto(30, { ignition: true }),
    enMinuto(40, { ignition: false }),
  ])

  assert.deepEqual(
    eventos.map((e) => e.tipo),
    ["encendido", "apagado"],
  )
  assert.equal(eventos[0].duracion, "10 min")
  assert.match(eventos[1].detalle, /Se apago tras 30 min encendido/)
})

test("un equipo que no reporta contacto no genera eventos de encendido", async () => {
  const { eventosDeEncendido } = await import("./assetReportEventUtils.js")

  assert.deepEqual(eventosDeEncendido([enMinuto(0, {}), enMinuto(5, {})]), [])
})

test("nombra los equipos a los que les falta el dato, no a la flota entera", async () => {
  const { activosSinVariable } = await import("./assetReportEventUtils.js")

  const punto = (fuelPercent) => ({
    fecha: "2026-09-14T10:00:00.000Z",
    timestamp: "2026-09-14T10:00:00.000Z",
    fuelPercent,
  })
  const conCombustible = { id: "1", patente: "ABCD12" }
  const sinCombustible = { id: "2", patente: "EFGH34" }
  const otroSin = { id: "3", patente: "IJKL56" }
  const historial = {
    1: [punto(45), punto(44)],
    2: [punto(0), punto(0)],
    3: [punto(0), punto(0)],
  }

  const faltas = activosSinVariable("fuel", [conCombustible, sinCombustible, otroSin], (activo) => {
    return historial[activo.id]
  })

  assert.equal(faltas.length, 1)
  assert.equal(faltas[0].etiqueta, "nivel de combustible")
  assert.deepEqual(
    faltas[0].activos.map((activo) => activo.patente),
    ["EFGH34", "IJKL56"],
  )
})

test("un equipo sin puntos en el rango no cuenta como que le falta la variable", async () => {
  const { activosSinVariable } = await import("./assetReportEventUtils.js")

  // No reporto nada es otro problema -- y otro mensaje -- que no medir
  // la variable.
  const faltas = activosSinVariable("fuel", [{ id: "1", patente: "ABCD12" }], () => [])

  assert.deepEqual(faltas, [])
})

test("la ignicion apagada todo el rango no es un equipo mudo", async () => {
  const { activosSinVariable } = await import("./assetReportEventUtils.js")

  const apagado = {
    fecha: "2026-09-14T10:00:00.000Z",
    timestamp: "2026-09-14T10:00:00.000Z",
    ignicion: false,
  }
  const mudo = { fecha: "2026-09-14T10:00:00.000Z", timestamp: "2026-09-14T10:00:00.000Z" }

  const reportaApagado = activosSinVariable("ignition", [{ id: "1" }], () => [apagado, apagado])
  const noReporta = activosSinVariable("ignition", [{ id: "1" }], () => [mudo, mudo])

  assert.deepEqual(reportaApagado, [])
  assert.equal(noReporta.length, 1)
  assert.equal(noReporta[0].etiqueta, "estado de ignición")
})

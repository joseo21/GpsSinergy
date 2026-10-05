import assert from "node:assert/strict"
import test from "node:test"

import { buildSpeedingModel, buildSpeedingObservations } from "./speedingModel.js"

const ex = (over = {}) => ({
  device_id: 1,
  vehiculo: "Camión 1",
  patente: "ABCD12",
  fecha: "2026-10-01",
  inicio_ts: "2026-10-01T14:00:00-03:00",
  fin_ts: "2026-10-01T14:05:00-03:00",
  duracion_s: 300,
  limite_kmh: 90,
  vel_max: 95,
  exceso_max_kmh: 5,
  gravedad: "leve",
  km_recorridos: 8,
  cuenta: true,
  ...over,
})

const modelo = (excesos, extra = {}) =>
  buildSpeedingModel({ excesos, desde: "2026-10-01", hasta: "2026-10-03", ...extra })

test("los totales se separan por gravedad", () => {
  const m = modelo([
    ex({ gravedad: "leve" }),
    ex({ gravedad: "leve" }),
    ex({ gravedad: "moderado", exceso_max_kmh: 15 }),
    ex({ gravedad: "grave", exceso_max_kmh: 30 }),
  ])

  assert.equal(m.totals.total, 4)
  assert.equal(m.totals.leve, 2)
  assert.equal(m.totals.moderado, 1)
  assert.equal(m.totals.grave, 1)
})

test("el ranking ordena por GRAVEDAD, no por cantidad", () => {
  /*
   * Un vehiculo con 3 graves esta peor que uno con 40 leves. Ordenar por
   * cantidad lo escondería en la pagina tres, que es justo lo que la
   * gravedad viene a evitar.
   */
  const m = modelo([
    ...Array.from({ length: 40 }, () => ex({ device_id: 2, vehiculo: "Muchos leves" })),
    ...Array.from({ length: 3 }, () =>
      ex({ device_id: 3, vehiculo: "Pocos graves", gravedad: "grave", exceso_max_kmh: 35 })),
  ])

  assert.equal(m.vehicles[0].vehiculo, "Pocos graves")
  assert.equal(m.vehicles[0].total, 3)
  assert.equal(m.vehicles[1].vehiculo, "Muchos leves")
  assert.equal(m.vehicles[1].total, 40)
})

test("el detalle pone los graves primero", () => {
  const m = modelo([
    ex({ gravedad: "leve" }),
    ex({ gravedad: "grave", exceso_max_kmh: 25 }),
    ex({ gravedad: "moderado", exceso_max_kmh: 15 }),
    ex({ gravedad: "grave", exceso_max_kmh: 40 }),
  ])

  assert.deepEqual(
    m.detail.map((e) => e.gravedad),
    ["grave", "grave", "moderado", "leve"],
  )
  // Y entre los graves, el peor primero.
  assert.equal(m.detail[0].excesoMax, 40)
})

test("la distribucion horaria separa por gravedad", () => {
  const m = modelo([
    ex({ inicio_ts: "2026-10-01T03:30:00-03:00", gravedad: "grave", exceso_max_kmh: 30 }),
    ex({ inicio_ts: "2026-10-01T03:45:00-03:00", gravedad: "leve" }),
    ex({ inicio_ts: "2026-10-01T18:10:00-03:00", gravedad: "leve" }),
  ])

  assert.equal(m.byHour[3].total, 2)
  assert.equal(m.byHour[3].grave, 1)
  assert.equal(m.byHour[3].leve, 1)
  assert.equal(m.byHour[18].total, 1)
  assert.equal(m.byHour[18].grave, 0)
  assert.equal(m.byHour.length, 24, "las 24 horas, incluso las vacías")
})

test("el mismo viaje visto por dos equipos cuenta UNA vez", () => {
  const m = modelo([
    ex({ device_id: 1, vehiculo: "Camión" }),
    ex({ device_id: 2, vehiculo: "Remolque", cuenta: false, mismo_viaje_que: 1 }),
  ])

  assert.equal(m.totals.total, 1, "cuenta uno")
  assert.equal(m.all.length, 2, "pero se conservan los dos")
  assert.equal(m.duplicados.length, 1)
  assert.equal(m.totals.vehiculos, 1)
})

test("la gravedad NO se recalcula: llega guardada con el exceso", () => {
  // Un exceso guardado como "leve" con 30 km/h de exceso sigue siendo
  // leve: si los umbrales cambiaron despues, el informe viejo no puede
  // cambiar de contenido.
  const m = modelo([ex({ gravedad: "leve", exceso_max_kmh: 30 })])

  assert.equal(m.totals.leve, 1)
  assert.equal(m.totals.grave, 0)
})

test("sin excesos lo dice, y no inventa un cero tranquilizador", () => {
  const m = modelo([])

  assert.deepEqual(buildSpeedingObservations(m), [
    "No se registraron excesos de velocidad en el período, con los parámetros usados.",
  ])
})

test("con 'sin minimo' avisa que pueden entrar picos del GPS", () => {
  const m = modelo([ex()], { parametros: { duracion: 0 } })

  assert.ok(buildSpeedingObservations(m).join(" ").includes("lecturas aisladas del GPS"))
})

test("los vehiculos sin tipo se informan, no se ocultan", () => {
  const m = modelo([ex()], { sinTipo: [{ deviceId: 9, vehiculo: "Sin tipo" }] })

  assert.ok(buildSpeedingObservations(m).join(" ").includes("no fue evaluado"))
})

test("la observacion NO mezcla el pico con la duracion del tramo", () => {
  /*
   * "143 km/h durante 55 minutos" se lee como que fue 55 minutos a 143,
   * que es otra cosa y mucho peor. El tramo duro 55 minutos por encima del
   * limite; dentro de el, el pico fue 143.
   */
  const m = modelo([
    ex({ vehiculo: "SVZR80", vel_max: 143, limite_kmh: 90, exceso_max_kmh: 53,
         gravedad: "grave", duracion_s: 3300 }),
  ])
  const texto = buildSpeedingObservations(m).join(" ")

  assert.ok(texto.includes("alcanzó 143 km/h"), "el pico se dice como pico")
  assert.ok(texto.includes("en un exceso de 55 minutos"), "y la duracion como del tramo")
  assert.ok(
    !/143 km\/h[^.]*durante/.test(texto),
    "ninguna frase puede decir '143 km/h ... durante N minutos'",
  )
})

test("la observacion del peor nombra el vehiculo, la fecha y el numero", () => {
  const m = modelo([
    ex({ vehiculo: "SVZR80", patente: "AA11", vel_max: 143, limite_kmh: 90,
         exceso_max_kmh: 53, gravedad: "grave", duracion_s: 1296 }),
  ])
  const texto = buildSpeedingObservations(m).join(" ")

  assert.ok(texto.includes("SVZR80"))
  assert.ok(texto.includes("143 km/h"))
  assert.ok(texto.includes("límite 90"))
  assert.ok(texto.includes("22 minutos"))
})

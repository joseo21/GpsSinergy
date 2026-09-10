import assert from "node:assert/strict"
import test from "node:test"

import { diaDe, resumirPorDia, valoresDelDia } from "./assetReportDailySummaryUtils.js"

const enHora = (dia, hora, minuto = 0) => new Date(2026, 8, dia, hora, minuto, 0)

/**
 * Sobre el paralelo -33.45, 0.001 grados de longitud son unos 93 m.
 * Alcanza para medir sin depender de una precision exagerada.
 */
const punto = (dia, hora, lngOffset, extra = {}) => ({
  lat: -33.45,
  lng: -70.7 + lngOffset * 0.001,
  timestamp: enHora(dia, hora).toISOString(),
  speed: 40,
  ...extra,
})

test("sin reportes no hay dias que resumir", () => {
  assert.deepEqual(resumirPorDia({ reportes: [] }), [])
})

test("agrupa por dia local y cuenta los reportes de cada uno", () => {
  const dias = resumirPorDia({
    reportes: [punto(8, 10, 0), punto(8, 11, 1), punto(9, 10, 2), punto(9, 11, 3)],
  })

  assert.deepEqual(
    dias.map((d) => [d.dia, d.reportes]),
    [
      ["2026-09-08", 2],
      ["2026-09-09", 2],
    ],
  )
})

test("suma la distancia entre posiciones consecutivas del mismo dia", () => {
  const [dia] = resumirPorDia({ reportes: [punto(8, 10, 0), punto(8, 11, 1), punto(8, 12, 2)] })

  // Dos saltos de ~93 m
  assert.ok(dia.metros > 170 && dia.metros < 200, `metros=${dia.metros}`)
})

/**
 * El salto entre el ultimo punto de un dia y el primero del siguiente no
 * pertenece a ninguno de los dos: contarlo inflaria uno de ellos.
 */
test("no suma el salto entre dos dias distintos", () => {
  const dias = resumirPorDia({ reportes: [punto(8, 23, 0), punto(9, 1, 50)] })

  assert.equal(dias[0].metros, 0)
  assert.equal(dias[1].metros, 0)
})

/**
 * Un rebote de GPS puede "mover" el vehiculo kilometros en segundos.
 * Sumarlo inventaria recorrido que nunca ocurrio.
 */
test("descarta un salto imposible entre dos reportes seguidos", () => {
  const [dia] = resumirPorDia({
    reportes: [
      { lat: -33.45, lng: -70.7, timestamp: enHora(8, 10, 0).toISOString(), speed: 40 },
      // 60 km en un minuto
      { lat: -33.45, lng: -70.05, timestamp: enHora(8, 10, 1).toISOString(), speed: 40 },
      { lat: -33.45, lng: -70.699, timestamp: enHora(8, 10, 2).toISOString(), speed: 40 },
    ],
  })

  assert.ok(dia.metros < 1000, `no deberia sumar el rebote, metros=${dia.metros}`)
})

test("un salto grande con mucho tiempo entre medio si cuenta", () => {
  const [dia] = resumirPorDia({
    reportes: [
      { lat: -33.45, lng: -70.7, timestamp: enHora(8, 10).toISOString(), speed: 80 },
      // 60 km en una hora: creible
      { lat: -33.45, lng: -70.05, timestamp: enHora(8, 11).toISOString(), speed: 80 },
    ],
  })

  assert.ok(dia.metros > 50000, `metros=${dia.metros}`)
})

test("guarda la velocidad maxima del dia", () => {
  const [dia] = resumirPorDia({
    reportes: [punto(8, 10, 0, { speed: 30 }), punto(8, 11, 1, { speed: 92 })],
  })

  assert.equal(dia.velocidadMaxima, 92)
})

test("un vehiculo detenido no acumula tiempo en movimiento", () => {
  const [dia] = resumirPorDia({
    reportes: [punto(8, 10, 0, { speed: 0 }), punto(8, 11, 0, { speed: 0 })],
  })

  assert.equal(dia.minutosEnMovimiento, 0)
})

test("el rango recorta los dias de afuera", () => {
  const dias = resumirPorDia({
    reportes: [punto(7, 10, 0), punto(8, 10, 1), punto(9, 10, 2)],
    desde: "2026-09-08",
    hasta: "2026-09-08",
  })

  assert.deepEqual(
    dias.map((d) => d.dia),
    ["2026-09-08"],
  )
})

test("un reporte sin fecha valida se descarta en vez de romper", () => {
  const dias = resumirPorDia({
    reportes: [{ lat: -33.45, lng: -70.7 }, { timestamp: "no es fecha" }, punto(8, 10, 0)],
  })

  assert.equal(dias.length, 1)
  assert.equal(dias[0].reportes, 1)
})

/**
 * La columna `odometro` de un reporte de kilometraje tiene que decir
 * cuanto recorrio, no repetir el cuentakilometros del equipo.
 */
test("odometro pasa a ser lo recorrido en el dia", () => {
  const [dia] = resumirPorDia({
    reportes: [
      { lat: -33.45, lng: -70.7, timestamp: enHora(8, 10).toISOString(), speed: 80 },
      { lat: -33.45, lng: -70.05, timestamp: enHora(8, 11).toISOString(), speed: 80 },
    ],
  })

  const valores = valoresDelDia(dia, 125430)

  assert.match(valores.odometro, /^6[0-9],\d km$/)
  assert.equal(valores.odometroFinal, "125.430,0 km")
  assert.equal(valores.velocidad, "80 km/h")
  assert.equal(valores.fecha, "2026-09-08")
})

test("sin odometro absoluto la columna queda en guion, no en cero", () => {
  const [dia] = resumirPorDia({ reportes: [punto(8, 10, 0), punto(8, 11, 1)] })

  assert.equal(valoresDelDia(dia).odometroFinal, "-")
})

test("diaDe usa la fecha local", () => {
  assert.equal(diaDe(new Date(2026, 8, 9, 23, 30)), "2026-09-09")
})

/**
 * Horas motor es el tiempo con el contacto puesto, se mueva o no: un
 * camion en ralenti gasta motor sin recorrer un metro.
 */
test("las horas motor cuentan el tiempo con contacto, no el movimiento", () => {
  const [dia] = resumirPorDia({
    reportes: [
      { lat: -33.45, lng: -70.7, speed: 0, ignition: true, timestamp: enHora(8, 10).toISOString() },
      { lat: -33.45, lng: -70.7, speed: 0, ignition: true, timestamp: enHora(8, 11).toISOString() },
      {
        lat: -33.45,
        lng: -70.7,
        speed: 0,
        ignition: false,
        timestamp: enHora(8, 12).toISOString(),
      },
      {
        lat: -33.45,
        lng: -70.7,
        speed: 0,
        ignition: false,
        timestamp: enHora(8, 13).toISOString(),
      },
    ],
  })

  // Dos horas con contacto puesto, sin moverse un metro.
  assert.equal(valoresDelDia(dia).horometro, "2 h")
  assert.equal(dia.metros, 0)
  assert.equal(dia.minutosEnMovimiento, 0)
})

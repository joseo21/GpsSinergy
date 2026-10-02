import assert from "node:assert/strict"
import test from "node:test"

import {
  ANOMALO_KM_MIN,
  ANOMALO_VECES,
  DIA_CON_MOVIMIENTO,
  DIA_SIN_MOVIMIENTO,
  DIA_SIN_REPORTE,
  RALENTI_PROLONGADO_MIN,
  buildDailySummaryModel,
  buildObservations,
  diasDelPeriodo,
} from "./dailySummaryModel.js"

/* Una fila de `resumen_diario` como la devuelve la API. */
const fila = (over = {}) => ({
  device_id: 1,
  fecha: "2026-10-01",
  vehiculo: "Camion 1",
  patente: "ABCD12",
  km_gps: 100,
  minutos_movimiento: 120,
  minutos_motor: 150,
  minutos_ralenti: 30,
  vel_max: 90,
  paquetes: 500,
  saltos_descartados: 0,
  ...over,
})

const modelo = (resumenes, desde = "2026-10-01", hasta = "2026-10-01") =>
  buildDailySummaryModel({ resumenes, desde, hasta })

/* ── Los dias del periodo ── */

test("los dias del periodo salen en orden, con los dos extremos adentro", () => {
  assert.deepEqual(
    diasDelPeriodo("2026-09-29", "2026-10-02").map((d) => d.key),
    ["2026-09-29", "2026-09-30", "2026-10-01", "2026-10-02"],
  )
})

test("el periodo cruza el fin de mes y el fin de año", () => {
  assert.deepEqual(
    diasDelPeriodo("2026-12-30", "2027-01-02").map((d) => d.key),
    ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"],
  )
})

test("el cambio de hora de Chile no corre el periodo un dia", () => {
  /*
   * El 06-09-2026 Chile adelanta la hora y ese dia dura 23 h. Sumando
   * 86.400.000 ms el 07 se saltearia.
   */
  assert.deepEqual(
    diasDelPeriodo("2026-09-05", "2026-09-08").map((d) => d.key),
    ["2026-09-05", "2026-09-06", "2026-09-07", "2026-09-08"],
  )
})

test("un fin anterior al inicio no devuelve dias", () => {
  assert.deepEqual(diasDelPeriodo("2026-10-02", "2026-10-01"), [])
})

/* ── Los tres estados de un dia ── */

test("se distingue moverse, reportar quieto y no reportar", () => {
  const m = modelo(
    [
      fila({ fecha: "2026-10-01", km_gps: 100, paquetes: 500 }),
      // Reporto 300 paquetes y no se movio: estuvo en el patio.
      fila({ fecha: "2026-10-02", km_gps: 0, paquetes: 300 }),
      // El 03 no tiene fila: el equipo no mando nada.
    ],
    "2026-10-01",
    "2026-10-03",
  )

  assert.deepEqual(m.rows[0].estados, [
    DIA_CON_MOVIMIENTO,
    DIA_SIN_MOVIMIENTO,
    DIA_SIN_REPORTE,
  ])
})

test("el dia sin reporte sale del detalle pero sigue en el calendario", () => {
  const m = modelo(
    [
      fila({ fecha: "2026-10-01", km_gps: 100, paquetes: 500 }),
      fila({ fecha: "2026-10-02", km_gps: 0, paquetes: 300 }),
    ],
    "2026-10-01",
    "2026-10-03",
  )

  assert.deepEqual(
    m.detail.map((d) => d.fecha),
    ["2026-10-01", "2026-10-02"],
  )
  assert.equal(m.rows[0].dias.length, 3)
  assert.equal(m.rows[0].silentDays, 1)
})

/* ── El dia anomalo: las DOS condiciones ── */

const conDias = (kms) =>
  modelo(
    kms.map((km, i) => fila({ fecha: `2026-10-0${i + 1}`, km_gps: km, paquetes: 100 })),
    "2026-10-01",
    `2026-10-0${kms.length}`,
  )

test("es anomalo el dia que supera 3 veces su promedio Y los 100 km", () => {
  const anomalos = conDias([50, 50, 50, 400]).attention.anomalous

  assert.equal(anomalos.length, 1)
  assert.equal(anomalos[0].fecha, "2026-10-04")
  assert.equal(anomalos[0].km, 400)
  assert.equal(ANOMALO_VECES, 3)
  assert.equal(ANOMALO_KM_MIN, 100)
})

test("no es anomalo el dia que supera 3 veces pero no llega a 100 km", () => {
  // 2, 2, 2, 20: es diez veces el promedio, pero 20 km no es una anomalia.
  assert.deepEqual(conDias([2, 2, 2, 20]).attention.anomalous, [])
})

test("no es anomalo el dia de muchos km que no supera 3 veces su promedio", () => {
  // Un camion de ruta: 400 todos los dias y 600 uno. 600 < 3 x 400.
  assert.deepEqual(conDias([400, 400, 400, 600]).attention.anomalous, [])
})

test("cada dia se compara contra los OTROS dias, no contra un promedio que lo incluye", () => {
  /*
   * Incluirse sube su propia vara: con cuatro dias ningun valor puede
   * pasar de 4 veces el promedio y con dos no pasa de 2, asi que un
   * umbral de 3 no se alcanzaria nunca.
   */
  const anomalos = conDias([50, 50, 50, 400]).attention.anomalous

  assert.equal(anomalos.length, 1)
  // El promedio de los otros tres es 50; incluyendose seria 137,5.
  assert.equal(anomalos[0].km > 50 * ANOMALO_VECES, true)
})

test("el promedio es el del PROPIO vehiculo, no el de la flota", () => {
  const m = modelo(
    [
      // Un camion de ruta: 500 y 500. Nada anomalo.
      fila({ device_id: 1, fecha: "2026-10-01", km_gps: 500, paquetes: 100 }),
      fila({ device_id: 1, fecha: "2026-10-02", km_gps: 500, paquetes: 100 }),
      // Una camioneta de reparto: 10 y 300. Para ELLA el 300 si es
      // anomalo, aunque este por debajo del promedio de la flota.
      fila({ device_id: 2, fecha: "2026-10-01", km_gps: 10, paquetes: 100 }),
      fila({ device_id: 2, fecha: "2026-10-02", km_gps: 300, paquetes: 100 }),
    ],
    "2026-10-01",
    "2026-10-02",
  )

  assert.equal(m.attention.anomalous.length, 1)
  assert.equal(m.attention.anomalous[0].deviceId, "2")
  assert.equal(m.attention.anomalous[0].km, 300)
})

test("el promedio del vehiculo ignora los dias que no se movio", () => {
  // 200 km un dia y quieto los otros tres: su promedio es 200, no 50.
  const m = modelo(
    [
      fila({ fecha: "2026-10-01", km_gps: 200, paquetes: 100 }),
      fila({ fecha: "2026-10-02", km_gps: 0, paquetes: 100 }),
      fila({ fecha: "2026-10-03", km_gps: 0, paquetes: 100 }),
      fila({ fecha: "2026-10-04", km_gps: 0, paquetes: 100 }),
    ],
    "2026-10-01",
    "2026-10-04",
  )

  assert.equal(m.rows[0].promedioPropio, 200)
  assert.deepEqual(m.attention.anomalous, [])
})

/* ── Ralenti prolongado ── */

test("el dia con motor puesto mas de 2 h sin moverse va a su seccion", () => {
  const m = modelo(
    [
      fila({ fecha: "2026-10-01", minutos_ralenti: 200, paquetes: 100 }),
      fila({ fecha: "2026-10-02", minutos_ralenti: 60, paquetes: 100 }),
    ],
    "2026-10-01",
    "2026-10-02",
  )

  assert.equal(RALENTI_PROLONGADO_MIN, 120)
  assert.equal(m.attention.prolongedIdle.length, 1)
  assert.equal(m.attention.prolongedIdle[0].fecha, "2026-10-01")
  assert.equal(m.attention.prolongedIdle[0].minutosRalenti, 200)
})

test("el ralenti es una seccion aparte, no un dia sacado del detalle", () => {
  const m = modelo([fila({ minutos_ralenti: 300, paquetes: 100 })])

  assert.equal(m.detail.length, 1)
  assert.equal(m.attention.prolongedIdle.length, 1)
})

/* ── La ignicion que no se apaga nunca ── */

const sensor = {
  device_id: 1,
  vehiculo: "Sensor de cerradura",
  paquetes: 1440,
  minutos_movimiento: 0,
}

test("24 h de motor con cero km no es ralenti: es la ignicion pegada", () => {
  const m = modelo([
    { ...sensor, fecha: "2026-10-01", km_gps: 0, minutos_motor: 1440, minutos_ralenti: 1440 },
  ])

  assert.deepEqual(m.attention.prolongedIdle, [])
  assert.equal(m.attention.stuckIgnition.length, 1)
})

test("el ralenti de un vehiculo que SI trabajo ese dia se sigue contando", () => {
  const m = modelo([
    {
      ...sensor,
      fecha: "2026-10-01",
      km_gps: 400,
      minutos_motor: 900,
      minutos_movimiento: 600,
      minutos_ralenti: 300,
    },
  ])

  assert.equal(m.attention.prolongedIdle.length, 1)
  assert.deepEqual(m.attention.stuckIgnition, [])
})

/* ── Totales y orden ── */

test("las filas se ordenan por kilometraje, la que mas anduvo primero", () => {
  const m = modelo([
    fila({ device_id: 1, vehiculo: "Poco", km_gps: 10 }),
    fila({ device_id: 2, vehiculo: "Mucho", km_gps: 900 }),
    fila({ device_id: 3, vehiculo: "Medio", km_gps: 400 }),
  ])

  assert.deepEqual(
    m.rows.map((f) => f.label),
    ["Mucho", "Medio", "Poco"],
  )
})

test("el promedio de los que anduvieron no cuenta a los quietos como cero", () => {
  const m = modelo([
    fila({ device_id: 1, km_gps: 300, paquetes: 100 }),
    fila({ device_id: 2, km_gps: 100, paquetes: 100 }),
    fila({ device_id: 3, km_gps: 0, paquetes: 100 }),
  ])

  assert.equal(m.totals.totalKm, 400)
  assert.equal(m.totals.assets, 3)
  assert.equal(m.totals.moved, 2)
  // 200 sobre los dos que se movieron; sobre los tres daria 133.
  assert.equal(m.totals.averageMovedKm, 200)
  assert.ok(Math.abs(m.totals.averageKm - 133.33) < 0.05)
})

test("la fila de la flota suma todos los vehiculos de ese dia", () => {
  const m = modelo(
    [
      fila({ device_id: 1, fecha: "2026-10-01", km_gps: 100 }),
      fila({ device_id: 2, fecha: "2026-10-01", km_gps: 200 }),
      fila({ device_id: 1, fecha: "2026-10-02", km_gps: 50 }),
    ],
    "2026-10-01",
    "2026-10-02",
  )

  assert.deepEqual(
    m.fleetKmPerDay.map((d) => d.km),
    [300, 50],
  )
  assert.deepEqual(
    m.fleetKmPerDay.map((d) => d.vehiculos),
    [2, 1],
  )
})

test("una fila fuera del periodo pedido no entra", () => {
  const m = modelo([
    fila({ fecha: "2026-10-01", km_gps: 100 }),
    fila({ fecha: "2026-10-05", km_gps: 999 }),
  ])

  assert.equal(m.totals.totalKm, 100)
})

/* ── Direcciones ── */

test("se toma la primera salida y la ultima llegada del periodo", () => {
  const m = modelo(
    [
      fila({ fecha: "2026-10-01", direccion_ini: "Patio Maipú", direccion_fin: "Rancagua" }),
      fila({
        fecha: "2026-10-02",
        direccion_ini: "Rancagua",
        direccion_fin: "Puerto San Antonio",
      }),
    ],
    "2026-10-01",
    "2026-10-02",
  )

  assert.equal(m.rows[0].primeraDireccion, "Patio Maipú")
  assert.equal(m.rows[0].ultimaDireccion, "Puerto San Antonio")
})

test("una direccion que el cache no resolvio queda en null, no en texto vacio", () => {
  const m = modelo([fila({ direccion_ini: null, direccion_fin: undefined })])

  assert.equal(m.detail[0].direccionInicio, null)
  assert.equal(m.detail[0].direccionFin, null)
})

/* ── Observaciones ── */

test("la observacion distingue el que reporto quieto del que no reporto", () => {
  const m = modelo([
    fila({ device_id: 1, km_gps: 100, paquetes: 100 }),
    fila({ device_id: 2, km_gps: 0, paquetes: 100 }),
  ])

  assert.ok(buildObservations(m).join(" ").includes("reportó sin moverse"))
})

test("se avisa que el dia en curso todavia no cerro", () => {
  const m = modelo([fila({ parcial: true })])

  assert.ok(buildObservations(m).join(" ").includes("todavía no cerró"))
})

test("los saltos descartados se informan, no se callan", () => {
  const m = modelo([fila({ saltos_descartados: 4 })])

  assert.ok(buildObservations(m).join(" ").includes("4 saltos de posición imposibles"))
})

test("la ignicion pegada se dice en vez de descartarla en silencio", () => {
  const m = modelo([
    { ...sensor, fecha: "2026-10-01", km_gps: 0, minutos_motor: 1440, minutos_ralenti: 1440 },
  ])

  assert.ok(buildObservations(m).join(" ").includes("ignición encendida"))
})

test("sin datos lo dice y no inventa ceros", () => {
  assert.deepEqual(buildObservations(modelo([])), [
    "No hay vehículos con datos en el período consultado.",
  ])
})

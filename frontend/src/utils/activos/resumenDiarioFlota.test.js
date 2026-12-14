import { strict as assert } from "node:assert"
import { test } from "node:test"

import {
  diasDelPeriodo, filasDelResumen, motivoDePeriodo, nombreCorto, tituloDelResumen, totalesDelResumen,
} from "./resumenDiarioFlota.js"

const A = { id: "asset-190", dbId: 190, vehiculo: "TKVT91-404 - PUERTA" }
const B = { id: "asset-169", dbId: 169, vehiculo: "VPBT59 - 416 - PUERTA" }
const idDe = (a) => a.dbId

test("el periodo: dias contados con los dos extremos, y el tope", () => {
  assert.equal(diasDelPeriodo("2026-12-01", "2026-12-14"), 14)
  assert.equal(diasDelPeriodo("2026-12-13", "2026-12-13"), 1)
  assert.equal(diasDelPeriodo("2026-12-14", "2026-12-01"), 0)
  assert.equal(motivoDePeriodo("2026-06-18", "2026-12-14"), "")
  assert.equal(diasDelPeriodo("2026-06-17", "2026-12-14"), 181)
  assert.equal(motivoDePeriodo("2026-06-17", "2026-12-14"), "El periodo máximo es 180 días")
})

test("el titulo dice el periodo en dd-mm-aaaa y el vehiculo como en Flota", () => {
  // Como llega de la API: el nombre en `vehiculo`, la patente vacia.
  const real = { id: "asset-190", vehiculo: "TKVT91-404 - PUERTA", patente: "" }
  assert.equal(nombreCorto(real), "TKVT91-404 - PUERTA")
  assert.equal(nombreCorto({ vehiculo: "Camión 1", patente: "ABCD11" }), "Camión 1 · ABCD11")
  assert.equal(nombreCorto({ vehiculo: "ABCD11", patente: "ABCD11" }), "ABCD11")
  assert.equal(nombreCorto({ imei: "865124072257688" }), "865124072257688")
  assert.notEqual(nombreCorto({}), "")
  assert.doesNotMatch(nombreCorto({ vehiculo: "X" }), /Sin patente/)
  assert.equal(tituloDelResumen("2026-12-07", "2026-12-13", [real]), "Resumen del 07-12-2026 al 13-12-2026 · TKVT91-404 - PUERTA")
  assert.equal(tituloDelResumen("2026-12-01", "2026-12-14", [real, real, real]), "Resumen del 01-12-2026 al 14-12-2026 · 3 vehículos")
})

test("una fila por vehiculo y dia; los totales son la suma, en formato chileno", () => {
  const dias = [
    { device_id: 190, fecha: "2026-12-12", km_gps: 1234.4, minutos_movimiento: 600, paquetes: 1500, ts_ini: "2026-12-12T11:00:00Z", ts_fin: "2026-12-12T23:00:00Z" },
    { device_id: 190, fecha: "2026-12-13", km_gps: 718.0, minutos_movimiento: 70, paquetes: 900 },
    { device_id: 169, fecha: "2026-12-13", km_gps: 1051.5, minutos_movimiento: 5, paquetes: 12 },
    { device_id: 999, fecha: "2026-12-13", km_gps: 50, paquetes: 1 },
  ]
  const filas = filasDelResumen(dias, [A, B], idDe)
  assert.deepEqual(filas.map((f) => f.id), ["190-2026-12-12", "190-2026-12-13", "169-2026-12-13"])
  assert.equal(filas[0].dateLabel, "12-12-2026")
  assert.equal(filas[0].distanceLabel, "1.234 km")
  assert.equal(filas[0].pointsLabel, "1.500 pts")
  assert.equal(filas[0].movingLabel, "10 h")
  assert.equal(filas[1].movingLabel, "1 h 10 min")
  const t = totalesDelResumen(filas)
  assert.equal(t.km, 1234.4 + 718 + 1051.5)
  assert.equal(t.kmLabel, "3.004 km")
  assert.equal(t.puntosLabel, "2.412")
  assert.equal(t.vehiculos, 2)
  assert.equal(t.dias, 2)
})

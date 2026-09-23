import assert from "node:assert/strict"
import test from "node:test"

import { mapearPosicion } from "./apiTelemetryStream.js"
import { getCellValue } from "../utils/activos/fleetTelemetryColumns.js"

/*
 * El caso real: de 11 equipos activos, tres mostraban "0,0 V" y ninguno
 * tenia la bateria baja -- simplemente no reportan voltaje. `Number(null)`
 * es 0 y pasa `Number.isFinite`, asi que el dato que falta se volvia un
 * dato que vale cero. Para un menu que usa el voltaje como senal de
 * sospecha, eso es exactamente la lectura equivocada.
 */
const SIN_NADA = {
  imei: "999",
  ts: "2026-09-23T14:00:00Z",
  online: true,
  ext_voltage: null,
  fuel_level: null,
  sats: null,
  gsm_signal: null,
  speed: null,
  io_extra: {},
}

test("lo que el equipo no reporta no vale cero", () => {
  const a = mapearPosicion(SIN_NADA, "a1")

  assert.equal(a.canBatteryVoltage, null, "voltaje")
  assert.equal(a.fuelPercent, null, "combustible")
  assert.equal(a.gpsSatellites, null, "satelites")
  assert.equal(a.gpsSignal, null, "senal")
  assert.equal(a.canRpm, null, "rpm")
  assert.equal(a.canEngineTemp, null, "temperatura")
  assert.equal(a.canFuelRate, null, "caudal")
  assert.equal(a.canOilPressure, null, "presion de aceite")
  assert.equal(a.canDtcCount, null, "fallas DTC")
})

test("y la celda lo dice en vez de mostrar un cero", () => {
  const a = mapearPosicion(SIN_NADA, "a1")

  assert.equal(getCellValue(a, { key: "canBatteryVoltage" }), "-")
  assert.equal(getCellValue(a, { key: "combustible" }), "-")
  assert.equal(getCellValue(a, { key: "gpsSatellites" }), "-")
})

test("un cero de verdad sigue siendo cero", () => {
  // Esto es lo que hace peligrosa la correccion: si se pasa de largo,
  // desaparece el dato legitimo. Un tanque vacio y un equipo sin sensor de
  // combustible son cosas distintas y las dos tienen que verse.
  const a = mapearPosicion(
    { ...SIN_NADA, ext_voltage: 0, fuel_level: 0, sats: 0, speed: 0, gsm_signal: 0 },
    "a1",
  )

  assert.equal(a.canBatteryVoltage, 0)
  assert.equal(a.fuelPercent, 0)
  assert.equal(a.gpsSatellites, 0)
  assert.equal(a.gpsSignal, 0)
  assert.equal(getCellValue(a, { key: "canBatteryVoltage" }), "0 V")
  assert.equal(getCellValue(a, { key: "combustible" }), "0%")
})

test("sin velocidad no dice 'null km/h' ni inventa 0 km/h", () => {
  const a = mapearPosicion(SIN_NADA, "a1")

  assert.equal(a.speed, null)
  assert.equal(a.velocidad, "-")
})

test("un equipo sin CAN no revienta el resumen", () => {
  // `canRpm.toLocaleString()` sobre null tiraba TypeError.
  const a = mapearPosicion(SIN_NADA, "a1")

  assert.equal(a.canSummary, "Sin datos CAN")
})

test("con CAN parcial se muestra lo que hay y se marca lo que no", () => {
  const a = mapearPosicion({ ...SIN_NADA, io_extra: { can_engine_rpm: 1450 } }, "a1")

  assert.match(a.canSummary, /RPM 1\.450/)
  assert.match(a.canSummary, /- C/)
})

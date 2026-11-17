import assert from "node:assert/strict"
import test from "node:test"

import { buildTerminalRow, createInitialTerminalLogs } from "./fleetTerminalRows.js"

test("terminal telemetry rows expose the same realtime GPS and CAN variables", () => {
  const row = buildTerminalRow({
    id: "pulse-1",
    type: "report",
    source: "RX Pulse",
    time: "12:00:00",
    message: "PULSE moving · 42 km/h · -33.450000, -70.660000",
    payload: {
      estado: "moving",
      speed: 42,
      lat: -33.45,
      lng: -70.66,
      combustibleNivel: 54,
      satellites: 11,
      gpsSignal: 88,
      odometer: 12345.6,
      engineHours: 840.5,
      engineHoursDaily: 6.25,
      rpm: 2150,
      temperaturaMotor: 91,
      batteryVoltage: 13.8,
      engineLoad: 63,
      throttle: 22,
      fuelRate: 7.4,
      fuelUsed: 18.2,
      oilPressure: 42,
      adBlueLevel: 76,
      ignition: true,
      digitalInput1: 1,
      digitalInput2: 0,
    },
  })
  const details = Object.fromEntries(
    row.telemetryDetails.map((detail) => [detail.key, detail.value]),
  )

  assert.equal(row.isTelemetry, true)
  assert.equal(details.combustible, "54%")
  // "Encendido" y no "true": el valor crudo del protocolo no es una
  // palabra, y esta columna la lee gente que mira una flota.
  assert.equal(details.ignition, "Encendido")
  assert.equal(details.gpsSatellites, "11 sat")
  assert.equal(details.gpsSignal, "88%")
  assert.equal(details.odometro, "12.345,6 km")
  assert.equal(details.horometroTotal, "840,5 h")
  assert.equal(details.horometroDiario, "6,3 h")
  assert.equal(details.canRpm, "2.150 rpm")
  assert.equal(details.canEngineTemp, "91 C")
  assert.equal(details.canBatteryVoltage, "13,8 V")
  assert.equal(details.canEngineLoad, "63%")
  assert.equal(details.canThrottle, "22%")
  assert.equal(details.canFuelRate, "7,4 L/h")
  assert.equal(details.canFuelUsed, "18,2 L")
  assert.equal(details.canOilPressure, "42 psi")
  assert.equal(details.canAdBlueLevel, "76%")
  assert.equal(details.digitalInput1, "Activa")
  assert.equal(details.digitalInput2, "Inactiva")
})

/*
 * EL TERMINAL NO FABRICA NINGUNA LINEA.
 *
 * Hasta el 26-10-2026, con el historial vacio esto llamaba a
 * `createSimulatedHistory`, que inventaba siete lineas --un «TCP
 * connected», un reporte con `(GpsValid=True)` escrito a mano y un
 * «(CommandResult=OK) (Message=Tracker accepted command)» de un comando
 * que nadie mando-- estampadas con la hora de AHORA. La prop que lo
 * encendia venia en `true` por defecto y `ActivosView` no la pasaba, asi
 * que estaba encendida en produccion.
 *
 * La prueba es que el vacio SEA vacio: un registro que inventa lineas es
 * peor que uno vacio.
 */
test("sin historial no se fabrica ninguna linea", () => {
  assert.deepEqual(createInitialTerminalLogs({ history: [] }), [])
  assert.deepEqual(createInitialTerminalLogs({}), [])
})

test("con historial se devuelven sus lineas y nada mas", () => {
  const logs = createInitialTerminalLogs({
    history: [{ type: "report", source: "RX Pulse", message: "PULSE detenido · 0 km/h · -, -" }],
  })

  assert.equal(logs.length, 1, "una lectura, una linea")
  assert.match(logs[0].message, /^PULSE/, "y es la que se le paso")
})

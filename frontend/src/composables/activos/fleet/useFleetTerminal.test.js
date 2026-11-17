/**
 * El terminal de un equipo.
 *
 * Existe por un defecto concreto: `getCurrentDateLabel` llamaba a
 * `formatearFecha` sin importarlo, del barrido del formateador de hora unico.
 * El build no se queja --es un identificador libre, no un import roto-- y el
 * error solo aparece al usar el terminal, asi que salio a produccion.
 *
 * Se entra por los pulsos de telemetria y con un timestamp INVALIDO a
 * proposito: con una fecha buena, la etiqueta sale de `formatLastReportTitle` y
 * `getCurrentDateLabel` no se llama nunca. El respaldo es justo el camino que
 * estaba roto.
 */

import assert from "node:assert/strict"
import test from "node:test"

import { useFleetTerminal } from "./useFleetTerminal.js"

test("un pulso sin fecha usable se anota con la fecha y hora de ahora", () => {
  const terminal = useFleetTerminal()
  const activo = { id: 42, imei: "860000000000001", nombre: "Camión 12" }

  terminal.openTerminalModal(activo)

  assert.doesNotThrow(
    () => terminal.appendTelemetryPulses([{ id: 42, timestamp: "no-es-una-fecha", estado: "detenido" }]),
    "anotar un pulso no puede romper el terminal",
  )

  const historia = terminal.terminalHistory.value

  assert.equal(historia.length, 1, "quedo anotada la linea")

  const linea = historia[0]

  assert.match(linea.date, /\d{2}-\d{2}-\d{4}/, `fecha rara: ${linea.date}`)
  assert.match(linea.time, /^\d{2}:\d{2}/, `hora rara: ${linea.time}`)
})

test("con fecha valida la linea trae la hora de Chile en 24 horas", () => {
  const terminal = useFleetTerminal()

  terminal.openTerminalModal({ id: 7, imei: "860000000000002" })
  terminal.appendTelemetryPulses([
    { id: 7, timestamp: "2026-09-28T23:41:00-03:00", estado: "en movimiento", speed: 62 },
  ])

  const linea = terminal.terminalHistory.value[0]

  assert.match(linea.time, /^23:41/, `la hora no es la de Chile en 24 h: ${linea.time}`)
})

/*
 * LA MISMA LECTURA NO SE DIBUJA DOS VECES.
 *
 * Desde el 26-10-2026 el terminal precarga las ultimas lecturas
 * guardadas y despues sigue en vivo, y las dos fuentes SE SOLAPAN: el
 * equipo puede reportar justo mientras se piden las ultimas cincuenta.
 * Sin deduplicar, esa lectura aparece dos veces, y una linea repetida en
 * un registro de paquetes es peor que una faltante -- se lee como que el
 * equipo mando el paquete dos veces.
 *
 * Se deduplica por la MARCA de la lectura y no por el id, que es local y
 * distinto en cada camino.
 */
test("una lectura con la misma marca no se anota dos veces", () => {
  const terminal = useFleetTerminal()
  const activo = { id: 9, imei: "860000000000003" }
  const pulso = { id: 9, timestamp: "2026-10-26T10:00:00-03:00", estado: "detenido" }

  terminal.openTerminalModal(activo)
  terminal.appendTelemetryPulses([pulso])
  terminal.appendTelemetryPulses([pulso])

  assert.equal(terminal.terminalHistory.value.length, 1, "quedo una sola linea")
})

test("dos lecturas distintas se anotan las dos", () => {
  const terminal = useFleetTerminal()

  terminal.openTerminalModal({ id: 10, imei: "860000000000004" })
  terminal.appendTelemetryPulses([
    { id: 10, timestamp: "2026-10-26T10:00:00-03:00", estado: "detenido" },
    { id: 10, timestamp: "2026-10-26T10:01:00-03:00", estado: "en movimiento" },
  ])

  assert.equal(terminal.terminalHistory.value.length, 2, "quedaron las dos")
})

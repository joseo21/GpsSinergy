/*
 * UNA FILA DEL HISTORIAL TIENE FIX (11-12-2026): /api/history e
 * /internal/history filtran por `gps_valid` y no lo devuelven. Antes cada
 * punto salia «Sin fix» y la velocidad maxima del itinerario y del informe de
 * recorrido decia 0 km/h.
 */
import { test } from "node:test"
import { strict as assert } from "node:assert"

import { puntoDeHistorial } from "./apiTelemetryStream.js"
import { getMaxSpeedInfo, tieneFixValido } from "../utils/reports/execution/assetReportRenderModelUtils.js"

const fila = (speed, extra = {}) => ({ ts: "2026-12-10T15:00:00Z", lat: -33.45, lon: -70.66, speed, angle: 0, ...extra })

test("una fila sin gps_valid (como la manda la API) tiene fix", () => {
  const p = puntoDeHistorial(fila(80), { activoId: "asset-1", imei: "860000000000001", patente: "ABCD11" })
  assert.equal(p.gpsFix, "Fix 3D")
  assert.ok(tieneFixValido(p))
  assert.equal(p.deviceId, "860000000000001")
})

test("si alguna vez viene gps_valid = false, se respeta", () => {
  assert.equal(puntoDeHistorial(fila(80, { gps_valid: false }), { activoId: "asset-1" }).gpsFix, "Sin fix")
})

test("la velocidad maxima de puntos del historial no es 0", () => {
  const puntos = [fila(20), fila(103), fila(50)].map((f) => puntoDeHistorial(f, { activoId: "asset-1", imei: "1" }))
  assert.equal(getMaxSpeedInfo(puntos)?.speed, 103)
})

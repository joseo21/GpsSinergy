import assert from "node:assert/strict"
import test from "node:test"

import { destinoDeAlerta, leidasHastaAhora, noLeida, notificacionesDe, rotuloDeTipo } from "./notificaciones.js"

const A = (id, emitida, extra = {}) => ({ id, emitida, inicio: emitida, equipoId: 85, reglaId: 3, reglaNombre: "Exceso 100", tipo: "exceso_velocidad", equipo: "SCLK84", estado: "sin_atender", ...extra })

test("no leida: emitida despues de lo leido; sin marca, todas", () => {
  assert.equal(noLeida(A(1, "2026-12-30T12:00:00Z"), "2026-12-30T11:00:00Z"), true)
  assert.equal(noLeida(A(1, "2026-12-30T10:00:00Z"), "2026-12-30T11:00:00Z"), false)
  assert.equal(noLeida(A(1, "2026-12-30T10:00:00Z"), null), true)
})

test("el destino abre la Bandeja con el vehiculo, el grupo del dia de CHILE y la pestaña de su estado", () => {
  // 01:30 UTC del 31 son las 22:30 del 30 en Chile (verano, UTC-3).
  const d = destinoDeAlerta(A(1, "2026-12-31T01:30:00Z", { equipoId: "asset-85", estado: "cerrada" }), "company-001")
  assert.deepEqual(d, { path: "/app/company-001/alertas", query: { equipo: "85", grupo: "85|3|2026-12-30", pestana: "attended" } })
})

test("las notificaciones: sin historicas, de la mas nueva, con tipo en castellano y el vehiculo", () => {
  const n = notificacionesDe([
    A(1, "2026-12-30T10:00:00Z"), A(2, "2026-12-30T12:00:00Z", { patente: "SCLK-84" }), A(3, "2026-12-30T13:00:00Z", { historica: true }),
  ], { leidasHasta: "2026-12-30T11:00:00Z", empresa: "company-001", ahora: Date.parse("2026-12-30T12:10:00Z") })
  assert.deepEqual(n.map((x) => x.id), ["2", "1"])
  assert.equal(n[0].tipo, "Exceso de velocidad")
  assert.equal(n[0].activo, "SCLK84 · SCLK-84")
  assert.equal(n[0].haceS, 600)
  assert.deepEqual(n.map((x) => x.noLeida), [true, false])
  assert.equal(rotuloDeTipo("desconocido"), "Alerta")
})

test("marcar como leido guarda la mas nueva o ahora", () => {
  const ahora = new Date("2026-12-30T12:00:00Z")
  assert.equal(leidasHastaAhora([A(1, "2026-12-30T13:00:00Z")], ahora), "2026-12-30T13:00:00.000Z")
  assert.equal(leidasHastaAhora([], ahora), "2026-12-30T12:00:00.000Z")
})

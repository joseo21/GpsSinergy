import { strict as assert } from "node:assert"
import { test } from "node:test"

import { estadoDeGrupo, grupoComoAlarma, rotuloDeEstado } from "./grupoComoAlarma.js"

const alerta = {
  id: "41", reglaNombre: "Exceso 100", tipo: "exceso_velocidad", nivel: "advertencia", estado: "sin_atender",
  patente: "SSGY01", equipo: "Camioneta SsangYong", inicio: "2026-11-18T13:00:00Z", duracionS: 180,
  deteccionS: 40, posicion: { lat: -33.45678, lng: -70.65432 },
  detalle: { vel_max: 112, limite_kmh: 100, exceso_max_kmh: 12, gravedad: "moderado" },
}
const suelto = { clave: "7|1|2026-11-18", equipoId: 7, patente: "SSGY01", equipo: "Camioneta SsangYong",
  reglaId: 1, reglaNombre: "Exceso 100", tipo: "exceso_velocidad", dia: "2026-11-18", cuantas: 1, pendientes: 1,
  peorNivel: 2, ultima: "2026-11-18T13:00:00Z", alerta }
const varios = { ...suelto, clave: "7|1|2026-11-17", cuantas: 5, pendientes: 2, alerta: null,
  velMaxKmh: 131, limiteKmh: 100, peorExcesoKmh: 31, duracionTotalS: 900, peorNivel: 3 }

test("un grupo de una alerta se dibuja como la alerta, con nuestras frases", () => {
  const f = grupoComoAlarma(suelto, { empresa: "Transportes San Pedro" })
  assert.equal(f.title, "Exceso 100")
  // El vehiculo como en Flota, con la patente debajo (20-11-2026).
  assert.equal(f.assetPlate, "Camioneta SsangYong")
  assert.equal(f.assetName, "SSGY01")
  const sinPatente = grupoComoAlarma({ ...suelto, patente: "", alerta: { ...alerta, patente: "" } })
  assert.equal(sinPatente.assetPlate, "Camioneta SsangYong")
  assert.equal(sinPatente.assetName, "", "sin patente no se escribe nada debajo")
  assert.equal(f.type, "speeding")
  assert.equal(f.severityLabel, "Advertencia")
  assert.equal(f.attentionLabel, "Sin iniciar")
  assert.match(f.episodeDisplay.measurement, /112 km\/h · límite 100 · \+12 km\/h · moderado/)
  assert.equal(f.episodeDisplay.duration, "3 min")
  assert.equal(f.episodeDisplay.detection, "Detectada al cerrar")
  assert.equal(f.companyName, "Transportes San Pedro")
})

test("la ubicación sale del caché de direcciones, y mientras tanto lo dice", () => {
  assert.equal(grupoComoAlarma(suelto).location, "Buscando dirección…")
  const dir = new Map([["-334568,-706543", "Av. Libertador Bernardo O'Higgins, Santiago"]])
  assert.equal(grupoComoAlarma(suelto, { direcciones: dir }).location, "Av. Libertador Bernardo O'Higgins, Santiago")
  assert.equal(grupoComoAlarma(varios).location, "Varios lugares", "un grupo de varias no tiene UN lugar")
})

test("un grupo de varias dice lo peor y su nivel más grave", () => {
  const f = grupoComoAlarma(varios)
  assert.equal(f.severityLabel, "Crítica")
  assert.match(f.episodeDisplay.measurement, /máx 131 km\/h · límite 100 · el peor \+31 km\/h/)
  assert.equal(f.episodeDisplay.duration, "15 min en total")
  assert.equal(f.cuantas, 5)
})

test("el estado: el del filtro, o mezclado con las dos cuentas", () => {
  assert.equal(estadoDeGrupo(varios, null, "en_curso"), "in-progress")
  assert.equal(estadoDeGrupo(varios, null, ""), "mixed")
  assert.equal(rotuloDeEstado("mixed", varios), "2 pendientes · 3 atendidas")
  assert.equal(estadoDeGrupo({ ...varios, pendientes: 0 }, null, ""), "attended")
})

test("una alerta que se supo tarde dice cuánto después", () => {
  assert.equal(grupoComoAlarma({ ...suelto, alerta: { ...alerta, deteccionS: 5400 } }).episodeDisplay.detection,
    "Supo 1 h 30 min después")
})

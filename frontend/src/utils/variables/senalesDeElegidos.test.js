import assert from "node:assert/strict"
import test from "node:test"

import { enCuantos, senalesDeElegidos } from "./senalesDeElegidos.js"

const equipos = [
  { deviceId: 3, lecturas: 0, senales: [] },
  { deviceId: 5, lecturas: 30, senales: ["speed", "ignition", "can_engine_rpm", "115"] },
  { deviceId: 6, lecturas: 30, senales: ["speed", "ignition"] },
  { deviceId: 7, lecturas: 30, senales: ["speed", "dallas_temp_1"] },
  { deviceId: 9, lecturas: 30, senales: ["speed"] },
]
const meta = { speed: { etiqueta: "Velocidad", grupo: "gps" }, can_engine_rpm: { etiqueta: "Vueltas del motor (CAN)", grupo: "motor" } }
const grupos = [{ id: "gps", nombre: "GPS" }, { id: "motor", nombre: "Motor y CAN" }, { id: "otras", nombre: "Otras" }]

test("con modelos distintos y con y sin CAN no queda vacio: es la UNION, con cuantos la tienen", () => {
  const r = senalesDeElegidos(equipos, [3, 5, 6, 7], meta, grupos)
  assert.equal(r.total, 4)
  assert.equal(r.sinLecturas, 1)
  const todas = r.grupos.flatMap((g) => g.senales)
  assert.deepEqual(todas.map((s) => [s.nombre, s.cuantos]).sort(),
    [["can_engine_rpm", 1], ["dallas_temp_1", 1], ["ignition", 2], ["speed", 3]])
  assert.equal(todas.find((s) => s.nombre === "speed").etiqueta, "Velocidad")
  assert.ok(!todas.some((s) => s.nombre === "115"), "un numero crudo no se ofrece")
})

test("la frase dice en cuantos esta", () => {
  const r = senalesDeElegidos(equipos, [5, 6, 7, 9], meta, grupos)
  const speed = r.grupos.flatMap((g) => g.senales).find((s) => s.nombre === "speed")
  assert.equal(enCuantos(speed), "en los 4")
  const rpm = r.grupos.flatMap((g) => g.senales).find((s) => s.nombre === "can_engine_rpm")
  assert.equal(enCuantos(rpm), "disponible en 1 de 4 vehículos")
})

test("los ids pueden venir como texto o numero", () => {
  assert.equal(senalesDeElegidos(equipos, ["5", "6"], meta, grupos).total, 2)
})

/*
 * «VARIABLES DISPONIBLES VACIO CON VEHICULOS ELEGIDOS» (tanda 6, 22-12-2026).
 *
 * Una variable sobre cuatro vehiculos: de dos modelos (FMC130 y FMC650), con y
 * sin CAN, y el PRIMERO SIN LECTURAS en 30 dias --como `estado_vehiculo` en
 * produccion, cuyo primer equipo no reporta desde el 07-10--. Antes el panel
 * arrancaba en ese primero y salia vacio. Ahora arranca en «los 4 vehiculos
 * elegidos», con lo que mandan juntos y en cuantos esta cada señal.
 * En 1.440, 1.024, zoom 125/150 % y telefono.
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
const VARIABLE = {
  id: 1, clave: "estado_vehiculo", etiqueta: "Estado del vehículo", unidad: "", activa: true,
  formula: 'out["estado_vehiculo"] = "Apagado" if var["speed"] == 0 else "En marcha"',
  alcance: "equipos", modelos: [], equipos: [41, 85, 109, 999], destino: "informe", versiones: 1,
  actualizadoPor: "Plataforma", mostrarEnDetalle: true, tabla: null,
}
const META = {
  speed: { etiqueta: "Velocidad", grupo: "gps" }, odometer_m: { etiqueta: "Odómetro", grupo: "gps" },
  can_total_fuel_used: { etiqueta: "Combustible total (CAN)", grupo: "combustible" },
  dallas_temp_1: { etiqueta: "Sonda de carga 1", grupo: "temperatura" },
  digital_input_1: { etiqueta: "Entrada digital 1", grupo: "entradas" },
}

const nav = await firefox.launch()
const errores = []
for (const [nombre, w, h, dpr] of ANCHOS) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, locale: "es-CL" })
  const p = await ctx.newPage()
  p.on("pageerror", (e) => errores.push(`${nombre}: ${e}`))
  await ctx.route("**/*", async (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", async (r) => {
    const q = r.request()
    const u = new URL(q.url())
    const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
    const base = para(q.url(), q.postData())
    if (q.method() === "GET" && u.pathname === "/api/variables-calculadas") {
      return json({ ...base, variables: [VARIABLE], senales: META, grupos: [
        { id: "gps", nombre: "GPS y movimiento" }, { id: "motor", nombre: "Motor y CAN" },
        { id: "combustible", nombre: "Combustible" }, { id: "temperatura", nombre: "Temperatura" },
        { id: "entradas", nombre: "Entradas digitales" }, { id: "otras", nombre: "Otras" }] })
    }
    return json(base)
  })
  const go = () => p.goto(`${BASE}/app/company-001/configuracion/variables`, { waitUntil: "networkidle" })
  await go().catch(go)
  await p.locator("article", { hasText: "estado_vehiculo" }).first().waitFor({ timeout: 20000 })
  await p.getByRole("button", { name: "Editar estado_vehiculo" }).click()
  await p.waitForTimeout(800)
  const panel = p.locator('[data-prueba="senales-del-equipo"]').filter({ visible: true }).first()
  await panel.waitFor({ timeout: 10000 })
  assert.equal(await panel.locator('[data-prueba="panel-equipo"]').inputValue(), "__elegidos",
    `${nombre}: con varios elegidos el panel arranca en «los elegidos», no en el primero (que no reporta)`)
  const resumen = (await panel.locator('[data-prueba="elegidos-resumen"]').innerText()).replace(/\s+/g, " ")
  assert.match(resumen, /los 4 vehículos elegidos/)
  assert.match(resumen, /1 no reportó en los últimos 30 días/)
  const filas = panel.locator('[data-prueba="senal-de-elegidos"]')
  assert.ok(await filas.count() >= 5, `${nombre}: no queda vacio (${await filas.count()} señales)`)
  const velocidad = (await filas.filter({ hasText: "Velocidad" }).first().innerText()).replace(/\s+/g, " ")
  assert.match(velocidad, /disponible en 3 de 4 vehículos/, `la velocidad la mandan 3 de 4: «${velocidad}»`)
  const can = (await filas.filter({ hasText: "Combustible total (CAN)" }).first().innerText()).replace(/\s+/g, " ")
  assert.match(can, /disponible en 1 de 4 vehículos/, `el CAN lo manda 1: «${can}»`)
  // Un clic la inserta en el editor, como siempre.
  await filas.filter({ hasText: "Sonda de carga 1" }).first().click()
  await p.waitForTimeout(300)
  const script = await p.locator("textarea").filter({ visible: true }).first().inputValue()
  assert.ok(script.includes('var["dallas_temp_1"]'), "un clic la inserta")
  // Y elegir uno muestra sus valores, como antes.
  await panel.locator('[data-prueba="panel-equipo"]').selectOption("85")
  await p.waitForTimeout(800)
  assert.ok(await panel.getByText("Últimos 30 días").isVisible())
  assert.equal(await panel.locator('[data-prueba="elegidos-resumen"]').count(), 0, "con uno elegido, sus valores")
  const sinLecturas = await panel.locator('[data-prueba="panel-equipo"] option[value="41"]').innerText()
  assert.match(sinLecturas, /sin lecturas en 30 días/, "el que no reporta lo dice en el selector")
  console.log(`  ${nombre}: «${resumen.slice(0, 90)}…», velocidad «en 3 de 4», CAN «en 1 de 4»`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(errores, [], `errores de pagina: ${errores.join(" | ")}`)
console.log("OK variables_elegidos")

/*
 * AJUSTES AVANZADOS: LA PANTALLA DE SEBASTIAN GUARDA EXACTAMENTE LO MISMO
 * QUE LA ACTUAL (vista previa, 19-11-2026).
 *
 * Regla del usuario para cada pantalla de Configuracion que se copia: lo
 * que llega a la API desde la vista previa tiene que ser IDENTICO a lo que
 * manda la pantalla actual. Se hace el mismo cambio en las dos --dos campos,
 * revisar, confirmar-- y se comparan los cuerpos del PUT a
 * `/api/umbrales-informe`. Y despues: restablecer a fabrica en las dos, otra
 * vez el mismo cuerpo.
 *
 * Ademas, lo de su diseño que tiene que estar: sin la barra de solapas de
 * Configuracion, su «Revisar cambios» antes de guardar, la medicion en su
 * desplegable, y los anchos (1.920 a 1.024, zoom 125/150 % y telefono).
 *
 *     SPEC=avanzado_previa.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/avanzado_previa"
mkdirSync(SALIDA, { recursive: true })

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const errores = []
p.on("pageerror", (e) => errores.push(String(e)))
p.on("dialog", (d) => d.accept().catch(() => {}))
const puts = []
await ctx.route("**/*", async (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
await ctx.route("**/api/**", async (r) => {
  const q = r.request()
  const u = new URL(q.url())
  if (q.method() === "PUT" && u.pathname === "/api/umbrales-informe") {
    puts.push({ ruta: u.pathname + u.search, cuerpo: JSON.parse(q.postData() || "{}") })
  }
  return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(q.url(), q.postData())) })
})

const RUTAS = {
  actual: `${BASE}/app/company-001/configuracion/avanzado`,
  previa: `${BASE}/app/company-001/configuracion/avanzado-previa`,
}
const ir = async (url) => {
  const go = () => p.goto(url, { waitUntil: "networkidle" })
  await go().catch(go)
  await p.locator("[data-prueba='campo-margenVueltaC']").waitFor({ timeout: 15000 })
  await p.waitForTimeout(600)
}
const guardar = async () => {
  await p.locator("[data-prueba='avanzado-guardar']").click()
  await p.locator("[data-prueba='avanzado-revision']").waitFor({ timeout: 5000 })
  await p.locator("[data-prueba='avanzado-confirmar']").click()
  await p.waitForTimeout(1000)
}

// ── 1 · el mismo cambio en las dos pantallas ─────────────────────────
const cambiar = async (donde) => {
  await ir(RUTAS[donde])
  await p.locator("[data-prueba='campo-margenVueltaC']").fill("1.5")
  await p.locator("[data-prueba='campo-caidaPtsMin']").fill("8")
  await p.locator("[data-prueba='campo-fallaMarchaMin']").fill("45")
  await guardar()
  return puts.at(-1)
}
const a1 = await cambiar("actual")
const p1 = await cambiar("previa")
assert.ok(a1 && p1, "las dos pantallas mandan el PUT")
assert.deepEqual(p1, a1, `el MISMO cuerpo\n  actual ${JSON.stringify(a1?.cuerpo)}\n  previa ${JSON.stringify(p1?.cuerpo)}`)
assert.equal(p1.cuerpo.margenVueltaC, 1.5)
assert.equal(Object.keys(p1.cuerpo).length, 7, "la fila entera, los siete: el UPSERT pisa lo que falte")
console.log(`  cambiar tres campos: el mismo cuerpo (${JSON.stringify(p1.cuerpo)})`)

// ── 2 · restablecer a fábrica en las dos ────────────────────────────
// La API simulada contesta siempre los de fábrica, así que primero se
// cambia uno (si no, no hay nada que restablecer) y después «Restablecer».
const restablecer = async (donde) => {
  await ir(RUTAS[donde])
  await p.locator("[data-prueba='campo-cargaMinPts']").fill("12")
  await p.locator("[data-prueba='avanzado-restablecer']").click()
  await p.waitForTimeout(300)
  await p.locator("[data-prueba='campo-cargaVentanaMin']").fill("40")
  await guardar()
  return puts.at(-1)
}
const a2 = await restablecer("actual")
const p2 = await restablecer("previa")
assert.deepEqual(p2, a2, `restablecer y cambiar: el MISMO cuerpo\n  actual ${JSON.stringify(a2?.cuerpo)}\n  previa ${JSON.stringify(p2?.cuerpo)}`)
console.log("  restablecer a fábrica y cambiar uno: el mismo cuerpo")

// ── 3 · su diseño ───────────────────────────────────────────────────
await ir(RUTAS.previa)
assert.equal(await p.locator("[data-prueba^='configuracion-']").count(), 0, "sin la barra de solapas de Configuración")
assert.ok(!/CONFIGURACI[ÓO]N\s*·/i.test(await p.innerText("main")), "ni la volanta")
assert.equal(await p.locator("details.advanced-measurement").count(), 4, "la medición de cada grupo, en su desplegable")
assert.match(await p.innerText("main"), /Valores de fábrica/, "con su chip «Valores de fábrica»")
assert.ok(!/Guardado local/i.test(await p.innerText("body")), "y sin «Guardado local»: acá se guarda en la base")
await p.locator("[data-prueba='campo-margenVueltaC']").fill("2")
await p.locator("[data-prueba='avanzado-guardar']").click()
await p.locator("[data-prueba='avanzado-revision']").waitFor({ timeout: 5000 })
const revision = await p.innerText("[data-prueba='avanzado-revision']")
assert.match(revision, /0\.5/, "«Revisar cambios» dice el antes")
assert.match(revision, /\b2\b/, "y el después")
const antes = puts.length
await p.getByRole("button", { name: "Volver a editar" }).click()
await p.waitForTimeout(300)
assert.equal(puts.length, antes, "volver a editar no escribe nada")
await p.screenshot({ path: `${SALIDA}/1440.png` })
console.log("  su diseño: sin solapas, la medición plegada, revisar antes de guardar")

// ── 4 · anchos ──────────────────────────────────────────────────────
for (const [nombre, w, h] of [["1920", 1920, 1080], ["1440", 1440, 900], ["1366", 1366, 768], ["1280", 1280, 800],
                              ["1024", 1024, 768], ["1366-zoom125", 1093, 614], ["1366-zoom150", 911, 512], ["telefono", 390, 844]]) {
  await p.setViewportSize({ width: w, height: h })
  await ir(RUTAS.previa)
  const m = await p.evaluate(() => {
    const ancho = document.documentElement.clientWidth
    const fuera = [...document.querySelectorAll("main button, main input")].filter((b) => {
      const r = b.getBoundingClientRect()
      return r.width && (r.right > ancho + 1 || r.left < -1)
    }).length
    const g = document.querySelector("[data-prueba='avanzado-guardar']")?.getBoundingClientRect()
    return { desborde: document.documentElement.scrollWidth - ancho, fuera,
      guardar: !!g && g.bottom <= innerHeight + 1 && g.right <= ancho + 1 }
  })
  await p.screenshot({ path: `${SALIDA}/${nombre}.png` })
  console.log(`  ${nombre}: desborde ${m.desborde} px, controles fuera ${m.fuera}, «Guardar cambios» ${m.guardar ? "a la vista" : "NO"}`)
  assert.ok(m.desborde <= 0, `${nombre}: sin desborde`)
  assert.equal(m.fuera, 0, `${nombre}: ningún control fuera`)
  assert.ok(m.guardar, `${nombre}: «Guardar cambios» a la vista`)
}

assert.deepEqual(errores, [], `sin errores: ${errores.join(" | ")}`)
await nav.close()
console.log("OK avanzado_previa")

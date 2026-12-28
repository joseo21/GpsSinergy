/*
 * AJUSTES AVANZADOS: LA PANTALLA DE SEBASTIAN (definitiva desde el
 * 19-11-2026; fue `avanzado_previa.mjs` mientras convivió con la anterior y
 * ahí se midió que guardaban EXACTAMENTE lo mismo).
 *
 *   guardar        la fila ENTERA (los siete), con los valores escritos
 *   restablecer    vuelve a los de fábrica del SERVIDOR
 *   revisar        «Revisar cambios» antes de escribir; «Volver a editar»
 *                  no escribe
 *   salir          con cambios pregunta; sin cambios no
 *   su diseño      sin barra de solapas, la medición plegada
 *   anchos         1.920 a teléfono
 *
 *     SPEC=avanzado.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/avanzado"
mkdirSync(SALIDA, { recursive: true })

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const errores = []
p.on("pageerror", (e) => errores.push(String(e)))
const dialogos = []
let aceptar = true
p.on("dialog", (d) => {
  dialogos.push(d.message())
  ;(aceptar ? d.accept() : d.dismiss()).catch(() => {})
})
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

const RUTA = `${BASE}/app/company-001/configuracion/avanzado`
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

// ── 1 · guardar: la fila entera ─────────────────────────────────────
await ir(RUTA)
await p.locator("[data-prueba='campo-margenVueltaC']").fill("1,5")
await p.locator("[data-prueba='campo-caidaPtsMin']").fill("8")
await p.locator("[data-prueba='campo-fallaMarchaMin']").fill("45")
await guardar()
assert.deepEqual(puts.at(-1)?.cuerpo, {
  fallaRalentiPct: 90, fallaMarchaMin: 45, cargaMinPts: 10, cargaVentanaMin: 30,
  caidaMinPts: 10, caidaPtsMin: 8, margenVueltaC: 1.5,
}, `el PUT lleva los siete, con los tres cambiados: ${JSON.stringify(puts.at(-1)?.cuerpo)}`)
console.log("  guardar: la fila entera, con lo escrito")

// ── 2 · restablecer: los de fábrica del servidor ────────────────────
await ir(RUTA)
await p.locator("[data-prueba='campo-cargaMinPts']").fill("12")
await p.locator("[data-prueba='avanzado-restablecer']").click()
await p.waitForTimeout(300)
// Desde el 28-12-2026 pregunta antes (avanzado_cambios.mjs lo mide entero).
await p.locator("[role='dialog']").filter({ hasText: "Restablecer valores de fábrica" }).last().getByRole("button", { name: "Restablecer", exact: true }).click()
await p.waitForTimeout(300)
await p.locator("[data-prueba='campo-cargaVentanaMin']").fill("40")
await guardar()
assert.deepEqual(puts.at(-1)?.cuerpo, {
  fallaRalentiPct: 90, fallaMarchaMin: 30, cargaMinPts: 10, cargaVentanaMin: 40,
  caidaMinPts: 10, caidaPtsMin: 10, margenVueltaC: 0.5,
}, "restablecer vuelve a fábrica y se guarda con el cambio de después")
console.log("  restablecer: vuelve a los de fábrica")

// ── 2b · salir con cambios pregunta, sin cambios no ─────────────────
await ir(RUTA)
dialogos.length = 0
await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" }).catch(() => {})
await p.waitForTimeout(500)
assert.equal(dialogos.length, 0, "sin cambios, salir no pregunta")
await ir(RUTA)
await p.locator("[data-prueba='campo-margenVueltaC']").fill("3")
aceptar = false
// Se navega con el router de la aplicación (lo mismo que apretar el menú):
// es lo que dispara la protección al salir.
await p.evaluate(() => document.querySelector("#app").__vue_app__.config.globalProperties.$router.push("/app/company-001/activos")).catch(() => {})
await p.waitForTimeout(800)
aceptar = true
assert.ok(dialogos.some((m) => /sin guardar/i.test(m)), `con cambios, salir pregunta: ${dialogos.join(" | ")}`)
assert.ok(new URL(p.url()).pathname.endsWith("/avanzado"), "y si no se acepta, se queda")
console.log("  salir: con cambios pregunta, sin cambios no")

// ── 3 · su diseño ───────────────────────────────────────────────────
await ir(RUTA)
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
  await ir(RUTA)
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
console.log("OK avanzado")

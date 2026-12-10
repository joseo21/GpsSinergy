/* El visor del PDF: controles, alto sin recorte y pantalla completa. */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"
import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1600, height: 1000 } })
const p = await ctx.newPage()
const errores = []
p.on("pageerror", (e) => errores.push(String(e)))

await ctx.route("**/*", async (r) =>
  r.request().url().startsWith(BASE) ? r.continue() : r.abort())
await ctx.route("**/api/**", async (r) =>
  r.fulfill({ status: 200, contentType: "application/json",
              body: JSON.stringify(para(r.request().url())) }))

await p.goto(`${BASE}/app/company-001/informes`, { waitUntil: "networkidle" })
const tarjeta = p.locator("article, div")
  .filter({ has: p.getByText("Horas de motor y ralentí — informe profesional", { exact: true }) })
  .filter({ has: p.getByRole("button", { name: "Ejecutar" }) })
  .last()
await tarjeta.getByRole("button", { name: "Ejecutar" }).click()
await p.getByText("EJECUTAR INFORME").waitFor({ timeout: 20000 })
await p.locator('[data-prueba="generar"]').click()
await p.waitForFunction(() => {
    // «Exportar PDF» se ve desde que empieza el paso 2, DESHABILITADO hasta
    // que el informe esta listo (Ejecutar informe en dos pasos, 10-12-2026).
    const b = [...document.querySelectorAll("button")].find((x) => /^exportar pdf$/i.test(x.innerText.trim()))
    return b && !b.disabled && b.offsetParent !== null
  }, null, { timeout: 90000 })
await p.waitForTimeout(1500)

mkdirSync("/salida/visor", { recursive: true })
await p.screenshot({ path: "/salida/visor/normal.png" })

const controles = ["Ajustar al ancho", "100 %", "Abrir en pestaña nueva", "Descargar PDF", "Pantalla completa"]
for (const c of controles) {
  const n = await p.getByRole("button", { name: c, exact: true }).count()
  console.log(`  control "${c}": ${n ? "presente" : "FALTA"}`)
  assert.ok(n, `falta el control ${c}`)
}

/* El alto: no puede ser una fracción fija que recorte. */
const alto = await p.evaluate(() => {
  const f = document.querySelector('iframe[title="Vista previa del PDF"]')
  return f ? { iframe: Math.round(f.getBoundingClientRect().height), ventana: window.innerHeight } : null
})
console.log(`  alto del visor: ${alto.iframe}px de ${alto.ventana}px de ventana (${Math.round(100*alto.iframe/alto.ventana)}%)`)
assert.ok(alto.iframe > alto.ventana * 0.45, "el visor usa el alto disponible")

/* El zoom viaja en el # de la URL. */
const antes = await p.$eval('iframe[title="Vista previa del PDF"]', (f) => f.getAttribute("src"))
await p.getByRole("button", { name: "100 %", exact: true }).click()
await p.waitForTimeout(400)
const despues = await p.$eval('iframe[title="Vista previa del PDF"]', (f) => f.getAttribute("src"))
console.log(`  zoom cambia la URL: ${antes !== despues} (${String(despues).split("#")[1]})`)
assert.notEqual(antes, despues, "el zoom tiene que cambiar el #")

/* Pantalla completa y Esc. */
await p.getByRole("button", { name: "Pantalla completa", exact: true }).click()
await p.waitForTimeout(600)
const enCompleta = await p.evaluate(() => {
  const d = document.querySelector('[title="Vista previa del PDF"]')?.parentElement
  const r = d?.getBoundingClientRect()
  return { ancho: Math.round(r?.width || 0), ventana: window.innerWidth,
           nativa: Boolean(document.fullscreenElement) }
})
console.log(`  pantalla completa: ${enCompleta.ancho}px de ${enCompleta.ventana}px (API nativa: ${enCompleta.nativa})`)
await p.screenshot({ path: "/salida/visor/completa.png" })
assert.ok(enCompleta.ancho >= enCompleta.ventana * 0.98, "ocupa el ancho entero")

await p.keyboard.press("Escape")
await p.waitForTimeout(600)
const salio = await p.evaluate(() => {
  const d = document.querySelector('[title="Vista previa del PDF"]')?.parentElement
  return Math.round(d?.getBoundingClientRect().width || 0) < window.innerWidth * 0.98
})
console.log(`  Esc sale de pantalla completa: ${salio}`)
assert.ok(salio, "Esc tiene que cerrarla")

console.log(`  errores de página: ${errores.length ? errores : "ninguno"}`)
await nav.close()
assert.deepEqual(errores, [], "sin errores de página")
console.log("\n  OK: el visor funciona en Firefox real")

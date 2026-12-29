/*
 * LA BIBLIOTECA DE INFORMES ES UNA SOLA (19-11-2026).
 *
 * La pantalla Informes y la solapa Informes de Flota eran dos archivos
 * (`ReportsView.vue` y `FleetReportsPanel.vue`) que había que cambiar de a
 * dos. Ahora las dos usan `BibliotecaDeInformes.vue`. Lo que se mide es que
 * NINGUNA perdió nada:
 *
 *   las dos      el mismo componente, los mismos informes, Programados,
 *                Generados, Nuevo, Todos/Creados/Base, orden, páginas, y
 *                «Programar» en cada informe que abre la lista con ESE
 *                informe elegido
 *   Informes     su buscador propio
 *   Flota        el buscador es el de su cabecera (no hay dos), dice para
 *                cuántos activos genera, y arranca en «Recomendados para el
 *                perfil»
 *   anchos       se acomoda por SU ancho: el panel de 380 px y la página de
 *                1.920 a teléfono, sin desborde y con «Ejecutar» a la vista
 *
 *     SPEC=biblioteca.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { INFORMES, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/biblioteca"
mkdirSync(SALIDA, { recursive: true })

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const errores = []
p.on("pageerror", (e) => errores.push(String(e)))
await ctx.route("**/*", async (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
await ctx.route("**/api/**", async (r) =>
  r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(r.request().url(), r.request().postData())) }))

const ir = async (url) => {
  const go = () => p.goto(`${BASE}${url}`, { waitUntil: "networkidle" })
  await go().catch(go)
  await p.waitForTimeout(800)
}
const biblioteca = () => p.locator("[data-prueba='biblioteca-informes']").first()
const ejecutar = () => biblioteca().getByRole("button", { name: "Ejecutar" })
const lo = async () => {
  const b = biblioteca()
  return {
    ejecutar: await ejecutar().count(),
    programados: await b.getByRole("button", { name: "Programados" }).count(),
    generados: await b.getByRole("button", { name: "Generados" }).count(),
    nuevo: await b.getByRole("button", { name: "Nuevo" }).count(),
    solapas: (await b.locator("nav[aria-label='Tipo de informe'] > button").allInnerTexts()).map((t) => t.trim()),
    orden: await b.locator("select").nth(1).inputValue(),
    buscadorPropio: await b.locator("input[type=search]").count(),
  }
}

// ── 1 · Informes ────────────────────────────────────────────────────
await ir("/app/company-001/informes")
await biblioteca().waitFor({ timeout: 20000 })
const enInformes = await lo()
console.log(`  Informes: ${JSON.stringify(enInformes)}`)
assert.equal(enInformes.ejecutar, INFORMES.length, "todos los informes del catálogo")
assert.ok(enInformes.programados && enInformes.generados && enInformes.nuevo, "Programados, Generados y Nuevo")
assert.deepEqual(enInformes.solapas, ["Todos", "Creados", "Base"])
assert.equal(enInformes.orden, "alphabetical-asc", "arranca en orden alfabético, como siempre")
assert.equal(enInformes.buscadorPropio, 1, "con su buscador propio")
await biblioteca().locator("input[type=search]").fill("temperatura")
await p.waitForTimeout(500)
const conTemperatura = await ejecutar().count()
assert.ok(conTemperatura > 0 && conTemperatura < INFORMES.length, `el buscador filtra (${conTemperatura})`)
await biblioteca().locator("input[type=search]").fill("")
await p.waitForTimeout(400)

// «Programar» de un informe abre la lista con ESE informe elegido.
const primero = biblioteca().locator("[data-prueba^='programar-']").first()
assert.ok(await primero.count(), "cada informe tiene «Programar»")
const tarjeta = primero.locator("xpath=ancestor::article[1]")
const nombre = (await tarjeta.locator("h2").innerText()).trim()
await primero.click()
await p.waitForTimeout(1500)
// Abre directo el formulario de programación, con ESE informe elegido.
const elegido = await p.evaluate((n) => {
  const enSelect = [...document.querySelectorAll("select")].some((s) => s.selectedOptions[0]?.textContent.trim() === n)
  const enTexto = [...document.querySelectorAll("[role='dialog'], dialog[open]")].some((d) => d.innerText.includes(n))
  return enSelect || enTexto
}, nombre)
assert.ok(elegido, `«Programar» abre la programación con «${nombre}» elegido`)
await p.keyboard.press("Escape")
await p.waitForTimeout(300)
await p.keyboard.press("Escape")
await p.screenshot({ path: `${SALIDA}/informes-1440.png` })
console.log("  Informes: lo suyo, y «Programar» por informe")

// ── 2 · Flota ───────────────────────────────────────────────────────
await ir("/app/company-001/activos")
await p.locator("main button", { hasText: "Informes" }).first().click()
await biblioteca().waitFor({ timeout: 20000 })
await p.waitForTimeout(800)
const enFlota = await lo()
console.log(`  Flota: ${JSON.stringify(enFlota)}`)
assert.equal(enFlota.ejecutar, enInformes.ejecutar, "los MISMOS informes que la pantalla Informes")
assert.ok(enFlota.programados && enFlota.generados && enFlota.nuevo, "y las mismas acciones")
assert.deepEqual(enFlota.solapas, enInformes.solapas, "y las mismas solapas")
assert.equal(enFlota.buscadorPropio, 0, "sin un segundo buscador: el de Flota es el de su cabecera")
assert.equal(enFlota.orden, "perfil", "arranca en «Recomendados para el perfil», como su biblioteca")
assert.match(await p.innerText("[data-prueba='biblioteca-activos']"), /Genera información operativa de \d+ activos?/,
  "dice para cuántos activos genera")

// El panel arranca en 380 px: la biblioteca se acomoda a SU ancho.
const panel = await p.evaluate(() => {
  const b = document.querySelector("[data-prueba='biblioteca-informes']").getBoundingClientRect()
  const fuera = [...document.querySelectorAll("[data-prueba='biblioteca-informes'] button")].filter((x) => {
    const r = x.getBoundingClientRect()
    return r.width && (r.right > b.right + 1 || r.left < b.left - 1)
  }).length
  return { ancho: Math.round(b.width), fuera }
})
await p.screenshot({ path: `${SALIDA}/flota-panel.png` })
console.log(`  Flota: el panel mide ${panel.ancho} px, botones fuera de la biblioteca ${panel.fuera}`)
assert.equal(panel.fuera, 0, "en el panel ningún botón queda fuera de la biblioteca")

// «Ejecutar» abre la ejecución desde Flota, con los activos de Flota.
await ejecutar().first().click()
await p.getByText("EJECUTAR INFORME").waitFor({ timeout: 20000 })
console.log("  Flota: «Ejecutar» abre la ejecución")

// ── 3 · anchos de la pantalla Informes ──────────────────────────────
for (const [n, w, h] of [["1920", 1920, 1080], ["1440", 1440, 900], ["1366", 1366, 768], ["1024", 1024, 768],
                         ["1366-zoom150", 911, 512], ["telefono", 390, 844]]) {
  await p.setViewportSize({ width: w, height: h })
  await ir("/app/company-001/informes")
  await biblioteca().waitFor({ timeout: 20000 })
  const m = await p.evaluate(() => {
    const ancho = document.documentElement.clientWidth
    const fuera = [...document.querySelectorAll("main button, main input, main select")].filter((b) => {
      const r = b.getBoundingClientRect()
      return r.width && (r.right > ancho + 1 || r.left < -1)
    }).length
    return { desborde: document.documentElement.scrollWidth - ancho, fuera }
  })
  await p.screenshot({ path: `${SALIDA}/informes-${n}.png` })
  console.log(`  ${n}: desborde ${m.desborde} px, controles fuera ${m.fuera}`)
  assert.ok(m.desborde <= 0, `${n}: sin desborde`)
  assert.equal(m.fuera, 0, `${n}: ningún control fuera`)
}

assert.deepEqual(errores, [], `sin errores: ${errores.join(" | ")}`)
await nav.close()
console.log("OK biblioteca")

/*
 * ETIQUETAS: LA PANTALLA DE SEBASTIAN GUARDA EXACTAMENTE LO MISMO QUE LA
 * ACTUAL (vista previa, 19-11-2026).
 *
 * El mismo recorrido en las dos pantallas y se comparan TODAS las escrituras
 * (POST/PATCH/DELETE a `/api/asset-tags` y `/api/assets`): orden, ruta y
 * cuerpo. Cuatro casos:
 *
 *   1  crear una etiqueta con un activo
 *   2  editarla: otro nombre y un activo más
 *   3  quitar un activo: en la actual, editar y desmarcarlo; en la previa,
 *      su menú «…» -> «Quitar de etiqueta». Tiene que ser lo mismo
 *   4  eliminar una etiqueta
 *
 * Y su diseño (sin la barra de solapas, su tabla ordenable, «Ver en Flota»
 * y no «Ir a ficha») y los anchos.
 *
 *     SPEC=etiquetas_previa.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/etiquetas_previa"
mkdirSync(SALIDA, { recursive: true })

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const errores = []
p.on("pageerror", (e) => errores.push(String(e)))
p.on("dialog", (d) => d.accept().catch(() => {}))
const escrituras = []
await ctx.route("**/*", async (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
await ctx.route("**/api/**", async (r) => {
  const q = r.request()
  const u = new URL(q.url())
  const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
  const esDeEtiquetas = /^\/api\/(asset-tags|assets)(\/|$)/.test(u.pathname)
  if (q.method() !== "GET" && esDeEtiquetas) {
    const cuerpo = q.postData() ? JSON.parse(q.postData()) : null
    escrituras.push({ metodo: q.method(), ruta: u.pathname + u.search, cuerpo })
    // Como la API: crear y editar devuelven la etiqueta.
    if (q.method() === "POST" && u.pathname === "/api/asset-tags") return json({ id: "9", active: true, ...cuerpo })
    if (q.method() === "PATCH" && u.pathname.startsWith("/api/asset-tags/")) {
      return json({ id: u.pathname.split("/").pop(), companyId: "company-001", active: true, ...cuerpo })
    }
    if (q.method() === "DELETE") return r.fulfill({ status: 204, body: "" })
    return json({ ok: true, ...(cuerpo || {}) })
  }
  return json(para(q.url(), q.postData()))
})

const RUTAS = {
  actual: `${BASE}/app/company-001/configuracion/etiquetas`,
  previa: `${BASE}/app/company-001/configuracion/etiquetas-previa`,
}
const ir = async (url) => {
  const go = () => p.goto(url, { waitUntil: "networkidle" })
  await go().catch(go)
  await p.locator("[data-prueba='etiqueta-detalle']").first().waitFor({ timeout: 15000 })
  await p.waitForTimeout(600)
}
const modal = () => p.locator("[role='dialog']").last()
// Las dos maneras de marcar un activo: la casilla con su nombre (suya) o la fila (nuestra).
const marcar = async (nombre) => {
  const suya = modal().getByLabel(`Seleccionar ${nombre}`, { exact: true })
  if (await suya.count()) return suya.click()
  return modal().locator("label", { hasText: nombre }).locator("input[type=checkbox]").click()
}
const nombre = async (texto) => modal().locator("input[type=text][maxlength='80']").fill(texto)
const guardar = async () => {
  const boton = modal().locator("[data-prueba='etiqueta-guardar']")
  if (await boton.count()) await boton.click()
  else await modal().getByRole("button", { name: /Crear etiqueta|Guardar cambios/ }).click()
  await p.waitForTimeout(1500)
}
const enEsta = async (donde, recorrido) => {
  await ir(RUTAS[donde])
  const desde = escrituras.length
  await recorrido(donde)
  return escrituras.slice(desde)
}
const igual = (a, b, que) => {
  assert.ok(a.length > 0, `${que}: la pantalla actual escribe algo`)
  assert.deepEqual(b, a, `${que}: las MISMAS escrituras\n  actual ${JSON.stringify(a)}\n  previa ${JSON.stringify(b)}`)
  console.log(`  ${que}: ${a.length} escrituras idénticas (${a.map((x) => `${x.metodo} ${x.ruta.split("?")[0]}`).join(", ")})`)
}

// ── 1 · crear ───────────────────────────────────────────────────────
const crear = async () => {
  await p.getByRole("button", { name: "Nueva etiqueta" }).first().click()
  await p.waitForTimeout(400)
  await nombre("Faena Sur")
  await marcar("Camión 2")
  await guardar()
}
igual(await enEsta("actual", crear), await enEsta("previa", crear), "crear con un activo")

// ── 2 · editar ──────────────────────────────────────────────────────
const editar = async () => {
  await p.locator("[data-prueba='etiqueta-1']").click()
  await p.waitForTimeout(300)
  await p.locator("[data-prueba='etiqueta-editar']").click()
  await p.waitForTimeout(400)
  await nombre("Flota norte y sur")
  await marcar("Camión 2")
  await guardar()
}
igual(await enEsta("actual", editar), await enEsta("previa", editar), "editar nombre y activos")

// ── 3 · quitar un activo ────────────────────────────────────────────
const quitarActual = async () => {
  await p.locator("[data-prueba='etiqueta-1']").click()
  await p.locator("[data-prueba='etiqueta-editar']").click()
  await p.waitForTimeout(400)
  await marcar("Camión 1")
  await guardar()
}
const quitarPrevia = async () => {
  await p.locator("[data-prueba='etiqueta-1']").click()
  await p.waitForTimeout(300)
  await p.locator("[data-prueba='acciones-1']").click()
  await p.locator("[data-prueba='quitar-1']").click()
  await p.waitForTimeout(1500)
}
igual(await enEsta("actual", quitarActual), await enEsta("previa", quitarPrevia), "quitar un activo")

// ── 4 · eliminar ────────────────────────────────────────────────────
const eliminar = async () => {
  await p.locator("[data-prueba='etiqueta-2']").click()
  await p.waitForTimeout(300)
  await p.locator("[data-prueba='etiqueta-eliminar']").click()
  await p.waitForTimeout(1500)
}
igual(await enEsta("actual", eliminar), await enEsta("previa", eliminar), "eliminar")

// ── 5 · su diseño ───────────────────────────────────────────────────
await ir(RUTAS.previa)
assert.equal(await p.locator("[data-prueba^='configuracion-']").count(), 0, "sin la barra de solapas de Configuración")
await p.locator("[data-prueba='etiqueta-1']").click()
const tabla = await p.innerText(".tags-assets-table")
assert.match(tabla, /Patente[\s\S]*Nombre[\s\S]*Empresa[\s\S]*Estado/, "su tabla con sus cuatro columnas")
assert.match(tabla, /ABCD11[\s\S]*Camión 1/, "con el activo de la etiqueta")
await p.locator("[data-prueba='acciones-1']").click()
assert.equal(await p.getByRole("link", { name: "Ver en Flota" }).count(), 1, "«Ver en Flota», que es lo que hace")
assert.equal(await p.getByText("Ir a ficha").count(), 0, "y no «Ir a ficha»")
assert.match(await p.getByRole("link", { name: "Ver en Flota" }).getAttribute("href"), /\/app\/company-001\/activos\?activoId=1/)
await p.keyboard.press("Escape")
await p.screenshot({ path: `${SALIDA}/1440.png` })
console.log("  su diseño: sin solapas, su tabla, «Ver en Flota»")

// ── 6 · anchos ──────────────────────────────────────────────────────
for (const [n, w, h] of [["1920", 1920, 1080], ["1440", 1440, 900], ["1366", 1366, 768], ["1280", 1280, 800],
                         ["1024", 1024, 768], ["1366-zoom125", 1093, 614], ["1366-zoom150", 911, 512], ["telefono", 390, 844]]) {
  await p.setViewportSize({ width: w, height: h })
  await ir(RUTAS.previa)
  const m = await p.evaluate(() => {
    const ancho = document.documentElement.clientWidth
    const fuera = [...document.querySelectorAll("main button, main input, main summary")].filter((b) => {
      const r = b.getBoundingClientRect()
      return r.width && (r.right > ancho + 1 || r.left < -1)
    }).length
    const derramadas = [...document.querySelectorAll(".tags-list, .tags-detail, .tags-table-wrap")].filter(
      (c) => c.scrollHeight > c.clientHeight + 2 && getComputedStyle(c).overflowY === "visible" && getComputedStyle(c).height !== "auto",
    ).map((c) => c.className)
    return { desborde: document.documentElement.scrollWidth - ancho, fuera, derramadas }
  })
  await p.locator("[data-prueba='etiqueta-nueva']").click()
  await p.waitForTimeout(400)
  const pie = await p.evaluate(() => {
    const g = document.querySelector("[data-prueba='etiqueta-guardar']")?.getBoundingClientRect()
    return !!g && g.bottom <= innerHeight + 1 && g.right <= innerWidth + 1 && g.left >= -1
  })
  await p.screenshot({ path: `${SALIDA}/${n}-modal.png` })
  await p.keyboard.press("Escape")
  await p.waitForTimeout(300)
  console.log(`  ${n}: desborde ${m.desborde} px, controles fuera ${m.fuera}, derramadas ${m.derramadas.length}, guardar del modal ${pie ? "a la vista" : "NO"}`)
  assert.ok(m.desborde <= 0, `${n}: sin desborde`)
  assert.equal(m.fuera, 0, `${n}: ningún control fuera`)
  assert.deepEqual(m.derramadas, [], `${n}: nada se derrama`)
  assert.ok(pie, `${n}: «Crear etiqueta» del modal a la vista`)
}

assert.deepEqual(errores, [], `sin errores: ${errores.join(" | ")}`)
await nav.close()
console.log("OK etiquetas_previa")

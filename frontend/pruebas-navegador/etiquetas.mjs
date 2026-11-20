/*
 * ETIQUETAS: LA PANTALLA DE SEBASTIAN (definitiva desde el 19-11-2026; fue
 * `etiquetas_previa.mjs` mientras convivió con la anterior, y ahí se midió
 * que las dos escribían EXACTAMENTE lo mismo).
 *
 *   crear     POST de la etiqueta y la asignación de cada activo elegido
 *   editar    PATCH del nombre y la asignación nueva
 *   quitar    su menú «…» -> «Quitar de etiqueta»: el activo se queda sin ella
 *   eliminar  DELETE
 *   su diseño sin barra de solapas, su tabla, «Ver en Flota»
 *   anchos    1.920 a teléfono, con el modal
 *
 *     SPEC=etiquetas.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/etiquetas"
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

const RUTA = `${BASE}/app/company-001/configuracion/etiquetas`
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
const enLaPantalla = async (recorrido) => {
  await ir(RUTA)
  const desde = escrituras.length
  await recorrido()
  return escrituras.slice(desde)
}
const que = (ws) => ws.map((x) => `${x.metodo} ${x.ruta.split("?")[0]}`)

// ── 1 · crear ───────────────────────────────────────────────────────
const c = await enLaPantalla(async () => {
  await p.getByRole("button", { name: "Nueva etiqueta" }).first().click()
  await p.waitForTimeout(400)
  await nombre("Faena Sur")
  await marcar("Camión 2")
  await guardar()
})
assert.deepEqual(que(c), ["POST /api/asset-tags", "PATCH /api/assets/2"], `crear: ${que(c)}`)
assert.equal(c[0].cuerpo.name, "Faena Sur", "con su nombre")
assert.equal(c[0].cuerpo.companyId, "company-001", "y la empresa de la dirección")
assert.ok(JSON.stringify(c[1].cuerpo).includes('"9"'), `el activo queda con la etiqueta nueva: ${JSON.stringify(c[1].cuerpo)}`)
console.log("  crear: la etiqueta y la asignación del activo elegido")

// ── 2 · editar ──────────────────────────────────────────────────────
const e = await enLaPantalla(async () => {
  await p.locator("[data-prueba='etiqueta-1']").click()
  await p.waitForTimeout(300)
  await p.locator("[data-prueba='etiqueta-editar']").click()
  await p.waitForTimeout(400)
  await nombre("Flota norte y sur")
  await marcar("Camión 2")
  await guardar()
})
assert.deepEqual(que(e), ["PATCH /api/asset-tags/1", "PATCH /api/assets/2"], `editar: ${que(e)}`)
assert.equal(e[0].cuerpo.name, "Flota norte y sur", "el nombre nuevo")
assert.ok(JSON.stringify(e[1].cuerpo).includes('"1"'), "y el activo agregado queda con la etiqueta")
console.log("  editar: el nombre y el activo agregado")

// ── 3 · quitar un activo ────────────────────────────────────────────
const q = await enLaPantalla(async () => {
  await p.locator("[data-prueba='etiqueta-1']").click()
  await p.waitForTimeout(300)
  await p.locator("[data-prueba='acciones-1']").click()
  await p.locator("[data-prueba='quitar-1']").click()
  await p.waitForTimeout(1500)
})
assert.deepEqual(que(q), ["PATCH /api/asset-tags/1", "PATCH /api/assets/1"], `quitar: ${que(q)}`)
assert.ok(!JSON.stringify(q[1].cuerpo.assetTagIds || []).includes('"1"'), `el activo queda SIN la etiqueta: ${JSON.stringify(q[1].cuerpo)}`)
console.log("  quitar: el activo queda sin la etiqueta")

// ── 4 · eliminar ────────────────────────────────────────────────────
const d = await enLaPantalla(async () => {
  await p.locator("[data-prueba='etiqueta-2']").click()
  await p.waitForTimeout(300)
  await p.locator("[data-prueba='etiqueta-eliminar']").click()
  await p.waitForTimeout(1500)
})
assert.deepEqual(que(d), ["DELETE /api/asset-tags/2"], `eliminar: ${que(d)}`)
console.log("  eliminar: DELETE")

// ── 5 · su diseño ───────────────────────────────────────────────────
await ir(RUTA)
assert.equal(await p.locator("[data-prueba^='configuracion-']").count(), 0, "sin la barra de solapas de Configuración")
await p.locator("[data-prueba='etiqueta-1']").click()
const tabla = await p.innerText(".tags-assets-table")
// El vehiculo primero, con el nombre de Flota; la patente en su columna (20-11-2026).
assert.match(tabla, /Activo[\s\S]*Patente[\s\S]*Empresa[\s\S]*Estado/, "su tabla con sus cuatro columnas")
assert.doesNotMatch(tabla, /Sin patente/, "sin patente cargada, la celda queda vacia")
assert.match(tabla, /Camión 1[\s\S]*ABCD11/, "con el activo de la etiqueta: su nombre y su patente")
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
  await ir(RUTA)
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
console.log("OK etiquetas")

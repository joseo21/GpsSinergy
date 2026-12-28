/*
 * EL DETALLE DE UN USUARIO TIENE UN SOLO «EDITAR» (28-12-2026, pendiente
 * users-2): habia dos --en la cabecera y en «Datos de la cuenta»-- que abrian
 * la misma edicion. Queda el de la cabecera, y abre a ESA persona. En cinco
 * tamaños.
 *
 *     SPEC=usuarios_editar.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { CATALOGO_ADMINISTRACION, EMPRESAS, USUARIOS, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
const nav = await firefox.launch()
const fallas = []
for (const [nombre, w, h, dpr] of ANCHOS) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request()
    const ruta = new URL(q.url()).pathname
    const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
    if (q.method() === "GET" && ruta === "/api/companies") return json(EMPRESAS)
    if (q.method() === "GET" && ruta === "/api/users") return json(USUARIOS)
    if (ruta === "/api/catalog") return json(CATALOGO_ADMINISTRACION)
    return json(para(q.url(), q.postData()))
  })
  const go = () => p.goto(`${BASE}/usuarios`, { waitUntil: "networkidle" })
  await go().catch(go)
  await p.locator("[data-prueba='usuarios-total']").waitFor({ timeout: 15000 })
  await p.waitForTimeout(500)
  await p.locator("[data-prueba^='usuario-user-']").filter({ visible: true }).first().getByRole("button", { name: /Ver detalle/ }).first().click()
  await p.waitForTimeout(800)
  const editar = p.getByRole("button", { name: "Editar", exact: true }).filter({ visible: true })
  const cuantos = await editar.count()
  let abre = false
  if (cuantos) {
    await editar.first().click()
    abre = await p.locator("[data-prueba='usuario-editor']").waitFor({ timeout: 5000 }).then(() => true).catch(() => false)
  }
  console.log(`  ${nombre.padEnd(9)} «Editar» en el detalle: ${cuantos} · abre la edición: ${abre}`)
  if (cuantos !== 1 || !abre) fallas.push(`${nombre}: ${cuantos} botones «Editar», abre ${abre}`)
  await p.screenshot({ path: `/salida/usuario-${nombre}.png` })
  if (errores.length) fallas.push(`${nombre}: ${errores.join(" | ")}`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK usuarios_editar")

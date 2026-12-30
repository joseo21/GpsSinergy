/*
 * DOS CUADROS QUE NO SE PODIAN USAR BIEN (30-12-2026), en los cinco tamaños:
 *   0c12e6cf  Usuarios: «Editar» desde el detalle abre el editor ENCIMA (se ve
 *             entero, un clic en su centro le pega a el) y al cancelar queda el
 *             detalle de la MISMA persona.
 *   85cb8203  Empresas: el mensaje de RUT repetido no mueve los campos de abajo.
 *
 *     SPEC=editor_encima.mjs ./pruebas-navegador/correr_descarga_firefox.sh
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
  const falla = (t) => fallas.push(`${nombre}: ${t}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request(); const u = new URL(q.url())
    const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
    if (u.pathname === "/api/companies") return json(EMPRESAS)
    if (u.pathname === "/api/users") return json(USUARIOS)
    if (u.pathname === "/api/catalog") return json(CATALOGO_ADMINISTRACION)
    return json(para(q.url(), q.postData()))
  })
  const ir = async (ruta) => { const g = () => p.goto(`${BASE}/app/company-001/${ruta}`, { waitUntil: "networkidle" }); await g().catch(g); await p.waitForTimeout(1500) }
  const hecho = []
  try {
    // ── Usuarios ──
    await ir("usuarios")
    await p.locator('[data-prueba="usuario-ver-detalles"], button:has-text("Ver detalles")').filter({ visible: true }).first().click()
    await p.waitForTimeout(600)
    const cajon = p.locator('[role="dialog"][aria-modal="true"]').filter({ visible: true }).first()
    const persona = (await cajon.innerText()).split("\n").find((l) => /@/.test(l)) || ""
    await cajon.getByRole("button", { name: "Editar", exact: true }).first().click(); await p.waitForTimeout(600)
    const editor = p.locator('[data-prueba="usuario-editor"]')
    const caja = await editor.boundingBox()
    if (!caja) throw new Error("el editor no se abrió")
    const arriba = await p.evaluate(([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest('[data-prueba="usuario-editor"]')),
      [caja.x + caja.width / 2, caja.y + Math.min(40, caja.height / 2)])
    if (!arriba) falla("el editor queda tapado por el detalle")
    if (caja.y < -1 || caja.y + caja.height > h + 1) falla(`el editor no entra: y ${Math.round(caja.y)} alto ${Math.round(caja.height)}`)
    await editor.getByRole("button", { name: "Cancelar" }).first().click(); await p.waitForTimeout(600)
    if (await editor.count()) falla("Cancelar no cerró el editor")
    const sigue = await p.locator('[role="dialog"][aria-modal="true"]').filter({ visible: true }).first().innerText().catch(() => "")
    if (!persona || !sigue.includes(persona)) falla(`al cancelar no volvió al detalle de ${persona}`)
    hecho.push(`editor encima del detalle de ${persona.trim()}, Cancelar vuelve`)
    await p.keyboard.press("Escape"); await p.waitForTimeout(300)
    // ── Empresas: el RUT ──
    await ir("empresas")
    await p.getByRole("button", { name: /Nueva empresa/ }).filter({ visible: true }).first().click(); await p.waitForTimeout(500)
    const ed = p.locator(".company-editor-dialog")
    const responsable = ed.getByPlaceholder("Nombre del responsable")
    const antes = (await responsable.boundingBox()).y
    await ed.locator('[data-prueba="empresa-rut"]').fill("76000000-0"); await p.waitForTimeout(400)
    const hayError = await ed.locator('[data-prueba="empresa-rut-error"]').count()
    const despues = (await responsable.boundingBox()).y
    if (!hayError) falla("no marca el RUT repetido")
    if (Math.abs(despues - antes) > 0.5) falla(`el mensaje movió los campos ${Math.round(despues - antes)} px`)
    hecho.push(`RUT repetido: los campos se mueven ${Math.round(despues - antes)} px`)
    console.log(`  ${nombre.padEnd(9)} ${hecho.join(" · ")}`)
  } catch (e) {
    await p.screenshot({ path: `/salida/encima-falla-${nombre}.png` }).catch(() => {})
    falla(String(e.message).split("\n")[0])
  }
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK editor_encima")

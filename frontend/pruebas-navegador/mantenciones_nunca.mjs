/*
 * LOS QUE NUNCA REPORTARON NO ESTAN EN MANTENCIONES (29-12-2026, pendiente
 * 0f4a2f56). Hasta esa fecha (tanda 6, 22-12-2026) iban al final del selector,
 * elegibles para un plan por fecha; ahora no aparecen ni en la lista ni en el
 * selector de un plan nuevo. Los que reportaron alguna vez siguen.
 * En 1.440, 1.024, zoom 125/150 % y telefono.
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"
import { instalarApiDeMantenciones } from "./datosMantenciones.mjs"

const BASE = process.env.BASE_URL
const MOTIVO = "Nunca reportó: sin lecturas de kilometraje u horas"
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
const NOMBRES = { 1: "BHVR49 - 25 - TF", 2: "KXSG70 - 31 - TF", 3: "TCCF15 - 40 - RAMPLA" }

const nav = await firefox.launch()
const errores = []
for (const [nombre, w, h, dpr] of ANCHOS) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, locale: "es-CL" })
  const p = await ctx.newPage()
  p.on("pageerror", (e) => errores.push(`${nombre}: ${e}`))
  const { escrituras } = await instalarApiDeMantenciones(ctx, BASE)
  // Y un cuarto activo que NUNCA reporto (la ultima ruta gana).
  await ctx.route("**/api/assets*", async (r) => {
    const base = para(r.request().url(), r.request().postData()).filter((a) => NOMBRES[a.id])
      .map((a) => ({ ...a, id: `asset-${a.id}`, dbId: Number(a.id), applicationId: "app-001", vehiculo: NOMBRES[a.id],
        patente: null, assetType: "truck", odometer: 150000, engineHours: null }))
    const nunca = { ...base[0], id: "asset-4", dbId: 4, vehiculo: "NUNCA01 - SIN REPORTAR", patente: null,
      estado: "nunca", online: false, odometer: null, engineHours: null, lastReport: null, lat: null, lng: null }
    await r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([nunca, ...base]) })
  })
  const go = () => p.goto(`${BASE}/app/company-001/mantenciones`, { waitUntil: "networkidle" })
  await go().catch(go)
  await p.locator(".maintenance-navigation-bar").waitFor({ timeout: 20000 })

  // ── LA LISTA DE FLOTA: el que nunca reporto no esta ─────────────────────
  // (29-12-2026, pendiente 0f4a2f56: reemplaza el «va al final» de la tanda 6)
  await p.locator(".maintenance-overview-main").getByText("BHVR49").first().waitFor({ timeout: 15000 })
  const tabla = await p.locator(".maintenance-overview-main").innerText()
  assert.ok(!/NUNCA01/.test(tabla), `${nombre}: el que nunca reporto no aparece en la lista`)
  assert.ok(/BHVR49/.test(tabla), `${nombre}: los que reportaron si`)

  // ── EL SELECTOR DE UN PLAN NUEVO: tampoco ──────────────────────────────
  await p.getByRole("button", { name: /Nuevo plan de mantención/ }).first().click()
  const sel = p.locator('[data-prueba="plan-vehiculo"]')
  await sel.waitFor()
  const opciones = await sel.locator("option").evaluateAll((os) => os.map((o) => o.textContent.trim()))
  assert.ok(!opciones.some((t) => /NUNCA01/.test(t)), `${nombre}: el selector no lo ofrece (${opciones.join(" | ")})`)
  assert.ok(opciones.some((t) => /KXSG70/.test(t)), `${nombre}: y si a los que reportaron`)
  await p.keyboard.press("Escape")
  await p.waitForTimeout(300)
  assert.equal(escrituras.filter((e) => e.ruta === "/api/maintenance-plans").length, 0, "nada se guardo")
  console.log(`  ${nombre}: el que nunca reporto no esta en la lista ni en el selector; los demas si`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(errores, [], `errores de pagina: ${errores.join(" | ")}`)
console.log("OK mantenciones_nunca")

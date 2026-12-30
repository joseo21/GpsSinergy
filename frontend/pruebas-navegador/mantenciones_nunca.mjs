/*
 * «NO OFRECER ACTIVOS QUE NUNCA REPORTARON» (tanda 6, 22-12-2026).
 *
 * Al crear un plan o una OT, el activo «Nunca reportó» va AL FINAL del selector:
 * para un plan por km u horas, deshabilitado con «Nunca reportó: sin lecturas
 * de kilometraje u horas»; por fecha, se puede elegir, con el aviso como nota.
 * En 1.440, 1.024, zoom 125/150 % y telefono. Y desde el 29-12-2026 la LISTA
 * de Flota no lo muestra (0f4a2f56); el selector sigue como aca (José, 30-12).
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

  // ── LA LISTA DE FLOTA: el que nunca reporto no esta (29-12-2026, 0f4a2f56) ──
  await p.locator(".maintenance-overview-main").getByText("BHVR49").first().waitFor({ timeout: 15000 })
  const tabla = await p.locator(".maintenance-overview-main").innerText()
  assert.ok(!/NUNCA01/.test(tabla), `${nombre}: el que nunca reporto no aparece en la lista`)

  // ── EL PLAN ──────────────────────────────────────────────────────────
  await p.getByRole("button", { name: /Nuevo plan de mantención/ }).first().click()
  const sel = p.locator('[data-prueba="plan-vehiculo"]')
  await sel.waitFor()
  const opciones = await sel.locator("option").evaluateAll((os) => os.map((o) => ({ t: o.textContent.trim(), d: o.disabled, v: o.value })))
  const ultima = opciones.at(-1)
  assert.match(ultima.t, /NUNCA01/, `${nombre}: el que nunca reporto va al final (${opciones.map((o) => o.t).join(" | ")})`)
  assert.ok(ultima.t.includes(MOTIVO) && !ultima.d, "sin tipo elegido todavia: se puede elegir, con la nota")
  await sel.selectOption(ultima.v)
  await p.waitForTimeout(400)
  assert.match(await p.locator('[data-prueba="aviso-nunca"]').innerText(), /solo se pueden configurar mantenciones por fecha/i)
  const tipo = (n) => p.locator(".maintenance-create-types button", { hasText: n }).first()
  assert.ok(await tipo("Cambio de aceite").isDisabled(), "un tipo por km queda deshabilitado")
  assert.match(await tipo("Cambio de aceite").innerText(), /Nunca reportó/i, "con el motivo")
  assert.ok(await tipo("Servicio de motor").isDisabled(), "uno por horas tambien")
  assert.ok(!(await tipo("Revision tecnica").isDisabled()), "por fecha si se puede")
  // Con un tipo por horas elegido para OTRO vehiculo, el que nunca reporto queda deshabilitado.
  await sel.selectOption(opciones.find((o) => /KXSG70/.test(o.t)).v)
  await p.waitForTimeout(300)
  await tipo("Servicio de motor").click()
  await p.waitForTimeout(300)
  const conKm = await sel.locator("option", { hasText: "NUNCA01" }).evaluate((o) => ({ d: o.disabled, t: o.textContent }))
  assert.ok(conKm.d && conKm.t.trim().endsWith(MOTIVO), `con un plan por horas: deshabilitado con el motivo («${conKm.t.trim()}»)`)
  // Y por fecha, habilitado con la nota.
  await sel.selectOption(opciones.find((o) => /BHVR49/.test(o.t)).v)
  await p.waitForTimeout(300)
  await tipo("Revision tecnica").click()
  await p.waitForTimeout(300)
  const conFecha = await sel.locator("option", { hasText: "NUNCA01" }).evaluate((o) => ({ d: o.disabled, t: o.textContent }))
  assert.ok(!conFecha.d && conFecha.t.includes(MOTIVO), "con un plan por fecha: se puede elegir, con la nota")
  await p.keyboard.press("Escape")
  await p.waitForTimeout(300)
  if (await p.locator('[data-prueba="pregunta-descartar"]').isVisible()) await p.locator('[data-prueba="descartar-cambios"]').click()
  const cerrarX = p.locator(".maintenance-action-modal").getByRole("button", { name: "Cerrar modal" })
  if (await cerrarX.count()) {
    await cerrarX.first().click()
    if (await p.locator('[data-prueba="pregunta-descartar"]').isVisible()) await p.locator('[data-prueba="descartar-cambios"]').click()
  }
  await p.waitForTimeout(300)
  assert.equal(escrituras.filter((e) => e.ruta === "/api/maintenance-plans").length, 0, "nada se guardo")
  console.log(`  ${nombre}: fuera de la lista; en el selector va al final, por km/horas deshabilitado con el motivo, por fecha con la nota`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(errores, [], `errores de pagina: ${errores.join(" | ")}`)
console.log("OK mantenciones_nunca")

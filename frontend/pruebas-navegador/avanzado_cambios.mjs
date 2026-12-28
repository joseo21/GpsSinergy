/*
 * AJUSTES AVANZADOS: LOS CAMBIOS SE VEN Y RESTABLECER PREGUNTA (28-12-2026,
 * pendientes advanced-0, -1 y -2), en cinco tamaños:
 *
 *   - el campo cambiado se destaca y debajo dice el valor guardado
 *   - «Cambios sin guardar» en naranja
 *   - «Restablecer todo» pide confirmacion con los parametros que cambian (de
 *     cuanto a cuanto) y aclara que se aplica al guardar; cancelar no toca
 *     nada, confirmar restablece, y nada llega a la API sin «Guardar cambios»
 *
 *     SPEC=avanzado_cambios.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
const nav = await firefox.launch()
const fallas = []
const ok = (c, t) => { console.log(`   ${c ? "ok   " : "FALLA"} ${t}`); if (!c) fallas.push(t) }
for (const [nombre, w, h, dpr] of ANCHOS) {
  console.log(`  ${nombre}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  const escrituras = []
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request()
    if (q.method() !== "GET") escrituras.push(`${q.method()} ${new URL(q.url()).pathname}`)
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(q.url(), q.postData())) })
  })
  const go = () => p.goto(`${BASE}/app/company-001/configuracion/avanzado`, { waitUntil: "networkidle" })
  await go().catch(go)
  const campo = p.locator("[data-prueba='campo-margenVueltaC']")
  await campo.waitFor({ timeout: 15000 })
  await p.waitForTimeout(500)
  const antes = await campo.inputValue()
  await campo.fill("7")
  await campo.blur()
  await p.waitForTimeout(300)
  const estilo = await campo.evaluate((e) => ({ clase: e.classList.contains("is-changed"), borde: getComputedStyle(e).borderTopColor }))
  ok(estilo.clase && /255, 102, 0/.test(estilo.borde), `el campo cambiado se destaca (${estilo.borde})`)
  const fila = campo.locator("xpath=ancestor::*[contains(@class,'advanced-field-row')][1]")
  ok(/Guardado:\s*\S+/.test(await fila.innerText()), "y debajo dice el valor guardado")
  const estado = p.locator(".advanced-save-status")
  const color = await estado.evaluate((e) => getComputedStyle(e).color)
  ok(/Cambios sin guardar/.test(await estado.innerText()) && /194, 65, 12/.test(color), `«Cambios sin guardar» en naranja (${color})`)
  await p.locator("[data-prueba='avanzado-restablecer']").click()
  await p.waitForTimeout(400)
  const dialogo = p.locator("[role='dialog']").filter({ hasText: 'Restablecer valores de fábrica' }).last()
  const textoD = (await dialogo.count()) ? (await dialogo.innerText()).replace(/\s+/g, " ") : ""
  ok(/Restablecer \d+ par[aá]metros? a su valor de f[aá]brica/.test(textoD) && /Margen de retorno: 7 →/.test(textoD) && /Guardar cambios/.test(textoD),
    `pide confirmación con lo que cambia: «${textoD.slice(0, 160)}»`)
  await dialogo.getByRole("button", { name: /Cancelar/ }).click()
  await p.waitForTimeout(300)
  ok((await campo.inputValue()) === "7", "cancelar no toca nada")
  await p.locator("[data-prueba='avanzado-restablecer']").click()
  await p.waitForTimeout(300)
  await p.locator("[role='dialog']").filter({ hasText: 'Restablecer valores de fábrica' }).last().getByRole("button", { name: "Restablecer", exact: true }).click()
  await p.waitForTimeout(400)
  ok((await campo.inputValue()) !== "7", `confirmar restablece (queda «${await campo.inputValue()}», antes «${antes}»)`)
  ok(!escrituras.length, `nada llega a la API sin guardar (${escrituras.join(", ") || "ninguna"})`)
  const desborde = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  ok(desborde <= 1, `sin desborde (${desborde})`)
  await p.screenshot({ path: `/salida/avanzado-${nombre}.png` })
  if (errores.length) fallas.push(`${nombre}: ${errores.join(" | ")}`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK avanzado_cambios")

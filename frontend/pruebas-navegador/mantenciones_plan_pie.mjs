/*
 * NUEVO PLAN: EL PIE DICE LA SELECCION REAL (tanda 9, 28-12-2026, pendiente
 * «nuevo-plan-mantencion-sin-seleccionar-2026-11-27»). Sin una mantencion
 * elegida el pie dice «Sin mantencion seleccionada» --antes decia «Revision
 * tecnica», el primer tipo de la lista--; con una elegida, esa. En cinco tamaños.
 *
 *     SPEC=mantenciones_plan_pie.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { instalarApiDeMantenciones } from "./datosMantenciones.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
const nav = await firefox.launch()
const fallas = []
for (const [nombre, w, h, dpr] of ANCHOS) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, locale: "es-CL" })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  await instalarApiDeMantenciones(ctx, BASE)
  const go = () => p.goto(`${BASE}/app/company-001/mantenciones`, { waitUntil: "networkidle" })
  await go().catch(go)
  await p.locator(".maintenance-navigation-bar").waitFor({ timeout: 20000 })
  await p.getByRole("button", { name: /Nuevo plan de mantención/ }).first().click()
  const sel = p.locator('[data-prueba="plan-vehiculo"]')
  await sel.waitFor()
  const estado = async () => ({
    pie: (await p.locator(".maintenance-picker-selection strong").innerText()).trim(),
    marcado: await p.locator(".maintenance-create-types button.active").allInnerTexts(),
  })
  const alAbrir = await estado()
  const opciones = await sel.locator("option:not([disabled])").evaluateAll((os) => os.map((o) => o.value).filter(Boolean))
  await sel.selectOption(opciones[0])
  await p.waitForTimeout(400)
  const conVehiculo = await estado()
  const habilitados = p.locator(".maintenance-create-types button:not([disabled])")
  // Elegir otro tipo, si el vehiculo tiene mas de uno disponible; si no, el
  // que hay (lo marca y el pie lo dice).
  const otro = habilitados.filter({ hasNotText: conVehiculo.pie })
  const tipo = (await otro.count()) ? otro.first() : habilitados.first()
  const nombreTipo = (await tipo.locator("strong").innerText()).trim()
  await tipo.click()
  await p.waitForTimeout(300)
  const conTipo = await estado()
  console.log(`  ${nombre.padEnd(9)} al abrir «${alAbrir.pie}» [${alAbrir.marcado.length}] · con vehículo «${conVehiculo.pie}» [${conVehiculo.marcado.map((t) => t.split("\n")[0]).join(",")}] · eligiendo ${nombreTipo}: «${conTipo.pie}»`)
  const coherente = (e) => (e.marcado.length ? e.marcado[0].split("\n")[0].trim() === e.pie : e.pie === "Sin mantencion seleccionada")
  if (alAbrir.pie !== "Sin mantencion seleccionada") fallas.push(`${nombre}: al abrir el pie dice «${alAbrir.pie}»`)
  if (!coherente(conVehiculo)) fallas.push(`${nombre}: con vehículo el pie dice «${conVehiculo.pie}» y está marcado [${conVehiculo.marcado}]`)
  if (conTipo.pie !== nombreTipo) fallas.push(`${nombre}: elegido ${nombreTipo} y el pie dice «${conTipo.pie}»`)
  if (errores.length) fallas.push(`${nombre}: ${errores.join(" | ")}`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK mantenciones_plan_pie")

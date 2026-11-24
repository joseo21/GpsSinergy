/*
 * EL VEHICULO SE NOMBRA IGUAL EN TODA LA PLATAFORMA (20-11-2026, pedido del
 * usuario): el nombre de la columna «Activo» de Flota, y la patente SOLO si
 * esta cargada. Nunca «Sin patente».
 *
 * Con datos como los de produccion: un camion con nombre y patente, y un
 * equipo que se llama por su IMEI y no tiene patente. Recorre los lugares que
 * decian «Sin patente»: el globo del mapa, el buscador global, la ventana de
 * ejecutar un informe y la Mantenciones actual.
 *
 *     SPEC=nombre_vehiculo.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/nombre-vehiculo"
mkdirSync(SALIDA, { recursive: true })

const NOMBRE = { 1: "BHVR49 - 25 - TF", 2: "863719067362203" }
const PATENTE = { 1: "BHVR49", 2: null }

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const errores = []
p.on("pageerror", (e) => errores.push(String(e)))
await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
await ctx.route("**/api/**", (r) => {
  const q = r.request()
  const ruta = new URL(q.url()).pathname
  const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
  if (ruta === "/api/assets") {
    return json(para(q.url(), q.postData()).map((a) => ({
      ...a, vehiculo: NOMBRE[a.id], nombrePantalla: NOMBRE[a.id], name: NOMBRE[a.id], nombre: NOMBRE[a.id],
      patente: PATENTE[a.id], patent: null, plate: null, imei: a.id === "2" ? NOMBRE[2] : a.imei,
    })))
  }
  if (ruta === "/api/maintenance-plans") return json([])
  return json(para(q.url(), q.postData()))
})
const ir = async (url) => {
  const go = () => p.goto(`${BASE}${url}`, { waitUntil: "networkidle" })
  await go().catch(go)
  await p.waitForTimeout(1800)
}
const sinPatente = async (donde, selector = "body") => {
  const t = await p.innerText(selector).catch(() => "")
  assert.doesNotMatch(t, /Sin patente/i, `${donde}: no dice «Sin patente»`)
  return t
}

// ── 1 · El globo del vehiculo en el mapa ───────────────────────────
await ir("/app/company-001/activos")
const marcadores = p.locator(".leaflet-marker-icon")
assert.ok(await marcadores.count(), "el mapa dibuja los vehiculos")
const globos = []
for (let i = 0; i < Math.min(await marcadores.count(), 4); i += 1) {
  await marcadores.nth(i).hover({ force: true }).catch(() => {})
  await p.waitForTimeout(500)
  const t = await p.locator(".leaflet-tooltip").last().innerText().catch(() => "")
  if (t) globos.push(t.replace(/\s+/g, " "))
}
console.log(`  globos: ${JSON.stringify(globos)}`)
assert.ok(globos.length, "algun globo se abrio")
assert.ok(globos.every((g) => !/Sin patente/i.test(g)), "ningun globo dice «Sin patente»")
assert.ok(globos.some((g) => /BHVR49/.test(g) || /863719067362203/.test(g)), "el globo nombra al vehiculo")
await p.screenshot({ path: `${SALIDA}/globo.png` })

// ── 2 · El buscador global ─────────────────────────────────────────
const buscador = p.locator("header input[type='search'], header input[placeholder*='Buscar activo']").first()
await buscador.fill("8637")
await p.waitForTimeout(900)
const resultados = await sinPatente("buscador global", "body")
assert.match(resultados, /863719067362203/, "el buscador encuentra al equipo por su nombre de Flota")
await p.screenshot({ path: `${SALIDA}/buscador.png` })
await p.keyboard.press("Escape")

// ── 3 · La ventana de ejecutar un informe ──────────────────────────
await ir("/app/company-001/informes")
await p.locator("[data-prueba='biblioteca-informes']").getByRole("button", { name: "Ejecutar" }).first().click()
await p.getByText("EJECUTAR INFORME").waitFor({ timeout: 20000 })
await p.waitForTimeout(800)
const ventana = await sinPatente("ventana de ejecutar un informe")
assert.match(ventana, /BHVR49 - 25 - TF/, "con el nombre de Flota")
await p.screenshot({ path: `${SALIDA}/ejecutar.png` })
await p.keyboard.press("Escape")

// ── 4 · Mantenciones (la de Sebastian desde el 24-11-2026) ─────────
await ir("/app/company-001/mantenciones")
await p.locator(".maintenance-navigation-bar").waitFor({ timeout: 20000 })
await p.waitForTimeout(800)
const mant = await sinPatente("Mantenciones", "main")
assert.match(mant, /863719067362203/, "el IMEI entero, como en Flota")
assert.match(mant, /BHVR49 - 25 - TF\s+BHVR49/, "el nombre arriba y la patente debajo")
await p.screenshot({ path: `${SALIDA}/mantenciones.png` })

assert.deepEqual(errores, [], `sin errores: ${errores.join(" | ")}`)
await nav.close()
console.log("OK nombre_vehiculo")

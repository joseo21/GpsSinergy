/*
 * LIMITES: LA PANTALLA DE SEBASTIAN (definitiva desde el 19-11-2026; fue
 * `limites_previa.mjs` mientras convivió con la anterior, y ahí se midió que
 * las dos guardaban EXACTAMENTE lo mismo).
 *
 *   guardar          dos límites y un consumo: tres PUT, cada uno con lo suyo
 *   restablecer      el tipo que difiere de la plataforma vuelve a ella, en
 *                    velocidad (`limite_kmh: null`) y en consumo
 *                    (`litrosHora: null`, desde el 16-12-2026), preguntando
 *   fuera de rango   no deja guardar
 *   lo del cliente   Límites no muestra los ajustes de Avanzado, y los sin
 *                    tipo se pueden ver uno por uno
 *   su diseño        los dibujos, los cortes REALES, el precio usado
 *   anchos           1.920 a teléfono, sin derrames
 *
 *     SPEC=limites.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/limites"
mkdirSync(SALIDA, { recursive: true })

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const errores = []
// «Restablecer valores» pregunta (16-12-2026): se acepta y se guarda lo que dijo.
const preguntas = []
p.on("dialog", (d) => { preguntas.push(d.message()); d.accept().catch(() => {}) })
p.on("pageerror", (e) => errores.push(String(e)))
const puts = []
await ctx.route("**/*", async (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
await ctx.route("**/api/**", async (r) => {
  const q = r.request()
  const u = new URL(q.url())
  if (q.method() === "PUT") puts.push({ ruta: u.pathname + u.search, cuerpo: JSON.parse(q.postData() || "{}") })
  return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(q.url(), q.postData())) })
})

const RUTA = `${BASE}/app/company-001/configuracion/limites`
const ir = async (url) => {
  const go = () => p.goto(url, { waitUntil: "networkidle" })
  await go().catch(go)
  await p.locator("[data-prueba='limite-tipo-truck']").waitFor({ timeout: 15000 })
  await p.waitForTimeout(500)
}
const clic = async (prueba) => {
  await p.locator(`[data-prueba='${prueba}']`).first().click()
  await p.waitForTimeout(250)
}
const escribir = async (valor) => {
  await p.locator("[data-prueba='limite-campo']").fill(valor)
  await p.waitForTimeout(150)
}
const guardar = async () => {
  await clic("limites-guardar")
  await p.waitForTimeout(1200)
}
const enLaPantalla = async (recorrido) => {
  await ir(RUTA)
  const desde = puts.length
  await recorrido()
  return puts.slice(desde)
}
const sinEmpresa = (x) => ({ ...x, ruta: x.ruta.split("?")[0] })

// ── 1 · dos límites y un consumo ────────────────────────────────────
const g1 = await enLaPantalla(async () => {
  await clic("limite-tipo-truck"); await escribir("85")
  await clic("limite-tipo-bus"); await escribir("95")
  await clic("limites-pestana-consumo")
  await clic("limite-tipo-truck"); await escribir("4,2")
  await guardar()
})
assert.deepEqual(g1.map(sinEmpresa), [
  { ruta: "/api/limites-velocidad/truck", cuerpo: { limite_kmh: 85 } },
  { ruta: "/api/limites-velocidad/bus", cuerpo: { limite_kmh: 95 } },
  { ruta: "/api/combustible/truck", cuerpo: { litrosHora: 4.2 } },
], `tres PUT, cada uno con lo suyo: ${JSON.stringify(g1)}`)
assert.ok(g1.every((x) => x.ruta.includes("empresa=company-001")), "y con la empresa de la dirección")
console.log("  dos límites y un consumo: tres PUT, cada uno con lo suyo")

// ── 2 · volver al valor de la plataforma ────────────────────────────
const g2 = await enLaPantalla(async () => {
  await clic("limites-restablecer")
  await guardar()
})
assert.deepEqual(g2.map(sinEmpresa), [{ ruta: "/api/limites-velocidad/bus", cuerpo: { limite_kmh: null } }],
  "«Restablecer valores» vuelve el bus (el único con límite propio) al de la plataforma")
assert.match(preguntas.at(-1) || "", /Se restablecerán 1 valor a los de fábrica:[\s\S]*Bus: 100 → 90 km\/h/, `y pregunta antes: «${preguntas.at(-1)}»`)
const g2b = await enLaPantalla(async () => {
  await clic("limites-pestana-consumo")
  await clic("limites-restablecer")
  await guardar()
})
assert.deepEqual(g2b.map(sinEmpresa), [{ ruta: "/api/combustible/car", cuerpo: { litrosHora: null } }],
  "en consumo vuelve el auto (1,2 L/h propio) al de la plataforma (1 L/h)")
console.log("  restablecer: `limite_kmh: null` en el que tenía límite propio")

// ── 3 · fuera de rango no se guarda ─────────────────────────────────
await ir(RUTA)
await clic("limite-tipo-car"); await escribir("500")
assert.ok(await p.locator("[data-prueba='limites-guardar']").isDisabled(), "500 km/h no deja guardar")
console.log("  fuera de rango: no deja guardar")

// ── 3b · lo del cliente: sin los ajustes de Avanzado, y los sin tipo ──
await ir(RUTA)
const texto = await p.innerText("main")
for (const deAvanzado of ["Vuelve adentro", "El nivel sube", "Ignición mal conectada", "margen"]) {
  assert.ok(!texto.includes(deAvanzado), `Límites no muestra «${deAvanzado}»: es de Avanzado`)
}
await p.locator("[data-prueba='limites-sin-tipo'] button").click()
await p.waitForTimeout(200)
const sinTipo = await p.innerText("[data-prueba='limites-sin-tipo']")
assert.match(sinTipo, /Rampla sin tipo · PQRS11/, "«ver cuáles son» los nombra, con su patente")
assert.match(sinTipo, /Zorra 2/, "y también al que no tiene patente")
console.log("  lo del cliente: sin Avanzado; los sin tipo, con nombre")

// ── 4 · su diseño ───────────────────────────────────────────────────
await ir(RUTA)
assert.equal(await p.locator("[data-prueba^='configuracion-']").count(), 0, "sin la barra de solapas de Configuración")
assert.ok((await p.locator(".limits-type-option img").count()) >= 3, "el dibujo de cada tipo")
await clic("limite-tipo-truck")
const bandas = await p.innerText("[data-prueba='limite-bandas']")
assert.match(bandas, /90[\s\S]*100[\s\S]*110/, "los cortes de verdad: 90, +10 y +20")
assert.match(bandas, /baja de 85/, "y dónde se cierra el exceso (límite - 5)")
assert.ok(!/Dentro del límite|Exceso de 10/.test(bandas), "no su ejemplo ilustrativo")
assert.match(await p.innerText("[data-prueba='limites-sin-tipo']"), /2 vehículos no tienen tipo/, "el aviso de los sin tipo")
await clic("limites-pestana-consumo")
assert.match(await p.innerText("[data-prueba='limites-precio']"), /1\.180/, "el último precio usado, del servidor")
assert.ok(!(await p.locator("[data-prueba='limites-restablecer']").isDisabled()), "en consumo «Restablecer» se activa: el auto difiere de fábrica")
assert.match(await p.locator("[data-prueba='limites-restablecer']").getAttribute("title"), /Vuelve 1 valor/, "y dice cuántos")
await clic("limites-pestana-velocidad")
await p.screenshot({ path: `${SALIDA}/1440.png` })
console.log("  su diseño: los dibujos, los cortes reales, el precio, los sin tipo")

// ── 5 · anchos ──────────────────────────────────────────────────────
for (const [nombre, w, h] of [["1920", 1920, 1080], ["1440", 1440, 900], ["1366", 1366, 768], ["1280", 1280, 800],
                              ["1024", 1024, 768], ["1366-zoom125", 1093, 614], ["1366-zoom150", 911, 512], ["telefono", 390, 844]]) {
  await p.setViewportSize({ width: w, height: h })
  await ir(RUTA)
  const m = await p.evaluate(() => {
    const ancho = document.documentElement.clientWidth
    const fuera = [...document.querySelectorAll("main button, main input")].filter((b) => {
      const r = b.getBoundingClientRect()
      return r.width && (r.right > ancho + 1 || r.left < -1)
    }).length
    const g = document.querySelector("[data-prueba='limites-guardar']")
    g?.scrollIntoView({ block: "nearest" })
    const r = g?.getBoundingClientRect()
    // NADA SE DERRAMA: una caja cuyo contenido no entra tiene que poder
    // desplazarse; si no, el texto queda montado sobre lo de abajo (pasó a
    // 1.366 x 768 con el detalle).
    const derramadas = [...document.querySelectorAll(".limits-detail, .limits-type-list")].filter(
      (c) => c.scrollHeight > c.clientHeight + 2 && getComputedStyle(c).overflowY === "visible",
    ).map((c) => c.className || c.id)
    return { desborde: document.documentElement.scrollWidth - ancho, fuera, derramadas,
      guardar: !!r && r.bottom <= innerHeight + 1 && r.right <= ancho + 1 }
  })
  await p.screenshot({ path: `${SALIDA}/${nombre}.png` })
  console.log(`  ${nombre}: desborde ${m.desborde} px, controles fuera ${m.fuera}, «Guardar cambios» ${m.guardar ? "alcanzable" : "NO"}`)
  assert.ok(m.desborde <= 0, `${nombre}: sin desborde`)
  assert.equal(m.fuera, 0, `${nombre}: ningún control fuera`)
  assert.ok(m.guardar, `${nombre}: «Guardar cambios» alcanzable`)
  assert.deepEqual(m.derramadas, [], `${nombre}: ningún contenido se derrama fuera de su caja`)
}

assert.deepEqual(errores, [], `sin errores: ${errores.join(" | ")}`)
await nav.close()
console.log("OK limites")

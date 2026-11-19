/*
 * LIMITES: LA PANTALLA DE SEBASTIAN GUARDA EXACTAMENTE LO MISMO QUE LA
 * ACTUAL (vista previa, 19-11-2026).
 *
 * Los mismos cambios en las dos pantallas y se comparan TODOS los PUT que
 * salen (`/api/limites-velocidad/<tipo>` y `/api/combustible/<tipo>`): el
 * orden, la ruta y el cuerpo. Tres casos:
 *
 *   1  dos limites y un consumo, guardados juntos
 *   2  volver al valor de la plataforma: en la actual, «usar el de la
 *      plataforma» en el tipo con limite propio; en la previa, su
 *      «Restablecer valores». Tiene que salir el mismo `limite_kmh: null`
 *   3  un valor fuera de rango no deja guardar en ninguna de las dos
 *
 * Y su diseño: el dibujo de cada tipo, los cortes REALES de gravedad en su
 * vista previa del umbral, el precio usado, el aviso de los sin tipo, sin
 * la barra de solapas, y los anchos.
 *
 *     SPEC=limites_previa.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/limites_previa"
mkdirSync(SALIDA, { recursive: true })

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const errores = []
p.on("pageerror", (e) => errores.push(String(e)))
p.on("dialog", (d) => d.accept().catch(() => {}))
const puts = []
await ctx.route("**/*", async (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
await ctx.route("**/api/**", async (r) => {
  const q = r.request()
  const u = new URL(q.url())
  if (q.method() === "PUT") puts.push({ ruta: u.pathname + u.search, cuerpo: JSON.parse(q.postData() || "{}") })
  return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(q.url(), q.postData())) })
})

const RUTAS = {
  actual: `${BASE}/app/company-001/configuracion/limites`,
  previa: `${BASE}/app/company-001/configuracion/limites-previa`,
}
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
const enEsta = async (donde, recorrido) => {
  await ir(RUTAS[donde])
  const desde = puts.length
  await recorrido(donde)
  return puts.slice(desde)
}
const igual = (a, b, que) => {
  assert.ok(a.length > 0, `${que}: la pantalla actual guarda algo`)
  assert.deepEqual(b, a, `${que}: los MISMOS pedidos\n  actual ${JSON.stringify(a)}\n  previa ${JSON.stringify(b)}`)
  console.log(`  ${que}: ${a.length} PUT idénticos (${a.map((x) => x.ruta.split("?")[0]).join(", ")})`)
}

// ── 1 · dos límites y un consumo ────────────────────────────────────
const cambiar = async () => {
  await clic("limite-tipo-truck"); await escribir("85")
  await clic("limite-tipo-bus"); await escribir("95")
  await clic("limites-pestana-consumo")
  await clic("limite-tipo-truck"); await escribir("4.2")
  await guardar()
}
igual(await enEsta("actual", cambiar), await enEsta("previa", cambiar), "dos límites y un consumo")

// ── 2 · volver al valor de la plataforma ────────────────────────────
const aPlataformaActual = async () => {
  await clic("limite-tipo-bus")
  await clic("limite-a-plataforma")
  await guardar()
}
const aPlataformaPrevia = async () => {
  await clic("limites-restablecer")
  await guardar()
}
const a2 = await enEsta("actual", aPlataformaActual)
const p2 = await enEsta("previa", aPlataformaPrevia)
igual(a2, p2, "volver al de la plataforma")
assert.equal(p2[0].cuerpo.limite_kmh, null, "y lo que viaja es `limite_kmh: null`")

// ── 3 · fuera de rango no se guarda ─────────────────────────────────
for (const donde of ["actual", "previa"]) {
  await ir(RUTAS[donde])
  await clic("limite-tipo-car"); await escribir("500")
  assert.ok(await p.locator("[data-prueba='limites-guardar']").isDisabled(), `${donde}: 500 km/h no deja guardar`)
}
console.log("  fuera de rango: ninguna de las dos deja guardar")

// ── 4 · su diseño ───────────────────────────────────────────────────
await ir(RUTAS.previa)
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
assert.ok(await p.locator("[data-prueba='limites-restablecer']").isDisabled(), "en consumo «Restablecer» va deshabilitado")
assert.match(await p.locator("[data-prueba='limites-restablecer']").getAttribute("title"), /no tiene un valor de fábrica/, "con el motivo")
await clic("limites-pestana-velocidad")
await p.screenshot({ path: `${SALIDA}/1440.png` })
console.log("  su diseño: los dibujos, los cortes reales, el precio, los sin tipo")

// ── 5 · anchos ──────────────────────────────────────────────────────
for (const [nombre, w, h] of [["1920", 1920, 1080], ["1440", 1440, 900], ["1366", 1366, 768], ["1280", 1280, 800],
                              ["1024", 1024, 768], ["1366-zoom125", 1093, 614], ["1366-zoom150", 911, 512], ["telefono", 390, 844]]) {
  await p.setViewportSize({ width: w, height: h })
  await ir(RUTAS.previa)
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
console.log("OK limites_previa")

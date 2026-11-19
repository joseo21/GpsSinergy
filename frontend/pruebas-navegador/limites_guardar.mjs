/*
 * LIMITES: APRETAR «GUARDAR» MANDA EL PEDIDO (13-11-2026).
 *
 * Ninguna prueba apretaba Guardar en Límites: `configuracion.mjs` solo
 * mide que salir con cambios pregunte y que nada se escriba SIN
 * confirmar. El 13-11-2026 el usuario guardo 85 y volvio a la
 * plataforma en produccion, y no llego ningun PUT ni quedo auditoria.
 *
 * Aca la API simulada TIENE ESTADO para los limites --el PUT cambia lo
 * que devuelve el GET siguiente-- porque el segundo guardado (volver a
 * la plataforma) solo existe si el primero quedo guardado. Los tipos son
 * los de produccion de la empresa 1 al 13-11-2026: no hay Furgon.
 *
 * Se escribe con el TECLADO, como una persona, y no con `fill`.
 *
 * Y vigila el id de empresa: los PUT tienen que salir con
 * `empresa=company-001` y la consola no puede tener ningun aviso `[ids]`.
 *
 *     SPEC=limites_guardar.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/limites_guardar"
mkdirSync(SALIDA, { recursive: true })

const propios = {}
const FABRICA = { bus: 100, car: 120, pickup: 120, trailer: 90, truck: 90 }
const EQUIPOS = { bus: 23, car: 44, pickup: 1, trailer: 11, truck: 23 }
const limites = () => ({
  tipos: Object.keys(FABRICA).map((t) => ({
    asset_type: t, limite_propio: propios[t] ?? null, limite_fabrica: FABRICA[t], equipos: EQUIPOS[t],
  })),
  sinTipo: 0, sinTipoVehiculos: [],
})

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 1000 } })
const p = await ctx.newPage()
const errores = []
const consola = []
const escrituras = []
p.on("pageerror", (e) => errores.push(String(e)))
p.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") consola.push(m.text()) })
await ctx.route("**/*", async (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
await ctx.route("**/api/**", async (r) => {
  const q = r.request()
  const url = new URL(q.url())
  if (q.method() !== "GET" && !/auth\//.test(url.pathname)) {
    escrituras.push({ metodo: q.method(), ruta: url.pathname, query: url.search, cuerpo: q.postData() })
  }
  const m = url.pathname.match(/^\/api\/limites-velocidad\/([^/]+)$/)
  if (m && q.method() === "PUT") {
    const v = JSON.parse(q.postData() || "{}").limite_kmh
    if (v === null) delete propios[m[1]]
    else propios[m[1]] = v
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) })
  }
  if (url.pathname === "/api/limites-velocidad") {
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(limites()) })
  }
  return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(q.url(), q.postData())) })
})

await p.goto(`${BASE}/app/company-001/configuracion/limites`, { waitUntil: "networkidle" })
await p.locator("[data-prueba='limite-tipo-truck']").waitFor({ timeout: 15000 })

const campo = p.locator("[data-prueba='limite-campo']")
const guardar = p.locator("[data-prueba='limites-guardar']")
const pie = p.locator("[data-prueba='limites-mensaje']")
const escribirConTeclado = async (texto) => {
  await campo.click()
  await p.keyboard.press("Control+a")
  await p.keyboard.type(texto, { delay: 40 })
  await p.waitForTimeout(200)
}
// VOLVER A LA PLATAFORMA ES VACIAR EL CAMPO (pantalla de Sebastián desde el
// 19-11-2026: no tiene el botón «usar el de la plataforma»; el campo vacío
// muestra el de la plataforma y al guardar viaja `limite_kmh: null`).
const aLaPlataforma = async () => {
  await campo.click({ clickCount: 3 })
  await p.keyboard.press("Backspace")
}
const guardadoEnElDetalle = async () => (await p.innerText("[data-prueba='limite-detalle']")).replace(/\s+/g, " ")
const estadoDelBoton = async () => `«${(await guardar.innerText()).trim()}» ${(await guardar.isDisabled()) ? "deshabilitado" : "habilitado"}`

await p.locator("[data-prueba='limite-tipo-truck']").click()
assert.equal(await campo.inputValue(), "", "Camión arranca con el de la plataforma (campo vacío)")

// ── 0 · 90 -> 85 -> plataforma SIN guardar: no hay nada que guardar ──
await escribirConTeclado("85")
await aLaPlataforma()
await p.waitForTimeout(200)
console.log(`0 · 85 y de vuelta sin guardar: ${await estadoDelBoton()}`)
assert.ok(await guardar.isDisabled(), "volver al valor guardado no deja nada que guardar")

// ── 1 · 85 y Guardar ────────────────────────────────────────────────
await escribirConTeclado("85")
console.log(`1 · escrito 85: ${await estadoDelBoton()} · pie: «${(await pie.innerText()).trim()}»`)
assert.ok(!(await guardar.isDisabled()), "con 85 escrito, Guardar se habilita")
await guardar.click()
await p.waitForTimeout(1500)
console.log(`  después de Guardar · pie: «${(await pie.innerText()).trim()}» · escrituras: ${JSON.stringify(escrituras)}`)
assert.equal(escrituras.length, 1, "Guardar manda UN pedido")
assert.equal(escrituras[0].ruta, "/api/limites-velocidad/truck", "al tipo elegido")
assert.deepEqual(JSON.parse(escrituras[0].cuerpo), { limite_kmh: 85 }, "con 85")
assert.match(await pie.innerText(), /1 cambio guardado/, "y el pie lo dice")
assert.match(await guardadoEnElDetalle(), /Límite guardado 85 km\/h/, "el detalle dice que quedó guardado 85")
await p.screenshot({ path: `${SALIDA}/1-guardado-85.png` })

// ── 2 · usar el de la plataforma y Guardar ──────────────────────────
await aLaPlataforma()
await p.waitForTimeout(200)
console.log(`2 · volver a la plataforma: ${await estadoDelBoton()}`)
assert.ok(!(await guardar.isDisabled()), "volver a la plataforma es un cambio guardable")
await guardar.click()
await p.waitForTimeout(1500)
console.log(`  después de Guardar · pie: «${(await pie.innerText()).trim()}» · escrituras: ${JSON.stringify(escrituras.slice(1))}`)
assert.equal(escrituras.length, 2, "el segundo Guardar manda otro pedido")
assert.deepEqual(JSON.parse(escrituras[1].cuerpo), { limite_kmh: null }, "con null, que es «el de la plataforma»")
assert.equal(await campo.inputValue(), "", "y el campo vuelve a vacío: rige el de la plataforma")
await p.screenshot({ path: `${SALIDA}/2-vuelta-plataforma.png` })

console.log(`query de los PUT: ${escrituras.map((e) => e.query).join(" · ")}`)
// EL ID DE EMPRESA VIAJA PREFIJADO (regla de CLAUDE.md): hasta el
// 13-11-2026 la puerta lo pelaba a «1» y dejaba un aviso `[ids]`.
for (const e of escrituras) assert.equal(e.query, "?empresa=company-001", `la empresa va como company-001: ${e.query}`)
const avisosDeIds = consola.filter((t) => t.startsWith("[ids]"))
assert.deepEqual(avisosDeIds, [], `ningún aviso [ids] en la consola: ${avisosDeIds.join(" | ")}`)
await nav.close()
assert.deepEqual(errores, [], `sin errores de pagina: ${errores.join(" | ")}`)
if (consola.length) console.log(`consola: ${consola.join(" | ")}`)
console.log("\n  OK: en Límites, Guardar manda el PUT con 85 y después con null, con la empresa prefijada, y el pie y la fila lo dicen")

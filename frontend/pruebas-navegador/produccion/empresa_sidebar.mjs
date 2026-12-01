/*
 * LA EMPRESA ELEGIDA SE MANTIENE AL NAVEGAR POR EL MENU, EN PRODUCCION
 * (01-12-2026). Con el verificador, de SOLO LECTURA (todo lo que no sea GET a
 * /api/ se aborta, como en verificar.mjs). Elige EMPRESA (por defecto la de
 * VERIFICADOR_EMPRESA) por la direccion y recorre el menu con F5 y
 * atras/adelante, a 1.440, 1.024, zoom 125/150 % y telefono.
 *
 *     GUION=empresa_sidebar.mjs ./pruebas-navegador/produccion/verificar.sh
 *     EMPRESA=company-035 GUION=empresa_sidebar.mjs ./pruebas-navegador/produccion/verificar.sh
 *
 * Solo prueba de verdad si el verificador tiene MAS DE UNA empresa: con una
 * sola, «la primera de la lista» y «la elegida» son la misma y el defecto no
 * se ve. Lo dice al empezar.
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { recorrerElMenu } from "./recorridoDeEmpresa.mjs"

const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const EMPRESA = process.env.EMPRESA || process.env.VERIFICADOR_EMPRESA || "company-001"
const PERMITIDAS = /\/api\/auth\/(login|refresh|logout)|\/api\/geocode\/lookup$/
const SALIDA = "/salida/empresa_sidebar"

const nav = await firefox.launch()
const fallas = []
const bloqueadas = []
for (const [nombre, w, h, dpr] of [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  await ctx.route("**/api/**", (r) => {
    const q = r.request()
    if (q.method() !== "GET" && !PERMITIDAS.test(q.url())) { bloqueadas.push(`${q.method()} ${new URL(q.url()).pathname}`); return r.abort() }
    return r.continue()
  })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(e.message))
  // DIAGNOSTICO (01-12-2026): cada error de consola va con los pedidos que
  // fallaron en los 3 s anteriores --cual archivo o pedido, con su codigo o
  // su motivo-- y si fue un CORTE DE NAVEGACION (NS_BINDING_ABORTED: la
  // prueba cambio de pantalla o recargo con el pedido en vuelo).
  const fallidos = []
  const corto = (u) => { try { const x = new URL(u); return x.pathname + (x.search ? x.search.slice(0, 40) : "") } catch { return u } }
  p.on("requestfailed", (q) => fallidos.push({ t: Date.now(), que: corto(q.url()), motivo: q.failure()?.errorText || "?" }))
  p.on("response", (r) => {
    if (r.status() >= 400 && /\/api\/|\/assets\//.test(r.url())) fallidos.push({ t: Date.now(), que: corto(r.url()), motivo: `HTTP ${r.status()}` })
  })
  p.on("console", (m) => {
    if (m.type() !== "error") return
    const cerca = fallidos.filter((f) => Date.now() - f.t < 3000)
    const corte = cerca.some((f) => /ABORT/i.test(f.motivo))
    const detalle = cerca.length ? cerca.map((f) => `${f.que} (${f.motivo})`).join(", ") : "sin pedido fallido cerca"
    errores.push(`consola: ${m.text().slice(0, 160)} -> ${detalle}${corte ? " [CORTE DE NAVEGACION]" : ""}`)
  })
  await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" })
  await p.fill("input[autocomplete='username']", process.env.VERIFICADOR_USUARIO)
  await p.fill("input[autocomplete='current-password']", process.env.VERIFICADOR_CLAVE)
  await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }), p.click("button[type='submit']")])
  await p.waitForLoadState("networkidle").catch(() => {})
  const empresas = await p.evaluate(async () => {
    const r = await fetch("/api/companies", { credentials: "include" })
    return r.ok ? r.json() : []
  })
  const elegida = empresas.find((e) => e.id === EMPRESA)
  if (nombre === "1440") console.log(`  el verificador ve ${empresas.length} empresa(s): ${empresas.map((e) => e.id).join(", ")}${empresas.length < 2 ? "  -> con UNA el defecto no se puede ver" : ""}`)
  assert.ok(elegida, `el verificador no tiene acceso a ${EMPRESA}`)
  // «Todas las empresas» es solo de plataforma: el verificador no la ve.
  const global = await p.locator("button[aria-label='Todas las empresas'], button[aria-controls='menu-global']").count()
  if (nombre === "1440") console.log(`  seccion «Todas las empresas» visible para el verificador: ${global ? "SI" : "no"}`)
  if (global) fallas.push(`${nombre}: el verificador ve «Todas las empresas»`)
  const r = await recorrerElMenu({ p, BASE, empresa: EMPRESA, nombre: elegida.name, salida: `${SALIDA}/${nombre}`, elegir: "url",
    // Una empresa que no existe: debe llevar a la de por defecto con el aviso.
    sinPermiso: nombre === "1440" ? "company-999" : "" })
  console.log(`\n== ${nombre}`)
  for (const l of r.lineas) console.log(l)
  fallas.push(...r.fallas.map((f) => `${nombre}: ${f}`))
  console.log(`  errores de consola (${nombre}): ${errores.length ? errores.join(" | ") : "ninguno"}`)
  if (errores.length) fallas.push(`${nombre}: errores de pagina o consola ${errores.join(" | ")}`)
  await ctx.close()
}
await nav.close()
console.log(`  escrituras bloqueadas: ${bloqueadas.length ? bloqueadas.join(", ") : "ninguna"}`)
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
assert.deepEqual(bloqueadas, [], "no intento escribir")
console.log("  OK: la empresa elegida se mantiene en todo el menu")

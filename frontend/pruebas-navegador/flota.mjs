/*
 * FLOTA CON SU DISEÑO (20-11-2026). Lo que cambió, y que todo lo que tiene
 * botón funcione o no se muestre:
 *
 *   itinerario     debajo de 1.024 px, TARJETAS (una por reporte, con la
 *                  banda de la alerta en su lugar); arriba, la tabla
 *   resumen del    debajo de 768 px, tarjetas; arriba, la tabla
 *   día
 *   pie de tabla   en UNA fila: «1–2 de 2 activos · Filas · ‹ 1/1 ›»
 *   terminal       «Comandos» no está conectada: el administrador de
 *                  plataforma la ve DESHABILITADA con el motivo, un cliente
 *                  no la ve, y nadie ve el campo para escribir un comando
 *   Ver recorrido  desde el detalle de una alerta de la bandeja abre
 *                  Flota → Itinerarios con ese vehículo, ese día y la alerta
 *                  marcada, y saca el pedido de la dirección
 *   permisos       un cliente que EDITA pero no crea ni borra no ve
 *                  «Eliminar activo», «Crear geocerca» en el mapa ni el
 *                  alta de un grupo de geocercas: la API los rechazaría
 *
 * Lo que NO cambió --mapa, vivo, itinerario, reproductor, terminal-- lo
 * miden sus propias pruebas, corridas antes y después.
 *
 *     SPEC=flota.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { ALERTAS_ITINERARIO, DIA_ITINERARIO, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/flota"
mkdirSync(SALIDA, { recursive: true })

const diaDeChile = (iso) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Santiago" })
const ALERTA = ALERTAS_ITINERARIO[0]
const GRUPO = {
  clave: `${ALERTA.equipoId}|${ALERTA.reglaId}|${diaDeChile(ALERTA.inicio)}`, equipoId: ALERTA.equipoId,
  patente: ALERTA.patente, equipo: ALERTA.equipo, reglaId: ALERTA.reglaId, reglaNombre: ALERTA.reglaNombre,
  tipo: ALERTA.tipo, dia: diaDeChile(ALERTA.inicio), cuantas: 1, pendientes: 1, nivel: ALERTA.nivel,
  primera: ALERTA.inicio, ultima: ALERTA.inicio, alerta: { ...ALERTA, estado: "sin_atender", atenciones: [] },
}

// Un cliente que mira, edita activos y geocercas y ve itinerarios, pero no
// crea ni borra: lo que no puede hacer no se le muestra.
const funciones = {
  "assets-view": { view: true }, "assets-manage": { view: true, edit: true },
  "assets-itinerary": { view: true }, "geofences-view": { view: true },
  "geofences-manage": { view: true, edit: true }, "reports-view": { view: true },
}
const CLIENTE = {
  id: "user-010", dbId: 10, email: "edita@sinergy.cl", username: "edita@sinergy.cl", name: "Edita Sinborrar",
  nombre: "Edita", apellido: "Sinborrar", isPlatformAdmin: false, debeCambiarPassword: false,
  accesses: [{
    id: "100", userId: "user-010", companyId: "company-001", applicationId: "app-001", tenantId: 1,
    companyName: "Sinergy Interno", role: "3", roleId: "3", roleName: "Operador", status: "active", alcance: "todos",
    modules: ["assets", "geofences", "reports"].map((moduleId) => ({ moduleId, enabled: true })),
    functions: Object.entries(funciones).map(([functionId, permissions]) => ({ functionId, enabled: true, permissions })),
    scope: { type: "all-assets", assetIds: [], assetTagIds: [] },
    permissions: funciones,
  }],
}

const nav = await firefox.launch()
const abrir = async ({ usuario = null, ancho = 1440, alto = 900 } = {}) => {
  const ctx = await nav.newContext({ viewport: { width: ancho, height: alto } })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request()
    const ruta = new URL(q.url()).pathname
    const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
    if (usuario && /\/api\/auth\/(me|refresh|login)/.test(q.url())) return json(usuario)
    if (ruta === "/api/alertas/grupos") return json({ grupos: [GRUPO], grupos_total: 1, alertas_total: 1, hayMas: false })
    if (ruta === "/api/alertas/acciones") return json([])
    // La API real manda la aplicacion de cada activo; el alcance de un
    // usuario de empresa la compara (`useAccessControl.accessAllowsAsset`).
    if (usuario && ruta === "/api/assets") {
      return json(para(q.url(), q.postData()).map((a) => ({ ...a, applicationId: "app-001" })))
    }
    return json(para(q.url(), q.postData()))
  })
  return { ctx, p, errores }
}
const ir = async (p, url) => {
  const go = () => p.goto(`${BASE}${url}`, { waitUntil: "networkidle" })
  await go().catch(go)
  await p.waitForTimeout(1500)
}
const solapa = async (p, clave) => {
  await p.locator(`[data-prueba="solapa-${clave}"]`).first().click()
  await p.waitForTimeout(800)
}
const armarRecorrido = async (p) => {
  await solapa(p, "itinerarios")
  await p.getByRole("button", { name: "Fecha", exact: true }).click()
  await p.waitForTimeout(300)
  const fechas = p.locator('input[data-campo-fecha]')
  await fechas.nth(0).fill(DIA_ITINERARIO)
  await fechas.nth(1).fill(DIA_ITINERARIO)
  await p.locator('[data-prueba="abrir-vehiculos"]').click()
  await p.waitForTimeout(300)
  await p.locator('[data-prueba="vehiculo-ABCD11"]').click()
  await p.waitForTimeout(300)
  await p.locator('[data-prueba="abrir-vehiculos"]').click()
  await p.keyboard.press("Escape")
  await p.getByRole("button", { name: "Buscar recorrido", exact: true }).click()
  await p.waitForTimeout(2500)
}
const visible = (p, sel) => p.locator(sel).first().isVisible().catch(() => false)

// ── 1 · Administrador de plataforma, 1.440 ─────────────────────────
{
  const { ctx, p, errores } = await abrir()
  // Los pedidos de la carga, para contar los de cada recurso (24-11-2026).
  const pedidos = []
  p.on("request", (q) => pedidos.push(new URL(q.url()).pathname))
  await ir(p, "/app/company-001/activos")
  const deCatalogos = (r) => pedidos.filter((x) => x === r).length
  // La sesion y Flota piden la MISMA lista: una sola vez por carga.
  assert.equal(deCatalogos("/api/assets"), 1, `/api/assets una vez por carga (${deCatalogos("/api/assets")})`)
  // Los catalogos de la empresa tampoco se piden dos veces (sesion + App.vue).
  for (const r of ["/api/asset-tags", "/api/geofences", "/api/report-templates"])
    assert.ok(deCatalogos(r) <= 1, `${r} una vez por carga (${deCatalogos(r)})`)
  console.log(`  pedidos de la carga: ${pedidos.filter((x) => x.startsWith("/api/")).length} a la API, /api/assets ${deCatalogos("/api/assets")}`)

  const pie = await p.evaluate(() => {
    const f = document.querySelector("[data-prueba='pie-tabla-flota']")
    const r = f.getBoundingClientRect()
    const hijos = [...f.querySelectorAll("button, select")].map((e) => Math.round(e.getBoundingClientRect().top))
    return { alto: Math.round(r.height), texto: f.innerText.replace(/\s+/g, " ").trim(), filas: new Set(hijos).size }
  })
  console.log(`  pie de tabla: ${pie.alto} px, «${pie.texto}», ${pie.filas} fila(s) de controles`)
  assert.ok(pie.alto <= 52 && pie.filas === 1, "el pie de la tabla va en una fila")
  assert.match(pie.texto, /1–2 de 2 activos/)
  assert.ok(await p.locator("[aria-label='Página anterior']").count(), "la paginación conserva sus botones")

  // El terminal: «Comandos» deshabilitada con su motivo, sin campo de comando.
  await p.locator("tbody tr[data-activo-id]").first().click({ button: "right" })
  await p.waitForTimeout(500)
  assert.ok(await p.getByRole("button", { name: /^Eliminar activo$/ }).count(), "la plataforma puede borrar")
  await p.getByRole("button", { name: /^Terminal$/i }).first().click()
  await p.waitForTimeout(1500)
  const comandos = p.locator("[data-prueba='terminal-comandos']")
  assert.equal(await comandos.count(), 1, "la plataforma ve «Comandos»")
  assert.ok(await comandos.isDisabled(), "deshabilitada")
  assert.match(await comandos.innerText(), /sin conectar/i, "y dice por qué")
  assert.match(await comandos.getAttribute("title"), /todavía no está habilitado/)
  assert.equal(await p.locator("[data-terminal-input]").count(), 0, "sin campo para escribir un comando")
  await p.screenshot({ path: `${SALIDA}/terminal-plataforma.png` })
  await p.keyboard.press("Escape")
  await p.waitForTimeout(300)

  // Itinerario a 1.440: la tabla, no las tarjetas.
  await ir(p, "/app/company-001/activos")
  await armarRecorrido(p)
  assert.ok(await visible(p, "tr[data-prueba='banda-alerta-501']"), "la banda de la alerta")
  assert.equal(await visible(p, "[data-prueba='itinerario-tarjetas']"), false, "a 1.440 la tabla, sin tarjetas")
  await p.screenshot({ path: `${SALIDA}/itinerario-1440.png` })
  assert.deepEqual(errores, [], `sin errores: ${errores.join(" | ")}`)
  await ctx.close()
  console.log("  plataforma: pie en una fila, Comandos deshabilitada, tabla del itinerario a 1.440")
}

// ── 2 · Itinerario y resumen del día en pantallas angostas ────────
for (const [nombre, ancho, alto] of [["900", 900, 900], ["telefono", 390, 844]]) {
  const { ctx, p, errores } = await abrir({ ancho, alto })
  await ir(p, "/app/company-001/activos")
  await armarRecorrido(p)
  const tarjetas = p.locator("[data-prueba='itinerario-tarjetas']")
  await tarjetas.scrollIntoViewIfNeeded().catch(() => {})
  assert.ok(await tarjetas.isVisible(), `${nombre}: el itinerario en tarjetas`)
  const cuantas = await tarjetas.locator("article").count()
  assert.ok(cuantas > 0, `${nombre}: una tarjeta por reporte (${cuantas})`)
  assert.ok(await tarjetas.locator("[data-prueba='banda-alerta-501']").isVisible(), `${nombre}: con la banda de la alerta`)
  const desborde = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  assert.ok(desborde <= 0, `${nombre}: sin desborde (${desborde})`)
  await p.screenshot({ path: `${SALIDA}/itinerario-${nombre}.png` })

  // El resumen del día.
  await p.locator("button", { hasText: /Resumen/ }).first().click()
  await p.waitForTimeout(1500)
  const resumen = await visible(p, "[data-prueba='resumen-dia-tarjetas']")
  assert.equal(resumen, ancho < 768, `${nombre}: el resumen del día en tarjetas solo debajo de 768`)
  await p.screenshot({ path: `${SALIDA}/resumen-${nombre}.png` })
  assert.deepEqual(errores, [], `sin errores: ${errores.join(" | ")}`)
  await ctx.close()
  console.log(`  ${nombre}: ${cuantas} tarjetas de itinerario, resumen en tarjetas: ${resumen}`)
}

// ── 3 · «Ver recorrido» desde la bandeja ───────────────────────────
{
  const { ctx, p, errores } = await abrir()
  await ir(p, "/app/company-001/alertas")
  await p.locator("[data-prueba^='fila-']").first().locator("button").first().click()
  await p.waitForTimeout(800)
  const enlace = p.locator("[data-prueba='ver-recorrido']")
  assert.equal(await enlace.count(), 1, "el detalle ofrece «Ver recorrido»")
  await p.screenshot({ path: `${SALIDA}/bandeja-ver-recorrido.png` })
  const href = await enlace.getAttribute("href")
  console.log(`  Ver recorrido -> ${href}`)
  assert.match(href, /\/app\/company-001\/activos\?/)
  const q = new URL(href, "http://x").searchParams
  assert.deepEqual([q.get("ver"), q.get("equipo"), q.get("fecha"), q.get("alerta")],
    ["itinerario", "1", DIA_ITINERARIO, "501"], "el vehículo DESNUDO, el día y la alerta")
  await enlace.click()
  await p.waitForURL(/\/activos/, { timeout: 15000 })
  await p.waitForTimeout(4000)
  const fechas = await p.locator('input[data-campo-fecha]').evaluateAll((xs) => xs.slice(0, 2).map((x) => x.value))
  const diaCl = `${DIA_ITINERARIO.slice(8, 10)}-${DIA_ITINERARIO.slice(5, 7)}-${DIA_ITINERARIO.slice(0, 4)}`
  assert.deepEqual(fechas, [diaCl, diaCl], "el itinerario de ESE día, en dd-mm-aaaa")
  const banda = p.locator("[data-prueba='banda-alerta-501']:visible").first()
  await banda.waitFor({ timeout: 15000 })
  const sombra = await banda.evaluate((e) => getComputedStyle(e).boxShadow)
  assert.match(sombra, /16, 35, 114/, `la alerta queda MARCADA (${sombra})`)
  assert.ok(!/ver=itinerario/.test(p.url()), "y el pedido sale de la dirección")
  await p.screenshot({ path: `${SALIDA}/ver-recorrido.png` })
  assert.deepEqual(errores, [], `sin errores: ${errores.join(" | ")}`)
  await ctx.close()
  console.log("  Ver recorrido: Flota → Itinerarios, el día y la alerta marcada")
}

// ── 4 · Un cliente que edita pero no crea ni borra ─────────────────
{
  const { ctx, p, errores } = await abrir({ usuario: CLIENTE })
  await ir(p, "/app/company-001/activos")
  await p.screenshot({ path: `${SALIDA}/cliente.png` })
  assert.equal(await p.getByRole("button", { name: /Agregar activo/ }).count(), 0, "sin crear: no hay «Agregar activo»")
  await p.locator("tbody tr[data-activo-id]").first().click({ button: "right" })
  await p.waitForTimeout(500)
  assert.ok(await p.getByRole("button", { name: /^Editar$/ }).count(), "edita: «Editar» sí")
  assert.equal(await p.getByRole("button", { name: /^Eliminar activo$/ }).count(), 0, "sin borrar: no hay «Eliminar activo»")
  await p.getByRole("button", { name: /^Terminal$/i }).first().click()
  await p.waitForTimeout(1500)
  assert.equal(await p.locator("[data-prueba='terminal-comandos']").count(), 0, "un cliente no ve «Comandos»")
  assert.equal(await p.locator("[data-terminal-input]").count(), 0, "ni el campo de comando")
  await p.screenshot({ path: `${SALIDA}/terminal-cliente.png` })
  await p.keyboard.press("Escape")
  await ir(p, "/app/company-001/activos")
  await p.locator("button[title='Herramientas']").first().click()
  await p.waitForTimeout(300)
  await p.locator("button[title='Geocerca']").first().click()
  await p.waitForTimeout(300)
  assert.equal(await p.locator("button[title='Crear geocerca']").count(), 0, "sin crear: no hay «Crear geocerca» en el mapa")
  await p.keyboard.press("Escape")
  await solapa(p, "geocercas")
  assert.equal(await p.getByPlaceholder("Nombre del grupo").count(), 0, "ni el alta de un grupo de geocercas")
  assert.deepEqual(errores, [], `sin errores: ${errores.join(" | ")}`)
  await ctx.close()
  console.log("  cliente: sin Eliminar, sin Comandos, sin Crear geocerca ni grupo")
}

await nav.close()
console.log("OK flota")

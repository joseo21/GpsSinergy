/*
 * LOS MODALES QUEDAN ENCIMA DE LA BARRA LATERAL Y DEL MAPA, EN PRODUCCION
 * (11-12-2026), de solo lectura. La escala de capas (04-12-2026) se probo
 * con la API simulada (`dialogos_capas.mjs`); esto abre con el verificador,
 * a 1.024 y con zoom 125/150 %, los que el verificador PUEDE abrir:
 *
 *   Informes · Ejecutar            el modal de informes y la barra
 *   Flota → Informes · Ejecutar    el mismo, abierto encima del MAPA
 *   Agregar activo / Usuarios      se anota si el boton ni se ve (sin permiso)
 *
 * Sobre una grilla de TODO el modal, ningun punto cae en la barra, el
 * encabezado o el mapa; y un clic donde esta la barra no navega.
 *
 *     GUION=modales_sobre_barra.mjs ./pruebas-navegador/produccion/verificar.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const ANCHOS = [["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25], ["zoom150", 1024, 576, 1.5]]
const nav = await firefox.launch()
const fallas = []
const filas = []

const entrar = async (ctx) => {
  const p = await ctx.newPage()
  await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" })
  await p.fill("input[autocomplete='username']", process.env.VERIFICADOR_USUARIO)
  await p.fill("input[autocomplete='current-password']", process.env.VERIFICADOR_CLAVE)
  await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }), p.click("button[type='submit']")])
  await p.waitForLoadState("networkidle").catch(() => {})
  return p
}
const ir = async (p, ruta) => {
  for (let i = 0; i < 3; i += 1) { try { await p.goto(`${BASE}${ruta}`, { waitUntil: "networkidle", timeout: 60000 }); break } catch { await p.waitForTimeout(1500) } }
  await p.waitForTimeout(2500)
}
const medir = (p) => p.evaluate(() => {
  const barra = document.querySelector('[data-prueba="menu-compacto"]')?.closest("aside")
  const encabezado = document.querySelector("header")
  const mapa = document.querySelector(".leaflet-container")
  const vw = innerWidth, vh = innerHeight
  const visible = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0 }
  const fuera = (e) => !(barra && barra.contains(e)) && !(encabezado && encabezado.contains(e))
  const marco = document.querySelector("#app > div")
  const nativo = [...document.querySelectorAll("dialog[open]")].filter(visible).at(-1)
  const fijos = [...document.querySelectorAll("body *")].filter((e) => e !== marco && getComputedStyle(e).position === "fixed" && visible(e) && fuera(e))
    .filter((e) => { const r = e.getBoundingClientRect(); return r.width * r.height > 0.04 * vw * vh })
  const dialogo = nativo || fijos.at(-1)
  if (!dialogo) return { hay: false }
  const r = dialogo.getBoundingClientRect()
  const malos = new Set()
  for (let i = 0; i <= 24; i += 1) for (let j = 0; j <= 16; j += 1) {
    const x = Math.min(vw - 1, Math.max(0, r.left + (r.width * i) / 24)), y = Math.min(vh - 1, Math.max(0, r.top + (r.height * j) / 16))
    const e = document.elementFromPoint(x, y)
    if (!e) continue
    if (barra?.contains(e)) malos.add("barra lateral")
    else if (encabezado?.contains(e) && !dialogo.contains(e)) malos.add("encabezado")
    else if (mapa?.contains(e) && !dialogo.contains(e)) malos.add("mapa")
  }
  return { hay: true, malos: [...malos], caja: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] }
})

for (const [ancho, w, h, dpr] of ANCHOS) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, timezoneId: "America/Santiago" })
  await ctx.route("**/api/**", (r) => (r.request().method() !== "GET" && !/auth\/(login|refresh|logout)|geocode\/lookup$/.test(r.request().url()) ? r.abort() : r.continue()))
  const p = await entrar(ctx)
  const caso = async (nombre, abrir) => {
    let abierto = false
    try { abierto = await abrir() } catch (e) { fallas.push(`${ancho} · ${nombre}: no se pudo abrir (${String(e).split("\n")[0].slice(0, 140)})`); return }
    if (abierto === "sin-permiso") { filas.push(`${ancho} · ${nombre}: el verificador no ve el boton (sin permiso): NO SE PUEDE MEDIR aca`); return }
    await p.waitForTimeout(1200)
    const m = await medir(p)
    const antes = p.url()
    await p.mouse.click(38, Math.round(h * 0.55))
    await p.waitForTimeout(800)
    const navego = p.url() !== antes
    filas.push(`${ancho} · ${nombre}: ${m.hay ? `caja ${m.caja} · tapado por: ${m.malos.join(", ") || "nada"}` : "NO HAY MODAL"} · clic en la barra ${navego ? "NAVEGO" : "no navega"}`)
    if (!m.hay) fallas.push(`${ancho} · ${nombre}: no aparecio el modal`)
    if (m.malos?.length) fallas.push(`${ancho} · ${nombre}: tapado por ${m.malos.join(", ")}`)
    if (navego) fallas.push(`${ancho} · ${nombre}: un clic en la barra navego a ${p.url()}`)
    await p.keyboard.press("Escape").catch(() => {})
  }
  const ejecutar = async () => {
    const b = p.locator("main").getByRole("button", { name: "Ejecutar", exact: true }).filter({ visible: true }).first()
    await b.click({ timeout: 15000 })
    return true
  }
  await ir(p, "/app/company-001/informes")
  await caso("Informes · Ejecutar", ejecutar)
  await ir(p, "/app/company-001/activos")
  await caso("Flota → Informes · Ejecutar (sobre el mapa)", async () => {
    await p.locator("main [role=tab], main button, main a").filter({ hasText: /^Informes/ }).filter({ visible: true }).first().click()
    await p.waitForTimeout(1500)
    return ejecutar()
  })
  await ir(p, "/app/company-001/activos")
  await caso("Agregar activo", async () => {
    const b = p.getByRole("button", { name: /Agregar activo/ }).filter({ visible: true })
    if (!(await b.count())) return "sin-permiso"
    await b.first().click()
    return true
  })
  await ir(p, "/usuarios")
  await caso("Usuarios · editar", async () => {
    if (!/usuarios/.test(p.url())) return "sin-permiso"
    const b = p.getByRole("button", { name: /^Editar/ }).filter({ visible: true })
    if (!(await b.count())) return "sin-permiso"
    await b.first().click()
    return true
  })
  await ctx.close()
}
await nav.close()
console.log(filas.map((f) => `  ${f}`).join("\n"))
console.log(fallas.length ? `  FALLAS:\n    ${fallas.join("\n    ")}` : "  OK: los modales que el verificador puede abrir quedan encima de la barra y del mapa")
assert.deepEqual(fallas, [], "los modales quedan encima")

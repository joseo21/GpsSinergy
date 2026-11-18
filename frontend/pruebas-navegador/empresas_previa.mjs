/*
 * EMPRESAS CON LOS ARCHIVOS DE SEBASTIÁN (vista previa, 18-11-2026).
 *
 * Su `CompanyManagementView` y sus componentes tal cual, con nuestros datos.
 * Contra una API simulada que anota cada escritura:
 *
 *   la lista       las tres empresas de la API, con su tira y su filtro
 *   crear          un RUT mal escrito no pasa; el bueno manda POST con el
 *                  RUT y el correo, y el contacto por SU endpoint
 *   editar         solo el contacto: nombre, RUT y correo apagados; guardar
 *                  manda el PATCH del contacto y nada mas
 *   lo que no hay  suspender o activar, el estado, la ciudad y la region:
 *                  deshabilitados y con el motivo, y nada se escribe
 *   anchos         1.920 a 1.024 y el zoom de Windows, sin desborde
 *
 *     GUARDAR=1 SPEC=empresas_previa.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { CATALOGO_ADMINISTRACION, EMPRESAS, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const RUTA = `${BASE}/app/company-001/empresas-previa`
const SALIDA = "/salida/empresas_previa"
mkdirSync(SALIDA, { recursive: true })

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const errores = []
const escrituras = []
const empresas = structuredClone(EMPRESAS)
p.on("pageerror", (e) => errores.push(String(e)))
p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errores.push(m.text()) })
await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
await ctx.route("**/api/**", (r) => {
  const q = r.request()
  const ruta = new URL(q.url()).pathname
  const json = (cuerpo, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(cuerpo) })
  if (q.method() !== "GET" && !/auth\//.test(q.url()))
    escrituras.push({ metodo: q.method(), ruta, cuerpo: JSON.parse(q.postData() || "{}") })
  if (q.method() === "GET" && ruta === "/api/companies") return json(empresas)
  if (q.method() === "POST" && ruta === "/api/companies") {
    const d = JSON.parse(q.postData())
    const nueva = { id: "company-004", tenantId: 4, name: d.name, rut: d.rut, email: d.email, status: "active",
                    applicationId: "app-004", contactName: "", contactPhone: "" }
    empresas.push(nueva)
    return json(nueva, 201)
  }
  const m = ruta.match(/^\/api\/companies\/(company-\d+)\/contacto$/)
  if (m && q.method() === "PATCH") {
    const d = JSON.parse(q.postData())
    Object.assign(empresas.find((e) => e.id === m[1]), d)
    return json({ ok: true })
  }
  if (ruta === "/api/catalog") return json(CATALOGO_ADMINISTRACION)
  return json(para(q.url(), q.postData()))
})
const ir = () => p.goto(RUTA, { waitUntil: "networkidle" })
await ir().catch(ir)
await p.locator("main").getByText("Transportes San Pedro").first().waitFor({ timeout: 15000 })
await p.waitForTimeout(500)

// ── la lista ───────────────────────────────────────────────────────────
const texto = await p.innerText("main")
for (const nombre of ["Sinergy Interno", "Transportes San Pedro", "Forestal Los Robles"])
  assert.ok(texto.includes(nombre), `lista «${nombre}»`)
assert.match(await p.innerText("header"), /Empresas/, "la cabecera dice el módulo")
await p.screenshot({ path: `${SALIDA}/1440-lista.png` })
assert.doesNotMatch(texto, /Reportes base/i, "sin «Reportes base»: no hay ese dato")
console.log("  la lista: las tres empresas de la API")

// ── crear ──────────────────────────────────────────────────────────────
await p.getByRole("button", { name: /Nueva empresa/ }).first().click()
const editor = p.locator(".company-editor-dialog")
await editor.waitFor({ timeout: 5000 })
for (const apagado of ["Santiago", "Metropolitana"])
  assert.ok(await editor.getByPlaceholder(apagado).isDisabled(), `«${apagado}» (ciudad/región) apagado: no se guarda`)
assert.ok(await editor.locator("select").first().isDisabled(), "el estado apagado: nace activa")
assert.match(await editor.innerText(), /todavía no se guardan/, "y dice por qué")
const campos = editor.locator("input")
await campos.nth(0).fill("Minera Norte")
await campos.nth(1).fill("76000000-1")
await editor.getByPlaceholder("Nombre del responsable").fill("Ana Pérez")
await editor.getByPlaceholder("+56 9 0000 0000").fill("+56 9 1234 5678")
await editor.getByPlaceholder("contacto@empresa.cl").fill("ana@minera.cl")
await editor.getByRole("button", { name: "Crear empresa" }).click()
await p.waitForTimeout(600)
assert.match(await editor.innerText(), /dígito verificador/, "un RUT mal escrito no pasa")
assert.equal(escrituras.length, 0, "y no se escribe nada")
await campos.nth(1).fill("76000000-0")
await editor.getByRole("button", { name: "Crear empresa" }).click()
await editor.waitFor({ state: "detached", timeout: 8000 })
const alta = escrituras.find((e) => e.metodo === "POST" && e.ruta === "/api/companies")
assert.ok(alta && alta.cuerpo.name === "Minera Norte" && /76\.000\.000-0/.test(alta.cuerpo.rut) && alta.cuerpo.email === "ana@minera.cl",
  `el alta manda nombre, RUT y correo: ${JSON.stringify(alta?.cuerpo)}`)
const contactoAlta = escrituras.find((e) => e.ruta === "/api/companies/company-004/contacto")
assert.ok(contactoAlta && contactoAlta.cuerpo.contactName === "Ana Pérez", "y el contacto por su endpoint")
console.log("  crear: valida el RUT, manda POST y el contacto aparte")

// ── editar: solo el contacto ───────────────────────────────────────────
const antes = escrituras.length
await p.locator("tr", { hasText: "Transportes San Pedro" }).getByRole("button", { name: "Configurar empresa" }).click()
const ficha = p.getByText("Resumen operativo")
await ficha.waitFor({ timeout: 5000 })
const suspender = p.getByRole("button", { name: /Suspender empresa|Activar empresa/ })
if (await suspender.count()) {
  assert.ok(await suspender.first().isDisabled(), "suspender o activar: deshabilitado")
  assert.match(await p.innerText("body"), /todavía no se guarda en la plataforma/, "con su motivo")
}
assert.doesNotMatch(await p.innerText("body"), /Reportes base|habilitados/, "la ficha tampoco lo muestra")
await p.screenshot({ path: `${SALIDA}/1440-ficha.png` })
await p.getByRole("button", { name: "Editar datos" }).first().click()
await editor.waitFor({ timeout: 5000 })
assert.ok(await campos.nth(0).isDisabled() && await campos.nth(1).isDisabled(), "nombre y RUT apagados al editar")
assert.ok(await editor.getByPlaceholder("contacto@empresa.cl").isDisabled(), "y el correo")
await editor.getByPlaceholder("+56 9 0000 0000").fill("+56 9 7777 8888")
await p.screenshot({ path: `${SALIDA}/1440-editar.png` })
await editor.getByRole("button", { name: "Guardar cambios" }).click()
await editor.waitFor({ state: "detached", timeout: 8000 })
const nuevas = escrituras.slice(antes)
assert.deepEqual(nuevas.map((e) => `${e.metodo} ${e.ruta}`), ["PATCH /api/companies/company-002/contacto"],
  `editar manda SOLO el contacto: ${JSON.stringify(nuevas)}`)
assert.equal(nuevas[0].cuerpo.contactPhone, "+56 9 7777 8888")
console.log("  editar: solo el contacto, por su endpoint; suspender apagado con su motivo")
await p.keyboard.press("Escape")
await p.getByRole("button", { name: "Cerrar" }).first().click().catch(() => {})
assert.deepEqual(errores, [], `sin errores: ${errores.join(" | ")}`)

// ── anchos ─────────────────────────────────────────────────────────────
for (const [nombre, w, h] of [["1920", 1920, 1080], ["1440", 1440, 900], ["1366", 1366, 768], ["1280", 1280, 800],
                              ["1024", 1024, 768], ["1366-zoom125", 1093, 614], ["1366-zoom150", 911, 512]]) {
  await p.setViewportSize({ width: w, height: h })
  await p.waitForTimeout(500)
  const m = await p.evaluate(() => {
    const ancho = document.documentElement.clientWidth
    const cortados = [...document.querySelectorAll("main button")].filter((b) => {
      const r = b.getBoundingClientRect()
      return r.width && (r.right > ancho + 1 || r.left < -1)
    }).map((b) => b.textContent.trim().slice(0, 30))
    return { desborde: document.documentElement.scrollWidth - ancho, cortados }
  })
  await p.screenshot({ path: `${SALIDA}/${nombre}.png` })
  console.log(`  ${nombre}: desborde ${m.desborde} px, botones fuera ${m.cortados.length}`)
  assert.ok(m.desborde <= 0, `${nombre}: la página no se desplaza de costado (${m.desborde} px)`)
  assert.deepEqual(m.cortados, [], `${nombre}: ningún botón fuera de la pantalla`)
}
await nav.close()
console.log("OK empresas_previa")

/*
 * EMPRESAS CON LOS ARCHIVOS DE SEBASTIÁN (la pantalla desde el 18-11-2026;
 * `/empresas-previa` redirige).
 *
 * Su `CompanyManagementView` y sus componentes tal cual, con nuestros datos.
 * Contra una API simulada que anota cada escritura:
 *
 *   la lista       las tres empresas de la API, con su tira y su filtro
 *   crear          un RUT mal escrito no pasa; el bueno manda POST con el
 *                  RUT, el correo, la region y la ciudad, y el contacto por
 *                  SU endpoint
 *   editar         la cuenta de plataforma edita la ficha (0068): manda SOLO
 *                  lo que cambio, y el contacto por su endpoint
 *   suspender      con confirmacion que dice lo que pasa; Cancelar no
 *                  escribe; confirmar manda la suspension y la lista dice
 *                  «Suspendida»; reactivar la vuelve
 *   filtrar        por region
 *   anchos         1.920 a 1.024 y el zoom de Windows, sin desborde
 *
 *     GUARDAR=1 SPEC=empresas.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { CATALOGO_ADMINISTRACION, EMPRESAS, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const RUTA = `${BASE}/app/company-001/empresas`
const SALIDA = "/salida/empresas"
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
                    applicationId: "app-004", contactName: "", contactPhone: "", region: d.region || "",
                    city: d.city || "" }
    empresas.push(nueva)
    return json(nueva, 201)
  }
  const m = ruta.match(/^\/api\/companies\/(company-\d+)\/contacto$/)
  if (m && q.method() === "PATCH") {
    const d = JSON.parse(q.postData())
    Object.assign(empresas.find((e) => e.id === m[1]), d)
    return json({ ok: true })
  }
  const f = ruta.match(/^\/api\/companies\/(company-\d+)$/)
  if (f && q.method() === "PATCH") {
    Object.assign(empresas.find((e) => e.id === f[1]), JSON.parse(q.postData()))
    return json({ id: f[1], cambios: 1 })
  }
  const su = ruta.match(/^\/api\/companies\/(company-\d+)\/suspension$/)
  if (su) {
    empresas.find((e) => e.id === su[1]).status = JSON.parse(q.postData()).suspendida ? "suspended" : "active"
    return json({ ok: true })
  }
  if (ruta === "/api/catalog") return json(CATALOGO_ADMINISTRACION)
  return json(para(q.url(), q.postData()))
})
const ir = () => p.goto(`${BASE}/app/company-001/empresas-previa`, { waitUntil: "networkidle" })
await ir().catch(ir)
await p.locator("main").getByText("Transportes San Pedro").first().waitFor({ timeout: 15000 })
await p.waitForTimeout(500)
assert.equal(new URL(p.url()).pathname, "/app/company-001/empresas", "la vista previa redirige a Empresas")

// ── la lista ───────────────────────────────────────────────────────────
const texto = await p.innerText("main")
for (const nombre of ["Sinergy Interno", "Transportes San Pedro", "Forestal Los Robles"])
  assert.ok(texto.includes(nombre), `lista «${nombre}»`)
assert.match(await p.innerText("header"), /Empresas/, "la cabecera dice el módulo")
await p.screenshot({ path: `${SALIDA}/1440-lista.png` })
assert.doesNotMatch(texto, /Reportes base/i, "sin «Reportes base»: no hay ese dato")
// Los activos y los usuarios los cuenta el SERVIDOR (18-11-2026): la pantalla
// los contaba sobre una lista que aca no se carga y decia 0 en todas.
const celdas = async (nombre) =>
  (await p.locator("main tr", { hasText: nombre }).first().locator("td").allInnerTexts()).map((t) => t.trim())
const sinergy = await celdas("Sinergy Interno")
assert.ok(sinergy.includes("104") && sinergy.includes("2"), `Sinergy Interno: 104 activos y 2 usuarios: ${sinergy}`)
const sanPedro = await celdas("Transportes San Pedro")
assert.ok(sanPedro.includes("1"), `San Pedro: 1 activo y 1 usuario: ${sanPedro}`)
console.log("  la lista: las tres empresas de la API, con los activos y usuarios del servidor")

// ── crear ──────────────────────────────────────────────────────────────
await p.getByRole("button", { name: /Nueva empresa/ }).first().click()
const editor = p.locator(".company-editor-dialog")
await editor.waitFor({ timeout: 5000 })
// companies-4 (30-12-2026): al crear no se muestra «Estado operativo»; toda empresa nace activa.
assert.equal(await editor.locator('[data-prueba="empresa-estado"]').count(), 0, "al crear no se elige el estado")
// REGION Y COMUNA SE ELIGEN (28-12-2026, companies-1): la comuna espera a la region.
assert.ok(await editor.locator('[data-prueba="empresa-comuna"]').isDisabled(), "sin region, la comuna esta apagada")
await editor.locator('[data-prueba="empresa-region"]').selectOption("Atacama")
const comunasAtacama = await editor.locator('[data-prueba="empresa-comuna"] option').allInnerTexts()
assert.ok(comunasAtacama.includes("Copiapó") && !comunasAtacama.includes("Temuco") && comunasAtacama.length === 10,
  `la comuna ofrece las 9 de Atacama: ${comunasAtacama.join(", ")}`)
await editor.locator('[data-prueba="empresa-comuna"]').selectOption("Copiapó")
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
// EL RUT NO SE REPITE (tanda 5): el de Sinergy Interno se marca junto al campo.
await campos.nth(1).fill("76000000-0")
assert.equal((await editor.locator('[data-prueba="empresa-rut-error"]').innerText()).trim(),
  "Ya existe la empresa Sinergy Interno con ese RUT", "el RUT de otra empresa se marca")
await editor.getByRole("button", { name: "Crear empresa" }).click()
await p.waitForTimeout(600)
assert.equal(escrituras.length, 0, "y no se crea")
await campos.nth(1).fill("77123456-9")
await editor.getByRole("button", { name: "Crear empresa" }).click()
await editor.waitFor({ state: "detached", timeout: 8000 }).catch(async (e) => { console.log("EDITOR:", (await editor.innerText()).slice(0, 600)); throw e })
const alta = escrituras.find((e) => e.metodo === "POST" && e.ruta === "/api/companies")
assert.ok(alta && alta.cuerpo.name === "Minera Norte" && /77\.123\.456-9/.test(alta.cuerpo.rut) && alta.cuerpo.email === "ana@minera.cl"
  && alta.cuerpo.region === "Atacama" && alta.cuerpo.city === "Copiapó",
  `el alta manda nombre, RUT, correo, región y ciudad: ${JSON.stringify(alta?.cuerpo)}`)
const contactoAlta = escrituras.find((e) => e.ruta === "/api/companies/company-004/contacto")
assert.ok(contactoAlta && contactoAlta.cuerpo.contactName === "Ana Pérez", "y el contacto por su endpoint")
console.log("  crear: valida el RUT, manda POST y el contacto aparte")

// ── editar la ficha (cuenta de plataforma) ─────────────────────────────
const antes = escrituras.length
await p.locator("tr", { hasText: "Transportes San Pedro" }).getByRole("button", { name: "Configurar empresa" }).click()
await p.getByText("Resumen operativo").waitFor({ timeout: 5000 })
assert.doesNotMatch(await p.innerText("body"), /Reportes base|habilitados/, "la ficha tampoco muestra «Reportes base»")
await p.screenshot({ path: `${SALIDA}/1440-ficha.png` })
await p.getByRole("button", { name: "Editar datos" }).first().click()
await editor.waitFor({ timeout: 5000 })
assert.ok(!(await campos.nth(0).isDisabled()) && !(await campos.nth(1).isDisabled()), "nombre y RUT se editan")
assert.ok(await editor.locator("select").first().isDisabled(), "el estado no: se suspende desde la ficha")
await editor.locator('[data-prueba="empresa-region"]').selectOption("Metropolitana de Santiago")
await editor.locator('[data-prueba="empresa-comuna"]').selectOption("Maipú")
await editor.getByPlaceholder("+56 9 0000 0000").fill("+56 9 7777 8888")
await p.screenshot({ path: `${SALIDA}/1440-editar.png` })
await editor.getByRole("button", { name: "Guardar cambios" }).click()
await editor.waitFor({ state: "detached", timeout: 8000 }).catch(async (e) => { console.log("EDITOR:", (await editor.innerText()).slice(0, 600)); throw e })
const nuevas = escrituras.slice(antes)
assert.deepEqual(nuevas.map((e) => `${e.metodo} ${e.ruta}`),
  ["PATCH /api/companies/company-002", "PATCH /api/companies/company-002/contacto"],
  `editar manda la ficha y el contacto: ${JSON.stringify(nuevas)}`)
assert.deepEqual(nuevas[0].cuerpo, { region: "Metropolitana de Santiago", city: "Maipú" }, "la ficha manda SOLO lo que cambió")
assert.equal(nuevas[1].cuerpo.contactPhone, "+56 9 7777 8888")
console.log("  editar: la ficha manda solo lo que cambió, y el contacto por su endpoint")

// ── suspender y reactivar, con confirmación ────────────────────────────
const antesDeSuspender = escrituras.length
await p.getByRole("button", { name: "Suspender empresa" }).click()
const confirmacion = p.locator("[data-prueba='empresas-suspension']")
await confirmacion.waitFor({ timeout: 5000 })
assert.match(await confirmacion.innerText(), /Cuenta suspendida, contacte a Sinergy/, "la confirmación dice lo que ven sus usuarios")
assert.match(await confirmacion.innerText(), /telemetría de sus equipos sigue llegando/, "y que la telemetría sigue")
await p.screenshot({ path: `${SALIDA}/1440-suspender.png` })
await confirmacion.getByRole("button", { name: "Cancelar" }).click()
assert.equal(escrituras.length, antesDeSuspender, "Cancelar no escribe nada")
await p.getByRole("button", { name: "Suspender empresa" }).click()
await confirmacion.getByRole("button", { name: "Suspender empresa" }).click()
await confirmacion.waitFor({ state: "detached", timeout: 8000 })
const suspension = escrituras.slice(antesDeSuspender)
assert.deepEqual(suspension.map((e) => [e.ruta, e.cuerpo.suspendida]), [["/api/companies/company-002/suspension", true]],
  "confirmar manda la suspensión")
await p.waitForTimeout(500)
assert.ok(await p.getByRole("button", { name: "Activar empresa" }).count(), "la ficha ofrece reactivarla")
await p.getByRole("button", { name: "Activar empresa" }).click()
await confirmacion.getByRole("button", { name: "Activar empresa" }).click()
await confirmacion.waitFor({ state: "detached", timeout: 8000 })
assert.equal(escrituras.at(-1).cuerpo.suspendida, false, "reactivar manda suspendida: false")
console.log("  suspender y reactivar: con confirmación; Cancelar no escribe")
await p.keyboard.press("Escape")
await p.getByRole("button", { name: "Cerrar" }).first().click().catch(() => {})

// ── filtrar por región ─────────────────────────────────────────────────
await p.waitForTimeout(400)
const region = p.locator("select").filter({ hasText: "Todas las regiones" }).first()
const regiones = await region.locator("option").allTextContents()
assert.ok(regiones.some((r) => /Atacama/.test(r)) && regiones.some((r) => /Metropolitana/.test(r)),
  `el filtro ofrece las regiones cargadas: ${regiones.join(" | ")}`)
await region.selectOption({ label: "Atacama" })
await p.waitForTimeout(400)
const filtrada = await p.innerText("main table")
assert.match(filtrada, /Minera Norte/)
assert.doesNotMatch(filtrada, /Transportes San Pedro/, "filtrar por región acota")
// UN SOLO FILTRO EN CASCADA (28-12-2026, companies-2): la comuna dentro de la region.
const comuna = p.locator("#company-city-filter").first()
assert.deepEqual((await comuna.locator("option").allInnerTexts()).slice(1), ["Copiapó"], "la comuna ofrece solo las de Atacama con empresas")
await region.selectOption({ label: "Todas las regiones" })
await p.waitForTimeout(300)
assert.ok(await comuna.isDisabled(), "sin region, la comuna queda apagada")
await region.selectOption({ index: 0 })
console.log("  filtrar por región: acota")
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
console.log("OK empresas")

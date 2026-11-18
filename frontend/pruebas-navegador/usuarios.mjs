/*
 * USUARIOS CON LA LISTA DE SEBASTIÁN (la pantalla desde el 18-11-2026;
 * `/usuarios-previa` redirige).
 *
 * Su `UserListPanel` tal cual --orden, vista en grilla, columna Acciones y
 * páginas-- sobre nuestra pantalla, que ya guardaba contra la API. Lo que el
 * cambio puede romper, contra la API simulada:
 *
 *   la lista       el administrador de plataforma se nombra («Todas las
 *                  empresas», «Todos»), la hora en 24 h, «Sin acceso aún»
 *   el orden       nombre al revés, y «Más accesos» pone primero al de
 *                  plataforma
 *   las páginas    15 personas en páginas de 10; cambiar el filtro vuelve a
 *                  la primera
 *   la grilla      la vista en tarjetas muestra a las mismas personas
 *   editar         el lápiz de la fila abre el editor de ESA persona
 *   ver detalle    el «⋮» abre el cajón, y suspender LLEGA a la API
 *   anchos         1.920 a 1.024 y el zoom de Windows: sin barra de costado
 *                  y con Acciones dentro de la lista
 *
 *     SPEC=usuarios.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { CATALOGO_ADMINISTRACION, EMPRESAS, USUARIOS, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const RUTA = `${BASE}/usuarios-previa`  // la direccion vieja: tiene que llegar
const SALIDA = "/salida/usuarios"
mkdirSync(SALIDA, { recursive: true })

// Doce personas mas de San Pedro, para que haya dos paginas.
const extra = Array.from({ length: 12 }, (_, i) => {
  const n = 10 + i
  const base = USUARIOS[1]
  return {
    ...structuredClone(base), id: `user-0${n}`, dbId: n, email: `persona${n}@sanpedro.cl`,
    username: `persona${n}@sanpedro.cl`, name: `Persona ${String.fromCharCode(65 + i)} Prueba`,
    nombre: "Persona", apellido: "Prueba", ultimoAcceso: null,
    accesses: base.accesses.map((a) => ({ ...a, id: `${n}0`, userId: `user-0${n}` })),
  }
})
const usuarios = [...structuredClone(USUARIOS), ...extra]

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const errores = []
const escrituras = []
p.on("pageerror", (e) => errores.push(String(e)))
p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errores.push(m.text()) })
await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
await ctx.route("**/api/**", (r) => {
  const q = r.request()
  const ruta = new URL(q.url()).pathname
  const json = (cuerpo, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(cuerpo) })
  if (q.method() !== "GET" && !/auth\//.test(q.url()))
    escrituras.push({ metodo: q.method(), ruta, cuerpo: JSON.parse(q.postData() || "{}") })
  if (q.method() === "GET" && ruta === "/api/companies") return json(EMPRESAS)
  if (q.method() === "GET" && ruta === "/api/users") return json(usuarios)
  if (ruta === "/api/catalog") return json(CATALOGO_ADMINISTRACION)
  return json(para(q.url(), q.postData()))
})
const ir = () => p.goto(RUTA, { waitUntil: "networkidle" })
await ir().catch(ir)
const total = p.locator("[data-prueba='usuarios-total']")
await total.waitFor({ timeout: 15000 })
await p.waitForTimeout(500)
assert.equal(new URL(p.url()).pathname, "/usuarios", "la vista previa redirige a Usuarios")

// ── la lista ───────────────────────────────────────────────────────────
assert.match(await total.innerText(), /15 usuarios/, "la lista dibuja a todos")
const fila = (id) => p.locator(`[data-prueba='usuario-${id}']`)
const buscador = p.locator("input[placeholder^='Buscar por nombre']").first()
// Con quince en orden alfabetico, cada uno se busca antes de mirarlo.
const buscar = async (texto) => { await buscador.fill(texto); await p.waitForTimeout(450) }
await buscar("Firefox")
const admin = await fila(USUARIOS[0].id).innerText()
assert.match(admin, /Administrador de plataforma/, "el de plataforma se nombra")
assert.match(admin, /Todas las empresas/, "y su empresa son todas")
assert.match(admin, /Todos/, "y sus accesos, todos")
assert.match(admin, /11-11-2026 09:42/, "el último ingreso en 24 h y hora de Chile")
await buscar("Marta")
const marta = await fila("user-002").innerText()
assert.match(marta, /Administrador/, "el rol del acceso")
assert.match(marta, /Transportes San Pedro/, "la empresa del acceso")
assert.match(marta, /1 acceso/)
await buscar("Soto")
assert.match(await fila("user-003").innerText(), /Sin acceso aún/, "quien nunca ingresó lo dice")
await buscar("")
assert.equal(await p.locator("option[value='pending']").count(), 0, "«Pendientes» no se ofrece: la API no tiene ese estado")
await p.screenshot({ path: `${SALIDA}/1440-lista.png` })
console.log("  la lista: rol, empresa, accesos y último ingreso de la API")

// ── las paginas ────────────────────────────────────────────────────────
const filas = p.locator("[data-prueba^='usuario-user-']")
assert.equal(await filas.count(), 10, "diez por página")
assert.match(await p.innerText("[data-prueba='usuarios-pie']"), /1-10/)
await p.getByRole("button", { name: "Pagina siguiente" }).click()
await p.waitForTimeout(300)
assert.equal(await filas.count(), 5, "la segunda página tiene las otras cinco")
assert.ok(await p.getByRole("button", { name: "Pagina siguiente" }).isDisabled(), "y no hay tercera")
await buscar("Persona")
assert.match(await p.innerText("[data-prueba='usuarios-pie']"), /1-10/, "filtrar vuelve a la primera página")
assert.match(await total.innerText(), /12 usuarios/, "y cuenta lo filtrado")
await buscar("")
console.log("  las páginas: 10 por página, filtrar vuelve a la primera")

// ── el orden ───────────────────────────────────────────────────────────
const orden = p.locator("select").filter({ hasText: "Nombre (A-Z)" }).first()
const primero = async () => filas.first().getAttribute("data-prueba")
await orden.selectOption("name:desc")
await p.waitForTimeout(300)
assert.equal(await primero(), `usuario-${USUARIOS[0].id}`, `Z-A: primero «${USUARIOS[0].name}»`)
await orden.selectOption("accesses:desc")
await p.waitForTimeout(300)
assert.match((await filas.first().innerText()), /Administrador de plataforma/, "más accesos: primero el de plataforma")
await orden.selectOption("name:asc")
await p.waitForTimeout(300)
console.log("  el orden: por nombre y por accesos")

// ── la grilla ──────────────────────────────────────────────────────────
await p.getByRole("button", { name: "Vista cards" }).click()
await p.waitForTimeout(300)
assert.equal(await p.locator("main article").count(), 10, "la grilla muestra a los mismos diez")
await p.screenshot({ path: `${SALIDA}/1440-grilla.png` })
await p.getByRole("button", { name: "Vista lista" }).click()
await p.waitForTimeout(300)
console.log("  la grilla: las mismas personas en tarjetas")

// ── editar desde la fila ───────────────────────────────────────────────
await fila("user-002").getByRole("button", { name: "Editar usuario" }).click()
const editor = p.locator("[data-prueba='usuario-editor']")
await editor.waitFor({ timeout: 5000 })
assert.equal(await p.locator("[data-prueba='usuario-nombre']").inputValue(), "Marta Rojas", "el lápiz abre a ESA persona")
await editor.getByRole("button", { name: "Cancelar" }).click()
await editor.waitFor({ state: "detached", timeout: 5000 })
assert.deepEqual(escrituras, [], "abrir y cerrar no escribe")

// ── ver detalle y suspender ────────────────────────────────────────────
await fila("user-002").getByRole("button", { name: "Ver detalle" }).click()
await p.locator("[data-prueba='usuario-estado']").click()
await p.waitForTimeout(400)
const suspension = escrituras.find((e) => e.metodo === "PATCH")
assert.deepEqual(suspension?.cuerpo, { status: "inactive" }, "suspender manda el PATCH")
assert.equal(suspension.ruta, "/api/users/user-002")
await p.screenshot({ path: `${SALIDA}/1440-detalle.png` })
await p.keyboard.press("Escape")
await p.waitForTimeout(300)
console.log("  editar y ver detalle: desde la fila; suspender llega a la API")
assert.deepEqual(errores, [], `sin errores: ${errores.join(" | ")}`)

// ── anchos ─────────────────────────────────────────────────────────────
for (const [nombre, w, h] of [["1920", 1920, 1080], ["1440", 1440, 900], ["1366", 1366, 768], ["1280", 1280, 800],
                              ["1024", 1024, 768], ["1366-zoom125", 1093, 614], ["1366-zoom150", 911, 512]]) {
  await p.setViewportSize({ width: w, height: h })
  await p.waitForTimeout(500)
  const m = await p.evaluate(() => {
    const ancho = document.documentElement.clientWidth
    const lista = document.querySelector(".usuarios-lista").getBoundingClientRect()
    const cortados = [...document.querySelectorAll(".usuarios-acciones button")].filter((b) => {
      const r = b.getBoundingClientRect()
      return r.width && (r.right > Math.min(ancho, lista.right) + 1 || r.left < lista.left - 1)
    }).length
    const tapados = [...document.querySelectorAll(".usuarios-fila")].filter((f) => f.scrollWidth > f.clientWidth + 1).length
    // Las filas que se ven en la lista: con poco alto la PAGINA se desplaza,
    // asi que se mide el alto de la lista y no el de la ventana.
    const filasVisibles = Math.floor(lista.height / 72)
    return { desborde: document.documentElement.scrollWidth - ancho, cortados, tapados, filasVisibles }
  })
  await p.screenshot({ path: `${SALIDA}/${nombre}.png` })
  console.log(`  ${nombre}: desborde ${m.desborde} px, acciones fuera ${m.cortados}, filas que no entran ${m.tapados}, filas a la vista ${m.filasVisibles}`)
  assert.ok(m.desborde <= 0, `${nombre}: la página no se desplaza de costado (${m.desborde} px)`)
  assert.equal(m.cortados, 0, `${nombre}: las acciones de cada fila se ven enteras`)
  assert.equal(m.tapados, 0, `${nombre}: ninguna fila más ancha que la lista`)
  assert.ok(m.filasVisibles >= 4, `${nombre}: la lista muestra al menos cuatro filas (${m.filasVisibles})`)
}

// ── con la empresa en la direccion, la lista es la de ESA empresa ──────
await p.setViewportSize({ width: 1440, height: 900 })
await p.goto(`${BASE}/app/company-002/usuarios`, { waitUntil: "networkidle" })
await total.waitFor({ timeout: 15000 })
await p.waitForTimeout(500)
assert.match(await total.innerText(), /13 usuarios/, "en San Pedro, las trece personas de San Pedro")
assert.equal(await fila("user-003").count(), 0, "y no la de Sinergy")
console.log("  con empresa: la lista de esa empresa")
await nav.close()
console.log("OK usuarios")

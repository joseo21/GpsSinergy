/*
 * LA EMPRESA DE PRUEBA SUSPENDIDA, EN PRODUCCION (18-11-2026).
 *
 * Entra con `prueba-suspension@sinergychile.cl` (Visualizador, solo de
 * «Empresa de prueba Sinergy», company-035) por el FORMULARIO de ingreso y
 * mira lo que ve:
 *
 *   MODO=suspendida   el 401 trae el codigo, la empresa y el contacto, y la
 *                     pantalla muestra el aviso con el `mailto:` y su asunto
 *   MODO=activa       entra, y sale cerrando la sesion
 *
 * NO ESCRIBE NADA: aborta todo lo que no sea GET a /api/ salvo lo de
 * la sesion (/api/auth/: ingreso, refresco y salida). La clave entra por
 * --env-file y no se imprime.
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const MODO = process.env.MODO || "suspendida"
const USUARIO = process.env.PRUEBA_EMAIL
const CLAVE = process.env.PRUEBA_PASSWORD
assert.ok(USUARIO && CLAVE, "faltan las credenciales del usuario de prueba")

const nav = await firefox.launch()
const abortadas = []
for (const [ancho, alto] of MODO === "suspendida" ? [[1440, 900], [390, 844]] : [[1440, 900]]) {
  const ctx = await nav.newContext({ viewport: { width: ancho, height: alto } })
  const p = await ctx.newPage()
  await ctx.route("**/api/**", (r) => {
    const q = r.request()
    const ruta = new URL(q.url()).pathname
    if (q.method() === "GET" || ruta.startsWith("/api/auth/")) return r.continue()
    abortadas.push(`${q.method()} ${ruta}`)
    return r.abort()
  })
  await p.goto(`${BASE}/login`, { waitUntil: "networkidle" })
  await p.locator("input[autocomplete=username]").fill(USUARIO)
  await p.locator("input[autocomplete=current-password]").fill(CLAVE)
  const respuesta = p.waitForResponse((r) => r.url().endsWith("/api/auth/login"))
  await p.locator("button[type=submit]").click()
  const r = await respuesta
  const cuerpo = await r.json()

  if (MODO === "suspendida") {
    assert.equal(r.status(), 401, "el ingreso se rechaza")
    const d = cuerpo.detail
    console.log(`   ${ancho} px · la API: ${r.status()} codigo=${d.codigo} empresas=${JSON.stringify(d.empresas)} contacto=${d.contacto}`)
    assert.equal(d.codigo, "empresa_suspendida")
    assert.deepEqual(d.empresas, ["Empresa de prueba Sinergy"])
    const aviso = p.locator("[data-prueba='aviso-suspendida']")
    await aviso.waitFor({ timeout: 15000 })
    const texto = (await aviso.innerText()).replace(/\s+/g, " ")
    console.log(`   ${ancho} px · la pantalla: «${texto}»`)
    const href = await p.locator("[data-prueba='aviso-suspendida-correo']").getAttribute("href")
    const enlace = new URL(href)
    console.log(`   ${ancho} px · el enlace: ${enlace.protocol}${enlace.pathname} asunto «${enlace.searchParams.get("subject")}»`)
    assert.equal(enlace.pathname, d.contacto)
    assert.equal(enlace.searchParams.get("subject"), "Reactivación de cuenta - Empresa de prueba Sinergy")
    await p.mouse.move(0, 0)
    await p.screenshot({ path: `/salida/suspendida_${ancho}.png`, fullPage: true })
  } else {
    assert.equal(r.status(), 200, `el ingreso entra: ${r.status()}`)
    await p.waitForURL((u) => u.pathname !== "/login", { timeout: 20000 })
    console.log(`   entra: ${new URL(p.url()).pathname}, empresas ${JSON.stringify(cuerpo.accesses.map((a) => a.companyName))}`)
    assert.equal(await p.locator("[data-prueba='aviso-suspendida']").count(), 0)
    await p.screenshot({ path: `/salida/activa_${ancho}.png` })
    await p.evaluate(() => fetch("/api/auth/logout", { method: "POST", credentials: "include" }))
  }
  await ctx.close()
}
await nav.close()
assert.deepEqual(abortadas, [], `intento escribir: ${abortadas.join(", ")}`)
console.log(`\nOK: la empresa de prueba ${MODO}, vista en produccion`)

/*
 * MULTIEMPRESA, PARTE 3: EL ACCESO DE LA CUENTA DE PRUEBA, VISTO EN
 * PRODUCCION (23-12-2026).
 *
 * Entra con `prueba-suspension@sinergychile.cl` (solo «Empresa de prueba
 * Sinergy», company-035) y mira lo que ve mientras una persona con cuenta de
 * plataforma le agrega, le cambia y le quita el acceso a una empresa VACIA de
 * prueba desde Usuarios -> Accesos:
 *
 *   MODO=antes   solo ve su empresa; la otra da 403
 *   MODO=con     ve las dos; la otra responde y su Flota dibuja, con el ROL
 *                que diga ROL (cinco tamaños)
 *   MODO=quitar  abre la Flota de la otra y ESPERA (hasta 15 min) a que se lo
 *                quiten: tiene que aparecer «Ya no tienes acceso a …» y quedar
 *                en su empresa, sin recargar; despues la otra da 403
 *
 * EMPRESA=company-NNN es la de prueba. NO ESCRIBE NADA: aborta todo lo que no
 * sea GET a /api/ salvo la sesion. La clave entra por --env-file.
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const MODO = process.env.MODO || "antes"
const EMPRESA = process.env.EMPRESA || ""
const ROL = process.env.ROL || ""
const SALIDA = "/salida"
const USUARIO = process.env.PRUEBA_EMAIL
const CLAVE = process.env.PRUEBA_PASSWORD
assert.ok(USUARIO && CLAVE, "faltan las credenciales del usuario de prueba")
assert.match(EMPRESA, /^company-\d{3,}$/, "falta EMPRESA=company-NNN")
assert.notEqual(EMPRESA, "company-035", "EMPRESA es la OTRA, no la suya")

const nav = await firefox.launch()
const abortadas = []
const fallas = []
const ok = (cond, texto) => {
  console.log(`   ${cond ? "ok   " : "FALLA"} ${texto}`)
  if (!cond) fallas.push(texto)
}

const abrir = async (viewport = { width: 1440, height: 900 }, deviceScaleFactor = 1) => {
  const ctx = await nav.newContext({ viewport, deviceScaleFactor })
  await ctx.route("**/api/**", (r) => {
    const q = r.request()
    const ruta = new URL(q.url()).pathname
    if (q.method() === "GET" || ruta.startsWith("/api/auth/")) return r.continue()
    abortadas.push(`${q.method()} ${ruta}`)
    return r.abort()
  })
  const p = await ctx.newPage()
  const errores = []
  p.on("console", (m) => m.type() === "error" && errores.push(m.text()))
  p.on("pageerror", (e) => errores.push(String(e)))
  await p.goto(`${BASE}/login`, { waitUntil: "networkidle" })
  await p.locator("input[autocomplete=username]").fill(USUARIO)
  await p.locator("input[autocomplete=current-password]").fill(CLAVE)
  await p.locator("button[type=submit]").click()
  await p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 })
  await p.waitForTimeout(2500)
  return { ctx, p, errores }
}
const empresasDeLaSesion = async (p) => {
  const me = await (await p.request.get(`${BASE}/api/auth/me`)).json()
  return (me.accesses || []).map((a) => `${a.companyId}:${a.roleName}`)
}
const estadoDeLaOtra = async (p) => (await p.request.get(`${BASE}/api/assets?companyId=${EMPRESA}`)).status()

if (MODO === "antes") {
  const { ctx, p } = await abrir()
  const suyas = await empresasDeLaSesion(p)
  ok(suyas.length === 1 && suyas[0].startsWith("company-035:"), `solo su empresa: ${suyas.join(", ")}`)
  ok((await estadoDeLaOtra(p)) === 403, `la otra da ${await estadoDeLaOtra(p)}`)
  await ctx.close()
}

if (MODO === "con") {
  const TAMANOS = [
    ["1440", { width: 1440, height: 900 }, 1],
    ["1024", { width: 1024, height: 768 }, 1],
    ["zoom125", { width: 1152, height: 720 }, 1.25],
    ["zoom150", { width: 960, height: 600 }, 1.5],
    ["telefono", { width: 390, height: 844 }, 3],
  ]
  for (const [nombre, viewport, escala] of TAMANOS) {
    const { ctx, p, errores } = await abrir(viewport, escala)
    if (nombre === "1440") {
      const suyas = await empresasDeLaSesion(p)
      ok(suyas.some((s) => s.startsWith(`${EMPRESA}:`)), `la sesión tiene la otra: ${suyas.join(", ")}`)
      if (ROL) ok(suyas.includes(`${EMPRESA}:${ROL}`), `con el rol «${ROL}»`)
      ok((await estadoDeLaOtra(p)) === 200, `la otra responde ${await estadoDeLaOtra(p)}`)
    }
    await p.goto(`${BASE}/app/${EMPRESA}/activos`, { waitUntil: "networkidle" })
    await p.waitForTimeout(2500)
    const ruta = new URL(p.url()).pathname
    const desborde = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    await p.screenshot({ path: `${SALIDA}/accesos-prueba-con-${nombre}.png` })
    ok(ruta.startsWith(`/app/${EMPRESA}/`) && desborde <= 1, `${nombre}: abre ${ruta}, sin desborde (${desborde})`)
    ok(errores.length === 0, `${nombre}: sin errores de consola ${errores.join(" | ")}`)
    await ctx.close()
  }
}

if (MODO === "quitar") {
  const { ctx, p, errores } = await abrir()
  await p.goto(`${BASE}/app/${EMPRESA}/activos`, { waitUntil: "networkidle" })
  await p.waitForTimeout(2000)
  ok(new URL(p.url()).pathname.startsWith(`/app/${EMPRESA}/`), `está en ${new URL(p.url()).pathname}`)
  console.log("   LISTO: ahora quita el acceso desde Usuarios -> Accesos (espero hasta 15 min)")
  let aviso = ""
  for (let i = 0; i < 900 && !aviso; i += 1) {
    await p.waitForTimeout(1000)
    aviso = await p.getByText(/Ya no tienes acceso a/).first().innerText().catch(() => "")
  }
  ok(/Ya no tienes acceso a «/.test(aviso), `ve el aviso: «${aviso}»`)
  ok(new URL(p.url()).pathname.startsWith("/app/company-035/"), `y queda en su empresa: ${new URL(p.url()).pathname}`)
  await p.screenshot({ path: `${SALIDA}/accesos-prueba-quitado.png` })
  ok((await estadoDeLaOtra(p)) === 403, `la otra da ${await estadoDeLaOtra(p)}`)
  const propios = errores.filter((e) => !/403|Sin acceso a esa empresa/.test(e))
  ok(propios.length === 0, `sin errores de consola fuera del 403 esperado ${propios.join(" | ")}`)
  await ctx.close()
}

await nav.close()
ok(abortadas.length === 0, `no intentó escribir nada ${abortadas.join(", ")}`)
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log(`\n  OK: MODO=${MODO}`)

/*
 * EL AVISO DE CUENTA SUSPENDIDA (18-11-2026, pedido del usuario).
 *
 * La API rechaza a quien solo tiene empresas suspendidas con un 401 cuyo
 * `detail` es `{codigo: "empresa_suspendida", empresas, contacto}` (0068 +
 * `empresas.rechazo_por_suspension`). Las dos puertas por las que llega:
 *
 *   al ENTRAR         el ingreso muestra el aviso destacado --titulo, texto
 *                     y el correo como `mailto:` con el asunto «Reactivación
 *                     de cuenta - <empresa>»-- y NO la linea chica de error
 *   con la SESION     el proximo pedido se corta y la persona va al ingreso
 *     ABIERTA         con el mismo aviso, en vez de quedarse en una pantalla
 *                     que ya no carga nada
 *
 * El correo NO esta escrito en la pantalla: viene en la respuesta. La prueba
 * manda otro distinto del de produccion para que se note si alguien lo fija.
 *
 *     GUARDAR=1 SPEC=cuenta_suspendida.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/cuenta_suspendida"
mkdirSync(SALIDA, { recursive: true })

const EMPRESA = "Empresa de prueba Sinergy"
const CONTACTO = "contacto@prueba-config.cl"
const RECHAZO = {
  detail: { codigo: "empresa_suspendida", mensaje: "Cuenta suspendida, contacte a Sinergy",
            empresas: [EMPRESA], contacto: CONTACTO },
}
const ASUNTO = `Reactivación de cuenta - ${EMPRESA}`

const nav = await firefox.launch()
const errores = []

const contexto = async (ancho, alto, suspendida) => {
  const ctx = await nav.newContext({ viewport: { width: ancho, height: alto } })
  const p = await ctx.newPage()
  p.on("pageerror", (e) => errores.push(String(e)))
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const ruta = new URL(r.request().url()).pathname
    const json = (cuerpo, status = 200) =>
      r.fulfill({ status, contentType: "application/json", body: JSON.stringify(cuerpo) })
    if (ruta === "/api/auth/logout") return json({ ok: true })
    if (suspendida.ahora) return json(RECHAZO, 401)
    if (suspendida.sinSesion && ruta.startsWith("/api/auth/")) return json({ detail: "No autenticado" }, 401)
    return json(para(r.request().url(), r.request().postData()))
  })
  return { ctx, p }
}

const revisarAviso = async (p, donde) => {
  const aviso = p.locator("[data-prueba='aviso-suspendida']")
  await aviso.waitFor({ timeout: 15000 })
  const texto = await aviso.innerText()
  assert.match(texto, /Cuenta suspendida/, `${donde}: el titulo`)
  assert.match(texto, /está suspendido temporalmente\. Tus datos están resguardados\./, `${donde}: el texto`)
  assert.match(texto, /Para reactivarlo, escríbenos a/, `${donde}: la invitacion`)
  const correo = p.locator("[data-prueba='aviso-suspendida-correo']")
  assert.equal((await correo.innerText()).trim(), CONTACTO, `${donde}: el correo es el que mando la API`)
  const href = await correo.getAttribute("href")
  const enlace = new URL(href)
  assert.equal(enlace.protocol, "mailto:", `${donde}: es un mailto`)
  assert.equal(enlace.pathname, CONTACTO, `${donde}: a la direccion configurada`)
  assert.equal(enlace.searchParams.get("subject"), ASUNTO, `${donde}: con el asunto y la empresa`)
  // La linea chica de error NO sale junto al aviso: es uno o el otro.
  assert.equal(await p.locator("[role=alert]").count(), 1, `${donde}: un solo aviso, sin la linea de error`)
  // El aviso entra en la pantalla, sin desborde horizontal.
  const caja = await aviso.boundingBox()
  const ancho = p.viewportSize().width
  assert.ok(caja.x >= 0 && caja.x + caja.width <= ancho + 1, `${donde}: el aviso entra en ${ancho} px`)
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${donde}: sin desborde`)
  console.log(`   ok  ${donde}: titulo, texto y ${href}`)
}

// ── 1 · al ENTRAR, a 1.440 y a 390 ────────────────────────────────────
for (const [ancho, alto] of [[1440, 900], [390, 844]]) {
  const estado = { sinSesion: true, ahora: false }
  const { ctx, p } = await contexto(ancho, alto, estado)
  await p.goto(`${BASE}/login`, { waitUntil: "networkidle" })
  await p.locator("input[autocomplete=username]").fill("prueba-suspension@sinergychile.cl")
  await p.locator("input[autocomplete=current-password]").fill("x")
  estado.ahora = true
  await p.locator("button[type=submit]").click()
  await revisarAviso(p, `al entrar, ${ancho} px`)
  // El aviso empuja el boton hacia abajo y el puntero queda sobre el enlace:
  // la captura lo mostraria con el color de hover.
  await p.mouse.move(0, 0)
  assert.ok(new URL(p.url()).pathname === "/login", "se queda en el ingreso")
  await p.screenshot({ path: `${SALIDA}/al_entrar_${ancho}.png`, fullPage: true })

  // Volver a intentar con la empresa ya reactivada: el aviso se va.
  estado.ahora = false
  estado.sinSesion = false
  await p.locator("button[type=submit]").click()
  await p.waitForURL((u) => u.pathname !== "/login", { timeout: 15000 })
  console.log(`   ok  al entrar, ${ancho} px: reactivada, entra y el aviso no queda`)
  await ctx.close()
}

// ── 2 · con la SESION ABIERTA ─────────────────────────────────────────
{
  const estado = { sinSesion: false, ahora: false }
  const { ctx, p } = await contexto(1440, 900, estado)
  const ir = () => p.goto(`${BASE}/app/company-001/conductores`, { waitUntil: "networkidle" })
  await ir().catch(ir)
  assert.equal(new URL(p.url()).pathname, "/app/company-001/conductores", "entro con sesion")
  assert.equal(await p.locator("[data-prueba='aviso-suspendida']").count(), 0, "con la empresa activa no hay aviso")

  // Se suspende la empresa; la persona sigue usando la plataforma.
  estado.ahora = true
  await p.evaluate(() => {
    history.pushState({}, "", "/app/company-001/offline")
    dispatchEvent(new PopStateEvent("popstate"))
  })
  await p.waitForURL((u) => u.pathname === "/login", { timeout: 15000 })
  await revisarAviso(p, "con la sesion abierta")
  await p.screenshot({ path: `${SALIDA}/sesion_abierta_1440.png`, fullPage: true })
  await ctx.close()
}

await nav.close()
assert.deepEqual(errores, [], `errores de la pagina: ${errores.join(" | ")}`)
console.log("\nOK: el aviso de cuenta suspendida, al entrar y con la sesion abierta")

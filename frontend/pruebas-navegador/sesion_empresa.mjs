/*
 * TANDA 4 DE PENDIENTES (17-12-2026): SESIÓN Y NAVEGACIÓN, en 1.440, 1.024,
 * zoom 125/150 % y teléfono, con una API simulada CON ESTADO (sesión y
 * preferencias por persona, como el servidor):
 *
 *   SALIR       desde el menú de usuario, con DOS pestañas: las dos pasan al
 *               ingreso, la API recibe el cierre, el navegador no guarda la
 *               última empresa ni la vista, y «atrás» no muestra la plataforma.
 *               También con la sesión ya vencida.
 *   EMPRESA     elegir otra empresa en el buscador la guarda en las
 *               preferencias del servidor («company-002», prefijada: es un
 *               campo opaco); MIRAR otra (una dirección) no escribe nada; al
 *               entrar se abre la elegida, y si está suspendida, otra con aviso.
 *   PERSONAL    dos personas en el MISMO navegador: el ancho del panel de una
 *               no le aparece a la otra.
 *
 *     SPEC=sesion_empresa.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { CATALOGO_ADMINISTRACION, EMPRESAS, USUARIO, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
  .filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))

const conFlota = (u) => {
  const c = JSON.parse(JSON.stringify(u))
  c.isPlatformAdmin = false
  // Las dos empresas ACTIVAS de la simulación, cada acceso con SU aplicación:
  // la empresa de un acceso sale del catálogo por `applicationId`.
  c.accesses = EMPRESAS.slice(0, 2).map((e, i) => ({
    ...(u.accesses?.[0] || {}), id: String(i + 1), companyId: e.id, companyName: e.name, tenantId: e.tenantId,
    applicationId: e.applicationId,
    modules: [{ moduleId: "assets", enabled: true }, ...((u.accesses?.[0]?.modules) || []).filter((m) => m.moduleId !== "assets")],
  }))
  return c
}
const ANA = { ...conFlota(USUARIO), id: "user-001", dbId: 1, email: "ana@prueba.cl", name: "Ana", nombre: "Ana" }
const BETO = { ...conFlota(USUARIO), id: "user-002", dbId: 2, email: "beto@prueba.cl", name: "Beto", nombre: "Beto" }

const nav = await firefox.launch()
const fallas = []
for (const [ancho, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${ancho}: ${t}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, locale: "es-CL" })
  const servidor = { sesion: null, prefs: { 1: {}, 2: {} }, cierres: 0, suspendidas: [] }
  const quien = { "ana@prueba.cl": ANA, "beto@prueba.cl": BETO }
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request(); const u = new URL(q.url())
    const json = (c, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(c) })
    const yo = servidor.sesion && { ...servidor.sesion, empresasSuspendidas: servidor.suspendidas }
    if (u.pathname === "/api/auth/login") {
      const correo = JSON.parse(q.postData() || "{}").email
      servidor.sesion = quien[correo] || null
      return servidor.sesion ? json({ ...servidor.sesion, empresasSuspendidas: servidor.suspendidas }) : json({ detail: "Correo o contraseña incorrectos" }, 401)
    }
    if (u.pathname === "/api/auth/logout") { servidor.sesion = null; servidor.cierres += 1; return json({ ok: true }) }
    if (/\/api\/auth\/(me|refresh)/.test(u.pathname)) return yo ? json(yo) : json({ detail: "No autenticado" }, 401)
    if (!yo) return json({ detail: "No autenticado" }, 401)
    if (u.pathname === "/api/me/preferences" && q.method() === "GET") return json(servidor.prefs[yo.dbId])
    const pref = u.pathname.match(/^\/api\/me\/preferences\/([^/]+)$/)
    if (pref && q.method() === "PUT") { servidor.prefs[yo.dbId][pref[1]] = JSON.parse(q.postData()).value; return json({ ok: true }) }
    if (u.pathname === "/api/companies" && q.method() === "GET") return json(EMPRESAS)
    if (u.pathname === "/api/catalog") return json(CATALOGO_ADMINISTRACION)
    return json(para(q.url(), q.postData()))
  })
  const entrar = async (p, correo) => {
    await p.goto(`${BASE}/login`, { waitUntil: "networkidle" }).catch(() => {})
    await p.locator("input[autocomplete=username]").fill(correo)
    await p.locator("input[autocomplete=current-password]").fill("x")
    await p.locator("button[type=submit]").click()
    await p.waitForURL((x) => !x.pathname.startsWith("/login"), { timeout: 20000 })
    await p.waitForTimeout(1800)
  }
  const salir = async (p) => {
    // Con la sesión vencida la pantalla puede estar pasando SOLA al ingreso
    // justo ahora: el menú se va a mitad del clic, y eso también es salir.
    try {
      await p.locator("button[aria-label='Abrir menú de usuario']").filter({ visible: true }).first().click({ timeout: 8000 })
      await p.waitForTimeout(300)
      await p.getByRole("button", { name: /Cerrar sesión/ }).filter({ visible: true }).first().click({ timeout: 8000 })
    } catch (e) {
      if (!new URL(p.url()).pathname.startsWith("/login")) await p.waitForTimeout(2000)
      if (!new URL(p.url()).pathname.startsWith("/login")) throw e
    }
    // `location.replace` carga el ingreso de nuevo: la espera de Playwright
    // puede cortarse con NS_BINDING_ABORTED. Se mira la dirección al final.
    for (let i = 0; i < 30 && !new URL(p.url()).pathname.startsWith("/login"); i += 1) await p.waitForTimeout(300)
    await p.waitForLoadState("networkidle").catch(() => {})
    if (!new URL(p.url()).pathname.startsWith("/login")) throw new Error(`salir dejó la pestaña en ${new URL(p.url()).pathname}`)
  }
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  try {
    // ── EMPRESA: la última se guarda en el servidor y abre al volver ──
    await entrar(p, "ana@prueba.cl")
    if (!/\/app\/company-001\//.test(p.url())) falla(`sin preferencia abre ${new URL(p.url()).pathname} (la primera con Flota es company-001)`)
    if (Object.keys(servidor.prefs[1]).length) falla(`entrar escribió preferencias: ${JSON.stringify(servidor.prefs[1])}`)
    // MIRAR otra empresa (una dirección, un enlace) NO escribe: es lo que
    // hace el verificador y lo que lo hizo fallar el 21-12-2026.
    await p.goto(`${BASE}/app/company-002/activos`, { waitUntil: "networkidle" }); await p.waitForTimeout(1200)
    await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" }); await p.waitForTimeout(1200)
    if (Object.keys(servidor.prefs[1]).length) falla(`mirar otra empresa escribió preferencias: ${JSON.stringify(servidor.prefs[1])}`)
    // ELEGIRLA en el buscador sí: se recuerda en el servidor.
    const global = p.getByPlaceholder("Buscar activo, empresa, usuario o informe...").filter({ visible: true })
    if (!(await global.count())) await p.locator("header button[aria-label*='uscar']").first().click().catch(() => {})
    await p.getByPlaceholder("Buscar activo, empresa, usuario o informe...").filter({ visible: true }).first().fill("Transportes San Pedro")
    await p.waitForTimeout(700)
    await p.locator("button, [role=option]").filter({ hasText: "Transportes San Pedro" }).filter({ visible: true }).first().click()
    await p.waitForTimeout(1500)
    if (!/\/app\/company-002\//.test(p.url())) falla(`el buscador no llevó a company-002 (${new URL(p.url()).pathname})`)
    if (servidor.prefs[1]["ultima-empresa"] !== "company-002")
      falla(`elegir la empresa en el buscador no la guardó como «company-002»: ${JSON.stringify(servidor.prefs[1])}`)

    // ── PERSONAL: Ana ensancha el panel (si lo hay a este ancho) ──
    const barra = p.locator("[data-prueba='barra-panel']").filter({ visible: true })
    const hayBarra = await barra.count()
    let anchoInicial = null
    if (hayBarra) {
      const b = await barra.first().boundingBox(); anchoInicial = Math.round(b.x)
      await p.mouse.move(b.x + 2, b.y + 250); await p.mouse.down(); await p.mouse.move(b.x + 180, b.y + 250, { steps: 6 }); await p.mouse.up()
      await p.waitForTimeout(700)
    }

    // ── SALIR con dos pestañas ──
    const otra = await ctx.newPage()
    await otra.goto(`${BASE}/app/company-002/alertas`, { waitUntil: "networkidle" }).catch(() => {})
    await otra.waitForTimeout(1200)
    await salir(p)
    for (let i = 0; i < 30 && !new URL(otra.url()).pathname.startsWith("/login"); i += 1) await otra.waitForTimeout(300)
    if (!new URL(otra.url()).pathname.startsWith("/login")) falla(`la otra pestaña quedó en ${new URL(otra.url()).pathname}`)
    if (servidor.cierres !== 1) falla(`la API recibió ${servidor.cierres} cierres de sesión`)
    const quedan = await p.evaluate(() => Object.keys(localStorage))
    const datos = quedan.filter((k) => /last-company|active-workspace|reverse-geocoding|planned-routes/.test(k))
    if (datos.length) falla(`quedan datos de la sesión en el navegador: ${datos.join(", ")}`)
    await p.goBack().catch(() => {}); await p.waitForTimeout(1500)
    const tras = (await p.locator("body").innerText()).replace(/\s+/g, " ")
    if (!/\/login/.test(p.url()) || /Invitado|Flota|Camión 1/.test(tras.slice(0, 400)))
      falla(`«atrás» después de salir muestra ${new URL(p.url()).pathname}: «${tras.slice(0, 80)}»`)
    await otra.close()

    // ── EMPRESA: Ana vuelve a entrar y abre la última ──
    await entrar(p, "ana@prueba.cl")
    if (!/\/app\/company-002\//.test(p.url())) falla(`al volver abre ${new URL(p.url()).pathname} y no la última (company-002)`)

    // ── PERSONAL: Beto en el mismo navegador no hereda el panel de Ana ──
    await salir(p)
    await entrar(p, "beto@prueba.cl")
    await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" }); await p.waitForTimeout(1200)
    if (hayBarra) {
      const b = await p.locator("[data-prueba='barra-panel']").filter({ visible: true }).first().boundingBox()
      if (Math.abs(Math.round(b.x) - anchoInicial) > 3) falla(`Beto heredó el ancho del panel de Ana (${Math.round(b.x)} en vez de ${anchoInicial})`)
    }

    // ── LA SESIÓN VENCE: la pantalla pasa SOLA al ingreso (antes quedaba como
    // «Invitado», sin menú para salir) y vuelve a la misma pantalla al entrar ──
    servidor.sesion = null
    await p.goto(`${BASE}/app/company-001/alertas`, { waitUntil: "domcontentloaded" }).catch(() => {})
    for (let i = 0; i < 40 && !new URL(p.url()).pathname.startsWith("/login"); i += 1) await p.waitForTimeout(300)
    if (!new URL(p.url()).pathname.startsWith("/login")) {
      await p.screenshot({ path: `/salida/vencida-${ancho}.png` }).catch(() => {})
      falla(`con la sesión vencida la pantalla quedó en ${new URL(p.url()).pathname}`)
    }
    // y si vence MIENTRAS está en una pantalla, sin recargar:
    await entrar(p, "beto@prueba.cl")
    servidor.sesion = null
    // La pantalla se entera en su siguiente pedido a la API: se lo provoca
    // pasando a otra pantalla desde el menú (sin recargar).
    await p.evaluate(() => { history.pushState({}, "", "/app/company-001/alertas"); window.dispatchEvent(new PopStateEvent("popstate")) })
    for (let i = 0; i < 60 && !new URL(p.url()).pathname.startsWith("/login"); i += 1) await p.waitForTimeout(300)
    await p.waitForLoadState("networkidle").catch(() => {})
    if (!new URL(p.url()).pathname.startsWith("/login")) falla(`la sesión venció con la pantalla abierta y quedó en ${new URL(p.url()).pathname}`)
    else if (/Invitado|Sin funciones habilitadas/.test(await p.locator("body").innerText().catch(() => ""))) falla("con la sesión vencida queda «Invitado»")

    // ── EMPRESA suspendida: otra, con el aviso ──
    servidor.prefs[1]["ultima-empresa"] = "company-004"
    servidor.suspendidas = [{ companyId: "company-004", nombre: "Nvidia" }]
    await entrar(p, "ana@prueba.cl")
    const aviso = await p.locator("[data-prueba='aviso-sin-acceso-empresa']").innerText().catch(() => "")
    if (!/«Nvidia» está suspendida/.test(aviso)) falla(`la última suspendida no avisa: «${aviso}»`)
    if (!/\/app\/company-001\//.test(p.url())) falla(`con la última suspendida abre ${new URL(p.url()).pathname}`)
  } catch (e) { falla(String(e.message).split("\n")[0]) }
  if (errores.length) falla(errores.join(" | ").slice(0, 200))
  console.log(`  ${ancho.padEnd(9)} salir (2 pestañas, atrás, vencida) · última empresa (servidor, suspendida) · panel por persona`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log(`OK sesion_empresa (${ANCHOS.length} anchos)`)

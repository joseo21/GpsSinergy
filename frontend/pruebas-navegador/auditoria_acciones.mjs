/*
 * AUDITORÍA DE LAS ACCIONES, DESBLOQUEAR Y EL AVISO DE BLOQUEO (17-12-2026).
 *
 * En 1.440, 1.024, zoom 125/150 % y teléfono:
 *
 *   AUDITORÍA  los filtros van AL SERVIDOR: «Usuario» (nuevo) pide
 *              `usuario=2` desnudo, Desde/Hasta escritos en dd-mm-aaaa piden
 *              `desde=2026-10-15&hasta=2026-10-15` y traen una fila de hace dos
 *              meses que la lista de 90 días no tenía; la ficha de una edición
 *              muestra «Antes / Después» con SOLO el campo que cambió; y
 *              exportar avisa a la API qué se exportó (no el archivo).
 *   USUARIOS   la cuenta de plataforma ve «Cuenta bloqueada · Se desbloquea sola
 *              en 12 minutos (a las HH:MM)» y «Desbloquear», que manda el POST
 *              y desaparece; en una cuenta sin bloqueo no hay nada; y quien no
 *              es de plataforma ni pregunta por los bloqueos.
 *   INGRESO    una cuenta bloqueada ve «Demasiados intentos. Vuelve a intentar
 *              en N minutos o contacta a contacto@sinergygroup.cl».
 *
 *     SPEC=auditoria_acciones.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { CATALOGO_ADMINISTRACION, EMPRESAS, USUARIO, USUARIOS, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
  .filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const noPlataforma = JSON.parse(JSON.stringify(USUARIO))
noPlataforma.isPlatformAdmin = false

const EDICION = {
  timestamp: "2026-12-16T14:10:00Z", actorId: "user-002", actorName: "Marta Rojas", module: "activos",
  action: "activo_editar", entityType: "device", entityId: "501", ip: "190.20.1.10", companyId: "company-001",
  detail: { nombre: "Camion uno", diferencias: [{ campo: "patente", antes: "ABCD11", despues: "ABCD98" }] },
}
const DE_OCTUBRE = {
  timestamp: "2026-10-15T15:00:00Z", actorId: "user-002", actorName: "Marta Rojas", module: "geofences",
  action: "grupo_crear", entityType: "geofence_group", entityId: "9", ip: "190.20.1.10", companyId: "company-001",
  detail: { nombre: "Bodegas de octubre" },
}
const MENSAJE_BLOQUEO = "Demasiados intentos. Vuelve a intentar en 14 minutos o contacta a contacto@sinergygroup.cl"

const nav = await firefox.launch()
const fallas = []
for (const [ancho, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${ancho}: ${t}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, locale: "es-CL", acceptDownloads: true })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  const pedidos = []
  let usuario = USUARIO
  let bloqueada = true
  let sinSesion = false
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request(); const u = new URL(q.url())
    const json = (c, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(c) })
    pedidos.push({ metodo: q.method(), ruta: u.pathname, query: Object.fromEntries(u.searchParams), cuerpo: q.postData() })
    if (u.pathname === "/api/auth/login") return json({ detail: MENSAJE_BLOQUEO }, 429)
    if (sinSesion && /\/api\/auth\/(me|refresh)/.test(u.pathname)) return json({ detail: "No autenticado" }, 401)
    if (/\/api\/auth\/(me|refresh)/.test(u.pathname)) return json(usuario)
    if (u.pathname === "/api/audit" && q.method() === "GET") {
      if (u.searchParams.get("desde") === "2026-10-15") return json([DE_OCTUBRE])
      const base = [EDICION, ...para(q.url())]
      const quien = u.searchParams.get("usuario")
      return json(quien ? base.filter((x) => x.actorId === `user-${quien.padStart(3, "0")}`) : base)
    }
    if (u.pathname === "/api/audit/exportacion") return r.fulfill({ status: 204 })
    if (u.pathname === "/api/users/bloqueos") {
      const hasta = new Date(Date.now() + 12 * 60000)
      return json(bloqueada ? [{ id: "user-002", bloqueadoHasta: hasta.toISOString(), intentos: 5, segundos: 720 }] : [])
    }
    if (u.pathname === "/api/users" && q.method() === "GET") return json(USUARIOS)
    if (u.pathname === "/api/companies" && q.method() === "GET") return json(EMPRESAS)
    if (u.pathname === "/api/catalog") return json(CATALOGO_ADMINISTRACION)
    if (u.pathname === "/api/users/user-002/desbloqueo") { bloqueada = false; return json({ id: "user-002", desbloqueado: true }) }
    if (q.method() !== "GET") return json({}, 201)
    return json(para(q.url(), q.postData()))
  })
  const ir = async (ruta) => {
    const g = () => p.goto(`${BASE}/app/company-001/${ruta}`, { waitUntil: "networkidle" })
    await g().catch(g)
    await p.waitForTimeout(700)
  }
  // El texto de una acción está también en las <option> del filtro, que van
  // primero en el DOM y no se ven: se busca solo lo visible.
  const enLista = (t) => p.getByText(t, { exact: true }).filter({ visible: true }).first()
  const auditorias = () => pedidos.filter((x) => x.ruta === "/api/audit" && x.metodo === "GET")

  // ── AUDITORÍA ──
  try {
    await ir("auditoria")
    await enLista("Activo editado").waitFor({ timeout: 15000 })
    await p.getByRole("button", { name: "Filtros", exact: true }).click()
    const selUsuario = p.locator("[data-prueba='auditoria-filtro-usuario']")
    const opciones = await selUsuario.locator("option").allTextContents()
    if (!opciones.includes("Marta Rojas")) falla(`Auditoría: el filtro de usuario ofrece «${opciones.join(" | ")}»`)
    await selUsuario.selectOption("user-002"); await p.waitForTimeout(900)
    const ultimo = auditorias().at(-1)
    if (ultimo?.query.usuario !== "2") falla(`Auditoría: el usuario viaja como «${ultimo?.query.usuario}» (tiene que ir desnudo)`)
    const lista = await p.innerText("main")
    if (/Prueba Firefox/.test(lista.replace(/Marta Rojas/g, "")) && /Inicio de sesión/.test(lista)) falla("Auditoría: con un usuario elegido aparecen acciones de otro")
    await p.getByRole("button", { name: "Limpiar" }).click(); await p.waitForTimeout(400)
    if (await p.getByRole("button", { name: "Limpiar" }).isVisible().catch(() => false)) await p.keyboard.press("Escape")

    // Desde/Hasta escritos como un usuario chileno: van al servidor.
    const fechas = p.locator("input[data-campo-fecha]").filter({ visible: true })
    if (await fechas.count() < 2) await p.getByRole("button", { name: /Filtros|Fechas/ }).first().click().catch(() => {})
    await fechas.nth(0).fill("15-10-2026"); await fechas.nth(0).press("Tab")
    await fechas.nth(1).fill("15-10-2026"); await fechas.nth(1).press("Tab")
    await p.waitForTimeout(1000)
    const porFecha = auditorias().at(-1)
    if (porFecha?.query.desde !== "2026-10-15" || porFecha?.query.hasta !== "2026-10-15")
      falla(`Auditoría: las fechas viajan como ${JSON.stringify(porFecha?.query)}`)
    await enLista("Grupo de geocercas creado").waitFor({ timeout: 8000 })
      .catch(() => falla("Auditoría: con fechas de octubre no aparece la fila de hace dos meses"))
    await fechas.nth(0).fill(""); await fechas.nth(0).press("Tab")
    await fechas.nth(1).fill(""); await fechas.nth(1).press("Tab")
    await p.waitForTimeout(900)

    // La ficha: solo el campo que cambió, antes y después.
    await enLista("Activo editado").click(); await p.waitForTimeout(600)
    const ficha = await p.locator("main aside, [role=dialog]").filter({ hasText: "Antes" }).first().innerText().catch(() => "")
    if (!/Antes/.test(ficha) || !/ABCD11/.test(ficha) || !/ABCD98/.test(ficha) || !/Patente/.test(ficha))
      falla(`Auditoría: la ficha no muestra antes y después de la patente: «${ficha.slice(0, 300).replace(/\s+/g, " ")}»`)
    if (/"campo"|diferencias/.test(ficha)) falla("Auditoría: la ficha muestra el detalle crudo")
    await p.keyboard.press("Escape"); await p.waitForTimeout(300)
    // En pantallas angostas la ficha va encima de la lista: se cierra con su X.
    const cerrar = p.getByRole("button", { name: /Cerrar/ }).filter({ visible: true })
    if (await cerrar.count()) await cerrar.first().click().catch(() => {})
    await p.waitForTimeout(300)

    // Exportar avisa qué se exportó.
    const exportar = p.getByRole("button", { name: "Exportar", exact: true })
    if (await exportar.isVisible()) {
      await Promise.all([p.waitForEvent("download", { timeout: 10000 }), exportar.click({ timeout: 10000 })])
        .catch(async (e) => {
          await p.screenshot({ path: `/salida/dep-exportar-${ancho}.png` })
          falla(`Auditoría: exportar: ${String(e.message).split("\n").slice(0, 3).join(" ")}`)
        })
      await p.waitForTimeout(600)
      const aviso = pedidos.filter((x) => x.ruta === "/api/audit/exportacion").at(-1)
      const c = aviso && JSON.parse(aviso.cuerpo)
      if (!c || c.modulo !== "auditoria" || c.formato !== "csv" || !(c.filas >= 1)) falla(`Auditoría: exportar avisa ${aviso?.cuerpo}`)
    }
    const desborde = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    if (desborde > 0) falla(`Auditoría: la página se desplaza de costado (${desborde} px)`)
    await p.screenshot({ path: `/salida/auditoria-acciones-${ancho}.png` }).catch(() => {})
  } catch (e) { falla(`Auditoría: ${String(e.message).split("\n")[0]}`) }

  // ── USUARIOS: desbloquear ──
  try {
    const irAUsuarios = async () => {
      const g = () => p.goto(`${BASE}/usuarios`, { waitUntil: "networkidle" })
      await g().catch(g)
      await p.getByText("Marta Rojas").filter({ visible: true }).first().waitFor({ timeout: 15000 })
    }
    await irAUsuarios()
    const verDetalle = async (id) => {
      // En la tabla la fila lleva su `data-prueba`; en el teléfono son tarjetas.
      const fila = p.locator(`[data-prueba='usuario-${id}']`).filter({ visible: true })
      const boton = (await fila.count())
        ? fila.getByRole("button", { name: "Ver detalle" }).first()
        : p.locator("article", { hasText: "Marta Rojas" }).getByRole("button", { name: "Ver detalle" }).first()
      await boton.click()
      await p.waitForTimeout(900)
    }
    await verDetalle("user-002")
    const seccion = p.locator("[data-prueba='usuario-bloqueo']")
    await seccion.waitFor({ timeout: 8000 })
    const texto = await p.locator("[data-prueba='usuario-bloqueo-texto']").innerText()
    if (!/Se desbloquea sola en 1[12] minutos \(a las \d{2}:\d{2}\)/.test(texto)) falla(`Usuarios: el bloqueo dice «${texto}»`)
    const caja = await p.locator("[data-prueba='usuario-desbloquear']").boundingBox()
    if (!caja || caja.x < 0 || caja.x + caja.width > w + 1) falla(`Usuarios: «Desbloquear» fuera de la pantalla (${JSON.stringify(caja)})`)
    await p.locator("[data-prueba='usuario-desbloquear']").click(); await p.waitForTimeout(800)
    if (!pedidos.some((x) => x.metodo === "POST" && x.ruta === "/api/users/user-002/desbloqueo")) falla("Usuarios: «Desbloquear» no manda el POST")
    if (await seccion.count()) falla("Usuarios: desbloqueada, el aviso sigue")
    await p.keyboard.press("Escape"); await p.waitForTimeout(400)
    // Quien no es de plataforma ni pregunta.
    usuario = noPlataforma
    const antes = pedidos.filter((x) => x.ruta === "/api/users/bloqueos").length
    bloqueada = true
    // Sin ser de plataforma se entra por la empresa (la lista sin empresa es
    // de plataforma), y puede no ver a nadie: lo que importa es que no pida.
    await ir("usuarios")
    await p.waitForTimeout(1200)
    if (await p.getByText("Marta Rojas").filter({ visible: true }).count()) {
      await verDetalle("user-002")
      if (await seccion.count()) falla("Usuarios: sin ser de plataforma se ofrece desbloquear")
    }
    if (pedidos.filter((x) => x.ruta === "/api/users/bloqueos").length !== antes) falla("Usuarios: sin ser de plataforma pide los bloqueos")
    usuario = USUARIO
  } catch (e) {
    await p.screenshot({ path: `/salida/falla-usuarios-${ancho}.png` }).catch(() => {})
    falla(`Usuarios: ${String(e.message).split("\n").slice(0, 2).join(" ")}`)
  }

  // ── INGRESO: el aviso de bloqueo ──
  try {
    sinSesion = true
    await p.goto(`${BASE}/login`, { waitUntil: "networkidle" }).catch(() => {})
    await p.locator("input[autocomplete=username]").fill("alguien@empresa.cl")
    await p.locator("input[autocomplete=current-password]").fill("x")
    await p.locator("button[type=submit]").click(); await p.waitForTimeout(800)
    const aviso = await p.locator("[role=alert]").first().innerText().catch(() => "")
    if (!aviso.includes(MENSAJE_BLOQUEO)) falla(`Ingreso: dice «${aviso.trim()}»`)
    const r = await p.locator("[role=alert]").first().boundingBox()
    if (!r || r.x < 0 || r.x + r.width > w + 1) falla("Ingreso: el aviso no entra en la pantalla")
    sinSesion = false
  } catch (e) { falla(`Ingreso: ${String(e.message).split("\n")[0]}`) }

  if (errores.length) falla(errores.join(" | "))
  console.log(`  ${ancho.padEnd(9)} Auditoría (usuario, fechas, ficha, exportar) · Usuarios (desbloquear) · Ingreso (bloqueo)`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log(`OK auditoria_acciones (${ANCHOS.length} anchos)`)

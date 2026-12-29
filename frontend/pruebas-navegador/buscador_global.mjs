/*
 * LA BARRA DE BUSQUEDA GLOBAL ABRE LO QUE CORRESPONDE (11-12-2026).
 *
 *   un resultado resaltado (mouse o flechas)  ese
 *   uno solo                                  ese
 *   varios, ninguno resaltado                 la pantalla del tipo filtrada
 *   ninguno                                   «Abrir» deshabilitado y
 *                                             «Sin resultados para «…»»
 *
 * Y lo que abre cada tipo: un ACTIVO en su Flota, seleccionado y con su fila
 * a la vista; varios activos, la Flota con el texto en su buscador; un
 * INFORME, Informes con «Ejecutar informe» abierto; una EMPRESA, esa
 * empresa; un USUARIO, su ficha. Escape cierra la lista. Hasta el 11-12-2026
 * «Abrir» y Enter abrian SIEMPRE el primero, y un vehiculo pedido desde otra
 * pantalla se perdia al entrar a Flota.
 *
 * A 1.440, 1.024, zoom 125/150 % y telefono, empezando en Informes.
 *
 *     SPEC=buscador_global.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { CATALOGO_ADMINISTRACION, EMPRESAS, USUARIOS, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]].filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const nav = await firefox.launch()
const fallas = []

for (const [ancho, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${ancho}: ${t}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, timezoneId: "America/Santiago" })
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  // La cuenta de PLATAFORMA con las tres empresas y sus usuarios (como
  // `administracion.mjs`): el resto de las pruebas ve una sola y ninguno.
  await ctx.route("**/api/**", (r) => {
    const ruta = new URL(r.request().url()).pathname
    if (ruta === "/api/maintenance-work-orders") return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([
      { id: 9, number: 11, title: "Cambio de aceite", assetName: "Camión 1", assetPatente: "ABCD11", status: "finalizada" }]) })
    if (ruta === "/api/conductores") return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ conductores: [
      { id: 5, companyId: "company-001", rut: "12.345.678-5", nombre: "Ana Pérez", activo: true, estado: "vigente", diasParaVencer: 300, licencia: null, historial: [] }] }) })
    const cuerpo = ruta === "/api/companies" ? EMPRESAS : ruta === "/api/users" ? USUARIOS
      : ruta === "/api/catalog" ? CATALOGO_ADMINISTRACION : para(r.request().url(), r.request().postData())
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(cuerpo) })
  })
  await ctx.routeWebSocket(/\/ws\/live/, () => {})
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  const caja = () => p.locator('[data-prueba="buscador-global"]').first()
  // SIN «ABRIR» desde el 28-12-2026 (search-1): Enter hace lo mismo.
  const abrir = () => ({ click: () => caja().press("Enter") })
  const resultados = () => p.locator('[data-prueba="buscador-global-resultado"]')
  const desdeInformes = async (q) => {
    await p.goto(`${BASE}/app/company-001/informes`, { waitUntil: "networkidle" }).catch(() => {})
    await p.waitForTimeout(1500)
    await caja().click()
    await caja().fill(q)
  }
  const destino = async () => { await p.waitForTimeout(2500); const u = new URL(p.url()); return `${u.pathname}${decodeURIComponent(u.search)}` }
  const filaSeleccionada = () => p.evaluate(() => {
    const f = [...document.querySelectorAll("tr[data-activo-id]")].find((tr) => /fff7ed/.test(tr.className))
    if (!f) return null
    const r = f.getBoundingClientRect()
    const caja = f.closest("[class*=overflow]")?.getBoundingClientRect() || { top: 0, bottom: innerHeight }
    return { id: f.getAttribute("data-activo-id"), texto: f.innerText.replace(/\s+/g, " ").slice(0, 40), visible: r.top >= caja.top - 1 && r.bottom <= caja.bottom + 1 }
  })
  const caso = async (nombre, fn) => {
    try { const r = await fn(); console.log(`  ${ancho.padEnd(8)} ${nombre.padEnd(40)} ${r}`) } catch (e) { falla(`${nombre}: ${String(e.message || e).split("\n")[0].slice(0, 200)}`) }
  }

  await caso("ABCD12 · Abrir (desde Informes)", async () => {
    await desdeInformes("ABCD12"); await abrir().click()
    const d = await destino(); const f = await filaSeleccionada()
    if (d !== "/app/company-001/activos?activoId=2") falla(`ABCD12 Abrir fue a ${d}`)
    if (f?.id !== "2" || !f.visible) falla(`ABCD12 Abrir: fila seleccionada ${JSON.stringify(f)}`)
    return `${d} · fila ${JSON.stringify(f)}`
  })
  await caso("ABCD12 · Enter", async () => {
    await desdeInformes("ABCD12"); await caja().press("Enter")
    const d = await destino(); const f = await filaSeleccionada()
    if (d !== "/app/company-001/activos?activoId=2" || f?.id !== "2") falla(`ABCD12 Enter: ${d} · ${JSON.stringify(f)}`)
    return `${d} · fila ${f?.id}`
  })
  // VARIOS SIN ELEGIR (29-12-2026, search-0): Enter despliega el panel con los
  // resultados, conserva el texto y NO cambia de modulo ni elige el primero.
  await caso("ABCD1 (varios) · Enter", async () => {
    await desdeInformes("ABCD1"); await p.waitForTimeout(400)
    await caja().press("Escape"); await p.waitForTimeout(300)
    await caja().press("Enter")
    const d = await destino()
    const panel = await p.locator('[data-prueba="buscador-global-panel"]').isVisible()
    const n = await resultados().count()
    const texto = await caja().inputValue()
    if (d !== "/app/company-001/informes") falla(`ABCD1 Enter cambió de pantalla: ${d}`)
    if (!panel || n < 2) falla(`ABCD1 Enter: panel ${panel}, ${n} resultados`)
    if (texto !== "ABCD1") falla(`ABCD1 Enter: el texto quedó «${texto}»`)
    return `se queda en ${d} · panel con ${n} resultados · texto «${texto}»`
  })
  await caso("ABCD1 · clic en el segundo", async () => {
    await desdeInformes("ABCD1"); await p.waitForTimeout(400)
    await resultados().nth(1).click()
    const d = await destino()
    if (d !== "/app/company-001/activos?activoId=2") falla(`ABCD1 clic en el 2º fue a ${d}`)
    return d
  })
  await caso("ABCD1 · flecha abajo x2 + Enter", async () => {
    await desdeInformes("ABCD1"); await p.waitForTimeout(400)
    await caja().press("ArrowDown"); await caja().press("ArrowDown")
    const marcado = await p.locator('[data-prueba="buscador-global-resultado"][aria-selected="true"]').innerText()
    await caja().press("Enter")
    const d = await destino()
    if (d !== "/app/company-001/activos?activoId=2") falla(`ABCD1 flechas+Enter fue a ${d} (resaltado «${marcado.replace(/\s+/g, " ")}»)`)
    return `resaltado «${marcado.replace(/\s+/g, " ").slice(0, 30)}» -> ${d}`
  })
  await caso("Kilometraje · Abrir", async () => {
    await desdeInformes("Kilometraje"); await p.waitForTimeout(400)
    const n = await resultados().count()
    await abrir().click()
    const d = await destino()
    const esperado = n === 1 ? /informes\?ejecutar=/ : /^\/app\/company-001\/informes$/
    if (!esperado.test(d)) falla(`Kilometraje Abrir (${n} resultados) fue a ${d}`)
    return `${n} resultados -> ${d}`
  })
  await caso("Kilometraje · flecha abajo + Enter", async () => {
    await desdeInformes("Kilometraje"); await p.waitForTimeout(400)
    await caja().press("ArrowDown"); await caja().press("Enter")
    const d = await destino()
    const modal = await p.getByText(/Ejecutar informe/i).first().isVisible().catch(() => false)
    if (!/informes\?ejecutar=/.test(d) || !modal) falla(`Kilometraje flecha+Enter: ${d} · Ejecutar abierto ${modal}`)
    return `${d} · «Ejecutar informe» abierto: ${modal}`
  })
  await caso("zzqx (nada) · Enter", async () => {
    await desdeInformes("zzqx"); await p.waitForTimeout(400)
    const vacio = await p.locator('[data-prueba="buscador-global-vacio"]').innerText()
    await caja().press("Enter"); const d = await destino()
    if (!/Sin resultados para «zzqx»/.test(vacio)) falla(`zzqx: la lista dice «${vacio}»`)
    if (d !== "/app/company-001/informes") falla(`zzqx Enter navego a ${d}`)
    return `«${vacio.trim()}» · se queda en ${d}`
  })
  // ── COMO EL DISEÑO DE SEBASTIAN (28-12-2026, search-1) ──
  await caso("sin «Abrir», «Limpiar» con texto", async () => {
    await desdeInformes("ABCD"); await p.waitForTimeout(400)
    const hayAbrir = await p.locator('[data-prueba="buscador-global-abrir"]').count()
    const limpiar = p.locator('[data-prueba="buscador-global-limpiar"]').first()
    const texto = (await limpiar.innerText()).trim()
    await limpiar.click(); await p.waitForTimeout(300)
    const queda = await caja().inputValue()
    if (hayAbrir || texto !== "Limpiar" || queda !== "") falla(`Abrir ${hayAbrir} · limpiar «${texto}» · queda «${queda}»`)
    return `sin Abrir · «${texto}» limpia`
  })
  await caso("«Buscar en» con OT y Licencias", async () => {
    await desdeInformes(""); await p.waitForTimeout(300)
    const opciones = await p.locator('[data-prueba="buscador-global-tipo"]').first().locator("option").allInnerTexts()
    if (!opciones.includes("OT") || !opciones.includes("Licencias")) falla(`«Buscar en»: ${opciones.join(", ")}`)
    return opciones.join(" · ")
  })
  await caso("tocar afuera cierra", async () => {
    await desdeInformes("ABCD1"); await p.waitForTimeout(400)
    const antes = await resultados().first().isVisible()
    await p.mouse.click(Math.round(w / 2), h - 10); await p.waitForTimeout(500)
    const despues = await resultados().first().isVisible().catch(() => false)
    if (!antes || despues) falla(`afuera: visible antes ${antes}, despues ${despues}`)
    return `visible antes ${antes}, despues ${despues}`
  })
  await caso("OT-11 · Enter abre la OT en Mantenciones", async () => {
    await desdeInformes("OT-11"); await p.waitForTimeout(1500)
    const textos = (await resultados().allInnerTexts()).map((t) => t.replace(/\s+/g, " "))
    await caja().press("Enter")
    const d = await destino()
    if (!/^\/app\/company-001\/mantenciones\?tab=orders&orderId=OT-11/.test(d)) falla(`OT-11: ${textos.join(" | ")} -> ${d}`)
    return `${textos.length} resultado -> ${d}`
  })
  await caso("Ana (Licencias) · Enter abre Conductores con su RUT", async () => {
    await desdeInformes(""); await p.locator('[data-prueba="buscador-global-tipo"]').first().selectOption("driver")
    await caja().fill("Ana"); await p.waitForTimeout(1500)
    await caja().press("Enter")
    const d = await destino()
    const enLaPantalla = await p.locator("input[placeholder='Buscar conductor o RUT...']").first().inputValue().catch(() => "")
    if (!/\/app\/company-001\/conductores\?buscar=12\.345\.678-5/.test(d) || enLaPantalla !== "12.345.678-5") falla(`Ana: ${d} · el buscador de Conductores dice «${enLaPantalla}»`)
    return `${d} · Conductores busca «${enLaPantalla}»`
  })
  await caso("Empresas y Auditoría: sin buscador global (tienen el suyo)", async () => {
    const vistos = []
    for (const ruta of ["/empresas", "/app/company-001/auditoria"]) {
      await p.goto(`${BASE}${ruta}`, { waitUntil: "networkidle" }).catch(() => {})
      await p.waitForTimeout(1200)
      vistos.push(`${ruta}: ${await caja().count()}`)
      if (await caja().count()) falla(`${ruta} muestra el buscador global`)
    }
    await p.goto(`${BASE}/app/company-001/informes`, { waitUntil: "networkidle" }).catch(() => {})
    await p.waitForTimeout(1000)
    if (!(await caja().count())) falla("en Informes falta el buscador global")
    return vistos.join(" · ")
  })
  await caso("Escape cierra la lista", async () => {
    await desdeInformes("ABCD1"); await p.waitForTimeout(400)
    const antes = await resultados().first().isVisible()
    await caja().press("Escape"); await p.waitForTimeout(500)
    const despues = await resultados().first().isVisible().catch(() => false)
    if (!antes || despues) falla(`Escape: lista visible antes ${antes}, despues ${despues}`)
    return `visible antes ${antes}, despues ${despues}`
  })
  await caso("Transportes San Pedro (empresa) · flechas + Enter", async () => {
    await desdeInformes("Transportes San Pedro"); await p.waitForTimeout(400)
    const textos = (await resultados().allInnerTexts()).map((t) => t.replace(/\s+/g, " "))
    const i = textos.findIndex((t) => /Empresa$/.test(t.trim()))
    for (let k = 0; k <= i; k += 1) await caja().press("ArrowDown")
    await caja().press("Enter")
    const d = await destino()
    if (!/^\/app\/company-002\//.test(d)) falla(`empresa: fue a ${d}`)
    return `${textos.length} resultados -> ${d}`
  })
  await caso("Marta (usuario) · Abrir", async () => {
    await desdeInformes("Marta"); await p.waitForTimeout(400)
    const n = await resultados().count()
    await abrir().click()
    const d = await destino()
    const ficha = await p.getByRole("button", { name: "Cerrar detalle de usuario" }).first().isVisible().catch(() => false)
    if (!/usuarios\?usuario=user-002/.test(d) || !ficha) falla(`Marta: ${n} resultados -> ${d} · ficha abierta ${ficha}`)
    return `${n} resultado -> ${d} · ficha abierta ${ficha}`
  })
  if (errores.length) falla(errores.join(" | "))
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK buscador_global")

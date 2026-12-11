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
    const cuerpo = ruta === "/api/companies" ? EMPRESAS : ruta === "/api/users" ? USUARIOS
      : ruta === "/api/catalog" ? CATALOGO_ADMINISTRACION : para(r.request().url(), r.request().postData())
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(cuerpo) })
  })
  await ctx.routeWebSocket(/\/ws\/live/, () => {})
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  const caja = () => p.locator('[data-prueba="buscador-global"]').first()
  const abrir = () => p.locator('[data-prueba="buscador-global-abrir"]').first()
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
  await caso("ABCD1 (varios) · Abrir", async () => {
    await desdeInformes("ABCD1"); await p.waitForTimeout(400)
    const n = await resultados().count()
    await abrir().click()
    const d = await destino()
    const buscador = await p.locator("main input[placeholder*='Buscar activo']").first().inputValue().catch(() => "")
    const filas = await p.locator("tr[data-activo-id]").count()
    if (d !== "/app/company-001/activos?buscar=ABCD1") falla(`ABCD1 Abrir fue a ${d}`)
    if (buscador !== "ABCD1") falla(`ABCD1 Abrir: el buscador de Flota dice «${buscador}»`)
    if (filas !== 2) falla(`ABCD1 Abrir: la tabla tiene ${filas} filas`)
    return `${n} resultados -> ${d} · buscador «${buscador}» · ${filas} filas`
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
    const esperado = n === 1 ? /informes\?ejecutar=/ : /informes\?buscar=Kilometraje$/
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
  await caso("zzqx (nada) · Abrir y Enter", async () => {
    await desdeInformes("zzqx"); await p.waitForTimeout(400)
    const deshabilitado = await abrir().isDisabled()
    const vacio = await p.locator('[data-prueba="buscador-global-vacio"]').innerText()
    await caja().press("Enter"); const d = await destino()
    if (!deshabilitado) falla("zzqx: Abrir habilitado")
    if (!/Sin resultados para «zzqx»/.test(vacio)) falla(`zzqx: la lista dice «${vacio}»`)
    if (d !== "/app/company-001/informes") falla(`zzqx Enter navego a ${d}`)
    return `Abrir deshabilitado: ${deshabilitado} · «${vacio.trim()}» · se queda en ${d}`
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

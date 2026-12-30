/*
 * LA CAMPANA COMO PANEL DE NOTIFICACIONES (30-12-2026, funcion a454695b), en los
 * cinco tamaños: abre un panel con las ultimas alertas (tipo, titulo, vehiculo y
 * hace cuanto), «Marcar como leído» guarda en el servidor (user_preferences),
 * «Ir a Alertas» lleva a la Bandeja, un clic en una abre SU grupo en la Bandeja,
 * y un clic afuera lo cierra. En el telefono entra en la pantalla.
 *
 *     SPEC=campana.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
const ahora = Date.now()
const hace = (min) => new Date(ahora - min * 60000).toISOString()
const diaDeChile = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(new Date(iso))
const alerta = (id, equipoId, equipo, reglaId, reglaNombre, tipo, min, extra = {}) => ({
  id: String(id), equipoId, equipo, patente: "", reglaId, reglaNombre, tipo, nivel: "advertencia", estado: "sin_atender",
  historica: false, inicio: hace(min + 3), fin: hace(min), emitida: hace(min), antiguedadS: min * 60, duracionS: 180,
  atenciones: [], correcciones: [], detalle: {}, ...extra,
})
const ALERTAS = [
  alerta(201, 8, "Camión Norte", 1, "Exceso 100", "exceso_velocidad", 5, { nivel: "critica" }),
  alerta(202, 9, "Furgón Sur", 2, "Ralentí largo", "ralenti", 90),
  alerta(203, 7, "Camioneta SsangYong", 3, "Salió de la ruta", "geocerca", 600, { estado: "cerrada" }),
  alerta(204, 7, "Camioneta SsangYong", 1, "Exceso 100", "exceso_velocidad", 9000, { historica: true }),
]
const agrupar = (lista) => {
  const m = new Map()
  for (const a of lista) {
    const dia = diaDeChile(a.inicio); const clave = `${a.equipoId}|${a.reglaId}|${dia}`
    if (!m.has(clave)) m.set(clave, { clave, equipoId: a.equipoId, equipo: a.equipo, patente: "", reglaId: a.reglaId, reglaNombre: a.reglaNombre,
      tipo: a.tipo, dia, cuantas: 0, pendientes: 0, nivel: a.nivel, primera: a.inicio, ultima: a.inicio, alerta: a })
    const g = m.get(clave); g.cuantas += 1; if (a.estado !== "cerrada") g.pendientes += 1
  }
  return [...m.values()]
}
const nav = await firefox.launch()
const fallas = []
for (const [nombre, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${nombre}: ${t}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  const p = await ctx.newPage()
  const preferencias = {}
  const puts = []
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request(); const u = new URL(q.url())
    const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
    if (u.pathname === "/api/me/preferences" && q.method() === "GET") return json(preferencias)
    if (u.pathname.startsWith("/api/me/preferences/") && q.method() === "PUT") {
      const clave = decodeURIComponent(u.pathname.split("/").pop()); const valor = JSON.parse(q.postData()).value
      preferencias[clave] = valor; puts.push([clave, valor]); return json({ key: clave, value: valor })
    }
    const deEstado = (e) => (a) => !a.historica && (!e || e === "pendientes" ? a.estado !== "cerrada" || !e : a.estado === e)
    if (u.pathname === "/api/alertas/resumen") return json({ sinAtender: 2, enCurso: 0, criticas: 1, tarde: 0, reglasActivas: 3, porEquipo: [] })
    if (u.pathname === "/api/alertas/grupos") {
      const e = u.searchParams.get("estado") || ""; const eq = u.searchParams.get("equipo")
      const g = agrupar(ALERTAS.filter((a) => (e ? deEstado(e)(a) : !a.historica) && (!eq || String(a.equipoId) === eq)))
      return json({ grupos: g, grupos_total: g.length, alertas_total: g.length, hayMas: false })
    }
    if (u.pathname === "/api/alertas") return json(ALERTAS.filter((a) => u.searchParams.get("historicas") === "solo" ? a.historica : !a.historica || u.searchParams.get("historicas") === "todas"))
    return json(para(q.url(), q.postData()))
  })
  const ir = async (ruta) => { const g = () => p.goto(`${BASE}/app/company-001/${ruta}`, { waitUntil: "networkidle" }); await g().catch(g); await p.waitForTimeout(1500) }
  try {
    await ir("activos")
    const campana = p.locator('[data-prueba="campana-alertas"]').filter({ visible: true }).first()
    await campana.click(); await p.waitForTimeout(700)
    const panel = p.locator('[data-prueba="notificaciones-panel"]')
    if (!(await panel.isVisible())) throw new Error("la campana no abrió el panel")
    const filas = await panel.locator('[data-prueba="notificacion"]').allInnerTexts()
    if (filas.length !== 3) falla(`son ${filas.length} notificaciones (las 3 no históricas)`)
    if (!/Exceso de velocidad[\s\S]*Exceso 100[\s\S]*Camión Norte[\s\S]*hace 5 min/i.test(filas[0] || "")) falla(`la primera: «${(filas[0] || "").replace(/\n/g, " / ")}»`)
    const noLeidas = await panel.locator('[data-prueba="notificacion"][data-no-leida]').count()
    if (noLeidas !== 3) falla(`sin leer ${noLeidas} (sin marca, todas)`)
    const caja = await panel.boundingBox()
    if (caja.x < 0 || caja.x + caja.width > w + 0.5 || caja.y + caja.height > h + 0.5) falla(`el panel no entra: ${JSON.stringify(caja)}`)
    // Marcar como leido
    await panel.locator('[data-prueba="notificaciones-marcar"]').click(); await p.waitForTimeout(500)
    if (await panel.locator('[data-prueba="notificacion"][data-no-leida]').count()) falla("«Marcar como leído» dejó marcas")
    if (!puts.some(([c]) => c === "notificaciones-leidas")) falla(`no guardó en el servidor: ${JSON.stringify(puts)}`)
    if (!/Todo leído/.test(await panel.locator('[data-prueba="notificaciones-resumen"]').innerText())) falla("no dice «Todo leído»")
    // Clic afuera cierra
    await p.mouse.click(Math.round(w / 2), h - 20); await p.waitForTimeout(400)
    if (await panel.count()) falla("un clic afuera no lo cierra")
    // Ir a Alertas
    await campana.click(); await p.waitForTimeout(600)
    await p.locator('[data-prueba="notificaciones-ir"]').click(); await p.waitForTimeout(1500)
    if (!new URL(p.url()).pathname.endsWith("/alertas")) falla(`«Ir a Alertas» llevó a ${p.url()}`)
    // Una notificacion abre su grupo en la Bandeja (la cerrada: pestaña Atendidas)
    await ir("activos")
    await campana.click(); await p.waitForTimeout(700)
    await p.locator('[data-prueba="notificacion"]').filter({ hasText: "Salió de la ruta" }).click(); await p.waitForTimeout(2000)
    const url = new URL(p.url())
    if (url.searchParams.get("equipo") !== "7" || url.searchParams.get("pestana") !== "attended") falla(`la notificación llevó a ${url.pathname}${url.search}`)
    const detalle = await p.locator("body").innerText()
    if (!/Salió de la ruta/.test(detalle)) falla("la Bandeja no muestra el grupo de esa alerta")
    const elegida = await p.locator('[aria-selected="true"], .is-selected, [data-seleccionada]').count()
    // La recarga respeta lo leido (viene del servidor)
    await ir("activos")
    await campana.click(); await p.waitForTimeout(700)
    const trasRecargar = await p.locator('[data-prueba="notificacion"][data-no-leida]').count()
    if (trasRecargar) falla(`tras recargar hay ${trasRecargar} sin leer`)
    const desborde = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (desborde > 1) falla(`desborde ${desborde} px`)
    console.log(`  ${nombre.padEnd(9)} ${filas.length} notificaciones, ${noLeidas} sin leer → marcar → 0 (guardado) · afuera cierra · Ir a Alertas · abre el grupo (${url.search}, ${elegida} elegida) · ancho ${Math.round(caja.width)} px`)
  } catch (e) {
    await p.screenshot({ path: `/salida/campana-falla-${nombre}.png` }).catch(() => {})
    falla(String(e.message).split("\n")[0])
  }
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK campana")

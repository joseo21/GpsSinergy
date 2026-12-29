/*
 * LOS KPI SIGUEN AL PERIODO (10-12-2026): en cada pantalla con KPI junto a
 * un filtro de fechas se cambian las fechas DOS VECES SEGUIDAS y se exige que
 * los KPI queden con los valores del ULTIMO periodo y coincidan con la tabla.
 * A 1.440, 1.024, zoom 125/150 % y telefono.
 *
 *   ITINERARIOS     la API simulada contesta segun el periodo (dias del
 *                   periodo = horas en marcha) y el PRIMER periodo contesta
 *                   LENTO: su respuesta llega despues de la del segundo y
 *                   tiene que descartarse. Mientras carga, «calculando».
 *   MANTENCIONES    Flota: «Todos» = los vehiculos de la tabla con el
 *                   vencimiento Desde/Hasta puesto. Ordenes → Historial: los
 *                   KPI de OT abiertas no bajan a 0 con la fecha de cierre.
 *                   Analisis: el costo del periodo sigue al periodo.
 *   SIN REPORTE     Historial: la cuenta de la solapa = las filas
 *   AUDITORIA       «Todos» = los eventos de la lista con las fechas puestas
 *
 *     SPEC=kpi_periodos.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 *     ANCHOS=1440 SOLO=itinerarios SPEC=...   (para acotar)
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { SIN_REPORTE, para } from "./datos.mjs"
import { instalarApiDeMantenciones } from "./datosMantenciones.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]].filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const SECCIONES = (process.env.SOLO || "itinerarios,mantenciones,sinreporte,auditoria").split(",")
const nav = await firefox.launch()
const fallas = []

// ── ITINERARIOS: la API segun el periodo ───────────────────────────────
const P1 = ["2026-10-01", "2026-10-05"] // 5 dias, contesta LENTO
const P2 = ["2026-10-02", "2026-10-03"] // 2 dias
const dias = (desde, hasta) => Math.round((Date.parse(hasta) - Date.parse(desde)) / 864e5) + 1
const diasDeIso = (url) => {
  const q = new URL(url).searchParams
  return Math.max(1, Math.round((Date.parse(q.get("hasta")) - Date.parse(q.get("desde"))) / 864e5))
}
const puntos = (url) => {
  const q = new URL(url).searchParams
  const n = diasDeIso(url)
  const t0 = Date.parse(q.get("desde")) + 12 * 3600e3
  // n*10 puntos, y la maxima es 50 + n: el KPI tiene que decir la del periodo.
  // SIN `gps_valid`, como la API real: filtra por el y no lo devuelve.
  return Array.from({ length: n * 10 }, (_, i) => ({ ts: new Date(t0 + i * 60e3).toISOString(),
    lat: -33.45 + i * 0.001, lon: -70.66, speed: i === 3 ? 50 + n : 20, angle: 90, ignition: true }))
}
const viajes = (url) => {
  const q = new URL(url).searchParams
  const n = dias(q.get("desde"), q.get("hasta"))
  const eq = (q.get("equipos") || "1").split(",")
  return { desde: q.get("desde"), hasta: q.get("hasta"), tramos: [], minDetencionS: 600, corteM: 300, velMarcha: 3,
    resumen: eq.map((e) => ({ equipoId: Number(e), fecha: q.get("desde"), segundosEnMarcha: n * 3600, segundosDetenido: n * 600 })) }
}

const itinerarios = async (p, ancho) => {
  const falla = (t) => fallas.push(`${ancho} · Itinerarios: ${t}`)
  await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" }).catch(() => {})
  await p.waitForTimeout(1500)
  await p.locator('[data-prueba="solapa-itinerarios"]').click()
  await p.waitForTimeout(600)
  await p.getByRole("button", { name: "Fecha", exact: true }).click()
  const fechas = p.locator('input[data-campo-fecha]')
  await fechas.nth(0).fill("2026-10-02")
  await fechas.nth(1).fill("2026-10-02")
  await p.locator('[data-prueba="abrir-vehiculos"]').click()
  await p.locator('[data-prueba="vehiculo-ABCD11"]').click()
  await p.locator('[data-prueba="abrir-vehiculos"]').click()
  await p.getByRole("button", { name: /^Buscar/ }).first().click()
  await p.locator('[data-prueba="kpi-listos"]').waitFor({ timeout: 20000 })
  // La franja delgada (29-12-2026) pone valor y rotulo en una linea: se leen por atributo.
  const kpi = async () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll("[data-prueba='kpi-itinerario']")]
    .map((a) => [a.dataset.rotulo.toLowerCase(), a.dataset.valor])))
  // Dos periodos seguidos: P1 (lento) y, apenas sale su pedido, P2.
  await fechas.nth(0).fill(P1[0]); await fechas.nth(1).fill(P1[1])
  await p.waitForTimeout(700)
  const cargando = await p.locator('[data-prueba="kpi-cargando"]').count()
  await fechas.nth(0).fill(P2[0]); await fechas.nth(1).fill(P2[1])
  await p.waitForTimeout(5000) // la respuesta lenta de P1 llega a los 3 s
  const k = await kpi()
  const filas = await p.locator("text=/de \\d+ GPS/").first().innerText().catch(() => "")
  const n = dias(P2[0], P2[1])
  console.log(`  ${ancho.padEnd(8)} Itinerarios: ${JSON.stringify(k)} · tabla «${filas}» · cargando ${cargando ? "sí" : "no"}`)
  if (!cargando) falla("mientras buscaba no dijo que estaba calculando")
  if (k.movimiento !== `${n} h`) falla(`Movimiento dice «${k.movimiento}» y el ultimo periodo son ${n} h`)
  if (k["velocidad máxima"] !== `${50 + n} km/h`) falla(`Velocidad maxima dice «${k["velocidad máxima"]}» y era ${50 + n} km/h`)
  if (!new RegExp(`de ${n * 10} GPS`).test(filas)) falla(`la tabla dice «${filas}» y son ${n * 10} puntos`)
  if (/\d\.\d km/.test(k.distancia || "")) falla(`la distancia con punto decimal: «${k.distancia}»`)
}

// ── MANTENCIONES ────────────────────────────────────────────────────────
const abrirFiltrosSiHaceFalta = async (p, abrir) => {
  if (await abrir.isVisible().catch(() => false)) await abrir.click()
  await p.waitForTimeout(300)
}
const mantenciones = async (p, ancho) => {
  const falla = (t) => fallas.push(`${ancho} · Mantenciones: ${t}`)
  await p.goto(`${BASE}/app/company-001/mantenciones`, { waitUntil: "networkidle" }).catch(() => {})
  await p.locator(".maintenance-navigation-bar").waitFor({ timeout: 20000 })
  await p.waitForTimeout(800)
  // Flota: vencimiento Desde/Hasta dos veces; «Todos» = filas de la tabla.
  const contar = async () => ({
    todos: Number((await p.locator("main button", { hasText: /^\s*Todos\s*\d+\s*$/ }).first().innerText()).match(/\d+/)?.[0]),
    filas: await p.locator("main").first().getByRole("button", { name: "Ver planes" }).count(),
  })
  const sinFechas = await contar()
  if (sinFechas.todos !== sinFechas.filas) falla(`Flota sin fechas: «Todos» ${sinFechas.todos} y la tabla ${sinFechas.filas}`)
  const panel = p.locator('[data-prueba="filtros-flota"]')
  await abrirFiltrosSiHaceFalta(p, p.locator('[data-prueba="abrir-filtros-flota"]'))
  const desde = panel.locator('input[data-campo-fecha]').nth(0)
  const hasta = panel.locator('input[data-campo-fecha]').nth(1)
  await desde.fill("2000-01-01"); await hasta.fill("2000-01-02")
  await desde.fill("2020-01-01"); await hasta.fill("2035-12-31")
  await p.waitForTimeout(600)
  const todos = Number((await p.locator("main button", { hasText: /^\s*Todos\s*\d+\s*$/ }).first().innerText()).match(/\d+/)?.[0])
  const filas = await p.locator("main").getByRole("button", { name: "Ver planes" }).count()
  console.log(`  ${ancho.padEnd(8)} Mantenciones · Flota: «Todos» ${todos} · filas ${filas}`)
  if (todos !== filas) falla(`Flota: «Todos» dice ${todos} y la tabla tiene ${filas}`)
  // Sin fechas, tambien: los vehiculos de la simulacion no tienen fecha en su
  // mantencion prioritaria, asi que con cualquier rango la tabla queda vacia y
  // «Todos» tiene que decir 0 (antes seguia diciendo 2).
  // Ordenes → Historial: con fecha de cierre, los KPI de OT abiertas no bajan a 0.
  await p.locator("main").getByRole("button", { name: /^Ordenes$/ }).first().click()
  await p.waitForTimeout(600)
  const abiertasAntes = await p.locator("main article", { hasText: "OT abiertas" }).first().innerText()
  await p.locator("main").getByRole("button", { name: "Historial", exact: true }).click()
  await p.waitForTimeout(400)
  const fechasOt = p.locator("main input[data-campo-fecha]")
  if (!(await fechasOt.first().isVisible().catch(() => false))) {
    await p.locator("main").getByRole("button", { name: /^Filtros/ }).first().click().catch(() => {})
    await p.waitForTimeout(300)
  }
  await fechasOt.nth(0).fill("2026-11-01"); await fechasOt.nth(1).fill("2026-11-30")
  await fechasOt.nth(0).fill("2026-11-20"); await fechasOt.nth(1).fill("2026-11-22")
  await p.waitForTimeout(500)
  const abiertasDespues = await p.locator("main article", { hasText: "OT abiertas" }).first().innerText()
  const n = (t) => t.match(/\d+/)?.[0]
  console.log(`  ${ancho.padEnd(8)} Mantenciones · Ordenes: OT abiertas ${n(abiertasAntes)} → con fecha de cierre ${n(abiertasDespues)}`)
  if (n(abiertasDespues) !== n(abiertasAntes)) falla(`Ordenes: «OT abiertas» paso de ${n(abiertasAntes)} a ${n(abiertasDespues)} con la fecha de cierre`)
  // Analisis: periodo a medida dos veces; el costo del periodo sigue al ultimo.
  await p.locator("main").getByRole("button", { name: /^Analisis$/ }).first().click()
  await p.waitForTimeout(800)
  await p.locator('select[aria-label="Periodo de analisis"]').selectOption("custom")
  const fa = p.locator(".analysis-date-field input")
  await fa.nth(0).fill("2026-11-01"); await fa.nth(1).fill("2026-11-30")
  await fa.nth(0).fill("2026-10-01"); await fa.nth(1).fill("2026-10-31")
  await p.waitForTimeout(600)
  const metrica = () => p.locator("dl.analysis-metrics div", { hasText: "Costo total registrado" }).first()
  await metrica().waitFor({ timeout: 10000 })
  const costoOctubre = await metrica().innerText()
  await fa.nth(0).fill("2026-11-01"); await fa.nth(1).fill("2026-11-30")
  await p.waitForTimeout(600)
  const costoNoviembre = await metrica().innerText()
  console.log(`  ${ancho.padEnd(8)} Mantenciones · Analisis: octubre «${costoOctubre.replace(/\s+/g, " ")}» · noviembre «${costoNoviembre.replace(/\s+/g, " ")}»`)
  if (!/Sin datos/.test(costoOctubre)) falla(`Analisis: octubre (sin OT cerradas) dice «${costoOctubre}»`)
  if (!/85\.000/.test(costoNoviembre)) falla(`Analisis: noviembre dice «${costoNoviembre}» y la OT cerrada costo $85.000`)
}

// ── SIN REPORTE → Historial ─────────────────────────────────────────────
const sinReporte = async (p, ancho) => {
  const falla = (t) => fallas.push(`${ancho} · Sin reporte: ${t}`)
  await p.goto(`${BASE}/app/company-001/offline`, { waitUntil: "networkidle" }).catch(() => {})
  await p.waitForTimeout(1200)
  await p.getByRole("button", { name: /Historial de desconexiones/ }).first().click()
  await p.waitForTimeout(1200)
  const fechas = p.locator('.unreported-workspace input[data-campo-fecha]')
  if (!(await fechas.first().isVisible().catch(() => false))) {
    const periodo = p.locator(".unreported-workspace select").filter({ has: p.locator('option[value="custom"]') }).first()
    if (!(await periodo.isVisible().catch(() => false))) await p.locator(".filters-toggle").first().click().catch(() => {})
    await p.waitForTimeout(300)
    await periodo.selectOption("custom").catch(() => {})
    await p.waitForTimeout(300)
  }
  // Los silencios simulados se fechan desde HOY: los ultimos 30 dias y despues 3.
  const dia = (n) => new Date(Date.now() - n * 864e5).toLocaleDateString("sv-SE", { timeZone: "America/Santiago" })
  await fechas.nth(0).fill(dia(30)); await fechas.nth(1).fill(dia(0))
  await fechas.nth(0).fill(dia(3)); await fechas.nth(1).fill(dia(0))
  await p.waitForTimeout(800)
  if (await p.locator(".filters-toggle--active").count()) await p.locator(".filters-toggle").first().click().catch(() => {})
  const solapa = await p.getByRole("button", { name: /Historial de desconexiones/ }).first().innerText()
  const cuenta = Number(solapa.match(/(\d+)\s*$/)?.[1] ?? solapa.match(/\d+/)?.[0])
  const filas = await p.locator(".equipment-table-body article").count()
  console.log(`  ${ancho.padEnd(8)} Sin reporte · Historial: solapa ${cuenta} · filas ${filas}`)
  if (cuenta !== filas) falla(`Historial: la solapa dice ${cuenta} y la tabla tiene ${filas}`)
  if (!filas) falla("Historial: el periodo final no deja ninguna desconexion: la prueba no mide nada")
}

// ── AUDITORIA ───────────────────────────────────────────────────────────
const auditoria = async (p, ancho) => {
  const falla = (t) => fallas.push(`${ancho} · Auditoria: ${t}`)
  await p.goto(`${BASE}/auditoria`, { waitUntil: "networkidle" }).catch(() => {})
  await p.waitForTimeout(1200)
  await p.getByRole("button", { name: "Filtros", exact: true }).click()
  await p.waitForTimeout(400)
  const fechas = p.locator('input[data-campo-fecha]')
  await fechas.nth(0).fill("2026-11-09"); await fechas.nth(1).fill("2026-11-11")
  await fechas.nth(0).fill("2026-11-11"); await fechas.nth(1).fill("2026-11-11")
  await p.waitForTimeout(700)
  await p.keyboard.press("Escape").catch(() => {})
  if (await p.getByRole("button", { name: "Filtros", exact: true }).getAttribute("aria-expanded").catch(() => null) === "true") {
    await p.getByRole("button", { name: "Filtros", exact: true }).click().catch(() => {})
  }
  await p.waitForTimeout(300)
  const todos = Number((await p.locator(".audit-categoria", { hasText: "Todos" }).first().innerText()).match(/\d+/)?.[0])
  const eventos = await p.evaluate(() => [...document.querySelectorAll(".audit-tarjeta *")]
    .map((e) => (e.childElementCount === 0 ? e.textContent : "")).join("\n").match(/(\d+)\s+eventos?/g) || [])
  const enLaLista = eventos.reduce((s, t) => s + Number(t.match(/\d+/)[0]), 0)
  console.log(`  ${ancho.padEnd(8)} Auditoria: «Todos» ${todos} · eventos en la lista ${enLaLista}`)
  if (todos !== enLaLista) falla(`«Todos» dice ${todos} y la lista tiene ${enLaLista}`)
}

// Cada seccion con el armado de SU prueba: Itinerarios con la API segun el
// periodo; Mantenciones con la suya (sus planes son de sus vehiculos); Sin
// reporte y Auditoria con la simulada de siempre. Gana la ULTIMA ruta.
const armar = async (ctx, seccion) => {
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  if (seccion === "mantenciones") return instalarApiDeMantenciones(ctx, BASE)
  await ctx.route("**/api/**", async (r) => {
    const url = r.request().url()
    const u = new URL(url)
    if (seccion === "itinerarios" && /^\/api\/history$/.test(u.pathname)) {
      if (diasDeIso(url) === 5) await new Promise((ok) => setTimeout(ok, 3000))
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(puntos(url)) })
    }
    if (seccion === "itinerarios" && /^\/api\/viajes$/.test(u.pathname)) {
      if (dias(u.searchParams.get("desde"), u.searchParams.get("hasta")) === 5) await new Promise((ok) => setTimeout(ok, 3000))
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(viajes(url)) })
    }
    const cuerpo = /^\/api\/offline/.test(u.pathname) ? SIN_REPORTE(url) : para(url, r.request().postData())
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(cuerpo) })
  })
}
for (const [ancho, w, h, dpr] of ANCHOS) {
  for (const [nombre, fn] of [["itinerarios", itinerarios], ["mantenciones", mantenciones], ["sinreporte", sinReporte], ["auditoria", auditoria]]) {
    if (!SECCIONES.includes(nombre)) continue
    // En hora de Chile, como la persona que lo usa: Analisis compara el dia
    // elegido con la fecha de Chile.
    const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, timezoneId: "America/Santiago" })
    await armar(ctx, nombre)
    const p = await ctx.newPage()
    const errores = []
    p.on("pageerror", (e) => errores.push(String(e)))
    try { await fn(p, ancho) } catch (e) { fallas.push(`${ancho} · ${nombre}: no se pudo recorrer (${String(e).split("\n")[0].slice(0, 160)})`) }
    if (errores.length) fallas.push(`${ancho} · ${nombre}: ${errores.join(" | ")}`)
    await ctx.close()
  }
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK kpi_periodos")

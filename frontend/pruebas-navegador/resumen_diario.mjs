/*
 * EL RESUMEN DEL DIA DE ITINERARIOS (14-12-2026).
 *
 *   a/c  Itinerarios y «Resumen del día» comparten vehiculo y periodo: volver a
 *        la pestaña con lo mismo NO pide de nuevo; cambiar fechas y vehiculo
 *        rapido, con la PRIMERA respuesta lenta, deja el ultimo periodo y el
 *        ultimo vehiculo (la tardia se descarta); el selector nunca queda vacio
 *   b    7, 31, 90 y 180 dias: una fila por dia y los totales = la suma, en
 *        formato chileno; 181 no se pide y dice «El periodo máximo es 180 días»
 *   d/e  el titulo «Resumen del dd-mm-aaaa al dd-mm-aaaa · PATENTE» y, mientras
 *        carga, el indicador y NINGUNA fila del periodo anterior
 *
 * A 1.440, 1.024, zoom 125/150 % y telefono.
 *
 *     SPEC=resumen_diario.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]].filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const nav = await firefox.launch()
const fallas = []

const LENTO = "2026-09-01" // el periodo que contesta a los 3 s
const kmDia = (e) => 1000 + Number(e) + 0.5
const fechasDe = (d1, d2) => {
  const salida = []
  for (let t = Date.parse(d1); t <= Date.parse(d2); t += 864e5) salida.push(new Date(t).toISOString().slice(0, 10))
  return salida
}
const resumen = (url) => {
  const q = new URL(url).searchParams
  const eq = q.get("equipos").split(",")
  return { desde: q.get("desde"), hasta: q.get("hasta"), maxDias: 180,
    dias: eq.flatMap((e) => fechasDe(q.get("desde"), q.get("hasta")).map((f) => ({ device_id: Number(e), fecha: f,
      km_gps: kmDia(e), minutos_movimiento: 90, paquetes: 1200, ts_ini: `${f}T11:00:00Z`, ts_fin: `${f}T22:30:00Z` }))) }
}
const puntos = (url) => {
  const q = new URL(url).searchParams
  const t0 = Date.parse(q.get("desde")) + 12 * 3600e3
  return Array.from({ length: 20 }, (_, i) => ({ ts: new Date(t0 + i * 60e3).toISOString(), lat: -33.45 + i * 0.001, lon: -70.66, speed: 30, angle: 90, ignition: true }))
}
const miles = (n) => new Intl.NumberFormat("es-CL", { maximumFractionDigits: 0 }).format(n)
const chileno = (iso) => iso.split("-").reverse().join("-")

for (const [ancho, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${ancho}: ${t}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, timezoneId: "America/Santiago" })
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  const pedidos = []
  await ctx.route("**/api/**", async (r) => {
    const url = r.request().url()
    let cuerpo
    if (/\/api\/flota\/resumen-diario/.test(url)) {
      pedidos.push(new URL(url).search)
      if (new URL(url).searchParams.get("desde") === LENTO) await new Promise((ok) => setTimeout(ok, 3000))
      cuerpo = resumen(url)
    } else if (/\/api\/history/.test(url)) cuerpo = puntos(url)
    else cuerpo = para(url, r.request().postData())
    await r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(cuerpo) }).catch(() => {})
  })
  await ctx.routeWebSocket(/\/ws\/live/, () => {})
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" }).catch(() => {})
  await p.waitForTimeout(1500)
  await p.locator('[data-prueba="solapa-itinerarios"]').click()
  await p.waitForTimeout(600)
  await p.getByRole("button", { name: "Fecha", exact: true }).click()
  const fechas = p.locator('input[data-campo-fecha]')
  const poner = async (d1, d2) => { await fechas.nth(0).fill(d1); await fechas.nth(1).fill(d2) }
  const elegir = async (patente) => {
    await p.locator('[data-prueba="abrir-vehiculos"]').click()
    await p.waitForTimeout(250)
    const v = p.locator(`[data-prueba="vehiculo-${patente}"]`)
    if (!(await v.isVisible().catch(() => false))) { await p.locator('[data-prueba="abrir-vehiculos"]').click(); await p.waitForTimeout(250) }
    await p.getByRole("button", { name: "Quitar", exact: true }).click().catch(() => {})
    await p.waitForTimeout(200)
    if (!(await v.isVisible().catch(() => false))) { await p.locator('[data-prueba="abrir-vehiculos"]').click(); await p.waitForTimeout(250) }
    await v.click({ timeout: 8000 }).catch(async (e) => { await p.screenshot({ path: `/salida/resumen_falla_${ancho}.png` }).catch(() => {}); throw e })
    await p.locator('[data-prueba="abrir-vehiculos"]').click()
  }
  const vista = (cual) => p.getByRole("button", { name: cual === "resumen" ? /Resumen del d/ : /^Itinerarios/ }).first().click()
  const leer = () => p.evaluate(() => ({
    titulo: document.querySelector('[data-prueba="resumen-titulo"]')?.textContent.trim() || "",
    filas: document.querySelectorAll('[data-prueba="resumen-fila"]').length,
    tarjetas: document.querySelectorAll('[data-prueba="resumen-dia-tarjetas"] article').length,
    cargando: document.querySelectorAll('[data-prueba="resumen-cargando"]').length,
    error: document.querySelector('[data-prueba="resumen-error"]')?.textContent.trim() || "",
    distancia: [...document.querySelectorAll("article")].find((a) => /Distancia total/i.test(a.innerText))?.innerText.split("\n").map((x) => x.trim()).filter(Boolean)[1] || "",
  }))
  const esperarListo = async () => { await p.waitForFunction(() => !document.querySelector('[data-prueba="resumen-cargando"]') && document.querySelector('[data-prueba="resumen-titulo"]'), null, { timeout: 20000 }).catch(() => {}) }
  const filasDe = (r) => (ancho === "telefono" ? r.tarjetas : r.filas)

  await poner("2026-10-02", "2026-10-02")
  await elegir("ABCD11")
  await p.getByRole("button", { name: /^Buscar/ }).first().click()
  await p.locator('[data-prueba="kpi-listos"]').waitFor({ timeout: 20000 })

  // ── d) titulo y totales; a) volver a la pestaña no pide ──
  await vista("resumen"); await esperarListo()
  let r = await leer()
  const eqA = new URLSearchParams(pedidos.at(-1)).get("equipos")
  console.log(`  ${ancho.padEnd(8)} d) «${r.titulo}» · ${filasDe(r)} filas · distancia ${r.distancia} · pedidos ${pedidos.length}`)
  if (!/^Resumen del 02-10-2026 al 02-10-2026 · Camión 1 · ABCD11$/.test(r.titulo)) falla(`d) el titulo dice «${r.titulo}»`)
  if (r.distancia !== `${miles(kmDia(eqA))} km`) falla(`d) la distancia dice «${r.distancia}» y es ${miles(kmDia(eqA))} km`)
  const antes = pedidos.length
  await vista("itinerarios"); await p.waitForTimeout(400); await vista("resumen"); await p.waitForTimeout(800)
  if (pedidos.length !== antes) falla(`a) volver a la pestaña con lo mismo pidio de nuevo (${antes} -> ${pedidos.length})`)

  // ── a/c/e) rapido: el periodo LENTO, la otra pestaña, otro periodo y otro vehiculo ──
  await poner(LENTO, "2026-09-05")
  await p.waitForTimeout(700)
  r = await leer()
  const durante = r
  await vista("itinerarios")
  await poner("2026-09-10", "2026-09-12")
  await elegir("ABCD12")
  await vista("resumen")
  await p.waitForTimeout(4500) // la lenta llega a los 3 s
  await esperarListo()
  r = await leer()
  const selector = (await p.locator('[data-prueba="abrir-vehiculos"]').innerText()).replace(/\s+/g, " ")
  const eqB = new URLSearchParams(pedidos.at(-1)).get("equipos")
  console.log(`  ${ancho.padEnd(8)} e) mientras cargaba: indicador ${durante.cargando} · filas ${filasDe(durante)} · a/c) despues: «${r.titulo}» · ${filasDe(r)} filas · ${r.distancia} · selector «${selector.slice(0, 30)}»`)
  if (!durante.cargando || filasDe(durante)) falla(`e) mientras cargaba: indicador ${durante.cargando}, filas ${filasDe(durante)}`)
  if (!/^Resumen del 10-09-2026 al 12-09-2026 · Camión 2 · ABCD12$/.test(r.titulo)) falla(`a/c) el titulo dice «${r.titulo}»`)
  if (filasDe(r) !== 3 || r.distancia !== `${miles(3 * kmDia(eqB))} km`) falla(`a/c) ${filasDe(r)} filas y ${r.distancia}; son 3 y ${miles(3 * kmDia(eqB))} km`)
  if (!/CAMI[OÓ]N 2/i.test(selector)) falla(`c) el selector dice «${selector}»`)

  // ── b) periodos largos ──
  for (const n of [7, 31, 90, 180]) {
    const fin = "2026-11-30"
    const ini = new Date(Date.parse(fin) - (n - 1) * 864e5).toISOString().slice(0, 10)
    const t0 = Date.now()
    await poner(ini, fin)
    await p.waitForTimeout(500)
    await esperarListo()
    r = await leer()
    const total = n * kmDia(eqB)
    console.log(`  ${ancho.padEnd(8)} b) ${String(n).padStart(3)} dias: ${Date.now() - t0} ms · «${r.titulo}» · ${filasDe(r)} filas · ${r.distancia} (suma ${miles(total)} km)`)
    if (r.titulo !== `Resumen del ${chileno(ini)} al ${chileno(fin)} · Camión 2 · ABCD12`) falla(`b) ${n} dias: titulo «${r.titulo}»`)
    if (filasDe(r) !== n) falla(`b) ${n} dias: ${filasDe(r)} filas`)
    if (r.distancia !== `${miles(total)} km`) falla(`b) ${n} dias: distancia «${r.distancia}» y la suma es ${miles(total)} km`)
  }
  const antes181 = pedidos.length
  await poner("2026-06-03", "2026-11-30")
  await p.waitForTimeout(1200)
  r = await leer()
  console.log(`  ${ancho.padEnd(8)} b) 181 dias: «${r.error}» · pedidos nuevos ${pedidos.length - antes181}`)
  if (!/El periodo máximo es 180 días/.test(r.error) || filasDe(r)) falla(`b) 181 dias: «${r.error}», ${filasDe(r)} filas`)
  if (pedidos.some((q, i) => i >= antes181 && /desde=2026-06-03/.test(q))) falla("b) 181 dias: se pidio igual")
  if (errores.length) falla(errores.join(" | "))
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK resumen_diario")

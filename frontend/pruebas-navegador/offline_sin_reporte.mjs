/*
 * «OFFLINE» Y «SIN REPORTE»: UNA REGLA CADA UNO (11-12-2026).
 *
 *   FLOTA        un equipo que SE CALLA pasa a Offline SIN RECARGAR. El
 *                socket esta conectado y en silencio --como en produccion
 *                con la flota quieta--, asi que lo unico que lo puede
 *                enterar es el refresco de /api/live: la API dice el mismo
 *                instante con `online: false`. Hasta esa fecha una pestana
 *                abierta 12 min decia 12 Offline donde habia 29.
 *   SIN REPORTE  la lista, la solapa, el contador de la barra y el Excel
 *                dicen lo MISMO que `sinReportar` de la API, aunque el
 *                navegador tenga guardado otro umbral (1 h) y aunque haya un
 *                corte de alimentacion de 5 h (el contador viejo lo contaba
 *                y la lista no).
 *
 * A 1.440, 1.024, zoom 125/150 % y telefono.
 *
 *     SPEC=offline_sin_reporte.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { SIN_REPORTE, para } from "./datos.mjs"
import { leerXlsx } from "./leerXlsx.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]].filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const nav = await firefox.launch()
const fallas = []
const TS = new Date(Date.now() - 4 * 60000).toISOString()
const enVivo = (calladoElDos) => [1, 2].map((i) => ({
  imei: `86512407200000${i}`, patente: `ABCD1${i}`, ts: TS, lat: -33.45 + i * 0.01, lon: -70.66 + i * 0.01,
  speed: 0, angle: 0, gps_valid: true, ignition: false, movement: false,
  online: !(calladoElDos && i === 2),
}))
const esperadosSinReportar = SIN_REPORTE("/api/offline").equipos.filter((e) => e.sinReportar).length

const armar = async (ctx, estado) => {
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const url = r.request().url()
    const u = new URL(url)
    if (u.pathname === "/api/live") {
      estado.pedidosLive += 1
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(enVivo(estado.callado)) })
    }
    const cuerpo = /^\/api\/offline/.test(u.pathname) ? SIN_REPORTE(url) : para(url, r.request().postData())
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(cuerpo) })
  })
  // El socket conectado y CALLADO: no manda paquetes, no se cae, no reconecta.
  await ctx.routeWebSocket(/\/ws\/live/, () => {})
}

for (const [ancho, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${ancho}: ${t}`)
  // ── FLOTA ──
  {
    const estado = { callado: false, pedidosLive: 0 }
    const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, timezoneId: "America/Santiago" })
    await armar(ctx, estado)
    const p = await ctx.newPage()
    const errores = []
    p.on("pageerror", (e) => errores.push(String(e)))
    await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" }).catch(() => {})
    await p.waitForTimeout(2500)
    const offline = async () => Number((await p.locator('[data-prueba="contador-offline"]').first().textContent()).match(/\d+/)?.[0])
    const antes = await offline()
    estado.callado = true // el equipo 2 se callo: la API ya lo cuenta offline
    const pedidos0 = estado.pedidosLive
    let despues = antes
    for (let i = 0; i < 80 && despues === antes; i += 1) { await p.waitForTimeout(1000); despues = await offline() }
    const pedidos = estado.pedidosLive - pedidos0
    console.log(`  ${ancho.padEnd(8)} Flota: Offline ${antes} -> ${despues} sin recargar (${pedidos} pedido(s) de /api/live)`)
    if (antes !== 0) falla(`Flota arranco con ${antes} Offline y los dos estaban en linea`)
    if (despues !== 1) falla(`el equipo que se callo no paso a Offline sin recargar (${despues})`)
    if (errores.length) falla(errores.join(" | "))
    await ctx.close()
  }
  // ── SIN REPORTE ──
  {
    const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, timezoneId: "America/Santiago", acceptDownloads: true })
    await armar(ctx, { callado: false, pedidosLive: 0 })
    // Un umbral VIEJO guardado en el navegador (1 h): ya no manda.
    await ctx.addInitScript(() => { try { localStorage.setItem("sinergy-unreported-threshold-hours", "1") } catch { /* */ } })
    const p = await ctx.newPage()
    await p.goto(`${BASE}/app/company-001/offline`, { waitUntil: "networkidle" }).catch(() => {})
    await p.waitForTimeout(2500)
    const solapa = await p.getByRole("button", { name: /Equipos sin reportar/ }).first().innerText()
    const nSolapa = Number(solapa.match(/(\d+)\s*$/)?.[1])
    const pie = await p.locator("text=/Mostrando \\d+ a \\d+ de \\d+/").first().innerText()
    const nPie = Number(pie.match(/de (\d+)/)?.[1])
    const barra = await p.locator('a[aria-label^="Sin reporte"]').first().getAttribute("aria-label").catch(() => null)
    const nBarra = barra ? Number(barra.match(/\((\d+)\)/)?.[1] ?? 0) : null
    let nExcel = null
    const [descarga] = await Promise.all([p.waitForEvent("download", { timeout: 60000 }).catch(() => null),
      p.getByRole("button", { name: /Exportar a Excel/ }).first().click()])
    if (descarga) {
      const buf = Buffer.concat(await (await descarga.createReadStream()).toArray())
      const hoja = leerXlsx(buf).hojas["Equipos sin reporte"] || []
      nExcel = hoja.filter((f) => f.some((c) => String(c).trim())).length - 1
    }
    console.log(`  ${ancho.padEnd(8)} Sin reporte: API ${esperadosSinReportar} · solapa ${nSolapa} · pie ${nPie} · barra ${nBarra ?? "(no visible)"} · Excel ${nExcel}`)
    if (nSolapa !== esperadosSinReportar) falla(`la solapa dice ${nSolapa} y la API ${esperadosSinReportar}`)
    if (nPie !== esperadosSinReportar) falla(`la lista tiene ${nPie} y la API ${esperadosSinReportar}`)
    if (nExcel !== esperadosSinReportar) falla(`el Excel trae ${nExcel} y la API ${esperadosSinReportar}`)
    if (nBarra !== null && nBarra !== esperadosSinReportar) falla(`la barra dice ${nBarra} y la API ${esperadosSinReportar}`)
    if (nBarra === null && w >= 1024) falla("el contador de la barra no se ve")
    await ctx.close()
  }
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK offline_sin_reporte")

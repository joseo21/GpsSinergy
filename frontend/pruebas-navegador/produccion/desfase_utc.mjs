/*
 * «DESFASE UTC: SE PIERDEN REGISTROS DESDE LAS 21:00» (17-12-2026), de solo
 * lectura. Abre el itinerario de un vehiculo que anduvo entre las 21:00 y las
 * 23:59 de un dia, con el navegador en hora de Chile y en UTC, y anota que
 * rango pide a la API, cuantos puntos trae y el ultimo; y lo compara con
 * Resumen diario (la API arma el dia en el servidor).
 *
 *     EQUIPO=125 DIA=2026-12-20 GUION=desfase_utc.mjs ./pruebas-navegador/produccion/verificar.sh
 */
import { firefox } from "playwright"

const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const EQUIPO = process.env.EQUIPO || "125"
const DIA = process.env.DIA || "2026-12-20"
const chile = (iso) => new Date(iso).toLocaleString("sv-SE", { timeZone: "America/Santiago" })
const nav = await firefox.launch()
for (const zona of ["America/Santiago", "UTC"]) {
  const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: zona })
  await ctx.route("**/api/**", (r) => (r.request().method() !== "GET" && !/auth\/(login|refresh|logout)|geocode\/lookup$/.test(r.request().url()) ? r.abort() : r.continue()))
  const p = await ctx.newPage()
  const vistos = []
  p.on("response", async (r) => {
    const u = new URL(r.url())
    if (!/^\/api\/(history|viajes|alertas)$/.test(u.pathname) || r.request().method() !== "GET") return
    let cuerpo = null
    try { cuerpo = await r.json() } catch { /* no json */ }
    const lista = Array.isArray(cuerpo) ? cuerpo : (cuerpo?.tramos || cuerpo?.puntos || cuerpo?.alertas || [])
    const tiempos = lista.map((x) => x.ts || x.timestamp || x.inicio || x.inicio_ts).filter(Boolean).sort()
    vistos.push(`${u.pathname} desde=${chile(u.searchParams.get("desde"))} hasta=${chile(u.searchParams.get("hasta"))} → ${lista.length} filas, ultima ${tiempos.length ? chile(tiempos.at(-1)) : "-"}`)
  })
  await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" })
  await p.fill("input[autocomplete='username']", process.env.VERIFICADOR_USUARIO)
  await p.fill("input[autocomplete='current-password']", process.env.VERIFICADOR_CLAVE)
  await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }), p.click("button[type='submit']")])
  await p.waitForLoadState("networkidle").catch(() => {})
  for (let i = 0; i < 3; i += 1) { try { await p.goto(`${BASE}/app/company-001/activos?ver=itinerario&equipo=${EQUIPO}&fecha=${DIA}`, { waitUntil: "networkidle", timeout: 60000 }); break } catch { await p.waitForTimeout(1500) } }
  await p.waitForTimeout(9000)
  const r = await p.request.get(`${BASE}/api/informes/resumen-diario?desde=${DIA}&hasta=${DIA}&empresa=company-001&equipos=${EQUIPO}`)
  const filas = await r.json().catch(() => null)
  const fila = (Array.isArray(filas) ? filas : filas?.filas || []).find((f) => String(f.device_id ?? f.deviceId) === EQUIPO)
  console.log(`\n== navegador en ${zona}`)
  for (const v of vistos) console.log("  " + v)
  console.log(`  resumen diario del ${DIA}: km ${fila?.km_gps ?? fila?.kmGps ?? "?"}, fin ${fila?.ts_fin ? chile(fila.ts_fin) : (fila?.tsFin ? chile(fila.tsFin) : "?")}`)
  await ctx.close()
}
await nav.close()

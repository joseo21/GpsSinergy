/*
 * EL ITINERARIO CUENTA EL DIA DE CHILE ENTERO (29-12-2026, pendiente
 * f0a4cd12). Un reporte de las 22:30 del 27 viaja como «2026-12-28T01:30Z»,
 * y cortar la marca en los diez primeros caracteres lo dejaba fuera del
 * periodo: Itinerarios decia 777,9 km donde Resumen diario decia 781,3.
 *
 * Un dia con 12 puntos cada hora de 12:00 a 23:00 hora de Chile, con el
 * navegador en UTC (el caso que muerde) y en Chile: la tabla tiene que tener
 * los 12 y la distancia tiene que llegar hasta el ultimo.
 *
 *     SPEC=itinerario_dia_chile.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const DIA = "2026-12-27"
// 12:00 a 23:00 de Chile (UTC-3 en verano): 15:00Z del 27 a 02:00Z del 28
const PUNTOS = Array.from({ length: 12 }, (_, i) => ({
  ts: new Date(Date.parse("2026-12-27T15:00:00Z") + i * 3600e3).toISOString(),
  lat: -38.7 + i * 0.01, lon: -72.6, speed: 40, angle: 0, ignition: true,
}))
const KM = 11 * 1.112 // 0,01 grados de latitud son ~1,112 km
const nav = await firefox.launch()
const fallas = []
for (const zona of ["UTC", "America/Santiago"]) {
  const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: zona })
  const p = await ctx.newPage()
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const u = new URL(r.request().url())
    const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
    if (u.pathname === "/api/history") return json(PUNTOS)
    if (u.pathname === "/api/viajes") return json({ desde: DIA, hasta: DIA, tramos: [], resumen: [], minDetencionS: 600, corteM: 300, velMarcha: 3 })
    return json(para(r.request().url(), r.request().postData()))
  })
  try {
    await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" }).catch(() => {})
    await p.waitForTimeout(1500)
    await p.locator('[data-prueba="solapa-itinerarios"]').click(); await p.waitForTimeout(600)
    await p.getByRole("button", { name: "Fecha", exact: true }).click()
    const fechas = p.locator("input[data-campo-fecha]")
    await fechas.nth(0).fill(DIA); await fechas.nth(1).fill(DIA)
    await p.locator('[data-prueba="abrir-vehiculos"]').click()
    await p.locator('[data-prueba="vehiculo-ABCD11"]').click()
    await p.locator('[data-prueba="abrir-vehiculos"]').click()
    await p.getByRole("button", { name: /^Buscar/ }).first().click()
    await p.locator('[data-prueba="kpi-listos"]').waitFor({ timeout: 20000 })
    await p.waitForTimeout(1000)
    const distancia = await p.locator("[data-prueba='kpi-itinerario'][data-rotulo='Distancia']").getAttribute("data-valor")
    const km = Number(String(distancia).replace(/[^\d,]/g, "").replace(",", "."))
    const filas = await p.locator("text=/de \\d+ GPS/").first().innerText().catch(() => "")
    if (Math.abs(km - KM) > 0.2) fallas.push(`${zona}: distancia «${distancia}», esperaba ~${KM.toFixed(1)} km`)
    if (!/de 12 GPS/.test(filas)) fallas.push(`${zona}: la tabla dice «${filas}», esperaba los 12 reportes`)
    console.log(`  ${zona.padEnd(17)} distancia «${distancia}» · tabla «${filas}»`)
  } catch (e) {
    await p.screenshot({ path: `/salida/itinerario-dia-${zona.replace("/", "-")}.png` }).catch(() => {})
    fallas.push(`${zona}: ${String(e.message).split("\n")[0]}`)
  }
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK itinerario_dia_chile")

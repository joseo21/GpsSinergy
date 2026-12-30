/*
 * «USAR GEOCERCA COMO DIRECCIÓN» EN TODAS LAS PANTALLAS (30-12-2026, José):
 * dentro de una geocerca, su NOMBRE arriba y la direccion real debajo, en gris;
 * fuera (o con el interruptor apagado), solo la direccion. Nunca el nombre del
 * GRUPO («Ciudades»), que es lo que la tabla mostraba antes.
 *
 *   la tabla de Flota y el recorrido de Itinerarios, en los cinco tamaños
 *   «Lugar» de «Ejecutar informe», a 1.440
 *   y apagado: solo la direccion en las tres
 *   (el globo del mapa: assetMarkerTooltips.test.js)
 *
 *     SPEC=geocerca_direccion.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
  .filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const DIRECCION = "Av. Alemania 0671, Temuco"
const DIA = "2026-12-27"
const PUNTOS = Array.from({ length: 6 }, (_, i) => ({ ts: new Date(Date.parse("2026-12-27T15:00:00Z") + i * 600e3).toISOString(),
  lat: -33.44 + i * 0.001, lon: -70.65, speed: 20, angle: 0, ignition: true }))
const nav = await firefox.launch()
const fallas = []

const abrir = async (ancho, encendido) => {
  const [nombre, w, h, dpr] = ancho
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  if (!encendido) await ctx.addInitScript(() => localStorage.setItem("sinergy-geofence-location-address-enabled::1", "false"))
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request(); const u = new URL(q.url())
    const json = (c) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) })
    if (u.pathname === "/api/geofences" && q.method() === "GET") return json([{ id: "geofence-68", name: "Oficina Sinergy", groupName: "Ciudades",
      type: "circle", active: true, companyId: "company-001", center: { lat: -33.44, lng: -70.65 }, radius: 3000 }])
    if (u.pathname === "/api/geocode/lookup") {
      const c = JSON.parse(q.postData() || "{}")
      return json(Object.fromEntries((c.coordinates || []).map((x) => [`${Math.round(x.lat * 1e4)},${Math.round(x.lon * 1e4)}`, DIRECCION])))
    }
    if (u.pathname === "/api/history") return json(PUNTOS)
    if (u.pathname === "/api/viajes") return json({ desde: DIA, hasta: DIA, tramos: [], resumen: [], minDetencionS: 600, corteM: 300, velMarcha: 3 })
    return json(para(q.url(), q.postData()))
  })
  const p = await ctx.newPage()
  return { ctx, p, nombre }
}
const ir = async (p, ruta) => { const g = () => p.goto(`${BASE}/app/company-001/${ruta}`, { waitUntil: "networkidle" }); await g().catch(g); await p.waitForTimeout(2500) }

for (const ancho of ANCHOS) {
  for (const encendido of ancho[0] === "1440" ? [true, false] : [true]) {
    const { ctx, p, nombre } = await abrir(ancho, encendido)
    const caso = `${nombre} ${encendido ? "encendido" : "apagado"}`
    const falla = (t) => fallas.push(`${caso}: ${t}`)
    try {
      // ── la tabla de Flota ──
      await ir(p, "activos")
      const fila = p.locator('[data-prueba="tabla-flota"] tbody tr').filter({ hasText: "Camión 1" }).first()
      await fila.waitFor({ timeout: 15000 })
      await p.waitForTimeout(1500)
      const textoFila = await fila.innerText()
      const geoTabla = await fila.locator('[data-prueba="flota-geocerca"]').count()
      if (/Ciudades/.test(textoFila)) falla(`la tabla dice «Ciudades»: ${textoFila.replace(/\s+/g, " ")}`)
      if (encendido && (!geoTabla || !textoFila.includes("Oficina Sinergy") || !textoFila.includes(DIRECCION))) falla(`la tabla: ${textoFila.replace(/\s+/g, " ")}`)
      if (!encendido && (geoTabla || textoFila.includes("Oficina Sinergy") || !textoFila.includes(DIRECCION))) falla(`apagado, la tabla: ${textoFila.replace(/\s+/g, " ")}`)
      // ── el recorrido de Itinerarios ──
      await p.locator('[data-prueba="solapa-itinerarios"]').click(); await p.waitForTimeout(600)
      await p.getByRole("button", { name: "Fecha", exact: true }).click()
      const fechas = p.locator("input[data-campo-fecha]")
      await fechas.nth(0).fill(DIA); await fechas.nth(1).fill(DIA)
      await p.locator('[data-prueba="abrir-vehiculos"]').click()
      await p.locator('[data-prueba="vehiculo-ABCD11"]').click()
      await p.locator('[data-prueba="abrir-vehiculos"]').click()
      await p.getByRole("button", { name: /^Buscar/ }).first().click()
      await p.locator('[data-prueba="kpi-listos"]').waitFor({ timeout: 20000 })
      await p.waitForTimeout(2000)
      const geoItin = await p.locator('[data-prueba="itinerario-geocerca"]').filter({ visible: true }).count()
      const textoItin = await p.locator('[data-prueba="itinerario-geocerca"]').filter({ visible: true }).first().innerText().catch(() => "")
      if (encendido && (!geoItin || textoItin.trim() !== "Oficina Sinergy")) falla(`Itinerarios: ${geoItin} filas con geocerca («${textoItin}»)`)
      if (!encendido && geoItin) falla(`apagado, Itinerarios muestra la geocerca en ${geoItin} filas`)
      // ── «Lugar» de Ejecutar informe (columna visible desde xl) ──
      let geoInf = "-"
      if (ancho[1] >= 1280) {
        await ir(p, "informes")
        await p.getByRole("button", { name: "Ejecutar" }).filter({ visible: true }).first().click()
        await p.locator('[data-prueba="lugar-vehiculo"]').first().waitFor({ timeout: 15000 })
        await p.waitForTimeout(2000)
        const lugares = await p.locator('[data-prueba="lugar-vehiculo"]').filter({ visible: true }).allInnerTexts()
        const conGeo = await p.locator('[data-prueba="lugar-geocerca"]').filter({ visible: true }).count()
        geoInf = `${conGeo} con geocerca`
        if (encendido && !conGeo) falla(`Informes «Lugar»: ${lugares.join(" | ")}`)
        if (!encendido && conGeo) falla(`apagado, Informes «Lugar» muestra la geocerca`)
        if (lugares.some((t) => /Ciudades/.test(t))) falla("Informes «Lugar» dice «Ciudades»")
      }
      console.log(`  ${caso.padEnd(18)} tabla ${geoTabla ? "«Oficina Sinergy» + dirección" : "solo dirección"} · Itinerarios ${geoItin} filas con geocerca · Informes ${geoInf}`)
    } catch (e) {
      await p.screenshot({ path: `/salida/geocerca-falla-${nombre}-${encendido}.png` }).catch(() => {})
      falla(String(e.message).split("\n")[0])
    }
    await ctx.close()
  }
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK geocerca_direccion")

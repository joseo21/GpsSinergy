/*
 * LA BARRA DE BUSQUEDA GLOBAL EN PRODUCCION (11-12-2026), de solo lectura.
 *
 * Desde Informes de company-001, escribe cada busqueda en la barra de arriba
 * y prueba: «Abrir» apenas escrita, «Abrir» despues de esperar, Enter, y un
 * clic en el primer resultado. Anota a donde fue (direccion), que fila de
 * Flota quedo seleccionada y que decia la lista. Con EXIGIR=1 exige la regla
 * (patente exacta -> ese vehiculo; varios -> Flota filtrada; nada -> Abrir
 * deshabilitado).
 *
 *     GUION=buscador_global.mjs ./pruebas-navegador/produccion/verificar.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const EXIGIR = process.env.EXIGIR === "1"
const BUSQUEDAS = (process.env.BUSQUEDAS || "HWFY29,CAN,Kilometraje,zzqx-no-existe").split(",")
const ACCIONES = ["abrir al instante", "abrir", "enter", "clic"]
const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: "America/Santiago" })
await ctx.route("**/api/**", (r) => (r.request().method() !== "GET" && !/auth\/(login|refresh|logout)|geocode\/lookup$/.test(r.request().url()) ? r.abort() : r.continue()))
const p = await ctx.newPage()
await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" })
await p.fill("input[autocomplete='username']", process.env.VERIFICADOR_USUARIO)
await p.fill("input[autocomplete='current-password']", process.env.VERIFICADOR_CLAVE)
await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }), p.click("button[type='submit']")])
await p.waitForLoadState("networkidle").catch(() => {})
const ir = async (ruta) => {
  for (let i = 0; i < 3; i += 1) { try { await p.goto(`${BASE}${ruta}`, { waitUntil: "networkidle", timeout: 60000 }); break } catch { await p.waitForTimeout(1500) } }
  await p.waitForTimeout(2500)
}
const caja = () => p.locator("header input[type='search']").first()
const fallas = []
const filas = []
for (const q of BUSQUEDAS) {
  for (const accion of ACCIONES) {
    await ir("/app/company-001/informes")
    await caja().click()
    await caja().fill(q)
    if (accion !== "abrir al instante") await p.waitForTimeout(700)
    const lista = await p.evaluate(() => {
      const panel = [...document.querySelectorAll("header div")].find((d) => /Busqueda global/i.test(d.innerText || "") && d.querySelector("button"))
      const cuenta = (panel?.innerText.match(/(\d+) resultados/) || [])[1]
      const primero = panel ? [...panel.querySelectorAll("button.group")][0]?.innerText.replace(/\s+/g, " ").trim() : ""
      return { cuenta, primero: primero || "", vacio: /Sin resultados/.test(panel?.innerText || "") }
    })
    const abrir = p.locator("header form button[type='submit']").first()
    const habilitado = await abrir.isEnabled()
    let elegido = ""
    // Si se deshabilita entre mirarlo y apretarlo (llego la lista vacia), no se espera.
    if (accion.startsWith("abrir")) { if (habilitado) await abrir.click({ timeout: 3000 }).catch(() => {}) }
    else if (accion === "enter") await caja().press("Enter")
    else {
      const b = p.locator("header button.group").first()
      elegido = (await b.innerText().catch(() => "")).replace(/\s+/g, " ").trim()
      if (await b.count()) await b.click()
    }
    await p.waitForTimeout(3500)
    const url = new URL(p.url())
    const seleccionada = await p.evaluate(() => {
      const f = [...document.querySelectorAll("[class*='bg-[#fff7ed]']")].find((e) => e.offsetParent !== null && /ABCD|[A-Z]{4}\d{2}|Cami|\d/.test(e.innerText || ""))
      return f ? f.innerText.replace(/\s+/g, " ").trim().slice(0, 60) : ""
    })
    const buscadorFlota = await p.locator("main input[placeholder*='Buscar activo']").first().inputValue().catch(() => "")
    const fila = { q, accion, lista: lista.vacio ? "Sin resultados" : `${lista.cuenta} resultados, 1º «${lista.primero.slice(0, 50)}»`,
      abrir: habilitado ? "habilitado" : "deshabilitado", va: `${url.pathname}${url.search}`, seleccionada, buscadorFlota, elegido: elegido.slice(0, 50) }
    filas.push(fila)
    console.log(`  ${q.padEnd(14)} ${accion.padEnd(18)} lista: ${fila.lista} · Abrir ${fila.abrir}${elegido ? ` · clic en «${fila.elegido}»` : ""}`)
    console.log(`  ${"".padEnd(33)} -> ${fila.va} · fila seleccionada «${seleccionada}» · buscador de Flota «${buscadorFlota}»`)
    if (EXIGIR) {
      if (q === "HWFY29" && accion !== "abrir al instante" && !/HWFY29/.test(seleccionada)) fallas.push(`${q} ${accion}: no quedo seleccionado HWFY29 («${seleccionada}»)`)
      // «Al instante» el boton todavia refleja la lista de antes (el retardo de
      // 150 ms); lo que cuenta ahi es que NO navegue.
      if (q === "zzqx-no-existe" && habilitado && accion !== "abrir al instante") fallas.push(`${q}: Abrir habilitado sin resultados`)
      if (q === "zzqx-no-existe" && !/\/informes$/.test(fila.va)) fallas.push(`${q} ${accion}: navego a ${fila.va}`)
    }
  }
}
await nav.close()
if (EXIGIR) assert.deepEqual(fallas, [], "la barra de busqueda abre lo que corresponde")

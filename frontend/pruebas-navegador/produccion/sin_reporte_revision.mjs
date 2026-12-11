/*
 * REVISION DE «OFFLINE» Y «SIN REPORTE» EN PRODUCCION (11-12-2026), de solo
 * lectura: no escribe nada (el contexto aborta todo lo que no sea GET).
 *
 * Por empresa (company-001 y company-035) compara lo que la PANTALLA dice
 * contra lo que la API le CONTESTO a esa misma pantalla:
 *   Flota        el contador «Offline» contra `estado` de /api/live
 *   Sin reporte  la solapa, las filas, el Excel y el contador de la barra
 *                contra /api/offline; el filtro «1 dia o mas»; «Actualizar»
 *   Historial    cada desconexion: inicio, fin y duracion consistentes
 * Y deja Flota ABIERTA ~12 min para ver si un equipo que se calla pasa a
 * Offline sin recargar (MINUTOS_ESPERA=0 lo saltea).
 *
 *     GUION=sin_reporte_revision.mjs ./pruebas-navegador/produccion/verificar.sh
 */
import { firefox } from "playwright"
import { leerXlsx } from "./leerXlsx.mjs"

const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const ESPERA_MIN = Number(process.env.MINUTOS_ESPERA ?? 12)
const nav = await firefox.launch()
const linea = (t) => console.log(`  ${t}`)

const nuevo = async () => {
  const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: "America/Santiago", acceptDownloads: true })
  await ctx.route("**/api/**", (r) => (r.request().method() !== "GET" && !/auth\/(login|refresh|logout)|geocode\/lookup$/.test(r.request().url()) ? r.abort() : r.continue()))
  const p = await ctx.newPage()
  const resp = []
  p.on("response", async (r) => {
    if (!/\/api\/(live|offline|assets)(\?|$|\/historial)/.test(r.url())) return
    try { resp.push({ url: r.url(), t: Date.now(), cuerpo: await r.json() }) } catch { /* */ }
  })
  await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" })
  await p.fill("input[autocomplete='username']", process.env.VERIFICADOR_USUARIO)
  await p.fill("input[autocomplete='current-password']", process.env.VERIFICADOR_CLAVE)
  await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }), p.click("button[type='submit']")])
  await p.waitForLoadState("networkidle").catch(() => {})
  return { ctx, p, resp }
}
const ir = async (p, ruta) => {
  for (let i = 0; i < 3; i += 1) { try { await p.goto(`${BASE}${ruta}`, { waitUntil: "networkidle", timeout: 60000 }); break } catch { await p.waitForTimeout(1500) } }
  await p.waitForTimeout(4000)
}
const ultima = (resp, re) => [...resp].reverse().find((x) => re.test(x.url))
const contadorOffline = async (p) => Number((await p.locator('[data-prueba="contador-offline"]').first().innerText().catch(() => "")).match(/\d+/)?.[0] ?? NaN)

for (const empresa of ["company-001", "company-035"]) {
  linea(`══ ${empresa}`)
  const { ctx, p, resp } = await nuevo()
  // ── FLOTA ──
  await ir(p, `/app/${empresa}/activos`)
  const live = ultima(resp, /\/api\/live/)?.cuerpo || []
  const assets = ultima(resp, /\/api\/assets\?/)?.cuerpo
  const listaAssets = Array.isArray(assets) ? assets : assets?.activos || assets?.items || []
  const offLive = live.filter((x) => x.online === false).length
  const nuncaLive = live.filter((x) => !x.ts).length
  const offAssets = listaAssets.filter((a) => a.estado === "offline").length
  const contador = await contadorOffline(p)
  linea(`Flota · contador Offline ${contador} · /api/live: ${live.length} equipos, ${offLive} con online=false (${nuncaLive} nunca reportaron) · /api/assets: ${offAssets} offline`)
  // ── SIN REPORTE ──
  await ir(p, `/app/${empresa}/offline`)
  const off = ultima(resp, /\/api\/offline\?(?!.*resumen)|\/api\/offline$/)?.cuerpo
  const resumen = ultima(resp, /\/api\/offline\?.*resumen=1/)?.cuerpo
  const equipos = off?.equipos || []
  const umbral = off?.resumen?.umbralHoras ?? 6
  const lista = equipos.filter((e) => e.clase === "nunca-reporto" || (e.segundosMudo ?? 0) > umbral * 3600)
  const porClase = equipos.reduce((m, e) => ({ ...m, [e.clase]: (m[e.clase] || 0) + 1 }), {})
  linea(`/api/offline: ${equipos.length} equipos (>${off?.resumen?.normalMinutos} min) ${JSON.stringify(porClase)} · umbral ${umbral} h · requiereRevision ${off?.resumen?.requiereRevision}`)
  linea(`  esperado en la lista (nunca reporto o > ${umbral} h): ${lista.length} · de 30 min a ${umbral} h (no se listan): ${equipos.length - lista.length}`)
  const solapa = await p.getByRole("button", { name: /Equipos sin reportar/ }).first().innerText().catch(() => "")
  const nSolapa = Number(solapa.match(/(\d+)\s*$/)?.[1] ?? solapa.match(/\d+/)?.[0])
  const pie = await p.locator("text=/Mostrando \\d+ a \\d+ de \\d+/").first().innerText().catch(() => "")
  const barra = await p.locator('a[aria-label*="Sin reporte"]').first().getAttribute("aria-label").catch(() => "")
  linea(`Pantalla: solapa ${nSolapa} · pie «${pie}» · barra lateral «${barra}» (resumen API requiereRevision ${resumen?.requiereRevision ?? off?.resumen?.requiereRevision})`)
  // Las columnas, en orden.
  const columnas = await p.locator(".equipment-table-head, thead").first().innerText().catch(() => "")
  linea(`  columnas: ${columnas.replace(/\s+/g, " | ").slice(0, 200)}`)
  // Filtro «1 dia o mas».
  const silencio = p.locator("select").filter({ has: p.locator('option[value="15d"]') }).first()
  if (await silencio.isVisible().catch(() => false)) {
    await silencio.selectOption("1d")
    await p.waitForTimeout(800)
    const pie1 = await p.locator("text=/Mostrando \\d+ a \\d+ de \\d+/").first().innerText().catch(() => "")
    const esperado1 = lista.filter((e) => e.segundosMudo != null && e.segundosMudo >= 86400).length
    linea(`  filtro «1 dia o mas»: pantalla «${pie1}» · API ${esperado1}`)
    await silencio.selectOption("all")
    await p.waitForTimeout(500)
  } else linea("  filtro «Sin reportar desde hace»: plegado (no se probo a este ancho)")
  // Excel.
  const exportar = p.getByRole("button", { name: /Exportar a Excel/ }).first()
  if (await exportar.isEnabled().catch(() => false)) {
    const [descarga] = await Promise.all([p.waitForEvent("download", { timeout: 60000 }).catch(() => null), exportar.click()])
    if (descarga) {
      const buf = await (await descarga.createReadStream()).toArray().then((c) => Buffer.concat(c))
      const { hojas } = leerXlsx(buf)
      for (const [nombre, filas] of Object.entries(hojas)) {
        const llenas = filas.filter((f) => f.some((c) => String(c).trim()))
        const puntoDecimal = llenas.flat().filter((c) => /^\d+\.\d+(\s|$)|\d+\.\d+ V\b|\d+\.\d+ km\b/.test(String(c))).slice(0, 3)
        linea(`  Excel hoja «${nombre}»: ${llenas.length} filas con datos · ejemplos con punto decimal: ${JSON.stringify(puntoDecimal)}`)
        linea(`    primeras filas: ${JSON.stringify(llenas.slice(0, 5).map((f) => f.slice(0, 6)))}`.slice(0, 600))
      }
    } else linea("  Excel: no se descargo")
  } else linea("  Excel: boton deshabilitado (sin filas)")
  // Actualizar.
  const antes = resp.filter((x) => /\/api\/offline\?(?!.*resumen)/.test(x.url)).length
  await p.waitForTimeout(16000)
  await p.getByRole("button", { name: /Actualizar/ }).first().click().catch(() => {})
  await p.waitForTimeout(4000)
  const despues = resp.filter((x) => /\/api\/offline\?(?!.*resumen)/.test(x.url)).length
  linea(`  «Actualizar»: pedidos a /api/offline antes ${antes}, despues ${despues}`)
  // ── HISTORIAL ──
  await p.getByRole("button", { name: /Historial de desconexiones/ }).first().click()
  await p.waitForTimeout(3000)
  const hist = ultima(resp, /\/api\/offline\/historial/)
  const eps = hist?.cuerpo?.episodios || []
  const malos = eps.filter((e) => Math.abs((Date.parse(e.fin) - Date.parse(e.inicio)) / 1000 - Number(e.duracionS)) > 1)
  const enCurso = eps.filter((e) => !e.fin).length
  const solapaH = await p.getByRole("button", { name: /Historial de desconexiones/ }).first().innerText().catch(() => "")
  const equiposH = new Set(eps.map((e) => e.imei)).size
  linea(`Historial: ${hist?.url.replace(/.*historial/, "historial")} · ${eps.length} desconexiones de ${equiposH} equipos · duracion inconsistente ${malos.length} · sin fin ${enCurso} · solapa «${solapaH.replace(/\s+/g, " ")}»`)
  if (eps[0]) linea(`  ejemplo: ${JSON.stringify(eps[0]).slice(0, 220)}`)
  const pieH = await p.locator("text=/Mostrando \\d+ a \\d+ de \\d+/").first().innerText().catch(() => "")
  linea(`  pie: «${pieH}»`)
  // Nunca reporto en Flota.
  const nunca = equipos.filter((e) => e.clase === "nunca-reporto").map((e) => `${e.nombre} (alta hace ${e.diasDesdeAlta} d)`)
  if (nunca.length) linea(`Nunca reportaron: ${nunca.join(", ")}`)
  await ctx.close()
}

// ── ¿UN EQUIPO QUE SE CALLA PASA A OFFLINE SIN RECARGAR? ──
if (ESPERA_MIN > 0) {
  const { ctx, p } = await nuevo()
  await ir(p, "/app/company-001/activos")
  const c0 = await contadorOffline(p)
  linea(`══ Flota abierta: Offline ${c0} al abrir; espero ${ESPERA_MIN} min sin recargar`)
  await p.waitForTimeout(ESPERA_MIN * 60000)
  const cAbierta = await contadorOffline(p)
  const otra = await nuevo()
  await ir(otra.p, "/app/company-001/activos")
  const cNueva = await contadorOffline(otra.p)
  const live = ultima(otra.resp, /\/api\/live/)?.cuerpo || []
  linea(`  despues de ${ESPERA_MIN} min: la pagina abierta dice ${cAbierta} · una recien abierta dice ${cNueva} · /api/live ahora ${live.filter((x) => x.online === false).length}`)
  await otra.ctx.close()
  await ctx.close()
}
await nav.close()

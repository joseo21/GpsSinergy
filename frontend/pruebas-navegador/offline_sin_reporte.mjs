/*
 * «OFFLINE», «NUNCA REPORTÓ» Y «SIN REPORTE» (11-12-2026).
 *
 *   FLOTA        un equipo que SE CALLA pasa a Offline SIN RECARGAR. El
 *                socket esta conectado y en silencio --como en produccion
 *                con la flota quieta--, asi que lo unico que lo puede
 *                enterar es el refresco de /api/live (el mismo instante con
 *                `online: false`). Y el que NUNCA reporto tiene su propio
 *                estado y su propio contador, separado de Offline, que
 *                filtra la tabla.
 *   SIN REPORTE  la lista, la solapa, el contador de la barra y el Excel
 *                dicen lo MISMO que `sinReportar` de la API --aunque el
 *                navegador tenga guardado otro umbral--, y el CORTE DE
 *                ALIMENTACION (5 h, debajo del umbral) va PRIMERO, con su
 *                etiqueta, en la pantalla y en el Excel.
 *   AVANZADO     «Considerar sin reporte después de»: elegir 1 h y Guardar
 *                manda `{umbralHoras: 1}` a la API.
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
// El tercero NUNCA reporto: sin posicion, sin instante.
const NUNCA = { id: "3", imei: "865124072000003", nombre: "Camión 3", name: "Camión 3", patente: "ABCD13", plate: "ABCD13",
  companyId: "company-001", tenantId: 1, assetType: "truck", tipo: "truck", modelo: "teltonika-fmc130", activo: true,
  estado: "nunca", lat: null, lng: null, metadata: {}, tags: [], assetTagIds: [] }
const enVivo = (calladoElDos) => [
  ...[1, 2].map((i) => ({
    imei: `86512407200000${i}`, patente: `ABCD1${i}`, ts: TS, lat: -33.45 + i * 0.01, lon: -70.66 + i * 0.01,
    speed: 0, angle: 0, gps_valid: true, ignition: false, movement: false,
    online: !(calladoElDos && i === 2),
  })),
  { imei: NUNCA.imei, patente: NUNCA.patente, ts: null, lat: null, lon: null, speed: null, online: false },
]
const equiposDeLaApi = SIN_REPORTE("/api/offline").equipos
const esperadosSinReportar = equiposDeLaApi.filter((e) => e.sinReportar).length
const cortes = equiposDeLaApi.filter((e) => e.sinReportar && e.clase === "corte-alimentacion").map((e) => e.nombre)

const armar = async (ctx, estado) => {
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const url = r.request().url()
    const u = new URL(url)
    if (u.pathname === "/api/live") {
      estado.pedidosLive += 1
      return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(enVivo(estado.callado)) })
    }
    if (u.pathname === "/api/sin-reporte/umbral" && r.request().method() === "PUT") {
      estado.umbralesGuardados.push(JSON.parse(r.request().postData() || "{}"))
      return r.fulfill({ status: 200, contentType: "application/json", body: r.request().postData() })
    }
    let cuerpo = /^\/api\/offline/.test(u.pathname) ? SIN_REPORTE(url) : para(url, r.request().postData())
    if (/^\/api\/(assets|activos|devices)$/.test(u.pathname) && Array.isArray(cuerpo)) cuerpo = [...cuerpo, NUNCA]
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(cuerpo) })
  })
  // El socket conectado y CALLADO: no manda paquetes, no se cae, no reconecta.
  await ctx.routeWebSocket(/\/ws\/live/, () => {})
}
const contexto = async (w, h, dpr, estado) => {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, timezoneId: "America/Santiago", acceptDownloads: true })
  await armar(ctx, estado)
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  return { ctx, p, errores }
}

for (const [ancho, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${ancho}: ${t}`)
  // ── FLOTA ──
  {
    const estado = { callado: false, pedidosLive: 0, umbralesGuardados: [] }
    const { ctx, p, errores } = await contexto(w, h, dpr, estado)
    await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" }).catch(() => {})
    await p.waitForTimeout(2500)
    const contador = async (filtro) => Number((await p.locator(`[data-prueba="contador-${filtro}"]`).first().textContent()).match(/\d+/)?.[0])
    const antes = await contador("offline")
    const nunca = await contador("nunca")
    const enLinea = await contador("online")
    estado.callado = true // el equipo 2 se callo: la API ya lo cuenta offline
    let despues = antes
    for (let i = 0; i < 80 && despues === antes; i += 1) { await p.waitForTimeout(1000); despues = await contador("offline") }
    console.log(`  ${ancho.padEnd(8)} Flota: en linea ${enLinea}, Nunca ${nunca}, Offline ${antes} -> ${despues} sin recargar (${estado.pedidosLive} pedidos de /api/live)`)
    if (antes !== 0) falla(`Flota arranco con ${antes} Offline y los dos que reportaron estaban en linea`)
    if (despues !== 1) falla(`el equipo que se callo no paso a Offline sin recargar (${despues})`)
    if (nunca !== 1) falla(`el contador «Nunca» dice ${nunca} y hay uno que nunca reporto`)
    if (enLinea !== 2) falla(`«en linea» dice ${enLinea}: el que nunca reporto no esta en linea`)
    // El contador filtra la tabla: queda solo el que nunca reporto.
    await p.locator('[data-prueba="contador-nunca"]').first().click()
    await p.waitForTimeout(800)
    const tabla = await p.locator("main").first().innerText()
    if (!/Nunca reportó/i.test(tabla) || /ABCD11|ABCD12/.test(tabla.replace(/ABCD13/g, ""))) falla("el filtro «Nunca» no deja solo al que nunca reporto")
    if (errores.length) falla(errores.join(" | "))
    await ctx.close()
  }
  // ── SIN REPORTE ──
  {
    const { ctx, p } = await contexto(w, h, dpr, { callado: false, pedidosLive: 0, umbralesGuardados: [] })
    // Un umbral VIEJO guardado en el navegador (1 h): ya no manda.
    await ctx.addInitScript(() => { try { localStorage.setItem("sinergy-unreported-threshold-hours", "1") } catch { /* */ } })
    await p.goto(`${BASE}/app/company-001/offline`, { waitUntil: "networkidle" }).catch(() => {})
    await p.waitForTimeout(2500)
    const solapa = await p.getByRole("button", { name: /Equipos sin reportar/ }).first().innerText()
    const nSolapa = Number(solapa.match(/(\d+)\s*$/)?.[1])
    const nPie = Number((await p.locator("text=/Mostrando \\d+ a \\d+ de \\d+/").first().innerText()).match(/de (\d+)/)?.[1])
    const barra = await p.locator('a[aria-label^="Sin reporte"]').first().getAttribute("aria-label").catch(() => null)
    const nBarra = barra ? Number(barra.match(/\((\d+)\)/)?.[1] ?? 0) : null
    const primera = p.locator(".equipment-table-body article").first()
    const primeraTexto = await primera.innerText()
    const conEtiqueta = await p.locator('[data-prueba="corte-alimentacion"]').count()
    let excel = null
    const [descarga] = await Promise.all([p.waitForEvent("download", { timeout: 60000 }).catch(() => null),
      p.getByRole("button", { name: /Exportar a Excel/ }).first().click()])
    if (descarga) {
      const hoja = leerXlsx(Buffer.concat(await (await descarga.createReadStream()).toArray())).hojas["Equipos sin reporte"] || []
      const filas = hoja.filter((f) => f.some((c) => String(c).trim()))
      excel = { n: filas.length - 1, primeraEstado: filas[1]?.[3], primeraEquipo: filas[1]?.[0] }
    }
    console.log(`  ${ancho.padEnd(8)} Sin reporte: API ${esperadosSinReportar} · solapa ${nSolapa} · pie ${nPie} · barra ${nBarra ?? "(no visible)"} · Excel ${excel?.n} · primera «${primeraTexto.split("\n")[0]}» · etiquetas de corte ${conEtiqueta} · Excel 1ª: ${excel?.primeraEstado}`)
    if (nSolapa !== esperadosSinReportar) falla(`la solapa dice ${nSolapa} y la API ${esperadosSinReportar}`)
    if (nPie !== esperadosSinReportar) falla(`la lista tiene ${nPie} y la API ${esperadosSinReportar}`)
    if (excel?.n !== esperadosSinReportar) falla(`el Excel trae ${excel?.n} y la API ${esperadosSinReportar}`)
    if (nBarra !== null && nBarra !== esperadosSinReportar) falla(`la barra dice ${nBarra} y la API ${esperadosSinReportar}`)
    if (nBarra === null && w >= 1024) falla("el contador de la barra no se ve")
    if (!cortes.some((n) => primeraTexto.includes(n)) || !/Corte de alimentación/.test(primeraTexto)) falla(`el corte de alimentacion no va primero con su etiqueta («${primeraTexto.slice(0, 80)}»)`)
    if (conEtiqueta !== cortes.length) falla(`etiquetas «Corte de alimentación»: ${conEtiqueta}, cortes de la API: ${cortes.length}`)
    if (excel?.primeraEstado !== "Corte de alimentación") falla(`en el Excel la primera fila dice «${excel?.primeraEstado}»`)
    await ctx.close()
  }
  // ── AVANZADO: el umbral de la empresa ──
  {
    const estado = { callado: false, pedidosLive: 0, umbralesGuardados: [] }
    const { ctx, p, errores } = await contexto(w, h, dpr, estado)
    await p.goto(`${BASE}/app/company-001/configuracion/avanzado`, { waitUntil: "networkidle" }).catch(() => {})
    await p.locator('[data-prueba="umbral-sin-reporte"]').waitFor({ timeout: 15000 })
    await p.locator('[data-prueba="umbral-sin-reporte-campo"]').selectOption("1")
    await p.locator('[data-prueba="umbral-sin-reporte-guardar"]').click()
    await p.waitForTimeout(800)
    const tarjeta = await p.locator('[data-prueba="umbral-sin-reporte"]').innerText()
    const caja = await p.locator('[data-prueba="umbral-sin-reporte"]').boundingBox()
    console.log(`  ${ancho.padEnd(8)} Avanzado: guardado ${JSON.stringify(estado.umbralesGuardados)} · «${(tarjeta.match(/Guardado: de[^\n]*/) || [""])[0]}» · ancho ${Math.round(caja?.width)}`)
    if (JSON.stringify(estado.umbralesGuardados) !== JSON.stringify([{ umbralHoras: 1 }])) falla(`el umbral no se mando bien: ${JSON.stringify(estado.umbralesGuardados)}`)
    if (!/de 6 h a 1 h/.test(tarjeta)) falla("la tarjeta no dice el antes y el despues")
    if (caja && caja.x + caja.width > w + 1) falla(`la tarjeta se sale de la pantalla (${Math.round(caja.x + caja.width)} > ${w})`)
    if (errores.length) falla(errores.join(" | "))
    await ctx.close()
  }
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log("OK offline_sin_reporte")

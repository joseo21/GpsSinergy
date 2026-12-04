/*
 * CADA INFORME TRAE SOLO LOS 3 VEHICULOS ELEGIDOS, con el cuadro «Ejecutar
 * informe» EN DOS PASOS (diseño elegido por el usuario, 04-12-2026), en la
 * vista previa /app/<empresa>/informes-previa.
 *
 * Para los 17 informes de la biblioteca y su «Programar», a 1.920, 1.440,
 * 1.024, zoom 125/150 %, telefono parado y acostado, se eligen 3 de 5
 * vehiculos CON CLIC DE VERDAD --en la tabla del computador, y en «Elegir
 * vehículos» del celular-- y se exige:
 *
 *   el PIE        «3 de 5 seleccionados · Camión 1, …» (computador), o la
 *                 tarjeta «3 vehículos elegidos» (celular)
 *   el BOTON      «Generar · 3 vehículos»
 *   el PEDIDO     `equipos` con EXACTAMENTE esos 3 ids, desnudos
 *   el PASO 2     la vista previa a todo el ancho, que dice «3 vehículos»
 *   el PDF        no nombra a ningun vehiculo que no se eligio, y su
 *   y el EXCEL    encabezado dice «3 vehículos»
 *   VOLVER A      vuelve al paso 1 con los 3 todavia elegidos
 *   CONFIGURAR
 *   PROGRAMAR     la misma tabla (o la misma lista del celular), el pie, y
 *                 lo que se GUARDA lleva esos 3 vehiculos
 *
 * La API simulada FILTRA por `equipos` como la de verdad (y cuenta
 * `vehiculosDelInforme`).
 *
 *     SPEC=informes_vehiculos.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 *     SOLO="Kilometraje diario" ANCHOS=1440,telefono SPEC=...   (para acotar)
 */
import { strict as assert } from "node:assert"
import { readFileSync } from "node:fs"
import { firefox } from "playwright"

import { ANTES_DE_GENERAR, INFORMES, PERIODO, para } from "./datos.mjs"
import { leerXlsx } from "./leerXlsx.mjs"

const BASE = process.env.BASE_URL
// Cinco vehiculos: se eligen los tres primeros.
const CINCO = [1, 2, 3, 4, 5].map((i) => ({
  id: String(i), imei: `86512407200000${i}`, nombre: `Camión ${i}`, name: `Camión ${i}`,
  patente: `ABCD1${i}`, plate: `ABCD1${i}`, companyId: "company-001", tenantId: 1,
  assetType: "truck", tipo: "truck", modelo: "teltonika-fmc130", activo: true, estado: "detenido",
  lat: -33.45 + i * 0.01, lng: -70.66 + i * 0.01, metadata: {}, tags: [], assetTagIds: [],
}))
// Las listas de la programacion y los que miden temperatura: los mismos cinco.
const LISTA = CINCO.map((c) => ({ deviceId: Number(c.id), vehiculo: c.nombre }))

// Lo que la API hace con `equipos`: deja solo esos y los cuenta.
const quitados = new Set()
const filtrar = (o, ids) => {
  if (Array.isArray(o)) {
    return o.filter((x) => {
      const id = x && typeof x === "object" ? (x.device_id ?? x.deviceId) : undefined
      if (id === undefined || id === null || ids.has(String(id))) return true
      if (x.vehiculo) quitados.add(String(x.vehiculo))
      return false
    }).map((x) => filtrar(x, ids))
  }
  if (o && typeof o === "object") {
    return Object.fromEntries(Object.entries(o).map(([k, v]) =>
      [k, /^\d+$/.test(k) && v && typeof v === "object" && !ids.has(k) && !Array.isArray(o) && k.length < 6 ? undefined : filtrar(v, ids)]))
  }
  return o
}

const ANCHOS = [["1920", 1920, 1080, 1], ["1440", 1440, 900, 1], ["1024", 1024, 768, 1],
  ["zoom125", 1229, 691, 1.25], ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3], ["acostado", 844, 390, 3]]
  .filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const MOVILES = new Set(["telefono", "acostado"])
const NOMBRES = INFORMES.filter((n) => !process.env.SOLO || process.env.SOLO.split(",").includes(n))
const nav = await firefox.launch()
const fallas = []
for (const [ancho, w, h, dpr] of ANCHOS) {
  const movil = MOVILES.has(ancho)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, acceptDownloads: true })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  const pedidos = []
  const guardadas = []
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const url = new URL(r.request().url())
    if (r.request().method() === "POST" && url.pathname === "/api/report-schedules") {
      const cuerpo = JSON.parse(r.request().postData() || "{}")
      guardadas.push(cuerpo)
      return r.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ id: "90", ...cuerpo }) })
    }
    let cuerpo = /^\/api\/(devices|activos|assets)$/.test(url.pathname) ? CINCO : para(r.request().url())
    if (/\/api\/informes\/(viajes|eventos-reglas|visitas-geocercas)\/opciones/.test(url.pathname)) cuerpo = { ...cuerpo, vehiculos: LISTA }
    if (/\/api\/informes\/temperatura\/equipos/.test(url.pathname)) cuerpo = { equipos: LISTA.map((v) => ({ ...v, sondas: 1 })) }
    const equipos = url.searchParams.get("equipos")
    if (/^\/api\/(informes|viajes)/.test(url.pathname) && !/opciones|estimacion|\/equipos$/.test(url.pathname)) {
      pedidos.push({ ruta: url.pathname, equipos })
      if (equipos && cuerpo && typeof cuerpo === "object") {
        const ids = new Set(equipos.split(","))
        cuerpo = { ...filtrar(cuerpo, ids), vehiculosDelInforme: ids.size }
      } else if (cuerpo && typeof cuerpo === "object" && !Array.isArray(cuerpo)) {
        cuerpo = { ...cuerpo, vehiculosDelInforme: CINCO.length }
      }
    }
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(cuerpo) })
  })
  const irALaBiblioteca = async () => {
    for (let i = 1; ; i += 1) {
      try { await p.goto(`${BASE}/app/company-001/informes-previa`, { waitUntil: "networkidle" }); return } catch (e) {
        if (i === 3 || !/NS_BINDING_ABORTED/.test(String(e))) throw e
        await p.waitForTimeout(1500)
      }
    }
  }
  const abrir = async (nombre, boton) => {
    await irALaBiblioteca()
    await p.locator("article, div").filter({ has: p.getByText(nombre, { exact: true }) })
      .filter({ has: p.getByRole("button", { name: boton }) }).last()
      .getByRole("button", { name: boton }).click()
  }
  // Elegir los 3 primeros con clic real: en la tabla, o en «Elegir vehículos».
  const elegirTres = async () => {
    if (movil) await p.locator('[data-prueba="tarjeta-vehiculos"]').click()
    const casillas = p.locator('[data-prueba="casilla-vehiculo"]')
    await casillas.first().waitFor({ timeout: 20000 })
    for (let i = 0; i < 3; i += 1) await casillas.nth(i).check()
    if (!movil) return ""
    const listo = await p.locator('[data-prueba="listo-vehiculos"]').innerText()
    await p.locator('[data-prueba="listo-vehiculos"]').click()
    return listo
  }
  const seleccionDice = async () => (await p.locator(movil ? '[data-prueba="tarjeta-vehiculos"]' : '[data-prueba="pie-seleccion"]')
    .innerText()).replace(/\s+/g, " ")
  const ELEGIDOS = ["Camión 1", "Camión 2", "Camión 3"]
  const ESPERADA = movil ? /3 vehículos elegidos/ : /3 de 5 seleccionados · Camión 1, Camión 2, Camión 3/

  for (const nombre of NOMBRES) {
    const falla = (t) => fallas.push(`${ancho} · ${nombre}: ${t}`)
    // ── EJECUTAR ───────────────────────────────────────────────────────
    await abrir(nombre, "Ejecutar")
    await p.locator('[data-prueba="dialogo-ejecutar"]').waitFor({ timeout: 20000 })
    await p.locator('[data-prueba="desde"]').fill(PERIODO.desde)
    await p.locator('[data-prueba="hasta"]').fill(PERIODO.hasta)
    const listo = await elegirTres()
    if (movil && !/Listo · 3 vehículos/.test(listo)) falla(`«Elegir vehículos» dice «${listo}»`)
    const dice = await seleccionDice()
    if (!ESPERADA.test(dice)) falla(`la seleccion dice «${dice}»`)
    if (movil && ANTES_DE_GENERAR[nombre]) await p.locator('[data-prueba="mas-filtros"]').click()
    await ANTES_DE_GENERAR[nombre]?.(p)
    const generar = p.locator('[data-prueba="generar"]')
    const textoGenerar = (await generar.innerText()).replace(/\s+/g, " ").trim()
    if (textoGenerar !== "Generar · 3 vehículos") falla(`el boton dice «${textoGenerar}»`)
    pedidos.length = 0
    quitados.clear()
    await generar.click()
    await p.locator('[data-prueba="paso-vista-previa"]').waitFor({ timeout: 20000 })
    const exportarPdf = p.getByRole("button", { name: "Exportar PDF" })
    try {
      await p.waitForFunction(() => {
        const b = [...document.querySelectorAll("button")].find((x) => x.innerText.trim() === "Exportar PDF")
        return b && !b.disabled
      }, null, { timeout: 90000 })
    } catch {
      falla("no termino de generar")
      continue
    }
    void exportarPdf
    await p.waitForTimeout(800)
    const resumen = await p.locator('[data-prueba="resumen-vista-previa"]').innerText()
    if (!/3 vehículos/.test(resumen)) falla(`el paso 2 dice «${resumen}»`)
    const pedido = pedidos.at(-1)
    const ids = (pedido?.equipos || "").split(",").filter(Boolean).sort()
    if (JSON.stringify(ids) !== JSON.stringify(["1", "2", "3"]))
      falla(`el pedido ${pedido?.ruta} lleva equipos=${pedido?.equipos ?? "(nada)"}`)
    const ajenos = [...new Set([...quitados, "Camión 4", "Camión 5"])].filter((n) => !ELEGIDOS.includes(n))
    const src = await p.$eval('iframe[title="Vista previa del PDF"]', (f) => f.getAttribute("src")).catch(() => "")
    const pdf = src ? Buffer.from(await p.evaluate(async (u) => [...new Uint8Array(await (await fetch(u.split("#")[0])).arrayBuffer())], src)).toString("latin1") : ""
    if (!pdf) falla("sin PDF en la vista previa")
    const nombradosPdf = ajenos.filter((n) => pdf.includes(n) || pdf.includes(n.replace("ó", "\\363")))
    if (nombradosPdf.length) falla(`el PDF nombra a ${nombradosPdf}`)
    if (!(pdf.match(/(\d+) veh(?:\\355|í|i)culos?/g) || []).some((m) => m.startsWith("3 veh")))
      falla("el encabezado del PDF no dice «3 vehículos»")
    const exportarExcel = p.getByRole("button", { name: "Exportar Excel" })
    if (await exportarExcel.count()) {
      const espera = p.waitForEvent("download", { timeout: 60000 })
      await exportarExcel.click()
      const d = await espera
      const texto = Object.values(leerXlsx(readFileSync(await d.path())).hojas).flat(2).join("\n")
      const nombradosXls = ajenos.filter((n) => texto.includes(n))
      if (nombradosXls.length) falla(`el Excel nombra a ${nombradosXls}`)
      if (!/\b3 vehículos/.test(texto)) falla("el encabezado del Excel no dice «3 vehículos»")
    } else falla("sin «Exportar Excel»")
    // Volver a configurar conserva lo elegido.
    await p.locator('[data-prueba="volver-a-configurar"]').click()
    await p.waitForTimeout(400)
    const despues = await seleccionDice()
    if (!ESPERADA.test(despues)) falla(`«Volver a configurar» dejo «${despues}»`)

    // ── PROGRAMAR ──────────────────────────────────────────────────────
    await abrir(nombre, "Programar")
    await p.locator('[data-prueba="dialogo-programar"]').waitFor({ timeout: 20000 })
    await elegirTres()
    const enProgramar = await seleccionDice()
    if (!ESPERADA.test(enProgramar)) falla(`Programar: la seleccion dice «${enProgramar}»`)
    // Eventos de reglas pide al menos una regla para poder guardar.
    if (/Eventos de reglas/.test(nombre)) {
      if (movil) await p.locator('[data-prueba="mas-filtros"]').click()
      await p.locator('[data-prueba="programacion-reglas"] input[type="checkbox"]').first().check()
    }
    guardadas.length = 0
    await p.locator('[data-prueba="guardar-programacion"]').click()
    await p.waitForTimeout(800)
    const vehiculos = (guardadas.at(-1)?.parametros?.vehiculos || []).map(String).sort()
    if (JSON.stringify(vehiculos) !== JSON.stringify(["1", "2", "3"]))
      falla(`Programar guardo vehiculos=${JSON.stringify(guardadas.at(-1)?.parametros?.vehiculos)}`)
    console.log(`  ${ancho.padEnd(9)} ${nombre}: equipos=${pedido?.equipos ?? "-"} · programado ${vehiculos.join(",")}`)
  }
  if (errores.length) fallas.push(`${ancho}: ${errores.join(" | ")}`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log(`OK informes_vehiculos (${NOMBRES.length} informes x ${ANCHOS.length} anchos, con Programar)`)

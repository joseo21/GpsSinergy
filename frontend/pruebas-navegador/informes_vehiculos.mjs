/*
 * CADA INFORME TRAE SOLO LOS 3 VEHICULOS ELEGIDOS (01-12-2026).
 *
 * Para los 17 informes de la biblioteca, a 1.440, 1.024, zoom 125/150 % y
 * telefono: se eligen 3 de 5 vehiculos y se exige que
 *
 *   el PEDIDO     lleve `equipos` con EXACTAMENTE esos 3 ids, desnudos
 *   el PDF        no nombre a ningun vehiculo que no se eligio
 *   el EXCEL      tampoco
 *   el ENCABEZADO diga «3 vehículos» en el PDF y en el Excel
 *
 * La API simulada FILTRA por `equipos` como la de verdad (y cuenta
 * `vehiculosDelInforme`): sin la eleccion en el pedido, devolveria a
 * todos y la prueba lo veria en los archivos. Hasta esa fecha kilometraje,
 * excesos, horas de motor, consumo y temperatura no mandaban `equipos`.
 *
 *     SPEC=informes_vehiculos.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 *     SOLO="Kilometraje diario" ANCHOS=1440 SPEC=...   (para acotar)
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

// Lo que la API hace con `equipos`: deja solo esos y los cuenta. Se
// recorre todo: una fila con `device_id`/`deviceId` de otro se va, y su
// nombre queda anotado para buscarlo en los archivos.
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

const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]].filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const LISTA = INFORMES.filter((n) => !process.env.SOLO || process.env.SOLO.split(",").includes(n))
const nav = await firefox.launch()
const fallas = []
for (const [ancho, w, h, dpr] of ANCHOS) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, acceptDownloads: true })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  const pedidos = []
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const url = new URL(r.request().url())
    let cuerpo = /^\/api\/(devices|activos|assets)$/.test(url.pathname) ? CINCO : para(r.request().url())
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
      try { await p.goto(`${BASE}/app/company-001/informes`, { waitUntil: "networkidle" }); return } catch (e) {
        if (i === 3 || !/NS_BINDING_ABORTED/.test(String(e))) throw e
        await p.waitForTimeout(1500)
      }
    }
  }
  for (const nombre of LISTA) {
    const falla = (t) => fallas.push(`${ancho} · ${nombre}: ${t}`)
    await irALaBiblioteca()
    const tarjeta = p.locator("article, div").filter({ has: p.getByText(nombre, { exact: true }) })
      .filter({ has: p.getByRole("button", { name: "Ejecutar" }) }).last()
    await tarjeta.getByRole("button", { name: "Ejecutar" }).click()
    await p.getByText("EJECUTAR INFORME").waitFor({ timeout: 20000 })
    await p.locator('input[type="date"]').first().fill(PERIODO.desde)
    await p.locator('input[type="date"]').nth(1).fill(PERIODO.hasta)
    await p.getByRole("button", { name: "Limpiar" }).click()
    const casillas = p.locator('aside input[name="activo-del-informe"]')
    const cuantas = await casillas.count()
    // El registro de temperatura ofrece solo los que miden: se eligen los
    // que haya, hasta tres.
    const aElegir = Math.min(3, cuantas)
    // CON CLIC DE VERDAD en los cinco anchos (04-12-2026): hasta esa fecha
    // la barra lateral tapaba las casillas a 1.024 y con zoom, y en el
    // telefono la lista quedaba sin alto.
    for (let i = 0; i < aElegir; i += 1) await casillas.nth(i).check()
    if (ancho === "telefono") {
      // Al menos 5 vehiculos a la vista en la lista, y Cancelar y Generar
      // dentro de la pantalla sin buscarlos.
      const medida = await p.evaluate(() => {
        const lista = document.querySelector('[data-prueba="lista-de-vehiculos"]')
        const fila = lista?.querySelector("label")
        const acciones = document.querySelector('[data-prueba="acciones-ejecutar"]')?.getBoundingClientRect()
        return { alto: lista?.clientHeight || 0, fila: fila ? fila.getBoundingClientRect().height + 4 : 1,
          acciones: Boolean(acciones && acciones.height > 0 && acciones.top >= 0 && acciones.bottom <= innerHeight + 1) }
      })
      if (medida.alto < 5 * medida.fila - 4) falla(`la lista mide ${medida.alto} px: no entran 5 vehiculos (${medida.fila} px cada uno)`)
      if (!medida.acciones) falla("Cancelar y Generar no estan a la vista")
      for (const nombreBoton of ["Cancelar", "Generar"]) {
        const b = p.locator('[data-prueba="acciones-ejecutar"]').getByRole("button", { name: nombreBoton, exact: true })
        if (!(await b.isVisible())) falla(`no se ve «${nombreBoton}»`)
      }
    }
    const elegidos = (await p.locator("aside label span.block.truncate.text-\\[11px\\]").allInnerTexts()).slice(0, aElegir)
    await ANTES_DE_GENERAR[nombre]?.(p)
    pedidos.length = 0
    quitados.clear()
    await p.getByRole("button", { name: /^GENERAR$/i }).click()
    try {
      await p.getByRole("button", { name: /^exportar/i }).first().waitFor({ timeout: 90000 })
    } catch {
      falla("no termino de generar")
      continue
    }
    await p.waitForTimeout(1000)
    const pedido = pedidos.at(-1)
    const ids = (pedido?.equipos || "").split(",").filter(Boolean).sort()
    const esperados = CINCO.filter((c) => elegidos.includes(c.nombre)).map((c) => c.id).sort()
    if (aElegir === 3 && JSON.stringify(ids) !== JSON.stringify(esperados))
      falla(`el pedido ${pedido?.ruta} lleva equipos=${pedido?.equipos ?? "(nada)"} y se eligieron ${esperados}`)
    const ajenos = [...quitados].filter((n) => !elegidos.includes(n))
    const deAca = CINCO.map((c) => c.nombre).filter((n) => !elegidos.includes(n))

    const src = await p.$eval('iframe[title="Vista previa del PDF"]', (f) => f.getAttribute("src")).catch(() => "")
    const pdf = src ? Buffer.from(await p.evaluate(async (u) => [...new Uint8Array(await (await fetch(u.split("#")[0])).arrayBuffer())], src)).toString("latin1") : ""
    const pdfLatin = (t) => Buffer.from(t, "utf8").toString("latin1")
    const enPdf = (t) => pdf.includes(t) || pdf.includes(Buffer.from(t, "latin1").toString("latin1")) || pdf.includes(t.normalize("NFD").replace(/[̀-ͯ]/g, ""))
    if (!pdf) falla("sin PDF en la vista previa")
    const nombradosPdf = [...ajenos, ...deAca].filter((n) => enPdf(n) || pdf.includes(n.replace("ó", "\\363")))
    if (nombradosPdf.length) falla(`el PDF nombra a ${nombradosPdf}`)
    const encabezado = `${aElegir} veh`
    if (!/(\d+) veh(?:\\355|í|i)culos?/.test(pdf) || !(pdf.match(/(\d+) veh(?:\\355|í|i)culos?/g) || []).some((m) => m.startsWith(encabezado)))
      falla(`el encabezado del PDF no dice «${aElegir} vehículos» (dice ${(pdf.match(/(\d+) veh(?:\\355|í|i)culos?/g) || []).slice(0, 3)})`)
    void pdfLatin

    const verExcel = p.getByRole("button", { name: /^Excel$/ })
    if (await verExcel.count()) {
      await verExcel.first().click()
      await p.waitForTimeout(600)
      const espera = p.waitForEvent("download", { timeout: 60000 })
      await p.getByRole("button", { name: /^exportar excel$/i }).click()
      const d = await espera
      const texto = Object.values(leerXlsx(readFileSync(await d.path())).hojas).flat(2).join("\n")
      const nombradosXls = [...ajenos, ...deAca].filter((n) => texto.includes(n))
      if (nombradosXls.length) falla(`el Excel nombra a ${nombradosXls}`)
      if (!new RegExp(`\\b${aElegir} vehículos?`).test(texto)) falla(`el encabezado del Excel no dice «${aElegir} vehículos»`)
    } else falla("sin vista Excel")
    console.log(`  ${ancho.padEnd(9)} ${nombre}: elegidos ${elegidos.join(", ")} · equipos=${pedido?.equipos ?? "-"}`)
  }
  if (errores.length) fallas.push(`${ancho}: ${errores.join(" | ")}`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log(`OK informes_vehiculos (${LISTA.length} informes x ${ANCHOS.length} anchos)`)

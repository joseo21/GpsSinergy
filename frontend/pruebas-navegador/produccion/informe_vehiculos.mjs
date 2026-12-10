/*
 * UN INFORME CON 3 VEHICULOS ELEGIDOS TRAE 3 (01-12-2026), de solo lectura
 * (ejecutar un informe es leer; el verificador aborta todo lo que no sea GET).
 *
 * Elige exactamente 3 vehiculos en el informe y cuenta cuantos trae:
 *   la API     los vehiculos distintos de la respuesta del informe
 *   el PDF     cuantos vehiculos de la empresa nombra el archivo
 *   el Excel   lo mismo en el libro
 *
 *     GUION=informe_vehiculos.mjs ./pruebas-navegador/produccion/verificar.sh
 *     INFORMES="Kilometraje diario,Viajes y detenciones" GUION=... (varios)
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"
import { leerXlsx } from "./leerXlsx.mjs"

const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const INFORMES = (process.env.INFORMES || "Kilometraje diario").split(",").map((s) => s.trim()).filter(Boolean)
const EXIGIR = process.env.EXIGIR !== "0"
const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
await ctx.route("**/api/**", (r) => (r.request().method() !== "GET" && !/auth\/(login|refresh|logout)|geocode\/lookup$/.test(r.request().url()) ? r.abort() : r.continue()))
const p = await ctx.newPage()
const respuestas = []
p.on("response", async (r) => {
  if (!/\/api\/(informes|combustible)\//.test(r.url()) || r.request().method() !== "GET") return
  if (/opciones|estimacion|equipos\?/.test(r.url())) return
  try { respuestas.push({ url: r.url(), cuerpo: await r.json() }) } catch { /* no json */ }
})
await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" })
await p.fill("input[autocomplete='username']", process.env.VERIFICADOR_USUARIO)
await p.fill("input[autocomplete='current-password']", process.env.VERIFICADOR_CLAVE)
await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }), p.click("button[type='submit']")])
await p.waitForLoadState("networkidle").catch(() => {})

// Los ids de dispositivo que aparecen en cualquier lugar de la respuesta.
const idsDe = (o, s = new Set()) => {
  if (Array.isArray(o)) o.forEach((x) => idsDe(x, s))
  else if (o && typeof o === "object") {
    for (const [k, v] of Object.entries(o)) {
      if ((k === "device_id" || k === "deviceId") && Number.isFinite(Number(v))) s.add(Number(v))
      else if (k !== "anterior" && k !== "sinTipo" && k !== "sin_tipo") idsDe(v, s)
    }
  }
  return s
}
const fallas = []
for (const nombre of INFORMES) {
  for (let i = 0; i < 3; i += 1) { try { await p.goto(`${BASE}/app/company-001/informes`, { waitUntil: "networkidle", timeout: 60000 }); break } catch { await p.waitForTimeout(1500) } }
  const tarjeta = p.locator("article, div").filter({ has: p.getByText(nombre, { exact: true }) }).filter({ has: p.getByRole("button", { name: "Ejecutar" }) }).last()
  await tarjeta.getByRole("button", { name: "Ejecutar" }).click()
  await p.getByText("EJECUTAR INFORME").waitFor({ timeout: 30000 })
  const casillas = p.locator('[data-prueba="casilla-vehiculo"]')
  await casillas.first().waitFor({ timeout: 30000 })
  const etiquetas = await p.locator('[data-prueba="fila-vehiculo"] td:nth-child(2) span:first-child').allInnerTexts()
  // Una clave corta y estable de cada vehiculo: lo anterior al primer « - ».
  const clave = (t) => String(t).split(" - ")[0].trim()
  const todas = [...new Set(etiquetas.map(clave))].filter((k) => k.length >= 4)
  const elegidas = []
  for (let i = 0; elegidas.length < 3 && i < 30; i += 1) {
    const k = clave(etiquetas[i])
    if (!todas.includes(k) || elegidas.includes(k)) continue
    await casillas.nth(i).check()
    elegidas.push(k)
  }
  respuestas.length = 0
  await p.locator('[data-prueba="generar"]').click()
  await p.waitForFunction(() => {
    // «Exportar PDF» se ve desde que empieza el paso 2, DESHABILITADO hasta
    // que el informe esta listo (Ejecutar informe en dos pasos, 10-12-2026).
    const b = [...document.querySelectorAll("button")].find((x) => /^exportar pdf$/i.test(x.innerText.trim()))
    return b && !b.disabled && b.offsetParent !== null
  }, null, { timeout: 180000 })
  await p.waitForTimeout(1500)
  const pedido = respuestas.at(-1)
  const deApi = pedido ? idsDe(pedido.cuerpo).size : -1
  const conEquipos = pedido ? (new URL(pedido.url).searchParams.get("equipos") || "(sin equipos)") : "(sin pedido)"

  const nombrados = (texto) => todas.filter((k) => texto.includes(k))
  // El PDF: los bytes del visor (jsPDF guarda el texto sin comprimir).
  const src = await p.$eval('iframe[title="Vista previa del PDF"]', (f) => f.getAttribute("src")).catch(() => "")
  const pdf = src ? await p.evaluate(async (u) => [...new Uint8Array(await (await fetch(u.split("#")[0])).arrayBuffer())], src) : []
  const enPdf = nombrados(Buffer.from(pdf).toString("latin1"))
  const encabezadoPdf = (Buffer.from(pdf).toString("latin1").match(/\d+ veh(?:\\351|í|i)culos?/) || [""])[0]
  // El Excel: la vista Excel y su boton.
  let enExcel = []
  let encabezadoExcel = ""
  const verExcel = p.getByRole("button", { name: /^Excel$/ })
  if (await verExcel.count()) {
    await verExcel.first().click()
    await p.waitForTimeout(800)
    const espera = p.waitForEvent("download", { timeout: 120000 })
    await p.getByRole("button", { name: /^exportar excel$/i }).click()
    const d = await espera
    const bytes = await (await import("node:fs")).promises.readFile(await d.path())
    const textoExcel = Object.values(leerXlsx(bytes).hojas).flat(2).join("\n")
    enExcel = nombrados(textoExcel)
    encabezadoExcel = (textoExcel.match(/\d+ vehículos?/) || [""])[0]
  }
  console.log(`  ${nombre}: elegidos ${elegidas.length} (${elegidas.join(", ")}) · pedido equipos=${conEquipos.slice(0, 60)} · API ${deApi} vehiculos · PDF nombra ${enPdf.length} · Excel nombra ${enExcel.length} · encabezado «${encabezadoPdf}» / «${encabezadoExcel}»`)
  const ajenos = [...enPdf, ...enExcel].filter((k) => !elegidas.includes(k))
  if (deApi > 3 || enPdf.length > 3 || enExcel.length > 3 || ajenos.length)
    fallas.push(`${nombre}: API ${deApi}, PDF ${enPdf.length}, Excel ${enExcel.length}, otros ${[...new Set(ajenos)].slice(0, 5)}`)
}
await nav.close()
if (EXIGIR) assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log(fallas.length ? `  FALLAS: ${fallas.length}` : "  OK: cada informe trae solo los vehiculos elegidos")

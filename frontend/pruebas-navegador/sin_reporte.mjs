/*
 * SIN REPORTE (paquete 7 del rediseño, 11-11-2026).
 *
 *   la empresa   la pantalla pide `companyId=company-001` y NO
 *                `company-company-001`, que es lo que mandaba hasta esta
 *                fecha (andaba solo porque la API pela todos los prefijos)
 *   el orden     primero el corte de alimentacion aunque lleve menos
 *                tiempo callado; despues lo que el servidor decide
 *   los filtros  estado con su cuenta, plazo en dias de 24 h, busqueda;
 *                las cuentas son sobre lo buscado; limpiar vuelve todo
 *   la pagina    14 equipos, 10 por pagina: hay pagina dos y el pie lo dice
 *   el IMEI      «Copiar» lo deja en el portapapeles
 *   el detalle   «Sin dato» donde no vino nada, nunca un cero; el que
 *                nunca reporto no ofrece mapa
 *   el Excel     exporta LOS FILTRADOS, no la lista entera
 *   el telefono  los filtros plegados y sin desborde horizontal
 *   el historial se pide al ABRIR la solapa, agrupa por equipo, despliega
 *                los silencios, busca, avisa el recorte y exporta uno por fila
 *   y nada escribe: la pantalla solo lee
 *
 *     SPEC=sin_reporte.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync, readFileSync } from "node:fs"
import { inflateRawSync } from "node:zlib"
import { firefox } from "playwright"

import { SIN_REPORTE, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/sin_reporte"
mkdirSync(SALIDA, { recursive: true })

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
await ctx.grantPermissions?.(["clipboard-read", "clipboard-write"]).catch(() => {})
const p = await ctx.newPage()
const errores = []
const escrituras = []
const pedidosOffline = []
const pedidosHistorial = []
p.on("pageerror", (e) => errores.push(String(e)))
p.on("console", (m) => {
  if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errores.push(`consola: ${m.text()}`)
})
await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
await ctx.route("**/api/**", (r) => {
  const q = r.request()
  const url = q.url()
  if (q.method() !== "GET" && !/auth\//.test(url)) escrituras.push(`${q.method()} ${new URL(url).pathname}`)
  if (/\/api\/offline/.test(url)) {
    // El resumen lo pide el contador del menu; la lista es de la pantalla.
    if (/\/historial/.test(url)) {
      const q = new URL(url).searchParams
      assert.equal(q.get("companyId"), "company-001", "el historial también va con la empresa sin prefijo doble")
      pedidosHistorial.push(q.get("dias"))
    } else if (!/resumen=1/.test(url)) pedidosOffline.push(new URL(url).searchParams.get("companyId"))
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(SIN_REPORTE(url)) })
  }
  return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(para(url, q.postData())) })
})

/*
 * La imagen del arnés no trae `exceljs`: un .xlsx es un zip, y la hoja
 * se saca por el directorio central, que es donde estan los tamaños de
 * verdad (el encabezado local puede venir en cero con descriptor).
 */
const leerDelZip = (buf, nombre) => {
  let fin = buf.length - 22
  while (fin >= 0 && buf.readUInt32LE(fin) !== 0x06054b50) fin -= 1
  let pos = buf.readUInt32LE(fin + 16)
  for (let i = 0; i < buf.readUInt16LE(fin + 10); i += 1) {
    const metodo = buf.readUInt16LE(pos + 10)
    const tam = buf.readUInt32LE(pos + 20)
    const largoNombre = buf.readUInt16LE(pos + 28)
    const extra = buf.readUInt16LE(pos + 30) + buf.readUInt16LE(pos + 32)
    const local = buf.readUInt32LE(pos + 42)
    if (buf.toString("utf8", pos + 46, pos + 46 + largoNombre) === nombre) {
      const datos = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)
      const crudo = buf.subarray(datos, datos + tam)
      return (metodo === 8 ? inflateRawSync(crudo) : crudo).toString("utf8")
    }
    pos += 46 + largoNombre + extra
  }
  throw new Error(`${nombre} no está en el zip`)
}

const total = () => p.innerText("[data-prueba='sin-reporte-total']")
const filas = () => p.locator("article[data-prueba^='sin-reporte-']")

await p.goto(`${BASE}/app/company-001/offline`, { waitUntil: "networkidle" })
await p.locator("[data-prueba='sin-reporte-total']").waitFor({ timeout: 15000 })
await p.waitForTimeout(600)

// ── la empresa ─────────────────────────────────────────────────────────
assert.ok(pedidosOffline.length, "pidió la lista")
assert.ok(pedidosOffline.every((c) => c === "company-001"), `companyId sin prefijo doble: ${[...new Set(pedidosOffline)]}`)
console.log("  la empresa viaja como company-001")

// ── orden, cuenta y pagina ─────────────────────────────────────────────
assert.equal(await total(), "14")
assert.equal(await filas().count(), 5, "5 por página, como el suyo")
assert.match(await p.innerText("[data-prueba='sin-reporte-mostrando']"), /Mostrando 1 a 5 de 14 equipos/)
await p.selectOption("[data-prueba='sin-reporte-por-pagina']", "10")
assert.equal(await filas().count(), 10, "10 por página")
assert.match(await filas().first().innerText(), /Camión 330/, "el corte de alimentación va primero aunque lleve 5 h")
assert.match(await p.innerText("[data-prueba='sin-reporte-mostrando']"), /Mostrando 1 a 10 de 14 equipos/)
await p.click("[data-prueba='sin-reporte-siguiente']")
assert.equal(await filas().count(), 4, "la página dos tiene los 4 que faltan")
// La pagina dos son los cuatro «sin conexion» (gravedad 1); los que nunca
// reportaron van al final de SU grupo, como los ordena el servidor.
assert.deepEqual((await filas().allInnerTexts()).map((t) => /Sin conexión/.test(t)), [true, true, true, true],
  "la página dos son los cuatro sin conexión")
await p.screenshot({ path: `${SALIDA}/pagina-dos.png` })
console.log("  orden por prioridad y dos páginas")

// ── filtros ────────────────────────────────────────────────────────────
// El estado es una lista desplegable, como en el diseño (13-11-2026).
await p.selectOption("[data-prueba='sin-reporte-estado']", "corte-alimentacion")
assert.equal(await total(), "1", "el estado filtra")
await p.selectOption("[data-prueba='sin-reporte-estado']", "")
assert.equal(await total(), "14", "«Todos los estados» lo apaga")

await p.selectOption("[data-prueba='sin-reporte-plazo']", "7")
// 30 d, 16 d, 8 d: 72 h justas no, el que nunca reportó tampoco
assert.equal(await total(), "3", "7 días o más")
await p.selectOption("[data-prueba='sin-reporte-plazo']", "3")
assert.equal(await total(), "4", "3 días o más incluye 3 d 5 h")
await p.selectOption("[data-prueba='sin-reporte-plazo']", "")

await p.fill("[data-prueba='sin-reporte-buscar']", "camión")
assert.equal(await total(), "3")
const cuentaRevision = await p.textContent("[data-prueba='sin-reporte-estado-requiere-revision']")
assert.match(cuentaRevision, /\b0\b/, `las cuentas son sobre lo buscado: ${cuentaRevision}`)
await p.click("[data-prueba='sin-reporte-limpiar']")
assert.equal(await total(), "14", "limpiar vuelve a todo")
console.log("  estado, plazo y búsqueda; las cuentas siguen a la búsqueda")

// ── orden por columna ─────────────────────────────────────────────────
await p.click("[data-prueba='sin-reporte-orden-silencio']")
assert.match(await filas().first().innerText(), /Furgón reparto 053/, "más callado primero")
await p.click("[data-prueba='sin-reporte-orden-silencio']")
assert.match(await filas().first().innerText(), /Camioneta 8/, "y al revés")
assert.doesNotMatch(await filas().first().innerText(), /Nunca/, "el que nunca reportó no sube al darlo vuelta")

// ── copiar IMEI ────────────────────────────────────────────────────────
await p.click("[data-prueba='sin-reporte-copiar-212']")
assert.match(await p.innerText("[data-prueba='sin-reporte-copiar-212']"), /Copiado/)
const copiado = await p.evaluate(() => navigator.clipboard?.readText?.().catch(() => null) ?? null)
if (copiado !== null) assert.equal(copiado, "868123456000012", "el IMEI en el portapapeles")
console.log(`  copiar IMEI${copiado === null ? " (el portapapeles no se pudo leer; se miró el rótulo)" : ""}`)

// ── el detalle ─────────────────────────────────────────────────────────
await p.click("[data-prueba='sin-reporte-orden-equipo']")
await p.click("article[data-prueba='sin-reporte-213']")
const detalle = await p.innerText("[data-prueba='sin-reporte-detalle']")
assert.match(detalle, /Nunca reportó/)
assert.match(detalle, /Sin posición: no hay dónde mostrarlo/)
assert.equal(await p.locator("[data-prueba='sin-reporte-detalle-mapa']").count(), 0)
await p.click("[data-prueba='sin-reporte-detalle-cerrar']")
await p.fill("[data-prueba='sin-reporte-buscar']", "HXHR49")
await p.click("article[data-prueba='sin-reporte-201']")
const corte = await p.innerText("[data-prueba='sin-reporte-detalle']")
assert.match(corte, /0,0 V/, "la alimentación en 0 V se muestra")
assert.match(corte, /la de siempre/i, "y la batería contra la habitual")
assert.doesNotMatch(corte, /\bnull\b|undefined|NaN/)
await p.screenshot({ path: `${SALIDA}/detalle.png` })
console.log("  el detalle dice lo que vino y nada más")

// ── el Excel: los filtrados ────────────────────────────────────────────
await p.click("[data-prueba='sin-reporte-detalle-cerrar']")
await p.fill("[data-prueba='sin-reporte-buscar']", "")
await p.selectOption("[data-prueba='sin-reporte-estado']", "sin-conexion")
const [descarga] = await Promise.all([p.waitForEvent("download"), p.click("[data-prueba='sin-reporte-exportar']")])
const ruta = `${SALIDA}/${descarga.suggestedFilename()}`
await descarga.saveAs(ruta)
const hoja = leerDelZip(readFileSync(ruta), "xl/worksheets/sheet1.xml")
const filasExcel = (hoja.match(/<row /g) || []).length
assert.equal(filasExcel - 1, 4, `el Excel lleva los 4 filtrados, no los 14 (${filasExcel - 1})`)
console.log("  el Excel exporta lo filtrado")

// ── telefono ───────────────────────────────────────────────────────────
await p.setViewportSize({ width: 390, height: 844 })
await p.click("[data-prueba='sin-reporte-limpiar']").catch(() => {})
await p.reload({ waitUntil: "networkidle" })
await p.locator("[data-prueba='sin-reporte-total']").waitFor()
assert.equal(await p.locator("[data-prueba='sin-reporte-buscar']").isVisible(), false, "los filtros arrancan plegados")
await p.click("[data-prueba='sin-reporte-mostrar-filtros']")
assert.equal(await p.locator("[data-prueba='sin-reporte-buscar']").isVisible(), true)
const desborde = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
assert.ok(desborde <= 0, `sin desborde horizontal: ${desborde}px`)
await p.click("[data-prueba='sin-reporte-mostrar-filtros']")
await p.click("article[data-prueba='sin-reporte-202']")
assert.equal(await p.locator("[data-prueba='sin-reporte-detalle']").isVisible(), true, "el detalle se abre encima")
await p.keyboard.press("Escape")
assert.equal(await p.locator("[data-prueba='sin-reporte-detalle']").count(), 0, "y Esc lo cierra")
await p.screenshot({ path: `${SALIDA}/telefono.png`, fullPage: true })
console.log("  teléfono: filtros plegados, sin desborde, detalle encima")

// ── el historial de desconexiones ─────────────────────────────────────
await p.setViewportSize({ width: 1440, height: 900 })
await p.reload({ waitUntil: "networkidle" })
await p.locator("[data-prueba='sin-reporte-total']").waitFor()
const pidioHistorial = () => pedidosHistorial.length
assert.equal(pidioHistorial(), 0, "el historial no se pide al entrar: se pide al abrir la solapa")
await p.click("[data-prueba='solapa-historial']")
await p.locator("[data-prueba='historial-total']").waitFor()
assert.equal(await p.innerText("[data-prueba='historial-total']"), "4", "cuatro equipos con silencios")
assert.deepEqual(pedidosHistorial, ["30"], "30 días por defecto, con la empresa")
const primeras = await p.locator("article[data-prueba^='historial-']").allInnerTexts()
assert.match(primeras[0], /Bus 4/, "primero el que volvió más recientemente")
// «Actualmente sin reportar»: el que HOY está en la lista, y solo ese.
assert.match(await p.innerText("article[data-prueba='historial-211']"), /Actualmente sin reportar/)
assert.doesNotMatch(await p.innerText("article[data-prueba='historial-220']"), /Actualmente sin reportar/, "la grúa ya volvió")
// «Ver desconexiones» abre el detalle EN LUGAR de la tabla, como el suyo.
await p.click("article[data-prueba='historial-209'] [data-prueba='historial-ver']")
const desconexiones = p.locator("[data-prueba='historial-detalle']")
await desconexiones.waitFor()
assert.equal(await desconexiones.locator("tbody tr").count(), 3, "el camión 210 muestra sus tres desconexiones")
assert.match(await desconexiones.innerText(), /2 días/, "con su duración")
assert.match(await desconexiones.innerText(), /3 desconexiones terminadas/)
assert.match(await desconexiones.innerText(), /Integración pendiente/, "el dato GPS y las llamadas no tienen backend")
assert.equal(await p.locator("article[data-prueba^='historial-']").count(), 0, "la tabla no se ve detrás")
await p.screenshot({ path: `${SALIDA}/historial.png` })
await p.click("[data-prueba='historial-volver']")
await p.locator("article[data-prueba='historial-209']").waitFor()
// La duración, en «Más filtros»: más de un día deja la rampla (3 días) y
// UNA del camión 210, que dice «de 3 en total».
await p.click("[data-prueba='historial-mas-filtros'] summary")
assert.equal(await p.locator("[data-prueba='historial-mas-filtros'] select[disabled]").count(), 2, "motivo y revisión, deshabilitados")
await p.selectOption("[data-prueba='historial-duracion']", "1")
assert.equal(await p.innerText("[data-prueba='historial-total']"), "2", "más de un día")
assert.match(await p.innerText("article[data-prueba='historial-209'] [data-prueba='historial-cuenta']"), /1\s*de 3 en total/)
await p.selectOption("[data-prueba='historial-duracion']", "0")
assert.equal(await p.innerText("[data-prueba='historial-total']"), "4")
// Las fechas elegidas recortan sin volver a pedir menos de 90 días.
await p.selectOption("[data-prueba='historial-periodo']", "fechas")
await p.locator("[data-prueba='historial-desde']").waitFor()
await p.click("[data-prueba='sin-reporte-limpiar']")
assert.equal(await p.inputValue("[data-prueba='historial-periodo']"), "30", "Limpiar filtros vuelve a 30 días")
await p.fill("[data-prueba='sin-reporte-buscar']", "GRHY94")
assert.equal(await p.innerText("[data-prueba='historial-total']"), "1", "la búsqueda vale también acá")
await p.fill("[data-prueba='sin-reporte-buscar']", "")
await p.selectOption("[data-prueba='historial-periodo']", "90")
await p.locator("[data-prueba='historial-recorte']").waitFor()
assert.match(await p.innerText("[data-prueba='historial-recorte']"), /41 de 90 días/, "si el período no entró entero, lo dice")
const [dh] = await Promise.all([p.waitForEvent("download"), p.click("[data-prueba='sin-reporte-exportar']")])
const rutaH = `${SALIDA}/${dh.suggestedFilename()}`
await dh.saveAs(rutaH)
const filasH = (leerDelZip(readFileSync(rutaH), "xl/worksheets/sheet1.xml").match(/<row /g) || []).length
assert.equal(filasH - 1, 6, `el Excel del historial: un silencio por fila (${filasH - 1})`)
assert.match(dh.suggestedFilename(), /historial-sin-reporte/)
await p.click("[data-prueba='solapa-ahora']")
assert.equal(await p.locator("[data-prueba='sin-reporte-estado']").isVisible(), true, "volver a la lista de ahora")
console.log("  historial: se pide al abrir, agrupa, abre el detalle, filtra, busca, avisa el recorte y exporta")

assert.deepEqual(escrituras, [], "la pantalla no escribe nada")
assert.deepEqual(errores, [], `errores de página: ${errores.join(" | ")}`)
await nav.close()
console.log("\n  OK: Sin reporte filtra, ordena, pagina, copia, detalla y exporta lo filtrado")

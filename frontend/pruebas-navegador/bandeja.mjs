/*
 * LA BANDEJA CON LOS ARCHIVOS DE SEBASTIÁN (vista previa el 18-11-2026; LA
 * bandeja desde el 19-11-2026, y `/alertas-previa` redirige).
 *
 * Su vista, su lista, su detalle, sus filtros y su formulario de atención
 * sobre NUESTROS grupos del servidor. Contra una API simulada que agrupa como
 * la de verdad (vehículo + regla + día), pagina, filtra por `buscar` y
 * `fechaDesde`/`fechaHasta`, y GUARDA lo que se atiende. Lo que se mide:
 *
 *   la tira         los cinco números del resumen del servidor
 *   las páginas     su paginador pide cada página al servidor
 *   buscar y fecha  viajan a la API como `buscar` y `fechaDesde`/`fechaHasta`
 *                   (dias de Chile, «Hasta» entero; los atajos los llenan)
 *   el detalle      nuestras frases, la dirección del caché, el historial
 *   atender una     la consecuencia la dice el servidor; manda el id
 *   la selección    las PENDIENTES de los grupos marcados, con confirmación
 *   todas           «todas las del filtro» con el MISMO filtro que la lista
 *   lo que no hay   ni «Reabrir», ni Empresa, ni casillas donde no se atiende
 *   un vehículo     `?equipo=` (la marca del mapa), desnudo a la API
 *   por página      10/20/50/100, 20 por defecto, recordado en el navegador
 *   anchos          1.920 a 1.024 y el zoom: la lista se desplaza en su
 *                   panel, encabezado fijo, 5 grupos a la vista a 1.440
 *
 *     SPEC=bandeja.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"
// El periodo de la Bandeja es UN control desde el 29-12-2026 (alerts-0): se abre su panel.
const abrirFecha = async (pg) => { if (!(await pg.locator("[data-prueba='bandeja-fecha-panel']").isVisible())) await pg.locator("[data-prueba='bandeja-fecha-boton']").click() }


const BASE = process.env.BASE_URL
const RUTA = `${BASE}/app/company-001/alertas`
const SALIDA = "/salida/bandeja"
mkdirSync(SALIDA, { recursive: true })

// ── la API simulada ────────────────────────────────────────────────────
const ahora = Date.now()
const hace = (min) => new Date(ahora - min * 60000).toISOString()
const diaDeChile = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(new Date(iso))
const HOY = diaDeChile(hace(0))
const EQUIPOS = {
  7: { patente: "SSGY01", equipo: "Camioneta SsangYong" },
  8: { patente: "ABCD11", equipo: "Camión Norte" },
  9: { patente: "WXYZ99", equipo: "Furgón Sur" },
}
const REGLAS = { 1: ["Exceso 100", "exceso_velocidad"], 2: ["Ralentí largo", "ralenti"] }
let siguiente = 100
const alerta = (equipo, regla, minutos, extra = {}) => ({
  id: String(siguiente++), equipoId: equipo, ...EQUIPOS[equipo], reglaId: regla,
  reglaNombre: REGLAS[regla][0], tipo: REGLAS[regla][1], nivel: "advertencia", estado: "sin_atender",
  historica: false, inicio: hace(minutos), fin: hace(minutos - 3), duracionS: 180, deteccionS: 40,
  posicion: { lat: -33.4568 + equipo / 1000, lng: -70.6543 }, atenciones: [], correcciones: [],
  detalle: regla === 1 ? { vel_max: 112, limite_kmh: 100, exceso_max_kmh: 12, gravedad: "moderado" } : {},
  ...extra,
})
const ALERTAS = [
  alerta(7, 1, 30),
  alerta(8, 1, 40), alerta(8, 1, 45), alerta(8, 1, 50, { estado: "cerrada" }),
  alerta(9, 2, 60),
  alerta(9, 1, 3000),
  alerta(7, 2, 70, { estado: "en_curso", atenciones: [{ accion: "vista", nota: "Llamando", cuando: hace(20), autor: "Marta Rojas" }] }),
  alerta(8, 2, 9000, { historica: true }),
  ...[1, 2, 3, 4, 5, 6].map((i) => alerta(9, 1, 6000 + i * 1440)),
  // Treinta grupos ya atendidos, un dia cada uno: para que «Todas» tenga
  // mas de una pagina de 20 y la lista se tenga que desplazar.
  ...Array.from({ length: 30 }, (_, i) => alerta(8, 2, (20 + i) * 1440, { estado: "cerrada" })),
]
const pedidos = []
const atenciones = []

const pasa = (a, q) => {
  const estado = q.get("estado") || ""
  if (q.get("historicas") === "solo" ? !a.historica : a.historica) return false
  if (estado === "pendientes" && a.estado === "cerrada") return false
  if (["sin_atender", "en_curso", "cerrada"].includes(estado) && a.estado !== estado) return false
  const buscar = (q.get("buscar") || "").toLowerCase()
  if (buscar && ![a.reglaNombre, a.patente, a.equipo, "Sinergy Interno"].some((t) => t.toLowerCase().includes(buscar))) return false
  if (q.get("equipo") && String(a.equipoId) !== q.get("equipo")) return false
  const dia = diaDeChile(a.inicio)
  if (q.get("fechaDesde") && dia < q.get("fechaDesde")) return false
  if (q.get("fechaHasta") && dia > q.get("fechaHasta")) return false
  return true
}
const agrupar = (lista) => {
  const grupos = new Map()
  for (const a of lista) {
    const dia = diaDeChile(a.inicio)
    const clave = `${a.equipoId}|${a.reglaId}|${dia}`
    if (!grupos.has(clave)) grupos.set(clave, { clave, equipoId: a.equipoId, patente: a.patente, equipo: a.equipo,
      reglaId: a.reglaId, reglaNombre: a.reglaNombre, tipo: a.tipo, dia, cuantas: 0, pendientes: 0, nivel: "advertencia",
      primera: a.inicio, ultima: a.inicio, miembros: [] })
    const g = grupos.get(clave)
    g.cuantas += 1
    if (a.estado !== "cerrada") g.pendientes += 1
    g.miembros.push(a)
    if (a.inicio > g.ultima) g.ultima = a.inicio
  }
  return [...grupos.values()].sort((x, y) => (x.ultima < y.ultima ? 1 : -1))
    .map(({ miembros, ...g }) => ({ ...g, alerta: g.cuantas === 1 ? miembros[0] : null,
      velMaxKmh: g.tipo === "exceso_velocidad" ? 112 : null, limiteKmh: g.tipo === "exceso_velocidad" ? 100 : null,
      peorExcesoKmh: g.tipo === "exceso_velocidad" ? 12 : null, duracionTotalS: g.cuantas * 180 }))
}

// Cuantas reglas activas dice el resumen. Los anchos se miden con CERO: el
// aviso «Ninguna regla activa» a la vista es el peor caso (20-11-2026).
let reglasActivas = 2

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 900 } })
const p = await ctx.newPage()
const errores = []
p.on("pageerror", (e) => errores.push(String(e)))
p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errores.push(m.text()) })
await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
await ctx.route("**/api/**", (r) => {
  const q = r.request()
  const url = new URL(q.url())
  const ruta = url.pathname
  const json = (cuerpo, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(cuerpo) })
  if (ruta === "/api/alertas/resumen") {
    const reales = ALERTAS.filter((a) => !a.historica)
    return json({ sinAtender: reales.filter((a) => a.estado === "sin_atender").length,
      enCurso: reales.filter((a) => a.estado === "en_curso").length, hoy: 6, masViejaS: 15 * 86400, tarde: 3,
      corregidas: 0, criticas: 0, reglasActivas, vehiculos: 3, porEquipo: [] })
  }
  if (ruta === "/api/alertas/acciones") {
    return json([{ id: "vista", deja: "en_curso", dejaRotulo: "En curso" }, { id: "contacto", deja: "en_curso", dejaRotulo: "En curso" },
      { id: "real", deja: "cerrada", dejaRotulo: "Atendida" }, { id: "falsa", deja: "cerrada", dejaRotulo: "Atendida" }])
  }
  if (ruta === "/api/alertas/grupos") {
    pedidos.push(Object.fromEntries(url.searchParams))
    const grupos = agrupar(ALERTAS.filter((a) => pasa(a, url.searchParams)))
    const limite = Number(url.searchParams.get("limite") || 50)
    const pagina = Number(url.searchParams.get("pagina") || 0)
    return json({ grupos: grupos.slice(pagina * limite, (pagina + 1) * limite), grupos_total: grupos.length,
      alertas_total: grupos.reduce((n, g) => n + g.cuantas, 0), hayMas: (pagina + 1) * limite < grupos.length })
  }
  if (ruta === "/api/alertas/atender" && q.method() === "POST") {
    const d = JSON.parse(q.postData())
    atenciones.push(d)
    const objetivo = d.ids
      ? ALERTAS.filter((a) => d.ids.includes(Number(a.id)) && !a.historica && a.estado !== "cerrada")
      : ALERTAS.filter((a) => pasa(a, new URLSearchParams(Object.entries({ estado: d.estado, buscar: d.buscar || "", fechaDesde: d.fechaDesde || "", fechaHasta: d.fechaHasta || "" }))))
    const deja = { vista: "en_curso", contacto: "en_curso", real: "cerrada", falsa: "cerrada" }[d.accion]
    for (const a of objetivo) a.estado = deja
    return json({ atendidas: objetivo.length }, 201)
  }
  if (ruta === "/api/alertas" && q.method() === "GET") {
    const s = url.searchParams
    return json(ALERTAS.filter((a) => String(a.equipoId) === s.get("equipo") && String(a.reglaId) === s.get("regla")
      && diaDeChile(a.inicio) === s.get("dia")))
  }
  if (ruta === "/api/geocode/lookup") {
    const { coordinates } = JSON.parse(q.postData())
    return json(Object.fromEntries(coordinates.map((c) => [`${Math.round(c.lat * 10000)},${Math.round(c.lon * 10000)}`,
      "Av. Libertador Bernardo O'Higgins, Santiago"])))
  }
  return json(para(q.url(), q.postData()))
})

const ir = () => p.goto(RUTA, { waitUntil: "networkidle" })
// La direccion de la vista previa lleva a la bandeja, con su query.
{
  const previa = () => p.goto(`${BASE}/app/company-001/alertas-previa?equipo=9`, { waitUntil: "networkidle" })
  await previa().catch(previa)
  const u = new URL(p.url())
  assert.equal(u.pathname + u.search, "/app/company-001/alertas?equipo=9", `alertas-previa redirige: ${u.pathname}${u.search}`)
}
await ir().catch(ir)
const cuenta = p.locator("[data-prueba='cuenta-bandeja']")
await cuenta.waitFor({ timeout: 15000 })
await p.waitForTimeout(600)
const filas = p.locator("[data-prueba^='fila-']")
const ultimo = () => pedidos[pedidos.length - 1]

// Lo que el servidor diria, calculado de los mismos datos: sin numeros a mano.
const sinIniciar = agrupar(ALERTAS.filter((a) => pasa(a, new URLSearchParams("estado=sin_atender"))))
const totalSinIniciar = sinIniciar.reduce((n, g) => n + g.cuantas, 0)

// ── la tira y la lista ────────────────────────────────────────────────
assert.equal((await p.innerText("[data-prueba='tira-sin-iniciar']")).trim(), String(totalSinIniciar),
  "la tira dice lo del servidor")
assert.match(await p.innerText("main"), /15 dias/, "la más antigua, en días")
assert.equal(ultimo().estado, "sin_atender", "«Sin iniciar» pide las sin atender")
assert.ok((await cuenta.innerText()).startsWith(`${sinIniciar.length} grupos · ${totalSinIniciar} alertas`),
  `los totales del servidor: ${await cuenta.innerText()}`)
// 10, 20, 50 o 100 por pagina, con 20 por defecto y sin «Automatico»
// (19-11-2026: con su tope de 4 eran 221 paginas de 2).
const porPagina = p.locator("select[aria-label='Grupos por pagina']")
assert.deepEqual(await porPagina.locator("option").allTextContents().then((t) => t.map((x) => x.trim())),
  ["10", "20", "50", "100"], "las opciones son 10, 20, 50 y 100")
assert.equal(await porPagina.inputValue(), "20", "20 por defecto")
assert.equal(ultimo().limite, "20", "y es lo que se le pide al servidor")
assert.equal(await filas.count(), Math.min(20, sinIniciar.length), "la pagina trae hasta veinte")
assert.equal(await p.getByText("Reabrir").count(), 0, "sin «Reabrir»: la API no lo tiene")
// «Hoy» eran dos cosas (19-11-2026): la tira cuenta las EMITIDAS en 24 h y
// el filtro las que OCURRIERON hoy. Cada rotulo dice la suya.
assert.match(await p.innerText("main"), /Últimas 24 h/i, "la tira dice que cuenta las últimas 24 h")
assert.doesNotMatch(await p.innerText(".inbox-metrics"), /^Hoy$/m, "y no «Hoy» a secas")
const fechas = await p.locator("[data-prueba='bandeja-fecha'] option").allTextContents()
assert.deepEqual(fechas, ["Todas", "Hoy", "Ayer", "Últimos 7 días", "Este mes"], `los atajos de fecha (16-12-2026): ${fechas}`)
assert.equal(await p.locator("select").filter({ hasText: "Todas" }).filter({ hasNotText: "Este mes" }).count(), 0,
  "sin selector de Empresa")
await p.screenshot({ path: `${SALIDA}/1440-lista.png` })
console.log("  la tira y la lista: del servidor, paginada en el servidor")

// ── las páginas ───────────────────────────────────────────────────────
await porPagina.selectOption("10")
await p.waitForTimeout(500)
assert.equal(ultimo().limite, "10", "elegir 10 por página lo pide")
assert.equal(await filas.count(), Math.min(10, sinIniciar.length), "y entran hasta diez")
// Se recuerda EN ESTE NAVEGADOR: al volver a entrar sigue en 10. (El
// reintento es por NS_BINDING_ABORTED de Firefox, como en las demas.)
await ir().catch(ir)
await cuenta.waitFor({ timeout: 15000 })
await p.waitForTimeout(600)
assert.equal(await porPagina.inputValue(), "10", "la elección se recuerda al volver a entrar")
assert.equal(ultimo().limite, "10", "y se pide con ella")
await porPagina.selectOption("20")
await p.waitForTimeout(500)
console.log("  las páginas: 10, 20, 50 y 100, con 20 por defecto, y se recuerda")

// ── buscar y fecha ────────────────────────────────────────────────────
await p.locator("[data-prueba='bandeja-buscar']").fill("abcd")
await p.waitForTimeout(800)
assert.equal(ultimo().buscar, "abcd", "buscar viaja a la API")
assert.match(await cuenta.innerText(), /^1 grupo · 2 alertas/, "y la lista es lo que la API filtró")
await abrirFecha(p); await p.locator("[data-prueba='bandeja-fecha']").selectOption("hoy")
assert.equal((await p.locator("[data-prueba='bandeja-fecha-resumen']").innerText()).trim(), "Hoy", "el control de fecha resume el periodo elegido")
await p.waitForTimeout(600)
assert.equal(ultimo().fechaDesde, HOY, "«Hoy» viaja como Desde")
assert.equal(ultimo().fechaHasta, HOY, "y Hasta, el mismo día")
await abrirFecha(p); assert.equal(await p.locator("[data-prueba='bandeja-desde']").inputValue(), `${HOY.slice(8, 10)}-${HOY.slice(5, 7)}-${HOY.slice(0, 4)}`, "y llena el campo Desde, en dd-mm-aaaa")
assert.equal(ultimo().buscar, "abcd", "junto con la búsqueda")
await p.getByRole("button", { name: "Limpiar" }).click()
await p.waitForTimeout(800)
assert.ok(!ultimo().buscar && !ultimo().fechaDesde && !ultimo().fechaHasta, "Limpiar saca los dos")
console.log("  buscar y fecha: viajan a la API")

// ── el detalle de una alerta suelta ───────────────────────────────────
await abrirFecha(p); await p.locator("[data-prueba='bandeja-fecha']").selectOption("hoy")
await p.waitForTimeout(600)
const suelta = p.locator(`[data-prueba='fila-7|1|${HOY}']`)
await suelta.locator("button").first().click()
await p.waitForTimeout(400)
const panel = p.locator("aside").filter({ hasText: "Fecha y hora" })
const detalle = await panel.innerText()
assert.match(detalle, /112 km\/h · límite 100 · \+12 km\/h · moderado/, "el motivo con nuestras frases")
assert.match(detalle, /Libertador Bernardo O'Higgins/, "la ubicación del caché de direcciones")
assert.match(detalle, /3 min/, "la duración")
assert.match(detalle, /Sinergy Interno/, "la empresa")
await p.screenshot({ path: `${SALIDA}/1440-detalle.png` })

// ── atender una ───────────────────────────────────────────────────────
await p.locator("[data-prueba='atender']").click()
const form = p.locator("form.attention-form")
await form.waitFor()
assert.match(await form.innerText(), /Era real\s*Quedan Atendida/, "la consecuencia la dice el servidor")
assert.ok(await p.locator("[data-prueba='registrar']").isDisabled(), "sin elegir no se registra")
await p.locator("[data-prueba='accion-real']").click()
await p.locator("[data-prueba='registrar']").click()
await p.waitForTimeout(800)
assert.deepEqual(atenciones[0].ids, [100], "una alerta: manda su id")
assert.equal(atenciones[0].accion, "real")
assert.equal(ALERTAS[0].estado, "cerrada", "y quedó atendida")
console.log("  atender una: con la consecuencia del servidor, manda su id")

// ── la selección: las pendientes de los grupos marcados, con confirmación
await p.getByRole("button", { name: "Limpiar" }).click()
await p.waitForTimeout(800)
const grupoDeVarias = p.locator(`[data-prueba='fila-8|1|${HOY}']`)
await grupoDeVarias.locator("input[type=checkbox]").check()
await p.locator(`[data-prueba='fila-9|2|${HOY}']`).locator("input[type=checkbox]").check()
await p.locator("[data-prueba='atender-seleccion']").click()
await form.waitFor()
assert.match(await form.innerText(), /Atender 3 alertas/, "cuenta las pendientes: 2 del grupo + 1")
await p.locator("[data-prueba='accion-falsa']").click()
await p.locator("[data-prueba='registrar']").click()
assert.match(await p.innerText("[data-prueba='confirmar-texto']"), /3 alertas → Falsa alarma, y quedan atendida/,
  "varias piden confirmar con la cuenta, la acción y lo que les deja")
assert.equal(atenciones.length, 1, "el primer clic no escribe")
await p.locator("[data-prueba='registrar']").click()
await p.waitForTimeout(800)
assert.deepEqual([...atenciones[1].ids].sort(), [101, 102, 104], "manda solo las pendientes (la cerrada no)")
console.log("  la selección: las pendientes de los grupos, con confirmación")

// ── todas las del filtro, con el mismo filtro ─────────────────────────
await p.locator("[data-prueba='bandeja-buscar']").fill("wxyz")
await p.waitForTimeout(800)
const filtroDeLaLista = ultimo()
await p.locator("[data-prueba='atender-todas']").click()
await form.waitFor()
await p.locator("[data-prueba='accion-vista']").click()
await p.locator("[data-prueba='registrar']").click()
await p.locator("[data-prueba='registrar']").click()
await p.waitForTimeout(800)
const todas = atenciones[2]
assert.equal(todas.todasDelFiltro, true)
assert.equal(todas.buscar, filtroDeLaLista.buscar, "con la MISMA búsqueda que la lista")
assert.equal(todas.estado, filtroDeLaLista.estado, "y el mismo estado")
assert.equal(todas.fechaDesde, filtroDeLaLista.fechaDesde)
assert.equal(todas.fechaHasta, filtroDeLaLista.fechaHasta)
console.log("  todas las del filtro: el mismo filtro que la lista")

// ── donde no se atiende no hay con qué ────────────────────────────────
await p.getByRole("button", { name: "Limpiar" }).click()
for (const pestana of ["attended", "historical"]) {
  await p.locator(`[data-prueba='pestana-${pestana}']`).click()
  await p.waitForTimeout(700)
  assert.equal(await p.locator("main input[type=checkbox]").count(), 0, `${pestana}: sin casillas`)
  assert.equal(await p.locator("[data-prueba='atender-seleccion'], [data-prueba='atender-todas']").count(), 0,
    `${pestana}: sin botones de atender`)
}
assert.equal(ultimo().historicas, "solo", "Históricas pide solo las históricas")
await p.locator("[data-prueba='pestana-in-progress']").click()
await p.waitForTimeout(700)
assert.equal(ultimo().estado, "en_curso")
await p.locator("[data-prueba^='fila-']").first().locator("button").first().click()
await p.waitForTimeout(400)
assert.match(await p.innerText("[data-prueba='historial-atencion']"), /Historial de atencion/, "el historial de la API")
assert.deepEqual(errores, [], `sin errores: ${errores.join(" | ")}`)
console.log("  donde no se atiende: sin casillas ni botones; el historial de la API")

// ── UN SOLO VEHICULO: como llega la marca del contador del mapa ─────
await p.goto(`${RUTA}?equipo=asset-9`, { waitUntil: "networkidle" }).catch(() => p.goto(`${RUTA}?equipo=asset-9`, { waitUntil: "networkidle" }))
await cuenta.waitFor({ timeout: 15000 })
await p.waitForTimeout(600)
assert.equal(ultimo().equipo, "9", "el vehículo viaja DESNUDO aunque la dirección traiga «asset-9»")
// Sus pendientes ya se atendieron arriba: se mira «Todas». (Sin ninguna
// alerta en la lista, el chip dice «Un solo vehículo» sin patente, como la
// bandeja anterior.)
await p.locator("[data-prueba='pestana-all']").click()
await p.waitForFunction(() => /Furgón Sur/.test(document.querySelector("[data-prueba='filtro-equipo']")?.innerText || ""),
  null, { timeout: 8000 }).catch(() => {})
// El vehiculo se nombra como en Flota (`equipo`), no por la patente (20-11-2026).
assert.match(await p.innerText("[data-prueba='filtro-equipo']"), /Un solo vehículo: Furgón Sur/, "el chip dice qué vehículo")
const patentes = await filas.evaluateAll((fs) => fs.map((f) => f.innerText))
assert.ok(patentes.length > 0 && patentes.every((t) => t.includes("WXYZ99")), "y la lista trae solo sus alertas")
await p.locator("[data-prueba='filtro-equipo'] button").click()
await p.waitForTimeout(700)
assert.equal(await p.locator("[data-prueba='filtro-equipo']").count(), 0, "la × lo saca")
assert.equal(ultimo().equipo, undefined, "y vuelve a pedir toda la flota")
console.log("  un solo vehículo: desnudo a la API, con su chip y su ×")

// ── anchos ────────────────────────────────────────────────────────────
await p.locator("[data-prueba='pestana-all']").click()  // las sin iniciar ya se atendieron arriba
await p.waitForTimeout(800)
const gruposDeTodas = agrupar(ALERTAS.filter((a) => !a.historica))
assert.ok(gruposDeTodas.length > 20, `«Todas» tiene más de una página (${gruposDeTodas.length})`)
assert.equal(await filas.count(), 20, "veinte en la primera página")
await p.getByRole("button", { name: "Pagina siguiente" }).click()
await p.waitForTimeout(600)
assert.equal(ultimo().pagina, "1", "la página 2 es la `pagina=1` del servidor")
assert.equal(await filas.count(), Math.min(20, gruposDeTodas.length - 20))
await p.getByRole("button", { name: "Pagina anterior" }).click()
await p.waitForTimeout(600)
// Con una alerta elegida, el detalle tiene que quedar a la vista mientras
// la lista se desplaza.
reglasActivas = 0
await p.reload({ waitUntil: "networkidle" })
await p.waitForTimeout(1500)
await p.locator("[data-prueba='pestana-all']").click()
await p.waitForTimeout(1200)
await filas.first().locator("button").first().click()
await p.waitForTimeout(400)
for (const [nombre, w, h] of [["1920", 1920, 1080], ["1440", 1440, 900], ["1366", 1366, 768], ["1280", 1280, 800],
                              ["1024", 1024, 768], ["1366-zoom125", 1093, 614], ["1366-zoom150", 911, 512]]) {
  await p.setViewportSize({ width: w, height: h })
  await p.waitForTimeout(600)
  // Por debajo de 1.280 px su diseño muestra el detalle EN LUGAR de la lista
  // (con su X para volver): la lista se mide con el detalle cerrado.
  if (w < 1280) {
    const cerrar = p.getByRole("button", { name: "Cerrar detalle de alerta" })
    if (await cerrar.isVisible().catch(() => false)) await cerrar.click()
    await p.waitForTimeout(300)
  }
  const m = await p.evaluate(() => {
    const ancho = document.documentElement.clientWidth
    const fuera = [...document.querySelectorAll("main button, main select, main input")].filter((b) => {
      const r = b.getBoundingClientRect()
      return r.width && (r.right > ancho + 1 || r.left < -1)
    }).length
    // LA LISTA SE DESPLAZA EN SU PANEL: los encabezados no se mueven y el
    // detalle de la derecha sigue a la vista.
    const caja = document.querySelector("[data-prueba='lista-de-alertas']")
    const cabecera = document.querySelector(".alarm-table-heading")
    const antes = cabecera?.getBoundingClientRect().top
    if (caja) caja.scrollTop = caja.scrollHeight
    const despues = cabecera?.getBoundingClientRect().top
    const seDesplaza = !!caja && caja.scrollTop > 0
    if (caja) caja.scrollTop = 0
    const detalle = document.querySelector(".inbox-detail-container aside")?.getBoundingClientRect()
    const detalleALaVista = !!detalle && detalle.top >= 0 && detalle.top < innerHeight && detalle.width > 0
    return { desborde: document.documentElement.scrollWidth - ancho, fuera, seDesplaza, detalleALaVista,
      cabeceraFija: antes === undefined || antes === despues,
      altoLista: Math.round(caja?.getBoundingClientRect().height || 0),
      altoFila: Math.round(document.querySelector("[data-prueba^='fila-']")?.getBoundingClientRect().height || 0),
      arribaLista: Math.round(caja?.getBoundingClientRect().top || 0),
      // Las filas que SE VEN enteras dentro de la lista, no las del DOM.
      filas: (() => {
        const lista = document.querySelector(".inbox-list-pane")?.getBoundingClientRect()
        return [...document.querySelectorAll("[data-prueba^='fila-']")].filter((f) => {
          const r = f.getBoundingClientRect()
          return lista && r.top >= lista.top - 1 && r.bottom <= lista.bottom + 1
        }).length
      })() }
  })
  await p.screenshot({ path: `${SALIDA}/${nombre}.png` })
  console.log(`  ${nombre}: desborde ${m.desborde} px, controles fuera ${m.fuera}, filas a la vista ${m.filas}, ` +
    `lista ${m.altoLista} px desde ${m.arribaLista}, fila ${m.altoFila} px, la lista se desplaza ${m.seDesplaza ? "sí" : "no"}, encabezado fijo ${m.cabeceraFija ? "sí" : "no"}, detalle a la vista ${m.detalleALaVista ? "sí" : "no"}`)
  assert.ok(m.desborde <= 0, `${nombre}: la página no se desplaza de costado (${m.desborde} px)`)
  assert.equal(m.fuera, 0, `${nombre}: ningún control fuera de la pantalla`)
  if (w >= 1280) {
    assert.match(await p.innerText("[data-prueba='sin-reglas-activas']"), /Ninguna regla activa: no se emiten alertas/,
      `${nombre}: sin reglas activas la Bandeja lo dice`)
  }
  const minimo = nombre === "1440" || nombre === "1920" ? 5 : 2
  assert.ok(m.filas >= minimo, `${nombre}: la lista muestra al menos ${minimo} grupos enteros sin desplazar (${m.filas})`)
  assert.ok(m.seDesplaza, `${nombre}: con 20 grupos la lista se desplaza dentro de su panel`)
  assert.ok(m.cabeceraFija, `${nombre}: los encabezados quedan fijos al desplazar`)
  if (w >= 1280) assert.ok(m.detalleALaVista, `${nombre}: el detalle de la derecha queda a la vista`)
}
// ── SELECCIONAR CON LA CASILLA DEL ENCABEZADO, Y EL ACTIVO EN SU COLUMNA ─
// (23-12-2026): los botones «Seleccionar todos» y «Quitar seleccion» se
// cambiaron por una casilla; el activo tiene su propia columna desde 768 px.
for (const [nombre, w, h, casilla] of [["1440", 1440, 900, "bandeja-marcar-todas"], ["telefono", 390, 844, "bandeja-marcar-todas-movil"]]) {
  await p.setViewportSize({ width: w, height: h })
  await p.waitForTimeout(600)
  if (w < 1280) {
    const cerrar = p.getByRole("button", { name: "Cerrar detalle de alerta" })
    if (await cerrar.isVisible().catch(() => false)) await cerrar.click()
    await p.waitForTimeout(300)
  }
  assert.equal(await p.getByRole("button", { name: /^Seleccionar todos$|^Quitar seleccion$/ }).count(), 0, `${nombre}: sin los dos botones viejos`)
  const marcar = p.locator(`[data-prueba='${casilla}']`)
  await marcar.check()
  await p.waitForTimeout(300)
  const enPagina = await p.locator("[data-prueba^='fila-'] input[type=checkbox]").count()
  const marcadas = await p.locator("[data-prueba^='fila-'] input[type=checkbox]:checked").count()
  const atender = await p.locator("[data-prueba='atender-seleccion']").innerText()
  assert.ok(enPagina > 0 && marcadas === enPagina && atender.includes(`(${enPagina})`), `${nombre}: la casilla marca las ${enPagina} de la página (${marcadas}, «${atender}»)`)
  await marcar.uncheck()
  await p.waitForTimeout(300)
  assert.equal(await p.locator("[data-prueba^='fila-'] input[type=checkbox]:checked").count(), 0, `${nombre}: y las desmarca`)
  const columna = await p.locator("[data-prueba='columna-activo']").first().isVisible()
  assert.equal(columna, w >= 768, `${nombre}: la columna Activo ${w >= 768 ? "se ve" : "no se ve (va en la celda de la alerta)"}`)
  const desborde = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  assert.ok(desborde <= 0, `${nombre}: sin desborde (${desborde})`)
  // En el telefono la lista tiene que verse: quedaba de unos 40 px.
  const altoLista = await p.evaluate(() => Math.round(document.querySelector("[data-prueba='lista-de-alertas']")?.getBoundingClientRect().height || 0))
  assert.ok(altoLista >= 300, `${nombre}: la lista mide ${altoLista} px`)
  await p.screenshot({ path: `${SALIDA}/seleccion-${nombre}.png` })
  console.log(`  ${nombre}: la casilla marca y desmarca la página; columna Activo ${columna ? "a la vista" : "en la celda"}`)
}
await nav.close()
console.log("OK bandeja")

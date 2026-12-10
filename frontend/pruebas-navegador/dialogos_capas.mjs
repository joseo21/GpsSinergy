/*
 * NINGUN DIALOGO QUEDA DEBAJO DE LA BARRA LATERAL (04-12-2026).
 *
 * Hasta esa fecha la barra (`AppSidebar`, capa 2000) quedaba ENCIMA de casi
 * todos los dialogos (900 a 980): por debajo de ~1.100 px tapaba su borde
 * izquierdo, y apretar ahi abria el enlace de la barra. La escala de capas
 * es UNA y esta en `src/style.css` y en CLAUDE.md.
 *
 * Abre cada dialogo de la plataforma a 1.024 y con zoom 150 % y, sobre una
 * grilla de puntos de TODO el dialogo, exige que ninguno caiga en la barra
 * lateral ni en el encabezado. Despues aprieta donde esta la barra y exige
 * que la direccion no cambie.
 *
 *     SPEC=dialogos_capas.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 *     EXIGIR=0 ...   lista los tapados sin fallar (para medir el «antes»)
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { para } from "./datos.mjs"
import { instalarApiDeMantenciones } from "./datosMantenciones.mjs"

const BASE = process.env.BASE_URL
const EXIGIR = process.env.EXIGIR !== "0"
// Abrir: con clic de verdad; si el boton queda en una tabla desplazada o
// animandose, se le manda el clic directo. Lo que se mide es el DIALOGO.
const apretar = async (loc) => {
  try { await loc.click({ timeout: 5000 }) } catch { await loc.dispatchEvent("click") }
}
const boton = (nombre, exact = false) => (p) => apretar(p.locator("main").getByRole("button", { name: nombre, exact }).filter({ visible: true }).first())
const solapa = (texto) => (p) => p.locator("main [role=tab], main a, main button").filter({ hasText: texto }).filter({ visible: true }).first().click()

// [nombre, ruta, pasos...]: cada paso es una funcion de la pagina.
const DIALOGOS = [
  ["Informes · Ejecutar", "/app/company-001/informes", boton("Ejecutar", true)],
  ["Informes · Programar", "/app/company-001/informes", boton("Programar", true)],
  ["Informes · Editar plantilla", "/app/company-001/informes", boton("Editar", true)],
  ["Informes · Nuevo informe", "/app/company-001/informes", boton("Nuevo", true)],
  ["Informes · Programados", "/app/company-001/informes", boton("Programados", true)],
  ["Usuarios · Nuevo usuario", "/usuarios", boton(/Nuevo usuario/)],
  ["Usuarios · Roles", "/usuarios", boton("Roles", true)],
  ["Empresas · Nueva empresa", "/empresas", boton("Nueva empresa", true)],
  ["Empresas · Configurar", "/empresas", boton(/^Configurar/)],
  ["Conductores · Agregar conductor", "/app/company-001/conductores", boton("Agregar conductor", true)],
  ["Mantenciones · Tipos de mantención", "/app/company-001/mantenciones", boton(/^Tipos de mantenci/)],
  ["Mantenciones · Nuevo plan", "/app/company-001/mantenciones", boton(/Nuevo plan de mantenci/)],
  ["Mantenciones · Crear OT", "/app/company-001/mantenciones", solapa(/^\s*Ordenes\s*$/), solapa(/^\s*Planes sin OT/), boton(/^Crear OT$/)],
  ["Mantenciones · Ver OT", "/app/company-001/mantenciones", solapa(/^\s*Ordenes\s*$/), boton(/^Ver OT$/)],
  ["Mantenciones · Cerrar OT", "/app/company-001/mantenciones", solapa(/^\s*Ordenes\s*$/), boton(/^Cerrar OT$/)],
  ["Mantenciones · Tabla ampliada", "/app/company-001/mantenciones", solapa(/^\s*Ordenes\s*$/), boton(/^Ampliar tabla$/)],
  ["Mantenciones · Gráfico ampliado", "/app/company-001/mantenciones", solapa(/^\s*Analisis\s*$/), boton(/^Ampliar grafico$/)],
  ["Flota · Agregar activo", "/app/company-001/activos", boton(/Agregar activo/)],
  ["Flota · Editar activo", "/app/company-001/activos", (p) => p.locator("main tbody tr").first().click({ button: "right" }), (p) => p.getByRole("button", { name: /^Editar/ }).first().click()],
  ["Flota · Terminal", "/app/company-001/activos", (p) => p.locator("main tbody tr").first().click({ button: "right" }), (p) => p.getByRole("button", { name: /^Terminal$/i }).first().click()],
  ["Flota · Menú contextual", "/app/company-001/activos", (p) => p.locator("main tbody tr").first().click({ button: "right" })],
  ["Geocercas · Importar / exportar", "/app/company-001/activos", solapa(/^\s*Geocercas/), boton(/^Importar \/ exportar$/)],
  ["Geocercas · Grupos", "/app/company-001/activos", solapa(/^\s*Geocercas/), boton(/^Grupos$/)],
  ["Geocercas · Nueva geocerca", "/app/company-001/activos", solapa(/^\s*Geocercas/), boton(/Nueva geocerca/)],
  ["Configuración · Nueva etiqueta", "/app/company-001/configuracion/etiquetas", boton("Nueva etiqueta", true)],
  ["Configuración · Nueva alerta", "/app/company-001/configuracion/alertas", boton("Nueva alerta", true)],
  ["Configuración · Editor de variable a pantalla completa", "/app/company-001/configuracion/variables", boton("Nueva variable", true),
    (p) => apretar(p.getByTitle("Expandir a pantalla completa").first())],
  ["Configuración · Información de ajustes (globo)", "/app/company-001/configuracion/avanzado", boton("Información sobre otros ajustes", true)],
  ["Informes · Generados", "/app/company-001/informes", boton("Generados", true)],
  ["Auditoría · Detalle", "/auditoria", (p) => p.locator("main").getByText("Inicio de sesión").first().click()],
]

const ANCHOS = [["1024", 1024, 768, 1], ["zoom150", 1024, 576, 1.5], ["zoom125", 1229, 691, 1.25]]
  .filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const nav = await firefox.launch()
const tapados = []
const noAbrieron = []
const navegaron = []
for (const [ancho, w, h, dpr] of ANCHOS) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => r.fulfill({ status: 200, contentType: "application/json",
    body: JSON.stringify(para(r.request().url(), r.request().postData())) }))
  await instalarApiDeMantenciones(ctx, BASE)
  const p = await ctx.newPage()
  for (const [nombre, ruta, ...pasos] of DIALOGOS) {
    try { await p.goto(`${BASE}${ruta}`, { waitUntil: "networkidle" }) } catch { await p.waitForTimeout(1500) }
    await p.waitForTimeout(800)
    try {
      for (const paso of pasos) { await paso(p); await p.waitForTimeout(500) }
    } catch (e) {
      noAbrieron.push(`${ancho} · ${nombre}: ${String(e).split("\n").filter((l) => /waiting for|intercepts|resolved|not visible|outside/.test(l)).slice(0, 3).join(" / ").slice(0, 400)}`)
      continue
    }
    await p.waitForTimeout(500)
    const medida = await p.evaluate(() => {
      const barra = document.querySelector('[data-prueba="menu-compacto"]')?.closest("aside")
      const encabezado = document.querySelector("header")
      const vw = innerWidth, vh = innerHeight
      const visible = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0 }
      const fuera = (e) => !(barra && barra.contains(e)) && !(encabezado && encabezado.contains(e))
      // El dialogo: un <dialog> abierto, o el ULTIMO elemento fijo visible
      // que no es de la barra ni del encabezado y cubre algo apreciable.
      const nativo = [...document.querySelectorAll("dialog[open]")].filter(visible).at(-1)
      // El marco de la aplicacion tambien es `fixed inset-0`: no es un dialogo.
      const marco = document.querySelector("#app > div")
      const globo = [...document.querySelectorAll("[popover]")].filter((e) => { try { return e.matches(":popover-open") } catch { return false } }).at(-1)
      const fijos = [...document.querySelectorAll("body *")].filter((e) => e !== marco && getComputedStyle(e).position === "fixed" && visible(e) && fuera(e)
        && !e.classList.contains("menu-velo") && !e.classList.contains("menu-globo"))
        .filter((e) => { const r = e.getBoundingClientRect(); return r.width * r.height > 0.04 * vw * vh })
      const dialogo = nativo || globo || fijos.at(-1)
      if (!dialogo) return { hay: false }
      const r = dialogo.getBoundingClientRect()
      const malos = new Set()
      for (let i = 0; i <= 24; i += 1) for (let j = 0; j <= 16; j += 1) {
        const x = Math.min(vw - 1, Math.max(0, r.left + (r.width * i) / 24)), y = Math.min(vh - 1, Math.max(0, r.top + (r.height * j) / 16))
        const e = document.elementFromPoint(x, y)
        if (!e) continue
        if (barra?.contains(e)) malos.add("barra lateral")
        else if (encabezado?.contains(e) && !dialogo.contains(e)) malos.add("encabezado")
      }
      return { hay: true, malos: [...malos], caja: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], cual: (dialogo.className?.baseVal ?? dialogo.className ?? dialogo.tagName).toString().slice(0, 50) }
    })
    if (!medida.hay) { noAbrieron.push(`${ancho} · ${nombre}: no aparecio ningun dialogo`); continue }
    if (medida.malos.length) tapados.push(`${ancho} · ${nombre}: tapado por ${medida.malos.join(" y ")} (caja ${medida.caja}, ${medida.cual})`)
    // Un clic donde esta la barra no abre ningun enlace.
    const antes = p.url()
    await p.mouse.click(38, Math.round(h * 0.55))
    await p.waitForTimeout(600)
    // El menu contextual tampoco: un clic afuera lo cierra y sigue.
    // Un globo (popover) se cierra con un clic afuera y ese clic sigue de
    // largo, como cualquier globo: no es un dialogo.
    if (p.url() !== antes && !/Menú contextual|\(globo\)/.test(nombre)) navegaron.push(`${ancho} · ${nombre}: el clic en la barra llevo a ${p.url().replace(BASE, "")}`)
    console.log(`  ${ancho.padEnd(8)} ${nombre}: ${medida.malos.length ? "TAPADO por " + medida.malos.join(" y ") : "a la vista"}`)
  }
  await ctx.close()
}
// PROGRAMAR EN EL TELEFONO, con la misma regla que «Ejecutar informe»: los
// botones del pie a la vista sin buscarlos, y al menos 5 vehiculos a la
// vista en su lista.
const telefono = []
{
  const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 })
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const u = r.request().url()
    // Doce vehiculos para la lista de la programacion.
    const cuerpo = /\/api\/informes\/viajes\/opciones/.test(u)
      ? { vehiculos: Array.from({ length: 12 }, (_, i) => ({ deviceId: i + 1, vehiculo: `Camión ${i + 1}` })) }
      : para(u, r.request().postData())
    return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(cuerpo) })
  })
  const p = await ctx.newPage()
  await p.goto(`${BASE}/app/company-001/informes`, { waitUntil: "networkidle" })
  await p.locator("article, div").filter({ has: p.getByText("Kilometraje diario", { exact: true }) })
    .filter({ has: p.getByRole("button", { name: "Programar" }) }).last().getByRole("button", { name: "Programar" }).click()
  await p.waitForTimeout(1200)
  const pieALaVista = await p.evaluate(() => {
    const pie = [...document.querySelectorAll("footer")].at(-1)?.getBoundingClientRect()
    return Boolean(pie && pie.top >= 0 && pie.bottom <= innerHeight + 1)
  })
  for (const b of ["Cancelar", "Guardar"])
    if (!(await p.getByRole("button", { name: b, exact: true }).last().isVisible())) telefono.push(`Programar: no se ve «${b}»`)
  // Los vehiculos, en «Elegir vehículos» a pantalla completa (10-12-2026).
  await p.locator('[data-prueba="tarjeta-vehiculos"]').click()
  await p.waitForTimeout(500)
  const m = await p.evaluate(() => {
    const lista = document.querySelector('[data-prueba="lista-vehiculos-movil"]')
    const fila = lista?.querySelector('[data-prueba="fila-vehiculo"]')
    const listo = document.querySelector('[data-prueba="listo-vehiculos"]')?.getBoundingClientRect()
    return { alto: lista?.clientHeight || 0, fila: fila?.getBoundingClientRect().height || 0,
      filas: lista?.querySelectorAll('[data-prueba="fila-vehiculo"]').length || 0,
      listo: Boolean(listo && listo.bottom <= innerHeight + 1) }
  })
  m.pie = pieALaVista
  if (!m.listo) telefono.push("Programar: «Listo» no esta a la vista")
  if (!m.pie) telefono.push("Programar: el pie no esta a la vista")
  if (!m.filas || m.alto < 5 * m.fila) telefono.push(`Programar: la lista mide ${m.alto} px para filas de ${m.fila} px`)
  console.log(`  telefono · Programar: pie a la vista ${m.pie} · lista ${m.alto} px, ${Math.floor(m.alto / (m.fila || 1))} vehiculos a la vista de ${m.filas}`)
  await ctx.close()
}
await nav.close()
if (telefono.length) console.log(`  TELEFONO:\n    ${telefono.join("\n    ")}`)
if (EXIGIR) assert.deepEqual(telefono, [], "Programar en el telefono")
if (noAbrieron.length) console.log(`  no se pudieron abrir:\n    ${noAbrieron.join("\n    ")}`)
if (tapados.length) console.log(`  TAPADOS:\n    ${tapados.join("\n    ")}`)
if (navegaron.length) console.log(`  CLIC QUE NAVEGO:\n    ${navegaron.join("\n    ")}`)
if (EXIGIR) {
  assert.deepEqual(tapados, [], "ningun dialogo debajo de la barra o del encabezado")
  assert.deepEqual(navegaron, [], "un clic en la barra con un dialogo abierto no navega")
  assert.deepEqual(noAbrieron, [], "se abrieron todos los dialogos de la lista")
}
console.log("OK dialogos_capas")

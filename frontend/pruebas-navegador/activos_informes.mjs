/*
 * TANDAS 1 Y 2 DE PENDIENTES (17-12-2026), en 1.440, 1.024, zoom 125/150 % y
 * teléfono:
 *
 *   INFORMES   «Nuevo» con CADA tipo y CADA paso, sin un solo error: con
 *              «Informe de viajes» el asistente leía `availableEventRules`,
 *              que el composable ya no devolvía, y quedaba roto (pendiente
 *              crítico de Sebastián). El paso «Eventos» explica que los
 *              informes ya no usan reglas.
 *   EDITAR     el PATCH lleva solo lo cambiado con los nombres de la API (el
 *              nombre iba como `name` y no se guardaba; el estanque y las
 *              marcas no iban) y la fila muestra el nombre nuevo.
 *   RECHAZO    un IMEI repetido al editar y al crear: el formulario sigue
 *              abierto, con lo escrito, en el paso del IMEI, con el error
 *              arriba y junto al campo, los dos dentro de la pantalla.
 *   SIN DÓNDE  fechas y métricas iniciales deshabilitadas con su motivo.
 *   EMPRESA    al cambiar de empresa la búsqueda y el filtro de estado se
 *              limpian.
 *
 *     SPEC=activos_informes.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"

import { EMPRESAS, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const ANCHOS = [["1440", 1440, 900, 1], ["1024", 1024, 768, 1], ["zoom125", 1229, 691, 1.25],
  ["zoom150", 1024, 576, 1.5], ["telefono", 390, 844, 3]]
  .filter(([n]) => !process.env.ANCHOS || process.env.ANCHOS.split(",").includes(n))
const REPETIDO = "El IMEI 865124072000099 ya está registrado en otro activo"
const OCUPADO = "865124072000099"
const LIBRE = "865124072000111"

const nav = await firefox.launch()
const fallas = []
for (const [ancho, w, h, dpr] of ANCHOS) {
  const falla = (t) => fallas.push(`${ancho}: ${t}`)
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, locale: "es-CL" })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ws\/live|No se pudo|no se pudo/.test(m.text())) errores.push(m.text()) })
  const escrituras = []
  // Lo editado queda en la API simulada, como en la base: la tabla vuelve a
  // pedir la lista después de guardar.
  const editados = new Map()
  // Los que la API simulada devuelve SIN GPS (tanda 7), por id.
  const sinGps = new Set()
  let funcionGps = false
  const conEditados = (c) => (Array.isArray(c)
    ? c.map((a) => (a && editados.has(String(a.id)) ? { ...a, ...editados.get(String(a.id)) } : a))
      .map((a) => (a && sinGps.has(String(a.dbId ?? a.id).replace("asset-", ""))
        ? { ...a, imei: null, estado: "sin_gps", gpsRetiradoEn: "2026-12-22T15:00:00+00:00" } : a)) : c)
  await ctx.route("**/*", (r) => (r.request().url().startsWith(BASE) ? r.continue() : r.abort()))
  await ctx.route("**/api/**", (r) => {
    const q = r.request(); const u = new URL(q.url())
    const json = (c, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(c) })
    if (q.method() !== "GET" && !/geocode/.test(u.pathname)) escrituras.push({ metodo: q.method(), ruta: u.pathname, cuerpo: q.postData() })
    if (u.pathname === "/api/companies" && q.method() === "GET") return json(EMPRESAS)
    // Un diccionario mínimo: el alta solo ofrece modelos que lo tienen.
    if (u.pathname === "/api/io-definitions") return json([{ modelo: "FMC130", avl_id: 239, nombre: "ignition" }])
    if (q.method() === "POST" && u.pathname === "/api/assets") return json({ detail: REPETIDO }, 409)
    // RETIRAR E INSTALAR EL GPS (tanda 7), como la API.
    const gps = u.pathname.match(/^\/api\/assets\/(?:asset-)?(\d+)\/gps\/(retiro|instalacion)$/)
    if (q.method() === "POST" && gps) {
      const base = (para(`${BASE}/api/assets?companyId=company-001`) || [])
        .find((a) => String(a.dbId ?? a.id).replace("asset-", "") === gps[1]) || {}
      if (gps[2] === "retiro") return json({ ...base, imei: null, estado: "sin_gps", gpsRetiradoEn: "2026-12-22T15:00:00+00:00" })
      const pedido = JSON.parse(q.postData() || "{}")
      if (pedido.imei === OCUPADO) return json({ detail: `El IMEI ${OCUPADO} está instalado en Camión 2.` }, 409)
      return json({ ...base, imei: pedido.imei, deviceId: pedido.imei, estado: "offline", gpsRetiradoEn: null })
    }
    const edicion = u.pathname.match(/^\/api\/assets\/(?:asset-)?(\d+)$/)
    if (q.method() === "PATCH" && edicion) {
      const cuerpo = JSON.parse(q.postData() || "{}")
      if (cuerpo.imei) return json({ detail: REPETIDO }, 409)
      const base = (para(`${BASE}/api/assets?companyId=company-001`) || [])
        .find((a) => String(a.dbId ?? a.id).replace("asset-", "") === edicion[1]) || {}
      const nombre = cuerpo.vehiculo ?? base.vehiculo ?? base.nombre
      editados.set(edicion[1], { ...cuerpo, vehiculo: nombre, nombre, name: nombre, nombrePantalla: nombre })
      return json({ ...base, ...editados.get(edicion[1]) })
    }
    const respuesta = conEditados(para(q.url(), q.postData()))
    // La sesion dice si «Retirar / Instalar GPS» esta encendido (tanda 7).
    if (/^\/api\/auth\//.test(u.pathname) && respuesta && typeof respuesta === "object" && !Array.isArray(respuesta)) {
      const conFunciones = (x) => (x && x.accesses ? { ...x, funciones: { gpsInstalaciones: funcionGps } } : x)
      return json(respuesta.user ? { ...respuesta, user: conFunciones(respuesta.user) } : conFunciones(respuesta))
    }
    return json(respuesta)
  })
  const ir = async (ruta) => {
    const g = () => p.goto(`${BASE}/app/company-001/${ruta}`, { waitUntil: "networkidle" })
    await g().catch(g)
    await p.waitForTimeout(900)
  }
  const enPantalla = async (loc) => {
    const r = await loc.boundingBox()
    return Boolean(r && r.y >= -1 && r.y + r.height <= h + 1 && r.x >= -1 && r.x + r.width <= w + 1)
  }

  // ── INFORMES: «Nuevo», cada tipo y cada paso ──
  try {
    await ir("informes")
    await p.getByRole("button", { name: /^Nuevo/ }).filter({ visible: true }).first().click()
    await p.waitForTimeout(600)
    const tipos = await p.locator("button").filter({ hasText: /^\s*(LIBRE|OPERACION|CONTROL|TELEMETRIA)/i }).filter({ visible: true }).allInnerTexts()
    const nombres = tipos.map((t) => t.split("\n").map((x) => x.trim()).filter(Boolean)[1]).filter(Boolean)
    if (nombres.length < 8) falla(`Informes: el paso 1 ofrece ${nombres.length} tipos`)
    for (const tipo of nombres) {
      const antes = errores.length
      await p.getByRole("button", { name: "Tipo", exact: true }).filter({ visible: true }).first().click().catch(() => {})
      await p.locator("button").filter({ hasText: tipo }).filter({ visible: true }).first().click()
      await p.waitForTimeout(300)
      for (const paso of ["Datos", "Eventos", "Vista", "Exportacion", "Resumen"]) {
        await p.getByRole("button", { name: paso, exact: true }).filter({ visible: true }).first()
          .click({ timeout: 5000 }).catch(() => falla(`Informes: con «${tipo}» no se llega al paso ${paso}`))
        await p.waitForTimeout(250)
        if (paso === "Eventos" && !(await p.locator("[data-prueba='informe-sin-reglas']").isVisible()))
          falla(`Informes: con «${tipo}» el paso Eventos no explica que los informes ya no usan reglas`)
      }
      if (errores.length > antes) falla(`Informes: con «${tipo}»: ${errores.slice(antes).join(" | ").slice(0, 200)}`)
    }
    if (escrituras.length) falla(`Informes: recorrer el asistente escribió ${JSON.stringify(escrituras)}`)
  } catch (e) { falla(`Informes: ${String(e.message).split("\n")[0]}`) }

  // ── EDITAR un activo ──
  const abrirEdicion = async () => {
    await ir("activos")
    await p.locator("main tbody tr").first().click({ button: "right" })
    await p.getByRole("button", { name: /^Editar/ }).first().click()
    await p.locator("[data-prueba='activo-guardar'], button:has-text('Continuar')").first().waitFor({ timeout: 8000 })
  }
  const alFinal = async () => {
    for (let i = 0; i < 5; i += 1) {
      const c = p.getByRole("button", { name: "Continuar" }).filter({ visible: true })
      if (!(await c.count())) break
      await c.first().click(); await p.waitForTimeout(250)
    }
  }
  try {
    escrituras.length = 0
    await abrirEdicion()
    await p.locator("input[placeholder='CAMIONETA JAC']").fill("Camión norte")
    await p.locator("button", { hasText: "Bus" }).filter({ visible: true }).first().click()
    await p.locator("input[placeholder='sin cargar']").fill("400")
    await p.locator("textarea").filter({ visible: true }).first().fill("Rampla de frío")
    // Fechas y métricas: deshabilitadas con el motivo.
    await p.getByRole("button", { name: /Fechas/ }).filter({ visible: true }).first().click(); await p.waitForTimeout(250)
    if (!(await p.locator("[data-prueba='activo-fechas-motivo']").isVisible())) falla("Editar: las fechas no dicen por qué no se editan")
    if (!(await p.locator("form input[data-campo-fecha]").first().isDisabled())) falla("Editar: las fechas se pueden escribir y no se guardan")
    await alFinal()
    if (!(await p.locator("[data-prueba='activo-metricas-motivo']").isVisible())) falla("Editar: las métricas no dicen por qué no se editan")
    await p.locator("[data-prueba='activo-guardar']").click(); await p.waitForTimeout(1200)
    const patch = escrituras.find((x) => x.metodo === "PATCH")
    const cuerpo = patch && JSON.parse(patch.cuerpo)
    if (!cuerpo || cuerpo.vehiculo !== "Camión norte" || cuerpo.assetType !== "bus" || cuerpo.capacidadEstanqueL !== 400
        || cuerpo.notas !== "Rampla de frío" || "name" in cuerpo || JSON.stringify(cuerpo).includes('"-"'))
      falla(`Editar: el PATCH lleva ${patch?.cuerpo}`)
    if (await p.locator("[data-prueba='activo-guardar']").count()) falla("Editar: guardado, el formulario sigue abierto")
    if (!/Camión norte/.test(await p.locator("main").innerText())) falla("Editar: la tabla no muestra el nombre nuevo")
  } catch (e) { falla(`Editar: ${String(e.message).split("\n")[0]}`) }

  // ── EL GPS (tanda 7), APAGADO: como hoy en produccion, el campo de siempre ──
  try {
    await abrirEdicion()
    await p.getByRole("button", { name: /Dispositivo/ }).filter({ visible: true }).first().click(); await p.waitForTimeout(250)
    if ((await p.locator("[data-prueba='activo-imei']").getAttribute("readonly")) !== null) falla("GPS apagado: el IMEI no se puede editar como antes")
    if (await p.locator("[data-prueba='gps-retirar']").count()) falla("GPS apagado: aparece «Retirar GPS»")
    await p.keyboard.press("Escape"); await p.waitForTimeout(300)
  } catch (e) { falla(`GPS apagado: ${String(e.message).split("\n")[0]}`) }

  // ── EL GPS (tanda 7), ENCENDIDO: retirar e instalar, el IMEI ya no se edita ──
  try {
    funcionGps = true
    escrituras.length = 0
    await abrirEdicion()
    await p.getByRole("button", { name: /Dispositivo/ }).filter({ visible: true }).first().click(); await p.waitForTimeout(250)
    const imei = p.locator("[data-prueba='activo-imei']")
    if (!(await imei.getAttribute("readonly") !== null)) falla("GPS: el IMEI todavía se puede escribir")
    await p.locator("[data-prueba='gps-retirar']").click()
    const confirmar = p.locator("[data-prueba='gps-confirmar-retiro']")
    if (!/conserva su historial/.test(await confirmar.innerText())) falla("GPS: la confirmación no dice que el historial se conserva")
    if (!(await enPantalla(confirmar))) falla("GPS: la confirmación queda fuera de la pantalla")
    await p.locator("[data-prueba='gps-retirar-confirmar']").click(); await p.waitForTimeout(800)
    if (!escrituras.some((x) => x.metodo === "POST" && /\/gps\/retiro$/.test(x.ruta))) falla("GPS: retirar no llegó a la API")
    const sin = p.locator("[data-prueba='gps-sin-gps']")
    if (!/Sin GPS desde 22-12-2026/.test(await sin.innerText())) falla(`GPS: no dice desde cuándo (${await sin.innerText()})`)
    await p.locator("[data-prueba='gps-imei-nuevo']").fill(OCUPADO)
    await p.locator("[data-prueba='gps-instalar']").click(); await p.waitForTimeout(700)
    const error = p.locator("[data-prueba='gps-error']")
    if (!(await error.isVisible()) || !(await error.innerText()).includes("está instalado en")) falla("GPS: un IMEI ocupado no muestra el motivo")
    if ((await p.locator("[data-prueba='gps-imei-nuevo']").inputValue()) !== OCUPADO) falla("GPS: se perdió el IMEI escrito")
    await p.locator("[data-prueba='gps-imei-nuevo']").fill(LIBRE)
    await p.locator("[data-prueba='gps-instalar']").click(); await p.waitForTimeout(700)
    if ((await imei.inputValue()) !== LIBRE) falla("GPS: instalado, la ficha no muestra el IMEI nuevo")
    if (escrituras.some((x) => x.metodo === "PATCH")) falla("GPS: retirar o instalar mandó un PATCH")
    await p.locator(".modal-close, [aria-label='Cerrar']").filter({ visible: true }).first().click().catch(() => p.keyboard.press("Escape"))
    await p.waitForTimeout(400)
    if (await p.locator("[data-prueba='pregunta-descartar']").isVisible()) await p.locator("[data-prueba='descartar-cambios']").click()
    // En la Flota: su contador y su filtro.
    sinGps.add("1")
    await ir("activos")
    const contador = p.locator("button, [role=button]").filter({ hasText: /Sin GPS/ }).filter({ visible: true }).first()
    if (!(await contador.count())) falla("Flota: no hay contador «Sin GPS»")
    else {
      if (!/1/.test(await contador.innerText())) falla(`Flota: el contador «Sin GPS» dice ${await contador.innerText()}`)
      await contador.click(); await p.waitForTimeout(500)
      if ((await p.locator("main tbody tr").count()) !== 1) falla("Flota: el filtro «Sin GPS» no deja solo ese vehículo")
    }
    sinGps.clear()
    funcionGps = false
  } catch (e) { funcionGps = false; falla(`GPS: ${String(e.message).split("\n")[0]}`) }

  // ── CREAR rechazado ──
  try {
    await ir("activos")
    await p.locator("button[title='Agregar activo']").filter({ visible: true }).first().click(); await p.waitForTimeout(600)
    await p.locator("input[placeholder='GPS CAMIONETA JAC']").filter({ visible: true }).first().fill("Camión nuevo")
    await p.locator("input[placeholder='CAMIONETA JAC']").filter({ visible: true }).first().fill("Camión nuevo")
    const modelo = p.locator("select").filter({ has: p.locator("option", { hasText: "Seleccionar modelo GPS" }) }).filter({ visible: true }).first()
    for (let i = 0; i < 4 && !(await modelo.isVisible()); i += 1) {
      await p.getByRole("button", { name: "Continuar" }).filter({ visible: true }).first().click(); await p.waitForTimeout(300)
    }
    const valor = await modelo.locator("option").nth(1).getAttribute("value")
    await modelo.selectOption(valor)
    await p.locator("[data-prueba='activo-imei']").fill("865124072000099")
    await alFinal()
    await p.locator("[data-prueba='activo-crear']").click(); await p.waitForTimeout(1000)
    const aviso = p.locator("[data-prueba='activo-error']")
    if (!(await aviso.isVisible())) falla("Crear rechazado: el formulario se cerró o no hay aviso")
    if (!(await p.locator("[data-prueba='activo-imei-error']").isVisible())) falla("Crear rechazado: el error no va junto al IMEI")
    if ((await p.locator("[data-prueba='activo-imei']").inputValue()) !== "865124072000099") falla("Crear rechazado: se perdió lo escrito")
    if (!(await enPantalla(aviso))) falla("Crear rechazado: el aviso queda fuera de la pantalla")
    await p.keyboard.press("Escape")
  } catch (e) {
    await p.screenshot({ path: `/salida/falla-crear-${ancho}.png` }).catch(() => {})
    falla(`Crear rechazado: ${String(e.message).split("\n")[0]}`)
  }

  // ── CAMBIO DE EMPRESA: búsqueda y filtro de estado limpios ──
  try {
    await ir("activos")
    const buscar = p.getByPlaceholder("Buscar activo, IMEI, modelo GPS...").filter({ visible: true }).first()
    const todas = await p.locator("main tbody tr").count()
    await buscar.fill("Camión 1"); await p.waitForTimeout(500)
    const cambiar = async (nombre) => {
      const global = p.getByPlaceholder("Buscar activo, empresa, usuario o informe...").filter({ visible: true }).first()
      if (!(await global.count())) await p.locator("header button[aria-label*='uscar']").first().click().catch(() => {})
      await p.getByPlaceholder("Buscar activo, empresa, usuario o informe...").filter({ visible: true }).first().fill(nombre)
      await p.waitForTimeout(700)
      await p.locator("button, [role=option]").filter({ hasText: nombre }).filter({ visible: true }).first().click()
      await p.waitForTimeout(1200)
    }
    await cambiar("Transportes San Pedro")
    if (!/company-002/.test(p.url())) falla(`Empresa: el cambio no llegó (${p.url()})`)
    if (await buscar.inputValue()) falla(`Empresa: la búsqueda sigue con «${await buscar.inputValue()}»`)
    await cambiar("Sinergy Interno")
    if ((await p.locator("main tbody tr").count()) !== todas) falla("Empresa: al volver, la tabla sigue filtrada")
  } catch (e) { falla(`Empresa: ${String(e.message).split("\n")[0]}`) }

  const desborde = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  if (desborde > 0) falla(`la página se desplaza de costado (${desborde} px)`)
  if (errores.length) falla(`errores de consola: ${errores.join(" | ").slice(0, 300)}`)
  console.log(`  ${ancho.padEnd(9)} Informes (todos los tipos y pasos) · Editar · GPS (retirar, instalar, Sin GPS) · Rechazos · Cambio de empresa`)
  await ctx.close()
}
await nav.close()
assert.deepEqual(fallas, [], `\n${fallas.join("\n")}`)
console.log(`OK activos_informes (${ANCHOS.length} anchos)`)

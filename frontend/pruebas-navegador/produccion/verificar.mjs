/*
 * VERIFICACION EN PRODUCCION, CON SESION REAL (rediseño, 11-11-2026).
 *
 * Entra con el usuario de solo lectura «verificador» y recorre lo que
 * cada paquete cambio, con los datos de verdad, a 1.440 y 390 px y con
 * el telefono acostado. Se corre despues de CADA despliegue de un paquete.
 *
 * SOLO LEE: toda peticion a /api/ que no sea GET se aborta, salvo el
 * login y la renovacion de la sesion. Un recorrido de verificacion que
 * pudiera escribir en produccion no se corre sin pensarlo, y este se
 * tiene que poder correr sin pensarlo.
 *
 * La clave llega por el entorno (--env-file del lanzador) y no se
 * imprime nunca: ni en la consola ni en las capturas, que se sacan
 * despues de entrar.
 *
 *     ./pruebas-navegador/produccion/verificar.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync, readFileSync } from "node:fs"
import { firefox } from "playwright"
import { leerXlsx } from "./leerXlsx.mjs"
// El periodo de la Bandeja es UN control desde el 29-12-2026 (alerts-0): se abre su panel.
// Tolerante: contra una version anterior (sin el control) usa los campos de siempre.
const abrirFecha = async (pg) => { const b = pg.locator("[data-prueba='bandeja-fecha-boton']"); if (await b.count() && !(await pg.locator("[data-prueba='bandeja-fecha-panel']").isVisible())) await b.click() }


const BASE = process.env.BASE_URL || "https://gps.sinergychile.cl"
const USUARIO = process.env.VERIFICADOR_USUARIO
const CLAVE = process.env.VERIFICADOR_CLAVE
const EMPRESA = process.env.VERIFICADOR_EMPRESA || "company-001"
const SALIDA = "/salida"
mkdirSync(SALIDA, { recursive: true })
assert.ok(USUARIO && CLAVE, "faltan las credenciales del verificador")

// `/api/geocode/lookup` es la CONSULTA de direcciones de toda la
// plataforma (19-11-2026, desde que la bandeja muestra la ubicacion): es un
// POST por el tamaño del lote y solo toca el CACHE --marca el uso de lo que
// encuentra y encola lo que falta--, nunca un dato del usuario.
const PERMITIDAS = /\/api\/auth\/(login|refresh|logout)|\/api\/geocode\/lookup$/
const nav = await firefox.launch()
const errores = []
const erroresDeConsola = []
const bloqueadas = []
const fallas = []
const informe = []

const contexto = async (ancho, alto, densidad = 1) => {
  const ctx = await nav.newContext({ viewport: { width: ancho, height: alto }, deviceScaleFactor: densidad, acceptDownloads: true })
  await ctx.route("**/api/**", (r) => {
    const req = r.request()
    if (req.method() !== "GET" && !PERMITIDAS.test(req.url())) {
      bloqueadas.push(`${req.method()} ${new URL(req.url()).pathname}`)
      return r.abort()
    }
    return r.continue()
  })
  const p = await ctx.newPage()
  p.on("pageerror", (e) => errores.push(`${ancho}x${alto}: ${e.message}`))
  // Los errores de CONSOLA se anotan aparte (01-12-2026): un error en el setup
  // de un componente no es un «pageerror», Vue lo deja en la consola.
  p.on("console", (m) => { if (m.type() === "error") erroresDeConsola.push(`${ancho}x${alto}: ${m.text().slice(0, 200)}`) })
  p.on("response", (res) => {
    if (res.url().includes("/api/") && res.status() >= 500) fallas.push(`${res.status()} ${new URL(res.url()).pathname}`)
  })
  await p.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" })
  await p.fill("input[autocomplete='username']", USUARIO)
  await p.fill("input[autocomplete='current-password']", CLAVE)
  await Promise.all([p.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 }), p.click("button[type='submit']")])
  return { ctx, p }
}

const anota = (texto) => { informe.push(texto); console.log(texto) }

/**
 * Los botones de escritura que se le OFRECEN: visibles y habilitados, o
 * deshabilitados sin decir por que. Un boton deshabilitado con su motivo
 * --`title`, `aria-describedby` o `aria-label` que lo explique-- no cuenta.
 */
const accionesOfrecidas = (p, patron) => p.evaluate((fuente) => {
  const re = new RegExp(fuente, "i")
  return [...document.querySelectorAll("main button")]
    .filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0 })
    .map((b) => ({ b, texto: (b.innerText || b.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim() }))
    .filter(({ texto }) => re.test(texto))
    .filter(({ b }) => {
      if (!b.disabled) return true
      const descrito = b.getAttribute("aria-describedby")
      const motivo = (b.title || (descrito && document.getElementById(descrito)?.textContent) || "").trim()
      return !motivo
    })
    .map(({ b, texto }) => `${texto}${b.disabled ? " (deshabilitado SIN motivo)" : ""}`)
}, patron.source)
/*
 * IR A UNA PANTALLA Y COMPROBAR QUE SE LLEGO. Justo despues del login la
 * app todavia esta cargando, y un `goto` en ese momento lo aborta Firefox
 * con NS_BINDING_ABORTED: la version que se tragaba el error medía la
 * pantalla ANTERIOR creyendo que era la pedida (11-11-2026, Informes
 * medido sobre Flota). Ahora reintenta y exige la ruta.
 */
const ir = async (p, ruta) => {
  const destino = `/app/${EMPRESA}/${ruta}`
  for (let intento = 1; intento <= 3; intento += 1) {
    await p.waitForLoadState("networkidle").catch(() => {})
    try {
      await p.goto(`${BASE}${destino}`, { waitUntil: "networkidle", timeout: 60000 })
      break
    } catch (e) {
      if (intento === 3) throw e
      await p.waitForTimeout(1500)
    }
  }
  await p.waitForTimeout(3000)
  assert.ok(new URL(p.url()).pathname.startsWith(destino), `se pidio ${destino} y se llego a ${new URL(p.url()).pathname}`)
}

const medirComun = (p) =>
  p.evaluate(() => {
    const caja = (el) => {
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { x: r.left, y: r.top, w: r.width, h: r.height, ve: r.width > 0 && r.height > 0 }
    }
    const header = document.querySelector("header")
    const insignias = [...document.querySelectorAll("a[data-prueba^='riel-'], a[data-prueba^='menu-'], aside a[aria-label*='Sin reporte'], nav a[aria-label*='Sin reporte']")]
      .filter((a) => /\(\d+\)/.test(a.getAttribute("aria-label") || "") || a.querySelector("span.rounded-full"))
      .map((a) => {
        const s = [...a.querySelectorAll("span")].find((x) => /^\d+\+?$/.test(x.textContent.trim()))
        const icono = a.querySelector("svg")
        const ci = caja(icono), cs = caja(s)
        return {
          nombre: (a.getAttribute("aria-label") || a.textContent).trim().replace(/\s+/g, " "),
          numero: s ? s.textContent.trim() : null,
          sobreIcono: !!(ci && cs && cs.ve && cs.x < ci.x + ci.w && cs.x + cs.w > ci.x && cs.y < ci.y + ci.h && cs.y + cs.h > ci.y),
          visible: !!(cs && cs.ve),
        }
      })
    return {
      cabecera: caja(header),
      ubicacion: document.querySelector("[data-prueba='ubicacion-actual']")?.innerText.replace(/\s+/g, " ").trim(),
      insignias,
      desborde: document.documentElement.scrollWidth > window.innerWidth + 1,
    }
  })

const medirMapa = (p) =>
  p.evaluate(() => ({
    teselas: document.querySelectorAll(".leaflet-tile-loaded").length,
    marcadores: document.querySelectorAll(".leaflet-marker-icon, .leaflet-overlay-pane path.leaflet-interactive").length,
    // Lo que el mapa MUESTRA, sacado de las teselas cargadas (z/x/y de su
    // url): el encuadre inicial abria en medio Atlantico por los equipos
    // sin posicion dibujados en el 0,0 (11-11-2026).
    encuadre: (() => {
      const zxy = [...document.querySelectorAll("img.leaflet-tile-loaded")]
        .map((i) => i.src.match(/\/(\d+)\/(\d+)\/(\d+)(?:@2x)?\.(?:png|jpg|webp)/))
        .filter(Boolean).map((m) => m.slice(1).map(Number))
      if (!zxy.length) return null
      const lon = (x, z) => (x / 2 ** z) * 360 - 180
      const lat = (y, z) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** z))) * 180) / Math.PI
      const z = Math.max(...zxy.map((v) => v[0]))
      const de = zxy.filter((v) => v[0] === z)
      return {
        z,
        oeste: lon(Math.min(...de.map((v) => v[1])), z), este: lon(Math.max(...de.map((v) => v[1])) + 1, z),
        norte: lat(Math.min(...de.map((v) => v[2])), z), sur: lat(Math.max(...de.map((v) => v[2])) + 1, z),
      }
    })(),
    contadores: [...document.querySelectorAll("[data-prueba^='contador-']")].map((c) => c.innerText.replace(/\s+/g, " ").trim()),
    solapas: [...document.querySelectorAll("[role='tab'], [data-prueba^='solapa-']")].map((s) => {
      const r = s.getBoundingClientRect()
      return { texto: s.innerText.replace(/\s+/g, " ").trim(), ve: r.width > 0 }
    }).filter((s) => s.ve),
  }))

// ── ESCRITORIO 1.440 ───────────────────────────────────────────────
{
  const { ctx, p } = await contexto(1440, 900)
  await ir(p, "activos")
  const c = await medirComun(p), m = await medirMapa(p)
  await p.screenshot({ path: `${SALIDA}/escritorio-flota.png` })
  anota(`escritorio · Flota: cabecera ${Math.round(c.cabecera.h)} px, «${c.ubicacion}»`)
  anota(`  mapa: ${m.teselas} teselas, ${m.marcadores} vehiculos; contadores ${m.contadores.join(" | ")}`)
  anota(`  solapas: ${m.solapas.map((s) => s.texto).join(" | ")}`)
  anota(`  insignias: ${c.insignias.map((i) => `${i.nombre} -> ${i.numero} ${i.sobreIcono ? "sobre el icono" : "FUERA del icono"}`).join(" ; ")}`)
  assert.ok(m.teselas > 0 && m.marcadores > 0, "escritorio: el mapa carga con vehiculos")
  const e = m.encuadre
  anota(`  encuadre: z${e.z}, lon ${e.oeste.toFixed(1)} a ${e.este.toFixed(1)}, lat ${e.sur.toFixed(1)} a ${e.norte.toFixed(1)}`)
  // Chile continental va de -17,5 a -56 de latitud y de -76 a -66 de
  // longitud; el encuadre tiene que estar sobre eso y no llegar a Africa.
  // Leaflet carga teselas de MAS alrededor de lo visible, asi que los
  // bordes exageran: se mide el CENTRO.
  const centro = { lon: (e.oeste + e.este) / 2, lat: (e.norte + e.sur) / 2 }
  anota(`  centro del mapa: lat ${centro.lat.toFixed(1)}, lon ${centro.lon.toFixed(1)}`)
  assert.ok(centro.lon > -80 && centro.lon < -64 && centro.lat < -15 && centro.lat > -57,
    "escritorio: el mapa abre sobre Chile, no sobre el Atlantico")
  assert.ok(c.insignias.length > 0 && c.insignias.every((i) => i.sobreIcono), "escritorio: las insignias estan sobre su icono")
  // El contador de Sin reporte tiene que decir lo mismo que la API. Hasta
  // el 11-11-2026 nunca aparecia para un usuario de empresa: se pedia con
  // «company-company-001» y el 403 se callaba.
  const esperado = await p.evaluate(async (empresa) => {
    const r = await fetch(`/api/offline?companyId=${empresa}&resumen=1`, { credentials: "include" })
    return r.ok ? (await r.json()).requiereRevision : `HTTP ${r.status}`
  }, EMPRESA)
  const sinReporte = c.insignias.find((i) => /sin reporte/i.test(i.nombre))
  anota(`  sin reporte: la API dice ${esperado}, el menu muestra ${sinReporte ? sinReporte.numero : "nada"}`)
  if (typeof esperado === "number" && esperado > 0) {
    assert.ok(sinReporte, "escritorio: el contador de Sin reporte aparece")
    assert.equal(sinReporte.numero, esperado > 99 ? "99+" : String(esperado), "escritorio: Sin reporte cuenta lo que dice la API")
  }
  assert.ok(m.solapas.length >= 4 && m.solapas.every((s) => /[A-Za-zÁ-ú]{3}/.test(s.texto)), "escritorio: las solapas llevan nombre")
  // LA BIBLIOTECA ES UNA SOLA (20-11-2026): la pantalla Informes, entrando
  // por el MENU, y la solapa Informes de Flota muestran la misma, con los
  // mismos informes. En Flota el buscador es el de su cabecera.
  await ir(p, "activos")
  await p.locator("[data-prueba='riel-informes']:visible, a[href$='/informes']:visible").first().click()
  await p.waitForURL(/\/informes/, { timeout: 20000 })
  await p.locator("[data-prueba='biblioteca-informes'] article").first().waitFor({ timeout: 30000 })
  const enInformes = await p.evaluate(() => ({
    ejecutar: [...document.querySelectorAll("[data-prueba='biblioteca-informes'] button")].filter((b) => b.innerText.trim() === "Ejecutar").length,
    buscador: document.querySelectorAll("[data-prueba='biblioteca-informes'] input[type=search]").length,
  }))
  await ir(p, "activos")
  await p.locator("main button", { hasText: "Informes" }).first().click()
  await p.locator("[data-prueba='biblioteca-informes'] article").first().waitFor({ timeout: 30000 })
  await p.waitForTimeout(800)
  const enFlota = await p.evaluate(() => ({
    ejecutar: [...document.querySelectorAll("[data-prueba='biblioteca-informes'] button")].filter((b) => b.innerText.trim() === "Ejecutar").length,
    buscador: document.querySelectorAll("[data-prueba='biblioteca-informes'] input[type=search]").length,
    activos: document.querySelector("[data-prueba='biblioteca-activos']")?.innerText.trim() || "",
  }))
  await p.screenshot({ path: `${SALIDA}/escritorio-flota-informes.png` })
  anota(`escritorio · biblioteca: Informes (menú) ${enInformes.ejecutar} informes, Flota ${enFlota.ejecutar}; buscador propio ${enInformes.buscador}/${enFlota.buscador}; «${enFlota.activos}»`)
  assert.ok(enInformes.ejecutar > 0 && enInformes.ejecutar === enFlota.ejecutar, "la misma biblioteca, con los mismos informes, en las dos")
  assert.equal(enInformes.buscador, 1, "Informes tiene su buscador")
  assert.equal(enFlota.buscador, 0, "en Flota el buscador es el de su cabecera")
  assert.match(enFlota.activos, /Genera información operativa de \d+ activos?/, "Flota dice para cuántos activos genera")

  await ir(p, "informes")
  const t = await p.evaluate(() => ({
    tarjetas: document.querySelectorAll("main article").length,
    eventos: [...document.querySelectorAll("main article")].some((a) => /^\s*eventos\s*$/im.test(a.innerText)),
  }))
  await p.screenshot({ path: `${SALIDA}/escritorio-informes.png` })
  anota(`escritorio · Informes: ${t.tarjetas} tarjetas, rotulo «Eventos»: ${t.eventos ? "SI" : "no"}`)
  assert.ok(t.tarjetas > 0 && !t.eventos, "escritorio: informes sin el rotulo vacio")
  // La bandeja de alertas (paquete 4): se mira, no se atiende -- atender
  // es un POST y el recorrido lo aborta.
  // LA BANDEJA DE SEBASTIAN DESDE EL 19-11-2026, y se entra POR EL MENU
  // (el riel): 20 por pagina por defecto, la lista se desplaza en su panel
  // y a 1.440 se ven al menos 5 grupos sin desplazar.
  await ir(p, "activos")
  const menuAl = p.locator("[data-prueba='riel-alertas']").first()
  const destinoAl = await menuAl.getAttribute("href")
  await menuAl.click()
  await p.waitForURL(/\/alertas/, { timeout: 20000 })
  await p.locator("[data-prueba='cuenta-bandeja']").waitFor({ timeout: 20000 })
  await p.locator("[data-prueba='pestana-all']").click()
  await p.waitForTimeout(2500)
  const b = await p.evaluate(() => {
    const caja = document.querySelector("[data-prueba='lista-de-alertas']")?.getBoundingClientRect()
    const filas = [...document.querySelectorAll("[data-prueba^='fila-']")]
    return {
      filas: filas.length,
      aLaVista: filas.filter((f) => { const r = f.getBoundingClientRect(); return caja && r.top >= caja.top - 1 && r.bottom <= caja.bottom + 1 }).length,
      porPagina: document.querySelector("select[aria-label='Grupos por pagina']")?.value,
      cuenta: document.querySelector("[data-prueba='cuenta-bandeja']")?.innerText.replace(/\s+/g, " ").trim(),
      previa: !!document.querySelector(".bandeja-previa"),
    }
  })
  await p.screenshot({ path: `${SALIDA}/escritorio-alertas.png` })
  anota(`escritorio · Alertas desde el menu: ${destinoAl} -> ${new URL(p.url()).pathname}; «${b.cuenta}», ${b.filas} en la pagina (por pagina ${b.porPagina}), ${b.aLaVista} a la vista`)
  assert.ok(b.previa, "escritorio: el menu abre la bandeja de Sebastian")
  assert.equal(b.porPagina, "20", "escritorio: la bandeja arranca en 20 por pagina")
  assert.ok(b.aLaVista >= 5 || b.filas < 5, `escritorio: al menos 5 grupos a la vista (${b.aLaVista})`)

  // Sin reporte: la pantalla de Sebastian con nuestros datos (17-11-2026).
  // Muestra los equipos callados MAS que su umbral (6 h por defecto, el de
  // su diseño) y los que nunca reportaron; la cuenta tiene que ser la que
  // sale de la API con esa misma regla. Y se pide con «company-001», no con
  // el prefijo doble de la pantalla anterior.
  const pedidos = []
  const mirar = (req) => {
    if (/\/api\/offline/.test(req.url()) && !/resumen=1/.test(req.url())) pedidos.push(new URL(req.url()).searchParams.get("companyId"))
  }
  p.on("request", mirar)
  // DESDE EL MENU, no por la direccion (17-11-2026): el usuario veia la
  // pantalla vieja entrando por «Sin reporte» del menu mientras la
  // direccion directa mostraba la nueva.
  // Es el icono del riel (el menu cerrado), que es por donde se entra.
  await ir(p, "activos")
  const menuSR = p.locator("[data-prueba='riel-sin-reporte']").first()
  const destinoMenu = await menuSR.getAttribute("href")
  await menuSR.click()
  await p.waitForURL(/\/offline/, { timeout: 20000 })
  await p.locator(".table-pagination").first().waitFor({ timeout: 20000 })
  await p.waitForTimeout(1500)
  const vieja = await p.getByRole("button", { name: /^Detalle$/ }).count()
  const nueva = await p.getByRole("button", { name: "Revisar equipo" }).count()
  await p.screenshot({ path: `${SALIDA}/escritorio-sin-reporte-desde-menu.png` })
  anota(`escritorio · Sin reporte desde el menu: ${destinoMenu} -> ${new URL(p.url()).pathname}; «Revisar equipo» ${nueva}, «Detalle» ${vieja}`)
  assert.ok(nueva > 0 && vieja === 0, "escritorio: el menu abre la pantalla de Sebastian, no la vieja")
  const deLaApi = await p.evaluate(async (empresa) => {
    const r = await fetch(`/api/offline?companyId=${empresa}`, { credentials: "include" })
    if (!r.ok) return `HTTP ${r.status}`
    const ahora = Date.now()
    // La regla es la de la API (`sinReportar`: nunca reporto, corte de
    // alimentacion desde 30 min, o callado el umbral de la empresa), no una
    // copia aca: con «mas de 6 h» a secas daba 14 donde son 17 cuando hay
    // cortes de menos de 6 h (14-12-2026).
    void ahora
    return (await r.json()).equipos.filter((e) => e.sinReportar).length
  }, EMPRESA)
  const pie = await p.innerText(".table-pagination")
  const enPantalla = (pie.match(/de\s+(\d+)\s+equipos/) || [])[1] || "0"
  const revisar = p.getByRole("button", { name: "Revisar equipo" })
  const botones = await revisar.count()
  p.off("request", mirar)
  await p.screenshot({ path: `${SALIDA}/escritorio-sin-reporte.png` })
  anota(`escritorio · Sin reporte: la API dice ${deLaApi} (sinReportar), la pantalla ${enPantalla}; pedida con ${[...new Set(pedidos)].join(", ")}`)
  assert.equal(enPantalla, String(deLaApi), "escritorio: Sin reporte muestra los mismos equipos que la API")
  assert.ok(pedidos.length && pedidos.every((c) => c === EMPRESA), "escritorio: Sin reporte pide la empresa sin prefijo doble")
  if (botones) {
    await revisar.first().click()
    const dialogo = p.locator("dialog[open]")
    await dialogo.waitFor({ timeout: 5000 })
    // Desde la 0065 se registra de verdad, pero el verificador es
    // Visualizador: la API no se lo aceptaria, asi que no se le ofrece.
    const permisosSR = await p.evaluate(async (empresa) => {
      const r = await fetch(`/api/offline/registros?companyId=${empresa}`, { credentials: "include" })
      return r.ok ? (await r.json()).permisos : `HTTP ${r.status}`
    }, EMPRESA)
    const ofrecido = await dialogo.getByRole("button", { name: "Registrar consulta" }).count()
    anota(`escritorio · Sin reporte · Revisar equipo: la API dice registrar=${permisosSR?.registrar}; «Registrar consulta» ofrecido ${ofrecido} vez/veces`)
    assert.equal(permisosSR?.registrar, false, "escritorio: el Visualizador no puede registrar consultas")
    assert.equal(ofrecido, 0, "escritorio: «Registrar consulta» no aparece para quien no puede")
    await p.screenshot({ path: `${SALIDA}/escritorio-sin-reporte-revisar.png` })
    await dialogo.getByRole("button", { name: "Cerrar" }).last().click()
  }
  // El historial de desconexiones: se pide al abrir la solapa.
  const inicioHistorial = Date.now()
  await p.getByRole("button", { name: /Historial de desconexiones/ }).click()
  await p.waitForTimeout(2500)
  const enHistorial = ((await p.innerText(".table-pagination")).match(/de\s+(\d+)\s+equipos/) || [])[1] || "0"
  await p.screenshot({ path: `${SALIDA}/escritorio-sin-reporte-historial.png` })
  anota(`escritorio · Sin reporte · Historial: ${enHistorial} equipos con desconexiones terminadas en 30 días (lo que se pide al abrir), ${((Date.now() - inicioHistorial) / 1000).toFixed(1)} s`)

  // Conductores: la pantalla de Sebastian desde el 18-11-2026. Se entra POR
  // EL MENU (el icono del riel), que es lo que la persona usa. El
  // verificador es Visualizador, asi que ve la lista y NINGUNA accion: ni
  // alta, ni renovar, ni exportar, ni dar de baja ni eliminar.
  await ir(p, "activos")
  const menuConductores = p.locator("[data-prueba='riel-conductores']").first()
  await menuConductores.click()
  await p.waitForURL(/\/conductores$/, { timeout: 20000 })
  await p.locator(".driver-license-table").waitFor({ timeout: 20000 })
  await p.waitForTimeout(1200)
  const delApi = await p.evaluate(async (empresa) => {
    const r = await fetch(`/api/conductores?companyId=${empresa}`, { credentials: "include" })
    return r.ok ? (await r.json()).conductores.filter((c) => c.activo).length : `HTTP ${r.status}`
  }, EMPRESA)
  const deSebastian = await p.getByText("Licencias de conducir").count()
  const accionesConductores = await p.locator(
    "button[aria-label='Agregar conductor'], .driver-export-control, .driver-renew-button").count()
  const filtroDeBaja = await p.locator("select[aria-label='Filtrar licencias por vencimiento'] option[value='inactive']").count()
  await p.screenshot({ path: `${SALIDA}/escritorio-conductores.png` })
  anota(`escritorio · Conductores por el menú: ${new URL(p.url()).pathname}, pantalla de Sebastián ${deSebastian ? "sí" : "NO"}; la API dice ${delApi} activos; acciones ofrecidas al Visualizador: ${accionesConductores}; filtro «Dados de baja» ${filtroDeBaja ? "sí" : "no"}`)
  assert.ok(deSebastian, "escritorio: el menú de Conductores abre la pantalla de Sebastián")
  assert.equal(filtroDeBaja, 1, "escritorio: Conductores tiene el filtro «Dados de baja»")
  assert.equal(typeof delApi, "number", "escritorio: /api/conductores contesta")
  assert.equal(accionesConductores, 0, "escritorio: Conductores no le ofrece acciones a quien solo ve")

  // Cada plan que la API devuelve aparece en la pantalla, y la API contesta
  // los campos de las etapas sin romper los de siempre.
  const planesApi = await p.evaluate(async (e) => {
    const r = await fetch(`/api/maintenance-plans?companyId=${e}`, { credentials: "include" })
    return r.ok ? r.json() : { error: r.status }
  }, EMPRESA).catch(() => ({ error: "fetch" }))
  // MANTENCIONES ES LA PANTALLA DE SEBASTIAN DESDE EL 24-11-2026: se
  // llega POR EL MENU, y cada plan de la API se ve en su vehiculo (se abre
  // «Ver planes» de cada uno: abrir no escribe nada).
  await ir(p, "activos")
  await p.locator("[data-prueba='riel-mantenciones']").first().click()
  await p.waitForURL(/\/mantenciones$/, { timeout: 20000 })
  await p.locator("[data-prueba='mantenciones'] .maintenance-navigation-bar").waitFor({ timeout: 30000 })
  await p.waitForTimeout(1500)
  let textoMantenciones = await p.innerText("main").catch(() => "")
  const vehiculosConPlan = [...new Set((Array.isArray(planesApi) ? planesApi : []).map((x) => x.assetName).filter(Boolean))]
  for (const v of vehiculosConPlan) {
    const ver = p.locator("tr", { hasText: v }).getByRole("button", { name: /Ver planes/ }).first()
    if (await ver.count()) {
      await ver.click()
      await p.waitForTimeout(800)
      textoMantenciones += "\n" + (await p.innerText("main").catch(() => ""))
    }
  }
  await p.screenshot({ path: `${SALIDA}/escritorio-mantenciones.png` })
  const nombres = Array.isArray(planesApi) ? planesApi.map((x) => x.name) : []
  const faltan = nombres.filter((n) => !textoMantenciones.includes(n))
  // Quien solo ve no recibe acciones que la API le rechazaria.
  // Un boton de escritura VISIBLE y habilitado es una accion ofrecida. Uno
  // deshabilitado con su motivo visible (title o texto asociado) no cuenta;
  // uno deshabilitado SIN motivo es una falla igual (01-12-2026).
  const escriturasMant = await accionesOfrecidas(p, /Nuevo plan|Tipos de mantenci|Crear OT|Cerrar OT|Agregar costos|Renovar plan|Configurar plan|Agregar primer plan|Editar plan|Eliminar/i)
  anota(`escritorio · Mantenciones (por el menu): acciones de escritura ofrecidas ${escriturasMant.length}${escriturasMant.length ? ": " + escriturasMant.join(" ; ") : ""}`)
  assert.deepEqual(escriturasMant, [], "escritorio: Mantenciones no le ofrece escrituras a quien solo ve")
  anota(`escritorio · Mantenciones: la API dice ${Array.isArray(planesApi) ? planesApi.length : JSON.stringify(planesApi)} planes (${Array.isArray(planesApi) ? planesApi.map((x) => `${x.name}: ${x.status}, fuente ${x.readingOrigin}`).join("; ") : "-"}); en pantalla faltan ${faltan.length}`)
  assert.ok(Array.isArray(planesApi), "escritorio: /api/maintenance-plans contesta")
  assert.ok(Array.isArray(planesApi) && planesApi.every((x) => x.readingOrigin && x.status), "escritorio: cada plan trae su estado y su fuente")
  assert.deepEqual(faltan, [], "escritorio: Mantenciones muestra cada plan de la API")
  // El vehiculo con su nombre de Flota, nunca «Sin patente» (20-11-2026).
  assert.doesNotMatch(textoMantenciones, /Sin patente/i, "escritorio: Mantenciones no dice «Sin patente»")
  await ctx.close()
}

// ── UN INFORME CON 3 VEHICULOS TRAE 3 (01-12-2026) ─────────────────
// Kilometraje diario eligiendo exactamente 3: el pedido lleva esos 3, la
// API contesta solo esos y el PDF dice «3 vehículos». De solo lectura:
// ejecutar un informe es un GET. Hasta esa fecha traia la flota entera.
{
  const { ctx, p } = await contexto(1440, 900)
  const respuestas = []
  p.on("response", async (r) => {
    if (!/\/api\/informes\/resumen-diario\?/.test(r.url())) return
    try { respuestas.push({ url: r.url(), cuerpo: await r.json() }) } catch { /* */ }
  })
  await ir(p, "informes")
  const tarjeta = p.locator("article, div").filter({ has: p.getByText("Kilometraje diario", { exact: true }) })
    .filter({ has: p.getByRole("button", { name: "Ejecutar" }) }).last()
  await tarjeta.getByRole("button", { name: "Ejecutar" }).click()
  await p.getByText("EJECUTAR INFORME").waitFor({ timeout: 30000 })
  const casillas = p.locator('[data-prueba="casilla-vehiculo"]')
  await casillas.first().waitFor({ timeout: 30000 })
  for (let i = 0; i < 3; i += 1) await casillas.nth(i).check()
  await p.locator('[data-prueba="generar"]').click()
  await p.waitForFunction(() => {
    // «Exportar PDF» se ve desde que empieza el paso 2, DESHABILITADO hasta
    // que el informe esta listo (Ejecutar informe en dos pasos, 10-12-2026).
    const b = [...document.querySelectorAll("button")].find((x) => /^exportar pdf$/i.test(x.innerText.trim()))
    return b && !b.disabled && b.offsetParent !== null
  }, null, { timeout: 180000 })
  await p.waitForTimeout(1500)
  const ultima = respuestas.at(-1)
  const pedidos = (new URL(ultima?.url || "http://x").searchParams.get("equipos") || "").split(",").filter(Boolean)
  const traidos = new Set((ultima?.cuerpo?.dias || []).map((d) => d.device_id))
  const src = await p.$eval('iframe[title="Vista previa del PDF"]', (f) => f.getAttribute("src")).catch(() => "")
  const pdf = src ? Buffer.from(await p.evaluate(async (u) => [...new Uint8Array(await (await fetch(u.split("#")[0])).arrayBuffer())], src)).toString("latin1") : ""
  const encabezado = (pdf.match(/\d+ veh(?:\\355|í|i)culos?/g) || []).filter((m) => /^3 /.test(m)).length > 0
  anota(`escritorio · Kilometraje diario con 3 vehiculos: el pedido lleva ${pedidos.length} (${pedidos.join(",")}), la API trae ${traidos.size}, vehiculosDelInforme ${ultima?.cuerpo?.vehiculosDelInforme}, el PDF dice «3 vehículos»: ${encabezado ? "si" : "NO"}`)
  assert.equal(pedidos.length, 3, "Kilometraje: el pedido lleva los 3 elegidos")
  assert.ok(traidos.size <= 3 && [...traidos].every((d) => pedidos.includes(String(d))), "Kilometraje: la API trae solo los elegidos")
  assert.equal(ultima?.cuerpo?.vehiculosDelInforme, 3, "Kilometraje: el informe cuenta 3 vehiculos")
  assert.ok(encabezado, "Kilometraje: el encabezado del PDF dice «3 vehículos»")
  await ctx.close()
}

// ── LOS KPI DE ITINERARIOS SIGUEN AL PERIODO (10-12-2026) ──────────
// Un vehiculo, «Ayer» y despues «Esta semana»: los KPI cambian, no quedan
// «calculando», y Movimiento y Detenido son los de /api/viajes de ESE
// periodo, pedido con la empresa. Hasta esa fecha solo los atajos volvian a
// buscar y /api/viajes iba sin empresa: los dos KPI decian 0.
{
  const { ctx, p } = await contexto(1440, 900)
  const viajes = []
  p.on("response", async (r) => {
    if (!/\/api\/viajes\?/.test(r.url())) return
    try { viajes.push({ url: new URL(r.url()), cuerpo: await r.json() }) } catch { /* */ }
  })
  await ir(p, "activos")
  await p.locator('[data-prueba="solapa-itinerarios"]').click()
  await p.waitForTimeout(1200)
  await p.locator('[data-prueba="abrir-vehiculos"]').click()
  await p.waitForTimeout(600)
  // «Quitar» y despues HWFY29: el «✓» esta en el DOM aunque no este marcado.
  await p.getByRole("button", { name: "Quitar", exact: true }).click()
  await p.locator('[data-prueba^="vehiculo-"]').filter({ hasText: /HWFY29/ }).first().click()
  await p.locator('[data-prueba="abrir-vehiculos"]').click()
  // La franja delgada (29-12-2026): valor y rotulo en una linea, se leen por atributo.
  const kpi = () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll("[data-prueba='kpi-itinerario']")]
    .map((a) => [a.dataset.rotulo.toLowerCase(), a.dataset.valor])))
  const minutos = (t) => { const h = /(\d+)\s*h/.exec(t || ""); const m = /(\d+)\s*min/.exec(t || ""); return (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0) }
  const medir = async () => {
    await p.waitForTimeout(800)
    await p.locator('[data-prueba="kpi-listos"]').waitFor({ timeout: 90000 })
    await p.waitForTimeout(500)
    const k = await kpi()
    const v = viajes.at(-1)
    const r = v?.cuerpo?.resumen || []
    return { k, desde: v?.url.searchParams.get("desde"), empresa: v?.url.searchParams.get("empresa"),
      marcha: Math.round(r.reduce((t, x) => t + (x.segundosEnMarcha || 0), 0) / 60),
      detenido: Math.round(r.reduce((t, x) => t + (x.segundosDetenido || 0), 0) / 60) }
  }
  await p.getByRole("button", { name: "Ayer", exact: true }).click()
  await p.getByRole("button", { name: /^Buscar/ }).first().click()
  const ayer = await medir()
  // «Ultima semana» (los 7 dias anteriores completos) y no «Esta semana»: un
  // lunes a la mañana «Esta semana» es un rato y, con el vehiculo quieto el
  // domingo, los dos periodos daban 0 y el paso fallaba sin ningun defecto
  // (visto el 14-12-2026).
  await p.getByRole("button", { name: "Ultima semana", exact: true }).click()
  const semana = await medir()
  for (const [n, m] of [["Ayer", ayer], ["Ultima semana", semana]]) {
    anota(`escritorio · Itinerarios ${n} (desde ${m.desde}): Distancia ${m.k.distancia} · Movimiento ${m.k.movimiento} · Detenido ${m.k.detenido} · Vel. máx ${m.k["velocidad máxima"]} · API marcha ${m.marcha} min, detenido ${m.detenido} min, empresa ${m.empresa}`)
    assert.equal(m.empresa, EMPRESA, `Itinerarios ${n}: /api/viajes lleva la empresa`)
    assert.ok(Math.abs(minutos(m.k.movimiento) - m.marcha) <= 1, `Itinerarios ${n}: Movimiento = la API`)
    assert.ok(Math.abs(minutos(m.k.detenido) - m.detenido) <= 1, `Itinerarios ${n}: Detenido = la API`)
    // Con recorrido, la maxima no puede ser 0: los puntos de /api/history
    // tienen fix (el servidor filtra por el) y antes salian «Sin fix».
    if (!/^0(,0)? km$/.test(m.k.distancia || "")) assert.notEqual(m.k["velocidad máxima"], "0 km/h", `Itinerarios ${n}: la velocidad maxima no es 0 con recorrido`)
  }
  assert.notEqual(semana.desde, ayer.desde, "Itinerarios: el segundo periodo se pidio")
  // Que cambien solo se puede exigir si alguno de los dos tuvo recorrido.
  if (semana.marcha + ayer.marcha > 0) assert.notDeepEqual(semana.k, ayer.k, "Itinerarios: los KPI cambian con el periodo")

  // ── EL RESUMEN DEL DIA, CON EL MISMO VEHICULO Y PERIODO (14-12-2026) ──
  // El titulo dice el periodo y la patente, la distancia es la suma de los
  // dias de la API (la misma tabla que /api/informes/resumen-diario), y volver
  // a la pestaña con lo mismo no vuelve a pedir.
  const resumenes = []
  p.on("response", async (r) => {
    if (!/\/api\/flota\/resumen-diario\?/.test(r.url())) return
    try { resumenes.push({ url: new URL(r.url()), cuerpo: await r.json() }) } catch { /* */ }
  })
  await p.getByRole("button", { name: /Resumen del d/ }).first().click()
  await p.locator('[data-prueba="resumen-titulo"]').waitFor({ timeout: 30000 })
  await p.waitForFunction(() => !document.querySelector('[data-prueba="resumen-cargando"]'), null, { timeout: 30000 })
  const titulo = (await p.locator('[data-prueba="resumen-titulo"]').textContent()).trim()
  const distancia = await p.evaluate(() => [...document.querySelectorAll("article")].find((a) => /Distancia total/i.test(a.innerText))
    ?.innerText.split("\n").map((x) => x.trim()).filter(Boolean)[1] || "")
  const pedido = resumenes.at(-1)
  const desdeR = pedido?.url.searchParams.get("desde")
  const hastaR = pedido?.url.searchParams.get("hasta")
  const kmApi = (pedido?.cuerpo?.dias || []).reduce((t, d) => t + Number(d.km_gps || 0), 0)
  const informe = await p.request.get(`${BASE}/api/informes/resumen-diario?desde=${desdeR}&hasta=${hastaR}&empresa=${EMPRESA}&equipos=${pedido?.url.searchParams.get("equipos")}`)
  const kmInforme = informe.ok() ? ((await informe.json()).dias || []).reduce((t, d) => t + Number(d.km_gps || 0), 0) : null
  const kmPantalla = Number(distancia.replace(/[^\d,]/g, "").replace(",", ".")) || 0
  anota(`escritorio · Resumen del día: «${titulo}» · distancia ${distancia} · API ${kmApi.toFixed(1)} km · informe ${kmInforme === null ? "sin permiso" : `${kmInforme.toFixed(1)} km`}`)
  const chileno = (iso) => String(iso).split("-").reverse().join("-")
  assert.equal(desdeR, semana.desde, "Resumen del día: el mismo periodo que Itinerarios")
  // El vehiculo como en toda la plataforma (nombreDeVehiculo.js): el nombre de
  // Flota y la patente solo si existe, nunca vacio ni «Sin patente».
  const activos = await (await p.request.get(`${BASE}/api/assets?companyId=${EMPRESA}`)).json().catch(() => [])
  const lista = Array.isArray(activos) ? activos : activos.assets || activos.items || []
  const hw = lista.find((a) => /HWFY29/.test(`${a.vehiculo} ${a.patente}`)) || {}
  const nombreHw = String(hw.vehiculo || hw.nombrePantalla || hw.vehicleName || hw.nombre || hw.name || hw.imei || "").trim()
  const patenteHw = String(hw.patente || "").trim()
  const esperado = [nombreHw, patenteHw && patenteHw !== nombreHw ? patenteHw : ""].filter(Boolean).join(" · ")
  anota(`escritorio · Resumen del día: el vehiculo en Flota es «${esperado}»`)
  assert.ok(esperado, "Resumen del día: HWFY29 esta en /api/assets")
  assert.equal(titulo, `Resumen del ${chileno(desdeR)} al ${chileno(hastaR)} · ${esperado}`, "Resumen del día: el titulo dice el periodo y el vehiculo como en Flota")
  assert.doesNotMatch(titulo, /Sin patente|· $/, "Resumen del día: nunca vacio ni «Sin patente»")
  assert.ok(Math.abs(kmPantalla - kmApi) <= 1, "Resumen del día: la distancia es la suma de los dias")
  if (kmInforme !== null) assert.ok(Math.abs(kmApi - kmInforme) <= 0.1, "Resumen del día: = el informe de kilometraje")
  const pedidosAntes = resumenes.length
  await p.getByRole("button", { name: /^Itinerarios/ }).first().click()
  await p.waitForTimeout(600)
  await p.getByRole("button", { name: /Resumen del d/ }).first().click()
  await p.waitForTimeout(1500)
  assert.equal(resumenes.length, pedidosAntes, "Resumen del día: volver a la pestaña con lo mismo no pide de nuevo")
  await ctx.close()
}

// ── OFFLINE Y SIN REPORTE CONTRA LA API (11-12-2026) ───────────────
// El contador «Offline» de Flota es lo que /api/live dice `online: false`,
// y la solapa, el pie y la barra de Sin reporte son los `sinReportar` de
// /api/offline: una regla cada uno, escrita en `sin_reportar` de la API.
{
  const { ctx, p } = await contexto(1440, 900)
  const resp = []
  p.on("response", async (r) => {
    if (!/\/api\/(live|offline|assets)(\?|$)/.test(r.url())) return
    try { resp.push({ url: r.url(), cuerpo: await r.json() }) } catch { /* */ }
  })
  // Lo que llega por el socket (se conecta DESPUES de /api/live): un equipo
  // dormido que despierta entre la respuesta y la lectura del contador.
  const marcos = []
  p.on("websocket", (ws) => ws.on("framereceived", ({ payload }) => {
    try { const m = JSON.parse(String(payload)); if (m?.imei) marcos.push(m) } catch { /* */ }
  }))
  await ir(p, "activos")
  const live = [...resp].reverse().find((x) => /\/api\/live/.test(x.url))?.cuerpo || []
  await p.waitForTimeout(1500)
  const offPantalla = Number((await p.locator('[data-prueba="contador-offline"]').first().textContent()).match(/\d+/)?.[0])
  const nuncaPantalla = Number((await p.locator('[data-prueba="contador-nunca"]').first().textContent()).match(/\d+/)?.[0])
  // Lo que el navegador ACEPTA del socket (`debeAceptar`): solo lo mas nuevo
  // que lo de /api/live. Un paquete que el equipo descarga de su memoria,
  // con un instante anterior, no despierta a nadie -- y la API lo manda con
  // `online: true` igual (anotado como pendiente el 11-12-2026).
  const tsLive = new Map(live.map((x) => [String(x.imei), Date.parse(x.ts)]))
  const despiertos = new Set(marcos.filter((m) => m.online && Date.parse(m.ts) > (tsLive.get(String(m.imei)) ?? -Infinity)).map((m) => String(m.imei)))
  const viejos = marcos.filter((m) => Date.parse(m.ts) <= (tsLive.get(String(m.imei)) ?? -Infinity)).length
  // Offline es el que REPORTO alguna vez y se callo; el que nunca reporto
  // tiene su propio contador (11-12-2026).
  const offApi = live.filter((x) => x.online === false && x.ts && !despiertos.has(String(x.imei))).length
  const nuncaApi = live.filter((x) => !x.ts).length
  // LOS QUE CRUZAN EL MINUTO: /api/assets calcula al momento y /api/live sale
  // de una cache de hasta 60 s, asi que un equipo que justo pasa los 10 min
  // esta offline en una y no en la otra. Son los unicos que pueden separar
  // la pantalla de /api/live, y se dicen.
  const cuerpoAssets = [...resp].reverse().find((x) => /\/api\/assets\?/.test(x.url))?.cuerpo
  const listaAssets = Array.isArray(cuerpoAssets) ? cuerpoAssets : cuerpoAssets?.activos || cuerpoAssets?.items || []
  const offAssets = new Set(listaAssets.filter((a) => a.estado === "offline").map((a) => String(a.imei)))
  const offLive = new Set(live.filter((x) => x.online === false && x.ts).map((x) => String(x.imei)))
  const enTransito = [...new Set([...offAssets, ...offLive])].filter((i) => offAssets.has(i) !== offLive.has(i)).length
  await ir(p, "offline")
  const lista = [...resp].reverse().find((x) => /\/api\/offline\?(?!.*resumen)/.test(x.url))?.cuerpo
  const sinApi = (lista?.equipos || []).filter((e) => e.sinReportar).length
  const cortesApi = (lista?.equipos || []).filter((e) => e.sinReportar && e.clase === "corte-alimentacion").length
  const cortesPantalla = await p.locator('[data-prueba="corte-alimentacion"]').count()
  const solapa = Number((await p.getByRole("button", { name: /Equipos sin reportar/ }).first().innerText()).match(/(\d+)\s*$/)?.[1])
  const pie = Number((await p.locator("text=/Mostrando \\d+ a \\d+ de \\d+/").first().innerText()).match(/de (\d+)/)?.[1])
  const barra = await p.locator('a[aria-label^="Sin reporte"]').first().getAttribute("aria-label").catch(() => "")
  const nBarra = Number(barra?.match(/\((\d+)\)/)?.[1] ?? 0)
  anota(`escritorio · Nunca reportaron: Flota ${nuncaPantalla}, /api/live ${nuncaApi} · Cortes de alimentacion en Sin reporte: API ${cortesApi}, etiquetas en la pagina ${cortesPantalla}`)
  anota(`escritorio · Offline: Flota ${offPantalla}, /api/live ${offApi} (cruzando el minuto: ${enTransito}; por el socket ${marcos.length} paquetes, ${despiertos.size} despertaron, ${viejos} ya conocidos o anteriores) · Sin reporte: API ${sinApi} (resumen ${lista?.resumen?.sinReportar}), solapa ${solapa}, pie ${pie}, barra ${nBarra}`)
  assert.ok(Math.abs(offPantalla - offApi) <= enTransito, `Flota: el contador Offline (${offPantalla}) es lo que dice /api/live (${offApi}), salvo los ${enTransito} que cruzan el minuto`)
  assert.equal(nuncaPantalla, nuncaApi, "Flota: el contador «Nunca» es lo que dice /api/live")
  assert.equal(lista?.resumen?.sinReportar, sinApi, "Sin reporte: el resumen cuenta los marcados")
  assert.equal(solapa, sinApi, "Sin reporte: la solapa es lo que dice la API")
  assert.equal(pie, sinApi, "Sin reporte: la lista es lo que dice la API")
  assert.equal(nBarra, sinApi, "Sin reporte: el contador de la barra es lo que dice la API")
  await ctx.close()
}

// ── LA BARRA DE BUSQUEDA GLOBAL ABRE ESE VEHICULO (11-12-2026) ────────
// Desde Informes: «HWFY29» y Enter llevan a Flota con HWFY29 seleccionado
// y su fila a la vista. Hasta esa fecha «Abrir» abria el primero de la
// lista, y el vehiculo pedido se perdia al entrar a Flota desde otra pantalla.
{
  const { ctx, p } = await contexto(1440, 900)
  await ir(p, "informes")
  const caja = p.locator('[data-prueba="buscador-global"]').first()
  await caja.click()
  await caja.fill("HWFY29")
  await p.waitForTimeout(700)
  // Sin «Abrir» desde el 28-12-2026 (search-1): Enter hace lo mismo.
  await caja.press("Enter")
  await p.waitForTimeout(4000)
  const url = new URL(p.url())
  const fila = await p.evaluate(() => {
    const f = [...document.querySelectorAll("tr[data-activo-id]")].find((tr) => /fff7ed/.test(tr.className))
    if (!f) return null
    const r = f.getBoundingClientRect()
    const caja = f.closest("[class*=overflow]")?.getBoundingClientRect() || { top: 0, bottom: innerHeight }
    return { texto: f.innerText.replace(/\s+/g, " ").slice(0, 50), visible: r.top >= caja.top - 1 && r.bottom <= caja.bottom + 1 }
  })
  anota(`escritorio · Buscar «HWFY29» y Abrir: ${url.pathname}${url.search} · fila seleccionada «${fila?.texto}» a la vista: ${fila?.visible}`)
  assert.match(url.pathname, /\/activos$/, "la barra abre Flota")
  assert.match(fila?.texto || "", /HWFY29/, "queda seleccionado HWFY29 y no otro")
  assert.ok(fila?.visible, "con su fila a la vista")
  await ctx.close()
}

// ── LA TABLA DE FLOTA: DOS ACTIVOS Y «VER TODOS» (14-12-2026) ────────
// «HWFY29, BYGY90» muestra los dos y los contadores suman lo mismo; «Ver
// todos los activos» saca la busqueda y la seleccion y vuelve a la flota
// completa. Hasta esa fecha la busqueda de dos daba CERO y «Ver todos» dejaba
// la busqueda puesta.
{
  const { ctx, p } = await contexto(1440, 900)
  await ir(p, "activos")
  const buscador = p.locator('[data-prueba="buscador-flota"]').first()
  const filas = () => p.evaluate(() => [...document.querySelectorAll("main tbody tr[data-activo-id]")].map((tr) => (tr.innerText.match(/[A-Z]{4}\d{2}/) || [""])[0]))
  const contador = async (f) => Number((await p.locator(`[data-prueba="contador-${f}"]`).first().textContent()).match(/\d+/)?.[0])
  const pie = async () => (await p.locator('[data-prueba="pie-tabla-flota"]').first().innerText()).replace(/\s+/g, " ")
  const totalAntes = await pie()
  await buscador.fill("HWFY29, BYGY90")
  await p.waitForTimeout(1200)
  const dos = await filas()
  const suma = (await contador("online")) + (await contador("offline")) + (await contador("nunca"))
  await p.getByRole("button", { name: /Ver todos los activos/ }).first().click()
  await p.waitForTimeout(1800)
  const totalDespues = await pie()
  const texto = await buscador.inputValue()
  anota(`escritorio · Flota «HWFY29, BYGY90»: tabla [${dos.join(",")}], contadores suman ${suma} · «Ver todos»: «${totalDespues}» (al abrir «${totalAntes}»), buscador «${texto}»`)
  assert.deepEqual([...dos].sort(), ["BYGY90", "HWFY29"], "dos patentes: la tabla muestra las dos")
  assert.equal(suma, 2, "los contadores suman lo mismo que la tabla")
  assert.equal(texto, "", "«Ver todos» limpia el buscador")
  assert.equal(totalDespues.match(/de (\d+) activos/)?.[1], totalAntes.match(/de (\d+) activos/)?.[1], "«Ver todos» vuelve a la flota completa")
  await ctx.close()
}

// ── LO QUE LA API LE RECHAZARIA NO SE LE MUESTRA (11-11-2026) ─────
// El verificador es Visualizador: solo «view». Cada accion de esta lista
// pide un permiso que no tiene (ver `utils/auth/accionesPermitidas.js`),
// asi que no tiene que verla. Se buscan botones y enlaces VISIBLES por su
// texto o su rotulo accesible.
{
  const { ctx, p } = await contexto(1440, 900)
  const visibles = () => p.evaluate(() => {
    const ve = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden" }
    return [...document.querySelectorAll("button, a[href], [role='button'], [role='tab']")].filter(ve)
      .map((b) => [b.innerText, b.getAttribute("aria-label"), b.title].filter(Boolean).join(" | ").replace(/\s+/g, " ").trim())
  })
  const prohibidas = async (donde, patrones) => {
    const v = await visibles()
    const encontradas = v.filter((texto) => patrones.some((re) => re.test(texto)))
    anota(`sin permiso · ${donde}: ${encontradas.length ? "VE " + encontradas.join(" ; ") : "nada que no pueda usar"}`)
    assert.deepEqual(encontradas, [], `${donde}: ve acciones que la API le rechazaria`)
  }
  const texto = () => p.evaluate(() => document.querySelector("main")?.innerText || "")
  const solapa = async (nombre) => {
    await p.locator("main button", { hasText: nombre }).first().click()
    await p.waitForTimeout(2000)
  }

  await ir(p, "informes")
  await p.screenshot({ path: `${SALIDA}/sin-permiso-informes.png` })
  await p.waitForSelector("main article", { timeout: 30000 })
  await prohibidas("Informes", [/^Nuevo\b/, /^Editar\b/, /^Programar$/])
  await p.locator("main button", { hasText: "Programados" }).first().click()
  await p.waitForTimeout(1500)
  await prohibidas("Informes · Programados", [/^Nueva\b/i, /^Editar\b/i, /^Eliminar\b/i])
  await p.keyboard.press("Escape")

  await ir(p, "activos")
  await solapa("Informes")
  await prohibidas("Flota · Informes", [/^Nuevo\b/, /^Editar\b/, /Eliminar informe/, /^Programar$/])
  await solapa("Geocercas")
  await prohibidas("Flota · Geocercas", [/Nueva geocerca/, /Importar/, /Eliminar/, /^Editar\b/, /Renombrar/])
  assert.ok(!/Permite editar/.test(await texto()), "Flota · Geocercas: ninguna fila promete «Permite editar»")
  await p.screenshot({ path: `${SALIDA}/sin-permiso-geocercas.png` })

  // FLOTA (20-11-2026): «Agregar activo» pide crear, y el menú del vehículo
  // no ofrece editar ni eliminar a quien solo mira.
  await ir(p, "activos")
  await prohibidas("Flota · Activos", [/Agregar activo/])
  const filaFlota = p.locator("tbody tr[data-activo-id]").first()
  if (await filaFlota.count()) {
    await filaFlota.click({ button: "right" })
    await p.waitForTimeout(600)
    await prohibidas("Flota · menú del vehículo", [/^Editar$/, /Eliminar activo/, /Comandos/])
    await p.keyboard.press("Escape")
  }

  await ir(p, "alertas")
  await prohibidas("Alertas", [/^Las reglas$/, /Configurar reglas/i])

  // Configuracion (paquete 5): al Visualizador se le ofrece Etiquetas
  // para MIRAR. Ni crear, ni editar, ni eliminar; y Limites (que pide
  // `assets-manage:edit` para guardar) no le aparece.
  await p.goto(`${BASE}/app/${EMPRESA}/configuracion`, { waitUntil: "networkidle" }).catch(() => {})
  await p.waitForTimeout(2500)
  const destinoConfig = new URL(p.url()).pathname
  anota(`configuracion · el verificador cae en ${destinoConfig}`)
  await prohibidas("Configuración · Etiquetas", [/Nueva etiqueta/i, /Crear primera etiqueta/i, /^Editar$/, /^Eliminar$/, /Quitar de etiqueta/i])
  // LAS PANTALLAS DE SEBASTIAN DESDE EL 19-11-2026: sin la barra de
  // solapas, y a cada sección se llega por el MENÚ. Al Visualizador el menú
  // le ofrece Etiquetas (para mirar) y ninguna de las otras cuatro.
  await ir(p, "activos")
  // POR LA DIRECCION y no por el gancho: «menu-alertas» es también la
  // Bandeja de Operación.
  const seccionesOfrecidas = await p.evaluate(() =>
    ["limites", "etiquetas", "alertas", "variables", "avanzado"].filter((c) =>
      document.querySelector(`a[href$='/configuracion/${c}']`)))
  anota(`configuracion · el menú ofrece: ${seccionesOfrecidas.join(", ") || "nada"}`)
  assert.deepEqual(seccionesOfrecidas, ["etiquetas"], "al Visualizador el menú le ofrece solo Etiquetas")
  // Las secciones de Configuración están en el MENÚ abierto (no en el riel).
  await p.click("button[aria-label='Abrir menú']").catch(() => {})
  await p.waitForTimeout(800)
  // y el grupo «Configuración» viene plegado: se abre como lo haría una persona.
  await p.locator("button[aria-controls='menu-configuracion']").click().catch(() => {})
  await p.waitForTimeout(500)
  await p.locator("section[aria-label='Navegación principal'] a[href$='/configuracion/etiquetas']").first().click()
  await p.waitForURL(/\/configuracion\/etiquetas/, { timeout: 20000 })
  await p.locator(".configuration-tags").first().waitFor({ timeout: 20000 })
  await p.waitForTimeout(1500)
  const et = await p.evaluate(() => ({
    barra: document.querySelectorAll("[data-prueba^='configuracion-']").length,
    etiquetas: document.querySelectorAll(".tag-option").length,
    detalle: !!document.querySelector("[data-prueba='etiqueta-detalle']"),
  }))
  await p.screenshot({ path: `${SALIDA}/escritorio-etiquetas.png` })
  anota(`configuracion · Etiquetas desde el menú: ${et.etiquetas} etiquetas, detalle ${et.detalle ? "sí" : "no"}, barra de solapas ${et.barra ? "SÍ" : "no"}`)
  assert.equal(et.barra, 0, "Configuración ya no tiene la barra de solapas")
  assert.ok(et.detalle, "Etiquetas dibuja su lista y su detalle")
  await prohibidas("Configuración · Etiquetas (menú)", [/Nueva etiqueta/i, /^Editar$/, /^Eliminar$/, /Quitar de etiqueta/i])

  // Administracion (paquete 6): el Visualizador no tiene `users-view`
  // ni `audit-view`, y Empresas es de la cuenta de plataforma. No se le
  // ofrecen en el menu, y entrando por la URL la ruta lo saca.
  await p.click("button[aria-label='Abrir menú']").catch(() => {})
  await p.waitForTimeout(800)
  const enMenu = await p.evaluate(() =>
    [...document.querySelectorAll("aside a, nav a")].filter((a) => a.getBoundingClientRect().width > 0)
      .flatMap((a) => [a.innerText, a.getAttribute("aria-label")]).filter(Boolean)
      .map((t) => t.replace(/\s+/g, " ").trim()))
  const administra = enMenu.filter((t) => /^(Empresas|Usuarios|Auditoría)\b/.test(t))
  anota(`sin permiso · menu: ${administra.length ? "VE " + administra.join(" ; ") : "ni Empresas ni Usuarios ni Auditoría"}`)
  assert.deepEqual(administra, [], "el menu ofrece Administración a quien no la puede usar")
  await p.keyboard.press("Escape")
  for (const seccion of ["usuarios", "auditoria", "empresas"]) {
    await p.goto(`${BASE}/app/${EMPRESA}/${seccion}`, { waitUntil: "networkidle" }).catch(() => {})
    await p.waitForTimeout(2000)
    const llego = new URL(p.url()).pathname
    anota(`sin permiso · /${seccion} por la URL: termina en ${llego}`)
    assert.ok(!llego.endsWith(`/${seccion}`), `/${seccion}: la ruta deja entrar a quien no tiene el permiso`)
  }

  // El menu de un vehiculo: «Terminal» (y con el «Comandos») pide
  // `assets-manage:edit`; editar y eliminar tambien.
  await ir(p, "activos")
  await p.locator("tbody tr[data-activo-id]").first().click({ button: "right" })
  await p.waitForTimeout(700)
  const menu = await p.evaluate(() =>
    [...document.querySelectorAll("button")].filter((b) => b.getBoundingClientRect().width > 0)
      .map((b) => b.innerText.replace(/\s+/g, " ").trim()).filter(Boolean))
  const ofrecidas = menu.filter((x) => /^(Terminal|Editar|Eliminar activo|Comandos)/i.test(x))
  anota(`sin permiso · menu del vehiculo: ${ofrecidas.length ? "VE " + ofrecidas.join(" ; ") : "ni Terminal ni Editar ni Eliminar"}`)
  assert.deepEqual(ofrecidas, [], "el menu del vehiculo ofrece acciones que la API le rechazaria")
  await p.keyboard.press("Escape")

  // ── Y LO QUE SI PUEDE USAR SIGUE FUNCIONANDO ──────────────────────
  // Todo esto es lectura: si alguna pieza escribiera, el bloqueo de
  // escrituras de arriba lo haria fallar al final.
  // 1 · ejecutar un informe y ver su previa
  await ir(p, "informes")
  await p.waitForSelector("main article", { timeout: 30000 })
  await p.locator("main article", { hasText: "Kilometraje diario" }).first()
    .locator("button", { hasText: "Ejecutar" }).click()
  await p.waitForTimeout(2500)
  // «Generar · todos los vehículos (N)» del cuadro en dos pasos (10-12-2026).
  await p.locator('[data-prueba="generar"]').click()
  // 104 vehiculos y una semana tardan: se espera a que aparezca la
  // exportacion, que es lo que dice que el documento se armo.
  await p.waitForFunction(() => {
    const b = [...document.querySelectorAll("button")].find((x) => /^exportar pdf$/i.test(x.innerText.trim()))
    return b && !b.disabled && b.offsetParent !== null
  }, null, { timeout: 180000 }).catch(() => {})
  await p.waitForTimeout(1000)
  const previa = await p.evaluate(() => ({
    pdf: document.querySelectorAll("iframe, embed, object, canvas").length,
    texto: document.body.innerText,
  }))
  await p.screenshot({ path: `${SALIDA}/puede-ejecutar.png` })
  const paginas = (previa.texto.match(/(\d+) páginas/) || [])[1]
  const descarga = (await p.getByRole("button", { name: /Exportar PDF/i }).count()) > 0
  anota(`puede · ejecutar «Kilometraje diario»: ${descarga ? `sale la previa (${paginas || "?"} paginas) con su exportacion` : "NO salio la previa"}`)
  assert.ok(descarga, "el verificador puede ejecutar un informe y ver su previa")
  // 1b · LA DESCARGA (15-12-2026): un archivo por boton, que abre, nombrado
  // «Kilometraje-diario_<Empresa>_<desde>_<hasta>», con el informe adentro.
  const NOMBRE = /^Kilometraje-diario_Sinergy-Interno_\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.(pdf|xlsx)$/
  for (const formato of ["pdf", "excel"]) {
    if (formato === "excel") {
      const verExcel = p.getByRole("button", { name: /^Excel$/ })
      if (await verExcel.count()) { await verExcel.first().click(); await p.waitForTimeout(800) }
    }
    const espera = p.waitForEvent("download", { timeout: 120000 })
    await p.getByRole("button", { name: new RegExp(`^exportar ${formato}$`, "i") }).first().click()
    const d = await espera
    const nombre = d.suggestedFilename()
    const bytes = readFileSync(await d.path())
    let contenido
    if (formato === "pdf") contenido = bytes.subarray(0, 5).toString() === "%PDF-" && /Kilometraje/i.test(bytes.toString("latin1")) ? "abre y es Kilometraje diario" : "NO abre o no es el informe"
    else { try { contenido = /Kilometraje/i.test(Object.values(leerXlsx(bytes).hojas).flat(2).join("\n")) ? "abre y es Kilometraje diario" : "abre pero no es el informe" } catch (e) { contenido = `NO abre (${e.message})` } }
    anota(`puede · descargar «Kilometraje diario» en ${formato === "pdf" ? "PDF" : "Excel"}: ${nombre} · ${contenido}`)
    assert.ok(NOMBRE.test(nombre), `el ${formato} se llama «${nombre}»`)
    assert.ok(contenido === "abre y es Kilometraje diario", `el ${formato}: ${contenido}`)
  }
  await p.keyboard.press("Escape")

  // 1c · ETIQUETAS BUSCA COMO FLOTA (16-12-2026): la patente de un vehiculo de
  // verdad, en minusculas, con guion y junto con otra, y dice cuantos coinciden.
  {
    const activos = await (await p.request.get(`${BASE}/api/assets?companyId=${EMPRESA}`)).json().catch(() => [])
    const lista = Array.isArray(activos) ? activos : activos.assets || []
    const patentes = [...new Set(lista.map((a) => (String(a.vehiculo || "").match(/^[A-Z]{4}\d{2}\b/) || [])[0]).filter(Boolean))]
    const [pa, pb] = patentes
    await ir(p, "configuracion/etiquetas")
    const general = p.locator('input[aria-label="Buscar etiqueta o activo"]')
    const cuantos = async (q) => { await general.fill(q); await p.waitForTimeout(500); return p.locator('[data-prueba="etiquetas-coinciden"]').innerText() }
    const r = {
      exacta: await cuantos(pa), minusculas: await cuantos(pa.toLowerCase()),
      guion: await cuantos(`${pa.slice(0, 2)}-${pa.slice(2)}`), dos: await cuantos(`${pa}, ${pb}`),
    }
    anota(`puede · Etiquetas busca «${pa}»: exacta «${r.exacta}», minúsculas «${r.minusculas}», con guion «${r.guion}», «${pa}, ${pb}» → «${r.dos}»`)
    const n = (t) => Number((t.match(/^(\d+) de/) || [])[1] ?? -1)
    assert.ok(n(r.exacta) >= 1 && n(r.minusculas) === n(r.exacta) && n(r.guion) === n(r.exacta) && n(r.dos) > n(r.exacta),
      `Etiquetas no busca como Flota: ${JSON.stringify(r)}`)
    // c · «Limpiar filtros» de Configuración: Variables es de la plataforma y
    // Alertas y reglas pide editar la flota; el verificador no los ve.
    await ir(p, "configuracion/alertas").catch(() => {})
    const limpiar = p.locator('[data-prueba="reglas-limpiar"]')
    anota(`puede · Limpiar filtros de Alertas y reglas: ${await limpiar.count() ? `${(await limpiar.isDisabled()) ? "apagado sin filtros" : "ACTIVO sin filtros"}` : "no es visible para el verificador (solo lectura)"}`)
    if (await limpiar.count()) assert.ok(await limpiar.isDisabled(), "«Limpiar» de Alertas y reglas activo sin filtros")
  }

  // 1d · EL FILTRO DE FECHA DE LA BANDEJA (16-12-2026): «Ayer» llena Desde y
  // Hasta con el dia de Chile, y la lista y la tira dicen lo mismo que la API.
  {
    const ayer = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(new Date(Date.now() - 86400000))
    await ir(p, "alertas")
    await abrirFecha(p); await p.locator("[data-prueba='bandeja-fecha']").selectOption("ayer")
    await p.waitForTimeout(2500)
    await abrirFecha(p); const desde = await p.locator("[data-prueba='bandeja-desde']").inputValue()
    await abrirFecha(p); const hasta = await p.locator("[data-prueba='bandeja-hasta']").inputValue()
    const cuenta = await p.locator("[data-prueba='cuenta-bandeja']").innerText().catch(() => "")
    const api = await (await p.request.get(`${BASE}/api/alertas/grupos?companyId=${EMPRESA}&estado=sin_atender&historicas=no&fechaDesde=${ayer}&fechaHasta=${ayer}&limite=1`)).json()
    const res = await (await p.request.get(`${BASE}/api/alertas/resumen?companyId=${EMPRESA}&fechaDesde=${ayer}&fechaHasta=${ayer}`)).json()
    const tira = await p.locator("[data-prueba='tira-sin-iniciar']").innerText()
    const enLista = Number(((cuenta.match(/([\d.]+) alertas?/) || [])[1] || "-1").replace(/\./g, ""))
    anota(`puede · Bandeja «Ayer» (${ayer}): Desde ${desde}, Hasta ${hasta}, lista «${cuenta.split("\n")[0]}» y API ${api.alertas_total} alertas, tira Sin iniciar ${tira} y API ${res.conFiltro?.sinAtender}`)
    const ayerCl = `${ayer.slice(8, 10)}-${ayer.slice(5, 7)}-${ayer.slice(0, 4)}`
    assert.ok(desde === ayerCl && hasta === ayerCl, `«Ayer» no llenó Desde/Hasta con ${ayerCl} (dd-mm-aaaa)`)
    assert.equal(enLista, api.alertas_total, "la lista de la bandeja no dice lo que la API con el mismo filtro")
    assert.equal(Number(tira.replace(/\./g, "")), res.conFiltro?.sinAtender, "la tira no sigue al filtro")
  }

  // 2 · exportar geocercas
  await ir(p, "activos")
  await p.locator("main button", { hasText: "Geocercas" }).first().click()
  await p.waitForTimeout(1500)
  await p.locator("main button", { hasText: /^Exportar$/ }).first().click()
  await p.waitForTimeout(800)
  const exportar = await p.evaluate(() => /Exportar/.test(document.body.innerText) && !/^Importar$/m.test(document.body.innerText))
  anota(`puede · exportar geocercas: ${exportar ? "abre Exportar, sin Importar" : "NO"}`)
  assert.ok(exportar, "el verificador puede exportar geocercas, y no se le ofrece importar")
  await p.keyboard.press("Escape")

  // 3 · buscar el recorrido de hoy de un vehiculo
  await ir(p, "activos")
  await p.locator("main button", { hasText: "Itinerarios" }).first().click()
  await p.waitForTimeout(1500)
  // El recorrido de HOY del vehiculo que reporto ULTIMO, no el del primero de
  // la lista: a las 10:44 del 15-12-2026 el primero no tenia ninguna posicion
  // del dia y el paso fallaba sin ningun defecto.
  const activos = await (await p.request.get(`${BASE}/api/assets?companyId=${EMPRESA}`)).json().catch(() => [])
  const conReporte = (Array.isArray(activos) ? activos : activos.assets || []).filter((a) => a.lastReport)
    .sort((a, b) => Date.parse(b.lastReport) - Date.parse(a.lastReport))[0]
  if (conReporte) {
    await p.locator('[data-prueba="abrir-vehiculos"]').click()
    await p.waitForTimeout(500)
    await p.getByRole("button", { name: "Quitar", exact: true }).click().catch(() => {})
    await p.locator('[data-prueba^="vehiculo-"]').filter({ hasText: conReporte.vehiculo }).first().click()
    await p.locator('[data-prueba="abrir-vehiculos"]').click()
  }
  await p.locator("main button", { hasText: /^Buscar recorrido$/ }).first().click().catch(() => {})
  await p.waitForTimeout(6000)
  const recorrido = await p.evaluate(() => document.querySelectorAll("main tbody tr").length)
  await p.screenshot({ path: `${SALIDA}/puede-itinerario.png` })
  anota(`puede · buscar recorrido de ${conReporte?.vehiculo || "el primero"} (ultimo reporte ${conReporte?.lastReport || "?"}): ${recorrido} filas`)
  assert.ok(recorrido > 0, "el verificador puede ver un recorrido")

  // 4 · desplegar un grupo de alertas
  await ir(p, "alertas")
  await p.locator("[data-prueba='pestana-all']").click()
  await p.waitForTimeout(2500)
  const grupo = p.locator("[data-prueba^='fila-']", { hasText: /\d+ episodios/i }).first()
  await grupo.locator("button").first().click()
  await p.waitForTimeout(2500)
  const episodios = await p.locator("[data-prueba='episodios-del-grupo'] li").count()
  anota(`puede · abrir un grupo de alertas: ${episodios} episodios en el detalle`)
  assert.ok(episodios > 1, "el verificador puede abrir un grupo de alertas y ver sus episodios")
  await ctx.close()
}

// ── TELEFONO PARADO 390 ────────────────────────────────────────────
{
  const { ctx, p } = await contexto(390, 844)
  await ir(p, "activos")
  const c = await medirComun(p), m = await medirMapa(p)
  await p.screenshot({ path: `${SALIDA}/telefono-flota.png` })
  anota(`telefono · Flota: cabecera ${Math.round(c.cabecera.h)} px, desborde ${c.desborde ? "SI" : "no"}`)
  anota(`  solapas: ${m.solapas.map((s) => s.texto).join(" | ")}`)
  assert.ok(!c.desborde, "telefono: sin desborde lateral")
  assert.ok(m.solapas.length >= 4 && m.solapas.every((s) => /[A-Za-zÁ-ú]{3}/.test(s.texto)), "telefono: las solapas llevan nombre")
  await p.evaluate(() => document.querySelector("[data-prueba='herramientas-mapa']")?.closest("section")?.scrollIntoView({ block: "end" }))
  await p.waitForTimeout(2500)
  const m2 = await medirMapa(p)
  await p.screenshot({ path: `${SALIDA}/telefono-mapa.png` })
  anota(`  mapa: ${m2.teselas} teselas, ${m2.marcadores} vehiculos; contadores ${m2.contadores.join(" | ")}`)
  assert.ok(m2.teselas > 0 && m2.marcadores > 0, "telefono: el mapa carga con vehiculos")
  // el menu, para ver las insignias en el telefono
  await p.click("button[aria-label='Abrir menú']")
  await p.waitForTimeout(800)
  const c2 = await medirComun(p)
  await p.screenshot({ path: `${SALIDA}/telefono-menu.png` })
  anota(`  menu: ${c2.insignias.filter((i) => i.visible).map((i) => `${i.nombre} -> ${i.numero}`).join(" ; ")}`)
  await p.keyboard.press("Escape")
  await ir(p, "informes")
  const t = await p.evaluate(() => {
    const a = document.querySelector("main article")
    return { ejecutar: a ? a.querySelector("button:last-of-type").getBoundingClientRect().right : null }
  })
  await p.screenshot({ path: `${SALIDA}/telefono-informes.png` })
  await ir(p, "alertas")
  await p.screenshot({ path: `${SALIDA}/telefono-alertas.png`, fullPage: false })
  // La tira de numeros de la bandeja: en una fila de cinco «Con atraso»
  // quedaba fuera de la pantalla (11-11-2026). Ahora 3 + 2.
  const tira = await p.evaluate(() =>
    [...document.querySelectorAll(".tira-celda, .inbox-metrics > div")].map((c) => {
      const r = c.getBoundingClientRect()
      return { texto: c.innerText.replace(/\s+/g, " ").trim(), d: r.right }
    }))
  anota(`telefono · Alertas: ${tira.map((c) => c.texto).join(" | ")}`)
  assert.equal(tira.length, 5, "telefono: la tira de la bandeja tiene sus cinco numeros")
  assert.ok(tira.every((c) => c.d <= 390), "telefono: ningun numero de la bandeja queda fuera de la pantalla")
  anota(`telefono · Informes: «Ejecutar» termina en ${Math.round(t.ejecutar)} px`)
  assert.ok(t.ejecutar && t.ejecutar <= 390, "telefono: «Ejecutar» se ve entero")
  await ir(p, "offline")
  await p.locator(".table-pagination").first().waitFor({ timeout: 20000 })
  const desbordeSR = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  await p.screenshot({ path: `${SALIDA}/telefono-sin-reporte.png`, fullPage: false })
  anota(`telefono · Sin reporte: desborde ${desbordeSR} px`)
  assert.ok(desbordeSR <= 0, "telefono: Sin reporte sin desborde lateral")
  await ctx.close()
}

// ── TELEFONO ACOSTADO 844x390 ──────────────────────────────────────
{
  const { ctx, p } = await contexto(844, 390)
  for (const ruta of ["activos", "informes"]) {
    await ir(p, ruta)
    const c = await medirComun(p)
    await p.screenshot({ path: `${SALIDA}/acostado-${ruta}.png` })
    anota(`acostado · ${ruta}: cabecera ${Math.round(c.cabecera.h)} px, «${c.ubicacion}», desborde ${c.desborde ? "SI" : "no"}`)
    assert.ok(c.cabecera.h <= 72, `acostado ${ruta}: la cabecera va en una fila`)
  }
  await ctx.close()
}

// ── NOTEBOOK 1366 CON ZOOM 125 % (17-11-2026) ──────────────────────
// 1366 / 1,25 = 1.093 x 614 px. Hasta esa fecha la cabecera iba en DOS
// filas (139 px) y la tabla de Sin reporte cortaba la columna Acciones.
{
  const { ctx, p } = await contexto(1093, 614, 1.25)
  for (const ruta of ["activos", "offline"]) {
    await ir(p, ruta)
    const c = await medirComun(p)
    await p.screenshot({ path: `${SALIDA}/zoom125-${ruta}.png` })
    anota(`1366 al 125 % · ${ruta}: cabecera ${Math.round(c.cabecera.h)} px, «${c.ubicacion}», desborde ${c.desborde ? "SI" : "no"}`)
    assert.ok(c.cabecera.h <= 60, `1366 al 125 % ${ruta}: la cabecera va en una fila`)
    assert.ok(!c.desborde, `1366 al 125 % ${ruta}: sin desborde lateral`)
  }
  await ctx.close()
}

await nav.close()
anota(`escrituras bloqueadas: ${bloqueadas.length ? bloqueadas.join(", ") : "ninguna"}`)
anota(`respuestas 5xx de la API: ${fallas.length ? fallas.join(", ") : "ninguna"}`)
anota(`errores de consola: ${erroresDeConsola.length ? erroresDeConsola.join(" | ") : "ninguno"}`)
assert.deepEqual(errores, [], `errores de pagina: ${errores.join(" | ")}`)
assert.deepEqual(fallas, [], "la API no devolvio 5xx")
// ENTRAR Y MIRAR NO ESCRIBE NADA (11-11-2026): hasta esa fecha el primer
// ingreso creaba una «Vista principal» con un POST.
assert.deepEqual(bloqueadas, [], `la plataforma intento escribir: ${bloqueadas.join(", ")}`)
console.log("\n  OK: produccion verificada con sesion real")

/*
 * LA MISMA CAPTURA PARA LAS DOS PLATAFORMAS (paquete 0 del rediseño,
 * 10-11-2026). La usan `comparar_diseno.mjs` --la nuestra, sobre el
 * arnés con la API simulada de `datos.mjs`-- y `sebastian.mjs` --la de
 * Sebastián, con sus propios datos de ejemplo--. Una sola función para
 * que las dos fotos sean de la misma ruta, la misma medida y el mismo
 * momento: si cada lado tuviera la suya, compararían cosas distintas.
 *
 * Recibe `firefox` en vez de importar Playwright porque el lanzador
 * instala el paquete en el directorio de trabajo y este archivo se lee
 * desde otro: un `import` de acá no lo encontraría.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"

const LISTA = JSON.parse(readFileSync(new URL("./pantallas.json", import.meta.url)))

/**
 * @param {object} o
 * @param {object} o.firefox      el `firefox` de Playwright
 * @param {string} o.base         la URL donde se sirve el bundle
 * @param {"nuestra"|"suya"} o.lado
 * @param {string} o.salida       el directorio donde quedan los PNG
 * @param {(ctx, conSesion: boolean) => Promise<void>} o.preparar
 *        rutas y sesión de cada lado; recibe si la pantalla pide sesión
 * @param {(page) => Promise<void>} [o.entrar]  login por el formulario
 * @param {string[]} [o.solo]     claves a capturar (todas si no)
 */
export async function capturar({ firefox, base, lado, salida, preparar, entrar, solo }) {
  mkdirSync(salida, { recursive: true })
  const nav = await firefox.launch()
  const hechas = []
  const errores = []
  try {
    for (const [medida, viewport] of Object.entries(LISTA.medidas)) {
      for (const conSesion of [true, false]) {
        const pantallas = LISTA.pantallas.filter((x) =>
          !x.sinSesion === conSesion && (!solo?.length || solo.includes(x.clave)))
        if (!pantallas.length) continue
        const ctx = await nav.newContext({ viewport, locale: "es-CL", timezoneId: "America/Santiago" })
        await preparar(ctx, conSesion)
        const p = await ctx.newPage()
        p.on("pageerror", (e) => errores.push(`${medida} ${p.url()}: ${e.message}`))
        if (conSesion && entrar) await entrar(p)
        for (const x of pantallas) {
          // `networkidle` no llega nunca en una pantalla que consulta cada
          // pocos segundos (la bandeja), y la foto salia de la pantalla
          // ANTERIOR. Se espera la carga y la RUTA, y si no llega se dice.
          // NUESTRA plataforma aborta a veces la navegacion siguiente
          // (`NS_BINDING_ABORTED`), con el bundle de produccion igual que
          // con el nuevo: medido el 10-11-2026. Se reintenta.
          // Pasar antes por una pagina en blanco: lo que la anterior tenia
          // en vuelo --la bandeja consulta cada pocos segundos-- se corta
          // ahi y no aborta la navegacion nueva.
          for (let intento = 1; intento <= 3; intento += 1) {
            await p.goto("about:blank").catch(() => {})
            const ok = await p.goto(base + x[lado], { waitUntil: "load" }).then(() => true, () => false)
            if (ok && new URL(p.url()).pathname === x[lado].split("?")[0]) break
            await p.waitForTimeout(500)
          }
          await p.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {})
          await p.waitForTimeout(1200)
          const ruta = new URL(p.url()).pathname
          if (!x.menu && ruta !== x[lado].split("?")[0]) {
            errores.push(`${medida} ${x.clave}: pidió ${x[lado]} y quedó en ${ruta}`)
          }
          if (x.menu) {
            await p.getByRole("button", { name: "Abrir menú", exact: true }).first().click().catch(() => {})
            await p.waitForTimeout(600)
          }
          // LOS PASOS de cada lado (13-11-2026): abrir un detalle, cambiar
          // de solapa, o --del lado de Sebastián-- cargar un dato de ejemplo
          // que su demo no trae. Si un paso falla se dice, y la foto sale
          // igual: una captura que falta no deja ver que paso.
          for (const paso of x.pasos?.[lado] || []) {
            try {
              const el = p.locator(paso.selector).first()
              if (paso.llenar !== undefined) await el.fill(paso.llenar, { timeout: 8000 })
              else await el.click({ timeout: 8000 })
              await p.waitForTimeout(paso.espera ?? 700)
            } catch (e) {
              errores.push(`${medida} ${x.clave}: el paso «${paso.selector}» falló (${e.message.split("\n")[0]})`)
            }
          }
          // LOS ESTILOS CALCULADOS (17-11-2026): la foto depende de la
          // fuente que tenga la maquina --la suya en Windows es Segoe UI, aca
          // no existe-- y el estilo calculado no. Se anotan los de cada
          // elemento con texto propio y los pares de `estilos`.
          const estilos = await p.evaluate(leerEstilos, (x.estilos || []).map((e) => ({ nombre: e.nombre, selector: e[lado] })))
            .catch((e) => ({ error: e.message }))
          writeFileSync(`${salida}/${medida}-${x.clave}.estilos.json`, JSON.stringify(estilos))
          const archivo = `${salida}/${medida}-${x.clave}.png`
          await p.screenshot({ path: archivo })
          hechas.push(archivo)
        }
        await ctx.close()
      }
    }
  } finally {
    await nav.close()
  }
  return { hechas, errores }
}

export const pantallas = LISTA

/** Lo que se compara de cada elemento. El alto es el de la caja. */
export const PROPIEDADES = [
  "fontSize", "fontWeight", "lineHeight", "letterSpacing", "textTransform", "fontStyle",
  "color", "backgroundColor", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
  "borderTopWidth", "borderTopColor", "borderTopLeftRadius", "alto",
]

// Corre DENTRO de la pagina: no puede usar nada de afuera.
function leerEstilos(explicitos) {
  const PROPS = [
    "fontFamily", "fontSize", "fontWeight", "lineHeight", "letterSpacing", "textTransform", "fontStyle",
    "color", "backgroundColor", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft",
    "borderTopWidth", "borderTopColor", "borderTopLeftRadius",
  ]
  // Su texto no lleva tildes («pagina»), y los numeros son datos.
  const norm = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/\d+([.,:]\d+)*/g, "#").replace(/[·:()]/g, " ").replace(/\s+/g, " ").trim()
  const visible = (el) => {
    const r = el.getBoundingClientRect()
    const cs = getComputedStyle(el)
    return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && cs.opacity !== "0"
  }
  const leer = (el) => {
    const cs = getComputedStyle(el)
    const o = { tag: el.tagName.toLowerCase() }
    for (const k of PROPS) o[k] = cs[k]
    o.alto = `${Math.round(el.getBoundingClientRect().height)}px`
    return o
  }
  // Solo la PANTALLA: lo de adentro del <main> y las ventanas. El menu y
  // la cabecera son de cada plataforma y se comparan aparte.
  const raiz = document.querySelector("main")
  const enPantalla = (el) => el.closest("dialog, [role=dialog], [aria-modal=true]") || (raiz && raiz.contains(el))
  const porTexto = {}
  for (const el of document.body.querySelectorAll("*")) {
    if (["SCRIPT", "STYLE", "OPTION", "TITLE"].includes(el.tagName) || el.closest("svg") || !enPantalla(el)) continue
    const propio = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(" ")
    const t = norm(propio)
    if (!t || t === "#" || t.length > 70 || !visible(el)) continue
    if (!porTexto[t]) porTexto[t] = { texto: propio.replace(/\s+/g, " ").trim().slice(0, 70), ...leer(el) }
  }
  const pares = {}
  for (const { nombre, selector } of explicitos) {
    if (!selector) continue
    let el = null
    try {
      el = [...document.querySelectorAll(selector)].find(visible) || null
    } catch { /* selector de Playwright: no aplica */ }
    pares[nombre] = el ? { texto: (el.innerText || el.value || "").replace(/\s+/g, " ").trim().slice(0, 50), ...leer(el) } : null
  }
  return { porTexto, pares }
}

/*
 * LA BARRA DE SOLAPAS, MEDIDA EN LAS TRES PANTALLAS Y A TRES ANCHOS.
 *
 * `ui/SegmentedTabs.vue` reemplazo tres copias --Flota, Configuracion y
 * Mantenciones-- que se habian ido separando solas. Esta prueba es lo
 * que impide que se vuelvan a separar: mide LA MISMA geometria en las
 * tres y exige que den lo mismo.
 *
 * Lo que fija, y por que cada cosa:
 *
 *   1. REPARTIDAS EN PARTES IGUALES. Es lo que se pidio y es lo que una
 *      prueba de clic no ve: las solapas tienen que medir lo mismo entre
 *      si y llenar el ancho de la barra. Antes `flex-1 basis-0` convivia
 *      con `max-w-[150px]`, asi que a partir de cierto ancho dejaban de
 *      crecer y quedaba medio contenedor vacio.
 *   2. LA ACTIVA CON 4 px EN LOS CUATRO LADOS. El relleno va en el
 *      contenedor, no en la solapa, porque con `px-1 pt-1` quedaba en
 *      tres lados y en el cuarto no, y la activa se veia cortada.
 *   3. EL RADIO DE ADENTRO = EL DE AFUERA MENOS EL MARGEN (12 - 4 = 8).
 *      Si no, la curva de la solapa cruza la del contenedor.
 *   4. CON NOMBRE A CUALQUIER ANCHO (10-11-2026). Cuando no entran al
 *      lado del icono, el rotulo baja DEBAJO, en letra chica, y no se
 *      corta. Hasta esa fecha quedaban los iconos solos, y el panel de
 *      Flota arranca en 380 px: el caso por defecto era una tira de
 *      dibujos sin palabras. El ancho que decide el acomodo es el de LA
 *      BARRA y no el de la pantalla, que es por lo que el componente
 *      declara su propio contenedor.
 *
 * Y guarda las capturas, que es lo que se mira cuando algo falla:
 *
 *     GUARDAR=1 SPEC=solapas.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1280, height: 900 } })
const p = await ctx.newPage()
const errores = []
p.on("pageerror", (e) => errores.push(String(e)))

await ctx.route("**/*", async (r) =>
  r.request().url().startsWith(BASE) ? r.continue() : r.abort())
await ctx.route("**/api/**", async (r) =>
  r.fulfill({ status: 200, contentType: "application/json",
              body: JSON.stringify(para(r.request().url(), r.request().postData())) }))

mkdirSync("/salida/solapas", { recursive: true })

const MARGEN = 4

/**
 * Arrastra la barra que separa el panel de flota del mapa.
 *
 * Va por `data-prueba` y no por `cursor-col-resize`: los tiradores de
 * las columnas de la tabla traen la misma clase y en el orden del DOM
 * van ANTES, asi que un `.first()` arrastraba una columna y el panel se
 * quedaba igual -- la prueba medía una tira que nunca se habia
 * ensanchado.
 */
const arrastrarPanel = async (hasta) => {
  const barra = p.locator('[data-prueba="barra-panel"]')
  const caja = await barra.boundingBox()
  await p.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2)
  await p.mouse.down()
  await p.mouse.move(hasta, caja.y + caja.height / 2, { steps: 14 })
  await p.mouse.up()
  await p.waitForTimeout(500)
}

/** La geometria de la barra: el contenedor, cada solapa y sus margenes. */
const medir = () =>
  p.evaluate(() => {
    const tira = document.querySelector(".solapas-sin-barra")
    if (!tira) return null

    const solapas = [...tira.children].filter((n) => n.tagName === "BUTTON" || n.tagName === "A")
    if (!solapas.length) return null

    const caja = tira.parentElement
    const c = caja.getBoundingClientRect()
    const borde = parseFloat(getComputedStyle(caja).borderTopWidth) || 0

    const activa = solapas.find((s) => {
      const f = getComputedStyle(s).backgroundColor
      return f !== "rgba(0, 0, 0, 0)" && f !== "transparent"
    })

    const de = (s) => {
      const r = s.getBoundingClientRect()
      const e = getComputedStyle(s)
      const visibles = [...s.querySelectorAll("span")].filter(
        (x) => getComputedStyle(x).display !== "none" && x.textContent.trim(),
      )
      const rotulo = visibles[0]?.textContent.trim().replace(/\s+/g, " ")
      // El rotulo de verdad es la hoja mas adentro: si se corta, se
      // corta ahi y no en la fila que lo envuelve.
      const hoja = visibles.find((x) => !x.querySelector("span"))
      const cortado = hoja ? hoja.scrollWidth > hoja.clientWidth + 1 : false

      return {
        rotulo: rotulo || "(solo icono)",
        cortado,
        ancho: Math.round(r.width),
        alto: Math.round(r.height),
        radio: Math.round(parseFloat(e.borderTopLeftRadius)),
        izquierda: Math.round(r.left - c.left - borde),
        derecha: Math.round(c.right - borde - r.right),
        arriba: Math.round(r.top - c.top - borde),
        abajo: Math.round(c.bottom - borde - r.bottom),
      }
    }

    return {
      anchoCaja: Math.round(c.width),
      radioCaja: Math.round(parseFloat(getComputedStyle(caja).borderTopLeftRadius)),
      solapas: solapas.map(de),
      activa: activa ? de(activa) : null,
      /* Lo que sobra DESPUES de la ultima: con las solapas repartidas
         tiene que ser el margen y nada mas. */
      sobra: Math.round(c.right - borde - solapas[solapas.length - 1].getBoundingClientRect().right),
    }
  })

const revisar = (g, nombre) => {
  console.log(`\n  ${nombre}`)
  console.log(`    contenedor ${g.anchoCaja} px, radio ${g.radioCaja} · sobra ${g.sobra} px`)
  for (const s of g.solapas) {
    console.log(
      `    ${(s.rotulo || "·").padEnd(16)} ${String(s.ancho).padStart(4)}×${s.alto} px` +
      ` · radio ${s.radio}`,
    )
  }
  console.log(
    `    activa «${g.activa.rotulo}»: ${g.activa.izquierda}/${g.activa.arriba}/` +
    `${g.activa.abajo} (izq/arriba/abajo)`,
  )

  /* 1. Repartidas en partes iguales y llenando la barra. */
  const anchos = g.solapas.map((s) => s.ancho)
  assert.ok(
    Math.max(...anchos) - Math.min(...anchos) <= 1,
    `las solapas se reparten en partes iguales (${anchos.join(", ")})`,
  )
  assert.equal(
    g.sobra, MARGEN,
    `y llenan la barra: despues de la ultima solo queda el margen, no ${g.sobra} px`,
  )

  /* 2. Misma altura y mismo radio: son la misma solapa. */
  const altos = new Set(g.solapas.map((s) => s.alto))
  assert.equal(altos.size, 1, `todas miden lo mismo de alto (${[...altos]})`)

  const radios = new Set(g.solapas.map((s) => s.radio))
  assert.equal(radios.size, 1, `y tienen el mismo radio (${[...radios]})`)

  /* 3. La activa, entera adentro, con el mismo margen arriba y abajo. */
  assert.equal(g.activa.arriba, MARGEN, `${MARGEN} px arriba`)
  assert.equal(g.activa.abajo, MARGEN, `${MARGEN} px abajo: la activa no esta cortada`)

  /* El margen lateral solo se puede exigir en la primera: en el medio,
     al lado tiene otra solapa. */
  if (g.activa.rotulo === g.solapas[0].rotulo) {
    assert.equal(g.activa.izquierda, MARGEN, `${MARGEN} px a la izquierda`)
  }

  /* 4. El radio de adentro = el de afuera menos el margen. */
  assert.equal(
    g.activa.radio, g.radioCaja - MARGEN,
    `el radio calza: ${g.radioCaja} - ${MARGEN} = ${g.radioCaja - MARGEN}, y es ${g.activa.radio}`,
  )
}

const capturar = (nombre, ancho) =>
  p.screenshot({ path: `/salida/solapas/${nombre}.png`, clip: { x: 0, y: 0, width: ancho, height: 230 } })

/** Las pantallas que comparten la barra (Flota y Mantenciones desde el 19-11-2026). */
const PANTALLAS = [
  { nombre: "flota", url: "/app/company-001/activos", recorte: 1060 },
  // Configuración ya no tiene la barra desde el 19-11-2026: la pantalla de
  // Sebastián se navega por el menú lateral.
  // Mantenciones tampoco desde el 24-11-2026: la pantalla de Sebastian trae
  // su propia barra (`.maintenance-navigation-bar`). Queda Flota, que es la
  // que usa el componente; la lista sigue siendo una lista para la proxima.
]

/*
 * Se espera LA BARRA y no un rotulo: «Activos» tambien es el nombre de
 * un filtro ESCONDIDO del buscador global, asi que `getByText` resolvia
 * a un boton invisible y la espera moria a los 20 s. Y a 380 px los
 * rotulos de la barra no se dibujan, asi que esperar uno seria esperar
 * algo que no existe.
 */
const esperarLaBarra = async () => {
  await p.locator(".solapas-sin-barra").first().waitFor({ state: "visible", timeout: 20000 })
  await p.waitForTimeout(400)
}

const geometrias = {}

/* ── 1.280 px, las tres pantallas ─────────────────────────────────── */
for (const pantalla of PANTALLAS) {
  await p.goto(`${BASE}${pantalla.url}`, { waitUntil: "networkidle" })
  await p.waitForTimeout(1800)
  await esperarLaBarra()

  /* En Flota la barra vive en el panel: se ensancha para ver los rotulos. */
  if (pantalla.nombre === "flota") await arrastrarPanel(1020)

  const g = await medir()
  assert.ok(g, `${pantalla.nombre}: la barra de solapas tiene que estar`)
  revisar(g, `${pantalla.nombre} · pantalla 1.280 px`)
  geometrias[pantalla.nombre] = g

  await capturar(`1280-${pantalla.nombre}`, pantalla.recorte)
}

/*
 * LAS TRES TIENEN QUE DAR LO MISMO. Es el motivo del componente: tres
 * copias se separan solas, y lo que se separa primero es justo esto.
 */
const firmas = Object.entries(geometrias).map(([nombre, g]) => [
  nombre,
  `alto ${g.solapas[0].alto} · radio ${g.solapas[0].radio} · caja ${g.radioCaja} · ` +
  `margen ${g.activa.arriba}/${g.activa.abajo}`,
])
console.log("\n  la misma barra en las tres:")
for (const [nombre, firma] of firmas) console.log(`    ${nombre.padEnd(16)} ${firma}`)
assert.equal(
  new Set(firmas.map(([, f]) => f)).size, 1,
  "las tres pantallas dibujan la MISMA barra: si se separan, se separó el componente",
)

/* ── 380 px: el panel de Flota con su ancho por defecto ───────────── */
//
// HAY QUE OLVIDAR EL ANCHO ARRASTRADO. `usePersistedFleetLayout` lo
// guarda en `localStorage` (`sinergy-fleet-layout`), asi que despues del
// arrastre de arriba el panel vuelve a abrirse en 996 px y esto medía
// «el ancho por defecto» sobre un panel ensanchado. Se borra la clave en
// vez de confiar en el orden de los casos: una prueba que depende de lo
// que dejo el caso anterior es una trampa para el que agregue uno.
await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" })
// La clave lleva la persona desde el 17-12-2026 (`sinergy-fleet-layout::<id>`).
await p.evaluate(() => Object.keys(window.localStorage)
  .filter((k) => k.startsWith("sinergy-fleet-layout")).forEach((k) => window.localStorage.removeItem(k)))
await p.reload({ waitUntil: "networkidle" })
await p.waitForTimeout(1800)
await esperarLaBarra()

const angosta = await medir()
revisar(angosta, "flota · panel 380 px (el ancho por defecto)")
await capturar("380-flota", 420)

assert.ok(angosta.anchoCaja < 380, `la barra entra en el panel (${angosta.anchoCaja} px)`)
assert.ok(
  angosta.solapas.every((s) => s.rotulo !== "(solo icono)"),
  `a 380 px cada solapa lleva su nombre (${angosta.solapas.map((s) => s.rotulo).join(" · ")})`,
)
assert.ok(
  angosta.solapas.every((s) => !s.cortado),
  `y ningun nombre queda cortado (${angosta.solapas.filter((s) => s.cortado).map((s) => s.rotulo).join(", ")})`,
)

/* ── 1.920 px, las tres pantallas ─────────────────────────────────── */
await p.setViewportSize({ width: 1920, height: 900 })
await p.waitForTimeout(400)
await arrastrarPanel(1600)

const ancha = await medir()
revisar(ancha, "flota · pantalla 1.920 px, panel arrastrado")
await capturar("1920-flota", 1640)

assert.ok(
  ancha.solapas[0].ancho > geometrias.flota.solapas[0].ancho,
  "al ensanchar la barra las solapas crecen con ella, en vez de dejar un hueco",
)

for (const pantalla of PANTALLAS.slice(1)) {
  await p.goto(`${BASE}${pantalla.url}`, { waitUntil: "networkidle" })
  await p.waitForTimeout(1800)
  await esperarLaBarra()
  revisar(await medir(), `${pantalla.nombre} · pantalla 1.920 px`)
  await capturar(`1920-${pantalla.nombre}`, 1920)
}

await nav.close()
assert.deepEqual(errores, [], "y ninguna deja un error de página")
console.log("\n  OK: la barra de Flota, repartida en")
console.log("      partes iguales, con 4 px de margen y radio 8, a 380, 1.280 y 1.920 px")

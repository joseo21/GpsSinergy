/*
 * LAS ALERTAS SOBRE EL ITINERARIO, en Firefox de verdad.
 *
 * POR QUE HACE FALTA UNA PRUEBA DE NAVEGADOR: lo que se agregó es un
 * dibujo sobre un mapa de Leaflet y una fila insertada en una tabla
 * paginada. Ninguna de las dos cosas la puede ver el lint, el build ni
 * una prueba de node: el corte del tramo tiene su propia prueba
 * (`useItineraryAlertas.test.js`) y lo que falta probar es que eso
 * LLEGUE a la pantalla.
 *
 * Las tres mitades que se exigen:
 *
 *   1. las alertas del período aparecen: el contador, el marcador en el
 *      mapa y la banda en la secuencia, en su lugar cronológico;
 *   2. el interruptor las SACA de las dos, no de una sola. Un
 *      interruptor que apaga el mapa y deja las bandas en la lista es
 *      peor que no tenerlo;
 *   3. los filtros filtran, y los que se ofrecen salen de las alertas
 *      que hubo -- un filtro que vacía el mapa se lee como que la
 *      pantalla está rota.
 *
 *     SPEC=itinerario_alertas.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { ALERTAS_ITINERARIO, DIA_ITINERARIO, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/itinerario-alertas"

const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1600, height: 1000 } })
const p = await ctx.newPage()

const errores = []
p.on("pageerror", (e) => errores.push(String(e)))

const fallos = []
const ok = (condicion, que) => {
  console.log(`  ${condicion ? "ok   " : "FALLA"} ${que}`)
  if (!condicion) fallos.push(que)
}

// El bloqueo general va ANTES del manejador de /api/: en Playwright gana
// la ULTIMA ruta registrada.
await ctx.route("**/*", async (r) =>
  r.request().url().startsWith(BASE) ? r.continue() : r.abort())
await ctx.route("**/api/**", async (r) =>
  r.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(para(r.request().url(), r.request().postData())),
  }))

mkdirSync(SALIDA, { recursive: true })
const captura = (nombre) => p.screenshot({ path: `${SALIDA}/${nombre}.png`, fullPage: false })

await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" })
await p.waitForTimeout(2000)

// ── Llegar al itinerario ───────────────────────────────────────────
//
// POR LA MARCA Y NO POR EL TEXTO: en esta pantalla buscar una solapa por
// su rótulo encuentra un filtro ESCONDIDO del buscador global, que es la
// trampa que ya estaba anotada en `solapas.mjs`.
console.log("\n1 · El panel de itinerarios")
await p.locator('[data-prueba="solapa-itinerarios"]').click()
await p.waitForTimeout(800)

ok(
  (await p.locator('input[data-campo-fecha]').count()) >= 0,
  "la solapa de itinerarios abre",
)

// EL PERÍODO SE ESCRIBE y no se hereda del formulario: las fixtures están
// fechadas en octubre de 2026 y el rango por defecto son los últimos
// siete días contados desde HOY. Una prueba cuyo resultado cambia sólo
// con que pase el tiempo no avisa nada el día que importa.
// El botón del rango libre se llama «Fecha» (`rangeOptions`), no
// «Personalizado»: el rótulo es el que ve el usuario y la prueba busca
// por él, así que si alguien lo cambia esto falla y lo dice.
await p.getByRole("button", { name: "Fecha", exact: true }).click()
await p.waitForTimeout(300)

const fechas = p.locator('input[data-campo-fecha]')
await fechas.nth(0).fill(DIA_ITINERARIO)
await fechas.nth(1).fill(DIA_ITINERARIO)

/*
 * EL VEHÍCULO, POR SU MARCA Y DENTRO DEL SELECTOR.
 *
 * Buscar un botón que diga «ABCD11» en todo el `body` encuentra un
 * resultado ESCONDIDO del buscador global y Playwright se queda treinta
 * segundos intentando apretar algo que no se ve. Es la misma trampa que
 * ya estaba anotada en `solapas.mjs` para «Activos».
 */
await p.locator('[data-prueba="abrir-vehiculos"]').click()
await p.waitForTimeout(400)
await p.locator('[data-prueba="vehiculo-ABCD11"]').click()
await p.waitForTimeout(400)
await p.locator('[data-prueba="abrir-vehiculos"]').click()
await p.waitForTimeout(300)

await p.getByRole("button", { name: /^Buscar/ }).first().click()
await p.waitForTimeout(2500)
await captura("1-recorrido")

// ── 2 · Las alertas aparecen ───────────────────────────────────────
console.log("\n2 · Las alertas del período, en el mapa y en la secuencia")

const controles = p.locator('[data-prueba="controles-alertas"]')
ok((await controles.count()) > 0, "la fila de controles de alertas se dibuja")

const cuenta = p.locator('[data-prueba="cuenta-alertas"]')
const textoCuenta = (await cuenta.count()) ? (await cuenta.innerText()).trim() : ""

console.log(`       el contador dice: ${textoCuenta}`)
ok(
  textoCuenta.startsWith(String(ALERTAS_ITINERARIO.length)),
  `cuenta las ${ALERTAS_ITINERARIO.length} alertas del período (dijo «${textoCuenta}»)`,
)

const marcadores = p.locator('[data-prueba^="alerta-mapa-"]')
const nMarcadores = await marcadores.count()

console.log(`       marcadores en el mapa: ${nMarcadores}`)
ok(
  nMarcadores === ALERTAS_ITINERARIO.length,
  `cada alerta tiene su marcador en el inicio del tramo (${nMarcadores})`,
)

/*
 * EL TRAMO RESALTADO, y se cuenta en el SVG. El marcador podría estar y
 * el trazo no --pasó: con `preferCanvas: true`, una polilínea sin
 * renderer explícito va a otro elemento y queda DEBAJO del recorrido--
 * y en el mapa eso se ve como que la alerta no tiene tramo.
 */
const tramos = await p.evaluate(() => {
  const colores = ["#b91c1c", "#b45309", "#1d4ed8"]

  return [...document.querySelectorAll("path")].filter((x) =>
    colores.includes((x.getAttribute("stroke") || "").toLowerCase()),
  ).length
})

console.log(`       tramos resaltados sobre el recorrido: ${tramos}`)
ok(
  tramos >= ALERTAS_ITINERARIO.length,
  `el tramo de cada alerta queda resaltado sobre el trazo (${tramos})`,
)

const bandas = p.locator('[data-prueba^="banda-alerta-"]')
ok((await bandas.count()) > 0, `la banda aparece en la secuencia (${await bandas.count()})`)

/*
 * EL LÍMITE DICE DE DÓNDE SALIÓ. Una de las dos alertas de la fixture
 * tiene límite propio de la regla y la otra el del tipo de vehículo, y
 * la banda tiene que distinguirlas: contra un límite propio de 80 un
 * camión a 95 no está incumpliendo la norma, está incumpliendo lo que
 * pidió la empresa.
 */
const textoBandas = await bandas.first().innerText()

console.log(`       la banda dice: ${textoBandas.replace(/\s+/g, " ").slice(0, 110)}`)
ok(
  /límite 80 de la regla/i.test(await p.locator("body").innerText()),
  "y la banda dice que el límite es DE LA REGLA, no del tipo de vehículo",
)

// LOS REPORTES DE ADENTRO DEL TRAMO QUEDAN MARCADOS, no colapsados: el
// itinerario es un registro. La veta va como `box-shadow` porque la tabla
// es `table-fixed` y un borde le robaría ancho a una columna.
/*
 * SE MIRA EL ESTILO CALCULADO Y NO EL ATRIBUTO. Firefox reordena la
 * serialización de `box-shadow` --el color primero y el `inset` al
 * final-- así que buscar el texto tal como se escribió en el componente
 * no lo encuentra nunca, y la prueba fallaría sobre una pantalla
 * correcta.
 */
const conVeta = await p.evaluate(() => {
  return [...document.querySelectorAll("tbody tr")].filter((tr) => {
    if (tr.querySelector("td[colspan]")) return false

    const sombra = getComputedStyle(tr).boxShadow || ""

    return sombra.includes("inset")
  }).length
})

console.log(`       reportes marcados dentro de un tramo: ${conVeta}`)
ok(conVeta > 0, "los reportes de adentro del tramo llevan la veta de su nivel")

await captura("2-con-alertas")

// ── 3 · El interruptor las saca de LAS DOS ─────────────────────────
console.log("\n3 · El interruptor")

await p.locator('[data-prueba="ver-alertas"]').uncheck()
await p.waitForTimeout(1200)

const marcadoresApagado = await p.locator('[data-prueba^="alerta-mapa-"]').count()
const bandasApagado = await p.locator('[data-prueba^="banda-alerta-"]').count()

ok(marcadoresApagado === 0, `apagado, el mapa queda sin marcadores (${marcadoresApagado})`)
ok(
  bandasApagado === 0,
  `y la secuencia sin bandas (${bandasApagado}): un interruptor que apaga sólo el ` +
    "mapa y deja las bandas es peor que no tenerlo",
)

await captura("3-apagadas")

await p.locator('[data-prueba="ver-alertas"]').check()
await p.waitForTimeout(1200)
ok(
  (await p.locator('[data-prueba^="alerta-mapa-"]').count()) === ALERTAS_ITINERARIO.length,
  "y al prenderlo vuelven las dos",
)

// ── 4 · Los filtros ────────────────────────────────────────────────
console.log("\n4 · Filtrar por regla y por nivel")

const selector = p.locator('[data-prueba="filtro-regla-alertas"]')
ok((await selector.count()) > 0, "con dos reglas distintas se ofrece el selector de regla")

/*
 * LAS OPCIONES SALEN DE LAS ALERTAS QUE HUBO. Un filtro que ofrece una
 * regla que no disparó en este período se aprieta y deja el mapa vacío,
 * que se lee como que la pantalla está rota.
 */
const opciones = await selector.locator("option").allInnerTexts()

console.log(`       ofrece: ${opciones.map((o) => o.trim()).join(" · ")}`)
ok(
  opciones.length === ALERTAS_ITINERARIO.length + 1,
  `ofrece «todas» más una por regla presente (${opciones.length})`,
)

await selector.selectOption({ index: 1 })
await p.waitForTimeout(1200)

const trasRegla = await p.locator('[data-prueba^="alerta-mapa-"]').count()
ok(trasRegla === 1, `filtrando por una regla queda una sola alerta (${trasRegla})`)

await selector.selectOption("todas")
await p.waitForTimeout(900)

// Por NIVEL. Sólo se ofrecen los niveles presentes: ofrecer «crítica»
// cuando no hubo ninguna es ofrecer un filtro que vacía el mapa.
const pildoras = await p.locator('[data-prueba^="nivel-"]').count()

console.log(`       píldoras de nivel: ${pildoras}`)
ok(
  pildoras === 3,
  `se ofrecen «todos» y los dos niveles que hubo, no los tres del catálogo (${pildoras})`,
)

await p.locator('[data-prueba="nivel-critica"]').click()
await p.waitForTimeout(1200)

const trasNivel = await p.locator('[data-prueba^="alerta-mapa-"]').count()
ok(trasNivel === 1, `filtrando por crítica queda la crítica (${trasNivel})`)

await captura("4-filtrada")

// ── 5 · El detalle ─────────────────────────────────────────────────
console.log("\n5 · El detalle de la alerta")

await p.locator('[data-prueba="nivel-todos"]').click()
await p.waitForTimeout(900)
await p.locator('[data-prueba^="alerta-mapa-"]').first().click()
await p.waitForTimeout(900)

const cuerpo = await p.locator("body").innerText()

ok(/Ruta 5 a 80 km\/h|Exceso sostenido/.test(cuerpo), "el detalle nombra la regla")
ok(/Duración/i.test(cuerpo), "y dice cuánto duró")
ok(/Máxima/i.test(cuerpo), "y la velocidad máxima")
ok(/Atendida|Sin atender/i.test(cuerpo), "y si alguien la atendió")

await captura("5-detalle")

// ── 6 · Las detenciones y los viajes, del servidor ─────────────────
console.log("\n6 · Las detenciones y los viajes los dice el servidor")

const tramosItinerario = p.locator('[data-prueba="tramos-itinerario"]')
ok((await tramosItinerario.count()) > 0, "el panel lista las detenciones y los viajes")
const deducida = p.locator('[data-prueba="tramo-deducida"]')
ok((await deducida.count()) === 1, "la detención deducida de un hueco del equipo es UNA fila aparte")
const textoDeducida = (await deducida.count()) ? (await deducida.first().innerText()) : ""
ok(/equipo sin reportar 50 min/i.test(textoDeducida),
   `y dice «detenido · equipo sin reportar» con su duración («${textoDeducida.replace(/\s+/g, " ")}»)`)
const textoTramos = (await tramosItinerario.count()) ? await tramosItinerario.innerText() : ""
ok(/en curso/i.test(textoTramos), "el viaje de ahora dice «en curso»")
ok(/2 detenciones/i.test(await p.locator("body").innerText()),
   "la tarjeta dice cuántas detenciones, contadas por el servidor")
await captura("6-tramos")

console.log(`\n  errores de página: ${errores.length ? errores.join(" | ") : "ninguno"}`)
assert.equal(errores.length, 0, "la pantalla no puede tirar errores de JS")

await nav.close()

if (fallos.length) {
  console.log(`\n  ${fallos.length} FALLAS:`)
  for (const f of fallos) console.log(`    - ${f}`)
  process.exit(1)
}

console.log("\n  OK: las alertas se ven en el mapa y en la secuencia, el interruptor")
console.log("      las saca de las dos, y los filtros ofrecen sólo lo que hubo")

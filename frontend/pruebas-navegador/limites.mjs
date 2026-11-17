/*
 * LÍMITES Y AVANZADO: que cada cosa esté donde le toca.
 *
 * Hasta el 15-10-2026 «Límites» tenía ONCE campos y sólo dos eran
 * decisiones del cliente: la velocidad máxima por tipo y los litros por
 * hora con el motor detenido. Los otros nueve --el margen con que se
 * cierra una excursión, los cuatro de cargas y caídas, los dos de falla
 * de ignición-- salieron de medir esta flota, y un cliente que los mueve
 * no configura su operación: cambia lo que dice un informe de cadena de
 * frío.
 *
 * Por eso la prueba mira las DOS pantallas y, sobre todo, mira que los
 * ajustes avanzados NO estén en la del cliente. Una prueba que sólo
 * mirara que Avanzado dibuja pasaría igual si los campos quedaran
 * duplicados en Límites.
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"
import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1440, height: 1100 } })
const p = await ctx.newPage()
const errores = []
p.on("pageerror", (e) => errores.push(String(e)))

await ctx.route("**/*", async (r) =>
  r.request().url().startsWith(BASE) ? r.continue() : r.abort())
await ctx.route("**/api/**", async (r) =>
  r.fulfill({ status: 200, contentType: "application/json",
              body: JSON.stringify(para(r.request().url())) }))

mkdirSync("/salida/limites", { recursive: true })

/*
 * LAS DOS PANTALLAS TIENEN DIRECCION PROPIA desde el 20-10-2026: eran
 * solapas del panel de flota y se mudaron al menu principal. Se entra
 * por la URL -- si el guard de la ruta o la lista de secciones se
 * rompen, esto no carga -- y la primera vez se entra por la BARRA DE
 * SECCIONES, que es como se mueve alguien que ya esta en Configuracion.
 */
const abrir = async (seccion, encabezado) => {
  await p.goto(`${BASE}/app/company-001/configuracion/${seccion}`, {
    waitUntil: "networkidle",
  })
  await p.getByText(encabezado, { exact: true }).first().waitFor({ timeout: 20000 })
  await p.waitForTimeout(800)
}

/* ── 1. LÍMITES: lo que el cliente decide, y nada más ─────────────── */
await abrir("limites", "Límites de velocidad")
await p.screenshot({ path: "/salida/limites/limites.png", fullPage: true })

let texto = await p.innerText("body")
const tiene = (t) => texto.includes(t)

console.log(`  "Límites de velocidad"            : ${tiene("Límites de velocidad")}`)
console.log(`  "Consumo con el motor detenido"   : ${tiene("Consumo con el motor detenido")}`)
console.log(`  último precio visible             : ${tiene("1180") || tiene("1.180")}`)
/* Los valores de un input NO estan en innerText: se leen del campo. */
const valores = await p.$$eval("input[type=number]", (els) => els.map((e) => e.value))
console.log(`  valores en los campos            : ${JSON.stringify(valores)}`)
console.log(`  consumo propio (Auto)            : ${tiene("valor de la empresa")}`)

assert.ok(tiene("Límites de velocidad"), "el bloque de límites está")
assert.ok(
  tiene("Consumo con el motor detenido"),
  "el bloque de consumo está, con el nombre en lenguaje llano",
)
/*
 * DESDE EL 11-11-2026 ES LISTA Y DETALLE (paquete 5): los valores se leen
 * en la LISTA de tipos y un solo campo edita el elegido. Lo que se exige
 * es lo mismo: que se vean el limite propio del bus y los consumos.
 */
texto = await p.innerText("body")
assert.ok(/\b100\b/.test(texto), "el límite propio del bus se muestra en la lista")
await p.locator("[data-prueba='limites-pestana-consumo']").click()
await p.waitForTimeout(300)
texto = await p.innerText("body")
assert.ok(texto.includes("3.49") && texto.includes("1.2"), "y los consumos por tipo, en su pestaña")
assert.ok(tiene("1180") || texto.includes("1180"), "con el último precio usado")
await p.locator("[data-prueba='limites-pestana-velocidad']").click()
await p.waitForTimeout(300)

/*
 * GUARDAR ES UN ACTO: escribir no guarda, marca «sin guardar» y habilita
 * Guardar y Descartar; Descartar vuelve a lo guardado.
 */
const guardar = p.locator("[data-prueba='limites-guardar']")
assert.ok(await guardar.isDisabled(), "sin cambios, Guardar está apagado")
await p.locator("[data-prueba='limite-campo']").fill("77")
await p.waitForTimeout(200)
texto = await p.innerText("body")
assert.ok(texto.includes("sin guardar"), "escribir marca el tipo como «sin guardar»")
assert.ok(!(await guardar.isDisabled()), "y habilita Guardar")
assert.ok(/Guardar 1 cambio/.test(await guardar.innerText()), "que dice cuántos cambios va a guardar")
await p.locator("[data-prueba='limite-campo']").fill("5")
await p.waitForTimeout(200)
assert.ok(await guardar.isDisabled(), "un valor fuera de rango (5 km/h) no se deja guardar")
assert.ok((await p.innerText("body")).includes("entre 10 y 200"), "y dice por qué")
await p.locator("[data-prueba='limites-descartar']").click()
await p.waitForTimeout(200)
texto = await p.innerText("body")
assert.ok(!texto.includes("sin guardar") && (await guardar.isDisabled()), "Descartar vuelve a lo guardado")
await p.screenshot({ path: "/salida/limites/limites-detalle.png", fullPage: true })

/*
 * LO QUE YA NO PUEDE ESTAR ACÁ. Son los nueve que se fueron a Avanzado,
 * buscados por el texto con que se mostraban.
 */
for (const prohibido of [
  "Equipos a revisar técnicamente",
  "Cargas de combustible y caídas de nivel",
  "Excursiones de temperatura",
  "puntos por minuto",
  "% de ralentí",
]) {
  assert.ok(
    !tiene(prohibido),
    `«${prohibido}» es un ajuste avanzado y no puede aparecer en la pantalla ` +
    "del cliente: lo mide la plataforma, no lo decide la flota",
  )
}

/* Y NINGÚN NOMBRE TÉCNICO, en ninguna de las dos pantallas. */
const TECNICOS = ["margen_vuelta_c", "falla_ralenti_pct", "caida_pts_min",
                  "dallas_temp_", "digital_input_"]
for (const t of TECNICOS) {
  assert.ok(!tiene(t), `«${t}» es un nombre técnico y no va a la vista del cliente`)
}

/* ── 2. EL AVISO DE LOS SIN TIPO deja de ser un callejón ──────────── */
assert.ok(tiene("tipo asignado"), "el aviso de vehículos sin tipo está")
await p.getByRole("button", { name: "ver cuáles son" }).click()
await p.waitForTimeout(300)
texto = await p.innerText("body")
console.log(`  lista de sin tipo                : ${tiene("Rampla sin tipo")}`)
assert.ok(
  tiene("Rampla sin tipo") && tiene("PQRS11"),
  "«ver cuáles son» tiene que nombrarlos: el aviso decía el problema y no " +
  "dejaba arreglarlo, y el tipo es la llave del único parámetro del cliente",
)

/* ── 3. AVANZADO: con su medición al lado ─────────────────────────── */
await abrir("avanzado", "Ajustes avanzados")
await p.screenshot({ path: "/salida/limites/avanzado.png", fullPage: true })

texto = await p.innerText("body")
const avanzados = await p.$$eval("input[type=number]", (els) => els.map((e) => e.value))
console.log(`  campos en Avanzado               : ${JSON.stringify(avanzados)}`)
console.log(`  dice de dónde salió el número    : ${tiene("303 excursiones")}`)
console.log(`  errores de página                : ${errores.length ? errores : "ninguno"}`)

assert.equal(
  avanzados.length, 7,
  `Avanzado tiene que mostrar los SIETE umbrales y muestra ${avanzados.length}. ` +
  "El PUT hace un UPSERT de la fila entera: uno que falte se guarda con el " +
  "valor por defecto de la columna sin que nadie se entere",
)
assert.ok(avanzados.includes("0.5"), "el margen de vuelta se muestra")
assert.ok(
  tiene("303 excursiones") && tiene("90 % a 42 % en un minuto"),
  "cada ajuste dice de qué medición salió su valor de fábrica: el que lo va " +
  "a mover tiene que ver contra qué discute",
)
assert.ok(
  tiene("Los siete en valor de fábrica"),
  "y dice si esta empresa lo cambió o usa el valor de fábrica",
)
for (const t of TECNICOS) {
  assert.ok(!tiene(t), `«${t}» tampoco acá: ni para la plataforma`)
}

/* ── 3. ETIQUETAS DIBUJA, Y TRAE SU PROPIO BUSCADOR ──────────────── */
//
// Es la unica de las cuatro pantallas mudadas que recibe datos de
// afuera --los activos de la empresa, las etiquetas y el permiso-- asi
// que es la unica donde la mudanza podia dejar una prop sin cablear. Y
// su buscador vivia en la cabecera del panel de flota, que no vino con
// ella: si no se hubiera repuesto, el campo no existiria y el panel
// filtraria siempre por "".
await abrir("etiquetas", "Etiquetas")
await p.screenshot({ path: "/salida/limites/etiquetas.png", fullPage: true })

const buscador = p.locator('[data-prueba="buscar-etiqueta"]')
console.log(`  buscador de etiquetas            : ${await buscador.count()}`)
assert.equal(await buscador.count(), 1, "la pantalla trae su propio buscador")

await buscador.fill("flota norte")
await p.waitForTimeout(300)
assert.equal(await buscador.inputValue(), "flota norte", "y escribe de verdad")

/* ── 4. LA BARRA DE SECCIONES LLEVA DE UNA A OTRA ────────────────── */
//
// Con cuatro pantallas de configuracion, moverse entre ellas no puede
// exigir volver a abrir el menu. Son enlaces de verdad, asi que esto
// prueba tambien que la ruta del enlace existe.
await p.locator('[data-prueba="configuracion-limites"]').click()
await p.getByText("Límites de velocidad", { exact: true }).first().waitFor({ timeout: 15000 })
console.log(`  volver a Límites por la barra     : ${p.url().endsWith("/configuracion/limites")}`)
assert.ok(
  p.url().endsWith("/configuracion/limites"),
  "la barra de secciones lleva de Avanzado a Límites sin pasar por el menú",
)

await nav.close()
assert.deepEqual(errores, [], "las dos pantallas dibujan sin errores")
console.log("\n  OK: Límites lleva lo del cliente y Avanzado lo medido, cada uno en su lugar")

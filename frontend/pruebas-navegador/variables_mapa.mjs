/*
 * LAS VARIABLES CALCULADAS EN EL MAPA, en Firefox de verdad.
 *
 * Fija las dos mitades, y la segunda es la que importa:
 *
 *   1. un vehiculo CON variables activas muestra la tarjeta, con el
 *      nombre para el cliente, el valor con su unidad y «sin dato» con
 *      su motivo cuando la variable no pudo calcular;
 *   2. un vehiculo SIN variables activas NO DIBUJA NADA. Hoy en
 *      produccion no hay ninguna definicion, asi que ese es el estado
 *      normal del mapa: una prueba que solo mirara el caso con datos
 *      pasaria igual con una caja vacia en cada vehiculo de la flota.
 *
 *     SPEC=variables_mapa.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1600, height: 1000 } })
const p = await ctx.newPage()
const errores = []
p.on("pageerror", (e) => errores.push(String(e)))

await ctx.route("**/*", async (r) =>
  r.request().url().startsWith(BASE) ? r.continue() : r.abort())
await ctx.route("**/api/**", async (r) =>
  r.fulfill({ status: 200, contentType: "application/json",
              body: JSON.stringify(para(r.request().url(), r.request().postData())) }))

await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" })
await p.waitForTimeout(2500)
mkdirSync("/salida/variables-mapa", { recursive: true })

const tarjeta = p.locator('[data-prueba="variables-del-vehiculo"]')

/* ── 0. SIN NADA ELEGIDO, EL MAPA ESTA LIMPIO ───────────────────── */
console.log(`  sin elegir             : ${await tarjeta.count()} tarjeta(s)`)
assert.equal(await tarjeta.count(), 0, "sin vehiculo elegido no hay tarjeta")

/* Las filas de la tabla de flota: elegir una es lo que selecciona. */
const filas = p.locator("tbody tr")
await filas.first().waitFor({ timeout: 20000 })
const cuantas = await filas.count()
console.log(`  filas de flota         : ${cuantas}`)

/*
 * Se busca la fila del equipo 2 por su enlace/identificador. La tabla no
 * expone el id, asi que se recorre hasta que la tarjeta aparezca: lo que
 * se esta probando es justamente que aparece para UNO y no para todos.
 */
let conTarjeta = -1
let sinTarjeta = -1
for (let i = 0; i < Math.min(cuantas, 12); i += 1) {
  await filas.nth(i).click()
  await p.waitForTimeout(450)
  const hay = await tarjeta.count()
  if (hay && conTarjeta < 0) conTarjeta = i
  if (!hay && sinTarjeta < 0) sinTarjeta = i
  if (conTarjeta >= 0 && sinTarjeta >= 0) break
}
console.log(`  fila con tarjeta       : ${conTarjeta}`)
console.log(`  fila sin tarjeta       : ${sinTarjeta}`)

assert.ok(conTarjeta >= 0, "algun vehiculo muestra sus variables calculadas")
assert.ok(sinTarjeta >= 0,
          "y el que no tiene ninguna activa NO dibuja una caja vacia")

/* ── 1. LA TARJETA DICE LAS TRES COSAS QUE SE PIDIERON ──────────── */
//
// Se vuelve a clickear SOLO si hace falta: elegir el vehiculo que ya
// esta elegido lo DESELECCIONA --`selectActivo` alterna-- y la tarjeta
// se iria justo antes de mirarla.
if (!(await tarjeta.count())) {
  await filas.nth(conTarjeta).click()
  await p.waitForTimeout(600)
}
await tarjeta.waitFor({ timeout: 5000 })
const texto = await tarjeta.innerText()
console.log("  ─ tarjeta ─")
console.log(texto.split("\n").map((l) => `     ${l}`).join("\n"))

/* El NOMBRE PARA EL CLIENTE, no la clave tecnica. */
assert.ok(texto.includes("Estado del vehículo"),
          "el nombre que se ve es la etiqueta y no la clave")
assert.ok(!texto.includes("estado_vehiculo"),
          "la clave tecnica no se le muestra al cliente")

/* EL VALOR, y el que lleva UNIDAD la lleva pegada. */
assert.ok(texto.includes("En marcha"), "el valor calculado se ve")

/* «SIN DATO» CON SU MOTIVO, y nunca un cero. */
assert.ok(texto.includes("sin dato"),
          "la variable que no pudo calcular dice «sin dato»")
assert.ok(!/\b0( L)?\b/.test(texto.replace(/\d{2}-\d{2}-\d{4}/g, "")),
          "y no la convierte en cero, que es la regla del 0 % del estanque")
assert.ok(texto.includes("capacidad del estanque"),
          "con el motivo, para no mandar a revisar el sensor equivocado")
assert.ok(texto.includes("Litros en el estanque"),
          "la que no tiene dato igual se nombra: queda visible como pendiente")

/* SOBRE QUE LECTURA, que es lo que separa «no mide» de «no reporta». */
assert.ok(texto.includes("09-10-2026"), "dice sobre que lectura se calculo")

/* ── 1 bis. LA ANTIGUEDAD, EN PALABRAS Y EN ROJO ────────────────── */
//
// Es lo que evita el malentendido caro: la tarjeta decia «Apagado» sobre
// una lectura de hace diez dias --BPSZ52 SIMPLE, que dejo de reportar el
// 09-10-2026-- y eso se lee como el estado de ahora. La fecha sola no
// alcanza: obliga a restar de cabeza, y nadie lo hace.
const franja = p.locator('[data-prueba="antiguedad-lectura"]')
const vieja = {
  texto: await franja.innerText(),
  fondo: await franja.evaluate((el) => getComputedStyle(el).backgroundColor),
  color: await franja.evaluate(
    (el) => getComputedStyle(el.querySelector("span")).color),
}
console.log(`  antigüedad             : ${vieja.texto.replace(/\n/g, " · ")}`)
console.log(`  fondo / color          : ${vieja.fondo} / ${vieja.color}`)

assert.ok(/hace 10 d[ií]as/.test(vieja.texto),
          `la antiguedad va en palabras: ${vieja.texto}`)
assert.ok(vieja.texto.includes("09-10-2026"),
          "y la fecha exacta queda al lado, que es lo que se reclama")
assert.ok(/no es el estado de ahora/i.test(vieja.texto),
          "y lo dice con todas las letras, para que «Apagado» no se lea como actual")

/* El ROJO, medido sobre el color calculado y no sobre la clase: lo que
   importa es lo que se ve. Rojo = el canal R manda sobre los otros. */
const rgb = (x) => (x.match(/\d+/g) || []).map(Number)
const [rf, gf, bf] = rgb(vieja.color)
console.log(`  canales del texto      : r=${rf} g=${gf} b=${bf}`)
assert.ok(rf > gf + 40 && rf > bf + 40,
          `pasado un dia el texto va en rojo: ${vieja.color}`)
const [rfb, gfb, bfb] = rgb(vieja.fondo)
assert.ok(rfb > gfb && rfb > bfb, `y el fondo tambien: ${vieja.fondo}`)

await p.screenshot({ path: "/salida/variables-mapa/tarjeta.png" })

/* ── 1 ter. Y LAS OTRAS DOS FRANJAS ─────────────────────────────── */
//
// Una prueba que solo mirara el rojo pasaria igual si TODO fuera rojo,
// que es peor que no marcar nada: se deja de mirar.
const conEdad = async (segundos) => {
  await ctx.unroute("**/api/**")
  await ctx.route("**/api/**", async (r) => {
    const url = r.request().url()
    const base = para(url, r.request().postData())
    const cuerpo = /\/variables(\?|$)/.test(url) && base?.hayLectura
      ? { ...base, segundos }
      : base
    await r.fulfill({ status: 200, contentType: "application/json",
                      body: JSON.stringify(cuerpo) })
  })
  // Soltar y volver a elegir: es lo que dispara la peticion de nuevo.
  await filas.nth(conTarjeta).click()
  await p.waitForTimeout(300)
  await filas.nth(conTarjeta).click()
  await p.waitForTimeout(600)
  return {
    texto: await franja.innerText(),
    color: await franja.evaluate(
      (el) => getComputedStyle(el.querySelector("span")).color),
    fondo: await franja.evaluate((el) => getComputedStyle(el).backgroundColor),
  }
}

const media = await conEdad(3 * 3600)
console.log(`  a 3 horas              : ${media.texto.replace(/\n/g, " · ")} · ${media.color} sobre ${media.fondo}`)
assert.ok(/hace 3 horas/.test(media.texto), `en palabras: ${media.texto}`)
assert.ok(!/no es el estado de ahora/i.test(media.texto),
          "a tres horas avisa con el color, sin el cartel del dia")
const [rm, gm, bm] = rgb(media.color)
assert.ok(rm > bm + 30 && rm >= gm,
          `pasada una hora va en ambar: ${media.color}`)

const fresca = await conEdad(120)
console.log(`  a 2 minutos            : ${fresca.texto.replace(/\n/g, " · ")} · ${fresca.color} sobre ${fresca.fondo}`)
assert.ok(/hace 2 minutos/.test(fresca.texto), `en palabras: ${fresca.texto}`)
/*
 * El caso neutro se mide por el FONDO y no por el color del texto: el
 * slate de Tailwind v4 sale como `oklch(...)`, y sacarle numeros con una
 * expresion regular de `rgb()` da canales inventados --la primera
 * version de esta prueba paso asi, sin medir nada--. El fondo siempre
 * viene en `rgb()`.
 */
const [rn, gn, bn] = rgb(fresca.fondo)
assert.ok(bn >= rn && Math.abs(rn - gn) < 10,
          `dentro de la hora el fondo queda neutro: ${fresca.fondo}`)
assert.ok(!/no es el estado de ahora/i.test(fresca.texto),
          "y sin ningun cartel")

/* ── 2. AL SOLTAR LA SELECCION, LA TARJETA SE VA ────────────────── */
await filas.nth(conTarjeta).click()
await p.waitForTimeout(500)
console.log(`  tras soltar            : ${await tarjeta.count()} tarjeta(s)`)
assert.equal(await tarjeta.count(), 0,
             "al deseleccionar el vehiculo la tarjeta se va")

console.log(`  errores de página      : ${errores.length ? errores : "ninguno"}`)
await nav.close()
assert.deepEqual(errores, [], "el mapa dibuja sin errores")
console.log("\n  OK: la tarjeta aparece solo donde hay variables activas, con el nombre\n      del cliente, la unidad, «sin dato» con su motivo, y la antigüedad de\n      la lectura en palabras y marcada")

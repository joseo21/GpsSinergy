/*
 * EL TERMINAL MUESTRA LAS LECTURAS GUARDADAS, Y NO INVENTA NINGUNA.
 *
 * Las dos mitades del arreglo del 26-10-2026, y las dos necesitan un
 * navegador de verdad:
 *
 *   1. al abrirlo aparecen las ultimas lecturas guardadas, CON SU HORA
 *      REAL. Antes no pedia nada: su unica fuente eran los pulsos del
 *      WebSocket, que solo se agregan con el modal abierto, asi que la
 *      primera linea llegaba con el proximo paquete del vehiculo --para
 *      46 de los 101 equipos de produccion eso era esperar minutos,
 *      horas o para siempre--;
 *   2. no aparece NINGUNA linea fabricada. `createSimulatedHistory`
 *      inventaba siete: un «TCP connected», un reporte con
 *      `(GpsValid=True)` escrito a mano y un «Tracker accepted command»
 *      de un comando que nadie mando. El terminal no parecia lento:
 *      parecia estar mostrando datos.
 *
 * Se abre el terminal del Camión 2, que en la fixture NO esta reportando
 * --sus lecturas son de hace tres dias-- porque es el unico caso donde
 * una lectura guardada se distingue de un pulso en vivo.
 *
 *     SPEC=terminal.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const SALIDA = "/salida/terminal"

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

await ctx.route("**/*", async (r) =>
  r.request().url().startsWith(BASE) ? r.continue() : r.abort())
await ctx.route("**/api/**", async (r) =>
  r.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(para(r.request().url(), r.request().postData())),
  }))

mkdirSync(SALIDA, { recursive: true })
const captura = (n) => p.screenshot({ path: `${SALIDA}/${n}.png` })

await p.goto(`${BASE}/app/company-001/activos`, { waitUntil: "networkidle" })
await p.waitForTimeout(2500)

// ── 1 · Abrir el terminal del equipo que NO reporta ────────────────
console.log("\n1 · Se abre el terminal del Camión 2 (no reporta hace 3 días)")

const fila = p.locator("tbody tr[data-activo-id]").nth(1)
await fila.click({ button: "right" })
await p.waitForTimeout(600)

const entrada = p.getByRole("button", { name: /^Terminal$/i }).first()
ok((await entrada.count()) > 0, "el menú del vehículo ofrece Terminal")
await entrada.click()
await p.waitForTimeout(2000)

// El campo de comandos ya no se muestra desde el 20-11-2026 («Comandos» no
// esta conectado): el terminal abierto se reconoce por su ventana.
const modal = p.locator('[data-prueba="terminal"]').first()
ok((await modal.count()) > 0, "el terminal quedó abierto")

await captura("1-abierto")

// ── 2 · Las lecturas guardadas, con su hora real ───────────────────
console.log("\n2 · Las lecturas guardadas aparecen, con su hora")

const filas = p.locator("tbody tr").filter({ hasText: /PULSE|km\/h/ })
const cuantas = await filas.count()

console.log(`       filas de telemetría dibujadas: ${cuantas}`)
ok(cuantas >= 4, `aparecen las cuatro lecturas precargadas (${cuantas})`)

/*
 * LA HORA ES LA DE LA LECTURA Y NO LA DE AHORA, que es exactamente lo
 * que hacia `createSimulatedHistory`: estampaba sus lineas inventadas
 * con la hora actual. Las lecturas de la fixture son de hace tres dias,
 * asi que su FECHA no puede ser la de hoy.
 */
const hoy = new Date()
const dd = String(hoy.getDate()).padStart(2, "0")
const mm = String(hoy.getMonth() + 1).padStart(2, "0")
const cuerpo = await p.locator("body").innerText()

ok(
  !cuerpo.includes(`${dd}-${mm}-${hoy.getFullYear()}`) ||
    /hace 3 días|hace 2 días/.test(cuerpo),
  "las líneas no están estampadas con la fecha de hoy",
)

// ── 3 · Y SE DICE que la última lectura es vieja ───────────────────
console.log("\n3 · El aviso de que esto no es el estado de ahora")

ok(
  /hace 3 días|hace 2 días/.test(cuerpo),
  "el terminal dice hace cuánto fue la última lectura",
)
ok(
  /no reporta/i.test(cuerpo),
  "y que esto no es lo que está pasando ahora",
)

// ── 4 · Ninguna línea fabricada ────────────────────────────────────
console.log("\n4 · Ninguna línea inventada")

const inventadas = [
  "TCP connected",
  "command queued by server",
  "CommandResult=OK",
  "Tracker accepted command",
  "getgps",
]

for (const frase of inventadas) {
  ok(!cuerpo.includes(frase), `no aparece «${frase}»`)
}

/*
 * `(GpsValid=True)` iba ESCRITO A MANO en el reporte fabricado, asi que
 * su presencia es la firma del fabricante. La fixture trae una lectura
 * SIN fix a proposito: el terminal la tiene que mostrar igual --es un
 * registro de paquetes-- y por eso no puede decir que todas tienen fix.
 */
ok(!cuerpo.includes("GpsValid=True"), "no aparece el «(GpsValid=True)» escrito a mano")
ok(/Sin fix/i.test(cuerpo), "y la lectura sin fix se muestra, que es para lo que existe")

await captura("4-sin-inventos")

// ── 5 · Sin errores de consola ─────────────────────────────────────
console.log("\n5 · La consola")
ok(errores.length === 0, `sin errores de página (${errores.length})`)
errores.forEach((e) => console.log(`       ${e}`))

await nav.close()

console.log()
if (fallos.length) {
  console.log(`FALLO: ${fallos.length} problema(s)`)
  fallos.forEach((f) => console.log(`  - ${f}`))
  process.exit(1)
}
console.log("OK")

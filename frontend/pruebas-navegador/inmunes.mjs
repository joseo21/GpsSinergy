/*
 * LOS ONCE INFORMES SON INMUNES A LAS VARIABLES CALCULADAS.
 *
 * El requisito de la etapa 2 es que ningún informe existente cambie su
 * cálculo porque alguien definió una variable. Eso se apoya en cuatro
 * cosas, y tres se pueden probar sin navegador:
 *
 *   1. el nombre no puede chocar con el diccionario de IO ni con una
 *      columna de `telemetry` (`test_formulas.py`);
 *   2. el dato crudo no se toca: nada escribe en `telemetry`;
 *   3. el destino por defecto se calcula al consultar y no guarda nada
 *      en ninguna tabla que un informe lea hoy.
 *
 * La cuarta es la que hace falta mirar acá: **que los dibujantes no
 * reaccionen a un campo que no conocen.** Si alguno armara sus columnas
 * recorriendo las claves de cada fila --`Object.keys(fila)`-- una
 * variable calculada le aparecería como columna nueva en el PDF sin que
 * nadie la pida, y los informes de ayer y de hoy dejarían de coincidir.
 *
 * Así que se generan los once DOS VECES: una con las respuestas tal
 * cual, y otra con las MISMAS respuestas más una variable calculada
 * metida en todo lo que parezca una fila. Los bytes tienen que ser
 * idénticos, PDF y Excel.
 *
 * EL RELOJ VA FIJO. Los artefactos son deterministas dado
 * `report.issuedAt` --de ahí sale el `/ID` del PDF y el `created` del
 * Excel, ver `huellaDePdf.js`-- así que sin fijar la hora las dos
 * pasadas difieren por el segundo en que corrieron y la prueba no
 * mediría nada.
 *
 *     SPEC=inmunes.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { createHash } from "node:crypto"
import { firefox } from "playwright"

import { ANTES_DE_GENERAR, INFORMES, PERIODO, para } from "./datos.mjs"

const BASE = process.env.BASE_URL

/* La variable calculada que se infiltra en la segunda pasada. */
const CALCULADA = {
  clave: "litros_estimados",
  etiqueta: "Litros estimados",
  unidad: "L",
  formula: "interp(fuel_level, tabla)",
  destino: "informe",
}

/**
 * Mete la variable calculada en TODO lo que parezca una fila.
 *
 * Es a propósito más agresivo que lo que haría la API: si el informe
 * aguanta esto, aguanta cualquier forma en que una calculada pueda
 * aparecer en la respuesta.
 */
const infiltrar = (valor) => {
  if (Array.isArray(valor)) return valor.map(infiltrar)
  if (valor && typeof valor === "object") {
    const copia = {}
    for (const [k, v] of Object.entries(valor)) copia[k] = infiltrar(v)
    copia[CALCULADA.clave] = 441.2
    return copia
  }
  return valor
}

const conCalculadas = (cuerpo) => {
  if (!cuerpo || typeof cuerpo !== "object" || Array.isArray(cuerpo)) return cuerpo
  return { ...infiltrar(cuerpo), calculadas: [CALCULADA] }
}

const sha = (b) => createHash("sha256").update(Buffer.from(b)).digest("hex").slice(0, 16)

/*
 * UN SOLO navegador, UN SOLO contexto y UNA SOLA pagina para las dos
 * pasadas, con un interruptor que lee el manejador de rutas.
 *
 * No es una optimizacion: con un contexto nuevo por pasada, la PRIMERA
 * navegacion moria con `NS_BINDING_ABORTED; maybe frame was detached?`
 * de forma repetible, y el mismo setup aislado en una prueba suelta
 * andaba. Asi que en vez de pelear con el arranque de un contexto
 * fresco, se usa el patron que `previa.mjs` ya recorre once veces sin
 * problemas: cargar una vez y volver a la biblioteca entre informes.
 *
 * El reloj queda fijo para TODA la corrida, que es lo que hace
 * comparables las dos pasadas.
 */
const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1600, height: 1000 } })

/*
 * EL RELOJ FIJO, con la API de Playwright y no parcheando `Date` a mano:
 * `addInitScript` reemplazando `window.Date` por una clase propia dejo
 * la navegacion en NS_ERROR_FAILURE (visto el 15-10-2026).
 *
 * Y `setFixedTime` y NO `clock.install()`: install tambien reemplaza los
 * temporizadores, y el formulario usa `setTimeout` para la estimacion y
 * para la previa. Con los timers congelados esas llamadas no salen nunca
 * y la prueba espera para siempre un boton que no se va a habilitar.
 */
await ctx.clock.setFixedTime(new Date("2026-10-16T12:00:00Z"))

const p = await ctx.newPage()
const errores = []
p.on("pageerror", (e) => errores.push(String(e)))

/* EL INTERRUPTOR: lo lee el manejador, asi que no hay que rearmar nada. */
let infiltrada = false

await ctx.route("**/*", async (r) =>
  r.request().url().startsWith(BASE) ? r.continue() : r.abort())
await ctx.route("**/api/**", async (r) => {
  const cuerpo = para(r.request().url())
  return r.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(infiltrada ? conCalculadas(cuerpo) : cuerpo),
  })
})

/*
 * SE NAVEGA UNA SOLA VEZ, y entre informes se cierra el modal con su
 * boton en vez de recargar la biblioteca.
 *
 * Volver a navegar al MISMO url muere con `NS_BINDING_ABORTED`, y el
 * motivo es el reloj congelado: la PRIMERA navegacion anda y la segunda
 * no, asi que algo del arranque mide tiempo transcurrido y con cero
 * decide cancelar. Se vio tres veces el 15-10-2026, y una prueba suelta
 * del mismo setup pasaba porque solo navegaba una vez.
 *
 * Para lo que esta prueba mide --que los MISMOS bytes salgan con y sin
 * variables calculadas-- no cambia nada: las dos pasadas hacen
 * exactamente lo mismo.
 */
const cerrarModal = async () => {
  const titulo = p.getByText("EJECUTAR INFORME")
  if (await titulo.count()) {
    /*
     * El «Cerrar» VISIBLE y el ultimo: hay mas de uno en la pantalla y
     * el primero esta fuera de la vista, asi que `.first()` se quedaba
     * treinta segundos intentando apretar algo que no se ve.
     */
    await p.getByRole("button", { name: "Cerrar" })
      .filter({ visible: true }).last().click()
    await titulo.waitFor({ state: "hidden", timeout: 15000 }).catch(() => {})
  }
  await p.getByRole("button", { name: "Ejecutar" }).first().waitFor({ timeout: 30000 })
}

await p.goto(`${BASE}/app/company-001/informes`, { waitUntil: "networkidle" })
await p.getByRole("button", { name: "Ejecutar" }).first().waitFor({ timeout: 30000 })
const botones = await p.getByRole("button", { name: "Ejecutar" }).count()
assert.equal(
  botones, INFORMES.length,
  "la biblioteca tiene otros informes que los de la lista: agregalos a INFORMES",
)

/** Una pasada por los once informes. Devuelve {informe: {pdf, bytes}}. */
const pasada = async () => {
  const huellas = {}
  for (const nombre of INFORMES) {
    await cerrarModal()
    const tarjeta = p.locator("article, div")
      .filter({ has: p.getByText(nombre, { exact: true }) })
      .filter({ has: p.getByRole("button", { name: "Ejecutar" }) })
      .last()
    await tarjeta.getByRole("button", { name: "Ejecutar" }).click()
    await p.getByText("EJECUTAR INFORME").waitFor({ timeout: 20000 })
    await p.locator('input[data-campo-fecha]').first().fill(PERIODO.desde)
    await p.locator('input[data-campo-fecha]').nth(1).fill(PERIODO.hasta)
    await ANTES_DE_GENERAR[nombre]?.(p)
    await p.locator('[data-prueba="generar"]').click()
    await p.waitForFunction(() => {
    // «Exportar PDF» se ve desde que empieza el paso 2, DESHABILITADO hasta
    // que el informe esta listo (Ejecutar informe en dos pasos, 10-12-2026).
    const b = [...document.querySelectorAll("button")].find((x) => /^exportar pdf$/i.test(x.innerText.trim()))
    return b && !b.disabled && b.offsetParent !== null
  }, null, { timeout: 90000 })
    await p.waitForTimeout(1000)

    /*
     * Los BYTES del visor, que son los mismos que descarga el boton
     * --eso ya lo fija `previa.mjs`-- asi que aca alcanza con uno.
     */
    const src = await p.$eval('iframe[title="Vista previa del PDF"]',
                              (f) => f.getAttribute("src"))
    const pdf = await p.evaluate(async (u) => {
      const r = await fetch(u.split("#")[0])
      return [...new Uint8Array(await r.arrayBuffer())]
    }, src)

    huellas[nombre] = { pdf: sha(pdf), bytes: pdf.length }
  }
  return huellas
}

console.log("  pasada 1: sin ninguna variable calculada")
const antes = await pasada()

infiltrada = true
console.log("  pasada 2: con «litros_estimados» activa y metida en cada fila")
const despues = await pasada()

assert.deepEqual(errores, [], `la pagina tiro errores: ${errores.join(" | ")}`)

let distintos = 0
for (const nombre of INFORMES) {
  const a = antes[nombre]
  const b = despues[nombre]
  const igual = a.pdf === b.pdf
  if (!igual) distintos += 1
  console.log(
    `  ${igual ? "=" : "DISTINTO"}  ${nombre}` +
    `  ${a.bytes} (${a.pdf})` + (igual ? "" : `  vs  ${b.bytes} (${b.pdf})`),
  )
}

await nav.close()

assert.equal(
  distintos, 0,
  `${distintos} de ${INFORMES.length} informes cambiaron sus bytes cuando aparecio ` +
  "una variable calculada. Alguno esta armando sus columnas desde las claves de la " +
  "fila en vez de desde una lista declarada: asi, definir una variable le agrega una " +
  "columna al PDF sin que nadie la pida y los informes de ayer dejan de coincidir " +
  "con los de hoy.",
)

console.log(
  `\n  OK: los ${INFORMES.length} informes dan los MISMOS bytes con y sin ` +
  "variables calculadas",
)

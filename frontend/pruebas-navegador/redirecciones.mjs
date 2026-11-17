/*
 * LAS DIRECCIONES VIEJAS SIGUEN LLEVANDO A ALGUN LADO.
 *
 * El 20-10-2026 se mudo la configuracion de las solapas de Flota al menu
 * principal y «Reportes» paso a llamarse «Informes», con su direccion.
 * Las redirecciones son del ROUTER, asi que no se ven con un `curl`: la
 * API contesta el mismo `index.html` para todo y el que decide es el
 * navegador. Sin esta prueba, lo unico que verifica el requisito es
 * acordarse de probarlo a mano.
 *
 * Las cuatro que tienen que andar, y de donde salen:
 *
 *   /app/<e>/reportes          la biblioteca, que la gente tiene
 *                              guardada en el navegador
 *   /reportes                  su forma sin empresa
 *   /app/<e>/configuracion     una direccion recortada a mano
 *   /configuracion[/<x>]       lo mismo sin empresa
 *
 * Las tres ultimas las resuelve el GUARD y no un `redirect` estatico,
 * porque cual es la primera seccion ABIERTA depende de los permisos: un
 * administrador de empresa cae en Limites y uno que solo puede ver cae
 * en Etiquetas.
 *
 *     SPEC=redirecciones.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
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

/*
 * La sesion simulada es administrador de plataforma, asi que la primera
 * seccion abierta es Limites. Para un usuario de empresa sin
 * `assets-manage` seria Etiquetas, y eso lo prueba
 * `useConfiguracionSections.test.js` sin navegador.
 */
const CASOS = [
  ["/app/company-001/reportes", "/app/company-001/informes"],
  ["/reportes", "/informes"],
  ["/app/company-001/configuracion", "/app/company-001/configuracion/limites"],
  ["/configuracion", "/app/company-001/configuracion/limites"],
  ["/configuracion/variables", "/app/company-001/configuracion/variables"],
  ["/app/company-001/configuracion/avanzado", "/app/company-001/configuracion/avanzado"],
]

for (const [desde, esperado] of CASOS) {
  await p.goto(`${BASE}${desde}`, { waitUntil: "networkidle" })
  await p.waitForTimeout(900)

  const final = new URL(p.url()).pathname
  console.log(`  ${desde.padEnd(42)} -> ${final}`)
  assert.equal(final, esperado, `«${desde}» tiene que llevar a «${esperado}»`)

  /* Y no alcanza con la URL: la pantalla tiene que estar dibujada. */
  const dibujo = await p.evaluate(() => {
    const t = document.body.innerText
    return {
      configuracion: t.toUpperCase().includes("CONFIGURACIÓN"),
      informes: t.toUpperCase().includes("BIBLIOTECA DE INFORMES"),
    }
  })

  const esConfiguracion = esperado.includes("/configuracion/")
  assert.ok(
    esConfiguracion ? dibujo.configuracion : dibujo.informes,
    `y la pantalla de destino tiene que dibujar (${JSON.stringify(dibujo)})`,
  )
}

/*
 * LA PALABRA TIENE DOS SIGNIFICADOS Y SOLO UNO SE RENOMBRO, asi que no
 * alcanza con buscar «reporte» en la pantalla: la primera version de
 * esta prueba fallo justamente por «Sin reporte» del menu, que es
 * CORRECTO -- un equipo no manda informes, reporta.
 *
 * Entonces se miden las dos mitades: que el DOCUMENTO no se llame mas
 * «reporte», y que lo que manda el equipo SIGA llamandose asi.
 */
await p.goto(`${BASE}/app/company-001/informes`, { waitUntil: "networkidle" })
await p.waitForTimeout(900)
const texto = (await p.innerText("body")).toUpperCase()

for (const vieja of ["BIBLIOTECA DE REPORTES", "BUSCAR REPORTE", "ORDENAR REPORTES",
                     "SIN REPORTES ENCONTRADOS"]) {
  assert.ok(!texto.includes(vieja), `«${vieja}» es el documento: ahora se llama informe`)
}
assert.ok(texto.includes("BIBLIOTECA DE INFORMES"), "y la biblioteca ya lo dice")
console.log("  el documento ya no dice «reporte»       : sí")

assert.ok(
  texto.includes("SIN REPORTE"),
  "y «Sin reporte» SIGUE siendo «reporte»: es el paquete que manda el equipo, "
  + "no un documento. «Equipos sin informe» no significa nada",
)
console.log("  «Sin reporte» (el paquete) intacto      : sí")

await nav.close()
assert.deepEqual(errores, [], "y ninguna redireccion deja un error de página")
console.log("\n  OK: las direcciones viejas llevan a las nuevas, y la pantalla dibuja")

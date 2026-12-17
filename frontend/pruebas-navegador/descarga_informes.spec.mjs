/**
 * EL BOTON DE EXPORTAR, APRETADO EN FIREFOX DE VERDAD.
 *
 * Las pruebas de node cubren la logica, pero el defecto del 05-10-2026
 * --EXPORTAR PDF no hacia NADA en Firefox: ni consola, ni peticion, ni
 * archivo-- aparecio en el navegador, y en el navegador hay que verlo
 * caer. Esta abre el BUNDLE CONSTRUIDO en Firefox, genera los cuatro
 * informes y aprieta los dos botones como una persona. Falla si algun
 * archivo no baja, si baja vacio, si no tiene la firma de su formato o
 * si la pantalla muestra el aviso rojo de error.
 *
 * La API va simulada (`datos.mjs`) y TODO lo que no sea del servidor
 * local se aborta: el bundle lleva horneada la URL de produccion y una
 * prueba no puede pegarle a produccion. Lo que se prueba es el camino
 * del clic a la descarga; el bundle es el real, sin tocar.
 */

import { strict as assert } from "node:assert"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { firefox } from "playwright"

import { ANTES_DE_GENERAR, INFORMES, PERIODO, para } from "./datos.mjs"

const BASE = process.env.BASE_URL || "http://localhost:4178"
const EMPRESA = "company-001"

/* Los informes de servidor, por el titulo de su tarjeta en la
 * biblioteca. La lista vive en `datos.mjs`, compartida con la prueba de
 * la vista previa. */

const FIRMA = { PDF: "%PDF", Excel: "PK" }

async function main() {
  const descargas = mkdtempSync(join(tmpdir(), "descargas-"))
  const navegador = await firefox.launch()
  const contexto = await navegador.newContext({
    acceptDownloads: true,
    viewport: { width: 1920, height: 1200 },
  })
  const pagina = await contexto.newPage()

  const errores = []
  const fugas = []
  const consola = []
  pagina.on("pageerror", (e) => errores.push(String(e)))
  /* Los `Error` no se serializan solos: hay que evaluarlos en la pagina
   * o el diagnostico dice "error: Error" y no sirve para nada. */
  pagina.on("console", async (m) => {
    const partes = []
    for (const a of m.args()) {
      try {
        partes.push(await a.evaluate((v) =>
          v instanceof Error ? `${v.name}: ${v.message}` : String(v)))
      } catch { partes.push(m.text()) }
    }
    consola.push(`${m.type()}: ${partes.join(" | ")}`)
  })

  /* Si algo falla, dejar VER la pantalla en vez de un timeout pelado. */
  globalThis.__diagnostico = async (etiqueta) => {
    try {
      await pagina.screenshot({ path: `/salida/fallo-${etiqueta}.png`, fullPage: true })
      const botones = await pagina.evaluate(() =>
        [...document.querySelectorAll("button")].map((b) => ({
          texto: (b.textContent || "").trim().slice(0, 40),
          nombre: b.getAttribute("aria-label") || "",
          deshabilitado: b.disabled,
          visible: !!(b.offsetWidth || b.offsetHeight),
        })),
      )
      writeFileSync(`/salida/fallo-${etiqueta}.txt`,
        (await pagina.innerText("body")) +
        "\n\n--- botones ---\n" + JSON.stringify(botones, null, 1) +
        "\n\n--- consola ---\n" + consola.join("\n"))
    } catch { /* la pagina ya no esta */ }
  }

  /*
   * El orden importa: en Playwright gana la ULTIMA ruta registrada, asi
   * que el bloqueo general va primero y el de la API despues.
   */
  await contexto.route("**/*", async (r) => {
    const url = r.request().url()
    if (url.startsWith(BASE)) return r.continue()
    fugas.push(url)
    return r.abort()
  })

  await contexto.route("**/api/**", async (r) => {
    await r.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(para(r.request().url())),
    })
  })

  await pagina.goto(`${BASE}/app/${EMPRESA}/informes`, { waitUntil: "networkidle" })
  await pagina.getByRole("button", { name: "Ejecutar" }).first().waitFor({ timeout: 30000 })

  const resultados = []

  const exportar = async (informe, formato) => {
    /*
     * El selector de formato solo aparece con los dos habilitados. Si
     * estuviera uno solo, el boton ya seria de ese formato.
     */
    const selector = pagina.getByRole("button", { name: formato, exact: true })
    if (await selector.count()) {
      await selector.first().click()
      await pagina.waitForTimeout(400)
    }

    const boton = pagina.getByRole("button", { name: new RegExp(`^exportar ${formato}$`, "i") })
    await boton.waitFor({ state: "visible", timeout: 30000 })
    await boton.scrollIntoViewIfNeeded()

    const arranque = Date.now()
    const esperaDescarga = pagina.waitForEvent("download", { timeout: 60000 })
    await boton.click()
    const descarga = await esperaDescarga
    const tardanza = Date.now() - arranque

    const destino = join(descargas, `${resultados.length}-${descarga.suggestedFilename()}`)
    await descarga.saveAs(destino)
    const bytes = readFileSync(destino)

    const aviso = pagina.locator('[data-prueba="error-de-descarga"]')
    const texto = (await aviso.count()) ? (await aviso.first().innerText()).trim() : ""

    resultados.push({
      informe,
      formato,
      archivo: descarga.suggestedFilename(),
      bytes: bytes.length,
      firma: bytes.subarray(0, 4).toString("latin1"),
      ms: tardanza,
      aviso: texto,
    })
  }

  for (const informe of INFORMES) {
    // La tarjeta de ESTE informe, y su propio boton Ejecutar.
    const tarjeta = pagina
      .locator("article, div")
      .filter({ has: pagina.getByText(informe, { exact: true }) })
      .filter({ has: pagina.getByRole("button", { name: "Ejecutar" }) })
      .last()

    await tarjeta.getByRole("button", { name: "Ejecutar" }).click()

    /*
     * Que el modal ABRA es la mitad de la prueba, no un paso previo.
     * El 06-10-2026 un `watch` con `immediate: true` quedo ARRIBA de la
     * desestructuracion del composable: zona muerta temporal, el `setup`
     * lanzaba y "Ejecutar" no hacia nada en NINGUN informe. Ni el lint ni
     * las pruebas de node lo vieron --la variable existe, solo que mas
     * abajo, y nada monta el componente. Solo se ve abriendolo.
     */
    const titulo = pagina.getByText("EJECUTAR INFORME")
    await titulo.waitFor({ timeout: 20000 })

    assert.deepEqual(errores, [], `${informe}: el modal abrió sin errores de página`)

    /*
     * EL PERIODO SE ESCRIBE. Por defecto son los ultimos siete dias
     * desde HOY y las fixtures estan fechadas en el 28-09 al 09-10-2026,
     * asi que esta prueba tambien dependia del reloj: con el rango por
     * defecto fuera de los datos el informe sale con cero filas y
     * EXPORTAR queda deshabilitado. Ver `PERIODO` en `datos.mjs`.
     */
    await pagina.locator('input[data-campo-fecha]').first().fill(PERIODO.desde)
    await pagina.locator('input[data-campo-fecha]').nth(1).fill(PERIODO.hasta)
    /*
     * LO QUE EL INFORME PIDE ANTES DE GENERAR --las reglas de «Eventos de
     * reglas»--, con la MISMA tabla que usa `previa.mjs`. Sin esto
     * «Generar» queda deshabilitado y la prueba se trababa ahi desde que
     * ese informe entro al catalogo (29-10-2026): una sola lista para las
     * dos pruebas, o se separan solas.
     */
    await ANTES_DE_GENERAR[informe]?.(pagina)

    await pagina.locator('[data-prueba="generar"]').click()
    /*
     * `/^exportar/i`: el boton se VE como "EXPORTAR PDF" pero su texto en
     * el DOM es "Exportar PDF" -- las mayusculas las pone el CSS, y
     * Playwright busca sobre el texto, no sobre lo pintado.
     */
    await pagina
      .getByRole("button", { name: /^exportar/i })
      .first()
      .waitFor({ state: "visible", timeout: 90000 })

    // Que quede habilitado: deshabilitado es "todavia generando".
    await pagina.waitForFunction(
      () => {
        const b = [...document.querySelectorAll("button")].find((x) =>
          /^exportar/i.test((x.textContent || "").trim()),
        )
        return b && !b.disabled
      },
      { timeout: 90000 },
    )

    for (const formato of ["PDF", "Excel"]) await exportar(informe, formato)

    await pagina.getByRole("button", { name: "Cerrar", exact: true }).click()
    await pagina.getByText("EJECUTAR INFORME").waitFor({ state: "hidden", timeout: 15000 })
  }

  await navegador.close()

  writeFileSync("/salida/resultado.json", JSON.stringify({ resultados, errores, fugas }, null, 2))

  console.log("")
  console.log("  informe                                       formato  archivo                              bytes  firma    ms")
  for (const r of resultados) {
    console.log(
      `  ${r.informe.padEnd(44)}  ${r.formato.padEnd(7)}  ${r.archivo.slice(0, 34).padEnd(35)}${String(r.bytes).padStart(7)}  ${r.firma.padEnd(6)} ${String(r.ms).padStart(5)}`,
    )
  }
  console.log("")

  const malas = resultados.filter(
    (r) => !r.bytes || !r.firma.startsWith(FIRMA[r.formato]) || r.aviso,
  )
  for (const r of malas) {
    console.log(`  MAL: ${r.informe} ${r.formato} -> bytes=${r.bytes} firma=${JSON.stringify(r.firma)} aviso=${r.aviso}`)
  }

  assert.deepEqual(fugas, [], "ninguna peticion puede salir al host de produccion")
  // Derivado de la lista, no un 8 escrito a mano: al sumar el tercer
  // informe la prueba fallo por su propia constante, no por el producto.
  const esperadas = INFORMES.length * 2
  assert.equal(resultados.length, esperadas,
    `${esperadas} descargas: ${INFORMES.length} informes por dos formatos`)
  assert.equal(malas.length, 0, `${malas.length} descargas invalidas`)
  assert.deepEqual(errores, [], "ningun error de pagina")

  console.log(`  OK: ${resultados.length} descargas validas en Firefox real\n`)
}

main().catch(async (e) => {
  console.error("FALLO:", e.message)
  if (globalThis.__diagnostico) await globalThis.__diagnostico("final")
  process.exit(1)
})

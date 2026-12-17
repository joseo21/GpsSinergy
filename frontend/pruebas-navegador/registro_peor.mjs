/*
 * EL PEOR CASO DEL REGISTRO DE TEMPERATURA, en Firefox de verdad.
 *
 * Existe porque el 09-10-2026 el informe colgó el navegador en
 * producción --"Esta página está ralentizando Firefox", pegado en
 * "Armando el documento", paso 2 de 3-- y ninguna prueba lo vio: se
 * había probado con UN vehículo y UN día.
 *
 * Reproduce el pedido que lo colgó: 103 activos en la lista, de los
 * cuales 12 tienen sonda, y los 184.576 instantes de esa semana. El
 * volumen sale de la base, no de una estimación.
 *
 * Fija las DOS orillas del tope, que es lo que hace que el tope sirva:
 *
 *   1. la lista ofrece sólo los vehículos con sonda;
 *   2. por ARRIBA del tope el formulario avisa ANTES y no deja ejecutar
 *      --nunca más una pestaña congelada--;
 *   3. por DEBAJO del tope el informe sale, y dentro del presupuesto.
 *
 *     SPEC=registro_peor.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { firefox } from "playwright"
import { para, registroPeorCaso } from "./datos.mjs"

const BASE = process.env.BASE_URL

/*
 * EL TOPE y EL PRESUPUESTO, los dos medidos en Firefox sobre esta
 * máquina --2 vCPU compartidas con producción, más lenta que cualquier
 * notebook-- con el peor caso escalado:
 *
 *     10.213 lecturas    8,6 s
 *     51.063            14,6 s
 *    102.125            17,2 s
 *    204.246            30,3 s
 *
 * El tope del servidor son 100.000; acá se prueba a los dos lados.
 */
const TOPE = Number(process.env.TOPE || 100000)
const PRESUPUESTO_S = Number(process.env.PRESUPUESTO_S || 40)

const nav = await firefox.launch()

/** Una corrida completa: deja la pantalla con el informe pedido. */
const abrir = async (peor) => {
  const conSonda = peor.vehiculos.map((v) => ({
    deviceId: v.deviceId, vehiculo: v.vehiculo, assetType: "trailer", sondas: 2,
  }))
  /*
   * 103 activos, como la flota real: los 12 con sonda y 91 sin ella. Si
   * la lista no filtra, "Seleccionar visibles" elige los 103.
   */
  const activos = [
    ...conSonda.map((e) => ({
      id: String(e.deviceId), dbId: e.deviceId, imei: `8651240720${e.deviceId}`,
      nombre: e.vehiculo, name: e.vehiculo, companyId: "company-001", tenantId: 1,
      assetType: "trailer", tipo: "trailer", modelo: "teltonika-fmc130",
      activo: true, estado: "detenido", metadata: {}, tags: [],
    })),
    ...Array.from({ length: 91 }, (_, i) => ({
      id: String(500 + i), dbId: 500 + i, imei: `8651240730${500 + i}`,
      nombre: `Camión ${i + 1}`, name: `Camión ${i + 1}`,
      companyId: "company-001", tenantId: 1, assetType: "truck", tipo: "truck",
      modelo: "teltonika-fmc130", activo: true, estado: "detenido",
      metadata: {}, tags: [],
    })),
  ]

  const ctx = await nav.newContext({ viewport: { width: 1600, height: 1000 } })
  const p = await ctx.newPage()
  const errores = []
  p.on("pageerror", (e) => errores.push(String(e)))

  await ctx.route("**/*", async (r) =>
    r.request().url().startsWith(BASE) ? r.continue() : r.abort())
  await ctx.route("**/api/**", async (r) => {
    const url = r.request().url()
    // La estimación ANTES que el informe: su URL también lleva
    // "registro-temperatura" y si no se mira primero nunca se contesta.
    const cuerpo = url.includes("/registro-temperatura/estimacion")
      ? { lecturas: peor.totales.lecturas, vehiculos: peor.vehiculos.length, tope: TOPE }
      : url.includes("/informes/registro-temperatura") ? peor
        : url.includes("/informes/temperatura/equipos") ? { equipos: conSonda }
          : /\/api\/(devices|activos|assets)/.test(url) ? activos
            : para(url)

    return r.fulfill({ status: 200, contentType: "application/json",
                       body: JSON.stringify(cuerpo) })
  })

  await p.goto(`${BASE}/app/company-001/informes`, { waitUntil: "domcontentloaded" })
  const tarjeta = p.locator("article, div")
    .filter({ has: p.getByText("Registro de temperatura", { exact: true }) })
    .filter({ has: p.getByRole("button", { name: "Ejecutar" }) })
    .last()
  await tarjeta.getByRole("button", { name: "Ejecutar" }).click()
  await p.getByText("EJECUTAR INFORME").waitFor({ timeout: 20000 })
  await p.locator('input[data-campo-fecha]').first().fill("2026-10-02")
  await p.locator('input[data-campo-fecha]').nth(1).fill("2026-10-09")
  // «Seleccionar visibles» es la casilla del encabezado de la tabla (10-12-2026).
  await p.locator('[data-prueba="casilla-todos"]').check()
  // La estimación viaja con un respiro de 350 ms.
  await p.waitForTimeout(900)

  return { ctx, p, errores, activos, conSonda }
}

/* ── 1 y 2. El peor caso: la lista filtra y el tope frena ─────────── */
const peor = registroPeorCaso()
{
  const { ctx, p, errores, activos, conSonda } = await abrir(peor)

  const cuenta = await p.locator('[data-prueba="pie-seleccion"]').innerText()
  const [elegidos, ofrecidos] = cuenta.match(/(\d+) de (\d+)/).slice(1).map(Number)
  console.log(`  activos en la flota: ${activos.length} · ofrecidos: ${ofrecidos} · elegidos: ${elegidos}`)
  assert.equal(
    ofrecidos, conSonda.length,
    `la lista ofrece ${ofrecidos} y sólo ${conSonda.length} miden temperatura: ` +
    "el registro tiene que mostrar los que tienen sonda y nada más",
  )
  assert.equal(elegidos, conSonda.length, "«Seleccionar visibles» elige los que se ofrecen")

  /* El texto que confundía: el rango de temperatura es OPCIONAL. */
  const texto = await p.innerText("body")
  assert.ok(
    !texto.includes("Rango obligatorio"),
    'el formulario no puede decir "Rango obligatorio": el rango es opcional',
  )

  /* EL AVISO, antes de ejecutar y con el número. */
  assert.ok(
    texto.includes("204.246") && /se congelar[íi]a/.test(texto),
    `con ${peor.totales.lecturas} lecturas el formulario tiene que avisar antes ` +
    `de ejecutar. Dice: ${texto.slice(0, 0) || "(sin aviso)"}`,
  )

  /* Y EL FRENO: el botón no se puede apretar. */
  const generar = p.locator('[data-prueba="generar"]')
  assert.equal(
    await generar.isDisabled(), true,
    "por arriba del tope, Generar tiene que estar deshabilitado: " +
    "ahí es donde la pestaña se congelaba",
  )

  assert.deepEqual(errores, [], `la página tiró errores: ${errores.join(" | ")}`)
  console.log(`  ${peor.totales.lecturas} lecturas · avisa y no deja ejecutar`)
  await ctx.close()
}

/* ── 3. Debajo del tope: sale, y a tiempo ─────────────────────────── */
{
  /* Un cuarto del peor caso: 51.063 lecturas, bien debajo de 100.000. */
  const cabe = registroPeorCaso({ escala: 0.25 })
  const { ctx, p, errores } = await abrir(cabe)

  const t0 = Date.now()
  await p.locator('[data-prueba="generar"]').click()
  // «Exportar PDF» se ve desde el paso 2 y se HABILITA al terminar (10-12-2026).
  await p.waitForFunction(() => {
    const b = [...document.querySelectorAll("button")].find((x) => /^exportar pdf$/i.test(x.innerText.trim()))
    return b && !b.disabled && b.offsetParent !== null
  }, null, { timeout: PRESUPUESTO_S * 1000 * 3 })
  const total = (Date.now() - t0) / 1000

  const hayVisor = await p.locator('iframe[title="Vista previa del PDF"]').count()
  assert.ok(hayVisor, "tiene que mostrar el PDF")

  const texto = await p.innerText("body")
  assert.ok(
    texto.includes("más de las 2.000 que entran en el PDF"),
    "con 46.146 filas el informe tiene que avisar que el registro va en el Excel",
  )

  console.log(`  ${cabe.totales.lecturas} lecturas · ${total.toFixed(1)} s`)
  assert.deepEqual(errores, [], `la página tiró errores: ${errores.join(" | ")}`)
  assert.ok(
    total <= PRESUPUESTO_S,
    `tardó ${total.toFixed(1)} s y el presupuesto es ${PRESUPUESTO_S} s`,
  )
  await ctx.close()
}

console.log("\n  OK: el registro filtra la lista, avisa sobre el tope y sale debajo de él")
await nav.close()

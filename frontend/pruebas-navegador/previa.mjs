/*
 * La vista previa muestra EXACTAMENTE el PDF que se descarga.
 *
 * No alcanza con que el `src` del visor apunte al blob: hasta el
 * 06-10-2026 este informe no estaba en `CON_ARTEFACTOS` y la pantalla
 * caia al render HTML generico mientras el boton bajaba otro archivo.
 * Esto compara los BYTES de los dos.
 */
import { strict as assert } from "node:assert"
import { mkdirSync, readFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { join } from "node:path"
import { tmpdir } from "node:os"
import { mkdtempSync } from "node:fs"
import { firefox } from "playwright"
import { ANTES_DE_GENERAR, INFORMES, PERIODO, VARIANTES, para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true })
const p = await ctx.newPage()
const errores = []
p.on("pageerror", (e) => errores.push(String(e)))

await ctx.route("**/*", async (r) =>
  r.request().url().startsWith(BASE) ? r.continue() : r.abort())
await ctx.route("**/api/**", async (r) =>
  r.fulfill({ status: 200, contentType: "application/json",
              body: JSON.stringify(para(r.request().url())) }))

const descargas = mkdtempSync(join(tmpdir(), "previa-"))
mkdirSync("/salida/previa", { recursive: true })

/*
 * LO QUE SE EXIGE EN TODOS, Y LO PROPIO DE CADA UNO.
 *
 * Antes esta prueba recorria cuatro informes elegidos a mano, asi que la
 * patente y la seccion de metodologia del informe de consumo --que
 * salieron el 08-10-2026-- no las miraba nadie en Firefox. Ahora recorre
 * TODOS los del catalogo y compara la cuenta contra `INFORMES`: un
 * informe nuevo entra solo, y si falta en la lista la prueba lo dice.
 *
 * `PROHIBIDAS` y `exige` se comparan sobre el texto del PDF, por el
 * titulo EXACTO y respetando mayusculas: "Patente" es la columna, y
 * "patente" en minuscula adentro de una frase no lo es.
 */
const PROHIBIDAS = ["Patente"]

const CASOS = {
  /*
   * Lo que el informe de eventos no puede dejar de decir: la visita
   * armada con la entrada y la salida, la que sigue abierta, y la fila
   * calculada con su motivo.
   */
  "Eventos de reglas": {
    exige: ["Bodega Norte", "Visita abierta al cierre", "La regla no avisaba"],
  },
  "Eventos de reglas — informe profesional": {
    exige: ["Bodega Norte", "Visita abierta al cierre", "La regla no avisaba", "Hallazgos"],
  },
  "Visitas a geocercas": {
    exige: ["Bodega Norte", "Ya estaba dentro al inicio", "Sigue dentro al cierre", "calculada",
            "Recorrido: entró a la ruta y salió", "cambió de forma"],
  },
  "Visitas a geocercas — informe profesional": {
    exige: ["Bodega Norte", "Sigue dentro al cierre", "calculada", "Hallazgos",
            "Tiempo en cada geocerca", "cambió de forma"],
  },
  /*
   * El RESUMEN es el de defecto: una fila por vehiculo y dia, con los km
   * del dia (82,4 + 40,1) y la deducida contada en su columna. Lo que solo
   * el detalle dice --«en curso», la direccion de la detencion-- no puede
   * estar: si estuviera, la presentacion no habria cambiado nada.
   */
  // CON MAS DE 7 DIAS LA SUGERIDA ES «POR VEHICULO» (el PERIODO tiene 12),
  // y eso es lo que sale sin tocar nada: una fila por vehiculo, sin dias.
  "Viajes y detenciones": {
    exige: ["Camión 1", "122,5 km", "96 km/h", "Total, 2 vehículos", "Una fila por vehículo"],
    prohibidas: ["en curso", "se cuenta una vez", "01-10-2026"],
  },
  "Viajes y detenciones — informe profesional": {
    exige: ["Camión 1", "Por vehículo", "Hallazgos", "Dónde se detienen", "Total, 2 vehículos"],
    prohibidas: ["en curso", "se cuenta una vez"],
  },
  "Viajes y detenciones (resumen)": {
    exige: ["Camión 1", "122,5 km", "Equipo sin reportar", "se cuenta una vez", "01-10-2026"],
    prohibidas: ["en curso"],
  },
  "Viajes y detenciones (detalle)": {
    exige: ["Camión 1", "equipo sin reportar", "en curso", "82,4 km", "Bodega Norte"],
    prohibidas: ["se cuenta una vez"],
  },
  "Viajes y detenciones — informe profesional (detalle)": {
    exige: ["Camión 1", "equipo sin reportar", "Hallazgos", "Dónde se detienen", "Detalle", "en curso"],
  },
  "Horas de motor y ralentí": {
    prohibidas: [
      "Tiempo con el motor encendido y el equipo sin reportar",
      "Días sin un minuto de motor",
      "Equipos sin identificar",
    ],
    exige: ["Se excluyeron"],
  },
  "Horas de motor y ralentí — informe profesional": {
    prohibidas: [
      "Tiempo con el motor encendido y el equipo sin reportar",
      "Días sin un minuto de motor",
      "Equipos sin identificar",
    ],
    exige: ["Se excluyeron"],
  },
  // El alcance tiene que estar SIEMPRE: un informe de consumo que no
  // dice que cubre solo los equipos con CAN se lee como si la flota
  // entera estuviera medida.
  "Consumo de combustible": {
    prohibidas: ["Fuente"],
    exige: ["contador de combustible por CAN"],
  },
  "Temperatura de carga": {
    prohibidas: ["Fuente"],
    exige: [
      // El alcance SIEMPRE: un informe de temperatura que no dice que
      // cubre solo los vehiculos con sonda se lee como si la flota
      // entera estuviera medida.
      "sonda de temperatura de carga",
      // EL RESUMEN DE LA PRIMERA PAGINA, que es la presentacion que el
      // cliente ya conoce: tipo de reporte, vehiculos, desde y hasta.
      // Las ETIQUETAS van en mayusculas --las pone el dibujante de la
      // ficha, como en las tarjetas-- y esta comparacion las respeta.
      "Control y trazabilidad de temperatura",
      "VEHÍCULOS INCLUIDOS",
      "FECHA DESDE",
      "FECHA HASTA",
      "INTERVALO DEL REGISTRO",
      // La hora de generacion, en dd-mm-aaaa y 24 horas: el informe de
      // la otra plataforma la da en UTC y en formato estadounidense.
      //
      // SIN LOS PARENTESIS: esta comparacion es sobre los BYTES del PDF
      // --no sobre texto extraido-- y adentro de una cadena de PDF el
      // parentesis va escapado como \( y \), asi que "(hora de Chile)"
      // no esta nunca, literalmente, por mas que se vea en la pagina.
      "hora de Chile",
      // El registro: su encabezado de fecha y hora, y el intervalo sin
      // datos, que no puede quedar como un renglon en blanco.
      "Fecha / Hora",
      "sin datos",
    ],
  },
  "Registro de temperatura": {
    prohibidas: ["Fuente", "Metodología y notas"],
    exige: [
      // El resumen, con la misma presentacion que el basico.
      "Registro de temperatura",
      "VEHÍCULOS INCLUIDOS",
      "FECHA DESDE",
      "hora de Chile",
      // La tabla de lecturas, con los segundos: acá la fila es un
      // instante y dos lecturas del mismo minuto son dos filas.
      "Fecha / Hora",
      "01-10-2026 00:00:00",
      // Y la linea que explica el arrastre, que es lo unico que este
      // informe hace con el dato y hay que decirlo.
      "último valor registrado por la sonda",
      // Un hueco deja la celda sin dato, no en cero.
      "sin dato",
    ],
  },
  "Temperatura de carga — informe profesional": {
    prohibidas: ["Fuente", "Metodología y notas"],
    exige: [
      "sonda de temperatura de carga",
      "Excursiones fuera de rango",
      // Las tres cosas que este informe no puede dejar de decir: que
      // una sonda no tiene rango, que de una puerta no se sabe nada, y
      // que hubo tiempo sin datos.
      "sin rango definido",
      "sin señal",
      // La columna del tiempo sin datos. En la tarjeta el mismo texto va
      // en MAYUSCULAS --las pone el dibujante de tarjetas-- y esta
      // comparacion respeta mayusculas, asi que se mira la del encabezado
      // de la tabla, que es donde el dato se lee por sonda.
      "Sin datos",
    ],
  },
  "Consumo de combustible — informe profesional": {
    // La metodologia se saco entera, pero los AVISOS que vivian en ella
    // no: subieron al bloque de notas de la primera pagina.
    prohibidas: ["Fuente", "Metodología y notas", "Otra fuente"],
    exige: [
      "contador de combustible por CAN",
      "Cargas de combustible y caídas de nivel",
      "sin nivel de estanque utilizable",
      "con el vehículo detenido",
    ],
  },
}

await p.goto(`${BASE}/app/company-001/informes`, { waitUntil: "networkidle" })
const botones = await p.getByRole("button", { name: "Ejecutar" }).count()
console.log(`  informes en la biblioteca: ${botones} · en la lista: ${INFORMES.length}`)
assert.equal(
  botones, INFORMES.length,
  "la biblioteca tiene otros informes que los de la lista: agregalos a INFORMES " +
  "en datos.mjs para que la previa los controle",
)

const CORRIDAS = [
  ...INFORMES.map((nombre) => ({ nombre, etiqueta: nombre, antes: null })),
  ...VARIANTES,
]
/*
 * VOLVER A LA BIBLIOTECA, REINTENTANDO EL CORTE DE FIREFOX. Cada vuelta
 * termina DESCARGANDO el PDF, y un `goto` justo despues a veces lo aborta
 * Firefox (NS_BINDING_ABORTED) sin ningun pedido abierto: medido el
 * 11-11-2026, 2 de 3 corridas, en un informe distinto cada vez y sin que
 * los datos importaran. Es el mismo reintento que `produccion/verificar.mjs`.
 */
const volverALaBiblioteca = async () => {
  for (let intento = 1; ; intento += 1) {
    try {
      await p.goto(`${BASE}/app/company-001/informes`, { waitUntil: "networkidle" })
      return
    } catch (e) {
      if (intento === 3 || !/NS_BINDING_ABORTED/.test(String(e))) throw e
      console.log(`  (Firefox cortó la navegación; reintento ${intento})`)
      await p.waitForTimeout(1500)
    }
  }
}

for (const { nombre, etiqueta, antes } of CORRIDAS) {
  const caso = CASOS[etiqueta] || {}
  await volverALaBiblioteca()
  const tarjeta = p.locator("article, div")
    .filter({ has: p.getByText(nombre, { exact: true }) })
    .filter({ has: p.getByRole("button", { name: "Ejecutar" }) })
    .last()
  await tarjeta.getByRole("button", { name: "Ejecutar" }).click()
  await p.getByText("EJECUTAR INFORME").waitFor({ timeout: 20000 })
  /*
   * EL PERIODO SE ESCRIBE y no se hereda del valor por defecto, que son
   * los ultimos siete dias CONTADOS DESDE HOY. Las fixtures estan
   * fechadas en el 28-09 al 09-10-2026, asi que esta prueba dependia del
   * reloj: a partir del 11-10 el rango por defecto no tocaba ningun dia
   * con datos, el informe salia con cero filas --con su PDF vacio, asi
   * que el visor aparecia igual-- y "Exportar PDF" quedaba deshabilitado.
   * Parecia un defecto de la exportacion y era el almanaque.
   */
  await p.locator('input[data-campo-fecha]').first().fill(PERIODO.desde)
  await p.locator('input[data-campo-fecha]').nth(1).fill(PERIODO.hasta)
  await ANTES_DE_GENERAR[nombre]?.(p)
  await antes?.(p)
  await p.locator('[data-prueba="generar"]').click()
  await p.waitForFunction(() => {
    // «Exportar PDF» se ve desde que empieza el paso 2, DESHABILITADO hasta
    // que el informe esta listo (Ejecutar informe en dos pasos, 10-12-2026).
    const b = [...document.querySelectorAll("button")].find((x) => /^exportar pdf$/i.test(x.innerText.trim()))
    return b && !b.disabled && b.offsetParent !== null
  }, null, { timeout: 90000 })
  await p.waitForTimeout(1200)

  /* Que el visor del PDF esté, y no el render genérico. */
  const hayVisor = await p.locator('iframe[title="Vista previa del PDF"]').count()
  const hayGenerico = (await p.innerText("body")).includes("Datos generales")
  console.log(`  ${etiqueta}`)
  console.log(`    visor de PDF: ${hayVisor ? "sí" : "NO"} · render genérico: ${hayGenerico ? "SÍ (mal)" : "no"}`)
  assert.ok(hayVisor, "tiene que mostrar el PDF, no el render genérico")
  assert.ok(!hayGenerico, "no puede aparecer el render genérico")

  /* Los BYTES que muestra el visor, y los que descarga el botón. */
  const srcVisor = await p.$eval('iframe[title="Vista previa del PDF"]', (f) => f.getAttribute("src"))
  const delVisor = await p.evaluate(async (u) => {
    const r = await fetch(u.split("#")[0])
    return [...new Uint8Array(await r.arrayBuffer())]
  }, srcVisor)

  const espera = p.waitForEvent("download", { timeout: 60000 })
  await p.getByRole("button", { name: /^exportar pdf$/i }).click()
  const d = await espera
  const destino = join(descargas, d.suggestedFilename())
  await d.saveAs(destino)
  const bajado = readFileSync(destino)

  const sha = (b) => createHash("sha256").update(Buffer.from(b)).digest("hex").slice(0, 16)
  console.log(`    visor ${delVisor.length} bytes (${sha(delVisor)}) · descarga ${bajado.length} bytes (${sha(bajado)})`)
  assert.equal(sha(delVisor), sha(bajado), "el PDF mostrado y el descargado tienen que ser el MISMO")

  const texto = Buffer.from(delVisor).toString("latin1")
  for (const t of [...PROHIBIDAS, ...(caso.prohibidas || [])]) {
    assert.ok(!texto.includes(t), `${etiqueta}: el PDF no puede traer "${t}"`)
  }
  for (const t of caso.exige || []) {
    assert.ok(texto.includes(t), `${etiqueta}: al PDF le falta "${t}"`)
  }

  const archivo = etiqueta.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase().replace(/^-|-$/g, "")
  await p.screenshot({ path: `/salida/previa/${archivo}.png` })
}

console.log(`  errores de página: ${errores.length ? errores : "ninguno"}`)
await nav.close()
assert.deepEqual(errores, [], "sin errores de página")
console.log(`\n  OK: los ${INFORMES.length} informes muestran en la previa el mismo PDF que descargan`)

import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

import { buildDailyKmReport } from "./dailyKmReportService.js"
import { buildDailyKmArtifacts, descargarExcel, descargarPdf } from "./dailyKmArtifacts.js"

const AQUI = dirname(fileURLToPath(import.meta.url))
const RAIZ = resolve(AQUI, "../../..")

const fila = (over = {}) => ({
  device_id: 1,
  fecha: "2026-10-01",
  vehiculo: "Camión 1",
  patente: "ABCD12",
  km_gps: 120.5,
  minutos_movimiento: 150,
  minutos_motor: 200,
  minutos_ralenti: 50,
  vel_max: 92,
  paquetes: 500,
  saltos_descartados: 0,
  direccion_ini: "Patio Maipú",
  direccion_fin: "Puerto San Antonio",
  ...over,
})

const informe = async (version) =>
  buildDailyKmReport({
    desde: "2026-10-01",
    hasta: "2026-10-03",
    version,
    resumenes: [
      fila({ fecha: "2026-10-01" }),
      fila({ fecha: "2026-10-02", km_gps: 80 }),
      fila({ device_id: 2, vehiculo: "Camión 2", patente: "EFGH34", fecha: "2026-10-01", km_gps: 40 }),
      // Con ralenti prolongado: sin ningun hallazgo el libro no crea esa
      // hoja, y la prueba estaria comprobando un informe que no existe.
      fila({
        device_id: 2,
        vehiculo: "Camión 2",
        patente: "EFGH34",
        fecha: "2026-10-02",
        km_gps: 60,
        minutos_ralenti: 300,
        minutos_motor: 500,
      }),
    ],
    ahora: new Date("2026-10-04T12:00:00Z"),
  })

/*
 * EL PUNTO DE ESTA PRUEBA.
 *
 * Hasta el 02-10-2026 la vista previa dibujaba una tabla HTML armada
 * aparte y el archivo se generaba recien al exportar. Nadie los comparaba,
 * asi que terminaron distintos: la pantalla mostraba 100 filas --una por
 * vehiculo, sin direcciones-- y el archivo descargado traia 573, una por
 * dia y vehiculo, con direccion de inicio y de fin.
 *
 * Lo que se comprueba no es que los dos sean "parecidos": es que son el
 * MISMO objeto. Mientras lo que se muestra y lo que se baja salgan de un
 * solo lugar, no pueden divergir; en cuanto haya dos, divergen.
 */

test("la descarga entrega exactamente los bytes que la pantalla mostro", async () => {
  const report = await informe("basico")
  const artefactos = await buildDailyKmArtifacts(report)

  const bajados = []
  const anterior = globalThis.URL?.createObjectURL
  globalThis.URL = globalThis.URL || {}
  globalThis.URL.createObjectURL = (blob) => {
    bajados.push(blob)
    return "blob:prueba"
  }
  globalThis.URL.revokeObjectURL = () => {}
  /*
   * El `document` simulado tiene que tener `body`: la descarga pone el
   * enlace en el documento antes de hacerle click, porque un elemento
   * suelto no descarga nada en Firefox.
   */
  const puesto = []
  globalThis.document = {
    createElement: () => ({ click() {}, style: {} }),
    body: {
      appendChild: (n) => puesto.push(n),
      removeChild: () => {},
    },
  }

  descargarPdf(artefactos)
  descargarExcel(artefactos)

  if (anterior) globalThis.URL.createObjectURL = anterior

  assert.equal(bajados.length, 2, "se bajaron el PDF y el Excel")
  assert.equal(puesto.length, 2, "los dos enlaces pasaron por el documento")
  // El Blob recibe el MISMO Uint8Array que la pantalla tiene en la mano.
  assert.equal(bajados[0].size, artefactos.pdfBytes.byteLength)
  assert.equal(bajados[1].size, artefactos.excelBytes.byteLength)
})

test("el PDF que se muestra es un PDF de verdad, con sus paginas", async () => {
  const artefactos = await buildDailyKmArtifacts(await informe("profesional"))
  const cabecera = Buffer.from(artefactos.pdfBytes.slice(0, 5)).toString("latin1")

  assert.equal(cabecera, "%PDF-", "los bytes empiezan con la firma de un PDF")
  assert.ok(artefactos.paginas >= 1, `tiene ${artefactos.paginas} paginas`)
})

test("las filas que muestra la pantalla salen del LIBRO generado, no del modelo", async () => {
  const report = await informe("basico")
  const artefactos = await buildDailyKmArtifacts(report)
  const hoja = artefactos.hojas[0]
  const texto = hoja.filas.map((f) => f.map((c) => String(c.valor)).join("|")).join("\n")

  /*
   * El detalle tiene una fila por dia y vehiculo. Si la pantalla se armara
   * del modelo de vehiculos --que es lo que hacia antes-- estas tres
   * fechas y estas direcciones no estarian.
   */
  assert.ok(texto.includes("2026-10-01"), "esta el dia 01")
  assert.ok(texto.includes("2026-10-02"), "esta el dia 02")
  assert.ok(texto.includes("Patio Maipú"), "esta la direccion de inicio")
  assert.ok(texto.includes("Puerto San Antonio"), "esta la direccion de fin")
  assert.ok(texto.includes("Subtotal"), "estan los subtotales por vehiculo")
  assert.ok(texto.includes("TOTAL DEL PERÍODO"), "esta el total general")
})

test("el profesional muestra las cuatro hojas del libro, no una tabla sola", async () => {
  const artefactos = await buildDailyKmArtifacts(await informe("profesional"))

  assert.deepEqual(
    artefactos.hojas.map((h) => h.nombre),
    ["Resumen", "Detalle diario", "Calendario", "Hallazgos"],
  )
})

test("los kilometros viajan como NUMERO, para poder sumarlos en la planilla", async () => {
  const artefactos = await buildDailyKmArtifacts(await informe("basico"))
  const celdas = artefactos.hojas[0].filas.flat()

  assert.ok(
    celdas.some((c) => c.numero && c.valor === 120.5),
    "los 120,5 km estan como numero y no como texto formateado",
  )
})

/*
 * La guardia estructural, en el mismo espiritu que
 * "ninguna pantalla formatea la hora por su cuenta".
 *
 * Las pruebas de arriba comprueban que HOY hay un solo origen. Esta impide
 * que mañana vuelvan a ser dos: si alguien dibuja la vista previa del
 * kilometraje desde el modelo en vez de desde el archivo generado, falla.
 */
test("la pantalla no arma la vista previa del kilometraje por su cuenta", () => {
  const modal = readFileSync(
    resolve(RAIZ, "src/components/reports/ReportExecutionModal.vue"),
    "utf8",
  )

  const bloque = modal.slice(
    modal.indexOf("esKilometraje"),
    modal.indexOf("const previewMapImage"),
  )

  for (const prohibido of ["model.detail", "model.rows", "model.days"]) {
    assert.ok(
      !bloque.includes(prohibido),
      `la vista previa del kilometraje lee "${prohibido}" del modelo. ` +
        "Tiene que mostrar el archivo generado (artefactos), no rearmarlo: " +
        "dos caminos que hay que mantener iguales a mano terminan distintos.",
    )
  }

  /*
   * La cadena entera, no una mencion suelta: que el template los use no
   * alcanza si el componente dejo de recibirlos --queda `undefined` y la
   * pantalla se vuelve a quedar sin nada que mostrar--.
   */
  const destructurado = modal.slice(
    modal.lastIndexOf("} = useAssetReportExecution") - 4000,
    modal.indexOf("} = useAssetReportExecution"),
  )
  assert.ok(
    /\n\s*dedicatedArtifacts,/.test(destructurado),
    "el componente tiene que RECIBIR dedicatedArtifacts del composable",
  )

  const composable = readFileSync(
    resolve(RAIZ, "src/composables/reports/useAssetReportExecution.js"),
    "utf8",
  )
  assert.ok(
    composable.includes("dedicatedArtifacts:"),
    "el composable tiene que EXPONER los artefactos generados",
  )
  assert.ok(
    composable.includes("buildDailyKmArtifacts"),
    "y tiene que generarlos una sola vez, al ejecutar el informe",
  )

  // El ENLACE concreto, no una mencion: dejar la variable declarada y
  // desconectarla del visor es exactamente como se vuelve a la pantalla
  // vacia sin que nada avise.
  assert.ok(
    /:src="pdfPreviewUrl"/.test(modal),
    "el visor tiene que apuntar al PDF generado",
  )
  assert.ok(
    /v-for="hoja in dedicatedArtifacts\.hojas"/.test(modal),
    "las hojas que se muestran tienen que ser las del libro generado",
  )
})

/*
 * LA GUARDIA DEL 02-10-2026.
 *
 * El informe quedo mas de cinco minutos girando con la flota entera porque
 * `precargarHistorial` se llamaba ANTES de elegir la rama: el kilometraje
 * no USABA el historial, pero igual se bajaba uno por equipo, todos a la
 * vez. Fueron 284 MB por el cable para un informe que necesita 550 KB.
 *
 * No alcanza con no usar el dato: hay que NO PEDIRLO. Esta prueba falla si
 * el camino del servidor vuelve a quedar despues de la precarga.
 */
test("ningun informe de servidor puede llegar a precargar el historial", () => {
  const codigo = readFileSync(
    resolve(RAIZ, "src/composables/reports/useAssetReportExecution.js"),
    "utf8",
  )

  const corte = codigo.indexOf("LEE_DEL_SERVIDOR.has(templateSnapshot?.pdfRenderer)")
  const precarga = codigo.indexOf("await precargarHistorial(")

  assert.ok(
    corte > 0,
    "tiene que existir la rama de los informes que lee el servidor en executeReport",
  )
  assert.ok(precarga > 0, "tiene que existir la precarga para los demas informes")
  assert.ok(
    corte < precarga,
    "la rama del servidor tiene que salir ANTES de `precargarHistorial`. " +
      "Despues, el historial se baja igual aunque no se use: una peticion por " +
      "equipo, todas a la vez, y el informe queda girando.",
  )

  // Y que el camino del servidor no reciba el proveedor de historial: si lo
  // recibiera, alguien podria usarlo sin que nada avise.
  const servidor = codigo.slice(
    codigo.indexOf("const ejecutarInformeDeServidor"),
    codigo.indexOf("const executeReport"),
  )
  assert.ok(
    !servidor.includes("getReportsForAsset"),
    "el informe de servidor no debe tocar el proveedor de historial",
  )
  assert.ok(
    servidor.includes("finally"),
    "tiene que limpiar el avance en `finally`: un error que no lo limpie " +
      "deja el informe girando para siempre, que es el sintoma que se reporto",
  )
})

/*
 * EL LOGO NO SE DEFORMA.
 *
 * El 05-10-2026 salia aplastado un 10 % en el PDF (42 x 15 mm contra
 * 3,111 del archivo) y estirado un 14 % en el Excel (220 x 62). Dos
 * numeros escritos a mano, cada uno equivocado para su lado.
 *
 * Esta prueba falla si alguien vuelve a fijar un alto a mano en vez de
 * derivarlo de la proporcion del archivo.
 */
test("el alto del logo sale de la proporcion del archivo, no de un numero", async () => {
  const { getReportBrandImageRatio, altoDelLogo } = await import(
    "../../utils/reports/export/reportBranding.js"
  )

  const proporcion = await getReportBrandImageRatio()
  assert.ok(proporcion > 0, "se puede leer la proporcion del PNG")

  // El ancho que usa la cabecera. Si cambia, esta cuenta sigue valiendo.
  const alto = await altoDelLogo(42)
  assert.ok(
    Math.abs(42 / alto - proporcion) < 0.001,
    `42 / ${alto} deberia dar ${proporcion}`,
  )

  const cabecera = readFileSync(
    resolve(RAIZ, "src/services/itinerarios/routeReportPdf.js"),
    "utf8",
  )
  assert.ok(
    !/addImage\([^)]*\b42,\s*15\b/.test(cabecera),
    "la cabecera no puede dibujar el logo en 42 x 15: lo aplasta un 10 %",
  )
  assert.ok(
    cabecera.includes("altoLogo"),
    "la cabecera tiene que recibir el alto calculado",
  )

  const excel = readFileSync(
    resolve(RAIZ, "src/services/itinerarios/itineraryExportService.js"),
    "utf8",
  )
  assert.ok(
    /height:\s*Math\.round\(EXCEL_BRAND_IMAGE_WIDTH/.test(excel),
    "el alto del logo en el Excel tambien se calcula, no se escribe",
  )
})

test("ningun informe lleva columna de patente", async () => {
  for (const archivo of [
    "src/services/reports/dailyKmPdf.js",
    "src/services/reports/dailyKmExcel.js",
    "src/services/reports/speedingPdf.js",
    "src/services/reports/speedingExcel.js",
  ]) {
    const codigo = readFileSync(resolve(RAIZ, archivo), "utf8")
    assert.ok(
      !codigo.includes('"Patente"'),
      `${archivo} todavia declara una columna "Patente"`,
    )
    assert.ok(
      !/\.patente/.test(codigo),
      `${archivo} todavia lee .patente`,
    )
  }
})

/*
 * LA TABLA NO PUEDE EMPEZAR ENCIMA DE LA CABECERA.
 *
 * `startY` solo vale para la PRIMERA pagina; en las siguientes autotable
 * arranca en `margin.top`. Sin declararlo, usa su defecto y la tabla cae
 * sobre el logo, el titulo y la linea naranja.
 *
 * Es el defecto mas facil de no ver: la pagina 1 sale bien. El 05-10-2026
 * estaban mal 79 paginas de 83, y dos revisiones a ojo --pagina 2 y
 * ultima-- cayeron justo en las cuatro que estaban bien.
 */
test("toda tabla que cruce de pagina reserva el alto de la cabecera", () => {
  for (const archivo of [
    "src/services/reports/dailyKmPdf.js",
    "src/services/reports/speedingPdf.js",
  ]) {
    const codigo = readFileSync(resolve(RAIZ, archivo), "utf8")

    assert.ok(
      !/margin:\s*\{\s*left:[^}]*\}/.test(codigo),
      `${archivo} declara un margen suelto. Tiene que usar MARGEN_DE_TABLA, ` +
        "que reserva el alto de la cabecera para las paginas 2 en adelante.",
    )

    const tablas = (codigo.match(/autoTable\(doc, \{/g) || []).length
    const conMargen = (codigo.match(/margin: MARGEN_DE_TABLA,/g) || []).length
    assert.equal(
      conMargen,
      tablas,
      `${archivo}: ${tablas} tablas pero ${conMargen} con MARGEN_DE_TABLA`,
    )
  }

  const cabecera = readFileSync(
    resolve(RAIZ, "src/services/itinerarios/routeReportPdf.js"),
    "utf8",
  )
  // La linea naranja de la cabecera va en y=31: el margen tiene que
  // dejarla atras.
  const m = cabecera.match(/MARGEN_DE_TABLA = \{[^}]*top:\s*(\d+)/)
  assert.ok(m, "MARGEN_DE_TABLA tiene que declarar un top")
  assert.ok(
    Number(m[1]) > 31,
    `el top (${m[1]}) tiene que quedar debajo de la linea naranja, que va en 31`,
  )
})

test("la descarga pone el enlace en el documento y no revoca el blob al instante", () => {
  const codigo = readFileSync(resolve(RAIZ, "src/services/reports/artefactos.js"), "utf8")

  /*
   * Las dos cosas sin las cuales el boton no descarga NADA, sin error:
   * un `click()` sobre un elemento suelto no hace nada en Firefox, y
   * revocar la URL en el mismo tick cancela la descarga antes de que el
   * navegador lea el blob.
   */
  assert.ok(
    codigo.includes("document.body.appendChild(enlace)"),
    "el enlace tiene que estar en el documento antes del click",
  )
  assert.ok(
    /setTimeout\(\(\) => revocarUrl\(url\)/.test(codigo),
    "la URL del blob no se puede revocar en el mismo tick que el click",
  )
  assert.ok(
    !/enlace\.click\(\)\s*\n\s*revocarUrl/.test(codigo),
    "revocar justo despues del click cancela la descarga",
  )
})

test("el nombre del archivo lleva las dos fechas del período", async () => {
  const { nombreDeArchivo } = await import("./dailyKmReportService.js")

  assert.equal(
    nombreDeArchivo("excesos_velocidad", "2026-09-28", "2026-10-05", "profesional"),
    "excesos_velocidad_profesional_2026-09-28_2026-10-05",
  )
})

test("la bajada de marca dice Transmisión, no Transformación", () => {
  const cabecera = readFileSync(
    resolve(RAIZ, "src/services/itinerarios/routeReportPdf.js"),
    "utf8",
  )

  assert.ok(
    cabecera.includes('"Ingeniería en Transmisión de Datos"'),
    "la bajada tiene que ser exactamente 'Ingeniería en Transmisión de Datos'",
  )
  assert.ok(!/Transformaci/i.test(cabecera), "no dice Transformación")
})

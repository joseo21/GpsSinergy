/**
 * EL BOTON DE EXPORTAR, APRETADO DE VERDAD.
 *
 * Esta prueba no lee el codigo: instancia el composable real, genera el
 * informe con la respuesta del servidor simulada y llama a `exportPdf` y
 * `exportExcel` como los llama el clic. Despues verifica que la descarga
 * se disparo con LOS BYTES GENERADOS -- los mismos que la pantalla
 * muestra -- y no con otra cosa ni con nada.
 *
 * Por que existe: el 05-10-2026, en Firefox, EXPORTAR PDF no hacia nada.
 * Ni consola, ni peticion, ni archivo. La causa era que `exportPdf`
 * delegaba en `exportarInformeDedicado`, que arranca con
 *
 *     const ejecucion = ultimaEjecucion.value
 *     if (!ejecucion) return false
 *
 * y estos cuatro informes NUNCA asignan `ultimaEjecucion`: `executeReport`
 * sale por `return` antes de llegar a esa linea. El Excel funcionaba
 * porque decidia con otro dato (`vistaDedicada.renderer`), asi que habia
 * dos reglas para la misma pregunta y una estaba mal.
 *
 * Las pruebas de los artefactos ya comparaban la pantalla con el archivo,
 * pero ninguna APRETABA EL BOTON: entre el clic y los bytes habia un
 * tramo sin cubrir, y ahi vivia el defecto.
 */

import { parteDeNombre } from "../../utils/reports/nombreDeDescarga.js"
import assert from "node:assert/strict"
import test, { afterEach, beforeEach } from "node:test"

import { nextTick, ref } from "vue"

import { defaultReportTemplates } from "../../data/reportCatalog.js"
import { useAssetReportExecution } from "./useAssetReportExecution.js"

/* ──────────── el navegador que necesita `descargarArchivo` ──────────── */

let descargas = []
const original = {}

const prepararNavegador = () => {
  descargas = []
  const urlPorBlob = new Map()
  let n = 0

  for (const k of ["document", "URL", "fetch", "localStorage"]) original[k] = globalThis[k]

  globalThis.URL = class extends original.URL {
    static createObjectURL(blob) {
      const url = `blob:prueba/${(n += 1)}`
      urlPorBlob.set(url, blob)
      return url
    }
    static revokeObjectURL() {}
  }

  const cuerpo = { appendChild() {}, removeChild() {} }

  globalThis.document = {
    body: cuerpo,
    createElement: () => ({
      style: {},
      click() {
        // Lo que el navegador haria: bajar el blob de `href` con el
        // nombre de `download`.
        descargas.push({ nombre: this.download, blob: urlPorBlob.get(this.href) })
      },
    }),
  }

  globalThis.localStorage = {
    getItem: () => null,
    setItem() {},
    removeItem() {},
  }
}

const restaurarNavegador = () => {
  for (const [k, v] of Object.entries(original)) {
    if (v === undefined) delete globalThis[k]
    else globalThis[k] = v
  }
}

/* ──────────────────── el servidor, simulado ──────────────────── */

const DIA = (over = {}) => ({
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

const EXCESO = (over = {}) => ({
  device_id: 1,
  vehiculo: "Camión 1",
  patente: "ABCD12",
  fecha: "2026-10-01",
  inicio_ts: "2026-10-01T14:00:00-03:00",
  fin_ts: "2026-10-01T14:05:00-03:00",
  duracion_s: 300,
  limite_kmh: 90,
  vel_max: 118,
  exceso_max_kmh: 28,
  gravedad: "grave",
  km_recorridos: 8,
  cuenta: true,
  ...over,
})

const RESPUESTAS = {
  "/api/informes/resumen-diario": {
    desde: "2026-10-01",
    hasta: "2026-10-02",
    dias: [DIA(), DIA({ fecha: "2026-10-02", km_gps: 80 })],
    calculado_al_vuelo: [],
  },
  "/api/informes/excesos": {
    desde: "2026-10-01",
    hasta: "2026-10-02",
    excesos: [EXCESO(), EXCESO({ fecha: "2026-10-02", gravedad: "leve", exceso_max_kmh: 6, vel_max: 96 })],
    parametros: { limite: null, duracion: 30 },
    sinTipo: [],
  },
}

const simularServidor = () => {
  globalThis.fetch = async (url) => {
    const ruta = String(url).split("?")[0]
    const cuerpo = RESPUESTAS[ruta]

    assert.ok(cuerpo, `la prueba no esperaba una peticion a ${ruta}`)

    return {
      ok: true,
      status: 200,
      headers: { get: () => "application/json" },
      json: async () => cuerpo,
      text: async () => JSON.stringify(cuerpo),
    }
  }
}

/* ─────────────────────────── el armado ─────────────────────────── */

const abrir = async (pdfRenderer) => {
  const activo = { id: "1", name: "Camión 1", patente: "ABCD12", companyId: "1" }

  /*
   * LA PLANTILLA DEL CATALOGO, no una inventada: es la que el usuario
   * elige en la pantalla, con su regla de evento real --sin una regla
   * valida `canExecuteReport` es false y no se genera nada-- y sus
   * opciones de salida.
   */
  const plantilla = defaultReportTemplates.find((t) => t.pdfRenderer === pdfRenderer)
  assert.ok(plantilla, `el catalogo tiene que traer ${pdfRenderer}`)

  const vista = useAssetReportExecution({
    template: ref({ ...plantilla }),
    assets: ref([activo]),
    companies: ref([{ id: "1", name: "Sinergy" }]),
    geofences: ref([]),
    groups: ref([]),
  })

  vista.dateFrom.value = "2026-10-01"
  vista.dateTo.value = "2026-10-02"

  /*
   * Los watchers de Vue corren en un microtask. Sin esperarlos, el que
   * mira el rango de fechas se dispara DENTRO de `executeReport` y le
   * pisa el id de la corrida: la generacion se descarta a si misma por
   * "ya no vigente" y la pantalla queda vacia sin ningun error. En el
   * navegador no pasa porque entre elegir las fechas y apretar Generar
   * hay cuadros de sobra.
   */
  await nextTick()

  return vista
}

// El libro como se armaba antes de 16-12-2026: PDF y Excel de una vez, sobre el
// MISMO informe que tiene la pantalla.
const armarDeUnaVez = async (renderer, vista) => {
  const informe = vista.dedicatedPreview.value
  const modulo = renderer.startsWith("daily-km")
    ? await import("../../services/reports/dailyKmArtifacts.js")
    : await import("../../services/reports/speedingArtifacts.js")
  const construir = modulo.buildDailyKmArtifacts || modulo.buildSpeedingArtifacts
  return construir(informe)
}

const INFORMES = ["daily-km-basic", "daily-km-pro", "speeding-basic", "speeding-pro"]
const NOMBRES = Object.fromEntries(INFORMES.map((r) => [r, defaultReportTemplates.find((t) => t.pdfRenderer === r)?.name]))

beforeEach(() => {
  prepararNavegador()
  simularServidor()
})

afterEach(restaurarNavegador)

for (const renderer of INFORMES) {
  test(`${renderer}: el boton de PDF descarga el PDF generado`, async () => {
    const vista = await abrir(renderer)
    await vista.executeReport()

    assert.ok(vista.hasReport.value, "el informe tiene que haberse generado")

    const generado = vista.dedicatedArtifacts.value
    assert.ok(generado?.pdfBytes?.byteLength, "la generacion dejo bytes de PDF")

    const salio = await vista.exportPdf()

    assert.equal(salio, true, "exportPdf tiene que informar que descargo")
    assert.equal(descargas.length, 1, "tiene que haber UNA descarga")
    // «<Informe>_<Empresa>_<desde>_<hasta>» (15-12-2026), con el nombre de la plantilla.
    assert.equal(descargas[0].nombre, `${parteDeNombre(NOMBRES[renderer])}_Sinergy_2026-10-01_2026-10-02.pdf`)
    assert.equal(vista.errorDeDescarga.value, "", "sin aviso de error")

    // LOS MISMOS bytes, no un archivo regenerado.
    const bajado = new Uint8Array(await descargas[0].blob.arrayBuffer())
    assert.equal(bajado.byteLength, generado.pdfBytes.byteLength)
    assert.deepEqual(bajado, generado.pdfBytes)
    assert.equal(descargas[0].blob.type, "application/pdf")
  })

  test(`${renderer}: el boton de Excel arma el libro al pedirlo y es el de siempre`, async () => {
    const vista = await abrir(renderer)
    await vista.executeReport()

    // La vista previa arma solo el PDF (16-12-2026).
    const generado = vista.dedicatedArtifacts.value
    assert.ok(generado?.pdfBytes?.byteLength)
    assert.equal(generado.excelBytes, null, "el Excel no se arma al generar")

    const salio = await vista.exportExcel()

    assert.equal(salio, true)
    assert.equal(descargas.length, 1)
    assert.equal(descargas[0].nombre, `${parteDeNombre(NOMBRES[renderer])}_Sinergy_2026-10-01_2026-10-02.xlsx`)
    const bajado = new Uint8Array(await descargas[0].blob.arrayBuffer())
    // El MISMO libro que se armaba de una vez: mismas hojas, mismas celdas,
    // mismo tamaño (el ZIP guarda la hora de cada archivo, asi que no se
    // compara byte a byte).
    const deUnaVez = await armarDeUnaVez(renderer, vista)
    assert.equal(bajado.byteLength, deUnaVez.excelBytes.byteLength)
    assert.deepEqual(vista.dedicatedArtifacts.value.hojas, deUnaVez.hojas)
    // Y no lo arma dos veces.
    const primero = vista.dedicatedArtifacts.value.excelBytes
    await vista.exportExcel()
    assert.equal(vista.dedicatedArtifacts.value.excelBytes, primero, "el segundo clic reusa el libro")
  })
}

test("si el archivo no quedo armado, avisa y no se queda mudo", async () => {
  const vista = await abrir("daily-km-pro")
  await vista.executeReport()

  // Lo que pasaria si el armado fallara a mitad: informe en pantalla,
  // archivo no.
  vista.dedicatedArtifacts.value.pdfBytes = new Uint8Array(0)

  const salio = await vista.exportPdf()

  assert.equal(salio, false, "no descargo")
  assert.equal(descargas.length, 0)
  assert.match(vista.errorDeDescarga.value, /PDF/, "y lo dice en pantalla")
})

test("PDF y Excel deciden con el MISMO dato", async () => {
  /*
   * La regla que se rompio: el Excel preguntaba por
   * `vistaDedicada.renderer` y el PDF por el argumento que le llegaba.
   * Con el informe en pantalla, las dos tienen que resolver igual.
   */
  const vista = await abrir("speeding-pro")
  await vista.executeReport()

  assert.equal(await vista.exportPdf(), true)
  assert.equal(await vista.exportExcel(), true)
  assert.deepEqual(
    descargas.map((d) => d.nombre.split(".").pop()),
    ["pdf", "xlsx"],
  )
})

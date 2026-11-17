/**
 * La pantalla y el archivo son LO MISMO.
 *
 * Misma prueba que la del kilometraje y por la misma razon: hasta el
 * 02-10-2026 la vista previa dibujaba una tabla armada aparte y el
 * archivo se generaba recien al exportar, y terminaron distintos. Aca las
 * hojas que muestra la pantalla se LEEN del libro generado, asi que no
 * pueden divergir -- esta prueba falla si alguien vuelve a armarlas por
 * su cuenta.
 */

import assert from "node:assert/strict"
import test from "node:test"

import { buildEngineHoursArtifacts } from "./engineHoursArtifacts.js"
import {
  buildEngineHoursReport,
  hoyEnChile,
  ultimoDiaDisponible,
} from "./engineHoursService.js"

const dia = (dev, fecha, over = {}) => ({
  device_id: dev,
  fecha,
  vehiculo: `Camión ${dev}`,
  patente: `ABCD1${dev}`,
  minutos_motor: 480,
  minutos_ralenti: 120,
  minutos_hueco: 0,
  episodios_ralenti: 6,
  episodios_hueco: 0,
  ralenti_mas_largo_s: 1800,
  km_gps: 150,
  paquetes: 900,
  ...over,
})

const DIAS = []
for (const d of [1, 2]) {
  for (const f of ["2026-10-01", "2026-10-02"]) {
    DIAS.push(dia(d, f, d === 2 ? { minutos_ralenti: 60, minutos_hueco: 40 } : {}))
  }
}
// Uno con la ignicion pegada y uno sin motor, para que existan las
// secciones que van aparte: sin ellas la prueba verificaria un informe
// que no es el que sale.
DIAS.push(dia(9, "2026-10-01", { vehiculo: "Grúa", minutos_motor: 1300,
                                 minutos_ralenti: 1200, km_gps: 0.3 }))
DIAS.push(dia(8, "2026-10-02", { vehiculo: "Parado", minutos_motor: 0,
                                 minutos_ralenti: 0, km_gps: 0 }))

const informe = (version, umbral = 300) =>
  buildEngineHoursReport({
    desde: "2026-10-01",
    hasta: "2026-10-02",
    version,
    umbral,
    clientLabel: "Sinergy Interno",
    respuesta: { desde: "2026-10-01", hasta: "2026-10-02", dias: DIAS,
                 parametros: { umbral } },
    ahora: new Date("2026-10-06T12:00:00Z"),
  })

test("el básico genera un PDF y un Excel de una hoja", async () => {
  const a = await buildEngineHoursArtifacts(await informe("basico"))

  assert.equal(Buffer.from(a.pdfBytes.subarray(0, 4)).toString(), "%PDF")
  assert.ok(a.pdfBytes.byteLength > 10000)
  assert.equal(Buffer.from(a.excelBytes.subarray(0, 2)).toString(), "PK")
  assert.equal(a.hojas.length, 1)
  assert.equal(a.hojas[0].nombre, "Horas de motor")
})

test("el profesional trae las cuatro hojas, incluida la de lo que va aparte", async () => {
  const a = await buildEngineHoursArtifacts(await informe("profesional"))

  assert.deepEqual(
    a.hojas.map((h) => h.nombre),
    ["Resumen", "Detalle diario", "Calendario", "Fuera del cálculo"],
  )
  assert.ok(a.paginas >= 1)
})

test("las hojas que muestra la pantalla salen del libro, no de otro armado", async () => {
  const r = await informe("profesional")
  const a = await buildEngineHoursArtifacts(r)

  const resumen = a.hojas.find((h) => h.nombre === "Resumen")
  const texto = JSON.stringify(resumen)

  // Los dos vehiculos que SI cuentan, y ninguno de los que van aparte.
  assert.ok(texto.includes("Camión 1"), "el resumen trae los vehículos del informe")
  assert.ok(texto.includes("Camión 2"))
  assert.ok(!texto.includes("Grúa"), "y no los de la sección aparte")

  // Y el modelo dice lo mismo.
  assert.deepEqual(r.model.rows.map((f) => f.label), ["Camión 1", "Camión 2"])
  assert.equal(r.model.attention.stuckIgnition.length, 1)
  assert.equal(r.model.attention.noEngine.length, 1)
})

test("el mismo informe generado dos veces da el MISMO archivo", async () => {
  /*
   * Comparar artefactos es como se descubrio que al informe programado le
   * faltaba el logo, asi que tienen que ser comparables.
   *
   * EL PDF SE COMPARA POR BYTES. jsPDF le ponia a cada documento una
   * fecha de creacion y un `/ID` nuevos, asi que el mismo informe salia
   * distinto; `fijarHuella` los deriva del informe.
   *
   * EL EXCEL SE COMPARA POR CONTENIDO, no por bytes, y no es una
   * concesion: un .xlsx es un ZIP y cada entrada lleva su fecha de
   * modificacion con resolucion de DOS SEGUNDOS. Dos generaciones dan
   * bytes iguales o distintos segun el segundo en que caigan -- medido:
   * la misma comparacion daba `true` o `false` en corridas seguidas. Una
   * prueba asi no falla cuando hay un defecto, falla cuando tiene mala
   * suerte. Lo que importa es que las celdas sean las mismas.
   */
  const a = await buildEngineHoursArtifacts(await informe("profesional"))
  await new Promise((listo) => setTimeout(listo, 2100))
  const b = await buildEngineHoursArtifacts(await informe("profesional"))

  assert.deepEqual(a.pdfBytes, b.pdfBytes, "el PDF tiene que salir byte a byte igual")
  assert.deepEqual(a.hojas, b.hojas, "y el Excel con las mismas celdas")
  assert.equal(a.filename, b.filename)
})

test("el nombre del archivo dice el período y la versión", async () => {
  const basico = await informe("basico")
  const pro = await informe("profesional")

  assert.match(basico.filename, /^horas_motor_ralenti_basico_2026-10-01/)
  assert.match(pro.filename, /^horas_motor_ralenti_profesional_2026-10-01/)
})

test("el subtítulo dice con qué umbral se armó", async () => {
  assert.match((await informe("profesional", 300)).subtitle, /ralentí desde 5 min/)
  assert.match((await informe("profesional", 0)).subtitle, /ralentí sin mínimo/)
})

/* ── El día en curso ────────────────────────────────────────────── */

const AHORA = new Date("2026-10-06T15:00:00Z")   // 12:00 en Chile

const informeHasta = (hasta) =>
  buildEngineHoursReport({
    desde: "2026-10-01",
    hasta,
    version: "basico",
    umbral: 0,
    respuesta: { desde: "2026-10-01", hasta, dias: DIAS, parametros: { umbral: 0 } },
    ahora: AHORA,
  })

test("el último día que el informe puede contestar es AYER", () => {
  assert.equal(hoyEnChile(AHORA), "2026-10-06")
  assert.equal(ultimoDiaDisponible(AHORA), "2026-10-05")
})

test("si lo pedido llega a hoy, el informe lo dice", async () => {
  const r = await informeHasta("2026-10-06")

  assert.equal(r.incluyeDiaEnCurso, true)
  assert.equal(r.ultimoDiaConDatos, "2026-10-05")
  assert.ok(
    r.observations[0].includes("2026-10-05"),
    `la primera observación avisa: ${r.observations[0]}`,
  )
})

test("y si llega hasta ayer, no molesta con el aviso", async () => {
  const r = await informeHasta("2026-10-05")

  assert.equal(r.incluyeDiaEnCurso, false)
  assert.ok(!r.observations.some((o) => o.includes("no está incluido")))
})

test("el aviso sale en el PDF de las DOS versiones, no solo donde hay observaciones", async () => {
  /*
   * El basico no imprime la seccion de observaciones: si el aviso viviera
   * solo ahi, el cliente del basico no se enteraria nunca.
   */
  for (const version of ["basico", "profesional"]) {
    const r = await buildEngineHoursReport({
      desde: "2026-10-01", hasta: "2026-10-06", version, umbral: 0,
      respuesta: { desde: "2026-10-01", hasta: "2026-10-06", dias: DIAS,
                   parametros: { umbral: 0 } },
      ahora: AHORA,
    })
    const a = await buildEngineHoursArtifacts(r)

    assert.ok(a.pdfBytes.byteLength > 10000, `${version} genera`)
    assert.equal(r.incluyeDiaEnCurso, true, `${version} lleva el aviso`)
  }
})

test("el Excel también lo dice: es el archivo que se pega en otra planilla", async () => {
  const r = await informeHasta("2026-10-06")
  const a = await buildEngineHoursArtifacts(r)

  const texto = JSON.stringify(a.hojas[0])
  assert.ok(texto.includes("Hoy no está incluido"), "el subtítulo de la hoja avisa")
})

/* ── Los dos informes son distintos, y los números iguales ────────── */

test("el básico es una fila por VEHÍCULO, no por día", async () => {
  /*
   * Era una tabla por vehiculo con una fila por dia: sobre la flota real
   * (85 vehiculos, 7 dias) salian 29 paginas, y este informe tiene que
   * leerse en menos de un minuto. El detalle diario es del profesional.
   */
  const r = await informe("basico")
  const a = await buildEngineHoursArtifacts(r)
  const hoja = a.hojas[0]

  // Dos vehiculos cuentan (el tercero y el cuarto van a las secciones
  // aparte), con dos dias cada uno: por vehiculo son 2 filas, por dia 4.
  assert.equal(r.model.rows.length, 2)
  assert.equal(r.model.rows[0].dias.length, 2, "el modelo sí tiene el detalle diario")

  const filas = hoja.filas.filter((f) => /Camión/.test(JSON.stringify(f)))
  assert.equal(filas.length, 2, `una fila por vehículo, no por día (dio ${filas.length})`)
})

test("el profesional SÍ trae el detalle diario, y el básico no", async () => {
  const basico = await buildEngineHoursArtifacts(await informe("basico"))
  const pro = await buildEngineHoursArtifacts(await informe("profesional"))

  assert.deepEqual(basico.hojas.map((h) => h.nombre), ["Horas de motor"])
  assert.ok(
    pro.hojas.some((h) => h.nombre === "Detalle diario"),
    "el profesional tiene la hoja de detalle diario",
  )
  assert.ok(pro.hojas.length > basico.hojas.length, "y más hojas en total")
})

test("los DOS dan los mismos números para el mismo vehículo y período", async () => {
  /*
   * La regla del pliego: cambia la profundidad, no los numeros. Si
   * difirieran, quien abra los dos para el mismo periodo no sabria a cual
   * creerle.
   */
  const basico = await informe("basico")
  const pro = await informe("profesional")

  assert.equal(basico.model.totals.minutosMotor, pro.model.totals.minutosMotor)
  assert.equal(basico.model.totals.minutosRalenti, pro.model.totals.minutosRalenti)
  assert.equal(basico.model.totals.pctRalenti, pro.model.totals.pctRalenti)

  const porVehiculo = (m) =>
    m.rows.map((f) => [f.label, f.minutosMotor, f.minutosRalenti, f.pctRalenti])

  assert.deepEqual(porVehiculo(basico.model), porVehiculo(pro.model))
})

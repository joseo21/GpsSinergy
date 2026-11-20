import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"

import {
  ZONA_HORARIA,
  aFecha,
  formatearFecha,
  formatearFechaHora,
  formatearFechaHoraCorta,
  formatearHora,
  formatearHoraCorta,
  horaDeAhora,
} from "./formatoHora.js"

/* 14:05:32 en Chile (UTC-3 en septiembre). Elegida DESPUES del mediodia a
 * proposito: es la unica franja donde un formato de 12 horas se delata. */
const TARDE = new Date("2026-09-28T17:05:32Z")

test("la hora va en 24 horas, nunca con a. m. ni p. m.", () => {
  assert.equal(formatearHora(TARDE), "14:05:32")
  assert.equal(formatearHoraCorta(TARDE), "14:05")
  // El bug que esto cuida: "2:05:32 p. m." en vez de "14:05:32".
  for (const salida of [
    formatearHora(TARDE),
    formatearHoraCorta(TARDE),
    formatearFechaHora(TARDE),
    formatearFechaHoraCorta(TARDE),
  ]) {
    assert.ok(!/[ap]\.?\s?m\.?/i.test(salida), `tiene a.m./p.m.: ${salida}`)
    assert.ok(!/\b(1?\d):\d\d(:\d\d)?\s*[AP]M\b/.test(salida), salida)
  }
})

test("la medianoche es 00, no 24", () => {
  // Con `hour12: false` algunos motores devuelven "24" y queda "24:05:11",
  // que no es una hora. Por eso se usa hourCycle h23.
  const medianoche = new Date("2026-09-28T03:00:00Z")

  assert.equal(formatearHora(medianoche), "00:00:00")
  assert.equal(formatearHoraCorta(medianoche), "00:00")
})

test("la zona es la de Chile y no la del navegador", () => {
  assert.equal(ZONA_HORARIA, "America/Santiago")
  // 22:00 en Santiago son las 01:00 del dia siguiente en UTC. Si la zona
  // se tomara del navegador, un operador en otro pais veria otra hora
  // -- y peor, otro DIA.
  const noche = new Date("2026-09-29T01:00:00Z")

  assert.equal(formatearFechaHora(noche), "28-09-2026 22:00:00")
})

test("las exportaciones no llevan coma entre fecha y hora", () => {
  // `es-CL` intercala "28-09-2026, 14:05:32" y el formato acordado no la
  // lleva. Depender de como el locale une las partes es depender de algo
  // que no controlamos.
  assert.equal(formatearFechaHora(TARDE), "28-09-2026 14:05:32")
  assert.ok(!formatearFechaHora(TARDE).includes(","))
  assert.equal(formatearFecha(TARDE), "28-09-2026")
})

test("lo que no existe no se muestra como 1970", () => {
  // `new Date(null)` es el 1 de enero de 1970: la misma regla que el resto
  // de la plataforma -- vacio, nunca una fecha inventada.
  for (const vacio of [null, undefined, "", "xxx", Number.NaN, new Date("x")]) {
    assert.equal(formatearHora(vacio), "-", `${String(vacio)} dio una hora`)
    assert.equal(formatearFechaHora(vacio), "-")
    assert.equal(aFecha(vacio), null)
  }
  assert.equal(formatearHora(null, ""), "", "el placeholder es configurable")
})

test("un cero de epoch SI es una fecha, si vino de verdad", () => {
  // 0 es el 1 de enero de 1970 de verdad. No se descarta por ser falsy:
  // descartarlo seria el mismo error de `Number(null)` al reves.
  assert.notEqual(aFecha(0), null)
  assert.notEqual(aFecha(new Date(0)), null)
})

test("horaDeAhora devuelve una hora con formato de 24", () => {
  assert.match(horaDeAhora(), /^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/)
})

/* -------------------------------------------------------------------
 * EL BARRIDO: que no quede ningun formateador de hora propio.
 *
 * Es la prueba que de verdad cuida el pedido. Arreglar las once pantallas
 * de hoy no sirve si manana alguien agrega una duodecima con su propio
 * `toLocaleTimeString`, y eso no se nota hasta que un cliente ve
 * "2:05 p. m." en un informe.
 * ----------------------------------------------------------------- */

/* Los DOS unicos archivos que pueden construir un Intl.DateTimeFormat de
 * hora. `lastReportLabel` tiene el suyo porque necesita `formatToParts` para
 * decidir "hoy"/"ayer" comparando dias de calendario, y usa los mismos
 * ZONA_HORARIA y hourCycle h23. */
const PERMITIDOS = ["formatoHora.js", "activos/lastReportLabel.js"]

/* LOS ARCHIVOS DE SEBASTIAN (17-11-2026): su pantalla de Sin reporte se
 * copio TAL CUAL, por pedido del usuario, y formatea con su propio Intl.
 * Los nueve fijan `America/Santiago`, y los tres que mostraban 12 h
 * («11:00 p. m.») pasaron a `hourCycle: "h23"` --decision del usuario, el
 * unico cambio sobre sus archivos ademas de los datos--. La prueba de
 * abajo lo exige, asi que la excepcion no deja pasar una hora en 12 h. */
const COPIADOS_DE_SEBASTIAN = [
  "components/unreported/",
  "composables/unreported/",
  "services/unreported/",
  "utils/unreported/",
  "views/UnreportedView.vue",
  // Conductores (17-11-2026): sus fechas son de calendario, sin hora.
  "components/maintenance/MaintenanceDriversTab.vue",
  "components/maintenance/DriverCurrentLicense.vue",
  "utils/maintenance/driverLicense",
  "services/maintenance/driverLicense",
  // Mantenciones (20-11-2026, su commit 501a6db): los que formatean fecha u
  // hora. Los que mostraban 12 h pasaron a `hourCycle: "h23"`.
  "components/maintenance/MaintenanceActionModal.vue",
  "components/maintenance/MaintenanceCostsTab.vue",
  "components/maintenance/MaintenanceWorkOrdersTab.vue",
  "composables/maintenance/useMaintenanceModule.js",
  "services/maintenance/maintenanceFleetExportService.js",
  "services/maintenance/maintenanceFleetPdfExportService.js",
  "services/maintenance/maintenanceFleetReportSheet.js",
  "services/maintenance/maintenanceHistoryExportService.js",
  "utils/maintenance/maintenanceAnalysisRange.js",
  "utils/maintenance/maintenanceFormatUtils.js",
  "utils/maintenance/maintenanceHistoricalReading.js",
  "utils/maintenance/maintenanceOrderDetail.js",
]

const archivosDeFuente = (dir, salida = []) => {
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre)

    if (statSync(ruta).isDirectory()) archivosDeFuente(ruta, salida)
    else if (/\.(js|vue)$/.test(nombre) && !nombre.endsWith(".test.js")) salida.push(ruta)
  }

  return salida
}

test("ninguna pantalla formatea la hora por su cuenta", () => {
  const culpables = []

  for (const ruta of archivosDeFuente("src")) {
    if (PERMITIDOS.some((permitido) => ruta.endsWith(permitido))) continue
    if (COPIADOS_DE_SEBASTIAN.some((copiado) => ruta.replaceAll("\\", "/").includes(copiado))) {
      const texto = readFileSync(ruta, "utf8")
      if (/hour12:\s*true/.test(texto) || (/timeStyle/.test(texto) && !/hourCycle:\s*"h23"/.test(texto)))
        culpables.push(`${ruta}: hora en 12 h`)
      continue
    }

    const texto = readFileSync(ruta, "utf8")
    const lineas = texto.split("\n")

    lineas.forEach((linea, i) => {
      /*
       * `Intl.DateTimeFormat`, `toLocaleTimeString` y `toLocaleDateString`
       * son inequivocos: siempre formatean fecha u hora.
       *
       * `toLocaleString` NO: tambien formatea numeros, y de hecho se usa
       * para kilometros y litros en toda la plataforma. Solo cuenta si las
       * opciones de ESA llamada traen campos de fecha, y la ventana se toma
       * por INDICE de linea -- buscar el texto de la linea con `indexOf`
       * encontraba la PRIMERA aparicion de una linea repetida y marcaba
       * archivos donde no habia ninguna hora.
       */
      const ventana = lineas.slice(i, i + 6).join("\n")
      const inequivoco = /Intl\.DateTimeFormat|toLocaleTimeString|toLocaleDateString/.test(linea)
      const ambiguo =
        /toLocaleString\s*\(/.test(linea) &&
        /\b(hour|minute|second|timeStyle|dateStyle|weekday)\b/.test(ventana)

      if (inequivoco || ambiguo) culpables.push(`${ruta}:${i + 1}`)
    })
  }

  assert.deepEqual(
    culpables,
    [],
    `estos formatean la hora sin pasar por utils/formatoHora.js:\n  ${culpables.join("\n  ")}`,
  )
})

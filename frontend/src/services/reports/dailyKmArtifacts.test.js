import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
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
    resolve(RAIZ, "src/components/reports/EjecutarInforme.vue"),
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

  /*
   * El ENLACE concreto, no una mencion: dejar la variable declarada y
   * desconectarla del visor es exactamente como se vuelve a la pantalla
   * vacia sin que nada avise.
   *
   * El `src` es `urlConZoom`, que es `pdfPreviewUrl` mas el `#zoom=` que
   * entienden los visores del navegador. Se comprueban los dos extremos
   * de la cadena para que no se pueda cortar en el medio.
   */
  assert.ok(
    /:src="urlConZoom"/.test(modal),
    "el visor tiene que apuntar al PDF generado",
  )
  assert.ok(
    /urlConZoom = computed\([\s\S]{0,200}pdfPreviewUrl/.test(modal),
    "y esa URL tiene que salir de los bytes generados, no de otro lado",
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

/*
 * NINGUN INFORME LLEVA PATENTE, Y LA LISTA NO SE ESCRIBE A MANO.
 *
 * La version anterior nombraba cuatro archivos. El informe de consumo se
 * agrego despues, salio con la columna puesta en el PDF y en el Excel, y
 * esta prueba siguio en verde: controlaba los informes que existian el
 * dia que se escribio, no la decision.
 *
 * Ahora la lista la arma `readdirSync`, asi que un informe nuevo entra al
 * control el dia que se crea su generador, sin que nadie se acuerde.
 *
 * Queda afuera a proposito la exportacion del panel de itinerarios
 * (`services/itinerarios/`): ahi las columnas las elige el usuario antes
 * de exportar, y la patente es una de las que puede pedir.
 */
test("ningun informe lleva columna de patente", () => {
  const carpeta = "src/services/reports"
  const generadores = readdirSync(resolve(RAIZ, carpeta))
    .filter((nombre) => /(Pdf|Excel)\.js$/.test(nombre))
    .sort()

  /* Si el filtro deja de encontrar los generadores, la prueba pasaria
   * vacia y no controlaria nada. */
  assert.ok(
    generadores.length >= 6,
    `se esperaban al menos 6 generadores en ${carpeta} y se encontraron ` +
      `${generadores.length}: ${generadores.join(", ")}`,
  )

  for (const nombre of generadores) {
    const archivo = `${carpeta}/${nombre}`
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
 * EL CONSUMO NO DICE DE QUE CONTADOR SALIERON LOS LITROS.
 *
 * Que variable CAN se eligio --y que dio la otra-- es una decision
 * nuestra, no un dato del cliente. El modelo la sigue calculando y la
 * sigue exponiendo para la revision interna; lo que no puede es volver
 * al PDF, al Excel ni a la vista previa, que es de donde se saco el
 * 08-10-2026 junto con la seccion de metodologia.
 */
test("el informe de consumo no muestra de que contador salieron los litros", () => {
  for (const archivo of [
    "src/services/reports/fuelPdf.js",
    "src/services/reports/fuelExcel.js",
    "src/composables/reports/useAssetReportExecution.js",
  ]) {
    const codigo = readFileSync(resolve(RAIZ, archivo), "utf8")
    for (const rastro of ["sourceDetail", "sourceLabel", "consumo.alternative"]) {
      assert.ok(
        !codigo.includes(rastro),
        `${archivo} vuelve a mostrar la fuente del consumo (${rastro})`,
      )
    }
  }

  const pdf = readFileSync(resolve(RAIZ, "src/services/reports/fuelPdf.js"), "utf8")
  assert.ok(
    !pdf.includes("Metodología y notas"),
    "el informe de consumo volvio a tener seccion de metodologia",
  )
  assert.ok(
    pdf.includes("report.observations"),
    "los avisos del informe de consumo se perdieron con la metodologia",
  )
})

/*
 * Y TAMPOCO LA LLEVA LA VISTA PREVIA.
 *
 * El PDF y el Excel salen de `services/reports`, pero la tabla que se ve
 * en pantalla antes de exportar la arma el composable, con su propia
 * lista de columnas. Sacarla de los dos artefactos y dejarla en la
 * pantalla seria el mismo descuido al reves.
 */
test("la vista previa de los informes tampoco lleva patente", () => {
  const archivo = "src/composables/reports/useAssetReportExecution.js"
  const codigo = readFileSync(resolve(RAIZ, archivo), "utf8")
  const columnas = codigo.match(/\{ key: "[^"]+", label: "[^"]+" \}/g) || []

  assert.ok(columnas.length >= 10, `se esperaban columnas y hay ${columnas.length}`)
  assert.ok(
    !columnas.some((columna) => columna.includes('label: "Patente"')),
    `${archivo} declara una columna "Patente" en la vista previa`,
  )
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

test("los informes no arman su propia descarga: delegan en la unica", () => {
  const codigo = readFileSync(resolve(RAIZ, "src/services/reports/artefactos.js"), "utf8")

  /*
   * La descarga vive en `utils/descargarArchivo.js`, una sola vez para
   * toda la plataforma. Lo que se comprueba aca es que este modulo la
   * USE y no vuelva a armarla: las dos trampas --el enlace fuera del
   * documento y el blob revocado al instante-- se comprueban alla, en
   * `descargarArchivo.test.js`, junto con el barrido de toda la fuente.
   */
  assert.ok(
    codigo.includes("descargarArchivo"),
    "artefactos.js tiene que usar la descarga compartida",
  )
  assert.ok(
    !/\.download\s*=/.test(codigo),
    "artefactos.js no puede armar su propio enlace de descarga",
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

/*
 * EL CLIC DE EXPORTAR NO ESPERA NADA.
 *
 * La vista previa ya genero el archivo: el boton solo tiene que bajarlo.
 * El 05-10-2026 tardaba segundos porque antes de bajar hacia tres cosas
 * que no necesitaba: esperar dos cuadros de animacion --con miles de
 * filas en pantalla, cientos de ms cada uno--, recolectar graficos que
 * estas plantillas no tienen, y un `await import` incondicional de
 * `routeReportService`, que arrastra 557 KB de jsPDF, motor de rutas y
 * geocodificado inverso.
 */
test("el camino de exportacion no importa nada pesado antes de descargar", () => {
  const codigo = readFileSync(
    resolve(RAIZ, "src/composables/reports/useAssetReportExecution.js"),
    "utf8",
  )

  /*
   * Acotado a `exportPdf`, donde vive la puerta de descarga. Hay otro
   * import del mismo modulo en `executeReport` --el informe de
   * recorrido-- que es otro camino: comparar posiciones contra el
   * primero que aparezca en el archivo da un resultado que no significa
   * nada.
   */
  const desde = codigo.indexOf("const exportPdf = async")
  assert.ok(desde > 0, "se pudo ubicar exportPdf")
  const funcion = codigo.slice(desde)

  const salida = funcion.indexOf('descargarArtefactoDeServidor("pdf")')
  const delegacion = funcion.indexOf("exportarInformeDedicado()")

  assert.ok(salida > 0, "exportPdf tiene que pasar por la puerta de descarga")
  assert.ok(delegacion > 0, "y delegar el informe de recorrido")
  assert.ok(
    salida < delegacion,
    "la puerta tiene que correr ANTES de delegar: `exportarInformeDedicado` " +
      "arranca con el guardia de `ultimaEjecucion`, que estos informes nunca " +
      "asignan, y en Firefox el boton no hacia NADA (05-10-2026).",
  )

  /*
   * El import pesado --557 KB: jsPDF, el motor de rutas, el geocodificado
   * inverso-- vive en `exportarInformeDedicado`, que ahora es SOLO del
   * informe de recorrido. Comparar posiciones en el archivo no sirve:
   * esa funcion se declara antes que `exportPdf` pero se ejecuta despues.
   * Lo que se verifica es que no quede ninguna descarga de artefactos
   * ahi adentro, asi que estos cuatro informes no pueden llegar a pagar
   * ese import.
   */
  // Sin comentarios: lo que importa es lo que el codigo HACE, y los
  // comentarios de esa funcion nombran la puerta para explicar por que
  // no la usa.
  const sinComentarios = (texto) =>
    texto.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "")

  const dedicada = sinComentarios(
    codigo.slice(
      codigo.indexOf("const exportarInformeDedicado"),
      codigo.indexOf("const exportPdf = async"),
    ),
  )
  assert.ok(
    dedicada.includes('await import("../../services/reports/routeReportService.js")'),
    "el import pesado sigue siendo del informe de recorrido",
  )
  for (const campo of ["pdfBytes", "excelBytes", "descargarArtefactoDeServidor"]) {
    assert.ok(
      !dedicada.includes(campo),
      `exportarInformeDedicado no puede tocar ${campo}: los informes con ` +
        "archivo ya salieron antes, sin pagar los 557 KB",
    )
  }

  /*
   * Y la puerta descarga SIN ESPERAR: un `await` entre el clic y la
   * descarga mete un microtask, y algunos navegadores bloquean una
   * descarga que no sale del gesto del usuario.
   */
  const puerta = codigo.slice(
    codigo.indexOf("const descargarArtefactoDeServidor"),
    codigo.indexOf("const exportExcel"),
  )
  assert.equal(
    (puerta.match(/await/g) || []).length,
    0,
    "la puerta de descarga no puede esperar nada",
  )

  /*
   * LAS DOS RAMAS DECIDEN CON EL MISMO DATO. El defecto de Firefox fue
   * exactamente esto: el Excel miraba la pantalla y el PDF su argumento.
   */
  for (const formato of ["pdf", "excel"]) {
    assert.ok(
      codigo.includes(`descargarArtefactoDeServidor("${formato}")`),
      `${formato} tiene que decidir por la puerta unica`,
    )
  }
  assert.ok(
    !/LEE_DEL_SERVIDOR\.has\((?!vista\?\.renderer|templateSnapshot)/.test(codigo),
    "nadie mas puede preguntarle a LEE_DEL_SERVIDOR por su cuenta",
  )

  // La descarga se importa estatica: un import dinamico mete un microtask
  // entre el clic y la descarga.
  assert.ok(
    /^import \{ descargarArchivo \}/m.test(codigo),
    "descargarArchivo tiene que importarse estatico",
  )

  const modal = readFileSync(
    resolve(RAIZ, "src/components/reports/EjecutarInforme.vue"),
    "utf8",
  )
  assert.ok(
    /if \(!esKilometraje\.value\) \{\s*\n\s*await waitForPaint\(\)/.test(modal),
    "no se espera el repintado cuando el archivo ya esta generado",
  )
  assert.ok(
    modal.includes("Preparando descarga…"),
    "el boton tiene que avisar mientras prepara, para los que si tardan",
  )
})

test("todos los informes con artefactos muestran SU PDF en la vista previa", () => {
  /*
   * `CON_ARTEFACTOS` decide si la pantalla muestra el PDF generado o cae
   * al render HTML generico. El 06-10-2026 los dos informes de horas de
   * motor no estaban en la lista: se descargaba el PDF correcto y la
   * pantalla mostraba otra cosa -- "Datos generales", "Eventos /
   * Movimiento / Detenidos"--, que es justo lo que esta lista evita.
   *
   * La fuente de verdad es `LEE_DEL_SERVIDOR` del composable: todo
   * informe que trae su archivo del servidor tiene que mostrarlo.
   */
  const modal = readFileSync(
    resolve(RAIZ, "src/components/reports/EjecutarInforme.vue"),
    "utf8",
  )
  const composable = readFileSync(
    resolve(RAIZ, "src/composables/reports/useAssetReportExecution.js"),
    "utf8",
  )

  const renderers = (texto, nombre) => {
    const i = texto.indexOf(nombre)
    assert.ok(i > 0, `no se encontró ${nombre}`)
    const bloque = texto.slice(i, texto.indexOf("])", i))
    return new Set(bloque.match(/"[a-z-]+-(basic|pro)"/g)?.map((x) => x.slice(1, -1)) || [])
  }

  const enPantalla = renderers(modal, "const CON_ARTEFACTOS = new Set([")
  const delServidor = new Set([
    ...renderers(composable, "const ES_KILOMETRAJE_DIARIO = new Set(["),
    ...renderers(composable, "const ES_EXCESOS = new Set(["),
    ...renderers(composable, "const ES_HORAS_MOTOR = new Set(["),
  ])

  const faltan = [...delServidor].filter((r) => !enPantalla.has(r))
  assert.deepEqual(
    faltan, [],
    `estos informes descargan un PDF que la pantalla NO muestra: ${faltan.join(", ")}`,
  )
})

/*
 * LA TABLA DE UN VEHICULO QUE CRUZA DE PAGINA (23-12-2026): el subtotal se
 * repetia al pie de cada pagina y la pagina siguiente empezaba sin decir de
 * quien eran las filas. Y el dia parcial no decia hasta que hora se conto.
 */
test("km diario básico: subtotal una vez, «(continuación)» y la hora del día parcial", async () => {
  const dias = Array.from({ length: 80 }, (_, i) => {
    const d = new Date(Date.UTC(2026, 8, 1 + i))
    return fila({ fecha: d.toISOString().slice(0, 10), km_gps: 10 + i, parcial: i === 79 })
  })
  const report = await buildDailyKmReport({
    desde: dias[0].fecha, hasta: dias[79].fecha, version: "basico", resumenes: dias,
    ahora: new Date("2026-11-19T17:32:00Z"),
  })
  const artefactos = await buildDailyKmArtifacts(report)
  const texto = Buffer.from(artefactos.pdfBytes).toString("latin1")
  const cuenta = (re) => (texto.match(re) || []).length
  assert.ok(artefactos.paginas >= 3, `el vehiculo ocupa ${artefactos.paginas} paginas`)
  assert.equal(cuenta(/\(Subtotal\)/g), 1, "el subtotal sale una sola vez")
  assert.equal(cuenta(/continuaci/g), artefactos.paginas - 1, "cada pagina siguiente dice de quién es")
  // La celda parte el texto en dos lineas y el PDF escapa los parentesis.
  assert.ok(/parcial, hasta\)[\s\S]{0,60}\(14:32/.test(texto), "el día parcial dice hasta qué hora de Chile")
  assert.ok(/sin redondear/.test(texto), "y el informe dice cómo redondea")
})

test("km diario profesional: la hora de inicio y fin del día es la de Chile", async () => {
  // Medido en produccion el 23-12-2026: ts_ini 2026-12-21T03:18:40+00:00 salia «03:18».
  const report = await buildDailyKmReport({
    desde: "2026-12-21", hasta: "2026-12-21", version: "profesional",
    resumenes: [fila({ fecha: "2026-12-21", ts_ini: "2026-12-21T03:18:40+00:00", ts_fin: "2026-12-22T02:55:00+00:00" })],
    ahora: new Date("2026-12-23T12:00:00Z"),
  })
  const texto = Buffer.from((await buildDailyKmArtifacts(report)).pdfBytes).toString("latin1")
  assert.ok(/\(00:18\)/.test(texto) && /\(23:55\)/.test(texto), "00:18 y 23:55, no 03:18 y 02:55")
  assert.ok(!/\(03:18\)/.test(texto))
})

test("km diario: un vehículo consultado sin ningún dato aparece con el motivo", async () => {
  const report = await buildDailyKmReport({
    desde: "2026-10-01", hasta: "2026-10-02", version: "basico",
    resumenes: [fila({ fecha: "2026-10-01" })],
    vehiculosDelInforme: 3,
    sinDatos: [
      { device_id: 7, vehiculo: "Camión Mudo", ultimoReporte: null },
      { device_id: 8, vehiculo: "Camión Viejo", ultimoReporte: "2026-09-20T15:00:00+00:00" },
    ],
    ahora: new Date("2026-10-04T12:00:00Z"),
  })
  assert.equal(report.model.totals.assets, 3, "consultados = incluidos en la cuenta")
  const texto = Buffer.from((await buildDailyKmArtifacts(report)).pdfBytes).toString("latin1")
  assert.ok(/Camión Mudo: nunca reportó/.test(texto.normalize()) || /Mudo: nunca report/.test(texto), "el que nunca reportó lo dice")
  assert.ok(/20-09-2026/.test(texto), "el otro dice su último reporte")
})

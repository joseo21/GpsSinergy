/*
 * EL EDITOR DE SCRIPTS, en Firefox de verdad.
 *
 * Fija las tres cosas que la pantalla tiene que hacer cumplir, porque
 * ninguna se ve en una prueba de node: el editor no es un `<textarea>`
 * pelado --lleva números de línea y resaltado, y el resaltado va en un
 * `<pre>` DEBAJO del campo, así que si se desalinean nadie lo nota desde
 * node--, las plantillas insertan código que de verdad compila, y
 * GUARDAR no se habilita hasta que la prueba corrió.
 *
 *     SPEC=variables.mjs ./pruebas-navegador/correr_descarga_firefox.sh
 */
import { strict as assert } from "node:assert"
import { mkdirSync } from "node:fs"
import { firefox } from "playwright"

import { para } from "./datos.mjs"

const BASE = process.env.BASE_URL
const nav = await firefox.launch()
const ctx = await nav.newContext({ viewport: { width: 1600, height: 1000 } })
const p = await ctx.newPage()
const errores = []
p.on("pageerror", (e) => errores.push(String(e)))

await ctx.route("**/*", async (r) =>
  r.request().url().startsWith(BASE) ? r.continue() : r.abort())
await ctx.route("**/api/**", async (r) =>
  r.fulfill({ status: 200, contentType: "application/json",
              body: JSON.stringify(para(r.request().url(), r.request().postData())) }))

/*
 * LA PANTALLA TIENE DIRECCION PROPIA desde el 20-10-2026: era una solapa
 * del panel de flota y se mudo al menu principal. Se entra por la URL,
 * que es ademas la mitad de lo que hay que probar -- si el guard de la
 * ruta o la lista de secciones se rompen, esto no carga.
 */
await p.goto(`${BASE}/app/company-001/configuracion/variables`, { waitUntil: "networkidle" })
await p.waitForTimeout(2000)

mkdirSync("/salida/variables", { recursive: true })

await p.getByText("Variables calculadas", { exact: true }).first().waitFor({ timeout: 20000 })
await p.waitForTimeout(600)

/* Y la barra de secciones ofrece las otras tres, sin volver al menu. */
for (const otra of ["limites", "etiquetas", "avanzado"]) {
  const enlace = p.locator(`[data-prueba="configuracion-${otra}"]`)
  assert.equal(await enlace.count(), 1, `la barra ofrece «${otra}»`)
}
console.log("  barra de secciones     : las cuatro pantallas de configuración")

/*
 * `innerText` devuelve el texto YA TRANSFORMADO POR EL CSS, asi que un
 * rotulo con `uppercase` llega en mayusculas: «Definiciones» sale
 * «DEFINICIONES». Es la misma trampa que el boton que se ve «EXPORTAR
 * PDF» y en el DOM dice «Exportar PDF». Se compara sin distinguir
 * mayusculas y se termina el problema.
 */
const contiene = (texto, t) => texto.toLowerCase().includes(t.toLowerCase())

/* ── 1. LA LISTA VACIA, con sus indicadores ───────────────────────── */
let texto = await p.innerText("body")
console.log(`  indicadores            : ${contiene(texto, "Definiciones")}`)
assert.ok(
  contiene(texto, "Todavía no hay ninguna variable"),
  "sin definiciones, la lista lo dice en vez de mostrar una tabla vacía",
)
assert.ok(contiene(texto, "Definiciones") && contiene(texto, "Leen la ficha"),
          "y los cuatro indicadores están")

/* ── 2. EL EDITOR ─────────────────────────────────────────────────── */
await p.getByRole("button", { name: "Nueva variable" }).click()
await p.waitForTimeout(500)
await p.screenshot({ path: "/salida/variables/editor.png", fullPage: true })

const campo = p.locator("textarea").first()
await campo.waitFor({ timeout: 10000 })

/*
 * EL RESALTADO Y LOS NUMEROS DE LINEA. El `<pre>` va debajo del campo y
 * tiene que tener la MISMA metrica: si se desalinean, el resaltado queda
 * una linea mas abajo y el editor se vuelve inusable. Se compara la
 * altura de linea de los dos, que es lo que lo rompe.
 */
const metrica = await p.evaluate(() => {
  const ta = document.querySelector("textarea")
  const pre = ta.parentElement.querySelector("pre")
  const de = (el) => {
    const c = getComputedStyle(el)
    return [c.fontFamily, c.fontSize, c.lineHeight, c.paddingTop, c.paddingLeft].join("|")
  }
  return { campo: de(ta), pintado: de(pre) }
})
console.log(`  métrica del campo      : ${metrica.campo}`)
assert.equal(
  metrica.campo, metrica.pintado,
  "el campo y el resaltado tienen que tener la MISMA tipografía, interlineado y " +
  "relleno, o el resaltado se desalinea una línea",
)

const numeros = await p.locator("pre").first()
  .evaluate((el) => el.parentElement.previousElementSibling.innerText.trim().split("\n").length)
console.log(`  números de línea       : ${numeros}`)
assert.ok(numeros > 3, `el editor abre con comentarios de ejemplo y sus números de línea (${numeros})`)

const coloreado = await p.locator("pre").first().evaluate(
  (el) => [...el.querySelectorAll("span")].map((s) => getComputedStyle(s).color)
    .filter((c) => c !== "rgb(223, 230, 245)").length,
)
console.log(`  trozos resaltados      : ${coloreado}`)
assert.ok(coloreado > 2, "hay resaltado de sintaxis, no texto plano")

/* ── 3. GUARDAR ESTA DESHABILITADO HASTA PROBAR ───────────────────── */
const guardar = p.locator('[data-prueba="pie-guardar"]')
assert.equal(
  await guardar.isDisabled(), true,
  "Guardar arranca deshabilitado: una variable se mira corrida antes de guardarla",
)

/* ── 4. UNA PLANTILLA INSERTA CODIGO ──────────────────────────────── */
await p.getByRole("button", { name: "Dividir por 1000" }).click()
await p.waitForTimeout(250)
const guion = await campo.inputValue()
console.log(`  la plantilla insertó   : ${guion.split("\n").length} líneas`)
assert.ok(
  guion.includes('out["litros_usados"]') && guion.includes('var["fuel_used"]'),
  "la plantilla trae el script completo, con la forma canónica var[...] y out[...]",
)

/* Y completa el nombre interno si estaba vacío. */
const clave = await p.locator('input[placeholder="litros_estanque"]').inputValue()
console.log(`  nombre interno         : ${clave}`)
assert.equal(clave, "litros_usados",
             "el nombre se completa desde la plantilla: la API exige que coincidan")

/* ── 4 bis. DOS COLUMNAS, Y EL CONTENEDOR QUE LAS DECIDE ────────── */
//
// Esta pantalla se acomoda con DIECISEIS clases `@…/panel:`, y hasta el
// 20-10-2026 el contenedor lo declaraba `FleetListPanel` --la barra que
// la separaba del mapa--. Al mudarse al menu, si la pagina nueva no
// declara `@container/panel` ninguna de las dieciseis se aplica nunca y
// el editor queda para siempre en su acomodo mas angosto, en una
// pantalla de 1.280 px, SIN QUE NADA FALLE.
//
// Por eso se miden las dos orillas: ancho -> dos columnas, angosto ->
// una. Antes esto se probaba arrastrando la barra; ahora lo decide la
// ventana, que es lo que cambio.
const columnas = async () =>
  p.evaluate(() => {
    /*
     * Por `data-prueba` y no por el texto: la barra lateral de Activos
     * tambien CONTIENE «Variables disponibles», asi que buscar por texto
     * devolvia la barra y la prueba medía otra cosa.
     */
    const aside = document.querySelector('[data-prueba="senales-del-equipo"]')
    const ta = document.querySelector("textarea")
    if (!ta) return null
    const b = ta.getBoundingClientRect()
    if (!aside) return { aLaDerecha: false, altoEditor: Math.round(b.height), anchoPanelSenales: 0 }
    const a = aside.getBoundingClientRect()
    return {
      aLaDerecha: a.left >= b.right - 2,
      altoEditor: Math.round(b.height),
      anchoPanelSenales: Math.round(a.width),
    }
  })

const anchas = await columnas()
console.log(`  dos columnas a 1600 px : ${JSON.stringify(anchas)}`)
assert.ok(
  anchas?.aLaDerecha,
  "con la pantalla ancha, las variables disponibles van a la DERECHA del editor: "
  + "si esto falla, la página nueva se olvidó de declarar @container/panel",
)
assert.ok(
  anchas.altoEditor > 120,
  `y el editor conserva su alto (${anchas.altoEditor} px): con flex-1 en columna `
  + "se quedaba en cero",
)

await p.setViewportSize({ width: 820, height: 1000 })
await p.waitForTimeout(500)
const angostas = await columnas()
console.log(`  una columna a 820 px   : ${JSON.stringify(angostas)}`)
assert.equal(
  angostas?.aLaDerecha, false,
  "y por debajo de 896 px es UNA columna: el panel de señales baja, no se "
  + "aprieta al lado del editor",
)

await p.setViewportSize({ width: 1600, height: 1000 })
await p.waitForTimeout(500)

/* ── 5. LOS TRES PASOS, Y EL PIE EN LOS TRES ─────────────────────── */
//
// La pantalla vieja metia todo en una vista: el editor, las solapas de
// prueba cortadas arriba a la derecha, y abajo los filtros y la lista de
// vehiculos en dos columnas angostas. «Probar script» y «Guardar»
// quedaban abajo a la derecha, lejos del editor.
texto = await p.innerText("body")
for (const n of ["Script", "Probar", "A qué vehículos"]) {
  assert.ok(contiene(texto, n), `el paso «${n}» esta en la barra de pasos`)
}

/*
 * EL PIE TIENE QUE ESTAR EN LOS TRES PASOS. Es el requisito, y es lo
 * unico que una prueba de node no puede ver: que Guardar se vea siempre
 * importa porque el requisito es probar antes de guardar, y un boton que
 * hay que ir a buscar a otro paso se lee como que desde este paso no se
 * puede guardar.
 */
/*
 * Por `data-prueba` y no por el texto: el boton de probar dice
 * «Probando…» mientras corre --el cambio de paso dispara la prueba en
 * vivo-- asi que buscarlo por su nombre fallaba por una carrera, no
 * porque el boton no estuviera.
 */
const pie = ["pie-probar", "pie-guardar", "pie-cancelar"]
for (const n of ["Script", "Probar", "A qué vehículos"]) {
  await p.getByRole("button", { name: new RegExp(n) }).first().click()
  await p.waitForTimeout(350)
  for (const b of pie) {
    const visible = await p.locator(`[data-prueba="${b}"]`).isVisible()
    assert.ok(visible, `«${b}» se ve tambien en el paso «${n}»`)
  }
}
console.log("  pie en los tres pasos  : sí")

/* ── 5 bis. EL PANEL «VARIABLES DISPONIBLES» ─────────────────────── */
//
// Existe porque escribir un script contra `var["..."]` exigia saberse
// los nombres de memoria.
await p.getByRole("button", { name: /Script/ }).first().click()
await p.waitForTimeout(500)
const panel = p.locator('[data-prueba="senales-del-equipo"]')
await panel.waitFor({ timeout: 10000 })
let panelTexto = await panel.innerText()
console.log(`  grupos del panel       : ${
  ["GPS y movimiento", "Motor y CAN", "Combustible"]
    .filter((g) => contiene(panelTexto, g)).length} de 3`)
for (const g of ["GPS y movimiento", "Motor y CAN", "Combustible"]) {
  assert.ok(contiene(panelTexto, g), `el panel agrupa por «${g}»`)
}

/* EL NOMBRE EN CASTELLANO Y EL TECNICO, los dos: uno para entender y el
 * otro para escribir. */
assert.ok(contiene(panelTexto, "Velocidad") && contiene(panelTexto, 'var["speed"]'),
          "cada señal muestra su nombre en castellano y su nombre tecnico")

/* EL ULTIMO VALOR CON SU UNIDAD. Un nombre sin valor no dice si el
 * sensor esta midiendo, que es la pregunta de quien escribe el script. */
assert.ok(/62\s*km\/h/.test(panelTexto),
          `el ultimo valor va con su unidad: ${panelTexto.slice(0, 120)}`)
assert.ok(contiene(panelTexto, "301.051 min") || contiene(panelTexto, "301051 min"),
          "las horas de motor salen en minutos, que es la unidad del diccionario")

/* LOS CAMPOS DE LA FICHA, en su propio bloque: no los manda el equipo. */
assert.ok(contiene(panelTexto, "De la ficha del vehículo")
          && contiene(panelTexto, 'ficha["capacidad_estanque_l"]'),
          "los campos de la ficha van aparte, con la forma ficha[...]")
assert.ok(contiene(panelTexto, "sin cargar"),
          "y un campo sin cargar lo dice, en vez de mostrar un cero")

/* LOS NUMEROS CRUDOS NO SE OFRECEN, y se dice por que. */
assert.ok(contiene(panelTexto, "sin nombre") && contiene(panelTexto, "115"),
          "los parametros sin definicion van juntos y con su numero")
assert.ok(
  contiene(panelTexto, "diccionario del modelo"),
  "y dice que hacer para usarlos: ponerles nombre en el diccionario del modelo",
)

/*
 * UN CLIC INSERTA EN EL CURSOR, SIN SALTO DE LINEA. Es otra operacion
 * que insertar una plantilla --que es un bloque y va en su propia
 * linea-- y una señal se mete en el MEDIO de una expresion.
 */
await campo.fill('out["x"] = ')
await campo.click()
await p.keyboard.press("End")
await panel.getByRole("button", { name: /Velocidad/ }).first().click()
await p.waitForTimeout(300)
const conSenal = await campo.inputValue()
console.log(`  tras el clic           : ${JSON.stringify(conSenal)}`)
assert.equal(conSenal, 'out["x"] = var["speed"]',
             "la señal entra EN EL CURSOR y sin salto de linea")

/* ── 5 ter. LA SEÑAL QUE LOS INFORMES NO CREEN ───────────────────── */
//
// El selector de alcance la SACA de la lista, y ahi corresponde. Aca hay
// que mostrarla: el dato LLEGA, y quien escribe el script tiene que
// entender por que no lo puede usar --y que se arregla en el vehiculo y
// no en el script--. El motivo lo escribe la funcion del informe.
await panel.locator('[data-prueba="panel-equipo"]').selectOption("999")
await p.waitForTimeout(900)
panelTexto = await panel.innerText()
assert.ok(contiene(panelTexto, "Nivel de combustible")
          && contiene(panelTexto, "No se inserta"),
          "la señal invalida se muestra, en gris y marcada")
assert.ok(contiene(panelTexto, "el equipo no lo mide"),
          "con el motivo que escribe la funcion del informe de consumo")
assert.ok(contiene(panelTexto, "ID de la sonda"),
          "y el de la sonda, que es la otra regla")

/* Y NO SE PUEDE INSERTAR: no es un boton. */
const insertables = await panel.getByRole("button").allInnerTexts()
assert.ok(
  !insertables.some((x) => contiene(x, "Nivel de combustible")),
  `la señal invalida no es clickeable: ${JSON.stringify(insertables)}`,
)
console.log("  señal invalida         : se ve, con motivo, y no se inserta")

await p.screenshot({ path: "/salida/variables/paso1.png", fullPage: true })

/* ── 6. PASO 2: LAS DOS PRUEBAS, LAS DOS A LA VISTA ──────────────── */
//
// Eran solapas y la de lecturas REALES quedaba escondida detras de la
// otra: se iteraba con valores inventados y nadie veia lo que el script
// hace con los huecos y los ceros del sensor.
await campo.fill('crudo = var["fuel_used"]\nout["litros_usados"] = crudo / 1000\n')
await p.waitForTimeout(800)
await p.getByRole("button", { name: /Probar/ }).first().click()
await p.waitForTimeout(500)
texto = await p.innerText("body")
assert.ok(contiene(texto, "Con valores escritos a mano")
          && contiene(texto, "Sobre lecturas reales"),
          "las dos formas de probar estan a la vista al mismo tiempo")
assert.ok(contiene(texto, "fuel_used"),
          "la de valores a mano trae un campo por cada señal que el script lee")

/* LA TABLA DE LECTURAS REALES, SIN CORTAR. En la pantalla vieja entraba
 * en una columna de 420 px y la columna «Lo que uso» --la que dice por
 * que una fila dio «sin dato»-- quedaba ilegible. */
// Por `data-prueba`: el selector del panel de señales y el de la previa
// real tienen las dos la misma opcion «elegí un vehículo», asi que
// buscar por texto agarraba el del paso 1, que esta oculto.
await p.locator('[data-prueba="prueba-real-equipo"]').selectOption({ label: "SCLK84 CAN" })
await p.waitForTimeout(1200)
texto = await p.innerText("body")
console.log(`  previa real            : ${contiene(texto, "sin dato")}`)
assert.ok(
  contiene(texto, "Las últimas 2 lecturas") && contiene(texto, "sin dato"),
  "la previa sobre lecturas reales muestra tambien las filas que dan «sin dato»",
)
assert.ok(contiene(texto, "Lo que usó"),
          "y la columna que dice con que valores corrio")

await p.screenshot({ path: "/salida/variables/paso2.png", fullPage: true })

/* ── 6 bis. RECIEN AHORA SE PUEDE GUARDAR ────────────────────────── */
//
// Y NO ANTES: la corrida automatica del editor no marca «probado». Si
// contara, Guardar se habilitaria al abrir --sobre un resultado que es
// «sin dato» por construccion, porque los campos estan vacios-- y el
// requisito de probar antes de guardar quedaria en un adorno.
assert.equal(
  await guardar.isDisabled(), true,
  "la corrida automatica del editor NO habilita Guardar",
)

await p.locator('[data-prueba="pie-probar"]').click()
await p.waitForTimeout(1200)

/* ── 6 ter. EL NOMBRE PARA EL CLIENTE FRENA GUARDAR ──────────────── */
//
// El 19-10-2026 la primera variable de produccion salio con
// `etiqueta = "estado_vehiculo"`: el campo estaba LLENO, con el nombre
// tecnico adentro, y la tarjeta del mapa mostraba una clave con guion
// bajo. Las DOS reglas, porque ninguna sola alcanza: obligatorio a secas
// se cumple pegando la clave --que es lo que paso-- y prohibir la copia
// sin obligar deja el campo vacio.
// Al paso 1, que es donde vive el campo --y donde se corrige--. El pie
// con Guardar esta en los tres, asi que desde aca se ve igual si frena.
await p.getByRole("button", { name: /Script/ }).first().click()
await p.waitForTimeout(400)

const etiqueta = p.locator('[data-prueba="campo-etiqueta"]')
const avisoEtiqueta = p.locator('[data-prueba="aviso-etiqueta"]')

console.log(`  sin nombre de cliente  : Guardar ${await guardar.isDisabled() ? "frenado" : "HABILITADO"}`)
assert.equal(await guardar.isDisabled(), true,
             "probado pero SIN nombre para el cliente, Guardar sigue frenado")
assert.ok((await avisoEtiqueta.innerText()).includes("Hace falta"),
          "y el aviso cuelga del campo, no al pie del formulario")

/* La copia de la clave tampoco pasa, ni disfrazada. */
for (const copia of ["litros_usados", "Litros_Usados", "litros usados"]) {
  await etiqueta.fill(copia)
  await p.waitForTimeout(250)
  assert.equal(await guardar.isDisabled(), true,
               `«${copia}» es la clave con otra cara y no habilita Guardar`)
}
const avisoCopia = await avisoEtiqueta.innerText()
console.log(`  copiando la clave      : ${avisoCopia.slice(0, 58)}…`)
assert.ok(avisoCopia.includes("nombre interno"),
          "y el aviso dice por que, no solo que esta mal")

await etiqueta.fill("Litros usados en el viaje")
await p.waitForTimeout(300)
assert.equal(await avisoEtiqueta.count(), 0, "con un nombre de verdad, el aviso se va")
assert.equal(
  await guardar.isDisabled(), false,
  "con la prueba EXPLICITA corrida sin error y el nombre puesto, Guardar se habilita",
)
console.log("  guardar tras probar    : habilitado")

/* ── 6 quater. LA CASILLA DEL DETALLE DEL VEHICULO ──────────────── */
//
// Viene MARCADA: agregar una opcion no puede cambiar lo que ya se veia.
const casilla = p.locator('[data-prueba="campo-mostrar-detalle"]')
console.log(`  mostrar en el detalle  : ${await casilla.isChecked() ? "marcada" : "DESMARCADA"}`)
assert.equal(await casilla.isChecked(), true,
             "«Mostrar en el detalle del vehículo» viene marcada por defecto")

/* Y desmarcarla NO frena Guardar: no es un requisito, es una eleccion.
   Tampoco apaga la variable -- eso lo hace el interruptor de activa. */
await casilla.uncheck()
await p.waitForTimeout(250)
assert.equal(await casilla.isChecked(), false, "se puede desmarcar")
assert.equal(await guardar.isDisabled(), false,
             "desmarcarla no frena Guardar: es una eleccion, no un requisito")
await casilla.check()

/* ── 7. PASO 3: UNA FILA POR VEHICULO, CON EL NOMBRE COMPLETO ────── */
//
// En dos columnas angostas las patentes salian cortadas --«HWFY29 - C…»--
// y el nombre es lo unico que identifica al vehiculo.
await p.getByRole("button", { name: /A qué vehículos/ }).first().click()
await p.waitForTimeout(600)
texto = await p.innerText("body")

assert.ok(contiene(texto, "Compatibles con este script"),
          "el filtro de compatibilidad esta")
for (const f of ["Con CAN", "Con temperatura", "Con entradas digitales",
                 "Con nivel de combustible"]) {
  assert.ok(contiene(texto, f), `el filtro rapido «${f}» esta`)
}

/* Los contadores de cada filtro, sacados de lo que manda cada equipo. */
const cuenta = async (nombre) => {
  const t = await p.getByRole("button", { name: new RegExp(`^${nombre}`) }).first().innerText()
  return Number((t.match(/(\d+)\s*$/) || [])[1])
}
const conCan = await cuenta("Con CAN")
const conTemp = await cuenta("Con temperatura")
console.log(`  con CAN / temperatura  : ${conCan} / ${conTemp}`)
assert.equal(conCan, 3, "el contador de «Con CAN» sale de los sensores de cada equipo")
assert.equal(conTemp, 1, "y el de temperatura tambien")

/*
 * EL FILTRO DE COMPATIBILIDAD, prendido por defecto: de los seis
 * equipos, solo los dos que mandan `fuel_used` quedan en la lista.
 */
assert.ok(contiene(texto, "2 en la lista"),
          "con el filtro prendido quedan los 2 que mandan fuel_used, no los 6")

/* EL CONTADOR DE ELEGIDOS, a la vista y en palabras. */
await p.getByRole("button", { name: /^Elegir los 2 compatibles/ }).click()
await p.waitForTimeout(300)
texto = await p.innerText("body")
console.log(`  tras elegir            : ${contiene(texto, "2 vehículos elegidos")}`)
assert.ok(contiene(texto, "2 vehículos elegidos"),
          "el contador de elegidos se lee sin interpretar un numero suelto")

/* Un clic en la fila alterna la casilla: la fila entera es el blanco. */
await p.locator("tr").filter({ hasText: "SCLK84" }).first().click()
await p.waitForTimeout(250)
texto = await p.innerText("body")
assert.ok(contiene(texto, "1 vehículo elegido"),
          "un clic en la fila alterna el vehiculo, no solo en la casilla")

/* Apagarlo muestra los seis: nunca deja al usuario encerrado. */
await p.getByRole("button", { name: /^Compatibles con este script/ }).click()
await p.waitForTimeout(400)
texto = await p.innerText("body")
console.log(`  sin filtro             : ${contiene(texto, "6 en la lista")}`)
assert.ok(contiene(texto, "6 en la lista"), "apagando el filtro aparecen los seis")

/*
 * EL NOMBRE COMPLETO, NO TRUNCADO. En dos columnas angostas las
 * patentes salian cortadas --«HWFY29 - C…»-- y el nombre es lo unico
 * que identifica al vehiculo. Se mira el mas largo de las fixtures.
 */
const fila = p.locator("tr").filter({ hasText: "JH3343" }).first()
await fila.waitFor({ timeout: 10000 })
const filaLarga = await fila.innerText()
console.log(`  fila completa          : ${filaLarga.replace(/\n/g, " | ")}`)
assert.ok(
  contiene(filaLarga, "JH3343 - 325 - CERRADURA"),
  `el nombre entero entra en la fila: ${filaLarga}`,
)
assert.ok(/2.?T/i.test(filaLarga), "con su chip de las dos sondas")
assert.ok(contiene(filaLarga, "FMC130"), "y su modelo en columna propia")

/*
 * Y NO SE CORTA EN PANTALLA, que es otra cosa que que el texto este en
 * el DOM: `scrollWidth > clientWidth` es exactamente el truncado.
 */
const cortada = await fila.evaluate((tr) => {
  const celda = tr.children[1]
  return { texto: celda.innerText, cortada: celda.scrollWidth > celda.clientWidth + 1 }
})
console.log(`  ¿truncada?             : ${cortada.cortada}`)
assert.ok(!cortada.cortada, `la celda del nombre no trunca: ${JSON.stringify(cortada)}`)

await p.getByRole("button", { name: /^Compatibles con este script/ }).click()
await p.waitForTimeout(250)

/* ── 7 bis. «QUEDO AFUERA POR LA REGLA DE LOS INFORMES» ──────────── */
//
// No es lo mismo que «no manda esa señal». YT4817 MANDA `fuel_level` y
// la funcion del informe no lo cuenta como medicion, asi que decir solo
// «no es compatible» se lee como un error de la pantalla.
await p.getByRole("button", { name: /Script/ }).first().click()
await p.waitForTimeout(300)
await campo.fill('out["nivel"] = var["fuel_level"]\n')
await p.waitForTimeout(900)
await p.getByRole("button", { name: /A qué vehículos/ }).first().click()
await p.waitForTimeout(600)
texto = await p.innerText("body")
console.log(`  por la regla           : ${contiene(texto, "Quedó afuera por la regla")}`)
assert.ok(
  contiene(texto, "Quedó afuera por la regla de los informes"),
  "los descartados por la regla van aparte y no mezclados con los que no mandan nada",
)
assert.ok(contiene(texto, "YT4817") && contiene(texto, "el equipo no lo mide"),
          "con el nombre del vehiculo y el motivo que escribe la funcion")

await p.screenshot({ path: "/salida/variables/paso3.png", fullPage: true })

/* ── 8. NINGUN NOMBRE TECNICO DEL MOTOR A LA VISTA DEL CLIENTE ───── */
for (const t of ["GuionCortado", "FormulaInvalida", "ast.", "PASOS_MAX"]) {
  assert.ok(!contiene(texto, t), `«${t}» es interno del motor y no va a la pantalla`)
}

/* ── 9. PANTALLA COMPLETA DEL EDITOR ────────────────────────────── */
//
// Lo unico que esta prueba puede ver y una de node no: que el editor sea
// EL MISMO nodo a los dos lados de la mudanza. El texto vive en el
// `v-model`, asi que no alcanza con comparar el texto -- un editor
// duplicado tambien lo mostraria. Lo que distingue mudar de duplicar es
// que siga habiendo UN solo `<textarea>`, y que el cursor sobreviva.
await p.getByRole("button", { name: /Script/ }).first().click()
await p.waitForTimeout(300)

const GUION = [
  'velocidad = var["speed"]',
  'encendido = var["ignition"]',
  "",
  "if encendido == 0:",
  '    out["estado_vehiculo"] = "Apagado"',
  "else:",
  '    out["estado_vehiculo"] = "En marcha"',
  "",
].join("\n")
await campo.fill(GUION)
await p.waitForTimeout(700)

/* El cursor se deja en un lugar reconocible: final de la cuarta linea. */
const CURSOR = GUION.indexOf("if encendido == 0:") + "if encendido == 0:".length
await campo.evaluate((el, i) => {
  el.focus()
  el.selectionStart = i
  el.selectionEnd = i
}, CURSOR)

const antes = {
  textareas: await p.locator("textarea").count(),
  caja: await campo.boundingBox(),
}

await p.locator('[data-prueba="editor-expandir"]').click()
await p.waitForTimeout(500)

const dentro = {
  textareas: await p.locator("textarea").count(),
  caja: await campo.boundingBox(),
  texto: await campo.inputValue(),
  cursor: await campo.evaluate((el) => el.selectionStart),
  /* El padre del editor en pantalla completa es hijo del `body`: eso es
     lo que prueba que salio del `@container/panel`, que con
     `container-type: inline-size` recorta cualquier `fixed` de adentro. */
  enElBody: await campo.evaluate((el) => {
    let n = el
    while (n.parentElement && n.parentElement !== document.body) n = n.parentElement
    return n.parentElement === document.body
  }),
  /* Resaltado y numeros de linea: el `<pre>` con los colores y la
     columna con los 8 numeros tienen que seguir ahi. */
  colores: await p.evaluate(() => {
    const pre = document.querySelector("pre[aria-hidden=true]")
    if (!pre) return 0
    return new Set([...pre.querySelectorAll("span[style*=color]")]
      .map((x) => x.getAttribute("style"))).size
  }),
}

const vp = p.viewportSize()
console.log(`  <textarea> antes/dentro: ${antes.textareas} / ${dentro.textareas}`)
console.log(`  ancho antes/dentro     : ${Math.round(antes.caja.width)} / ${Math.round(dentro.caja.width)} px (pantalla ${vp.width})`)
console.log(`  alto antes/dentro      : ${Math.round(antes.caja.height)} / ${Math.round(dentro.caja.height)} px`)
console.log(`  cursor                 : ${CURSOR} -> ${dentro.cursor}`)
console.log(`  colores distintos      : ${dentro.colores}`)

assert.equal(dentro.textareas, 1,
             "sigue habiendo UN editor: se mudo el nodo, no se hizo otro")
assert.equal(antes.textareas, 1, "y antes tambien habia uno solo")
assert.equal(dentro.texto, GUION, "el texto no se perdio al entrar")
assert.equal(dentro.cursor, CURSOR, "y el cursor quedo donde estaba")
assert.ok(dentro.enElBody,
          "el overlay cuelga del body: un `fixed` dentro del @container se recortaria")
/*
 * LO QUE GANA EXPANDIR CAMBIO CON LA MUDANZA, y el numero de esta prueba
 * con el. Mientras la pantalla era una solapa de 380 px, expandir
 * multiplicaba el ANCHO --de ahi el factor 1,5--. Ahora la pantalla ya
 * ocupa la ventana, asi que el ancho gana lo que ocupaban el relleno de
 * la pagina y la tarjeta de definiciones, y lo que se multiplica es el
 * ALTO: el overlay se queda con la pantalla entera.
 */
assert.ok(dentro.caja.width > antes.caja.width,
          `el editor se ensancha: ${Math.round(antes.caja.width)} -> ${Math.round(dentro.caja.width)}`)
assert.ok(dentro.caja.height > antes.caja.height * 1.5,
          `y sobre todo se agranda a lo alto: ${Math.round(antes.caja.height)} -> `
          + `${Math.round(dentro.caja.height)} px`)
assert.ok(dentro.caja.width > vp.width * 0.65,
          `el overlay usa la pantalla y no una columna: ${Math.round(dentro.caja.width)} de `
          + `${vp.width} px`)
assert.ok(dentro.colores >= 3, `el resaltado sigue vivo: ${dentro.colores} colores`)

/* Los numeros de linea, contados sobre la columna del gutter. */
const numerosExp = await p.evaluate(() => {
  const g = [...document.querySelectorAll("div[aria-hidden=true]")]
    .find((d) => /^1\s*2\s*3/.test(d.innerText.trim()))
  return g ? g.innerText.trim().split(/\s+/).length : 0
})
console.log(`  numeros de linea       : ${numerosExp}`)
assert.equal(numerosExp, GUION.split("\n").length,
             "un numero por linea, tambien expandido")

/* EL PANEL DE VARIABLES, «si cabe»: a 1600 px de ancho cabe. */
const panelExp = p.locator('[data-prueba="senales-expandido"]')
console.log(`  panel de variables     : ${await panelExp.isVisible()} (pantalla ${vp.width} px)`)
assert.ok(await panelExp.isVisible(),
          "a 1600 px el panel de variables entra al lado del editor")

await p.screenshot({ path: "/salida/variables/expandido.png" })

/*
 * «SI CABE» TIENE DOS MITADES, y la que importa es esta: en una pantalla
 * angosta el panel NO esta y el editor se queda con todo. Sin esto,
 * «si cabe» es una frase y no un comportamiento.
 */
await p.setViewportSize({ width: 1100, height: 900 })
await p.waitForTimeout(400)
const angosto = {
  panel: await panelExp.isVisible(),
  editor: Math.round((await campo.boundingBox()).width),
}
console.log(`  a 1100 px: panel       : ${angosto.panel} · editor ${angosto.editor} px`)
assert.ok(!angosto.panel, "a 1100 px el panel no cabe y no se muestra")
assert.ok(angosto.editor > 900, `y el editor se queda con el ancho: ${angosto.editor} px`)
await p.setViewportSize({ width: 1600, height: 1000 })
await p.waitForTimeout(400)
assert.ok(await panelExp.isVisible(), "y vuelve al ensanchar la pantalla")

/* CTRL+ENTER SIGUE PROBANDO, que es el atajo del pie. */
await campo.click()
await p.keyboard.press("Control+Enter")
await p.waitForTimeout(900)
const trasAtajo = await p.innerText("body")
console.log(`  Ctrl+Enter probo       : ${contiene(trasAtajo, "estado_vehiculo")}`)
assert.ok(contiene(trasAtajo, "estado_vehiculo"),
          "Ctrl+Enter corre la prueba tambien en pantalla completa")

/* ESC VUELVE, y el texto y el cursor vuelven con el.
 *
 * El cursor se vuelve a dejar en su lugar a mano: el `click()` de arriba
 * --que hace falta para probar el atajo-- lo mueve a donde cayo el
 * puntero. Sin esto la prueba medía su propio clic (daba 159) y no la
 * mudanza del nodo, que es lo que esta en juego.
 */
await campo.evaluate((el, i) => {
  el.focus()
  el.selectionStart = i
  el.selectionEnd = i
}, CURSOR)

await p.keyboard.press("Escape")
await p.waitForTimeout(500)

const fuera = {
  textareas: await p.locator("textarea").count(),
  caja: await campo.boundingBox(),
  texto: await campo.inputValue(),
  cursor: await campo.evaluate((el) => el.selectionStart),
  overlay: await p.locator('[data-prueba="senales-expandido"]').count(),
}
console.log(`  tras Esc: ancho        : ${Math.round(fuera.caja.width)} px`)
console.log(`  tras Esc: cursor       : ${fuera.cursor}`)

assert.equal(fuera.textareas, 1, "al volver sigue habiendo un solo editor")
assert.equal(fuera.texto, GUION, "el texto no se perdio al salir")
assert.equal(fuera.cursor, CURSOR, "y el cursor volvio a su lugar")
assert.equal(fuera.overlay, 0, "el overlay se fue del DOM")
assert.ok(Math.abs(fuera.caja.width - antes.caja.width) < 4,
          `el editor volvio a su ancho de antes: ${Math.round(antes.caja.width)} -> ${Math.round(fuera.caja.width)}`)

/* Y EL BOTON ES EL MISMO, asi que se puede volver a entrar. */
await p.locator('[data-prueba="editor-expandir"]').click()
await p.waitForTimeout(400)
assert.ok(await p.locator('[data-prueba="senales-expandido"]').isVisible(),
          "se puede volver a expandir con el mismo boton")
await p.locator('[data-prueba="editor-expandir"]').click()
await p.waitForTimeout(400)
assert.equal(await p.locator('[data-prueba="senales-expandido"]').count(), 0,
             "y el mismo boton lo cierra")
assert.equal(await campo.inputValue(), GUION, "el texto aguanta el ida y vuelta")

console.log(`  errores de página      : ${errores.length ? errores : "ninguno"}`)
await nav.close()
assert.deepEqual(errores, [], "la pantalla dibuja sin errores")
console.log("\n  OK: tres pasos con el pie en los tres, el panel de variables con su\n      motivo cuando los informes no creen la señal, Guardar espera la prueba,\n      y el editor se expande y vuelve sin perder el texto ni el cursor")

/**
 * LOS IDS QUE VIAJAN A LA API, EN UN SOLO LUGAR (28-10-2026).
 *
 * **La API prefija los ids de cuatro recursos y deja el resto desnudos**,
 * y eso costó cuatro veces el mismo error:
 *
 *     asset-N       activos          geofence-N    geocercas
 *     group-N       grupos de geoc.  company-NNN   empresas
 *
 * Todo lo demás --etiquetas, grupos vehiculares, programaciones, reglas,
 * plantillas-- ya sale como número desnudo. El frontend no inventa el
 * prefijo: lo recibe y a veces lo manda de vuelta a una puerta que no lo
 * pela.
 *
 *     22-10  /api/alertas?equipo=asset-6          CERO alertas, SILENCIOSO
 *     27-10  /api/reglas-evento/senales?equipo=   422, en la condición de
 *                                                 señal y en la combinada
 *     28-10  objectScopes…itemIds: geofence-3     CERO geocercas, SILENCIOSO
 *
 * LA MAYORÍA DE LAS PUERTAS ES TOLERANTE --catorce lugares de `main.py`
 * hacen `int(str(x).replace("asset-", ""))`-- y por eso la plataforma
 * funciona casi siempre. El error aparece en las tres que no lo son: un
 * `equipo: int` tipado (422), un parseo a mano (400) y **un texto
 * comparado en SQL, que no da error: da CERO**.
 *
 * ESTE ARCHIVO ES LA MITAD FÁCIL DEL ARREGLO, y no alcanza solo:
 * `idDeEquipo()` ya existía desde el 22-10, con su prueba, y el bug del
 * 27-10 fue exactamente NO USARLA. Una función es una promesa. Las otras
 * dos mitades son el control de la puerta de salida (`revisarIdDeSalida`,
 * abajo) y el vigilante de los arneses de navegador, que mira lo que SALE
 * y no depende de que nadie se acuerde.
 */

/** Los cuatro prefijos que la API pone. Lista CERRADA a propósito. */
export const PREFIJOS_DE_ID = ["asset", "geofence", "vehicle-group", "group", "company"]

/**
 * Prefijo + dígitos, anclado.
 *
 * EL ANCLA Y EL `\d+` SON LO QUE HACE SEGURA LA REGLA: el catálogo de
 * informes guarda ids como «daily-itinerary», y una regla que pelara
 * todo lo anterior al primer guion los destrozaría.
 */
const CON_PREFIJO = new RegExp(`^(${PREFIJOS_DE_ID.join("|")})-0*(\\d+)$`)

/**
 * LA EMPRESA ES LA EXCEPCIÓN, y es un contrato, no un descuido:
 * `company-001` es la forma que `tenant_de` espera, así que **no se
 * pela**. Por eso no hay un `idDeEmpresa()` que la desnude: tenerlo
 * sería invitar a romper el único id que tiene que viajar prefijado.
 *
 * **`empresa` FALTABA, y es el nombre más usado** (13-11-2026): Límites,
 * Consumo, Avanzado y los informes que se piden al momento lo mandan
 * así --25 endpoints, y los 25 lo resuelven con `tenant_de`--. La puerta
 * lo pelaba a «1» y dejaba un aviso `[ids]` en cada carga. No fallaba
 * porque `tenant_de` acepta también el número de la empresa y «001»
 * pelado coincide con él, pero eso es una casualidad de la numeración y
 * no el contrato.
 */
export const CAMPOS_QUE_VIAJAN_PREFIJADOS = new Set([
  "companyId",
  "empresaId",
  "company",
  "empresa",
])

/**
 * CAMPOS OPACOS: los que el servidor **guarda tal cual y devuelve tal
 * cual**, sin parsearlos ni compararlos con un número.
 *
 * LO ENCONTRO UNA PRUEBA, no la revisión (28-10-2026): la primera
 * versión de este control normalizaba todo cuerpo, y
 * `planned_routes.geofence_id` es una columna `text` que se devuelve
 * verbatim y que el frontend compara contra el `id` de la lista de
 * geocercas, que es `geofence-7`. Pelarlo habría cambiado el dato
 * guardado y roto el calce -- un defecto introducido por el control que
 * venía a evitar defectos.
 *
 * **VA POR (RUTA, CAMPO) Y NO POR NOMBRE**: `assetId` acá es opaco y en
 * otro endpoint podría ser un número de verdad. Agregar una fila es
 * afirmar «este endpoint lo guarda tal cual», y eso hay que poder
 * justificarlo con el endpoint a la vista.
 */
export const CAMPOS_OPACOS = [
  { ruta: "/api/planned-routes", campos: new Set(["geofenceId", "assetId"]) },
  // La ÚLTIMA EMPRESA de la persona (17-12-2026): `PUT /api/me/preferences/
  // ultima-empresa` guarda el valor tal cual (jsonb de `user_preferences`) y
  // el frontend lo compara contra el `companyId` de sus accesos, que es
  // «company-001». Desnudarlo lo dejaría en «1» y no calzaría con nada.
  { ruta: "/api/me/preferences/ultima-empresa", campos: new Set(["value"]) },
]

const opaco = (ruta, campo) => {
  const hoja = String(campo).replace(/\[\d+\]$/, "").split(".").pop()

  if (CAMPOS_QUE_VIAJAN_PREFIJADOS.has(hoja)) return true

  return CAMPOS_OPACOS.some((r) => String(ruta).includes(r.ruta) && r.campos.has(hoja))
}

/**
 * LOS IDS CON PREFIJO DE UNA PETICION, como lista. Función PURA.
 *
 * Es la ÚNICA definición de la regla, y la usan los tres consumidores:
 * el control de la puerta de salida de acá abajo, el vigilante del arnés
 * de alertas y el de `pruebas-navegador`. Tres copias de «qué id puede
 * viajar prefijado» se separan solas, y lo que se separa es el control.
 *
 * LA RUTA NO SE REVISA: `/api/assets/asset-6/variables` es una ruta de
 * la propia API y el servidor la pela. Marcarla sería marcar el diseño.
 */
export const idsConPrefijoDeUnaPeticion = (url, cuerpoTexto = "") => {
  if (!String(url || "").includes("/api/")) return []

  const [camino, consulta] = String(url).split("?")
  const hallazgos = []

  if (consulta) {
    for (const [clave, valor] of new URLSearchParams(consulta).entries()) {
      if (!opaco(camino, clave) && tienePrefijo(valor)) {
        hallazgos.push({ donde: "query", ruta: camino, campo: clave, valor })
      }
    }
  }

  const recorrer = (dato, camino2) => {
    if (Array.isArray(dato)) {
      dato.forEach((x, i) => recorrer(x, `${camino2}[${i}]`))
      return
    }
    if (dato && typeof dato === "object") {
      for (const [k, v] of Object.entries(dato)) {
        recorrer(v, camino2 ? `${camino2}.${k}` : k)
      }
      return
    }
    if (tienePrefijo(dato) && !opaco(camino, camino2)) {
      hallazgos.push({ donde: "cuerpo", ruta: camino, campo: camino2, valor: dato })
    }
  }

  try {
    recorrer(JSON.parse(cuerpoTexto || "null"), "")
  } catch {
    /* un cuerpo que no es JSON no lleva ids: una subida de archivo */
  }

  return hallazgos
}

/**
 * `"asset-6"` → `"6"`. **Lo que no es prefijo+dígitos se devuelve IGUAL.**
 *
 * Es un NORMALIZADOR, no un extractor, y la diferencia importa: lo usa
 * el control de la puerta de salida, que recorre cuerpos enteros y no
 * puede mangonear un valor que no es un id --un nombre, una fecha, un
 * script--. Para «el id numérico o nada» están `idDeEquipo` y las otras.
 */
export const idDesnudo = (valor) => {
  const texto = String(valor ?? "").trim()
  const m = CON_PREFIJO.exec(texto)

  return m ? m[2] : texto
}

/** El id numérico, o `""` si eso no es un id. */
const soloNumero = (valor) => {
  const texto = idDesnudo(valor)

  return /^\d+$/.test(texto) ? String(Number(texto)) : ""
}

export const tienePrefijo = (valor) => CON_PREFIJO.test(String(valor ?? "").trim())

/**
 * El id de un recurso, aceptando el objeto entero o el id suelto.
 *
 * ACEPTA EL OBJETO porque es como lo tiene quien llama --un activo, una
 * geocerca-- y porque los campos donde está el número desnudo no se
 * llaman igual en todos: un activo lo trae en `dbId`, y antes de eso en
 * `activoId`. Pedirle al llamador que sepa cuál es el bueno es volver a
 * repartir la disciplina.
 */
const idDe = (valor, campos) => {
  if (valor && typeof valor === "object") {
    for (const campo of campos) {
      if (valor[campo] !== undefined && valor[campo] !== null) {
        return soloNumero(valor[campo])
      }
    }
    return ""
  }

  return soloNumero(valor)
}

/**
 * EL ID NUMÉRICO DE UN EQUIPO.
 *
 * Vivía en `utils/activos/itineraryAlertUtils.js` --donde no tiene nada
 * que hacer: no es del itinerario ni de las alertas-- y se mudó acá el
 * 28-10-2026, con el resto de la familia. Se reexporta desde allá para
 * los tres módulos que ya la importaban, igual que se hizo con
 * `antiguedadEnPalabras`.
 *
 * **`deviceId` NO se mira, y es la mitad del motivo de que exista**: en
 * esta plataforma `deviceId` es el IMEI, no el `device_id`. Los dos
 * campos se llaman parecido y los dos traen un número largo, y pedir las
 * alertas con el IMEI no da error: da CERO alertas.
 */
export const idDeEquipo = (asset) => idDe(asset, ["dbId", "activoId", "id"])

export const idDeGeocerca = (geocerca) => idDe(geocerca, ["dbId", "id"])

/**
 * El id de un grupo de geocercas. `groupId` primero: desde la migración
 * 0056 el listado lo manda al lado de un `id` que sigue siendo
 * `group-7`, para no romper a quien ya lo usaba como clave de lista.
 */
export const idDeGrupoDeGeocercas = (grupo) => idDe(grupo, ["groupId", "id"])

/* ── EL CONTROL DE LA PUERTA DE SALIDA ────────────────────────────── */

const esDesarrollo = () => {
  try {
    return Boolean(import.meta?.env?.DEV)
  } catch {
    return false
  }
}

const avisado = new Set()

/**
 * LA MARCA CON QUE EMPIEZA EL AVISO, Y POR QUE HACE FALTA.
 *
 * Es el contrato entre esta capa y el VIGILANTE de los arneses, y sale
 * de un problema de diseño que hay que ver de frente: **si esta puerta
 * normaliza, el cable va limpio y un vigilante que mirara las peticiones
 * no vería NUNCA nada.** Los dos controles no son dos redes
 * independientes sobre el mismo camino: una tapa el agujero de la otra.
 *
 * Así que la señal no es la petición, es ESTE aviso. El vigilante escucha
 * la consola buscando esta marca y falla la corrida. Y sigue mirando el
 * cable además, porque ahí quedan los `fetch` que no pasan por esta
 * puerta -- que serían otro defecto, y uno que esta capa no puede ver.
 */
export const MARCA_DE_AVISO = "[ids]"

const reclamar = (donde, ruta, campo, valor) => {
  const mensaje =
    `${MARCA_DE_AVISO} Id con prefijo hacia la API: ${donde} · ${ruta} · ${campo} = «${valor}». `
    + `El servidor compara algunos ids por valor, y ahí un «${valor}» no da `
    + `error: da CERO. Hay que mandar el id desnudo (utils/ids.js).`

  /*
   * EN DESARROLLO TIRA; EN PRODUCCIÓN NORMALIZA Y REGISTRA.
   *
   * No es tibieza: son dos públicos. Al que está escribiendo el llamador
   * le sirve que reviente en la línea donde lo escribió. Al cliente que
   * ya tiene la versión instalada no le sirve una pantalla caída por un
   * defecto que esta puerta sabe arreglar sola -- la alternativa a
   * normalizar no es «que se note», es «que no funcione».
   *
   * Lo que impide que el defecto llegue a producción es el VIGILANTE de
   * los arneses de navegador, que corre sobre el bundle de producción y
   * falla la corrida. Esta mitad es para el que escribe.
   */
  if (esDesarrollo()) throw new Error(mensaje)

  if (avisado.has(mensaje)) return
  avisado.add(mensaje)
  console.error(mensaje)
}

export const revisarIdDeSalida = (ruta, opciones = {}) => {
  const texto = String(ruta || "")
  const cuerpo = typeof opciones?.body === "string" ? opciones.body : ""
  const hallazgos = idsConPrefijoDeUnaPeticion(texto, cuerpo)

  if (!hallazgos.length) return { ruta, opciones }

  const [camino, consulta] = texto.split("?")
  for (const h of hallazgos) reclamar(h.donde, camino, h.campo, h.valor)

  /*
   * SE NORMALIZA SOLO LO QUE EL DETECTOR MARCO, y por eso se reemplaza
   * campo por campo en vez de reescribir el cuerpo entero: un paseo
   * ciego por el JSON tocaría los campos OPACOS -- que es exactamente el
   * defecto que una prueba cazó el 28-10-2026.
   */
  let rutaSalida = ruta
  const enQuery = hallazgos.filter((h) => h.donde === "query")
  if (enQuery.length && consulta) {
    const params = new URLSearchParams(consulta)
    for (const h of enQuery) params.set(h.campo, idDesnudo(h.valor))
    rutaSalida = `${camino}?${params.toString()}`
  }

  let opcionesSalida = opciones
  const enCuerpo = hallazgos.filter((h) => h.donde === "cuerpo")
  if (enCuerpo.length && cuerpo) {
    const dato = JSON.parse(cuerpo)
    for (const h of enCuerpo) ponerEn(dato, h.campo, idDesnudo(h.valor))
    opcionesSalida = { ...opciones, body: JSON.stringify(dato) }
  }

  return { ruta: rutaSalida, opciones: opcionesSalida }
}

/** Escribe `valor` en `objeto` siguiendo un camino como `a.b[0].c`. */
const ponerEn = (objeto, camino, valor) => {
  const partes = String(camino).replace(/\[(\d+)\]/g, ".$1").split(".")
  let actual = objeto

  for (const parte of partes.slice(0, -1)) {
    if (actual == null) return
    actual = actual[parte]
  }
  if (actual != null) actual[partes[partes.length - 1]] = valor
}

/**
 * LAS REGLAS PURAS DEL SELECTOR DE GEOCERCAS DE UNA REGLA (28-10-2026).
 *
 * Viven acá y no dentro del `.vue` por lo mismo que
 * `senalesSelector.js`: lo que se puede equivocar en silencio es el
 * CONTADOR --una regla que dice «182 geocercas» y vigila 180-- y una
 * función pura se prueba con `node --test` sin montar nada.
 *
 * LA DECISIÓN QUE ORDENA TODO: **una regla es de ÁREAS o de RUTAS**, y
 * la clase se elige antes que las geocercas. De un área se entra y se
 * sale; de un corredor el vehículo se SALE --el desvío-- y después
 * vuelve, y los dos filtros de la excursión no significan nada en un
 * área. Hasta el 28-10-2026 la clase se deducía de la primera que se
 * marcaba y la otra se escondía; con GRUPOS eso no alcanza, porque un
 * grupo es una bolsa que puede tener las dos cosas.
 */

/** Sin tildes y en minúsculas, para que «Bodega» encuentre «bodegá». */
export const normalizar = (texto) =>
  String(texto || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim()

export const coincide = (nombre, busqueda) => {
  const q = normalizar(busqueda)
  return !q || normalizar(nombre).includes(q)
}

/**
 * Las geocercas de una clase, filtradas por el buscador.
 *
 * `clase` es «areas» o «rutas»: lo que la regla mira. Una lista que
 * ofreciera las dos dejaría marcar lo que el servidor rechaza.
 */
export const geocercasDeLaClase = (geocercas, clase, busqueda = "") =>
  (geocercas || []).filter(
    (g) => (clase === "rutas" ? !g.esArea : !!g.esArea) && coincide(g.nombre, busqueda),
  )

/**
 * Cuántas geocercas de ESA clase tiene cada grupo hoy.
 *
 * Las dos cuentas vienen del servidor (`areas` y `rutas`) y no se suman:
 * un grupo que dice «14» sin decir que son 12 áreas y 2 rutas promete
 * doce cuando la regla es de rutas.
 */
export const cuentaDelGrupo = (grupo, clase) =>
  Number((clase === "rutas" ? grupo?.rutas : grupo?.areas) || 0)

export const gruposFiltrados = (grupos, busqueda = "") =>
  (grupos || []).filter((g) => coincide(g.nombre, busqueda))

/**
 * LOS IDS QUE LA REGLA VIGILA HOY, exactos.
 *
 * Es la UNIÓN de las elegidas una por una y las de los grupos elegidos,
 * **sin contar dos veces** la que está en las dos cosas. Por eso el
 * endpoint manda a qué grupos pertenece cada geocerca: sin ese dato el
 * contador tendría que decir «aproximadamente», y un contador que
 * aproxima no sirve para decidir si la regla se activa.
 *
 * Y SOLO DE LA CLASE DE LA REGLA, igual que la expansión del servidor
 * (`geocercas_de_regla`): una ruta metida en un grupo de bodegas no
 * entra en una regla de áreas.
 */
export const idsVigilados = ({ geocercas, elegidas, gruposElegidos, clase }) => {
  const deLaClase = new Map(
    (geocercas || [])
      .filter((g) => (clase === "rutas" ? !g.esArea : !!g.esArea))
      .map((g) => [Number(g.id), g]),
  )
  const grupos = new Set((gruposElegidos || []).map(Number))
  const ids = new Set()

  for (const id of elegidas || []) {
    if (deLaClase.has(Number(id))) ids.add(Number(id))
  }
  for (const g of deLaClase.values()) {
    if ((g.grupos || []).some((gr) => grupos.has(Number(gr)))) ids.add(Number(g.id))
  }
  return ids
}

/**
 * El contador: UN número y de dónde sale.
 *
 * Uno y no dos, porque es lo que alguien compara contra el tope. Lo que
 * sí dice es de dónde viene: «182 de 2 grupos» explica por qué mañana
 * puede ser 183 sin que nadie toque la regla.
 */
export const resumenDeLaSeleccion = ({
  geocercas,
  elegidas,
  gruposElegidos,
  clase,
  grupos,
}) => {
  const ids = idsVigilados({ geocercas, elegidas, gruposElegidos, clase })
  const nGrupos = (gruposElegidos || []).length
  const sueltas = (elegidas || []).filter((id) =>
    (geocercas || []).some(
      (g) => Number(g.id) === Number(id) && (clase === "rutas" ? !g.esArea : !!g.esArea),
    ),
  ).length
  const nombres = (grupos || [])
    .filter((g) => (gruposElegidos || []).map(Number).includes(Number(g.id)))
    .map((g) => g.nombre)

  const que = clase === "rutas" ? "ruta" : "área"
  const plural = clase === "rutas" ? "rutas" : "áreas"
  const partes = []
  if (nGrupos) {
    partes.push(
      nGrupos === 1
        ? `el grupo ${nombres[0] || ""}`.trim()
        : `${nGrupos} grupos (${nombres.join(", ")})`,
    )
  }
  if (sueltas) {
    partes.push(sueltas === 1 ? `1 elegida aparte` : `${sueltas} elegidas aparte`)
  }

  return {
    total: ids.size,
    grupos: nGrupos,
    sueltas,
    ids: [...ids].sort((a, b) => a - b),
    texto:
      ids.size === 0
        ? ""
        : `${ids.size} ${ids.size === 1 ? que : plural}` +
          (partes.length ? `: ${partes.join(" y ")}` : ""),
  }
}

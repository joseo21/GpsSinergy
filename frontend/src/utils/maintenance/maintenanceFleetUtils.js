/**
 * La pantalla de flota: tarjetas, filtros y el resumen del filtro.
 *
 * Nada de esto calcula estados. El estado de cada plan lo da el servidor
 * y aca solo se agrupa, se cuenta y se explica en castellano.
 *
 * La idea de que las tarjetas de arriba SEAN el filtro viene de que el
 * jefe de flota no quiere un numero, quiere la lista detras del numero.
 */

import { sortPlansByUrgency, typeRankOf } from "./formatoMantencionesActual.js"

/**
 * Las cuatro que se muestran siempre, en el orden en que se leen: de lo
 * que ya esta resuelto a lo que ni siquiera empezo.
 */
export const FLEET_CARDS = [
  { id: "al-dia", label: "Al día", icon: "check", tone: "ok" },
  { id: "proxima", label: "Próximas", icon: "clock", tone: "warning" },
  { id: "vencida", label: "Vencidas", icon: "alert", tone: "critical" },
  { id: "sin-configurar", label: "Sin mantención", icon: "types", tone: "neutral" },
]

/**
 * Estas dos aparecen solo si hay alguna, pero cuando aparecen no son un
 * detalle: sin ellas los numeros de las cuatro de arriba no suman el
 * total de la flota, y una pantalla cuyas cuentas no cierran no se cree.
 */
export const OPTIONAL_FLEET_CARDS = [
  { id: "en-taller", label: "En taller", icon: "orders", tone: "info" },
  { id: "sin-lectura", label: "Sin lectura", icon: "gauge", tone: "muted" },
]

const ALL_CARDS = [...FLEET_CARDS, ...OPTIONAL_FLEET_CARDS]

const normalize = (value) =>
  String(value ?? "")
    .trim()
    .toLowerCase()

/** Un plan cargado a mano, sin tipo del catalogo, igual es un tipo: su nombre. */
export const planTypeKey = (plan) => {
  return plan?.typeId ? `tipo:${plan.typeId}` : `nombre:${normalize(plan?.name)}`
}

/**
 * Los tipos que existen DE VERDAD en la flota, que no son los del
 * catalogo: son los que alguien aplico a algun vehiculo. Filtrar por un
 * tipo que nadie uso solo devuelve pantallas vacias.
 */
export const buildTypeOptions = (plans = [], typeRank = null) => {
  const porTipo = new Map()

  plans.forEach((plan) => {
    const clave = planTypeKey(plan)

    if (!porTipo.has(clave)) {
      porTipo.set(clave, { key: clave, label: plan.name, assetIds: new Set(), plan })
    }

    porTipo.get(clave).assetIds.add(String(plan.assetId))
  })

  return (
    [...porTipo.values()]
      .map((tipo) => ({
        key: tipo.key,
        label: tipo.label,
        assetCount: tipo.assetIds.size,
        rank: typeRankOf(tipo.plan, typeRank),
      }))
      // El orden del catalogo manda; alfabetico solo entre los que no
      // estan en el, que son los planes cargados a mano.
      .sort((primero, segundo) => {
        return primero.rank - segundo.rank || primero.label.localeCompare(segundo.label, "es")
      })
  )
}

/**
 * Mirar la flota a traves de un tipo de mantencion.
 *
 * Los vehiculos que no lo tienen NO se sacan de la lista: que tres
 * camiones no tengan cambio de aceite es la respuesta mas util a "como
 * viene el cambio de aceite". Quedan como "sin mantencion", que bajo
 * este filtro quiere decir "sin ESTA mantencion".
 */
export const focusRowsOnType = (rows = [], typeKey = "", typeRank = null) => {
  /*
   * Sin tipo elegido, `focusPlan` es solo "cual mostrar en la fila" y la
   * fila sigue teniendo todos sus planes. Con un tipo elegido, la fila
   * ES ese plan. `typeFocused` distingue los dos casos: sin el, los
   * graficos contaban un plan por vehiculo y se comian el resto.
   */
  if (!typeKey) {
    return rows.map((fila) => ({ ...fila, focusPlan: fila.nextPlan, typeFocused: false }))
  }

  return rows.map((fila) => {
    const suyos = sortPlansByUrgency(
      (fila.plans || []).filter((plan) => planTypeKey(plan) === typeKey),
      typeRank,
    )
    const elegido = suyos[0] || null

    return {
      ...fila,
      focusPlan: elegido,
      status: elegido?.status || "sin-configurar",
      matchesType: Boolean(elegido),
      typeFocused: true,
    }
  })
}

export const filterFleetRows = (rows = [], { search = "", status = "all" } = {}) => {
  const termino = normalize(search)

  return rows.filter((fila) => {
    if (status !== "all" && fila.status !== status) return false

    if (!termino) return true

    const texto = [
      fila.assetName,
      fila.assetPatente,
      ...(fila.plans || []).map((plan) => plan.name),
    ].join(" ")

    return normalize(texto).includes(termino)
  })
}

export const countFleetByStatus = (rows = []) => {
  const conteo = ALL_CARDS.reduce((acumulado, tarjeta) => {
    acumulado[tarjeta.id] = 0

    return acumulado
  }, {})

  rows.forEach((fila) => {
    if (conteo[fila.status] === undefined) conteo[fila.status] = 0

    conteo[fila.status] += 1
  })

  return conteo
}

/**
 * La linea que convierte el numero en una decision.
 *
 * "3 vencidas" no dice que hacer; "3 vencidas, la peor: Frenos en el
 * Camion 2" si. Un numero sin esta linea obliga a abrir la lista para
 * enterarse de lo mismo.
 */
const soporteDeTarjeta = (cardId, rows, fleetSize) => {
  const suyas = rows.filter((fila) => fila.status === cardId)
  const cuantos = suyas.length
  const primera = suyas[0]
  const plan = primera?.focusPlan || primera?.nextPlan

  if (cardId === "al-dia") {
    if (!cuantos) return "ninguno al día todavía"

    const parte = fleetSize ? Math.round((cuantos / fleetSize) * 100) : 0

    return `${parte}% de la flota`
  }

  if (cardId === "sin-configurar") {
    return cuantos ? "sin ningún plan cargado" : "toda la flota configurada"
  }

  if (cardId === "en-taller") return "con orden de trabajo abierta"

  if (cardId === "sin-lectura") return "el equipo no reporta la lectura"

  if (!cuantos) return cardId === "vencida" ? "ninguna vencida" : "ninguna cerca"

  const detalle = plan ? `${plan.name} · ${primera.assetName}` : primera.assetName

  return cardId === "vencida" ? `la peor: ${detalle}` : `la próxima: ${detalle}`
}

/**
 * Las tarjetas que se dibujan: las cuatro fijas y, si hay, las dos
 * condicionales. Cada una sabe cuantos vehiculos tiene detras porque es
 * un boton, no un cartel.
 *
 * Las filas vienen ya ordenadas por urgencia, asi que la primera de cada
 * estado es la que hay que nombrar.
 */
export const buildFleetCards = (rows = [], { fleetSize = rows.length } = {}) => {
  const conteo = countFleetByStatus(rows)
  const armar = (tarjeta) => ({
    ...tarjeta,
    value: conteo[tarjeta.id] || 0,
    support: soporteDeTarjeta(tarjeta.id, rows, fleetSize),
  })

  return [
    ...FLEET_CARDS.map(armar),
    ...OPTIONAL_FLEET_CARDS.filter((tarjeta) => conteo[tarjeta.id] > 0).map(armar),
  ]
}

/**
 * Que son estos numeros.
 *
 * Aparece cuando hay un tipo elegido o una busqueda, porque es ahi donde
 * "4 al dia" deja de querer decir lo mismo que hace un segundo. Con solo
 * una tarjeta apretada no hace falta: la tarjeta ya lo dice.
 */
export const buildContextSummary = ({
  rows = [],
  fleetSize = 0,
  typeLabel = "",
  statusId = "all",
  search = "",
} = {}) => {
  if (!typeLabel && !search) return null

  const conteo = countFleetByStatus(rows)
  const total = rows.length

  const partes = ALL_CARDS.filter((tarjeta) => conteo[tarjeta.id] > 0).map((tarjeta) => ({
    id: tarjeta.id,
    label: tarjeta.label,
    value: conteo[tarjeta.id],
    // Sobre lo filtrado, no sobre la flota: el porcentaje contesta "de
    // lo que estoy viendo", que es la pregunta que se hace quien filtro.
    share: total ? Math.round((conteo[tarjeta.id] / total) * 100) : 0,
    active: tarjeta.id === statusId,
  }))

  const criterios = []

  if (typeLabel) criterios.push(`la mantención “${typeLabel}”`)
  if (search) criterios.push(`la búsqueda “${search}”`)

  return {
    title: `Estás viendo ${total} de ${fleetSize} vehículos, filtrados por ${criterios.join(" y ")}.`,
    counts: partes,
    total,
    fleetSize,
    // Bajo un filtro por tipo, "sin mantencion" cambia de significado.
    // Decirlo evita la lectura de que a esos camiones no se les hace nada.
    note:
      typeLabel && conteo["sin-configurar"]
        ? `${conteo["sin-configurar"]} de ellos no tienen “${typeLabel}” configurada. Puede que igual tengan otras.`
        : "",
  }
}

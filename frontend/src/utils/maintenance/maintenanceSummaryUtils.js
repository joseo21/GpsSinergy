/**
 * Las dos cuentas que sobreviven al tablero.
 *
 * El tablero era una pantalla aparte con graficos; ahora la Flota es el
 * tablero. Quedaron la banda de accion -- que decide sola que es lo mas
 * urgente de la flota -- y el gasto del mes, que vive en la barra de
 * arriba del modulo.
 *
 * Nada de esto calcula estados: el estado de cada plan lo da el
 * servidor.
 */

/**
 * La banda de accion: la unica cosa que importa ahora.
 *
 * El tablero tiene dos vidas. Recien configurado, lo unico que importa
 * es la cobertura; andando, lo que importa son los vencimientos. Tratar
 * a las dos igual es lo que hacia que con una flota sin configurar la
 * pantalla mostrara tres ceros grandes y escondiera el unico numero que
 * pedia accion.
 *
 * Prioridad fija, de mas grave a menos: vencidas, sin configurar, sin
 * lectura, todo al dia. Siempre gana la primera que aplique.
 */
export const buildActionBanner = (fleetRows = [], plans = []) => {
  const vencidas = plans.filter((plan) => plan.status === "vencida")
  const sinConfigurar = fleetRows.filter((fila) => fila.status === "sin-configurar")
  const ciegos = plans.filter((plan) => plan.status === "sin-lectura")

  if (vencidas.length) {
    const equipos = new Set(vencidas.map((plan) => String(plan.assetId))).size

    return {
      level: "critical",
      title: `${vencidas.length} ${vencidas.length === 1 ? "mantención vencida" : "mantenciones vencidas"}`,
      detail: `en ${equipos} ${equipos === 1 ? "vehículo" : "vehículos"}`,
      action: "attention",
      actionLabel: "Ver cuáles",
    }
  }

  if (sinConfigurar.length) {
    return {
      level: "warning",
      title: `${sinConfigurar.length} de ${fleetRows.length} ${
        fleetRows.length === 1 ? "vehículo" : "vehículos"
      } sin ninguna mantención`,
      detail: "No se les puede avisar nada hasta que tengan un plan",
      action: "types",
      actionLabel: "Aplicar a la flota",
    }
  }

  if (ciegos.length) {
    return {
      level: "warning",
      title: `${ciegos.length} ${ciegos.length === 1 ? "plan" : "planes"} sin lectura`,
      detail: "Esperan un odómetro u horómetro que el equipo no reporta",
      action: "blind",
      actionLabel: "Ver cuáles",
    }
  }

  return {
    level: "ok",
    title: "Flota al día",
    detail: plans.length
      ? `${plans.length} ${plans.length === 1 ? "plan activo" : "planes activos"}, ninguno vencido`
      : "Sin vehículos en la flota",
    action: null,
    actionLabel: "",
  }
}

const claveDeMes = (fecha) =>
  `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}`

/**
 * Lo que cuesta mantener la flota, como lo pregunta un dueno de empresa:
 * este mes, el anterior, y el acumulado del ano.
 *
 * Solo cuentan las ordenes FINALIZADAS. Una orden abierta todavia puede
 * sumar repuestos, y un numero que cambia hacia atras no sirve para
 * comparar meses.
 */
export const buildCostSummary = (orders = [], { today = new Date() } = {}) => {
  const cerradas = orders.filter((orden) => orden.status === "finalizada" && orden.closedAt)

  const mesActual = claveDeMes(today)
  const mesAnterior = claveDeMes(new Date(today.getFullYear(), today.getMonth() - 1, 1))
  const anio = String(today.getFullYear())

  const sumar = (filtro) => {
    return cerradas.filter(filtro).reduce((total, orden) => total + (Number(orden.total) || 0), 0)
  }

  const esteMes = sumar((orden) => claveDeMes(new Date(orden.closedAt)) === mesActual)
  const anterior = sumar((orden) => claveDeMes(new Date(orden.closedAt)) === mesAnterior)
  const delAnio = sumar((orden) => String(new Date(orden.closedAt).getFullYear()) === anio)

  return {
    thisMonth: esteMes,
    lastMonth: anterior,
    // Sin mes anterior no hay variacion que mostrar: null, no 0%. Decir
    // "+100%" contra cero es inventar una comparacion.
    delta: anterior > 0 ? (esteMes - anterior) / anterior : null,
    year: delAnio,
    closedOrders: cerradas.length,
  }
}

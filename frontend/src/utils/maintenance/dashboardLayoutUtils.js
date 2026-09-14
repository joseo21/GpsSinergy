/**
 * El orden de los paneles de un tablero.
 *
 * Chico pero no trivial: lo guardado puede venir viejo. Si un panel se
 * saco del tablero, su id sigue en la preferencia de todos los que ya
 * habian acomodado la pantalla; si se agrego uno nuevo, no esta en
 * ninguna. Confiar en lo guardado tal cual hace que un panel nuevo no
 * aparezca nunca para quien ya toco el orden -- justo los usuarios mas
 * activos.
 */

/**
 * Los paneles del tablero de Analisis, en su orden de fabrica.
 *
 * Vive aca y no dentro del componente porque el espacio de trabajo
 * tambien lo necesita para sanear lo que viene guardado: dos listas
 * separadas se desincronizan el dia que se agrega un panel.
 */
export const MAINTENANCE_PANELS = ["proyeccion", "cobertura", "ritmo", "criterio", "costos"]

export const sanitizePanelOrder = (saved, known = []) => {
  const vistos = new Set()
  // Un id repetido en lo guardado dibujaria el panel dos veces, con el
  // mismo `order` de CSS y el mismo canvas: se queda la primera aparicion.
  const conocidos = (Array.isArray(saved) ? saved : []).filter((id) => {
    if (!known.includes(id) || vistos.has(id)) return false

    vistos.add(id)

    return true
  })

  // Los que faltan se agregan al final, en su orden de fabrica: es el
  // unico lugar donde no tapan lo que el usuario puso arriba.
  return [...conocidos, ...known.filter((id) => !vistos.has(id))]
}

export const movePanel = (order = [], id, to) => {
  const from = order.indexOf(id)

  if (from === -1 || to < 0 || to >= order.length || from === to) return order

  const siguiente = [...order]

  siguiente.splice(from, 1)
  siguiente.splice(to, 0, id)

  return siguiente
}

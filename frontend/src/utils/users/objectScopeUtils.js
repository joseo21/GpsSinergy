/**
 * Alcance por objeto: cuales geocercas, cuales plantillas, cuales reglas.
 *
 * Es la misma idea que el alcance de activos, llevada al resto. Tres
 * modos y nada mas: todos, ninguno, o una lista. Cualquier cosa que no
 * sea uno de esos tres se lee como "todos", que es el valor por defecto
 * y el unico seguro: un alcance que no se entiende no puede terminar
 * sacandole el acceso a alguien sin que nadie lo haya decidido.
 */

export const OBJECT_SCOPE_TYPES = {
  all: "todos",
  none: "ninguno",
  selected: "seleccionados",
}

const TIPOS_VALIDOS = new Set(Object.values(OBJECT_SCOPE_TYPES))

export const OBJECT_SCOPE_OPTIONS = [
  { id: OBJECT_SCOPE_TYPES.all, label: "Todos" },
  { id: OBJECT_SCOPE_TYPES.selected, label: "Solo algunos" },
  { id: OBJECT_SCOPE_TYPES.none, label: "Ninguno" },
]

export const normalizeObjectScope = (scope = {}) => {
  const type = TIPOS_VALIDOS.has(scope?.type) ? scope.type : OBJECT_SCOPE_TYPES.all
  const itemIds = Array.isArray(scope?.itemIds)
    ? [...new Set(scope.itemIds.map((id) => String(id ?? "").trim()).filter(Boolean))]
    : []

  return { type, itemIds }
}

export const getObjectScope = (access = {}, objectId = "") => {
  return normalizeObjectScope((access.objectScopes || {})[objectId])
}

/**
 * Se guarda solo lo acotado. "Todos" es la ausencia de restriccion, no
 * una restriccion que dice "todos": mandarlo escribiria una fila que no
 * cambia nada y que habria que mantener cada vez que aparece un objeto
 * nuevo.
 */
export const buildObjectScopePayload = (objectScopes = {}) => {
  return Object.entries(objectScopes).reduce((payload, [objectId, scope]) => {
    const normalizado = normalizeObjectScope(scope)

    if (normalizado.type === OBJECT_SCOPE_TYPES.all) return payload

    payload[objectId] = normalizado

    return payload
  }, {})
}

export const setObjectScopeType = (access = {}, objectId = "", type = "") => {
  const actual = getObjectScope(access, objectId)
  const nextType = TIPOS_VALIDOS.has(type) ? type : OBJECT_SCOPE_TYPES.all

  return {
    ...(access.objectScopes || {}),
    [objectId]: {
      type: nextType,
      // Cambiar a todos o a ninguno deja la lista sin sentido: se limpia
      // en vez de quedar guardada como una eleccion fantasma que
      // reaparece si alguien vuelve a "solo algunos".
      itemIds: nextType === OBJECT_SCOPE_TYPES.selected ? actual.itemIds : [],
    },
  }
}

export const toggleObjectScopeItem = (access = {}, objectId = "", itemId = "") => {
  const actual = getObjectScope(access, objectId)
  const id = String(itemId ?? "").trim()

  if (!id) return access.objectScopes || {}

  const yaEsta = actual.itemIds.includes(id)

  return {
    ...(access.objectScopes || {}),
    [objectId]: {
      // Tocar un elemento implica que se quiere elegir a mano: pasar a
      // "solo algunos" solo evita el paso de cambiar el modo primero.
      type: OBJECT_SCOPE_TYPES.selected,
      itemIds: yaEsta
        ? actual.itemIds.filter((actualId) => actualId !== id)
        : [...actual.itemIds, id],
    },
  }
}

/**
 * Filtra una lista con el alcance. Sirve tanto para lo que el servidor
 * ya acoto -- donde no cambia nada, porque lo que llego ya viene
 * filtrado -- como para lo que solo se puede acotar en pantalla, como
 * las plantillas de fabrica, que no tienen fila en la base.
 */
export const filterByObjectScope = (items = [], scope = {}, getId = (item) => item?.id) => {
  const { type, itemIds } = normalizeObjectScope(scope)

  if (type === OBJECT_SCOPE_TYPES.all) return items
  if (type === OBJECT_SCOPE_TYPES.none) return []

  const permitidos = new Set(itemIds)

  return items.filter((item) => permitidos.has(String(getId(item) ?? "")))
}

export const describeObjectScope = (scope = {}, total = null) => {
  const { type, itemIds } = normalizeObjectScope(scope)

  if (type === OBJECT_SCOPE_TYPES.none) return "Ninguno"
  if (type === OBJECT_SCOPE_TYPES.all) {
    return total === null ? "Todos" : `Todos (${total})`
  }

  return itemIds.length === 1 ? "1 elegido" : `${itemIds.length} elegidos`
}

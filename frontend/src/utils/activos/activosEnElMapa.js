/*
 * QUE ACTIVOS SE VEN EN EL MAPA (28-12-2026, funcion autorizada «j»).
 *
 * Esconder un activo del mapa NO lo saca de la tabla ni de los contadores: es
 * solo el dibujo. La eleccion se guarda POR PERSONA y por empresa en
 * `/api/me/preferences` (clave `mapa-activos.<empresa>`), con la forma
 * `{ modo, ids }`:
 *
 *   modo "ocultos"  se ven todos menos `ids`  (el caso comun: esconder unos pocos)
 *   modo "visibles" se ven SOLO `ids`         («Ocultar todos» y elegir unos pocos)
 *
 * Se guarda la lista MAS CORTA de las dos, con los ids desnudos (sin «asset-»):
 * la preferencia tiene tope de 8 KB y la flota objetivo son 2.049 equipos. Un
 * activo nuevo entra VISIBLE en modo «ocultos» y escondido en modo «visibles»,
 * que es lo que la persona eligio al decir «solo estos».
 */
export const desnudo = (id) => String(id ?? "").replace(/^asset-/, "")

export const claveDeActivosEnMapa = (empresa) =>
  `mapa-activos.${String(empresa || "sin-empresa").toLowerCase().replace(/[^a-z0-9._-]/g, "-")}`.slice(0, 64)

export const SIN_ELECCION = Object.freeze({ modo: "ocultos", ids: [] })

export const normalizarEleccion = (valor) => {
  if (!valor || typeof valor !== "object") return SIN_ELECCION
  const modo = valor.modo === "visibles" ? "visibles" : "ocultos"
  const ids = Array.isArray(valor.ids) ? [...new Set(valor.ids.map(desnudo).filter(Boolean))] : []
  return { modo, ids }
}

export const seVe = (eleccion, id) => {
  const e = normalizarEleccion(eleccion)
  const esta = e.ids.includes(desnudo(id))
  return e.modo === "ocultos" ? !esta : esta
}

/** La eleccion a partir del conjunto de los que SE VEN, con la lista mas corta. */
export const eleccionDesde = (todos, visibles) => {
  const ids = (todos || []).map(desnudo)
  const ver = new Set([...(visibles || [])].map(desnudo))
  const ocultos = ids.filter((id) => !ver.has(id))
  const vistos = ids.filter((id) => ver.has(id))
  if (!ocultos.length) return SIN_ELECCION
  return ocultos.length <= vistos.length ? { modo: "ocultos", ids: ocultos } : { modo: "visibles", ids: vistos }
}

export const alternarActivo = (eleccion, todos, id) => {
  const ver = new Set((todos || []).map(desnudo).filter((x) => seVe(eleccion, x)))
  const d = desnudo(id)
  ver.has(d) ? ver.delete(d) : ver.add(d)
  return eleccionDesde(todos, ver)
}

/** Marca o desmarca de una vez los `ids` (los visibles por la busqueda). */
export const ponerVarios = (eleccion, todos, ids, mostrar) => {
  const ver = new Set((todos || []).map(desnudo).filter((x) => seVe(eleccion, x)))
  for (const id of ids || []) mostrar ? ver.add(desnudo(id)) : ver.delete(desnudo(id))
  return eleccionDesde(todos, ver)
}

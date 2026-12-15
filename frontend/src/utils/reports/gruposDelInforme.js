/**
 * Lo puro de los grupos de vehiculos en los informes (15-12-2026). Ver
 * `composables/reports/useGruposDelInforme.js`.
 */

const idDeActivo = (id) => String(id ?? "").trim()

/** Los grupos activos, ordenados por nombre, con su `id` y su `name`. */
export const gruposParaElInforme = (grupos = []) =>
  (Array.isArray(grupos) ? grupos : [])
    .filter((g) => g && g.active !== false && String(g.id ?? "").trim())
    .map((g) => ({ ...g, id: String(g.id), name: String(g.name || "").trim() || `Grupo ${g.id}` }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"))

/**
 * Cada activo con los grupos a los que pertenece SEGUN LOS GRUPOS
 * (`vehicleGroupIds`), sumados a los que ya traiga. El id del activo puede
 * venir como «asset-6» o como «6»: se comparan los dos.
 */
export const conGruposDeVehiculos = (activos = [], grupos = []) => {
  const porActivo = new Map()
  for (const g of grupos) {
    for (const raw of g.assetIds || []) {
      const desnudo = idDeActivo(raw).replace(/^asset-/, "")
      if (!porActivo.has(desnudo)) porActivo.set(desnudo, [])
      porActivo.get(desnudo).push(String(g.id))
    }
  }
  if (!porActivo.size) return activos
  return activos.map((a) => {
    const desnudo = idDeActivo(a?.id).replace(/^asset-/, "")
    const suyos = porActivo.get(desnudo) || porActivo.get(idDeActivo(a?.dbId))
    if (!suyos) return a
    const previos = Array.isArray(a.vehicleGroupIds) ? a.vehicleGroupIds.map(String) : []
    return { ...a, vehicleGroupIds: [...new Set([...previos, ...suyos])] }
  })
}

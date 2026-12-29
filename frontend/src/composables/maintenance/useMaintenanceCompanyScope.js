import { computed } from "vue"

/*
 * LOS QUE NUNCA REPORTARON NO ENTRAN (29-12-2026, pendiente 0f4a2f56): ni en
 * la lista ni en el selector de planes nuevos. «asupero» (empresa Batman)
 * aparecia en Mantenciones estando «Nunca reportó» y en Sin reporte: sin
 * ningun reporte no tiene lectura con que medir un plan. Los que reportaron
 * alguna vez siguen, aunque esten offline. Y uno que ya TIENE un plan o una
 * OT tampoco se esconde (`conRegistros`): sacarlo dejaria esos datos sin
 * vehiculo a la vista.
 */
export const entraEnMantenciones = (asset, conRegistros = new Set()) =>
  asset?.estado !== "nunca" || conRegistros.has(String(asset?.id))

export function useMaintenanceCompanyScope({ assets, companies, route, conRegistros = computed(() => new Set()) }) {
  const routeCompanyId = computed(() => String(route.params.empresaId || ""))

  const companiesById = computed(() => {
    return new Map(companies.value.map((company) => [String(company.id), company]))
  })

  const currentCompany = computed(() => {
    if (!routeCompanyId.value) return null

    return companiesById.value.get(routeCompanyId.value) || null
  })

  const activeCompanyLabel = computed(() => {
    return currentCompany.value?.name || "Todas las empresas"
  })

  const scopedAssets = computed(() => {
    const conDatos = conRegistros.value
    const visibles = assets.value.filter((asset) => entraEnMantenciones(asset, conDatos))
    if (!routeCompanyId.value) return visibles

    return visibles.filter((asset) => {
      return String(asset.companyId) === routeCompanyId.value
    })
  })

  const getCompanyName = (companyId) => {
    return companiesById.value.get(String(companyId))?.name || "Sin empresa"
  }

  return {
    activeCompanyLabel,
    currentCompany,
    getCompanyName,
    routeCompanyId,
    scopedAssets,
  }
}

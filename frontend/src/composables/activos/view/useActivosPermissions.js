import { computed } from "vue"

export function useActivosPermissions({ activeCompanyId, canAccessFunction }) {
  const permissionCompanyId = computed(() => {
    return activeCompanyId.value || null
  })

  const canManageAssets = computed(() => {
    return Boolean(
      activeCompanyId.value &&
      canAccessFunction("assets-manage", permissionCompanyId.value, "edit"),
    )
  })

  const canCreateAssets = computed(() => {
    return canManageAssets.value
  })

  const canViewGps = computed(() => {
    return Boolean(
      activeCompanyId.value && canAccessFunction("assets-view", permissionCompanyId.value, "view"),
    )
  })

  const canViewAssetTags = computed(() => {
    return canViewGps.value
  })

  const canManageAssetTags = computed(() => {
    return canManageAssets.value
  })

  const canViewReports = computed(() => {
    return Boolean(
      activeCompanyId.value && canAccessFunction("reports-view", permissionCompanyId.value, "view"),
    )
  })

  const canViewItineraries = computed(() => {
    return Boolean(
      activeCompanyId.value &&
      canAccessFunction("assets-itinerary", permissionCompanyId.value, "view"),
    )
  })

  const canViewMaintenance = computed(() => {
    return Boolean(
      activeCompanyId.value &&
      canAccessFunction("maintenance-view", permissionCompanyId.value, "view"),
    )
  })

  const canViewGeofences = computed(() => {
    return Boolean(
      activeCompanyId.value &&
      canAccessFunction("geofences-view", permissionCompanyId.value, "view"),
    )
  })

  const canEditGeofences = computed(() => {
    return Boolean(
      activeCompanyId.value &&
      canAccessFunction("geofences-manage", permissionCompanyId.value, "edit"),
    )
  })

  const allowedSidebarSections = computed(() => {
    const sections = []

    if (canViewGps.value) sections.push("activos")
    if (canViewReports.value) sections.push("reportes")
    if (canViewItineraries.value) sections.push("itinerarios")
    if (canViewGeofences.value) sections.push("geocercas")
    if (canViewAssetTags.value) sections.push("etiquetas")

    return sections
  })

  return {
    allowedSidebarSections,
    canCreateAssets,
    canEditGeofences,
    canManageAssets,
    canManageAssetTags,
    canViewAssetTags,
    canViewGeofences,
    canViewGps,
    canViewItineraries,
    canViewMaintenance,
    canViewReports,
  }
}

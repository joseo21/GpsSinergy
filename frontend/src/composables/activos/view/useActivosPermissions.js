import { computed } from "vue"

export function useActivosPermissions({ activeCompanyId, canAccessFunction, isPlatformAdmin }) {
  const permissionCompanyId = computed(() => {
    return activeCompanyId.value || null
  })

  const canManageAssets = computed(() => {
    return Boolean(
      activeCompanyId.value &&
      canAccessFunction("assets-manage", permissionCompanyId.value, "edit"),
    )
  })

  // POST /api/assets pide `assets-manage:create`, no `edit` (20-11-2026):
  // quien edita sin crear veia «Agregar activo» y recibia un 403.
  const canCreateAssets = computed(() => {
    return Boolean(
      activeCompanyId.value &&
      canAccessFunction("assets-manage", permissionCompanyId.value, "create"),
    )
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

  /**
   * LAS SOLAPAS DEL PANEL DE FLOTA: solo lo operativo.
   *
   * Hasta el 20-10-2026 habia ocho, y cuatro eran configuracion
   * --Etiquetas, Limites, Avanzado y Variables--. Se fueron al menu
   * principal, a `/app/<empresa>/configuracion/...`, por dos costos
   * medidos: ocho solapas de 72 px minimos no entran en un panel que
   * arranca en 380 px (la tira se desplazaba, y por debajo de 448 px se
   * esconden los rotulos, con lo cual cuatro de los ocho iconos eran el
   * mismo), y la pantalla de Variables necesita 896 px para acomodarse.
   *
   * Las cuatro que quedan tienen que ver con el mapa o con los vehiculos
   * elegidos en el, que es lo que justifica que vivan al lado de el.
   * Quien decide ahora si una pantalla de configuracion se ofrece es
   * `useConfiguracionSections`.
   */
  const allowedSidebarSections = computed(() => {
    const sections = []

    if (canViewGps.value) sections.push("activos")
    if (canViewReports.value) sections.push("reportes")
    if (canViewItineraries.value) sections.push("itinerarios")
    if (canViewGeofences.value) sections.push("geocercas")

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

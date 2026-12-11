import { computed, ref } from "vue"

import { useDebouncedValue } from "../../ui/useDebouncedValue.js"

/*
 * `alerts` ERA UN RESTO. Estaba en la lista de filtros permitidos desde
 * antes de que existieran las alertas y hacia `estado === "stopped"`, o
 * sea que un espacio de trabajo guardado con ese filtro mostraba
 * detenidos. Se mantiene como ALIAS del nuevo para que esos espacios
 * hagan lo que su nombre dice, en vez de seguir mintiendo.
 */
const FILTRO_DE_ALERTAS = new Set(["alertas", "alerts"])

export function useActivosFilters({
  onLeaveItinerarios,
  onFilterChanged,
  refreshMapLayout,
  /*
   * QUE VEHICULOS TIENEN ALGO PENDIENTE. Llega como funcion y no como
   * lista: el filtro se evalua por cada activo en cada repintado, y la
   * fuente es un Map que se actualiza solo cada 60 s.
   */
  getAlertasPorEquipo = () => new Map(),
}) {
  const statusFilter = ref("all")
  const activeSidebarSection = ref("activos")

  const sectionSearch = ref({
    activos: "",
    reportes: "",
    itinerarios: "",
    geocercas: "",
  })
  const debouncedSectionSearch = useDebouncedValue(sectionSearch, 180)

  const normalizeText = (value) => {
    return String(value || "")
      .trim()
      .toLowerCase()
  }

  const sidebarSearch = computed(() => {
    return sectionSearch.value[activeSidebarSection.value] || ""
  })

  const matchesStatusFilter = (activo) => {
    if (statusFilter.value === "all") return true
    if (statusFilter.value === "online") return activo.estado !== "offline" && activo.estado !== "nunca"

    if (FILTRO_DE_ALERTAS.has(statusFilter.value)) {
      const id = String(activo?.dbId ?? activo?.id ?? "").replace(/^asset-/, "")

      return Boolean(getAlertasPorEquipo().get(id)?.pendientes)
    }

    return activo.estado === statusFilter.value
  }

  const filterActivosByCurrentState = (activos = []) => {
    const term = normalizeText(debouncedSectionSearch.value.activos)

    return activos.filter((activo) => {
      const matchesText =
        !term ||
        normalizeText(activo.vehiculo).includes(term) ||
        normalizeText(activo.name).includes(term) ||
        normalizeText(activo.nombrePantalla).includes(term) ||
        // La patente tambien (11-12-2026): la barra de busqueda global la
        // encuentra por patente, y abrir «varios» trae ese texto aca.
        normalizeText(activo.patente).includes(term) ||
        normalizeText(activo.trackerModelLabel).includes(term) ||
        normalizeText(activo.trackerManufacturer).includes(term) ||
        normalizeText(activo.protocol).includes(term) ||
        normalizeText(activo.imei).includes(term) ||
        normalizeText(activo.estado).includes(term) ||
        normalizeText(activo.datosUlt).includes(term) ||
        normalizeText(activo.fechaIngreso).includes(term) ||
        normalizeText(activo.descripcion).includes(term)

      return matchesText && matchesStatusFilter(activo)
    })
  }

  const setSidebarSearch = (value) => {
    const section = activeSidebarSection.value || "activos"

    sectionSearch.value = {
      ...sectionSearch.value,
      [section]: value,
    }
  }

  const scheduleMapLayoutRefresh = () => {
    if (typeof window === "undefined") return

    if (typeof window.requestAnimationFrame !== "function") {
      void refreshMapLayout?.()
      return
    }

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        void refreshMapLayout?.()
      })
    })
  }

  const setSidebarSection = (section) => {
    const allowedSections = ["activos", "reportes", "itinerarios", "geocercas"]
    const nextSection = allowedSections.includes(section) ? section : "activos"
    const previousSection = activeSidebarSection.value

    if (previousSection === nextSection) return

    activeSidebarSection.value = nextSection

    if (nextSection !== "itinerarios") {
      onLeaveItinerarios?.()
    }

    if (previousSection === "itinerarios" || nextSection === "itinerarios") {
      scheduleMapLayoutRefresh()
    }
  }

  const setStatusFilter = async (filter) => {
    activeSidebarSection.value = "activos"

    onLeaveItinerarios?.()

    /*
     * APRETAR EL FILTRO ACTIVO LO APAGA.
     *
     * Hasta el 22-10-2026 no lo hacia: volver a ver la flota entera
     * pedia encontrar «Ver todos los activos» al pie de la lista, y
     * quien aprieta un contador espera que el mismo contador lo
     * deshaga. Vale para los SEIS: hacerlo solo en el nuevo seria un
     * contador que se comporta distinto de los cinco de al lado.
     */
    statusFilter.value = statusFilter.value === filter ? "all" : filter

    await onFilterChanged?.(filter)
    await refreshMapLayout(true)
  }

  return {
    statusFilter,
    activeSidebarSection,
    sectionSearch,
    sidebarSearch,

    normalizeText,
    matchesStatusFilter,
    filterActivosByCurrentState,

    setSidebarSearch,
    setSidebarSection,
    setStatusFilter,
  }
}

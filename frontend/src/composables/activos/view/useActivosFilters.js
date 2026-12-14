import { coincideConAlguno, terminosDeBusqueda } from "../../../utils/activos/busquedaDeActivos.js"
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

  /*
   * VARIOS ACTIVOS A LA VEZ (14-12-2026): el texto se parte por coma, punto y
   * coma o espacio, y un activo entra si coincide con ALGUNO de los terminos.
   * «HWFY29 BYGY90» y «HWFY29, BYGY90» dan los dos; hasta esa fecha se
   * buscaba el texto entero y daban CERO. Lo puro en
   * `utils/activos/busquedaDeActivos.js`, con su prueba.
   */
  const filterActivosByText = (activos = []) => {
    const terminos = terminosDeBusqueda(debouncedSectionSearch.value.activos)
    return terminos.length ? activos.filter((activo) => coincideConAlguno(activo, terminos)) : activos
  }

  const filterActivosByCurrentState = (activos = []) => {
    return filterActivosByText(activos).filter((activo) => matchesStatusFilter(activo))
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
    filterActivosByText,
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

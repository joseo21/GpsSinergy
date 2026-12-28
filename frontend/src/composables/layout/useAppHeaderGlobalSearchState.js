import { computed, onBeforeUnmount, ref, watch } from "vue"

const HEADER_GLOBAL_SEARCH_DEBOUNCE_MS = 150

export const globalSearchTypeOptions = [
  {
    value: "all",
    label: "Todo",
    placeholder: "Buscar activo, OT, conductor, empresa o informe...",
    emptyMessage: "Prueba por patente, número de OT, conductor, RUT, empresa o informe.",
  },
  {
    value: "company",
    label: "Empresas",
    placeholder: "Buscar empresa por nombre, RUT o ciudad...",
    emptyMessage: "No encontramos empresas para ese criterio.",
  },
  {
    value: "asset",
    label: "Activos",
    placeholder: "Buscar activo por patente, IMEI o modelo...",
    emptyMessage: "No encontramos activos para ese criterio.",
  },
  {
    value: "report",
    label: "Informes",
    placeholder: "Buscar informe por nombre o categoria...",
    emptyMessage: "No encontramos informes para ese criterio.",
  },
  // OT Y LICENCIAS (28-12-2026, search-1, del diseño de Sebastián): de la API,
  // de la empresa elegida y solo con el permiso de cada modulo.
  { value: "order", label: "OT", placeholder: "Buscar OT por número, patente o trabajo...", emptyMessage: "No encontramos OT para ese criterio." },
  { value: "driver", label: "Licencias", placeholder: "Buscar conductor por nombre o RUT...", emptyMessage: "No encontramos licencias para ese criterio." },
  {
    value: "user",
    label: "Usuarios",
    placeholder: "Buscar usuario por nombre, correo o rol...",
    emptyMessage: "No encontramos usuarios para ese criterio.",
  },
  {
    value: "workspace",
    label: "Espacios",
    placeholder: "Buscar espacio de trabajo...",
    emptyMessage: "No encontramos espacios de trabajo para ese criterio.",
  },
  {
    value: "audit",
    label: "Auditoria",
    placeholder: "Buscar eventos de auditoria...",
    emptyMessage: "No encontramos eventos de auditoria para ese criterio.",
  },
]

export function useAppHeaderGlobalSearchState({ openDropdown } = {}) {
  const globalSearchType = ref("all")
  const globalSearchQuery = ref("")
  const debouncedGlobalSearchQuery = ref("")

  let globalSearchTimer = null

  watch(globalSearchQuery, (value) => {
    if (globalSearchTimer) {
      clearTimeout(globalSearchTimer)
    }

    globalSearchTimer = setTimeout(() => {
      debouncedGlobalSearchQuery.value = value
    }, HEADER_GLOBAL_SEARCH_DEBOUNCE_MS)
  })

  onBeforeUnmount(() => {
    if (globalSearchTimer) {
      clearTimeout(globalSearchTimer)
    }
  })

  const selectedGlobalSearchTypeOption = computed(() => {
    return (
      globalSearchTypeOptions.find((option) => option.value === globalSearchType.value) ||
      globalSearchTypeOptions[0]
    )
  })

  const globalSearchPlaceholder = computed(() => {
    return selectedGlobalSearchTypeOption.value.placeholder
  })

  const globalSearchEmptyMessage = computed(() => {
    return selectedGlobalSearchTypeOption.value.emptyMessage
  })

  const selectGlobalSearchType = (type) => {
    globalSearchType.value = type
    openDropdown?.()
  }

  const clearGlobalSearch = () => {
    if (globalSearchTimer) {
      clearTimeout(globalSearchTimer)
    }

    globalSearchQuery.value = ""
    debouncedGlobalSearchQuery.value = ""
    openDropdown?.()
  }

  /*
   * APLICA LO ESCRITO YA, sin esperar el retardo (11-12-2026). «Abrir» y
   * Enter deciden sobre lo que la persona ESCRIBIO, no sobre la lista de
   * hace 150 ms: escribiendo rapido y apretando, se abria el primero de la
   * lista vieja --con la busqueda vacia, el primer activo de la flota--.
   */
  const confirmarBusqueda = () => {
    if (globalSearchTimer) clearTimeout(globalSearchTimer)
    debouncedGlobalSearchQuery.value = globalSearchQuery.value
  }

  return {
    globalSearchType,
    globalSearchQuery,
    debouncedGlobalSearchQuery,
    confirmarBusqueda,
    globalSearchPlaceholder,
    globalSearchEmptyMessage,
    globalSearchTypeOptions,
    selectGlobalSearchType,
    clearGlobalSearch,
  }
}

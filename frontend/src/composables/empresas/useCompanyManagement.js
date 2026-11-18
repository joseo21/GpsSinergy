/*
 * EMPRESAS CON LOS ARCHIVOS DE SEBASTIÁN (vista previa, 18-11-2026).
 *
 * Su `composables/companies/useCompanyManagement.js` tal cual --filtros,
 * orden, paginas, el borrador--; lo que cambia es la FUENTE DE DATOS:
 *
 *   la lista      `/api/companies` (con sus activos y usuarios contados por el
 *                 adaptador); «Última señal» es el ultimo reporte de sus
 *                 equipos, que su repo inventaba como «Sin telemetria»
 *   crear         `POST /api/companies` (solo plataforma), con las reglas de
 *                 `utils/companies/borradorDeEmpresa.js`; el contacto va
 *                 despues por su endpoint
 *   editar        SOLO EL CONTACTO (nombre y telefono, migracion 0065): es lo
 *                 unico de la ficha que la API guarda hoy
 *   lo que no     el estado, la ciudad, la region, y en una edicion el
 *   se guarda     nombre, el RUT y el correo: deshabilitados con su motivo
 *                 (`bloqueados`). Suspender o activar no hace nada.
 *
 * Su version guardaba en memoria y no podia fallar; esta espera a la API,
 * deja el editor abierto con el error si falla, y no inventa un id.
 */
import { computed, ref, watch } from "vue"

import { useCompaniesService } from "../../services/companies/useCompaniesService.js"
import { useDebouncedValue } from "../ui/useDebouncedValue.js"
import { erroresDeEmpresa } from "../../utils/companies/borradorDeEmpresa.js"
import { formatearFechaHoraCorta } from "../../utils/formatoHora.js"

import {
  cloneCompanyData,
  companyMatchesSearch,
  getCompanyOperationHealth,
} from "../../utils/companies/companyUtils.js"

const DEFAULT_PAGE_SIZE = 8

const createEmptyDraftCompany = () => ({
  id: null,
  name: "",
  rut: "",
  status: "active",
  contactName: "",
  contactEmail: "",
  contactPhone: "",
  region: "",
  city: "",
})

const getEnabledReportsCount = (company) => {
  return (company?.reports || []).filter((report) => report.enabled !== false).length
}

const companyMatchesStatusFilter = (company, statusFilter) => {
  if (statusFilter === "all") return true

  if (statusFilter === "inactive") {
    return company.status === "inactive" || company.status === "internal"
  }

  return company.status === statusFilter
}

// La ultima señal de una empresa: el reporte mas nuevo de sus equipos.
const ultimaSenal = (activos = []) => {
  const ultimo = activos.reduce((max, a) => (a?.lastReport && a.lastReport > max ? a.lastReport : max), "")
  return ultimo ? formatearFechaHoraCorta(ultimo) : "Sin telemetria"
}

export const MOTIVO_SIN_ESTADO =
  "Suspender o activar una empresa todavía no se guarda en la plataforma."
const NO_SE_GUARDA = "La plataforma todavía no guarda este dato."
const NO_SE_EDITA = "Por ahora se edita solo el contacto; este dato se fija al crear la empresa."

export function useCompanyManagement() {
  const {
    companyRecords,
    reportTypes,
    createCompany: createDatabaseCompany,
    updateCompanyContact,
  } = useCompaniesService()

  // La forma de su registro: el correo de la empresa es su «correo de
  // contacto», y la ciudad y la region no existen todavia.
  const companies = computed(() =>
    companyRecords.value.map((company) => ({
      ...company,
      contactEmail: company.email || "",
      city: "",
      region: "",
      lastTelemetryAt: ultimaSenal(company.assets),
    })),
  )

  const guardando = ref(false)
  const errorDeEmpresa = ref("")

  const searchTerm = ref("")
  const selectedStatus = ref("all")
  const selectedRegion = ref("all")
  const selectedCity = ref("all")

  const sortKey = ref("name")
  const sortDirection = ref("asc")
  const viewMode = ref("table")

  const currentPage = ref(1)
  const pageSize = ref(DEFAULT_PAGE_SIZE)

  const selectedCompanyId = ref(null)

  const showEditorModal = ref(false)
  const editorMode = ref("create")
  const draftCompany = ref(createEmptyDraftCompany())

  const debouncedSearchTerm = useDebouncedValue(searchTerm, 180)

  const regionOptions = computed(() => {
    return Array.from(
      new Set(companies.value.map((company) => company.region).filter(Boolean)),
    ).sort((left, right) => left.localeCompare(right, "es"))
  })

  const cityOptions = computed(() => {
    const sourceCompanies =
      selectedRegion.value === "all"
        ? companies.value
        : companies.value.filter((company) => {
            return company.region === selectedRegion.value
          })

    return Array.from(new Set(sourceCompanies.map((company) => company.city).filter(Boolean))).sort(
      (left, right) => left.localeCompare(right, "es"),
    )
  })

  const filteredCompanies = computed(() => {
    return companies.value.filter((company) => {
      const matchesSearch = companyMatchesSearch({
        company,
        term: debouncedSearchTerm.value,
      })

      const matchesStatus = companyMatchesStatusFilter(company, selectedStatus.value)

      const matchesRegion =
        selectedRegion.value === "all" || company.region === selectedRegion.value

      const matchesCity = selectedCity.value === "all" || company.city === selectedCity.value

      return matchesSearch && matchesStatus && matchesRegion && matchesCity
    })
  })

  const sortedCompanies = computed(() => {
    return [...filteredCompanies.value].sort((left, right) => {
      let leftValue
      let rightValue

      if (sortKey.value === "status") {
        leftValue = left.status || ""
        rightValue = right.status || ""
      } else if (sortKey.value === "assets") {
        leftValue = Number(left.assetsCount) || 0
        rightValue = Number(right.assetsCount) || 0
      } else if (sortKey.value === "users") {
        leftValue = Number(left.usersCount) || 0
        rightValue = Number(right.usersCount) || 0
      } else if (sortKey.value === "reports") {
        leftValue = getEnabledReportsCount(left)
        rightValue = getEnabledReportsCount(right)
      } else {
        leftValue = left.name || ""
        rightValue = right.name || ""
      }

      const result =
        typeof leftValue === "number"
          ? leftValue - rightValue
          : String(leftValue).localeCompare(String(rightValue), "es", {
              sensitivity: "base",
            })

      return sortDirection.value === "desc" ? -result : result
    })
  })

  const totalPages = computed(() => {
    return Math.max(1, Math.ceil(sortedCompanies.value.length / pageSize.value))
  })

  const paginatedCompanies = computed(() => {
    const start = (currentPage.value - 1) * pageSize.value

    return sortedCompanies.value.slice(start, start + pageSize.value)
  })

  const selectedCompany = computed(() => {
    return (
      companies.value.find((company) => company.id === selectedCompanyId.value) ||
      companies.value[0] ||
      null
    )
  })

  const summaryItems = computed(() => {
    const activeCompanies = companies.value.filter((company) => company.status === "active")
    const pendingCompanies = companies.value.filter((company) => company.status === "pending")
    const inactiveCompanies = companies.value.filter((company) => company.status === "inactive")
    const internalCompanies = companies.value.filter((company) => company.status === "internal")
    const totalAssets = companies.value.reduce((total, company) => {
      return total + (Number(company.assetsCount) || 0)
    }, 0)

    return [
      { key: "all", label: "Empresas", value: companies.value.length },
      { key: "active", label: "Activas", value: activeCompanies.length },
      { key: "pending", label: "Suspendidas", value: pendingCompanies.length },
      { key: "inactive", label: "Inactivas", value: inactiveCompanies.length },
      { key: "internal", label: "Internas", value: internalCompanies.length },
      { key: "assets", label: "Activos", value: totalAssets },
    ]
  })

  watch(
    [debouncedSearchTerm, selectedStatus, selectedRegion, selectedCity, sortKey, sortDirection],
    () => {
      currentPage.value = 1
    },
  )

  watch(selectedRegion, () => {
    if (selectedCity.value !== "all" && !cityOptions.value.includes(selectedCity.value)) {
      selectedCity.value = "all"
    }
  })

  watch(totalPages, (pages) => {
    if (currentPage.value > pages) {
      currentPage.value = pages
    }
  })

  const selectCompany = (companyId) => {
    selectedCompanyId.value = companyId
  }

  const clearFilters = () => {
    searchTerm.value = ""
    selectedStatus.value = "all"
    selectedRegion.value = "all"
    selectedCity.value = "all"
    currentPage.value = 1
  }

  const goToPage = (page) => {
    currentPage.value = Math.min(Math.max(Number(page) || 1, 1), totalPages.value)
  }

  const goToNextPage = () => {
    goToPage(currentPage.value + 1)
  }

  const goToPreviousPage = () => {
    goToPage(currentPage.value - 1)
  }

  // Lo que la API no guardaria, apagado y con su motivo.
  const bloqueados = computed(() => {
    const siempre = { status: NO_SE_GUARDA, city: NO_SE_GUARDA, region: NO_SE_GUARDA }
    return editorMode.value === "edit"
      ? { ...siempre, name: NO_SE_EDITA, rut: NO_SE_EDITA, contactEmail: NO_SE_EDITA }
      : siempre
  })
  const motivoDeBloqueados = computed(() =>
    editorMode.value === "edit"
      ? "Por ahora se guarda el contacto (nombre y teléfono). El estado, la ciudad y la región todavía no se guardan en la plataforma."
      : "El estado, la ciudad y la región todavía no se guardan en la plataforma: la empresa nace activa.",
  )

  const openCreateCompanyModal = () => {
    errorDeEmpresa.value = ""
    editorMode.value = "create"
    draftCompany.value = createEmptyDraftCompany()
    showEditorModal.value = true
  }

  const openEditCompanyModal = () => {
    if (!selectedCompany.value) return
    errorDeEmpresa.value = ""

    editorMode.value = "edit"
    draftCompany.value = cloneCompanyData(selectedCompany.value)
    showEditorModal.value = true
  }

  const closeEditorModal = () => {
    if (guardando.value) return
    showEditorModal.value = false
  }

  const createCompany = async () => {
    const borrador = { ...draftCompany.value, email: draftCompany.value.contactEmail }
    const errores = erroresDeEmpresa(borrador, companies.value)
    const primero = Object.values(errores)[0]
    if (primero) throw new Error(primero)

    const creada = await createDatabaseCompany({
      name: borrador.name.trim(),
      rut: borrador.rut.trim(),
      email: borrador.contactEmail?.trim() || null,
    })
    const nombre = draftCompany.value.contactName?.trim()
    const telefono = draftCompany.value.contactPhone?.trim()
    if (creada?.id && (nombre || telefono))
      await updateCompanyContact(creada.id, { contactName: nombre || "", contactPhone: telefono || "" })

    if (creada?.id) selectedCompanyId.value = creada.id
  }

  // Solo el contacto: es lo que la API guarda de la ficha.
  const updateCompany = async () => {
    if (!draftCompany.value.id) return

    await updateCompanyContact(draftCompany.value.id, {
      contactName: draftCompany.value.contactName?.trim() || "",
      contactPhone: draftCompany.value.contactPhone?.trim() || "",
    })
  }

  const saveCompanyFromModal = async () => {
    if (guardando.value) return
    guardando.value = true
    errorDeEmpresa.value = ""
    try {
      if (editorMode.value === "edit") await updateCompany()
      else await createCompany()
      guardando.value = false
      closeEditorModal()
    } catch (e) {
      errorDeEmpresa.value = e?.message || "No se pudo guardar."
    } finally {
      guardando.value = false
    }
  }

  // Sin endpoint todavia: el boton va deshabilitado con MOTIVO_SIN_ESTADO.
  const toggleSelectedCompanyStatus = () => {}

  const getCompanyHealth = (company) => {
    return getCompanyOperationHealth(company)
  }

  return {
    companies,
    reportTypes,

    searchTerm,
    selectedStatus,
    selectedRegion,
    selectedCity,
    regionOptions,
    cityOptions,

    sortKey,
    sortDirection,
    viewMode,

    currentPage,
    pageSize,
    totalPages,

    selectedCompanyId,
    selectedCompany,

    filteredCompanies,
    sortedCompanies,
    paginatedCompanies,

    summaryItems,

    showEditorModal,
    editorMode,
    draftCompany,
    bloqueados,
    motivoDeBloqueados,
    guardando,
    errorDeEmpresa,

    selectCompany,
    clearFilters,
    goToPage,
    goToNextPage,
    goToPreviousPage,

    openCreateCompanyModal,
    openEditCompanyModal,
    closeEditorModal,
    saveCompanyFromModal,
    toggleSelectedCompanyStatus,
    getCompanyHealth,
  }
}

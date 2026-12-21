/*
 * EMPRESAS CON LOS ARCHIVOS DE SEBASTIÁN (vista previa, 18-11-2026).
 *
 * Su `composables/companies/useCompanyManagement.js` tal cual --filtros,
 * orden, paginas, el borrador--; lo que cambia es la FUENTE DE DATOS:
 *
 *   la lista      `/api/companies`, con sus activos, usuarios y «Última
 *                 señal» CONTADOS POR EL SERVIDOR (18-11-2026): los mismos
 *                 activos que sirve Flota. Contados aca, sobre una lista que
 *                 en esta pantalla no se carga, daban 0 en todas
 *   crear         `POST /api/companies` (solo plataforma), con las reglas de
 *                 `utils/companies/borradorDeEmpresa.js`; el contacto va
 *                 despues por su endpoint
 *   editar        la cuenta de plataforma: la ficha entera (nombre, RUT,
 *                 correo, region y ciudad; `PATCH /api/companies/{id}`,
 *                 0068) y el contacto. Quien tiene `companies-manage:edit`:
 *                 solo el contacto (0065); lo demas va apagado con su motivo
 *   suspender     `setSuspendida`, solo la cuenta de plataforma; la vista
 *                 pide confirmacion. «suspended» de la API se muestra como su
 *                 estado «pending», que su pantalla ya cuenta como
 *                 «Suspendidas»
 *   el estado     no se elige en el editor: se suspende o reactiva desde la
 *                 ficha, con confirmacion (`bloqueados`)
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

// La ultima señal de una empresa: el reporte mas nuevo de sus equipos, que
// desde el 18-11-2026 calcula el SERVIDOR junto con los activos.
const ultimaSenal = (instante) => (instante ? formatearFechaHoraCorta(instante) : "Sin telemetria")

const ESTADO_DESDE_LA_FICHA = "El estado se cambia desde la ficha: «Suspender empresa» o «Activar empresa»."
const SOLO_PLATAFORMA = "Solo la cuenta de plataforma edita la ficha; vos podés editar el contacto."

// Los campos de la ficha que edita la cuenta de plataforma, con su nombre en
// la API.
const CAMPOS_DE_FICHA = { name: "name", rut: "rut", contactEmail: "email", region: "region", city: "city" }

export function useCompanyManagement({ esPlataforma = computed(() => false) } = {}) {
  const {
    companyRecords,
    reportTypes,
    createCompany: createDatabaseCompany,
    updateCompany: updateDatabaseCompany,
    updateCompanyContact,
    setCompanySuspended,
    getCompanyDeletion,
    deleteCompany,
  } = useCompaniesService()

  // La forma de su registro: el correo de la empresa es su «correo de
  // contacto», y la empresa suspendida es su «pending» («Suspendidas»).
  const companies = computed(() =>
    companyRecords.value.map((company) => ({
      ...company,
      status: company.status === "suspended" ? "pending" : company.status,
      contactEmail: company.email || "",
      city: company.city || "",
      region: company.region || "",
      lastTelemetryAt: ultimaSenal(company.lastTelemetryAt),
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
    const siempre = { status: ESTADO_DESDE_LA_FICHA }
    if (editorMode.value !== "edit" || esPlataforma.value) return siempre
    return Object.fromEntries([
      ...Object.entries(siempre),
      ...Object.keys(CAMPOS_DE_FICHA).map((campo) => [campo, SOLO_PLATAFORMA]),
    ])
  })
  const motivoDeBloqueados = computed(() => {
    if (editorMode.value !== "edit") return "La empresa nace activa; se suspende desde su ficha."
    return esPlataforma.value
      ? "El estado se cambia desde la ficha, con «Suspender empresa» o «Activar empresa»."
      : "Podés editar el contacto. El nombre, el RUT, el correo, la región y la ciudad los edita la cuenta de plataforma."
  })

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
      region: borrador.region?.trim() || null,
      city: borrador.city?.trim() || null,
    })
    const nombre = draftCompany.value.contactName?.trim()
    const telefono = draftCompany.value.contactPhone?.trim()
    if (creada?.id && (nombre || telefono))
      await updateCompanyContact(creada.id, { contactName: nombre || "", contactPhone: telefono || "" })

    if (creada?.id) selectedCompanyId.value = creada.id
  }

  // La ficha (solo plataforma) y el contacto, cada uno por su endpoint y
  // solo si cambio: una edicion sin cambios no escribe nada.
  const updateCompany = async () => {
    const id = draftCompany.value.id
    if (!id) return
    const original = companies.value.find((company) => company.id === id) || {}
    const limpio = (v) => String(v ?? "").trim()

    if (esPlataforma.value) {
      const errores = erroresDeEmpresa(
        { ...draftCompany.value, email: draftCompany.value.contactEmail },
        companies.value.filter((company) => company.id !== id),
        { original },
      )
      const primero = Object.values(errores)[0]
      if (primero) throw new Error(primero)
      const cambios = Object.fromEntries(
        Object.entries(CAMPOS_DE_FICHA)
          .filter(([campo]) => limpio(draftCompany.value[campo]) !== limpio(original[campo]))
          .map(([campo, api]) => [api, limpio(draftCompany.value[campo])]),
      )
      if (Object.keys(cambios).length) await updateDatabaseCompany(id, cambios)
    }

    const contacto = {
      contactName: limpio(draftCompany.value.contactName),
      contactPhone: limpio(draftCompany.value.contactPhone),
    }
    if (contacto.contactName !== limpio(original.contactName) || contacto.contactPhone !== limpio(original.contactPhone))
      await updateCompanyContact(id, contacto)
  }

  // El error de cada campo, a la vista mientras se escribe (tanda 5): el RUT
  // repetido o mal escrito se marca junto al campo antes de guardar.
  const erroresDelBorrador = computed(() => {
    if (!showEditorModal.value) return {}
    const id = editorMode.value === "edit" ? draftCompany.value.id : null
    const original = id ? companies.value.find((company) => company.id === id) || null : null
    return erroresDeEmpresa(
      { ...draftCompany.value, email: draftCompany.value.contactEmail },
      companies.value.filter((company) => company.id !== id),
      { original },
    )
  })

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

  // Suspender o reactivar la seleccionada; la vista confirma antes.
  const setSuspendida = async (suspendida) => {
    if (!selectedCompany.value) return
    await setCompanySuspended(selectedCompany.value.id, suspendida)
  }

  /* ELIMINAR (17-12-2026): si se puede, y el borrado. */
  const consultarEliminacion = (companyId) => getCompanyDeletion(companyId)
  const eliminarEmpresa = (companyId, nombre) => deleteCompany(companyId, nombre)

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
    erroresDelBorrador,

    selectCompany,
    clearFilters,
    goToPage,
    goToNextPage,
    goToPreviousPage,

    openCreateCompanyModal,
    openEditCompanyModal,
    closeEditorModal,
    saveCompanyFromModal,
    setSuspendida,
    consultarEliminacion,
    eliminarEmpresa,
    getCompanyHealth,
  }
}

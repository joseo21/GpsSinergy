import { computed, ref } from "vue"

import { useCompaniesService } from "../../services/companies/useCompaniesService.js"
import { useDebouncedValue } from "../ui/useDebouncedValue.js"

import {
  companyMatchesSearch,
  getCompanyOperationHealth,
} from "../../utils/companies/companyUtils.js"
import { formatearRut } from "../../utils/companies/rut.js"
import { erroresDeEmpresa } from "../../utils/companies/borradorDeEmpresa.js"

/*
 * EL BORRADOR DE UNA EMPRESA TIENE LOS CAMPOS DE `EmpresaIn` (paquete 6,
 * 11-11-2026), y ninguno mas. El editor ofrecia contacto, region, ciudad
 * y estado, que la API no guarda: se escribian, el alta los descartaba y
 * nadie se enteraba. Y el estado no se elige al crear: la API crea
 * activa.
 */
const createEmptyDraftCompany = () => ({
  name: "",
  rut: "",
  giro: "",
  direccion: "",
  telefono: "",
  email: "",
})

export function useCompanyManagement() {
  const {
    companyRecords: companies,
    reportTypes,
    createCompany: createDatabaseCompany,
  } = useCompaniesService()

  const searchTerm = ref("")
  const selectedStatus = ref("all")
  const sortKey = ref("name")
  const sortDirection = ref("asc")
  const selectedCompanyId = ref(null)

  const showEditorModal = ref(false)
  const draftCompany = ref(createEmptyDraftCompany())
  const guardandoEmpresa = ref(false)
  const errorDeEmpresa = ref("")

  const debouncedSearchTerm = useDebouncedValue(searchTerm, 180)

  const filteredCompanies = computed(() => {
    const direccion = sortDirection.value === "asc" ? 1 : -1
    const valor = (empresa) => {
      if (sortKey.value === "assets") return Number(empresa.assetsCount) || 0
      if (sortKey.value === "users") return Number(empresa.usersCount) || 0

      return String(empresa.name || "")
    }

    return companies.value
      .filter((company) => {
        const matchesSearch = companyMatchesSearch({ company, term: debouncedSearchTerm.value })
        const matchesStatus = selectedStatus.value === "all" || company.status === selectedStatus.value

        return matchesSearch && matchesStatus
      })
      .sort((a, b) => {
        const x = valor(a)
        const y = valor(b)

        if (typeof x === "number") return (x - y) * direccion

        return x.localeCompare(y, "es") * direccion
      })
  })

  const selectedCompany = computed(() => {
    return companies.value.find((company) => company.id === selectedCompanyId.value) || null
  })

  /*
   * LAS CUENTAS DEL FILTRO DE ESTADO Y DE LA TIRA son sobre TODAS, no
   * sobre lo buscado: dicen cuantas hay de cada una, que es lo que se usa
   * para decidir que apretar.
   */
  const statusCounts = computed(() => ({
    all: companies.value.length,
    active: companies.value.filter((c) => c.status === "active").length,
    inactive: companies.value.filter((c) => c.status === "inactive").length,
  }))

  const totalAssets = computed(() =>
    companies.value.reduce((total, company) => total + (Number(company.assetsCount) || 0), 0),
  )

  const selectCompany = (companyId) => {
    selectedCompanyId.value = companyId
  }

  const clearFilters = () => {
    searchTerm.value = ""
    selectedStatus.value = "all"
  }

  const openCreateCompanyModal = () => {
    draftCompany.value = createEmptyDraftCompany()
    errorDeEmpresa.value = ""
    showEditorModal.value = true
  }

  const closeEditorModal = () => {
    showEditorModal.value = false
  }

  /*
   * EL ALTA ESPERA LA RESPUESTA: antes el editor se cerraba al apretar y
   * un rechazo quedaba en la consola. El RUT se guarda en una sola forma.
   */
  const saveCompanyFromModal = async () => {
    const borrador = draftCompany.value

    if (Object.keys(erroresDeEmpresa(borrador, companies.value)).length) return false

    guardandoEmpresa.value = true
    errorDeEmpresa.value = ""

    try {
      const creada = await createDatabaseCompany({
        name: borrador.name.trim(),
        rut: formatearRut(borrador.rut) || null,
        giro: borrador.giro.trim() || null,
        direccion: borrador.direccion.trim() || null,
        telefono: borrador.telefono.trim() || null,
        email: borrador.email.trim() || null,
      })

      if (creada?.id) selectedCompanyId.value = creada.id
      showEditorModal.value = false

      return true
    } catch (e) {
      errorDeEmpresa.value = e.message || "No se pudo crear la empresa."

      return false
    } finally {
      guardandoEmpresa.value = false
    }
  }

  const getCompanyHealth = (company) => getCompanyOperationHealth(company)

  return {
    companies,
    reportTypes,

    searchTerm,
    selectedStatus,
    sortKey,
    sortDirection,
    selectedCompanyId,
    selectedCompany,
    filteredCompanies,
    statusCounts,
    totalAssets,

    showEditorModal,
    draftCompany,
    guardandoEmpresa,
    errorDeEmpresa,

    selectCompany,
    clearFilters,
    openCreateCompanyModal,
    closeEditorModal,
    saveCompanyFromModal,
    getCompanyHealth,
  }
}

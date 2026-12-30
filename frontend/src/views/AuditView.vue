<!--
  AUDITORÍA CON LOS ARCHIVOS DE SEBASTIÁN (pantalla desde el 18-11-2026; la
  anterior se borró y `/auditoria-previa` redirige).

  Su `views/AuditView.vue` y sus `components/audit/` (en
  `components/auditoria/`) TAL CUAL, con lo único que el método permite
  cambiar:

    la FUENTE DE DATOS   `useAuditService` es el nuestro, contra `/api/audit`;
                         cada registro se adapta a su forma: la acción es
                         `modulo/accion` (una «crear» sola es de tres módulos)
                         y el tipo, el nombre de la acción y del módulo salen
                         de `utils/auditoria/textosDeAuditoria.js`, en
                         castellano, sin códigos.
    las CATEGORÍAS       las decide la misma tabla (`sensible`, `acceso`,
                         `etiqueta`): su versión buscaba claves de su registro
                         local («user:access») que la API no escribe.
    la HORA en 24 h      `utils/formatoHora.js`.
    lo que NO se puede   «Exportar» no se muestra sin `audit-view:export`.
    el TOPE se dice      si la API llegó a su límite, una franja lo avisa: si
                         no, una búsqueda vacía se lee como «no pasó».
    la DESCARGA          `descargarArchivo`: la de su archivo (un enlace
                         suelto) no baja nada en Firefox.

  La ven el administrador de plataforma (`/auditoria`) y quien tiene
  `audit-view` en su empresa (`/app/<empresa>/auditoria`).
-->
<template>
  <section
    class="audit-readable flex h-full min-h-0 flex-col bg-[#f7f9fc] text-slate-900 antialiased"
  >
    <main class="flex h-full min-h-0 flex-col gap-4 p-4 sm:p-5">
      <!-- CONTROLES -->
      <div class="shrink-0">
        <AuditFilters
          :can-export="canExportAudit"
          :action-options="actionOptions"
          :get-action-label="getActionLabel"
          :get-module-label="getModuleLabel"
          :get-status-label="getStatusLabel"
          :has-active-filters="hasActiveFilters"
          :has-records="filteredRecords.length > 0"
          :end-date="selectedEndDate"
          :module-options="moduleOptions"
          :search-term="searchTerm"
          :selected-action="selectedAction"
          :selected-module="selectedModule"
          :selected-status="selectedStatus"
          :selected-user="selectedUser"
          :user-options="userOptions"
          :start-date="selectedStartDate"
          :status-options="statusOptions"
          @clear-filters="clearFilters"
          :exportando-excel="exportandoExcel"
          @export="exportAuditCsv"
          @export-excel="exportAuditExcel"
          @update:end-date="selectedEndDate = $event"
          @update:search-term="searchTerm = $event"
          @update:selected-action="selectedAction = $event"
          @update:selected-module="selectedModule = $event"
          @update:selected-status="updateSelectedStatus"
          @update:selected-user="selectedUser = $event"
          @update:start-date="selectedStartDate = $event"
        />
      </div>

      <!-- CONTENEDOR PRINCIPAL -->
      <section
        class="audit-tarjeta flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-[#d8dee8] bg-white shadow-sm"
      >
        <!-- CATEGORÍAS -->
        <div class="shrink-0 border-b border-[#e6ebf2] bg-white px-3 py-3">
          <div class="audit-categorias flex min-w-0 gap-2 overflow-x-auto">
            <button
              v-for="category in categoryOptions"
              :key="category.key"
              type="button"
              class="audit-categoria flex h-11 min-w-[138px] flex-1 items-center justify-between gap-3 whitespace-nowrap rounded-lg border px-3 transition"
              :class="
                selectedCategory === category.key
                  ? 'border-[#102372] bg-[#f7f9ff] text-[#102372] shadow-sm'
                  : 'border-[#e1e6ee] bg-white text-slate-600 hover:border-[#c4ccd8] hover:bg-[#fafbfc]'
              "
              @click="selectCategory(category.key)"
            >
              <span class="flex min-w-0 items-center gap-2">
                <span
                  class="flex h-7 w-7 shrink-0 items-center justify-center rounded-md"
                  :class="getCategoryIconClass(category.key)"
                >
                  <span
                    v-if="['all', 'alerts', 'failed', 'tags'].includes(category.key)"
                    class="audit-category-shared-icon flex h-3.5 w-3.5 items-center justify-center overflow-hidden"
                  >
                    <SvgIcon :name="getCategoryIconName(category.key)" />
                  </span>

                  <!-- ACCESOS -->
                  <svg
                    v-if="category.key === 'access'"
                    class="h-3.5 w-3.5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      d="M6 10V7a6 6 0 0112 0v3m-14 0h16v10H4V10z"
                    />
                  </svg>

                  <!-- USUARIOS -->
                  <svg
                    v-if="category.key === 'users'"
                    class="h-3.5 w-3.5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                      d="M17 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2m7-10a4 4 0 100-8 4 4 0 000 8zm11 10v-2a4 4 0 00-3-3.87M16 3.13a4 4 0 010 7.75"
                    />
                  </svg>
                </span>

                <span class="audit-categoria-texto truncate text-[11px] font-black">
                  {{ category.label }}
                </span>
              </span>

              <span
                class="shrink-0 rounded-full px-2 py-0.5 text-[9px] font-black"
                :class="
                  selectedCategory === category.key
                    ? 'bg-[#e8edff] text-[#102372]'
                    : 'bg-[#f1f4f8] text-slate-500'
                "
              >
                {{ category.value }}
              </span>
            </button>
          </div>
        </div>

        <p
          v-if="llegoAlTope"
          class="shrink-0 border-b border-[#e6ebf2] bg-[#fff7ed] px-4 py-2 text-[11px] font-bold text-[#9a3412]"
          data-prueba="auditoria-tope"
        >
          Se muestran los {{ LIMITE_DE_AUDITORIA }} registros más recientes con estos filtros: acota
          las fechas, el módulo o el usuario para ver los anteriores.
        </p>

        <!-- LISTADO + DETALLE -->
        <div
          class="grid min-h-0 flex-1 grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px] 2xl:grid-cols-[minmax(0,1fr)_430px]"
        >
          <!-- HISTORIAL -->
          <div class="flex min-h-0 min-w-0 border-[#e6ebf2] xl:border-r">
            <AuditActivityTable
              :filtered-count="filteredRecords.length"
              :format-time="formatTime"
              :get-action-label="getActionLabel"
              :get-module-label="getModuleLabel"
              :get-record-company-name="getRecordCompanyName"
              :get-status-class="getStatusClass"
              :get-status-dot-class="getStatusDotClass"
              :get-status-label="getStatusLabel"
              :grouped-records="visibleGroupedRecords"
              :orden="ordenDeAuditoria"
              @cambiar-orden="ordenDeAuditoria = ordenDeAuditoria === 'desc' ? 'asc' : 'desc'; currentPage = 1"
              :has-active-filters="hasActiveFilters"
              :page="currentPage"
              :page-count="auditPageCount"
              :page-end="auditPageEnd"
              :page-start="auditPageStart"
              :selected-record-id="selectedRecordId"
              :status-options="statusOptions"
              @clear-filters="clearFilters"
              @next-page="goToNextAuditPage"
              @previous-page="goToPreviousAuditPage"
              @select-record="selectRecord"
            />
          </div>

          <!-- PANEL DERECHO -->
          <div
            v-if="showDetailModal && selectedRecord"
            class="audit-fondo"
            aria-hidden="true"
            @click="closeAuditDetailModal"
          ></div>
          <aside
            class="audit-detalle flex min-h-0 min-w-0 flex-col border-t border-[#e6ebf2] bg-white xl:border-t-0"
            :class="{ 'audit-detalle-abierto': showDetailModal && selectedRecord }"
            @keydown.esc="closeAuditDetailModal"
          >
            <AuditDetailModal
              v-if="showDetailModal && selectedRecord"
              :detail-sections="selectedRecordDetailSections"
              :format-date-time="formatDateTime"
              :get-action-label="getActionLabel"
              :get-module-label="getModuleLabel"
              :get-record-company-name="getRecordCompanyName"
              :get-severity-label="getSeverityLabel"
              :get-status-class="getStatusClass"
              :get-status-dot-class="getStatusDotClass"
              :get-status-label="getStatusLabel"
              :record="selectedRecord"
              :show="showDetailModal"
              @close="closeAuditDetailModal"
            />

            <div
              v-else
              class="flex min-h-[300px] flex-1 flex-col items-center justify-center px-8 py-10 text-center"
            >
              <div
                class="flex h-10 w-10 items-center justify-center rounded-full bg-[#f1f4f8] text-[14px] font-black text-[#102372]"
              >
                i
              </div>

              <h3 class="mt-3 text-[13px] font-black text-[#102372]">Detalle del evento</h3>

              <p class="mt-1 max-w-[240px] text-[10px] font-semibold leading-5 text-slate-500">
                Selecciona un evento para revisar toda la información del registro.
              </p>
            </div>
          </aside>
        </div>
      </section>
    </main>
  </section>
</template>

<script setup>
import { exportarAuditoriaExcel } from "../services/auditoria/auditoriaExcel.js"
import { finDelDiaDeChile, inicioDelDiaDeChile } from "../utils/diaDeChile.js"
import { computed, defineAsyncComponent, onMounted, ref, shallowRef, watch } from "vue"
import { useRoute } from "vue-router"

import AuditActivityTable from "../components/auditoria/AuditActivityTable.vue"
import AuditFilters from "../components/auditoria/AuditFilters.vue"
import SvgIcon from "../components/icons/SvgIcon.vue"
import { useAccionesPermitidas } from "../composables/auth/useAccionesPermitidas.js"
import { useDebouncedValue } from "../composables/ui/useDebouncedValue.js"
import { preloadWhenIdle } from "../composables/ui/useIdlePreload.js"
import { useAccessService } from "../services/access/useAccessService.js"
import { LIMITE_DE_AUDITORIA } from "../services/audit/apiAuditAdapter.js"
import { anotarExportacion } from "../services/audit/anotarExportacion.js"
import { useAuditService } from "../services/audit/useAuditService.js"
import { nombreDeModulo, nombreDeTipoDeEntidad } from "../utils/auditoria/textosDeAuditoria.js"
import { descargarArchivo } from "../utils/descargarArchivo.js"
import { formatearFechaHoraCorta, formatearFechaLarga, formatearHoraCorta } from "../utils/formatoHora.js"

const loadAuditDetailModal = () => import("../components/auditoria/AuditDetailModal.vue")

const AuditDetailModal = defineAsyncComponent(loadAuditDetailModal)

const route = useRoute()
const { companies } = useAccessService()
const { auditRecords: registrosDeLaApi, llegoAlTope, cargarAuditoria } = useAuditService()

// LA FUENTE DE DATOS: los registros de `/api/audit` con la forma de su
// registro local. La acción va como `modulo/accion` y su nombre sale de la
// tabla de textos; el tipo, en castellano o nada.
const auditRecords = computed(() =>
  registrosDeLaApi.value.map((r) => ({
    ...r,
    action: `${r.module}/${r.action}`,
    entityType: nombreDeTipoDeEntidad(r.entityType),
    companyName: r.companyName || (r.companyId ? "" : "Toda la plataforma"),
  })),
)
const titulosDeAcciones = computed(
  () => new Map(auditRecords.value.map((r) => [r.action, r.title])),
)

const searchTerm = ref("")
// `?buscar=` lo manda la barra de busqueda global (11-12-2026).
watch(
  () => route.query.buscar,
  (q) => {
    if (q) searchTerm.value = String(q)
  },
  { immediate: true },
)
const selectedAction = ref("")
const selectedModule = ref("")
const selectedStatus = ref("")
const selectedUser = ref("")
const selectedCategory = ref("all")
const selectedStartDate = ref("")
const selectedEndDate = ref("")
const selectedRecordId = ref("")
const showDetailModal = ref(false)
const currentPage = ref(1)
watch(
  () => [route.query.module, route.query.action],
  ([module, action]) => {
    selectedModule.value = typeof module === "string" ? module : ""
    selectedAction.value = typeof action === "string" ? action : ""
    currentPage.value = 1
  },
  { immediate: true },
)

const debouncedSearchTerm = useDebouncedValue(searchTerm, 180)

const AUDIT_PAGE_SIZE = 150

const statusLabels = {
  failed: "Fallido",
  pending: "Pendiente",
  success: "Correcto",
}

const severityLabels = {
  info: "Informativo",
  warning: "Atencion",
}

const currentCompanyId = computed(() => String(route.params.empresaId || ""))

// LOS FILTROS VAN AL SERVIDOR (17-12-2026): fechas, módulo, acción y
// usuario. Antes llegaban las últimas 500 filas de 90 días y se filtraba
// aca, asi que lo de una persona en octubre no aparecía aunque estuviera
// guardado. Sin fechas, la API trae los últimos 90 días; con fechas,
// cualquier periodo. El texto y el estado se siguen filtrando aca.
const consultaDeAuditoria = computed(() => {
  const [modulo, accion] = selectedAction.value ? selectedAction.value.split("/") : [selectedModule.value, ""]
  return {
    companyId: currentCompanyId.value,
    desde: selectedStartDate.value,
    hasta: selectedEndDate.value,
    modulo: modulo || selectedModule.value,
    accion: accion || "",
    usuario: selectedUser.value.replace(/^user-0*/, ""),
  }
})
const consultaDebounced = useDebouncedValue(consultaDeAuditoria, 250)
watch(consultaDebounced, (consulta) => cargarAuditoria(consulta), { immediate: true })

// Las personas que aparecieron en esta sesión: con un usuario elegido la
// lista trae solo lo suyo, y el filtro no puede quedarse con una opción.
const personasVistas = shallowRef(new Map())
watch(
  registrosDeLaApi,
  (filas) => {
    const mapa = new Map(personasVistas.value)
    let cambio = false
    for (const r of filas) {
      if (r.actorId && r.actorId !== "anonymous" && !mapa.has(r.actorId)) {
        mapa.set(r.actorId, r.actorName)
        cambio = true
      }
    }
    if (cambio) personasVistas.value = mapa
  },
  { immediate: true },
)
const userOptions = computed(() =>
  [...personasVistas.value]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "es")),
)

const companiesById = computed(() => {
  return new Map(companies.value.map((company) => [String(company.id), company]))
})

const visibleRecords = computed(() => {
  // Lo que cada uno puede ver lo acota el SERVIDOR.
  const permittedRecords = auditRecords.value
  if (!currentCompanyId.value) return permittedRecords

  return permittedRecords.filter((record) => {
    return !record.companyId || String(record.companyId) === currentCompanyId.value
  })
})

const moduleOptions = computed(() => {
  return [
    ...new Set(
      [...visibleRecords.value.map((record) => record.module), selectedModule.value]
        .filter(Boolean)
        .sort(),
    ),
  ]
})

const statusOptions = computed(() => {
  return [
    ...new Set(
      visibleRecords.value
        .map((record) => record.status)
        .filter(Boolean)
        .sort(),
    ),
  ]
})

const actionOptions = computed(() => {
  return [
    ...new Set(
      [...visibleRecords.value.map((record) => record.action), selectedAction.value]
        .filter(Boolean)
        .sort(),
    ),
  ]
})

/*
 * LAS CUENTAS SIGUEN A LOS FILTROS (10-12-2026): cada categoria cuenta lo que
 * la lista mostraria al elegirla --con las fechas, el buscador, la accion, el
 * modulo y el estado puestos--. Hasta esa fecha contaban TODOS los registros,
 * asi que con Desde/Hasta puestos decian otra cosa que la lista.
 */
const categoryOptions = computed(() => {
  const records = registrosSinCategoria.value

  return [
    {
      key: "all",
      label: "Todos",
      value: records.length,
    },
    {
      key: "alerts",
      label: "Acciones sensibles",
      value: records.filter((record) => record.severity === "warning").length,
    },
    {
      key: "failed",
      label: "Fallidos",
      value: records.filter((record) => record.status === "failed").length,
    },
    {
      key: "access",
      label: "Cambios de acceso",
      value: records.filter((record) => recordMatchesCategory(record, "access")).length,
    },
    {
      key: "tags",
      label: "Etiquetas",
      value: records.filter((record) => recordMatchesCategory(record, "tags")).length,
    },
    {
      key: "users",
      label: "Usuarios",
      value: records.filter((record) => recordMatchesCategory(record, "users")).length,
    },
  ]
})

const hasActiveFilters = computed(() => {
  return Boolean(
    searchTerm.value ||
    selectedAction.value ||
    selectedModule.value ||
    selectedStatus.value ||
    selectedUser.value ||
    selectedCategory.value !== "all" ||
    selectedStartDate.value ||
    selectedEndDate.value,
  )
})

// Todo lo filtrado MENOS la categoria: la base de las cuentas de arriba.
const registrosSinCategoria = computed(() => filtrarRegistros({ conCategoria: false }))
// EL ORDEN SE ELIGE EN EL ENCABEZADO (30-12-2026, audit-2): «Hora», lo mas
// nuevo primero o lo mas viejo primero.
const ordenDeAuditoria = ref("desc")
const filteredRecords = computed(() => {
  const lista = filtrarRegistros({ conCategoria: true })
  const t = (r) => new Date(r.timestamp).getTime() || 0
  return [...lista].sort((a, b) => (ordenDeAuditoria.value === "asc" ? t(a) - t(b) : t(b) - t(a)))
})

function filtrarRegistros({ conCategoria }) {
  const query = debouncedSearchTerm.value.trim().toLowerCase()
  const startTime = parseDateInputTime(selectedStartDate.value)
  const endTime = parseDateInputTime(selectedEndDate.value, {
    endOfDay: true,
  })

  return visibleRecords.value.filter((record) => {
    if (conCategoria && !recordMatchesCategory(record, selectedCategory.value)) return false
    if (selectedAction.value && record.action !== selectedAction.value) return false
    if (selectedModule.value && record.module !== selectedModule.value) return false
    if (selectedStatus.value && record.status !== selectedStatus.value) return false
    if (selectedUser.value && record.actorId !== selectedUser.value) return false
    if (startTime !== null || endTime !== null) {
      const recordTime = new Date(record.timestamp).getTime()

      if (Number.isNaN(recordTime)) return false
      if (startTime !== null && recordTime < startTime) return false
      if (endTime !== null && recordTime > endTime) return false
    }

    if (!query) return true

    return [
      record.actorName,
      record.action,
      getRecordCompanyName(record),
      record.description,
      record.entityName,
      record.entityType,
      record.module,
      record.status,
      ...getAuditRecordDateSearchValues(record),
    ].some((value) => {
      return String(value || "")
        .toLowerCase()
        .includes(query)
    })
  })
}

const auditPageCount = computed(() => {
  return Math.max(1, Math.ceil(filteredRecords.value.length / AUDIT_PAGE_SIZE))
})

const auditPageStart = computed(() => {
  if (!filteredRecords.value.length) return 0

  return (currentPage.value - 1) * AUDIT_PAGE_SIZE + 1
})

const auditPageEnd = computed(() => {
  return Math.min(currentPage.value * AUDIT_PAGE_SIZE, filteredRecords.value.length)
})

const visibleFilteredRecords = computed(() => {
  return filteredRecords.value.slice(auditPageStart.value - 1, auditPageEnd.value)
})

const visibleGroupedRecords = computed(() => {
  return groupAuditRecordsByDate(visibleFilteredRecords.value)
})

const selectedRecord = computed(() => {
  return (
    filteredRecords.value.find((record) => {
      return String(record.id) === String(selectedRecordId.value)
    }) || null
  )
})

const selectedRecordDetailSections = computed(() => {
  const record = selectedRecord.value

  if (!record) return []

  return [
    {
      title: "Responsable",
      details: [
        {
          label: "Usuario",
          value: record.actorName,
        },
        {
          label: "Empresa",
          value: getRecordCompanyName(record),
        },
      ],
    },
    {
      title: "Registro",
      details: [
        {
          label: "Tipo",
          value: record.entityType,
        },
        // Sin «ID»: es la clave que arma el adaptador para la lista, no un
        // dato del registro (pedido del usuario, 17-11-2026).
      ],
    },
  ]
})

const permitidas = useAccionesPermitidas(currentCompanyId)
const canExportAudit = computed(() => permitidas.value.auditoriaExportar)

const clearFilters = () => {
  searchTerm.value = ""
  selectedAction.value = ""
  selectedModule.value = ""
  selectedStatus.value = ""
  selectedUser.value = ""
  selectedCategory.value = "all"
  selectedStartDate.value = ""
  selectedEndDate.value = ""
  currentPage.value = 1
}

const updateSelectedStatus = (status) => {
  selectedStatus.value = status
  currentPage.value = 1
}

const selectCategory = (categoryKey) => {
  selectedCategory.value = categoryKey
  selectedRecordId.value = ""
  showDetailModal.value = false
  currentPage.value = 1
}

const goToPreviousAuditPage = () => {
  currentPage.value = Math.max(1, currentPage.value - 1)
}

const goToNextAuditPage = () => {
  currentPage.value = Math.min(auditPageCount.value, currentPage.value + 1)
}

const getModuleLabel = (module) => nombreDeModulo(module)

const getActionLabel = (action) => titulosDeAcciones.value.get(action) || "Acción sin nombre"

const getStatusLabel = (status) => {
  return statusLabels[status] || status || "Sin estado"
}

const getSeverityLabel = (severity) => {
  return severityLabels[severity] || severity || "Sin dato"
}

const getRecordCompanyName = (record) => {
  if (record.companyId) {
    return companiesById.value.get(String(record.companyId))?.name || record.companyName
  }

  return record.companyName
}

const getStatusClass = (status) => {
  if (status === "failed") return "bg-rose-50 text-rose-700"
  if (status === "pending") return "bg-amber-50 text-amber-700"

  return "bg-emerald-50 text-emerald-700"
}

const getStatusDotClass = (status) => {
  if (status === "failed") return "bg-rose-500"
  if (status === "pending") return "bg-amber-500"

  return "bg-emerald-500"
}

const getCategoryIconClass = (categoryKey) => {
  if (categoryKey === "alerts") return "bg-orange-50 text-[#ff6600]"
  if (categoryKey === "failed") return "bg-rose-50 text-rose-500"
  if (categoryKey === "access") return "bg-slate-100 text-slate-500"
  if (categoryKey === "tags") return "bg-violet-50 text-violet-500"
  if (categoryKey === "users") return "bg-sky-100 text-sky-700"

  return "bg-[#eef1ff] text-[#102372]"
}

const getCategoryIconName = (categoryKey) => {
  if (categoryKey === "all") return "menu"
  if (categoryKey === "alerts") return "audit-shield-alert"
  if (categoryKey === "failed") return "audit-circle-x"

  return "fleet-tags"
}

const selectRecord = (recordId) => {
  selectedRecordId.value = recordId
  showDetailModal.value = true
}

const closeAuditDetailModal = () => {
  showDetailModal.value = false
  selectedRecordId.value = ""
}

function recordMatchesCategory(record, categoryKey) {
  if (!categoryKey || categoryKey === "all") return true

  const module = String(record?.module || "").toLowerCase()

  // Las decide la tabla de textos (`sensible`, `acceso`, `etiqueta`): su
  // version buscaba claves de su registro local que la API no escribe.
  if (categoryKey === "alerts") return Boolean(record?.sensible)
  if (categoryKey === "failed") return record?.status === "failed"
  if (categoryKey === "access") return Boolean(record?.acceso)
  if (categoryKey === "tags") return Boolean(record?.etiqueta)
  if (categoryKey === "users") return module === "users"

  return true
}

function groupAuditRecordsByDate(records = []) {
  const groupsByDate = new Map()

  records.forEach((record) => {
    const dateKey = getDateKey(record.timestamp)
    const currentGroup = groupsByDate.get(dateKey) || {
      dateKey,
      label: formatDateGroup(record.timestamp),
      records: [],
    }

    currentGroup.records.push(record)
    groupsByDate.set(dateKey, currentGroup)
  })

  return Array.from(groupsByDate.values())
}

// La hora en 24 h y las fechas como el resto de la plataforma.
function formatDateTime(value) {
  return formatearFechaHoraCorta(value)
}

function formatTime(value) {
  return formatearHoraCorta(value, "-")
}

function formatDateGroup(value) {
  return formatearFechaLarga(value, "Sin fecha")
}

function getDateKey(value) {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return "invalid"

  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")

  return `${year}-${month}-${day}`
}

function getAuditRecordDateSearchValues(record) {
  const date = new Date(record.timestamp)

  if (Number.isNaN(date.getTime())) return []

  const year = date.getFullYear()
  const shortYear = String(year).slice(-2)
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")

  return [
    getDateKey(record.timestamp),
    `${day}/${month}/${year}`,
    `${day}-${month}-${year}`,
    `${day}/${month}/${shortYear}`,
    `${day}-${month}-${shortYear}`,
    formatDateGroup(record.timestamp),
    formatDateTime(record.timestamp),
    formatTime(record.timestamp),
  ]
}

function parseDateInputTime(value, { endOfDay = false } = {}) {
  if (!value) return null

  // El dia de Chile, igual que el filtro del servidor (17-12-2026).
  const limite = endOfDay ? finDelDiaDeChile(value) : inicioDelDiaDeChile(value)
  if (limite) return endOfDay ? limite.getTime() - 1 : limite.getTime()

  const [year, month, day] = String(value).split("-").map(Number)

  if (!year || !month || !day) return null

  const date = new Date(
    year,
    month - 1,
    day,
    endOfDay ? 23 : 0,
    endOfDay ? 59 : 0,
    endOfDay ? 59 : 0,
    endOfDay ? 999 : 0,
  )

  return Number.isNaN(date.getTime()) ? null : date.getTime()
}

const escapeCsvValue = (value) => {
  return `"${String(value ?? "").replace(/"/g, '""')}"`
}

// Las filas de la exportacion: las MISMAS en el CSV y en el Excel.
const filasDeExportacion = () => filteredRecords.value.map((record) => [
  formatDateTime(record.timestamp),
  record.actorName,
  getRecordCompanyName(record),
  getModuleLabel(record.module),
  getActionLabel(record.action),
  record.entityName,
  getStatusLabel(record.status),
  record.description,
])
const filtrosDeExportacion = () => [
  selectedStartDate.value && `Desde ${selectedStartDate.value}`,
  selectedEndDate.value && `Hasta ${selectedEndDate.value}`,
  selectedModule.value && `Módulo ${getModuleLabel(selectedModule.value)}`,
  selectedAction.value && `Acción ${getActionLabel(selectedAction.value)}`,
  selectedUser.value && `Usuario ${personasVistas.value.get(selectedUser.value) || selectedUser.value}`,
  debouncedSearchTerm.value && `Búsqueda «${debouncedSearchTerm.value}»`,
]
  .filter(Boolean)
  .join(" · ")

const exportAuditCsv = () => {
  if (!canExportAudit.value || !filteredRecords.value.length || typeof window === "undefined") {
    return
  }

  const header = ["Fecha", "Usuario", "Empresa", "Modulo", "Accion", "Entidad", "Estado", "Detalle"]
  const rows = filasDeExportacion()
  const csvContent = [header, ...rows].map((row) => row.map(escapeCsvValue).join(";")).join("\n")

  const blob = new Blob([csvContent], {
    type: "text/csv;charset=utf-8",
  })

  descargarArchivo(blob, "auditoria-sinergy.csv", "text/csv;charset=utf-8")
  anotarExportacion({
    companyId: currentCompanyId.value,
    modulo: "auditoria",
    formato: "csv",
    filas: rows.length,
    filtros: filtrosDeExportacion(),
  })
}

const exportandoExcel = ref(false)
const exportAuditExcel = async () => {
  if (!canExportAudit.value || !filteredRecords.value.length || exportandoExcel.value) return
  exportandoExcel.value = true
  try {
    const filas = filasDeExportacion()
    const filtros = filtrosDeExportacion()
    await exportarAuditoriaExcel({
      filas,
      filtros,
      empresa: currentCompanyId.value ? getRecordCompanyName(filteredRecords.value[0]) : "Todas las empresas",
      desde: selectedStartDate.value,
      hasta: selectedEndDate.value,
    })
    anotarExportacion({ companyId: currentCompanyId.value, modulo: "auditoria", formato: "xlsx", filas: filas.length, filtros })
  } finally {
    exportandoExcel.value = false
  }
}

watch(
  [
    debouncedSearchTerm,
    selectedAction,
    selectedModule,
    selectedStatus,
    selectedUser,
    selectedCategory,
    selectedStartDate,
    selectedEndDate,
  ],
  () => {
    currentPage.value = 1
  },
)

watch(auditPageCount, (pageCount) => {
  if (currentPage.value > pageCount) {
    currentPage.value = pageCount
  }
})

watch(filteredRecords, (records) => {
  if (
    selectedRecordId.value &&
    !records.some((record) => String(record.id) === String(selectedRecordId.value))
  ) {
    selectedRecordId.value = ""
    showDetailModal.value = false
  }
})

onMounted(() => {
  preloadWhenIdle([loadAuditDetailModal])
})
</script>

<style>
.audit-readable .audit-date-input,
.audit-readable .filter-select,
.audit-readable .detail-value {
  font-size: 13px !important;
}

.audit-readable .filter-label,
.audit-readable .detail-label,
.audit-readable .change-value {
  font-size: 12px !important;
}

.audit-readable .change-label {
  font-size: 11px !important;
}

/*
 * LA CAPA RESPONSIVA (18-11-2026, regla para todas las pantallas copiadas).
 * A 1.920 no cambia nada. Mas angosto:
 *   las CATEGORIAS toman el ancho de su texto y bajan de fila si no entran,
 *   en vez de cortarse en «Acciones sensibl…» o «To…»;
 *   por debajo de `xl` (1.280) la FICHA se abre ENCIMA, como panel lateral:
 *   en su diseño cae debajo de la lista y la deja en una fila con el zoom de
 *   Windows. El aviso vacio («Selecciona un evento») no ocupa lugar ahi.
 */
.audit-fondo {
  display: none;
}

@media (max-width: 1599.98px) {
  .audit-readable .audit-categorias {
    flex-wrap: wrap;
    overflow-x: visible;
  }
  .audit-readable .audit-categoria {
    flex: 1 1 auto;
    min-width: max-content;
  }
  .audit-readable .audit-categoria-texto {
    overflow: visible;
    text-overflow: clip;
  }
}

@media (max-width: 1279.98px) {
  .audit-readable .audit-detalle:not(.audit-detalle-abierto) {
    display: none;
  }
  .audit-readable .audit-detalle-abierto {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    z-index: 2500;
    width: min(440px, 100vw);
    overflow-y: auto;
    border-left: 1px solid #d8dee8;
    box-shadow: -18px 0 45px rgba(15, 23, 42, 0.18);
  }
  .audit-readable .audit-fondo {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 2400;
    background: rgba(15, 23, 42, 0.35);
  }
}

/* Con poco ALTO (el zoom de Windows en un notebook), la pagina se desplaza
   y la tarjeta conserva un alto util: si no, filtros y categorias en dos
   filas dejan la lista en dos eventos. Lo mismo que Sin reporte. */
@media (max-height: 640px) {
  .audit-readable {
    overflow-y: auto;
  }
  .audit-readable > main {
    height: auto;
    min-height: 100%;
  }
  .audit-readable .audit-tarjeta {
    flex: none;
    height: max(420px, 80vh);
  }
}

.audit-category-shared-icon svg {
  display: block;
  width: 0.875rem;
  height: 0.875rem;
  max-width: 0.875rem;
  max-height: 0.875rem;
}
</style>

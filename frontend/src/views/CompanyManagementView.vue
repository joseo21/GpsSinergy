<template>
  <!--
    EMPRESAS (paquete 6, 11-11-2026): la forma del diseño de Sebastián --
    filtros a la izquierda, una tira de numeros y la tabla--. Debajo de
    `lg` los filtros pasan arriba y se desplaza la PAGINA.
  -->
  <section class="h-full min-h-0 overflow-y-auto bg-[#f3f6fa] lg:overflow-hidden">
    <div class="grid min-h-full gap-3 p-3 sm:p-4 lg:h-full lg:grid-cols-[250px_minmax(0,1fr)]">
      <!-- FILTROS -->
      <aside
        class="flex min-h-0 flex-col rounded-xl border border-[#d8dee8] bg-white shadow-sm"
        data-prueba="empresas-filtros"
      >
        <header class="hidden border-b border-[#edf1f5] px-4 py-3 lg:block">
          <h2 class="text-[13px] font-black text-[#102372]">Filtros</h2>
          <p class="mt-0.5 text-[11px] font-semibold text-slate-400">Acotá el listado de empresas.</p>
        </header>

        <div class="grid gap-4 p-3 lg:p-4">
          <label class="block">
            <span class="rotulo">Buscar</span>
            <span class="relative mt-1.5 block">
              <svg viewBox="0 0 24 24" class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" aria-hidden="true">
                <path d="m20 20-4.35-4.35M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
              </svg>
              <input
                v-model="searchTerm"
                type="search"
                placeholder="Nombre, RUT o dirección"
                class="h-10 w-full rounded-lg border border-[#d8dee8] bg-white pl-9 pr-3 text-[12px] font-semibold text-[#172033] outline-none focus:border-[#102372] focus:ring-2 focus:ring-[#102372]/10"
                data-prueba="empresas-buscar"
              />
            </span>
          </label>

          <fieldset>
            <legend class="rotulo">Estado</legend>
            <div class="mt-1.5 flex gap-1.5 lg:grid">
              <button
                v-for="estado in ESTADOS"
                :key="estado.clave"
                type="button"
                class="flex h-10 flex-1 items-center justify-between gap-2 rounded-lg px-3 text-[12px] font-bold transition"
                :class="
                  selectedStatus === estado.clave
                    ? 'bg-[#eef3ff] text-[#102372] ring-1 ring-[#102372]/20'
                    : 'text-slate-600 hover:bg-[#f6f8fb]'
                "
                :aria-pressed="selectedStatus === estado.clave"
                :data-prueba="`empresas-estado-${estado.clave}`"
                @click="selectedStatus = estado.clave"
              >
                <span>{{ estado.rotulo }}</span>
                <span class="rounded-md bg-white px-1.5 text-[10px] font-black text-slate-500 ring-1 ring-[#e3e9f2]">
                  {{ statusCounts[estado.clave] }}
                </span>
              </button>
            </div>
          </fieldset>
        </div>

        <div class="mt-auto hidden p-4 lg:block">
          <button
            type="button"
            class="h-10 w-full rounded-lg border border-[#d8dee8] bg-white text-[12px] font-bold text-[#102372] transition hover:border-[#102372] disabled:cursor-not-allowed disabled:text-slate-300"
            :disabled="!hayFiltro"
            @click="clearFilters"
          >
            Limpiar filtros
          </button>
        </div>
      </aside>

      <div class="grid min-h-0 gap-3 lg:grid-rows-[auto_minmax(0,1fr)]">
        <!-- LA TIRA -->
        <div
          class="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[#d8dee8] bg-[#edf1f5] shadow-sm sm:grid-cols-4"
          data-prueba="empresas-tira"
        >
          <div v-for="dato in tira" :key="dato.rotulo" class="bg-white px-4 py-3">
            <p class="text-[22px] font-black leading-none text-[#102372]">{{ dato.valor }}</p>
            <p class="mt-1.5 text-[12px] font-bold text-[#102372]">{{ dato.rotulo }}</p>
            <p class="mt-0.5 text-[11px] font-semibold text-slate-400">{{ dato.nota }}</p>
          </div>
        </div>

        <CompanyCatalog
          :companies="filteredCompanies"
          :selected-company-id="selectedCompanyId || ''"
          :sort-key="sortKey"
          :sort-direction="sortDirection"
          :can-create="isPlatformAdmin"
          :hay-filtro="hayFiltro"
          @configure-company="openCompanyConfigPanel"
          @enter-company="enterCompanyWorkspace"
          @create-company="openCreateCompanyModal"
          @clear-filters="clearFilters"
          @update:sort-key="sortKey = $event"
          @update:sort-direction="sortDirection = $event"
        />
      </div>
    </div>

    <CompanyConfigPanel
      v-if="showConfigPanel"
      :model-value="showConfigPanel"
      :company="selectedCompany"
      :report-types="reportTypes"
      :get-company-health="getCompanyHealth"
      @close="showConfigPanel = false"
      @enter-company="enterCompanyWorkspace"
    />

    <CompanyEditorModal
      v-if="showEditorModal"
      :model-value="showEditorModal"
      :draft-company="draftCompany"
      :companies="companies"
      :guardando="guardandoEmpresa"
      :error="errorDeEmpresa"
      @update:draft-company="draftCompany = $event"
      @close="closeEditorModal"
      @save="saveCompanyFromModal"
    />
  </section>
</template>

<script setup>
import { computed, defineAsyncComponent, onMounted, ref } from "vue"
import { useRouter } from "vue-router"

import CompanyCatalog from "../components/companies/CompanyCatalog.vue"

import { useAuthSession } from "../composables/auth/useAuthSession.js"
import { useCompanyManagement } from "../composables/companies/useCompanyManagement.js"
import { preloadWhenIdle } from "../composables/ui/useIdlePreload.js"
import { getCompanyWorkspacePath } from "../utils/companies/companyUtils.js"

const loadCompanyConfigPanel = () => import("../components/companies/CompanyConfigPanel.vue")
const loadCompanyEditorModal = () => import("../components/companies/CompanyEditorModal.vue")

const CompanyConfigPanel = defineAsyncComponent(loadCompanyConfigPanel)
const CompanyEditorModal = defineAsyncComponent(loadCompanyEditorModal)

const router = useRouter()

// Crear una empresa es de la cuenta de plataforma (`crear_empresa` lo
// exige asi): no es un permiso que se conceda.
const { isPlatformAdmin } = useAuthSession()

const {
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
} = useCompanyManagement()

const ESTADOS = [
  { clave: "all", rotulo: "Todas" },
  { clave: "active", rotulo: "Activas" },
  { clave: "inactive", rotulo: "Inactivas" },
]

const hayFiltro = computed(() => Boolean(searchTerm.value || selectedStatus.value !== "all"))

const porcentaje = (n) => {
  const total = statusCounts.value.all

  return total ? `${Math.round((n / total) * 100)} % del total` : "—"
}

const tira = computed(() => [
  { rotulo: "Empresas", valor: statusCounts.value.all, nota: "Registradas" },
  { rotulo: "Activas", valor: statusCounts.value.active, nota: porcentaje(statusCounts.value.active) },
  { rotulo: "Inactivas", valor: statusCounts.value.inactive, nota: porcentaje(statusCounts.value.inactive) },
  { rotulo: "Activos", valor: totalAssets.value, nota: "Entre todas" },
])

const showConfigPanel = ref(false)

const openCompanyConfigPanel = (companyId) => {
  selectCompany(companyId)
  showConfigPanel.value = true
}

const enterCompanyWorkspace = (company) => {
  if (!company?.id) return

  router.push(getCompanyWorkspacePath(company))
}

onMounted(() => {
  preloadWhenIdle([loadCompanyConfigPanel, loadCompanyEditorModal])
})
</script>

<style scoped>
.rotulo {
  font-size: 10px;
  font-weight: 900;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: #94a3b8;
}
</style>

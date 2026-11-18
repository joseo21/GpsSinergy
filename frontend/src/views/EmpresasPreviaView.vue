<!--
  VISTA PREVIA DE EMPRESAS CON LOS ARCHIVOS DE SEBASTIÁN (18-11-2026).

  Su `views/CompanyManagementView.vue`, sus `components/companies/`
  (copiados a `components/empresas/` mientras conviven con los de la
  pantalla actual) y su `useCompanyManagement` TAL CUAL. Lo que cambia, y
  nada mas:

    la FUENTE DE DATOS   la API (ver `composables/empresas/useCompanyManagement.js`)
    la AUDITORIA         la escribe la API; su registro local se saco
    los PERMISOS         «Nueva empresa» solo la cuenta de plataforma; «Editar
                         datos» con `companies-manage:edit` de ESA empresa
    lo que no se guarda  deshabilitado con su motivo: suspender o activar, y
                         en el editor el estado, la ciudad y la region
    la CAPA RESPONSIVA

  Solo el administrador de plataforma, hasta que el usuario la apruebe.
-->
<template>
  <section class="empresas-previa h-full min-h-0 bg-[#f6f8fb]">
    <div class="h-full min-h-0">
      <main class="h-full min-h-0 overflow-y-auto px-3 pb-4 pt-3 sm:px-4">
        <div class="empresas-grilla grid min-h-full items-stretch gap-3 lg:grid-cols-[220px_minmax(0,1fr)]">
          <div
            v-if="filtrosAbiertos"
            class="empresas-fondo"
            aria-hidden="true"
            @click="filtrosAbiertos = false"
          ></div>
          <CompanyFiltersPanel
            class="empresas-filtros"
            :class="{ abiertos: filtrosAbiertos }"
            :search-term="searchTerm"
            :selected-status="selectedStatus"
            :selected-region="selectedRegion"
            :selected-city="selectedCity"
            :region-options="regionOptions"
            :city-options="cityOptions"
            :summary-items="summaryItems"
            @update:search-term="searchTerm = $event"
            @update:selected-status="selectedStatus = $event"
            @update:selected-region="selectedRegion = $event"
            @update:selected-city="selectedCity = $event"
            @clear-filters="clearFilters"
            @keydown.esc="filtrosAbiertos = false"
          />

          <section class="flex min-h-0 min-w-0 flex-col gap-3">
            <div class="flex min-w-0 items-stretch gap-3">
              <button
                type="button"
                class="empresas-boton-filtros"
                :aria-expanded="filtrosAbiertos"
                @click="filtrosAbiertos = true"
              >
                <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" aria-hidden="true">
                  <path d="M3 4h18l-7 8v6l-4 2v-8L3 4z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
                Filtros
              </button>
              <CompanySummaryStrip class="min-w-0 flex-1" :summary-items="summaryItems" />
            </div>

            <CompanyCatalog
              class="empresas-catalogo min-h-0 flex-1"
              :can-create="isPlatformAdmin"
              :companies="paginatedCompanies"
              :total-companies="filteredCompanies.length"
              :selected-company-id="selectedCompanyId || ''"
              :sort-key="sortKey"
              :sort-direction="sortDirection"
              :view-mode="viewMode"
              :current-page="currentPage"
              :total-pages="totalPages"
              :page-size="pageSize"
              @create-company="openCreateCompanyModal"
              @configure-company="openCompanyConfigPanel"
              @enter-company="enterCompanyWorkspace"
              @clear-filters="clearFilters"
              @select-company="selectCompany"
              @update:sort-key="sortKey = $event"
              @update:sort-direction="sortDirection = $event"
              @update:view-mode="viewMode = $event"
              @previous-page="goToPreviousPage"
              @next-page="goToNextPage"
              @go-to-page="goToPage"
            />
          </section>
        </div>
      </main>
    </div>

    <CompanyConfigPanel
      v-if="showConfigPanel"
      :model-value="showConfigPanel"
      :company="selectedCompany"
      :report-types="reportTypes"
      :get-company-health="getCompanyHealth"
      :can-edit="puedeEditarContacto"
      :motivo-sin-estado="MOTIVO_SIN_ESTADO"
      @close="showConfigPanel = false"
      @edit-company="openEditCompanyModal"
      @toggle-company-status="toggleSelectedCompanyStatus"
      @enter-company="enterCompanyWorkspace"
    />

    <CompanyEditorModal
      v-if="showEditorModal"
      :model-value="showEditorModal"
      :mode="editorMode"
      :draft-company="draftCompany"
      :bloqueados="bloqueados"
      :motivo-de-bloqueados="motivoDeBloqueados"
      :error="errorDeEmpresa"
      :guardando="guardando"
      @update:draft-company="updateDraftCompany"
      @close="closeEditorModal"
      @save="saveCompanyFromModal"
    />
  </section>
</template>

<script setup>
import { computed, defineAsyncComponent, onMounted, ref } from "vue"
import { useRouter } from "vue-router"

import CompanyCatalog from "../components/empresas/CompanyCatalog.vue"
import CompanyFiltersPanel from "../components/empresas/CompanyFiltersPanel.vue"
import CompanySummaryStrip from "../components/empresas/CompanySummaryStrip.vue"

import { useAccionesPermitidas } from "../composables/auth/useAccionesPermitidas.js"
import { useAuthSession } from "../composables/auth/useAuthSession.js"
import {
  MOTIVO_SIN_ESTADO,
  useCompanyManagement,
} from "../composables/empresas/useCompanyManagement.js"
import { preloadWhenIdle } from "../composables/ui/useIdlePreload.js"
import { getCompanyWorkspacePath } from "../utils/companies/companyUtils.js"

const loadCompanyConfigPanel = () => import("../components/empresas/CompanyConfigPanel.vue")
const loadCompanyEditorModal = () => import("../components/empresas/CompanyEditorModal.vue")

const CompanyConfigPanel = defineAsyncComponent(loadCompanyConfigPanel)
const CompanyEditorModal = defineAsyncComponent(loadCompanyEditorModal)

const router = useRouter()

const {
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
} = useCompanyManagement()

// Crear una empresa es de la cuenta de plataforma (`crear_empresa` lo
// exige asi); editar el contacto, de quien tiene `companies-manage:edit` en
// ESA empresa.
const { isPlatformAdmin } = useAuthSession()
const permitidas = useAccionesPermitidas(computed(() => selectedCompany.value?.id || ""))
const puedeEditarContacto = computed(() => Boolean(permitidas.value.empresaContactoEditar))

const showConfigPanel = ref(false)
// Por debajo de 1.400 px los filtros se pliegan en un boton (la capa
// responsiva, regla para todas las pantallas copiadas).
const filtrosAbiertos = ref(false)

const openCompanyConfigPanel = (companyId) => {
  selectCompany(companyId)
  showConfigPanel.value = true
}

const enterCompanyWorkspace = (company) => {
  if (!company?.id) return

  router.push(getCompanyWorkspacePath(company))
}

const updateDraftCompany = (nextDraftCompany) => {
  draftCompany.value = nextDraftCompany
}

onMounted(() => {
  preloadWhenIdle([loadCompanyConfigPanel, loadCompanyEditorModal])
})
</script>

<style>
/*
 * LA CAPA RESPONSIVA (18-11-2026, regla para todas las pantallas copiadas).
 * A 1.920 no cambia nada. Mas angosto:
 *   por debajo de 1.400 px los FILTROS se pliegan en el boton «Filtros» y
 *   se abren encima, a la izquierda;
 *   segun el ancho de la TABLA (no de la pantalla) se esconden primero las
 *   columnas sin dato nuestro todavia --Ubicacion y Reportes base--, despues
 *   Usuarios, y «Acciones» queda fija a la derecha: su tabla pide 920 px.
 */
.empresas-previa .empresas-boton-filtros,
.empresas-previa .empresas-fondo {
  display: none;
}

.empresas-previa .empresas-catalogo {
  container: catalogo-empresas / inline-size;
}

@media (max-width: 1399.98px) {
  .empresas-previa .empresas-grilla {
    grid-template-columns: minmax(0, 1fr);
  }
  .empresas-previa .empresas-filtros:not(.abiertos) {
    display: none;
  }
  .empresas-previa .empresas-filtros.abiertos {
    position: fixed;
    top: 0;
    bottom: 0;
    left: 0;
    z-index: 2500;
    width: min(300px, 100vw);
    border-radius: 0;
    overflow-y: auto;
    box-shadow: 18px 0 45px rgba(15, 23, 42, 0.18);
  }
  .empresas-previa .empresas-fondo {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 2400;
    background: rgba(15, 23, 42, 0.35);
  }
  .empresas-previa .empresas-boton-filtros {
    display: inline-flex;
    flex-shrink: 0;
    align-items: center;
    gap: 8px;
    border: 1px solid #dfe5ed;
    border-radius: 12px;
    background: #fff;
    padding: 0 16px;
    font-size: 12px;
    font-weight: 900;
    color: #102372;
  }
}

@container catalogo-empresas (max-width: 1099px) {
  .empresas-previa .empresas-catalogo table {
    min-width: 0;
  }
  .empresas-previa .empresas-catalogo th:nth-child(3),
  .empresas-previa .empresas-catalogo td:nth-child(3),
  .empresas-previa .empresas-catalogo th:nth-child(7),
  .empresas-previa .empresas-catalogo td:nth-child(7) {
    display: none;
  }
  .empresas-previa .empresas-catalogo th:last-child,
  .empresas-previa .empresas-catalogo td:last-child {
    position: sticky;
    right: 0;
    z-index: 1;
    background: #fff;
    box-shadow: -10px 0 12px -12px rgba(15, 23, 42, 0.35);
  }
}

@container catalogo-empresas (max-width: 759px) {
  .empresas-previa .empresas-catalogo th:nth-child(6),
  .empresas-previa .empresas-catalogo td:nth-child(6) {
    display: none;
  }
}
</style>

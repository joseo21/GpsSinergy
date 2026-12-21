<!--
  EMPRESAS CON LOS ARCHIVOS DE SEBASTIÁN (pantalla desde el 18-11-2026; la
  anterior se borró y `/empresas-previa` redirige).

  Su `views/CompanyManagementView.vue`, sus `components/companies/` (en
  `components/empresas/`) y su `useCompanyManagement` TAL CUAL. Lo que
  cambia, y nada mas:

    la FUENTE DE DATOS   la API (ver `composables/empresas/useCompanyManagement.js`)
    la AUDITORIA         la escribe la API; su registro local se saco
    los PERMISOS         «Nueva empresa» solo la cuenta de plataforma; «Editar
                         datos» con `companies-manage:edit` de ESA empresa
    editar y suspender   la ficha entera y suspender o reactivar, solo la
                         cuenta de plataforma (0068), con confirmacion; el
                         contacto, quien tiene `companies-manage:edit`
    «Reportes base»      no se muestra: en su diseño es una lista sin nada que
                         configurar, y aca no hay ese dato
    los NUMEROS          activos, usuarios y última señal los cuenta el
                         servidor, con los activos de Flota
    la CAPA RESPONSIVA

  Solo el administrador de plataforma.
-->
<template>
  <section class="empresas-pantalla h-full min-h-0 bg-[#f6f8fb]">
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
      :motivo-sin-estado="motivoSinEstado"
      :puede-eliminar-empresas="accionesDeEmpresas.empresaEliminar"
      :eliminacion="eliminacion"
      @delete-company="pedirEliminacion"
      @close="showConfigPanel = false"
      @edit-company="openEditCompanyModal"
      @toggle-company-status="pedirSuspension"
      @enter-company="enterCompanyWorkspace"
    />

    <!-- La confirmacion de suspender o reactivar (0068): con los colores de su
         ficha. Dice que pasa, porque «suspender» se lee como un clic mas. -->
    <div
      v-if="confirmandoSuspension"
      class="fixed inset-0 z-[3000] flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="empresas-suspension-titulo"
      v-cuadro="() => { confirmandoSuspension = null }"
      @keydown.esc="confirmandoSuspension = null"
    >
      <section class="w-full max-w-[460px] overflow-hidden rounded-xl bg-white shadow-2xl" data-prueba="empresas-suspension">
        <header class="bg-[#102372] px-4 py-3">
          <h2 id="empresas-suspension-titulo" class="text-[14px] font-black text-white">
            {{ confirmandoSuspension.suspender ? "Suspender" : "Reactivar" }} {{ confirmandoSuspension.empresa.name }}
          </h2>
        </header>
        <div class="grid gap-2 px-4 py-4 text-[12px] font-semibold leading-relaxed text-[#102372]">
          <template v-if="confirmandoSuspension.suspender">
            <p>Sus usuarios no van a poder iniciar sesión: verán «Cuenta suspendida, contacte a Sinergy».</p>
            <p>Se detienen sus alertas, sus informes programados y sus correos.</p>
            <p class="text-slate-500">La telemetría de sus equipos sigue llegando y guardándose: al reactivarla todo vuelve sin pérdida.</p>
          </template>
          <template v-else>
            <p>Sus usuarios vuelven a iniciar sesión, y se reanudan sus alertas, sus informes programados y sus correos.</p>
          </template>
          <p v-if="errorDeSuspension" class="font-bold text-rose-700" role="alert">{{ errorDeSuspension }}</p>
        </div>
        <footer class="flex justify-end gap-2 border-t border-[#d9d9d9] px-4 py-3">
          <button
            type="button"
            class="h-10 rounded-md border border-[#102372] bg-white px-5 text-[13px] font-bold text-[#102372] hover:bg-[#f5f6f8]"
            :disabled="suspendiendo"
            data-cerrar-cuadro @click="confirmandoSuspension = null"
          >
            Cancelar
          </button>
          <button
            type="button"
            class="h-10 rounded-md bg-[#FF6600] px-5 text-[13px] font-bold text-white hover:bg-[#e65c00] disabled:opacity-50"
            :disabled="suspendiendo"
            @click="confirmarSuspension"
          >
            {{ suspendiendo ? "Guardando..." : confirmandoSuspension.suspender ? "Suspender empresa" : "Activar empresa" }}
          </button>
        </footer>
      </section>
    </div>

    <!-- ELIMINAR UNA EMPRESA VACIA (17-12-2026): hay que escribir su nombre. -->
    <div
      v-if="confirmandoEliminacion"
      class="fixed inset-0 z-[3000] flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="empresas-eliminar-titulo"
      v-cuadro="() => { confirmandoEliminacion = null }"
      @keydown.esc="confirmandoEliminacion = null"
    >
      <section class="w-full max-w-[460px] overflow-hidden rounded-xl bg-white shadow-2xl" data-prueba="empresas-eliminar">
        <header class="bg-[#102372] px-4 py-3">
          <h2 id="empresas-eliminar-titulo" class="text-[14px] font-black text-white">
            Eliminar {{ confirmandoEliminacion.name }}
          </h2>
        </header>
        <div class="grid gap-2 px-4 py-4 text-[12px] font-semibold leading-relaxed text-[#102372]">
          <p>La empresa no tiene activos, usuarios ni otros datos. Se elimina con su configuración y no se puede deshacer.</p>
          <p class="text-slate-500">Sus registros de Auditoría se conservan.</p>
          <label class="mt-1 grid gap-1">
            <span>Para confirmar, escribe su nombre: <strong>{{ confirmandoEliminacion.name }}</strong></span>
            <input
              v-model="nombreParaEliminar"
              type="text"
              autocomplete="off"
              data-prueba="empresas-eliminar-nombre"
              class="h-10 rounded-md border border-[#d9d9d9] px-3 text-[13px] outline-none focus:border-[#FF6600]"
            />
          </label>
          <p v-if="errorDeEliminacion" class="font-bold text-rose-700" role="alert">{{ errorDeEliminacion }}</p>
        </div>
        <footer class="flex justify-end gap-2 border-t border-[#d9d9d9] px-4 py-3">
          <button
            type="button"
            class="h-10 rounded-md border border-[#102372] bg-white px-5 text-[13px] font-bold text-[#102372] hover:bg-[#f5f6f8]"
            :disabled="eliminando"
            data-cerrar-cuadro @click="confirmandoEliminacion = null"
          >
            Cancelar
          </button>
          <button
            type="button"
            class="h-10 rounded-md bg-red-600 px-5 text-[13px] font-bold text-white hover:bg-red-700 disabled:opacity-50"
            data-prueba="empresas-eliminar-confirmar"
            :disabled="eliminando || !nombreCoincide"
            @click="confirmarEliminacion"
          >
            {{ eliminando ? "Eliminando…" : "Eliminar empresa" }}
          </button>
        </footer>
      </section>
    </div>

    <!-- Las sugerencias del campo «Región» del editor (0068). -->
    <datalist id="empresas-regiones">
      <option v-for="region in REGIONES" :key="region" :value="region" />
    </datalist>

    <CompanyEditorModal
      v-if="showEditorModal"
      :model-value="showEditorModal"
      :mode="editorMode"
      :draft-company="draftCompany"
      :bloqueados="bloqueados"
      :motivo-de-bloqueados="motivoDeBloqueados"
      :error="errorDeEmpresa"
      :errores-de-campo="erroresDelBorrador"
      :guardando="guardando"
      @update:draft-company="updateDraftCompany"
      @close="closeEditorModal"
      @save="saveCompanyFromModal"
    />
  </section>
</template>

<script setup>
import { elegirEmpresa } from "../composables/empresa/empresaElegida.js"
import { computed, defineAsyncComponent, onMounted, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"

import CompanyCatalog from "../components/empresas/CompanyCatalog.vue"
import CompanyFiltersPanel from "../components/empresas/CompanyFiltersPanel.vue"
import CompanySummaryStrip from "../components/empresas/CompanySummaryStrip.vue"

import { useAccionesPermitidas } from "../composables/auth/useAccionesPermitidas.js"
import { useAuthSession } from "../composables/auth/useAuthSession.js"
import {
  useCompanyManagement,
} from "../composables/empresas/useCompanyManagement.js"
import { preloadWhenIdle } from "../composables/ui/useIdlePreload.js"
import { getCompanyWorkspacePath } from "../utils/companies/companyUtils.js"
import { REGIONES } from "../utils/companies/regiones.js"

const loadCompanyConfigPanel = () => import("../components/empresas/CompanyConfigPanel.vue")
const loadCompanyEditorModal = () => import("../components/empresas/CompanyEditorModal.vue")

const CompanyConfigPanel = defineAsyncComponent(loadCompanyConfigPanel)
const CompanyEditorModal = defineAsyncComponent(loadCompanyEditorModal)

const router = useRouter()
const route = useRoute()

const { isPlatformAdmin } = useAuthSession()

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
} = useCompanyManagement({ esPlataforma: computed(() => Boolean(isPlatformAdmin.value)) })

// `?buscar=` lo manda la barra de busqueda global (11-12-2026).
watch(
  () => route.query.buscar,
  (q) => {
    if (q) searchTerm.value = String(q)
  },
  { immediate: true },
)

// Crear una empresa es de la cuenta de plataforma (`crear_empresa` lo
// exige asi); editar el contacto, de quien tiene `companies-manage:edit` en
// ESA empresa.
const permitidas = useAccionesPermitidas(computed(() => selectedCompany.value?.id || ""))
const puedeEditarContacto = computed(() => Boolean(permitidas.value.empresaContactoEditar))

const showConfigPanel = ref(false)

// SUSPENDER O REACTIVAR (0068): solo la cuenta de plataforma, y con
// confirmacion que dice lo que pasa. Una empresa inactiva no se suspende.
const motivoSinEstado = computed(() => {
  if (!isPlatformAdmin.value) return "Solo la cuenta de plataforma suspende o reactiva una empresa."
  if (selectedCompany.value?.status === "inactive")
    return "La empresa está inactiva: suspender se aplica a una empresa activa."
  return ""
})
/* ELIMINAR (17-12-2026): al abrir la ficha se pregunta a la API si se puede. */
const accionesDeEmpresas = useAccionesPermitidas(computed(() => ""))
const eliminacion = ref(null)
const confirmandoEliminacion = ref(null)
const nombreParaEliminar = ref("")
const errorDeEliminacion = ref("")
const eliminando = ref(false)
const limpio = (t) => String(t || "").split(/\s+/).filter(Boolean).join(" ").toLocaleLowerCase("es")
const nombreCoincide = computed(() =>
  Boolean(confirmandoEliminacion.value) && limpio(nombreParaEliminar.value) === limpio(confirmandoEliminacion.value.name))
watch([showConfigPanel, () => selectedCompany.value?.id], async ([abierto, id]) => {
  eliminacion.value = null
  if (!abierto || !id || !accionesDeEmpresas.value.empresaEliminar) return
  try {
    const r = await consultarEliminacion(id)
    if (selectedCompany.value?.id === id) eliminacion.value = r
  } catch (e) {
    eliminacion.value = { puede: false, motivo: `No se pudo saber si se puede eliminar: ${e?.message || e}` }
  }
})
const pedirEliminacion = () => {
  if (!eliminacion.value?.puede || !selectedCompany.value) return
  nombreParaEliminar.value = ""
  errorDeEliminacion.value = ""
  confirmandoEliminacion.value = selectedCompany.value
}
const confirmarEliminacion = async () => {
  if (!confirmandoEliminacion.value || eliminando.value || !nombreCoincide.value) return
  eliminando.value = true
  errorDeEliminacion.value = ""
  try {
    await eliminarEmpresa(confirmandoEliminacion.value.id, nombreParaEliminar.value)
    confirmandoEliminacion.value = null
    showConfigPanel.value = false
  } catch (e) {
    errorDeEliminacion.value = e?.message || "No se pudo eliminar."
  } finally {
    eliminando.value = false
  }
}
const confirmandoSuspension = ref(null)
const errorDeSuspension = ref("")
const suspendiendo = ref(false)
const pedirSuspension = () => {
  if (motivoSinEstado.value || !selectedCompany.value) return
  errorDeSuspension.value = ""
  confirmandoSuspension.value = { suspender: selectedCompany.value.status === "active", empresa: selectedCompany.value }
}
const confirmarSuspension = async () => {
  if (!confirmandoSuspension.value || suspendiendo.value) return
  suspendiendo.value = true
  errorDeSuspension.value = ""
  try {
    await setSuspendida(confirmandoSuspension.value.suspender)
    confirmandoSuspension.value = null
  } catch (e) {
    errorDeSuspension.value = e?.message || "No se pudo guardar."
  } finally {
    suspendiendo.value = false
  }
}
// Por debajo de 1.400 px los filtros se pliegan en un boton (la capa
// responsiva, regla para todas las pantallas copiadas).
const filtrosAbiertos = ref(false)

const openCompanyConfigPanel = (companyId) => {
  selectCompany(companyId)
  showConfigPanel.value = true
}

const enterCompanyWorkspace = (company) => {
  if (!company?.id) return

  // «Abrir empresa» es elegirla: se recuerda para el próximo ingreso.
  elegirEmpresa(company.id)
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
 *   la Ubicacion, despues los Usuarios, y «Acciones» queda fija a la
 *   derecha: su tabla pide 920 px.
 */
.empresas-pantalla .empresas-boton-filtros,
.empresas-pantalla .empresas-fondo {
  display: none;
}

.empresas-pantalla .empresas-catalogo {
  container: catalogo-empresas / inline-size;
}

@media (max-width: 1399.98px) {
  .empresas-pantalla .empresas-grilla {
    grid-template-columns: minmax(0, 1fr);
  }
  .empresas-pantalla .empresas-filtros:not(.abiertos) {
    display: none;
  }
  .empresas-pantalla .empresas-filtros.abiertos {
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
  .empresas-pantalla .empresas-fondo {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 2400;
    background: rgba(15, 23, 42, 0.35);
  }
  .empresas-pantalla .empresas-boton-filtros {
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
  .empresas-pantalla .empresas-catalogo table {
    min-width: 0;
  }
  .empresas-pantalla .empresas-catalogo th:nth-child(3),
  .empresas-pantalla .empresas-catalogo td:nth-child(3) {
    display: none;
  }
  .empresas-pantalla .empresas-catalogo th:last-child,
  .empresas-pantalla .empresas-catalogo td:last-child {
    position: sticky;
    right: 0;
    z-index: 1;
    background: #fff;
    box-shadow: -10px 0 12px -12px rgba(15, 23, 42, 0.35);
  }
}

@container catalogo-empresas (max-width: 759px) {
  .empresas-pantalla .empresas-catalogo th:nth-child(6),
  .empresas-pantalla .empresas-catalogo td:nth-child(6) {
    display: none;
  }
}
</style>

<template>
  <div class="contents">
    <header
      ref="headerRef"
      class="relative border-b border-white/10 bg-gradient-to-r from-[#182230] via-[#1f2937] to-[#182230] shadow-[0_8px_30px_rgba(0,0,0,0.18)]"
      :class="showAnyDropdown ? 'z-[var(--capa-encabezado)]' : 'z-30'"
    >
      <div
        class="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-transparent via-[#ff6600]/70 to-transparent"
      ></div>

      <div
        class="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-2.5 sm:gap-3 sm:px-4 acostado:grid-cols-[minmax(0,auto)_minmax(150px,1fr)_auto] acostado:py-1.5 compacta:grid-cols-[minmax(0,auto)_minmax(0,1fr)_auto] compacta:py-1.5 lg:grid-cols-[minmax(300px,400px)_minmax(220px,1fr)_auto] 2xl:grid-cols-[minmax(400px,500px)_minmax(320px,560px)_auto]"
      >
        <div class="flex min-w-0 items-center gap-2 overflow-hidden sm:gap-3">
          <button
            class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white transition-all duration-200 hover:bg-white/10 active:scale-95"
            aria-label="Abrir menú"
            type="button"
            @click="emit('toggle-sidebar')"
          >
            <svg viewBox="0 0 24 24" class="h-6 w-6" fill="none" aria-hidden="true">
              <path
                d="M4 7h16M4 12h16M4 17h16"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
              />
            </svg>
          </button>

          <div
            class="relative flex h-[48px] w-[112px] shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-sm min-[390px]:w-[136px] sm:h-[52px] sm:w-[150px] acostado:h-10 acostado:w-[116px] acostado:rounded-xl compacta:h-10 compacta:w-[116px] compacta:rounded-xl xl:h-[56px] xl:w-[168px]"
          >
            <div
              class="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/[0.05] to-transparent"
            ></div>

            <iframe
              src="/logo-sinergy.html"
              title="Logo Sinergy"
              class="pointer-events-none relative h-full w-full border-0 bg-transparent"
              scrolling="no"
            />
          </div>

          <!--
            DONDE ESTAS (rediseño, 10-11-2026): la empresa arriba y el
            modulo destacado. Ver `utils/layout/ubicacionActual.js`.
          -->
          <div
            class="hidden min-w-0 border-l-2 border-[#ff6600] pl-3 min-[520px]:block"
            aria-label="Ubicación actual"
            data-prueba="ubicacion-actual"
          >
            <p class="truncate text-[12px] font-semibold text-white/75 acostado:text-[11px] compacta:text-[11px]" :title="ubicacionEmpresa">
              {{ ubicacionEmpresa }}
            </p>
            <p
              class="mt-0.5 truncate text-[18px] font-bold leading-tight text-[#ff8a3d] acostado:mt-0 acostado:text-[15px] compacta:mt-0 compacta:text-[15px]"
              :title="ubicacionModulo"
            >
              {{ ubicacionModulo }}
            </p>
          </div>
        </div>

        <!-- En un telefono va en su propia fila, en una linea. -->
        <p
          class="col-span-2 row-start-2 min-w-0 truncate border-l-2 border-[#ff6600] pl-3 text-[13px] font-semibold text-white/75 min-[520px]:hidden"
          aria-label="Ubicación actual"
        >
          {{ ubicacionEmpresa }}
          <span v-if="ubicacionModulo" class="font-bold text-[#ff8a3d]"> · {{ ubicacionModulo }}</span>
        </p>

        <!--
          El buscador va envuelto para poder PLEGARSE (`plegado`, debajo
          de 1.024 px): ahi se abre con su icono, encima de la fila, y se
          cierra con Esc, la X o tocando afuera. Se abre desde la DERECHA
          y con 640 px como maximo: a todo el ancho, sus resultados caian
          debajo del menu lateral (z 2.000) y se veian cortados.
        -->
        <div
          v-if="!ocultarBuscadorGlobal"
          ref="buscadorRef"
          class="relative z-40 col-span-2 row-start-3 w-full min-w-0 min-[520px]:row-start-2 acostado:col-span-1 acostado:col-start-2 acostado:row-start-1 compacta:col-span-1 compacta:col-start-2 compacta:row-start-1 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:max-w-[460px] lg:justify-self-center xl:max-w-[520px] 2xl:max-w-[560px]"
          :class="
            buscadorAbierto
              ? 'plegado:absolute plegado:inset-y-0 plegado:right-0 plegado:left-auto plegado:w-[min(640px,100%)] plegado:z-50 plegado:flex plegado:max-w-none plegado:items-center plegado:gap-2 plegado:bg-[#1f2937] plegado:px-3'
              : 'plegado:hidden'
          "
          data-prueba="buscador-cabecera"
        >
        <HeaderGlobalSearch
          :enabled="Boolean(currentUser)"
          :is-open="showGlobalSearchDropdown"
          :active-company-id="activeCompanyId"
          :audit-records="auditRecords"
          :can-access-function="canAccessFunction"
          :can-access-module="canAccessModule"
          :companies="headerCompanies"
          :get-accessible-company-entry-path="getAccessibleCompanyEntryPath"
          :report-types="reportTypes"
          :users="searchableUsers"
          :visible-assets="visibleAssets"
          :workspaces="workspaces"
          class="w-full min-w-0 plegado:flex-1"
          @open="openGlobalSearchDropdown"
          @close="closeGlobalSearchDropdown"
          @before-open="raiseHeaderLayer"
          @before-close="raiseHeaderLayer"
          @after-close="releaseHeaderLayer"
        />
          <button
            v-if="buscadorAbierto"
            type="button"
            class="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#1f2937] text-white hover:bg-white/10 plegado:inline-flex"
            aria-label="Cerrar buscador"
            @click="cerrarBuscador"
          >
            <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
            </svg>
          </button>
        </div>

        <div
          class="col-start-2 row-start-1 flex min-w-0 shrink-0 items-center justify-end gap-1.5 justify-self-end sm:gap-2 acostado:col-start-3 compacta:col-start-3 lg:col-start-3"
        >
          <button
            v-if="currentUser && !ocultarBuscadorGlobal"
            type="button"
            class="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white transition-all duration-200 hover:border-white/20 hover:bg-white/[0.08] plegado:inline-flex"
            aria-label="Buscar"
            title="Buscar activo, empresa, usuario o informe"
            :aria-expanded="buscadorAbierto"
            @click.stop="abrirBuscador"
          >
            <svg viewBox="0 0 24 24" class="h-[18px] w-[18px]" fill="none" aria-hidden="true">
              <path
                d="m20 20-4.35-4.35M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
              />
            </svg>
          </button>
          <WorkspaceSelector
            class="hidden shrink-0 xl:block acostado:block compacta:block"
            :enabled="showWorkspacesControl"
            :is-open="showWorkspaceDropdown"
            :workspaces="workspaces"
            :active-workspace-id="activeWorkspaceId"
            :current-user-id="currentUserId"
            :has-unsaved-changes="hasUnsavedWorkspaceChanges"
            :view-state-published="Boolean(activeWorkspaceViewState)"
            :users="workspaceUsers"
            @open="openWorkspaceDropdown"
            @close="closeWorkspaceDropdown"
            @before-open="raiseHeaderLayer"
            @before-close="raiseHeaderLayer"
            @after-close="releaseHeaderLayer"
            @select-workspace="handleSelectWorkspace"
            @create-workspace="handleCreateWorkspace"
            @rename-workspace="handleRenameWorkspace"
            @delete-workspace="handleDeleteWorkspace"
            @save-current-view="handleSaveCurrentWorkspace"
          />

          <HeaderFleetAssetFilterMenu
            class="hidden shrink-0 xl:block acostado:block compacta:block"
            :enabled="showPersonalViewsControl"
            :is-open="showPersonalViewsDropdown"
            :available-assets="headerVisibleAssets"
            :can-manage-groups="canManageVehicleAssetGroups"
            :city-groups="cityAssetGroups"
            :selected-city-group-id="selectedCityAssetGroupId"
            :selected-vehicle-group-id="selectedVehicleAssetGroupId"
            :vehicle-groups="vehicleAssetGroups"
            :visible-assets-count="headerVisibleAssets.length"
            @open="openPersonalViewsDropdown"
            @close="closePersonalViewsDropdown"
            @before-open="raiseHeaderLayer"
            @before-close="raiseHeaderLayer"
            @after-close="releaseHeaderLayer"
            @create-vehicle-group="handleCreateVehicleAssetGroup"
            @delete-vehicle-group="handleDeleteVehicleAssetGroup"
            @select-city-group="selectCityAssetGroup"
            @select-vehicle-group="selectVehicleAssetGroup"
            @update-vehicle-group="handleUpdateVehicleAssetGroup"
          />

          <!--
            LA CAMPANA. Lleva al mismo lugar que el menu; no abre un
            panel propio.

            Un desplegable con las ultimas alertas seria una tercera
            copia de la lista --la bandeja, el menu y esto-- y las tres
            se separarian solas. Lo que la campana aporta y el menu no es
            que el numero se ve desde CUALQUIER pantalla, que es lo que
            se pidio.

            Es la UNICA que carga el resumen: el contador del menu lee el
            mismo estado de modulo.
          -->
          <RouterLink
            v-if="rutaDeAlertas"
            :to="rutaDeAlertas"
            data-prueba="campana-alertas"
            class="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-white acostado:h-10 acostado:w-10 compacta:h-10 compacta:w-10 transition-all duration-200 hover:border-white/20 hover:bg-white/[0.08]"
            :aria-label="
              alertasPendientes
                ? `Alertas: ${alertasPendientes} sin atender`
                : 'Alertas: ninguna sin atender'
            "
            :title="tituloDeLaCampana"
          >
            <svg
              width="19"
              height="19"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>

            <!--
              El punto rojo NO reemplaza al numero: dice CUANTAS, porque
              «hay alertas» y «hay once alertas» se atienden distinto.
              Arriba de 99 se recorta, que es cuando el numero exacto ya
              no cambia ninguna decision.
            -->
            <span
              v-if="alertasPendientes"
              data-prueba="campana-contador"
              class="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[9px] font-black leading-none text-white shadow-sm"
              :class="alertasCriticas ? 'bg-[#dc2626]' : 'bg-[#ff6600]'"
            >
              {{ alertasPendientes > 99 ? "99+" : alertasPendientes }}
            </span>

            <!--
              EL PUNTO AMBAR: hay alertas que se supieron TARDE. Es una
              marca y no un segundo número: en un botón de 48 px dos
              contadores no se leen, y lo que cambia la decisión es que
              exista, no cuántas. El cuántas está en el title y en la
              tira de la bandeja.
            -->
            <span
              v-if="alertasTarde"
              data-prueba="campana-atraso"
              class="absolute -bottom-0.5 -right-0.5 h-[9px] w-[9px] rounded-full
                     border border-[#102372] bg-[#f59e0b] shadow-sm"
            />
          </RouterLink>

          <div v-if="currentUser" class="relative z-40 shrink-0">
            <button
              class="group flex h-12 items-center gap-2 rounded-xl acostado:h-10 compacta:h-10 border border-white/10 bg-white/[0.04] px-2 text-white backdrop-blur-sm transition-all duration-200 hover:border-white/20 hover:bg-white/[0.08] sm:px-2.5"
              aria-label="Abrir menú de usuario"
              type="button"
              @click="toggleDropdown"
            >
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full compacta:h-8 compacta:w-8 bg-gradient-to-br from-[#ff6600] to-[#ff8c42] text-sm font-bold text-white shadow-[0_0_20px_rgba(255,102,0,0.20)]"
              >
                {{ userInitial }}
              </div>

              <div class="hidden flex-col items-start leading-tight min-[1880px]:flex">
                <strong class="max-w-[150px] truncate text-sm font-semibold text-white">
                  {{ userName }}
                </strong>

                <div class="flex items-center gap-2">
                  <span
                    class="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(74,222,128,0.9)]"
                  ></span>
                  <span class="text-xs text-gray-300">
                    {{ userRole }}
                  </span>
                </div>
              </div>

              <span
                class="text-[10px] text-gray-300 transition-transform duration-200"
                :class="{ 'rotate-180': showDropdown }"
              >
                ▼
              </span>
            </button>

            <transition
              enter-active-class="transition duration-180 ease-out"
              enter-from-class="opacity-0 translate-y-1 scale-[0.98]"
              enter-to-class="opacity-100 translate-y-0 scale-100"
              leave-active-class="transition duration-140 ease-in"
              leave-from-class="opacity-100 translate-y-0 scale-100"
              leave-to-class="opacity-0 translate-y-1 scale-[0.98]"
              @before-enter="raiseHeaderLayer"
              @before-leave="raiseHeaderLayer"
              @after-leave="releaseHeaderLayer"
            >
              <div
                v-show="showDropdown"
                class="absolute right-0 z-50 mt-3 w-64 overflow-hidden rounded-2xl border border-white/10 bg-[#1b2532]/95 text-white shadow-[0_20px_50px_rgba(0,0,0,0.35)] backdrop-blur-xl"
              >
                <div class="border-b border-white/10 bg-white/[0.03] px-4 py-3">
                  <p class="truncate text-sm font-semibold text-white">
                    {{ userName }}
                  </p>
                  <p class="mt-0.5 text-xs text-gray-400">
                    {{ userRole }}
                  </p>
                </div>

                <div class="p-2">
                  <button
                    class="group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-white transition-all duration-200 hover:bg-white/10"
                    type="button"
                    data-prueba="abrir-mis-avisos"
                    @click="abrirMisAvisos"
                  >
                    <div
                      class="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 transition-colors duration-200 group-hover:bg-white/15"
                    >
                      <SvgIcon name="mail" class="h-4 w-4" />
                    </div>

                    <div class="flex flex-col items-start leading-tight">
                      <span class="font-medium">Mis avisos por correo</span>
                      <span class="text-[11px] text-gray-300 group-hover:text-white/90">
                        Qué te llega y darte de baja
                      </span>
                    </div>
                  </button>

                  <button
                    class="group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-white transition-all duration-200 hover:bg-[#ff6600] hover:shadow-[0_8px_24px_rgba(255,102,0,0.28)]"
                    type="button"
                    @click="logout"
                  >
                    <div
                      class="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 transition-colors duration-200 group-hover:bg-white/15"
                    >
                      <SvgIcon name="logout" class="h-4 w-4" />
                    </div>

                    <div class="flex flex-col items-start leading-tight">
                      <span class="font-medium">Cerrar sesión</span>
                      <span class="text-[11px] text-gray-300 group-hover:text-white/90">
                        Salir del panel actual
                      </span>
                    </div>
                  </button>
                </div>
              </div>
            </transition>
          </div>

          <div
            v-else
            class="shrink-0 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-gray-300 backdrop-blur-sm"
          >
            Invitado
          </div>
        </div>

        <div
          v-if="currentUser && showSecondaryHeaderControls"
          class="col-span-2 row-start-4 min-[520px]:row-start-3 flex min-w-0 flex-wrap items-center justify-end gap-2 pt-0.5 xl:hidden acostado:hidden compacta:hidden"
        >
          <WorkspaceSelector
            class="shrink-0"
            :enabled="showWorkspacesControl"
            :is-open="showWorkspaceDropdown"
            :workspaces="workspaces"
            :active-workspace-id="activeWorkspaceId"
            :current-user-id="currentUserId"
            :has-unsaved-changes="hasUnsavedWorkspaceChanges"
            :view-state-published="Boolean(activeWorkspaceViewState)"
            :users="workspaceUsers"
            @open="openWorkspaceDropdown"
            @close="closeWorkspaceDropdown"
            @before-open="raiseHeaderLayer"
            @before-close="raiseHeaderLayer"
            @after-close="releaseHeaderLayer"
            @select-workspace="handleSelectWorkspace"
            @create-workspace="handleCreateWorkspace"
            @rename-workspace="handleRenameWorkspace"
            @delete-workspace="handleDeleteWorkspace"
            @save-current-view="handleSaveCurrentWorkspace"
          />

          <HeaderFleetAssetFilterMenu
            class="shrink-0"
            :enabled="showPersonalViewsControl"
            :is-open="showPersonalViewsDropdown"
            :available-assets="headerVisibleAssets"
            :can-manage-groups="canManageVehicleAssetGroups"
            :city-groups="cityAssetGroups"
            :selected-city-group-id="selectedCityAssetGroupId"
            :selected-vehicle-group-id="selectedVehicleAssetGroupId"
            :vehicle-groups="vehicleAssetGroups"
            :visible-assets-count="headerVisibleAssets.length"
            @open="openPersonalViewsDropdown"
            @close="closePersonalViewsDropdown"
            @before-open="raiseHeaderLayer"
            @before-close="raiseHeaderLayer"
            @after-close="releaseHeaderLayer"
            @create-vehicle-group="handleCreateVehicleAssetGroup"
            @delete-vehicle-group="handleDeleteVehicleAssetGroup"
            @select-city-group="selectCityAssetGroup"
            @select-vehicle-group="selectVehicleAssetGroup"
            @update-vehicle-group="handleUpdateVehicleAssetGroup"
          />
        </div>
      </div>
    </header>

    <MisAvisosCorreoModal v-model="misAvisosAbierto" />
    <ConfirmDialog
      v-model="mostrarAvisoDeCambios"
      variant="warning"
      title="Hay cambios sin guardar"
      :message="mensajeDeCambiosSinGuardar"
      detail="Si cambiás de espacio sin guardar, la vista actual vuelve a como estaba guardada."
      confirm-label="Guardar y cambiar"
      secondary-label="Cambiar sin guardar"
      cancel-label="Quedarme acá"
      @confirm="confirmarCambioGuardando"
      @secondary="confirmarCambioDescartando"
      @cancel="cancelarCambioDeEspacio"
    />
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { avisar } from "../../composables/ui/avisoFlotante.js"
import { useRoute, useRouter } from "vue-router"
import { RouterLink } from "vue-router"

import { cargarResumenDeAlertas, useAlertas } from "../../composables/alertas/useAlertas.js"
import { useAccessControl } from "../../composables/auth/useAccessControl.js"
import { useAuthSession } from "../../composables/auth/useAuthSession.js"
import { useAssetCityFilter } from "../../composables/activos/fleet/useAssetCityFilter.js"
import { useAssetVehicleGroupFilter } from "../../composables/activos/fleet/useAssetVehicleGroupFilter.js"
import { useAssetVehicleGroupManagement } from "../../composables/activos/fleet/useAssetVehicleGroupManagement.js"
import { useAppHeaderAccessScope } from "../../composables/layout/useAppHeaderAccessScope.js"
import { useWorkspaceViewState } from "../../composables/workspaces/useWorkspaceViewState.js"
import { isWorkspaceOwner } from "../../utils/workspaces/workspaceOwnershipUtils.js"
import { useWorkspaces } from "../../composables/workspaces/useWorkspaces.js"
import { useAuditService } from "../../services/audit/useAuditService.js"
import { useCompaniesService } from "../../services/companies/useCompaniesService.js"
import { useReportsService } from "../../services/reports/useReportsService.js"
import { useUsersService } from "../../services/users/useUsersService.js"
import { createCityAssetGroups } from "../../utils/activos/assetCityUtils.js"
import {
  createVehicleAssetGroupId,
  createVehicleAssetGroups,
} from "../../utils/activos/assetVehicleGroupUtils.js"
import { getCompanyWorkspacePath } from "../../utils/companies/companyUtils.js"
import { normalizeId } from "../../utils/idUtils.js"
import HeaderFleetAssetFilterMenu from "./HeaderFleetAssetFilterMenu.vue"
import HeaderGlobalSearch from "./HeaderGlobalSearch.vue"
import WorkspaceSelector from "./WorkspaceSelector.vue"
import ConfirmDialog from "../ui/ConfirmDialog.vue"
import MisAvisosCorreoModal from "../correo/MisAvisosCorreoModal.vue"
import SvgIcon from "../icons/SvgIcon.vue"
import { rotuloDeContexto, tituloDelModulo } from "../../utils/layout/ubicacionActual.js"
import { empresaElegidaDe, mismaPantallaEnOtraEmpresa } from "../../composables/empresa/empresaElegida.js"

const emit = defineEmits(["toggle-sidebar"])

const router = useRouter()
const route = useRoute()
const { currentUser, currentRole, logout: logoutSession } = useAuthSession()

/*
 * «MIS AVISOS POR CORREO». Se abre desde el menú y también desde el pie
 * de cada correo, que trae `?avisos=correo`: el encabezado está en todas
 * las páginas con sesión, así que el enlace sirve caiga donde caiga.
 * Después se saca el parámetro, para que recargar no la vuelva a abrir.
 */
const misAvisosAbierto = ref(false)
const abrirMisAvisos = () => {
  showDropdown.value = false
  misAvisosAbierto.value = true
}
watch(
  () => route.query.avisos,
  (valor) => {
    if (valor !== "correo") return
    misAvisosAbierto.value = true
    const query = { ...route.query }
    delete query.avisos
    router.replace({ path: route.path, query })
  },
  { immediate: true },
)
const { accessibleCompanies, visibleAssets, isPlatformAdmin, canAccessModule, canAccessFunction } =
  useAccessControl()
const { auditRecords } = useAuditService()
const { companyRecords } = useCompaniesService()
const { reportTypes } = useReportsService()
const { users, accesses, applications } = useUsersService()
const { currentWorkspaceViewState, requestWorkspaceViewRestore } = useWorkspaceViewState()

const showDropdown = ref(false)
const showGlobalSearchDropdown = ref(false)
const showPersonalViewsDropdown = ref(false)
const showWorkspaceDropdown = ref(false)
const headerLayerRaised = ref(false)
const headerRef = ref(null)
const buscadorRef = ref(null)
// EMPRESAS Y AUDITORIA TIENEN SU PROPIO BUSCADOR (28-12-2026, pendiente
// 7fd4f5c7): ahi la busqueda global no se muestra, para no tener dos.
const PANTALLAS_CON_BUSCADOR_PROPIO = ["CompanyManagement", "AppCompanyManagement", "Audit", "AppAudit"]
const ocultarBuscadorGlobal = computed(() => PANTALLAS_CON_BUSCADOR_PROPIO.includes(String(route.name || "")))
const buscadorAbierto = ref(false)

// El buscador plegado (`plegado`, debajo de 1.024 px): al abrirlo el foco
// va al campo, que es para lo que se aprieta el icono.
const abrirBuscador = async () => {
  closeUserDropdown()
  closePersonalViewsDropdown()
  closeWorkspaceDropdown()
  buscadorAbierto.value = true
  await nextTick()
  buscadorRef.value?.querySelector('input[type="search"]')?.focus()
}
const cerrarBuscador = () => {
  buscadorAbierto.value = false
  closeGlobalSearchDropdown()
}

let lastAutoRestoredWorkspaceKey = ""

onMounted(() => {
  document.addEventListener("click", handleClickOutside)
  document.addEventListener("keydown", handleKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener("click", handleClickOutside)
  document.removeEventListener("keydown", handleKeydown)
})

const userName = computed(() => {
  return currentUser.value?.name || currentUser.value?.username || "Invitado"
})

const userInitial = computed(() => {
  return userName.value.charAt(0).toUpperCase()
})

const userRole = computed(() => {
  return currentRole.value?.name || "Sin rol asignado"
})

const showAnyDropdown = computed(() => {
  return (
    showDropdown.value ||
    showGlobalSearchDropdown.value ||
    showPersonalViewsDropdown.value ||
    showWorkspaceDropdown.value ||
    headerLayerRaised.value
  )
})

const activeCompanyId = computed(() => {
  return String(route.params.empresaId || "")
})

// Las vistas guardadas son POR EMPRESA (29-12-2026): la de la direccion o, en
// una pantalla sin empresa, la ultima elegida.
const empresaDeLasVistas = computed(() => empresaElegidaDe(route))

const currentUserId = computed(() => {
  return currentUser.value?.id || ""
})

/* ── La campana de alertas ──────────────────────────────────────────
 *
 * ES LA UNICA QUE CARGA EL RESUMEN. El contador del menu lee el mismo
 * estado de modulo: dos cargas darian dos numeros distintos en la misma
 * pantalla.
 *
 * Se recarga al cambiar de empresa y NO en un intervalo. Un poll desde
 * el encabezado seria una peticion por minuto en todas las pantallas
 * para un numero que casi nunca cambia; el que esta mirando la bandeja
 * la recarga al atender. Si algun dia hace falta en vivo, el camino es
 * el WebSocket que ya existe, no un temporizador aca.
 */
const { resumen: resumenDeAlertas } = useAlertas()

const alertasPendientes = computed(() => {
  const r = resumenDeAlertas.value || {}
  return (Number(r.sinAtender) || 0) + (Number(r.enCurso) || 0)
})

const alertasCriticas = computed(() => Number(resumenDeAlertas.value?.criticas) || 0)

const alertasTarde = computed(() => Number(resumenDeAlertas.value?.tarde) || 0)

const rutaDeAlertas = computed(() => {
  const empresa = activeCompanyId.value || headerCompanies.value?.[0]?.id || ""
  return empresa ? `/app/${empresa}/alertas` : ""
})

const tituloDeLaCampana = computed(() => {
  if (!alertasPendientes.value) return "Alertas: ninguna sin atender"

  const criticas = alertasCriticas.value ? `, ${alertasCriticas.value} crítica(s)` : ""

  // LAS QUE LLEGARON TARDE, EN LA CAMPANA. Una alerta que se supo cinco
  // horas después no se atiende igual que una de hace un minuto, y hasta
  // acá eso sólo se veía abriendo la bandeja. El corte lo pone el
  // servidor (`reglas_evento.ATRASO_QUE_SE_MENCIONA_S`), así que no hay
  // dos umbrales.
  const tarde = alertasTarde.value
    ? `, ${alertasTarde.value} detectada(s) con atraso`
    : ""

  return `${alertasPendientes.value} alerta(s) sin atender${criticas}${tarde}`
})

/*
 * EL RESUMEN DE LA CAMPANA, AL MONTAR Y AL CAMBIAR DE EMPRESA.
 *
 * LA GUARDA MIRA LA EMPRESA Y NO `rutaDeAlertas`, y la diferencia no es
 * de estilo: ese computed lee `headerCompanies`, que se declara TREINTA
 * LINEAS MAS ABAJO. Con `immediate: true` el watch corre durante el
 * setup, antes de esa declaracion, asi que tiraba
 * «can't access lexical declaration before initialization» y
 * **el resumen no se cargaba al montar**: la campana aparecia sin
 * contador hasta que cambiara la empresa.
 *
 * No lo vio el arnes de las dos pantallas porque navega a la bandeja, y
 * ahi el parametro de la ruta cambia y el watch vuelve a correr -- ya
 * fuera del setup, donde todo existe. Lo encontro `itinerario_alertas.mjs`
 * el 22-10-2026, mirando los errores de consola de una pantalla que no
 * tiene nada que ver.
 *
 * Y la guarda por la empresa es ademas la correcta: cargar el resumen no
 * depende de que se pueda armar el enlace de la bandeja.
 */
watch(
  activeCompanyId,
  (empresa) => {
    if (empresa) cargarResumenDeAlertas()
  },
  { immediate: true },
)

const isActivosContext = computed(() => {
  return route.name === "Activos" || route.name === "AppActivos"
})

const { headerCompanies, headerVisibleAssets, searchableUsers, workspaceUsers } =
  useAppHeaderAccessScope({
    activeCompanyId,
    accessibleCompanies,
    companyRecords,
    visibleAssets,
    users,
    accesses,
    applications,
    canAccessFunction,
    isPlatformAdmin,
  })

const showPersonalViewsControl = computed(() => {
  return Boolean(
    currentUser.value &&
    isActivosContext.value &&
    activeCompanyId.value &&
    canAccessFunction("assets-view", activeCompanyId.value, "view"),
  )
})

const showWorkspacesControl = computed(() => {
  return Boolean(currentUser.value)
})

const showSecondaryHeaderControls = computed(() => {
  return showWorkspacesControl.value || showPersonalViewsControl.value
})

const cityAssetGroups = computed(() => {
  return createCityAssetGroups(headerVisibleAssets.value)
})

const { selectedCityAssetGroupId, selectCityAssetGroup } = useAssetCityFilter({
  userId: currentUserId,
  companyId: activeCompanyId,
  availableActivos: headerVisibleAssets,
  cityGroups: cityAssetGroups,
})

const findCompanyById = (companies = [], companyId) => {
  const normalizedCompanyId = normalizeId(companyId)

  if (!normalizedCompanyId) return null

  return (
    companies.find((company) => {
      return normalizeId(company?.id) === normalizedCompanyId
    }) || null
  )
}

const activeHeaderCompany = computed(() => {
  if (!activeCompanyId.value) return null

  return (
    findCompanyById(companyRecords.value, activeCompanyId.value) ||
    findCompanyById(accessibleCompanies.value, activeCompanyId.value)
  )
})

const {
  managedVehicleGroups,
  createVehicleAssetGroup,
  updateVehicleAssetGroup,
  deleteVehicleAssetGroup,
} = useAssetVehicleGroupManagement({
  contextId: activeCompanyId,
  availableActivos: headerVisibleAssets,
})

const vehicleAssetGroups = computed(() => {
  return createVehicleAssetGroups({
    assets: headerVisibleAssets.value,
    groups: managedVehicleGroups.value,
  })
})

const { selectedVehicleAssetGroupId, selectVehicleAssetGroup } = useAssetVehicleGroupFilter({
  userId: currentUserId,
  contextId: activeCompanyId,
  availableActivos: headerVisibleAssets,
  vehicleGroups: vehicleAssetGroups,
})

const canManageVehicleAssetGroups = computed(() => {
  return Boolean(
    showPersonalViewsControl.value &&
    canAccessFunction("assets-manage", activeCompanyId.value, "edit"),
  )
})

const handleCreateVehicleAssetGroup = (payload) => {
  if (!canManageVehicleAssetGroups.value) return

  const createdGroup = createVehicleAssetGroup(payload)

  if (createdGroup?.id) {
    selectVehicleAssetGroup(createVehicleAssetGroupId(createdGroup.id))
  }
}

const handleUpdateVehicleAssetGroup = ({ id, changes } = {}) => {
  if (!canManageVehicleAssetGroups.value) return

  updateVehicleAssetGroup(id, changes)
}

const handleDeleteVehicleAssetGroup = (groupId) => {
  if (!canManageVehicleAssetGroups.value) return

  const deleted = deleteVehicleAssetGroup(groupId)

  if (deleted && normalizeId(selectedVehicleAssetGroupId.value) === normalizeId(groupId)) {
    selectVehicleAssetGroup(null)
  }
}

/*
 * Lo que la cabecera MUESTRA. `activeContextName` sigue siendo el nombre
 * por defecto de un espacio de trabajo guardado, y por eso no se toca.
 */
const ubicacionEmpresa = computed(() => {
  return rotuloDeContexto(activeCompanyId.value ? activeHeaderCompany.value?.name : "")
})

const ubicacionModulo = computed(() => tituloDelModulo(route.name))

const activeContextName = computed(() => {
  if (activeCompanyId.value) {
    return activeHeaderCompany.value?.name || activeCompanyId.value
  }

  if (route.name === "CompanyManagement" || route.name === "AppCompanyManagement") {
    return "Gestión de empresas"
  }
  if (route.name === "UserManagement" || route.name === "AppUserManagement") {
    return "Gestión de usuarios"
  }

  // Reportes de plataforma es una vista de TODAS las empresas, no una
  // sin empresa: el menu lateral manda ahi a proposito cuando el usuario
  // es administrador. Sin este caso el encabezado decia "Selecciona una
  // empresa", que invita a elegir algo que esta vista no pide.
  if (route.name === "Reports") {
    return "Reportes"
  }

  if (route.name === "Audit" || route.name === "AppAudit") {
    return "Auditoria"
  }

  if (route.name === "Maintenance" || route.name === "AppMaintenance") {
    return "Mantenciones"
  }

  return "Selecciona una empresa"
})

const activeWorkspaceViewState = computed(() => {
  const viewState = currentWorkspaceViewState.value

  if (!viewState || viewState.routePath !== route.fullPath) return null

  return viewState
})

const currentWorkspaceRoutePath = computed(() => {
  return route.fullPath || route.path || "/activos"
})

const currentWorkspaceRouteName = computed(() => {
  return activeWorkspaceViewState.value?.routeName || activeContextName.value || "Vista actual"
})

const currentWorkspaceViewSettings = computed(() => {
  return {
    selectedCityAssetGroupId: selectedCityAssetGroupId.value || null,
    selectedVehicleAssetGroupId: selectedVehicleAssetGroupId.value || null,
    ...(activeWorkspaceViewState.value?.settings || {}),
  }
})

const sortComparableValue = (value) => {
  if (Array.isArray(value)) {
    return value.map(sortComparableValue)
  }

  if (value && typeof value === "object") {
    return Object.keys(value)
      .sort()
      .reduce((sortedValue, key) => {
        return {
          ...sortedValue,
          [key]: sortComparableValue(value[key]),
        }
      }, {})
  }

  return value ?? null
}

const stringifyComparableValue = (value) => {
  return JSON.stringify(sortComparableValue(value))
}

const {
  workspaces,
  activeWorkspaceId,
  activeWorkspace,
  resolveWorkspace,
  selectWorkspace,
  createWorkspace,
  renameWorkspace,
  shareWorkspace,
  saveCurrentWorkspaceView,
  deleteWorkspace,
} = useWorkspaces({
  userId: currentUserId,
  currentRoutePath: currentWorkspaceRoutePath,
  currentRouteName: currentWorkspaceRouteName,
  currentCompanyId: empresaDeLasVistas,
  currentAssetGroupId: selectedCityAssetGroupId,
  currentViewSettings: currentWorkspaceViewSettings,
})

// CAMBIAR DE EMPRESA DESDE EL BUSCADOR CONSERVA EL MODULO (01-12-2026): si la
// pantalla actual es de empresa y la otra empresa la puede abrir, se va a la
// misma pantalla de la otra; si no, a su entrada de siempre.
const FUNCION_DEL_MODULO = {
  activos: ["module", "assets"], offline: ["module", "assets"], alertas: ["function", "assets-view"],
  informes: ["function", "reports-view"], mantenciones: ["function", "maintenance-view"],
  conductores: ["function", "drivers-view"], auditoria: ["function", "audit-view"],
  usuarios: ["function", "users-view"], configuracion: ["module", "assets"],
}
const mismaPantallaSiPuede = (company) => {
  const destino = mismaPantallaEnOtraEmpresa(route.path, company.id)
  const modulo = (destino.match(/^\/app\/[^/]+\/([^/]+)/) || [])[1]
  const regla = FUNCION_DEL_MODULO[modulo]
  if (!destino || !regla) return ""
  const puede = regla[0] === "module" ? canAccessModule(regla[1], company.id) : canAccessFunction(regla[1], company.id, "view")
  return puede ? destino : ""
}
const getAccessibleCompanyEntryPath = (company) => {
  const misma = mismaPantallaSiPuede(company)
  if (misma) return misma
  if (canAccessModule("assets", company.id)) return getCompanyWorkspacePath(company)
  if (canAccessFunction("reports-view", company.id, "view")) {
    return `/app/${company.id}/informes`
  }
  if (canAccessFunction("maintenance-view", company.id, "view")) {
    return `/app/${company.id}/mantenciones`
  }
  if (canAccessFunction("audit-view", company.id, "view")) return `/app/${company.id}/auditoria`
  if (canAccessFunction("users-view", company.id, "view")) return `/app/${company.id}/usuarios`

  return getCompanyWorkspacePath(company)
}

const toggleDropdown = () => {
  raiseHeaderLayer()
  showGlobalSearchDropdown.value = false
  showPersonalViewsDropdown.value = false
  showWorkspaceDropdown.value = false
  showDropdown.value = !showDropdown.value
}

function openGlobalSearchDropdown() {
  raiseHeaderLayer()
  showDropdown.value = false
  showPersonalViewsDropdown.value = false
  showWorkspaceDropdown.value = false
  showGlobalSearchDropdown.value = true
}

const closeGlobalSearchDropdown = () => {
  showGlobalSearchDropdown.value = false
}

const closeUserDropdown = () => {
  showDropdown.value = false
}

const openWorkspaceDropdown = () => {
  raiseHeaderLayer()
  showDropdown.value = false
  showGlobalSearchDropdown.value = false
  showPersonalViewsDropdown.value = false
  showWorkspaceDropdown.value = true
}

const closeWorkspaceDropdown = () => {
  showWorkspaceDropdown.value = false
}

const openPersonalViewsDropdown = () => {
  raiseHeaderLayer()
  showDropdown.value = false
  showGlobalSearchDropdown.value = false
  showWorkspaceDropdown.value = false
  showPersonalViewsDropdown.value = true
}

const closePersonalViewsDropdown = () => {
  showPersonalViewsDropdown.value = false
}

// Elegir un resultado navega: el buscador plegado no queda abierto encima
// de la pantalla nueva.
watch(
  () => route.fullPath,
  () => {
    buscadorAbierto.value = false
  },
)

const closeAllDropdowns = () => {
  buscadorAbierto.value = false
  closeGlobalSearchDropdown()
  closeUserDropdown()
  closePersonalViewsDropdown()
  closeWorkspaceDropdown()
}

watch(showPersonalViewsControl, (enabled) => {
  if (!enabled) {
    closePersonalViewsDropdown()
  }
})

const raiseHeaderLayer = () => {
  headerLayerRaised.value = true
}

const releaseHeaderLayer = () => {
  if (
    showDropdown.value ||
    showGlobalSearchDropdown.value ||
    showPersonalViewsDropdown.value ||
    showWorkspaceDropdown.value
  ) {
    return
  }

  headerLayerRaised.value = false
}

const applyWorkspaceAssetGroup = (workspace) => {
  if (!isActivosContext.value) return

  const workspaceCompanyId = normalizeId(workspace?.companyId)
  const currentCompanyId = normalizeId(activeCompanyId.value)

  if (workspaceCompanyId && workspaceCompanyId !== currentCompanyId) return

  selectCityAssetGroup(
    workspace?.viewSettings?.selectedCityAssetGroupId || workspace?.assetGroupId || null,
  )
  selectVehicleAssetGroup(workspace?.viewSettings?.selectedVehicleAssetGroupId || null)
}

/**
 * Sin dueno o sin sesion no hay nada que persistir. Comparar los ids
 * pelados no alcanzaba: normalizeId devuelve "" para los dos lados
 * cuando no hay workspace activo Y no hay usuario, y ese "" === ""
 * daba true. Con eso el guard dejaba pasar un workspace null a la
 * comparacion de abajo, que reventaba la cabecera entera justo al
 * restaurar la sesion o al cerrarla.
 */
const canPersistWorkspace = (workspace) => {
  return isWorkspaceOwner(workspace, currentUserId.value)
}

const buildWorkspaceComparisonSnapshot = (workspace) => {
  // Con parametro por defecto no alcanza: solo cubre undefined, y aca
  // lo que llega es el null de activeWorkspace.
  return {
    routePath: workspace?.routePath || "",
    routeName: workspace?.routeName || "",
    companyId: normalizeId(workspace?.companyId),
    assetGroupId: normalizeId(workspace?.assetGroupId),
    viewSettings: workspace?.viewSettings || {},
  }
}

const currentWorkspaceComparisonSnapshot = computed(() => {
  return {
    routePath: currentWorkspaceRoutePath.value,
    routeName: currentWorkspaceRouteName.value,
    companyId: normalizeId(activeCompanyId.value),
    assetGroupId: normalizeId(selectedCityAssetGroupId.value),
    viewSettings: currentWorkspaceViewSettings.value,
  }
})

const hasUnsavedWorkspaceChanges = computed(() => {
  if (!activeWorkspaceViewState.value) return false
  if (!canPersistWorkspace(activeWorkspace.value)) return false

  return (
    stringifyComparableValue(buildWorkspaceComparisonSnapshot(activeWorkspace.value)) !==
    stringifyComparableValue(currentWorkspaceComparisonSnapshot.value)
  )
})

const requestRestoreForWorkspace = (workspace) => {
  if (!workspace?.id) return

  requestWorkspaceViewRestore({
    workspaceId: workspace.id,
    routePath: workspace.routePath || route.fullPath,
    settings: workspace.viewSettings,
  })
}

/*
 * Cambiar de espacio pisa la vista actual.
 *
 * Hasta ahora lo hacia en silencio: quien acomodo columnas, filtros y
 * mapa durante media hora y despues tocaba otro espacio perdia todo sin
 * enterarse, y como el cambio no es una accion destructiva evidente,
 * tampoco sospechaba que habia perdido algo.
 *
 * El aviso ofrece las tres salidas reales -- guardar y cambiar, cambiar
 * igual, o quedarse -- porque descartar tambien es una decision valida y
 * sin ese boton el unico camino seria deshacer los cambios a mano.
 */
const mostrarAvisoDeCambios = ref(false)
const espacioPendiente = ref(null)

const mensajeDeCambiosSinGuardar = computed(() => {
  const destino = espacioPendiente.value?.name || "otro espacio"
  const actual = activeWorkspace.value?.name || "el espacio actual"

  return `Hiciste cambios en «${actual}» que no están guardados. Vas a cambiar a «${destino}».`
})

const aplicarEspacio = async (workspace) => {
  const espacio = selectWorkspace(workspace.id)

  if (!espacio) return

  closeAllDropdowns()

  const targetPath = espacio.routePath || "/activos"

  if (targetPath && targetPath !== route.fullPath) {
    try {
      await router.push(targetPath)
    } catch {
      return
    }
  }

  applyWorkspaceAssetGroup(espacio)
  requestRestoreForWorkspace(espacio)
}

const handleSelectWorkspace = async (workspaceId) => {
  const workspace = resolveWorkspace(workspaceId)

  if (!workspace) return

  // Volver a elegir el espacio que ya esta abierto no pisa nada.
  const esElMismo = normalizeId(workspace.id) === normalizeId(activeWorkspace.value?.id)

  if (!esElMismo && hasUnsavedWorkspaceChanges.value) {
    espacioPendiente.value = workspace
    mostrarAvisoDeCambios.value = true
    closeAllDropdowns()

    return
  }

  await aplicarEspacio(workspace)
}

const tomarEspacioPendiente = () => {
  const espacio = espacioPendiente.value

  espacioPendiente.value = null

  return espacio
}

const confirmarCambioGuardando = async () => {
  const espacio = tomarEspacioPendiente()

  if (!espacio) return

  /*
   * Se guarda ANTES de cambiar. Al reves, el snapshot que se guardaria
   * seria el del espacio nuevo con el nombre del viejo.
   */
  await saveCurrentWorkspaceView()
  await aplicarEspacio(espacio)
}

const confirmarCambioDescartando = async () => {
  const espacio = tomarEspacioPendiente()

  if (espacio) await aplicarEspacio(espacio)
}

const cancelarCambioDeEspacio = () => {
  espacioPendiente.value = null
}

const handleCreateWorkspace = ({ name, sharedWithUserIds = [] }) => {
  createWorkspace({
    name,
    sharedWithUserIds,
  })
}

const handleRenameWorkspace = ({ workspaceId, name, sharedWithUserIds = [] }) => {
  renameWorkspace(workspaceId, name)
  shareWorkspace(workspaceId, sharedWithUserIds)
}

const handleDeleteWorkspace = (workspaceId) => {
  deleteWorkspace(workspaceId)
}

// CONFIRMAR AL GUARDAR UNA VISTA (28-12-2026, pendiente 854e29a1): antes no
// decia nada, ni si salia bien ni si fallaba.
const handleSaveCurrentWorkspace = async () => {
  const guardada = await saveCurrentWorkspaceView()
  if (guardada) avisar(`Vista «${guardada.name || "sin nombre"}» guardada.`, { tipo: "exito", ms: 4000, prueba: "aviso-vista-guardada" })
  else avisar("No se pudo guardar la vista. Intenta de nuevo.", { tipo: "error", prueba: "aviso-vista-guardada" })
}

watch(
  () => [activeWorkspaceId.value, route.fullPath],
  () => {
    const workspace = activeWorkspace.value

    if (!workspace?.viewSettings) return

    const targetPath = workspace.routePath || ""

    if (targetPath && targetPath !== route.fullPath) return

    const restoreKey = `${normalizeId(workspace.id)}:${route.fullPath}`

    if (restoreKey === lastAutoRestoredWorkspaceKey) return

    lastAutoRestoredWorkspaceKey = restoreKey
    applyWorkspaceAssetGroup(workspace)
    requestRestoreForWorkspace(workspace)
  },
  {
    immediate: true,
  },
)

const handleClickOutside = (event) => {
  if (!headerRef.value) return

  if (!headerRef.value.contains(event.target)) {
    closeAllDropdowns()
  }
}

const handleKeydown = (event) => {
  if (event.key === "Escape") {
    closeAllDropdowns()
  }
}

// Espera a la API y CARGA el ingreso de nuevo (`cierreDeSesion.js`): antes
// navegaba sin esperar y el router devolvía a la plataforma vacía.
const logout = async () => {
  closeAllDropdowns()
  await logoutSession()
}
</script>

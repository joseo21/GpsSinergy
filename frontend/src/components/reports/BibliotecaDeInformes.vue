<template>
  <!--
    REDISEÑO (10-11-2026, diseño de Sebastián): la barra de busqueda y
    acciones es lo primero, sin volanta ni titulo grande -- el modulo ya
    lo dice la cabecera de la plataforma. Debajo de `lg` se desplaza la
    PAGINA y no la caja de tarjetas: en un telefono la caja quedaba de
    una tarjeta cortada debajo de todos los controles.
  -->
  <div class="@container/biblioteca h-full min-h-0" data-prueba="biblioteca-informes">
  <section class="h-full min-h-0 overflow-y-auto bg-[#f5f8fc] @5xl/biblioteca:overflow-hidden">
    <main class="flex min-h-full flex-col px-4 py-3 @2xl/biblioteca:px-5 @5xl/biblioteca:h-full @5xl/biblioteca:min-h-0 @5xl/biblioteca:overflow-hidden @5xl/biblioteca:px-6">
      <header class="shrink-0">
        <h1 class="sr-only">Biblioteca de informes</h1>

        <div
          class="grid grid-cols-3 gap-2 @3xl/biblioteca:items-center"
          :class="
            buscaAfuera
              ? '@3xl/biblioteca:grid-cols-[auto_auto_auto] @3xl/biblioteca:justify-end'
              : '@3xl/biblioteca:grid-cols-[minmax(0,1fr)_auto_auto_auto]'
          "
        >
          <!-- En Flota el buscador es el de su cabecera (`busqueda`): dos no. -->
          <label v-if="!buscaAfuera" class="relative col-span-3 min-w-0 @3xl/biblioteca:col-span-1">
            <span class="sr-only">Buscar informe</span>

            <SvgIcon
              name="search"
              class="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
            />

            <input
              v-model="reportSearch"
              type="search"
              class="h-10 w-full rounded-lg border border-[#cfd8e6] bg-white pl-11 pr-4 text-[13px] font-bold text-[#102372] shadow-sm outline-none placeholder:text-slate-400 focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
              placeholder="Buscar informe..."
            />
          </label>

          <button
            type="button"
            class="h-10 rounded-lg border border-[#cfd8e6] bg-white px-2 text-[13px] font-black text-[#102372] shadow-sm transition hover:border-[#ff6600] hover:text-[#ff6600] @3xl/biblioteca:px-6"
            @click="openSchedulesModal()"
          >
            Programados
          </button>

          <!--
            Los informes que las programaciones ya dejaron listos. Hasta
            el 05-10-2026 se generaban y guardaban, pero ninguna pantalla
            los mostraba: quedaban inalcanzables desde la plataforma.
          -->
          <button
            type="button"
            class="h-10 rounded-lg border border-[#cfd8e6] bg-white px-2 text-[13px] font-black text-[#102372] shadow-sm transition hover:border-[#ff6600] hover:text-[#ff6600] @3xl/biblioteca:px-6"
            @click="isRunsModalOpen = true"
          >
            Generados
          </button>

          <button
            v-if="acciones.plantillaCrear"
            type="button"
            class="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#ff6600] px-2 text-[13px] @3xl/biblioteca:px-7 font-black text-white shadow-sm transition hover:bg-[#e65c00]"
            @click="openCreateModal"
          >
            <SvgIcon name="plus" class="h-4 w-4" />
            Nuevo
          </button>
        </div>
        <!--
          LO DE FLOTA (19-11-2026, al unificar las dos bibliotecas): para
          cuántos activos genera --los que Flota tiene filtrados-- y con qué
          perfil operacional, que es lo que decide los recomendados.
        -->
        <p
          v-if="activos"
          class="mt-2 truncate text-[11px] font-semibold text-slate-500"
          data-prueba="biblioteca-activos"
        >
          Genera información operativa de {{ reportAssets.length }}
          {{ reportAssets.length === 1 ? "activo" : "activos" }}
          <span v-if="perfilOperacional">· {{ perfilOperacional }}</span>
        </p>
      </header>

      <section
        class="mt-3 flex flex-1 flex-col rounded-lg border border-[#d8dee8] bg-white shadow-sm @5xl/biblioteca:min-h-0 @5xl/biblioteca:overflow-hidden"
      >
        <header class="shrink-0 border-b border-[#edf1f5] px-3 py-2.5">
          <div class="flex flex-col gap-2.5 @7xl/biblioteca:flex-row @7xl/biblioteca:items-center @7xl/biblioteca:justify-between">
            <nav class="flex min-w-0 flex-wrap items-center gap-2" aria-label="Tipo de informe">
              <button
                v-for="filter in reportTypeFilters"
                :key="filter.id"
                type="button"
                class="h-8 rounded-none border-b-2 px-3 text-[13px] font-black transition"
                :class="
                  selectedReportType === filter.id
                    ? 'border-[#102372] text-[#102372]'
                    : 'border-transparent text-slate-500 hover:text-[#102372]'
                "
                @click="selectedReportType = filter.id"
              >
                {{ filter.label }}
              </button>
              <!-- BASICOS O PROFESIONALES (28-12-2026, reports-2). -->
              <span class="mx-1 h-5 w-px bg-[#d8dee8]" aria-hidden="true"></span>
              <span class="flex flex-wrap items-center gap-1" role="group" aria-label="Nivel del informe">
                <button
                  v-for="nivel in reportLevelFilters"
                  :key="nivel.id"
                  type="button"
                  class="h-8 rounded-none border-b-2 px-3 text-[13px] font-black transition"
                  :class="selectedLevel === nivel.id ? 'border-[#102372] text-[#102372]' : 'border-transparent text-slate-500 hover:text-[#102372]'"
                  :aria-pressed="selectedLevel === nivel.id"
                  :data-prueba="`nivel-${nivel.id}`"
                  @click="selectedLevel = nivel.id"
                >
                  {{ nivel.label }}
                </button>
              </span>
            </nav>

            <div class="grid grid-cols-1 gap-2 @md/biblioteca:grid-cols-2 @2xl/biblioteca:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] @7xl/biblioteca:w-[640px]">
              <label class="relative min-w-0">
                <span class="sr-only">Filtrar categoria</span>

                <select
                  v-model="selectedCategory"
                  class="h-9 w-full appearance-none rounded-lg border border-[#cfd8e6] bg-white px-4 pr-10 text-[12px] font-black text-[#102372] outline-none transition hover:border-[#ff6600] focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                >
                  <option
                    v-for="category in categoryFilterOptions"
                    :key="category.id"
                    :value="category.id"
                  >
                    {{ category.label }}
                  </option>
                </select>

                <svg
                  viewBox="0 0 24 24"
                  class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="m6 9 6 6 6-6"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </label>

              <label class="relative min-w-0">
                <span class="sr-only">Ordenar informes</span>

                <select
                  v-model="selectedSort"
                  class="h-9 w-full appearance-none rounded-lg border border-[#cfd8e6] bg-white px-4 pr-10 text-[12px] font-black text-[#102372] outline-none transition hover:border-[#ff6600] focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
                >
                  <option v-for="option in sortOptions" :key="option.id" :value="option.id">
                    {{ option.label }}
                  </option>
                </select>

                <svg
                  viewBox="0 0 24 24"
                  class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="m6 9 6 6 6-6"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  />
                </svg>
              </label>

              <div
                class="hidden h-9 grid-cols-2 rounded-lg border border-[#cfd8e6] bg-[#f8fafc] p-1 @2xl/biblioteca:grid"
                aria-label="Vista de informes"
              >
                <button
                  type="button"
                  class="flex h-7 w-10 items-center justify-center rounded-md transition"
                  :class="
                    viewMode === 'grid' ? 'bg-[#102372] text-white shadow-sm' : 'text-slate-500'
                  "
                  aria-label="Vista en tarjetas"
                  @click="viewMode = 'grid'"
                >
                  <svg viewBox="0 0 24 24" class="h-4 w-4" fill="currentColor" aria-hidden="true">
                    <path d="M4 4h7v7H4V4Zm9 0h7v7h-7V4ZM4 13h7v7H4v-7Zm9 0h7v7h-7v-7Z" />
                  </svg>
                </button>

                <button
                  type="button"
                  class="flex h-7 w-10 items-center justify-center rounded-md transition"
                  :class="
                    viewMode === 'list' ? 'bg-[#102372] text-white shadow-sm' : 'text-slate-500'
                  "
                  aria-label="Vista en lista"
                  @click="viewMode = 'list'"
                >
                  <svg viewBox="0 0 24 24" class="h-4 w-4" fill="currentColor" aria-hidden="true">
                    <path
                      d="M5 6.5A1.5 1.5 0 1 1 2 6.5a1.5 1.5 0 0 1 3 0ZM7 5h15v3H7V5Zm-2 6.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0ZM7 10h15v3H7v-3Zm-2 6.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0ZM7 15h15v3H7v-3Z"
                    />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </header>

        <div class="flex-1 p-2.5 @2xl/biblioteca:p-3 @5xl/biblioteca:min-h-0 @5xl/biblioteca:overflow-auto">
          <div v-if="visibleReportRows.length && viewMode === 'grid'">
            <div class="grid content-start gap-3 @3xl/biblioteca:grid-cols-2 @7xl/biblioteca:grid-cols-3 @min-[96rem]/biblioteca:grid-cols-4">
              <article
                v-for="report in visibleReportRows"
                :key="report.id"
                class="flex min-h-[118px] min-w-0 flex-col rounded-lg border border-[#d8dee8] bg-white p-3 shadow-sm transition hover:border-[#b8c5d8]"
              >
                <div class="flex min-w-0 items-start justify-between gap-3">
                  <span
                    class="rounded-md px-2 py-0.5 text-[9px] font-black uppercase"
                    :class="report.typeClass"
                  >
                    {{ report.typeLabel }}
                  </span>

                  <span class="flex min-w-0 items-center gap-1.5">
                    <span
                      v-if="esInformeProfesional(report.template)"
                      class="rounded-md bg-[#eef0ff] px-2 py-0.5 text-[9px] font-black uppercase text-[#3730a3]"
                      data-prueba="chip-profesional"
                      title="Informe profesional: indicadores, gráficos y hallazgos"
                      >Profesional</span
                    >
                    <span
                      v-if="esRecomendado(report.template)"
                      class="rounded-md bg-[#fff3eb] px-2 py-0.5 text-[9px] font-black uppercase text-[#c2410c]"
                      data-prueba="chip-perfil"
                      title="Recomendado para el perfil operacional de estos activos"
                      >Perfil</span
                    >
                    <span
                      class="rounded-md bg-[#f3f6fb] px-2 py-0.5 text-[9px] font-black text-slate-500"
                    >
                      {{ report.categoryLabel }}
                    </span>
                  </span>
                </div>

                <div class="mt-2 min-w-0">
                  <h2 class="truncate text-[15px] font-black leading-5 text-[#102372]">
                    {{ report.name }}
                  </h2>

                  <p class="mt-1 truncate text-[11px] font-semibold leading-4 text-slate-600">
                    {{ report.description }}
                  </p>
                </div>

                <div class="mt-3 border-t border-[#d8dee8] pt-2.5">
                  <div class="flex min-w-0 flex-wrap items-center justify-between gap-2">
                    <span
                      class="rounded-md px-2.5 py-1 text-[9px] font-black uppercase"
                      :class="report.statusClass"
                    >
                      {{ report.statusLabel }}
                    </span>

                    <div class="flex shrink-0 items-center gap-2">
                      <button
                        v-if="acciones.programar && report.template.status === 'active'"
                        type="button"
                        class="rounded-lg px-2 py-1 text-[11px] font-black text-[#102372] transition hover:bg-[#eef3ff] hover:text-[#ff6600]"
                        :data-prueba="`programar-${report.id}`"
                        @click.stop="openSchedulesModal(report.template)"
                      >
                        Programar
                      </button>
                      <button
                        v-if="report.canEdit && acciones.plantillaEditar"
                        type="button"
                        class="rounded-lg px-2 py-1 text-[11px] font-black text-[#102372] transition hover:bg-[#eef3ff] hover:text-[#ff6600]"
                        @click.stop="openEditModal(report.template)"
                      >
                        Editar
                      </button>
                      <!-- A LA VISTA (29-12-2026, pendiente fd0d3fc0): antes habia que entrar a «Editar». -->
                      <button
                        v-if="puedeEliminar(report)"
                        type="button"
                        class="rounded-lg px-2 py-1 text-[11px] font-black text-red-600 transition hover:bg-red-50"
                        :data-prueba="`eliminar-${report.id}`"
                        @click.stop="deleteReport(report.template.id)"
                      >
                        Eliminar
                      </button>

                      <button
                        type="button"
                        class="rounded-lg bg-[#102372] px-2.5 py-1.5 text-[10px] font-black text-white transition hover:bg-[#0b1a58] disabled:cursor-not-allowed disabled:bg-slate-300"
                        :disabled="!canExecuteReport(report)"
                        :title="getExecuteReportTitle(report)"
                        @click.stop="openReportExecution(report)"
                      >
                        Ejecutar
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            </div>
          </div>

          <div
            v-else-if="visibleReportRows.length"
            class="overflow-hidden rounded-lg border border-[#d8dee8]"
          >
            <div
              class="grid min-w-[720px] grid-cols-[minmax(220px,1.35fr)_minmax(150px,0.8fr)_120px_150px] gap-3 border-b border-[#edf1f5] bg-[#f8fafc] px-4 py-3"
            >
              <p class="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">
                Informe
              </p>
              <p class="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">
                Categoria
              </p>
              <p class="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">
                Estado
              </p>
              <p
                class="text-right text-[10px] font-black uppercase tracking-[0.08em] text-slate-500"
              >
                Acciones
              </p>
            </div>

            <div class="min-w-[720px] divide-y divide-[#edf1f5] bg-white">
              <article
                v-for="report in visibleReportRows"
                :key="report.id"
                class="grid grid-cols-[minmax(220px,1.35fr)_minmax(150px,0.8fr)_120px_150px] items-center gap-3 px-4 py-3"
              >
                <div class="min-w-0">
                  <div class="flex min-w-0 items-center gap-2">
                    <span
                      class="rounded-md px-2 py-1 text-[10px] font-black uppercase"
                      :class="report.typeClass"
                    >
                      {{ report.typeLabel }}
                    </span>

                    <p class="truncate text-[13px] font-black text-[#102372]">{{ report.name }}</p>
                    <span
                      v-if="esInformeProfesional(report.template)"
                      class="shrink-0 rounded-md bg-[#eef0ff] px-2 py-0.5 text-[9px] font-black uppercase text-[#3730a3]"
                      data-prueba="chip-profesional"
                      >Profesional</span
                    >
                    <span
                      v-if="esRecomendado(report.template)"
                      class="shrink-0 rounded-md bg-[#fff3eb] px-2 py-0.5 text-[9px] font-black uppercase text-[#c2410c]"
                      >Perfil</span
                    >
                  </div>

                  <p class="mt-1 truncate text-[11px] font-semibold text-slate-500">
                    {{ report.description }}
                  </p>
                </div>

                <p class="truncate text-[12px] font-bold text-slate-600">
                  {{ report.categoryLabel }}
                </p>

                <span
                  class="w-fit rounded-md px-2 py-1 text-[10px] font-black uppercase"
                  :class="report.statusClass"
                >
                  {{ report.statusLabel }}
                </span>

                <div class="flex justify-end gap-1.5">
                  <button
                    v-if="acciones.programar && report.template.status === 'active'"
                    type="button"
                    class="rounded-lg px-2 py-1 text-[12px] font-black text-[#102372] transition hover:bg-[#eef3ff] hover:text-[#ff6600]"
                    @click="openSchedulesModal(report.template)"
                  >
                    Programar
                  </button>
                  <button
                    v-if="report.canEdit && acciones.plantillaEditar"
                    type="button"
                    class="rounded-lg px-2 py-1 text-[12px] font-black text-[#102372] transition hover:bg-[#eef3ff] hover:text-[#ff6600]"
                    @click="openEditModal(report.template)"
                  >
                    Editar
                  </button>
                  <button
                    v-if="puedeEliminar(report)"
                    type="button"
                    class="rounded-lg px-2 py-1 text-[12px] font-black text-red-600 transition hover:bg-red-50"
                    :data-prueba="`eliminar-lista-${report.id}`"
                    @click="deleteReport(report.template.id)"
                  >
                    Eliminar
                  </button>

                  <button
                    type="button"
                    class="rounded-lg bg-[#102372] px-2.5 py-1 text-[11px] font-black text-white transition hover:bg-[#0b1a58] disabled:cursor-not-allowed disabled:bg-slate-300"
                    :disabled="!canExecuteReport(report)"
                    :title="getExecuteReportTitle(report)"
                    @click="openReportExecution(report)"
                  >
                    Ejecutar
                  </button>
                </div>
              </article>
            </div>
          </div>

          <div v-else class="flex min-h-[320px] items-center justify-center p-6 text-center">
            <div>
              <p class="text-[16px] font-black text-[#102372]">Sin informes encontrados</p>

              <p class="mt-2 text-[13px] font-semibold text-slate-500">
                Limpia la busqueda o crea un nuevo informe.
              </p>
            </div>
          </div>
        </div>

        <footer class="shrink-0 border-t border-[#edf1f5] bg-white px-4 py-2">
          <div class="flex flex-col gap-2 @2xl/biblioteca:flex-row @2xl/biblioteca:items-center @2xl/biblioteca:justify-center">
            <p class="text-center text-[13px] font-black text-slate-600 @2xl/biblioteca:mr-2">
              {{ pageStart }}-{{ pageEnd }} de {{ filteredReportRows.length }}
            </p>

            <div class="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                class="h-9 rounded-lg border border-[#d8dee8] bg-white px-4 text-[12px] font-black text-[#102372] transition hover:border-[#ff6600] hover:text-[#ff6600] disabled:cursor-not-allowed disabled:text-slate-300"
                :disabled="currentPage === 1"
                @click="goPreviousPage"
              >
                Anterior
              </button>

              <button
                v-for="page in pageNumbers"
                :key="page"
                type="button"
                class="h-9 min-w-9 rounded-lg border px-3 text-[12px] font-black transition"
                :class="
                  currentPage === page
                    ? 'border-[#102372] bg-[#102372] text-white shadow-sm'
                    : 'border-[#d8dee8] bg-white text-[#102372] hover:border-[#ff6600] hover:text-[#ff6600]'
                "
                @click="goToPage(page)"
              >
                {{ page }}
              </button>

              <button
                type="button"
                class="h-9 rounded-lg border border-[#d8dee8] bg-white px-4 text-[12px] font-black text-[#102372] transition hover:border-[#ff6600] hover:text-[#ff6600] disabled:cursor-not-allowed disabled:text-slate-300"
                :disabled="currentPage === totalPages"
                @click="goNextPage"
              >
                Siguiente
              </button>
            </div>
          </div>
        </footer>
      </section>
    </main>

    <EjecutarInforme
      v-if="isExecutionModalOpen"
      v-model="isExecutionModalOpen"
      :template="executionTemplate"
      :assets="reportAssets"
      :companies="companyRecords"
      :geofences="geofences"
      :company-id="currentCompanyId"
      :puede-segundo-plano="Boolean(acciones.programar)"
      @en-segundo-plano="(d) => { isExecutionModalOpen = false; openSchedulesModal(executionTemplate, { frequency: 'once', fromDate: d.desde, toDate: d.hasta }) }"
    />
    <ReportTemplateModal
      v-if="isReportModalOpen"
      :open="isReportModalOpen"
      :template="editingTemplate"
      :categories="REPORT_CATEGORIES"
      :puede-eliminar="acciones.plantillaBorrar"
      @close="closeReportModal"
      @delete="deleteReport"
      @save="saveReport"
    />

    <ReportRunsModal
      v-if="isRunsModalOpen"
      v-model="isRunsModalOpen"
      :company-id="currentCompanyId"
      :resaltar="corridaResaltada"
    />

    <ReportSchedulesModal
      v-if="isSchedulesModalOpen"
      v-model="isSchedulesModalOpen"
      :puede-programar="acciones.programar"
      :templates="reportTemplates"
      :groups="[]"
      :company-id="currentCompanyId"
      :selected-template="scheduleTemplate"
      :inicial="inicialDeProgramar"
      :assets="reportAssets"
    />
  </section>
  </div>
</template>

<script setup>
import { useAccionesPermitidas } from "../../composables/auth/useAccionesPermitidas.js"
import { computed, defineAsyncComponent, onMounted, ref, watch } from "vue"
import { useRoute } from "vue-router"

import { useGeofences } from "../../composables/activos/geocercas/useGeofences.js"
import { useAuditTrail } from "../../composables/audit/useAuditTrail.js"
import { useAccessControl } from "../../composables/auth/useAccessControl.js"
import { useScheduledReportRuns } from "../../composables/reports/useScheduledReportRuns.js"
import { canDeleteReportTemplate, useReportTemplates } from "../../composables/reports/useReportTemplates.js"
import { useDebouncedValue } from "../../composables/ui/useDebouncedValue.js"
import { preloadWhenIdle } from "../../composables/ui/useIdlePreload.js"
import { useReportsService } from "../../services/reports/useReportsService.js"
import { createApiReportsAdapter } from "../../services/reports/apiReportsAdapter.js"
import SvgIcon from "../icons/SvgIcon.vue"

import { REPORT_CATEGORIES } from "../../data/reportCatalog.js"
import { filterByObjectScope } from "../../utils/users/objectScopeUtils.js"
import {
  getOperationalProfileReportPriority,
  getOperationalProfileReportTypeIdsForAssets,
  getOperationalProfilesForAssets,
  isOperationalProfileReport,
} from "../../utils/activos/operationalProfileOptions.js"
import {
  REPORTS_VIEW_PAGE_SIZE,
  REPORTS_VIEW_LEVEL_FILTERS,
  REPORTS_VIEW_TYPE_FILTERS,
  esInformeProfesional,
  buildReportsViewRows,
  filterReportsViewRows,
} from "../../utils/reports/views/reportsViewUtils.js"

// «Ejecutar informe» en dos pasos (aprobado por el usuario el 10-12-2026).
const loadEjecutarInforme = () => import("./EjecutarInforme.vue")
const loadReportSchedulesModal = () => import("./ReportSchedulesModal.vue")
const loadReportRunsModal = () => import("./ReportRunsModal.vue")
const loadReportTemplateModal = () => import("./ReportTemplateModal.vue")

const EjecutarInforme = defineAsyncComponent(loadEjecutarInforme)
const ReportSchedulesModal = defineAsyncComponent(loadReportSchedulesModal)
const ReportRunsModal = defineAsyncComponent(loadReportRunsModal)
const ReportTemplateModal = defineAsyncComponent(loadReportTemplateModal)

const PAGE_SIZE = REPORTS_VIEW_PAGE_SIZE
const reportTypeFilters = REPORTS_VIEW_TYPE_FILTERS
const reportLevelFilters = REPORTS_VIEW_LEVEL_FILTERS

/*
 * LA BIBLIOTECA DE INFORMES ES UNA SOLA (19-11-2026): la usan la pantalla
 * Informes y la solapa Informes de Flota. Hasta ese día eran dos archivos
 * --`ReportsView.vue` y `FleetReportsPanel.vue`-- que había que cambiar de
 * a dos, y cada uno tenía cosas que el otro no. Ahora las tiene esta:
 *
 *   de la pantalla   el alcance de permisos de las plantillas, Todos/Creados/
 *                    Base, el orden, las páginas, «Generados» y `?corrida=`,
 *                    y la generación de lo programado pendiente
 *   de Flota         los activos que Flota tiene filtrados, el perfil
 *                    operacional con sus recomendados (chip «Perfil» y el
 *                    orden «Recomendados para el perfil»), y «Programar» en
 *                    cada informe
 *
 * Eliminar un informe creado esta a la vista, junto a «Editar» (29-12-2026),
 * con la misma regla que el boton del editor: el permiso y que sea propio.
 *
 * SE ACOMODA POR SU PROPIO ANCHO (`@container/biblioteca`) y no por el de la
 * pantalla: la misma biblioteca vive en una página de 1.920 px y en el panel
 * de Flota, que arranca en 380.
 */
const props = defineProps({
  /** Los activos sobre los que se genera (Flota). Sin ellos, los de la empresa. */
  activos: { type: Array, default: null },
  /** La empresa; sin ella, la de la dirección. */
  companyId: { type: [String, Number], default: "" },
  /** Las geocercas (Flota ya las tiene); sin ellas se piden. */
  geofences: { type: Array, default: null },
  /** El texto del buscador de afuera (la cabecera de Flota). Con él, el propio no se muestra. */
  busqueda: { type: String, default: null },
})

const route = useRoute()
const currentCompanyId = computed(() => String(props.companyId || route.params.empresaId || ""))
const buscaAfuera = computed(() => props.busqueda !== null)

// Lo que la API rechazaria no se muestra (11-11-2026).
const acciones = useAccionesPermitidas(currentCompanyId)

const { visibleAssets, getOwnObjectScope } = useAccessControl()
const {
  reportTemplates: allReportTemplates,
  createReportTemplate,
  updateReportTemplate,
  deleteReportTemplate,
} = useReportTemplates()

/*
 * Las plantillas y reglas de fabrica viven en el catalogo del frontend,
 * no en la base, asi que el servidor no las puede acotar: no las tiene.
 * El alcance por objeto decide aca cuales se le OFRECEN al usuario.
 *
 * No es una barrera de datos y no hay que confundirlo con una: el
 * reporte se calcula con posiciones que ya vienen acotadas por el
 * alcance de activos. Esto decide que ve en la biblioteca.
 */
const reportTemplates = computed(() => {
  return filterByObjectScope(
    allReportTemplates.value || [],
    getOwnObjectScope("report-templates", currentCompanyId.value),
  )
})
const { companyRecords } = useReportsService()
const { geofences: geocercasDeLaEmpresa } = useGeofences({
  companyId: currentCompanyId,
})
const geofences = computed(() => props.geofences ?? geocercasDeLaEmpresa.value)

const reportSearch = ref("")
const selectedReportType = ref("all")
const selectedLevel = ref("all")
const selectedCategory = ref("all")
// En Flota arranca con los recomendados para el perfil, como su biblioteca.
const selectedSort = ref(props.activos ? "perfil" : "alphabetical-asc")
const viewMode = ref("grid")
const currentPage = ref(1)
const busquedaPropia = useDebouncedValue(reportSearch, 180)
const debouncedReportSearch = computed(() => (buscaAfuera.value ? props.busqueda : busquedaPropia.value))
const executionTemplate = ref(null)
const isExecutionModalOpen = ref(false)
const isReportModalOpen = ref(false)
const isSchedulesModalOpen = ref(false)
const isRunsModalOpen = ref(false)

/*
 * EL ENLACE DEL CORREO DE UN INFORME trae `?corrida=<id>`: abre «Informes
 * generados» con esa corrida resaltada. La descarga no va en el correo
 * --la URL firmada de S3 vence en horas, cuando rotan las credenciales de
 * la instancia--, así que el correo trae hasta acá y acá se firma.
 */
const corridaResaltada = ref("")
watch(
  () => route.query.corrida,
  (id) => {
    if (!id) return
    corridaResaltada.value = String(id)
    isRunsModalOpen.value = true
  },
  { immediate: true },
)
const editingTemplateId = ref(null)

const categoryLabelById = computed(() => {
  return new Map(REPORT_CATEGORIES.map((category) => [category.id, category.label]))
})

/**
 * Los reportes programados que ya vencieron se generan al entrar a esta
 * vista y quedan guardados para descargar. El motor de calculo vive en
 * el navegador, asi que aca es donde puede correr; ver el composable.
 */
const { generarPendientes } = useScheduledReportRuns()

/*
 * `reportAssets` va ANTES de `listoParaGenerar`, no despues.
 *
 * El watcher de abajo es `immediate`, asi que su fuente se evalua
 * durante el propio setup. Declarado despues, `reportAssets` todavia
 * esta en su zona muerta temporal y leerlo tira "Cannot access
 * 'reportAssets' before initialization": el setup corta, el componente
 * no monta y el modulo Reportes queda en blanco -- con el menu lateral
 * marcandolo activo, porque el error es de la vista y no de la ruta.
 */
const reportAssets = computed(() => {
  if (props.activos) return props.activos
  const assets = visibleAssets.value || []

  if (!currentCompanyId.value) return assets

  return assets.filter((asset) => String(asset.companyId || "") === currentCompanyId.value)
})

/*
 * Se espera a que haya datos en vez de correr en onMounted.
 *
 * Las programaciones y los activos los carga la sesion de forma
 * asincrona. Al montar esta vista pueden no haber llegado todavia, y
 * como onMounted corre una sola vez, que los reportes programados se
 * generaran o no dependia de si la red llego a tiempo. Fallaba en
 * silencio y de forma intermitente.
 */
const listoParaGenerar = computed(() => {
  return Boolean(reportAssets.value.length && reportTemplates.value.length)
})

// Una sola vez por visita. No sirve detener el watcher desde adentro:
// con `immediate` el callback corre durante la propia llamada a watch(),
// cuando la variable que lo detiene todavia no existe.
// Solo la pantalla Informes genera lo programado pendiente, como hasta hoy:
// abrir la solapa de Flota no lo dispara.
let yaSeGeneraron = Boolean(props.activos)

watch(
  listoParaGenerar,
  async (listo) => {
    if (!listo || yaSeGeneraron) return

    yaSeGeneraron = true

    await generarPendientes({
      templates: reportTemplates.value,
      assets: reportAssets.value,
      companyNameById: new Map(
        companyRecords.value.map((empresa) => [String(empresa.id), empresa.name]),
      ),
      geofences: geofences.value,
    })
  },
  { immediate: true },
)

const { recordAudit } = useAuditTrail({
  companyId: currentCompanyId,
})

const editingTemplate = computed(() => {
  if (!editingTemplateId.value) return null

  return (
    reportTemplates.value.find(
      (template) => String(template.id) === String(editingTemplateId.value),
    ) || null
  )
})

const categoryFilterOptions = computed(() => {
  return [
    {
      id: "all",
      label: "Todas las categorias",
    },
    ...REPORT_CATEGORIES.map((category) => ({
      id: category.id,
      label: category.label,
    })),
  ]
})

const sortOptions = [
  {
    id: "perfil",
    label: "Recomendados para el perfil",
  },
  {
    id: "alphabetical-asc",
    label: "Orden alfabetico (A-Z)",
  },
  {
    id: "alphabetical-desc",
    label: "Orden alfabetico (Z-A)",
  },
  {
    id: "default-first",
    label: "Base primero",
  },
  {
    id: "custom-first",
    label: "Creados primero",
  },
]

/* ── EL PERFIL OPERACIONAL de los activos, y sus informes recomendados ── */
const perfiles = computed(() => getOperationalProfilesForAssets(reportAssets.value))
const perfilOperacional = computed(() => {
  if (!reportAssets.value.length || !perfiles.value.length) return ""
  if (perfiles.value.length === 1) return perfiles.value[0].label
  return `${perfiles.value.length} perfiles operativos`
})
const recomendados = computed(() => getOperationalProfileReportTypeIdsForAssets(reportAssets.value))
const esRecomendado = (template = {}) =>
  Boolean(recomendados.value.length) &&
  isOperationalProfileReport({ reportTypeId: template.reportTypeId, assets: reportAssets.value })
const prioridad = (template = {}) =>
  recomendados.value.length
    ? getOperationalProfileReportPriority({ reportTypeId: template.reportTypeId, assets: reportAssets.value })
    : 1000

const reportRows = computed(() => {
  return buildReportsViewRows({
    reportTemplates: reportTemplates.value,
    categoryLabelById: categoryLabelById.value,
  }).map((fila) =>
    // Buscar «perfil» encuentra los recomendados, como en Flota.
    esRecomendado(fila.template) ? { ...fila, searchText: `${fila.searchText} perfil recomendado` } : fila,
  )
})

const filteredReportRows = computed(() => {
  return filterReportsViewRows({
    reportRows: reportRows.value,
    reportSearch: debouncedReportSearch.value,
    selectedReportType: selectedReportType.value,
    selectedCategory: selectedCategory.value,
    selectedLevel: selectedLevel.value,
    selectedSort: selectedSort.value,
    prioridad,
  })
})

const totalPages = computed(() => {
  return Math.max(Math.ceil(filteredReportRows.value.length / PAGE_SIZE), 1)
})

const pageStartIndex = computed(() => {
  return (currentPage.value - 1) * PAGE_SIZE
})

const visibleReportRows = computed(() => {
  return filteredReportRows.value.slice(pageStartIndex.value, pageStartIndex.value + PAGE_SIZE)
})

const pageStart = computed(() => {
  if (!filteredReportRows.value.length) return 0

  return pageStartIndex.value + 1
})

const pageEnd = computed(() => {
  return Math.min(
    pageStartIndex.value + visibleReportRows.value.length,
    filteredReportRows.value.length,
  )
})

const pageNumbers = computed(() => {
  const pages = []

  for (let page = 1; page <= totalPages.value; page += 1) {
    pages.push(page)
  }

  return pages
})

watch([debouncedReportSearch, selectedReportType, selectedLevel, selectedCategory, selectedSort], () => {
  currentPage.value = 1
})

watch(totalPages, (nextTotalPages) => {
  if (currentPage.value > nextTotalPages) {
    currentPage.value = nextTotalPages
  }
})

function goPreviousPage() {
  currentPage.value = Math.max(currentPage.value - 1, 1)
}

function goNextPage() {
  currentPage.value = Math.min(currentPage.value + 1, totalPages.value)
}

function goToPage(page) {
  currentPage.value = Math.min(Math.max(Number(page) || 1, 1), totalPages.value)
}

const openCreateModal = () => {
  editingTemplateId.value = null
  isReportModalOpen.value = true
}

const scheduleTemplate = ref(null)
/* «Programados» abre la lista; «Programar» de un informe, con ese elegido. */
const inicialDeProgramar = ref(null)
const openSchedulesModal = (template = null, inicial = null) => {
  inicialDeProgramar.value = inicial
  scheduleTemplate.value = template?.id ? template : null
  isSchedulesModalOpen.value = true
}

const canExecuteReport = (report) => {
  return Boolean(report?.template?.status === "active" && reportAssets.value.length)
}

const getExecuteReportTitle = (report) => {
  if (!reportAssets.value.length) return "No hay activos disponibles para ejecutar este informe"
  if (report?.template?.status !== "active") return "El informe está inactivo"
  return "Ejecutar informe"
}

const openReportExecution = (report) => {
  if (!canExecuteReport(report)) return

  executionTemplate.value = { ...report.template }
  isExecutionModalOpen.value = true
}

/*
 * LO QUE ABRE LA BARRA DE BUSQUEDA GLOBAL (11-12-2026): `?buscar=` deja la
 * biblioteca filtrada por ese texto (en la pantalla Informes; en Flota el
 * buscador es el de su cabecera), y `?ejecutar=<id>` abre «Ejecutar informe»
 * con ESE informe, una vez, cuando la biblioteca y los activos cargaron.
 */
watch(
  () => route.query.buscar,
  (q) => {
    if (q && !buscaAfuera.value) reportSearch.value = String(q)
  },
  { immediate: true },
)
let ejecutarAplicado = ""
watch(
  () => [route.query.ejecutar, reportRows.value.length, reportAssets.value.length],
  ([id]) => {
    if (!id || ejecutarAplicado === String(id) || buscaAfuera.value) return
    const fila = reportRows.value.find((r) => String(r.template?.id) === String(id))
    if (!fila || !canExecuteReport(fila)) return
    ejecutarAplicado = String(id)
    openReportExecution(fila)
  },
  { immediate: true },
)

const openEditModal = (template) => {
  if (!template) return

  editingTemplateId.value = template.id
  isReportModalOpen.value = true
}

const closeReportModal = () => {
  isReportModalOpen.value = false
  editingTemplateId.value = null
}

const saveReport = ({ templateId, payload }) => {
  const isEditing = Boolean(templateId)
  const savedTemplate = isEditing
    ? updateReportTemplate(templateId, payload)
    : createReportTemplate(payload)

  if (savedTemplate) {
    recordAudit({
      module: "reportes",
      action: isEditing ? "report:template:update" : "report:template:create",
      entityType: "plantilla de reporte",
      entityName: savedTemplate.name || payload?.name || "Reporte",
      description: isEditing
        ? "Se actualizo una plantilla de reporte."
        : "Se creo una plantilla de reporte.",
      metadata: {
        templateId: savedTemplate.id,
      },
    })
  }

  closeReportModal()
}

/*
 * ELIMINAR UN INFORME (16-12-2026): pregunta diciendo que pasa --su
 * programacion se detiene y lo ya generado se conserva en «Generados»-- y lo
 * hace la API en una transaccion, con Auditoria.
 */
const { programaciones: programacionesGuardadas, corridas: corridasGuardadas, recargarReportes } = createApiReportsAdapter()
const puedeEliminar = (report) =>
  Boolean(report?.canEdit && acciones.value?.plantillaBorrar && canDeleteReportTemplate(report.template))

const deleteReport = async (templateId) => {
  const template = reportTemplates.value.find((reportTemplate) => {
    return String(reportTemplate.id) === String(templateId)
  })
  // Las cuentas con lo de AHORA: la lista puede ser de hace rato.
  await recargarReportes().catch(() => {})
  const deEste = (lista) => (lista.value || []).filter((x) => String(x.templateId) === String(templateId)).length
  const nProg = deEste(programacionesGuardadas)
  const nCorr = deEste(corridasGuardadas)
  const mensaje = `Se eliminará el informe «${template?.name || "Informe"}»`
    + (nProg ? ` y ${nProg === 1 ? "su programación" : `sus ${nProg} programaciones`}` : "")
    + `. ${nCorr ? `${nCorr === 1 ? "El informe ya generado se conserva" : `Los ${nCorr.toLocaleString("es-CL")} informes ya generados se conservan`} en Generados.` : "No tiene informes generados."}`
  if (typeof window !== "undefined" && !window.confirm(mensaje)) return

  if (await deleteReportTemplate(templateId)) {
    recordAudit({
      module: "reportes",
      action: "report:template:delete",
      entityType: "plantilla de reporte",
      entityName: template?.name || "Reporte",
      severity: "warning",
      description: "Se elimino una plantilla de informe.",
      metadata: {
        templateId,
      },
    })

    closeReportModal()

    if (String(executionTemplate.value?.id) === String(templateId)) {
      isExecutionModalOpen.value = false
      executionTemplate.value = null
    }
  }
}

onMounted(() => {
  preloadWhenIdle([
    loadReportTemplateModal,
    loadEjecutarInforme,
    loadReportSchedulesModal,
  ])
})
</script>

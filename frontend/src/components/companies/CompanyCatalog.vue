<template>
  <section
    class="flex min-h-0 flex-col overflow-hidden rounded-xl border border-[#d8dee8] bg-white shadow-sm"
  >
    <!-- CABECERA: cuenta, orden y alta -->
    <header class="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#edf1f5] px-4 py-3 sm:px-5">
      <div class="min-w-0">
        <h2 class="text-[14px] font-black text-[#102372]" data-prueba="empresas-total">
          {{ companies.length }} {{ companies.length === 1 ? "empresa" : "empresas" }}
        </h2>
        <p class="mt-0.5 text-[11px] font-semibold text-slate-400">
          {{ hayFiltro ? "Que coinciden con los filtros" : "Registradas en la plataforma" }}
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <label class="flex items-center gap-2">
          <span class="hidden text-[10px] font-black uppercase tracking-[0.08em] text-slate-400 sm:inline">
            Ordenar por
          </span>
          <select
            :value="sortKey"
            class="h-9 cursor-pointer rounded-lg border border-[#d8dee8] bg-white px-2 text-[11px] font-bold text-[#102372] outline-none focus:border-[#102372]"
            aria-label="Ordenar por"
            @change="$emit('update:sort-key', $event.target.value)"
          >
            <option value="name">Nombre</option>
            <option value="assets">Activos</option>
            <option value="users">Usuarios</option>
          </select>
        </label>

        <button
          type="button"
          class="flex h-9 w-9 items-center justify-center rounded-lg border border-[#d8dee8] bg-white text-[#102372] transition hover:border-[#102372]"
          :aria-label="sortDirection === 'asc' ? 'Orden ascendente' : 'Orden descendente'"
          :title="sortDirection === 'asc' ? 'Ascendente' : 'Descendente'"
          @click="$emit('update:sort-direction', sortDirection === 'asc' ? 'desc' : 'asc')"
        >
          <svg viewBox="0 0 24 24" class="h-4 w-4 transition" :class="{ 'rotate-180': sortDirection === 'desc' }" fill="none">
            <path d="M8 4v16M8 4 4 8m4-4 4 4M15 10h5M15 15h3M15 20h1" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
          </svg>
        </button>

        <button
          v-if="canCreate"
          type="button"
          class="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[#ff6600] px-4 text-[11px] font-black text-white shadow-sm transition hover:bg-[#e65c00]"
          data-prueba="empresas-nueva"
          @click="$emit('create-company')"
        >
          <span class="text-[16px] font-medium leading-none">+</span>
          Nueva empresa
        </button>
      </div>
    </header>

    <!-- CABECERA DE LA TABLA -->
    <div
      v-if="companies.length"
      class="hidden h-11 shrink-0 items-center gap-4 border-b border-[#edf1f5] bg-[#fafbfc] px-5 lg:grid"
      :class="COLUMNAS"
    >
      <span class="encabezado">Empresa</span>
      <span class="encabezado">RUT</span>
      <span class="encabezado">Dirección</span>
      <span class="encabezado">Estado</span>
      <span class="encabezado text-center">Activos</span>
      <span class="encabezado text-center">Usuarios</span>
      <span class="encabezado text-right">Acciones</span>
    </div>

    <div class="min-h-0 flex-1 overflow-auto">
      <article
        v-for="company in deLaPagina"
        :key="company.id"
        class="grid cursor-pointer items-center gap-3 border-b border-[#edf1f5] px-4 py-3 transition last:border-b-0 hover:bg-[#fafbfc] sm:px-5 lg:min-h-[64px] lg:gap-4 lg:py-2"
        :class="[COLUMNAS_LG, selectedCompanyId === company.id ? 'bg-[#f7f9ff]' : 'bg-white']"
        :data-prueba="`empresa-${company.id}`"
        @click="$emit('configure-company', company.id)"
      >
        <!-- EMPRESA -->
        <div class="flex min-w-0 items-center gap-3">
          <span
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[12px] font-black text-white"
            :class="company.status === 'inactive' ? 'bg-slate-400' : 'bg-[#102372]'"
          >
            {{ getCompanyInitials(company.name) }}
          </span>
          <span class="min-w-0">
            <span
              class="block truncate text-[13px] font-black"
              :class="company.status === 'inactive' ? 'text-slate-500' : 'text-[#102372]'"
            >
              {{ company.name }}
            </span>
            <span class="mt-0.5 block truncate text-[11px] font-semibold text-slate-400">
              {{ company.giro || "Sin giro" }}
            </span>
            <!-- telefono: lo de las otras columnas, en una linea -->
            <span class="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] font-semibold text-slate-500 lg:hidden">
              <span>{{ company.rut || "Sin RUT" }}</span>
              <span class="text-slate-300">·</span>
              <span>{{ company.assetsCount || 0 }} activos</span>
              <span class="text-slate-300">·</span>
              <span>{{ company.usersCount || 0 }} usuarios</span>
            </span>
          </span>
          <span class="ml-auto shrink-0 lg:hidden">
            <span class="estado" :class="claseDeEstado(company.status)">{{ getCompanyStatusLabel(company.status) }}</span>
          </span>
        </div>

        <span class="hidden truncate text-[12px] font-semibold text-[#334155] lg:block">
          {{ company.rut || "Sin RUT" }}
        </span>

        <span class="hidden min-w-0 items-center gap-1.5 text-[12px] font-semibold text-[#334155] lg:flex">
          <svg viewBox="0 0 24 24" class="h-3.5 w-3.5 shrink-0 text-slate-400" fill="none" aria-hidden="true">
            <path d="M12 21s7-4.6 7-11a7 7 0 1 0-14 0c0 6.4 7 11 7 11Z" stroke="currentColor" stroke-width="2" />
          </svg>
          <span class="truncate">{{ company.direccion || "Sin dirección" }}</span>
        </span>

        <span class="hidden lg:block">
          <span class="estado" :class="claseDeEstado(company.status)">{{ getCompanyStatusLabel(company.status) }}</span>
        </span>

        <span class="hidden text-center text-[13px] font-black text-[#102372] lg:block">
          {{ company.assetsCount || 0 }}
        </span>
        <span class="hidden text-center text-[13px] font-black text-[#102372] lg:block">
          {{ company.usersCount || 0 }}
        </span>

        <!-- ACCIONES -->
        <div class="flex items-center gap-2 lg:justify-end">
          <button
            type="button"
            class="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#102372] px-3 text-[11px] font-black text-white transition hover:bg-[#0c1b59] lg:flex-none"
            :data-prueba="`empresa-abrir-${company.id}`"
            @click.stop="$emit('enter-company', company)"
          >
            Abrir
          </button>
          <button
            type="button"
            class="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#d8dee8] bg-white px-3 text-[11px] font-black text-[#102372] transition hover:border-[#102372] lg:flex-none"
            @click.stop="$emit('configure-company', company.id)"
          >
            Ficha
          </button>
        </div>
      </article>

      <div v-if="!companies.length" class="flex min-h-[260px] flex-col items-center justify-center p-6 text-center">
        <p class="text-[13px] font-black text-[#102372]">Sin empresas que coincidan</p>
        <button
          type="button"
          class="mt-3 h-9 rounded-lg border border-[#d8dee8] bg-white px-4 text-[11px] font-black text-[#102372] hover:border-[#ff6600] hover:text-[#ff6600]"
          @click="$emit('clear-filters')"
        >
          Limpiar filtros
        </button>
      </div>
    </div>

    <footer
      v-if="companies.length"
      class="flex shrink-0 items-center justify-between gap-3 border-t border-[#edf1f5] bg-[#fafbfc] px-5 py-2.5"
    >
      <p class="text-[11px] font-semibold text-slate-500">
        Mostrando <b class="text-[#172033]">{{ desde }}–{{ hasta }}</b> de
        <b class="text-[#172033]">{{ companies.length }}</b>
      </p>
      <div v-if="paginas > 1" class="flex items-center gap-1">
        <button type="button" class="pagina" :disabled="pagina <= 1" aria-label="Página anterior" @click="pagina -= 1">‹</button>
        <span class="px-2 text-[11px] font-black text-[#102372]">{{ pagina }} de {{ paginas }}</span>
        <button type="button" class="pagina" :disabled="pagina >= paginas" aria-label="Página siguiente" @click="pagina += 1">›</button>
      </div>
    </footer>
  </section>
</template>

<script setup>
import { computed, ref, watch } from "vue"

import { getCompanyInitials, getCompanyStatusLabel } from "../../utils/companies/companyUtils.js"

/*
 * EL CATALOGO DE EMPRESAS COMO TABLA (paquete 6, 11-11-2026), la forma
 * del diseño de Sebastián. Se fue la columna «Informes base»: la API no
 * guarda informes por empresa y la tarjeta decia 0 en todas, que se lee
 * como que no tienen ninguno. Y «Ubicación» es la DIRECCION, que es lo
 * que la API guarda; region y ciudad no existen.
 */

const POR_PAGINA = 25
const COLUMNAS = "grid-cols-[minmax(220px,1.6fr)_120px_minmax(160px,1.2fr)_100px_70px_70px_150px]"
const COLUMNAS_LG = "lg:grid-cols-[minmax(220px,1.6fr)_120px_minmax(160px,1.2fr)_100px_70px_70px_150px]"

const props = defineProps({
  companies: { type: Array, default: () => [] },
  selectedCompanyId: { type: String, default: "" },
  sortKey: { type: String, default: "name" },
  sortDirection: { type: String, default: "asc" },
  canCreate: { type: Boolean, default: false },
  hayFiltro: { type: Boolean, default: false },
})

defineEmits([
  "configure-company",
  "clear-filters",
  "enter-company",
  "create-company",
  "update:sort-key",
  "update:sort-direction",
])

const pagina = ref(1)
const paginas = computed(() => Math.max(1, Math.ceil(props.companies.length / POR_PAGINA)))
const desde = computed(() => (props.companies.length ? (pagina.value - 1) * POR_PAGINA + 1 : 0))
const hasta = computed(() => Math.min(props.companies.length, pagina.value * POR_PAGINA))
const deLaPagina = computed(() => props.companies.slice(desde.value - 1, hasta.value))

watch(
  () => props.companies,
  () => {
    pagina.value = 1
  },
)

const claseDeEstado = (estado) =>
  estado === "active" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"
</script>

<style scoped>
.encabezado {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #94a3b8;
}

.estado {
  display: inline-flex;
  border-radius: 9999px;
  padding: 0.25rem 0.625rem;
  font-size: 10px;
  font-weight: 900;
}

.pagina {
  display: flex;
  height: 2rem;
  width: 2rem;
  align-items: center;
  justify-content: center;
  border-radius: 0.5rem;
  border: 1px solid #d8dee8;
  background: #fff;
  font-size: 16px;
  font-weight: 800;
  color: #102372;
}

.pagina:disabled {
  cursor: not-allowed;
  color: #cbd5e1;
}
</style>

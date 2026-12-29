<template>
  <section class="rounded-lg border border-[#dfe6f0] bg-white p-2.5 shadow-sm">
    <div
      class="grid gap-2 md:grid-cols-2"
      :class="
        hideStatus && hideCompany
          ? withDates
            ? 'xl:grid-cols-[minmax(0,1fr)_170px_240px_96px_136px]'
            : 'xl:grid-cols-[minmax(0,1fr)_190px_112px]'
          : hideStatus
            ? 'xl:grid-cols-[minmax(0,1fr)_170px_170px_112px]'
            : 'xl:grid-cols-[minmax(300px,1fr)_150px_170px_170px_112px]'
      "
    >
      <label class="group relative min-w-0">
        <span
          class="pointer-events-none absolute left-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-[#102372] transition group-focus-within:text-[#ff6600]"
        >
          <SvgIcon name="search" class="h-4 w-4" />
        </span>

        <input
          :value="searchTerm"
          type="search"
          data-prueba="bandeja-buscar"
          placeholder="Buscar alerta, activo, patente o empresa..."
          class="h-10 w-full rounded-lg border border-[#d8e0eb] bg-white pl-10 pr-3 text-[12px] font-bold text-[#172033] outline-none transition placeholder:text-[#7f93b3] hover:border-[#b9c5d6] focus:border-[#102372] focus:ring-2 focus:ring-[#102372]/10"
          @input="$emit('update:search-term', $event.target.value)"
        />
      </label>

      <!-- EL TIPO DE ALERTA (28-12-2026, funcion autorizada). -->
      <label v-if="typeOptions.length" class="alarm-filter-field">
        <span>Tipo</span>
        <select
          :value="selectedType"
          data-prueba="filtro-tipo-alerta"
          @change="$emit('update:selected-type', $event.target.value)"
        >
          <option value="all">Todos</option>
          <option v-for="option in typeOptions" :key="option.id" :value="option.id">{{ option.label }}</option>
        </select>
      </label>

      <label v-if="!hideStatus" class="alarm-filter-field">
        <span>Estado</span>
        <select
          :value="selectedStatus"
          @change="$emit('update:selected-status', $event.target.value)"
        >
          <option v-for="option in statusOptions" :key="option.id" :value="option.id">
            {{ option.label }}
          </option>
        </select>
      </label>

      <!-- La bandeja va por la empresa de la direccion: con una sola opcion,
           el selector no haria nada (lo que no funciona no aparece). -->
      <label v-if="!hideCompany" class="alarm-filter-field">
        <span>Empresa</span>
        <select
          :value="selectedCompanyId"
          @change="$emit('update:selected-company-id', $event.target.value)"
        >
          <option value="all">Todas</option>
          <option v-for="option in companyOptions" :key="option.id" :value="option.id">
            {{ option.label }}
          </option>
        </select>
      </label>

      <!--
        UN SOLO CONTROL DE FECHA (29-12-2026, pendiente alerts-0): el periodo
        resumido («Últimas 24 h», «22-12 al 29-12») y, al apretarlo, el panel con
        los atajos y Desde / Hasta. Antes eran tres columnas.
      -->
      <div v-if="withDates" ref="cajaFecha" class="relative min-w-0" @keydown.esc="panelFecha = false">
        <button
          type="button"
          class="alarm-filter-field w-full cursor-pointer text-left"
          data-prueba="bandeja-fecha-boton"
          :aria-expanded="panelFecha ? 'true' : 'false'"
          aria-haspopup="dialog"
          @click="panelFecha = !panelFecha"
        >
          <span>Fecha</span>
          <strong class="min-w-0 flex-1 truncate text-[12px] font-black text-[#172033]" data-prueba="bandeja-fecha-resumen">{{ resumenFecha }}</strong>
          <SvgIcon name="chevron-down" class="h-3.5 w-3.5 shrink-0 text-[#7f93b3]" />
        </button>
        <div
          v-show="panelFecha"
          class="absolute right-0 top-[46px] z-30 grid w-[min(300px,calc(100vw-32px))] gap-2 rounded-lg border border-[#d8e0eb] bg-white p-3 shadow-[0_12px_30px_rgba(15,23,42,0.18)]"
          role="dialog"
          aria-label="Período de las alertas"
          data-prueba="bandeja-fecha-panel"
        >
          <label class="alarm-filter-field">
            <span>Período</span>
            <select
              :value="selectedDateRange"
              data-prueba="bandeja-fecha"
              @change="$emit('update:selected-date-range', $event.target.value); panelFecha = false"
            >
              <option v-for="option in dateRangeOptions" :key="option.id" :value="option.id">
                {{ option.label }}
              </option>
            </select>
          </label>
          <!-- DESDE / HASTA (16-12-2026): dias de Chile, «Hasta» con el dia entero. -->
          <label class="alarm-filter-field">
            <span>Desde</span>
            <CampoFecha
              :model-value="fechaDesde"
              :max="fechaHasta || undefined"
              data-prueba="bandeja-desde"
              aria-label="Desde"
              @update:model-value="$emit('update:fecha-desde', $event)"
            />
          </label>
          <label class="alarm-filter-field">
            <span>Hasta</span>
            <CampoFecha
              :model-value="fechaHasta"
              :min="fechaDesde || undefined"
              data-prueba="bandeja-hasta"
              aria-label="Hasta"
              @update:model-value="$emit('update:fecha-hasta', $event)"
            />
          </label>
          <button
            type="button"
            class="h-9 rounded-lg bg-[#102372] px-3 text-[12px] font-black text-white transition hover:bg-[#ff6600]"
            data-prueba="bandeja-fecha-listo"
            @click="panelFecha = false"
          >
            Listo
          </button>
        </div>
      </div>
      <label v-else class="alarm-filter-field">
        <span>Fecha</span>
        <select
          :value="selectedDateRange"
          data-prueba="bandeja-fecha"
          @change="$emit('update:selected-date-range', $event.target.value)"
        >
          <option v-for="option in dateRangeOptions" :key="option.id" :value="option.id">
            {{ option.label }}
          </option>
        </select>
      </label>

      <button
        type="button"
        class="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#d8e0eb] bg-white px-3 text-[12px] font-black text-[#102372] transition hover:border-[#ff6600] hover:text-[#ff6600]"
        @click="$emit('clear-filters')"
      >
        <SvgIcon name="filter-clear" class="h-[18px] w-[18px]" />
        Limpiar
      </button>

      <button
        v-if="withExport"
        type="button"
        class="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#102372] px-3 text-[12px] font-black text-white transition hover:bg-[#ff6600] disabled:cursor-not-allowed disabled:bg-slate-300"
        data-prueba="bandeja-exportar"
        :disabled="exporting || !canExport"
        :title="canExport ? 'Las alertas que muestra el filtro, en Excel' : 'No hay alertas para exportar'"
        @click="$emit('export')"
      >
        {{ exporting ? "Generando…" : "Exportar Excel" }}
      </button>
    </div>
    <p v-if="dateError" class="mt-1.5 text-[11px] font-bold text-[#b32e2e]" role="alert" data-prueba="bandeja-error-fecha">{{ dateError }}</p>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue"

import CampoFecha from "../ui/CampoFecha.vue"
import SvgIcon from "../icons/SvgIcon.vue"
import { diaChileno } from "../../utils/bandeja/periodoDeLaBandeja.js"

const props = defineProps({
  hideStatus: { type: Boolean, default: false },
  hideCompany: { type: Boolean, default: false },
  searchTerm: {
    type: String,
    default: "",
  },
  typeOptions: { type: Array, default: () => [] },
  selectedType: { type: String, default: "all" },
  selectedStatus: {
    type: String,
    default: "all",
  },
  selectedCompanyId: {
    type: String,
    default: "all",
  },
  selectedDateRange: {
    type: String,
    default: "all",
  },
  statusOptions: {
    type: Array,
    default: () => [],
  },
  companyOptions: {
    type: Array,
    default: () => [],
  },
  dateRangeOptions: {
    type: Array,
    default: () => [],
  },
  withDates: { type: Boolean, default: false },
  fechaDesde: { type: String, default: "" },
  fechaHasta: { type: String, default: "" },
  dateError: { type: String, default: "" },
  withExport: { type: Boolean, default: false },
  exporting: { type: Boolean, default: false },
  canExport: { type: Boolean, default: true },
})

defineEmits([
  "update:selected-type",
  "update:search-term",
  "update:selected-status",
  "update:selected-company-id",
  "update:selected-date-range",
  "update:fecha-desde",
  "update:fecha-hasta",
  "clear-filters",
  "export",
])

const panelFecha = ref(false)
const cajaFecha = ref(null)
const corta = (dia) => diaChileno(dia).slice(0, 5)
const resumenFecha = computed(() => {
  const atajo = props.dateRangeOptions.find((o) => o.id === props.selectedDateRange)
  if (atajo && props.selectedDateRange !== "personalizado") return atajo.label
  const { fechaDesde: d, fechaHasta: h } = props
  if (d && h) return d === h ? diaChileno(d) : `${corta(d)} al ${corta(h)}`
  if (d) return `Desde ${diaChileno(d)}`
  if (h) return `Hasta ${diaChileno(h)}`
  return "Todas"
})
// Un clic afuera lo cierra; el calendario flotante vive en otra parte de la
// pagina (la capa superior) y cuenta como adentro.
const alPulsar = (e) => {
  if (!panelFecha.value) return
  const t = e.target
  if (cajaFecha.value?.contains(t) || (t instanceof Element && t.closest("[data-prueba='calendario']"))) return
  panelFecha.value = false
}
onMounted(() => document.addEventListener("pointerdown", alPulsar, true))
onBeforeUnmount(() => document.removeEventListener("pointerdown", alPulsar, true))
</script>

<style scoped>
.alarm-filter-field {
  display: flex;
  min-width: 0;
  height: 2.5rem;
  align-items: center;
  gap: 0.5rem;
  border-radius: 0.5rem;
  border: 1px solid #d8e0eb;
  background: #ffffff;
  padding: 0 0.625rem;
}

.alarm-filter-field > span {
  flex-shrink: 0;
  font-size: 0.6875rem;
  font-weight: 900;
  color: #5f7396;
}

.alarm-filter-field > input {
  min-width: 0;
  flex: 1;
  border: 0;
  background: transparent;
  font-size: 0.75rem;
  font-weight: 800;
  color: #102372;
  outline: none;
}

.alarm-filter-field > select {
  min-width: 0;
  flex: 1;
  border: 0;
  background: transparent;
  font-size: 0.75rem;
  font-weight: 900;
  color: #102372;
  outline: none;
}
</style>

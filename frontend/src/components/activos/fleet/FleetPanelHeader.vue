<template>
  <div class="shrink-0 border-b border-[#d8dee8] bg-white px-3 py-3">
    <!--
      LA TIRA DE SOLAPAS vive en `ui/SegmentedTabs.vue` desde el
      20-10-2026: estaba copiada aca, en Configuracion y en Mantenciones,
      y las tres se veian distinto. Lo unico que queda de Flota es lo que
      es de Flota: el ICONO de cada seccion y el ORDEN, que se puede
      arrastrar.
    -->
    <SegmentedTabs
      :items="orderedSections"
      :active="activeSection"
      reordenable
      @select="selectSection"
      @reorder="reorderSections"
    >
      <template #icono="{ item }">
        <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" aria-hidden="true">
          <path
            v-if="item.key === 'activos'"
            d="M4.75 16.5h14.5M6.75 16.5l1.15-5.75A2.25 2.25 0 0 1 10.1 9h3.8a2.25 2.25 0 0 1 2.2 1.75l1.15 5.75M7.25 16.5v1.25M16.75 16.5v1.25M9 12.25h6"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          />

          <path
            v-else-if="item.key === 'reportes'"
            d="M4 19V5m0 14h16M8 15v-4m4 4V7m4 8V9"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          />

          <path
            v-else-if="item.key === 'itinerarios'"
            d="M6.5 6.75h.01M17.5 17.25h.01M8.75 6.75h3.1c2.35 0 4.25 1.9 4.25 4.25s-1.9 4.25-4.25 4.25H10.5M6.5 4.5a2.25 2.25 0 1 1 0 4.5 2.25 2.25 0 0 1 0-4.5ZM17.5 15a2.25 2.25 0 1 1 0 4.5 2.25 2.25 0 0 1 0-4.5Z"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          />

          <!--
            Geocercas es el ultimo caso y va como `v-else`: el icono
            generico que habia aca lo compartian las cuatro solapas de
            configuracion, y por debajo del ancho donde se esconden los
            rotulos eso dejaba cuatro solapas con el MISMO dibujo. Se
            fueron al menu el 20-10-2026 y con ellas el icono que no
            decia nada.
          -->
          <path
            v-else
            d="M12 21s7-4.6 7-11.25A7 7 0 0 0 5 9.75C5 16.4 12 21 12 21ZM12 12.25a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </template>
    </SegmentedTabs>

    <!--
      El buscador y «Agregar activo» van en la misma fila, como en el
      diseño de Sebastián (10-11-2026); lo demas baja de linea en vez de
      salirse. El buscador no baja de 150 px: mas angosto no se lee lo
      que se escribe.
    -->
    <div
      v-if="canShowSearchActions"
      class="mt-3 flex flex-wrap items-center gap-2 @max-md/panel:gap-1.5"
    >
      <div class="relative min-w-[150px] flex-1">
        <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">
          <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" aria-hidden="true">
            <path
              d="m20 20-4.35-4.35M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
            />
          </svg>
        </span>

        <input
          :value="search"
          type="text"
          :placeholder="searchPlaceholder"
          class="h-[36px] w-full rounded-lg border border-[#d8dee8] bg-white pl-9 text-[12px] font-semibold text-[#172033] outline-none placeholder:text-slate-400 focus:border-[#FF6600] focus:ring-2 focus:ring-[#FF6600]/10"
          :class="search && coincidencias !== null ? 'pr-16' : 'pr-8'"
          data-prueba="buscador-flota"
          @input="$emit('search-input', $event)"
        />

        <!-- Cuantos coinciden con lo escrito (14-12-2026). -->
        <span
          v-if="search && coincidencias !== null"
          data-prueba="busqueda-coincidencias"
          class="pointer-events-none absolute right-8 top-1/2 -translate-y-1/2 rounded-md bg-[#eef2f7] px-1.5 py-0.5 text-[10px] font-black text-[#102372]"
          :title="`${coincidencias} ${coincidencias === 1 ? 'activo coincide' : 'activos coinciden'}`"
          :aria-label="`${coincidencias} ${coincidencias === 1 ? 'activo coincide' : 'activos coinciden'}`"
        >{{ coincidencias }}</span>

        <button
          v-if="search"
          type="button"
          class="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-base leading-none text-slate-400 transition hover:text-[#FF6600]"
          @click="$emit('clear-search')"
        >
          &times;
        </button>
      </div>

      <!--
        De que periodo hablan Consumo y Eficiencia. Va al lado de las
        columnas y no escondido en un menu: un rendimiento de treinta
        dias leido como si fuera el de hoy es otro dato con el mismo
        aspecto.
      -->
      <label
        v-if="activeSection === 'activos' && showFuelPeriod"
        class="flex h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-[#d8dee8] bg-white px-2 text-[10px] font-black text-[#102372]"
        title="Período de Consumo y Eficiencia"
      >
        <span class="text-slate-400">Consumo</span>

        <select
          :value="fuelPeriodId"
          class="h-full cursor-pointer bg-transparent text-[10px] font-black text-[#102372] outline-none"
          @change="$emit('update:fuel-period-id', $event.target.value)"
        >
          <option v-for="periodo in fuelPeriods" :key="periodo.id" :value="periodo.id">
            {{ periodo.label }}
          </option>
        </select>
      </label>

      <button
        v-if="activeSection === 'activos' && sortColumnKey"
        type="button"
        class="flex h-[36px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#FF6600]/30 bg-[#fff7ed] px-3 text-[10px] font-black text-[#FF6600] transition hover:border-[#FF6600] hover:bg-white"
        title="Limpiar ordenamiento"
        @click="$emit('clear-sort')"
      >
        Limpiar orden
      </button>

      <button
        v-if="activeSection === 'activos' && canCreateAssets"
        type="button"
        class="flex h-[36px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#102372]/20 bg-[#102372] px-3 text-[10px] font-black text-white shadow-sm transition hover:border-[#FF6600] hover:bg-[#0c1b59]"
        title="Agregar activo"
        @click="$emit('open-add-activo')"
      >
        <svg viewBox="0 0 24 24" class="h-4 w-4 shrink-0" fill="none" aria-hidden="true">
          <path
            d="M12 5v14M5 12h14"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
          />
        </svg>

        <span class="whitespace-nowrap"> Agregar activo </span>
      </button>

      <!-- PANTALLA COMPLETA (28-12-2026, funcion autorizada «h»): la tabla
           ocupa todo el ancho y el mapa se esconde; Esc o el mismo boton vuelve. -->
      <button
        v-if="activeSection === 'activos'"
        type="button"
        class="flex h-[36px] w-[36px] shrink-0 cursor-pointer items-center justify-center rounded-lg border transition"
        :class="tablaCompleta ? 'border-[#FF6600] bg-[#fff7ed] text-[#FF6600]' : 'border-[#d8dee8] bg-white text-[#102372] hover:border-[#FF6600] hover:text-[#FF6600]'"
        :title="tablaCompleta ? 'Salir de pantalla completa (Esc)' : 'Tabla en pantalla completa'"
        :aria-label="tablaCompleta ? 'Salir de pantalla completa' : 'Tabla en pantalla completa'"
        :aria-pressed="tablaCompleta"
        data-prueba="tabla-completa"
        @click="$emit('alternar-tabla-completa')"
      >
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path v-if="!tablaCompleta" d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          <path v-else d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
        </svg>
      </button>

      <ColumnVisibilityMenu
        v-if="activeSection === 'activos'"
        :is-open="showColumns"
        :posicion="posicionColumnas"
        :visible-columns="visibleColumns"
        :configurable-columns="configurableColumns"
        :filtered-configurable-columns="filteredConfigurableColumns"
        :visible-column-keys="visibleColumnKeys"
        :search="columnSearch"
        @toggle="$emit('toggle-columns')"
        @reset="$emit('reset-columns')"
        @tidy="$emit('tidy-columns')"
        @update-search="$emit('update-column-search', $event)"
        @toggle-column="$emit('toggle-column-key', $event)"
      />
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from "vue"
import ColumnVisibilityMenu from "../../ui/ColumnVisibilityMenu.vue"
import SegmentedTabs from "../../ui/SegmentedTabs.vue"

const props = defineProps({
  posicionColumnas: { type: Object, default: null },
  tablaCompleta: { type: Boolean, default: false },
  activeSection: {
    type: String,
    required: true,
  },
  sections: {
    type: Array,
    default: () => [],
  },
  search: {
    type: String,
    default: "",
  },
  // Cuantos activos deja la busqueda; null cuando no aplica (14-12-2026).
  coincidencias: {
    type: Number,
    default: null,
  },
  searchPlaceholder: {
    type: String,
    default: "",
  },
  sortColumnKey: {
    type: String,
    default: null,
  },
  canCreateAssets: {
    type: Boolean,
    default: false,
  },
  showColumns: {
    type: Boolean,
    default: false,
  },
  visibleColumns: {
    type: Array,
    default: () => [],
  },
  configurableColumns: {
    type: Array,
    default: () => [],
  },
  filteredConfigurableColumns: {
    type: Array,
    default: () => [],
  },
  visibleColumnKeys: {
    type: Array,
    default: () => [],
  },
  columnSearch: {
    type: String,
    default: "",
  },
  fuelPeriodId: {
    type: String,
    default: "hoy",
  },
  fuelPeriods: {
    type: Array,
    default: () => [],
  },
  /* Solo si alguna de las columnas del periodo esta encendida. */
  showFuelPeriod: {
    type: Boolean,
    default: false,
  },
  showSearchActions: {
    type: Boolean,
    default: true,
  },
})

const emit = defineEmits([
  "set-section",
  "search-input",
  "clear-search",
  "clear-sort",
  "open-add-activo",
  "toggle-columns",
  "reset-columns",
  "tidy-columns",
  "update-column-search",
  "toggle-column-key",
  "update:fuel-period-id",
  "alternar-tabla-completa",
])

const sectionOrder = ref([])

watch(
  () => props.sections.map((section) => section.key).join("|"),
  () => {
    const sectionKeys = props.sections.map((section) => section.key)

    sectionOrder.value = [
      ...sectionOrder.value.filter((key) => sectionKeys.includes(key)),
      ...sectionKeys.filter((key) => !sectionOrder.value.includes(key)),
    ]
  },
  { immediate: true },
)

const orderedSections = computed(() => {
  const sectionMap = new Map(props.sections.map((section) => [section.key, section]))

  return sectionOrder.value.map((key) => sectionMap.get(key)).filter(Boolean)
})

const canShowSearchActions = computed(() => {
  return props.showSearchActions && props.activeSection !== "itinerarios"
})

const reorderSections = (fromKey, toKey) => {
  const nextOrder = [...sectionOrder.value]
  const fromIndex = nextOrder.indexOf(fromKey)
  const toIndex = nextOrder.indexOf(toKey)

  if (fromIndex < 0 || toIndex < 0) return

  nextOrder.splice(fromIndex, 1)
  nextOrder.splice(toIndex, 0, fromKey)

  sectionOrder.value = nextOrder
}

const selectSection = (sectionKey) => {
  emit("set-section", sectionKey)
}
</script>

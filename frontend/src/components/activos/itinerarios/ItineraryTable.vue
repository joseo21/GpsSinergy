<template>
  <section
    class="flex min-h-0 flex-col overflow-hidden rounded-xl border border-[#d8dee8] bg-white shadow-sm"
  >
    <div
      class="flex items-center justify-between gap-2 border-b border-[#edf0f5] px-3 py-2.5 @max-md/panel:flex-col @max-md/panel:items-stretch"
    >
      <div class="flex min-w-0 items-center gap-2">
        <p class="shrink-0 text-[11px] font-black text-[#102372]">Eventos del recorrido</p>

        <span class="h-4 w-px shrink-0 bg-[#edf0f5]"></span>

        <p v-if="rows.length" class="min-w-0 truncate text-[10px] font-semibold text-slate-500">
          {{ paginationStart }}-{{ paginationEnd }} de {{ totalItems }} GPS
        </p>

        <p v-else class="min-w-0 truncate text-[10px] font-semibold text-slate-500">
          0 registros GPS
        </p>
      </div>

      <div class="flex shrink-0 flex-wrap items-center gap-1.5 @max-md/panel:justify-between">
        <label
          v-if="rows.length"
          class="flex h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-[#d8dee8] bg-white px-2 text-[10px] font-black"
        >
          <span class="text-slate-400">Filas</span>

          <select
            v-model.number="pageSize"
            class="h-full cursor-pointer bg-transparent text-[10px] font-black text-[#102372] outline-none"
          >
            <option v-for="option in pageSizeOptions" :key="option" :value="option">
              {{ option }}
            </option>
          </select>
        </label>

        <div v-if="rows.length" class="grid h-[36px] grid-cols-[44px_64px_44px]">
          <button
            type="button"
            class="cursor-pointer rounded-l-lg border border-[#d8dee8] bg-white text-[10px] font-black text-[#102372] transition hover:border-[#FF6600] hover:text-[#FF6600] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[#d8dee8] disabled:hover:text-[#102372]"
            :disabled="currentPage <= 1"
            @click="goToPreviousPage"
          >
            Ant.
          </button>

          <span
            class="flex items-center justify-center border-y border-[#d8dee8] bg-white px-1 text-[10px] font-black text-[#102372]"
          >
            {{ currentPage }}/{{ totalPages }}
          </span>

          <button
            type="button"
            class="cursor-pointer rounded-r-lg border border-[#d8dee8] bg-white text-[10px] font-black text-[#102372] transition hover:border-[#FF6600] hover:text-[#FF6600] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-[#d8dee8] disabled:hover:text-[#102372]"
            :disabled="currentPage >= totalPages"
            @click="goToNextPage"
          >
            Sig.
          </button>
        </div>

        <button
          v-if="hasCustomSort"
          type="button"
          class="h-[36px] shrink-0 cursor-pointer rounded-lg border border-[#FF6600]/30 bg-[#fff7ed] px-2.5 text-[10px] font-black text-[#FF6600] transition hover:border-[#FF6600] hover:bg-white"
          title="Volver a mostrar los ultimos reportes primero"
          @click="resetSort"
        >
          Orden
        </button>

        <!-- La fecha y hora del itinerario (30-12-2026, be43e51b). -->
        <slot name="barra" />

        <!-- GRÁFICOS Y PANTALLA COMPLETA EN LA BARRA (29-12-2026, Itinerarios). -->
        <button
          type="button"
          class="relative flex h-[36px] min-w-[36px] shrink-0 cursor-pointer items-center justify-center gap-1 rounded-lg border px-2 text-[10px] font-black transition"
          :class="cantidadGraficos ? 'border-[#FF6600]/40 bg-[#fff7ed] text-[#FF6600]' : 'border-[#d8dee8] bg-[#f8fafc] text-[#102372] hover:bg-white hover:text-[#FF6600]'"
          :title="`Gráficos (${cantidadGraficos}/${maxGraficos})`"
          :aria-label="`Gráficos (${cantidadGraficos}/${maxGraficos})`"
          data-prueba="boton-graficos"
          @pointerdown.stop
          @click.stop="$emit('graficos', $event.currentTarget.getBoundingClientRect())"
        >
          <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path d="M4 19h16M7 16V10M12 16V6M17 16v-4" />
          </svg>
          <span v-if="cantidadGraficos" data-prueba="cuenta-graficos">{{ cantidadGraficos }}/{{ maxGraficos }}</span>
        </button>

        <button
          type="button"
          class="flex h-[36px] w-[36px] shrink-0 cursor-pointer items-center justify-center rounded-lg border transition"
          :class="tablaCompleta ? 'border-[#FF6600] bg-[#fff7ed] text-[#FF6600]' : 'border-[#d8dee8] bg-[#f8fafc] text-[#102372] hover:bg-white hover:text-[#FF6600]'"
          :title="tablaCompleta ? 'Salir de pantalla completa (Esc)' : 'Tabla en pantalla completa'"
          :aria-label="tablaCompleta ? 'Salir de pantalla completa' : 'Tabla en pantalla completa'"
          :aria-pressed="tablaCompleta"
          data-prueba="tabla-completa"
          @click="$emit('pantalla-completa')"
        >
          <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path v-if="!tablaCompleta" d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
            <path v-else d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
          </svg>
        </button>

        <ColumnVisibilityMenu
          :is-open="showColumns"
          :posicion="posicionColumnas"
          :visible-columns="visibleColumns"
          :configurable-columns="configurableColumns"
          :filtered-configurable-columns="filteredConfigurableColumns"
          :visible-column-keys="visibleColumnKeys"
          :search="columnSearch"
          title="Columnas de itinerario"
          button-title="Configurar columnas de itinerario"
          @toggle="posicionColumnas = null; showColumns = !showColumns"
          puede-seleccionar-todas
          @select-all="selectAllColumns"
          @reset="resetColumns"
          @tidy="tidyColumns"
          @update-search="columnSearch = $event"
          @toggle-column="toggleColumnKey"
        />
      </div>
    </div>

    <div
      v-if="hasHeavyItinerary"
      class="border-b border-[#FF6600]/20 bg-[#fff7ed] px-3 py-2 text-[10px] font-bold text-[#FF6600]"
    >
      Mostrando muchos registros GPS. Usa filtros o un rango de fechas más corto para mejorar el
      rendimiento.
    </div>

    <div
      v-if="!rows.length"
      class="flex min-h-[220px] flex-col items-center justify-center p-6 text-center"
    >
      <p class="text-[13px] font-black text-[#172033]">Sin registros para mostrar</p>

      <p class="mt-1 max-w-[320px] text-[11px] font-semibold text-slate-500">
        Busca una patente o dispositivo y selecciona un rango de fechas.
      </p>
    </div>

    <!--
      EN PANTALLAS ANGOSTAS, TARJETAS (20-11-2026, su diseño): debajo de
      1.024 px una tarjeta por reporte GPS, con la hora, el estado y los
      datos principales, en vez de una tabla que se desplaza de costado.
      La alerta conserva su banda en el lugar cronologico y la veta en los
      reportes de su tramo, igual que en la tabla.
    -->
    <div
      v-if="rows.length"
      class="min-h-0 overflow-auto lg:hidden"
      :class="llenar ? 'flex-1' : 'max-h-[360px]'"
      data-prueba="itinerario-tarjetas"
    >
      <div class="grid gap-2 p-2">
        <template v-for="tarjeta in mobileRows" :key="tarjeta.key">
          <button
            v-if="alertaQueEmpieza(tarjeta.index)"
            type="button"
            :data-prueba="`banda-alerta-${alertaQueEmpieza(tarjeta.index).id}`"
            class="cursor-pointer rounded-lg px-3 py-2 text-left"
            :style="{
              background: pisoDeNivel(alertaQueEmpieza(tarjeta.index).nivel),
              boxShadow: `inset 4px 0 0 ${colorDeNivel(alertaQueEmpieza(tarjeta.index).nivel)}${
                String(alertaElegidaId) === String(alertaQueEmpieza(tarjeta.index).id)
                  ? ', inset 0 0 0 2px #102372'
                  : ''
              }`,
            }"
            @click="$emit('select-alerta', alertaQueEmpieza(tarjeta.index).id)"
          >
            <span class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span
                class="rounded px-1.5 py-0.5 text-[8.5px] font-black uppercase tracking-[0.06em] text-white"
                :style="{ background: colorDeNivel(alertaQueEmpieza(tarjeta.index).nivel) }"
              >
                {{ alertaQueEmpieza(tarjeta.index).nivel }}
              </span>
              <span class="text-[11px] font-black text-[#172033]">
                {{ tituloDeAlerta(alertaQueEmpieza(tarjeta.index)) }}
              </span>
              <span class="text-[10px] font-bold text-slate-600">
                {{ detalleDeAlerta(alertaQueEmpieza(tarjeta.index)) }}
              </span>
            </span>
          </button>

          <article
            role="button"
            tabindex="0"
            class="rounded-lg border bg-white p-3 text-left shadow-sm transition hover:border-[#FF6600]/40 hover:bg-[#fffaf6]"
            :class="
              selectedPointId === tarjeta.source.id
                ? 'border-[#FF6600] ring-2 ring-[#FF6600]/10'
                : 'border-[#d8dee8]'
            "
            :style="vetaDeLaFila(tarjeta.index)"
            @click="$emit('select-point', tarjeta.source)"
            @keydown.enter.prevent="$emit('select-point', tarjeta.source)"
            @keydown.space.prevent="$emit('select-point', tarjeta.source)"
          >
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="truncate text-[13px] font-black text-[#102372]">
                  {{ tarjeta.title }}
                </p>

                <p class="mt-0.5 truncate text-[10px] font-semibold text-slate-500">
                  {{ tarjeta.subtitle }}
                </p>
              </div>

              <span
                class="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black"
                :class="getMobileStatusClass(tarjeta.source.status)"
              >
                {{ statusLabel(tarjeta.source.status) }}
              </span>
            </div>

            <dl class="mt-3 grid grid-cols-2 gap-2 border-t border-[#edf0f5] pt-3">
              <div v-for="cell in tarjeta.cells" :key="cell.column.key" class="min-w-0">
                <dt class="truncate text-[9px] font-black uppercase tracking-[0.08em] text-slate-400">
                  {{ cell.column.label }}
                </dt>

                <dd
                  v-if="cell.column.key === 'address' && geocercaDeFila(tarjeta.source)"
                  class="mt-0.5 min-w-0 text-[11px] font-bold text-slate-700"
                  :title="`${geocercaDeFila(tarjeta.source)} · ${cell.value}`"
                >
                  <span class="block truncate" data-prueba="itinerario-geocerca">{{ geocercaDeFila(tarjeta.source) }}</span>
                  <span class="block truncate text-[10px] text-slate-400">{{ cell.value }}</span>
                </dd>
                <dd v-else class="mt-0.5 truncate text-[11px] font-bold text-slate-700" :title="cell.value">
                  {{ cell.value }}
                </dd>
              </div>
            </dl>
          </article>
        </template>
      </div>
    </div>

    <div v-if="rows.length" class="hidden min-h-0 overflow-auto lg:block" :class="llenar ? 'flex-1' : 'max-h-[420px]'">
      <table
        class="w-full table-fixed border-collapse text-left text-[11px]"
        :style="{ minWidth: minTableWidth }"
      >
        <colgroup>
          <col
            v-for="column in visibleColumns"
            :key="column.key"
            :style="columnWidthStyle(column)"
          />
        </colgroup>

        <thead class="sticky top-0 z-10 bg-[#102372] text-[10px] uppercase text-white">
          <tr>
            <th
              v-for="column in visibleColumns"
              :key="column.key"
              draggable="true"
              class="group relative border-b border-[#0c1b59] px-3 py-2 font-black"
              :class="column.align === 'right' ? 'text-right' : 'text-left'"
              @dragstart="handleColumnDragStart($event, column.key)"
              @dragover.prevent
              @drop="handleColumnDrop(column.key)"
              @dragend="handleColumnDragEnd"
              @contextmenu.prevent="abrirColumnasEn({ x: $event.clientX, y: $event.clientY })"
              @pointerdown="pulsacion.empezar($event)"
              @pointermove="pulsacion.mover($event)"
              @pointerup="pulsacion.cancelar()"
              @pointercancel="pulsacion.cancelar()"
            >
              <button
                type="button"
                class="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-md px-1 py-1 text-white/90 transition hover:bg-white/10 hover:text-white"
                :class="column.align === 'right' ? 'justify-end' : 'justify-start'"
                :title="`Ordenar por ${column.label}`"
                @click="toggleSort(column.key)"
                @contextmenu.stop.prevent="abrirColumnasEn({ x: $event.clientX, y: $event.clientY })"
              >
                <span class="truncate">
                  {{ column.label }}
                </span>

                <span
                  class="flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[9px] font-black"
                  :class="
                    sortColumnKey === column.key
                      ? 'border-[#FF6600] bg-[#FF6600] text-white'
                      : 'border-white/30 bg-white/10 text-white/70'
                  "
                >
                  {{ getSortIcon(column.key) }}
                </span>
              </button>

              <span
                class="absolute right-0 top-0 h-full w-1 cursor-col-resize bg-white/0 transition group-hover:bg-[#FF6600]"
                title="Cambiar ancho de columna"
                @mousedown.stop.prevent="startColumnResize($event, column)"
                @dragstart.stop.prevent
              ></span>
            </th>
          </tr>
        </thead>

        <tbody>
          <template
            v-for="(row, rowIndex) in paginatedRowsWithAddresses"
            :key="getRowKey(row, paginationStart + rowIndex)"
          >
            <!--
              LA ALERTA, EN SU LUGAR CRONOLOGICO.
              Una fila propia antes del primer reporte de su tramo, no una
              columna ni un icono: la alerta no es un atributo de un punto,
              es un hecho que abarca varios. Y los reportes de adentro
              quedan MARCADOS con una veta, no colapsados: el itinerario es
              un registro, y esconder sus filas detras de un desplegable es
              lo que hace que nadie las mire.
            -->
            <tr
              v-if="alertaQueEmpieza(rowIndex)"
              :data-prueba="`banda-alerta-${alertaQueEmpieza(rowIndex).id}`"
              class="cursor-pointer transition"
              :style="{
                background: pisoDeNivel(alertaQueEmpieza(rowIndex).nivel),
                boxShadow: `inset 4px 0 0 ${colorDeNivel(alertaQueEmpieza(rowIndex).nivel)}${
                  String(alertaElegidaId) === String(alertaQueEmpieza(rowIndex).id)
                    ? ', inset 0 0 0 2px #102372'
                    : ''
                }`,
              }"
              @click="$emit('select-alerta', alertaQueEmpieza(rowIndex).id)"
            >
              <td :colspan="visibleColumns.length" class="px-3 py-2">
                <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span
                    class="rounded px-1.5 py-0.5 text-[8.5px] font-black uppercase tracking-[0.06em] text-white"
                    :style="{ background: colorDeNivel(alertaQueEmpieza(rowIndex).nivel) }"
                  >
                    {{ alertaQueEmpieza(rowIndex).nivel }}
                  </span>

                  <span class="text-[11px] font-black text-[#172033]">
                    {{ tituloDeAlerta(alertaQueEmpieza(rowIndex)) }}
                  </span>

                  <span class="text-[10px] font-bold text-slate-600">
                    {{ detalleDeAlerta(alertaQueEmpieza(rowIndex)) }}
                  </span>

                  <span
                    class="ml-auto text-[9px] font-black uppercase tracking-[0.05em] text-[#102372]"
                  >
                    Ver en el mapa
                  </span>
                </div>
              </td>
            </tr>

            <tr
              class="cursor-pointer border-b border-[#edf0f5] transition hover:bg-[#fff7ed]"
              :class="selectedPointId === row.id ? 'bg-[#fff7ed]' : 'bg-white'"
              :style="vetaDeLaFila(rowIndex)"
              @click="$emit('select-point', row)"
            >
            <td
              v-for="column in visibleColumns"
              :key="column.key"
              class="truncate px-3 py-2"
              :class="getCellClass(row, column)"
              :title="getCellTitle(row, column)"
            >
              <template v-if="column.key === 'timestamp'">
                <span class="whitespace-nowrap font-black text-[#172033]">
                  {{ getRowTimeLabel(row) }}
                </span>
              </template>

              <template v-else-if="column.key === 'status'">
                <span
                  class="inline-flex max-w-full rounded-full px-2 py-0.5 text-[10px] font-black"
                  :class="
                    row.status === 'moving'
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-[#fff3eb] text-[#FF6600]'
                  "
                >
                  <span class="truncate">
                    {{ statusLabel(row.status) }}
                  </span>
                </span>
              </template>

              <!--
                Encendido con la misma pildora que Estado: son dos hechos
                del mismo tipo -- el vehiculo esta asi ahora -- y leerlos
                con formas distintas obliga a frenar en cada columna.
              -->
              <template v-else-if="column.key === 'ignition'">
                <span
                  class="inline-flex max-w-full rounded-full px-2 py-0.5 text-[10px] font-black"
                  :class="
                    esEncendido(row) ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                  "
                >
                  <span class="truncate">
                    {{ getCellValue(row, column) }}
                  </span>
                </span>
              </template>

              <template v-else-if="column.key === 'address'">
                <!-- Dentro de una geocerca: su nombre, y la direccion debajo en gris. -->
                <template v-if="geocercaDeFila(row)">
                  <p class="line-clamp-1 font-semibold text-slate-700" data-prueba="itinerario-geocerca">
                    {{ geocercaDeFila(row) }}
                  </p>
                  <p class="mt-0.5 truncate text-[10px] font-bold text-slate-400">
                    {{ row.address || "Sin direccion" }} · {{ row.event || "Reporte GPS" }}
                  </p>
                </template>
                <template v-else>
                  <p class="line-clamp-1 font-semibold text-slate-600">
                    {{ row.address || "Sin direccion" }}
                  </p>

                  <p class="mt-0.5 truncate text-[10px] font-bold text-slate-400">
                    {{ row.event || "Reporte GPS" }}
                  </p>
                </template>
              </template>

              <template v-else-if="column.key === 'accumulatedDistanceKm'">
                <span class="whitespace-nowrap font-black text-[#102372]">
                  {{ row.accumulatedDistanceLabel || "0,0 km" }}
                </span>
              </template>

              <template v-else>
                <span class="block truncate font-semibold text-slate-600">
                  {{ getCellValue(row, column) }}
                </span>
              </template>
            </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>

    <div
      v-if="rows.length && shouldResolveAddresses"
      class="border-t border-[#edf0f5] bg-[#f8fafc] px-3 py-1.5 text-[9px] font-bold text-slate-400"
    >
      {{ reverseGeocodingAttribution }}
    </div>
  </section>
</template>

<script setup>
import { usePulsacionLarga } from "../../../composables/ui/usePulsacionLarga.js"
import { computed, onBeforeUnmount, onMounted, ref } from "vue"
import { useReverseGeocodedRows } from "../../../composables/location/useReverseGeocodedRows.js"
import { getGeofenceLocationLabelForAsset } from "../../../utils/activos/geofenceMembershipUtils.js"
import { detalleEnPalabras } from "../../../utils/alertas/alertaTextos.js"
import { columnWidthStyle, minimumTableWidth } from "../../../utils/activos/tableColumnWidths.js"
import ColumnVisibilityMenu from "../../ui/ColumnVisibilityMenu.vue"
import { useFleetColumns } from "../../../composables/activos/fleet/useFleetColumns"
import { useItineraryTableRows } from "../../../composables/activos/itinerarios/useItineraryTableRows.js"
import { columnasDisponibles } from "../../../utils/activos/availableColumns.js"
import {
  itineraryTableColumns,
  normalizeItineraryTableText,
} from "../../../utils/activos/itineraryTableColumns.js"
import {
  analyzeReportedVariables,
  buildDeviceVariableColumns,
} from "../../../utils/activos/deviceVariableColumns.js"
import {
  cargarDefinicionesIo,
  definicionesDeModelo,
  normalizarModelo,
  useIoDefinitions,
} from "../../../services/activos/apiIoDefinitionsService.js"

const props = defineProps({
  /* Con «Usar geocerca como dirección»: las geocercas de la empresa (30-12-2026). */
  geocercas: { type: Array, default: () => [] },
  // Los botones de la barra (29-12-2026).
  cantidadGraficos: { type: Number, default: 0 },
  // Con la division del panel la tabla llena el alto que le queda.
  llenar: { type: Boolean, default: false },
  maxGraficos: { type: Number, default: 4 },
  tablaCompleta: { type: Boolean, default: false },
  rows: {
    type: Array,
    default: () => [],
  },
  selectedPointId: {
    type: [String, Number],
    default: null,
  },
  route: {
    type: Object,
    default: null,
  },
  // Las alertas del período, YA FILTRADAS por el panel: el filtro vive
  // en un solo lado o se separa del que usa el mapa.
  alertas: {
    type: Array,
    default: () => [],
  },
  alertaElegidaId: {
    type: [String, Number],
    default: "",
  },
})

// La geocerca de un punto del recorrido (solo las filas de la pagina a la vista).
const geocercaDeFila = (row) =>
  props.geocercas.length ? getGeofenceLocationLabelForAsset({ lat: row.lat, lng: row.lng ?? row.lon }, props.geocercas) : ""

defineEmits(["select-point", "select-alerta", "graficos", "pantalla-completa"])

const showColumns = ref(false)
// Clic derecho en el encabezado o mantener presionado (29-12-2026).
const posicionColumnas = ref(null)
const abrirColumnasEn = (punto) => {
  posicionColumnas.value = punto
  showColumns.value = true
}
const pulsacion = usePulsacionLarga(abrirColumnasEn)
const draggedColumnKey = ref("")

// El catalogo de variables se pide una vez y queda cacheado en el
// servicio; sin el, el selector solo puede ofrecer los campos derivados.
const { definiciones: ioDefinitions } = useIoDefinitions()

onMounted(() => {
  cargarDefinicionesIo()
})

/** Modelos de equipo presentes en las filas cargadas. */
const trackerModels = computed(() => {
  return Array.from(
    new Set(props.rows.map((row) => normalizarModelo(row?.assetTrackerModel)).filter(Boolean)),
  )
})

const reportedVariables = computed(() => {
  const { presentes, utiles } = analyzeReportedVariables(props.rows)

  // Con una sola fila todo parece constante, asi que ahi no se filtra:
  // el criterio necesita al menos dos puntos para significar algo.
  return props.rows.length > 1 ? utiles : presentes
})

/**
 * El filtro por modelo importa aunque despues se filtre por lo reportado:
 * una misma variable puede traer unidades distintas segun el equipo
 * (battery_current viene en A en el FMC130 y en mA en el FMC650), asi que
 * tomar la definicion del modelo equivocado etiquetaria mal la columna.
 *
 * Si no se pudo determinar el modelo se cae al catalogo completo
 * deduplicado por nombre; como igual solo sobreviven las variables que
 * los equipos reportaron, la lista sigue siendo corta.
 */
const deviceVariableDefinitions = computed(() => {
  const modelos = trackerModels.value
  const porModelo = modelos.flatMap((modelo) => definicionesDeModelo(modelo))
  const fuente = porModelo.length
    ? porModelo
    : ioDefinitions.value.filter((definicion) => !definicion.column)

  const porNombre = new Map()

  fuente.forEach((definicion) => {
    const previa = porNombre.get(definicion.name)

    if (!previa) {
      porNombre.set(definicion.name, definicion)
      return
    }

    // Misma variable con unidad distinta entre los modelos seleccionados
    // (battery_current es A en el FMC130 y mA en el FMC650). Quedarse con
    // la primera etiquetaria mal la mitad de las filas, asi que se
    // muestra sin unidad antes que con una equivocada.
    if (previa.unit !== definicion.unit) {
      porNombre.set(definicion.name, { ...previa, unit: null })
    }
  })

  return Array.from(porNombre.values())
})

const deviceVariableColumns = computed(() => {
  return buildDeviceVariableColumns({
    definitions: deviceVariableDefinitions.value,
    presentes: reportedVariables.value,
  })
})

/*
 * Solo las columnas que ESTE equipo reporta en ESTE periodo.
 *
 * El selector ofrecia las treinta y una a cualquiera, incluidas las del
 * CAN en equipos sin CAN: se encendian y quedaban vacias. Las de
 * variables del equipo ya se filtraban asi; faltaba hacer lo mismo con
 * las fijas.
 *
 * "Fecha" es un caso aparte: con el rango en un solo dia repite lo que ya
 * dice el encabezado y ocupa ancho al pedo.
 */
/* Verde o rojo segun el valor, no segun el texto: la etiqueta puede
 * cambiar y el color tiene que seguir al dato. */
const esEncendido = (row) => {
  const valor = row?.ignition ?? row?.ignicion ?? row?.contacto

  return valor === true || valor === 1 || valor === "1"
}

// Varios dias = el periodo CONSULTADO abarca mas de uno, o las filas caen en
// dias distintos (23-12-2026: antes solo lo segundo, y una consulta de dos
// dias con los puntos en uno no mostraba la fecha).
const rangoDeVariosDias = computed(() => {
  const desde = String(props.route?.desde || "").slice(0, 10)
  const hasta = String(props.route?.hasta || "").slice(0, 10)
  if (desde && hasta && desde !== hasta) return true
  const dias = new Set(
    props.rows.map((fila) => String(fila.dateLabel || "").trim()).filter(Boolean),
  )

  return dias.size > 1
})

const columnasBaseDisponibles = computed(() => {
  return columnasDisponibles(itineraryTableColumns, {
    rows: props.rows,
    reportedVariables: reportedVariables.value,
    multiDay: rangoDeVariosDias.value,
  })
})

const allColumns = computed(() => {
  return [...columnasBaseDisponibles.value, ...deviceVariableColumns.value]
})

let resizeState = null

const {
  columnSearch,
  visibleColumnKeys,
  configurableColumns,
  filteredConfigurableColumns,
  visibleColumns,
  resetColumns,
  tidyColumns,
  selectAllColumns,
  setColumnWidth,
  moveColumn,
} = useFleetColumns({
  columns: allColumns,
  normalizeText: normalizeItineraryTableText,
})

const columnsByKey = computed(() => {
  return new Map(
    allColumns.value.map((column) => {
      return [column.key, column]
    }),
  )
})

const {
  pageSizeOptions,
  sortColumnKey,
  currentPage,
  pageSize,
  hasCustomSort,
  hasHeavyItinerary,
  totalItems,
  totalPages,
  paginationStart,
  paginationEnd,
  paginatedRows,
  statusLabel,
  toggleSort,
  resetSort,
  getSortIcon,
  getRowKey,
  getRowTimeLabel,
  getCellValue,
  getCellTitle,
  getCellClass,
  goToPreviousPage,
  goToNextPage,
} = useItineraryTableRows({
  rows: computed(() => props.rows),
  route: computed(() => props.route),
  selectedPointId: computed(() => props.selectedPointId),
  visibleColumns,
  columnsByKey,
})

/*
 * Lo que mide la tabla cuando ya no puede comprimirse mas. Depende de las
 * columnas VISIBLES: esconder Direccion tiene que bajar el minimo, o la
 * tabla seguiria pidiendo un desplazamiento que ya no hace falta.
 */
const minTableWidth = computed(() => minimumTableWidth(visibleColumns.value))

const shouldResolveAddresses = computed(() => {
  return visibleColumns.value.some((column) => column.key === "address")
})

const { rowsWithResolvedAddresses: paginatedRowsWithAddresses, reverseGeocodingAttribution } =
  useReverseGeocodedRows(paginatedRows, {
    enabled: shouldResolveAddresses,
  })

const toggleColumnKey = (columnKey) => {
  const column = columnsByKey.value.get(columnKey)

  if (!column || column.locked) return

  if (visibleColumnKeys.value.includes(columnKey)) {
    visibleColumnKeys.value = visibleColumnKeys.value.filter((key) => key !== columnKey)
    return
  }

  visibleColumnKeys.value = [...visibleColumnKeys.value, columnKey]
}

const parseColumnWidth = (value, fallback = 110) => {
  const match = String(value || "").match(/-?\d+(\.\d+)?/)
  const parsedValue = match ? Number(match[0]) : fallback

  return Number.isFinite(parsedValue) ? parsedValue : fallback
}

const handleColumnDragStart = (event, columnKey) => {
  draggedColumnKey.value = columnKey
  event.dataTransfer?.setData("text/plain", columnKey)
  event.dataTransfer?.setDragImage?.(event.currentTarget, 8, 8)
}

const handleColumnDrop = (targetColumnKey) => {
  if (!draggedColumnKey.value || draggedColumnKey.value === targetColumnKey) return

  moveColumn(draggedColumnKey.value, targetColumnKey)
  draggedColumnKey.value = ""
}

const handleColumnDragEnd = () => {
  draggedColumnKey.value = ""
}

const stopColumnResize = () => {
  if (!resizeState) return

  window.removeEventListener("mousemove", handleColumnResize)
  window.removeEventListener("mouseup", stopColumnResize)
  resizeState = null
}

const handleColumnResize = (event) => {
  if (!resizeState) return

  const nextWidth = resizeState.startWidth + event.clientX - resizeState.startX

  setColumnWidth(resizeState.columnKey, nextWidth)
}

const startColumnResize = (event, column) => {
  stopColumnResize()

  const headerCell = event.currentTarget.closest("th")

  resizeState = {
    columnKey: column.key,
    startX: event.clientX,
    startWidth: headerCell?.offsetWidth || parseColumnWidth(column.width),
  }

  window.addEventListener("mousemove", handleColumnResize)
  window.addEventListener("mouseup", stopColumnResize)
}

onBeforeUnmount(() => {
  stopColumnResize()
})

/*
 * ── LAS ALERTAS SOBRE LA SECUENCIA ─────────────────────────────────
 *
 * Se resuelven SOBRE LA PAGINA VISIBLE y no sobre las 5.000 filas: la
 * tabla pagina, y recorrer el recorrido entero en cada repintado para
 * marcar dos tramos seria trabajo que nadie pidio.
 *
 * `instanteDe` lee `timestamp`, que es lo que trae cada fila del
 * itinerario. Una fila sin instante no puede estar dentro de un tramo.
 */
const instanteDe = (fila) => {
  const t = new Date(fila?.timestamp || 0).getTime()

  return Number.isFinite(t) && t > 0 ? t : null
}

const rangosDeAlertas = computed(() => {
  return (props.alertas || [])
    .map((a) => ({
      alerta: a,
      desde: new Date(a.inicio || 0).getTime(),
      hasta: new Date(a.fin || 0).getTime(),
    }))
    .filter((r) => Number.isFinite(r.desde) && Number.isFinite(r.hasta))
    .sort((x, y) => x.desde - y.desde)
})

/*
 * LA PAGINA SE RESUELVE DE UNA VEZ, POR INDICE.
 *
 * La primera version comparaba `primera.id === fila.id` para saber cual
 * es la primera fila del tramo, y las filas de esta tabla NO TRAEN `id`
 * --`getRowKey` cae en el indice justamente por eso-- asi que
 * `undefined === undefined` daba true en todas y la banda se dibujaba
 * una vez POR FILA: diez bandas para dos alertas. Lo encontro
 * `itinerario_alertas.mjs`; leyendo el codigo se ve razonable.
 *
 * El indice siempre existe, y de paso esto recorre la pagina UNA vez en
 * vez de buscar por cada fila.
 */
const alertasDeLaPagina = computed(() => {
  const porIndice = new Map()
  const empiezaEn = new Map()

  paginatedRowsWithAddresses.value.forEach((fila, i) => {
    const t = instanteDe(fila)

    if (t === null) return

    const rango = rangosDeAlertas.value.find((r) => t >= r.desde && t <= r.hasta)

    if (!rango) return

    porIndice.set(i, rango.alerta)

    /*
     * LA BANDA SE DIBUJA EN LA PRIMERA FILA DE LA PAGINA que cae en el
     * tramo, no en la primera del tramo. Si el tramo arranca en la
     * pagina anterior, la banda se vuelve a dibujar arriba: sin eso,
     * pasar de pagina hace desaparecer la alerta de un tramo largo y las
     * filas quedan marcadas sin que nada diga por que.
     */
    if (!empiezaEn.has(rango.alerta.id)) empiezaEn.set(rango.alerta.id, i)
  })

  return { porIndice, empiezaEn }
})

/** La alerta que CONTIENE esta fila de la página, si hay alguna. */
const alertaDeLaFila = (i) => alertasDeLaPagina.value.porIndice.get(i) || null

/** La alerta cuya banda va ANTES de esta fila. */
/*
 * LAS TARJETAS (su diseño): el titulo es el activo, debajo la hora y la
 * fecha, y hasta seis datos con los de la PRIORIDAD primero. Los que ya
 * estan en el titulo o en la pildora de estado no se repiten.
 */
const MOBILE_COLUMN_PRIORITY = [
  "speed",
  "accumulatedDistanceKm",
  "address",
  "ignition",
  "gpsSatellites",
  "combustible",
]

const MOBILE_EXCLUDED_COLUMN_KEYS = new Set([
  "timestamp",
  "status",
  "assetDisplayName",
  "assetPatente",
  "assetDeviceId",
])

const getMobileStatusClass = (status) => {
  if (status === "moving") return "bg-emerald-50 text-emerald-700"
  if (status === "idle") return "bg-sky-50 text-sky-700"
  if (status === "offline") return "bg-slate-100 text-slate-500"

  return "bg-[#fff3eb] text-[#FF6600]"
}

const buildMobileCells = (row) => {
  const visibleCells = visibleColumns.value
    .filter((column) => !MOBILE_EXCLUDED_COLUMN_KEYS.has(column.key))
    .map((column) => ({
      column,
      value: getCellValue(row, column),
    }))

  const cellsByKey = new Map(visibleCells.map((cell) => [cell.column.key, cell]))
  const priorityCells = MOBILE_COLUMN_PRIORITY.map((key) => cellsByKey.get(key)).filter(Boolean)
  const fallbackCells = visibleCells.filter((cell) => {
    return !MOBILE_COLUMN_PRIORITY.includes(cell.column.key)
  })

  return [...priorityCells, ...fallbackCells].slice(0, 6)
}

const getMobileAssetLabel = (row) => {
  const assetColumn = columnsByKey.value.get("assetDisplayName")
  const plateColumn = columnsByKey.value.get("assetPatente")

  return (
    (assetColumn && getCellValue(row, assetColumn)) ||
    (plateColumn && getCellValue(row, plateColumn)) ||
    "Activo"
  )
}

const getMobileSubtitle = (row) => {
  const dateColumn = columnsByKey.value.get("dateLabel")
  const plateColumn = columnsByKey.value.get("assetPatente")
  const deviceColumn = columnsByKey.value.get("assetDeviceId")
  const subtitleParts = [
    getRowTimeLabel(row),
    dateColumn ? getCellValue(row, dateColumn) : "",
    plateColumn ? getCellValue(row, plateColumn) : "",
    deviceColumn ? getCellValue(row, deviceColumn) : "",
  ].filter((value) => value && value !== "-")

  return subtitleParts.join(" - ") || "Reporte GPS"
}

const mobileRows = computed(() => {
  return paginatedRowsWithAddresses.value.map((row, index) => {
    return {
      key: getRowKey(row, paginationStart.value + index),
      index,
      source: row,
      title: getMobileAssetLabel(row),
      subtitle: getMobileSubtitle(row),
      cells: buildMobileCells(row),
    }
  })
})

const alertaQueEmpieza = (i) => {
  const alerta = alertaDeLaFila(i)

  if (!alerta) return null

  return alertasDeLaPagina.value.empiezaEn.get(alerta.id) === i ? alerta : null
}

const COLORES_DE_NIVEL = {
  critica: "#b91c1c",
  advertencia: "#b45309",
  informativa: "#1d4ed8",
}
const PISOS_DE_NIVEL = {
  critica: "#fef2f2",
  advertencia: "#fffbeb",
  informativa: "#eff6ff",
}

const colorDeNivel = (nivel) => COLORES_DE_NIVEL[nivel] || "#475569"
const pisoDeNivel = (nivel) => PISOS_DE_NIVEL[nivel] || "#f8fafc"

/*
 * LA VETA VA COMO `box-shadow` Y NO COMO BORDE. La tabla es
 * `table-fixed` con celdas `truncate`: un `border-left` en la primera
 * celda le robaría 4 px a una columna cuyo ancho el usuario eligió, y
 * cuál es la primera columna cambia porque se pueden reordenar.
 */
const vetaDeLaFila = (i) => {
  const alerta = alertaDeLaFila(i)

  if (!alerta) return null

  return { boxShadow: `inset 4px 0 0 ${colorDeNivel(alerta.nivel)}` }
}

const tituloDeAlerta = (alerta) => {
  const d = alerta.detalle || {}

  if (alerta.tipo === "exceso_velocidad" && d.vel_max != null) {
    return `Exceso de velocidad · ${Math.round(d.vel_max)} km/h`
  }

  /*
   * UNA COMBINADA Y UN CRUCE DICEN LO SUYO, y la frase sale de
   * `alertaTextos` en vez de escribirse otra vez: la bandeja, el popup
   * del mapa y esta tabla tienen que decir lo mismo del mismo hecho, y
   * tres copias se separan solas.
   */
  if (alerta.tipo === "combinada" && Array.isArray(d.expresiones)) {
    const frase = detalleEnPalabras(alerta)

    return frase ? frase.charAt(0).toUpperCase() + frase.slice(1) : "Condición combinada"
  }

  if (alerta.tipo === "geocerca" && d.cruce) {
    const frase = detalleEnPalabras(alerta)

    return frase ? frase.charAt(0).toUpperCase() + frase.slice(1) : "Cruce de geocerca"
  }

  return alerta.reglaNombre || "Alerta"
}

const detalleDeAlerta = (alerta) => {
  const d = alerta.detalle || {}
  const partes = [alerta.reglaNombre]

  /*
   * «0 S» NO SE ESCRIBE: hay episodios instantáneos --un cruce de
   * geocerca, «cambia de valor»-- donde el inicio y el fin son el mismo
   * instante, y una duración en cero se lee como un dato que falta.
   */
  if (Number(alerta.duracionS) > 0) {
    const s = Math.round(Number(alerta.duracionS) || 0)

    partes.push(s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`)
  }
  if (d.limite_kmh != null) {
    partes.push(
      d.limite_origen === "propio"
        ? `límite ${d.limite_kmh} de la regla`
        : `límite ${d.limite_kmh}`,
    )
  }

  partes.push(
    Array.isArray(alerta.atenciones) && alerta.atenciones.length ? "atendida" : "sin atender",
  )

  return partes.filter(Boolean).join(" · ")
}

/*
 * La exportacion necesita las MISMAS columnas que se ven, y el mismo
 * valor en cada celda.
 *
 * El CSV traia nueve columnas fijas y dejaba afuera todo lo del equipo:
 * encendido, combustible, consumo, RPM, horas de motor, voltaje,
 * satelites, senal. Quien exportaba creia estar bajando la tabla y bajaba
 * un recorte.
 *
 * Las columnas viven aca -- el usuario las elige, las ordena y las
 * esconde en esta tabla -- asi que se exponen en vez de duplicar la lista
 * en el exportador, que se separaria a la primera variable nueva.
 */
defineExpose({
  visibleColumns,
  getCellValue,
})
</script>

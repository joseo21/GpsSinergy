<template>
  <div class="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-white">
    <div class="min-h-0 min-w-0 flex-1 overflow-auto">
      <!--
        `table-fixed` y no el reparto automatico del navegador: con el
        automatico el ancho de cada columna depende de su CONTENIDO, asi
        que el sobrante se repartia entre todas -- Estado y Vel. se
        estiraban sin tener nada que mostrar -- y Direccion seguia
        cortada. Con `fixed` mandan los anchos del `colgroup`: los fijos
        se respetan y el sobrante va entero a la columna `auto`.

        `min-width` es la suma de los anchos declarados: por debajo de eso
        la tabla no se comprime, aparece el desplazamiento horizontal y
        Direccion se trunca, que es lo que corresponde con el panel
        angosto.
      -->
      <!-- Si ninguna columna crece (porque se eligieron los anchos a mano), la
           tabla mide EXACTO la suma: no reparte el sobrante entre las columnas, y
           si no entra aparece el desplazamiento horizontal (fleet-0, 29-12-2026). -->
      <table
        class="table-fixed border-collapse text-[11px] text-[#172033]"
        :class="algunaCrece ? 'w-full' : ''"
        :style="algunaCrece ? { minWidth: minTableWidth } : { width: minTableWidth, minWidth: minTableWidth }"
        data-prueba="tabla-flota"
      >
        <colgroup>
          <col
            v-for="column in visibleColumns"
            :key="column.key"
            :style="columnWidthStyle(column)"
          />
        </colgroup>

        <thead class="sticky top-0 z-20 bg-[#102372]">
          <tr class="h-[34px] border-b border-[#0c1b59]">
            <th
              v-for="column in visibleColumns"
              :key="column.key"
              draggable="true"
              class="group relative whitespace-nowrap px-2 text-[10px] font-black uppercase tracking-[0.03em] text-white"
              :class="column.align === 'right' ? 'text-right' : 'text-left'"
              @dragstart="handleColumnDragStart($event, column.key)"
              @dragover.prevent
              @drop="handleColumnDrop(column.key)"
              @dragend="handleColumnDragEnd"
              @contextmenu.prevent="abrirColumnas($event)"
              @pointerdown="pulsacion.empezar($event)"
              @pointermove="pulsacion.mover($event)"
              @pointerup="pulsacion.cancelar()"
              @pointercancel="pulsacion.cancelar()"
            >
              <button
                type="button"
                draggable="true"
                class="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-md px-1 py-1 text-white/90 transition hover:bg-white/10 hover:text-white"
                :class="[
                  column.align === 'right' ? 'justify-end' : 'justify-start',
                  sortColumnKey === column.key ? 'text-white' : '',
                ]"
                :title="`Ordenar por ${column.label}`"
                @click="ordenarSiNoSeRedimensiono(column.key)"
                @contextmenu.stop.prevent="abrirColumnas($event)"
                @dragstart.stop="handleColumnDragStart($event, column.key)"
                @dragover.prevent
                @drop.stop="handleColumnDrop(column.key)"
                @dragend.stop="handleColumnDragEnd"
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

              <!--
                El asa se ve de 4 px y se agarra en 16 (el `before`), con mouse
                o con el dedo (`touch-action: none`). 14-12-2026.
              -->
              <span
                class="absolute right-0 top-0 h-full w-1 cursor-col-resize touch-none bg-white/0 transition before:absolute before:inset-y-0 before:-left-1.5 before:-right-1.5 before:content-[''] group-hover:bg-[#FF6600]"
                title="Cambiar ancho de columna"
                data-prueba="asa-columna"
                @pointerdown.stop.prevent="startColumnResize($event, column)"
                @click.stop.prevent
                @dragstart.stop.prevent
              ></span>
            </th>
          </tr>
        </thead>

        <tbody>
          <tr
            v-for="row in paginatedTableRows"
            :key="row.key"
            :data-activo-id="row.id"
            class="h-[32px] cursor-context-menu border-b border-[#edf1f5] transition hover:bg-[#f6f8fb]"
            :class="row.isSelected ? 'bg-[#fff7ed]' : 'bg-white'"
            @click.left="$emit('select', row.activo)"
            @contextmenu.prevent.stop="
              $emit('open-context-menu', { event: $event, activo: row.activo })
            "
          >
            <td
              v-for="cell in row.cells"
              :key="cell.column.key"
              class="truncate px-2"
              :class="[
                cell.column.align === 'right' ? 'text-right' : 'text-left',
                row.isSelected && cell.column.key === firstVisibleColumnKey
                  ? 'shadow-[inset_3px_0_0_#FF6600]'
                  : '',
              ]"
              :title="cell.title"
            >
              <!-- LA ETIQUETA ENTERA O SU FORMA CORTA (29-12-2026): con la columna
                   angosta dice «Nunca», nunca «Nunca …»; el globo trae la completa. -->
              <template v-if="cell.column.key === 'estado'">
                <div class="@container w-full min-w-0">
                <span
                  class="inline-flex max-w-full items-center gap-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-black"
                  :class="statusChipClass(row.activo.estado)"
                  :title="statusLabel(row.activo.estado)"
                  data-prueba="estado-activo"
                >
                  <span
                    class="h-1.5 w-1.5 shrink-0 rounded-full"
                    :class="statusDotClass(row.activo.estado)"
                  ></span>

                  <span class="hidden whitespace-nowrap @[104px]:inline" data-prueba="estado-largo">
                    {{ statusLabel(row.activo.estado) }}
                  </span>
                  <span class="whitespace-nowrap @[104px]:hidden" data-prueba="estado-corto">
                    {{ statusLabelCorto(row.activo.estado) }}
                  </span>
                </span>
                </div>
              </template>

              <!--
                Encendido con la misma pildora que Estado, igual que en
                Itinerarios: son dos hechos del mismo tipo y leerlos con
                formas distintas obliga a frenar en cada columna.
              -->
              <template v-else-if="cell.column.key === 'ignition'">
                <span
                  class="inline-flex max-w-full items-center rounded-md px-1.5 py-0.5 text-[10px] font-black"
                  :class="
                    esEncendido(row.activo)
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-rose-50 text-rose-700'
                  "
                >
                  <span class="truncate">{{ cell.value }}</span>
                </span>
              </template>

              <!-- «USAR GEOCERCA COMO DIRECCIÓN» (30-12-2026): dentro de una geocerca,
                   su nombre y debajo, en gris, la dirección real. -->
              <template v-else-if="cell.column.key === 'lastPosition' && useGeofenceLocationAddress && row.activo.geofenceName">
                <span class="block truncate text-[11px] font-semibold leading-tight text-[#172033]" data-prueba="flota-geocerca">
                  {{ row.activo.geofenceName }}
                </span>
                <span class="block truncate text-[10px] leading-tight text-slate-400">{{ cell.value }}</span>
              </template>

              <!-- El color de la antigüedad, como en el terminal: ámbar desde
                   una hora, rojo desde un día. -->
              <template v-else-if="cell.column.key === 'datosUlt'">
                <span
                  class="block truncate font-semibold"
                  :class="CLASE_DE_ANTIGUEDAD[nivelDeReporte(row.activo)]"
                  :data-antiguedad="nivelDeReporte(row.activo)"
                >
                  {{ cell.value }}
                </span>
              </template>

              <template v-else-if="cell.column.key === 'vehiculo'">
                <!-- CON ICONOS PERSONALIZADOS (30-12-2026, a864202d): el mismo dibujo
                     y color que en el mapa, delante del nombre. -->
                <span v-if="iconosPersonalizados" class="flex min-w-0 items-center gap-1.5">
                  <img :src="iconoDeFila(row.activo)" alt="" class="h-4 w-5 shrink-0 object-contain" data-prueba="flota-icono" />
                  <span class="block truncate font-black text-[#102372]">{{ cell.value }}</span>
                </span>
                <span v-else class="block truncate font-black text-[#102372]">
                  {{ cell.value }}
                </span>
              </template>

              <template v-else-if="cell.column.key === 'trackerModelLabel'">
                <span class="block truncate font-bold text-slate-700">
                  {{ cell.value }}
                </span>
              </template>

              <template v-else-if="cell.column.key === 'imei'">
                <span class="block truncate font-mono text-[10px] font-bold text-slate-600">
                  {{ cell.value }}
                </span>
              </template>

              <template v-else-if="cell.column.key === 'protocol'">
                <span
                  class="inline-flex rounded-md bg-[#eef3ff] px-1.5 py-0.5 text-[10px] font-black uppercase text-[#102372]"
                >
                  {{ cell.value }}
                </span>
              </template>

              <template v-else-if="numericDetailColumnKeys.has(cell.column.key)">
                <span class="font-bold text-slate-700">
                  {{ cell.value }}
                </span>
              </template>

              <template v-else>
                <span class="block truncate font-semibold text-slate-600">
                  {{ cell.value }}
                </span>
              </template>
            </td>
          </tr>

          <tr v-if="!activos.length">
            <td
              :colspan="visibleColumns.length || 1"
              class="px-4 py-8 text-center text-xs font-semibold text-slate-500"
            >
              No se encontraron activos.
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!--
      EL PIE EN UNA FILA (20-11-2026, su diseño): «1–50 de 104 activos ·
      Filas · ‹ 1/3 ›». Antes ocupaba dos. Debajo de 360 px de pie la
      paginacion baja a su propia fila.
    -->
    <footer
      v-if="activos.length"
      data-prueba="pie-tabla-flota"
      class="@container shrink-0 border-t border-[#d8dee8] bg-[#f8fafc] px-2 py-2"
    >
      <div class="flex items-center gap-2 @max-[360px]:flex-wrap">
        <!-- RESUMEN -->
        <div class="flex min-w-0 flex-1 items-center gap-1 whitespace-nowrap">
          <span class="text-[11px] font-black text-[#102372]">
            {{ paginationStart }}–{{ paginationEnd }}
          </span>

          <span class="text-[9px] font-semibold text-slate-400"> de </span>

          <span class="text-[11px] font-black text-[#102372]">
            {{ totalItems }}
          </span>

          <span class="text-[9px] font-semibold text-slate-500"> activos </span>

          <span
            v-if="shouldResolveAddresses"
            class="ml-1 min-w-0 truncate text-[9px] font-medium text-slate-400 @max-[520px]:hidden"
          >
            {{ reverseGeocodingAttribution }}
          </span>
        </div>

        <!-- FILAS -->
        <label class="flex shrink-0 items-center gap-1.5">
          <span class="text-[9px] font-bold text-slate-500"> Filas </span>

          <select
            v-model.number="pageSize"
            class="h-8 w-[58px] cursor-pointer rounded-lg border border-[#d8dee8] bg-white px-2 text-[11px] font-black text-[#102372] outline-none focus:border-[#FF6600] focus:ring-2 focus:ring-[#FF6600]/10"
          >
            <option v-for="option in pageSizeOptions" :key="option" :value="option">
              {{ option }}
            </option>
          </select>
        </label>

        <!-- PAGINACIÓN -->
        <div
          class="flex shrink-0 items-center gap-1 @max-[360px]:w-full @max-[360px]:justify-center"
        >
          <button
            type="button"
            :disabled="currentPage <= 1"
            aria-label="Página anterior"
            title="Página anterior"
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#d8dee8] bg-white text-[#102372] transition hover:border-[#FF6600] hover:text-[#FF6600] disabled:cursor-not-allowed disabled:text-slate-300"
            @click="goToPreviousPage"
          >
            <svg viewBox="0 0 20 20" class="h-4 w-4" fill="none">
              <path
                d="M12.5 15 7.5 10l5-5"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </button>

          <div
            class="flex h-8 min-w-[58px] shrink-0 items-center justify-center whitespace-nowrap rounded-lg border border-[#d8dee8] bg-white px-2 text-[11px] font-black text-[#102372]"
          >
            {{ currentPage }} / {{ totalPages }}
          </div>

          <button
            type="button"
            :disabled="currentPage >= totalPages"
            aria-label="Página siguiente"
            title="Página siguiente"
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#d8dee8] bg-white text-[#102372] transition hover:border-[#FF6600] hover:text-[#FF6600] disabled:cursor-not-allowed disabled:text-slate-300"
            @click="goToNextPage"
          >
            <svg viewBox="0 0 20 20" class="h-4 w-4" fill="none">
              <path
                d="m7.5 5 5 5-5 5"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
          </button>
        </div>
      </div>
    </footer>
  </div>
</template>

<script setup>
import { getAssetImageMarkerVariant } from "../../../composables/activos/map/assetMarkers/assetMarkerIcons.js"
import { iconosPersonalizados, versionDeIconos } from "../../../composables/activos/map/assetMarkers/iconosPintados.js"
// `versionDeIconos` se lee para que la fila se repinte cuando el color queda listo.
const iconoDeFila = (activo) => (versionDeIconos.value, getAssetImageMarkerVariant(activo)?.url || "")
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue"
import { usePulsacionLarga } from "../../../composables/ui/usePulsacionLarga.js"
import { useReverseGeocodedRows } from "../../../composables/location/useReverseGeocodedRows.js"
import { withGeofenceLocationAddress } from "../../../utils/activos/geofenceMembershipUtils.js"
import { lugarVisible } from "../../../utils/activos/lugarDeVehiculo.js"
import { columnWidthStyle, minimumTableWidth } from "../../../utils/activos/tableColumnWidths.js"
import {
  formatLastReportTitle,
  celdaDeUltimoReporte,
  getLastReportTime,
} from "../../../utils/activos/lastReportLabel.js"

const props = defineProps({
  activos: {
    type: Array,
    default: () => [],
  },
  visibleColumns: {
    type: Array,
    default: () => [],
  },
  /* Consumo por activo en el periodo elegido, que suma la base. */
  fuelByAssetId: {
    type: Map,
    default: () => new Map(),
  },
  selectedId: {
    type: [Number, String],
    default: null,
  },
  firstVisibleColumnKey: {
    type: String,
    default: "",
  },
  sortColumnKey: {
    type: String,
    default: "",
  },
  getSortIcon: {
    type: Function,
    required: true,
  },
  getCellValue: {
    type: Function,
    required: true,
  },
  geofences: {
    type: Array,
    default: () => [],
  },
  useGeofenceLocationAddress: {
    type: Boolean,
    default: true,
  },
})

const emit = defineEmits([
  "abrir-columnas",
  "select",
  "toggle-sort",
  "open-context-menu",
  "resize-column",
  "move-column",
])

const pageSizeOptions = [25, 50, 100, 200]
const currentPage = ref(1)
const pageSize = ref(50)
const draggedColumnKey = ref("")

let resizeState = null

const numericDetailColumnKeys = new Set([
  "velocidad",
  "gpsSignal",
  "gpsSatellites",
  "lat",
  "lng",
  "combustible",
  "canRpm",
  "canEngineTemp",
  "canBatteryVoltage",
  "canEngineLoad",
  "canThrottle",
  "canFuelRate",
  "canFuelUsed",
  "canOilPressure",
  "canAdBlueLevel",
  "canDtcCount",
  "horometroDiario",
  "horometroTotal",
  "odometro",
])

/*
 * Lo que mide la tabla cuando ya no puede comprimirse mas. Depende de las
 * columnas VISIBLES: esconder Direccion tiene que bajar el minimo, o la
 * tabla seguiria pidiendo un desplazamiento que ya no hace falta.
 */
const minTableWidth = computed(() => minimumTableWidth(props.visibleColumns))

const selectedIdString = computed(() => {
  if (props.selectedId === null || props.selectedId === undefined) return ""

  return String(props.selectedId)
})

const totalItems = computed(() => {
  return props.activos.length
})

const totalPages = computed(() => {
  return Math.max(1, Math.ceil(totalItems.value / pageSize.value))
})

const paginationStart = computed(() => {
  if (!totalItems.value) return 0

  return (currentPage.value - 1) * pageSize.value + 1
})

const paginationEnd = computed(() => {
  return Math.min(currentPage.value * pageSize.value, totalItems.value)
})

const paginatedActivos = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  const end = start + pageSize.value

  return props.activos.slice(start, end)
})

/*
 * LA COLUMNA DIRECCION ES LA DIRECCION (29-12-2026): la del geocodificador,
 * o «—». Hasta esa fecha, con «Usar geocerca como dirección», un vehiculo
 * dentro de una geocerca agrupada mostraba el nombre del GRUPO («Ciudades»,
 * el grupo de «Oficina Sinergy») EN LUGAR de la direccion. Desde el
 * 30-12-2026 (José) ese interruptor muestra el nombre de la GEOCERCA arriba
 * y la direccion debajo, en gris (`geofenceName`, plantilla de la celda).
 */
const paginatedActivosWithGeofenceLocations = computed(() => {
  if (!shouldResolveAddresses.value || !props.geofences.length) return paginatedActivos.value

  return paginatedActivos.value.map((activo) => {
    return withGeofenceLocationAddress(activo, props.geofences, { replaceAddress: false })
  })
})

const shouldResolveAddresses = computed(() => {
  return props.visibleColumns.some((column) => column.key === "lastPosition")
})

const { rowsWithResolvedAddresses: paginatedActivosWithAddresses, reverseGeocodingAttribution } =
  useReverseGeocodedRows(paginatedActivosWithGeofenceLocations, {
    enabled: shouldResolveAddresses,
  })

const statusLabel = (estado) => {
  const labels = {
    moving: "Ruta",
    idle: "Espera",
    stopped: "Detenido",
    offline: "Offline",
    nunca: "Nunca reportó",
  }

  return labels[estado] || "Sin estado"
}

// La forma corta, para la columna angosta (el globo trae la completa).
const statusLabelCorto = (estado) => ({ nunca: "Nunca", offline: "Offline", stopped: "Detenido" })[estado] || (estado ? statusLabel(estado) : "Sin est.")

const statusDotClass = (estado) => {
  const classes = {
    moving: "bg-emerald-500",
    idle: "bg-sky-500",
    stopped: "bg-[#ff6600]",
    offline: "bg-slate-400",
    nunca: "bg-slate-300",
  }

  return classes[estado] || "bg-slate-400"
}

/* El color sigue al booleano y no al texto: la etiqueta puede cambiar y
 * el color tiene que seguir al dato. */
const esEncendido = (activo) => {
  const valor = activo?.ignition ?? activo?.ignicion ?? activo?.contacto

  return valor === true || valor === 1 || valor === "1"
}

const statusChipClass = (estado) => {
  const classes = {
    moving: "bg-emerald-50 text-emerald-700",
    idle: "bg-sky-50 text-sky-700",
    stopped: "bg-[#fff3eb] text-[#ff6600]",
    offline: "bg-slate-100 text-slate-500",
    nunca: "bg-slate-50 text-slate-400 ring-1 ring-inset ring-slate-200",
  }

  return classes[estado] || "bg-slate-100 text-slate-500"
}

const resolveCellValue = (activo, column) => {
  if (column.key === "estado") {
    return statusLabel(activo.estado)
  }

  if (column.key === "lastPosition") {
    return lugarVisible(props.getCellValue(activo, column))
  }

  // «28-12-2026 14:05 · hace 5 min» (29-12-2026, tanda 10).
  if (column.key === "datosUlt") {
    const instante = getLastReportTime(activo)
    if (instante !== null) return celdaDeUltimoReporte(new Date(instante))?.texto || props.getCellValue(activo, column)
  }

  /*
   * Consumo y rendimiento del periodo elegido. No salen del estado del
   * activo -- ahi no hay periodo -- sino de lo que sumo la base, que el
   * panel trae aparte y pasa en `fuelByAssetId`.
   */
  if (column.key === "canFuelUsed" || column.key === "fuelEfficiencyKmL") {
    const consumo = props.fuelByAssetId?.get(String(activo.id))

    if (!consumo || !consumo.reported) return "no reporta"
    if (!consumo.measurable) return "sin medir"

    if (column.key === "fuelEfficiencyKmL") {
      if (!Number.isFinite(consumo.kmPerLiter)) return "-"

      const valor = consumo.kmPerLiter.toLocaleString("es-CL", { maximumFractionDigits: 2 })

      /*
       * El asterisco avisa que el equipo mando combustible solo en una
       * parte del periodo, asi que el rendimiento es de ese tramo y no de
       * los treinta dias. Sin la marca, el numero parece describir todo.
       */
      return consumo.partialPeriod ? `${valor} km/L *` : `${valor} km/L`
    }

    return `${consumo.liters.toLocaleString("es-CL", { maximumFractionDigits: 1 })} L`
  }

  if (column.key === "vehiculo") {
    return activo.vehiculo || "-"
  }

  return props.getCellValue(activo, column)
}

const CLASE_DE_ANTIGUEDAD = { normal: "text-slate-600", ambar: "text-amber-700", rojo: "text-red-700" }
const nivelDeReporte = (activo) => {
  const instante = getLastReportTime(activo)
  return instante === null ? "normal" : celdaDeUltimoReporte(new Date(instante))?.nivel || "normal"
}

const resolveLastReportTitle = (activo, value) => {
  const instante = getLastReportTime(activo)

  return instante === null ? value : formatLastReportTitle(new Date(instante))
}

/*
 * El odometro de un equipo con CAN es el del TABLERO, y el de los demas
 * el contador propio del GPS. La columna no lo puede decir en su titulo
 * --es la misma para toda la flota y la fuente es por vehiculo-- asi que
 * lo dice la celda.
 */
const ROTULO_DE_ODOMETRO = {
  can: "Kilometraje del tablero (CAN)",
  equipo: "Odometro del equipo",
  inicial: "Lectura al instalar + distancia GPS",
}

const resolveCellTitle = (activo, column, value) => {
  if (column.key === "datosUlt") return resolveLastReportTitle(activo, value)

  if (column.key === "odometro" && activo?.odometroFuente) {
    return `${value} · ${ROTULO_DE_ODOMETRO[activo.odometroFuente] || ""}`.trim()
  }

  return value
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

  emit("move-column", draggedColumnKey.value, targetColumnKey)
  draggedColumnKey.value = ""
}

const handleColumnDragEnd = () => {
  draggedColumnKey.value = ""
}

/*
 * REDIMENSIONAR UNA COLUMNA (14-12-2026). Con eventos de PUNTERO --mouse y
 * dedo-- y la captura del puntero en el asa, asi el soltar llega aunque sea
 * fuera de la tabla o de la ventana. Hasta esa fecha escuchaba `mouseup` en
 * la ventana: soltando afuera no llegaba y la columna seguia al mouse SIN
 * boton apretado (medido en produccion: de 72 a 358 px). Dos seguros mas:
 * un movimiento de mouse sin boton apretado cierra el arrastre, y perder la
 * ventana tambien. Mientras dura no se selecciona texto, y el clic que sigue
 * al soltar no ordena la columna.
 */
let ignorarClicDeOrden = false
const ordenarSiNoSeRedimensiono = (columnKey) => {
  if (ignorarClicDeOrden) return
  emit("toggle-sort", columnKey)
}

const stopColumnResize = () => {
  if (!resizeState) return

  const { asa, pointerId } = resizeState
  asa?.removeEventListener("pointermove", handleColumnResize)
  asa?.removeEventListener("pointerup", stopColumnResize)
  asa?.removeEventListener("pointercancel", stopColumnResize)
  asa?.removeEventListener("lostpointercapture", stopColumnResize)
  window.removeEventListener("blur", stopColumnResize)
  try {
    if (asa?.hasPointerCapture?.(pointerId)) asa.releasePointerCapture(pointerId)
  } catch {
    // ya se habia soltado
  }
  document.body.style.userSelect = resizeState.userSelectPrevio
  document.body.style.cursor = resizeState.cursorPrevio
  resizeState = null
  ignorarClicDeOrden = true
  setTimeout(() => {
    ignorarClicDeOrden = false
  }, 0)
}

const handleColumnResize = (event) => {
  if (!resizeState) return
  // Un mouse que se mueve SIN boton apretado ya solto, aunque no nos llego.
  if (event.pointerType === "mouse" && event.buttons === 0) {
    stopColumnResize()
    return
  }

  const nextWidth = resizeState.startWidth + event.clientX - resizeState.startX

  emit("resize-column", resizeState.columnKey, nextWidth)
}

// CLIC DERECHO EN EL ENCABEZADO (29-12-2026): el panel de columnas, junto al
// lugar del clic; en el telefono, manteniendo presionado.
const abrirColumnas = (e) => emit("abrir-columnas", { x: e.clientX, y: e.clientY })
const pulsacion = usePulsacionLarga((p) => emit("abrir-columnas", p))

const algunaCrece = computed(() => props.visibleColumns.some((column) => column.grow))

const startColumnResize = (event, column) => {
  stopColumnResize()
  if (event.pointerType === "mouse" && event.button !== 0) return

  const asa = event.currentTarget
  const headerCell = asa.closest("th")


  resizeState = {
    columnKey: column.key,
    startX: event.clientX,
    startWidth: headerCell?.offsetWidth || parseColumnWidth(column.width),
    asa,
    pointerId: event.pointerId,
    userSelectPrevio: document.body.style.userSelect,
    cursorPrevio: document.body.style.cursor,
  }

  try {
    asa.setPointerCapture(event.pointerId)
  } catch {
    // sin captura igual anda: los dos seguros de abajo lo cierran
  }
  asa.addEventListener("pointermove", handleColumnResize)
  asa.addEventListener("pointerup", stopColumnResize)
  asa.addEventListener("pointercancel", stopColumnResize)
  asa.addEventListener("lostpointercapture", stopColumnResize)
  window.addEventListener("blur", stopColumnResize)
  document.body.style.userSelect = "none"
  document.body.style.cursor = "col-resize"
}

const paginatedTableRows = computed(() => {
  const rowKeyOccurrences = new Map()

  return paginatedActivosWithAddresses.value.map((activo, index) => {
    const activoId =
      activo.id === null || activo.id === undefined || activo.id === "" ? "" : String(activo.id)
    const baseRowKey = [
      activoId || "asset",
      activo.imei ||
        activo.deviceId ||
        activo.patente ||
        activo.patent ||
        paginationStart.value + index,
    ]
      .map((value) => String(value ?? ""))
      .join("::")
    const occurrence = rowKeyOccurrences.get(baseRowKey) || 0

    rowKeyOccurrences.set(baseRowKey, occurrence + 1)

    return {
      id: activoId,
      key: occurrence ? `${baseRowKey}::${occurrence}` : baseRowKey,
      activo,
      isSelected: selectedIdString.value === activoId,
      cells: props.visibleColumns.map((column) => {
        const value = resolveCellValue(activo, column)

        return {
          column,
          value,
          // Para el ultimo reporte el texto de la celda es corto a proposito
          // ("Ayer 11:03"): el tooltip trae la fecha y hora completas, que
          // no dependen de cuando se mire.
          title: resolveCellTitle(activo, column, value),
        }
      }),
    }
  })
})

const clampCurrentPage = () => {
  if (currentPage.value > totalPages.value) {
    currentPage.value = totalPages.value
  }

  if (currentPage.value < 1) {
    currentPage.value = 1
  }
}

const goToPreviousPage = () => {
  currentPage.value = Math.max(1, currentPage.value - 1)
}

const goToNextPage = () => {
  currentPage.value = Math.min(totalPages.value, currentPage.value + 1)
}

const goToSelectedActivoPage = () => {
  if (!selectedIdString.value) return

  const selectedIndex = props.activos.findIndex((activo) => {
    return String(activo.id) === selectedIdString.value
  })

  if (selectedIndex < 0) return

  currentPage.value = Math.floor(selectedIndex / pageSize.value) + 1
}

watch(
  [pageSize, () => props.activos.length],
  () => {
    clampCurrentPage()
  },
  {
    immediate: true,
  },
)

/*
 * Y SU FILA A LA VISTA (11-12-2026): saltar a la pagina no alcanza, la
 * pagina tiene 50 filas. Es lo que pide abrir un vehiculo desde la barra de
 * busqueda global; `nearest` no mueve nada si ya se ve.
 */
const mostrarFilaSeleccionada = async () => {
  if (!selectedIdString.value) return
  await nextTick()
  const fila = [...document.querySelectorAll("tr[data-activo-id]")].find(
    (tr) => tr.getAttribute("data-activo-id") === selectedIdString.value,
  )
  fila?.scrollIntoView?.({ block: "nearest" })
}

watch(
  () => props.selectedId,
  () => {
    goToSelectedActivoPage()
    mostrarFilaSeleccionada()
  },
  { immediate: true },
)
watch(
  () => props.activos.length,
  () => {
    if (!selectedIdString.value) return
    goToSelectedActivoPage()
    mostrarFilaSeleccionada()
  },
)

onBeforeUnmount(() => {
  stopColumnResize()
})
</script>

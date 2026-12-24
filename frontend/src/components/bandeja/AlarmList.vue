<template>
  <section
    class="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-[#dfe6f0] bg-white shadow-sm"
  >
    <!--
      SELECCIONAR LA PAGINA CON UNA CASILLA (23-12-2026), en vez de los botones
      «Seleccionar todos» y «Quitar seleccion». En el telefono el encabezado no
      se ve: va en una fila arriba.
    -->
    <label
      v-if="canSelect && rows.length"
      class="flex h-8 shrink-0 items-center gap-2 border-b border-[#e5ebf3] bg-[#f8fbff] px-3 text-[11px] font-black text-[#102372] md:hidden"
    >
      <input
        type="checkbox"
        class="h-4 w-4 accent-[#102372]"
        :checked="todasMarcadas"
        :indeterminate="algunasMarcadas"
        data-prueba="bandeja-marcar-todas-movil"
        @change="$emit('toggle-all', $event.target.checked)"
      />
      Seleccionar todas
    </label>
    <div
      class="alarm-table-heading relative hidden h-9 shrink-0 items-center border-b border-[#e5ebf3] bg-[#f8fbff] text-[10px] font-black uppercase text-[#5f7396] md:flex"
    >
      <input
        v-if="canSelect && rows.length"
        type="checkbox"
        class="absolute left-[14px] h-4 w-4 accent-[#102372]"
        aria-label="Seleccionar todas las alertas de la página"
        :checked="todasMarcadas"
        :indeterminate="algunasMarcadas"
        data-prueba="bandeja-marcar-todas"
        @change="$emit('toggle-all', $event.target.checked)"
      />
      <span class="alarm-row-grid grid w-full items-center gap-2.5">
      <span></span>
      <span>Alerta</span>
      <span>Activo</span>
      <span>Empresa</span>
      <span>Ubicacion</span>
      <span>Fecha</span>
      </span>
    </div>

    <div class="min-h-0 flex-1 space-y-1 overflow-y-auto p-1.5" data-prueba="lista-de-alertas">
      <div
        v-for="alarm in displayRows(rows)"
        :key="alarm.id"
        class="alarm-episode-row flex items-center gap-2"
        :data-prueba="`fila-${alarm.groupKey}`"
      >
        <input
          v-if="canSelect"
          type="checkbox"
          class="h-4 w-4 shrink-0 accent-[#102372]"
          :aria-label="`Seleccionar ${alarm.assetPlate}: ${alarm.title}`"
          :checked="selectedGroupKeys.includes(alarm.groupKey)"
          @change="$emit('toggle-group', alarm.groupKey)"
        />
        <button
          type="button"
          class="alarm-row-grid grid w-full min-w-0 items-center gap-2.5 rounded-lg border bg-white px-3 py-1 text-left transition hover:border-[#9eb3d1] hover:bg-[#f8fbff]"
          :class="
            selectedAlarmId === alarm.id
              ? 'border-[#102372] bg-[#f7faff] ring-1 ring-[#102372]/15'
              : 'border-[#e1e8f2]'
          "
          @click="$emit('select-alarm', alarm.id)"
        >
          <span class="flex items-center justify-start md:justify-center">
            <span
              class="alarm-history-icon relative flex h-7 w-7 items-center justify-center rounded-md"
              :class="getAlarmTypeTone(alarm.type)"
            >
              <SvgIcon :name="getAlarmTypeIcon(alarm.type)" />
              <span
                class="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white"
                :class="getAlarmStatusTone(alarm)"
              ></span>
            </span>
          </span>

          <span class="min-w-0">
            <span class="block truncate text-[13px] font-black leading-[18px] text-[#102372]">
              {{ alarm.title }}
              <span
                v-if="alarm.cuantas > 1"
                class="ml-1 rounded bg-[#eef3ff] px-1.5 py-0.5 text-[11px] font-semibold"
                >{{ alarm.cuantas }} episodios</span
              >
            </span>
            <span class="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] leading-[15px] md:hidden">
              <span class="font-black text-[#102372]">{{ alarm.assetPlate }}</span>
              <span class="h-3.5 w-px bg-[#cfd8e6]"></span>
              <span class="min-w-0 truncate font-semibold text-[#49658f]">
                {{ alarm.assetName }}
              </span>
            </span>
            <span class="mt-0.5 flex flex-wrap gap-2 text-[10px] font-semibold leading-[15px]">
              <span
                :class="
                  alarm.severity === 'critical' || alarm.severity === 'high'
                    ? 'text-red-600'
                    : 'text-[#49658f]'
                "
                >{{ alarm.severityLabel }}</span
              >
              <span class="text-[#49658f]">{{ attentionLabel(alarm) }}</span>
            </span>
            <span
              class="block truncate text-[11px] leading-[15px] text-[#49658f]"
              :title="alarm.episodeDisplay.measurement"
              >{{ alarm.episodeDisplay.measurement }}</span
            >
            <span
              v-if="
                alarm.episodeDisplay.duration ||
                alarm.episodeDisplay.detection
              "
              class="block truncate text-[10px] leading-[15px] text-[#5f7396]"
            >
              <span v-if="alarm.episodeDisplay.duration"
                >Duracion: {{ alarm.episodeDisplay.duration }}</span
              >
              <span
                v-if="
                  alarm.episodeDisplay.duration &&
                  alarm.episodeDisplay.detection
                "
              >
                ·
              </span>
              <span v-if="alarm.episodeDisplay.detection">{{
                alarm.episodeDisplay.detection
              }}</span>
            </span>
          </span>

          <!-- EL ACTIVO EN SU COLUMNA desde 768 px (23-12-2026). -->
          <span class="hidden min-w-0 md:block" data-prueba="columna-activo">
            <span class="block truncate text-[12px] font-black text-[#102372]">{{ alarm.assetPlate }}</span>
            <span class="block truncate text-[11px] font-semibold text-[#49658f]">{{ alarm.assetName }}</span>
          </span>

          <span
            class="min-w-0 text-[12px] font-bold text-[#234572]"
            style="overflow-wrap: anywhere"
          >
            {{ alarm.companyName }}
          </span>

          <span
            class="hidden min-w-0 text-[11px] font-semibold text-[#5f7396] md:block"
            style="overflow-wrap: anywhere"
          >
            {{ getLocationText(alarm) }}
          </span>

          <span
            class="flex min-w-0 items-center gap-2 text-[11px] font-semibold text-[#49658f]"
            :title="alarm.fechaTexto"
          >
            <svg viewBox="0 0 24 24" class="h-4 w-4 shrink-0 text-[#102372]" fill="none">
              <circle
                cx="12"
                cy="12"
                r="9"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              <path
                d="M12 7v5l3 2"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
            <span class="min-w-0 truncate">{{ formatRelativeDateTime(alarm.createdAt) }}</span>
          </span>
        </button>
      </div>

      <div
        v-if="!rows.length"
        class="flex min-h-[16rem] flex-col items-center justify-center rounded-lg border border-dashed border-[#cfd8e6] bg-[#f8fafc] px-4 text-center"
      >
        <p class="text-[14px] font-black text-[#102372]" data-prueba="sin-alertas">{{ emptyTitle }}</p>
        <p class="mt-1 max-w-md text-[11px] font-semibold text-slate-500">
          {{ emptyDetail }}
        </p>
      </div>
    </div>
  </section>
</template>

<script setup>
// MAS COMPACTA QUE SU ORIGINAL SOLO EN ESPACIADO (19-11-2026, pedido del
// usuario): el mismo contenido en el mismo orden, con menos relleno e
// interlineado, para que a 1.440 px entren cinco grupos sin desplazar.
/*
 * SU LISTA (diseño de Sebastián) TAL CUAL, con nuestra fuente: cada fila ya
 * viene traducida por `utils/bandeja/grupoComoAlarma.js` desde un grupo del
 * servidor, con nuestras frases. La hora en 24 h y en hora de Chile.
 */
import { computed } from "vue"
import SvgIcon from "../icons/SvgIcon.vue"
import { aFecha, formatearFecha, formatearHoraCorta } from "../../utils/formatoHora.js"

const props = defineProps({
  rows: {
    type: Array,
    default: () => [],
  },
  selectedAlarmId: {
    type: String,
    default: "",
  },
  selectedGroupKeys: { type: Array, default: () => [] },
  // Sin permiso de atender no hay casillas: no hay nada que hacer con ellas.
  canSelect: { type: Boolean, default: true },
  emptyTitle: { type: String, default: "Sin alertas para mostrar" },
  emptyDetail: { type: String, default: "Ajusta los filtros." },
})
defineEmits(["select-alarm", "toggle-group", "toggle-all"])

const marcadas = computed(() => props.rows.filter((r) => props.selectedGroupKeys.includes(r.groupKey)).length)
const todasMarcadas = computed(() => props.rows.length > 0 && marcadas.value === props.rows.length)
const algunasMarcadas = computed(() => marcadas.value > 0 && marcadas.value < props.rows.length)

const attentionLabel = (alarm) => alarm.attentionLabel
const displayRows = (rows) => rows

const getAlarmStatusTone = (alarm) => {
  const state = alarm.attentionState
  return state === "attended" ? "bg-[#16a34a]" : state === "mixed" ? "bg-[#d97706]" : "bg-[#ef1b23]"
}

const getAlarmTypeIcon = (type) => {
  if (type === "speeding") return "alarm-speeding"
  if (type === "battery") return "alarm-low-battery"
  if (type === "no_signal") return "alarm-no-signal"
  if (type === "geofence") return "alarm-geofence-exit"
  if (type === "fuel") return "alarm-fuel-variation"
  if (type === "stop_time") return "alarm-long-stop"
  if (type === "ignition") return "alarm-after-hours"

  return "alertas"
}

const getAlarmTypeTone = (type) => {
  if (type === "speeding" || type === "fuel") return "is-danger"
  if (type === "battery") return "is-warning"
  if (type === "geofence") return "is-purple"

  return "is-blue"
}

const getLocationText = (alarm) => alarm.location || "-"

// «Hoy, 17:07», «Ayer, 16:37» o la fecha: en 24 h y en hora de Chile, con
// los formateadores de la plataforma (`utils/formatoHora.js`).
const formatRelativeDateTime = (value) => {
  const fecha = aFecha(value)

  if (fecha === null) return "-"

  const dia = formatearFecha(fecha)
  const hora = formatearHoraCorta(fecha)

  if (dia === formatearFecha(new Date())) return `Hoy, ${hora}`
  if (dia === formatearFecha(new Date(Date.now() - 86400000))) return `Ayer, ${hora}`

  return `${dia}, ${hora}`
}
</script>

<style scoped>
.alarm-episode-row {
  height: var(--inbox-row-height, 112px);
}
.alarm-episode-row > button {
  height: 100%;
}
.alarm-table-heading {
  padding-left: 44px;
  padding-right: 20px;
  gap: 10px;
}
@media (min-width: 768px) {
  .alarm-row-grid {
    grid-template-columns: 30px minmax(0, 1.5fr) minmax(0, 0.9fr) minmax(0, 0.8fr) minmax(0, 1fr) 150px;
  }
}
.alarm-history-icon :deep(svg) {
  display: block;
  width: 1rem;
  height: 1rem;
  max-width: 1rem;
  max-height: 1rem;
}

.alarm-history-icon.is-blue {
  color: #2563eb;
  background: #eef5ff;
}

.alarm-history-icon.is-warning {
  color: #d97706;
  background: #fff7e8;
}

.alarm-history-icon.is-purple {
  color: #7c3aed;
  background: #f3edff;
}

.alarm-history-icon.is-danger {
  color: #ef1b23;
  background: #fff0f0;
}
</style>

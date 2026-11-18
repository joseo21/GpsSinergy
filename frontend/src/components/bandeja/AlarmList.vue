<template>
  <section
    class="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-[#dfe6f0] bg-white shadow-sm"
  >
    <div
      class="alarm-table-heading alarm-row-grid hidden h-9 shrink-0 items-center border-b border-[#e5ebf3] bg-[#f8fbff] text-[10px] font-black uppercase text-[#5f7396] md:grid"
    >
      <span></span>
      <span>Alerta</span>
      <span>Empresa</span>
      <span>Ubicacion</span>
      <span>Fecha</span>
    </div>

    <div class="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2">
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
          class="alarm-row-grid grid w-full min-w-0 items-center gap-2.5 rounded-lg border bg-white px-3 py-2 text-left transition hover:border-[#9eb3d1] hover:bg-[#f8fbff]"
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
            <span class="block truncate text-[13px] font-black leading-5 text-[#102372]">
              {{ alarm.title }}
              <span
                v-if="alarm.cuantas > 1"
                class="ml-1 rounded bg-[#eef3ff] px-1.5 py-0.5 text-[11px] font-semibold"
                >{{ alarm.cuantas }} episodios</span
              >
            </span>
            <span class="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px]">
              <span class="font-black text-[#102372]">{{ alarm.assetPlate }}</span>
              <span class="h-3.5 w-px bg-[#cfd8e6]"></span>
              <span class="min-w-0 truncate font-semibold text-[#49658f]">
                {{ alarm.assetName }}
              </span>
            </span>
            <span class="mt-1 flex flex-wrap gap-2 text-[10px] font-semibold">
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
              class="block truncate text-[11px] leading-5 text-[#49658f]"
              :title="alarm.episodeDisplay.measurement"
              >{{ alarm.episodeDisplay.measurement }}</span
            >
            <span
              v-if="
                alarm.episodeDisplay.duration ||
                alarm.episodeDisplay.detection
              "
              class="block truncate text-[10px] leading-4 text-[#5f7396]"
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
/*
 * SU LISTA (diseño de Sebastián) TAL CUAL, con nuestra fuente: cada fila ya
 * viene traducida por `utils/bandeja/grupoComoAlarma.js` desde un grupo del
 * servidor, con nuestras frases. La hora en 24 h y en hora de Chile.
 */
import SvgIcon from "../icons/SvgIcon.vue"

defineProps({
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
defineEmits(["select-alarm", "toggle-group"])

const attentionLabel = (alarm) => alarm.attentionLabel
const displayRows = (rows) => rows

const DAY_IN_MS = 24 * 60 * 60 * 1000

// En 24 h y en hora de Chile, como el resto de la plataforma.
const timeFormatter = new Intl.DateTimeFormat("es-CL", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "America/Santiago",
})

const dateFormatter = new Intl.DateTimeFormat("es-CL", {
  day: "2-digit",
  month: "2-digit",
  year: "2-digit",
  timeZone: "America/Santiago",
})

// El dia de Chile, para decir «Hoy» y «Ayer» con el mismo calendario.
const diaDeChile = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" })
const getStartOfDay = (date) => Date.parse(diaDeChile.format(date))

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

const formatRelativeDateTime = (value) => {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return "-"

  const today = new Date()
  const daysDelta = Math.round((getStartOfDay(today) - getStartOfDay(date)) / DAY_IN_MS)
  const timeLabel = timeFormatter.format(date)

  if (daysDelta === 0) return `Hoy, ${timeLabel}`
  if (daysDelta === 1) return `Ayer, ${timeLabel}`

  return `${dateFormatter.format(date)}, ${timeLabel}`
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
    grid-template-columns: 30px minmax(0, 1.8fr) minmax(0, 1fr) minmax(0, 1.1fr) 150px;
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

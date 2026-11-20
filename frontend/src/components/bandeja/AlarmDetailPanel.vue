<template>
  <aside class="flex min-h-0 flex-col rounded-lg border border-[#dfe6f0] bg-white p-3 shadow-sm">
    <template v-if="alarm">
      <header class="shrink-0">
        <div class="flex items-start justify-between gap-4">
          <span
            class="inline-flex min-h-7 min-w-0 items-center gap-2 rounded-lg px-2.5 py-1 text-[10px] font-black uppercase"
            :class="statusChipClass"
          >
            <span class="h-2 w-2 rounded-full" :class="statusDotClass"></span>
            {{ statusLabel }}
          </span>

          <button
            type="button"
            class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#5f7396] transition hover:bg-[#eef3ff] hover:text-[#ff6600]"
            aria-label="Cerrar detalle de alerta"
            @click="$emit('close')"
          >
            <SvgIcon name="close" class="h-4 w-4" />
          </button>
        </div>

        <h2 class="mt-4 text-[20px] font-black leading-tight text-[#102372]">
          {{ alarm.title }}
        </h2>

        <p class="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
          <span class="font-black text-[#49658f]">{{ alarm.assetPlate }}</span>
          <span class="h-4 w-px bg-[#cfd8e6]"></span>
          <span class="font-semibold text-[#49658f]">{{ alarm.assetName }}</span>
        </p>
      </header>

      <div class="my-3 h-px shrink-0 bg-[#dfe6f0]"></div>

      <main class="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
        <AlarmAttentionForm
          v-if="canManage && attentionCount && attending"
          :key="alarm.id + ':' + attentionCount"
          :count="attentionCount"
          :options="attentionOptions"
          :saving="saving"
          :error="error"
          @save="$emit('attend-alarm', { id: alarm.id, ...$event })"
          @cancel="$emit('cancel-attention')"
        />
        <details
          v-if="alarm.alerta?.atenciones?.length"
          class="text-[12px] text-[#49658f]"
          data-prueba="historial-atencion"
        >
          <summary class="cursor-pointer font-semibold">
            Historial de atencion ({{ alarm.alerta.atenciones.length }})
          </summary>
          <ol class="mt-2 space-y-2">
            <li
              v-for="(entry, index) in alarm.alerta.atenciones"
              :key="index"
              class="border-l-2 border-[#d8e0eb] pl-2"
            >
              <p class="font-semibold">
                {{ ACCIONES[entry.accion]?.rotulo || entry.accion }} · {{ entry.autor }}
              </p>
              <p>{{ formatDateTime(entry.cuando) }}</p>
              <p v-if="entry.nota" class="whitespace-pre-wrap">{{ entry.nota }}</p>
            </li>
          </ol>
        </details>
        <div
          v-if="alarm.cuantas > 1"
          class="rounded-md bg-[#eef3ff] px-3 py-2 text-[12px] text-[#102372]"
          data-prueba="episodios-del-grupo"
        >
          {{ alarm.cuantas }} episodios del mismo vehiculo, regla y dia
          <p v-if="!alarm.groupMembers?.length" class="mt-1 text-[#5f7396]">Cargando los episodios…</p>
          <ul class="mt-2 max-h-36 space-y-2 overflow-y-auto">
            <li
              v-for="episode in alarm.groupMembers"
              :key="episode.id"
              class="border-t border-[#d8e0eb] pt-2"
            >
              <span class="font-semibold">{{ formatDateTime(episode.inicio) }}</span>
              <p>{{ detalleEnPalabras(episode) || duracion(episode.duracionS) }}</p>
              <p class="text-[#5f7396]">{{ ESTADOS[episode.estado] || episode.estado }}</p>
            </li>
          </ul>
        </div>
        <div v-if="!attending" class="alarm-information space-y-3">
          <article v-for="field in informationFields" :key="field.label" class="alarm-detail-row" :data-prueba="field.prueba">
            <span class="alarm-detail-icon"><SvgIcon :name="field.icon" /></span>
            <span class="min-w-0">
              <span class="alarm-detail-label">{{ field.label }}</span>
              <span class="alarm-detail-value">{{ field.value }}</span>
            </span>
          </article>
        </div>
      </main>

      <footer
        v-if="!attending && ((canManage && attentionCount) || recorrido)"
        class="mt-3 shrink-0 border-t border-[#dfe6f0] pt-3"
      >
        <div class="grid gap-2">
          <!--
            «VER RECORRIDO» (20-11-2026, pedido del usuario): el itinerario
            del vehiculo ESE DIA en Flota, con la alerta marcada. Solo para
            quien puede ver itinerarios.
          -->
          <RouterLink
            v-if="recorrido"
            :to="recorrido"
            class="alarm-detail-action-primary alarm-detail-action"
            data-prueba="ver-recorrido"
          >
            Ver recorrido
          </RouterLink>
          <button
            v-if="canManage && attentionCount && !attending"
            type="button"
            class="alarm-detail-action-primary"
            data-prueba="atender"
            @click="$emit('begin-attention')"
          >
            Atender
          </button>
        </div>
      </footer>
    </template>

    <div
      v-else
      class="flex min-h-[22rem] flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-[#cfd8e6] bg-[#f8fafc] px-5 text-center"
    >
      <p class="text-[15px] font-black text-[#102372]">Selecciona una alerta</p>
      <p class="mt-1 max-w-sm text-[11px] font-semibold leading-5 text-slate-500">
        El detalle operativo aparecera aqui para revisar empresa, activo, ubicacion y acciones
        disponibles.
      </p>
    </div>
  </aside>
</template>

<script setup>
/*
 * SU PANEL DE DETALLE (diseño de Sebastián) con nuestra fuente: la alerta y
 * su historial de atenciones vienen de la API, y las frases de
 * `alertaTextos.js`. Sin «Reabrir»: la API no tiene esa accion. Lo que
 * agrega, porque la bandeja actual ya lo decia y no se puede perder: por que
 * llego TARDE, si el nocturno la CORRIGIO, y que condiciones de una
 * combinada se cumplieron.
 */
import { computed } from "vue"
import AlarmAttentionForm from "./AlarmAttentionForm.vue"
import SvgIcon from "../icons/SvgIcon.vue"
import { atrasoEnPalabras, correccionEnPalabras } from "../../composables/alertas/useAlertas.js"
import { ACCIONES, detalleEnPalabras, duracion, expresionesDeLaAlerta } from "../../utils/alertas/alertaTextos.js"
import { formatearFechaHoraCorta } from "../../utils/formatoHora.js"

const props = defineProps({
  attending: { type: Boolean, default: false },
  // La direccion del itinerario de ESA alerta, o null si no se ofrece.
  recorrido: { type: Object, default: null },
  attentionCount: { type: Number, default: 0 },
  attentionOptions: { type: Array, default: () => [] },
  saving: { type: Boolean, default: false },
  error: { type: String, default: "" },
  alarm: {
    type: Object,
    default: null,
  },
  canManage: {
    type: Boolean,
    default: false,
  },
})
defineEmits(["close", "attend-alarm", "begin-attention", "cancel-attention"])

const ESTADOS = { sin_atender: "Sin iniciar", en_curso: "En curso", cerrada: "Atendida" }

const isResolved = computed(() => props.alarm?.attentionState === "attended")
const isMixed = computed(() => props.alarm?.attentionState === "mixed")
const statusLabel = computed(() => props.alarm?.attentionLabel || "")
const statusChipClass = computed(() =>
  isResolved.value
    ? "bg-emerald-50 text-emerald-700"
    : isMixed.value
      ? "bg-amber-50 text-amber-800"
      : "bg-red-50 text-red-700",
)
const statusDotClass = computed(() =>
  isResolved.value ? "bg-[#16a34a]" : isMixed.value ? "bg-[#d97706]" : "bg-[#ef1b23]",
)
const ICONOS = {
  speeding: "alarm-speeding",
  no_signal: "alarm-no-signal",
  geofence: "alarm-geofence-exit",
  fuel: "alarm-fuel-variation",
  stop_time: "alarm-long-stop",
}
const informationFields = computed(() => {
  const alarm = props.alarm
  if (!alarm) return []
  const alerta = alarm.alerta
  const campos = [
    { label: "Empresa", value: alarm.companyName, icon: "empresas" },
    { label: "Fecha y hora", value: formatDateTime(alarm.createdAt), icon: "alarm-after-hours" },
    { label: "Ubicacion", value: alarm.location, icon: "mapa" },
    { label: "Motivo", value: alarm.episodeDisplay.measurement, icon: ICONOS[alarm.type] || "alertas", prueba: "detalle-motivo" },
  ]
  if (alarm.episodeDisplay.duration) {
    campos.push({ label: "Duracion", value: alarm.episodeDisplay.duration, icon: "detail-info" })
  }
  if (alerta?.motivoDelAtraso) {
    campos.push({ label: "Llego tarde", value: atrasoEnPalabras(alerta), icon: "detail-info", prueba: "detalle-atraso" })
  }
  if (alerta?.correcciones?.length) {
    campos.push({
      label: "Corregida",
      value: correccionEnPalabras(alerta.correcciones[alerta.correcciones.length - 1]),
      icon: "detail-info",
      prueba: "detalle-corregida",
    })
  }
  for (const e of expresionesDeLaAlerta(alerta)) {
    campos.push({
      label: e.cumple === null ? "Sin dato" : e.cumple ? "Se cumplio" : "No se cumplio",
      value: e.texto,
      icon: "detail-info",
    })
  }
  return campos
})

// En 24 h y en hora de Chile, con el formateador de la plataforma.
const formatDateTime = (value) => formatearFechaHoraCorta(value)
</script>
<style scoped>
.alarm-detail-row {
  display: grid;
  grid-template-columns: 26px minmax(0, 1fr);
  gap: 10px;
  align-items: start;
}
.alarm-detail-icon {
  display: inline-flex;
  width: 26px;
  height: 26px;
  align-items: center;
  justify-content: center;
  color: #315078;
}
.alarm-detail-icon :deep(svg) {
  width: 18px;
  height: 18px;
}
.alarm-detail-label {
  display: block;
  font-size: 11px;
  font-weight: 700;
  color: #5f7396;
}
.alarm-detail-value {
  display: block;
  margin-top: 2px;
  font-size: 13px;
  font-weight: 750;
  line-height: 20px;
  color: #102372;
  overflow-wrap: anywhere;
}
.alarm-detail-action,
.alarm-detail-action-primary {
  display: inline-flex;
  height: 2.25rem;
  align-items: center;
  justify-content: center;
  border-radius: 0.5rem;
  padding: 0 1rem;
  font-size: 0.75rem;
  font-weight: 900;
  transition:
    border-color 120ms ease,
    color 120ms ease,
    background-color 120ms ease;
}

.alarm-detail-action {
  border: 1px solid #cfd8e6;
  background: #ffffff;
  color: #102372;
}

.alarm-detail-action:hover {
  border-color: #ff6600;
  color: #ff6600;
}

.alarm-detail-action-primary {
  border: 1px solid #ff6600;
  background: #ff6600;
  color: #ffffff;
}

.alarm-detail-action-primary:hover {
  background: #e65c00;
}
.alarm-detail-action-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>

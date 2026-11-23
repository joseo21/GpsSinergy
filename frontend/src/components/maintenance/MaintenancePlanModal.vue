<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-[930] flex items-end justify-center bg-slate-950/55 p-2 sm:items-center sm:p-4"
      @click.self="cerrar"
    >
      <section
        class="flex max-h-[calc(100vh-16px)] w-full max-w-[560px] flex-col overflow-hidden rounded-t-xl bg-white shadow-[0_24px_80px_rgba(15,23,42,0.34)] sm:max-h-[calc(100vh-32px)] sm:rounded-xl"
      >
        <header class="shrink-0 border-b border-white/10 bg-[#102372] px-4 py-3">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="text-[10px] font-black uppercase tracking-[0.16em] text-white/55">
                Mantenciones
              </p>
              <h2 class="mt-0.5 truncate text-[15px] font-black text-white">
                {{ plan ? "Editar plan" : "Plan nuevo" }}
              </h2>
            </div>

            <button
              type="button"
              class="rounded-lg px-2 py-1 text-[18px] font-black leading-none text-white/65 hover:bg-white/10 hover:text-white"
              @click="cerrar"
            >
              x
            </button>
          </div>
        </header>

        <div class="min-h-0 flex-1 overflow-auto bg-[#f6f8fb] p-4">
          <!-- Los tipos de fabrica son un atajo: cargan nombre, criterio
               e intervalo, y despues el plan es suyo. -->
          <div v-if="!plan && planTypes.length" class="mb-3">
            <span
              class="mb-1 block text-[9px] font-black uppercase tracking-[0.1em] text-slate-500"
            >
              Partir de un tipo conocido
            </span>

            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="tipo in planTypes"
                :key="tipo.id"
                type="button"
                class="h-7 rounded-md border border-[#cfd8e6] bg-white px-2.5 text-[10px] font-black text-[#102372] hover:border-[#ff6600]"
                @click="aplicarTipo(tipo)"
              >
                {{ tipo.name }}
              </button>
            </div>
          </div>

          <div class="grid gap-3">
            <label v-if="!plan">
              <span
                class="mb-1 block text-[9px] font-black uppercase tracking-[0.1em] text-slate-500"
              >
                Activo
              </span>
              <select v-model="draft.assetId" :class="campoClass">
                <option value="">Elegí un activo</option>
                <option v-for="activo in assets" :key="activo.id" :value="activo.id">
                  {{ activo.name }}{{ activo.patente ? ` · ${activo.patente}` : "" }}
                </option>
              </select>
            </label>

            <label>
              <span
                class="mb-1 block text-[9px] font-black uppercase tracking-[0.1em] text-slate-500"
              >
                Nombre
              </span>
              <input
                v-model="draft.name"
                type="text"
                :class="campoClass"
                placeholder="Cambio de aceite"
              />
            </label>

            <div class="grid gap-3 sm:grid-cols-2">
              <label>
                <span
                  class="mb-1 block text-[9px] font-black uppercase tracking-[0.1em] text-slate-500"
                >
                  Criterio
                </span>
                <select v-model="draft.criterion" :class="campoClass">
                  <option v-for="criterio in criteria" :key="criterio.id" :value="criterio.id">
                    {{ criterio.label }}
                  </option>
                </select>
              </label>

              <label>
                <span
                  class="mb-1 block text-[9px] font-black uppercase tracking-[0.1em] text-slate-500"
                >
                  Cada ({{ unidad }})
                </span>
                <CampoNumero v-model.number="draft.interval" :decimales="0" min="1" :class="campoClass" />
              </label>
            </div>

            <div class="grid gap-3 sm:grid-cols-2">
              <label>
                <span
                  class="mb-1 block text-[9px] font-black uppercase tracking-[0.1em] text-slate-500"
                >
                  Avisar con ({{ unidad }})
                </span>
                <CampoNumero v-model.number="draft.warning" :decimales="0" min="0" :class="campoClass" />
              </label>

              <label v-if="draft.criterion !== 'fecha'">
                <span
                  class="mb-1 block text-[9px] font-black uppercase tracking-[0.1em] text-slate-500"
                >
                  Última vez a los ({{ unidad }})
                </span>
                <CampoNumero v-model.number="draft.baseValue" :decimales="0" min="0" :class="campoClass" />
              </label>

              <label v-else>
                <span
                  class="mb-1 block text-[9px] font-black uppercase tracking-[0.1em] text-slate-500"
                >
                  Última vez
                </span>
                <input v-model="draft.baseDate" type="date" :class="campoClass" />
              </label>
            </div>

            <!--
              Un equipo que no reporta la lectura que este plan necesita
              -- odometro u horometro, segun el criterio -- no puede
              evaluarse solo. Esta casilla es lo que hace que el plan
              igual sirva: el taller anota la lectura y cuenta desde ahi.
              Los planes por tiempo no la necesitan, y por eso no sale.
            -->
            <label
              v-if="draft.criterion !== 'fecha'"
              class="flex items-start gap-2 rounded-lg border border-[#e6ebf2] bg-white px-3 py-2"
            >
              <input
                v-model="draft.baseManual"
                type="checkbox"
                class="mt-0.5 h-3.5 w-3.5 accent-[#ff6600]"
              />
              <span class="text-[11px] font-bold text-slate-600">
                Lectura anotada a mano
                <span class="block text-[10px] font-semibold text-slate-500">
                  Para equipos que no reportan {{ unidad === "km" ? "odómetro" : "horómetro" }}. Sin
                  esto, el plan queda “sin lectura” hasta que el equipo informe.
                </span>
              </span>
            </label>

            <label>
              <span
                class="mb-1 block text-[9px] font-black uppercase tracking-[0.1em] text-slate-500"
              >
                Notas
              </span>
              <textarea v-model="draft.notes" rows="2" :class="campoClass"></textarea>
            </label>
          </div>
        </div>

        <footer
          class="flex shrink-0 items-center justify-between gap-2 border-t border-[#d8dee8] bg-white px-4 py-3"
        >
          <button
            v-if="plan"
            type="button"
            class="h-9 rounded-lg border border-red-200 bg-white px-4 text-[11px] font-black text-red-700 hover:border-red-400"
            @click="$emit('delete')"
          >
            Eliminar
          </button>

          <span v-else></span>

          <div class="flex items-center gap-2">
            <button
              type="button"
              class="h-9 rounded-lg border border-[#cfd8e6] bg-white px-4 text-[11px] font-black text-[#102372] hover:border-[#ff6600]"
              @click="cerrar"
            >
              Cancelar
            </button>

            <button
              type="button"
              class="h-9 rounded-lg bg-[#ff6600] px-5 text-[11px] font-black text-white hover:bg-[#e65c00] disabled:opacity-50"
              :disabled="!puedeGuardar"
              @click="guardar"
            >
              Guardar
            </button>
          </div>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import CampoNumero from "../ui/CampoNumero.vue"
import { computed, reactive } from "vue"

import { CRITERIA, getCriterionUnit } from "../../utils/maintenance/formatoMantencionesActual.js"

const props = defineProps({
  plan: {
    type: Object,
    default: null,
  },
  planTypes: {
    type: Array,
    default: () => [],
  },
  assets: {
    type: Array,
    default: () => [],
  },
  /* Alta desde un equipo ya elegido en la grilla: un paso menos. */
  presetAssetId: {
    type: String,
    default: "",
  },
})

const emit = defineEmits(["update:modelValue", "save", "delete"])

const campoClass =
  "h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600]"

const criteria = CRITERIA

const hoy = new Date().toISOString().slice(0, 10)

const draft = reactive({
  assetId: props.plan?.assetId || props.presetAssetId || "",
  name: props.plan?.name || "",
  criterion: props.plan?.criterion || "odometro",
  interval: props.plan?.interval ?? 10000,
  warning: props.plan?.warning ?? 1000,
  baseValue: props.plan?.baseValue ?? null,
  baseDate: props.plan?.baseDate ? String(props.plan.baseDate).slice(0, 10) : hoy,
  baseManual: props.plan?.baseManual ?? false,
  notes: props.plan?.notes || "",
  typeId: props.plan?.typeId || null,
})

const unidad = computed(() => {
  return draft.criterion === "fecha" ? "días" : getCriterionUnit(draft.criterion)
})

const puedeGuardar = computed(() => {
  return Boolean(draft.name.trim()) && Number(draft.interval) > 0 && (props.plan || draft.assetId)
})

const aplicarTipo = (tipo) => {
  draft.typeId = tipo.id
  draft.name = tipo.name
  draft.criterion = tipo.criterion
  draft.interval = tipo.interval
  draft.warning = tipo.warning
}

const cerrar = () => emit("update:modelValue", false)

const guardar = () => {
  emit("save", {
    ...(props.plan ? {} : { assetId: draft.assetId }),
    typeId: draft.typeId,
    name: draft.name.trim(),
    criterion: draft.criterion,
    interval: Number(draft.interval),
    warning: Number(draft.warning) || 0,
    baseValue: draft.criterion === "fecha" ? null : (draft.baseValue ?? null),
    baseDate: draft.criterion === "fecha" ? draft.baseDate : undefined,
    baseManual: draft.criterion === "fecha" ? false : draft.baseManual,
    notes: draft.notes.trim(),
  })
}
</script>

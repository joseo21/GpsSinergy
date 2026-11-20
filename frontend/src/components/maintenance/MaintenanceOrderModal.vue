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
                Orden de trabajo nueva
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
          <!--
            Abrir la OT desde un plan vencido deja el vinculo puesto, y
            ese vinculo es el que hace que al finalizarla el plan se corra
            solo. Por eso se muestra en vez de ser invisible.
          -->
          <p
            v-if="plan"
            class="mb-3 rounded-lg border border-[#ff6600]/40 bg-[#fff7ed] px-3 py-2 text-[11px] font-bold text-[#9a3412]"
          >
            Nace del plan “{{ plan.name }}” de {{ plan.assetName }}. Al finalizarla, ese plan vuelve
            a contar desde la lectura de cierre.
          </p>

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
                Título
              </span>
              <input
                v-model="draft.title"
                type="text"
                :class="campoClass"
                placeholder="Cambio de aceite y filtros"
              />
            </label>

            <label>
              <span
                class="mb-1 block text-[9px] font-black uppercase tracking-[0.1em] text-slate-500"
              >
                Descripción
              </span>
              <textarea v-model="draft.description" rows="2" :class="campoClass"></textarea>
            </label>

            <div class="grid gap-3 sm:grid-cols-2">
              <label>
                <span
                  class="mb-1 block text-[9px] font-black uppercase tracking-[0.1em] text-slate-500"
                >
                  Prioridad
                </span>
                <select v-model="draft.priority" :class="campoClass">
                  <option v-for="p in priorities" :key="p.id" :value="p.id">{{ p.label }}</option>
                </select>
              </label>

              <label>
                <span
                  class="mb-1 block text-[9px] font-black uppercase tracking-[0.1em] text-slate-500"
                >
                  Fecha programada
                </span>
                <input v-model="draft.scheduledFor" type="date" :class="campoClass" />
              </label>
            </div>

            <div class="grid gap-3 sm:grid-cols-2">
              <label>
                <span
                  class="mb-1 block text-[9px] font-black uppercase tracking-[0.1em] text-slate-500"
                >
                  Asignada a
                </span>
                <input v-model="draft.assignedTo" type="text" :class="campoClass" />
              </label>

              <label>
                <span
                  class="mb-1 block text-[9px] font-black uppercase tracking-[0.1em] text-slate-500"
                >
                  Taller
                </span>
                <input v-model="draft.workshop" type="text" :class="campoClass" />
              </label>
            </div>
          </div>

          <p class="mt-3 text-[10px] font-semibold text-slate-500">
            El odómetro y el horómetro de apertura los toma el sistema de la telemetría al crear la
            orden.
          </p>
        </div>

        <footer
          class="flex shrink-0 items-center justify-end gap-2 border-t border-[#d8dee8] bg-white px-4 py-3"
        >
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
            Crear orden
          </button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, reactive } from "vue"

import { ORDER_PRIORITIES } from "../../utils/maintenance/formatoMantencionesActual.js"

const props = defineProps({
  plan: {
    type: Object,
    default: null,
  },
  assets: {
    type: Array,
    default: () => [],
  },
})

const emit = defineEmits(["update:modelValue", "save"])

const campoClass =
  "h-9 w-full rounded-lg border border-[#d8dee8] bg-white px-3 text-[12px] font-bold text-[#102372] outline-none focus:border-[#ff6600]"

const priorities = ORDER_PRIORITIES

const draft = reactive({
  assetId: props.plan?.assetId || "",
  title: props.plan?.name || "",
  description: "",
  priority: props.plan?.status === "vencida" ? "alta" : "media",
  scheduledFor: new Date().toISOString().slice(0, 10),
  assignedTo: "",
  workshop: "",
})

const puedeGuardar = computed(() => {
  return Boolean(draft.title.trim()) && Boolean(props.plan?.assetId || draft.assetId)
})

const cerrar = () => emit("update:modelValue", false)

const guardar = () => {
  emit("save", {
    assetId: props.plan?.assetId || draft.assetId,
    planId: props.plan?.id || null,
    title: draft.title.trim(),
    description: draft.description.trim(),
    priority: draft.priority,
    scheduledFor: draft.scheduledFor || null,
    assignedTo: draft.assignedTo.trim(),
    workshop: draft.workshop.trim(),
  })
}
</script>

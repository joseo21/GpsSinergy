<template>
  <!--
    Opciones de descarga.
    Dos botones sueltos "Excel / PDF" no dejaban decir que es cada cosa:
    uno es una planilla para seguir trabajando y el otro un informe para
    mandar. Aca cada opcion lleva su linea, y el informe ademas se puede
    configurar antes de bajarlo.
  -->
  <div ref="raiz" class="relative">
    <button
      type="button"
      class="inline-flex h-7 items-center gap-1.5 rounded border border-[#cfd8e6] bg-white px-2.5 text-[10px] font-black text-[#102372] transition hover:border-[#ff6600] hover:text-[#ff6600] disabled:cursor-not-allowed disabled:opacity-45"
      :disabled="disabled"
      :aria-expanded="abierto"
      @click="abierto = !abierto"
    >
      <MaintenanceTabIcon name="download" class="h-3.5 w-3.5" />
      {{ busy ? "Generando..." : "Exportar" }}
      <span class="text-[8px] leading-none text-slate-400">▼</span>
    </button>

    <Transition
      enter-active-class="transition duration-120 ease-out"
      enter-from-class="-translate-y-1 opacity-0"
      leave-active-class="transition duration-100 ease-in"
      leave-to-class="-translate-y-1 opacity-0"
    >
      <div
        v-if="abierto"
        class="absolute right-0 z-40 mt-1.5 w-[292px] overflow-hidden rounded-xl border border-[#dfe5ee] bg-white shadow-[0_18px_44px_rgba(16,35,114,0.18)]"
      >
        <div
          class="border-b border-[#eef2f7] bg-gradient-to-r from-[#102372] to-[#1d3a8f] px-3.5 py-2.5"
        >
          <p class="text-[11.5px] font-black text-white">Opciones de descarga</p>
          <p class="mt-0.5 truncate text-[9.5px] font-semibold text-white/60">
            {{ contextLabel }}
          </p>
        </div>

        <button
          v-for="opcion in OPCIONES"
          :key="opcion.id"
          type="button"
          class="flex w-full items-start gap-2.5 border-b border-[#f3f5f9] px-3.5 py-2.5 text-left transition hover:bg-[#f8fafc]"
          @click="elegir(opcion.id)"
        >
          <span
            class="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
            :class="opcion.tone"
          >
            <MaintenanceTabIcon :name="opcion.icon" class="h-4 w-4" />
          </span>

          <span class="min-w-0">
            <span class="block text-[11.5px] font-black text-[#102372]">{{ opcion.label }}</span>
            <span class="mt-0.5 block text-[9.5px] font-semibold leading-4 text-slate-500">
              {{ opcion.hint }}
            </span>
          </span>
        </button>

        <button
          type="button"
          class="flex w-full items-center gap-2 px-3.5 py-2.5 text-left transition hover:bg-[#fff7ed]"
          @click="elegir('config')"
        >
          <MaintenanceTabIcon name="types" class="h-3.5 w-3.5 text-[#ff6600]" />
          <span class="text-[10.5px] font-black text-[#ff6600]">Configurar informe PDF…</span>
        </button>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from "vue"

import MaintenanceTabIcon from "./MaintenanceTabIcon.vue"

defineProps({
  contextLabel: { type: String, default: "" },
  busy: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false },
})

const emit = defineEmits(["select"])

const OPCIONES = [
  {
    id: "excel",
    label: "Planilla Excel",
    hint: "Resumen, detalle por tipo y activos, en hojas filtrables.",
    icon: "types",
    tone: "bg-emerald-50 text-emerald-600",
  },
  {
    id: "pdf",
    label: "Informe PDF",
    hint: "El informe de la empresa: logo, resumen y detalle por tipo.",
    icon: "orders",
    tone: "bg-rose-50 text-rose-600",
  },
]

const abierto = ref(false)
const raiz = ref(null)

const elegir = (id) => {
  abierto.value = false
  emit("select", id)
}

/* Cerrar al tocar afuera: un menu que queda abierto tapa la lista. */
const alTocarAfuera = (evento) => {
  if (!abierto.value || raiz.value?.contains(evento.target)) return

  abierto.value = false
}

const alEscapar = (evento) => {
  if (evento.key === "Escape") abierto.value = false
}

onMounted(() => {
  document.addEventListener("mousedown", alTocarAfuera)
  document.addEventListener("keydown", alEscapar)
})

onBeforeUnmount(() => {
  document.removeEventListener("mousedown", alTocarAfuera)
  document.removeEventListener("keydown", alEscapar)
})
</script>

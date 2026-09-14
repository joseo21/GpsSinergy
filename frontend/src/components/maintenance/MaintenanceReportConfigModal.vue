<template>
  <!--
    Configurar informe PDF.
    Mismo lenguaje que el detalle del vehiculo: cabecera azul, cuerpo
    claro, secciones con su propia tarjeta. Lo que se elige aca cambia el
    informe de verdad, asi que el panel de la derecha muestra lo que va a
    salir antes de bajarlo.
  -->
  <Teleport to="body">
    <div
      class="fixed inset-0 z-[940] flex items-end justify-center bg-slate-950/55 p-2 sm:items-center sm:p-4"
      @click.self="$emit('close')"
    >
      <section
        class="flex max-h-[calc(100vh-16px)] w-full max-w-[720px] flex-col overflow-hidden rounded-t-xl bg-white shadow-[0_24px_80px_rgba(15,23,42,0.34)] sm:max-h-[calc(100vh-32px)] sm:rounded-xl"
      >
        <header class="shrink-0 bg-gradient-to-r from-[#102372] to-[#1d3a8f] px-4 py-3">
          <div class="flex items-start justify-between gap-3">
            <div class="flex min-w-0 items-center gap-3">
              <span
                class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-inset ring-white/20"
              >
                <MaintenanceTabIcon name="download" class="h-5 w-5 text-white" />
              </span>

              <div class="min-w-0">
                <h2 class="truncate text-[16px] font-black leading-tight text-white">
                  Configurar informe PDF
                </h2>
                <p class="mt-0.5 truncate text-[10.5px] font-bold text-white/60">
                  {{ contextLabel }}
                </p>
              </div>
            </div>

            <button
              type="button"
              class="shrink-0 rounded-lg px-2 py-1 text-[18px] font-black leading-none text-white/65 hover:bg-white/10 hover:text-white"
              @click="$emit('close')"
            >
              x
            </button>
          </div>
        </header>

        <div class="min-h-0 flex-1 overflow-auto bg-[#f6f8fb] p-4">
          <div class="grid gap-3 md:grid-cols-[1.3fr_1fr]">
            <section class="rounded-xl border border-[#dfe5ee] bg-white p-3">
              <p class="mb-2 text-[10px] font-black uppercase tracking-[0.09em] text-slate-500">
                Qué incluir
              </p>

              <label
                v-for="seccion in SECCIONES"
                :key="seccion.id"
                class="mb-2 flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 transition last:mb-0"
                :class="
                  opciones[seccion.id]
                    ? 'border-[#ff6600] bg-[#fff7ed]'
                    : 'border-[#e6ebf3] bg-white hover:border-[#c3cede]'
                "
              >
                <input v-model="opciones[seccion.id]" type="checkbox" class="sr-only" />

                <!-- Interruptor: la casilla nativa se pierde al lado de
                     una tarjeta de este tamaño. -->
                <span
                  class="mt-0.5 flex h-5 w-9 shrink-0 items-center rounded-full px-0.5 transition"
                  :class="opciones[seccion.id] ? 'bg-[#ff6600]' : 'bg-slate-300'"
                >
                  <span
                    class="h-4 w-4 rounded-full bg-white shadow transition"
                    :class="opciones[seccion.id] ? 'translate-x-4' : ''"
                  ></span>
                </span>

                <span class="min-w-0">
                  <span class="block text-[11.5px] font-black text-[#102372]">
                    {{ seccion.label }}
                  </span>
                  <span class="mt-0.5 block text-[10px] font-semibold leading-4 text-slate-500">
                    {{ seccion.hint }}
                  </span>
                </span>
              </label>

              <p class="mt-2 text-[9.5px] font-semibold leading-4 text-slate-400">
                El encabezado con el logo, los datos generales y el resumen van siempre: son lo que
                hace que el archivo se entienda solo cuando alguien lo reenvía.
              </p>
            </section>

            <!-- Lo que va a salir, contado antes de bajarlo -->
            <section class="rounded-xl border border-[#dfe5ee] bg-white p-3">
              <p class="mb-2 text-[10px] font-black uppercase tracking-[0.09em] text-slate-500">
                Va a salir
              </p>

              <dl class="space-y-1.5">
                <div
                  v-for="dato in resumen"
                  :key="dato.label"
                  class="flex items-baseline justify-between gap-2 border-b border-[#f3f5f9] pb-1.5 last:border-b-0"
                >
                  <dt class="text-[10.5px] font-semibold text-slate-500">{{ dato.label }}</dt>
                  <dd class="text-[12px] font-black" :class="dato.class || 'text-[#102372]'">
                    {{ dato.value }}
                  </dd>
                </div>
              </dl>

              <p
                class="mt-2.5 rounded-lg bg-[#f1f6fe] px-2.5 py-2 text-[9.5px] font-semibold leading-4 text-[#102372]"
              >
                {{ contextLabel }}
              </p>
            </section>
          </div>
        </div>

        <footer
          class="flex shrink-0 items-center justify-end gap-2 border-t border-[#dfe5ee] bg-white px-4 py-3"
        >
          <button
            type="button"
            class="h-8 rounded-lg border border-[#cfd8e6] bg-white px-4 text-[11px] font-black text-slate-600 transition hover:border-[#ff6600] hover:text-[#ff6600]"
            @click="$emit('close')"
          >
            Cancelar
          </button>

          <button
            type="button"
            class="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#ff6600] px-4 text-[11px] font-black text-white transition hover:bg-[#e65c00] disabled:cursor-not-allowed disabled:opacity-50"
            :disabled="busy"
            @click="$emit('download', { ...opciones })"
          >
            <MaintenanceTabIcon name="download" class="h-3.5 w-3.5" />
            {{ busy ? "Generando..." : "Descargar PDF" }}
          </button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import { computed, reactive } from "vue"

import MaintenanceTabIcon from "./MaintenanceTabIcon.vue"
import { buildMaintenanceDetailGroups } from "../../utils/reports/export/maintenanceReportModel.js"

const props = defineProps({
  rows: { type: Array, default: () => [] },
  contextLabel: { type: String, default: "" },
  busy: { type: Boolean, default: false },
})

defineEmits(["close", "download"])

const SECCIONES = [
  {
    id: "includeAssets",
    label: "Tabla de activos",
    hint: "Un renglón por vehículo con su odómetro, sus horas y qué está haciendo ahora.",
  },
  {
    id: "includeDetail",
    label: "Detalle por tipo de mantención",
    hint: "Un bloque por tipo, con la última, la próxima y cuánto falta.",
  },
]

const opciones = reactive({ includeAssets: true, includeDetail: true })

const resumen = computed(() => {
  const grupos = buildMaintenanceDetailGroups(props.rows)
  const planes = props.rows.flatMap((row) =>
    row.typeFocused ? (row.focusPlan ? [row.focusPlan] : []) : row.plans || [],
  )
  const vencidas = planes.filter((plan) => plan.status === "vencida").length

  return [
    { label: "Vehículos", value: String(props.rows.length) },
    { label: "Mantenciones", value: String(planes.length) },
    {
      label: "Bloques por tipo",
      value: opciones.includeDetail ? String(grupos.length) : "—",
      class: opciones.includeDetail ? "text-[#102372]" : "text-slate-300",
    },
    {
      label: "Vencidas",
      value: String(vencidas),
      class: vencidas ? "text-rose-700" : "text-[#102372]",
    },
  ]
})
</script>

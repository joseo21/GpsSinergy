<template>
  <!--
    El tablero se arma desde QUE DECIDE el usuario al abrirlo, no desde
    que datos hay. Son cuatro preguntas, en este orden:

      que urge ahora        -> la banda de accion
      como viene la flota   -> las cuatro tarjetas
      que atiendo hoy       -> la tabla
      que falta configurar  -> la columna de al lado

    Cada bloque toma el alto de su contenido. Un bloque vacio estirado a
    media pantalla era el problema anterior.
  -->
  <div class="flex h-full min-h-0 flex-col gap-2 overflow-auto">
    <!-- ===================================================== -->
    <!-- BANDA DE ACCION                                       -->
    <!-- Lo unico que importa ahora. Cambia segun que urge:    -->
    <!-- vencidas > sin configurar > sin lectura > al dia.     -->
    <!-- ===================================================== -->
    <section
      class="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded border px-4 py-2.5"
      :class="bannerClass"
    >
      <div class="flex min-w-0 items-center gap-2.5">
        <span
          class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-black"
          :class="bannerIconClass"
        >
          {{ bannerIcon }}
        </span>

        <div class="min-w-0">
          <p class="truncate text-[13px] font-black" :class="bannerTitleClass">
            {{ banner.title }}
          </p>
          <p class="truncate text-[10.5px] font-semibold text-slate-600">{{ banner.detail }}</p>
        </div>
      </div>

      <button
        v-if="banner.action && canManage"
        type="button"
        class="h-8 shrink-0 rounded px-4 text-[11px] font-black text-white transition"
        :class="
          banner.level === 'critical'
            ? 'bg-[#d03b3b] hover:bg-[#b32e2e]'
            : 'bg-[#ff6600] hover:bg-[#e65c00]'
        "
        @click="$emit('action', banner.action)"
      >
        {{ banner.actionLabel }}
      </button>
    </section>

    <!-- ===================================================== -->
    <!-- LAS CUATRO TARJETAS                                   -->
    <!-- Tres niveles: etiqueta, cifra, y la linea que la      -->
    <!-- vuelve decidible. "2 por vencer" no dice si hay que   -->
    <!-- llamar al taller; "la proxima: Frenos, Camion 3" si.  -->
    <!-- ===================================================== -->
    <section class="grid shrink-0 gap-2 sm:grid-cols-2 xl:grid-cols-4">
      <component
        :is="card.action ? 'button' : 'div'"
        v-for="card in cards"
        :key="card.id"
        :type="card.action ? 'button' : undefined"
        class="rounded border border-[#d8dee8] bg-white px-3.5 py-3 text-left transition"
        :class="card.action ? 'hover:border-[#ff6600] hover:shadow-sm' : ''"
        @click="card.action && $emit('action', card.action)"
      >
        <div class="flex items-center justify-between gap-2">
          <p class="text-[9.5px] font-black uppercase tracking-[0.09em] text-slate-500">
            {{ card.label }}
          </p>
          <span v-if="card.action" class="text-[10px] font-black text-[#ff6600]">›</span>
        </div>

        <!-- Cifra principal sin `tabular-nums`: a tamaño grande los
             dígitos de ancho fijo dejan huecos. -->
        <p class="mt-1.5 text-[30px] font-black leading-none" :class="toneClass(card.tone)">
          {{ card.isCurrency ? formatCurrency(card.value) : card.value }}
        </p>

        <p
          class="mt-1.5 truncate text-[10.5px] font-bold"
          :class="
            card.id === 'cost' && card.delta !== null ? deltaClass(card.delta) : 'text-slate-600'
          "
        >
          {{ card.support }}
        </p>

        <p v-if="card.extra" class="truncate text-[10px] font-semibold text-slate-400">
          {{ card.id === "cost" ? `${formatCurrency(card.yearValue)} en el año` : card.extra }}
        </p>
      </component>
    </section>

    <!-- ===================================================== -->
    <!-- QUE ATENDER  +  SIN CONFIGURAR                        -->
    <!-- Dos columnas, cada una a su alto (`items-start`). Un  -->
    <!-- bloque vacio ocupa dos lineas, no media pantalla.     -->
    <!-- ===================================================== -->
    <section class="grid shrink-0 items-start gap-2 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <article class="overflow-hidden rounded border border-[#d8dee8] bg-white">
        <header
          class="flex items-baseline justify-between gap-2 border-b border-[#d8dee8] bg-[#f8fafc] px-3 py-2"
        >
          <p class="text-[10px] font-black uppercase tracking-[0.09em] text-slate-600">
            Qué atender
          </p>
          <p class="text-[9.5px] font-bold tabular-nums text-slate-400">
            {{ attention.length }} de {{ plans.length }} planes
          </p>
        </header>

        <div v-if="attention.length" class="max-h-[320px] overflow-auto">
          <table class="min-w-full border-collapse text-left text-[11.5px]">
            <thead class="sticky top-0 z-10 bg-[#102372] text-[9px] uppercase tracking-[0.07em]">
              <tr>
                <th class="px-2.5 py-1.5 font-black text-white">Vehículo</th>
                <th class="px-2.5 py-1.5 font-black text-white">Mantención</th>
                <th class="px-2.5 py-1.5 text-right font-black text-white">Falta</th>
                <th class="px-2.5 py-1.5 font-black text-white">Estado</th>
                <th class="px-2.5 py-1.5"></th>
              </tr>
            </thead>

            <tbody>
              <tr
                v-for="plan in attention"
                :key="plan.id"
                class="border-b border-[#eef2f7] last:border-b-0 hover:bg-[#f8fafc]"
              >
                <td class="px-2.5 py-1.5">
                  <p class="truncate font-bold text-[#102372]">{{ plan.assetName }}</p>
                  <p
                    v-if="plan.assetPatente"
                    class="text-[9.5px] font-bold uppercase text-slate-400"
                  >
                    {{ plan.assetPatente }}
                  </p>
                </td>

                <td class="px-2.5 py-1.5 font-semibold text-slate-700">{{ plan.name }}</td>

                <td
                  class="whitespace-nowrap px-2.5 py-1.5 text-right font-black tabular-nums"
                  :class="plan.remaining < 0 ? 'text-[#d03b3b]' : 'text-slate-700'"
                >
                  {{ formatRemaining(plan.remaining, plan.criterion) }}
                </td>

                <td class="px-2.5 py-1.5">
                  <span
                    class="inline-flex items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[9.5px] font-black"
                    :class="chipClass(plan.status)"
                  >
                    <span
                      class="h-1.5 w-1.5 rounded-full"
                      :class="getPlanStatus(plan.status).dotClass"
                    />
                    {{ getPlanStatus(plan.status).label }}
                  </span>
                </td>

                <td class="px-2.5 py-1.5 text-right">
                  <button
                    v-if="canManage && plan.status !== 'en-taller'"
                    type="button"
                    class="h-6 whitespace-nowrap rounded border border-[#cfd8e6] bg-white px-2 text-[9.5px] font-black text-[#102372] transition hover:border-[#ff6600] hover:text-[#ff6600]"
                    @click="$emit('open-order', plan)"
                  >
                    Abrir OT
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Vacío: dos líneas, no media pantalla. -->
        <p v-else class="px-3 py-3 text-[11px] font-semibold text-slate-500">
          <template v-if="plans.length">
            Nada vencido ni por vencer. Los {{ plans.length }}
            {{ plans.length === 1 ? "plan cargado está al día" : "planes cargados están al día" }}.
          </template>
          <template v-else>
            Todavía no hay mantenciones cargadas. Revisión técnica y permiso de circulación
            funcionan en cualquier equipo, aunque no reporte odómetro.
          </template>
        </p>
      </article>

      <!--
        Sin configurar deja de estar escondido abajo: es lo mas
        accionable de la pantalla cuando el modulo recien arranca, con
        un boton por vehiculo.
      -->
      <article class="overflow-hidden rounded border border-[#d8dee8] bg-white">
        <header
          class="flex items-baseline justify-between gap-2 border-b border-[#d8dee8] bg-[#f8fafc] px-3 py-2"
        >
          <p class="text-[10px] font-black uppercase tracking-[0.09em] text-slate-600">
            Sin configurar
          </p>
          <p class="text-[9.5px] font-bold tabular-nums text-slate-400">
            {{ unconfigured.length }} de {{ fleetRows.length }}
          </p>
        </header>

        <div v-if="unconfigured.length" class="max-h-[320px] overflow-auto">
          <div
            v-for="fila in unconfigured"
            :key="fila.assetId"
            class="flex items-center justify-between gap-2 border-b border-[#eef2f7] px-3 py-1.5 last:border-b-0 hover:bg-[#f8fafc]"
          >
            <div class="min-w-0">
              <p class="truncate text-[11px] font-bold text-[#102372]">{{ fila.assetName }}</p>
              <p v-if="fila.assetPatente" class="text-[9.5px] font-bold uppercase text-slate-400">
                {{ fila.assetPatente }}
              </p>
            </div>

            <button
              v-if="canManage"
              type="button"
              class="h-6 shrink-0 rounded border border-[#cfd8e6] bg-white px-2 text-[9.5px] font-black text-[#102372] transition hover:border-[#ff6600] hover:text-[#ff6600]"
              @click="$emit('new-plan', fila)"
            >
              + plan
            </button>
          </div>
        </div>

        <p v-else class="px-3 py-3 text-[11px] font-semibold text-slate-500">
          Todos los vehículos tienen al menos una mantención configurada.
        </p>

        <footer
          v-if="unconfigured.length > 1 && canManage"
          class="border-t border-[#eef2f7] bg-[#f8fafc] px-3 py-2"
        >
          <button
            type="button"
            class="h-7 w-full rounded bg-[#102372] text-[10px] font-black text-white transition hover:bg-[#0c1b59]"
            @click="$emit('action', 'types')"
          >
            Aplicar un tipo a los {{ unconfigured.length }}
          </button>
        </footer>
      </article>
    </section>
  </div>
</template>

<script setup>
import { computed } from "vue"

import {
  buildActionBanner,
  buildAttentionRows,
  buildDashboardCards,
} from "../../utils/maintenance/maintenanceChartUtils.js"
import {
  formatCurrency,
  formatRemaining,
  getPlanStatus,
} from "../../utils/maintenance/maintenanceFormatUtils.js"

const props = defineProps({
  fleetRows: {
    type: Array,
    default: () => [],
  },
  plans: {
    type: Array,
    default: () => [],
  },
  orders: {
    type: Array,
    default: () => [],
  },
  canManage: {
    type: Boolean,
    default: false,
  },
})

defineEmits(["open-order", "new-plan", "action"])

const banner = computed(() => buildActionBanner(props.fleetRows, props.plans))
const cards = computed(() => buildDashboardCards(props.plans, props.orders))
const attention = computed(() => buildAttentionRows(props.plans))

const unconfigured = computed(() => {
  return props.fleetRows.filter((fila) => fila.status === "sin-configurar")
})

const BANNER = {
  critical: {
    box: "border-[#d03b3b]/40 bg-[#fef2f2]",
    icon: "bg-[#d03b3b] text-white",
    title: "text-[#b32e2e]",
    glyph: "!",
  },
  warning: {
    box: "border-[#ff6600]/40 bg-[#fff7ed]",
    icon: "bg-[#ff6600] text-white",
    title: "text-[#9a3412]",
    glyph: "!",
  },
  ok: {
    box: "border-[#d8dee8] bg-white",
    icon: "bg-emerald-500 text-white",
    title: "text-[#102372]",
    glyph: "✓",
  },
}

const bannerClass = computed(() => BANNER[banner.value.level].box)
const bannerIconClass = computed(() => BANNER[banner.value.level].icon)
const bannerTitleClass = computed(() => BANNER[banner.value.level].title)
const bannerIcon = computed(() => BANNER[banner.value.level].glyph)

const TONES = {
  critical: "text-[#d03b3b]",
  warning: "text-amber-600",
  info: "text-[#2563eb]",
  neutral: "text-[#102372]",
  muted: "text-slate-300",
}

const toneClass = (tone) => TONES[tone] || TONES.neutral

const deltaClass = (delta) => (delta > 0 ? "text-[#d03b3b]" : "text-emerald-700")

const CHIPS = {
  vencida: "bg-rose-50 text-rose-700",
  proxima: "bg-amber-50 text-amber-700",
  "en-taller": "bg-blue-50 text-blue-700",
}

const chipClass = (status) => CHIPS[status] || "bg-slate-100 text-slate-600"
</script>

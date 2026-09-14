<template>
  <!--
    Una tarjeta por vehiculo, no una fila de planilla.
    Antes todo pesaba igual -- texto gris en columnas -- y la mirada no
    tenia donde apoyarse. Ahora la tarjeta se lee en dos mitades:

      izquierda  = el VEHICULO   (que esta haciendo ahora mismo)
      derecha    = la MANTENCION (que le falta y que se puede hacer)

    Los dos colores no se pisan porque no comparten lugar: el estado del
    equipo va en relleno pleno a la izquierda, la urgencia del plan en
    una barra fina al borde y en la pastilla de la derecha.
  -->
  <div class="flex h-full min-h-0 flex-col gap-1.5">
    <div class="min-h-0 flex-1 space-y-2 overflow-y-auto pr-0.5">
      <article
        v-for="row in rows"
        :key="row.assetId"
        class="group relative flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-2.5 overflow-hidden rounded-xl border bg-white py-3 pl-4 pr-3 transition"
        :class="
          selectedId === row.assetId
            ? 'border-[#ff6600] shadow-[0_1px_3px_rgba(255,102,0,0.18)]'
            : 'border-[#dfe5ee] hover:border-[#c3cede] hover:shadow-[0_2px_6px_rgba(16,35,114,0.07)]'
        "
        @click="$emit('select', row)"
      >
        <!-- Urgencia del plan: una barra al filo. Lo vencido se ve antes
             de leer nada, sin gritar en el medio de la tarjeta. -->
        <span class="absolute inset-y-0 left-0 w-1" :class="ACENTO[row.status] || ''"></span>

        <!-- ===================================================== -->
        <!-- EL VEHICULO: lo primero que se nota                   -->
        <!-- ===================================================== -->
        <div
          class="flex w-[68px] shrink-0 flex-col items-center gap-1 self-stretch border-r border-slate-100 pr-3"
        >
          <span
            class="relative flex h-10 w-10 items-center justify-center rounded-lg"
            :class="vehiculo(row).caja"
          >
            <MaintenanceTabIcon name="fleet" class="h-5 w-5" />
            <span
              v-if="row.onRoute"
              class="absolute -right-1 -top-1 h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400 ring-2 ring-white"
            ></span>
          </span>

          <span
            class="text-center text-[8.5px] font-black uppercase leading-tight tracking-wide"
            :class="vehiculo(row).texto"
          >
            {{ vehiculo(row).label }}
            <span v-if="row.onRoute && row.speed" class="block font-black">
              {{ row.speed }} km/h
            </span>
          </span>
        </div>

        <!-- Identidad y lectura del equipo -->
        <div class="min-w-[160px] flex-1">
          <p
            class="truncate text-[15px] font-black leading-none text-[#102372]"
            :title="etiqueta(row).title"
          >
            {{ etiqueta(row).primary }}
          </p>

          <p
            class="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-[11px] font-bold text-slate-600"
          >
            <template v-if="formatOdometer(row.odometerKm)">
              {{ formatOdometer(row.odometerKm) }}
            </template>
            <!-- Sin lectura es un guion, no una frase gris repetida en
                 cada fila: la ausencia no puede pesar mas que el dato. -->
            <span v-else class="text-slate-300" title="El equipo no reporta odómetro">—</span>

            <template v-if="formatEngineHours(row.engineHours)">
              <span class="text-slate-300">·</span>
              <span>{{ formatEngineHours(row.engineHours) }}</span>
            </template>

            <span v-if="etiqueta(row).secondary" class="truncate font-semibold text-slate-400">
              · {{ etiqueta(row).secondary }}
            </span>
          </p>
        </div>

        <!-- ===================================================== -->
        <!-- LA MANTENCION                                         -->
        <!-- ===================================================== -->
        <div class="min-w-[190px] flex-1">
          <template v-if="row.focusPlan">
            <p class="truncate text-[12px] font-bold text-slate-700">{{ row.focusPlan.name }}</p>
            <p class="mt-1 text-[11px] font-black" :class="getPlanStatus(row.status).textClass">
              {{ formatRemaining(row.focusPlan.remaining, row.focusPlan.criterion) }}
              <span v-if="row.planCount > 1" class="font-bold text-slate-400">
                · {{ row.planCount }} planes
              </span>
            </p>
          </template>

          <!-- Sin plan la tarjeta no repite un cartel gris: ofrece el
               unico paso que tiene sentido. El mensaje y la accion son
               la misma cosa, asi que ocupan un solo elemento. -->
          <button
            v-else-if="canManage"
            type="button"
            class="inline-flex h-8 items-center gap-1.5 rounded-lg border border-dashed border-[#cfd8e6] px-3 text-[10.5px] font-black text-slate-500 transition hover:border-[#ff6600] hover:bg-[#fff7ed] hover:text-[#ff6600]"
            @click.stop="$emit('new-plan', row)"
          >
            <MaintenanceTabIcon name="plus" class="h-3.5 w-3.5" />
            {{ typeLabel ? `Configurar “${typeLabel}”` : "Configurar mantención" }}
          </button>

          <p v-else class="text-[11px] font-semibold text-slate-400">Sin mantención configurada</p>

          <p
            v-if="typeLabel && !row.focusPlan && row.planCount"
            class="mt-1 text-[10px] font-semibold text-slate-400"
          >
            tiene otras {{ row.planCount }}
          </p>
        </div>

        <!-- Estado del plan y acciones, juntos y a la derecha -->
        <div class="ml-auto flex shrink-0 items-center gap-2">
          <span
            v-if="row.focusPlan"
            class="inline-flex min-w-[88px] items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[10.5px] font-black"
            :class="PILDORAS[row.status] || PILDORAS['sin-configurar']"
          >
            <span
              class="h-1.5 w-1.5 rounded-full"
              :class="getPlanStatus(row.status).dotClass"
            ></span>
            {{ getPlanStatus(row.status).label }}
          </span>

          <!-- Un solo control con dos botones, en vez de tres botones
               sueltos repetidos siete veces. -->
          <div class="flex overflow-hidden rounded-lg border border-[#dfe5ee]">
            <button
              type="button"
              class="grid h-8 w-8 place-items-center text-slate-500 transition hover:bg-[#f1f5fb] hover:text-[#102372]"
              title="Ver el detalle del vehículo"
              @click.stop="$emit('select', row)"
            >
              <MaintenanceTabIcon name="eye" class="h-4 w-4" />
            </button>

            <button
              v-if="canManage && row.focusPlan"
              type="button"
              class="grid h-8 w-8 place-items-center border-l border-[#dfe5ee] text-slate-500 transition hover:bg-[#fff7ed] hover:text-[#ff6600]"
              title="Agregar una mantención a este vehículo"
              @click.stop="$emit('new-plan', row)"
            >
              <MaintenanceTabIcon name="plus" class="h-4 w-4" />
            </button>
          </div>
        </div>
      </article>

      <p v-if="!rows.length" class="py-12 text-center text-[11px] font-bold text-slate-400">
        {{ emptyLabel }}
      </p>
    </div>

    <footer v-if="rows.length" class="shrink-0 px-1 text-[10px] font-bold text-slate-500">
      {{ rows.length }} de {{ totalCount }} vehículos
      <span v-if="onRouteCount" class="text-emerald-700">· {{ onRouteCount }} en ruta ahora</span>
    </footer>
  </div>
</template>

<script setup>
import { computed } from "vue"

import MaintenanceTabIcon from "./MaintenanceTabIcon.vue"
import {
  formatAssetLabel,
  formatEngineHours,
  formatOdometer,
  formatRemaining,
  getPlanStatus,
} from "../../utils/maintenance/maintenanceFormatUtils.js"

const props = defineProps({
  rows: { type: Array, default: () => [] },
  totalCount: { type: Number, default: 0 },
  selectedId: { type: String, default: null },
  canManage: { type: Boolean, default: false },
  typeLabel: { type: String, default: "" },
  emptyLabel: { type: String, default: "No hay vehículos que coincidan." },
})

defineEmits(["select", "new-plan"])

/*
 * El estado del equipo va en relleno pleno: es lo unico de la tarjeta
 * que cambia solo, minuto a minuto, y tiene que verse de lejos.
 *
 * El ambar queda reservado para "proxima mantencion", asi que un motor
 * encendido usa el azul corporativo: no es una advertencia.
 */
const VEHICULO = {
  moving: { caja: "bg-emerald-500 text-white", texto: "text-emerald-700", label: "En ruta" },
  idle: { caja: "bg-[#3b5bbf] text-white", texto: "text-[#3b5bbf]", label: "Encendido" },
  stopped: { caja: "bg-slate-500 text-white", texto: "text-slate-500", label: "Detenido" },
  offline: { caja: "bg-slate-200 text-slate-400", texto: "text-slate-400", label: "Sin señal" },
}

const SIN_DATOS = {
  caja: "bg-slate-200 text-slate-400",
  texto: "text-slate-400",
  label: "Sin datos",
}

/* La urgencia del plan, al filo de la tarjeta. */
const ACENTO = {
  vencida: "bg-[#d03b3b]",
  proxima: "bg-[#fab219]",
  "en-taller": "bg-[#3b5bbf]",
}

const PILDORAS = {
  "al-dia": "bg-emerald-50 text-emerald-700",
  proxima: "bg-amber-50 text-amber-700",
  vencida: "bg-rose-50 text-rose-700",
  "en-taller": "bg-blue-50 text-blue-700",
  "sin-lectura": "bg-slate-100 text-slate-600",
  "sin-configurar": "bg-slate-100 text-slate-500",
}

const vehiculo = (row) => VEHICULO[row.state] || SIN_DATOS

const etiqueta = (row) => formatAssetLabel(row)

const onRouteCount = computed(() => props.rows.filter((fila) => fila.onRoute).length)
</script>

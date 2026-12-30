<!--
  El panel de "Como llegar a una geocerca".

  Solo dibuja: la lista ordenada, el resumen y los mensajes llegan armados
  desde `useRouteToGeofence`. Aca no se calcula distancia ni se consulta nada.
-->
<template>
  <div class="pointer-events-none absolute bottom-3 right-3 top-3 z-[560] flex w-[292px] flex-col" data-arrastrable :style="arrastre.estilo.value">
    <div
      class="pointer-events-auto flex min-h-0 flex-col overflow-hidden rounded-xl border border-white/70 bg-white/97 shadow-xl backdrop-blur-md"
      data-prueba="ruta-panel"
    >
      <!-- SE MUEVE Y SE MINIMIZA (30-12-2026, geofences-4). -->
      <header class="flex items-start justify-between gap-2 border-b border-[#e6ebf3] px-3 py-2 sm:cursor-move" title="Arrastrar para mover" data-prueba="ruta-mover" @pointerdown="arrastre.alBajar">
        <div class="min-w-0">
          <p class="text-[9px] font-black uppercase tracking-[0.12em] text-slate-400">
            Cómo llegar a una geocerca
          </p>
          <p class="mt-0.5 truncate text-[12px] font-black text-[#102372]">
            {{ nombreDelActivo }}
          </p>
        </div>

        <button
          type="button"
          class="h-6 w-6 shrink-0 rounded-md border border-[#d8dee8] text-[12px] font-black leading-none text-slate-500 transition hover:border-[#ff6600] hover:text-[#ff6600]"
          :title="minimizado ? 'Mostrar' : 'Minimizar'"
          :aria-expanded="!minimizado"
          data-prueba="ruta-minimizar"
          @click="minimizado = !minimizado"
        >
          {{ minimizado ? "▢" : "–" }}
        </button>
        <button
          type="button"
          class="h-6 w-6 shrink-0 rounded-md border border-[#d8dee8] text-[12px] font-black leading-none text-slate-500 transition hover:border-[#ff6600] hover:text-[#ff6600]"
          title="Cerrar"
          @click="emit('cerrar')"
        >
          ×
        </button>
      </header>
      <div v-show="!minimizado" class="flex min-h-0 flex-col" data-prueba="ruta-cuerpo">

      <!--
        El error va ARRIBA de la lista y no en lugar de ella: si falla una
        geocerca, el usuario tiene que poder elegir otra sin reabrir el menu.
      -->
      <p
        v-if="error"
        class="border-b border-[#ffe0c7] bg-[#fff6ef] px-3 py-2 text-[10px] font-semibold leading-snug text-[#c2410c]"
      >
        {{ error }}
      </p>

      <div v-if="resumen" class="border-b border-[#e6ebf3] bg-[#f8fafc] px-3 py-2">
        <p class="truncate text-[10px] font-bold uppercase tracking-[0.08em] text-slate-500">
          {{ resumen.geocerca }}
        </p>
        <p class="mt-0.5 text-[15px] font-black leading-tight text-[#102372]">
          {{ resumen.resumen }}
        </p>
        <p v-if="resumen.entradaEnCalle" class="mt-1 text-[10px] font-semibold text-slate-500">
          Entrada por {{ resumen.entradaEnCalle }}
        </p>
        <ul class="mt-1 space-y-0.5">
          <li
            v-for="nota in resumen.notas"
            :key="nota"
            class="text-[9px] font-semibold leading-snug"
            :class="esAdvertencia(nota) ? 'text-[#c2410c]' : 'text-slate-400'"
          >
            {{ esAdvertencia(nota) ? "⚠ " : "· " }}{{ nota }}
          </li>
        </ul>
      </div>

      <p
        v-if="calculando"
        class="border-b border-[#e6ebf3] px-3 py-2 text-[10px] font-bold text-[#ff6600]"
      >
        Calculando la ruta por calles…
      </p>

      <div v-if="geocercas.length" class="min-h-0 flex-1 overflow-y-auto py-1">
        <button
          v-for="fila in geocercas"
          :key="fila.id"
          type="button"
          class="flex w-full items-center gap-2 px-3 py-1.5 text-left transition hover:bg-[#eef3ff]"
          :class="esElegida(fila) ? 'bg-[#eef3ff]' : ''"
          :disabled="calculando"
          @click="emit('elegir', fila.geocerca)"
        >
          <span class="min-w-0 flex-1">
            <span class="block truncate text-[11px] font-bold text-[#172033]">
              {{ fila.nombre }}
            </span>
            <span v-if="fila.grupo" class="block truncate text-[9px] font-semibold text-slate-400">
              {{ fila.grupo }}
            </span>
          </span>

          <span v-if="fila.distancia" class="shrink-0 text-[10px] font-black text-slate-500">
            {{ fila.distancia }}
          </span>
        </button>
      </div>

      <p v-else-if="!error" class="px-3 py-3 text-[10px] font-semibold text-slate-500">
        No hay geocercas para mostrar.
      </p>

      <p
        v-if="geocercas.length"
        class="border-t border-[#e6ebf3] px-3 py-1.5 text-[9px] font-semibold text-slate-400"
      >
        Ordenadas por distancia en línea recta al vehículo.
      </p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref as refMin } from "vue"
import { useArrastrable } from "../../../composables/ui/useArrastrable.js"
const arrastre = useArrastrable()
const minimizado = refMin(false)
import { computed } from "vue"

const props = defineProps({
  activo: {
    type: Object,
    default: null,
  },
  geocercas: {
    type: Array,
    default: () => [],
  },
  geocercaElegida: {
    type: Object,
    default: null,
  },
  calculando: {
    type: Boolean,
    default: false,
  },
  error: {
    type: String,
    default: "",
  },
  resumen: {
    type: Object,
    default: null,
  },
})

const emit = defineEmits(["cerrar", "elegir"])

const nombreDelActivo = computed(() => {
  const activo = props.activo || {}
  const patente = String(activo.patente || activo.plate || "").trim()
  const nombre = String(activo.nombre || activo.name || "").trim()

  if (nombre && patente && nombre !== patente) return `${nombre} · ${patente}`

  return nombre || patente || "Activo"
})

const esElegida = (fila) => {
  return Boolean(props.geocercaElegida) && fila.id === props.geocercaElegida.id
}

/* La nota de peso y altura se ve distinta: no es una aclaracion, es un riesgo. */
const esAdvertencia = (nota) => /restricciones de peso/i.test(nota)
</script>

<template>
  <!--
    LAS DETENCIONES Y LOS VIAJES, en orden, como los dice el servidor
    (`/api/viajes`). Hasta el 30-10-2026 el itinerario mostraba solo
    cuantas paradas hubo; ahora las lista, porque la detencion deducida de
    un hueco del equipo tiene que verse distinta de una con puntos
    (decision del 30-10-2026).
  -->
  <section
    v-if="grupos.length"
    class="rounded-xl border border-[#d8dee8] bg-white shadow-sm"
    data-prueba="tramos-itinerario"
  >
    <button
      type="button"
      class="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
      :aria-expanded="abierto"
      data-prueba="titulo-tramos"
      @click="emit('update:abierto', !abierto)"
    >
      <span class="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">
        Detenciones y viajes
      </span>
      <span class="truncate text-[11px] font-bold text-[#102372]">
        {{ resumen }}
      </span>
    </button>

    <div v-if="abierto" class="max-h-72 overflow-y-auto border-t border-[#eef1f6] px-3 py-2">
      <p
        v-for="g in grupos.filter((x) => !x.disponibles)"
        :key="`sin-${g.id}`"
        class="py-1 text-[11px] font-semibold text-[#b32e2e]"
      >
        {{ g.nombre ? `${g.nombre}: ` : "" }}no se pudieron traer las detenciones. Probá Actualizar.
      </p>

      <div v-for="g in grupos.filter((x) => x.disponibles)" :key="g.id" class="py-1">
        <p v-if="grupos.length > 1" class="pb-1 text-[11px] font-black text-[#102372]">{{ g.nombre }}</p>
        <p v-if="!g.tramos.length" class="py-1 text-[11px] text-slate-500">
          Sin detenciones de {{ g.minMinutos }} min o más ni viajes en el período.
        </p>
        <ol class="space-y-1">
          <li
            v-for="t in g.tramos"
            :key="`${t.tipo}-${t.inicio}`"
            class="flex items-start gap-2 rounded-md px-2 py-1.5 text-[11px]"
            :class="claseDeFila(t)"
            :data-prueba="t.deducida ? 'tramo-deducida' : `tramo-${t.tipo}`"
          >
            <span class="mt-1 h-2 w-2 shrink-0 rounded-full" :class="t.tipo === 'viaje' ? 'bg-[#102372]' : 'bg-[#ff6600]'"></span>
            <span class="shrink-0 font-mono tabular-nums text-slate-600" :class="g.variosDias ? 'w-[124px]' : 'w-[86px]'">
              {{ hora(t.inicioLocal, g.variosDias) }}–{{ hora(t.finLocal, false) }}
            </span>
            <span class="min-w-0 flex-1">
              <span class="block truncate font-semibold" :class="t.deducida ? 'italic text-slate-600' : 'text-[#1c2433]'">
                {{ textoDeTramo(t) }}
              </span>
              <span v-if="t.direccion && t.tipo === 'detencion'" class="block truncate text-slate-500">
                {{ t.direccion }}
              </span>
            </span>
            <span
              v-if="bordeDeTramo(t)"
              class="shrink-0 rounded bg-[#eef1f7] px-1.5 py-0.5 text-[9px] font-black uppercase text-slate-500"
            >
              {{ bordeDeTramo(t) }}
            </span>
          </li>
        </ol>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed } from "vue"
import { bordeDeTramo, textoDeTramo } from "../../../utils/activos/viajesDelServidor.js"

const props = defineProps({
  routes: {
    type: Array,
    default: () => [],
  },
  // Plegado o no, recordado por persona (29-12-2026): lo decide el panel.
  abierto: {
    type: Boolean,
    default: true,
  },
})
const emit = defineEmits(["update:abierto"])

const grupos = computed(() =>
  props.routes
    .filter((r) => r?.summary)
    .map((r) => ({
      id: String(r.asset?.id || r.id),
      nombre: r.asset?.displayName || r.asset?.patente || r.asset?.name || "",
      disponibles: r.summary.viajesDisponibles !== false,
      tramos: r.summary.tramos || [],
      minMinutos: r.summary.stopsMinMinutes || 10,
      variosDias: new Set((r.summary.tramos || []).map((t) => String(t.inicioLocal).slice(0, 10))).size > 1,
    })),
)

const resumen = computed(() => {
  const tramos = grupos.value.flatMap((g) => g.tramos)
  const d = tramos.filter((t) => t.tipo === "detencion").length
  const v = tramos.length - d
  return `${d} ${d === 1 ? "detención" : "detenciones"} · ${v} ${v === 1 ? "viaje" : "viajes"}`
})

/* «26-10 12:51» si el periodo tiene varios dias; si no, la hora sola. */
const hora = (local, conDia) => {
  const t = String(local || "")
  return conDia ? `${t.slice(8, 10)}-${t.slice(5, 7)} ${t.slice(11, 16)}` : t.slice(11, 16)
}

const claseDeFila = (t) => {
  if (t.deducida) return "border border-dashed border-[#c7ced9] bg-[#f8fafc]"
  return t.tipo === "detencion" ? "bg-[#fff7ed]" : "bg-[#f4f6fb]"
}
</script>

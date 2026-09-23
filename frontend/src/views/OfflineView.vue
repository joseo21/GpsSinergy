<!--
  Equipos sin reporte.

  El mapa contaba los offline, pero un equipo desconectado hace diez
  minutos y uno mudo hace tres dias se veian igual. Aca se separan, y lo
  primero de la lista es lo mas grave: un corte de alimentacion va arriba
  de todo aunque lleve menos tiempo callado, porque es la senal mas fuerte
  de que alguien desconecto el equipo o se corto un cable.
-->
<template>
  <div class="@container/offline flex h-full flex-col gap-4 p-4">
    <header class="flex flex-wrap items-center justify-between gap-3">
      <div class="min-w-0">
        <h1 class="truncate text-lg font-black text-[#102372]">Equipos sin reporte</h1>
        <p class="text-xs text-slate-500">
          Sin novedades por más de {{ resumen.normalMinutos ?? 30 }} min.
          Revisión a partir de {{ resumen.umbralHoras ?? 6 }} h.
        </p>
      </div>

      <div class="flex items-center gap-2">
        <input
          v-model="busqueda"
          type="search"
          placeholder="Buscar equipo, patente o IMEI"
          class="h-9 w-56 rounded-xl border border-slate-200 px-3 text-xs outline-none focus:border-[#ff6600]"
        />
        <button
          type="button"
          class="h-9 rounded-xl bg-[#102372] px-3 text-xs font-bold text-white disabled:opacity-40"
          :disabled="!visibles.length || exportando"
          @click="exportar"
        >
          {{ exportando ? "Generando…" : "Exportar a Excel" }}
        </button>
        <button
          type="button"
          class="h-9 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-600"
          :disabled="cargando"
          @click="cargar"
        >
          {{ cargando ? "…" : "Actualizar" }}
        </button>
      </div>
    </header>

    <!-- Las tarjetas filtran la lista, como en Mantenciones -->
    <div class="grid grid-cols-2 gap-3 @2xl/offline:grid-cols-4">
      <button
        v-for="grupo in GRUPOS_SIN_REPORTE"
        :key="grupo.id"
        type="button"
        class="rounded-2xl border px-3 py-2.5 text-left transition-colors"
        :class="
          filtro === grupo.id
            ? 'border-[#ff6600] bg-[#fff4ec]'
            : 'border-slate-200 bg-white hover:border-slate-300'
        "
        @click="alternarFiltro(grupo.id)"
      >
        <div class="flex items-baseline justify-between gap-2">
          <span class="truncate text-[11px] font-black uppercase tracking-wide text-slate-500">
            {{ grupo.label }}
          </span>
          <span
            class="text-xl font-black"
            :class="grupo.id === 'corte-alimentacion' ? 'text-[#9a2a2a]' : 'text-[#102372]'"
          >
            {{ conteoPorGrupo[grupo.id] ?? 0 }}
          </span>
        </div>
        <p class="mt-0.5 truncate text-[10px] text-slate-400">{{ grupo.detalle }}</p>
      </button>
    </div>

    <p v-if="error" class="rounded-xl bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
      {{ error }}
    </p>

    <div class="min-h-0 flex-1 overflow-auto rounded-2xl border border-slate-200 bg-white">
      <p v-if="!cargando && !visibles.length" class="p-8 text-center text-xs text-slate-400">
        {{
          filtro ? "Ningún equipo en esta categoría." : "Toda la flota está reportando."
        }}
      </p>

      <ul v-else class="divide-y divide-slate-100">
        <li
          v-for="equipo in visibles"
          :key="equipo.id"
          class="flex flex-wrap items-start gap-x-4 gap-y-2 px-4 py-3"
          :class="equipo.clase === 'corte-alimentacion' ? 'bg-[#fff6f6]' : ''"
        >
          <div class="min-w-[180px] flex-1">
            <div class="flex items-center gap-2">
              <span
                class="rounded-md px-1.5 py-0.5 text-[10px] font-black"
                :class="claseDeEtiqueta(equipo.clase)"
              >
                {{ equipo.etiqueta }}
              </span>
              <span class="truncate text-sm font-bold text-slate-800">{{ equipo.nombre }}</span>
            </div>
            <p class="mt-0.5 text-[11px] text-slate-400">
              {{ equipo.patente || "Sin patente" }} · {{ equipo.imei }}
            </p>
          </div>

          <div class="min-w-[130px]">
            <p class="text-[10px] font-black uppercase tracking-wide text-slate-400">
              Sin reportar
            </p>
            <p class="text-sm font-bold text-slate-800" :title="equipo.ultimoReporteTexto">
              {{ equipo.tiempoMudo }}
            </p>
            <p v-if="equipo.clase === 'nunca-reporto'" class="text-[10px] text-slate-400">
              Alta hace {{ equipo.diasDesdeAlta }} días
            </p>
            <p v-else class="text-[10px] text-slate-400">{{ equipo.ultimoReporteTexto }}</p>
          </div>

          <div class="min-w-[150px]">
            <p class="text-[10px] font-black uppercase tracking-wide text-slate-400">
              Al cortarse
            </p>
            <p class="text-xs font-bold text-slate-700">{{ equipo.estadoAlCortarse }}</p>
            <p class="text-[10px] text-slate-500">
              Alim. {{ equipo.alimentacionTexto }} · Bat. {{ equipo.bateria.texto }}
              <span
                v-if="equipo.bateria.nivel === 'habitual'"
                class="font-bold text-slate-600"
                title="Se cortó con la batería como siempre: algo lo apagó, no se quedó sin energía"
              >
                (la de siempre)
              </span>
            </p>
          </div>

          <div class="min-w-[200px] flex-1">
            <p class="text-[10px] font-black uppercase tracking-wide text-slate-400">
              Última posición
            </p>
            <p class="truncate text-xs text-slate-700">
              {{ equipo.direccion || (equipo.tienePosicion ? "Resolviendo dirección…" : "—") }}
            </p>
            <button
              v-if="equipo.tienePosicion"
              type="button"
              class="mt-0.5 text-[11px] font-bold text-[#ff6600] hover:underline"
              @click="verEnMapa(equipo)"
            >
              Ver en el mapa
            </button>
            <p v-else class="text-[10px] text-slate-400">Sin posición conocida</p>
          </div>
        </li>
      </ul>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from "vue"
import { useRoute, useRouter } from "vue-router"

import {
  GRUPOS_SIN_REPORTE,
  useEquiposSinReporte,
} from "../composables/offline/useEquiposSinReporte.js"
import { exportarEquiposSinReporte } from "../services/offline/offlineExportService.js"

const route = useRoute()
const router = useRouter()

const companyId = computed(() => {
  const id = route.params.empresaId
  return id ? `company-${String(id).padStart(3, "0")}` : ""
})

const {
  visibles,
  resumen,
  conteoPorGrupo,
  cargando,
  error,
  filtro,
  busqueda,
  alternarFiltro,
  cargar,
} = useEquiposSinReporte(companyId)

const exportando = ref(false)

const claseDeEtiqueta = (clase) => {
  if (clase === "corte-alimentacion") return "bg-[#9a2a2a] text-white"
  if (clase === "requiere-revision") return "bg-[#ff6600] text-white"
  if (clase === "nunca-reporto") return "bg-slate-600 text-white"
  return "bg-slate-200 text-slate-700"
}

const verEnMapa = (equipo) => {
  const base = route.params.empresaId ? `/app/${route.params.empresaId}/activos` : "/activos"

  router.push({ path: base, query: { activo: equipo.id, lat: equipo.lat, lng: equipo.lng } })
}

const exportar = async () => {
  exportando.value = true
  try {
    await exportarEquiposSinReporte(visibles.value, { empresa: route.params.empresaId || "" })
  } finally {
    exportando.value = false
  }
}
</script>

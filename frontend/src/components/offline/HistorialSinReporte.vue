<template>
  <!--
    EL HISTORIAL DE DESCONEXIONES (paquete 7, 12-11-2026): una fila por
    equipo con sus silencios TERMINADOS del periodo, y al abrirla cada
    silencio con su desde, hasta y duracion. Sale de
    `/api/offline/historial`, que usa la misma cuenta que la condicion
    «sin reportar» de las alertas: 30 minutos o mas sin un paquete.

    Desde el 13-11-2026 con el estilo de la tabla del historial del
    diseño de Sebastián (`historyTableColumns` de su `UnreportedView`).
  -->
  <section class="flex min-h-[420px] min-w-0 flex-col overflow-hidden rounded-lg border border-[#dbe3ee] bg-white shadow-sm xl:h-full xl:min-h-0">
    <p v-if="recorte" class="mx-4 mt-3 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-[14px] font-medium text-amber-800" data-prueba="historial-recorte">
      Se miraron los últimos {{ recorte.diasMedidos }} de {{ recorte.diasPedidos }} días: el período completo son
      {{ millones(recorte.puntosDeLaVentanaCompleta) }} de lecturas y la consulta se acota en {{ millones(recorte.tope) }}.
    </p>

    <DesconexionesDeEquipo
      v-if="elegido"
      :grupo="elegido"
      :sin-reportar-ahora="sinReportarAhora.has(elegido.id)"
      class="h-full px-4"
      @volver="abiertoId = null"
    />

    <div v-else class="min-h-0 flex-1 overflow-auto">
      <div
        v-if="grupos.length"
        class="table-grid hidden shrink-0 border-b border-[#dfe6ef] bg-[#f7f9fc] py-3 text-[14px] font-black uppercase text-slate-500 lg:grid"
        :style="GRILLA"
      >
        <div v-for="col in COLUMNAS" :key="col.clave" role="columnheader" :aria-sort="ariaSort(col.clave)">
          <span v-if="col.clave === 'acciones'" class="block text-center">Acciones</span>
          <button v-else type="button" class="table-sort-button" :title="`Ordenar por ${col.rotulo}`" @click="ordenar(col.clave)">
            {{ col.rotulo }}
            <SvgIcon
              :name="orden.clave === col.clave && orden.sentido === 'asc' ? 'chevron-up' : 'chevron-down'"
              class="h-4 w-4 shrink-0"
              :class="orden.clave === col.clave ? 'text-[#102372]' : 'text-slate-400'"
            />
          </button>
        </div>
      </div>

      <article
        v-for="g in paginaActual.filas"
        :key="g.id"
        class="border-b border-[#e5eaf1] last:border-b-0"
        :data-prueba="`historial-${g.dbId}`"
      >
        <div class="table-grid items-center py-3 hover:bg-[#fafcff] lg:min-h-[92px]" :style="esAncho ? GRILLA : null">
          <div class="flex min-w-0 items-center gap-3 lg:pr-4">
            <span class="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-[#edf0f5] text-[#29456f]" aria-hidden="true">
              <img v-if="imagenDe(g)" :src="imagenDe(g)" alt="" width="48" height="48" class="h-12 w-12 object-contain" loading="lazy" />
              <SvgIcon v-else name="vehiculos" class="h-6 w-6" />
            </span>
            <div class="min-w-0">
              <strong class="block truncate text-[16px] font-black text-[#102372]">{{ g.nombre }}</strong>
              <span class="mt-1 block truncate text-[15px] font-semibold text-[#526b94]">{{ g.patente || "Sin patente" }}</span>
              <span class="mt-1 block text-[12px] font-medium tabular-nums text-slate-400">{{ g.imei }}</span>
              <span v-if="sinReportarAhora.has(g.id)" class="mt-1 block text-[13px] font-bold text-red-700" data-prueba="historial-sin-reportar-ahora">
                Actualmente sin reportar
              </span>
              <span class="mt-2 block text-[14px] text-[#526b94] lg:hidden">
                <strong class="text-[16px] font-black text-[#102372]">{{ g.cuantas }}</strong>
                {{ g.cuantas === 1 ? "desconexión" : "desconexiones" }}<template v-if="g.cuantas !== g.enTotal"> de {{ g.enTotal }} en total</template>
                <span class="block">Volvió el {{ formatearFechaHoraCorta(g.ultimaVuelta) }}</span>
              </span>
            </div>
          </div>
          <div class="hidden pr-3 text-[17px] font-bold text-[#102372] lg:block" data-prueba="historial-cuenta">
            {{ g.cuantas }}
            <p v-if="g.cuantas !== g.enTotal" class="mt-1 text-[13px] font-normal text-[#526b94]">de {{ g.enTotal }} en total</p>
          </div>
          <div class="hidden pr-3 text-[15px] text-[#526b94] lg:block" data-prueba="historial-volvio">
            {{ formatearFechaHoraCorta(g.ultimaVuelta) }}
          </div>
          <div class="col-span-full mt-3 flex flex-col items-center gap-1 lg:col-span-1 lg:mt-0 lg:py-2">
            <button type="button" class="module-button row-action-button" data-prueba="historial-ver" @click="abiertoId = g.id">
              Ver desconexiones
            </button>
          </div>
        </div>
      </article>

      <div v-if="!grupos.length && !cargando" class="grid min-h-[260px] place-items-center p-6 text-center" data-prueba="historial-vacio">
        <div>
          <p class="text-[16px] font-black text-[#102372]">
            {{ hayBusqueda ? "No hay equipos con desconexiones para esta búsqueda" : "Ninguna desconexión terminada en el período" }}
          </p>
          <p v-if="!hayBusqueda" class="mt-1 text-[14px] text-[#526b94]">
            Cuenta los silencios de {{ pisoMinutos }} minutos o más que ya volvieron a reportar.
          </p>
        </div>
      </div>
      <p v-if="cargando && !grupos.length" class="p-8 text-center text-[14px] text-[#526b94]">
        Leyendo la telemetría del período…
      </p>
    </div>

    <footer
      v-if="grupos.length && !elegido"
      class="mt-auto flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#dfe6ef] px-4 py-2"
    >
      <span class="text-[15px] font-medium text-[#526b94]" data-prueba="historial-mostrando">
        Mostrando {{ paginaActual.desde }} a {{ paginaActual.hasta }} de {{ grupos.length }}
        {{ grupos.length === 1 ? "equipo" : "equipos" }}
      </span>
      <div class="flex flex-wrap items-center gap-2">
        <select v-model.number="porPagina" class="module-button h-8" aria-label="Equipos por página">
          <option v-for="n in POR_PAGINA" :key="n" :value="n">{{ n }} por página</option>
        </select>
        <button type="button" class="page-button" :disabled="paginaActual.actual <= 1" aria-label="Página anterior" @click="numero = paginaActual.actual - 1">
          <SvgIcon name="chevron-left" class="h-4 w-4" />
        </button>
        <span class="text-[14px] font-semibold text-[#102372]" aria-live="polite">{{ paginaActual.actual }} / {{ paginaActual.paginas }}</span>
        <button type="button" class="page-button" :disabled="paginaActual.actual >= paginaActual.paginas" aria-label="Página siguiente" @click="numero = paginaActual.actual + 1">
          <SvgIcon name="chevron-right" class="h-4 w-4" />
        </button>
      </div>
    </footer>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"

import SvgIcon from "../icons/SvgIcon.vue"
import DesconexionesDeEquipo from "./DesconexionesDeEquipo.vue"
import { formatearFechaHoraCorta } from "../../utils/formatoHora.js"
import { POR_PAGINA, pagina } from "../../utils/offline/sinReporteLista.js"

const props = defineProps({
  grupos: { type: Array, default: () => [] },
  cargando: { type: Boolean, default: false },
  recorte: { type: Object, default: null },
  pisoMinutos: { type: Number, default: 30 },
  hayBusqueda: { type: Boolean, default: false },
  // La imagen del vehiculo la resuelve la pantalla, con la flota en memoria.
  imagenDe: { type: Function, default: () => "" },
  // Los ids que HOY estan en la lista de ahora: «Actualmente sin reportar».
  sinReportarAhora: { type: Set, default: () => new Set() },
})

// Sus cuatro columnas del historial (`historyTableColumns`), con sus
// anchos minimos. El tiempo total va debajo de la cuenta, como su «de N
// en total».
const COLUMNAS = [
  { clave: "nombre", rotulo: "Equipo / patente", ancho: 280, pista: "1.6fr" },
  { clave: "cuantas", rotulo: "Desconexiones terminadas", ancho: 190, pista: "1fr" },
  { clave: "ultimaVuelta", rotulo: "Volvió a reportar", ancho: 210, pista: "1fr" },
  { clave: "acciones", rotulo: "Acciones", ancho: 200, pista: "200px" },
]
const GRILLA = {
  gridTemplateColumns: COLUMNAS.map((c) => (c.pista.endsWith("fr") ? `minmax(${c.ancho}px, ${c.pista})` : c.pista)).join(" "),
}

const esAncho = ref(true)
let consulta = null
const alCambiar = (e) => {
  esAncho.value = e.matches
}
onMounted(() => {
  consulta = window.matchMedia("(min-width: 1024px)")
  esAncho.value = consulta.matches
  consulta.addEventListener("change", alCambiar)
})
onBeforeUnmount(() => consulta?.removeEventListener("change", alCambiar))

// «Ver desconexiones» abre el detalle EN LUGAR de la tabla, como el suyo.
// Por id: el grupo se rearma al cambiar un filtro.
const abiertoId = ref(null)
const elegido = computed(() => props.grupos.find((g) => g.id === abiertoId.value) || null)

// Su orden por columna: asc, desc y de vuelta al de llegada (el que volvio
// a reportar mas recientemente primero).
const orden = ref({ clave: "", sentido: "asc" })
const ordenar = (clave) => {
  const o = orden.value
  orden.value = o.clave !== clave ? { clave, sentido: "asc" } : o.sentido === "asc" ? { clave, sentido: "desc" } : { clave: "", sentido: "asc" }
}
const ariaSort = (clave) =>
  clave === "acciones" ? undefined : orden.value.clave === clave ? (orden.value.sentido === "asc" ? "ascending" : "descending") : "none"
const colador = new Intl.Collator("es", { numeric: true, sensitivity: "base" })
const comparar = (a, b, clave) =>
  clave === "nombre" ? colador.compare(String(a.nombre || ""), String(b.nombre || ""))
    : clave === "cuantas" ? a.cuantas - b.cuantas
      : Date.parse(a.ultimaVuelta) - Date.parse(b.ultimaVuelta)
const ordenados = computed(() => {
  const { clave, sentido } = orden.value
  if (!clave) return props.grupos
  return [...props.grupos].sort((a, b) => (sentido === "asc" ? 1 : -1) * comparar(a, b, clave))
})

const porPagina = ref(POR_PAGINA[0])
const numero = ref(1)
const paginaActual = computed(() => pagina(ordenados.value, numero.value, porPagina.value))
watch([() => props.grupos, porPagina, orden], () => {
  numero.value = 1
})

const millones = (n) =>
  `${(Number(n || 0) / 1e6).toLocaleString("es-CL", { maximumFractionDigits: 1 })} millones`
</script>

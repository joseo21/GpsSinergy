<template>
  <!--
    LAS DESCONEXIONES DE UN EQUIPO (17-11-2026): lo que se abre con «Ver
    desconexiones» en el Historial. Copia de `UnreportedHistoryDetail.vue`
    del diseño de Sebastián: reemplaza a la tabla, con «Volver a resultados»
    arriba, y una fila por desconexion con cuando dejo de reportar, cuando
    volvio y cuanto duro.

    Su cuarta columna --el dato del GPS al cortarse y las llamadas a la
    empresa-- no tiene backend: la API guarda el silencio (inicio, fin y
    duracion, de `sin_reportar.huecos()`) y no lo que el equipo decia al
    cortarse ni las consultas. Va con «Integración pendiente».
  -->
  <section class="flex min-h-0 flex-1 flex-col text-[#102372]" aria-label="Desconexiones del equipo" data-prueba="historial-detalle">
    <div class="history-scroll min-h-0 flex-1 overflow-auto">
      <header class="flex flex-wrap items-center justify-between gap-3 border-b border-[#dbe3ee] py-4">
        <div>
          <button type="button" class="back-button" data-prueba="historial-volver" @click="$emit('volver')">
            <SvgIcon name="chevron-left" class="h-5 w-5" />Volver a resultados
          </button>
          <h2 class="mt-3 text-[22px] font-bold">{{ grupo.nombre }}</h2>
          <p class="mt-1 text-[15px] text-[#526b94]">
            {{ grupo.patente || "Sin patente" }} · <span class="tabular-nums">{{ grupo.imei }}</span>
          </p>
          <p class="mt-2 font-bold">
            {{ grupo.cuantas }} {{ grupo.cuantas === 1 ? "desconexión terminada" : "desconexiones terminadas"
            }}<span v-if="grupo.cuantas !== grupo.enTotal"> de {{ grupo.enTotal }} en total</span>
          </p>
          <p v-if="sinReportarAhora" class="mt-2 font-bold text-red-700">Actualmente sin reportar</p>
        </div>
      </header>
      <table class="history-table w-full min-w-[720px] border-collapse text-left text-[15px]">
        <colgroup>
          <col style="width: 20%" />
          <col style="width: 19%" />
          <col style="width: 16%" />
          <col style="width: 45%" />
        </colgroup>
        <thead class="bg-[#f7f9fc]">
          <tr>
            <th v-for="col in COLUMNAS" :key="col.clave" :aria-sort="ariaSort(col.clave)">
              <button v-if="col.ordena" type="button" class="sort-button" @click="ordenar(col.clave)">
                {{ col.rotulo
                }}<SvgIcon :name="orden.clave === col.clave && orden.sentido === 'asc' ? 'chevron-up' : 'chevron-down'" class="h-4 w-4 shrink-0" />
              </button>
              <span v-else class="sort-button">{{ col.rotulo }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="e in pagina.filas" :key="e.inicio" :data-prueba="`historial-desconexion-${e.inicio}`">
            <td class="font-bold">{{ formatearFechaHoraCorta(e.inicio) }}</td>
            <td>{{ formatearFechaHoraCorta(e.fin) }}</td>
            <td><strong>{{ formatOfflineDuration(e.duracionS) }}</strong></td>
            <td class="text-[#63748e]" title="La plataforma guarda cuándo se cortó y cuándo volvió, no el dato del GPS al cortarse ni las llamadas">
              Integración pendiente
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <footer class="flex flex-wrap items-center justify-between gap-3 border-t border-[#dbe3ee] py-3 text-[15px]">
      <span>{{ pagina.desde }} a {{ pagina.hasta }} de {{ grupo.cuantas }} desconexiones</span>
      <div class="flex items-center gap-3">
        <select v-model.number="porPagina" aria-label="Desconexiones por página">
          <option v-for="n in [5, 10, 20]" :key="n" :value="n">{{ n }} por página</option>
        </select>
        <button type="button" aria-label="Página anterior" :disabled="pagina.actual <= 1" @click="numero = pagina.actual - 1">
          <SvgIcon name="chevron-left" class="h-5 w-5" />
        </button>
        <span>{{ pagina.actual }} / {{ pagina.paginas }}</span>
        <button type="button" aria-label="Página siguiente" :disabled="pagina.actual >= pagina.paginas" @click="numero = pagina.actual + 1">
          <SvgIcon name="chevron-right" class="h-5 w-5" />
        </button>
      </div>
    </footer>
  </section>
</template>

<script setup>
import { computed, ref, watch } from "vue"

import SvgIcon from "../icons/SvgIcon.vue"
import { formatOfflineDuration } from "../../utils/activos/offlineDuration.js"
import { formatearFechaHoraCorta } from "../../utils/formatoHora.js"
import { pagina as paginar } from "../../utils/offline/sinReporteLista.js"

const props = defineProps({
  grupo: { type: Object, required: true },
  sinReportarAhora: { type: Boolean, default: false },
})
defineEmits(["volver"])

// Sus cuatro columnas, con sus mismos rotulos.
const COLUMNAS = [
  { clave: "inicio", rotulo: "Dejó de reportar", ordena: true },
  { clave: "fin", rotulo: "Volvió a reportar", ordena: true },
  { clave: "duracionS", rotulo: "Duración", ordena: true },
  { clave: "dato", rotulo: "Dato GPS / llamada" },
]

// Su orden: asc, desc y de vuelta al de llegada (la mas nueva primero).
const orden = ref({ clave: "", sentido: "asc" })
const ordenar = (clave) => {
  const o = orden.value
  orden.value = o.clave !== clave ? { clave, sentido: "asc" } : o.sentido === "asc" ? { clave, sentido: "desc" } : { clave: "", sentido: "asc" }
}
const ariaSort = (clave) => (orden.value.clave === clave ? (orden.value.sentido === "asc" ? "ascending" : "descending") : "none")
const valor = (e, clave) => (clave === "duracionS" ? Number(e.duracionS) || 0 : Date.parse(e[clave]))
const episodios = computed(() => {
  const { clave, sentido } = orden.value
  if (!clave) return props.grupo.episodios
  const s = sentido === "asc" ? 1 : -1
  return [...props.grupo.episodios].sort((a, b) => s * (valor(a, clave) - valor(b, clave)))
})

// Su pagina arranca en 20 por pagina.
const porPagina = ref(20)
const numero = ref(1)
watch([porPagina, orden], () => (numero.value = 1))
const pagina = computed(() => paginar(episodios.value, numero.value, porPagina.value))
</script>

<style scoped>
/* Copiado de `UnreportedHistoryDetail.vue` del diseño. */
.history-table {
  table-layout: fixed;
}
th,
td {
  padding: 18px 14px;
  border-bottom: 1px solid #dbe3ee;
  vertical-align: top;
}
th {
  font-size: 14px;
  padding: 8px 16px;
}
td {
  padding: 14px 16px;
  overflow-wrap: anywhere;
}
.sort-button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border: 0;
  padding: 0;
  text-align: left;
  font-weight: 700;
  background: transparent;
  min-height: 36px;
}
button,
select {
  min-height: 44px;
  border: 1px solid #d5deea;
  border-radius: 6px;
  padding: 8px 12px;
  background: white;
  color: #102372;
  cursor: pointer;
}
.back-button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-weight: 700;
}
button:disabled {
  opacity: 0.4;
  cursor: default;
}
button:focus-visible,
select:focus-visible {
  outline: 3px solid #2563eb;
  outline-offset: 2px;
}
</style>

<!--
  UN GRUPO: un vehículo, una regla, un día.

  POR QUÉ EXISTE, con el número: la regla de 100 km/h dejó 1.070 alertas
  pendientes en un día y medio, y son 107 grupos --el mayor, 68 avisos
  del mismo camión el mismo día--. Mil setenta filas no se leen, y
  paginarlas tampoco alcanza: el grupo de 68 se lleva una página y media
  y entierra a los otros 106.

  UN GRUPO DE UNO SE DIBUJA COMO UNA ALERTA, no como un grupo de uno:
  pedirle un clic de más para ver una sola alerta sería castigar el caso
  normal por el caso repetido.
-->
<template>
  <!-- grupo de una sola: la alerta, tal cual -->
  <AlertaFila
    v-if="grupo.cuantas === 1 && unica"
    :alerta="unica"
    :marcada="marcadas.has(String(unica.id))"
    @atender="$emit('atender', unica)"
    @marcar="$emit('marcar', unica)"
  />

  <article
    v-else
    :data-prueba="`grupo-${grupo.clave}`"
    class="rounded-xl border border-[#d8dee8] border-l-[3px] bg-white"
    :style="{ borderLeftColor: COLORES[grupo.nivel] || '#94a3b8' }"
  >
    <div class="flex flex-wrap items-start gap-2.5 p-3">
      <div class="min-w-0 flex-[999_1_280px]">
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="sg-chip" :class="claseDeNivel(grupo.nivel)">
            {{ rotuloDeNivel(grupo.nivel) }}
          </span>
          <h2 class="m-0 text-[13px] font-black text-[#102372]">
            {{ nombreDeEquipo(grupo) }}
          </h2>
          <span class="text-[11px] font-bold text-slate-600">{{ grupo.reglaNombre }}</span>
          <span
            :data-prueba="`cuantas-${grupo.clave}`"
            class="sg-chip bg-[#102372] text-white"
          >
            {{ cuantosAvisos(grupo.cuantas) }}
          </span>
        </div>

        <p class="m-0 mt-1 text-[11px] font-bold text-[#0f172a]">
          {{ resumenDeGrupo(grupo) }}
        </p>
        <p class="m-0 mt-0.5 text-[10px] font-semibold text-slate-500">
          {{ diaEnPalabras }} · de {{ hora(grupo.primera) }} a {{ hora(grupo.ultima) }}
          <template v-if="grupo.pendientes !== grupo.cuantas">
            · {{ grupo.pendientes }} sin cerrar
          </template>
        </p>
      </div>

      <div class="flex shrink-0 flex-col items-end gap-1.5">
        <span class="sg-chip" :class="claseDeEdad(grupo.antiguedadS)">
          {{ antiguedadEnPalabras(grupo.antiguedadS) }}
        </span>

        <div class="flex items-center gap-1.5">
          <button
            type="button"
            :data-prueba="`ver-${grupo.clave}`"
            class="h-7 rounded-lg border border-[#d8dee8] bg-white px-2.5 text-[9px] font-black uppercase tracking-[0.06em] text-[#102372] transition hover:border-[#FF6600]"
            @click="$emit('desplegar', grupo)"
          >
            {{ abierto ? "Ocultar" : `Ver ${grupo.cuantas}` }}
          </button>
          <!--
            ATENDER EL GRUPO ENTERO. No se marca de a una para cerrar 68
            avisos del mismo camión del mismo día: eso es una sola
            decisión, y el historial igual queda alerta por alerta.
          -->
          <button
            v-if="grupo.pendientes && !grupo.historicas"
            type="button"
            :data-prueba="`grupo-atender-${grupo.clave}`"
            class="h-7 rounded-lg bg-[#FF6600] px-3 text-[9px] font-black uppercase tracking-[0.06em] text-white transition hover:bg-[#e65c00]"
            @click="$emit('atender-grupo', grupo)"
          >
            Atender {{ grupo.pendientes }}
          </button>
        </div>
      </div>
    </div>

    <div
      v-if="abierto"
      :data-prueba="`desplegado-${grupo.clave}`"
      class="flex flex-col gap-2 border-t border-[#eef2f7] bg-[#f8fafc] p-3"
    >
      <p
        v-if="!alertas.length"
        class="m-0 text-[10px] font-bold text-slate-500"
      >
        Cargando los {{ grupo.cuantas }} avisos…
      </p>
      <!--
        SIN REPETIR EL VEHÍCULO NI LA REGLA en cada una: ya están en la
        cabecera del grupo, y repetirlos 68 veces es ruido que tapa lo
        que cambia, que es la hora y la velocidad.
      -->
      <AlertaFila
        v-for="a in alertas"
        :key="a.id"
        :alerta="a"
        :con-vehiculo="false"
        :marcada="marcadas.has(String(a.id))"
        @atender="$emit('atender', a)"
        @marcar="$emit('marcar', a)"
      />
    </div>
  </article>
</template>

<script setup>
import { computed } from "vue"

import AlertaFila from "./AlertaFila.vue"
import { antiguedadEnPalabras } from "../../composables/alertas/useAlertas.js"
import {
  COLORES,
  claseDeEdad,
  claseDeNivel,
  cuantosAvisos,
  nombreDeEquipo,
  resumenDeGrupo,
  rotuloDeNivel,
} from "../../utils/alertas/alertaTextos.js"
import { formatearDia, formatearHoraCorta } from "../../utils/formatoHora.js"

const props = defineProps({
  grupo: { type: Object, required: true },
  alertas: { type: Array, default: () => [] },
  abierto: { type: Boolean, default: false },
  marcadas: { type: Set, default: () => new Set() },
})

defineEmits(["desplegar", "atender", "atender-grupo", "marcar"])

/*
 * UN GRUPO DE UNO SE DIBUJA COMO LA ALERTA, y la alerta VIENE EN EL
 * GRUPO: el servidor la manda en el mismo viaje (`grupo.alerta`), así
 * que no hace falta un pedido por fila ni un clic para ver una sola.
 *
 * Y es la fila completa y no un resumen: el aviso de por qué llegó
 * tarde, las correcciones y el historial de atenciones son de la alerta,
 * no del grupo. Sin esto quedaba la mitad de la fila, y lo encontró el
 * arnés contra la API de verdad --no la revisión del código-- buscando
 * el aviso de atraso que ya estaba probado.
 */
const unica = computed(() => props.alertas[0] || props.grupo.alerta || null)

/*
 * EL DÍA VIENE COMO `YYYY-MM-DD` Y NO SE PASA POR `new Date()`: una
 * fecha de la base ya es un día de Chile, y `new Date("2026-10-21")` la
 * toma como medianoche UTC, que acá es el día anterior a las 21:00. Es
 * el mismo error que corrió todas las fechas del informe básico.
 */
const diaEnPalabras = computed(() => formatearDia(props.grupo.dia, "—"))

const hora = (iso) => formatearHoraCorta(iso, "—")
</script>

<style scoped>
.sg-chip {
  border-radius: 6px;
  padding: 2px 6px;
  font-size: 9px;
  font-weight: 900;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  white-space: nowrap;
}
</style>

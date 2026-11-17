<!--
  UNA ALERTA. La fila de la bandeja y la de un grupo desplegado.

  Vive en un componente porque se dibuja en los dos lugares, y una copia
  se separa sola: lo que se perdería es justamente lo que esta fila tiene
  de delicado --el aviso de atraso con su motivo, las correcciones
  completas y el historial de atenciones--, que es lo que alguien lee
  cuando algo salió mal.
-->
<template>
  <article
    :data-prueba="`alerta-${alerta.id}`"
    class="rounded-xl border border-[#d8dee8] border-l-[3px] bg-white p-3"
    :style="{ borderLeftColor: COLORES[alerta.nivel] || '#94a3b8' }"
  >
    <div class="flex flex-wrap items-start gap-2.5">
      <!--
        LA CASILLA SOLO DONDE SE PUEDE ATENDER. Una histórica no se
        atiende --el servidor devuelve 400-- así que ofrecer marcarla
        sería ofrecer una acción que falla.
      -->
      <label
        v-if="seleccionable"
        class="mt-0.5 flex shrink-0 cursor-pointer items-center"
      >
        <input
          type="checkbox"
          :data-prueba="`marcar-${alerta.id}`"
          :checked="marcada"
          class="h-4 w-4 cursor-pointer accent-[#FF6600]"
          @change="$emit('marcar', alerta)"
        />
      </label>

      <div class="min-w-0 flex-[999_1_280px]">
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="sg-chip" :class="claseDeNivel(alerta.nivel)">
            {{ rotuloDeNivel(alerta.nivel) }}
          </span>
          <h3 v-if="conVehiculo" class="m-0 text-[13px] font-black text-[#102372]">
            {{ nombreDeEquipo(alerta) }}
          </h3>
          <span v-if="conVehiculo" class="text-[11px] font-bold text-slate-600">
            {{ alerta.reglaNombre }}
          </span>
        </div>

        <p class="m-0 mt-1 text-[11px] font-bold text-[#0f172a]">
          {{ detalleEnPalabras(alerta) }}
        </p>
        <!--
          «DURÓ 0 S» NO SE ESCRIBE. Hay episodios INSTANTÁNEOS --un cruce
          de geocerca y «cambia de valor»-- donde el inicio y el fin son
          el mismo instante: decir que duró cero segundos se lee como un
          dato que falta, cuando en realidad el hecho no tiene duración.
        -->
        <p class="m-0 mt-0.5 text-[10px] font-semibold text-slate-500">
          {{ fechaHora(alerta.inicio) }}
          <template v-if="Number(alerta.duracionS) > 0">
            · duró {{ duracion(alerta.duracionS) }}
          </template>
          · detectada {{ cuandoSeSupo(alerta) }}
        </p>

        <!--
          LAS EXPRESIONES DE UNA COMBINADA, con sus TRES respuestas.

          Tilde, cruz y «sin dato» son tres cosas distintas: una señal
          que no vino no cumple ni deja de cumplir, y pintarla como cruz
          afirmaría que se midió y no se cumplió. Con «coincidir parte»
          esta fila es lo único que dice de qué habla el aviso.
        -->
        <div
          v-if="expresiones.length"
          :data-prueba="`expresiones-${alerta.id}`"
          class="mt-1.5 flex flex-wrap gap-x-3.5 gap-y-1"
        >
          <span
            v-for="(x, i) in expresiones"
            :key="i"
            class="inline-flex items-center gap-1 text-[11px] font-bold"
            :class="x.cumple === null ? 'text-slate-500' : 'text-[#0f172a]'"
          >
            <svg
              v-if="x.cumple === true"
              class="h-3 w-3 shrink-0" viewBox="0 0 24 24" fill="none"
              stroke="#166534" stroke-width="3" stroke-linecap="round"
              stroke-linejoin="round" aria-hidden="true"
            >
              <path d="M4 12l5 5L20 6" />
            </svg>
            <svg
              v-else-if="x.cumple === false"
              class="h-3 w-3 shrink-0" viewBox="0 0 24 24" fill="none"
              stroke="#94a3b8" stroke-width="3" stroke-linecap="round"
              stroke-linejoin="round" aria-hidden="true"
            >
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
            <svg
              v-else
              class="h-3 w-3 shrink-0" viewBox="0 0 24 24" fill="none"
              stroke="#94a3b8" stroke-width="2.5" stroke-linecap="round"
              stroke-linejoin="round" aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8v4M12 16h.01" />
            </svg>
            {{ x.texto }}
            <template v-if="x.valor !== null">· {{ x.valor }}</template>
            <template v-if="x.cumple === null">· sin dato</template>
          </span>
        </div>

        <!--
          UNA ALERTA QUE LLEGÓ TARDE TIENE QUE DECIRLO, y con el motivo:
          «al recuperar datos del equipo» significa que el sistema
          funcionó y el camión guardó los datos; «el pase en vivo no lo
          vio» significa que hay algo que revisar.
        -->
        <p
          v-if="alerta.motivoDelAtraso"
          :data-prueba="`atraso-${alerta.id}`"
          class="m-0 mt-1 inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
          :class="colorDelAtraso(alerta) === 'rojo'
            ? 'bg-[#fee2e2] text-[#991b1b]'
            : 'bg-[#fef3c7] text-[#92400e]'"
        >
          <svg
class="h-3 w-3 shrink-0" viewBox="0 0 24 24" fill="none"
               stroke="currentColor" stroke-width="2.5"
               stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
>
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v5l3 2" />
          </svg>
          {{ atrasoEnPalabras(alerta) }}
        </p>

        <!--
          QUE EL NOCTURNO LA CORRIGIO, en la fila y no solo en el
          historial de abajo: quien la miró ayer tiene que entender por
          qué hoy dice otro número sin desplegar nada.
        -->
        <p
          v-if="alerta.correcciones?.length"
          :data-prueba="`corregida-${alerta.id}`"
          class="m-0 mt-1 inline-flex items-center gap-1 rounded-lg bg-[#eef2ff] px-2 py-1 text-[10px] font-bold text-[#3730a3]"
        >
          <svg
class="h-3 w-3 shrink-0" viewBox="0 0 24 24" fill="none"
               stroke="currentColor" stroke-width="2.5"
               stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"
>
            <path d="M3 12a9 9 0 0 1 15-6.7L21 8" />
            <path d="M21 3v5h-5" />
          </svg>
          {{ correccionEnPalabras(alerta.correcciones[alerta.correcciones.length - 1]) }}
        </p>
      </div>

      <div class="flex shrink-0 flex-col items-end gap-1.5">
        <span class="sg-chip" :class="claseDeEdad(alerta.antiguedadS)">
          {{ antiguedadEnPalabras(alerta.antiguedadS) }}
        </span>
        <!--
          UNA HISTÓRICA NO SE ATIENDE, y el botón no aparece. Es una
          lectura del pasado, no una tarea: nadie va a llamar al conductor
          por un exceso de hace dos meses.
        -->
        <span
          v-if="alerta.historica"
          :data-prueba="`historica-${alerta.id}`"
          class="sg-chip bg-[#ede9fe] text-[#5b21b6]"
          :title="alerta.reglaVersion
            ? `Calculada hacia atrás con la versión ${alerta.reglaVersion} de la regla`
            : 'Calculada hacia atrás'"
        >
          Histórica
        </span>
        <button
          v-else-if="alerta.estado !== 'cerrada'"
          type="button"
          :data-prueba="`atender-${alerta.id}`"
          class="h-7 rounded-lg bg-[#FF6600] px-3 text-[9px] font-black uppercase tracking-[0.06em] text-white transition hover:bg-[#e65c00]"
          @click="$emit('atender', alerta)"
        >
          Atender
        </button>
        <span v-else class="sg-chip bg-[#dcfce7] text-[#166534]">Cerrada</span>
      </div>
    </div>

    <!-- las atenciones: una fila por acción, nunca un campo pisado -->
    <div v-if="alerta.atenciones?.length" class="mt-2.5 border-t border-[#eef2f7] pt-2.5">
      <div
        v-for="(t, i) in alerta.atenciones"
        :key="i"
        class="mb-1 flex flex-wrap items-baseline gap-2"
      >
        <span class="w-[86px] shrink-0 text-[10px] font-black text-slate-400">
          {{ fechaHora(t.cuando) }}
        </span>
        <span class="text-[11px] font-bold text-[#0f172a]">{{ t.autor }}</span>
        <span class="sg-chip shrink-0 bg-[#eef2ff] text-[#102372]">
          {{ ACCIONES[t.accion]?.rotulo || t.accion }}
        </span>
        <span v-if="t.nota" class="text-[11px] font-semibold text-slate-600">
          {{ t.nota }}
        </span>
      </div>
    </div>

    <!--
      LAS CORRECCIONES, COMPLETAS Y NO SOLO LA ÚLTIMA. Mismo molde que
      las atenciones y por la misma razón: se puede corregir más de una
      vez --el nocturno rehace tres días-- así que mostrar sólo la última
      perdería justo el caso que las hace necesarias.
    -->
    <div
      v-if="alerta.correcciones?.length"
      :data-prueba="`correcciones-${alerta.id}`"
      class="mt-2.5 border-t border-[#eef2f7] pt-2.5"
    >
      <div
        v-for="(c, i) in alerta.correcciones"
        :key="i"
        class="mb-1 flex flex-wrap items-baseline gap-2"
      >
        <span class="w-[86px] shrink-0 text-[10px] font-black text-slate-400">
          {{ fechaHora(c.cuando) }}
        </span>
        <span class="sg-chip shrink-0 bg-[#eef2ff] text-[#3730a3]">Corregida</span>
        <span class="text-[11px] font-semibold text-slate-600">
          {{ correccionEnPalabras(c) }}
        </span>
      </div>
    </div>
  </article>
</template>

<script setup>
import { computed } from "vue"

import {
  antiguedadEnPalabras,
  atrasoEnPalabras,
  colorDelAtraso,
  correccionEnPalabras,
} from "../../composables/alertas/useAlertas.js"
import {
  ACCIONES,
  COLORES,
  claseDeEdad,
  claseDeNivel,
  detalleEnPalabras,
  duracion,
  expresionesDeLaAlerta,
  nombreDeEquipo,
  rotuloDeNivel,
} from "../../utils/alertas/alertaTextos.js"
import { formatearFechaHoraCorta } from "../../utils/formatoHora.js"

const props = defineProps({
  alerta: { type: Object, required: true },
  // Dentro de un grupo el vehículo y la regla ya están en la cabecera:
  // repetirlos en cada una de las 68 filas es ruido.
  conVehiculo: { type: Boolean, default: true },
  marcada: { type: Boolean, default: false },
})

defineEmits(["atender", "marcar"])

const seleccionable = computed(
  () => !props.alerta.historica && props.alerta.estado !== "cerrada",
)

/*
 * LAS EXPRESIONES DE UNA COMBINADA. Vacío en los otros diez tipos, así
 * que la fila no cambia para ellos.
 */
const expresiones = computed(() => expresionesDeLaAlerta(props.alerta))

/*
 * LA HORA LA FORMATEA `formatoHora.js`, no esta pantalla: cada pantalla
 * que arma su propio `toLocaleString` es otra oportunidad de que una
 * diga la hora de Chile y otra la del navegador.
 */
const fechaHora = (iso) => formatearFechaHoraCorta(iso, "—")

/**
 * CUÁNTO TARDÓ EN SABERSE, que es distinto de cuándo pasó.
 *
 * LOS SEGUNDOS LOS MANDA EL SERVIDOR (`deteccionS`), restados contra el
 * `now()` de la base: basta que el reloj del navegador esté corrido para
 * que «detectada 5 h después» diga otra cosa.
 */
const cuandoSeSupo = (a) => {
  if (a.deteccionS == null) return a.origen === "vivo" ? "en vivo" : "de noche"

  const s = Math.max(0, Number(a.deteccionS) || 0)
  const como = a.origen === "vivo" ? "" : " (el nocturno)"

  if (s < 120) return `al cerrar${como}`
  if (s < 3600) return `${Math.round(s / 60)} min después${como}`

  return `${Math.round(s / 3600)} h después${como}`
}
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

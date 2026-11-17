<!--
  LAS VARIABLES CALCULADAS DEL VEHÍCULO ELEGIDO, sobre el mapa.

  Hasta el 19-10-2026 una variable calculada activa no se veía en ningún
  lado fuera de la pantalla donde se prueba: se definía, se probaba, se
  activaba, y después no aparecía nunca. Ésta es la primera ventana.

  TRES DECISIONES QUE NO SON DE ESTILO:

  1. **Si el vehículo no tiene ninguna variable activa, la tarjeta no
     existe.** No es una caja vacía que diga «sin variables»: hoy hay
     CERO definiciones en producción, así que un cartel por vehículo
     sería ensuciar el mapa entero para no decir nada. Cuando aparezca la
     primera, aparece la tarjeta.
  2. **No toca los marcadores.** Se cuelga de la selección que el mapa ya
     tenía, así que no hay un `bindPopup` por vehículo: a la escala
     objetivo son 2.049 marcadores y un popup en cada uno se paga
     siempre, se mire o no.
  3. **«Sin dato» se escribe, y con su motivo cuando lo hay.** Un valor
     que no se pudo calcular NO es cero —es la misma regla que el 0 % del
     estanque y el 0 °C de la sonda—, y decir sólo «sin dato» manda a
     revisar el sensor cuando a veces el problema es la ficha sin cargar
     o una definición que quedó vieja.
-->
<template>
  <div
    v-if="variables.length"
    data-prueba="variables-del-vehiculo"
    class="pointer-events-auto w-[268px] overflow-hidden rounded-xl border border-[#d8dee8] bg-white shadow-[0_8px_24px_rgba(15,23,42,0.14)]"
  >
    <div class="flex items-center gap-2 border-b border-[#e5eaf1] px-3 py-2">
      <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#eef2ff]">
        <svg viewBox="0 0 24 24" class="h-3.5 w-3.5 text-[#102372]" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 19h16M7 16V9M12 16V5M17 16v-4" />
        </svg>
      </span>
      <h3 class="truncate text-[11px] font-black text-[#102372]">{{ titulo }}</h3>
    </div>

    <ul class="m-0 list-none p-0">
      <li
        v-for="v in variables"
        :key="v.clave"
        class="border-b border-[#f1f5f9] px-3 py-2 last:border-b-0"
      >
        <div class="flex items-baseline gap-2">
          <span class="min-w-0 flex-1 truncate text-[11px] font-bold text-[#172033]">
            {{ v.etiqueta }}
          </span>
          <span
            class="shrink-0 text-[12px] font-black"
            :class="v.valor === null || v.valor === undefined
              ? 'italic font-bold text-slate-400'
              : 'text-[#102372]'"
          >{{ mostrar(v) }}</span>
        </div>
        <p
          v-if="(v.valor === null || v.valor === undefined) && v.motivo"
          class="m-0 mt-1 text-[10px] font-semibold leading-relaxed text-slate-500"
        >{{ v.motivo }}</p>
      </li>
    </ul>

    <!--
      LA ANTIGÜEDAD DE LA LECTURA, EN PALABRAS Y CON COLOR.

      Es la parte que evita el malentendido caro: la tarjeta decía
      «Apagado» sobre una lectura de hace diez días y eso se lee como el
      estado de ahora. «hace 10 días» en rojo no se puede leer así.

      Los dos cortes —una hora y un día— no son redondos por gusto: un
      equipo que reporta cada minuto y lleva una hora callado ya tiene
      algo raro, y uno que lleva más de un día directamente no está
      contando lo que pasa hoy. Al 19-10-2026 hay 9 equipos activos que
      no reportan hace más de dos días, así que el rojo no es un caso de
      laboratorio.
    -->
    <p
      v-if="cuando"
      data-prueba="antiguedad-lectura"
      class="m-0 flex flex-wrap items-baseline gap-x-1.5 border-t px-3 py-1.5 text-[10px] font-semibold"
      :class="franja.caja"
    >
      <span :class="franja.fuerte">{{ hace }}</span>
      <span :class="franja.suave">· {{ cuando }}</span>
      <span v-if="franja.aviso" class="w-full font-bold" :class="franja.fuerte">
        {{ franja.aviso }}
      </span>
    </p>
  </div>
</template>

<script setup>
import { idDeEquipo } from "../../../utils/ids.js"
import { computed, ref, watch } from "vue"

import { traerVariablesDeEquipo } from "../../../services/activos/variablesCalculadasService.js"

const props = defineProps({
  /* El id del activo elegido, o null. Llega como `asset-12` o como 12. */
  seleccionado: { type: [Number, String], default: null },
  /* El nombre que se ve, para no volver a pedirlo al servidor. */
  titulo: { type: String, default: "Variables calculadas" },
})

const variables = ref([])
const cuando = ref(null)
/* Los segundos los calcula el SERVIDOR contra el `now()` de la base: el
   reloj del navegador puede estar corrido, y justo acá un desfase
   convierte «hace 10 días» en otra cosa. */
const segundos = ref(0)

/*
 * El valor con su unidad, y «sin dato» cuando no hay.
 *
 * Los números van con separador de miles de Chile; el texto va tal cual
 * —una variable puede devolver «En marcha»— y un booleano no se imprime
 * como `true`, que no es castellano.
 */
const mostrar = (v) => {
  const x = v.valor
  if (x === null || x === undefined) return "sin dato"
  if (typeof x === "boolean") return x ? "Sí" : "No"
  if (typeof x === "number") {
    const n = Number.isInteger(x) ? x : Math.round(x * 100) / 100
    return `${n.toLocaleString("es-CL")}${v.unidad ? ` ${v.unidad}` : ""}`
  }
  return `${x}${v.unidad ? ` ${v.unidad}` : ""}`
}

/*
 * «hace 10 días», no «09-10-2026 11:37:57».
 *
 * Una fecha obliga a restar de cabeza para saber si el dato sirve, y
 * nadie lo hace: se lee el valor y se cree. La fecha queda igual al
 * lado, porque para reclamarle a alguien hace falta el día exacto.
 */
const hace = computed(() => {
  const s = Number(segundos.value) || 0
  if (s < 90) return "recién"
  const m = Math.round(s / 60)
  if (m < 60) return `hace ${m} ${m === 1 ? "minuto" : "minutos"}`
  const h = Math.round(s / 3600)
  if (h < 24) return `hace ${h} ${h === 1 ? "hora" : "horas"}`
  const d = Math.floor(s / 86400)
  return `hace ${d} ${d === 1 ? "día" : "días"}`
})

const UNA_HORA = 3600
const UN_DIA = 86400

const franja = computed(() => {
  const s = Number(segundos.value) || 0
  if (s > UN_DIA) {
    return {
      caja: "border-[#f0c2c2] bg-[#fdf2f2]",
      fuerte: "text-[#a12020]",
      suave: "text-[#b86a6a]",
      aviso: "Esto no es el estado de ahora: el equipo no reporta.",
    }
  }
  if (s > UNA_HORA) {
    return {
      caja: "border-[rgba(255,102,0,0.28)] bg-[#fff7ed]",
      fuerte: "text-[#9a4b00]",
      suave: "text-[#b07a3d]",
      aviso: "",
    }
  }
  return {
    caja: "border-[#e5eaf1] bg-[#f8fafc]",
    fuerte: "text-slate-600",
    suave: "text-slate-400",
    aviso: "",
  }
})

const idNumerico = (x) => {
  if (x === null || x === undefined) return null
  const n = Number(idDeEquipo(x))
  return Number.isFinite(n) ? n : null
}

/*
 * Una petición por vehículo elegido, y la respuesta que llega tarde se
 * TIRA: con un clic rápido entre dos vehículos, la del primero puede
 * volver después y dejar sus variables bajo el nombre del segundo.
 */
let enVuelo = 0

watch(() => props.seleccionado, async (valor) => {
  const id = idNumerico(valor)
  const mio = ++enVuelo
  variables.value = []
  cuando.value = null
  segundos.value = 0
  if (id === null) return
  try {
    const r = await traerVariablesDeEquipo(id)
    if (mio !== enVuelo) return
    variables.value = r?.variables || []
    cuando.value = r?.cuando || null
    segundos.value = r?.segundos || 0
  } catch {
    /* Que el servidor no conteste NO puede tapar el mapa con un error:
       esto es información de más sobre un vehículo, no la pantalla. */
    if (mio !== enVuelo) return
    variables.value = []
  }
}, { immediate: true })
</script>

<!--
  COPIAR LA CONFIGURACIÓN DE SENSORES DE UN VEHÍCULO A OTROS.

  Reemplaza al panel masivo de «Señales», que tenía dos defectos que se
  pagaron el 14-10-2026 con 39 etiquetas que nadie verificó:

    1. partía de un FORMULARIO EN BLANCO con un juego sugerido, así que
       se podía aplicar sin leer nada --y se aplicó: las 39 filas tienen
       el mismo instante al microsegundo y los tres textos por defecto--.
       Acá se copia desde un vehículo que alguien configuró de verdad;
    2. copiaba sólo los NOMBRES, que no cambian ningún cálculo, y no los
       RANGOS, que son lo único contra lo que se mide una excursión. Por
       eso había 39 nombres y CERO rangos en toda la flota.

  Y DICE QUÉ VA A PISAR antes de pisarlo. El panel viejo no lo decía.
-->
<template>
  <div class="fixed inset-0 z-[60] flex items-center justify-center bg-[#0c1b59]/35 p-6" v-cuadro="() => emit('close')">
    <div class="flex max-h-full w-full max-w-[640px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
      <!-- CABECERA -->
      <header class="flex shrink-0 items-center gap-3 border-b border-[#edf1f5] bg-[#f8fafc] px-4 py-3">
        <span class="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg bg-[#eef2ff] text-[#102372]">
          <svg viewBox="0 0 24 24" class="h-[17px] w-[17px]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <rect x="9" y="9" width="11" height="11" rx="2" />
            <path d="M15 5H6a2 2 0 0 0-2 2v9" />
          </svg>
        </span>
        <div class="min-w-0">
          <p class="text-[9px] font-black uppercase tracking-[0.1em] text-[#FF6600]">
            Copiar configuración
          </p>
          <h2 class="truncate text-[14px] font-black text-[#102372]">
            Desde {{ origen?.vehiculo || "este vehículo" }}
          </h2>
        </div>
        <button
          type="button"
          aria-label="Cerrar"
          class="ml-auto flex h-[30px] w-[30px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[#d8dee8] bg-white text-slate-500 transition hover:text-[#102372]"
          data-cerrar-cuadro @click="emit('close')"
        >
          <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </header>

      <div class="min-h-0 flex-1 overflow-auto p-4">
        <p v-if="cargando" class="text-[11px] font-semibold text-slate-500">Cargando…</p>
        <p v-else-if="error" class="text-[11px] font-bold text-[#b32e2e]">{{ error }}</p>

        <template v-else>
          <!-- QUÉ COPIAR: dos tarjetas elegibles, no dos casillas sueltas -->
          <div>
            <span class="text-[9px] font-black uppercase tracking-[0.07em] text-slate-400">
              Qué copiar
            </span>
            <div class="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label
                class="flex items-start gap-2.5 rounded-xl border p-2.5 transition"
                :class="hayNombres
                  ? (nombres
                    ? 'cursor-pointer border-[#FF6600] bg-[#fff7ed]'
                    : 'cursor-pointer border-[#e5eaf1] bg-[#f8fafc]')
                  : 'border-[#e5eaf1] bg-[#f8fafc] opacity-60'"
              >
                <input
                  v-model="nombres"
                  type="checkbox"
                  :disabled="!hayNombres"
                  class="mt-0.5 h-[15px] w-[15px] accent-[#FF6600]"
                />
                <span class="min-w-0">
                  <span class="block text-[11px] font-black" :class="nombres ? 'text-[#9a4b00]' : 'text-[#172033]'">
                    Nombres y puerta
                  </span>
                  <span class="mt-0.5 block text-[10px] font-semibold leading-[15px] text-slate-500">
                    <template v-if="hayNombres">
                      Cuál entrada es la puerta y en qué nivel está abierta viajan con el
                      nombre: van en la misma fila, y separarlos obligaría a inventarle un
                      nombre al vehículo destino.
                    </template>
                    <template v-else>
                      {{ origen?.vehiculo }} todavía no tiene nombres cargados.
                    </template>
                  </span>
                </span>
              </label>

              <label
                class="flex items-start gap-2.5 rounded-xl border p-2.5 transition"
                :class="hayRangos
                  ? (rangos
                    ? 'cursor-pointer border-[#FF6600] bg-[#fff7ed]'
                    : 'cursor-pointer border-[#e5eaf1] bg-[#f8fafc]')
                  : 'border-[#e5eaf1] bg-[#f8fafc] opacity-60'"
              >
                <input
                  v-model="rangos"
                  type="checkbox"
                  :disabled="!hayRangos"
                  class="mt-0.5 h-[15px] w-[15px] accent-[#FF6600]"
                />
                <span class="min-w-0">
                  <span class="block text-[11px] font-black" :class="rangos ? 'text-[#9a4b00]' : 'text-[#172033]'">
                    Rangos de temperatura
                  </span>
                  <span class="mt-0.5 block text-[10px] font-semibold leading-[15px] text-slate-500">
                    <template v-if="hayRangos">
                      Es lo único contra lo que se mide una excursión.
                    </template>
                    <template v-else>
                      {{ origen?.vehiculo }} todavía no tiene rangos cargados.
                    </template>
                  </span>
                </span>
              </label>
            </div>
          </div>

          <!-- A QUÉ VEHÍCULOS -->
          <div class="mt-3.5">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-[9px] font-black uppercase tracking-[0.07em] text-slate-400">
                A qué vehículos
              </span>
              <span class="rounded-full bg-[#eef2ff] px-2.5 py-0.5 text-[9px] font-black text-[#102372]">
                {{ elegidos.length }} de {{ destinos.length }}
              </span>
              <div class="ml-auto flex gap-1.5">
                <button
                  type="button"
                  class="h-[26px] cursor-pointer rounded-lg border border-[#d8dee8] bg-white px-2 text-[9px] font-black text-[#102372]"
                  @click="elegidos = destinos.map((d) => d.deviceId)"
                >Todos</button>
                <button
                  type="button"
                  class="h-[26px] cursor-pointer rounded-lg border border-[#d8dee8] bg-white px-2 text-[9px] font-black text-[#102372]"
                  @click="elegidos = []"
                >Ninguno</button>
              </div>
            </div>

            <p class="mt-1.5 text-[10px] font-semibold text-slate-500">
              Sólo los que tienen los mismos sensores: <strong>{{ formaDelOrigen }}</strong>.
            </p>

            <p v-if="!destinos.length" class="mt-2 text-[11px] font-bold text-[#b32e2e]">
              Ningún otro vehículo tiene los mismos sensores, así que no hay a quién
              copiarle esta configuración.
            </p>

            <div v-else class="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <label
                v-for="d in destinos"
                :key="d.deviceId"
                class="flex cursor-pointer items-center gap-2 rounded-lg border border-[#e5eaf1] bg-white px-2.5 py-1.5 transition hover:border-[#b8c5d8]"
              >
                <input
                  type="checkbox"
                  :checked="elegidos.includes(d.deviceId)"
                  class="h-3.5 w-3.5 accent-[#FF6600]"
                  @change="alternar(d.deviceId)"
                />
                <span class="min-w-0 flex-1 truncate text-[11px] font-bold text-[#172033]">
                  {{ d.vehiculo }}
                </span>
                <span
                  v-if="yaTiene(d)"
                  class="shrink-0 rounded-md bg-[#f1f5f9] px-1.5 py-0.5 text-[8px] font-black uppercase text-slate-500"
                >Ya configurado</span>
              </label>
            </div>

            <p class="mt-2 text-[10px] font-semibold text-slate-400">
              No aparecen acá {{ otraForma }}
              {{ otraForma === 1 ? "vehículo con otros sensores" : "vehículos con otros sensores" }}
              y {{ sinSensores }} que no manda ninguno.
            </p>
          </div>

          <!--
            QUÉ SE PIERDE. El panel viejo reemplazaba en silencio, así que
            nadie se enteraba de que había pisado algo.
          -->
          <div
            v-if="pisados.length"
            class="mt-3.5 rounded-xl border border-[#FF6600]/30 bg-[#fff7ed] p-3"
          >
            <div class="flex items-center gap-2">
              <svg viewBox="0 0 24 24" class="h-[15px] w-[15px] shrink-0 text-[#c2410c]" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                <path d="M12 9v4" /><path d="M12 17h.01" />
                <path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
              </svg>
              <p class="text-[11px] font-black text-[#9a4b00]">
                {{ pisados.length }}
                {{ pisados.length === 1 ? "vehículo ya tiene" : "vehículos ya tienen" }}
                configuración propia. Se reemplaza:
              </p>
            </div>
            <table class="mt-2 w-full text-left text-[10px]">
              <tbody>
                <tr v-for="p in pisados" :key="p.deviceId" class="border-t border-[#FF6600]/20">
                  <td class="py-1 pr-2 font-black text-[#172033]">{{ p.vehiculo }}</td>
                  <td class="py-1 text-[#9a4b00]">{{ p.que }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </div>

      <footer class="flex shrink-0 items-center justify-end gap-2 border-t border-[#edf1f5] bg-[#f8fafc] px-4 py-3">
        <button
          type="button"
          class="h-9 cursor-pointer rounded-lg border border-[#d8dee8] bg-white px-3.5 text-[11px] font-black text-[#102372]"
          data-cerrar-cuadro @click="emit('close')"
        >Cancelar</button>
        <button
          type="button"
          class="h-9 cursor-pointer rounded-lg bg-[#FF6600] px-4 text-[11px] font-black text-white transition hover:bg-[#e65c00] disabled:cursor-not-allowed disabled:bg-slate-300"
          :disabled="!elegidos.length || (!nombres && !rangos) || copiando"
          @click="copiar"
        >
          {{ copiando ? "Copiando…" : `Copiar a ${elegidos.length}` }}
        </button>
      </footer>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from "vue"

import { copiarSensores, traerDestinosDeCopia } from "../../../services/activos/sensoresService.js"

const props = defineProps({
  assetId: { type: [String, Number], default: "" },
})

const emit = defineEmits(["close", "copiado"])

const origen = ref(null)
const destinos = ref([])
const otraForma = ref(0)
const sinSensores = ref(0)
const elegidos = ref([])
const nombres = ref(false)
const rangos = ref(false)
const cargando = ref(true)
const copiando = ref(false)
const error = ref("")

const formaDelOrigen = computed(() => {
  const o = origen.value
  if (!o) return ""
  const partes = []
  if (o.sondas) partes.push(`${o.sondas} ${o.sondas === 1 ? "sonda" : "sondas"}`)
  if (o.entradas) partes.push(`${o.entradas} ${o.entradas === 1 ? "entrada" : "entradas"}`)
  return partes.join(" y ") || "sin sensores"
})

/*
 * Lo que el origen NO tiene no se ofrece. Si se ofreciera, el servidor
 * rechazaría el pedido entero --«todavía no tiene rangos que copiar»-- y
 * el que apretó no entendería por qué.
 */
const hayNombres = computed(() => (origen.value?.nombres || 0) > 0)
const hayRangos = computed(() => (origen.value?.rangos || 0) > 0)

const yaTiene = (d) => Object.keys(d.nombres || {}).length > 0 || d.rangos > 0

/*
 * Lo que se va a reemplazar, contado sobre los ELEGIDOS y no sobre todos:
 * avisar de un vehículo que no se eligió es ruido.
 */
const pisados = computed(() =>
  destinos.value
    .filter((d) => elegidos.value.includes(d.deviceId) && yaTiene(d))
    .map((d) => {
      const cuantos = Object.keys(d.nombres || {}).length
      const partes = []
      if (nombres.value && cuantos) {
        partes.push(`${cuantos} ${cuantos === 1 ? "nombre" : "nombres"}`)
      }
      if (rangos.value && d.rangos) {
        partes.push(`${d.rangos} ${d.rangos === 1 ? "rango" : "rangos"}`)
      }
      return { deviceId: d.deviceId, vehiculo: d.vehiculo, que: partes.join(" y ") }
    })
    .filter((p) => p.que),
)

const alternar = (id) => {
  elegidos.value = elegidos.value.includes(id)
    ? elegidos.value.filter((x) => x !== id)
    : [...elegidos.value, id]
}

const copiar = async () => {
  copiando.value = true
  try {
    const r = await copiarSensores(props.assetId, {
      deviceIds: elegidos.value,
      nombres: nombres.value,
      rangos: rangos.value,
    })
    const partes = []
    if (r.nombres) partes.push(`${r.nombres} ${r.nombres === 1 ? "nombre" : "nombres"}`)
    if (r.rangos) partes.push(`${r.rangos} ${r.rangos === 1 ? "rango" : "rangos"}`)
    emit(
      "copiado",
      `Copiado a ${r.equipos} ${r.equipos === 1 ? "vehículo" : "vehículos"}` +
        (partes.length ? `: ${partes.join(" y ")} cada uno.` : "."),
    )
  } catch (e) {
    error.value = `No se pudo copiar: ${e?.message || e}`
  } finally {
    copiando.value = false
  }
}

onMounted(async () => {
  try {
    const r = await traerDestinosDeCopia(props.assetId)
    origen.value = r.origen || null
    destinos.value = r.destinos || []
    otraForma.value = r.otraForma || 0
    sinSensores.value = r.sinSensores || 0
    /* Se marca lo que hay: nunca una casilla que el servidor va a rechazar. */
    nombres.value = hayNombres.value
    rangos.value = hayRangos.value
  } catch (e) {
    error.value = `No se pudieron leer los vehículos: ${e?.message || e}`
  } finally {
    cargando.value = false
  }
})
</script>

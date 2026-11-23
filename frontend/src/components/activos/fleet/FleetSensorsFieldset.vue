<!--
  LOS SENSORES DE ESTE VEHÍCULO: cómo se llama cada uno y entre qué
  temperaturas tiene que estar la carga.

  Lista SÓLO lo que el equipo manda de verdad --medido: 13 de 104 mandan
  sondas y 17 mandan alguna entrada-- y no un catálogo del modelo:
  ofrecer sondas que no existen es invitar a configurar una que nunca va
  a reportar. En los 87 que no mandan nada la sección NO SE MUESTRA, y
  queda una línea sola explicando por qué.

  Ningún nombre técnico a la vista. El nombre por defecto lo traduce la
  API --«Sonda 1», «Entrada 3»-- y la clave cruda vive detrás de «ver
  detalle técnico», que sólo ve el administrador de plataforma.

  EL RANGO VA AL LADO DEL NOMBRE, y no en otra pantalla. Hasta el
  15-10-2026 el nombre se podía copiar a trece equipos de un clic y el
  rango sólo se podía cargar de a uno: resultado medido, 39 nombres
  cargados y CERO rangos en toda la flota. Y el rango es lo único contra
  lo que se mide una excursión, o sea lo único que cambia el informe.

  El diseño sigue el lenguaje de la biblioteca de informes: ícono en chip,
  una tarjeta por sensor, el aviso DENTRO de la tarjeta a la que pertenece
  y las acciones al pie. Antes era todo texto gris en un cuadro.
-->
<template>
  <fieldset class="rounded-xl border border-[#d8dee8] bg-[#f6f8fb] p-0">
    <legend class="sr-only">Sensores</legend>

    <!-- CABECERA -->
    <div class="flex flex-wrap items-center gap-2.5 rounded-t-xl border-b border-[#d8dee8] bg-white px-3 py-2.5">
      <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#eef2ff] text-[#102372]">
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <path d="M12 3v6" /><circle cx="12" cy="13" r="4" /><path d="M8 20h8" />
        </svg>
      </span>
      <div class="min-w-0">
        <p class="text-[12px] font-black text-[#102372]">Sensores</p>
        <p class="text-[10px] font-semibold text-slate-500">
          Sólo lo que este equipo manda de verdad
        </p>
      </div>
      <div v-if="hayAlgo" class="ml-auto flex flex-wrap gap-1.5">
        <span
          v-if="sondas.length"
          class="rounded-md bg-[#eef2ff] px-2 py-0.5 text-[9px] font-black uppercase tracking-[0.04em] text-[#102372]"
        >{{ sondas.length }} {{ sondas.length === 1 ? "sonda" : "sondas" }}</span>
        <span
          v-if="entradas.length"
          class="rounded-md bg-[#f1f5f9] px-2 py-0.5 text-[9px] font-black uppercase tracking-[0.04em] text-slate-600"
        >{{ entradas.length }} {{ entradas.length === 1 ? "entrada" : "entradas" }}</span>
      </div>
    </div>

    <div class="p-3">
      <p v-if="cargando" class="text-[11px] font-semibold text-slate-500">Cargando…</p>

      <!--
        Los 87 sin sensores: una línea y nada más. Un formulario vacío con
        cuatro campos deshabilitados ocupa media pantalla para no decir
        nada, y el que lo mira se pregunta qué le falta cargar.
      -->
      <p v-else-if="!hayAlgo" class="text-[11px] font-semibold leading-relaxed text-slate-500">
        Este equipo no manda sensores de temperatura ni entradas. No hay nada que
        configurar acá. Si acaba de instalarse uno, aparece después de la primera
        corrida nocturna.
      </p>

      <template v-else>
        <div class="space-y-2.5">
          <!-- UNA TARJETA POR SONDA -->
          <div
            v-for="(s, i) in sondas"
            :key="s.clave"
            class="rounded-xl border border-[#d8dee8] bg-white p-3 shadow-sm"
          >
            <div class="flex items-center gap-2">
              <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#eef2ff] text-[#102372]">
                <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                  <path d="M14 4a2 2 0 1 0-4 0v10a4 4 0 1 0 4 0z" />
                </svg>
              </span>
              <span class="text-[9px] font-black uppercase tracking-[0.07em] text-slate-400">
                Temperatura · sonda {{ i + 1 }} de {{ sondas.length }}
              </span>
              <span
                v-if="s.generico"
                class="rounded-md bg-[#fff3e8] px-2 py-0.5 text-[9px] font-black uppercase text-[#c2410c]"
              >Nombre genérico</span>
            </div>

            <div class="mt-2.5 flex flex-wrap items-end gap-2.5">
              <label class="flex min-w-0 flex-1 basis-[230px] flex-col gap-1">
                <span class="text-[9px] font-black uppercase tracking-[0.07em] text-slate-400">
                  Se llama
                </span>
                <input
                  v-model="s.etiqueta"
                  type="text"
                  maxlength="40"
                  :placeholder="s.porDefecto"
                  class="h-8 rounded-lg border border-[#d8dee8] bg-white px-2.5 text-[11px] font-bold text-[#172033] outline-none focus:border-[#FF6600]"
                />
              </label>

              <div class="flex items-end gap-1.5">
                <label class="flex flex-col gap-1">
                  <span class="text-[9px] font-black uppercase tracking-[0.07em] text-slate-400">
                    Debe estar entre
                  </span>
                  <CampoNumero
                    v-model="s.minC"
                    :decimales="1"
                    placeholder="mín"
                    class="h-8 w-[72px] rounded-lg border border-[#d8dee8] bg-white px-2.5 text-right text-[11px] font-bold tabular-nums text-[#172033] outline-none focus:border-[#FF6600]"
                  />
                </label>
                <span class="pb-2 text-[11px] font-bold text-slate-400">y</span>
                <label class="flex flex-col gap-1">
                  <span class="sr-only">Máximo</span>
                  <CampoNumero
                    v-model="s.maxC"
                    :decimales="1"
                    placeholder="máx"
                    class="h-8 w-[72px] rounded-lg border border-[#d8dee8] bg-white px-2.5 text-right text-[11px] font-bold tabular-nums text-[#172033] outline-none focus:border-[#FF6600]"
                  />
                </label>
                <span class="pb-2 text-[11px] font-black text-slate-600">°C</span>
              </div>
            </div>

            <!-- EL AVISO VIVE EN LA TARJETA, no en un párrafo al pie -->
            <p
              v-if="s.generico"
              class="mt-2 flex items-start gap-2 rounded-lg bg-[#fff7ed] px-2.5 py-1.5 text-[10px] font-bold leading-[15px] text-[#9a4b00]"
            >
              <svg viewBox="0 0 24 24" class="mt-px h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                <path d="M12 9v4" /><path d="M12 17h.01" /><circle cx="12" cy="12" r="9" />
              </svg>
              <span>Lo puso una carga masiva y nadie confirmó qué sonda es.</span>
            </p>
            <p
              v-if="!s.minC || !s.maxC"
              class="mt-2 flex items-start gap-2 rounded-lg bg-[#f8fafc] px-2.5 py-1.5 text-[10px] font-semibold leading-[15px] text-slate-600"
            >
              <svg viewBox="0 0 24 24" class="mt-px h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                <path d="M12 9v4" /><path d="M12 17h.01" /><circle cx="12" cy="12" r="9" />
              </svg>
              <span>
                Sin rango la sonda se informa igual —mínima, máxima, promedio y gráfico—
                pero sin excursiones: no hay contra qué medirla.
              </span>
            </p>
          </div>

          <!-- UNA TARJETA POR ENTRADA -->
          <div
            v-for="(e, i) in entradas"
            :key="e.clave"
            class="rounded-xl border border-[#d8dee8] bg-white p-3 shadow-sm"
          >
            <div class="flex items-center gap-2">
              <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#eef2ff] text-[#102372]">
                <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                  <path d="M4 20V4h11v16" /><path d="M15 20h5" /><circle cx="11.5" cy="12" r="1" />
                </svg>
              </span>
              <span class="text-[9px] font-black uppercase tracking-[0.07em] text-slate-400">
                {{ e.esPuerta ? "Puerta" : "Entrada" }} · {{ i + 1 }} de {{ entradas.length }}
              </span>
              <span
                class="rounded-full px-2 py-0.5 text-[9px] font-black uppercase"
                :class="e.viva ? 'bg-[#ecfdf5] text-[#047857]' : 'bg-[#fef2f2] text-[#b32e2e]'"
              >{{ e.viva ? "Cambia de estado" : "Clavada" }}</span>
              <span
                v-if="e.generico"
                class="rounded-md bg-[#fff3e8] px-2 py-0.5 text-[9px] font-black uppercase text-[#c2410c]"
              >Nombre genérico</span>
            </div>

            <div class="mt-2.5 flex flex-wrap items-end gap-2.5">
              <label class="flex min-w-0 flex-1 basis-[200px] flex-col gap-1">
                <span class="text-[9px] font-black uppercase tracking-[0.07em] text-slate-400">
                  Se llama
                </span>
                <input
                  v-model="e.etiqueta"
                  type="text"
                  maxlength="40"
                  :placeholder="e.porDefecto"
                  class="h-8 rounded-lg border border-[#d8dee8] bg-white px-2.5 text-[11px] font-bold text-[#172033] outline-none focus:border-[#FF6600]"
                />
              </label>
              <label class="flex flex-col gap-1">
                <span class="text-[9px] font-black uppercase tracking-[0.07em] text-slate-400">
                  Qué es
                </span>
                <select
                  v-model="e.esPuerta"
                  class="h-8 min-w-[130px] cursor-pointer rounded-lg border border-[#d8dee8] bg-white px-2.5 text-[11px] font-black text-[#102372] outline-none focus:border-[#FF6600]"
                >
                  <option :value="true">la puerta</option>
                  <option :value="false">otra señal</option>
                </select>
              </label>
              <label v-if="e.esPuerta" class="flex flex-col gap-1">
                <span class="text-[9px] font-black uppercase tracking-[0.07em] text-slate-400">
                  Está abierta cuando marca
                </span>
                <select
                  v-model="e.nivelAbierto"
                  class="h-8 min-w-[120px] cursor-pointer rounded-lg border border-[#d8dee8] bg-white px-2.5 text-[11px] font-black text-[#102372] outline-none focus:border-[#FF6600]"
                >
                  <option :value="false">apagado</option>
                  <option :value="true">encendido</option>
                </select>
              </label>
            </div>

            <p
              v-if="e.esPuerta"
              class="mt-2 text-[10px] font-semibold leading-[15px] text-slate-500"
            >
              Esto sale de una medición, no del plano del cableado: si al abrir la puerta
              el informe dice lo contrario, se da vuelta acá.
            </p>
            <p
              v-if="!e.viva"
              class="mt-2 flex items-start gap-2 rounded-lg bg-[#fef2f2] px-2.5 py-1.5 text-[10px] font-bold leading-[15px] text-[#b32e2e]"
            >
              <svg viewBox="0 0 24 24" class="mt-px h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                <path d="M12 9v4" /><path d="M12 17h.01" /><circle cx="12" cy="12" r="9" />
              </svg>
              <span>
                No cambió de estado en 60 días. Puede no estar conectada: el informe va a
                decir «sin señal de puerta», que no es lo mismo que «no se abrió».
              </span>
            </p>
          </div>
        </div>

        <!-- ACCIONES AL PIE -->
        <div class="mt-3 flex flex-wrap items-center gap-2 border-t border-[#d8dee8] pt-3">
          <button
            type="button"
            class="h-9 cursor-pointer rounded-lg bg-[#102372] px-4 text-[11px] font-black text-white disabled:bg-slate-300"
            :disabled="guardando"
            @click="guardar"
          >
            {{ guardando ? "Guardando…" : "Guardar sensores" }}
          </button>

          <!--
            Copiar lee del SERVIDOR, no de estos campos: si se copiara
            con cambios sin guardar se copiaría lo viejo y nadie lo
            notaría. Por eso el botón espera a que esté guardado.
          -->
          <button
            type="button"
            class="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-[#d8dee8] bg-white px-3 text-[11px] font-black text-[#102372] transition hover:border-[#102372] disabled:cursor-not-allowed disabled:text-slate-400"
            :disabled="guardando || !sePuedeCopiar"
            :title="motivoDeCopia"
            @click="copiando = true"
          >
            <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
              <rect x="9" y="9" width="11" height="11" rx="2" />
              <path d="M15 5H6a2 2 0 0 0-2 2v9" />
            </svg>
            Copiar a otros vehículos
          </button>

          <span v-if="mensaje" class="text-[10px] font-bold text-[#102372]">{{ mensaje }}</span>
          <span v-else-if="motivoDeCopia" class="ml-auto text-[10px] font-bold text-slate-400">
            {{ motivoDeCopia }}
          </span>
        </div>

        <!--
          La clave cruda, sólo para la plataforma. El cliente no tiene por
          qué leer `digital_input_3`, pero el que revisa una instalación
          necesita saber en qué entrada está parado.
        -->
        <details v-if="esAdminDePlataforma" class="mt-2 text-[10px] text-slate-500">
          <summary class="cursor-pointer font-bold">ver detalle técnico</summary>
          <ul class="mt-1 space-y-0.5 font-mono">
            <li v-for="s in sondas" :key="`t-${s.clave}`">{{ s.clave }} · sonda {{ s.sonda }}</li>
            <li v-for="e in entradas" :key="`t-${e.clave}`">
              {{ e.clave }} · {{ e.viva ? "cambia" : "clavada" }}
            </li>
          </ul>
        </details>
      </template>
    </div>

    <FleetSensorCopyModal
      v-if="copiando"
      :asset-id="assetId"
      @close="copiando = false"
      @copiado="alCopiar"
    />
  </fieldset>
</template>

<script setup>
import CampoNumero from "../../ui/CampoNumero.vue"
import { computed, ref, watch } from "vue"

import FleetSensorCopyModal from "./FleetSensorCopyModal.vue"
import { useAuthSession } from "../../../composables/auth/useAuthSession.js"
import { guardarSensores, traerSensores } from "../../../services/activos/sensoresService.js"

const props = defineProps({
  assetId: { type: [String, Number], default: "" },
})

/*
 * La clave cruda la ve la plataforma y nadie más. Se lee de la sesión y
 * no de una prop para no hacerla pasar por la ficha entera: «Señales» ya
 * no es una pantalla, es una sección que se pinta sola.
 */
const { isPlatformAdmin: esAdminDePlataforma } = useAuthSession()

const sondas = ref([])
const entradas = ref([])
const cargando = ref(false)
const guardando = ref(false)
const copiando = ref(false)
const mensaje = ref("")

const hayAlgo = computed(() => Boolean(sondas.value.length || entradas.value.length))

/*
 * Lo que el SERVIDOR tiene guardado de este vehículo, que es lo que se
 * copiaría. No se ofrece copiar lo que no existe: copiar un vehículo sin
 * configurar es BORRARLES la configuración a los otros.
 */
const guardado = ref({ nombres: 0, rangos: 0 })

/*
 * Si hay cambios sin guardar se compara contra una HUELLA de lo que vino
 * del servidor, y no con un watcher: un watcher profundo se recorre en el
 * `nextTick`, o sea DESPUÉS de que `cargar()` apaga su bandera, así que
 * la propia carga quedaba marcada como un cambio y el botón de copiar no
 * se habilitaba nunca.
 */
const huella = () => JSON.stringify([
  sondas.value.map((s) => [s.clave, s.etiqueta, String(s.minC), String(s.maxC)]),
  entradas.value.map((e) => [e.clave, e.etiqueta, e.esPuerta, e.nivelAbierto]),
])

const huellaGuardada = ref("")
const sinGuardar = computed(() => huella() !== huellaGuardada.value)

const sePuedeCopiar = computed(
  () => !sinGuardar.value && (guardado.value.nombres > 0 || guardado.value.rangos > 0),
)

const motivoDeCopia = computed(() => {
  if (sinGuardar.value) return "Guardá los cambios antes de copiarlos"
  if (!sePuedeCopiar.value) return "Primero cargá un nombre o un rango acá"
  return ""
})

const cargar = async () => {
  if (!props.assetId) return
  cargando.value = true
  mensaje.value = ""
  try {
    const r = await traerSensores(props.assetId)
    sondas.value = (r.sondas || []).map((s) => ({
      ...s,
      minC: s.rango ? s.rango.minC : "",
      maxC: s.rango ? s.rango.maxC : "",
    }))
    entradas.value = r.entradas || []
    guardado.value = {
      nombres: [...(r.sondas || []), ...(r.entradas || [])].filter((x) => x.etiqueta).length,
      rangos: (r.sondas || []).filter((s) => s.rango).length,
    }
    huellaGuardada.value = huella()
  } catch (error) {
    mensaje.value = `No se pudieron leer los sensores: ${error?.message || error}`
  } finally {
    cargando.value = false
  }
}

const guardar = async () => {
  guardando.value = true
  mensaje.value = ""
  try {
    await guardarSensores(props.assetId, {
      etiquetas: [
        ...sondas.value.map((s) => ({ clave: s.clave, etiqueta: s.etiqueta })),
        ...entradas.value.map((e) => ({
          clave: e.clave,
          etiqueta: e.etiqueta,
          esPuerta: e.esPuerta,
          nivelAbierto: e.nivelAbierto,
        })),
      ],
      /*
       * Mínimo y máximo van los dos o ninguno. Uno solo no es medio
       * rango: es un pedido incompleto, y el servidor lo rechaza en vez
       * de completarlo por su cuenta.
       */
      rangos: sondas.value.map((s) => ({
        sonda: s.sonda,
        minC: s.minC === "" || s.maxC === "" ? null : Number(s.minC),
        maxC: s.minC === "" || s.maxC === "" ? null : Number(s.maxC),
      })),
    })
    mensaje.value = "Guardado"
    await cargar()
  } catch (error) {
    mensaje.value = `No se pudo guardar: ${error?.message || error}`
  } finally {
    guardando.value = false
  }
}

const alCopiar = (resumen) => {
  copiando.value = false
  mensaje.value = resumen
}

watch(() => props.assetId, cargar, { immediate: true })
</script>

<style scoped>
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border-width: 0;
}
</style>

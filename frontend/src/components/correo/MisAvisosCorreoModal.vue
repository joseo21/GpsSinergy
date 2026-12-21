<!--
  «MIS AVISOS POR CORREO»: la persona sobre sus propios correos.

  ES LA ÚNICA PUERTA PARA VOLVER A RECIBIR algo de lo que alguien se dio
  de baja. El administrador puede sacar y poner a una persona en la
  lista, pero no puede deshacer su baja: si pudiera, la baja sería una
  sugerencia.

  Va por Teleport al body, por lo mismo que la ventana del selector de
  señales: adentro de un `@container` un `fixed inset-0` se recorta.
-->
<template>
  <Teleport to="body">
    <div
      v-if="modelValue"
      class="fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/40 p-4"
      data-prueba="mis-avisos"
      v-cuadro="cerrar"
    >
      <!-- Cada casilla se guarda al tocarla: no hay nada que descartar. -->
      <section
        data-sin-cambios
        class="flex max-h-[85vh] w-full max-w-[560px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
      >
        <header class="flex items-start gap-3 border-b border-[#edf1f5] px-5 py-4">
          <div class="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#eef2ff] text-[#102372]">
            <SvgIcon name="mail" class="h-4 w-4" />
          </div>
          <div class="min-w-0 flex-1">
            <h2 class="m-0 text-[15px] font-black text-[#102372]">Mis avisos por correo</h2>
            <p class="m-0 mt-0.5 truncate text-[11px] font-semibold text-slate-500">
              {{ datos?.email || "…" }}
            </p>
          </div>
          <button
            type="button"
            class="rounded-lg border border-[#d8dee8] px-3 py-1.5 text-[11px] font-black text-slate-500 hover:border-[#ff6600] hover:text-[#ff6600]"
            data-cerrar-cuadro @click="cerrar"
          >
            Cerrar
          </button>
        </header>

        <div class="min-h-0 flex-1 overflow-auto px-5 py-4">
          <p v-if="cargando" class="py-6 text-center text-[12px] font-bold text-slate-400">Cargando…</p>

          <template v-else-if="datos">
            <div
              v-if="datos.suprimida"
              class="mb-3 rounded-lg border border-[#fecaca] bg-[#fef2f2] p-3 text-[11px] font-bold text-[#b32e2e]"
            >
              No te podemos escribir: {{ datos.suprimida.motivo }}. Si tu casilla ya funciona,
              pedile a Sinergy que la reactive; si cambiaste de correo, cambialo en tu usuario.
            </div>

            <p v-if="!datos.suscripciones.length" class="m-0 py-4 text-[12px] font-semibold text-slate-500">
              No estás en los destinatarios de ninguna regla ni de ningún informe. Te agrega quien
              los configura.
            </p>

            <div
              v-for="s in datos.suscripciones"
              :key="s.id"
              :data-prueba="`mi-aviso-${s.id}`"
              class="flex items-center gap-3 border-b border-[#f1f4f8] py-2.5"
            >
              <div class="min-w-0 flex-1">
                <p class="m-0 truncate text-[12px] font-black text-[#102372]">
                  {{ s.tipo === "regla" ? "Regla" : "Informe" }} «{{ s.nombre }}»
                </p>
                <p class="m-0 text-[10px] font-semibold text-slate-500">
                  {{ describir(s) }}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                :aria-checked="s.recibiendo && !datos.bajaTotal"
                :disabled="datos.bajaTotal || guardando"
                class="relative h-5 w-9 shrink-0 rounded-full transition disabled:opacity-40"
                :class="s.recibiendo && !datos.bajaTotal ? 'bg-[#FF6600]' : 'bg-[#d8dee8]'"
                :aria-label="`${s.recibiendo ? 'Dejar de recibir' : 'Volver a recibir'} ${s.nombre}`"
                @click="cambiar(s.id, !s.recibiendo)"
              >
                <span
                  class="absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all"
                  :class="s.recibiendo && !datos.bajaTotal ? 'left-[18px]' : 'left-0.5'"
                ></span>
              </button>
            </div>

            <label class="mt-3 flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                data-prueba="baja-total"
                class="mt-0.5 h-4 w-4 accent-[#FF6600]"
                :checked="datos.bajaTotal"
                :disabled="guardando"
                @change="cambiar(null, !$event.target.checked)"
              />
              <span class="text-[11px] font-black text-[#102372]">
                No recibir ningún correo de la plataforma
                <span class="block text-[10px] font-semibold text-slate-500">
                  Gana sobre todo lo de arriba. Los avisos siguen en la bandeja y la campana.
                </span>
              </span>
            </label>
          </template>

          <p v-if="error" class="mt-3 text-[11px] font-bold text-[#b32e2e]">{{ error }}</p>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, watch } from "vue"

import SvgIcon from "../icons/SvgIcon.vue"
import { cambiarMisAvisos, traerMisAvisos } from "../../services/correo/correoService.js"
import { formatearFecha } from "../../utils/formatoHora.js"

const props = defineProps({ modelValue: { type: Boolean, default: false } })
const emit = defineEmits(["update:modelValue"])

const datos = ref(null)
const cargando = ref(false)
const guardando = ref(false)
const error = ref("")

const cerrar = () => emit("update:modelValue", false)

const describir = (s) => {
  if (!s.recibiendo && s.bajaDesde) return `Te diste de baja el ${formatearFecha(s.bajaDesde)}`
  if (!s.activa) return "Quien lo configura apagó el correo"
  if (s.tipo === "programacion") {
    return `${s.empresa} · al generarse${s.adjuntarPdf ? ", con el PDF si es chico" : ""}`
  }
  return `${s.empresa} · ${s.modo === "resumen" ? `resumen diario ${s.hora}` : "aviso inmediato"}`
}

const cargar = async () => {
  cargando.value = true
  error.value = ""
  try {
    datos.value = await traerMisAvisos()
  } catch (e) {
    error.value = e?.message || "No se pudieron leer tus avisos"
  } finally {
    cargando.value = false
  }
}

const cambiar = async (suscripcionId, recibir) => {
  guardando.value = true
  error.value = ""
  try {
    datos.value = await cambiarMisAvisos(suscripcionId, recibir)
  } catch (e) {
    error.value = e?.message || "No se pudo guardar"
  } finally {
    guardando.value = false
  }
}

watch(
  () => props.modelValue,
  (abierta) => {
    if (abierta) cargar()
  },
  { immediate: true },
)
</script>

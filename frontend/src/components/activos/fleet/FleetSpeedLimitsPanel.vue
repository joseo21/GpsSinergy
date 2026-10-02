<template>
  <section class="min-h-0 flex-1 overflow-auto bg-[#eef2f7] p-3">
    <div class="mx-auto max-w-[720px] rounded-xl border border-[#d8dee8] bg-white p-4">
      <h3 class="text-[12px] font-black text-[#102372]">Límites de velocidad</h3>
      <p class="mt-1 text-[10px] font-semibold leading-relaxed text-slate-500">
        Se aplican al informe de excesos cuando no se escribe un límite al pedirlo, y son los
        que usa el cálculo nocturno que queda guardado. Un tipo sin valor propio usa el de la
        plataforma.
      </p>

      <table class="mt-3 w-full text-left text-[11px]">
        <thead>
          <tr class="text-[10px] font-black uppercase text-slate-400">
            <th class="pb-2">Tipo</th>
            <th class="pb-2 text-right">Vehículos</th>
            <th class="pb-2 text-right">Límite</th>
            <th class="pb-2" />
          </tr>
        </thead>
        <tbody>
          <tr v-for="t in tipos" :key="t.asset_type" class="border-t border-[#eef2f7]">
            <td class="py-2 font-bold text-[#102372]">
              {{ NOMBRE_DE_TIPO[t.asset_type] || t.asset_type }}
            </td>
            <td class="py-2 text-right tabular-nums text-slate-500">{{ t.equipos }}</td>
            <td class="py-2 text-right">
              <input
                :value="editando[t.asset_type] ?? t.limite_propio ?? ''"
                type="number"
                min="10"
                max="200"
                :placeholder="String(t.limite_fabrica ?? '')"
                class="h-8 w-20 rounded-lg border border-[#d8dee8] px-2 text-right text-[11px] font-bold text-[#102372] outline-none focus:border-[#ff6600]"
                @input="editando[t.asset_type] = $event.target.value"
                @blur="guardar(t)"
                @keyup.enter="$event.target.blur()"
              />
              <span class="ml-1 text-[10px] font-semibold text-slate-400">km/h</span>
            </td>
            <td class="py-2 pl-2 text-[10px]">
              <!--
                Se distingue el valor propio del heredado: "90" escrito por
                alguien y "90 por defecto" no son lo mismo, porque el
                segundo cambia si cambia la plataforma.
              -->
              <span v-if="t.limite_propio === null" class="text-slate-400">
                usa el valor de la plataforma
              </span>
              <button
                v-else
                type="button"
                class="font-bold text-[#64748b] underline hover:text-[#102372]"
                @click="volverAlDefecto(t)"
              >
                volver a {{ t.limite_fabrica }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>

      <p v-if="sinTipo" class="mt-3 text-[10px] font-semibold text-[#b32e2e]">
        {{ sinTipo }} {{ sinTipo === 1 ? "vehículo no tiene" : "vehículos no tienen" }} tipo
        asignado. No se les puede aplicar ningún límite, así que quedan fuera del informe de
        excesos.
      </p>

      <p v-if="mensaje" class="mt-2 text-[10px] font-bold text-[#102372]">{{ mensaje }}</p>
    </div>
  </section>
</template>

<script setup>
import { onMounted, reactive, ref } from "vue"

import {
  NOMBRE_DE_TIPO,
  guardarLimite,
  traerLimites,
} from "../../../services/activos/limitesVelocidadService.js"

const tipos = ref([])
const sinTipo = ref(0)
const editando = reactive({})
const mensaje = ref("")

const cargar = async () => {
  try {
    const r = await traerLimites()
    tipos.value = r.tipos || []
    sinTipo.value = r.sinTipo || 0
  } catch (error) {
    mensaje.value = `No se pudieron cargar los límites: ${error?.message || error}`
  }
}

const guardar = async (t) => {
  const valor = editando[t.asset_type]
  if (valor === undefined) return
  // Lo mismo que ya estaba guardado no se vuelve a guardar.
  if (String(valor) === String(t.limite_propio ?? "")) {
    delete editando[t.asset_type]
    return
  }

  try {
    await guardarLimite(t.asset_type, valor === "" ? null : valor)
    delete editando[t.asset_type]
    mensaje.value =
      `Límite de ${NOMBRE_DE_TIPO[t.asset_type] || t.asset_type} guardado. ` +
      "Los informes ya lo usan; lo registrado antes conserva el límite que regía entonces."
    await cargar()
  } catch (error) {
    mensaje.value = `No se pudo guardar: ${error?.message || error}`
    delete editando[t.asset_type]
  }
}

const volverAlDefecto = async (t) => {
  editando[t.asset_type] = ""
  await guardar(t)
}

onMounted(cargar)
</script>

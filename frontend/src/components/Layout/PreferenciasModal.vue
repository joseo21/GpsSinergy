<!--
  «PREFERENCIAS» DE LA PERSONA (30-12-2026, funcion b4b7252a): la fuente de toda
  la plataforma, entre cinco. Elegir la aplica en el acto y la guarda en el
  servidor (`user_preferences`, clave `fuente`), asi vale en el telefono y en el
  computador. Al abrir se cargan las cinco para poder verlas; despues solo se
  carga la elegida.
-->
<template>
  <Teleport to="body">
    <div
      v-if="modelValue"
      class="fixed inset-0 z-[var(--capa-dialogo)] flex items-center justify-center bg-slate-900/40 p-4"
      data-prueba="preferencias"
      v-cuadro="cerrar"
    >
      <section
        data-sin-cambios
        class="flex max-h-[85vh] w-full max-w-[520px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        role="dialog"
        aria-labelledby="preferencias-titulo"
      >
        <header class="flex items-start gap-3 border-b border-[#edf1f5] px-5 py-4">
          <div class="min-w-0 flex-1">
            <h2 id="preferencias-titulo" class="m-0 text-[15px] font-black text-[#102372]">Preferencias</h2>
            <p class="m-0 mt-0.5 text-[12px] text-slate-500">Se guardan en tu cuenta y valen en todos tus dispositivos.</p>
          </div>
          <button type="button" class="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Cerrar" @click="cerrar">✕</button>
        </header>
        <div class="min-h-0 overflow-y-auto px-5 py-4">
          <fieldset class="m-0 grid gap-2 border-0 p-0">
            <legend class="mb-2 text-[11px] font-black uppercase tracking-[0.06em] text-slate-500">Fuente de la plataforma</legend>
            <label
              v-for="f in FUENTES"
              :key="f.id"
              class="flex items-center gap-3 rounded-xl border px-3 py-2.5 transition"
              :class="elegida === f.id ? 'border-[#ff6600] bg-[#fff7ed]' : 'border-[#d8dee8] hover:border-[#102372]'"
              :data-prueba="`fuente-${f.id}`"
            >
              <input type="radio" name="fuente" class="h-4 w-4 accent-[#ff6600]" :value="f.id" :checked="elegida === f.id" @change="elegir(f.id)" />
              <span class="min-w-0 flex-1" :style="{ fontFamily: f.pila }">
                <span class="block text-[14px] font-bold text-[#172033]">{{ f.nombre }}</span>
                <span class="block truncate text-[12px] text-slate-500">Camión Norte · 78.540 km · 30-12-2026 14:05</span>
              </span>
            </label>
          </fieldset>
          <p v-if="error" role="alert" class="mt-3 text-[12px] font-bold text-rose-700">{{ error }}</p>
          <p v-else-if="guardado" role="status" class="mt-3 text-[12px] font-semibold text-emerald-700" data-prueba="preferencias-guardado">Guardado.</p>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import { ref, watch } from "vue"

import { aplicarFuente, cargarFuente } from "../../services/fuentes/aplicarFuente.js"
import { asegurarPreferencias, guardarPreferencia, leerPreferencia } from "../../services/preferences/apiPreferencesAdapter.js"
import { CLAVE_FUENTE, FUENTES, fuenteValida } from "../../utils/fuentes.js"

const props = defineProps({ modelValue: { type: Boolean, default: false } })
const emit = defineEmits(["update:modelValue"])

const elegida = ref("sistema")
const error = ref("")
const guardado = ref(false)

watch(() => props.modelValue, async (abierto) => {
  if (!abierto) return
  error.value = ""
  guardado.value = false
  await asegurarPreferencias()
  elegida.value = fuenteValida(leerPreferencia(CLAVE_FUENTE))
  // Para ver cada una con su letra: al abrir se cargan las cinco.
  for (const f of FUENTES) cargarFuente(f.id)
}, { immediate: true })

const elegir = async (id) => {
  const antes = elegida.value
  elegida.value = id
  error.value = ""
  guardado.value = false
  await aplicarFuente(id)
  try {
    await guardarPreferencia(CLAVE_FUENTE, id)
    guardado.value = true
  } catch (e) {
    elegida.value = antes
    await aplicarFuente(antes)
    error.value = `No se pudo guardar: ${e?.message || e}`
  }
}

const cerrar = () => emit("update:modelValue", false)
</script>

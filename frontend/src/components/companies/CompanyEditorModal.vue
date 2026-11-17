<template>
  <div
    v-if="modelValue"
    class="fixed inset-0 z-[780] flex items-end justify-center bg-slate-950/45 p-2 sm:items-center sm:p-4"
    @click.self="cerrar"
  >
    <section
      class="flex max-h-[calc(100%-16px)] w-full max-w-[620px] flex-col overflow-hidden rounded-xl bg-white shadow-[0_24px_80px_rgba(15,23,42,0.34)]"
      data-prueba="empresa-editor"
    >
      <header class="flex items-start justify-between gap-3 border-b border-[#edf1f5] px-5 py-4">
        <div class="min-w-0">
          <h2 class="text-[18px] font-black text-[#102372]">Nueva empresa</h2>
          <p class="mt-0.5 text-[11px] font-semibold text-slate-500">
            Nace activa. Después se le crean los usuarios desde Usuarios.
          </p>
        </div>
        <button
          type="button"
          class="rounded-md px-2 py-1 text-[18px] font-black text-slate-400 transition hover:bg-[#f8fafc] hover:text-[#102372]"
          aria-label="Cerrar"
          @click="cerrar"
        >
          ×
        </button>
      </header>

      <div class="min-h-0 overflow-auto p-5">
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="block sm:col-span-2">
            <span class="rotulo">Nombre</span>
            <input
              :value="draftCompany.name"
              type="text"
              placeholder="Nombre legal o comercial"
              class="campo"
              :class="{ 'campo-error': mostrar('name') }"
              data-prueba="empresa-nombre"
              @input="actualizar('name', $event.target.value)"
            />
            <span v-if="mostrar('name')" class="error">{{ errores.name }}</span>
          </label>

          <label class="block">
            <span class="rotulo">RUT (opcional)</span>
            <input
              :value="draftCompany.rut"
              type="text"
              placeholder="76.000.000-0"
              class="campo"
              :class="{ 'campo-error': mostrar('rut') }"
              data-prueba="empresa-rut"
              @input="actualizar('rut', $event.target.value)"
              @blur="ordenarRut"
            />
            <span v-if="mostrar('rut')" class="error">{{ errores.rut }}</span>
          </label>

          <label class="block">
            <span class="rotulo">Giro (opcional)</span>
            <input :value="draftCompany.giro" type="text" class="campo" @input="actualizar('giro', $event.target.value)" />
          </label>

          <label class="block sm:col-span-2">
            <span class="rotulo">Dirección (opcional)</span>
            <input
              :value="draftCompany.direccion"
              type="text"
              placeholder="Calle, número y comuna"
              class="campo"
              @input="actualizar('direccion', $event.target.value)"
            />
          </label>

          <label class="block">
            <span class="rotulo">Teléfono (opcional)</span>
            <input
              :value="draftCompany.telefono"
              type="tel"
              placeholder="+56 2 0000 0000"
              class="campo"
              @input="actualizar('telefono', $event.target.value)"
            />
          </label>

          <label class="block">
            <span class="rotulo">Correo (opcional)</span>
            <input
              :value="draftCompany.email"
              type="email"
              class="campo"
              :class="{ 'campo-error': mostrar('email') }"
              @input="actualizar('email', $event.target.value)"
            />
            <span v-if="mostrar('email')" class="error">{{ errores.email }}</span>
          </label>
        </div>

        <p
          v-if="error"
          class="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12px] font-bold text-red-700"
          data-prueba="empresa-error"
        >
          No se creó: {{ error }}
        </p>
      </div>

      <footer class="flex justify-end gap-2 border-t border-[#edf1f5] bg-[#f8fafc] px-5 py-3">
        <button
          type="button"
          class="h-9 rounded-lg border border-[#d8dee8] bg-white px-4 text-[11px] font-black text-[#102372]"
          @click="cerrar"
        >
          Cancelar
        </button>
        <button
          type="button"
          class="h-9 rounded-lg bg-[#ff6600] px-4 text-[11px] font-black text-white transition hover:bg-[#e65c00] disabled:cursor-not-allowed disabled:bg-slate-300"
          :disabled="guardando"
          data-prueba="empresa-guardar"
          @click="guardar"
        >
          {{ guardando ? "Creando…" : "Crear empresa" }}
        </button>
      </footer>
    </section>
  </div>
</template>

<script setup>
import { computed, ref } from "vue"

import { erroresDeEmpresa } from "../../utils/companies/borradorDeEmpresa.js"
import { formatearRut } from "../../utils/companies/rut.js"

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  draftCompany: { type: Object, required: true },
  companies: { type: Array, default: () => [] },
  guardando: { type: Boolean, default: false },
  error: { type: String, default: "" },
})

const emit = defineEmits(["update:draft-company", "close", "save"])

const inicial = JSON.stringify(props.draftCompany)
const intento = ref(false)
const tocados = ref(new Set())

const errores = computed(() => erroresDeEmpresa(props.draftCompany, props.companies))

const mostrar = (campo) => Boolean(errores.value[campo] && (intento.value || tocados.value.has(campo)))

const actualizar = (campo, valor) => {
  emit("update:draft-company", { ...props.draftCompany, [campo]: valor })
}

// Al salir del campo el RUT queda escrito como se va a guardar; si no
// es valido no se toca, para no darle apariencia de bueno.
const ordenarRut = () => {
  tocados.value = new Set([...tocados.value, "rut"])
  actualizar("rut", formatearRut(props.draftCompany.rut))
}

const guardar = () => {
  intento.value = true
  if (Object.keys(errores.value).length) return

  emit("save")
}

const cerrar = () => {
  if (
    JSON.stringify(props.draftCompany) !== inicial &&
    !window.confirm("Hay datos sin guardar de esta empresa. ¿Cerrar y descartarlos?")
  ) {
    return
  }

  emit("close")
}
</script>

<style scoped>
.rotulo {
  font-size: 10px;
  font-weight: 900;
  text-transform: uppercase;
  color: #94a3b8;
}

.campo {
  margin-top: 0.25rem;
  height: 2.5rem;
  width: 100%;
  border-radius: 0.5rem;
  border: 1px solid #d8dee8;
  background: #fff;
  padding: 0 0.75rem;
  font-size: 12px;
  font-weight: 600;
  outline: none;
}

.campo:focus {
  border-color: #ff6600;
  box-shadow: 0 0 0 2px rgb(255 102 0 / 0.1);
}

.campo-error {
  border-color: #f87171;
}

.error {
  margin-top: 0.25rem;
  display: block;
  font-size: 11px;
  font-weight: 700;
  color: #dc2626;
}
</style>

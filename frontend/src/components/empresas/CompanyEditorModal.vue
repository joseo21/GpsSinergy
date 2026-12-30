<template>
  <div
    v-if="modelValue"
    class="company-editor-overlay fixed inset-0 z-[2020] flex items-center justify-center p-2 sm:p-4"
    v-cuadro="() => { $emit('close') }"
  >
    <section
      role="dialog"
      aria-modal="true"
      aria-labelledby="company-editor-title"
      class="company-editor-dialog flex max-h-[calc(100%-16px)] w-full max-w-[800px] flex-col overflow-hidden rounded-lg bg-white shadow-[0_24px_80px_rgba(15,23,42,0.24)] sm:max-h-[calc(100%-32px)]"
    >
      <header class="company-editor-heading shrink-0 border-b border-[#dce3ee] px-6 py-5">
        <div class="flex items-start justify-between gap-3">
          <div class="flex min-w-0 items-center gap-3">
            <div
              class="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-[#edf2ff] text-[#1460df]"
            >
              <SvgIcon name="empresa" class="h-7 w-7" />
            </div>

            <div class="min-w-0">
              <h2 id="company-editor-title" class="text-[24px] font-bold text-[#10234c]">
                {{ mode === "edit" ? draftCompany.name || "Editar empresa" : "Nueva empresa" }}
              </h2>
              <p class="mt-1 text-[14px] text-[#52658c]">
                {{
                  mode === "edit"
                    ? draftCompany.rut || "Sin RUT"
                    : "Datos principales de la empresa"
                }}
              </p>
            </div>
          </div>

          <button
            type="button"
            class="h-10 w-10 shrink-0 rounded-md border border-[#dce3ee] bg-white text-[#102372] hover:bg-[#f5f6f8]"
            aria-label="Cerrar"
            data-cerrar-cuadro @click="$emit('close')"
          >
            <svg viewBox="0 0 24 24" class="mx-auto h-4 w-4" fill="none" aria-hidden="true">
              <path
                d="m7 7 10 10M17 7 7 17"
                stroke="currentColor"
                stroke-width="2.2"
                stroke-linecap="round"
              />
            </svg>
          </button>
        </div>
      </header>

      <div class="company-editor-body min-h-0 flex-1 overflow-auto bg-white p-4">
        <div class="grid gap-4 md:grid-cols-2">
          <section class="overflow-hidden rounded-lg border border-[#d9d9d9] bg-white">
            <header class="border-b border-[#102372] bg-[#102372] px-3 py-2">
              <h3><SvgIcon name="empresa" />Empresa</h3>
              <p>Informacion basica de la empresa</p>
            </header>

            <div class="grid gap-2.5 p-2.5 sm:grid-cols-2">
              <label class="grid gap-1 sm:col-span-2">
                <span class="text-[9px] font-black uppercase text-[#FF6600]"> Nombre empresa </span>
                <input
                  :disabled="!!bloqueados.name"
                  :title="bloqueados.name || undefined"
                  :value="draftCompany.name"
                  type="text"
                  placeholder="Nombre legal o comercial"
                  class="company-editor-field"
                  @input="updateField('name', $event.target.value)"
                />
              </label>

              <label class="grid content-start gap-1">
                <span class="text-[9px] font-black uppercase text-[#FF6600]">RUT</span>
                <input
                  :disabled="!!bloqueados.rut"
                  :title="bloqueados.rut || undefined"
                  :value="formatCompanyRut(draftCompany.rut)"
                  type="text"
                  maxlength="12"
                  autocapitalize="characters"
                  spellcheck="false"
                  placeholder="76.000.000-0"
                  class="company-editor-field"
                  data-prueba="empresa-rut"
                  :aria-invalid="Boolean(erroresDeCampo.rut) || undefined"
                  :class="erroresDeCampo.rut ? '!border-rose-400' : ''"
                  @input="updateField('rut', $event.target.value, $event.target)"
                />
                <!-- EL LUGAR DEL MENSAJE ESTA RESERVADO (30-12-2026, pendiente 85cb8203):
                     aparecer o desaparecer no mueve ningun control. -->
                <span class="min-h-[30px] text-[11px] font-bold leading-[15px] text-rose-700" aria-live="polite">
                  <span v-if="erroresDeCampo.rut" data-prueba="empresa-rut-error" role="alert">{{ erroresDeCampo.rut }}</span>
                </span>
              </label>

              <!-- Al CREAR no se elige (companies-4, 30-12-2026): toda empresa nace activa. -->
              <label v-if="mode === 'edit'" class="grid content-start gap-1" data-prueba="empresa-estado">
                <span class="text-[9px] font-black uppercase text-[#FF6600]">
                  Estado operativo
                </span>
                <select
                  :disabled="!!bloqueados.status"
                  :title="bloqueados.status || undefined"
                  :value="draftCompany.status"
                  class="company-editor-field cursor-pointer font-black"
                  @change="updateField('status', $event.target.value)"
                >
                  <option value="active">Activa</option>
                  <option value="pending">Pendiente</option>
                  <option value="inactive">Suspendida</option>
                  <option value="internal">Interna</option>
                </select>
              </label>
            </div>
          </section>

          <section class="overflow-hidden rounded-lg border border-[#d9d9d9] bg-white">
            <header class="border-b border-[#102372] bg-[#102372] px-3 py-2">
              <h3><SvgIcon name="user" />Contacto principal</h3>
              <p>Persona de contacto en la empresa</p>
            </header>

            <div class="grid gap-2.5 p-2.5">
              <label class="grid gap-1">
                <span class="text-[9px] font-black uppercase text-[#FF6600]">
                  Nombre contacto
                </span>
                <input
                  :disabled="!!bloqueados.contactName"
                  :title="bloqueados.contactName || undefined"
                  :value="draftCompany.contactName"
                  type="text"
                  placeholder="Nombre del responsable"
                  class="company-editor-field"
                  @input="updateField('contactName', $event.target.value)"
                />
              </label>

              <label class="grid gap-1">
                <span class="text-[9px] font-black uppercase text-[#FF6600]"> Telefono </span>
                <input
                  :disabled="!!bloqueados.contactPhone"
                  :title="bloqueados.contactPhone || undefined"
                  :value="draftCompany.contactPhone"
                  type="text"
                  placeholder="+56 9 0000 0000"
                  class="company-editor-field"
                  @input="updateField('contactPhone', $event.target.value)"
                />
              </label>

              <label class="grid gap-1">
                <span class="text-[9px] font-black uppercase text-[#FF6600]">
                  Correo contacto
                </span>
                <input
                  :disabled="!!bloqueados.contactEmail"
                  :title="bloqueados.contactEmail || undefined"
                  :value="draftCompany.contactEmail"
                  type="email"
                  placeholder="contacto@empresa.cl"
                  class="company-editor-field"
                  @input="updateField('contactEmail', $event.target.value)"
                />
              </label>
            </div>
          </section>

          <section
            class="overflow-hidden rounded-lg border border-[#d9d9d9] bg-white md:col-span-2"
          >
            <header class="border-b border-[#102372] bg-[#102372] px-3 py-2">
              <h3>Ubicacion</h3>
              <p>Ciudad y region de la empresa</p>
            </header>

            <!--
              REGION Y COMUNA COMO DESPLEGABLES (28-12-2026, companies-1): primero
              la region (las 16) y despues la comuna, de las de esa region. Una
              ciudad ya guardada que no esta en la lista se sigue ofreciendo.
            -->
            <div class="grid gap-2.5 p-2.5 sm:grid-cols-2">
              <label class="grid gap-1">
                <span class="text-[9px] font-black uppercase text-[#FF6600]">Region</span>
                <select
                  :disabled="!!bloqueados.region"
                  :title="bloqueados.region || undefined"
                  :value="draftCompany.region || ''"
                  class="company-editor-field"
                  data-prueba="empresa-region"
                  @change="cambiarRegion($event.target.value)"
                >
                  <option value="">Elige una región</option>
                  <option v-if="draftCompany.region && !REGIONES.includes(draftCompany.region)" :value="draftCompany.region">{{ draftCompany.region }}</option>
                  <option v-for="region in REGIONES" :key="region" :value="region">{{ region }}</option>
                </select>
              </label>

              <label class="grid gap-1">
                <span class="text-[9px] font-black uppercase text-[#FF6600]">Comuna</span>
                <select
                  :disabled="!!bloqueados.city || !draftCompany.region"
                  :title="bloqueados.city || (!draftCompany.region ? 'Elige primero la región' : undefined)"
                  :value="draftCompany.city || ''"
                  class="company-editor-field"
                  data-prueba="empresa-comuna"
                  @change="updateField('city', $event.target.value)"
                >
                  <option value="">{{ draftCompany.region ? "Elige una comuna" : "Elige primero la región" }}</option>
                  <option v-for="comuna in comunasDeLaRegion" :key="comuna" :value="comuna">{{ comuna }}</option>
                </select>
              </label>
            </div>
          </section>
        </div>
      </div>

      <footer class="shrink-0 border-t border-[#d9d9d9] bg-white px-3 py-2.5">
        <!-- Lo que su diseño no tenia (18-11-2026): por que hay campos
             apagados, y el error de la API sin cerrar la ventana. -->
        <p v-if="motivoDeBloqueados" class="mb-2 text-[11px] font-semibold text-slate-500">
          {{ motivoDeBloqueados }}
        </p>
        <p v-if="error" class="mb-2 text-[12px] font-bold text-rose-700" role="alert">{{ error }}</p>
        <div class="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            class="h-10 rounded-md border border-[#102372] bg-white px-5 text-[14px] font-bold text-[#102372] hover:bg-[#f5f6f8]"
            data-cerrar-cuadro @click="$emit('close')"
          >
            Cancelar
          </button>

          <button
            type="button"
            class="h-10 rounded-md bg-[#2158d9] px-5 text-[14px] font-bold text-white hover:bg-[#1948b8] disabled:cursor-not-allowed disabled:opacity-40"
            :disabled="guardando || !draftCompany.name?.trim() || !draftCompany.rut?.trim()"
            @click="$emit('save')"
          >
            {{ guardando ? "Guardando..." : mode === "edit" ? "Guardar cambios" : "Crear empresa" }}
          </button>
        </div>
      </footer>
    </section>
  </div>
</template>

<script setup>
import SvgIcon from "../icons/SvgIcon.vue"
import { computed } from "vue"
import { formatCompanyRut } from "../../utils/companies/companyRut.js"
import { comunasDe } from "../../utils/companies/comunas.js"
import { REGIONES } from "../../utils/companies/regiones.js"

const props = defineProps({
  modelValue: {
    type: Boolean,
    default: false,
  },
  mode: {
    type: String,
    default: "create",
  },
  draftCompany: {
    type: Object,
    required: true,
  },
  // Lo que la API todavia no guarda: campo -> motivo (18-11-2026).
  bloqueados: {
    type: Object,
    default: () => ({}),
  },
  motivoDeBloqueados: {
    type: String,
    default: "",
  },
  error: {
    type: String,
    default: "",
  },
  // { campo: mensaje } mientras se escribe (tanda 5).
  erroresDeCampo: {
    type: Object,
    default: () => ({}),
  },
  guardando: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(["update:draftCompany", "close", "save"])

// Las comunas de la region elegida; una ciudad ya guardada que no esta en la
// lista se ofrece igual, para no perderla al editar otra cosa.
const comunasDeLaRegion = computed(() => {
  const lista = comunasDe(props.draftCompany.region)
  const actual = props.draftCompany.city
  return actual && !lista.includes(actual) ? [actual, ...lista] : lista
})
// Cambiar de region deja la comuna en blanco si no es de la region nueva.
const cambiarRegion = (region) => {
  const sigue = comunasDe(region).includes(props.draftCompany.city)
  emit("update:draftCompany", { ...props.draftCompany, region, city: sigue ? props.draftCompany.city : "" })
}

const updateField = (field, value, input) => {
  if (field === "rut") {
    value = formatCompanyRut(value)
    if (input) input.value = value
  }
  emit("update:draftCompany", {
    ...props.draftCompany,
    [field]: value,
  })
}
</script>

<style scoped>
.company-editor-field:disabled {
  cursor: not-allowed;
  background: #f1f4f8;
  color: #94a3b8;
}
.company-editor-overlay {
  background: rgb(0 0 0 / 40%);
}
.company-editor-dialog {
  max-height: calc(100dvh - 32px);
  color: #10234c;
}
.company-editor-body section {
  border-color: #dce3ee;
}
.company-editor-body section > header {
  background: #fff;
  border-color: #e5e9f0;
  padding: 14px 18px;
}
.company-editor-body section > header h3 {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #10234c;
  font-size: 16px;
  font-weight: 700;
  text-transform: none;
}
.company-editor-body section > header h3 :deep(svg) {
  width: 22px;
  height: 22px;
  color: #1460df;
}
.company-editor-body section > header p {
  margin-top: 4px;
  font-size: 13px;
  color: #52658c;
}
.company-editor-body section > div {
  padding: 18px;
  gap: 18px 14px;
}
.company-editor-body label {
  min-width: 0;
}
.company-editor-body label > span {
  color: #102372;
  font-size: 12px;
}
@media (max-width: 767px) {
  .company-editor-body label {
    grid-column: auto;
  }
}
.company-editor-field {
  height: 2.5rem;
  width: 100%;
  min-width: 0;
  border: 1px solid #d9d9d9;
  border-radius: 0.5rem;
  background: #ffffff;
  padding: 0 0.75rem;
  color: #102372;
  font-size: 0.875rem;
  font-weight: 600;
  outline: none;
  transition:
    border-color 150ms ease,
    box-shadow 150ms ease,
    background-color 150ms ease;
}

.company-editor-field::placeholder {
  color: rgb(16 35 114 / 35%);
}

.company-editor-field:focus {
  border-color: #2158d9;
  box-shadow: 0 0 0 2px rgb(33 88 217 / 12%);
}
</style>

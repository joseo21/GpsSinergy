<template>
  <div
    v-if="modelValue && company"
    class="fixed inset-0 z-[770] flex items-center justify-center bg-[#102372]/45 p-2 sm:p-4"
    @click.self="$emit('close')"
  >
    <section
      class="flex h-[calc(100%-16px)] max-h-[680px] w-full max-w-[920px] flex-col overflow-hidden rounded-lg bg-white shadow-[0_24px_80px_rgba(15,23,42,0.34)] sm:h-[calc(100%-32px)]"
    >
      <header class="shrink-0 bg-[#102372] px-4 py-3">
        <div class="flex items-start justify-between gap-3">
          <div class="flex min-w-0 items-center gap-3">
            <div
              class="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#FF6600] text-[12px] font-black text-white"
            >
              {{ getCompanyInitials(company.name) }}
            </div>

            <div class="min-w-0">
              <div class="flex min-w-0 items-center gap-2">
                <h2 class="truncate text-[16px] font-black text-white">
                  {{ company.name }}
                </h2>
                <span
                  class="hidden shrink-0 rounded-full px-2 py-1 text-[9px] font-black sm:inline-flex"
                  :class="getCompanyStatusAccentClass(company.status)"
                >
                  {{ getCompanyStatusLabel(company.status) }}
                </span>
              </div>
              <p class="mt-0.5 truncate text-[10px] font-semibold text-white/65">
                {{ company.rut || "Sin RUT" }} · {{ company.direccion || "Sin dirección" }}
              </p>
            </div>
          </div>

          <div class="flex shrink-0 items-center gap-2">

            <button
              type="button"
              class="hidden h-9 items-center justify-center rounded-lg bg-[#FF6600] px-3 text-[10px] font-black text-white transition hover:bg-[#e65c00] sm:inline-flex"
              @click="$emit('enter-company', company)"
            >
              Abrir empresa
            </button>

            <button
              type="button"
              class="h-9 w-9 rounded-lg border border-white/30 bg-white/10 text-white/70 transition hover:bg-white/20 hover:text-white"
              aria-label="Cerrar"
              @click="$emit('close')"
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
        </div>
      </header>

      <div class="grid min-h-0 flex-1 md:grid-cols-[190px_minmax(0,1fr)]">
        <aside
          class="flex shrink-0 gap-1 overflow-x-auto border-b border-[#d9d9d9] bg-white p-2 md:flex-col md:overflow-visible md:border-b-0 md:border-r md:p-3"
        >
          <button
            v-for="tab in tabs"
            :key="tab.id"
            type="button"
            class="flex h-10 shrink-0 items-center gap-2 rounded-lg px-3 text-left text-[11px] font-black transition md:w-full"
            :class="
              activeTab === tab.id
                ? 'bg-[#fff3eb] text-[#102372] shadow-sm ring-1 ring-[#FF6600]'
                : 'text-[#102372] hover:bg-[#eef2f7]'
            "
            @click="activeTab = tab.id"
          >
            <svg viewBox="0 0 24 24" class="h-4 w-4 shrink-0" fill="none" aria-hidden="true">
              <path
                :d="tab.icon"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
            <span>{{ tab.label }}</span>
          </button>

          <div class="hidden min-h-3 flex-1 md:block"></div>

          <div class="hidden border-t border-[#d9d9d9] pt-3 md:block">
            <p class="text-[9px] font-black uppercase text-[#FF6600]">Ultima senal</p>
            <p class="mt-1 truncate text-[10px] font-black text-[#102372]">
              {{ company.lastTelemetryAt || "Sin telemetria" }}
            </p>

            <!--
              EDITAR Y SUSPENDER NO TIENEN ENDPOINT (no hay PATCH
              /api/companies). Hasta el 11-11-2026 los dos botones estaban
              y el pedido moria en la consola mientras la pantalla anotaba
              en la auditoria local «se actualizo». Se muestran
              deshabilitados con el motivo: conviene saber que existen.
            -->
            <button
              type="button"
              disabled
              class="mt-3 h-9 w-full cursor-not-allowed rounded-lg border border-[#e3e9f2] bg-white text-[10px] font-black text-slate-400"
              :title="SIN_EDICION"
            >
              {{ company.status === "active" ? "Suspender empresa" : "Activar empresa" }}
            </button>
            <p class="mt-2 text-[10px] font-semibold leading-4 text-slate-500" data-prueba="empresa-sin-edicion">
              {{ SIN_EDICION }}
            </p>
          </div>
        </aside>

        <main class="min-h-0 overflow-auto bg-[#eef2f7] p-3 sm:p-4">
          <div v-if="activeTab === 'summary'" class="grid gap-4">
            <section>
              <div class="mb-2 flex items-end justify-between gap-3">
                <div>
                  <p class="text-[10px] font-black uppercase tracking-[0.1em] text-[#FF6600]">
                    Estado actual
                  </p>
                  <h3 class="mt-0.5 text-[15px] font-black text-[#102372]">Resumen operativo</h3>
                </div>

                <span
                  class="shrink-0 rounded-full px-2 py-1 text-[9px] font-black sm:hidden"
                  :class="getCompanyStatusAccentClass(company.status)"
                >
                  {{ getCompanyStatusLabel(company.status) }}
                </span>
              </div>

              <div
                class="grid overflow-hidden rounded-lg border border-[#d9d9d9] bg-white sm:grid-cols-4 sm:divide-x sm:divide-[#d9d9d9]"
              >
                <div
                  v-for="metric in operationalMetrics"
                  :key="metric.label"
                  class="border-b border-[#d9d9d9] px-3 py-3 last:border-b-0 sm:border-b-0"
                >
                  <p class="text-[9px] font-black uppercase text-[#FF6600]">
                    {{ metric.label }}
                  </p>
                  <p class="mt-1 text-[19px] font-black" :class="metric.className">
                    {{ metric.value }}
                  </p>
                </div>
              </div>
            </section>

            <section class="overflow-hidden rounded-lg border border-[#d9d9d9] bg-white">
              <header class="border-b border-[#d9d9d9] bg-[#eef2f7] px-3 py-2.5">
                <h3 class="text-[12px] font-black text-[#102372]">Informacion de la empresa</h3>
              </header>

              <dl class="grid md:grid-cols-2">
                <div
                  v-for="detail in companyDetails"
                  :key="detail.label"
                  class="grid grid-cols-[110px_minmax(0,1fr)] gap-3 border-b border-[#d9d9d9] px-3 py-3 odd:md:border-r"
                >
                  <dt class="text-[9px] font-black uppercase text-[#FF6600]">
                    {{ detail.label }}
                  </dt>
                  <dd class="min-w-0 truncate text-[11px] font-black text-[#102372]">
                    {{ detail.value }}
                  </dd>
                </div>
              </dl>
            </section>

            <!--
              EL CONTACTO DE SIN REPORTE (0065, 17-11-2026): la persona a la
              que se llama cuando un equipo de esta empresa deja de
              reportar. Lo muestra «Revisar equipo»; se edita aca, con el
              permiso de editar empresas.
            -->
            <section
              class="overflow-hidden rounded-lg border border-[#d9d9d9] bg-white"
              data-prueba="empresa-contacto"
            >
              <header
                class="flex items-center justify-between gap-3 border-b border-[#d9d9d9] bg-[#eef2f7] px-3 py-2.5"
              >
                <h3 class="text-[12px] font-black text-[#102372]">Contacto para equipos sin reporte</h3>
                <button
                  v-if="acciones.empresaContactoEditar && !editandoContacto"
                  type="button"
                  class="h-8 rounded-lg border border-[#d5deea] bg-white px-3 text-[10px] font-black text-[#102372] hover:border-[#FF6600]"
                  data-prueba="empresa-contacto-editar"
                  @click="abrirContacto"
                >
                  Editar contacto
                </button>
              </header>
              <form
                v-if="editandoContacto"
                class="grid gap-3 p-3 md:grid-cols-2"
                @submit.prevent="guardarContacto"
              >
                <label class="grid gap-1 text-[9px] font-black uppercase text-[#FF6600]"
                  >Nombre
                  <input
                    v-model="contacto.contactName"
                    maxlength="100"
                    class="h-9 rounded-lg border border-[#d5deea] px-2 text-[12px] font-bold normal-case text-[#102372]"
                    placeholder="Persona a la que se llama"
                  />
                </label>
                <label class="grid gap-1 text-[9px] font-black uppercase text-[#FF6600]"
                  >Teléfono
                  <input
                    v-model="contacto.contactPhone"
                    maxlength="20"
                    inputmode="tel"
                    class="h-9 rounded-lg border border-[#d5deea] px-2 text-[12px] font-bold normal-case text-[#102372]"
                    placeholder="+56 9 1234 5678"
                  />
                </label>
                <p v-if="errorContacto" role="alert" class="text-[11px] font-bold text-red-700 md:col-span-2">
                  {{ errorContacto }}
                </p>
                <div class="flex justify-end gap-2 md:col-span-2">
                  <button
                    type="button"
                    class="h-9 rounded-lg border border-[#d5deea] bg-white px-3 text-[11px] font-black text-[#102372]"
                    @click="editandoContacto = false"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    :disabled="guardandoContacto"
                    class="h-9 rounded-lg bg-[#102372] px-3 text-[11px] font-black text-white disabled:opacity-60"
                  >
                    {{ guardandoContacto ? "Guardando..." : "Guardar contacto" }}
                  </button>
                </div>
              </form>
              <dl v-else class="grid md:grid-cols-2">
                <div
                  class="grid grid-cols-[110px_minmax(0,1fr)] gap-3 border-b border-[#d9d9d9] px-3 py-3 md:border-r"
                >
                  <dt class="text-[9px] font-black uppercase text-[#FF6600]">Nombre</dt>
                  <dd class="min-w-0 truncate text-[11px] font-black text-[#102372]">
                    {{ company.contactName || "Sin contacto registrado" }}
                  </dd>
                </div>
                <div class="grid grid-cols-[110px_minmax(0,1fr)] gap-3 border-b border-[#d9d9d9] px-3 py-3">
                  <dt class="text-[9px] font-black uppercase text-[#FF6600]">Teléfono</dt>
                  <dd class="min-w-0 truncate text-[11px] font-black text-[#102372]">
                    {{ company.contactPhone || "Sin teléfono registrado" }}
                  </dd>
                </div>
              </dl>
            </section>

            <p class="text-[11px] font-semibold text-slate-500 md:hidden">{{ SIN_EDICION }}</p>
            <button
              type="button"
              class="inline-flex h-10 items-center justify-center rounded-lg bg-[#FF6600] text-[11px] font-black text-white sm:hidden"
              @click="$emit('enter-company', company)"
            >
              Abrir empresa
            </button>
          </div>

          <CompanyReportPanel
            v-if="activeTab === 'reports'"
            :company="company"
            :report-types="reportTypes"
          />
        </main>
      </div>
    </section>
  </div>
</template>

<script setup>
import { computed, ref, watch } from "vue"

import CompanyReportPanel from "./CompanyReportPanel.vue"
import { useAccionesPermitidas } from "../../composables/auth/useAccionesPermitidas.js"
import { useCompaniesService } from "../../services/companies/useCompaniesService.js"

import {
  getCompanyInitials,
  getCompanyStatusLabel,
} from "../../utils/companies/companyUtils.js"

const props = defineProps({
  modelValue: {
    type: Boolean,
    default: false,
  },
  company: {
    type: Object,
    default: null,
  },
  reportTypes: {
    type: Array,
    default: () => [],
  },
  getCompanyHealth: {
    type: Function,
    required: true,
  },
})

defineEmits(["close", "enter-company"])

const SIN_EDICION =
  "Editar los demás datos (el contacto sí se edita) o suspender una empresa todavía no está disponible en la plataforma."

const activeTab = ref("summary")

// El contacto de Sin reporte: se guarda ESPERANDO la respuesta y, si falla,
// el formulario queda abierto con el motivo (la regla del paquete 6).
const acciones = useAccionesPermitidas(computed(() => props.company?.id))
const { updateCompanyContact } = useCompaniesService()
const editandoContacto = ref(false)
const guardandoContacto = ref(false)
const errorContacto = ref("")
const contacto = ref({ contactName: "", contactPhone: "" })
const abrirContacto = () => {
  contacto.value = {
    contactName: props.company?.contactName || "",
    contactPhone: props.company?.contactPhone || "",
  }
  errorContacto.value = ""
  editandoContacto.value = true
}
const guardarContacto = async () => {
  guardandoContacto.value = true
  errorContacto.value = ""
  try {
    await updateCompanyContact(props.company.id, contacto.value)
    editandoContacto.value = false
  } catch (error) {
    errorContacto.value = error.message
  } finally {
    guardandoContacto.value = false
  }
}

const tabs = [
  {
    id: "summary",
    label: "Resumen",
    icon: "M4 13h6V4H4v9Zm10 7h6v-9h-6v9ZM4 20h6v-3H4v3Zm10-13h6V4h-6v3Z",
  },
  {
    id: "reports",
    label: "Informes",
    icon: "M6 20V10m6 10V4m6 16v-7",
  },
]

const operationalMetrics = computed(() => [
  {
    label: "Activos",
    value: props.company?.assetsCount || 0,
    className: "text-[#102372]",
  },
  {
    label: "En linea",
    value: props.company?.activeAssetsCount || 0,
    className: "text-[#FF6600]",
  },
  {
    label: "Moviendo",
    value: props.company?.movingAssetsCount || 0,
    className: "text-[#102372]",
  },
  {
    label: "Salud",
    value: `${props.getCompanyHealth(props.company)}%`,
    className: "text-[#102372]",
  },
])

const getCompanyStatusAccentClass = (status) => {
  return status === "active"
    ? "bg-[#fff3eb] text-[#FF6600]"
    : "bg-white text-[#102372] ring-1 ring-white/40"
}

// Los campos que la API guarda (`tenants`): antes la ficha leia
// contacto, region y ciudad, que no existen, y decia «Sin contacto» de
// empresas con su telefono y su correo cargados.
const companyDetails = computed(() => [
  { label: "RUT", value: props.company?.rut || "Sin RUT" },
  { label: "Giro", value: props.company?.giro || "Sin giro" },
  { label: "Dirección", value: props.company?.direccion || "Sin dirección" },
  { label: "Teléfono", value: props.company?.telefono || "Sin teléfono" },
  { label: "Correo", value: props.company?.email || "Sin correo" },
  {
    label: "Cuenta",
    value: `${props.company?.usersCount || 0} usuarios · ${props.company?.assetsCount || 0} activos`,
  },
])

watch(
  () => [props.modelValue, props.company?.id],
  ([isOpen]) => {
    editandoContacto.value = false
    if (isOpen) activeTab.value = "summary"
  },
)
</script>

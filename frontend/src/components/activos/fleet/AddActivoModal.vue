<template>
  <div
    v-if="modelValue"
    class="fixed inset-0 z-[2150] flex items-end justify-center bg-slate-950/45 p-2 sm:items-center sm:p-4"
    v-cuadro="closeModal"
  >
    <section
      class="flex max-h-[calc(100%-16px)] w-full max-w-[920px] flex-col overflow-hidden rounded-t-2xl bg-white shadow-[0_24px_80px_rgba(15,23,42,0.34)] sm:max-h-[calc(100%-32px)] sm:rounded-2xl"
    >
      <header class="shrink-0 bg-[#102372] px-4 py-3 sm:px-5">
        <div class="flex items-center justify-between gap-3">
          <div class="min-w-0">
            <p class="text-[10px] font-black uppercase tracking-[0.18em] text-[#FF6600]">
              Alta de activo
            </p>

            <h2 class="mt-0.5 truncate text-[16px] font-black text-white">Registrar activo GPS</h2>

            <p class="mt-1 truncate text-[11px] font-semibold text-white/65">
              Completa los datos principales para registrar un nuevo activo.
            </p>
          </div>

          <button
            type="button"
            class="shrink-0 cursor-pointer rounded-lg px-2 py-1 text-[20px] font-black text-white/65 transition hover:bg-white/10 hover:text-white"
            data-cerrar-cuadro @click="closeModal"
          >
            ×
          </button>
        </div>

        <div class="mt-3 h-1 overflow-hidden rounded-full bg-white/15">
          <div
            class="h-full rounded-full bg-[#FF6600] transition-all duration-300"
            :style="{ width: progressWidth }"
          ></div>
        </div>
      </header>

      <form
        class="min-h-0 flex-1 overflow-auto bg-[#eef2f7] p-3 sm:p-4"
        @submit.prevent="submitForm"
      >
        <div class="grid grid-cols-1 gap-3 lg:grid-cols-[215px_minmax(0,1fr)]">
          <aside class="rounded-2xl border border-[#d8dee8] bg-white p-2 shadow-sm">
            <div class="rounded-xl bg-[#f8fafc] p-1">
              <button
                v-for="(step, index) in steps"
                :key="step.key"
                type="button"
                class="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-left transition"
                :class="
                  currentStep === index
                    ? 'bg-[#102372] text-white shadow-sm'
                    : 'text-[#102372] hover:bg-white hover:text-[#FF6600]'
                "
                @click="goToStep(index)"
              >
                <span
                  class="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[11px] font-black"
                  :class="
                    currentStep === index
                      ? 'bg-[#FF6600] text-white'
                      : isStepCompleted(index)
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-[#eef3ff] text-[#102372]'
                  "
                >
                  {{ index + 1 }}
                </span>

                <span class="min-w-0 flex-1">
                  <span class="block truncate text-[11px] font-black">
                    {{ step.label }}
                  </span>

                  <span
                    class="mt-0.5 block truncate text-[10px] font-semibold"
                    :class="currentStep === index ? 'text-white/65' : 'text-slate-500'"
                  >
                    {{ step.helper }}
                  </span>
                </span>
              </button>
            </div>

            <div class="mt-2 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3">
              <p class="text-[10px] font-black uppercase tracking-[0.12em] text-[#102372]">
                Requeridos
              </p>

              <div class="mt-2 space-y-1.5">
                <div
                  v-for="item in requiredStatus"
                  :key="item.label"
                  class="flex items-center justify-between gap-2 text-[10px] font-bold"
                >
                  <span class="truncate text-slate-500">
                    {{ item.label }}
                  </span>

                  <span
                    class="shrink-0 rounded-full px-2 py-0.5 text-[9px] font-black"
                    :class="
                      item.done ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400'
                    "
                  >
                    {{ item.done ? "OK" : "Pend." }}
                  </span>
                </div>
              </div>
            </div>
          </aside>

          <section class="overflow-hidden rounded-2xl border border-[#d8dee8] bg-white shadow-sm">
            <div class="border-b border-[#edf1f5] bg-[#f8fafc] px-4 py-4">
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0">
                  <p class="text-[10px] font-black uppercase tracking-[0.14em] text-[#FF6600]">
                    {{ currentStepConfig.eyebrow }}
                  </p>

                  <h3 class="mt-1 text-[15px] font-black text-[#102372]">
                    {{ currentStepConfig.title }}
                  </h3>
                </div>

                <span
                  class="shrink-0 rounded-full bg-[#102372]/10 px-2.5 py-1 text-[10px] font-black text-[#102372]"
                >
                  {{ currentStep + 1 }} / {{ steps.length }}
                </span>
              </div>
            </div>

            <div class="p-4">
              <p
                v-if="errorDeGuardado"
                role="alert"
                class="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] font-bold text-red-700"
                data-prueba="activo-error"
              >
                No se creó: {{ errorDeGuardado }}
              </p>
              <!-- PASO 1: ACTIVO -->
              <div v-if="currentStep === 0" class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <!-- UN SOLO «NOMBRE» Y LA PATENTE (29-12-2026, decisiones de José). -->
                <label class="flex flex-col gap-1">
                  <span class="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">
                    Nombre *
                  </span>

                  <input
                    v-model="form.displayName"
                    type="text"
                    :class="campoConError === 'displayName' ? 'border-red-400 ring-2 ring-red-400/20' : ''"
                    class="h-10 rounded-lg border border-[#cbd5e1] bg-white px-3 text-[12px] font-semibold text-[#172033] outline-none transition placeholder:text-slate-400 focus:border-[#FF6600] focus:ring-2 focus:ring-[#FF6600]/10"
                    placeholder="CAMIONETA JAC"
                    data-prueba="activo-nombre"
                  />
                  <span v-if="avisos.nombreRepetido" class="text-[10px] font-bold text-amber-700" data-prueba="aviso-nombre-repetido">
                    Ya hay otro activo llamado «{{ avisos.nombreRepetido }}» en esta empresa. Se puede crear igual.
                  </span>
                </label>

                <label class="flex flex-col gap-1">
                  <span class="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">
                    Patente
                  </span>

                  <input
                    v-model="form.patente"
                    type="text"
                    autocapitalize="characters"
                    :class="campoConError === 'patente' || avisos.patenteRepetida ? 'border-red-400 ring-2 ring-red-400/20' : ''"
                    class="h-10 rounded-lg border border-[#cbd5e1] bg-white px-3 text-[12px] font-semibold uppercase text-[#172033] outline-none transition placeholder:normal-case placeholder:text-slate-400 focus:border-[#FF6600] focus:ring-2 focus:ring-[#FF6600]/10"
                    placeholder="Opcional, p. ej. ABCD12"
                    data-prueba="activo-patente"
                  />
                  <span v-if="avisos.patenteRepetida" class="text-[10px] font-bold text-red-600" data-prueba="aviso-patente-repetida">
                    Esa patente ya la tiene «{{ avisos.patenteRepetida }}» en esta empresa.
                  </span>
                </label>

                <div class="flex flex-col gap-1 sm:col-span-2">
                  <span class="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">
                    Tipo de activo en mapa
                  </span>

                  <div class="grid grid-cols-2 gap-2 md:grid-cols-4">
                    <button
                      v-for="option in assetTypeOptions"
                      :key="option.value"
                      type="button"
                      class="min-h-[62px] cursor-pointer rounded-lg border px-3 py-2 text-left transition"
                      :class="
                        selectedAssetType?.value === option.value
                          ? 'border-[#FF6600] bg-[#fff7ed] shadow-sm'
                          : 'border-[#d8dee8] bg-white hover:border-[#102372]/35 hover:bg-[#f8fafc]'
                      "
                      @click="selectAssetType(option.value)"
                    >
                      <span
                        class="block truncate text-[11px] font-black"
                        :class="
                          selectedAssetType?.value === option.value
                            ? 'text-[#FF6600]'
                            : 'text-[#102372]'
                        "
                      >
                        {{ option.label }}
                      </span>

                      <span class="mt-1 line-clamp-2 block text-[9px] font-semibold text-slate-500">
                        {{ option.description }}
                      </span>
                    </button>
                  </div>
                </div>

                <!-- Icono y color propios (30-12-2026, funcion a864202d): solo con el interruptor de la empresa. -->
                <IconoYColorDelActivo
                  v-if="iconosPersonalizados"
                  :asset-type="form.assetType"
                  v-model:icono-propio="form.iconoPropio"
                  v-model:color-icono="form.colorIcono"
                />

                <label class="flex flex-col gap-1 sm:col-span-2">
                  <span class="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">
                    Descripción
                  </span>

                  <textarea
                    v-model="form.description"
                    rows="4"
                    class="resize-none rounded-lg border border-[#cbd5e1] bg-white px-3 py-2 text-[12px] font-semibold text-[#172033] outline-none transition placeholder:text-slate-400 focus:border-[#FF6600] focus:ring-2 focus:ring-[#FF6600]/10"
                    placeholder="Referencia interna, cliente, instalación u observaciones."
                  ></textarea>
                </label>
              </div>

              <!-- PASO 2: ETIQUETAS -->
              <div v-else-if="currentStep === 1" class="space-y-3">
                <div>
                  <p class="text-[11px] font-black text-[#102372]">Etiquetas del activo</p>

                  <p class="mt-1 text-[10px] font-semibold text-slate-500">
                    Selecciona una o más etiquetas para organizar este activo.
                  </p>
                </div>

                <div
                  v-if="activeAssetTagOptions.length"
                  class="overflow-hidden rounded-xl border border-[#d8dee8]"
                >
                  <label
                    v-for="tag in activeAssetTagOptions"
                    :key="tag.id"
                    class="flex cursor-pointer items-center gap-3 border-b border-[#edf1f5] px-3 py-3 transition last:border-b-0 hover:bg-[#f8fafc]"
                    :class="isAssetTagSelected(tag.id) ? 'bg-[#102372]/[0.035]' : 'bg-white'"
                  >
                    <input
                      type="checkbox"
                      class="h-4 w-4 cursor-pointer rounded border-[#cbd5e1] accent-[#102372]"
                      :checked="isAssetTagSelected(tag.id)"
                      @change="toggleAssetTag(tag.id)"
                    />

                    <span class="min-w-0 flex-1">
                      <span class="block truncate text-[11px] font-black text-[#102372]">
                        {{ tag.name }}
                      </span>

                      <span
                        v-if="tag.description"
                        class="mt-0.5 block truncate text-[9px] font-semibold text-slate-500"
                      >
                        {{ tag.description }}
                      </span>
                    </span>

                    <span
                      v-if="isAssetTagSelected(tag.id)"
                      class="shrink-0 rounded-full bg-[#eef3ff] px-2 py-1 text-[9px] font-black text-[#102372]"
                    >
                      Seleccionada
                    </span>
                  </label>
                </div>

                <div
                  v-else
                  class="rounded-xl border border-dashed border-[#cbd5e1] bg-[#f8fafc] px-4 py-8 text-center"
                >
                  <p class="text-[11px] font-black text-[#102372]">No hay etiquetas disponibles</p>

                  <p class="mt-1 text-[10px] font-semibold text-slate-500">
                    Puedes crear etiquetas desde la sección Etiquetas del módulo de activos.
                  </p>
                </div>

                <div class="rounded-xl border border-[#d8dee8] bg-[#f8fafc] p-3">
                  <div class="flex items-center justify-between gap-3">
                    <div>
                      <p class="text-[10px] font-black uppercase tracking-[0.1em] text-slate-400">
                        Etiquetas seleccionadas
                      </p>

                      <p class="mt-1 text-[10px] font-semibold text-slate-500">
                        {{ selectedAssetTagNames.length }}
                        {{
                          selectedAssetTagNames.length === 1
                            ? "etiqueta seleccionada"
                            : "etiquetas seleccionadas"
                        }}
                      </p>
                    </div>
                  </div>

                  <div v-if="selectedAssetTags.length" class="mt-3 flex flex-wrap gap-2">
                    <button
                      v-for="tag in selectedAssetTags"
                      :key="tag.id"
                      type="button"
                      class="flex cursor-pointer items-center gap-2 rounded-lg bg-[#eef3ff] px-2.5 py-1.5 text-[10px] font-black text-[#102372] transition hover:bg-[#102372] hover:text-white"
                      @click="toggleAssetTag(tag.id)"
                    >
                      <span>{{ tag.name }}</span>
                      <span class="text-[12px] leading-none">×</span>
                    </button>
                  </div>

                  <p
                    v-else
                    class="mt-3 rounded-lg bg-white px-3 py-2 text-[10px] font-semibold text-slate-400"
                  >
                    Este activo quedará sin etiquetas.
                  </p>
                </div>
              </div>

              <!-- PASO 3: DISPOSITIVO -->
              <div v-else-if="currentStep === 2" class="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label class="flex flex-col gap-1 sm:col-span-2">
                  <span class="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">
                    Modelo GPS *
                  </span>

                  <select
                    v-model="form.trackerModel"
                    class="h-10 cursor-pointer rounded-lg border border-[#cbd5e1] bg-white px-3 text-[12px] font-black text-[#172033] outline-none transition focus:border-[#FF6600] focus:ring-2 focus:ring-[#FF6600]/10"
                  >
                    <option value="">Seleccionar modelo GPS</option>

                    <option
                      v-for="option in trackerModelOptions"
                      :key="option.value"
                      :value="option.value"
                    >
                      {{ option.manufacturer }} {{ option.label }}
                    </option>
                  </select>

                  <span class="text-[10px] font-semibold text-slate-400">
                    {{
                      selectedTrackerModel?.description ||
                      "Selecciona el modelo para habilitar el IMEI."
                    }}
                  </span>

                  <!--
                    Por que la lista es mas corta que antes. Sin esto, alguien
                    que busca "GT06N" y no lo encuentra piensa que se rompio el
                    formulario.
                  -->
                  <span
                    v-if="modelosOcultos.length"
                    class="text-[10px] font-semibold leading-snug text-[#c2410c]"
                  >
                    No se ofrecen {{ modelosOcultos.join(", ") }}: la plataforma no tiene
                    diccionario de variables para esos modelos, y sin diccionario sus
                    datos no se traducen y sus informes salen vacíos.
                  </span>

                </label>

                <label class="flex flex-col gap-1">
                  <span class="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">
                    IMEI *
                  </span>

                  <input
                    v-model="form.imei"
                    type="text"
                    inputmode="numeric"
                    :disabled="!form.trackerModel"
                    :class="campoConError === 'imei' ? 'border-red-400 ring-2 ring-red-400/20' : ''"
                    class="h-10 rounded-lg border border-[#cbd5e1] bg-white px-3 text-[12px] font-semibold text-[#172033] outline-none transition placeholder:text-slate-400 focus:border-[#FF6600] focus:ring-2 focus:ring-[#FF6600]/10 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                    :placeholder="form.trackerModel ? '867123456789012' : 'Selecciona un modelo'"
                    data-prueba="activo-imei"
                  />
                  <span v-if="campoConError === 'imei'" class="text-[10px] font-bold text-red-600" data-prueba="activo-imei-error">
                    {{ errorDeGuardado }}
                  </span>
                </label>

                <label class="flex flex-col gap-1">
                  <span class="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">
                    Protocolo
                  </span>

                  <input
                    v-model="form.protocol"
                    type="text"
                    disabled
                    class="h-10 cursor-not-allowed rounded-lg border border-[#cbd5e1] bg-[#eef3ff] px-3 text-[12px] font-black uppercase text-[#102372] outline-none"
                  />
                </label>

                <div class="rounded-xl border border-[#d8dee8] bg-[#f8fafc] p-3 sm:col-span-2">
                  <div class="flex items-center justify-between gap-3">
                    <p class="text-[11px] font-black text-[#102372]">Comunicación</p>

                    <span
                      class="rounded-full bg-[#102372] px-2.5 py-1 text-[10px] font-black text-white"
                    >
                      {{ form.protocol?.toUpperCase() || "TCP" }}
                    </span>
                  </div>
                </div>
              </div>

              <!-- PASO 4: FECHAS -->
              <!-- PASO 4: FECHA DE ALTA Y LECTURAS (29-12-2026): nada que escribir. -->
              <div v-else class="grid grid-cols-1 gap-3" data-prueba="activo-paso-alta">
                <div class="rounded-xl border border-[#d8dee8] bg-white p-3">
                  <p class="text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">Fecha de alta</p>
                  <p class="mt-1 text-[11px] font-semibold text-[#172033]">La registra la plataforma al crear el activo.</p>
                </div>
                <!-- CON O SIN CAN (tanda 10, 29-12-2026): sin CAN el GPS empieza a contar
                     desde cero al instalarse, asi que se declara lo que marcaba el tablero. -->
                <div class="rounded-xl border border-[#d8dee8] bg-white p-3" data-prueba="activo-lecturas">
                  <p class="mb-2 text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">Odómetro y horómetro</p>
                  <label class="flex cursor-pointer items-start gap-2.5" data-prueba="activo-tiene-can">
                    <input v-model="form.tieneCan" type="checkbox" class="mt-0.5 h-4 w-4 shrink-0 accent-[#FF6600]" />
                    <span class="text-[11px] font-black text-[#102372]">El vehículo tiene CAN (lee odómetro y horas del tablero)</span>
                  </label>
                  <p v-if="form.tieneCan" class="mt-2 text-[11px] font-semibold leading-relaxed text-[#172033]" data-prueba="activo-texto-can">
                    El odómetro y las horas de motor salen del tablero desde el primer reporte: no hay que escribirlos.
                  </p>
                  <div v-else class="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label class="block min-w-0">
                      <span class="text-[11px] font-semibold text-[#172033]">Odómetro al instalar (km) <span class="text-[#FF6600]">*</span></span>
                      <CampoNumero
                        v-model.number="form.odometroInicial"
                        :decimales="1"
                        min="0"
                        max="5000000"
                        placeholder="Ej: 78.540"
                        data-prueba="activo-odometro-inicial"
                        class="mt-1 h-10 w-full rounded-lg border border-[#cbd5e1] px-3 text-[12px] font-semibold text-[#172033]"
                        :class="campoConError === 'odometroInicial' ? 'border-red-400 ring-2 ring-red-400/20' : ''"
                      />
                      <span v-if="campoConError === 'odometroInicial'" class="mt-1 block text-[10px] font-bold text-red-600" data-prueba="activo-odometro-error">
                        {{ errorDeGuardado }}
                      </span>
                    </label>
                    <label class="block min-w-0">
                      <span class="text-[11px] font-semibold text-[#172033]">Horómetro al instalar (h) <span class="font-normal text-slate-500">· opcional</span></span>
                      <CampoNumero
                        v-model.number="form.horometroInicial"
                        :decimales="1"
                        min="0"
                        max="1000000"
                        placeholder="Ej: 1.234,5"
                        data-prueba="activo-horometro-inicial"
                        class="mt-1 h-10 w-full rounded-lg border border-[#cbd5e1] px-3 text-[12px] font-semibold text-[#172033]"
                      />
                    </label>
                    <p class="text-[10px] font-semibold leading-relaxed text-slate-500 sm:col-span-2">
                      Lo que marca el tablero el día de la instalación. Desde ahí la plataforma suma la distancia GPS
                      recorrida (y las horas con el motor encendido): eso usan la Flota, los informes y las mantenciones
                      por kilometraje u horas. Después de creado no se edita: se corrige con una lectura declarada en
                      Mantenciones.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </form>

      <footer class="shrink-0 border-t border-[#d8dee8] bg-[#f8fafc] px-4 py-3">
        <div class="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p class="text-[10px] font-semibold text-slate-500">
            Obligatorios: activo y dispositivo.
          </p>

          <div class="flex flex-col-reverse gap-2 sm:flex-row">
            <button
              type="button"
              class="h-10 cursor-pointer rounded-lg border border-[#d8dee8] bg-white px-4 text-[11px] font-black text-[#102372] transition hover:border-[#FF6600] hover:text-[#FF6600]"
              :data-cerrar-cuadro="currentStep === 0 ? '' : undefined" @click="currentStep === 0 ? closeModal() : previousStep()"
            >
              {{ currentStep === 0 ? "Cancelar" : "Volver" }}
            </button>

            <button
              v-if="currentStep < steps.length - 1"
              type="button"
              class="h-10 cursor-pointer rounded-lg border border-[#102372]/25 bg-white px-4 text-[11px] font-black text-[#102372] shadow-sm transition hover:border-[#FF6600] hover:text-[#FF6600]"
              @click="nextStep"
            >
              Continuar
            </button>

            <!-- En todos los pasos (29-12-2026): si falta algo, lo dice y abre el paso. -->
            <button
              type="button"
              class="h-10 cursor-pointer rounded-lg bg-[#FF6600] px-4 text-[11px] font-black text-white shadow-sm transition hover:bg-[#e65c00] disabled:cursor-not-allowed disabled:bg-slate-300"
              :disabled="guardando"
              data-prueba="activo-crear"
              @click="submitForm"
            >
              {{ guardando ? "Creando…" : "Crear activo" }}
            </button>
          </div>
        </div>
      </footer>
    </section>
  </div>
</template>

<script setup>
import IconoYColorDelActivo from "./IconoYColorDelActivo.vue"
import { iconosPersonalizados } from "../../../composables/activos/map/assetMarkers/iconosPintados.js"
import { useFleetCreateForm } from "../../../composables/activos/fleet/useFleetCreateForm.js"
import CampoNumero from "../../ui/CampoNumero.vue"

const props = defineProps({
  modelValue: {
    type: Boolean,
    default: false,
  },
  assetTags: {
    type: Array,
    default: () => [],
  },
  /* Viene del panel de equipos rechazados: el IMEI ya golpeo la puerta. */
  imeiInicial: {
    type: String,
    default: "",
  },
  // La flota y la empresa, para avisar un nombre o una patente repetidos.
  activos: { type: Array, default: () => [] },
  empresa: { type: String, default: "" },
})

const emit = defineEmits(["update:modelValue", "add-activo"])

const {
  steps,
  trackerModelOptions,
  modelosOcultos,
  assetTypeOptions,
  currentStep,
  currentStepConfig,
  progressWidth,
  goToStep,
  nextStep,
  previousStep,
  form,
  selectedTrackerModel,
  selectedAssetType,
  activeAssetTagOptions,
  selectedAssetTagIds,
  selectedAssetTags,
  selectedAssetTagNames,
  canSaveActivo,
  requiredStatus,
  summaryItems,
  isStepCompleted,
  closeModal,
  selectAssetType,
  submitForm,
  guardando,
  errorDeGuardado,
  campoConError,
  avisos,
} = useFleetCreateForm({
  props,
  emit,
})

const isAssetTagSelected = (tagId) => {
  return selectedAssetTagIds.value.includes(String(tagId))
}

const toggleAssetTag = (tagId) => {
  const normalizedTagId = String(tagId)
  const currentTagIds = [...selectedAssetTagIds.value]

  if (currentTagIds.includes(normalizedTagId)) {
    form.value.assetTagIds = currentTagIds.filter((currentTagId) => {
      return currentTagId !== normalizedTagId
    })

    return
  }

  form.value.assetTagIds = [...currentTagIds, normalizedTagId]
}
</script>

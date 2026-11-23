<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-[930] flex items-end justify-center bg-slate-950/55 p-2 sm:items-center sm:p-4"
      @click.self="$emit('close')"
    >
      <section
        class="flex max-h-[calc(100vh-16px)] w-full max-w-[680px] flex-col overflow-hidden rounded-t-xl bg-white shadow-[0_24px_80px_rgba(15,23,42,0.34)] sm:max-h-[calc(100vh-32px)] sm:rounded-xl"
      >
        <header class="shrink-0 border-b border-white/10 bg-[#102372] px-4 py-3">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="text-[10px] font-black uppercase tracking-[0.16em] text-white/55">
                OT-{{ order.number }} · {{ order.assetName }}
              </p>
              <h2 class="mt-0.5 truncate text-[15px] font-black text-white">Costos y facturas</h2>
            </div>

            <button
              type="button"
              class="rounded-lg px-2 py-1 text-[18px] font-black leading-none text-white/65 hover:bg-white/10 hover:text-white"
              @click="$emit('close')"
            >
              x
            </button>
          </div>
        </header>

        <div class="min-h-0 flex-1 overflow-auto bg-[#f6f8fb] p-4">
          <div v-if="desglose.length" class="mb-3 flex flex-wrap gap-2">
            <span
              v-for="tipo in desglose"
              :key="tipo.id"
              class="rounded-lg border border-[#e6ebf2] bg-white px-3 py-1.5 text-[10px] font-black text-slate-600"
            >
              {{ tipo.label }}: {{ formatCurrency(tipo.total) }}
            </span>
          </div>

          <div class="overflow-hidden rounded-lg border border-[#e6ebf2] bg-white">
            <table class="min-w-full border-collapse text-left text-[11px]">
              <thead class="bg-[#f6f8fb] text-[9px] uppercase tracking-[0.06em] text-slate-500">
                <tr>
                  <th class="px-2.5 py-2 font-black">Detalle</th>
                  <th class="px-2.5 py-2 font-black">Tipo</th>
                  <th class="px-2.5 py-2 text-right font-black">Cant.</th>
                  <th class="px-2.5 py-2 text-right font-black">Unitario</th>
                  <th class="px-2.5 py-2 text-right font-black">Total</th>
                  <th class="px-2.5 py-2"></th>
                </tr>
              </thead>

              <tbody>
                <tr v-for="item in items" :key="item.id" class="border-t border-[#eef2f7]">
                  <td class="px-2.5 py-2">
                    <p class="font-black text-[#102372]">{{ item.description }}</p>
                    <p
                      v-if="item.supplier || item.document"
                      class="text-[9px] font-bold text-slate-500"
                    >
                      {{ item.supplier }}
                      <span v-if="item.document">· {{ item.document }}</span>
                    </p>
                  </td>
                  <td class="px-2.5 py-2 font-semibold text-slate-600">
                    {{ etiqueta(item.type) }}
                  </td>
                  <td class="px-2.5 py-2 text-right font-semibold text-slate-600">
                    {{ item.quantity }}
                  </td>
                  <td class="px-2.5 py-2 text-right font-semibold text-slate-600">
                    {{ formatCurrency(item.unitPrice) }}
                  </td>
                  <td class="px-2.5 py-2 text-right font-black text-[#102372]">
                    {{ formatCurrency(item.total) }}
                  </td>
                  <td class="px-2.5 py-2 text-right">
                    <button
                      v-if="canManage"
                      type="button"
                      class="text-[10px] font-black text-red-700 hover:underline"
                      @click="$emit('delete', item.id)"
                    >
                      Quitar
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>

            <p
              v-if="!items.length"
              class="px-3 py-6 text-center text-[11px] font-bold text-slate-500"
            >
              {{ cargando ? "Cargando..." : "Esta orden todavía no tiene costos cargados." }}
            </p>
          </div>

          <div v-if="canManage" class="mt-3 rounded-lg border border-[#e6ebf2] bg-white p-3">
            <p class="mb-2 text-[10px] font-black uppercase tracking-[0.08em] text-slate-500">
              Agregar costo
            </p>

            <div class="grid gap-2 sm:grid-cols-2">
              <input
                v-model="nuevo.descripcion"
                type="text"
                :class="campoClass"
                placeholder="Detalle"
              />

              <select v-model="nuevo.tipo" :class="campoClass">
                <option v-for="tipo in costTypes" :key="tipo.id" :value="tipo.id">
                  {{ tipo.label }}
                </option>
              </select>

              <CampoNumero
                v-model.number="nuevo.cantidad"
                :decimales="2"
                min="0.01"
                :class="campoClass"
                placeholder="Cantidad"
              />
              <CampoNumero
                v-model.number="nuevo.precioUnitario"
                :decimales="0"
                min="0"
                :class="campoClass"
                placeholder="Precio unitario"
              />
              <input
                v-model="nuevo.proveedor"
                type="text"
                :class="campoClass"
                placeholder="Proveedor"
              />
              <input
                v-model="nuevo.documento"
                type="text"
                :class="campoClass"
                placeholder="N° de factura"
              />
            </div>

            <div class="mt-2 flex items-center justify-between gap-2">
              <p class="text-[11px] font-black text-[#102372]">
                {{ formatCurrency((nuevo.cantidad || 0) * (nuevo.precioUnitario || 0)) }}
              </p>

              <button
                type="button"
                class="h-8 rounded-lg bg-[#ff6600] px-4 text-[11px] font-black text-white hover:bg-[#e65c00] disabled:opacity-50"
                :disabled="!nuevo.descripcion.trim()"
                @click="agregar"
              >
                Agregar
              </button>
            </div>
          </div>
        </div>

        <footer
          class="flex shrink-0 items-center justify-between gap-2 border-t border-[#d8dee8] bg-white px-4 py-3"
        >
          <p class="text-[13px] font-black text-[#102372]">Total: {{ formatCurrency(total) }}</p>

          <button
            type="button"
            class="h-9 rounded-lg border border-[#cfd8e6] bg-white px-4 text-[11px] font-black text-[#102372] hover:border-[#ff6600]"
            @click="$emit('close')"
          >
            Cerrar
          </button>
        </footer>
      </section>
    </div>
  </Teleport>
</template>

<script setup>
import CampoNumero from "../ui/CampoNumero.vue"
import { computed, reactive, ref, watch } from "vue"

import {
  COST_TYPES,
  buildCostBreakdown,
  formatCurrency,
} from "../../utils/maintenance/formatoMantencionesActual.js"

const props = defineProps({
  order: {
    type: Object,
    required: true,
  },
  canManage: {
    type: Boolean,
    default: false,
  },
  loadItems: {
    type: Function,
    required: true,
  },
})

const emit = defineEmits(["close", "add", "delete"])

const campoClass =
  "h-8 w-full rounded-lg border border-[#d8dee8] bg-white px-2.5 text-[11px] font-bold text-[#102372] outline-none focus:border-[#ff6600]"

const costTypes = COST_TYPES
const items = ref([])
const cargando = ref(false)

const nuevo = reactive({
  descripcion: "",
  tipo: "repuesto",
  cantidad: 1,
  precioUnitario: 0,
  proveedor: "",
  documento: "",
})

const etiqueta = (tipo) => COST_TYPES.find((actual) => actual.id === tipo)?.label || tipo

const total = computed(() => {
  return items.value.reduce((suma, item) => suma + Number(item.total || 0), 0)
})

const desglose = computed(() => buildCostBreakdown(items.value))

/*
 * Los items se recargan cuando cambia el total de la orden, que es la
 * senal de que el padre ya trajo la lista nueva del servidor. Asi el
 * detalle no queda mostrando lo de antes despues de agregar o quitar.
 */
const cargar = async () => {
  cargando.value = true

  try {
    items.value = (await props.loadItems(props.order.id)) || []
  } catch (e) {
    console.error("[mantenciones] no se pudieron cargar los costos:", e)
    items.value = []
  } finally {
    cargando.value = false
  }
}

watch(() => [props.order.id, props.order.total, props.order.itemCount], cargar, {
  immediate: true,
})

const agregar = () => {
  emit("add", {
    tipo: nuevo.tipo,
    descripcion: nuevo.descripcion.trim(),
    cantidad: Number(nuevo.cantidad) || 1,
    precioUnitario: Number(nuevo.precioUnitario) || 0,
    proveedor: nuevo.proveedor.trim(),
    documento: nuevo.documento.trim(),
  })

  nuevo.descripcion = ""
  nuevo.cantidad = 1
  nuevo.precioUnitario = 0
  nuevo.proveedor = ""
  nuevo.documento = ""
}
</script>

<template>
  <div
    v-if="equipos.length"
    class="shrink-0 border-b border-[#FF6600]/30 bg-[#fff7ed] px-3 py-2.5"
  >
    <div class="flex items-center justify-between gap-3">
      <p class="flex items-center gap-2 text-[11px] font-black text-[#102372]">
        <svg viewBox="0 0 24 24" class="h-4 w-4 shrink-0 text-[#FF6600]" fill="none">
          <path
            d="M12 9v4m0 3h.01M10.3 4.3 2.6 17.7A1.8 1.8 0 0 0 4.2 20.4h15.6a1.8 1.8 0 0 0 1.6-2.7L13.7 4.3a1.9 1.9 0 0 0-3.4 0Z"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        {{ titulo }}
      </p>
      <button
        type="button"
        class="shrink-0 text-[10px] font-bold text-[#64748b] underline hover:text-[#102372]"
        @click="verIgnorados = !verIgnorados"
      >
        {{ verIgnorados ? "Ocultar ignorados" : "Ver ignorados" }}
      </button>
    </div>

    <div class="mt-2 overflow-x-auto">
      <table class="w-full min-w-[700px] text-left text-[10px]">
        <thead>
          <tr class="text-[#64748b]">
            <th class="pb-1 pr-3 font-bold">IMEI</th>
            <th class="pb-1 pr-3 text-right font-bold">Intentos</th>
            <th class="pb-1 pr-3 font-bold">Desde</th>
            <th class="pb-1 pr-3 font-bold">Último</th>
            <th class="pb-1 pr-3 font-bold">IP</th>
            <th class="pb-1 font-bold">Modelo probable</th>
            <th class="pb-1" />
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="equipo in equipos"
            :key="equipo.imei"
            class="border-t border-[#FF6600]/15 align-middle"
            :class="equipo.ignorado_en ? 'opacity-50' : ''"
          >
            <td class="py-1.5 pr-3 font-mono font-bold text-[#102372]">{{ equipo.imei }}</td>
            <td class="py-1.5 pr-3 text-right tabular-nums">
              {{ formatearNumero(equipo.intentos) }}
            </td>
            <td class="py-1.5 pr-3">{{ formatearFechaHoraCorta(equipo.primera_vez) }}</td>
            <td class="py-1.5 pr-3">{{ formatearFechaHoraCorta(equipo.ultima_vez) }}</td>
            <td class="py-1.5 pr-3 font-mono">{{ equipo.ultima_ip || "—" }}</td>
            <td class="py-1.5">
              <!--
                El TAC comparado contra la flota propia es lo que convierte
                "un IMEI desconocido" en "uno de los mios que falta cargar".
              -->
              <span v-if="equipo.modelo_probable" class="text-[#102372]">
                {{ equipo.modelo_probable }}
                <span class="text-[#64748b]">
                  · igual que {{ equipo.mismo_modelo }}
                  {{ equipo.mismo_modelo === 1 ? "equipo suyo" : "equipos suyos" }}
                </span>
              </span>
              <span v-else class="text-[#64748b]">sin coincidencia en su flota</span>
            </td>
            <td class="py-1.5 text-right">
              <button
                v-if="!equipo.ignorado_en"
                type="button"
                class="rounded-md bg-[#102372] px-2 py-1 text-[10px] font-bold text-white hover:bg-[#FF6600]"
                @click="emit('dar-de-alta', equipo.imei)"
              >
                Dar de alta
              </button>
              <button
                type="button"
                class="ml-1.5 text-[10px] font-bold text-[#64748b] underline hover:text-[#102372]"
                :disabled="trabajando === equipo.imei"
                @click="alternarIgnorado(equipo)"
              >
                {{ equipo.ignorado_en ? "Recuperar" : "Ignorar" }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <p class="mt-1.5 text-[9px] italic text-[#64748b]">
      Primero se da de alta el equipo en la plataforma y después se lo reconfigura. Al revés
      queda rechazado en cada conexión y su dato no entra a ninguna parte. Un equipo ignorado
      vuelve a aparecer a los 30 días si sigue intentando.
    </p>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue"

import { formatearFechaHoraCorta } from "../../../utils/formatoHora.js"
import {
  ignorarEquipoRechazado,
  traerEquiposRechazados,
} from "../../../services/activos/equiposRechazadosService.js"

const props = defineProps({
  /*
   * Solo el administrador interno. Un IMEI rechazado todavia no tiene
   * empresa --no esta en `devices`-- asi que no hay a quien acotarlo, y
   * mostrarselo a un administrador de empresa seria mostrarle equipos que
   * pueden ser de otro cliente.
   */
  visible: { type: Boolean, default: false },
})

const emit = defineEmits(["dar-de-alta"])

const equipos = ref([])
const verIgnorados = ref(false)
const trabajando = ref("")
let temporizador = null

const titulo = computed(() => {
  const pendientes = equipos.value.filter((e) => !e.ignorado_en).length

  if (!pendientes) return "Equipos rechazados (solo ignorados)"

  return pendientes === 1
    ? "1 equipo intenta conectarse y no está dado de alta"
    : `${pendientes} equipos intentan conectarse y no están dados de alta`
})

const formatearNumero = (valor) => Number(valor || 0).toLocaleString("es-CL")

const cargar = async () => {
  if (!props.visible) {
    equipos.value = []
    return
  }

  try {
    equipos.value = await traerEquiposRechazados({ todos: verIgnorados.value })
  } catch {
    // Un panel de administracion que no se pudo cargar no puede tapar la
    // pantalla de flota: se queda vacio y se reintenta en la vuelta
    // siguiente.
    equipos.value = []
  }
}

const alternarIgnorado = async (equipo) => {
  trabajando.value = equipo.imei
  try {
    await ignorarEquipoRechazado(equipo.imei, { deshacer: Boolean(equipo.ignorado_en) })
    await cargar()
  } finally {
    trabajando.value = ""
  }
}

watch([() => props.visible, verIgnorados], cargar, { immediate: true })

onMounted(() => {
  // Cada cinco minutos: un equipo recien instalado aparece en la primera
  // vuelta, y un panel de administracion no necesita latir mas rapido.
  temporizador = setInterval(cargar, 300000)
})

onUnmounted(() => {
  if (temporizador) clearInterval(temporizador)
})
</script>

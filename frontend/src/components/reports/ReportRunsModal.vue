<template>
  <div
    v-if="modelValue"
    class="fixed inset-0 z-[2100] flex items-center justify-center bg-slate-900/40 p-4"
    v-cuadro="cerrar"
  >
    <section
      class="flex max-h-[85vh] w-full max-w-[1080px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
    >
      <header class="flex shrink-0 items-center justify-between border-b border-[#edf1f5] px-5 py-4">
        <div>
          <h2 class="text-[15px] font-black text-[#102372]">Informes generados</h2>
          <p class="mt-0.5 text-[11px] font-semibold text-slate-500">
            Los que dejaron listos las programaciones. Se guardan un año.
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
        <p v-if="cargando" class="py-8 text-center text-[12px] font-bold text-slate-400">
          Cargando…
        </p>

        <p
          v-else-if="!corridas.length"
          class="py-8 text-center text-[12px] font-semibold text-slate-500"
        >
          Todavía no hay informes generados. Aparecen acá cuando una programación se ejecuta.
        </p>

        <table v-else class="w-full text-left text-[11px]">
          <thead>
            <tr class="text-[10px] font-black uppercase tracking-wide text-slate-400">
              <th class="pb-2">Informe</th>
              <th class="pb-2">Período</th>
              <th class="pb-2">Generado</th>
              <th class="pb-2">Parámetros</th>
              <th class="pb-2">Estado</th>
              <th class="pb-2 text-right">Descargar</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="c in corridas"
              :key="c.id"
              :data-prueba="`corrida-${c.id}`"
              class="border-t border-[#eef2f7] align-top"
              :class="String(c.id) === resaltar ? 'bg-[#fff7ed]' : ''"
            >
              <td class="py-2.5 pr-3 font-bold text-[#102372]">{{ c.name }}</td>
              <td class="py-2.5 pr-3 text-slate-600">
                {{ formatearFecha(c.desde) }} – {{ formatearFecha(c.hasta) }}
              </td>
              <td class="py-2.5 pr-3 text-slate-600">
                {{ formatearFechaHoraCorta(c.completedAt || c.createdAt) }}
              </td>
              <td class="py-2.5 pr-3 text-slate-600">
                <!--
                  Con que se calculo ESTA corrida, no lo que diga la
                  programacion hoy: editarla no cambia lo ya generado.
                -->
                <span v-if="describirParametros(c.parametros)">
                  {{ describirParametros(c.parametros) }}
                </span>
                <span v-else class="text-slate-400">—</span>
              </td>
              <td class="py-2.5 pr-3">
                <span
                  v-if="c.status === 'error'"
                  class="font-bold text-[#b32e2e]"
                  :title="c.error || ''"
                >
                  Error
                </span>
                <span v-else class="font-bold text-[#0b7a32]">Listo</span>
                <p v-if="c.notice" class="mt-0.5 text-[9px] italic text-slate-400">
                  {{ c.notice }}
                </p>
              </td>
              <td class="py-2.5 text-right">
                <!--
                  PDF y Excel por separado: son dos entregables distintos
                  --uno para leer, otro para seguir trabajando-- y no
                  siempre se quiere el mismo.
                -->
                <template v-if="c.archivoPdf || c.archivoXlsx">
                  <button
                    v-if="c.archivoPdf"
                    type="button"
                    class="rounded-md bg-[#102372] px-2.5 py-1 text-[10px] font-black text-white hover:bg-[#ff6600] disabled:opacity-50"
                    :disabled="Boolean(bajando)"
                    :data-prueba="`bajar-pdf-${c.id}`"
                    @click="bajar(c, 'pdf')"
                  >
                    {{ bajando === `${c.id}-pdf` ? "Generando…" : "PDF" }}
                  </button>
                  <button
                    v-if="c.archivoXlsx"
                    type="button"
                    class="ml-1.5 rounded-md border border-[#102372] px-2.5 py-1 text-[10px] font-black text-[#102372] hover:border-[#ff6600] hover:text-[#ff6600] disabled:opacity-50"
                    :disabled="Boolean(bajando)"
                    :data-prueba="`bajar-xlsx-${c.id}`"
                    @click="bajar(c, 'xlsx')"
                  >
                    {{ bajando === `${c.id}-xlsx` ? "Generando…" : "Excel" }}
                  </button>
                </template>
                <!--
                  Las plantillas viejas devolvian solo filas. Decirlo es
                  mejor que un boton que falla al apretarlo.
                -->
                <span v-else class="text-[10px] text-slate-400">sin archivo</span>
              </td>
            </tr>
          </tbody>
        </table>

        <p v-if="error" class="mt-3 text-[11px] font-bold text-[#b32e2e]">{{ error }}</p>
      </div>
    </section>
  </div>
</template>

<script setup>
import { ref, watch } from "vue"

import { formatearFecha, formatearFechaHoraCorta } from "../../utils/formatoHora.js"
import {
  descargarCorrida,
  describirParametros,
} from "../../services/reports/descargaInformes.js"
import { createApiReportsAdapter } from "../../services/reports/apiReportsAdapter.js"

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  companyId: { type: String, default: "" },
  /** El id de una corrida a resaltar: la que trajo el enlace de un correo. */
  resaltar: { type: String, default: "" },
})

const emit = defineEmits(["update:modelValue"])

const { corridas, recargarReportes } = createApiReportsAdapter()
const cargando = ref(false)
const bajando = ref("")
const error = ref("")

const cerrar = () => emit("update:modelValue", false)

/* Mientras se prepara el enlace los botones quedan en «Generando…» y
 * deshabilitados, al menos 1,5 s: dos clics seguidos bajaban dos archivos
 * (15-12-2026). El nombre lo pone la API: «<Informe>_<Empresa>_<desde>_
 * <hasta>_generado-<cuando>». */
const bajar = async (c, formato) => {
  if (bajando.value) return
  bajando.value = `${c.id}-${formato}`
  error.value = ""
  const empezo = Date.now()
  try {
    await descargarCorrida(c.id, formato)
  } catch (e) {
    error.value = `No se pudo descargar «${c.name}» (${formato === "pdf" ? "PDF" : "Excel"}): ${e?.message || e}`
  } finally {
    await new Promise((listo) => setTimeout(listo, Math.max(0, 1500 - (Date.now() - empezo))))
    bajando.value = ""
  }
}

watch(
  () => props.modelValue,
  async (abierto) => {
    if (!abierto) return
    cargando.value = true
    error.value = ""
    try {
      // `recargarReportes` trae los cuatro recursos de todas las
      // empresas del usuario, que es como ya se cargan plantillas y
      // reglas. Un endpoint propio para esta pantalla seria una segunda
      // forma de pedir lo mismo.
      await recargarReportes()
    } catch (e) {
      error.value = `No se pudieron cargar los informes: ${e?.message || e}`
    } finally {
      cargando.value = false
    }
  },
  { immediate: true },
)
</script>

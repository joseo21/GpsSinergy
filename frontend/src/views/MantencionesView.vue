<!--
  MANTENCIONES ES LA PANTALLA DE SEBASTIAN DESDE EL 24-11-2026 (etapa 6). Fue
  vista previa desde el 20-11-2026 (`/mantenciones-previa`, que ahora redirige)
  mientras se construia su backend por etapas.

  Su `MaintenanceView` (copiado tal cual de su commit 501a6db) lee su estado
  UNA vez, al montar (`useMaintenanceModule` -> `createMaintenanceStateStorage`).
  Por eso esta envoltura trae primero los datos de la API de la empresa de la
  direccion y recien despues la monta; al cambiar de empresa la vuelve a
  montar con los datos de esa empresa. Lo que la API no tiene no se inventa.
-->
<template>
  <div class="h-full min-h-0" data-prueba="mantenciones">
    <div
      v-if="estado === 'cargando'"
      class="flex h-full items-center justify-center text-[12px] font-bold text-slate-500"
    >
      Cargando mantenciones…
    </div>
    <div
      v-else-if="estado === 'error'"
      class="m-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-[12px] font-bold text-rose-700"
      data-prueba="mantenciones-error"
    >
      {{ error }}
    </div>
    <MaintenanceView v-else :key="clave" />
  </div>
</template>

<script setup>
import { ref, watch } from "vue"
import { useRoute } from "vue-router"

import MaintenanceView from "./MaintenanceView.vue"
import { cargarEstadoDeMantenciones } from "../services/maintenance/estadoDeMantencionesApi.js"
import { asegurarActivosDe } from "../services/access/apiAccessAdapter.js"

const route = useRoute()
const estado = ref("cargando")
const error = ref("")
const clave = ref("")

const cargar = async (empresa) => {
  if (!empresa) return
  estado.value = "cargando"
  error.value = ""
  try {
    await Promise.all([cargarEstadoDeMantenciones(empresa), asegurarActivosDe(empresa)])
    clave.value = `${empresa}-${Date.now()}`
    estado.value = "listo"
  } catch (e) {
    error.value = e?.message || "No se pudieron leer las mantenciones."
    estado.value = "error"
  }
}

watch(() => String(route.params.empresaId || ""), cargar, { immediate: true })
</script>

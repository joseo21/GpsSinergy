<template>
  <router-view v-if="isPublicRoute" />

  <div v-else class="fixed inset-0 flex flex-col overflow-hidden bg-gray-50 font-sans">
    <AppHeader @toggle-sidebar="toggleSidebar" />
    <ImpersonationBanner />

    <div class="relative flex min-h-0 flex-1 overflow-hidden">
      <AppSidebar :is-open="showSidebar" @update:is-open="showSidebar = $event" />

      <main
        class="min-h-0 flex-1 overflow-hidden bg-[#f3f3f3]"
        :class="{ 'module-readable': !isAssetsRoute }"
      >
        <router-view :app-sidebar-open="showSidebar" />
      </main>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"

import AppHeader from "./components/Layout/AppHeader.vue"
import AppSidebar from "./components/Layout/AppSidebar.vue"
import ImpersonationBanner from "./components/auth/ImpersonationBanner.vue"
import { useAuthSession } from "./composables/auth/useAuthSession.js"
import { recargarEtiquetas } from "./services/activos/apiAssetTagsAdapter.js"
import { recargarGeocercas } from "./services/activos/apiGeofencesAdapter.js"
import { recargarReportes } from "./services/reports/apiReportsAdapter.js"
import { catalogosSonDe, marcarCatalogosDe } from "./services/reports/empresasACargar.js"
import { preloadPrivateRouteViews } from "./router"

const route = useRoute()
const router = useRouter()
const { isAuthenticated, cuentaSuspendida } = useAuthSession()
const showSidebar = ref(false)
let cancelRouteViewPreload = null

const isPublicRoute = computed(() => route.meta.public === true)
// La regla global del diseño de Sebastián (su `App.vue`): fuera de
// Activos, la letra de 9, 10 y 11 px sube dos puntos. En Activos no,
// porque ahí el panel de 380 px y el mapa necesitan la letra chica.
const isAssetsRoute = computed(() => route.name === "Activos" || route.name === "AppActivos")

const toggleSidebar = () => {
  showSidebar.value = !showSidebar.value
}

watch(
  [isAuthenticated, isPublicRoute, () => route.meta.preloadKey],
  ([authenticated, publicRoute, currentPreloadKey]) => {
    if (cancelRouteViewPreload) {
      cancelRouteViewPreload()
      cancelRouteViewPreload = null
    }

    if (!authenticated || publicRoute) return

    cancelRouteViewPreload = preloadPrivateRouteViews({
      batchDelayMs: 320,
      exclude: [currentPreloadKey],
      startDelayMs: 1800,
    })
  },
  {
    flush: "post",
    immediate: true,
  },
)

// LA EMPRESA SE SUSPENDIO CON LA SESION ABIERTA (0068): el proximo pedido
// a la API se corta y la puerta de sesion anota la suspension. En vez de
// dejar a la persona en una pantalla que ya no carga nada, se la lleva al
// ingreso, que muestra el aviso.
// LOS CATALOGOS SON DE LA EMPRESA DE LA DIRECCION (23-11-2026): al cambiar
// de empresa --o al llegar a una despues del ingreso-- se piden los suyos.
// No al recargar la pagina en la misma empresa: eso ya lo hace la sesion.
watch(
  () => route.params.empresaId,
  (empresa, anterior) => {
    if (!isAuthenticated.value || !empresa || empresa === anterior || catalogosSonDe(empresa)) return
    marcarCatalogosDe(empresa)
    Promise.all([recargarEtiquetas(), recargarGeocercas(), recargarReportes()]).catch(() => {})
  },
)

watch(cuentaSuspendida, (suspension) => {
  if (suspension && !isPublicRoute.value) router.replace({ name: "Login" })
})

onBeforeUnmount(() => {
  if (cancelRouteViewPreload) {
    cancelRouteViewPreload()
  }
})
</script>

<style>
/* Copiado de `App.vue` del diseño de Sebastián, tal cual. */
.module-readable .text-\[9px\] {
  font-size: 11px !important;
}

.module-readable .text-\[10px\] {
  font-size: 12px !important;
}

.module-readable .text-\[11px\] {
  font-size: 13px !important;
}
</style>

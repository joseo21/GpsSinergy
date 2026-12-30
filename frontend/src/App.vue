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
  <!-- Los avisos flotantes: empresa sin acceso, vista guardada (28-12-2026). -->
  <AvisoFlotante />
  <!-- El calendario de todos los campos de fecha (17-12-2026). -->
  <CalendarioFlotante />
  <!-- «¿Descartar los cambios?» de todos los cuadros (tanda 5). -->
  <PreguntaDeDescarte />
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"

import AppHeader from "./components/Layout/AppHeader.vue"
import CalendarioFlotante from "./components/ui/CalendarioFlotante.vue"
import AvisoFlotante from "./components/ui/AvisoFlotante.vue"
import { avisar } from "./composables/ui/avisoFlotante.js"
import PreguntaDeDescarte from "./components/ui/PreguntaDeDescarte.vue"
import AppSidebar from "./components/Layout/AppSidebar.vue"
import ImpersonationBanner from "./components/auth/ImpersonationBanner.vue"
import { borrarDatosDeSesion, salida } from "./services/auth/cierreDeSesion.js"
import { accesosPerdidos } from "./services/auth/apiAuthAdapter.js"
import { textoDeAccesoPerdido } from "./utils/auth/accesosPerdidos.js"
import { avisoAlEntrar, useAuthSession } from "./composables/auth/useAuthSession.js"
import { recargarEtiquetas } from "./services/activos/apiAssetTagsAdapter.js"
import { recargarGeocercas } from "./services/activos/apiGeofencesAdapter.js"
import { recargarReportes } from "./services/reports/apiReportsAdapter.js"
import { catalogosSonDe, marcarCatalogosDe } from "./services/reports/empresasACargar.js"
import { preloadPrivateRouteViews } from "./router"
import { asegurarPreferencias, leerPreferencia } from "./services/preferences/apiPreferencesAdapter.js"
import { aplicarFuente } from "./services/fuentes/aplicarFuente.js"
import { retomarEncargos } from "./services/reports/informesEnSegundoPlano.js"
import { CLAVE_FUENTE } from "./utils/fuentes.js"

const route = useRoute()
const router = useRouter()

// EL AVISO DE UNA EMPRESA SIN PERMISO (01-12-2026): el router manda a la
// empresa por defecto con `?sinAccesoA=<la pedida>`; se muestra una vez y se
// saca de la direccion, para que F5 no lo repita.
// Flotante desde el 28-12-2026 (pendiente 0a38281d): antes era una franja fija
// arriba de la pantalla. Queda hasta que lo cierren o pasen 15 s.
const avisarEmpresa = (texto) => avisar(texto, { tipo: "aviso", ms: 15000, prueba: "aviso-sin-acceso-empresa" })
// La empresa que se acaba de perder (ver «YA NO TIENES ACCESO A X» abajo).
let perdidaReciente = null
watch(
  () => route.query.sinAccesoA,
  (pedida) => {
    if (!pedida) return
    avisarEmpresa(
      perdidaReciente?.id === String(pedida)
        ? textoDeAccesoPerdido([perdidaReciente], true)
        : `No tienes acceso a la empresa «${pedida}». Te llevamos a tu empresa por defecto.`,
    )
    perdidaReciente = null
    const { sinAccesoA: _quitar, ...resto } = route.query
    router.replace({ path: route.path, query: resto }).catch(() => {})
  },
  { immediate: true },
)
const { isAuthenticated, cuentaSuspendida } = useAuthSession()
// «YA NO TIENES ACCESO A X» (multiempresa, 23-12-2026): se lo quitaron con la
// sesion abierta. Si es la empresa que esta mirando, la misma direccion se
// vuelve a navegar: el router ya no la deja pasar y la lleva a la de por
// defecto con `sinAccesoA`, y el aviso de arriba dice «Ya no tienes» en vez de
// «No tienes». Si es otra, solo se avisa.
watch(accesosPerdidos, (perdidas) => {
  if (!perdidas?.length) return
  accesosPerdidos.value = []
  const actual = perdidas.find((e) => e.id === String(route.params.empresaId || ""))
  if (!actual) {
    avisarEmpresa(textoDeAccesoPerdido(perdidas, false))
    return
  }
  perdidaReciente = actual
  router.replace({ path: route.path, query: { ...route.query, revisarAcceso: "1" } }).catch(() => {})
})
// «Tu última empresa está suspendida» (17-12-2026): lo deja el ingreso.
watch(avisoAlEntrar, (texto) => {
  if (!texto) return
  avisarEmpresa(texto)
  avisoAlEntrar.value = ""
}, { immediate: true })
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

/*
 * LA SESIÓN VENCIDA LLEVA AL INGRESO (17-12-2026, pendiente «corregir el
 * cierre de sesión»). Cuando el refresco falla, el adaptador deja la sesión
 * en nada y la pantalla se quedaba como «Invitado» con «Sin funciones
 * habilitadas», sin menú para salir. Ahora se borran los datos de la sesión
 * y se CARGA el ingreso (la memoria de la página se va), que vuelve a esta
 * misma pantalla al entrar. La cuenta suspendida tiene su propio aviso y va
 * por el `watch` de abajo, sin recargar.
 */
watch(isAuthenticated, (ahora, antes) => {
  if (!antes || ahora || isPublicRoute.value || cuentaSuspendida.value || salida.enCurso) return
  borrarDatosDeSesion()
  window.location.replace(`/login?redirect=${encodeURIComponent(route.fullPath)}`)
}, { flush: "post" })

// LA FUENTE DE LA PERSONA (30-12-2026, funcion b4b7252a): al entrar se lee
// su preferencia del servidor y se aplica en toda la plataforma.
watch(isAuthenticated, async (si) => {
  if (!si) return
  await asegurarPreferencias()
  aplicarFuente(leerPreferencia(CLAVE_FUENTE))
  // Informes encargados en segundo plano antes de recargar: se sigue mirando.
  retomarEncargos()
}, { immediate: true })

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

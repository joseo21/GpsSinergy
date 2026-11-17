<!--
  CONFIGURACION: las cuatro pantallas que no son operacion.

  Hasta el 20-10-2026 vivian como solapas del panel de Flota, y eso
  tenia dos costos medidos:

  1. **Ocho solapas no entran en el panel.** Arranca en 380 px y una
     solapa pide 72 px minimos, asi que la tira se desplazaba; y por
     debajo de 448 px se esconden los rotulos, con lo cual quedaban ocho
     iconos y CUATRO eran el mismo (Etiquetas, Limites, Avanzado y
     Variables caian todas en el `v-else` del dibujo).
  2. **Variables necesita 896 px** para poner el editor y el panel de
     señales lado a lado, con un mapa al lado que no sirve para nada
     mientras se escribe un script. Habia que arrastrar la barra cada
     vez.

  La pantalla toma el lenguaje de la biblioteca de informes
  (`ReportsView.vue`): fondo `#f5f8fc`, encabezado con volanta naranja,
  titulo de 22 px y bajada, y controles de 40 px con foco naranja.

  LO QUE ESTA VISTA NO HACE ES REPETIR EL TITULO. Cada panel trae su
  propia cabecera --con su icono, su chip y su barra de acciones, que ya
  funciona-- asi que un `<h1>` de 22 px arriba diria lo mismo dos veces.
  La volanta dice donde estas y la barra de secciones dice cual es la
  abierta; el titulo lo pone el panel. Mover esas acciones al encabezado
  de la pagina seria volver a cablear cuatro controles que hoy andan,
  para ganar un titulo mas grande.

  Y el candado no esta aca: esta en la API. Esta vista decide lo que se
  OFRECE, y el guard de la ruta niega la entrada; las dos cosas se
  pueden saltear con una URL y la API igual contesta 403.
-->
<template>
  <section class="h-full min-h-0 overflow-hidden bg-[#f5f8fc]">
    <main class="flex h-full min-h-0 flex-col overflow-hidden px-4 py-3 sm:px-5 lg:px-6">
      <!-- ── ENCABEZADO ────────────────────────────────────────────── -->
      <header
        class="grid shrink-0 gap-3 border-b border-[#d8dee8] pb-3 xl:grid-cols-[minmax(0,1fr)_minmax(260px,360px)] xl:items-end"
      >
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-2">
            <p class="text-[11px] font-black uppercase tracking-[0.18em] text-[#ff6600]">
              Configuración
            </p>

            <span class="h-1.5 w-1.5 rounded-full bg-[#102372]"></span>

            <p class="text-[11px] font-black uppercase tracking-[0.14em] text-slate-500">
              {{ seccionActual?.soloPlataforma ? "Plataforma" : "Empresa" }}
            </p>
          </div>

          <!--
            LA BARRA DE SECCIONES. Con cuatro pantallas de
            configuracion, moverse entre ellas no puede exigir volver a
            abrir el menu. Van con `to`, asi que son ENLACES de verdad:
            se pueden abrir en otra pestaña y se pueden copiar.

            El dibujo es el mismo de Flota y Mantenciones porque es el
            mismo componente (`ui/SegmentedTabs.vue`); hasta el
            20-10-2026 eran tres copias y las tres se veian distinto.
          -->
          <SegmentedTabs
            v-if="secciones.length > 1"
            class="mt-2.5"
            :items="solapas"
            :active="seccionAbierta"
          />
        </div>

        <!--
          EL BUSCADOR DE ETIQUETAS. Vivia en la cabecera del panel de
          flota, que no vino con la mudanza, asi que pasa a estar donde
          se usa. Solo aparece en Etiquetas: un buscador que no filtra
          nada es lo que tenian Limites, Avanzado y Variables, con el
          placeholder de Activos, y es parte de lo que esto arregla.
        -->
        <label v-if="seccionAbierta === 'etiquetas'" class="relative min-w-0">
          <span class="sr-only">Buscar etiqueta</span>

          <svg
            viewBox="0 0 24 24"
            class="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>

          <input
            v-model="busqueda"
            type="search"
            data-prueba="buscar-etiqueta"
            placeholder="Buscar etiqueta..."
            class="h-10 w-full rounded-lg border border-[#cfd8e6] bg-white pl-11 pr-4 text-[13px] font-bold text-[#102372] shadow-sm outline-none placeholder:text-slate-400 focus:border-[#ff6600] focus:ring-2 focus:ring-[#ff6600]/10"
          />
        </label>
      </header>

      <!-- ── LA PANTALLA ──────────────────────────────────────────── -->
      <!--
        `@container/panel` NO ES DECORACION. `FleetVariablesPanel` usa
        dieciseis clases `@…/panel:` para reacomodarse, y hasta hoy el
        contenedor lo declaraba `FleetListPanel`. Sin esta clase ninguna
        de las dieciseis se aplica nunca y el editor queda para siempre
        en su acomodo mas angosto, en una pantalla de 1.280 px.
      -->
      <div
        class="@container/panel mt-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-[#d8dee8] bg-white shadow-[0_1px_2px_rgba(16,35,114,0.05)]"
      >
        <FleetSpeedLimitsPanel v-if="seccionAbierta === 'limites'" />

        <FleetAssetTagsPanel
          v-else-if="seccionAbierta === 'etiquetas'"
          :activos="activosDeLaEmpresa"
          :all-activos="activosDeLaEmpresa"
          :asset-tags="etiquetasDeLaEmpresa"
          :can-manage-asset-tags="canManageAssetTags"
          :search="busqueda"
          @create-asset-tag="handleAssetTagCreate"
          @update-asset-tag="handleAssetTagUpdate"
          @delete-asset-tag="handleAssetTagDelete"
        />

        <ReglasEventoPanel
          v-else-if="seccionAbierta === 'alertas'"
          :equipos="activosDeLaEmpresa"
        />

        <FleetVariablesPanel v-else-if="seccionAbierta === 'variables'" />

        <FleetAdvancedSettingsPanel v-else-if="seccionAbierta === 'avanzado'" />

        <div v-else class="flex min-h-0 flex-1 items-center justify-center p-6 text-center">
          <p class="text-[11px] font-black text-[#102372]">Sin funciones habilitadas</p>
        </div>
      </div>
    </main>
  </section>
</template>

<script setup>
import { computed, ref } from "vue"
import { useRoute } from "vue-router"

import { useAccessControl } from "../composables/auth/useAccessControl.js"
import { useAuthSession } from "../composables/auth/useAuthSession.js"
import { useActivosPermissions } from "../composables/activos/view/useActivosPermissions.js"
import { useAssetTagsAdmin } from "../composables/activos/etiquetas/useAssetTagsAdmin.js"
import {
  seccionDeConfiguracion,
  seccionesPermitidas,
} from "../composables/configuracion/useConfiguracionSections.js"
import SegmentedTabs from "../components/ui/SegmentedTabs.vue"
import FleetAdvancedSettingsPanel from "../components/activos/fleet/FleetAdvancedSettingsPanel.vue"
import FleetAssetTagsPanel from "../components/activos/fleet/FleetAssetTagsPanel.vue"
import FleetSpeedLimitsPanel from "../components/activos/fleet/FleetSpeedLimitsPanel.vue"
import FleetVariablesPanel from "../components/activos/fleet/FleetVariablesPanel.vue"
import ReglasEventoPanel from "../components/configuracion/ReglasEventoPanel.vue"

const route = useRoute()
const { isPlatformAdmin } = useAuthSession()
const { canAccessFunction } = useAccessControl()

const activeCompanyId = computed(() => String(route.params.empresaId || ""))

/*
 * La seccion sale de `meta` y no de un parametro de la ruta: asi cada
 * pantalla tiene su propia direccion escrita en el router, en vez de un
 * comodin que acepte cualquier palabra y despues haya que validar.
 */
const seccionAbierta = computed(() => String(route.meta?.seccionConfiguracion || ""))
const seccionActual = computed(() => seccionDeConfiguracion(seccionAbierta.value))

const { canManageAssets, canManageAssetTags, canViewAssetTags } = useActivosPermissions({
  activeCompanyId,
  canAccessFunction,
  isPlatformAdmin,
})

const secciones = computed(() => {
  return seccionesPermitidas({
    empresaId: activeCompanyId.value,
    permisos: {
      canManageAssets: canManageAssets.value,
      canViewAssetTags: canViewAssetTags.value,
      isPlatformAdmin: isPlatformAdmin.value,
    },
  })
})

/*
 * La barra recibe `to`, asi que cada seccion es un enlace y no hace
 * falta escuchar ningun evento: navega el router.
 */
const solapas = computed(() => {
  return secciones.value.map((seccion) => ({
    key: seccion.clave,
    label: seccion.rotulo,
    to: seccion.to,
    chip: seccion.soloPlataforma ? "PLAT" : "",
    prueba: `configuracion-${seccion.clave}`,
  }))
})

/*
 * ETIQUETAS: lo unico que necesita datos de afuera. Los otros tres
 * paneles no reciben ninguna prop y piden lo suyo solos, que es lo que
 * hizo barata la mudanza.
 */
const {
  activosDeLaEmpresa,
  etiquetasDeLaEmpresa,
  handleAssetTagCreate,
  handleAssetTagUpdate,
  handleAssetTagDelete,
} = useAssetTagsAdmin({ activeCompanyId, canManageAssetTags })

/*
 * El buscador de etiquetas vivia en la cabecera del panel de flota, que
 * no vino con la mudanza. El panel filtra por esta prop, asi que el
 * campo pasa a estar donde se usa: dentro de la pantalla.
 */
const busqueda = ref("")
</script>

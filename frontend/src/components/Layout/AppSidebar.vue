<!--
  EL MENU PRINCIPAL, EN TRES GRUPOS (20-10-2026).

  Era una sola lista, «Navegacion», con siete entradas y el bloque de
  markup de cada una COPIADO siete veces. Al mudar la configuracion
  desde las solapas de Flota habria quedado copiado doce, asi que las
  entradas pasan a ser datos y el dibujo queda una sola vez.

  Los tres grupos no son decoracion: separan lo que se mira todos los
  dias de lo que se configura una vez, que es exactamente el problema
  que tenia Flota con ocho solapas en 380 px.

  Y LAS CUATRO DE CONFIGURACION SALEN DE UNA LISTA COMPARTIDA
  (`useConfiguracionSections`), la misma que lee la pantalla. Si el menu
  tuviera su propia copia, un dia ofreceria una entrada que la pantalla
  no abre -- que es lo que ya habia pasado con «Limites», listada en dos
  de los cinco lugares donde estaba escrita la lista de solapas y por
  eso INALCANZABLE.

  Esconder una entrada NO ES SEGURIDAD: el candado de cada pantalla esta
  en la API. Esto decide lo que se OFRECE.

  LA FORMA ES LA DEL DISEÑO DE SEBASTIAN (10-11-2026): una barra compacta
  de iconos siempre a la vista desde `md` y el desplegable en acordeon,
  una categoria abierta --la de la pantalla actual--. Cambio el dibujo,
  no lo que se ofrece ni a quien: las entradas y sus permisos son las de
  siempre. Los nombres son los nuestros («Flota», «Sin reporte»,
  «Informes»).

  El logo del pie es la imagen de la marca y no el iframe animado: el
  del encabezado ya lo es, y este panel se monta siempre.
-->
<template>
  <aside
    class="relative h-full shrink-0"
    :class="compacta ? 'w-0 md:w-[76px]' : 'w-0'"
  >
    <div
      class="menu-velo fixed inset-0 z-[var(--capa-menu-lateral)] bg-slate-950"
      :class="isOpen ? 'pointer-events-auto opacity-40' : 'pointer-events-none opacity-0'"
      aria-hidden="true"
      @click="cerrar"
    />

    <!--
      LA BARRA COMPACTA (rediseño, 10-11-2026): tres categorias arriba y
      las entradas de la elegida como iconos, con el nombre en un globo
      flotante. Desde `md`; en un telefono no hay lugar y queda el menu
      desplegable. Mostrarla u ocultarla es una preferencia de ESTE
      navegador y nada mas.
    -->
    <nav
      v-if="compacta"
      class="absolute inset-y-0 left-0 z-[var(--capa-barra)] hidden w-[76px] flex-col border-r border-white/10 bg-[#1c2937] px-2 py-3 text-white md:flex"
      aria-label="Navegación compacta"
      data-prueba="menu-compacto"
      @mouseover="mostrarGlobo"
      @mouseleave="ocultarGlobo"
      @focusin="mostrarGlobo"
      @focusout="ocultarGlobo"
      @click="ocultarGlobo"
      @keydown.esc="ocultarGlobo"
    >
      <div class="menu-categorias">
        <button
          v-for="grupo in grupos"
          :key="grupo.id"
          type="button"
          :class="{ elegida: categoriaAbierta === grupo.id, 'categoria-global': grupo.global }"
          :aria-label="grupo.titulo"
          :title="grupo.titulo"
          :aria-pressed="categoriaAbierta === grupo.id"
          @click="categoriaAbierta = grupo.id"
        >
          <SvgIcon :name="grupo.icono" />
        </button>
      </div>
      <div class="menu-scroll min-h-0 flex-1 overflow-y-auto">
        <ul class="space-y-1 pt-3">
          <li v-for="item in itemsDeLaAbierta" :key="item.to">
            <RouterLink
              :to="item.to"
              :data-prueba="item.prueba && item.prueba.replace(/^menu-/, 'riel-')"
              class="riel-enlace relative mx-auto flex h-12 w-12 items-center justify-center rounded-md text-slate-300 hover:bg-white/[0.08] hover:text-white"
              :class="{ activo: esActivo(item) }"
              :aria-label="item.contador ? `${item.label} (${item.contador})` : item.label"
            >
              <SvgIcon :name="item.icono" class="menu-icono" />
              <span
                v-if="item.contador"
                class="absolute right-0.5 top-0.5 min-w-[18px] rounded-full bg-[#ff6600] px-1 text-center text-[10px] font-bold leading-[18px] text-white"
              >{{ item.contador > 99 ? "99+" : item.contador }}</span>
            </RouterLink>
          </li>
        </ul>
      </div>
      <button
        type="button"
        class="mx-auto mt-3 grid h-10 w-10 place-items-center rounded-md text-slate-400 hover:bg-white/[0.08] hover:text-white"
        aria-label="Ocultar barra compacta"
        @click="fijarCompacta(false)"
      >
        <SvgIcon name="panel-close" />
      </button>
    </nav>

    <!-- EL MENU DESPLEGABLE: las tres categorias en acordeon, una abierta. -->
    <section
      class="menu-panel fixed inset-y-0 left-0 z-[calc(var(--capa-menu-lateral)_+_1)] flex w-[292px] max-w-[calc(100vw-20px)] flex-col border-r border-white/10 bg-[#1c2937] text-white"
      :class="isOpen ? 'menu-panel--abierto' : 'menu-panel--cerrado'"
      :aria-hidden="!isOpen"
      :inert="!isOpen"
      aria-label="Navegación principal"
    >
      <header class="flex h-[78px] shrink-0 items-center justify-between border-b border-white/10 px-5">
        <div>
          <p class="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">Navegación</p>
          <h2 class="mt-1 text-lg font-extrabold">Módulos</h2>
        </div>
        <button
          type="button"
          class="grid h-10 w-10 place-items-center rounded-md text-slate-300 hover:bg-white/10 hover:text-white"
          aria-label="Cerrar menú"
          @click="cerrar"
        >
          <SvgIcon name="close" />
        </button>
      </header>

      <nav class="menu-scroll min-h-0 flex-1 overflow-y-auto px-3 py-4">
        <section v-for="grupo in grupos" :key="grupo.id" class="menu-grupo" :class="{ 'menu-grupo-global': grupo.global }">
          <button
            type="button"
            class="flex w-full items-center"
            :aria-expanded="categoriaAbierta === grupo.id"
            :aria-controls="`menu-${grupo.id}`"
            @click="categoriaAbierta = grupo.id"
          >
            <span class="menu-grupo-icono"><SvgIcon :name="grupo.icono" /></span>
            <span class="flex-1">{{ grupo.titulo }}</span>
            <span class="menu-grupo-cuenta">{{ grupo.items.length }}</span>
            <SvgIcon
              :name="categoriaAbierta === grupo.id ? 'chevron-down' : 'chevron-right'"
              class="h-4 w-4"
            />
          </button>
          <p v-if="grupo.global && categoriaAbierta === grupo.id" class="menu-grupo-nota">
            Vista global: datos de todas las empresas juntas.
          </p>
          <ul v-show="categoriaAbierta === grupo.id" :id="`menu-${grupo.id}`" class="space-y-1">
            <li v-for="item in grupo.items" :key="item.to">
              <RouterLink
                :to="item.to"
                :data-prueba="item.prueba"
                class="menu-enlace flex items-center gap-3 rounded-md text-slate-300 hover:bg-white/[0.07] hover:text-white"
                :class="{ activo: esActivo(item) }"
                @click="cerrar"
              >
                <span class="grid h-7 w-7 shrink-0 place-items-center">
                  <SvgIcon :name="item.icono" class="menu-icono" />
                </span>
                <span class="min-w-0 flex-1 truncate">{{ item.label }}</span>
                <!--
                  El contador de equipos sin reporte y el de alertas: el
                  sentido de esas pantallas es que se note SIN entrar.
                -->
                <span
                  v-if="item.contador"
                  class="shrink-0 rounded-md bg-[#ff6600] px-2 py-0.5 text-[11px] font-bold text-white"
                >{{ item.contador }}</span>
                <!-- Lo que el cliente no ve, marcado para nosotros. -->
                <span
                  v-else-if="item.soloPlataforma"
                  class="shrink-0 rounded bg-white/[0.14] px-1.5 py-0.5 text-[9px] font-black tracking-[0.04em] text-white"
                >PLAT</span>
              </RouterLink>
            </li>
          </ul>
        </section>
      </nav>

      <footer class="shrink-0 border-t border-white/10 p-3">
        <button
          type="button"
          class="mb-2 hidden min-h-11 w-full grid-cols-[36px_minmax(0,1fr)] items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-semibold text-slate-300 hover:bg-white/[0.07] hover:text-white md:grid"
          @click="alternarCompacta"
        >
          <span class="grid h-9 w-9 place-items-center rounded-md bg-white/[0.06]">
            <SvgIcon :name="compacta ? 'panel-close' : 'panel-open'" />
          </span>
          <span class="min-w-0 whitespace-nowrap">
            {{ compacta ? "Ocultar barra compacta" : "Mostrar barra compacta" }}
          </span>
        </button>
        <div class="flex min-h-14 items-center gap-3 rounded-md bg-black/15 px-3 py-3">
          <!--
            SOLO CON EL MENU ABIERTO, por lo mismo que el iframe del logo
            que este panel tenia antes: un subrecurso que se pide en CADA
            pagina con el panel cerrado hizo morir `previa.mjs` con
            `NS_BINDING_ABORTED` (10-11-2026, dos de tres corridas).
          -->
          <img
            v-if="isOpen"
            src="../../assets/branding/sinergy-group.png"
            alt="Sinergy Group"
            class="h-8 w-auto max-w-[150px] shrink-0 object-contain brightness-0 invert"
          />
          <span class="ml-auto h-2 w-2 rounded-full bg-[#ff6600]" />
        </div>
      </footer>
    </section>

    <Teleport to="body">
      <div
        v-if="globo"
        id="menu-globo"
        class="menu-globo"
        role="tooltip"
        :style="{ left: globo.left + 'px', top: globo.top + 'px', maxWidth: globo.ancho + 'px' }"
      >
        {{ globo.texto }}
      </div>
    </Teleport>
  </aside>
</template>

<script setup>
import { claveDePersona } from "../../services/storage/claveDePersona.js"
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { useRoute } from "vue-router"

import { useAlertas } from "../../composables/alertas/useAlertas.js"
import { useAccessControl } from "../../composables/auth/useAccessControl.js"
import { seccionesPermitidas } from "../../composables/configuracion/useConfiguracionSections.js"
import {
  contadorSinReporte,
  detenerContadores,
} from "../../services/offline/apiOfflineService.js"
import { readStorageValue, writeStorageValue } from "../../services/storage/browserStorage.js"
import { empresaElegidaDe } from "../../composables/empresa/empresaElegida.js"
import SvgIcon from "../icons/SvgIcon.vue"

const route = useRoute()
const { isPlatformAdmin, accessibleCompanies, canAccessModule, canAccessFunction, canViewUsers } =
  useAccessControl()

/**
 * El icono de cada entrada, del juego de `SvgIcon` (el del diseño de
 * Sebastian). Las entradas dicen QUE son y esto dice COMO se dibujan; las
 * de configuracion llevan prefijo porque «alertas» es tambien la bandeja.
 */
const ICONOS = {
  flota: "activos",
  sinReporte: "unreported",
  alertas: "alertas",
  informes: "reportes",
  mantenciones: "mantenciones",
  conductores: "conductores",
  "conf-limites": "configuration-limits",
  "conf-etiquetas": "configuration-tags",
  "conf-alertas": "configuration-alerts",
  "conf-variables": "variable-code",
  "conf-avanzado": "configuration-sliders",
  empresas: "empresas",
  usuarios: "usuarios",
  auditoria: "auditoria",
}

// LA EMPRESA ELEGIDA (01-12-2026): la de la direccion, y en una pantalla sin
// empresa la ultima elegida, NUNCA «la primera de la lista». Ver
// `composables/empresa/empresaElegida.js`.
const empresaDeLaRuta = computed(() => empresaElegidaDe(route))

// Declarada ANTES de los `computed` y del `watch` inmediato que la usan: si
// no, el setup tira «can't access lexical declaration» y el menu queda vacio.
/** La empresa elegida, si cumple `puede`; si no hay elegida o no puede, null. */
const empresaElegidaCon = (puede) => {
  return accessibleCompanies.value.find((company) => String(company.id) === empresaDeLaRuta.value && puede(company)) || null
}


/** Las empresas con el modulo de flota, que es de donde cuelga todo lo demas. */
const empresasConFlota = computed(() => {
  return accessibleCompanies.value.filter((company) => {
    return canAccessModule("assets", company.id)
  })
})

/**
 * La empresa para una entrada que no es por empresa: la de la ruta si
 * sirve, si no la primera que tenga la funcion. Asi el menu no cambia de
 * empresa al navegar.
 */
const empresaPara = (funcion) => {
  const deLaRuta = accessibleCompanies.value.find((company) => {
    return (
      String(company.id) === empresaDeLaRuta.value &&
      canAccessFunction(funcion, company.id, "view")
    )
  })

  if (deLaRuta) return deLaRuta

  return (
    accessibleCompanies.value.find((company) => {
      return canAccessFunction(funcion, company.id, "view")
    }) || null
  )
}

const flotaItems = computed(() => {
  if (isPlatformAdmin.value) {
    const elegida = empresaElegidaCon((company) => canAccessModule("assets", company.id))
    return [{ to: elegida ? `/app/${elegida.id}/activos` : "/activos", label: "Flota", icono: "flota", prueba: "menu-flota" }]
  }

  // UNA SOLA ENTRADA, LA DE LA EMPRESA ELEGIDA (01-12-2026). Hasta esa fecha
  // habia una por empresa, en orden alfabetico, y en la barra compacta eran
  // iconos iguales: apretar «Flota» llevaba a la PRIMERA empresa de la lista
  // aunque se estuviera en otra. La empresa se cambia desde el buscador.
  const elegida = empresaElegidaCon((company) => canAccessModule("assets", company.id)) || empresasConFlota.value[0]
  if (!elegida) return []
  return [{ to: `/app/${elegida.id}/activos`, label: "Flota", icono: "flota", prueba: "menu-flota" }]
})

/**
 * Equipos sin reporte, de la empresa elegida, como la flota.
 *
 * El contador sale del resumen de la API -- un entero, no la lista -- y
 * se refresca cada minuto.
 */
const offlineItems = computed(() => {
  if (isPlatformAdmin.value) {
    const elegida = empresaElegidaCon((company) => canAccessModule("assets", company.id))
    return [{ to: elegida ? `/app/${elegida.id}/offline` : "/offline", label: "Sin reporte", icono: "sinReporte",
      companyId: elegida ? idDeEmpresaParaContador(elegida.id) : "", prueba: "menu-sin-reporte" }]
  }

  // Una sola, la de la empresa elegida, por lo mismo que Flota.
  const elegida = empresaElegidaCon((company) => canAccessModule("assets", company.id)) || empresasConFlota.value[0]
  if (!elegida) return []
  return [{
    to: `/app/${elegida.id}/offline`,
    label: "Sin reporte",
    icono: "sinReporte",
    prueba: "menu-sin-reporte",
    // `company.id` YA ES «company-001»: rellenarlo daba
    // «company-company-001», la API contestaba 403 y el `catch` del
    // contador lo callaba (encontrado el 11-11-2026 con el verificador).
    companyId: idDeEmpresaParaContador(elegida.id),
  }]
})

const idDeEmpresaParaContador = (id) => {
  const texto = String(id ?? "")
  return /^company-/.test(texto) ? texto : `company-${texto.padStart(3, "0")}`
}

const contadoresOffline = contadorSinReporte("")

watch(
  offlineItems,
  (items) => {
    items.forEach((item) => contadorSinReporte(item.companyId))
  },
  { immediate: true },
)

const cuentaOffline = (item) => Number(contadoresOffline.value[String(item.companyId || "")] || 0)

onBeforeUnmount(() => detenerContadores())

const itemDeFuncion = ({ funcion, rutaDePlataforma, label, icono, prueba }) => {
  // La cuenta de plataforma tambien va a la pantalla DE LA EMPRESA ELEGIDA;
  // la vista sin empresa queda para cuando no hay ninguna elegida.
  if (isPlatformAdmin.value) {
    const elegida = empresaElegidaCon((company) => canAccessFunction(funcion, company.id, "view"))
    return [{ to: elegida ? `/app/${elegida.id}/${rutaDePlataforma.replace(/^\//, "")}` : rutaDePlataforma, label, icono, prueba }]
  }

  const empresa = empresaPara(funcion)

  if (!empresa) return []

  return [{ to: `/app/${empresa.id}/${rutaDePlataforma.replace(/^\//, "")}`, label, icono, prueba }]
}

const informesItems = computed(() => {
  return itemDeFuncion({
    funcion: "reports-view",
    rutaDePlataforma: "/informes",
    label: "Informes",
    icono: "informes",
    prueba: "menu-informes",
  })
})

/*
 * LA BANDEJA DE ALERTAS. Siempre cuelga de una empresa.
 *
 * No usa `itemDeFuncion` porque esa devuelve la ruta de plataforma
 * --`/alertas`, sin empresa-- para el administrador de plataforma, y la
 * bandeja no tiene version sin empresa: `empresaActiva()` saca la
 * empresa DEL PATH. Una entrada a `/alertas` abriria una pantalla sin
 * empresa, que no puede pedir nada.
 */
/*
 * El contador LO LEE, no lo carga. `useAlertas()` no pide nada al
 * montarse: quien carga el resumen es la campana del encabezado, y los
 * dos miran el mismo estado de modulo. Dos cargas darian dos numeros
 * distintos en la misma pantalla, y una carga por pagina seria una
 * peticion de mas en todas.
 */
const { resumen: resumenDeAlertas } = useAlertas()
const alertasSinAtender = computed(() => Number(resumenDeAlertas.value?.sinAtender) || 0)

const alertasItems = computed(() => {
  const empresa = empresaPara("assets-view")

  if (!empresa) return []

  return [
    {
      to: `/app/${empresa.id}/alertas`,
      label: "Alertas",
      icono: "alertas",
      prueba: "menu-alertas",
      companyId: empresa.id,
    },
  ]
})

const auditoriaItems = computed(() => {
  return itemDeFuncion({
    funcion: "audit-view",
    rutaDePlataforma: "/auditoria",
    label: "Auditoría",
    icono: "auditoria",
    prueba: "menu-auditoria",
  })
})

/**
 * CONDUCTORES (paquete 8, 12-11-2026): entrada propia, no una solapa de
 * Mantenciones, y con su permiso (`drivers-view`), que se concede por rol.
 * La ruta cuelga de la empresa, asi que la cuenta de plataforma entra por
 * la empresa de la ruta o la primera que tenga.
 */
const conductoresItems = computed(() => {
  const empresa = empresaPara("drivers-view")
  if (!empresa) return []
  return [{ to: `/app/${empresa.id}/conductores`, label: "Conductores", icono: "conductores", prueba: "menu-conductores" }]
})

const mantencionesItems = computed(() => {
  const empresa =
    accessibleCompanies.value.find((company) => {
      return (
        String(company.id) === empresaDeLaRuta.value &&
        canAccessFunction("maintenance-view", company.id, "view")
      )
    }) ||
    accessibleCompanies.value.find((company) => {
      return canAccessFunction("maintenance-view", company.id, "view")
    }) ||
    null

  if (!empresa) {
    return isPlatformAdmin.value
      ? [
          {
            to: "/mantenciones",
            label: "Mantenciones",
            icono: "mantenciones",
            prueba: "menu-mantenciones",
          },
        ]
      : []
  }

  return [
    {
      to: `/app/${empresa.id}/mantenciones`,
      label: "Mantenciones",
      icono: "mantenciones",
      prueba: "menu-mantenciones",
    },
  ]
})

/**
 * LAS CUATRO DE CONFIGURACION, de la lista compartida con la pantalla.
 *
 * Cuelgan de la empresa porque `empresaActiva()` saca la empresa del
 * path: sin `/app/<empresa>/`, Limites y Avanzado no piden nada.
 */
const configuracionItems = computed(() => {
  const empresa =
    empresasConFlota.value.find((company) => {
      return String(company.id) === empresaDeLaRuta.value
    }) || empresasConFlota.value[0]

  if (!empresa) return []

  return seccionesPermitidas({
    empresaId: empresa.id,
    permisos: {
      canManageAssets: canAccessFunction("assets-manage", empresa.id, "edit"),
      canViewAssetTags: canAccessFunction("assets-view", empresa.id, "view"),
      isPlatformAdmin: isPlatformAdmin.value,
    },
  }).map((seccion) => ({
    to: seccion.to,
    label: seccion.rotulo === "Variables" ? "Variables calculadas" : seccion.rotulo,
    icono: `conf-${seccion.clave}`,
    soloPlataforma: Boolean(seccion.soloPlataforma),
    prueba: `menu-${seccion.clave}`,
  }))
})

/**
 * USUARIOS, para quien tenga el permiso y no solo para la plataforma.
 *
 * Hasta hoy la entrada salia con `isPlatformAdmin`, pero la ruta
 * `/app/<empresa>/usuarios` acepta `users-view`: un administrador de
 * empresa con ese permiso solo llegaba escribiendo la URL.
 */
const administracionItems = computed(() => {
  const items = []

  if (isPlatformAdmin.value) {
    const elegida = empresaElegidaCon(() => true)
    items.push({
      to: elegida ? `/app/${elegida.id}/empresas` : "/empresas",
      label: "Empresas",
      icono: "empresas",
      soloPlataforma: true,
      prueba: "menu-empresas",
    })
  }

  if (canViewUsers.value) {
    const empresa = empresaPara("users-view")

    items.push({
      to: !empresa ? "/usuarios" : `/app/${empresa.id}/usuarios`,
      label: "Usuarios",
      icono: "usuarios",
      prueba: "menu-usuarios",
    })
  }

  return [...items, ...auditoriaItems.value]
})

/*
 * «TODAS LAS EMPRESAS» (01-12-2026, pedido del usuario): las vistas de
 * plataforma SIN empresa --Sin reporte, Informes, Auditoria y Usuarios de
 * todas a la vez--, solo para la cuenta de plataforma y en su propio grupo,
 * separadas de las de la empresa elegida. Entrar no cambia la ultima empresa
 * elegida: el router solo la anota en pantallas CON empresa.
 */
const globalesItems = computed(() => {
  if (!isPlatformAdmin.value) return []
  return [
    { to: "/offline", label: "Sin reporte", icono: "sinReporte", prueba: "menu-global-sin-reporte" },
    { to: "/informes", label: "Informes", icono: "informes", prueba: "menu-global-informes" },
    { to: "/auditoria", label: "Auditoría", icono: "auditoria", prueba: "menu-global-auditoria" },
    { to: "/usuarios", label: "Usuarios", icono: "usuarios", prueba: "menu-global-usuarios" },
  ]
})

const grupos = computed(() => {
  return [
    {
      id: "operacion",
      titulo: "Operación",
      icono: "activos",
      items: [
        ...flotaItems.value,
        ...offlineItems.value.map((item) => ({ ...item, contador: cuentaOffline(item) })),
        ...alertasItems.value.map((item) => ({
          ...item,
          contador: alertasSinAtender.value,
        })),
        ...informesItems.value,
        ...mantencionesItems.value,
        ...conductoresItems.value,
      ],
    },
    {
      id: "configuracion",
      titulo: "Configuración",
      icono: "configuracion",
      items: configuracionItems.value,
    },
    {
      id: "administracion",
      titulo: "Administración",
      icono: "usuarios",
      items: administracionItems.value,
    },
    {
      id: "global",
      titulo: "Todas las empresas",
      icono: "todas-empresas",
      global: true,
      items: globalesItems.value,
    },
  ]
    .map((grupo) => ({
      ...grupo,
      items: grupo.items.map((item) => ({ ...item, icono: ICONOS[item.icono] || "configuracion" })),
    }))
    .filter((grupo) => grupo.items.length)
})

const esActivo = (item) => {
  if (item.to === "/activos") {
    return route.name === "Activos" || route.name === "AppActivos"
  }

  /*
   * LA ENTRADA GLOBAL Y LA DE LA EMPRESA NO SON LA MISMA (23-12-2026): las dos
   * se marcaban activas en las dos rutas, asi que en Informes o Auditoria de
   * «Todas las empresas» el menu abria «Operacion» o «Administracion» con la
   * entrada de la empresa marcada, y parecia que se habia salido del modo
   * global. La global es la que no lleva empresa (`/informes`).
   */
  if (item.to === "/informes") return route.name === "Reports"
  if (item.to.endsWith("/informes")) return route.name === "AppReports"
  if (item.to === "/auditoria") return route.name === "Audit"
  if (item.to.endsWith("/auditoria")) return route.name === "AppAudit"

  if (item.to.endsWith("/mantenciones") || item.to === "/mantenciones") {
    return route.name === "Maintenance" || route.name === "AppMaintenance"
  }

  return route.path === item.to
}

const props = defineProps({
  isOpen: { type: Boolean, default: false },
})

const emit = defineEmits(["update:isOpen"])

const cerrar = () => emit("update:isOpen", false)

/*
 * LA CATEGORIA ABIERTA es la de la pantalla actual, y si ninguna entrada
 * esta activa, la que ya estaba. Una sola abierta: es lo que hace que la
 * barra compacta entre en la altura de una notebook.
 */
const categoriaAbierta = ref("operacion")

watch(
  () => [route.fullPath, grupos.value],
  () => {
    const actual = grupos.value.find((grupo) => grupo.items.some(esActivo))
    const sigue = grupos.value.find((grupo) => grupo.id === categoriaAbierta.value)
    categoriaAbierta.value = actual?.id || sigue?.id || grupos.value[0]?.id || ""
  },
  { immediate: true },
)

const itemsDeLaAbierta = computed(() => {
  return grupos.value.find((grupo) => grupo.id === categoriaAbierta.value)?.items || []
})

/*
 * La barra compacta se muestra u oculta POR NAVEGADOR: es una preferencia
 * de pantalla, como el ancho del panel de flota, no un dato.
 */
const CLAVE_COMPACTA = "sinergy-sidebar-compact"
const compacta = ref(readStorageValue(claveDePersona(CLAVE_COMPACTA)) !== "false")

const fijarCompacta = (valor) => {
  compacta.value = valor
  writeStorageValue(claveDePersona(CLAVE_COMPACTA), String(valor))
}

const alternarCompacta = () => {
  fijarCompacta(!compacta.value)
  cerrar()
}

/*
 * EL GLOBO CON EL NOMBRE va al `body` y se posiciona a mano: la barra
 * tiene `overflow-y-auto`, asi que un globo hijo de ella quedaria
 * recortado al borde de la barra.
 */
const globo = ref(null)
let conGlobo = null

const ocultarGlobo = () => {
  conGlobo?.removeAttribute("aria-describedby")
  conGlobo = null
  globo.value = null
}

const mostrarGlobo = (evento) => {
  const destino = evento.target.closest?.("a, button")

  if (!destino || props.isOpen || !evento.currentTarget.contains(destino)) return

  const texto = destino.getAttribute("aria-label")

  if (!texto) return

  ocultarGlobo()
  const caja = destino.getBoundingClientRect()
  const left = caja.right + 14
  conGlobo = destino
  destino.setAttribute("aria-describedby", "menu-globo")
  globo.value = {
    texto,
    left,
    top: Math.max(40, Math.min(window.innerHeight - 40, caja.top + caja.height / 2)),
    ancho: Math.min(260, window.innerWidth - left - 12),
  }
}

watch([() => route.fullPath, compacta, () => props.isOpen], ocultarGlobo)

onMounted(() => {
  window.addEventListener("resize", ocultarGlobo)
  window.addEventListener("scroll", ocultarGlobo, true)
})

onBeforeUnmount(() => {
  ocultarGlobo()
  window.removeEventListener("resize", ocultarGlobo)
  window.removeEventListener("scroll", ocultarGlobo, true)
})
</script>

<style scoped>
.riel-enlace,
.menu-enlace {
  transition:
    color 140ms ease,
    background-color 140ms ease;
}

.menu-icono {
  width: 1.25rem;
  height: 1.25rem;
  flex-shrink: 0;
}

.riel-enlace.activo {
  background: #ff6600;
  color: #fff;
  box-shadow: 0 7px 16px rgb(255 102 0 / 24%);
}

.menu-categorias {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-bottom: 12px;
  margin-bottom: 4px;
  border-bottom: 1px solid #ffffff24;
}

.menu-categorias button {
  display: grid;
  place-items: center;
  width: 44px;
  height: 36px;
  margin: 0 auto;
  border: 1px solid transparent;
  border-radius: 5px;
  color: #94a3b8;
}

.menu-categorias button:hover {
  background: #ffffff16;
  color: white;
}

.menu-categorias button.elegida {
  background: #ffffff12;
  border-color: #ff6600;
  color: #ff8a3d;
}

.menu-categorias button:focus-visible,
.riel-enlace:focus-visible,
.menu-enlace:focus-visible,
.menu-grupo > button:focus-visible {
  outline: 2px solid #ff6600;
  outline-offset: 2px;
}

.menu-panel {
  contain: layout paint style;
  will-change: transform;
  backface-visibility: hidden;
  transition: transform 140ms cubic-bezier(0.2, 0, 0, 1);
}

.menu-panel--abierto {
  pointer-events: auto;
  transform: translate3d(0, 0, 0);
}

.menu-panel--cerrado {
  pointer-events: none;
  transform: translate3d(-100%, 0, 0);
}

.menu-velo {
  contain: strict;
  transition: opacity 100ms linear;
}

.menu-scroll {
  scrollbar-width: thin;
  scrollbar-color: rgb(255 255 255 / 18%) transparent;
}

.menu-grupo {
  margin-bottom: 10px;
}

.menu-grupo > button {
  gap: 10px;
  min-height: 48px;
  padding: 8px 10px;
  border: 1px solid transparent;
  border-radius: 6px;
  text-align: left;
  font-size: 13px;
  font-weight: 700;
  color: #b6c2cf;
}

.menu-grupo > button:hover {
  background: #ffffff08;
}

.menu-grupo > button[aria-expanded="true"] {
  color: white;
  border-color: #ffffff18;
  background: #ffffff0c;
}

.menu-grupo-icono {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  color: #8c9fb3;
}

.menu-grupo > button[aria-expanded="true"] .menu-grupo-icono {
  color: #ff8a3d;
}

.menu-grupo-cuenta {
  font-size: 11px;
  font-weight: 400;
  color: #8c9fb3;
}

.menu-grupo ul {
  padding: 8px 0 6px 12px;
  margin: 4px 0 0 23px;
  border-left: 1px solid #ffffff1c;
}

.menu-enlace {
  min-height: 40px;
  padding: 6px 10px;
  font-size: 13px;
}

.menu-enlace.activo {
  background: #ff66001c;
  color: #ff9a57;
  box-shadow: inset 3px 0 #ff6600;
  font-weight: 700;
}

.menu-globo {
  position: fixed;
  z-index: var(--capa-globo);
  pointer-events: none;
  transform: translateY(-50%);
  padding: 9px 12px;
  border: 1px solid #ffffff1f;
  border-radius: 5px;
  background: #14212f;
  color: white;
  box-shadow: 0 6px 20px #00000030;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.menu-globo::before {
  content: "";
  position: absolute;
  top: calc(50% - 5px);
  left: -5px;
  width: 8px;
  height: 8px;
  background: #14212f;
  transform: rotate(45deg);
}

@media (prefers-reduced-motion: reduce) {
  .menu-panel,
  .menu-velo,
  .riel-enlace,
  .menu-enlace {
    transition: none;
  }
}

/* «Todas las empresas»: separada de las entradas de la empresa elegida por
   una raya y su nota, en el menu completo y en la barra compacta. */
.menu-grupo-global {
  margin-top: 10px;
  border-top: 1px solid rgb(255 255 255 / 0.14);
  padding-top: 10px;
}
.menu-grupo-nota {
  margin: 2px 8px 6px 44px;
  color: rgb(148 163 184);
  font-size: 11px;
  line-height: 1.35;
}
.categoria-global {
  margin-top: 6px;
  border-top: 1px solid rgb(255 255 255 / 0.14) !important;
  padding-top: 6px;
}
</style>

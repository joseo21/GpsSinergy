/**
 * Las acciones del menu contextual de un activo.
 *
 * Viven ACA y no dentro de `FleetContextMenu.vue` porque el menu se abre en
 * DOS lugares: la fila del panel de Activos y el icono del vehiculo en el
 * mapa. Con la lista encerrada en el componente no habia forma de agregar
 * una opcion solo para el mapa sin duplicar algo, y una lista duplicada se
 * desincroniza en el primer cambio.
 *
 * `ACCIONES_COMUNES` es la unica fuente de las que van en los dos lados. Hay
 * una prueba que compara las dos listas y falla si alguien agrega una accion
 * a un solo contexto sin querer.
 */

// «CÓMO LLEGAR» TAMBIEN DESDE LA TABLA (30-12-2026, pendiente 9ed4cf8d): la
// ruta se dibuja en el mapa de Flota, al lado. Hasta esa fecha era solo del mapa
// («desde una fila no habria donde dibujarla»).
const RUTA_A_GEOCERCA = {
  key: "route-to-geofence",
  label: "Cómo llegar a una geocerca",
  icon: "route",
  requiresGeofenceView: true,
  separator: true,
}

const ACCIONES_COMUNES = [
  {
    key: "edit-device",
    label: "Editar",
    icon: "edit",
    requiresManageAssets: true,
  },
  {
    key: "show-daily-summary",
    label: "Mostrar resumen diario (solo este)",
    icon: "summary",
    requiresItineraryView: true,
    children: [
      {
        key: "show-daily-summary-today",
        label: "Hoy",
        range: "today",
      },
      {
        key: "show-daily-summary-yesterday",
        label: "Ayer",
        range: "yesterday",
      },
      {
        key: "show-daily-summary-this-week",
        label: "Esta semana",
        range: "week",
      },
      {
        key: "show-daily-summary-last-week",
        label: "Ultima semana",
        range: "last-week",
      },
      {
        key: "show-daily-summary-this-month",
        label: "Este mes",
        range: "month",
      },
      {
        key: "show-daily-summary-last-month",
        label: "Ultimo mes",
        range: "last-month",
      },
    ],
  },
  {
    key: "add-daily-summary",
    label: "Agregar a resumen diario",
    icon: "summary",
    requiresItineraryView: true,
    requiresActiveDailySummary: true,
  },
  {
    key: "show-itinerary",
    label: "Mostrar itinerario",
    icon: "itinerary",
    requiresItineraryView: true,
    children: [
      {
        key: "show-itinerary-today",
        label: "Hoy",
        range: "today",
      },
      {
        key: "show-itinerary-yesterday",
        label: "Ayer",
        range: "yesterday",
      },
      {
        key: "show-itinerary-this-week",
        label: "Esta semana",
        range: "week",
      },
      {
        key: "show-itinerary-last-week",
        label: "Ultima semana",
        range: "last-week",
      },
    ],
  },
  {
    key: "open-terminal",
    label: "Terminal",
    icon: "terminal",
    requiresManageAssets: true,
  },
  {
    key: "open-maintenance",
    label: "Mantenciones",
    icon: "maintenance",
    requiresMaintenanceView: true,
  },
  RUTA_A_GEOCERCA,
  {
    key: "delete-device",
    label: "Eliminar activo",
    icon: "trash",
    danger: true,
    requiresManageAssets: true,
    requiresDeleteAssets: true,
    separator: true,
  },
]


/**
 * Las que existen SOLO en el mapa.
 *
 * "Como llegar" necesita la posicion del vehiculo dibujada sobre un mapa
 * para tener sentido: desde una fila de tabla no habria donde mostrar la
 * ruta.
 */
const ACCIONES_SOLO_MAPA = []

export const CONTEXTOS = ["panel", "mapa"]

/**
 * Las acciones de un contexto. Sin contexto valido devuelve las comunes:
 * un contexto mal escrito no puede dejar el menu vacio.
 */
export const accionesDelMenu = ({ contexto = "panel" } = {}) => {
  const extras = contexto === "mapa" ? ACCIONES_SOLO_MAPA : []

  return [...ACCIONES_COMUNES, ...extras]
}

/** Las claves de las acciones que solo existen en el mapa. */
export const CLAVES_SOLO_MAPA = ACCIONES_SOLO_MAPA.map((a) => a.key)

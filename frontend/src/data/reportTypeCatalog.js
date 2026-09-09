/**
 * Catalogo de tipos de reporte que ofrece la plataforma.
 *
 * No es dato de servidor: la API no tiene tabla de tipos de reporte ni
 * endpoint que los liste, porque son las capacidades del propio producto
 * y cambian cuando cambia el codigo que los calcula, no cuando alguien
 * edita una fila. Vivia dentro de mockDatabase.js, lo que hacia parecer
 * inventado algo que si es real; esta aca para que borrar la semilla no
 * se lleve el catalogo por delante.
 *
 * Los `id` son los que consumen las plantillas de reporte, el buscador
 * global y la matriz de permisos por reporte: cambiarlos invalida lo que
 * ya este guardado.
 */
export const reportTypeCatalog = [
  {
    id: "mileage",
    name: "Kilometraje",
    description: "Distancia recorrida por activo, periodo y grupo.",
    category: "Operacion",
  },
  {
    id: "speed",
    name: "Velocidad",
    description: "Velocidad maxima, promedio y excesos por activo.",
    category: "Operacion",
  },
  {
    id: "route-history",
    name: "Recorridos",
    description: "Historial de trayectos, posiciones y eventos.",
    category: "Operacion",
  },
  {
    id: "stops",
    name: "Detenciones",
    description: "Tiempos detenidos, ubicaciones y permanencia.",
    category: "Operacion",
  },
  {
    id: "idle-time",
    name: "Ralenti",
    description: "Tiempo con motor encendido sin movimiento.",
    category: "Operacion",
  },
  {
    id: "geofences",
    name: "Geocercas",
    description: "Entradas, salidas y pasos por zonas configuradas.",
    category: "Control",
  },
  {
    id: "gps-signal",
    name: "Senal GPS",
    description: "Perdidas de senal, ultimo reporte y equipos sin datos.",
    category: "Control",
  },
  {
    id: "can",
    name: "CAN",
    description: "Datos CAN disponibles por activo y periodo.",
    category: "Telemetria",
  },
  {
    id: "fuel",
    name: "Combustible",
    description: "Consumo, variacion de estanque y rendimiento.",
    category: "Telemetria",
  },
  {
    id: "engine-hours",
    name: "Horas motor",
    description: "Horas de motor, ralenti y actividad operacional.",
    category: "Telemetria",
  },
  {
    id: "ignition",
    name: "Encendido",
    description: "Cambios de contacto, encendido y apagado.",
    category: "Telemetria",
  },
]

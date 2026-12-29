/*
 * LOS TIPOS DE ALERTA DEL FILTRO DE LA BANDEJA (28-12-2026), con el rotulo de
 * `reglas_evento.TIPOS` de la API (la API rechaza cualquier otro). Puerta e
 * ignicion no estan: se arman con la condicion de señal y sus alertas son de
 * ese tipo.
 */
export const TIPOS_DE_ALERTA = [
  { id: "exceso_velocidad", label: "Exceso de velocidad" },
  { id: "ralenti", label: "Ralentí" },
  { id: "senal_umbral", label: "Señal o variable" },
  { id: "sin_reportar", label: "Equipo sin reportar" },
  { id: "combustible_carga", label: "Carga de combustible" },
  { id: "combustible_caida", label: "Caída de combustible" },
  { id: "geocerca", label: "Geocerca" },
  { id: "combinada", label: "Combinada" },
  { id: "temperatura_rango", label: "Temperatura fuera de rango" },
]

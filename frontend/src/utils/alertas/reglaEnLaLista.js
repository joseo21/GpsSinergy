/*
 * UNA REGLA EN LA LISTA: su frase, su alcance, su vigencia, su icono y la
 * regla NUEVA con sus valores por defecto (19-11-2026).
 *
 * Vivian dentro de `ReglasEventoPanel.vue`. Las saca de ahi la vista previa
 * del asistente de Sebastian, que dibuja la MISMA lista con otra forma: dos
 * copias de «como se dice una regla» se separan solas, y la de la regla
 * nueva decide lo que se GUARDA si nadie toca un campo.
 */

/* El dibujo de cada tipo: los mismos de la bandeja de su diseño. */
export const ICONO_DE_TIPO = {
  exceso_velocidad: "alarm-speeding",
  ralenti: "motor",
  sin_reportar: "alarm-no-signal",
  geocerca: "alarm-geofence-exit",
  combustible_carga: "alarm-fuel-variation",
  combustible_caida: "alarm-fuel-variation",
  temperatura_rango: "temperatura",
  puerta_abierta: "lock",
  ignicion: "motor",
  senal_umbral: "variable-activity",
  combinada: "configuration-sliders",
}
export const iconoDeTipo = (tipo) => ICONO_DE_TIPO[tipo] || "bell"

export const sinTildes = (s) =>
  String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase()

/** La duración en palabras. «0 s» no se escribe: se dice que no hay mínimo. */
export const duracion = (segundos) => {
  const s = Number(segundos) || 0

  if (!s) return "Sin mínimo"
  if (s < 60) return `${s} s`
  if (s % 60 === 0 && s < 3600) return `${s / 60} min`
  if (s % 3600 === 0) return `${s / 3600} h`

  return `${Math.round(s / 60)} min`
}

export const alcance = (regla) => {
  if (regla.alcance === "flota") return "Toda la flota"

  const n = regla.equipos?.length || 0

  // En palabras y concordando: «1 vehículos» se lee como un descuido.
  return n === 1 ? "1 vehículo" : `${n} vehículos`
}

const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"]

export const vigencia = (regla) => {
  const horas = regla.horaDesde && regla.horaHasta ? `${regla.horaDesde}–${regla.horaHasta}` : ""
  const dias = (regla.diasSemana || []).length
    ? regla.diasSemana.map((d) => DIAS[d]).join(" ")
    : ""

  if (!horas && !dias) return "Siempre"

  return [dias, horas].filter(Boolean).join(" · ")
}

/*
 * EL LIMITE ENTRA EN LA FRASE. Dos reglas de exceso de velocidad con el
 * mismo minimo y el mismo alcance se leian IGUAL en la lista aunque una
 * mire 80 km/h y la otra el limite del tipo.
 *
 * LA CONDICIÓN DE UNA REGLA DE SEÑAL LA ESCRIBE EL SERVIDOR (`condicion`):
 * una frase armada en los dos lados se separa sola.
 */
export const limiteDe = (regla) => {
  if (regla.condicion) return ` (${regla.condicion})`
  if (regla.tipo !== "exceso_velocidad") return ""
  if (regla.parametros?.limite !== "propio") return " sobre el límite de su tipo"

  return ` sobre ${regla.parametros.limite_kmh} km/h`
}

/**
 * LA REGLA EN UNA FRASE, armada de sus campos: una frase derivada no se
 * puede olvidar ni contradecir a los campos. `tipoPorClave` es el Map del
 * catálogo del servidor.
 */
export const frase = (regla, tipoPorClave) => {
  const tipo = tipoPorClave?.get?.(regla.tipo)
  const que = (tipo?.rotulo || regla.tipo).toLowerCase()
  const cuanto = Number(regla.duracionMinimaS) ? ` de más de ${duracion(regla.duracionMinimaS)}` : ""
  const quien = regla.alcance === "flota" ? "cualquier vehículo" : alcance(regla)
  const cuando = vigencia(regla) === "Siempre" ? "" : `, ${vigencia(regla).toLowerCase()}`

  return `Avisar por ${que}${limiteDe(regla)}${cuanto} en ${quien}${cuando}.`
}

/**
 * LA REGLA NUEVA, con lo que se guarda si nadie toca nada. Es lo que
 * abren «Nueva regla» y «Nueva alerta»: un valor distinto en una de las
 * dos pantallas guardaría reglas distintas desde el mismo formulario.
 */
export const reglaNueva = (tiposListos = []) => ({
  nombre: "",
  tipo: tiposListos[0]?.tipo || "exceso_velocidad",
  nivel: "advertencia",
  parametros: {},
  duracionMinimaS: 30,
  silencioS: 0,
  alcance: "flota",
  equipos: [],
  horaDesde: "",
  horaHasta: "",
  diasSemana: [],
  avisaPlataforma: true,
})

/** La copia de una regla para editarla: la lista de equipos no se comparte. */
export const reglaParaEditar = (regla) => ({ ...regla, equipos: [...(regla.equipos || [])] })

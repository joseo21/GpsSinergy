/**
 * Las palabras del correo en la pantalla, y la regla de cuándo se puede
 * guardar. Funciones PURAS, con su prueba de node.
 *
 * QUIÉN PUEDE RECIBIR NO SE DECIDE ACÁ: lo decide el servidor
 * (`/api/correo/candidatos`) con las mismas funciones que deciden una
 * pantalla --`_datos_usuario`, `exigir_permiso`, `activos_autorizados`--.
 * Una copia acá se separaría sola, y lo que se separa es quién recibe
 * datos de vehículos que no puede ver. Acá solo se dice lo que el
 * servidor contestó.
 */

/**
 * Lo que el chip de un destinatario dice, por estado. `estado` y `motivo`
 * vienen del servidor; esto solo pone el color y la palabra corta.
 */
export const ESTADOS_DE_DESTINATARIO = {
  ok: { corto: "", tono: "neutro" },
  baja: { corto: "se dio de baja", tono: "apagado" },
  baja_total: { corto: "se dio de baja de todo", tono: "apagado" },
  suprimido: { corto: "no se le puede escribir", tono: "error" },
  sin_correo: { corto: "sin correo", tono: "apagado" },
  excluido: { corto: "queda fuera", tono: "aviso" },
}

export const estadoDeDestinatario = (estado) =>
  ESTADOS_DE_DESTINATARIO[estado] || ESTADOS_DE_DESTINATARIO.ok

export const MODOS_DE_REGLA = [
  {
    id: "",
    rotulo: "No avisar",
    nota: "Solo en la bandeja y la campana.",
  },
  {
    id: "inmediato",
    rotulo: "Aviso inmediato",
    nota:
      "Un correo por aviso, con tope: como mucho uno por vehículo cada 30 min y 6 por persona por hora. " +
      "Lo que pasa el tope, y lo que detecta el cálculo nocturno, sale junto en un solo correo.",
  },
  {
    id: "resumen",
    rotulo: "Resumen diario",
    nota:
      "Un correo por día a la hora elegida, con lo que quedó sin cerrar. Si no hubo nada, no sale.",
  },
]

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/

/**
 * Por qué no se puede guardar el correo como está, o "" si se puede.
 *
 * Son las mismas dos reglas que la API RECHAZA (`guardar_correo_config`),
 * repetidas para que el aviso llegue antes de apretar Guardar: activar
 * sin destinatarios --un correo que no le llega a nadie-- y un resumen
 * sin hora.
 */
export const motivoParaNoGuardarCorreo = ({ objeto, activa, modo, hora, destinatarios }) => {
  if (!activa) return ""
  if (objeto === "regla" && !["inmediato", "resumen"].includes(modo)) {
    return "Elegí si el correo es un aviso inmediato o un resumen"
  }
  if (objeto === "regla" && modo === "resumen" && !HORA.test(String(hora || ""))) {
    return "Elegí la hora del resumen"
  }
  if (!destinatarios?.length) return "Elegí al menos un destinatario del correo"

  return ""
}

/**
 * El chip de una regla o una programación en su lista, o "" si no manda
 * correo. Viene de `/api/correo/resumen`, una consulta para toda la
 * empresa.
 */
export const rotuloDeCorreo = (cfg) => {
  if (!cfg) return ""
  const n = Number(cfg.destinatarios) || 0
  const quien = n === 1 ? "1 destinatario" : `${n} destinatarios`
  if (cfg.modo === "inmediato") return `Correo inmediato · ${quien}`
  if (cfg.modo === "resumen") return `Resumen ${cfg.hora || ""} · ${quien}`.replace("  ", " ")

  return `Por correo · ${quien}`
}

/**
 * Quiénes quedaron fuera al guardar, en una frase. "" si nadie.
 *
 * LO DICE LA PANTALLA AL GUARDAR (decisión del 29-10-2026): quien ve una
 * parte de la flota de un informe no lo recibe, y si eso pasa en
 * silencio, el que armó la programación cree que le llega.
 */
export const fraseDeExcluidos = (excluidos = []) => {
  if (!excluidos?.length) return ""
  const partes = excluidos.map((x) => `${x.nombre} (${x.motivo})`)

  return excluidos.length === 1
    ? `Se guardó, pero ${partes[0]} queda fuera del correo.`
    : `Se guardó, pero quedan fuera del correo: ${partes.join("; ")}.`
}

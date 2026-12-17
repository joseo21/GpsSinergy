import { computed, onBeforeUnmount, ref, shallowRef } from "vue"

import { pedirAutenticado } from "../../services/auth/apiAuthAdapter.js"
import { formatearHoraCorta } from "../../utils/formatoHora.js"
import { minutosRestantes, textoDeBloqueo } from "../../utils/usuarios/bloqueoDeCuenta.js"
import { avisarPedido } from "../../utils/red/pedidoCortado.js"

/**
 * LAS CUENTAS BLOQUEADAS POR INTENTOS FALLIDOS, Y DESBLOQUEARLAS A MANO
 * (17-12-2026). Solo la cuenta de plataforma: la API contesta 403 a
 * cualquier otro, así que ni se pregunta. El tiempo que falta se recalcula
 * cada 30 s para que el texto no quede diciendo «15 minutos» un cuarto de
 * hora después.
 */
export const useBloqueosDeCuentas = (esPlataforma) => {
  const bloqueos = shallowRef(new Map())
  const ahora = ref(Date.now())
  const desbloqueando = ref("")
  const error = ref("")
  const reloj = setInterval(() => (ahora.value = Date.now()), 30_000)
  onBeforeUnmount(() => clearInterval(reloj))

  const cargar = async () => {
    if (!esPlataforma.value) return
    try {
      const filas = (await pedirAutenticado("/api/users/bloqueos")) || []
      const recibido = Date.now()
      ahora.value = recibido
      bloqueos.value = new Map(filas.map((f) => [String(f.id), { ...f, recibido }]))
    } catch (e) {
      avisarPedido("[usuarios] no se pudieron leer las cuentas bloqueadas:", e, "warn")
    }
  }

  const bloqueoDe = (userId) => {
    const b = bloqueos.value.get(String(userId || ""))
    if (!b) return null
    const minutos = minutosRestantes(b.segundos, b.recibido, ahora.value)
    if (!minutos) return null
    const hora = formatearHoraCorta(new Date(b.bloqueadoHasta))
    return { minutos, hora, texto: textoDeBloqueo(minutos, hora) }
  }

  const desbloquear = async (userId) => {
    if (!esPlataforma.value || !userId) return
    desbloqueando.value = String(userId)
    error.value = ""
    try {
      await pedirAutenticado(`/api/users/${encodeURIComponent(userId)}/desbloqueo`, { method: "POST" })
      await cargar()
    } catch (e) {
      error.value = e.message || "No se pudo desbloquear"
      await cargar()
    } finally {
      desbloqueando.value = ""
    }
  }

  return { bloqueos: computed(() => bloqueos.value), bloqueoDe, cargar, desbloquear, desbloqueando, error }
}

import { avisarPedido } from "../../../utils/red/pedidoCortado.js"
import { computed, ref, shallowRef } from "vue"
import { formatLastReportTitle } from "../../../utils/activos/lastReportLabel.js"
import { formatearFecha, horaDeAhora } from "../../../utils/formatoHora.js"
import { traerUltimasLecturas } from "../../../services/activos/apiTerminalService.js"

const MAX_TERMINAL_HISTORY_PER_ACTIVO = 200

export function useFleetTerminal() {
  const showTerminalModal = ref(false)
  const terminalActivo = ref(null)
  const terminalHistoryByActivo = shallowRef({})
  const terminalCargando = ref(false)
  // Lo que la precarga averiguo de cada equipo: si alguna vez reporto y
  // cuando fue. Es lo que deja que el texto del vacio diga la verdad en
  // vez de "sin telemetria recibida" para un vehiculo que reporto hace
  // veinte minutos.
  const terminalPrecargaPorActivo = shallowRef({})

  const getCurrentTimeLabel = () => {
    return horaDeAhora()
  }

  const getCurrentDateLabel = () => {
    return formatearFecha(new Date())
  }

  const createLocalId = () => {
    if (globalThis.crypto?.randomUUID) {
      return globalThis.crypto.randomUUID()
    }

    return `${Date.now()}-${Math.random().toString(16).slice(2)}`
  }

  const getTerminalHistoryKey = (activo) => {
    return String(activo?.id || activo?.imei || "unknown")
  }

  const getTelemetryPulseKey = (pulse) => {
    return String(pulse?.id || pulse?.activoId || pulse?.imei || "unknown")
  }

  const terminalHistory = computed(() => {
    if (!terminalActivo.value) return []

    const key = getTerminalHistoryKey(terminalActivo.value)

    return terminalHistoryByActivo.value[key] || []
  })

  const createTerminalHistoryLog = ({
    type = "server",
    source = "Server",
    message = "",
    time = getCurrentTimeLabel(),
    date = getCurrentDateLabel(),
    payload = null,
  } = {}) => {
    return {
      id: createLocalId(),
      type,
      source,
      message,
      time,
      date,
      payload,
    }
  }

  const normalizeTerminalHistoryLog = (log = {}) => {
    const type = log.type || (log.ok === false ? "error" : "report")

    return {
      id: log.id || createLocalId(),
      type,
      source:
        log.source ||
        (type === "client"
          ? "Client"
          : type === "error"
            ? "Error"
            : type === "server"
              ? "Server"
              : "Report"),
      message: String(log.message ?? log.response ?? log.result ?? log.data ?? ""),
      time: log.time || getCurrentTimeLabel(),
      date: log.date || getCurrentDateLabel(),
      payload: log.payload || null,
    }
  }

  /*
   * La marca de la LECTURA, que es lo que identifica un paquete. La
   * precarga y el socket se solapan --el equipo puede reportar mientras
   * se piden las ultimas cincuenta-- asi que sin esto la misma lectura
   * aparece dos veces. Un comando no tiene marca y nunca se descarta:
   * dos "status" seguidos son dos comandos.
   */
  const marcaDeLectura = (log) => {
    const marca = log?.payload?.timestamp

    return marca ? String(marca) : ""
  }

  const sinRepetidas = (logs, yaVistas) => {
    return logs.filter((log) => {
      const marca = marcaDeLectura(log)

      if (!marca) return true
      if (yaVistas.has(marca)) return false

      yaVistas.add(marca)

      return true
    })
  }

  const appendTerminalHistory = (activo, logs = []) => {
    if (!activo || !logs.length) return

    const key = getTerminalHistoryKey(activo)
    const currentHistory = terminalHistoryByActivo.value[key] || []
    const vistas = new Set(currentHistory.map(marcaDeLectura).filter(Boolean))
    const nuevos = sinRepetidas(logs.map(normalizeTerminalHistoryLog), vistas)

    if (!nuevos.length) return

    const nextHistory = [...currentHistory, ...nuevos].slice(-MAX_TERMINAL_HISTORY_PER_ACTIVO)

    terminalHistoryByActivo.value = {
      ...terminalHistoryByActivo.value,
      [key]: nextHistory,
    }
  }

  /*
   * Las lecturas guardadas van ADELANTE y no al final: son mas viejas
   * que lo que ya este en la lista, y la tabla dibuja en orden. Con
   * append, una lectura de hace una hora apareceria despues del pulso
   * que llego recien.
   */
  const precargarHistorial = (activo, logs = []) => {
    if (!activo || !logs.length) return

    const key = getTerminalHistoryKey(activo)
    const currentHistory = terminalHistoryByActivo.value[key] || []
    const vistas = new Set(currentHistory.map(marcaDeLectura).filter(Boolean))
    const nuevos = sinRepetidas(logs.map(normalizeTerminalHistoryLog), vistas)

    if (!nuevos.length) return

    terminalHistoryByActivo.value = {
      ...terminalHistoryByActivo.value,
      [key]: [...nuevos, ...currentHistory].slice(-MAX_TERMINAL_HISTORY_PER_ACTIVO),
    }
  }

  const removeTerminalHistory = (activo) => {
    if (!activo) return

    const key = getTerminalHistoryKey(activo)

    const { [key]: _removedTerminalHistory, ...nextTerminalHistory } = terminalHistoryByActivo.value

    terminalHistoryByActivo.value = nextTerminalHistory
  }

  const formatPulseSpeed = (pulse) => {
    const speed = pulse?.velocidad ?? pulse?.speed

    if (speed === null || speed === undefined || speed === "") return "-"

    const numberSpeed = Number(speed)

    if (!Number.isFinite(numberSpeed)) return String(speed)

    return `${numberSpeed.toFixed(1)} km/h`
  }

  const formatPulseCoordinate = (value) => {
    const numberValue = Number(value)

    if (!Number.isFinite(numberValue)) return "-"

    return numberValue.toFixed(6)
  }

  const createTelemetryPulseLog = (pulse = {}) => {
    const timestamp = pulse.timestamp || pulse.updatedAt || new Date().toISOString()
    const date = new Date(timestamp)
    /*
     * Aca NO va la etiqueta relativa: la terminal es un registro y cada
     * linea ya trae su fecha en una columna aparte, asi que "Ayer" seria
     * perder precision en el unico lugar donde no sobra. Lo que si le
     * faltaba es la zona: sin fijarla, la terminal mostraba la hora del
     * navegador y no la de Chile, y no coincidia con la columna de al lado.
     */
    const completo = Number.isNaN(date.getTime()) ? null : formatLastReportTitle(date)
    const time = completo ? completo.split(" ")[1] : getCurrentTimeLabel()
    const dateLabel = completo ? completo.split(" ")[0] : getCurrentDateLabel()

    const estado = pulse.estado || pulse.status || "sin estado"
    const velocidad = formatPulseSpeed(pulse)
    const lat = formatPulseCoordinate(pulse.lat)
    const lng = formatPulseCoordinate(pulse.lng)

    return createTerminalHistoryLog({
      type: "report",
      source: "RX Pulse",
      time,
      date: dateLabel,
      message: `PULSE ${estado} · ${velocidad} · ${lat}, ${lng}`,
      payload: pulse,
    })
  }

  const appendTelemetryPulses = (batch = []) => {
    if (!showTerminalModal.value || !terminalActivo.value) return
    if (!Array.isArray(batch) || !batch.length) return

    const activeTerminalKey = getTerminalHistoryKey(terminalActivo.value)

    const pulseLogs = batch
      .filter((pulse) => {
        return getTelemetryPulseKey(pulse) === activeTerminalKey
      })
      .map(createTelemetryPulseLog)

    if (!pulseLogs.length) return

    appendTerminalHistory(terminalActivo.value, pulseLogs)
  }

  /*
   * Al abrirlo se piden las ultimas lecturas GUARDADAS y despues se
   * sigue en vivo. Se piden en CADA apertura y no una sola vez: mientras
   * el modal esta cerrado `appendTelemetryPulses` descarta los pulsos,
   * asi que volver a abrirlo media hora despues dejaria un hueco.
   *
   * El modal se abre ANTES de esperar la respuesta. Son 0,155 ms en el
   * servidor, pero una pantalla que no aparece hasta que vuelve una
   * peticion se siente igual de lenta que la que no traia nada.
   */
  const openTerminalModal = async (activo) => {
    if (!activo) return

    terminalActivo.value = activo
    showTerminalModal.value = true

    const key = getTerminalHistoryKey(activo)
    terminalCargando.value = true

    try {
      const { lecturas, ultimoReporte, hayLectura, error } = await traerUltimasLecturas({ activo })

      terminalPrecargaPorActivo.value = {
        ...terminalPrecargaPorActivo.value,
        [key]: { hayLectura, ultimoReporte, fallo: Boolean(error) },
      }

      if (lecturas.length) {
        precargarHistorial(activo, lecturas.map(createTelemetryPulseLog))
      }
    } catch (e) {
      // Nadie espera esta promesa --el modal ya se abrio-- asi que un
      // error que escapara quedaria como un rechazo sin manejar.
      avisarPedido("[terminal] no se pudo precargar:", e)
    } finally {
      // Solo si sigue siendo el mismo equipo: entre la peticion y la
      // respuesta alguien pudo cerrar y abrir otro.
      if (getTerminalHistoryKey(terminalActivo.value) === key) {
        terminalCargando.value = false
      }
    }
  }

  const closeTerminalModal = () => {
    showTerminalModal.value = false
    terminalActivo.value = null
  }

  const handleTerminalCommand = async ({ activo, command, channel, done }) => {
    if (!activo || !command) return

    const commandLog = createTerminalHistoryLog({
      type: "client",
      source: "Client",
      message: command,
    })

    try {
      const terminalEndpoint = import.meta.env.VITE_GPSGATE_TERMINAL_ENDPOINT || ""

      if (!terminalEndpoint) {
        const message = `Endpoint de terminal no configurado. Canal: ${channel || "internet"} | IMEI: ${activo.imei || "-"} | Comando: ${command}`

        done?.({
          ok: false,
          message,
        })

        appendTerminalHistory(activo, [
          commandLog,
          createTerminalHistoryLog({
            type: "error",
            source: "Error",
            message,
          }),
        ])

        return
      }

      const response = await fetch(terminalEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          activoId: activo.id,
          imei: activo.imei,
          command,
          channel: channel || "internet",
        }),
      })

      const contentType = response.headers.get("content-type") || ""
      const data = contentType.includes("application/json")
        ? await response.json().catch(() => ({}))
        : {
            message: await response.text().catch(() => ""),
          }

      const backendHistory = Array.isArray(data.history)
        ? data.history.map(normalizeTerminalHistoryLog)
        : []

      const message =
        data.message ||
        data.response ||
        data.result ||
        (response.ok ? "Comando enviado correctamente." : "No se pudo enviar el comando.")

      done?.({
        ok: response.ok,
        message,
      })

      appendTerminalHistory(activo, [
        commandLog,
        ...(backendHistory.length
          ? backendHistory
          : [
              createTerminalHistoryLog({
                type: response.ok ? "report" : "error",
                source: response.ok ? "Report" : "Error",
                message,
              }),
            ]),
      ])
    } catch (error) {
      const message = error?.message || "Error al enviar comando."

      done?.({
        ok: false,
        message,
      })

      appendTerminalHistory(activo, [
        commandLog,
        createTerminalHistoryLog({
          type: "error",
          source: "Error",
          message,
        }),
      ])
    }
  }

  const terminalPrecarga = computed(() => {
    if (!terminalActivo.value) return null

    return terminalPrecargaPorActivo.value[getTerminalHistoryKey(terminalActivo.value)] || null
  })

  return {
    showTerminalModal,
    terminalActivo,
    terminalHistory,
    terminalCargando,
    terminalPrecarga,
    openTerminalModal,
    closeTerminalModal,
    handleTerminalCommand,
    removeTerminalHistory,
    appendTelemetryPulses,
  }
}

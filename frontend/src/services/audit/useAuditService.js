import { computed, ref } from "vue"

import { asegurarAuditoria, createApiAuditAdapter, recargarAuditoria } from "./apiAuditAdapter.js"

/**
 * Auditoria de la plataforma.
 *
 * Antes esto era una lista en localStorage con registros semilla: la vista
 * mostraba eventos inventados de usuarios y empresas inexistentes, y lo
 * que el propio usuario puede editar desde la consola del navegador no es
 * auditoria. Ahora la lista viene de /api/audit, que es donde el servidor
 * viene registrando logins, altas de usuario y empresa, cambios de
 * geocerca y comandos al equipo.
 *
 * appendAuditLog se conserva porque hay eventos que solo existen en el
 * cliente (guardar o renombrar un espacio de trabajo) y el servidor no
 * tiene endpoint para registrarlos. Se muestran en la sesion actual pero
 * NO se persisten: al recargar quedan solo los del servidor. Fingir que
 * se guardaron seria volver al problema anterior.
 */

const { registros, cargando, error } = createApiAuditAdapter()

/** Eventos de la sesion en curso que el servidor no conoce. */
const registrosLocales = ref([])

const MAX_REGISTROS_LOCALES = 100

const createAuditId = () => {
  return `audit-local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

const normalizeText = (value, fallback = "") => {
  const text = String(value ?? "").trim()

  return text || fallback
}

const normalizeAuditRecord = (entry = {}) => {
  return {
    id: normalizeText(entry.id, createAuditId()),
    timestamp: normalizeText(entry.timestamp, new Date().toISOString()),
    actorId: normalizeText(entry.actorId, "system"),
    actorName: normalizeText(entry.actorName, "Sistema"),
    companyId: normalizeText(entry.companyId, ""),
    companyName: normalizeText(entry.companyName, "Plataforma"),
    module: normalizeText(entry.module, "sistema"),
    action: normalizeText(entry.action, "activity"),
    entityType: normalizeText(entry.entityType, "registro"),
    entityName: normalizeText(entry.entityName, "Sin detalle"),
    status: normalizeText(entry.status, "success"),
    severity: normalizeText(entry.severity, "info"),
    description: normalizeText(entry.description, "Actividad registrada."),
    metadata: entry.metadata && typeof entry.metadata === "object" ? entry.metadata : {},
    // Marca para que quede claro que este no vino del servidor.
    local: true,
  }
}

const auditRecords = computed(() => {
  return [...registrosLocales.value, ...registros.value].sort((primero, segundo) => {
    return String(segundo.timestamp).localeCompare(String(primero.timestamp))
  })
})

export const appendAuditLog = (entry = {}) => {
  const record = normalizeAuditRecord(entry)

  registrosLocales.value = [record, ...registrosLocales.value].slice(0, MAX_REGISTROS_LOCALES)

  return record
}

/** Limpia solo lo local: el registro del servidor no se borra desde aca. */
export const clearAuditLog = () => {
  registrosLocales.value = []
}

export const resetAuditLog = () => {
  registrosLocales.value = []

  return recargarAuditoria()
}

export const useAuditService = () => {
  return {
    auditRecords,
    cargando,
    error,
    cargarAuditoria: asegurarAuditoria,
    recargarAuditoria,
    appendAuditLog,
    clearAuditLog,
    resetAuditLog,
  }
}

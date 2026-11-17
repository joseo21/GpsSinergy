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
 * appendAuditLog se conserva porque lo llaman treinta y tantos lugares,
 * pero desde el 11-11-2026 lo que anota NO se muestra (ver auditRecords).
 * Lo que de verdad hay que auditar se audita en el servidor.
 */

const { registros, llegoAlTope, cargando, error } = createApiAuditAdapter()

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

/*
 * SOLO LO DEL SERVIDOR (11-11-2026). Lo que `appendAuditLog` anota en la
 * sesion no se mezcla mas en la lista: un registro que vive en la memoria
 * del navegador no es auditoria, y casi todo lo que se anotaba ahi el
 * servidor ya lo audita de verdad -- se veia DOS veces, y si el pedido
 * habia fallado, el local decia «se creo» de algo que no existia.
 */
const auditRecords = computed(() => registros.value)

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
    llegoAlTope,
    cargando,
    error,
    cargarAuditoria: asegurarAuditoria,
    recargarAuditoria,
    appendAuditLog,
    clearAuditLog,
    resetAuditLog,
  }
}

/*
 * QUITAR EL ACCESO DE UNA PERSONA A UNA EMPRESA (multiempresa, 23-12-2026):
 * lo que implica, en palabras, para decirlo ANTES de confirmar. Los numeros
 * los cuenta la API (`GET /api/users/{id}/accesos/{empresa}/consecuencias`).
 */

const cuantas = (n, una, varias) => `${n} ${n === 1 ? una : varias}`

export const MOTIVO_ULTIMO_ACCESO = "Es su único acceso: en vez de quitarlo, suspende al usuario."

export const consecuenciasDeQuitar = (empresa, c = {}) => {
  const lineas = [`Deja de ver la flota, los informes y las alertas de «${empresa}» desde ese momento.`]
  const reglas = Number(c.reglas) || 0
  const programaciones = Number(c.programaciones) || 0
  const avisos = Number(c.avisosPorCorreo) || 0

  if (reglas) {
    lineas.push(`Creó ${cuantas(reglas, "regla de alerta", "reglas de alerta")} en esa empresa: ${reglas === 1 ? "sigue funcionando" : "siguen funcionando"}.`)
  }
  if (programaciones) {
    lineas.push(`Programó ${cuantas(programaciones, "informe", "informes")}: ${programaciones === 1 ? "se sigue generando" : "se siguen generando"}.`)
  }
  if (avisos) {
    lineas.push(`Deja de recibir ${cuantas(avisos, "aviso por correo", "avisos por correo")} de esa empresa.`)
  }
  return lineas
}

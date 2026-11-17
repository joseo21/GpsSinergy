import { strict as assert } from "node:assert"
import { test } from "node:test"

import { SECCIONES_DE_CONFIGURACION } from "../../composables/configuracion/useConfiguracionSections.js"
import { rotuloDeContexto, tituloDelModulo } from "./ubicacionActual.js"

test("los nombres de los modulos son los nuestros, no los del diseño de origen", () => {
  assert.equal(tituloDelModulo("AppActivos"), "Flota")
  assert.equal(tituloDelModulo("AppReports"), "Informes")
  assert.equal(tituloDelModulo("Reports"), "Informes")
  assert.equal(tituloDelModulo("AppOffline"), "Sin reporte")
  assert.equal(tituloDelModulo("AppUnreportedPreview"), "Sin reporte", "la vista previa tambien lo dice")
  assert.equal(tituloDelModulo("AppAlertas"), "Alertas")
})

test("cada seccion de configuracion tiene titulo, y la de alertas no se confunde con la bandeja", () => {
  for (const seccion of SECCIONES_DE_CONFIGURACION) {
    const nombre = `AppConfiguracion${seccion.clave[0].toUpperCase()}${seccion.clave.slice(1)}`
    assert.ok(tituloDelModulo(nombre), `sin titulo para ${nombre}`)
  }
  assert.equal(tituloDelModulo("AppConfiguracionAlertas"), "Alertas y reglas")
  assert.notEqual(tituloDelModulo("AppConfiguracionAlertas"), tituloDelModulo("AppAlertas"))
  assert.equal(tituloDelModulo("AppConfiguracionVariables"), "Variables calculadas")
})

test("una ruta desconocida no inventa un titulo", () => {
  assert.equal(tituloDelModulo("NoExiste"), "")
  assert.equal(tituloDelModulo(undefined), "")
})

test("sin empresa, la linea de arriba dice «Vista actual»", () => {
  assert.equal(rotuloDeContexto("Sinergy Interno"), "Sinergy Interno")
  assert.equal(rotuloDeContexto(""), "Vista actual")
  assert.equal(rotuloDeContexto(null), "Vista actual")
})

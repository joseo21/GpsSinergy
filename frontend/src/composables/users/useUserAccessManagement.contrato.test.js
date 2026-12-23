/*
 * LO QUE LA PANTALLA TOMA, EL COMPOSABLE LO DEVUELVE (23-12-2026).
 *
 * `UserManagementView` desestructura `dirtyAccessIds` de
 * `useUserAccessManagement`, que no lo devolvia: quedaba `undefined`, la prop
 * caia en su valor por defecto (`[]`) y la barra «Guardar permisos» no
 * aparecia NUNCA. Los cambios de permisos, rol y alcance se veian aplicados
 * en la pantalla y no habia como guardarlos. Ni el lint ni el build ni las
 * pruebas lo ven: desestructurar una clave que no existe es JavaScript valido.
 */
import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const leer = (ruta) => readFileSync(new URL(ruta, import.meta.url), "utf8")
const claves = (bloque) =>
  bloque
    .split(/[\n,]/)
    .map((l) => l.replace(/\/\/.*$/, "").trim())
    .filter((l) => /^[A-Za-z_$][\w$]*(:\s*[A-Za-z_$][\w$]*)?$/.test(l))
    .map((l) => l.split(":")[0].trim())

test("todo lo que UserManagementView toma de useUserAccessManagement existe", () => {
  const vista = leer("../../views/UserManagementView.vue")
  const fin = vista.indexOf("} = useUserAccessManagement(")
  const ini = vista.lastIndexOf("const {", fin)
  const pedidas = claves(vista.slice(ini + "const {".length, fin))

  const comp = leer("./useUserAccessManagement.js")
  const ret = comp.lastIndexOf("return {")
  const devueltas = new Set(claves(comp.slice(ret + "return {".length, comp.indexOf("}", ret))))

  assert.ok(pedidas.length > 20, `se leyeron ${pedidas.length} claves de la vista`)
  assert.deepEqual(pedidas.filter((k) => !devueltas.has(k)), [])
})

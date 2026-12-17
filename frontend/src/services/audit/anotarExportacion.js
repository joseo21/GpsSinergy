import { pedirAutenticado } from "../auth/apiAuthAdapter.js"
import { avisarPedido } from "../../utils/red/pedidoCortado.js"

/**
 * LAS EXPORTACIONES CON DATOS PERSONALES QUEDAN EN AUDITORÍA (17-12-2026,
 * decisión del usuario): Conductores y la propia Auditoría. El archivo se
 * arma en el navegador y la API no se entera, así que se le avisa DESPUÉS de
 * que el archivo salió: qué pantalla, formato, cuántas filas y con qué
 * filtros. Nunca el archivo ni su contenido.
 *
 * Si el aviso falla, la descarga ya se hizo: se anota en la consola con su
 * causa y no se le muestra un error a quien exportó.
 */
export const anotarExportacion = async ({ companyId = "", modulo, formato, filas, filtros = "" }) => {
  try {
    await pedirAutenticado("/api/audit/exportacion", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        companyId: companyId || null,
        modulo,
        formato,
        filas: Number(filas) || 0,
        filtros: String(filtros || "").slice(0, 500),
      }),
    })
  } catch (e) {
    avisarPedido("[auditoria] no se pudo anotar la exportación:", e, "warn")
  }
}

/**
 * EL VIGILANTE DE IDS CON PREFIJO, para los arneses de navegador
 * (28-10-2026).
 *
 * **Cuarta vez el mismo error.** La API prefija los ids de cuatro
 * recursos --`asset-6`, `geofence-3`, `group-7`, `company-001`-- y el
 * resto los devuelve desnudos; el frontend recibe el prefijado y a veces
 * lo manda de vuelta a una puerta que no lo pela:
 *
 *     22-10  /api/alertas?equipo=asset-6          CERO alertas, SILENCIOSO
 *     27-10  /api/reglas-evento/senales?equipo=   422, dos veces
 *     28-10  objectScopes…itemIds: geofence-3     CERO geocercas, SILENCIOSO
 *
 * Las cuatro fueron un llamador NUEVO, así que una función normalizadora
 * no las evita: `idDeEquipo()` existía desde el 22-10 y el bug del 27-10
 * fue no usarla. El control tiene que mirar lo que SALE.
 *
 * **LA REGLA NO ESTÁ ACÁ**: vive en `src/utils/ids.js`
 * (`idsConPrefijoDeUnaPeticion`), que es la misma que usa el control de
 * la puerta de salida de la aplicación. Tres copias de «qué id puede
 * viajar prefijado» se separan solas, y lo que se separa es el control.
 * El lanzador copia ese archivo al lado de éste.
 */
import { MARCA_DE_AVISO, idsConPrefijoDeUnaPeticion } from "./ids.js"

/**
 * Se cuelga de la página y junta lo que sale. Devuelve
 * `{ hallazgos, resumen() }`.
 *
 * NO FALLA SOLO: quien la usa decide cuándo mirar, porque cada arnés
 * tiene su propio recuento. Lo que garantiza es que no haya que
 * acordarse de revisar cada llamador nuevo.
 */
export const vigilarIdsConPrefijo = (page) => {
  const hallazgos = []
  const vistos = new Set()

  const anotar = (h) => {
    const firma = `${h.donde} ${h.ruta} ${h.campo}=${h.valor}`
    if (vistos.has(firma)) return
    vistos.add(firma)
    hallazgos.push(h)
  }

  /*
   * ── LA CONSOLA ES LA SEÑAL PRINCIPAL, y hay que ver por qué ───────
   *
   * El control de la puerta de salida de la aplicación
   * (`revisarIdDeSalida`) NORMALIZA antes de pedir, así que el cable va
   * limpio: un vigilante que sólo mirara las peticiones no vería NUNCA
   * nada. **Los dos controles no son dos redes independientes sobre el
   * mismo camino: una tapa el agujero de la otra.**
   *
   * Así que lo que se escucha es el AVISO que esa puerta deja, que lleva
   * `MARCA_DE_AVISO`. El arnés corre el bundle de PRODUCCIÓN --donde la
   * puerta registra en vez de tirar-- así que éste es el único lugar
   * donde ese aviso se convierte en una corrida en rojo.
   */
  page.on("console", (msg) => {
    const texto = msg.text()
    if (!texto.includes(MARCA_DE_AVISO)) return
    anotar({ donde: "la puerta avisó", ruta: "", campo: "", valor: texto })
  })

  /*
   * Y EL CABLE ADEMÁS, que cubre otro agujero: un `fetch` que no pase
   * por `pedirAutenticado`. Hoy los únicos directos son a OSRM, a
   * Nominatim y a los assets de marca -- ninguno lleva ids-- así que
   * esto no debería encontrar nada. El día que alguien agregue un
   * `fetch("/api/…")` a mano, lo encuentra.
   */
  page.on("request", (req) => {
    for (const h of idsConPrefijoDeUnaPeticion(req.url(), req.postData() || "")) {
      anotar(h)
    }
  })

  const resumen = () =>
    hallazgos
      .map((h) => (h.ruta
        ? `${h.donde} · ${h.ruta} · ${h.campo} = ${h.valor}`
        : `${h.donde} · ${h.valor}`))
      .join("\n       ")

  return { hallazgos, resumen }
}

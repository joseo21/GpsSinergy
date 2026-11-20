import L from "leaflet"

import {
  colorDeNivel,
  tramoDeLaAlerta,
} from "../../../../utils/activos/itineraryAlertUtils.js"
import { formatearHora } from "../../../../utils/formatoHora.js"
import { isValidLatLng, toLatLng } from "./itineraryGeometry.js"

/**
 * LAS ALERTAS SOBRE EL RECORRIDO.
 *
 * El tramo se dibuja con los puntos que el itinerario YA tiene, cortados
 * por el instante de inicio y de fin de la alerta. No con la posición
 * guardada: serían DOS geometrías para el mismo hecho, y el día que
 * difieran el tramo resaltado quedaría al lado del camino sin que nadie
 * sepa cuál de las dos miente. La posición guardada es el respaldo para
 * cuando la telemetría ya no exista (se archiva a los 90 días), y ahí el
 * trazo va PUNTEADO y lo dice.
 *
 * Va encima del recorrido y debajo de los marcadores de inicio y fin del
 * día, que son los que orientan.
 */

const escapar = (texto) =>
  String(texto ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")

/*
 * LA HORA LA FORMATEA EL HELPER COMPARTIDO, y no es una preferencia de
 * estilo: `formatearHora` fija la zona de CHILE. Formateandola aca con el
 * locale del navegador, un equipo configurado en otra zona mostraria el
 * tramo corrido tres horas respecto del resto del itinerario -- y lo
 * exige `formatoHora.test.js`, que recorre las fuentes buscando las
 * llamadas de formato de hora del navegador -- y las busca por TEXTO, asi
 * que nombrarlas aunque sea en un comentario tambien lo hace fallar.
 */
const hora = (iso) => formatearHora(iso, "-")

const duracion = (segundos) => {
  const s = Math.max(0, Math.round(Number(segundos) || 0))

  if (s < 60) return `${s} s`
  if (s < 3600) return `${Math.floor(s / 60)} min ${s % 60} s`

  return `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`
}

/**
 * El detalle que se abre al hacer clic: regla, cuándo, cuánto duró, la
 * máxima contra su límite, y si alguien la atendió.
 *
 * EL LIMITE DICE DE DONDE SALIO. «límite 90» puede ser el del tipo de
 * vehículo o el que escribió la regla, y para mirar la alerta no es lo
 * mismo: contra un límite propio de 80 un camión a 95 no está
 * incumpliendo la norma, está incumpliendo lo que pidió la empresa.
 */
export const contenidoDeLaAlerta = (alerta, { aproximado = false } = {}) => {
  const d = alerta.detalle || {}
  const color = colorDeNivel(alerta.nivel)
  const atendida = Array.isArray(alerta.atenciones) && alerta.atenciones.length
  const ultima = atendida ? alerta.atenciones[alerta.atenciones.length - 1] : null

  const limite =
    d.limite_kmh == null
      ? ""
      : `${d.limite_kmh} km/h${d.limite_origen === "propio" ? " de la regla" : ""}`

  /*
   * UN EPISODIO INSTANTÁNEO NO TIENE «HASTA» NI «DURACIÓN». Un cruce de
   * geocerca --y «cambia de valor»-- ocurre en UN instante: tres filas
   * diciendo la misma hora y «0 s» se leen como un dato que falta.
   * Lo que sí hay que decir es DÓNDE cruzó, y el nombre de la geocerca
   * viaja copiado en el detalle.
   */
  const instantanea = !(Number(alerta.duracionS) > 0)

  const filas = instantanea
    ? [["Cuándo", hora(alerta.inicio)]]
    : [
        ["Desde", hora(alerta.inicio)],
        ["Hasta", hora(alerta.fin)],
        ["Duración", duracion(alerta.duracionS)],
      ]

  if (d.cruce) {
    const esRuta = d.geofence_tipo === "route"

    filas.push([
      esRuta
        ? d.cruce === "salida" ? "Se salió de" : "Volvió a"
        : d.cruce === "salida" ? "Salió de" : "Entró a",
      d.geofence_nombre || (d.geofence_id ? `geocerca ${d.geofence_id}` : "—"),
    ])
    // LO QUE DECIDE SI HAY QUE IR A MIRAR: cuánto se alejó del eje. La
    // duración ya está arriba, porque una excursión de ruta SÍ dura.
    if (esRuta && d.distancia_eje_m != null) {
      filas.push(["Lejos del eje", `${Math.round(Number(d.distancia_eje_m))} m`])
    }
    if (esRuta && d.abierto) filas.push(["Estado", "sigue fuera del corredor"])
  }
  /*
   * LAS EXPRESIONES DE UNA COMBINADA, una fila por condición y con sus
   * TRES respuestas: «sí», «no» y «sin dato». Son las mismas tres que la
   * bandeja dibuja con un tilde, una cruz y un círculo -- acá no hay
   * iconos, así que se dicen con palabras.
   */
  if (Array.isArray(d.expresiones)) {
    for (const e of d.expresiones) {
      const estado = !("cumple" in e)
        ? "sin dato"
        : e.cumple
          ? e.valor != null ? `sí · ${e.valor}` : "sí"
          : e.valor != null ? `no · ${e.valor}` : "no"
      filas.push([String(e.texto || "condición"), estado])
    }
  }
  if (d.vel_max != null) filas.push(["Máxima", `${Math.round(d.vel_max)} km/h`])
  if (limite) filas.push(["Límite", limite])
  if (d.exceso_max_kmh != null) {
    filas.push(["Sobre el límite", `+${Math.round(d.exceso_max_kmh)} km/h`])
  }

  return `
    <div style="min-width:206px;font-family:inherit">
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
        <span style="background:${color};color:#fff;border-radius:5px;padding:2px 6px;
          font-size:8.5px;font-weight:900;text-transform:uppercase;letter-spacing:0.06em">
          ${escapar(alerta.nivel)}
        </span>
        <span style="background:${atendida ? "#dcfce7" : "#fee2e2"};
          color:${atendida ? "#15803d" : "#b91c1c"};border-radius:5px;padding:2px 6px;
          font-size:8.5px;font-weight:900;text-transform:uppercase;letter-spacing:0.06em">
          ${atendida ? "Atendida" : "Sin atender"}
        </span>
      </div>
      <p style="margin:5px 0 0;font-size:12px;font-weight:900;color:#102372">
        ${escapar(alerta.reglaNombre)}
      </p>
      <p style="margin:1px 0 6px;font-size:10px;font-weight:700;color:#64748b">
        ${escapar(alerta.patente || alerta.equipo || "")}
      </p>
      <table style="width:100%;border-collapse:collapse;font-size:10.5px">
        ${filas
          .map(
            ([k, v]) => `
          <tr>
            <td style="padding:1px 0;color:#64748b;font-weight:700;text-transform:uppercase;
              font-size:8.5px;letter-spacing:0.06em">${escapar(k)}</td>
            <td style="padding:1px 0;text-align:right;font-weight:900;color:#0f172a;
              font-variant-numeric:tabular-nums">${escapar(v)}</td>
          </tr>`,
          )
          .join("")}
      </table>
      ${
        ultima
          ? `<p style="margin:6px 0 0;font-size:10px;font-weight:700;color:#475569">
               ${escapar(ultima.autor)} · ${escapar(ultima.accion)}${
                 ultima.nota ? `: ${escapar(ultima.nota)}` : ""
               }
             </p>`
          : ""
      }
      ${
        aproximado
          ? `<p style="margin:6px 0 0;font-size:9.5px;font-weight:700;color:#b45309">
               Trazo aproximado: la telemetría de este período ya se archivó, así que
               la línea va derecho entre el inicio y el fin.
             </p>`
          : ""
      }
    </div>
  `
}

export function createItineraryAlertsLayer({ getMap, getRenderer, addRouteLayer }) {
  // El marcador de cada alerta, por id: para poder abrir el detalle de la
  // elegida desde la lista sin tener que volver a dibujar.
  let marcadores = new Map()
  // La alerta a la que ya se llevo el mapa. Ver «SE CENTRA UNA VEZ».
  let centradaId = ""

  const limpiar = () => {
    marcadores = new Map()
  }

  /**
   * Dibuja las alertas de un recorrido. `puntos` son los del recorrido ya
   * renderizables, que es con lo que se corta cada tramo.
   */
  const dibujar = ({ alertas = [], puntos = [], elegidaId = "" } = {}) => {
    limpiar()

    if (!alertas.length) return

    alertas.forEach((alerta, indice) => {
      const { puntos: tramo, aproximado } = tramoDeLaAlerta(alerta, puntos)
      const utiles = tramo.filter(isValidLatLng)

      if (!utiles.length) return

      const color = colorDeNivel(alerta.nivel)
      const activa = String(alerta.id) === String(elegidaId)

      if (utiles.length >= 2) {
        const latLngs = utiles.map(toLatLng)

        // El halo blanco primero: sin él, un tramo rojo sobre el trazo
        // navy del recorrido se lee como una sola línea de dos colores.
        /*
          * EL MISMO RENDERER QUE EL RECORRIDO, y no es un detalle: el
          * mapa se crea con `preferCanvas: true`, asi que una polilinea
          * sin renderer explicito va a un CANVAS distinto del SVG donde
          * vive el trazo (`itineraryRenderer`). Son dos elementos del
          * mismo panel, y cual queda encima no lo decide el orden en que
          * se dibujan sino cual se creo primero: el tramo resaltado
          * quedaba DEBAJO del recorrido y no se veia.
          */
        addRouteLayer(
          L.polyline(latLngs, {
            color: "#ffffff",
            weight: activa ? 15 : 12,
            opacity: 0.95,
            lineCap: "round",
            lineJoin: "round",
            interactive: false,
            renderer: getRenderer?.(),
          }),
        )
        addRouteLayer(
          L.polyline(latLngs, {
            color,
            weight: activa ? 8 : 6,
            opacity: 0.95,
            lineCap: "round",
            lineJoin: "round",
            renderer: getRenderer?.(),
            // PUNTEADO CUANDO ES APROXIMADO: la recta entre el inicio y
            // el fin pierde más del 10 % del recorrido en el 4 % de los
            // episodios (medido sobre 2.496), así que no puede dibujarse
            // igual que un trazo real.
            dashArray: aproximado ? "9 7" : null,
          }),
        ).bindTooltip(
          `${escapar(alerta.reglaNombre)} · ${hora(alerta.inicio)}`,
          { direction: "top", className: "sinergy-geofence-tooltip" },
        )
      }

      // EL MARCADOR VA EN EL INICIO. Es donde empezó, que es lo que se
      // mira para entender qué pasó; la máxima se alcanza en el medio y
      // ya va en el detalle.
      const marcador = L.marker(toLatLng(utiles[0]), {
        icon: L.divIcon({
          className: "",
          // La marca de prueba va en el marcador y no en la linea: el
          // trazo de Leaflet es un `<path>` del SVG del renderer y no
          // acepta atributos propios, pero lo que la prueba necesita
          // saber es que la alerta esta DIBUJADA y donde.
          html: `
            <div data-prueba="alerta-mapa-${alerta.id}" style="
              width:${activa ? 30 : 25}px;height:${activa ? 30 : 25}px;border-radius:999px;
              background:${color};color:#fff;border:3px solid #ffffff;
              box-shadow:0 8px 20px rgba(15,23,42,0.3);display:flex;align-items:center;
              justify-content:center;font-size:${activa ? 13 : 11}px;font-weight:900;
              line-height:1">${indice + 1}</div>
          `,
          iconSize: [activa ? 30 : 25, activa ? 30 : 25],
          iconAnchor: [activa ? 15 : 12.5, activa ? 15 : 12.5],
        }),
        zIndexOffset: 880,
      }).bindPopup(contenidoDeLaAlerta(alerta, { aproximado }), {
        className: "sinergy-alerta-popup",
        maxWidth: 260,
        autoPan: false,
      })

      addRouteLayer(marcador)
      marcadores.set(String(alerta.id), marcador)

      // Y el fin, chico y hueco: dice dónde volvió a la norma.
      if (utiles.length >= 2) {
        const fin = utiles[utiles.length - 1]

        addRouteLayer(
          L.circleMarker(toLatLng(fin), {
            radius: 5.5,
            color,
            weight: 3,
            fillColor: "#ffffff",
            fillOpacity: 1,
            interactive: false,
            renderer: getRenderer?.(),
          }),
        )
      }
    })

    // La elegida abre su detalle sola: se la eligió en la lista, así que
    // hay que poder ver de qué se trata sin buscarla en el mapa.
    //
    // SE CENTRA UNA VEZ, al elegirla (20-11-2026). `dibujar` corre en cada
    // `moveend` del mapa, y centrar dispara otro `moveend`: con el centrado
    // en cada redibujo, mover el mapa lo devolvia a la alerta, y si la
    // alerta ya estaba en el centro Leaflet avisa el `moveend` en el acto y
    // el redibujo se llamaba a si mismo hasta «too much recursion». Lo
    // encontro `flota.mjs` al llegar con la alerta ya elegida (Ver
    // recorrido). El globo si se vuelve a abrir: el redibujo lo cierra.
    if (!elegidaId) centradaId = ""

    if (elegidaId) {
      const marcador = marcadores.get(String(elegidaId))
      const mapa = getMap()

      if (marcador && mapa) {
        marcador.openPopup()

        if (centradaId !== String(elegidaId)) {
          centradaId = String(elegidaId)
          mapa.panTo(marcador.getLatLng(), { animate: true, duration: 0.25 })
        }
      }
    }
  }

  return { dibujar, limpiar }
}

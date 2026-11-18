/**
 * LOS TEXTOS Y LOS COLORES DE LA BANDEJA, sin Vue y sin servicios.
 *
 * Vive aparte por lo mismo que `itineraryAlertUtils.js`: la capa del
 * mapa importaba el composable, que importa el servicio, y un ciclo de
 * módulos no falla al construir --falla en el navegador con «can't
 * access lexical declaration before initialization» y deja la pantalla a
 * medio dibujar--. Lo puro no importa nada, así que no puede cerrar un
 * ciclo, y además se prueba con `node --test`.
 */

export const COLORES = {
  critica: "#dc2626",
  advertencia: "#f59e0b",
  informativa: "#2563eb",
}

export const NIVELES = {
  informativa: { rotulo: "Informativa", clase: "bg-[#e0e7ff] text-[#3730a3]" },
  advertencia: { rotulo: "Advertencia", clase: "bg-[#fef3c7] text-[#92400e]" },
  critica: { rotulo: "Crítica", clase: "bg-[#fee2e2] text-[#991b1b]" },
}

export const ACCIONES = {
  vista: { rotulo: "La estoy viendo" },
  contacto: { rotulo: "Llamé al conductor" },
  real: { rotulo: "Era real" },
  falsa: { rotulo: "Falsa alarma" },
}

export const rotuloDeNivel = (nivel) => NIVELES[nivel]?.rotulo || nivel
export const claseDeNivel = (nivel) =>
  NIVELES[nivel]?.clase || "bg-[#f1f5f9] text-slate-500"

/*
 * LOS CORTES DE COLOR DE LA EDAD son los de la tarjeta de variables del
 * mapa, y por lo mismo: una alerta de más de un día sin atender no está
 * contando lo que pasa hoy.
 */
export const claseDeEdad = (segundos) => {
  const s = Number(segundos) || 0

  if (s > 86400) return "bg-[#fee2e2] text-[#991b1b]"
  if (s > 3600) return "bg-[#fef3c7] text-[#92400e]"

  return "bg-[#eef2f7] text-slate-600"
}

export const duracion = (segundos) => {
  const s = Math.max(0, Number(segundos) || 0)

  if (s < 60) return `${s} s`
  if (s < 3600) return `${Math.round(s / 60)} min`

  const h = Math.floor(s / 3600)
  const m = Math.round((s % 3600) / 60)

  return m ? `${h} h ${m} min` : `${h} h`
}

/**
 * CÓMO SE LLAMA EL VEHÍCULO, con `equipo` en el medio.
 *
 * En producción los vehículos no tienen `patente` cargada --el rótulo
 * vive en `nombre`, que llega como `equipo`-- así que sin esto la
 * pantalla diría «165» donde la fila de al lado dice
 * «TFSD45 - 402 - PUERTA».
 */
export const nombreDeEquipo = (x) =>
  x?.patente || x?.equipo || x?.equipoId || ""

/** Lo propio del tipo, desde `detalle`. Sin inventar lo que no vino. */
export const detalleEnPalabras = (a) => {
  const d = a?.detalle || {}

  if (a?.tipo === "exceso_velocidad" && d.vel_max != null) {
    const partes = [`${Math.round(d.vel_max)} km/h`]

    /*
     * DE DÓNDE SALIÓ EL LÍMITE. «límite 90» puede ser el del tipo de
     * vehículo o el que escribió la regla, y para atender la alerta no
     * es lo mismo: contra un límite propio de 80 un camión a 95 no está
     * incumpliendo la norma, está incumpliendo lo que pidió la empresa.
     */
    if (d.limite_kmh != null) {
      partes.push(
        d.limite_origen === "propio"
          ? `límite ${d.limite_kmh} de la regla`
          : `límite ${d.limite_kmh}`,
      )
    }
    if (d.exceso_max_kmh != null) partes.push(`+${Math.round(d.exceso_max_kmh)} km/h`)
    if (d.gravedad) partes.push(d.gravedad)

    return partes.join(" · ")
  }

  /*
   * EL RALENTÍ NO TIENE `detalle`, y no le falta nada: lo propio del
   * episodio es CUÁNTO duró, y eso ya viaja en la fila (`duracionS`,
   * que la pantalla muestra al lado). Lo que la frase agrega es QUÉ
   * pasó, que si no habría que deducirlo del nombre de la regla.
   */
  if (a?.tipo === "ralenti") {
    return `${duracion(a.duracionS)} detenido con el motor encendido`
  }

  /*
   * SIN REPORTAR COPIA UNA SOLA COSA, y es la que cambia la frase: si el
   * episodio había cerrado. `alertas.fin_ts` es NOT NULL, así que un
   * episodio abierto se emite con el instante del barrido, y sin la
   * marca una fila con fin a las 14:05 se lee como un equipo que ya
   * volvió -- justo lo contrario de lo que pasa.
   *
   * Y mientras sigue abierto, la duración de la fila es la que el
   * barrido vio; el número que importa es cuánto lleva AHORA, y eso sale
   * del inicio, que ya viaja. No se corrige la fila: la alerta guarda lo
   * que dijo, y el nocturno la cierra con la duración final.
   */
  if (a?.tipo === "sin_reportar") {
    /*
     * MIENTRAS SIGUE ABIERTO, la duración de la fila es la que el
     * barrido vio y el número que importa es cuánto lleva AHORA. Lo
     * manda el servidor (`silencioS`) y no se resta acá: es la misma
     * regla que `antiguedadS` y `deteccionS` -- restar un instante de la
     * base contra el reloj del navegador da otra cosa en cuanto ese
     * reloj está corrido.
     */
    if (a.detalle?.abierto) {
      return a.silencioS == null
        ? "sigue sin reportar"
        : `sigue sin reportar: ${duracion(a.silencioS)} hasta ahora`
    }

    return `${duracion(a.duracionS)} sin reportar`
  }

  /*
   * UN CRUCE DE GEOCERCA DICE LAS DOS COSAS: qué punta y DÓNDE. Sin el
   * nombre la frase no sirve para nada --«entró a la geocerca 7» no se
   * puede leer-- y sin la punta tampoco: una regla con «entrada y
   * salida» deja dos alertas en el mismo lugar y la fila sería la misma
   * dos veces.
   *
   * EL NOMBRE SE COPIA AL EMITIR y no se busca ahora, que es la misma
   * decisión que el límite y la duración: una geocerca se puede
   * renombrar o borrar, y la alerta es el registro de lo que se avisó.
   * Si igual faltara --una alerta vieja de antes de que el nombre
   * viajara-- se dice el id en vez de inventar un lugar.
   *
   * No lleva duración: el cruce es un instante, así que la pantalla no
   * muestra «0 s» al lado.
   */
  /*
   * UNA COMBINADA DICE CUÁNTAS CONDICIONES SE CUMPLIERON, y la fila de
   * abajo dice CUÁLES. «Se cumplió la regla» obliga a abrir el editor
   * para saber de qué habla, y con «coincidir parte» no alcanza ni con
   * eso: la regla tiene tres condiciones y se cumplió una.
   */
  if (a?.tipo === "combinada" && Array.isArray(d.expresiones)) {
    const cuantas = Number(d.cuantas_cumplen) || 0
    const total = d.expresiones.length
    const cuanto = duracion(a.duracionS)

    if (d.modo === "parte") {
      return `${cuanto} cumpliendo ${cuantas} de las ${total} condiciones`
    }

    return total === 1
      ? `${cuanto} cumpliendo la condición`
      : `${cuanto} cumpliendo las ${total} condiciones`
  }

  if (a?.tipo === "geocerca" && d.cruce) {
    const donde = d.geofence_nombre || (d.geofence_id ? `geocerca ${d.geofence_id}` : "")

    /*
     * UNA RUTA NO SE «ENTRA» NI SE «SALE»: es un corredor, así que el
     * vehículo SE SALE de la ruta --eso es el desvío-- y después VUELVE.
     * Y la frase lleva los dos números de la excursión, que son con los
     * que se decide si hay que ir a mirar: cuánto lleva fuera y cuánto
     * se alejó del eje. Sin ellos, «se salió de la Ruta 3» no dice si
     * fueron veinte metros en una curva o dos kilómetros hace una hora.
     */
    if (d.geofence_tipo === "route") {
      const lejos = d.distancia_eje_m != null
        ? `, a ${Math.round(Number(d.distancia_eje_m))} m del eje`
        : ""

      if (d.cruce === "salida") {
        /*
         * MIENTRAS SIGUE FUERA, la duración de la fila es la que el pase
         * vio y el número que importa es cuánto lleva AHORA. Es la misma
         * forma que «sin reportar»: la mitad de las excursiones medidas
         * duran más de 19 horas, así que esperar la vuelta para avisar
         * sería avisar al día siguiente.
         */
        const cuanto = d.duracion_fuera_s != null
          ? duracion(Number(d.duracion_fuera_s))
          : ""

        if (d.abierto) {
          return cuanto
            ? `sigue fuera de ${donde}: ${cuanto} hasta ahora${lejos}`
            : `sigue fuera de ${donde}${lejos}`
        }

        return cuanto
          ? `se salió de ${donde}: ${cuanto} fuera${lejos}`
          : `se salió de ${donde}${lejos}`
      }

      const cuanto = d.duracion_fuera_s != null
        ? ` después de ${duracion(Number(d.duracion_fuera_s))} fuera`
        : ""

      return `volvió a ${donde}${cuanto}`
    }

    const verbo = d.cruce === "salida" ? "salió de" : "entró a"

    return donde ? `${verbo} ${donde}` : verbo
  }

  return a?.reglaNombre || ""
}

/**
 * LO PEOR DEL GRUPO, que es lo que decide si hay que mirarlo.
 *
 * Un grupo de 68 avisos leves no se mira igual que uno con una de
 * +34 km/h adentro, así que la fila plegada tiene que decir el máximo y
 * no un promedio. Lo que no vino no se inventa: sin `velMaxKmh` la fila
 * se queda con el nombre de la regla.
 */
/**
 * LAS EXPRESIONES DE UNA COMBINADA, con sus TRES respuestas.
 *
 * Tilde, cruz y «sin dato» son tres cosas distintas: una señal que no
 * vino no cumple ni deja de cumplir, y pintarla como cruz afirmaría que
 * se midió y no se cumplió. Por eso el servidor OMITE `cumple` cuando no
 * se sabe, y acá eso se lee como `null` y no como `false`.
 */
export const expresionesDeLaAlerta = (a) => {
  const d = a?.detalle || {}

  if (a?.tipo !== "combinada" || !Array.isArray(d.expresiones)) return []

  return d.expresiones.map((e) => ({
    texto: String(e.texto || ""),
    cumple: "cumple" in e ? Boolean(e.cumple) : null,
    valor: e.valor != null ? e.valor : null,
  }))
}

export const resumenDeGrupo = (g) => {
  if (!g) return ""

  const partes = []

  if (g.velMaxKmh != null) {
    partes.push(`máx ${Math.round(g.velMaxKmh)} km/h`)
    if (g.limiteKmh != null) {
      partes.push(
        g.limiteOrigen === "propio"
          ? `límite ${Math.round(g.limiteKmh)} de la regla`
          : `límite ${Math.round(g.limiteKmh)}`,
      )
    }
    if (g.peorExcesoKmh != null) {
      partes.push(`el peor +${Math.round(g.peorExcesoKmh)} km/h`)
    }
  }

  if (g.duracionTotalS) partes.push(`${duracion(g.duracionTotalS)} en total`)

  return partes.join(" · ") || g.reglaNombre || ""
}

/** «68 avisos», «1 aviso»: el singular importa porque se lee mil veces. */
export const cuantosAvisos = (n) => {
  const c = Math.max(0, Number(n) || 0)

  return c === 1 ? "1 aviso" : `${c} avisos`
}

/**
 * QUÉ SE VA A ATENDER, en palabras, antes de apretar.
 *
 * Es la única barrera de una acción que escribe sobre mil filas: el
 * botón no puede decir «Registrar» cuando lo que hace es cerrar 1.070
 * alertas. Dice cuántas y de dónde salieron.
 */
export const queSeVaAAtender = (destino) => {
  if (!destino) return ""

  if (destino.tipo === "una") {
    return `1 alerta de ${nombreDeEquipo(destino.alerta)}`
  }
  if (destino.tipo === "ids") {
    const n = destino.ids?.length || 0

    return n === 1 ? "1 alerta marcada" : `${n} alertas marcadas`
  }
  if (destino.tipo === "grupo") {
    return `${cuantosAvisos(destino.grupo?.pendientes)} de `
      + `${nombreDeEquipo(destino.grupo)} del ${destino.grupo?.dia || ""}`
  }
  if (destino.tipo === "filtro") {
    return `TODAS las del filtro: ${cuantosAvisos(destino.cuantas)}`
  }

  return ""
}

/**
 * QUE DICE CADA PESTAÑA CUANDO ESTA VACIA.
 *
 * Decía lo mismo en las cinco: «las alertas las emiten las reglas
 * activas; si no hay ninguna configurada, no hay nada que avisar
 * todavía». Con una regla activa y emitiendo, «Atendidas» vacía mandaba
 * a configurar algo que ya estaba configurado -- o sea que el único
 * texto que la pantalla daba era falso justo cuando todo funcionaba.
 *
 * SIN REGLAS ACTIVAS ES OTRA COSA Y VA PRIMERO: ahí la bandeja vacía no
 * es un estado de la operación, es que falta configurar. Cuántas reglas
 * activas hay lo dice el servidor (`resumen.reglasActivas`): la bandeja
 * no lo puede saber mirando sus propias filas.
 *
 * NO SE HABLA DE «ESTE PERÍODO» porque la bandeja NO tiene filtro de
 * período: lo único que acota es el vehículo. Nombrar un período que no
 * existe sería inventarle un alcance al vacío.
 */
export const vacioDeLaBandeja = ({ filtro, reglasActivas, unVehiculo } = {}) => {
  const deEsteVehiculo = unVehiculo ? " de este vehículo" : ""

  if (!reglasActivas) {
    return {
      titulo: "No hay reglas activas",
      detalle: "Las alertas las emiten las reglas activas. Mientras no haya "
        + "ninguna, no hay nada que avisar.",
      conBotonDeReglas: true,
    }
  }

  if (filtro === "cerrada") {
    return {
      titulo: `No hay alertas atendidas${deEsteVehiculo}`,
      detalle: "Acá quedan las que alguien ya revisó, con quién fue, qué hizo "
        + "y qué anotó.",
      conBotonDeReglas: false,
    }
  }

  if (filtro === "sin_atender") {
    return {
      titulo: `No hay alertas sin atender${deEsteVehiculo}`,
      detalle: "Las que había están en curso o ya se cerraron.",
      conBotonDeReglas: false,
    }
  }

  if (filtro === "en_curso") {
    return {
      titulo: `No hay alertas en curso${deEsteVehiculo}`,
      detalle: "Ninguna quedó a medio atender: las que alguien está viendo aparecen acá.",
      conBotonDeReglas: false,
    }
  }

  if (filtro === "historicas") {
    return {
      titulo: `No hay alertas históricas${deEsteVehiculo}`,
      detalle: "Se calculan hacia atrás al pedir «aplicar también a datos "
        + "anteriores» en una regla, y no piden atención: son una lectura del "
        + "pasado.",
      conBotonDeReglas: false,
    }
  }

  if (filtro === "") {
    return {
      titulo: `No hay ninguna alerta${deEsteVehiculo}`,
      detalle: "Ni pendientes ni atendidas: las reglas activas todavía no "
        + "dispararon.",
      conBotonDeReglas: false,
    }
  }

  return {
    titulo: `No hay alertas pendientes${deEsteVehiculo}`,
    detalle: "Nada por atender ahora mismo.",
    conBotonDeReglas: false,
  }
}

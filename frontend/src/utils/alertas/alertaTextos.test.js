import assert from "node:assert/strict"
import test from "node:test"

import {
  claseDeEdad,
  cuantosAvisos,
  detalleEnPalabras,
  duracion,
  expresionesDeLaAlerta,
  nombreDeEquipo,
  queSeVaAAtender,
  resumenDeGrupo,
  vacioDeLaBandeja,
} from "./alertaTextos.js"
import { formatearDia } from "../formatoHora.js"

test("el detalle dice de dónde salió el límite", () => {
  const delTipo = {
    tipo: "exceso_velocidad",
    detalle: { vel_max: 111, limite_kmh: 90, limite_origen: "tipo", exceso_max_kmh: 21,
               gravedad: "grave" },
  }
  const propio = {
    tipo: "exceso_velocidad",
    detalle: { vel_max: 111, limite_kmh: 100, limite_origen: "propio",
               exceso_max_kmh: 11, gravedad: "moderado" },
  }

  assert.equal(detalleEnPalabras(delTipo), "111 km/h · límite 90 · +21 km/h · grave")
  // Contra un límite propio de 100 un camión a 111 no está incumpliendo
  // la norma, está incumpliendo lo que pidió la empresa.
  assert.equal(detalleEnPalabras(propio),
    "111 km/h · límite 100 de la regla · +11 km/h · moderado")
})

test("sin detalle cae en el nombre de la regla y no inventa números", () => {
  assert.equal(detalleEnPalabras({ tipo: "senal_umbral", reglaNombre: "Corte de alimentación" }),
    "Corte de alimentación")
  assert.equal(detalleEnPalabras({ tipo: "exceso_velocidad", detalle: {}, reglaNombre: "R" }), "R")
  assert.equal(detalleEnPalabras(null), "")
})

test("el vehículo se nombra con `equipo` en el medio", () => {
  // En producción los vehículos no tienen `patente` cargada: el rótulo
  // vive en `nombre`, que llega como `equipo`.
  assert.equal(nombreDeEquipo({ equipoId: "165", equipo: "TFSD45 - 402 - PUERTA" }),
    "TFSD45 - 402 - PUERTA")
  assert.equal(nombreDeEquipo({ equipoId: "165", patente: "ABCD11", equipo: "x" }), "ABCD11")
  assert.equal(nombreDeEquipo({ equipoId: "165" }), "165")
})

test("el resumen del grupo dice LO PEOR, no un promedio", () => {
  const g = {
    cuantas: 68, velMaxKmh: 134, limiteKmh: 100, limiteOrigen: "propio",
    peorExcesoKmh: 34, duracionTotalS: 3720,
  }

  assert.equal(resumenDeGrupo(g),
    "máx 134 km/h · límite 100 de la regla · el peor +34 km/h · 1 h 2 min en total")
  // Lo que no vino no se inventa.
  assert.equal(resumenDeGrupo({ cuantas: 3, reglaNombre: "Puerta abierta" }), "Puerta abierta")
})

test("el singular importa porque se lee mil veces", () => {
  assert.equal(cuantosAvisos(1), "1 aviso")
  assert.equal(cuantosAvisos(68), "68 avisos")
  assert.equal(cuantosAvisos(0), "0 avisos")
})

test("la duración se lee en la unidad que corresponde", () => {
  assert.equal(duracion(45), "45 s")
  assert.equal(duracion(90), "2 min")
  assert.equal(duracion(3720), "1 h 2 min")
  assert.equal(duracion(7200), "2 h")
  assert.equal(duracion(null), "0 s")
})

test("el color de la edad usa los cortes de una hora y un día", () => {
  assert.match(claseDeEdad(30), /eef2f7/)
  assert.match(claseDeEdad(3601), /fef3c7/)
  assert.match(claseDeEdad(86401), /fee2e2/)
})

test("ANTES DE ESCRIBIR SOBRE MIL FILAS, el panel dice cuántas son", () => {
  // Es la única barrera de la atención masiva: el botón no puede decir
  // «Registrar» cuando lo que hace es cerrar 1.070 alertas.
  assert.equal(queSeVaAAtender({ tipo: "filtro", cuantas: 1070 }),
    "TODAS las del filtro: 1070 avisos")
  assert.equal(queSeVaAAtender({ tipo: "ids", ids: [1, 2, 3] }), "3 alertas marcadas")
  assert.equal(queSeVaAAtender({ tipo: "ids", ids: [1] }), "1 alerta marcada")
  assert.equal(
    queSeVaAAtender({ tipo: "grupo", grupo: { pendientes: 68, equipo: "TFSD45", dia: "2026-10-21" } }),
    "68 avisos de TFSD45 del 2026-10-21")
  assert.equal(queSeVaAAtender(null), "")
})

test("UN DÍA DE LA BASE NO PASA POR `new Date()`", () => {
  // `new Date("2026-10-21")` es medianoche UTC, que en Chile es el día
  // anterior a las 21:00: formatearlo así corre todo el almanaque.
  assert.equal(formatearDia("2026-10-21"), "21-10-2026")
  assert.equal(formatearDia("2026-01-01"), "01-01-2026")
  assert.equal(formatearDia(""), "-")
  assert.equal(formatearDia(null, "—"), "—")
  assert.equal(formatearDia("no es una fecha"), "no es una fecha")
})

test("CADA PESTAÑA VACÍA DICE LO SUYO, y «Atendidas» no manda a configurar reglas", () => {
  // El defecto, visto el 23-10-2026: con una regla activa y emitiendo,
  // «Atendidas» vacía decía «si no hay ninguna regla configurada no hay
  // nada que avisar». O sea que el único texto que daba era falso justo
  // cuando todo funcionaba.
  const atendidas = vacioDeLaBandeja({ filtro: "cerrada", reglasActivas: 1 })

  assert.equal(atendidas.titulo, "No hay alertas atendidas")
  assert.equal(atendidas.conBotonDeReglas, false)
  assert.ok(!/regla/i.test(atendidas.detalle))
})

test("sin reglas activas el vacío dice ESO, y va primero", () => {
  for (const filtro of ["pendientes", "sin_atender", "cerrada", "", "historicas"]) {
    const v = vacioDeLaBandeja({ filtro, reglasActivas: 0 })

    assert.equal(v.titulo, "No hay reglas activas")
    assert.equal(v.conBotonDeReglas, true)
  }
})

test("y las otras cuatro pestañas dicen cada una la suya", () => {
  const titulo = (filtro) =>
    vacioDeLaBandeja({ filtro, reglasActivas: 2 }).titulo

  assert.equal(titulo("pendientes"), "No hay alertas pendientes")
  assert.equal(titulo("sin_atender"), "No hay alertas sin atender")
  assert.equal(titulo("historicas"), "No hay alertas históricas")
  assert.equal(titulo(""), "No hay ninguna alerta")

  // «En curso» es la pestaña de su bandeja (18-11-2026).
  assert.equal(titulo("en_curso"), "No hay alertas en curso")

  // Los seis títulos son DISTINTOS: con un texto compartido, el de
  // «Atendidas» volvería a decir lo que no corresponde.
  const todos = ["pendientes", "sin_atender", "en_curso", "cerrada", "", "historicas"].map(titulo)
  assert.equal(new Set(todos).size, 6)
})

test("con el filtro de un vehículo, el vacío lo dice; y NUNCA habla de un período", () => {
  const v = vacioDeLaBandeja({ filtro: "cerrada", reglasActivas: 1, unVehiculo: true })

  assert.equal(v.titulo, "No hay alertas atendidas de este vehículo")

  // La bandeja NO tiene filtro de período: lo único que acota es el
  // vehículo. Nombrar un período que no existe sería inventarle un
  // alcance al vacío.
  for (const filtro of ["pendientes", "sin_atender", "cerrada", "", "historicas"]) {
    const texto = JSON.stringify(vacioDeLaBandeja({ filtro, reglasActivas: 1 }))

    assert.ok(!/per[íi]odo/i.test(texto), `«${filtro}» no habla de un período`)
  }
})

test("una alerta de ralentí dice QUÉ pasó, que no está en el detalle", () => {
  // El ralentí no tiene `detalle`: lo propio del episodio es cuánto
  // duró, y eso ya viaja en la fila. Sin esta frase habría que deducir
  // qué pasó del nombre de la regla, que lo escribe una persona.
  assert.equal(
    detalleEnPalabras({ tipo: "ralenti", duracionS: 3720, reglaNombre: "Ralentí" }),
    "1 h 2 min detenido con el motor encendido")
  assert.equal(
    detalleEnPalabras({ tipo: "ralenti", duracionS: 420 }),
    "7 min detenido con el motor encendido")
})

/*
 * SIN REPORTAR: UN EPISODIO ABIERTO NO DICE LO MISMO QUE UNO CERRADO.
 *
 * `alertas.fin_ts` es NOT NULL, así que un episodio que sigue abierto se
 * emite con el instante del barrido. Sin distinguirlo, una fila con fin a
 * las 14:05 se lee como un equipo que YA VOLVIÓ, que es exactamente lo
 * contrario de lo que pasa -- y es el aviso que alguien va a atender.
 *
 * Y los segundos del silencio los manda el SERVIDOR (`silencioS`): esta
 * prueba fija que no se resten acá, porque restar un instante de la base
 * contra el reloj del navegador da otra cosa en cuanto ese reloj está
 * corrido. Es la misma regla que `antiguedadS` y `deteccionS`.
 */
test("un silencio abierto dice que sigue, y uno cerrado cuánto duró", () => {
  const abierta = {
    tipo: "sin_reportar",
    duracionS: 1800,
    silencioS: 270000,
    detalle: { abierto: true },
    reglaNombre: "Sin reportar 6 h",
  }

  const texto = detalleEnPalabras(abierta)

  assert.match(texto, /sigue sin reportar/, `no dice que sigue: «${texto}»`)
  assert.doesNotMatch(
    texto,
    /^30 min/,
    "no puede empezar con la duración de la fila: esa es la que vio el barrido",
  )

  const cerrada = {
    tipo: "sin_reportar",
    duracionS: 7200,
    silencioS: null,
    detalle: { abierto: false },
  }

  assert.match(detalleEnPalabras(cerrada), /sin reportar/)
  assert.doesNotMatch(detalleEnPalabras(cerrada), /sigue/)
})

test("sin los segundos del servidor no se inventa un número", () => {
  const texto = detalleEnPalabras({
    tipo: "sin_reportar",
    duracionS: 1800,
    detalle: { abierto: true },
  })

  assert.equal(texto, "sigue sin reportar", `inventó un número: «${texto}»`)
})

/*
 * UN CRUCE DICE LA PUNTA Y EL LUGAR.
 *
 * Es el primer tipo cuya frase NO se puede armar con la duración: un
 * cruce es un instante. Lo único que la hace legible es el NOMBRE de la
 * geocerca, y ese nombre viaja copiado en el detalle porque la geocerca
 * se puede renombrar o borrar después.
 */
test("un cruce de geocerca dice la punta y el lugar, con el nombre copiado", () => {
  const entrada = detalleEnPalabras({
    tipo: "geocerca",
    reglaNombre: "Llegada a bodega",
    detalle: { cruce: "entrada", geofence_id: 4, geofence_nombre: "Bodega Temuco" },
  })
  const salida = detalleEnPalabras({
    tipo: "geocerca",
    reglaNombre: "Llegada a bodega",
    detalle: { cruce: "salida", geofence_id: 4, geofence_nombre: "Bodega Temuco" },
  })

  assert.equal(entrada, "entró a Bodega Temuco")
  assert.equal(salida, "salió de Bodega Temuco")
  assert.notEqual(entrada, salida, "las dos puntas no pueden leerse igual")
})

test("sin el nombre guardado se dice el id, no se inventa un lugar", () => {
  assert.equal(
    detalleEnPalabras({
      tipo: "geocerca",
      reglaNombre: "Llegada a bodega",
      detalle: { cruce: "entrada", geofence_id: 7 },
    }),
    "entró a geocerca 7",
  )
})

/*
 * UNA RUTA ES UN CORREDOR, Y SE DICE DISTINTO.
 *
 * De un área se entra y se sale; de una ruta el vehículo SE SALE --el
 * desvío-- y después vuelve. Y la frase lleva los dos números con que se
 * decide si hay que ir a mirar: cuánto lleva fuera y cuánto se alejó.
 */
test("un desvío de ruta dice cuánto lleva fuera y cuánto se alejó", () => {
  const abierta = detalleEnPalabras({
    tipo: "geocerca",
    reglaNombre: "Desvío Ruta 3",
    detalle: {
      cruce: "salida", geofence_nombre: "Ruta 3", geofence_tipo: "route",
      duracion_fuera_s: 2400, distancia_eje_m: 1240, abierto: true,
    },
  })

  assert.match(abierta, /sigue fuera de Ruta 3/)
  assert.match(abierta, /40 min/)
  assert.match(abierta, /1240 m del eje/)
})

test("una excursión terminada se lee en pasado, y la vuelta dice cuánto duró", () => {
  const cerrada = detalleEnPalabras({
    tipo: "geocerca",
    reglaNombre: "Desvío Ruta 3",
    detalle: {
      cruce: "salida", geofence_nombre: "Ruta 3", geofence_tipo: "route",
      duracion_fuera_s: 2400, distancia_eje_m: 1240, abierto: false,
    },
  })
  const vuelta = detalleEnPalabras({
    tipo: "geocerca",
    reglaNombre: "Desvío Ruta 3",
    detalle: {
      cruce: "entrada", geofence_nombre: "Ruta 3", geofence_tipo: "route",
      duracion_fuera_s: 2400, distancia_eje_m: 1240, abierto: false,
    },
  })

  assert.match(cerrada, /se salió de Ruta 3/)
  assert.ok(!/sigue/.test(cerrada), "una excursión terminada no «sigue»")
  assert.match(vuelta, /volvió a Ruta 3/)
  assert.match(vuelta, /40 min/)
})

test("un área sigue diciendo entró y salió, sin hablar de ejes", () => {
  const area = detalleEnPalabras({
    tipo: "geocerca",
    reglaNombre: "Bodega",
    detalle: { cruce: "salida", geofence_nombre: "Bodega Temuco", geofence_tipo: "circle" },
  })

  assert.equal(area, "salió de Bodega Temuco")
})

/*
 * UNA COMBINADA: cuántas se cumplieron, y las TRES respuestas.
 *
 * Es el primer tipo cuya alerta no se puede leer sin decir QUÉ se
 * cumplió: con «coincidir parte» la regla tiene tres condiciones y se
 * cumplió una.
 */
test("una combinada dice cuántas condiciones se cumplieron", () => {
  const todo = detalleEnPalabras({
    tipo: "combinada",
    duracionS: 720,
    reglaNombre: "Detenido dentro de la bodega",
    detalle: {
      modo: "todo", cuantas_cumplen: 3,
      expresiones: [
        { texto: "Velocidad menor que 3 km/h", cumple: true, valor: 0 },
        { texto: "dentro de Bodega Temuco", cumple: true },
        { texto: "Entrada digital 2 igual a 0", cumple: true, valor: 0 },
      ],
    },
  })
  const parte = detalleEnPalabras({
    tipo: "combinada",
    duracionS: 180,
    reglaNombre: "Algo anda mal",
    detalle: {
      modo: "parte", cuantas_cumplen: 1,
      expresiones: [
        { texto: "Voltaje externo menor que 1000 cV", cumple: true, valor: 980 },
        { texto: "Batería del equipo menor que 350 cV", cumple: false, valor: 404 },
        { texto: "Corte de alimentación igual a 1" },
      ],
    },
  })

  assert.match(todo, /12 min cumpliendo las 3 condiciones/)
  assert.match(parte, /3 min cumpliendo 1 de las 3 condiciones/)
})

test("las tres respuestas de una expresión se distinguen: sí, no y sin dato", () => {
  const filas = expresionesDeLaAlerta({
    tipo: "combinada",
    detalle: {
      modo: "parte", cuantas_cumplen: 1,
      expresiones: [
        { texto: "a", cumple: true, valor: 980 },
        { texto: "b", cumple: false, valor: 404 },
        { texto: "c" },
      ],
    },
  })

  assert.deepEqual(filas.map((f) => f.cumple), [true, false, null])
  assert.equal(filas[2].valor, null, "la que no vino no trae valor")
  assert.deepEqual(expresionesDeLaAlerta({ tipo: "ralenti" }), [],
    "y un tipo que no es combinada no tiene expresiones")
})

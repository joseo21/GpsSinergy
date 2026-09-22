/**
 * Que rendimiento es creible para cada tipo de vehiculo.
 *
 * Esto es CONFIGURACION, no calculo: son los numeros que alguien va a
 * querer ajustar cuando entre una flota distinta -- camiones mineros,
 * buses urbanos, motos -- sin tocar la logica que los usa. Por eso vive
 * en su propio archivo y no adentro del modelo.
 *
 * Se usa para elegir entre las dos variables de consumo cuando no
 * coinciden: la que da un rendimiento dentro del rango gana. NO se usa
 * para ocultar ni corregir un dato; si ninguna cierra, el informe muestra
 * el numero igual y avisa.
 *
 * `kmPorLitro` para lo que se mueve. `litrosPorHora` para maquinaria, que
 * trabaja parada: una retroexcavadora puede gastar cuarenta litros sin
 * recorrer un metro, asi que medirla en km/L no dice nada.
 */

export const RANGOS_DE_RENDIMIENTO = {
  car: { kmPorLitro: [8, 20] },
  pickup: { kmPorLitro: [7, 14] },
  truck: { kmPorLitro: [2, 5] },
  bus: { kmPorLitro: [2, 4] },
  van: { kmPorLitro: [5, 12] },
  motorcycle: { kmPorLitro: [20, 45] },
  machinery: { litrosPorHora: [2, 40] },
  trailer: { kmPorLitro: [2, 5] },
}

/*
 * Sin tipo cargado no se puede decir que es creible y que no. El rango
 * ancho abarca de una moto a un camion: solo descarta lo absurdo, que es
 * mejor que descartar un dato bueno por no saber que vehiculo es.
 */
export const RANGO_POR_DEFECTO = { kmPorLitro: [1, 50] }

/**
 * Cuantos kilometros hacen falta para que el rendimiento signifique algo.
 *
 * `can_total_fuel_used` sube de a 0,5 L. En dos kilometros, un escalon de
 * mas o de menos cambia el rendimiento a la mitad o al doble, asi que por
 * debajo de este umbral no se evalua credibilidad: se informa y listo.
 */
export const KM_MINIMOS_PARA_EVALUAR = 20

export const rangoDeRendimiento = (assetType) => {
  return RANGOS_DE_RENDIMIENTO[String(assetType || "").trim()] || RANGO_POR_DEFECTO
}

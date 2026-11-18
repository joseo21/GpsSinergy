/*
 * LAS 16 REGIONES DE CHILE, con el nombre con que las guarda la API
 * (`empresas.REGIONES`, 0068). Son las sugerencias del campo «Región» de una
 * empresa; la API acepta tambien como se escriben de verdad («RM», «Region
 * del Maule») y las guarda con este nombre, para que el filtro no tenga dos
 * versiones de la misma region.
 */
export const REGIONES = [
  "Arica y Parinacota", "Tarapacá", "Antofagasta", "Atacama", "Coquimbo",
  "Valparaíso", "Metropolitana de Santiago", "O'Higgins", "Maule", "Ñuble",
  "Biobío", "La Araucanía", "Los Ríos", "Los Lagos", "Aysén", "Magallanes",
]

export const REGIONES = [
  'Biobío',
  'Ñuble',
  'La Araucanía',
  'Los Ríos',
  'Los Lagos',
  'Aysén',
] as const

export type Region = (typeof REGIONES)[number]

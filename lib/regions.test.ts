import { describe, it, expect } from 'vitest'
import { REGIONES } from './regions'

describe('REGIONES', () => {
  it('lists exactly the 6 CAJ Biobío regions in the required order', () => {
    expect(REGIONES).toEqual([
      'Biobío',
      'Ñuble',
      'La Araucanía',
      'Los Ríos',
      'Los Lagos',
      'Aysén',
    ])
  })
})

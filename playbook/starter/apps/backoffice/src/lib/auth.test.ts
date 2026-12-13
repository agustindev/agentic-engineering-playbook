import { describe, expect, it } from 'vitest'
import { safeRedirect } from './auth'

describe('safeRedirect: a dónde volver después del login', () => {
  it.each(['/tareas', '/tareas?estado=hecha', '/tareas/1#detalle'])('acepta un path de la app: %s', (path) => {
    expect(safeRedirect(path)).toBe(path)
  })

  it.each([
    'https://otro.example.com/',
    '//otro.example.com',
    '/\\otro.example.com',
    '/\t/otro.example.com',
    'javascript:alert(1)',
    'tareas',
    '',
    undefined,
    ['/tareas'],
  ])('rechaza lo que no es un path de la app (redirect abierto): %j', (value) => {
    expect(safeRedirect(value)).toBe('/')
  })
})

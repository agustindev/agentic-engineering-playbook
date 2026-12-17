import { describe, expect, it } from 'vitest'
import { safeRedirect } from './auth'

// '/tareas' is the visible URL of the tasks screen.
describe('safeRedirect: where to go back after login', () => {
  it.each(['/tareas', '/tareas?estado=hecha', '/tareas/1#detalle'])('accepts an app path: %s', (path) => {
    expect(safeRedirect(path)).toBe(path)
  })

  it.each([
    'https://other.example.com/',
    '//other.example.com',
    '/\\other.example.com',
    '/\t/other.example.com',
    'javascript:alert(1)',
    'tareas',
    '',
    undefined,
    ['/tareas'],
  ])('rejects anything that is not an app path (open redirect): %j', (value) => {
    expect(safeRedirect(value)).toBe('/')
  })
})

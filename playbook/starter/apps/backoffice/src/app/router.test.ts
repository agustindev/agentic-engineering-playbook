import { computed, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Estado de sesión simulado: el guard del router solo lee `ensureSession` y `mustChangePassword`.
const sesion = ref(true)
const marca = ref(false)
const requirePasswordChange = vi.fn(() => {
  marca.value = true
})

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useAuth: () => ({
    ensureSession: async () => sesion.value,
    mustChangePassword: computed(() => marca.value),
    requirePasswordChange,
    forget: vi.fn(),
  }),
}))

const { router } = await import('./router')
const { api } = await import('@/lib/api')

beforeEach(async () => {
  sesion.value = true
  marca.value = false
  await router.push('/login')
})

describe('guard del router', () => {
  it('sin sesión: al login, con la pantalla pedida para volver', async () => {
    sesion.value = false
    await router.push('/tareas')
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe('/tareas')
  })

  it('con sesión y sin cambio pendiente: deja pasar', async () => {
    await router.push('/tareas')
    expect(router.currentRoute.value.name).toBe('tareas')
  })

  it('con el cambio de contraseña pendiente: lleva a la pantalla de cambio y no deja ir a otra', async () => {
    marca.value = true
    await router.push('/tareas')
    expect(router.currentRoute.value.name).toBe('cambiar-contrasena')
    expect(router.currentRoute.value.query.redirect).toBe('/tareas')
    await router.push('/')
    expect(router.currentRoute.value.name).toBe('cambiar-contrasena')
  })

  it('después del cambio, la navegación sigue normal', async () => {
    marca.value = true
    await router.push('/tareas')
    marca.value = false
    await router.push('/tareas')
    expect(router.currentRoute.value.name).toBe('tareas')
  })

  it('un 403 password_change_required en medio del uso lleva a la pantalla de cambio', async () => {
    await router.push('/tareas')
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) =>
      String(input).endsWith('/v1/auth/token')
        ? Response.json({ token: 'jwt' })
        : Response.json({ error: { code: 'password_change_required', message: 'x' } }, { status: 403 }),
    )
    await api.get('/v1/tareas').catch(() => undefined)
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('cambiar-contrasena'))
    expect(requirePasswordChange).toHaveBeenCalled()
    expect(router.currentRoute.value.query.redirect).toBe('/tareas')
    vi.restoreAllMocks()
  })
})

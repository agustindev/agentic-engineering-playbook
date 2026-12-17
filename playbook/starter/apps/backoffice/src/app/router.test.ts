import { computed, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Fake session state: the router guard only reads `ensureSession` and `mustChangePassword`.
const session = ref(true)
const flag = ref(false)
const requirePasswordChange = vi.fn(() => {
  flag.value = true
})

vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useAuth: () => ({
    ensureSession: async () => session.value,
    mustChangePassword: computed(() => flag.value),
    requirePasswordChange,
    forget: vi.fn(),
  }),
}))

const { router } = await import('./router')
const { api } = await import('@/lib/api')

beforeEach(async () => {
  session.value = true
  flag.value = false
  await router.push('/login')
})

// '/tareas' is the visible URL of the tasks screen; its route name is 'tasks'.
describe('router guard', () => {
  it('without a session: to the login, with the requested screen to come back to', async () => {
    session.value = false
    await router.push('/tareas')
    expect(router.currentRoute.value.name).toBe('login')
    expect(router.currentRoute.value.query.redirect).toBe('/tareas')
  })

  it('with a session and no pending change: lets it through', async () => {
    await router.push('/tareas')
    expect(router.currentRoute.value.name).toBe('tasks')
  })

  it('with a pending password change: goes to the change screen and blocks any other', async () => {
    flag.value = true
    await router.push('/tareas')
    expect(router.currentRoute.value.name).toBe('change-password')
    expect(router.currentRoute.value.query.redirect).toBe('/tareas')
    await router.push('/')
    expect(router.currentRoute.value.name).toBe('change-password')
  })

  it('after the change, navigation goes back to normal', async () => {
    flag.value = true
    await router.push('/tareas')
    flag.value = false
    await router.push('/tareas')
    expect(router.currentRoute.value.name).toBe('tasks')
  })

  it('a 403 password_change_required mid-use goes to the change screen', async () => {
    await router.push('/tareas')
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) =>
      String(input).endsWith('/v1/auth/token')
        ? Response.json({ token: 'jwt' })
        : Response.json({ error: { code: 'password_change_required', message: 'x' } }, { status: 403 }),
    )
    await api.get('/v1/tasks').catch(() => undefined)
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('change-password'))
    expect(requirePasswordChange).toHaveBeenCalled()
    expect(router.currentRoute.value.query.redirect).toBe('/tareas')
    vi.restoreAllMocks()
  })
})

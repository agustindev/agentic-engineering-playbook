import { flushPromises, mount } from '@vue/test-utils'
import { computed } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import ChangePasswordPage from './ChangePasswordPage.vue'

const changePassword = vi.fn()

// The session is mocked: this tests the screen (validation, errors and redirect back), not the API client.
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useAuth: () => ({ mustChangePassword: computed(() => true), changePassword }),
}))

async function mountPage(redirect = '/tareas?estado=hecha') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<p>inicio</p>' } },
      { path: '/tareas', component: { template: '<p>tareas</p>' } },
      { path: '/cambiar-contrasena', name: 'change-password', component: ChangePasswordPage },
    ],
  })
  await router.push({ name: 'change-password', query: { redirect } })
  const wrapper = mount(ChangePasswordPage, { global: { plugins: [router] } })
  return { wrapper, router }
}

async function fillIn(
  wrapper: Awaited<ReturnType<typeof mountPage>>['wrapper'],
  current: string,
  next: string,
  confirmation = next,
) {
  const [currentInput, nextInput, confirmationInput] = wrapper.findAll('input')
  await currentInput!.setValue(current)
  await nextInput!.setValue(next)
  await confirmationInput!.setValue(confirmation)
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

// With braces: if the hook returns the mocked function, vitest runs it as cleanup at the end of the test.
beforeEach(() => {
  changePassword.mockReset()
})

describe('ChangePasswordPage', () => {
  it('asks for the current password, the new one and the confirmation, and says why it is here', async () => {
    const { wrapper } = await mountPage()
    expect(wrapper.findAll('input').map((i) => i.attributes('autocomplete'))).toEqual(['current-password', 'new-password', 'new-password'])
    expect(wrapper.text()).toContain('cambiá la contraseña inicial')
  })

  it('on submit it changes the password and goes back to where it was headed', async () => {
    changePassword.mockResolvedValue(undefined)
    const { wrapper, router } = await mountPage()
    await fillIn(wrapper, 'Inicial-123', 'Nueva-12345')
    expect(changePassword).toHaveBeenCalledWith('Inicial-123', 'Nueva-12345')
    expect(router.currentRoute.value.fullPath).toBe('/tareas?estado=hecha')
  })

  it("doesn't go back to another site's URL (open redirect): goes home", async () => {
    changePassword.mockResolvedValue(undefined)
    const { wrapper, router } = await mountPage('https://other.example.com/')
    await fillIn(wrapper, 'Inicial-123', 'Nueva-12345')
    expect(router.currentRoute.value.fullPath).toBe('/')
  })

  it.each([
    ["the confirmation doesn't match", 'Inicial-123', 'Nueva-12345', 'Otra-12345', 'La confirmación no coincide'],
    ['the new one equals the current one', 'Misma-12345', 'Misma-12345', 'Misma-12345', 'tiene que ser distinta de la actual'],
    ['the new one is too short', 'Inicial-123', 'corta', 'corta', 'al menos 8 caracteres'],
  ])('%s: shows the error without calling the API', async (_case, current, next, confirmation, message) => {
    const { wrapper } = await mountPage()
    await fillIn(wrapper, current, next, confirmation)
    expect(wrapper.get('[role="alert"]').text()).toContain(message)
    expect(changePassword).not.toHaveBeenCalled()
  })

  it('wrong current password: says so and stays on the screen', async () => {
    changePassword.mockImplementation(async () => {
      throw new ApiError(400, 'invalid_password', 'Invalid password')
    })
    const { wrapper, router } = await mountPage()
    await fillIn(wrapper, 'Mala-12345', 'Nueva-12345')
    expect(wrapper.get('[role="alert"]').text()).toBe('La contraseña actual no es correcta')
    expect(router.currentRoute.value.name).toBe('change-password')
  })
})

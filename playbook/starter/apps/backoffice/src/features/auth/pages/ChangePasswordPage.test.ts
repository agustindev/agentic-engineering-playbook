import { flushPromises, mount } from '@vue/test-utils'
import { computed } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api'
import ChangePasswordPage from './ChangePasswordPage.vue'

const changePassword = vi.fn()

// La sesión se mockea: acá se prueba la pantalla (validación, errores y vuelta), no el cliente de la API.
vi.mock('@/lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth')>()),
  useAuth: () => ({ mustChangePassword: computed(() => true), changePassword }),
}))

async function montar(redirect = '/tareas?estado=hecha') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<p>inicio</p>' } },
      { path: '/tareas', component: { template: '<p>tareas</p>' } },
      { path: '/cambiar-contrasena', name: 'cambiar-contrasena', component: ChangePasswordPage },
    ],
  })
  await router.push({ name: 'cambiar-contrasena', query: { redirect } })
  const wrapper = mount(ChangePasswordPage, { global: { plugins: [router] } })
  return { wrapper, router }
}

async function completar(wrapper: Awaited<ReturnType<typeof montar>>['wrapper'], actual: string, nueva: string, confirmacion = nueva) {
  const [actualInput, nuevaInput, confirmacionInput] = wrapper.findAll('input')
  await actualInput!.setValue(actual)
  await nuevaInput!.setValue(nueva)
  await confirmacionInput!.setValue(confirmacion)
  await wrapper.get('form').trigger('submit')
  await flushPromises()
}

// Con llaves: si el hook devuelve la función mockeada, vitest la corre como limpieza al terminar el test.
beforeEach(() => {
  changePassword.mockReset()
})

describe('ChangePasswordPage', () => {
  it('pide la contraseña actual, la nueva y la confirmación, y avisa por qué está acá', async () => {
    const { wrapper } = await montar()
    expect(wrapper.findAll('input').map((i) => i.attributes('autocomplete'))).toEqual(['current-password', 'new-password', 'new-password'])
    expect(wrapper.text()).toContain('cambiá la contraseña inicial')
  })

  it('al terminar cambia la contraseña y vuelve a donde iba', async () => {
    changePassword.mockResolvedValue(undefined)
    const { wrapper, router } = await montar()
    await completar(wrapper, 'Inicial-123', 'Nueva-12345')
    expect(changePassword).toHaveBeenCalledWith('Inicial-123', 'Nueva-12345')
    expect(router.currentRoute.value.fullPath).toBe('/tareas?estado=hecha')
  })

  it('no vuelve a una URL de otro sitio (redirect abierto): va al inicio', async () => {
    changePassword.mockResolvedValue(undefined)
    const { wrapper, router } = await montar('https://otro.example.com/')
    await completar(wrapper, 'Inicial-123', 'Nueva-12345')
    expect(router.currentRoute.value.fullPath).toBe('/')
  })

  it.each([
    ['la confirmación no coincide', 'Inicial-123', 'Nueva-12345', 'Otra-12345', 'La confirmación no coincide'],
    ['la nueva es igual a la actual', 'Misma-12345', 'Misma-12345', 'Misma-12345', 'tiene que ser distinta de la actual'],
    ['la nueva es corta', 'Inicial-123', 'corta', 'corta', 'al menos 8 caracteres'],
  ])('%s: muestra el error sin llamar a la API', async (_caso, actual, nueva, confirmacion, mensaje) => {
    const { wrapper } = await montar()
    await completar(wrapper, actual, nueva, confirmacion)
    expect(wrapper.get('[role="alert"]').text()).toContain(mensaje)
    expect(changePassword).not.toHaveBeenCalled()
  })

  it('contraseña actual incorrecta: lo dice y se queda en la pantalla', async () => {
    changePassword.mockImplementation(async () => {
      throw new ApiError(400, 'invalid_password', 'Invalid password')
    })
    const { wrapper, router } = await montar()
    await completar(wrapper, 'Mala-12345', 'Nueva-12345')
    expect(wrapper.get('[role="alert"]').text()).toBe('La contraseña actual no es correcta')
    expect(router.currentRoute.value.name).toBe('cambiar-contrasena')
  })
})

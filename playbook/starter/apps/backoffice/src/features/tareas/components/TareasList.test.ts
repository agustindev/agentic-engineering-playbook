import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import type { Tarea } from '../types'
import TareasList from './TareasList.vue'

const tarea = (id: string, titulo: string, estado: Tarea['estado'] = 'pendiente'): Tarea => ({
  id,
  titulo,
  estado,
  ownerId: 'u1',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
})

describe('TareasList', () => {
  it('sin tareas muestra el estado vacío', () => {
    const wrapper = mount(TareasList, { props: { tareas: [] } })
    expect(wrapper.text()).toContain('Todavía no hay tareas.')
  })

  it('lista las tareas y tacha las hechas', () => {
    const wrapper = mount(TareasList, { props: { tareas: [tarea('1', 'Una'), tarea('2', 'Otra', 'hecha')] } })
    const items = wrapper.findAll('li')
    expect(items.map((li) => li.find('span').text())).toEqual(['Una', 'Otra'])
    expect(items[1]!.find('span').classes()).toContain('line-through')
  })

  it('emite el cambio de estado con el id', async () => {
    const wrapper = mount(TareasList, { props: { tareas: [tarea('1', 'Una')] } })
    await wrapper.get('select').setValue('en_curso')
    expect(wrapper.emitted('cambiarEstado')).toEqual([['1', 'en_curso']])
  })
})

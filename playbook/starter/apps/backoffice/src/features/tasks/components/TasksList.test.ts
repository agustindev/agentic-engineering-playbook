import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import type { Task } from '../types'
import TasksList from './TasksList.vue'

const task = (id: string, title: string, status: Task['status'] = 'pendiente'): Task => ({
  id,
  title,
  status,
  ownerId: 'u1',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
})

describe('TasksList', () => {
  it('shows the empty state when there are no tasks', () => {
    const wrapper = mount(TasksList, { props: { tasks: [] } })
    expect(wrapper.text()).toContain('Todavía no hay tareas.')
  })

  it('lists the tasks and strikes through the done ones', () => {
    const wrapper = mount(TasksList, { props: { tasks: [task('1', 'Una'), task('2', 'Otra', 'hecha')] } })
    const items = wrapper.findAll('li')
    expect(items.map((li) => li.find('span').text())).toEqual(['Una', 'Otra'])
    expect(items[1]!.find('span').classes()).toContain('line-through')
  })

  it('emits the status change with the id', async () => {
    const wrapper = mount(TasksList, { props: { tasks: [task('1', 'Una')] } })
    await wrapper.get('select').setValue('en_curso')
    expect(wrapper.emitted('changeStatus')).toEqual([['1', 'en_curso']])
  })
})

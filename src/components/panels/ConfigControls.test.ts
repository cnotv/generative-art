import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import ConfigControls from './ConfigControls.vue'

const render = (schema: Record<string, object>, onUpdate = vi.fn()) => ({
  onUpdate,
  wrapper: mount(ConfigControls, { props: { schema, getValue: () => true, onUpdate } })
})

describe('ConfigControls', () => {
  it('ticks the toggle of a select drawn on its own row', async () => {
    const { wrapper, onUpdate } = render({
      bassCharacter: { label: 'Bass', toggle: 'bass', options: ['a'] }
    })
    expect(wrapper.findAll('label')).toHaveLength(1)
    await wrapper.find('input[type="checkbox"]').setValue(false)
    expect(onUpdate).toHaveBeenCalledWith('bass', false)
  })

  it('opens the file picker from an icon button', async () => {
    const { wrapper } = render({ model: { label: 'Load model', file: '.glb', icon: 'upload' } })
    const click = vi.spyOn(wrapper.find('input[type="file"]').element as HTMLInputElement, 'click')
    await wrapper.find('button').trigger('click')
    expect(click).toHaveBeenCalled()
  })
})

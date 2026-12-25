import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ElementPlus, { ElMessageBox } from 'element-plus'
import { seed } from '../src/api/seed.js'
import ApplicationPreview from '../src/components/ApplicationPreview.vue'

let wrapper, scene, confirm
beforeEach(async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  confirm = vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm')
  scene = seed().scenes[0]
  wrapper = mount(ApplicationPreview, {
    props: { scene, modelValue: true },
    attachTo: document.body,
    global: { plugins: [ElementPlus] },
  })
  await flushPromises()
})
afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
async function button(name) {
  const b = wrapper.findAll('button').find((el) => el.text().trim() === name)
  expect(b, '按钮 ' + name).toBeDefined()
  await b.trigger('click')
  await flushPromises()
}
it('切换页签保留输入和各自滚动位置，取消覆盖与关闭不会丢失信息', async () => {
  const [call, patrol] = scene.app.pages
  const body = wrapper.get('.preview-body').element
  body.scrollTop = 130
  await wrapper.get('textarea').setValue('08:55')
  await button(patrol.name)
  expect(body.scrollTop).toBe(0)
  await button(call.name)
  expect(body.scrollTop).toBe(130)
  expect(wrapper.get('textarea').element.value).toBe('08:55')
  confirm.mockRejectedValueOnce('cancel')
  await button('填入样例')
  expect(wrapper.get('textarea').element.value).toBe('08:55')
  confirm.mockRejectedValueOnce('cancel')
  await wrapper.get('.close').trigger('click')
  await flushPromises()
  expect(wrapper.emitted('update:modelValue')).toBeUndefined()
  await wrapper.get('.close').trigger('click')
  await flushPromises()
  expect(wrapper.emitted('update:modelValue')).toEqual([[false]])
})
it('缺项生成后只能返回补录，成功复核后带入后续巡检且不更改交付内容', async () => {
  const before = structuredClone(scene)
  await wrapper.findAll('textarea')[2].setValue('')
  await button('生成草稿')
  await vi.waitFor(() => expect(wrapper.text()).toContain('待人工复核'))
  expect(wrapper.get('.review .el-button--primary').attributes('disabled')).toBeDefined()
  await button('返回补录')
  expect(wrapper.text()).toContain('请补充井号')
  await wrapper.findAll('textarea')[2].setValue('乙 17 号井')
  await button('生成草稿')
  await vi.waitFor(() => expect(wrapper.text()).toContain('待人工复核'))
  await button('确认草稿')
  await button('转至' + scene.app.pages[1].name)
  expect(wrapper.get('textarea').element.value).toBe('乙 17 号井')
  expect(wrapper.text()).toContain('查看「来电受理」已确认记录')
  expect(scene).toEqual(before)
})
it('纯人工页面独立整理，已关联的后续资源标明范围，未关联附件不可见', async () => {
  const next = structuredClone(scene)
  const knowledge = next.resources.find((r) => r.type === '知识')
  knowledge.files = [{ name: '内部知识文件.pdf' }]
  knowledge.later = true
  next.app.pages.push({ rid: 'manual', name: '人工班报', fields: '班组、井号', skillIds: [], manual: true })
  await wrapper.setProps({ modelValue: false })
  await wrapper.setProps({ modelValue: true, scene: next })
  await flushPromises()
  expect(wrapper.text()).toContain('关联的 Skill')
  expect(wrapper.text()).toContain('后续规划 · 本期已引用')
  expect(wrapper.text()).not.toContain('内部知识文件.pdf')
  await button('人工班报')
  expect(wrapper.text()).toContain('人工处理')
  expect(wrapper.text()).not.toContain('关联的 Skill')
  await button('生成草稿')
  await vi.waitFor(() => expect(wrapper.text()).toContain('待人工复核'))
  await button('确认草稿')
  expect(wrapper.text()).toContain('已确认本次草稿')
})

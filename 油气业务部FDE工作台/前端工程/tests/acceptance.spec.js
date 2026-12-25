import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { createPinia } from 'pinia'
import ElementPlus, { ElMessageBox } from 'element-plus'
import { useWorkspace } from '../src/stores/workspace.js'
import Acceptance from '../src/views/Acceptance.vue'
import * as downloads from '../src/utils/download.js'

let wrapper, store, id, confirm
beforeEach(async () => {
  localStorage.clear()
  const pinia = createPinia()
  store = useWorkspace(pinia)
  await store.load()
  id = store.db.scenes.find((s) => s.acceptance.status === '待验收').id
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/acceptance/:id?', component: Acceptance },
      { path: '/:pathMatch(.*)*', component: { template: '<div/>' } },
    ],
  })
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  confirm = vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm')
  await router.push('/acceptance/' + id)
  wrapper = mount(
    { template: '<router-view />' },
    { attachTo: document.body, global: { plugins: [pinia, router, ElementPlus] } },
  )
  await flushPromises()
})
afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
async function button(name, root = wrapper) {
  const b = root.findAll('button').find((node) => node.text().trim() === name)
  expect(b, '按钮 ' + name).toBeDefined()
  await b.trigger('click')
  await flushPromises()
}
const current = () => store.db.scenes.find((s) => s.id === id).acceptance
it('查阅材料显示实际输出、来源、业务目标与岗位内容', async () => {
  await button('查看本次材料')
  const material = wrapper.get('.materials').text()
  expect(material).toContain(current().snapshot.goal)
  expect(material).toContain('实际输出')
  expect(material).toContain('输出来源')
  expect(material).toContain(current().snapshot.position.sop)
  expect(material).toContain('第 1 轮')
})
it('通过时核对每个验收指标，放弃确认不会清空输入，签收后可重新打开验收材料', async () => {
  await button('验收通过')
  const dialog = wrapper.get('.el-dialog')
  await dialog.get('input').setValue('刘工')
  await dialog.get('textarea').setValue('已核实台账与抽样结果')
  await button('验收通过', dialog)
  await vi.waitFor(() => expect(dialog.text()).toContain('请逐项核对验收指标'))
  expect(confirm).not.toHaveBeenCalled()
  for (const box of dialog.findAll('input[type="checkbox"]')) await box.setValue(true)
  confirm.mockRejectedValueOnce('cancel')
  await button('验收通过', dialog)
  expect(current().status).toBe('待验收')
  expect(dialog.get('textarea').element.value).toBe('已核实台账与抽样结果')
  await button('验收通过', dialog)
  await store.load()
  expect(current().status).toBe('已验收')
  expect(current().records[0].checks.length).toBe(current().snapshot.plan.standards.length)
  expect(wrapper.text()).toContain('已核对')
  expect(wrapper.text()).toContain('下载最近验收单')
})
it('退回后再次提交可分批查阅，第一批保留退回意见', async () => {
  await button('退回整改')
  const dialog = wrapper.get('.el-dialog')
  await dialog.get('input').setValue('李工')
  await dialog.get('textarea').setValue('请附原记录')
  await button('退回整改', dialog)
  expect(current().status).toBe('已退回')
  await button('提交验收')
  const submit = wrapper.get('.el-dialog')
  await submit.get('textarea').setValue('原记录已核实并附说明')
  await button('提交验收', submit)
  expect(current().status).toBe('待验收')
  const batches = wrapper.findAll('.batch')
  expect(batches).toHaveLength(2)
  expect(batches[0].text()).not.toContain('请附原记录')
  expect(batches[1].text()).toContain('请附原记录')
  await button('查看材料', batches[1])
  expect(wrapper.get('.materials').text()).not.toContain('原记录已核实并附说明')
})

it('按批次下载交付包与验收单，交付记录先申请后处理且不混入后续意见', async () => {
  const save = vi.spyOn(downloads, 'download').mockImplementation(() => {})
  await store.run('acceptance.withdraw', { id, actor: '王工', note: '修正提交范围' }, '')
  await store.run('acceptance.submit', { id, actor: '王工', note: '第二次提交说明' }, '')
  await flushPromises()
  const batch = wrapper.findAll('.batch')[1]
  await button('下载交付包', batch)
  await button('下载验收单', batch)
  const data = JSON.parse(save.mock.calls[0][1])
  expect(data.number).toBe(1)
  expect(data.status).toBe('已撤回')
  expect(data.records.map((r) => r.status)).toEqual(['待验收', '未提交'])
  expect(save.mock.calls[1][1]).toContain('修正提交范围')
  expect(save.mock.calls[1][1]).not.toContain('第二次提交说明')
})

it('修改准确率达标线后，历史轮次不再显示为当前准确率', async () => {
  await store.run('acceptance.withdraw', { id, actor: '王工', note: '重新约定达标线' }, '')
  const scene = store.db.scenes.find((s) => s.id === id)
  await store.run('scene.save', { ...scene, threshold: scene.threshold === 99 ? 98 : 99 }, '')
  await flushPromises()
  const table = wrapper.findAll('.el-table').find((item) => item.text().includes('当前准确率'))
  expect(table.text()).toContain('（历史）')
  expect(table.text()).toContain('待重测')
  expect(table.text()).not.toContain('100.00%')
  await button('查看上次材料')
  expect(wrapper.get('.materials').text()).toContain('100.00%')
})

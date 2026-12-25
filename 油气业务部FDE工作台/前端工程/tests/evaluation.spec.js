import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import ElementPlus, { ElMessageBox } from 'element-plus'
import { useWorkspace } from '../src/stores/workspace.js'
import Evaluation from '../src/views/Evaluation.vue'
import Plans from '../src/views/Plans.vue'

let wrapper, pinia, store, router
beforeEach(async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
  localStorage.clear()
  pinia = createPinia()
  store = useWorkspace(pinia)
  await store.load()
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/plans/:id?', component: Plans },
      { path: '/evaluation/:id?', component: Evaluation },
      { path: '/:pathMatch(.*)*', component: { template: '<div/>' } },
    ],
  })
})
afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
async function enter(url) {
  await router.push(url)
  wrapper = mount(
    { template: '<router-view :key="$route.path" />' },
    {
      attachTo: document.body,
      global: { plugins: [pinia, ElementPlus, router] },
    },
  )
  await flushPromises()
}
async function click(label, selector = 'button') {
  const button = [...document.querySelectorAll(selector)].find((node) => node.textContent.trim() === label)
  expect(button, '缺少控件 ' + label).toBeTruthy()
  button.click()
  await flushPromises()
}
it('Skill 页签展示对象总数，行内类型及新建任务以单个 Skill 为评测目标', async () => {
  const scene = store.db.scenes[0]
  await enter('/evaluation/' + scene.id)
  expect(
    wrapper
      .get('.el-table__body tr')
      .findAll('td')
      .map((cell) => cell.text()),
  ).toContain('Skill')
  await click('Skill（' + scene.skills.length + '）', '[role="tab"]')
  await click('新建评测任务', '.el-table button')
  expect(document.querySelector('.el-radio-button.is-active').textContent.trim()).toBe('Skill')
  await click('创建任务')
  const task = store.db.evaluations.find((t) => t.id === router.currentRoute.value.query.task)
  expect(task.targetType).toBe('skill')
  expect(scene.skills.some((s) => s.rid === task.targetRid)).toBe(true)
})
it('按全部目标展示未评测的关键流程，行内建任务、判定、返回还原上下文', async () => {
  const scene = store.db.scenes[0]
  await enter('/evaluation/' + scene.id + '?q=中控&group=flow')
  expect(wrapper.text()).toContain(scene.flows[0].name)
  expect(wrapper.text()).toContain('未建任务')
  await click('新建评测任务', '.el-table button')
  await click('创建任务')
  const id = router.currentRoute.value.query.task
  const task = () => store.db.evaluations.find((t) => t.id === id)
  expect(task().targetRid).toBe(scene.flows[0].rid)
  expect(wrapper.text()).not.toContain('演示')
  await click('执行离线评测')
  await click('开始执行')
  expect(task().rounds).toHaveLength(1)
  await click('正确', '.el-table__body .verdict button')
  expect(task().rounds[0].items[0].judgement).toBe('正确')
  await wrapper.get('[aria-label="返回评测工作区"]').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query.group).toBe('flow')
  expect(wrapper.text()).toContain('去判定')
  await wrapper.get('[aria-label="返回列表"]').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query.q).toBe('中控')
  expect(wrapper.findAll('.eval-name')).toHaveLength(1)
})
it('离开任务前保护备注，取消保留内容，保存后刷新可恢复', async () => {
  const task = store.db.evaluations[0]
  await enter('/evaluation/' + task.sceneId + '?task=' + task.id)
  const confirm = vi.spyOn(ElMessageBox, 'confirm').mockRejectedValue('cancel')
  const selector = '.el-table__body input[placeholder="备注随判定保存"]'
  await wrapper.get(selector).setValue('待客户核对')
  await flushPromises()
  await wrapper.get('[aria-label="返回评测工作区"]').trigger('click')
  await flushPromises()
  expect(confirm).toHaveBeenCalled()
  expect(router.currentRoute.value.query.task).toBe(task.id)
  expect(wrapper.get(selector).element.value).toBe('待客户核对')
  await click('保存备注')
  await store.load()
  expect(store.db.evaluations[0].rounds[0].items[0].note).toBe('待客户核对')
})
it('测试集编辑后改版，重跑读录入样本，历史输出保留', async () => {
  const task = () => store.db.evaluations[0]
  vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm')
  await enter('/evaluation/' + task().sceneId + '?task=' + task().id + '&view=cases')
  const before = task().rounds[0].items[0].output
  await click('编辑测试集')
  await wrapper.get('.case-line textarea[aria-label="离线输出"]').setValue('现场反馈，待核实')
  await click('保存')
  expect(task().caseRevision).toBe(2)
  expect(wrapper.text()).toContain('待重测')
  await click('执行离线评测')
  await click('开始执行')
  expect(task().rounds[0].items[0].output).toBe(before)
  expect(task().rounds[1].items[0].output).toBe('现场反馈，待核实')
  expect(wrapper.text()).not.toContain('模拟')
})
it('计划验收指标编辑与返回筛选', async () => {
  await enter('/plans?q=中控')
  await click('查看计划')
  await click('验收标准', '.el-tabs__item')
  await click('维护验收指标')
  await wrapper.get('.editor-row textarea').setValue('抽查双方签字确认的 30 份来电记录。')
  await click('保存指标')
  expect(store.db.plans[0].standards[0].method).toContain('30 份')
  await wrapper.get('[aria-label="返回列表"]').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query.q).toBe('中控')
  expect(wrapper.findAll('.plan-title')).toHaveLength(1)
})

it('负责人换人与姓名变更同步至工作概览、场景卡片与交付验收，原验收快照不变', async () => {
  const plan = store.db.plans[1]
  const scene = () => store.db.scenes.find((s) => s.id === plan.sceneId)
  const former = scene().owner
  const original = scene().acceptance.snapshot.owner
  await store.run('acceptance.withdraw', { id: scene().id, note: '重新协调对接人', actor: former })
  const { default: Home } = await import('../src/views/Home.vue')
  const { default: Scenes } = await import('../src/views/Scenes.vue')
  const { default: Acceptance } = await import('../src/views/Acceptance.vue')
  for (const [path, component] of [
    ['/', Home],
    ['/scenes/:id?', Scenes],
    ['/acceptance/:id?', Acceptance],
  ])
    router.addRoute({ path, component })
  vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm')
  await enter('/plans/' + plan.id + '?tab=members')
  await click('设为项目负责人', '.el-table__body button')
  expect(scene().owner).toBe(plan.members[2].name)
  const value = { ...plan.members[2], name: '陈工（联调组）' }
  await store.run('plan.member.save', { planId: plan.id, value })
  await store.load()
  expect(scene().owner).toBe(value.name)
  expect(scene().acceptance.records.find((r) => r.snapshot).snapshot.owner).toBe(original)
  for (const path of ['/', '/scenes/' + plan.sceneId, '/acceptance/' + plan.sceneId]) {
    await router.push(path)
    await flushPromises()
    expect(wrapper.text()).toContain(value.name)
  }
})

it('测试集读取含离线输出的 Excel，追加只改草稿，保存后才改版本', async () => {
  const { default: ExcelJS } = await import('exceljs')
  const book = new ExcelJS.Workbook()
  const sheet = book.addWorksheet('现场样本')
  sheet.addRow(['标准答案', '离线输出', '输入'])
  sheet.addRow(['追问井号', '请补充井号', '乙班来电未说明井号'])
  const bytes = await book.xlsx.writeBuffer()
  const task = () => store.db.evaluations[0]
  vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm')
  await enter('/evaluation/' + task().sceneId + '?task=' + task().id + '&view=cases')
  await click('编辑测试集')
  const upload = wrapper.get('input[type=file]')
  Object.defineProperty(upload.element, 'files', {
    value: [
      {
        name: '来电.xlsx',
        size: bytes.length,
        arrayBuffer: async () => bytes,
      },
    ],
  })
  await upload.trigger('change')
  await vi.waitFor(() => expect(document.body.textContent).toContain('追加用例'), { timeout: 3000 })
  await click('追加用例')
  expect(task().caseRevision).toBe(1)
  expect(task().cases).toHaveLength(3)
  await click('保存')
  expect(task().caseRevision).toBe(2)
  expect(task().cases.at(-1)).toMatchObject({
    input: '乙班来电未说明井号',
    expected: '追问井号',
    output: '请补充井号',
  })
})

it('从去判定入口只处理待判项，完成后可查看全部结果，回到工作区保留原条件', async () => {
  await enter('/evaluation/' + store.db.scenes[0].id + '?todo=1')
  await click('去判定', '.el-table__body button')
  const verdicts = () => wrapper.findAll('.el-table__body .verdict')
  expect(verdicts()).toHaveLength(2)
  await click('正确', '.el-table__body .verdict button')
  expect(verdicts()).toHaveLength(1)
  await click('正确', '.el-table__body .verdict button')
  await click('查看全部结果')
  expect(verdicts()).toHaveLength(3)
  await wrapper.get('[aria-label="返回评测工作区"]').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query.todo).toBe('1')
  expect(wrapper.text()).toContain('没有匹配的评测目标')
})

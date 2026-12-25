import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import ElementPlus from 'element-plus'
import { useWorkspace } from '../src/stores/workspace.js'
import { planStats } from '../src/api/plans.js'
import { KEY } from '../src/api/persistence.js'
import * as files from '../src/utils/download.js'
import Plans from '../src/views/Plans.vue'
import Data from '../src/views/Data.vue'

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
  window.localStorage.clear()
  pinia = createPinia()
  store = useWorkspace(pinia)
  await store.load()
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/plans/:id?', component: Plans },
      { path: '/data', component: Data },
      ...['scenes', 'evaluation', 'acceptance'].map((section) => ({
        path: '/' + section + '/:id',
        component: { template: '<div />' },
      })),
    ],
  })
})
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  document.body.innerHTML = ''
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function enter(url) {
  await router.push(url)
  await router.isReady()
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
  const item = [...document.querySelectorAll(selector)].find((b) => b.textContent.trim() === label)
  expect(item, '缺少控件 ' + label).toBeTruthy()
  item.click()
  await flushPromises()
}

async function input(selector, value) {
  const element = document.querySelector(selector)
  element.value = value
  element.dispatchEvent(new Event('input', { bubbles: true }))
  await flushPromises()
}

async function choose(raw) {
  const picker = wrapper.get('input[type=file]')
  Object.defineProperty(picker.element, 'files', {
    configurable: true,
    value: [{ name: '工作台备份.json', size: raw.length, text: async () => raw }],
  })
  await picker.trigger('change')
  await flushPromises()
}

it('风险筛选、拖动解阻与列表共享同一组任务，变更后刷新仍然保留', async () => {
  await enter('/plans?risk=risks')
  expect(wrapper.findAll('.plan-title')).toHaveLength(1)
  expect(wrapper.text()).toContain('管线巡检记录员')
  await click('查看计划')
  const plan = () => store.db.plans.find((p) => p.id === router.currentRoute.value.params.id)
  expect(planStats(plan()).risks).toBe(1)
  expect(wrapper.findAll('.ticket')).toHaveLength(1)
  const lanes = wrapper.findAll('.lane')
  await lanes[2].get('.ticket').trigger('dragstart', { dataTransfer: { setData() {} } })
  await lanes[1].trigger('drop')
  await flushPromises()
  expect(planStats(plan()).blocked).toBe(0)
  expect(planStats(plan()).overdue).toBe(1)
  expect(wrapper.find('.reason').exists()).toBe(false)
  await click('重置')
  await click('列表', '.el-radio-button__inner')
  expect(wrapper.findAll('.task-link')).toHaveLength(10)
  await store.load()
  expect(planStats(plan()).blocked).toBe(0)
})

it('新增任务与成员各自写入计划，任务超过一页可继续查看', async () => {
  await enter('/plans/' + store.db.plans[0].id)
  await click('新增任务')
  await input('.el-drawer input', '现场核对缺失井号样例')
  await click('保存任务')
  expect(store.db.plans[0].tasks.at(-1).name).toBe('现场核对缺失井号样例')
  await click('项目成员（3）', '.el-tabs__item')
  await click('添加成员')
  await input('.el-dialog input', '井场工程师')
  await click('保存', '.el-dialog button')
  expect(store.db.plans[0].members.at(-1).name).toBe('井场工程师')
  await click('项目任务（11）', '.el-tabs__item')
  await click('列表', '.el-radio-button__inner')
  expect(wrapper.findAll('.task-link')).toHaveLength(10)
  await wrapper.get('.btn-next').trigger('click')
  await flushPromises()
  expect(wrapper.findAll('.task-link')).toHaveLength(1)
  expect(wrapper.text()).toContain('现场核对缺失井号样例')
})

it('验收锁定期间任务可查看但不能拖动或添加', async () => {
  const scene = store.db.scenes.find((s) => s.acceptance.status === '待验收')
  const plan = store.db.plans.find((p) => p.sceneId === scene.id)
  await enter('/plans/' + plan.id)
  expect(wrapper.text()).toContain('项目计划已锁定')
  expect(wrapper.text()).not.toContain('新增任务')
  expect(wrapper.get('.ticket').attributes('draggable')).toBe('false')
  expect(wrapper.find('.more-actions').exists()).toBe(false)
  await wrapper.get('.ticket .name').trigger('click')
  await flushPromises()
  expect(document.body.textContent).toContain('任务详情')
  expect(document.body.textContent).not.toContain('保存任务')
})

it('空初始化与预置重置必须显式确认，取消不写回，空数据刷新不回填示例', async () => {
  await enter('/data')
  const before = window.localStorage.getItem(KEY)
  await click('初始化空数据')
  await click('取消')
  expect(window.localStorage.getItem(KEY)).toBe(before)
  await click('初始化空数据')
  await click('确认清空')
  await store.load()
  expect(store.db.plans).toHaveLength(0)
  expect(store.db.logs).toHaveLength(0)
  await click('重置演示数据')
  await click('确认重置')
  expect(store.db.plans).toHaveLength(6)
  expect(store.db.logs.length).toBeGreaterThan(0)
})

it('导出 JSON 后支持取消导入和确认覆盖，非法文件不覆盖，重新导入可恢复主键与评测轮次', async () => {
  await enter('/data')
  const download = vi.spyOn(files, 'download').mockImplementation(() => {})
  await click('导出备份')
  const [name, raw, mime] = download.mock.calls[0]
  expect(name).toMatch(/\.json$/)
  expect(mime).toContain('application/json')
  expect(raw).toBe(window.localStorage.getItem(KEY))
  const previous = JSON.parse(raw)
  await store.run('demo.empty')
  const empty = window.localStorage.getItem(KEY)
  await choose('{')
  expect(wrapper.text()).toContain('无法解析 JSON')
  expect(window.localStorage.getItem(KEY)).toBe(empty)
  await choose(raw)
  expect(document.body.textContent).toContain('文件校验已通过')
  expect(document.body.textContent).toContain('导入后')
  await click('取消')
  expect(window.localStorage.getItem(KEY)).toBe(empty)
  await choose(raw)
  await click('确认覆盖并导入')
  expect(store.db.plans[0].id).toBe(previous.data.plans[0].id)
  expect(store.db.evaluations[0].rounds).toEqual(previous.data.evaluations[0].rounds)
  expect(store.item.stamp).not.toBe(previous.stamp)
})

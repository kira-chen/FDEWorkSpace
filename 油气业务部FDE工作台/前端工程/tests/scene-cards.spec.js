import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import { useWorkspace } from '../src/stores/workspace.js'
import { projects } from '../src/api/overview.js'
import Scenes from '../src/views/Scenes.vue'
import Acceptance from '../src/views/Acceptance.vue'

let wrapper, pinia, store, router
beforeEach(async () => {
  localStorage.clear()
  pinia = createPinia()
  store = useWorkspace(pinia)
  await store.load()
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/scenes/:id?', component: Scenes },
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
})
afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})
async function enter(url = '/scenes') {
  await router.push(url)
  wrapper = mount(
    { template: '<router-view :key="$route.path" />' },
    { attachTo: document.body, global: { plugins: [pinia, router, ElementPlus] } },
  )
  await flushPromises()
}
async function click(node) {
  await node.trigger('click')
  await flushPromises()
}
function convertCandidate() {
  const candidate = store.db.candidates.find((c) => c.status === '候选中')
  return store.run('candidate.convert', { id: candidate.id }, '')
}
const cards = () => wrapper.findAll('article.scene-card')
const selected = () => wrapper.get('.scene [role="tab"][aria-selected="true"]').text()

it('卡片按最近更新排序，流程、Skill、知识、连接器及岗位版本均指向各自场景', async () => {
  await enter()
  const rows = projects(store.db).sort((a, b) => b.scene.updatedAt.localeCompare(a.scene.updatedAt))
  expect(cards()).toHaveLength(rows.length)
  expect(wrapper.find('.el-table').exists()).toBe(false)
  for (const [index, { scene, name, customer, status }] of rows.entries()) {
    const card = cards()[index]
    const path = '/scenes/' + scene.id
    expect(card.get('a.scene-title').text()).toBe(name)
    expect(card.get('a.scene-title').attributes('href')).toBe(path)
    for (const value of [customer, status, scene.owner, scene.position.version, scene.position.status])
      expect(card.text()).toContain(value)
    for (const [tab, label, count] of [
      ['flows', '业务流程', scene.flows.length],
      ['skills', 'Skill', scene.skills.length],
      ['knowledge', '知识', scene.resources.filter((r) => r.type === '知识').length],
      ['connectors', '连接器', scene.resources.filter((r) => r.type === '连接器').length],
    ]) {
      const link = card.get(`a[href="${path}?tab=${tab}"]`)
      expect(link.text()).toContain(label)
      expect(link.get('b').text()).toBe(String(count))
    }
    expect(card.get(`a[href="${path}?tab=position"]`).text()).toContain(scene.position.version)
  }
  await click(cards()[0].get('.scene-title'))
  expect(selected()).toBe('基本信息')
})

it('客户和关键词叠加筛选，无结果时一键清空并恢复全部卡片', async () => {
  const row = projects(store.db)[0]
  await enter({ path: '/scenes', query: { listCustomer: row.scene.customerId } })
  expect(cards()).toHaveLength(store.db.scenes.filter((s) => s.customerId === row.scene.customerId).length)
  const search = wrapper.get('.toolbar input')
  await search.setValue(row.name)
  await flushPromises()
  expect(cards()).toHaveLength(1)
  expect(cards()[0].text()).toContain(row.customer)
  await search.setValue('无匹配结果的关键词')
  await flushPromises()
  expect(cards()).toHaveLength(0)
  expect(wrapper.get('.el-empty').text()).toContain('暂无符合条件的场景')
  await click(wrapper.get('.el-empty button'))
  expect(search.element.value).toBe('')
  expect(router.currentRoute.value.query).toEqual({})
  expect(cards()).toHaveLength(store.db.scenes.length)
})

it('从交付中第 2 页直达 Skill，返回后保留阶段、每页条数和页码', async () => {
  await convertCandidate()
  await enter('/scenes?listSize=5&listStatus=open')
  expect(cards()).toHaveLength(5)
  await click(wrapper.get('.el-pagination .btn-next'))
  const query = { listSize: '5', listStatus: 'open', listPage: '2' }
  expect(router.currentRoute.value.query).toEqual(query)
  const open = projects(store.db).filter((row) => row.status !== '已验收')
  expect(cards()).toHaveLength(open.length - 5)
  const title = cards()[0].get('.scene-title').text()
  const { scene } = open.find((r) => r.name === title)
  await click(cards()[0].get('a[href*="tab=skills"]'))
  expect(router.currentRoute.value.query).toEqual({ ...query, tab: 'skills' })
  expect(selected()).toBe('Skill')
  expect(wrapper.get('.scene').text()).toContain(scene.skills[0].name)
  await click(wrapper.get('[aria-label="返回列表"]'))
  expect(router.currentRoute.value.query).toEqual(query)
  expect(cards()[0].get('.scene-title').text()).toBe(title)
  expect(wrapper.get('.toolbar').text()).toContain('交付中')
})

it('新转化的场景保留零计数入口，点击 Skill 可直接新增 Skill', async () => {
  const id = await convertCandidate()
  await enter()
  const card = wrapper.get('article.scene-card')
  expect(card.get('.scene-title').attributes('href')).toBe('/scenes/' + id)
  for (const tab of ['skills', 'knowledge', 'connectors'])
    expect(card.get(`a[href*="tab=${tab}"] b`).text()).toBe('0')
  await click(card.get('a[href*="tab=skills"]'))
  expect(selected()).toBe('Skill')
  const add = wrapper.get('.scene .el-empty button')
  expect(add.text()).toBe('新增 Skill')
  await click(add)
  expect(wrapper.get('.el-drawer').text()).toContain('Skill 名称')
})

it('交付验收保持表格和验收准备状态，链接进入同一场景的验收页', async () => {
  await enter('/acceptance')
  expect(cards()).toHaveLength(0)
  expect(wrapper.get('.el-table').text()).toContain('验收准备')
  const rows = wrapper.findAll('.el-table__body tr')
  expect(rows).toHaveLength(store.db.scenes.length)
  for (const { scene, name } of projects(store.db)) {
    const row = rows.find((item) => item.text().includes(name))
    expect(row.get('a').attributes('href')).toBe('/acceptance/' + scene.id)
    expect(row.text()).toContain('项就绪')
  }
})

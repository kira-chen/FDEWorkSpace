import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createRouter, createMemoryHistory } from 'vue-router'
import { createPinia } from 'pinia'
import ElementPlus, { ElMessageBox } from 'element-plus'
import { useWorkspace } from '../src/stores/workspace.js'
import Scenes from '../src/views/Scenes.vue'
import Acceptance from '../src/views/Acceptance.vue'
import Evaluation from '../src/views/Evaluation.vue'
import Home from '../src/views/Home.vue'
let wrapper, router, pinia, store
beforeEach(async () => {
  localStorage.clear()
  pinia = createPinia()
  store = useWorkspace(pinia)
  await store.load()
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: Home },
      { path: '/scenes/:id?', component: Scenes },
      { path: '/acceptance/:id?', component: Acceptance },
      { path: '/evaluation/:id?', component: Evaluation },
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
  vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm')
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
    { attachTo: document.body, global: { plugins: [pinia, router, ElementPlus] } },
  )
  await flushPromises()
}
async function button(name) {
  const node = wrapper.findAll('button').find((b) => b.text().trim() === name)
  expect(node, '按钮 ' + name).toBeDefined()
  await node.trigger('click')
  await flushPromises()
}
it('概览项目链接进入交付包，Skill 可直接发起带对象的评测', async () => {
  await enter('/')
  expect(wrapper.text()).toContain('采油厂中控监控分析师')
  await wrapper.get('a.project-row').trigger('click')
  await flushPromises()
  expect(wrapper.findAll('[role="tab"]').map((t) => t.text())).toEqual([
    '基本信息',
    '业务流程',
    'Skill',
    '知识',
    '连接器',
    '业务本体',
    '应用设计',
    '验收标准',
    '岗位发布',
  ])
  expect(wrapper.find('nav.switcher').exists()).toBe(false)
  expect(wrapper.get('[role="tab"][aria-selected="true"]').text()).toBe('基本信息')
  expect(wrapper.text()).toContain('需求背景')
  await wrapper
    .findAll('[role="tab"]')
    .find((t) => t.text() === 'Skill')
    .trigger('click')
  await flushPromises()
  await button('发起 Skill 评测')
  expect(router.currentRoute.value.path).toContain('/evaluation/')
  expect(wrapper.text()).toContain('现场来电受理与电子记录')
})
it('套用业务复核模板，补齐岗位编号并保存，重新加载后可提交模拟审核', async () => {
  const candidate = store.db.candidates.find((c) => c.status === '候选中')
  const id = await store.run('candidate.convert', { id: candidate.id }, '转化候选')
  await enter('/scenes/' + id)
  await button('套用业务复核模板')
  await wrapper.get('input[placeholder="如 IW-OG-1008"]').setValue('IW-OG-1008')
  await button('保存交付包')
  await store.load()
  expect(store.db.scenes[0].skills.length).toBe(1)
  expect(store.db.scenes[0].revision).toBe(2)
  vi.spyOn(ElMessageBox, 'prompt').mockResolvedValue({ value: '岗位配置确认' })
  await button('提交发布审核')
  await button('登记发布通过')
  expect(store.db.scenes[0].position.status).toBe('已发布')
})
it('签收意见不可为空，确认后只读并保留材料下载', async () => {
  const id = store.db.scenes[1].id
  await enter('/acceptance/' + id)
  await button('验收通过')
  const dialog = wrapper.get('.el-dialog')
  const submit = dialog.findAll('button').find((b) => b.text() === '验收通过')
  await submit.trigger('click')
  await flushPromises()
  expect(store.db.scenes[1].acceptance.status).toBe('待验收')
  await dialog.get('input').setValue('验收代表')
  for (const c of dialog.findAll('input[type=checkbox]')) await c.setValue(true)
  await dialog.get('textarea').setValue('试点需求已完成')
  await submit.trigger('click')
  await flushPromises()
  await store.load()
  expect(store.db.scenes[1].acceptance.status).toBe('已验收')
  expect(wrapper.text()).toContain('下载最近验收单')
})
async function switchTo(name) {
  const tab = wrapper.findAll('.scene [role=tab]').find((t) => t.text() === name)
  expect(tab, name + ' 独立页签').toBeDefined()
  await tab.trigger('click')
  await flushPromises()
}
it('场景列表可进入，分别维护知识与连接器，已发布状态保留直接编辑入口', async () => {
  await enter('/scenes')
  await wrapper.get('.toolbar input').setValue('中控')
  await flushPromises()
  await wrapper.get('.scene-card a.scene-title').trigger('click')
  await flushPromises()
  const s = store.db.scenes[0]
  expect(s.position.status).toBe('已发布')
  expect(wrapper.findAll('.scene [role="tab"]')).toHaveLength(9)
  await switchTo('知识')
  expect(wrapper.text()).toContain('采油二厂交接班规程')
  expect(wrapper.text()).not.toContain('list_call_intake_records')
  await button('新增知识')
  const drawer = wrapper.get('.el-drawer')
  await drawer.get('input[placeholder="请输入名称"]').setValue('来电复核规程')
  await button('保存')
  await flushPromises()
  const updated = store.db.scenes[0]
  expect(updated.position.status).toBe('待配置')
  expect(updated.position.version).toBe('v1.0.1')
  expect(updated.archive[0].position.status).toBe('已发布')
  expect(wrapper.text()).toContain('来电复核规程')
  await switchTo('连接器')
  expect(wrapper.text()).toContain('list_call_intake_records')
  expect(wrapper.text()).not.toContain('来电复核规程')
  await button('新增连接器')
  expect(wrapper.text()).toContain('读写权限')
  await button('取消')
  await switchTo('Skill')
  await button('编辑')
  const labels = wrapper.get('.el-drawer').text()
  expect(labels).toContain('关联知识')
  expect(labels).toContain('关联连接器')
  await button('取消')
  await wrapper.get('[title="返回列表"]').trigger('click')
  await flushPromises()
  expect(wrapper.get('.toolbar input').element.value).toBe('中控')
})
it('一个交付包每个面板均可就地维护，切换页签不会重挂整个详情', async () => {
  await enter('/scenes/' + store.db.scenes[0].id)
  const main = wrapper.get('.scene').element
  for (const [tab, action, label] of [
    ['业务流程', '编辑流程', '数据依赖清单'],
    ['基本信息', '编辑交付说明', '扩展字段'],
    ['业务本体', '编辑业务本体', '业务本体与对象关系'],
    ['Skill', '新增 Skill', 'Skill 名称'],
    ['应用设计', '编辑应用设计', '原型与设计稿'],
    ['应用设计', '新增页面功能', '所属模块'],
    ['验收标准', '编辑验收约定', '准确率达标线'],
    ['岗位发布', '编辑岗位配置', '采集字段'],
  ]) {
    await switchTo(tab)
    expect(wrapper.get('.scene').element).toBe(main)
    await button(action)
    expect(wrapper.get('.el-drawer').text()).toContain(label)
    await button('取消')
  }
})
it('新建与修改取消后不撤回在审岗位，不覆盖历史版本', async () => {
  const scene = store.db.scenes[5]
  await enter('/scenes/' + scene.id + '?tab=skills')
  await button('编辑')
  const drawer = wrapper.get('.el-drawer')
  await drawer.get('input[placeholder="请输入名称"]').setValue('修订后的技能')
  ElMessageBox.confirm.mockRejectedValueOnce('cancel')
  await button('保存')
  expect(drawer.exists()).toBe(true)
  expect(store.db.scenes[5].position.status).toBe('审核中')
  await button('取消')
  expect(store.db.scenes[5].skills[0].name).not.toBe('修订后的技能')
})
it('签收后保留明细，业务维护与评测入口同时锁定', async () => {
  await enter('/scenes/' + store.db.scenes[2].id)
  expect(wrapper.text()).toContain('验收锁定')
  for (const name of [
    '基本信息',
    '业务流程',
    'Skill',
    '知识',
    '连接器',
    '业务本体',
    '应用设计',
    '验收标准',
    '岗位发布',
  ]) {
    await switchTo(name)
    expect(wrapper.get('.scene').text()).not.toMatch(
      /新增 Skill|新增知识|新增连接器|新增页面功能|编辑流程|编辑岗位配置|维护验收指标|编辑交付说明|编辑业务本体|发起流程评测/,
    )
  }
})
it('场景内各自保留 Skill 与连接器筛选，跨签定位不受先前关键词遮挡', async () => {
  const scene = store.db.scenes[0]
  await enter('/scenes/' + scene.id + '?tab=skills')
  const find = () => wrapper.get('input[placeholder="搜索名称或说明"]')
  await find().setValue('电子记录')
  await switchTo('连接器')
  await find().setValue('工单')
  await switchTo('Skill')
  expect(find().element.value).toBe('电子记录')
  const link = wrapper.findAll('button.relation').find((v) => v.text() === 'list_call_intake_records')
  await link.trigger('click')
  await flushPromises()
  expect(find().element.value).toBe('')
  expect(wrapper.get('.focused-row').text()).toContain('list_call_intake_records')
})

it('基本信息允许维护交付备注和扩展字段，已发布版本、修订和评测保持不变', async () => {
  const scene = store.db.scenes[0]
  const before = JSON.stringify(store.db.evaluations)
  const url = '/scenes/' + scene.id + '?tab=basic&listQ=sample'
  await enter(url)
  const source = store.db.candidates.find((c) => c.id === scene.candidateId)
  expect(wrapper.text()).toContain(source.expectedValue)
  expect(wrapper.text()).toContain(source.workItems[1].plan)
  const candidate = wrapper.get('.background a').attributes('href')
  expect(router.resolve(candidate).query.from).toBe(url)
  expect(wrapper.findAll('a.progress').map((a) => a.attributes('href'))).toEqual([
    '/plans/' + store.db.plans.find((p) => p.sceneId === scene.id).id,
    '/evaluation/' + scene.id,
    '/acceptance/' + scene.id,
  ])
  await button('编辑交付说明')
  expect(wrapper.get('.el-drawer').text()).not.toContain('业务本体与对象关系')
  await wrapper.get('.el-drawer textarea').setValue('本期只交付历史样本分析')
  await button('添加字段')
  await wrapper.findAll('input[placeholder="字段名（必填）"]').at(-1).setValue('交付范围')
  await wrapper.findAll('textarea[placeholder="字段值"]').at(-1).setValue('采油二厂')
  await button('保存')
  expect(ElMessageBox.confirm).not.toHaveBeenCalled()
  await store.load()
  const current = store.db.scenes.find((s) => s.id === scene.id)
  expect(current.remark).toBe('本期只交付历史样本分析')
  expect(current.extensions.at(-1)).toMatchObject({ name: '交付范围', value: '采油二厂' })
  expect(current.revision).toBe(scene.revision)
  expect(current.position).toEqual(scene.position)
  expect(JSON.stringify(store.db.evaluations)).toBe(before)
  await switchTo('业务本体')
  expect(wrapper.text()).not.toContain('交付范围')
  expect(wrapper.text()).not.toContain('需求背景')
  await switchTo('基本信息')
  expect(wrapper.get('.remarks').text()).toContain('交付范围')
  await wrapper.get('aside button.link').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.query.tab).toBe('position')
})
it('失效页签回到基本信息，旧版链接仍能进入业务流程和知识', async () => {
  const path = '/scenes/' + store.db.scenes[0].id
  await enter(path + '?tab=unknown')
  for (const [tab, label] of [
    ['unknown', '基本信息'],
    ['resources', '知识'],
    ['development', '业务流程'],
  ]) {
    await router.replace({ path, query: { tab } })
    await flushPromises()
    expect(wrapper.get('.scene [role=tab][aria-selected=true]').text()).toBe(label)
  }
})

it('吸顶时新内容仍在视口内但被页签遮挡，只把工具栏移到页签正下方', async () => {
  await enter('/scenes/' + store.db.scenes[0].id + '?tab=flows')
  const body = wrapper.get('.tabbody').element
  const bar = wrapper.get('.tabbar').element
  body.scrollIntoView = vi.fn()
  vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue({ top: 62, bottom: 114 })
  const rect = vi.spyOn(body, 'getBoundingClientRect').mockReturnValue({ top: 30 })
  await switchTo('Skill')
  expect(body.scrollIntoView).toHaveBeenCalledWith({ block: 'start' })
  rect.mockReturnValue({ top: 114 })
  await switchTo('连接器')
  expect(body.scrollIntoView).toHaveBeenCalledTimes(1)
})

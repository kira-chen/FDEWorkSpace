import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import ElementPlus, { ElMessageBox, ElSelect } from 'element-plus'
import { useWorkspace } from '../src/stores/workspace.js'
import Customers from '../src/views/Customers.vue'
import Candidates from '../src/views/Candidates.vue'
import DeliveryFiles from '../src/components/DeliveryFiles.vue'

const host = { template: '<router-view :key="$route.path" />' }
let wrapper, router, store, pinia
beforeEach(async () => {
  window.localStorage.clear()
  pinia = createPinia()
  store = useWorkspace(pinia)
  await store.load()
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/customers/:id?', component: Customers },
      { path: '/candidates/:id?', component: Candidates },
      { path: '/scenes/:id', component: { template: '<div>场景卡片</div>' } },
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
  wrapper = undefined
  document.body.innerHTML = ''
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function enter(url) {
  await router.push(url)
  await router.isReady()
  wrapper = mount(host, { attachTo: document.body, global: { plugins: [pinia, ElementPlus, router] } })
  await flushPromises()
}
async function press(text) {
  const button = wrapper
    .findAll('button')
    .find((b) => !b.element.closest('.hidden-columns') && b.text().trim() === text)
  expect(button, '缺少按钮 ' + text).toBeDefined()
  await button.trigger('click')
  await flushPromises()
}

describe('需求调研视图', () => {
  it('编辑客户保留省市和销售咨询，修改名称后刷新工作区仍能读取', async () => {
    const initial = store.db.customers[0]
    await enter('/customers/' + initial.id)
    await press('编辑客户')
    expect(wrapper.get('.el-cascader input').element.value).toContain(initial.region[1])
    await wrapper.get('input[placeholder="填写签约或试点单位全称"]').setValue(' 西部数智建设公司 ')
    await press('保存客户')
    await store.load()
    const updated = store.db.customers.find((c) => c.id === initial.id)
    expect(updated.fullName).toBe('西部数智建设公司')
    expect(updated.region).toEqual(initial.region)
    expect(updated.iflytekSales).toBe(initial.iflytekSales)
    expect(updated.iflytekConsultant).toBe(initial.iflytekConsultant)
    expect(wrapper.text()).toContain('西部数智建设公司')
  })

  it('快捷入口移除 create 参数，放弃编辑不写回客户，详情展示关联候选', async () => {
    await enter('/customers?create=1')
    expect(router.currentRoute.value.query.create).toBeUndefined()
    expect(document.body.textContent).toContain('客户对接人 1')
    await press('取消')
    await press('新疆油田数智公司')
    expect(wrapper.text()).toContain('采油厂中控监控分析师')
    await press('编辑客户')
    const fullName = wrapper.get('input[placeholder="填写签约或试点单位全称"]')
    expect(fullName.element.value).toBe('新疆油田数智公司')
    await fullName.setValue('新的客户名称')
    expect(store.db.customers[0].fullName).toBe('新疆油田数智公司')
    vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm')
    await press('取消')
    expect(ElMessageBox.confirm).toHaveBeenCalledTimes(1)
    expect(store.db.customers[0].fullName).toBe('新疆油田数智公司')
  })
  it('从客户详情新增候选、跳至详情、转化并返回对应场景卡片', async () => {
    const customer = store.db.customers[0]
    await enter('/customers/' + customer.id)
    await press('新增候选场景')
    expect(wrapper.find('.discovery-form .el-select').text()).toContain(customer.fullName)
    await wrapper.get('[placeholder="如采油厂中控监控分析师"]').setValue('注水站日报助理')
    await wrapper.get('input[placeholder="姓名"]').setValue('秦峰')
    await wrapper.get('[placeholder="如核对计划停机井的恢复情况"]').setValue('核对注水站日报')
    await press('保存候选场景')
    const c = store.db.candidates.find((c) => c.positionName === '注水站日报助理')
    expect(c.customerId).toBe(customer.id)
    expect(router.currentRoute.value.path).toBe('/candidates/' + c.id)
    expect(wrapper.text()).toContain('核对注水站日报')
    vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm')
    await press('转为场景卡片')
    const converted = store.db.candidates.find((row) => row.id === c.id)
    expect(converted.status).toBe('已转化')
    expect(router.currentRoute.value.path).toBe('/scenes/' + converted.sceneId)
  })
  it('候选快捷筛选只显示匹配项，清除后可进入验收锁定的只读详情', async () => {
    await enter('/candidates?status=候选中')
    expect(wrapper.text()).toContain('井区生产晨会助理')
    expect(wrapper.text()).not.toContain('油藏动态分析师')
    await wrapper.get('input[placeholder*="搜索岗位"]').setValue('不存在的岗位')
    await flushPromises()
    expect(wrapper.text()).toContain('当前分组没有符合条件的场景')
    await press('重置')
    await press('油藏动态分析师')
    expect(wrapper.text()).toContain('来源信息已锁定')
    expect(wrapper.text()).toContain('查看场景卡片')
    expect(wrapper.findAll('button').map((b) => b.text().trim())).not.toContain('删除')
  })

  it('客户筛选、候选详情、跨模块关联、删除恢复均保留原分组和分页上下文', async () => {
    const user = store.db.customers[0]
    const page = '/customers?keyword=' + encodeURIComponent('新疆') + '&size=5'
    await enter(page)
    const original = router.currentRoute.value.fullPath
    await press(user.fullName)
    const detail = router.currentRoute.value.fullPath
    await press('采油厂中控监控分析师')
    await press('客户详情')
    expect(router.currentRoute.value.fullPath).toBe(detail)
    await press('客户管理')
    expect(router.currentRoute.value.fullPath).toBe(original)
    expect(wrapper.get('input[placeholder*="搜索客户"]').element.value).toBe('新疆')
    vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm')
    await press('删除')
    expect(wrapper.text()).not.toContain(user.fullName)
    await router.push(original + '&deleted=1')
    await flushPromises()
    await press(user.fullName)
    expect(wrapper.text()).toContain('可查阅历史信息')
    expect(wrapper.text()).not.toContain('编辑客户')
    await press('恢复客户')
    expect(wrapper.text()).toContain('编辑客户')
    await press('客户管理')
    expect(router.currentRoute.value.query.deleted).toBe('1')
    expect(wrapper.text()).not.toContain(user.fullName)
  })

  it('候选改选客户须确认，调研事项排序后保持痛点与方案共同移动', async () => {
    const row = store.db.candidates.find((c) => c.status === '候选中')
    const customer = store.db.customers.find((c) => c.id !== row.customerId)
    await enter('/candidates/' + row.id)
    await press('编辑')
    const select = wrapper.findComponent(ElSelect)
    vi.spyOn(ElMessageBox, 'confirm').mockRejectedValueOnce('cancel').mockResolvedValue('confirm')
    select.vm.$emit('update:modelValue', customer.id)
    await flushPromises()
    expect(wrapper.get('[placeholder="姓名"]').element.value).toBe(row.proposer.name)
    select.vm.$emit('update:modelValue', customer.id)
    await flushPromises()
    expect(wrapper.get('[placeholder="姓名"]').element.value).toBe('')
    await wrapper.get('[placeholder="姓名"]').setValue('卓越')
    await press('添加工作事项')
    await wrapper.findAll('[placeholder="如核对计划停机井的恢复情况"]').at(-1).setValue('检查井区数据')
    await wrapper.findAll('[placeholder="阻碍、频次、耗时或影响"]').at(-1).setValue('三套报表')
    await wrapper.findAll('[aria-label="上移工作事项"]').at(-1).trigger('click')
    await press('保存候选场景')
    const saved = store.db.candidates.find((c) => c.id === row.id)
    expect(saved.customerId).toBe(customer.id)
    expect(saved.proposer).toEqual({ name: '卓越', dept: '', position: '' })
    expect(saved.workItems.at(-2)).toMatchObject({ item: '检查井区数据', pain: '三套报表' })
    expect(saved.workItems.at(-1)).toEqual(row.workItems.at(-1))
  })

  it('无客户时在候选页连续建档，保留刚创建的客户供选择', async () => {
    await store.run('demo.empty', {}, '')
    vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm')
    await enter('/candidates?create=1')
    await wrapper.get('input[placeholder="填写签约或试点单位全称"]').setValue('渤海开发技术中心')
    wrapper.getComponent({ name: 'ElCascader' }).vm.$emit('update:modelValue', ['天津市', '滨海新区'])
    await wrapper.get('[placeholder="姓名"]').setValue('杨浩')
    await wrapper.get('[placeholder="销售负责人姓名"]').setValue('何栋')
    await wrapper.get('[placeholder="咨询负责人姓名"]').setValue('董晴')
    await press('保存客户')
    expect(store.db.customers).toHaveLength(1)
    expect(wrapper.get('.discovery-form .el-select').text()).toContain('渤海开发技术中心')
    expect(router.currentRoute.value.path).toBe('/candidates')
  })

  it('切换候选分组保留过滤、重置页码，恢复候选留在已删除分组', async () => {
    const row = store.db.candidates.find((c) => c.status === '候选中')
    await enter('/candidates?size=5&page=2')
    const tab = wrapper.findAll('[role=tab]').find((t) => t.text().startsWith('候选中'))
    await tab.trigger('click')
    await flushPromises()
    expect(router.currentRoute.value.query).toEqual({ size: '5', status: '候选中' })
    await wrapper.get('input[placeholder*="搜索岗位"]').setValue(row.positionName)
    await flushPromises()
    await press(row.positionName)
    const confirm = vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm')
    await press('删除')
    expect(router.currentRoute.value.query.keyword).toBe(row.positionName)
    await wrapper
      .findAll('[role=tab]')
      .find((t) => t.text().startsWith('已删除'))
      .trigger('click')
    await flushPromises()
    await press(row.positionName)
    expect(wrapper.text()).not.toContain('转为场景卡片')
    await press('恢复候选场景')
    await press('场景候选池')
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(router.currentRoute.value.query.status).toBe('已删除')
    expect(wrapper.text()).toContain('当前分组没有符合条件的场景')
  })

  it('同一附件组支持保留正文和读取反馈', async () => {
    wrapper = mount(DeliveryFiles, { global: { plugins: [ElementPlus] } })
    const input = wrapper.get('input[type=file]')
    Object.defineProperty(input.element, 'files', {
      value: [new File(['abc'], '当班记录.txt', { type: 'text/plain' })],
    })
    await input.trigger('change')
    await vi.waitFor(() => expect(wrapper.emitted('reading')).toEqual([[true], [false]]))
    expect(wrapper.emitted('update:modelValue')[0][0][0]).toMatchObject({
      name: '当班记录.txt',
      size: 3,
      dataUrl: 'data:application/octet-stream;base64,YWJj',
    })
  })

  it('从场景卡片查阅来源时两个返回入口都保留业务页签', async () => {
    const row = store.db.candidates.find((c) => c.sceneId)
    const source = '/scenes/' + row.sceneId + '?tab=knowledge'
    await enter('/candidates/' + row.id + '?from=' + encodeURIComponent(source))
    await press('查看场景卡片')
    expect(router.currentRoute.value.fullPath).toBe(source)
    router.back()
    await flushPromises()
    await press('场景卡片')
    expect(router.currentRoute.value.fullPath).toBe(source)
  })

  it('放弃弹窗必填校验、编辑修订和重新评估贯通，并保留原始依据', async () => {
    const row = store.db.candidates.find((c) => c.status === '候选中')
    await enter('/candidates/' + row.id)
    await press('放弃候选')
    const prompt = document.body.querySelector('.el-message-box')
    const confirm = prompt.querySelector('.el-message-box__btns .el-button--primary')
    confirm.click()
    await flushPromises()
    expect(prompt.textContent).toContain('请填写放弃原因')
    const input = prompt.querySelector('textarea')
    input.value = '暂无生产数据'
    input.dispatchEvent(new Event('input'))
    await flushPromises()
    confirm.click()
    await flushPromises()
    expect(store.db.candidates.find((c) => c.id === row.id).abandonReason).toBe('暂无生产数据')
    await press('编辑')
    await wrapper.get('.discovery-form textarea[maxlength="500"]').setValue('现场授权过期')
    await press('保存候选场景')
    expect(wrapper.text()).toContain('修订放弃原因')
    vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm')
    await press('重新评估')
    expect(wrapper.text()).toContain('暂无生产数据')
    expect(wrapper.text()).toContain('原放弃原因 · 现场授权过期')
    expect(wrapper.text()).toContain('转为场景卡片')
  })

  it('同名客户冲突可以定位在册档案，恢复不覆盖档案和历史关系', async () => {
    const original = store.db.customers[0]
    await store.run('customer.delete', { id: original.id }, '')
    const replacement = await store.run('customer.save', { ...original, id: undefined }, '')
    await enter('/customers/' + original.id)
    vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm')
    await press('恢复客户')
    expect(router.currentRoute.value.path).toBe('/customers/' + replacement)
    expect(wrapper.text()).toContain('该客户尚未提出候选场景')
    expect(store.db.customers.find((c) => c.id === original.id).deletedAt).toBeTruthy()
    expect(store.db.candidates.some((c) => c.customerId === original.id)).toBe(true)
  })
})

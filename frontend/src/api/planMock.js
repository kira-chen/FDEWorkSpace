// 项目计划：与场景卡片 1:1，新建卡片时自动创建
import { createTable, clone, byUpdatedDesc } from './mockPersist'
import { sceneTable, sceneRef } from './sceneMock'
import { customerRef } from './customerMock'
import { ensureWorkspace } from './evaluationStore'

const seed = () => [
  {
    id: 'PLN-0001', sceneId: 'SCN-0001',
    members: [
      { rid: 'M1', name: '付晨', side: '讯飞', role: '项目经理', duty: '' },
      { rid: 'M2', name: '待定', side: '讯飞', role: '开发', duty: '' }
    ],
    acceptance: [],
    tasks: [
      { rid: 'T1', type: 'Skill 配置', name: '现场来电受理与电子记录', assignee: { text: '待定' }, start: '', end: '', status: '已完成' },
      { rid: 'T2', type: 'Skill 配置', name: '油井SCADA定位与上下文', assignee: { text: '待定' }, start: '', end: '', status: '已完成' },
      { rid: 'T3', type: 'Skill 配置', name: '油井作业跟进', assignee: { text: '待定' }, start: '', end: '', status: '已完成' },
      { rid: 'T4', type: 'Skill 配置', name: '油井恢复巡检', assignee: { text: '待定' }, start: '', end: '', status: '已完成' },
      { rid: 'T5', type: 'Skill 配置', name: '油井现场咨询跟进', assignee: { text: '待定' }, start: '', end: '', status: '已完成' },
      { rid: 'T6', type: 'Skill 配置', name: '油井报警研判', assignee: { text: '待定' }, start: '', end: '', status: '已完成' },
      { rid: 'T7', type: 'Skill 配置', name: '油井事件闭环核验', assignee: { text: '待定' }, start: '', end: '', status: '已完成' }
    ],
    createdAt: '2026-12-21T09:00:00.000Z', updatedAt: '2026-12-21T09:00:00.000Z', deleted: false, deletedAt: null
  }
]

export const planTable = createTable('plans', 2, seed)

export function createPlanForScene(sceneId) {
  const plan = planTable.insert('PLN', { sceneId, members: [], tasks: [], acceptance: [] })
  ensureWorkspace(plan.id)
  return plan
}
export function getPlanByScene(sceneId) {
  return planTable.alive().find((p) => p.sceneId === sceneId) || createPlanForScene(sceneId)
}
/** 项目计划列表：每张有效场景卡片一行（筛选：场景卡片名称关键字、客户） */
export function listPlans({ keyword = '', customerId = '' } = {}) {
  return sceneTable
    .alive()
    .filter((s) => (!keyword || sceneRef(s.id)?.name.includes(keyword)) && (!customerId || s.customerId === customerId))
    .map((s) => {
      const p = getPlanByScene(s.id)
      const ends = p.tasks.map((t) => t.end).filter(Boolean).sort()
      return {
        ...p,
        sceneRef: sceneRef(s.id),
        customerRef: customerRef(s.customerId),
        memberCount: p.members.length,
        taskCount: p.tasks.length,
        doingCount: p.tasks.filter((t) => t.status === '进行中').length,
        doneCount: p.tasks.filter((t) => t.status === '已完成').length,
        latestEnd: ends[ends.length - 1] || ''
      }
    })
    .sort(byUpdatedDesc)
}
/** 项目计划详情：带场景卡片与客户显示名；场景卡片已删除时页面只读 */
export function getPlan(id) {
  const p = planTable.find(id)
  if (!p) return null
  const s = sceneTable.find(p.sceneId)
  return { ...p, sceneRef: sceneRef(p.sceneId), customerRef: customerRef(s?.customerId) }
}
function refreshAssignees(p) {
  p.tasks.forEach((t) => {
    const hit = t.assignee?.rid && p.members.find((m) => m.rid === t.assignee.rid)
    if (hit) t.assignee.name = hit.name
  })
}
export function saveMembers(sceneId, members) {
  const p = getPlanByScene(sceneId)
  const next = { members: clone(members), tasks: clone(p.tasks) }
  refreshAssignees(next)
  return planTable.update(p.id, next)
}
export function saveAcceptance(sceneId, acceptance) {
  const p = getPlanByScene(sceneId)
  return planTable.update(p.id, { acceptance: clone(acceptance) })
}
/** 新增 / 修改任务（按 rid） */
export function saveTask(sceneId, task) {
  const p = getPlanByScene(sceneId)
  const tasks = clone(p.tasks)
  const i = tasks.findIndex((t) => t.rid === task.rid)
  if (i >= 0) tasks[i] = clone(task)
  else {
    const max = tasks.reduce((m, t) => Math.max(m, Number(t.rid.slice(1)) || 0), 0)
    tasks.push({ ...clone(task), rid: `T${max + 1}` })
  }
  const next = { members: p.members, tasks }
  refreshAssignees(next)
  return planTable.update(p.id, { tasks: next.tasks })
}
export function removeTask(sceneId, rid) {
  const p = getPlanByScene(sceneId)
  return planTable.update(p.id, { tasks: p.tasks.filter((t) => t.rid !== rid) })
}
/** 交换两条任务位置（上移 / 下移） */
export function swapTasks(sceneId, ridA, ridB) {
  const p = getPlanByScene(sceneId)
  const tasks = clone(p.tasks)
  const a = tasks.findIndex((t) => t.rid === ridA)
  const c = tasks.findIndex((t) => t.rid === ridB)
  if (a < 0 || c < 0) return p
  ;[tasks[a], tasks[c]] = [tasks[c], tasks[a]]
  return planTable.update(p.id, { tasks })
}

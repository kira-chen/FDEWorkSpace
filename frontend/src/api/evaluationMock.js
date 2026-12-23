// 成效分析工作区与评测任务。一个项目计划对应一个工作区，工作区下可有多个 Skill / 关键流程任务。
import { clone, byUpdatedDesc, now } from './mockPersist'
import { sceneTable, sceneRef } from './sceneMock'
import { customerRef } from './customerMock'
import { planTable, getPlanByScene } from './planMock'
import { workspaceTable, taskTable, ensureWorkspace } from './evaluationStore'
import { callModel } from '@/config/modelClient'

function roundStats(round) {
  const judged = round.items.filter((item) => item.judgement !== '待判定').length
  const correct = round.items.filter((item) => item.judgement === '正确').length
  return { caseCount: round.items.length, judgedCount: judged, accuracy: judged ? correct / judged : null }
}

function targetInfo(scene, type, rid) {
  if (type === 'skill') {
    const skill = scene?.skills?.find((row) => row.rid === rid)
    return { name: skill?.name || '（Skill 已移除）', description: skill?.desc || '', knowledge: (skill?.knowledge || []).map((item) => item.name || item.text).filter(Boolean), connectors: (skill?.connectors || []).map((item) => item.name || item.text).filter(Boolean) }
  }
  const flow = scene?.flowList?.find((row) => row.rid === rid)
  return { name: flow?.name || '（流程已移除）', description: flow?.flowDesc || '', knowledge: [], connectors: (flow?.dataDependencies || []).map((item) => item.item).filter(Boolean), steps: (flow?.flowSteps || []).map((item) => `${item.name}：${item.action || ''}`).join('\n') }
}

function taskSummary(task, scene) {
  const sets = task.testSets || [{ id: 'TS1', name: '默认测试集', cases: task.cases || [], rounds: task.rounds || [] }]
  const rounds = sets.flatMap((set) => set.rounds || [])
  const last = rounds[rounds.length - 1]
  const target = targetInfo(scene, task.targetType, task.targetRid)
  return { ...clone(task), testSets: clone(sets), targetName: target.name, caseCount: sets.reduce((sum, set) => sum + set.cases.length, 0), roundCount: rounds.length, latestAccuracy: last ? roundStats(last).accuracy : null }
}

function workspaceSummary(workspace) {
  const plan = planTable.find(workspace.planId)
  const scene = plan && sceneTable.find(plan.sceneId)
  const targets = [{ type: 'skill', label: 'Skill', rows: (scene?.skills || []).map((row) => ({ rid: row.rid, name: row.name })) }, { type: 'flow', label: '关键流程', rows: (scene?.flowList || []).map((row) => ({ rid: row.rid, name: row.name })) }]
  targets.forEach((group) => group.rows.forEach((target) => createTask(workspace.id, group.type, target.rid)))
  const tasks = taskTable.alive().filter((task) => task.workspaceId === workspace.id).map((task) => taskSummary(task, scene))
  const latest = tasks.flatMap((task) => (task.testSets || []).flatMap((set) => (set.rounds || []).map((round) => ({ round, updatedAt: task.updatedAt })))).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))[0]
  return { ...clone(workspace), sceneId: scene?.id || '', sceneRef: sceneRef(scene?.id), customerRef: customerRef(scene?.customerId), taskCount: tasks.length, caseCount: tasks.reduce((sum, task) => sum + task.caseCount, 0), roundCount: tasks.reduce((sum, task) => sum + task.roundCount, 0), latestAccuracy: latest ? roundStats(latest.round).accuracy : null, tasks, targets }
}

export function getWorkspaceByScene(sceneId) {
  const plan = getPlanByScene(sceneId)
  return ensureWorkspace(plan.id)
}

export function listEvaluations() {
  sceneTable.all().forEach((scene) => getWorkspaceByScene(scene.id))
  return workspaceTable.alive().map(workspaceSummary).sort(byUpdatedDesc)
}

export function getEvaluation(id) {
  const workspace = workspaceTable.find(id)
  return workspace ? workspaceSummary(workspace) : null
}

export function getEvaluationByScene(sceneId) {
  return workspaceSummary(getWorkspaceByScene(sceneId))
}

export function createTask(workspaceId, targetType, targetRid) {
  const existing = taskTable.alive().find((task) => task.workspaceId === workspaceId && task.targetType === targetType && task.targetRid === targetRid)
  if (existing) return existing
  return taskTable.insert('EVT', { workspaceId, targetType, targetRid, testSets: [{ id: 'TS1', name: '默认测试集', cases: [], rounds: [] }] })
}

function getSet(task, setId) {
  if (!task.testSets) task.testSets = [{ id: 'TS1', name: '默认测试集', cases: task.cases || [], rounds: task.rounds || [] }]
  return task.testSets.find((set) => set.id === setId) || task.testSets[0]
}

export function saveCases(id, cases, setId) {
  const task = taskTable.find(id)
  if (!task) return null
  const rows = clone(cases).map((row, index) => ({ ...row, rid: row.rid || `TC${Date.now()}_${index}` }))
  const sets = clone(task.testSets || [{ id: 'TS1', name: '默认测试集', cases: task.cases || [], rounds: task.rounds || [] }])
  const target = sets.find((set) => set.id === (setId || sets[0].id)) || sets[0]
  target.cases = rows
  taskTable.update(id, { testSets: sets, cases: undefined, rounds: undefined })
  return getTask(id)
}

export function createTestSet(id, name) {
  const task = taskTable.find(id)
  if (!task) return null
  const sets = clone(task.testSets || [{ id: 'TS1', name: '默认测试集', cases: task.cases || [], rounds: task.rounds || [] }])
  const set = { id: `TS${Date.now()}`, name: name.trim(), cases: [], rounds: [] }
  sets.push(set)
  taskTable.update(id, { testSets: sets, cases: undefined, rounds: undefined })
  return getTask(id)
}

export function deleteTestSet(id, setId) {
  const task = taskTable.find(id)
  if (!task) return null
  const sets = clone(task.testSets || [{ id: 'TS1', name: '默认测试集', cases: task.cases || [], rounds: task.rounds || [] }])
  if (sets.length <= 1) return getTask(id)
  taskTable.update(id, { testSets: sets.filter((set) => set.id !== setId) })
  return getTask(id)
}

export function getTask(id) {
  const task = taskTable.find(id)
  if (!task) return null
  const workspace = workspaceTable.find(task.workspaceId)
  const plan = workspace && planTable.find(workspace.planId)
  const scene = plan && sceneTable.find(plan.sceneId)
  return { ...taskSummary(task, scene), workspaceId: task.workspaceId, sceneId: scene?.id || '', sceneRef: sceneRef(scene?.id), customerRef: customerRef(scene?.customerId) }
}

export async function runRound(id, onProgress, setId) {
  const task = taskTable.find(id)
  if (!task) return null
  const workspace = workspaceTable.find(task.workspaceId)
  const plan = workspace && planTable.find(workspace.planId)
  const scene = plan && sceneTable.find(plan.sceneId)
  const context = targetInfo(scene, task.targetType, task.targetRid)
  const set = getSet(task, setId)
  const items = []
  for (let i = 0; i < set.cases.length; i++) {
    const current = set.cases[i]
    const result = await callModel(current.input, context)
    items.push({ rid: current.rid, input: current.input, expected: current.expected, output: result.output, ok: result.ok, errorMsg: result.error, judgement: '待判定', note: '' })
    onProgress?.(i + 1, set.cases.length)
  }
  set.rounds = [...clone(set.rounds || []), { id: `R${(set.rounds || []).length + 1}`, ranAt: now(), items }]
  taskTable.update(id, { testSets: task.testSets })
  return getTask(id)
}

export function judgeItem(id, roundId, rid, judgement, note) {
  const task = taskTable.find(id)
  if (!task) return null
  const sets = clone(task.testSets || [])
  const item = sets.flatMap((set) => set.rounds || []).find((round) => round.id === roundId)?.items.find((row) => row.rid === rid)
  if (item) { item.judgement = judgement; item.note = note ?? item.note }
  taskTable.update(id, { testSets: sets })
  return getTask(id)
}

export const roundAccuracy = (round) => roundStats(round).accuracy
export const roundJudgedCount = (round) => roundStats(round).judgedCount

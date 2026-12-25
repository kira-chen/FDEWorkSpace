import { positionFields, positionChecks, nextVersion } from './position.js'
import { check, copy, locked, now, sceneName, customerName } from './common.js'
import { evaluationStats, evaluationTarget } from './evaluation.js'
import { planStats } from './plans.js'

function uniqueNames(rows, title) {
  const names = new Set()
  const field = title === 'Skill' ? 'Skill 名称' : title + '名称'
  for (const row of rows) {
    const value = row.name?.trim()
    check(
      value && value.length <= 300,
      (title === 'Skill' ? '请补全 ' : '请补全') + field + '（不超过 300 字）',
    )
    check(!names.has(value), field + '重复：' + value)
    names.add(value)
  }
}
export function normalize(scene) {
  for (const flow of scene.flows) {
    flow.steps = flow.nodes.map((n) => n.executor + ' · ' + n.name + ' ' + n.action).join(' → ')
  }
  for (const [type, key] of [
    ['知识', 'knowledge'],
    ['连接器', 'connectors'],
  ]) {
    scene[key] = scene.resources
      .filter((r) => r.type === type)
      .map((r) => r.name + ' · ' + r.description)
      .join('；')
  }
}

export function validatePackage(s) {
  check(Number.isInteger(s.threshold) && s.threshold >= 1 && s.threshold <= 100, '达标线须为 1 至 100 的整数')
  check(s.flows.length, '至少保留一条业务流程')
  for (const [rows, title] of [
    [s.flows, '流程'],
    [s.skills, 'Skill'],
    [s.resources.filter((r) => r.type === '知识'), '知识'],
    [s.resources.filter((r) => r.type === '连接器'), '连接器'],
    [s.app.pages, '功能'],
    [s.extensions, '扩展字段'],
  ]) {
    uniqueNames(rows, title)
    check(
      rows.every((r) => r.rid) && new Set(rows.map((r) => r.rid)).size === rows.length,
      '行标识重复或缺失',
    )
  }
  check(new Set(s.resources.map((r) => r.rid)).size === s.resources.length, '资源标识不可重复')
  for (const key of positionFields)
    check(s.position[key] === undefined || typeof s.position[key] === 'string', '岗位字段格式错误')
  check(typeof s.remark === 'string' && typeof s.ontology === 'string', '交付说明格式错误')
  for (const r of s.resources) {
    check(
      typeof r.provider === 'string' &&
        typeof r.description === 'string' &&
        ['知识', '连接器'].includes(r.type),
      '知识或连接器格式错误',
    )
    if (r.type === '连接器') check(r.protocol && r.access, '请填写连接器类型和读写权限')
    check(r.later === undefined || typeof r.later === 'boolean', '资源范围无效')
  }
  const hasSkill = (id) => s.skills.some((k) => k.rid === id)
  for (const f of s.flows) {
    for (const node of f.nodes) {
      check(node.name.trim(), '请填写流程步骤名称')
      check(!node.skillId || hasSkill(node.skillId), '流程步骤引用的 Skill 已移除，请重新选择')
    }
    for (const dep of f.dependencies) check(dep.name.trim(), '请填写依赖的数据项')
  }
  for (const skill of s.skills) {
    check(
      skill.resourceIds.every((id) => s.resources.some((r) => r.rid === id)),
      'Skill 引用的资源已移除，请重新选择',
    )
  }
  for (const page of s.app.pages)
    check(page.skillIds.every(hasSkill), '应用功能引用的 Skill 已移除，请重新选择')
}

export function readiness(s) {
  return [
    {
      label: '业务流程',
      ok:
        s.flows.length > 0 &&
        s.flows.every((f) => f.nodes.length && f.nodes.some((n) => n.executor === '人工')),
    },
    {
      label: 'Skill',
      ok:
        s.skills.length > 0 &&
        s.skills.every((k) => k.description.trim()) &&
        s.flows.every((f) => f.nodes.some((n) => n.executor === '数字员工' && n.skillId)),
    },
    {
      label: '数据与资源',
      ok:
        s.resources.every(
          (r) => r.ready || (r.later && !s.skills.some((k) => k.resourceIds.includes(r.rid))),
        ) && s.flows.every((f) => f.dependencies.every((d) => d.ready)),
    },
    {
      label: '应用设计',
      ok:
        s.app.mode === '仅集成岗位'
          ? !!s.app.description?.trim()
          : !!(
              s.app.name.trim() &&
              s.app.audience.trim() &&
              s.app.pages.length &&
              s.app.pages.every((p) => p.description.trim() && (p.skillIds.length || p.manual))
            ),
    },
    {
      label: '岗位配置',
      ok: !!(s.position.code.trim() && /^v\d+\.\d+\.\d+$/.test(s.position.version) && s.position.sop.trim()),
    },
    { label: '验收约定', ok: !!s.criteria.trim() },
  ]
}
export function resourceGapTab(s) {
  const missing = s.resources.find(
    (r) => !r.ready && (!r.later || s.skills.some((k) => k.resourceIds.includes(r.rid))),
  )
  return !missing ? 'flows' : missing.type === '知识' ? 'knowledge' : 'connectors'
}
export function gates(db, s) {
  const plan = db.plans.find((p) => p.sceneId === s.id)
  const stats = planStats(plan)
  const standardsOk =
    !!plan.standards?.length || (locked(db, s.id) && !s.acceptance.snapshot?.plan?.standards)
  const items = readiness(s)
  const gaps = items.filter((g) => !g.ok)
  const tabs = ['flows', 'skills', 'knowledge', 'app', 'position', 'criteria']
  const gapTab = gaps[0]?.label === '数据与资源' ? resourceGapTab(s) : tabs[items.findIndex((g) => !g.ok)]
  const tests = db.evaluations.filter((e) => e.sceneId === s.id)
  const passed = tests.filter((t) => evaluationStats(t, s).passed).length
  const source = db.candidates.find((c) => c.id === s.candidateId)
  const customer = db.customers.find((c) => c.id === s.customerId)
  const sourceIssue = customer?.deletedAt
    ? '客户已删除，请恢复客户'
    : source?.deletedAt
      ? '候选已删除，请恢复候选'
      : ''
  return [
    {
      name: '需求来源',
      ok: !!source && !source.deletedAt && db.customers.some((c) => c.id === s.customerId && !c.deletedAt),
      info: sourceIssue || '客户与来源候选均在册',
      url: customer?.deletedAt ? '/customers/' + s.customerId : '/candidates/' + s.candidateId,
    },
    {
      name: '交付包',
      ok: !gaps.length,
      info: items.filter((g) => g.ok).length + ' / 6 项准备就绪',
      url: '/scenes/' + s.id + (gapTab ? '?tab=' + gapTab : ''),
    },
    {
      name: '岗位发布',
      ok: s.position.status === '已发布',
      info: s.position.version + ' · ' + s.position.status,
      url: '/scenes/' + s.id + '?tab=position',
    },
    {
      name: '项目计划',
      ok: stats.total > 0 && stats.done === stats.total && standardsOk,
      info: !standardsOk ? '请补充验收指标' : stats.done + ' / ' + stats.total + ' 项完成',
      url: standardsOk ? '/plans/' + plan.id : '/scenes/' + s.id + '?tab=criteria',
    },
    {
      name: '成效分析',
      ok: tests.length > 0 && passed === tests.length,
      info: passed + ' / ' + tests.length + ' 项达标 · 准确率 ≥ ' + s.threshold + '%',
      url: '/evaluation/' + s.id,
    },
  ]
}

export function stage(db, s) {
  if (s.acceptance.status !== '未提交') return s.acceptance.status
  if (gates(db, s).every((g) => g.ok)) return '待提交'
  if (s.position.status === '审核中') return '发布审核'
  if (s.position.status !== '已发布') return '方案构建'
  if (db.evaluations.some((e) => e.sceneId === s.id)) return '效果评测'
  return s.position.status === '已发布' ? '应用联调' : '方案构建'
}

export function usedBy(db, s, rid) {
  return [
    ...s.flows.filter((f) => f.nodes.some((n) => n.skillId === rid)).map((f) => '流程「' + f.name + '」'),
    ...s.app.pages.filter((p) => p.skillIds.includes(rid)).map((p) => '页面「' + p.name + '」'),
    ...s.skills.filter((k) => k.resourceIds.includes(rid)).map((k) => 'Skill「' + k.name + '」'),
    ...db.evaluations
      .filter((e) => e.sceneId === s.id && e.targetRid === rid)
      .map((e) => '评测「' + e.name + '」'),
  ]
}
const contentFields = [
  'flows',
  'skills',
  'resources',
  'ontology',
  'criteria',
  'threshold',
  'remark',
  'extensions',
  'app',
]
// 业务归档仅保留文件清单，避免在下载材料中夹带内部附件或随轮次重复占用浏览器配额。
function evidence(data) {
  return JSON.parse(JSON.stringify(data, (key, value) => (key === 'dataUrl' ? undefined : value)))
}
function archive(s) {
  const { history, ...position } = s.position
  return evidence({
    revision: s.revision,
    at: now(),
    position,
    ...Object.fromEntries(contentFields.map((k) => [k, s[k]])),
  })
}
function openRevision(s, draft, note) {
  const pos = draft.position
  if (s.position.status === '已发布') {
    draft.archive = [archive(s), ...(s.archive || [])]
    pos.version = nextVersion(s.position.version)
  }
  pos.status = '待配置'
  pos.history.unshift({
    at: now(),
    status: '待配置',
    note,
    version: pos.version,
    revision: s.revision + 1,
    code: pos.code,
    action: s.position.status === '审核中' ? 'scene.withdraw' : 'scene.upgrade',
  })
}
export function requiresRevision(s, draft) {
  return (
    ['flows', 'skills', 'resources', 'ontology', 'app'].some(
      (k) => JSON.stringify(s[k]) !== JSON.stringify(draft[k]),
    ) || positionFields.some((k) => (s.position[k] || '') !== (draft.position[k] || '').trim())
  )
}

export function sceneAction(db, action, p) {
  const s = db.scenes.find((x) => x.id === p.id)
  check(s, '场景不存在')
  check(!locked(db, s.id), '验收期间及验收通过后不可变更')
  check(s.revision === p.revision, '交付包已更新，请刷新后重试')
  const pos = s.position
  const at = now()
  if (action === 'scene.save') {
    const draft = copy(s)
    for (const key of contentFields) draft[key] = copy(p[key])
    for (const key of positionFields)
      if (p.position[key] !== undefined) draft.position[key] = p.position[key].trim()
    const technical = requiresRevision(s, draft)
    const impactsTests = technical || s.threshold !== draft.threshold
    if (!technical && ['已发布', '审核中'].includes(pos.status))
      check(draft.criteria.trim(), '在审或已发布的交付包须保留验收说明')
    if (technical && ['审核中', '已发布'].includes(pos.status))
      check(p.confirmRevision === true, '请确认撤回审核或开启新版本')
    for (const t of db.evaluations.filter((t) => t.sceneId === s.id)) {
      check(
        !evaluationTarget(t, s) || evaluationTarget(t, draft),
        '已有评测「' + t.name + '」关联该对象，请先处理评测',
      )
    }
    validatePackage(draft)
    normalize(draft)
    check(JSON.stringify(draft) !== JSON.stringify(s), '尚无变更')
    if (technical && ['审核中', '已发布'].includes(pos.status))
      openRevision(s, draft, p.changeNote?.trim() || '更新交付包')
    if (impactsTests) draft.revision++
    draft.updatedAt = at
    Object.assign(s, draft)
    return
  }
  const transitions = {
    'scene.submit': [['待配置', '已驳回'], '审核中'],
    'scene.withdraw': [['审核中'], '待配置'],
    'scene.reject': [['审核中'], '已驳回'],
    'scene.publish': [['审核中'], '已发布'],
    'scene.upgrade': [['已发布'], '待配置'],
  }
  const [allowed, status] = transitions[action] || []
  check(allowed?.includes(pos.status), '当前岗位状态不支持该操作')
  const note = p.note?.trim() || ''
  if (['scene.reject', 'scene.upgrade'].includes(action)) check(note, '请填写原因或变更说明')
  if (action === 'scene.submit' || action === 'scene.publish') {
    check(
      !db.scenes.some(
        (x) =>
          x.id !== s.id &&
          x.customerId === s.customerId &&
          x.position.code === pos.code &&
          ['审核中', '已发布'].includes(x.position.status),
      ),
      '同一客户已有该编号的在审或已发布岗位，请核对岗位编号',
    )
    const missing = readiness(s).filter((x) => !x.ok)
    if (action === 'scene.submit') missing.push(...positionChecks(s).filter((x) => !x.ok))
    if (action === 'scene.submit')
      check(
        !s.flows.some((f) => f.nodes.some((n) => n.executor === '数字员工' && !n.skillId)),
        '请为数字员工步骤选择 Skill',
      )
    check(!missing.length, '请补全' + [...new Set(missing.map((x) => '「' + x.label + '」'))].join('、'))
  }
  if (action === 'scene.upgrade') {
    openRevision(s, s, note)
    s.revision++
    s.updatedAt = at
    return
  }
  pos.history.unshift({
    at,
    status,
    note,
    version: pos.version,
    revision: s.revision,
    code: pos.code,
    action,
  })
  pos.status = status
  s.updatedAt = at
}

export function acceptanceAction(db, action, p) {
  const s = db.scenes.find((x) => x.id === p.id)
  check(s, '场景不存在')
  const a = s.acceptance
  const incoming = action === 'acceptance.submit'
  const note = p.note?.trim(),
    actor = p.actor?.trim()
  check(actor && actor.length <= 40 && note && note.length <= 1000, '请完整填写经办人及意见')
  const status = {
    'acceptance.submit': '待验收',
    'acceptance.pass': '已验收',
    'acceptance.return': '已退回',
    'acceptance.withdraw': '未提交',
  }[action]
  check(
    status && (incoming ? ['未提交', '已退回'].includes(a.status) : a.status === '待验收'),
    '验收状态已变化',
  )
  if (action === 'acceptance.pass') {
    check(
      a.snapshot.revision === s.revision && gates(db, s).every((g) => g.ok),
      '验收条件发生变化，请先恢复来源档案或退回处理',
    )
  }
  if (action === 'acceptance.pass') {
    const standards = a.snapshot.plan.standards || []
    const checks = p.checks || []
    check(
      Array.isArray(checks) &&
        checks.length === standards.length &&
        standards.every(
          (r, i) =>
            checks[i]?.ok === true && ['metric', 'target', 'method'].every((k) => r[k] === checks[i][k]),
        ),
      '请逐项核对本批次验收指标',
    )
  }
  if (incoming) {
    const list = gates(db, s)
    check(
      list.every((g) => g.ok),
      '仍有未就绪的验收项',
    )
    const plan = db.plans.find((v) => v.sceneId === s.id)
    const source = db.candidates.find((c) => c.id === s.candidateId)
    const tests = db.evaluations
      .filter((t) => t.sceneId === s.id)
      .map((t) => ({
        name: t.name,
        target: evaluationTarget(t, s).name,
        round: t.rounds.length,
        roundId: t.rounds.at(-1).id,
        latest: t.rounds.at(-1),
        ...evaluationStats(t, s),
      }))
    a.snapshot = evidence({
      at: now(),
      customer: customerName(db, s.customerId),
      name: sceneName(db, s.id),
      baseline: source.baseline,
      goal: source.expectedValue,
      revision: s.revision,
      owner: s.owner,
      position: s.position,
      criteria: s.criteria,
      threshold: s.threshold,
      app: s.app.mode === '仅集成岗位' ? { ...s.app, pages: [], files: [] } : s.app,
      flows: s.flows,
      skills: s.skills,
      resources: s.resources.filter((r) => !r.later || s.skills.some((k) => k.resourceIds.includes(r.rid))),
      ontology: s.ontology,
      extensions: s.extensions,
      remark: s.remark,
      plan,
      tests,
    })
  }
  a.status = status
  a.records.unshift({
    status,
    note,
    actor,
    at: now(),
    revision: s.revision,
    ...(incoming ? { snapshot: a.snapshot } : {}),
    ...(action === 'acceptance.pass' ? { checks: copy(p.checks || []) } : {}),
  })
  s.updatedAt = now()
}

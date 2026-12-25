import { locked, today, uid } from './common.js'

export const TASK_TYPES = [
  '需求调研',
  '方案设计',
  '知识准备',
  '连接器对接',
  'Skill 配置',
  '定制开发',
  '测试验收',
  '上线部署',
  '培训推广',
  '其他',
]
export const TASK_STATES = ['未开始', '进行中', '已阻塞', '已完成']
export const MEMBER_ROLES = ['项目经理', 'FDE', '开发', '测试', '业务专家', '客户对接人', '其他']
export const MEMBER_SIDES = ['我方', '客户']

export function defaultStandards() {
  return [
    {
      metric: '关键字段完整率',
      target: '100%',
      method: '抽查双方确认的样本，逐项核对岗位必填字段。原始记录缺项时，应明确标出待补信息。',
    },
  ]
}

// 里程碑本身是一项可交付任务，完成时只计一次进度。
function templateFor(scene) {
  const scope = (name, fallback) => {
    const clean = name?.trim()
    if (!clean) return fallback
    return clean.length > 30 ? clean.slice(0, 29) + '…' : clean
  }
  const flow = scope(scene.flows?.[0]?.name, '岗位')
  const skill = scope(scene.skills?.[0]?.name, flow)
  const app = scope(scene.app?.name, '应用原型')
  return [
    ['需求调研', '梳理' + flow + '流程与痛点', '访谈一线人员，记录现行流程、例外情况及可量化的改进目标。', 0],
    ['方案设计', '确认交付范围与验收口径', '确认输入输出、人工复核节点、样本范围和达标阈值。', 1, true],
    ['知识准备', '整理' + flow + '样本与规程', '请业务专家复核样本有效性，标注适用范围与版本。', 1],
    ['连接器对接', '完成业务系统只读联调', '核对字段、单位、授权范围与接口异常时的处理方式。', 2],
    ['Skill 配置', '配置 Skill「' + skill + '」', '完善岗位 SOP、Skill 依赖和示例问题，核对平台配置。', 0],
    ['定制开发', '完成' + app + '与岗位联调', '验证上下文传递、人工确认和执行结果回填。', 2, true],
    ['测试验收', '复核评测样本与异常案例', '覆盖正常输入、数据缺失及权限受限场景，记录预期输出。', 1],
    ['测试验收', '执行' + flow + '回归评测', '在成效分析中记录实测结果，对未通过样本跟踪复测。', 0, true],
    ['培训推广', '完成试用反馈与操作培训', '收集试用意见，向业务人员讲解操作边界和人工接管方式。', 0],
    ['上线部署', '交接部署清单与回退预案', '核对交付版本、应用配置、责任人、回退步骤及验收材料。', 2, true],
  ]
}

export function createPlan(scene, progress = 0, customerExpert = '张海宁') {
  const members = [
    {
      rid: uid('member'),
      name: scene.owner || '待指定',
      side: '我方',
      role: 'FDE',
      duty: '负责现场调研、数字员工配置与交付协调',
    },
  ]
  // 真实转化只带入场景负责人。其他示例人员仅用于已有进度的演示种子。
  if (progress > 0) {
    members.push(
      {
        rid: uid('member'),
        name: customerExpert,
        side: '客户',
        role: '业务专家',
        duty: '确认业务规则、试用样本与验收口径',
      },
      { rid: uid('member'), name: '陈天宇', side: '我方', role: '开发', duty: '负责数据接口与应用联调' },
    )
  }
  const template = templateFor(scene)
  const done =
    progress >= 100 ? template.length : Math.max(0, Math.min(template.length - 1, Math.round(progress / 10)))
  const tasks = template.map(([type, name, description, member, milestone = false], index) => {
    const offset = (index - done) * 2
    return {
      rid: uid('task'),
      type,
      name,
      description,
      milestone,
      memberId: (members[member] || members[0]).rid,
      start: today(offset),
      end: today(offset + 1),
      reason: '',
      status: index < done ? '已完成' : index === done && progress > 0 ? '进行中' : '未开始',
    }
  })
  return {
    id: uid('plan'),
    sceneId: scene.id,
    members,
    tasks,
    standards: defaultStandards(),
    updatedAt: new Date().toISOString(),
  }
}

export function isOverdue(task, date = today()) {
  return task.status !== '已完成' && !!task.end && task.end < date
}

export function planStats(plan, date = today()) {
  const tasks = plan.tasks
  const done = tasks.filter((t) => t.status === '已完成').length
  const next = tasks
    .filter((t) => t.milestone && t.status !== '已完成')
    .sort((a, b) => a.end.localeCompare(b.end))[0]
  return {
    total: tasks.length,
    done,
    doing: tasks.filter((t) => t.status === '进行中').length,
    blocked: tasks.filter((t) => t.status === '已阻塞').length,
    overdue: tasks.filter((t) => isOverdue(t, date)).length,
    risks: tasks.filter((t) => t.status === '已阻塞' || isOverdue(t, date)).length,
    percent: tasks.length ? Math.floor((done * 100) / tasks.length) : 0,
    latestEnd: tasks.reduce((end, t) => (t.end > end ? t.end : end), ''),
    next: next || null,
  }
}

function requireRow(rows, rid, label) {
  const row = rows.find((item) => item.rid === rid)
  if (!row) throw new Error(label + '已不存在，请刷新后重试')
  return row
}

function field(value, label, max, required = true) {
  const text = typeof value === 'string' ? value.trim() : ''
  if (required && !text) throw new Error('请填写' + label)
  if (text.length > max) throw new Error(label + '不能超过 ' + max + ' 个字符')
  return text
}

function option(value, options, label) {
  if (!options.includes(value)) throw new Error('请选择有效的' + label)
  return value
}

export function standardRows(rows) {
  if (!Array.isArray(rows)) throw new Error('请核对验收指标')
  const metrics = new Set()
  return rows.map((row, index) => {
    const prefix = '第 ' + (index + 1) + ' 项'
    const metric = field(row?.metric, prefix + '指标名称', 60)
    if (metrics.has(metric)) throw new Error(prefix + '指标名称重复，请区分验证范围')
    metrics.add(metric)
    return {
      metric,
      target: field(row.target, prefix + '目标值', 80),
      method: field(row.method, prefix + '验证方式', 500),
    }
  })
}

function validateDate(date) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const parsed = new Date(date + 'T00:00:00Z')
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date
}

function memberFields(value) {
  return {
    name: field(value.name, '成员姓名', 32),
    side: option(value.side, MEMBER_SIDES, '所属方'),
    role: option(value.role, MEMBER_ROLES, '成员角色'),
    duty: field(value.duty, '职责说明', 300, false),
  }
}

export function isOwner(scene, member) {
  return !!member && member.side === '我方' && scene?.owner?.trim() === member.name.trim()
}

function saveMember(plan, scene, value) {
  const previous = value.rid && requireRow(plan.members, value.rid, '成员')
  const member = { rid: previous?.rid || uid('member'), ...memberFields(value) }
  if (plan.members.some((m) => m.rid !== member.rid && m.name === member.name && m.side === member.side)) {
    throw new Error('该所属方已有同名成员，请在姓名后补充部门等标识')
  }
  if (isOwner(scene, previous)) {
    if (member.side !== '我方') throw new Error('请先更换项目负责人，再修改所属方')
    scene.owner = member.name
  }
  if (previous) Object.assign(previous, member)
  else plan.members.push(member)
  return member.rid
}

function stateFields({ status, reason }) {
  return {
    status: option(status, TASK_STATES, '任务状态'),
    reason: status === '已阻塞' ? field(reason, '阻塞原因', 300) : '',
  }
}

function taskFields(plan, value) {
  if (!plan.members.some((m) => m.rid === value.memberId)) throw new Error('请选择本项目的责任人')
  if (!validateDate(value.start) || !validateDate(value.end)) throw new Error('请选择有效的起止日期')
  if (value.start > value.end) throw new Error('结束日期不能早于开始日期')
  return {
    type: option(value.type, TASK_TYPES, '任务类型'),
    name: field(value.name, '任务名称', 80),
    memberId: value.memberId,
    start: value.start,
    end: value.end,
    milestone: value.milestone === true,
    description: field(value.description, '交付说明', 1000, false),
    ...stateFields(value),
  }
}

function saveTask(plan, value) {
  const previous = value.rid && requireRow(plan.tasks, value.rid, '任务')
  const task = { rid: previous?.rid || uid('task'), ...taskFields(plan, value) }
  if (previous) Object.assign(previous, task)
  else plan.tasks.push(task)
  return task.rid
}

// 备份校验和增改共用业务规则。只校验，不修补或改写导入对象。
export function validatePlans(db) {
  const ensure = (ok) => {
    if (!ok) throw new Error('项目计划数据或成员关联无效，请核对备份文件')
  }
  const validRows = (rows) =>
    Array.isArray(rows) &&
    rows.every((r) => typeof r?.rid === 'string' && /^[\w-]{1,120}$/.test(r.rid)) &&
    new Set(rows.map((r) => r.rid)).size === rows.length
  ensure(Array.isArray(db.plans) && db.plans.length === db.scenes.length)
  const seen = new Set()
  for (const p of db.plans) {
    ensure(db.scenes.some((s) => s.id === p.sceneId) && !seen.has(p.sceneId))
    seen.add(p.sceneId)
    ensure(validRows(p.members) && validRows(p.tasks))
    standardRows(p.standards === undefined ? [] : p.standards)
    const names = new Set()
    for (const m of p.members) {
      const member = memberFields(m)
      const key = member.side + '/' + member.name
      ensure(!names.has(key) && typeof m.duty === 'string')
      names.add(key)
    }
    for (const t of p.tasks) {
      const task = taskFields(p, t)
      ensure(
        typeof t.milestone === 'boolean' && typeof t.description === 'string' && t.reason === task.reason,
      )
    }
    if (locked(db, p.sceneId)) ensure(p.tasks.length && p.tasks.every((t) => t.status === '已完成'))
  }
}

export function plansAction(db, action, payload) {
  const { planId, rid, value } = payload
  const plan = db.plans.find((p) => p.id === planId)
  const scene = plan && db.scenes.find((s) => s.id === plan.sceneId)
  if (!scene) throw new Error('项目计划或所属场景不存在')
  const owner = scene.owner
  if (locked(db, plan.sceneId)) throw new Error('场景已提交验收，项目计划只读')

  let result
  switch (action) {
    case 'plan.standards.save':
      plan.standards = standardRows(value)
      break
    case 'plan.member.transfer': {
      const source = requireRow(plan.members, rid, '原责任人')
      const target = requireRow(plan.members, payload.targetRid, '接收人')
      if (source === target) throw new Error('请选择其他项目成员')
      const tasks = plan.tasks.filter((t) => t.memberId === rid && t.status !== '已完成')
      if (!tasks.length) throw new Error('该成员已无待转交的任务')
      for (const task of tasks) task.memberId = target.rid
      break
    }
    case 'plan.member.owner': {
      const member = requireRow(plan.members, rid, '新负责人')
      if (member.side !== '我方') throw new Error('仅能指定我方成员担任项目负责人')
      if (isOwner(scene, member)) throw new Error('该成员已是项目负责人')
      scene.owner = member.name
      break
    }
    case 'plan.member.save':
      result = saveMember(plan, scene, value)
      break
    case 'plan.member.delete':
      if (isOwner(scene, requireRow(plan.members, rid, '成员')))
        throw new Error('请先更换项目负责人，再移除该成员')
      if (plan.tasks.some((t) => t.memberId === rid)) throw new Error('请先将该成员负责的任务转交给其他成员')
      plan.members = plan.members.filter((m) => m.rid !== rid)
      break
    case 'plan.task.save':
      result = saveTask(plan, value)
      break
    case 'plan.task.delete':
      requireRow(plan.tasks, rid, '任务')
      plan.tasks = plan.tasks.filter((t) => t.rid !== rid)
      break
    case 'plan.task.status': {
      const task = requireRow(plan.tasks, rid, '任务')
      Object.assign(task, stateFields(payload))
      break
    }
    case 'plan.task.move': {
      const task = requireRow(plan.tasks, rid, '任务')
      const other = requireRow(plan.tasks, payload.targetRid, '目标任务')
      const index = plan.tasks.indexOf(task)
      plan.tasks[plan.tasks.indexOf(other)] = task
      plan.tasks[index] = other
      break
    }
    default:
      throw new Error('不支持的项目计划操作')
  }
  plan.updatedAt = new Date().toISOString()
  if (owner !== scene.owner) scene.updatedAt = plan.updatedAt
  return result
}

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { today } from '../src/api/common.js'
import { createPlan, isOverdue, planStats, plansAction, validatePlans } from '../src/api/plans.js'
import { convert } from '../src/api/convert.js'
import { gates } from '../src/api/scenes.js'
import { seed } from '../src/api/seed.js'

function setup(progress = 0) {
  const scene = { id: 'SCN-a', owner: '李工', acceptance: { status: '未提交' } }
  const plan = createPlan(scene, progress)
  const db = { plans: [plan], scenes: [scene] }
  const run = (action, payload) => plansAction(db, 'plan.' + action, { planId: plan.id, ...payload })
  return { scene, plan, db, run }
}

test('转化自动生成唯一计划，沿用负责人和业务事项，禁止重复转化', () => {
  const db = { plans: [], scenes: [] }
  const candidate = {
    id: 'CAN',
    customerId: 'CUS',
    positionName: '巡检员',
    status: '候选中',
    workItems: [{ item: '站场巡检' }],
    flowCharts: [],
    solutionNeed: '生成巡检摘要',
  }
  const id = convert(db, candidate)
  const [plan] = db.plans
  assert.equal(plan.sceneId, id)
  assert.equal(plan.members[0].name, db.scenes[0].owner)
  assert.equal(plan.members.length, 1)
  assert.equal(plan.tasks.length, 10)
  assert.match(plan.tasks[0].name, /站场巡检/)
  assert.equal(plan.tasks.find((t) => t.type === 'Skill 配置').name, '配置 Skill「站场巡检」')
  assert.ok(plan.tasks.every((t) => t.status === '未开始' && t.memberId === plan.members[0].rid))
  assert.equal(new Set(plan.tasks.map((t) => t.rid)).size, 10)
  assert.throws(() => convert(db, candidate), /已处理/)
  assert.equal(db.plans.length, 1)
})

test('有效期含截止当天，阻塞与逾期去重，最近未完成里程碑按截止时间确定', () => {
  const { plan } = setup(40)
  const [a, b, c] = plan.tasks.slice(4)
  Object.assign(a, { status: '已阻塞', end: today(-1), milestone: true })
  Object.assign(b, { status: '未开始', end: today() })
  Object.assign(c, { status: '进行中', end: today(-2), milestone: true })
  assert.equal(isOverdue(b), false)
  assert.equal(isOverdue(b, today(1)), true)
  assert.equal(isOverdue(plan.tasks[0]), false)
  const stats = planStats(plan)
  assert.equal(stats.done, 4)
  assert.equal(stats.overdue, 2)
  assert.equal(stats.blocked, 1)
  assert.equal(stats.risks, 2)
  assert.equal(stats.percent, 40)
  assert.equal(stats.next.rid, c.rid)
  assert.equal(planStats(createPlan({ id: 'X' }, 100)).next, null)
  assert.equal(planStats({ tasks: [] }).percent, 0)
})

test('成员以 ID 关联，改名保留分工，同方重名、越界身份和带任务移除均拦截', () => {
  const { plan, run } = setup()
  const person = plan.members[0]
  const task = plan.tasks[0]
  run('member.save', { value: { ...person, name: '  陈工 ' } })
  assert.equal(person.name, '陈工')
  assert.equal(task.memberId, person.rid)
  assert.throws(() => run('member.save', { value: { ...person, rid: null } }), /同名/)
  assert.throws(() => run('member.save', { value: { ...person, role: '系统管理员' } }), /角色/)
  const rid = run('member.save', { value: { ...person, rid: undefined, side: '客户' } })
  run('task.save', { value: { ...task, memberId: rid } })
  assert.throws(() => run('member.delete', { rid }), /转交/)
  run('task.save', { value: { ...task, memberId: person.rid } })
  run('member.delete', { rid })
  assert.equal(plan.members.length, 1)
  assert.throws(() => run('member.delete', { rid }), /不存在/)
})

test('任务新增、修改、调整顺序、移除，失效 ID 不允许转新增', () => {
  const { run, plan } = setup()
  const [first, middle] = plan.tasks
  const value = { ...first, rid: undefined, name: '  独立验证  ', start: '2028-02-29', end: '2028-02-29' }
  const rid = run('task.save', { value })
  const task = plan.tasks.at(-1)
  assert.equal(task.name, '独立验证')
  assert.equal(task.rid, rid)
  run('task.save', { value: { ...task, milestone: true, description: '现场核对' } })
  assert.equal(task.milestone, true)
  assert.equal(task.description, '现场核对')
  run('task.move', { rid, targetRid: first.rid })
  assert.equal(plan.tasks[0], task)
  assert.equal(plan.tasks[1], middle)
  assert.equal(plan.tasks.at(-1), first)
  run('task.delete', { rid })
  assert.throws(() => run('task.save', { value: task }), /不存在/)
  assert.throws(() => run('task.move', { rid: first.rid, targetRid: rid }), /不存在/)
  assert.equal(plan.tasks.length, 10)
})

test('非法日期、责任人、状态及超长字段不允许写入', () => {
  const { run, plan } = setup()
  const before = structuredClone(plan)
  for (const invalid of [
    { memberId: 'OTHER' },
    { type: '未知' },
    { name: '  ' },
    { name: 'X'.repeat(81) },
    { start: '2026-02-29' },
    { end: '2026-09-31' },
    { start: '2027-01-01', end: '2026-12-31' },
    { status: '已取消' },
    { status: '已阻塞', reason: '   ' },
    { description: 'X'.repeat(1001) },
  ]) {
    assert.throws(() => run('task.save', { value: { ...plan.tasks[0], ...invalid } }))
  }
  assert.deepEqual(plan, before)
})

test('阻塞须说明原因，解除后清空原因，完成后支持重开', () => {
  const { run, plan } = setup()
  const task = plan.tasks[0]
  const change = (status, reason) => run('task.status', { rid: task.rid, status, reason })
  assert.throws(() => change('已阻塞'), /阻塞原因/)
  assert.equal(task.status, '未开始')
  change('已阻塞', ' 尚未开通权限 ')
  assert.equal(task.reason, '尚未开通权限')
  change('进行中')
  assert.equal(task.reason, '')
  change('已完成')
  assert.equal(planStats(plan).done, 1)
  change('未开始')
  assert.equal(planStats(plan).done, 0)
})

test('验收期间和通过后锁定所有写操作，退回后恢复', () => {
  const { scene, plan, run } = setup()
  for (const state of ['待验收', '已验收']) {
    scene.acceptance.status = state
    for (const action of [
      'member.save',
      'member.delete',
      'task.save',
      'task.move',
      'task.status',
      'task.delete',
    ]) {
      assert.throws(() => run(action, {}), /只读/)
    }
  }
  scene.acceptance.status = '已退回'
  run('task.status', { rid: plan.tasks[0].rid, status: '已完成' })
  assert.equal(planStats(plan).done, 1)
})

test('项目计划验收项要求至少一项任务且全部完成，不允许空表通过', () => {
  const db = seed()
  const scene = db.scenes.find((s) => s.acceptance.status === '未提交')
  const plan = db.plans.find((p) => p.sceneId === scene.id)
  const ready = () => gates(db, scene).find((g) => g.name === '项目计划').ok
  plan.tasks = plan.tasks.slice(0, 1)
  const task = plan.tasks[0]
  task.status = '进行中'
  assert.equal(ready(), false)
  task.status = '已完成'
  assert.equal(ready(), true)
  plan.tasks = []
  assert.equal(ready(), false)
})

test('导入校验拦截重复计划、失效人员、伪日期、缺失原因与锁定后未完成任务', () => {
  const original = seed()
  validatePlans(original)
  for (const inject of [
    (p) => {
      p.tasks[0].memberId = 'unknown'
    },
    (p) => {
      p.members.push({ ...p.members[0] })
    },
    (p) => {
      p.tasks[0].start = '2026-02-31'
    },
    (p) => {
      p.tasks[0].status = '已阻塞'
      p.tasks[0].reason = ''
    },
    (p) => {
      p.tasks[0].status = '进行中'
    },
    (p, db) => {
      p.sceneId = db.plans[0].sceneId
    },
  ]) {
    const db = structuredClone(original)
    inject(db.plans[1], db)
    assert.throws(() => validatePlans(db))
  }
})

test('同一计划的验收指标按行维护，拒绝重名、空值和越长值，验收锁定后禁止修改', () => {
  const { run, plan, scene, db } = setup()
  const original = structuredClone(plan.standards)
  const value = { metric: ' 完整率 ', target: '≥ 95%', method: '逐条复核关键字段' }
  for (const rows of [[value, value], [{ ...value, method: ' ' }], [{ ...value, target: 'A'.repeat(81) }]]) {
    assert.throws(() => run('standards.save', { value: rows }))
    assert.deepEqual(plan.standards, original)
  }
  run('standards.save', { value: [value] })
  assert.equal(plan.standards[0].metric, '完整率')
  validatePlans(db)
  scene.acceptance.status = '待验收'
  assert.throws(() => run('standards.save', { value: [] }), /只读/)
})

test('转交只影响未完成的任务，保留原状态、历史责任人和里程碑', () => {
  const { run, plan } = setup(50)
  const [from, to] = plan.members
  const before = structuredClone(plan.tasks)
  assert.throws(() => run('member.transfer', { rid: from.rid, targetRid: from.rid }), /其他项目/)
  assert.throws(() => run('member.transfer', { rid: from.rid, targetRid: 'other' }), /接收人/)
  run('member.transfer', { rid: from.rid, targetRid: to.rid })
  assert.deepEqual(
    plan.tasks,
    before.map((t) => (t.status === '已完成' || t.memberId !== from.rid ? t : { ...t, memberId: to.rid })),
  )
  assert.throws(() => run('member.transfer', { rid: from.rid, targetRid: to.rid }), /已无/)
})

test('项目任务齐备但已清空验收指标时，项目计划不满足验收条件', () => {
  const db = seed(),
    scene = db.scenes.find((s) => s.acceptance.status === '未提交')
  const plan = db.plans.find((p) => p.sceneId === scene.id)
  plan.tasks.forEach((t) => {
    t.status = '已完成'
    t.reason = ''
  })
  const gate = () => gates(db, scene).find((g) => g.name === '项目计划')
  assert.equal(gate().ok, true)
  plansAction(db, 'plan.standards.save', { planId: plan.id, value: [] })
  assert.equal(gate().ok, false)
})

test('我方成员担任唯一负责人，换人和改名不改任务分工，禁止直接删除或变更所属方', () => {
  const { run, plan, scene } = setup(10)
  const [first, customer, next] = plan.members
  const before = structuredClone(plan.tasks)
  assert.throws(() => run('member.owner', { rid: customer.rid }), /我方/)
  assert.throws(() => run('member.owner', { rid: 'other' }), /不存在/)
  run('member.owner', { rid: next.rid })
  assert.equal(scene.owner, next.name)
  assert.throws(() => run('member.owner', { rid: next.rid }), /已是/)
  assert.throws(() => run('member.delete', { rid: next.rid }), /更换项目负责人/)
  assert.throws(() => run('member.save', { value: { ...next, side: '客户' } }), /更换项目负责人/)
  run('member.save', { value: { ...next, name: '杨继平' } })
  run('member.save', { value: { ...first, name: '李工（技术组）' } })
  assert.equal(scene.owner, '杨继平')
  assert.deepEqual(before, plan.tasks)
  scene.acceptance.status = '待验收'
  assert.throws(() => run('member.owner', { rid: first.rid }), /只读/)
})

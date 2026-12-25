import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copy, today } from '../src/api/common.js'
import { createApi, dispatch } from '../src/api/index.js'
import { seed, emptyData } from '../src/api/seed.js'
import { scaffold } from '../src/api/template.js'
import { gates, stage } from '../src/api/scenes.js'
import { report } from '../src/utils/report.js'
import { KEY, BACKUP, parseBackup, restore, envelope, validate } from '../src/api/persistence.js'
import { inbox } from '../src/api/overview.js'

function memory() {
  const values = new Map()
  return {
    getItem(key) {
      return values.get(key) ?? null
    },
    setItem(key, value) {
      values.set(key, value)
    },
  }
}
test('首次访问，概览计数、风险与台账可交叉定位', () => {
  const db = seed()
  assert.deepEqual(
    [db.customers.length, db.candidates.length, db.plans.length, db.scenes.length, db.evaluations.length],
    [6, 11, 6, 6, 4],
  )
  assert.equal(inbox(db).length, 5)
  assert.equal(inbox(db)[0].label, '项目风险')
  assert.equal(stage(db, db.scenes[1]), '待验收')
  assert.equal(stage(db, db.scenes[2]), '已验收')
  assert.equal(stage(db, db.scenes[5]), '发布审核')
  validate(db)
})

test('空库起步，转化、岗位驳回再发布、任务、评测、整改、再次签收、交付快照', () => {
  const db = emptyData()
  const run = (name, params) => {
    const out = dispatch(db, name, params)
    validate(db)
    return out
  }
  const customerId = run('customer.save', {
    fullName: '测试采油厂',
    region: ['陕西省', '西安市'],
    contacts: [{ name: '李工' }],
    iflytekSales: '周工',
    iflytekConsultant: '刘工',
  })
  const candidateId = run('candidate.save', {
    customerId,
    positionName: '交班记录员',
    proposedAt: today(),
    proposer: { name: '李工' },
    workItems: [{ item: '交接班整理', pain: '纸质交班' }],
    solutionNeed: '从班组记录提取待办',
  })
  const id = run('candidate.convert', { id: candidateId })
  const scene = db.scenes[0],
    plan = db.plans[0],
    candidate = db.candidates[0]
  const command = (action, note = '') => run('scene.' + action, { id, revision: scene.revision, note })
  assert.equal(scene.flows[0].description, candidate.solutionNeed)
  assert.equal(plan.tasks.length, 10)
  assert.throws(() => command('submit'), /请补全/)
  const draft = scaffold(scene, candidate)
  draft.position.code = 'IW-OG-2000'
  run('scene.save', draft)
  assert.equal(scene.revision, 2)
  assert.throws(() => run('scene.save', draft), /已更新/)
  command('submit')
  assert.throws(() => run('scene.save', copy(scene)), /尚无变更/)
  command('reject', '补充复核规则')
  const revised = copy(scene)
  revised.position.sop += '未核实不得提交。'
  run('scene.save', revised)
  command('submit')
  command('withdraw')
  command('submit')
  command('publish')
  const sign = (action, note) =>
    run('acceptance.' + action, {
      id,
      note,
      actor: '验收代表',
      checks: plan.standards.map((r) => ({ ...r, ok: true })),
    })
  assert.throws(() => sign('submit', '提前申请'), /未就绪/)
  for (const task of plan.tasks) run('plan.task.status', { planId: plan.id, rid: task.rid, status: '已完成' })
  const taskId = run('evaluation.create', {
    sceneId: id,
    targetType: 'skill',
    targetRid: scene.skills[0].rid,
    name: '交班样本',
    withExamples: true,
  })
  const evaluate = () => {
    run('evaluation.run', { id: taskId })
    const round = db.evaluations[0].rounds.at(-1)
    for (const item of round.items)
      run('evaluation.judge', { id: taskId, roundId: round.id, rid: item.rid, judgement: '正确' })
  }
  evaluate()
  assert.ok(gates(db, scene).every((g) => g.ok))
  sign('submit', '请验收')
  assert.throws(() => command('upgrade', '升级版本'), /不可变更/)
  sign('return', '调整说明')
  command('upgrade', '更新 SOP')
  assert.equal(scene.position.version, 'v1.0.1')
  assert.equal(scene.acceptance.records[1].snapshot.position.version, 'v1.0.0')
  command('submit')
  command('publish')
  assert.throws(() => sign('submit', '旧评测不可用'), /未就绪/)
  evaluate()
  sign('submit', '重新验收')
  sign('pass', '确认通过')
  assert.match(report(scene.acceptance.snapshot, scene.acceptance.records.slice(0, 2)), /v1.0.1/)
  assert.throws(() => run('candidate.delete', { id: candidateId }), /锁定/)
  assert.throws(() => sign('withdraw', '误撤回'), /状态已变化/)
  assert.equal(inbox(db).length, 0)
})
test('撤回和退回后才可继续编辑，客户改名不污染快照，删除来源后不能通过', () => {
  const db = seed(),
    s = db.scenes[1],
    c = db.customers.find((c) => c.id === s.customerId)
  const old = s.acceptance.snapshot.customer
  dispatch(db, 'customer.save', { ...c, fullName: '新的单位名称' })
  assert.equal(s.acceptance.snapshot.customer, old)
  dispatch(db, 'customer.delete', { id: c.id })
  assert.throws(() => dispatch(db, 'acceptance.pass', { id: s.id, actor: '李工', note: '通过' }), /恢复来源/)
  dispatch(db, 'acceptance.withdraw', { id: s.id, actor: '林工', note: '更新客户名称' })
  assert.equal(s.acceptance.status, '未提交')
  validate(db)
})
test('完整 Axios 请求在刷新后恢复，过期标签页拒写，错误文件不改变数据', async () => {
  const storage = memory()
  const first = createApi(() => storage),
    other = createApi(() => storage)
  const load = async (client) => (await client.get('/workspace')).data.item
  const original = await load(first)
  await load(other)
  const empty = await first.post('/commands', { action: 'demo.empty' })
  assert.deepEqual(empty.data.item.data, emptyData())
  await assert.rejects(() => other.post('/commands', { action: 'demo.reset' }), /其他标签页/)
  assert.deepEqual((await load(other)).data, emptyData())
  await assert.rejects(
    () => first.post('/commands', { action: 'demo.import', payload: { raw: 'bad' } }),
    /JSON/,
  )
  assert.deepEqual((await load(other)).data, emptyData())
  await first.post('/commands', { action: 'demo.import', payload: { raw: JSON.stringify(original) } })
  assert.deepEqual((await load(other)).data, original.data)
})
test('损坏时恢复上一快照，双损坏时用演示集，过新版本保留原文', () => {
  const storage = memory()
  const saved = JSON.stringify(envelope(emptyData()))
  storage.setItem(BACKUP, saved)
  storage.setItem(KEY, '{')
  assert.deepEqual(restore(storage).item.data, emptyData())
  storage.setItem(KEY, 'invalid')
  storage.setItem(BACKUP, 'invalid')
  assert.equal(restore(storage).item.data.customers.length, 6)
  const next = JSON.stringify({ ...JSON.parse(saved), version: 999 })
  storage.setItem(KEY, next)
  assert.throws(() => restore(storage), /较新版本/)
  assert.equal(storage.getItem(KEY), next)
})
test('迁移格式 1，拒绝断链、重复计划和错误评测版本', () => {
  const item = envelope(seed())
  item.version = 1
  delete item.data.logs
  delete item.data.candidates[0].priority
  const out = parseBackup(JSON.stringify(item))
  assert.equal(out.version, 4)
  assert.equal(out.data.candidates[0].priority, '中')
  const broken = (fn) => {
    const data = copy(out.data)
    fn(data)
    assert.throws(() => validate(data))
  }
  broken((db) => (db.plans[0].sceneId = db.plans[1].sceneId))
  broken((db) => (db.candidates[0].customerId = 'unknown'))
  broken((db) => (db.evaluations[0].caseRevision = 0))
  broken((db) => (db.scenes[0].skills[0].resourceIds = ['absent']))
})
test('存储超额未发布内存变更，释放后原请求可重试', async () => {
  const storage = memory(),
    client = createApi(() => storage)
  await client.get('/')
  const base = storage.getItem(KEY),
    save = storage.setItem
  storage.setItem = (key, value) => {
    if (key === KEY) throw new Error('quota')
    save(key, value)
  }
  await assert.rejects(() => client.post('/commands', { action: 'demo.empty' }), /空间不足/)
  assert.equal(storage.getItem(KEY), base)
  storage.setItem = save
  assert.deepEqual((await client.post('/commands', { action: 'demo.empty' })).data.item.data, emptyData())
})

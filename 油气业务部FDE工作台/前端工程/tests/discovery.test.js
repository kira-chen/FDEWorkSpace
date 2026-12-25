import test from 'node:test'
import assert from 'node:assert/strict'
import { discoveryAction, newCandidate, newCustomer, validateDiscovery } from '../src/api/discovery.js'
import { customerName, sceneName, today } from '../src/api/common.js'
import { seed, emptyData } from '../src/api/seed.js'
import { gates } from '../src/api/scenes.js'

function sampleCustomer(name = '南区采油作业中心') {
  return {
    ...newCustomer(),
    fullName: name,
    region: ['新疆维吾尔自治区', '克拉玛依市'],
    iflytekSales: ' 林晓 ',
    iflytekConsultant: '肖涛',
    contacts: [{ name: '何林', dept: '指挥中心' }],
  }
}
function sampleCandidate(customerId) {
  return {
    ...newCandidate(customerId),
    positionName: '中控值班员',
    proposer: { name: '何林' },
    workItems: [
      { item: '来电受理', pain: '依赖纸笔' },
      { item: '恢复复核', plan: '查询运行记录' },
    ],
    solutionNeed: '提取来电要素',
    flowCharts: [
      { name: '作业.pdf', size: 3096, type: 'application/pdf', uploadedAt: new Date().toISOString() },
    ],
  }
}
function setup() {
  const db = emptyData()
  const run = (action, payload) => discoveryAction(db, action, payload)
  const customerId = run('customer.save', sampleCustomer())
  const id = run('candidate.save', sampleCandidate(customerId))
  return { db, run, customerId, id, candidate: db.candidates[0] }
}

test('客户字段、空白检查及同名恢复冲突', () => {
  const { db, run, customerId } = setup()
  assert.equal(db.customers[0].iflytekSales, '林晓')
  assert.throws(() => run('customer.save', sampleCustomer(' 南区采油作业中心 ')), /已建档/)
  assert.throws(
    () => run('customer.save', { ...sampleCustomer('西站'), contacts: [{ name: '  ' }] }),
    /对接人姓名/,
  )
  assert.throws(() => run('customer.save', { ...sampleCustomer('西站'), region: ['天津市'] }), /省份和城市/)
  run('customer.delete', { id: customerId })
  run('customer.save', sampleCustomer())
  validateDiscovery(db)
  assert.throws(() => run('customer.restore', { id: customerId }), /同名客户/)
  run('customer.save', { ...db.customers[0], fullName: '南区采油中心二部' })
  run('customer.restore', { id: customerId })
  assert.equal(customerName(db, customerId), '南区采油作业中心')
})

test('候选校验拒绝重复事项、空白姓名、未来时间、错误附件和无效客户', () => {
  const { db, run, customerId } = setup()
  const save = (data) => run('candidate.save', { ...sampleCandidate(customerId), ...data })
  assert.throws(() => save({ workItems: [{ item: '日报' }, { item: ' 日报' }] }), /重复/)
  assert.throws(() => save({ proposer: { name: '  ' } }), /提出人姓名/)
  assert.throws(() => save({ proposedAt: today(1) }), /提出日期/)
  assert.throws(() => save({ proposedAt: '2021-02-29' }), /提出日期/)
  assert.throws(() => save({ commFiles: [{}] }), /文件大小/)
  assert.throws(() => save({ dataReady: '未知' }), /数据条件/)
  assert.throws(() => save({ customerId: 'missing' }), /有效客户/)
  assert.equal(db.candidates.length, 1)
})

test('放弃必须有原因，状态字段不能通过编辑覆盖，重新评估后才可转化', () => {
  const { run, candidate, id } = setup()
  assert.throws(() => run('candidate.abandon', { id, reason: '\t' }), /放弃原因/)
  run('candidate.abandon', { id, reason: ' 现场数据暂不可用 ' })
  run('candidate.save', {
    ...candidate,
    status: '候选中',
    abandonReason: '',
    sceneId: 'injected',
    deletedAt: '2026',
  })
  assert.equal(candidate.status, '已放弃')
  assert.equal(candidate.abandonReason, '现场数据暂不可用')
  assert.equal(candidate.sceneId, null)
  assert.equal(candidate.deletedAt, null)
  assert.throws(() => run('candidate.convert', { id }), /无法转化/)
  run('candidate.reopen', { id })
  assert.equal(candidate.status, '候选中')
  assert.equal(candidate.abandonReason, '')
  assert.throws(() => run('candidate.reopen', { id }), /已放弃/)
})

test('转化一次生成交付包和计划，流程复制与岗位引用使用不同语义', () => {
  const { db, run, candidate, id } = setup()
  const sceneId = run('candidate.convert', { id })
  assert.equal(candidate.sceneId, sceneId)
  assert.equal(candidate.status, '已转化')
  assert.equal(db.scenes[0].candidateId, id)
  assert.equal(db.plans[0].sceneId, sceneId)
  assert.equal(db.evaluations.length, 0)
  const { flows } = db.scenes[0]
  assert.deepEqual(
    flows.map((f) => f.name),
    ['来电受理', '恢复复核'],
  )
  assert.deepEqual(
    flows.map((f) => f.description),
    ['提取来电要素', '查询运行记录'],
  )
  assert.deepEqual(flows[0].files, candidate.flowCharts)
  assert.notEqual(flows[0].files, candidate.flowCharts)
  run('candidate.save', { ...candidate, positionName: '值班助理', solutionNeed: '更新需求', flowCharts: [] })
  assert.equal(sceneName(db, sceneId), '值班助理')
  assert.equal(flows[0].description, '提取来电要素')
  assert.equal(flows[0].files.length, 1)
  assert.throws(() => run('candidate.save', { ...candidate, customerId: 'x' }), /不可更换客户/)
  assert.throws(() => run('candidate.convert', { id }), /无法转化/)
  assert.equal(db.scenes.length, 1)
  assert.equal(db.plans.length, 1)
})

test('客户与候选软删除不级联，恢复前拦截转化或验收', () => {
  const { db, run, customerId, id } = setup()
  run('customer.delete', { id: customerId })
  assert.match(customerName(db, customerId), /已删除/)
  assert.throws(() => run('candidate.convert', { id }), /恢复原客户/)
  run('customer.restore', { id: customerId })
  const sceneId = run('candidate.convert', { id })
  run('candidate.delete', { id })
  assert.equal(db.scenes[0].id, sceneId)
  assert.match(sceneName(db, sceneId), /已删除/)
  assert.equal(gates(db, db.scenes[0])[0].ok, false)
  run('candidate.restore', { id })
  assert.equal(gates(db, db.scenes[0])[0].ok, true)
  assert.equal(db.candidates[0].status, '已转化')
})

test('待验收、已验收均锁定来源候选，备份中的错误附件拒绝进入工作台', () => {
  const db = seed()
  for (const state of ['待验收', '已验收']) {
    const scene = db.scenes.find((s) => s.acceptance.status === state)
    const c = db.candidates.find((c) => c.id === scene.candidateId)
    assert.throws(() => discoveryAction(db, 'candidate.delete', c), /锁定/)
    assert.throws(() => discoveryAction(db, 'candidate.save', c), /锁定/)
  }
  db.candidates[0].flowCharts.push({ name: '空白文件' })
  assert.throws(() => validateDiscovery(db), /文件大小/)
})

test('修订放弃原因和重新评估保留依据，转换时沿用调整后的事项顺序', () => {
  const { run, candidate, id, db } = setup()
  run('candidate.abandon', { id, reason: '暂缓生产数据访问' })
  assert.throws(() => run('candidate.save', { ...candidate, abandonReason: '   ' }), /放弃原因/)
  run('candidate.save', {
    ...candidate,
    abandonReason: ' 昨日停用数据授权 ',
    workItems: [...candidate.workItems].reverse(),
  })
  assert.equal(candidate.abandonReason, '昨日停用数据授权')
  run('candidate.reopen', { id })
  run('candidate.convert', { id })
  assert.deepEqual(
    candidate.decisions.map((e) => e.label),
    ['转为场景卡片', '重新评估', '修订放弃原因', '放弃候选'],
  )
  assert.equal(candidate.decisions[1].reason, '昨日停用数据授权')
  assert.equal(candidate.decisions[3].reason, '暂缓生产数据访问')
  assert.equal(db.scenes[0].flows[0].name, '恢复复核')
  validateDiscovery(db)
})

test('附件原件可随候选和首条业务流程保存，拒绝伪造正文、过大附件和新同名附件', () => {
  const { run, candidate, id, db } = setup()
  const file = { ...candidate.flowCharts[0], size: 3, dataUrl: 'data:application/octet-stream;base64,YWJj' }
  const save = (...files) => run('candidate.save', { ...candidate, flowCharts: files })
  assert.throws(() => save(file, { ...file, name: '作业.PDF' }), /重复/)
  assert.throws(() => save({ ...file, size: 4 }), /内容与大小/)
  assert.throws(() => save({ ...file, size: 300 * 1024 + 1 }), /300 KB/)
  assert.throws(() => save({ ...file, dataUrl: 'invalid' }), /内容与大小/)
  save(file)
  run('candidate.convert', { id })
  assert.deepEqual(db.scenes[0].flows[0].files, [file])
  validateDiscovery(JSON.parse(JSON.stringify(db)))
})

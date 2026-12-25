import { test } from 'node:test'
import assert from 'node:assert/strict'
import { seed } from '../src/api/seed.js'
import { dispatch } from '../src/api/index.js'
import { copy } from '../src/api/common.js'
import { positionChecks } from '../src/api/position.js'
import { validate, parseBackup, envelope, VERSION } from '../src/api/persistence.js'
import { readiness, usedBy } from '../src/api/scenes.js'
import { evaluationStats } from '../src/api/evaluation.js'
test('受控修改已发布岗位，旧版、关联和评测证据均保留，评测需要重测', () => {
  const db = seed(),
    s = db.scenes[0],
    draft = copy(s)
  assert.ok(positionChecks(s).every((v) => v.ok))
  assert.ok(usedBy(db, s, s.skills[0].rid).some((v) => v.includes('评测')))
  const old = draft.skills[0].name
  draft.skills[0].name = '接听来电辅助记录'
  assert.throws(() => dispatch(db, 'scene.save', draft), /确认/)
  assert.equal(s.position.status, '已发布')
  dispatch(db, 'scene.save', { ...draft, confirmRevision: true })
  assert.equal(s.position.version, 'v1.0.1')
  assert.equal(s.archive[0].skills[0].name, old)
  assert.equal(s.flows[0].nodes[1].skillId, s.skills[0].rid)
  assert.equal(evaluationStats(db.evaluations[0], s).status, '待重测')
  const next = copy(s)
  next.flows[0].nodes.reverse()
  dispatch(db, 'scene.save', next)
  assert.equal(s.archive.length, 1)
  validate(db)
})
test('已发布岗位仅改备注和约定不触发发版，调整达标线仅使评测过期', () => {
  const db = seed(),
    s = db.scenes[0]
  dispatch(db, 'scene.save', { ...copy(s), remark: '增加后续范围' })
  assert.equal(s.revision, 1)
  dispatch(db, 'scene.save', { ...copy(s), threshold: 91 })
  assert.equal(s.revision, 2)
  assert.equal(s.position.status, '已发布')
  assert.equal(evaluationStats(db.evaluations[0], s).status, '待重测')
  validate(db)
})
test('后续规划资源只有被引用才影响就绪，纯集成岗位按集成说明交付', () => {
  const db = seed(),
    s = db.scenes[0]
  assert.equal(s.resources.filter((r) => r.protocol === 'MCP').length, 7)
  assert.ok(readiness(s).every((v) => v.ok))
  s.skills[0].resourceIds.push(s.resources.at(-1).rid)
  assert.ok(!readiness(s)[2].ok)
  s.skills[0].resourceIds.pop()
  s.app.mode = '仅集成岗位'
  s.app.description = ''
  assert.ok(!readiness(s)[3].ok)
  s.app.description = '只通过已有业务入口调用'
  s.app.pages = []
  assert.ok(readiness(s)[3].ok)
})
test('待验收不能漏填检查或改目标值，快照不含附件原件与非本次范围', () => {
  const db = seed(),
    s = db.scenes[1]
  const run = (action, p = {}) =>
    dispatch(db, 'acceptance.' + action, { id: s.id, note: '核对范围', actor: '李工', ...p })
  run('withdraw')
  s.app.mode = '仅集成岗位'
  s.app.description = '已有入口'
  s.resources.push({
    rid: 'R-test',
    name: '后续规划',
    type: '知识',
    provider: '甲方',
    ready: false,
    description: '新资料',
    later: true,
  })
  s.flows[0].files.push({
    name: '测试资料.txt',
    size: 1,
    dataUrl: 'data:;base64,YQ==',
    uploadedAt: new Date().toISOString(),
  })
  run('submit')
  const a = s.acceptance.snapshot
  assert.equal(a.flows[0].files[0].dataUrl, undefined)
  assert.equal(a.app.pages.length, 0)
  assert.ok(!a.resources.some((r) => r.rid === 'R-test'))
  assert.throws(() => run('pass'), /逐项/)
  const checks = a.plan.standards.map((v) => ({ ...v, ok: true }))
  assert.throws(() => run('pass', { checks: checks.map((v) => ({ ...v, target: '任意' })) }), /逐项/)
  run('pass', { checks })
  validate(db)
})
test('不覆盖旧版自定义资料、归档和核验意见，旧版缺失的指标不补造', () => {
  const b = envelope(seed())
  b.version = 2
  const s = b.data.scenes[0]
  s.remark = '我的模拟输入记录'
  s.resources[1].name = 'SCADA 运行参数（模拟）'
  const old = copy(b.data.scenes[2].acceptance)
  delete b.data.plans[0].standards
  const next = parseBackup(JSON.stringify(b))
  assert.equal(next.version, VERSION)
  assert.equal(next.data.scenes[0].resources[1].name, 'SCADA 历史运行参数')
  assert.equal(next.data.scenes[0].remark, '我的模拟输入记录')
  assert.deepEqual(next.data.plans[0].standards, [])
  assert.deepEqual(next.data.scenes[2].acceptance, old)
})
test('已发布中控岗从预置待判定、完成计划到签收，后续资源和错乱的历史材料不会混入有效记录', () => {
  const db = seed(),
    s = db.scenes[0],
    t = db.evaluations.find((t) => t.sceneId === s.id)
  const command = (action, data) => {
    dispatch(db, action, data)
    validate(db)
  }
  const round = t.rounds.at(-1)
  for (const item of round.items)
    if (item.judgement === '待判定')
      command('evaluation.judge', { id: t.id, roundId: round.id, rid: item.rid, judgement: '正确' })
  const plan = db.plans.find((p) => p.sceneId === s.id)
  for (const row of plan.tasks)
    if (row.status !== '已完成')
      command('plan.task.status', { planId: plan.id, rid: row.rid, status: '已完成' })
  const request = { id: s.id, actor: '刘工', note: '仅核验本期已确认的脱敏历史数据' }
  command('acceptance.submit', request)
  assert.equal(s.acceptance.snapshot.tests[0].accuracy, 100)
  assert.equal(s.acceptance.snapshot.resources.filter((r) => r.later).length, 0)
  command('acceptance.pass', { ...request, checks: plan.standards.map((r) => ({ ...r, ok: true })) })
  const backup = envelope(db)
  const test = backup.data.scenes[0].acceptance.snapshot.tests[0]
  test.latest.items = '格式有误'
  assert.throws(() => parseBackup(JSON.stringify(backup)))
})
test('平台九项要求在发布前校验，审核中编辑需明确同意撤回', () => {
  const db = seed(),
    s = db.scenes[5]
  const draft = copy(s)
  draft.position.questions = '问题甲\n问题乙\n问题丙\n问题甲'
  assert.throws(() => dispatch(db, 'scene.save', draft), /撤回审核/)
  assert.equal(s.position.status, '审核中')
  dispatch(db, 'scene.save', { ...draft, confirmRevision: true })
  assert.equal(s.position.status, '待配置')
  assert.equal(s.position.version, 'v1.0.0')
  assert.throws(() => dispatch(db, 'scene.submit', { id: s.id, revision: s.revision }), /示例问题/)
  validate(db)
})

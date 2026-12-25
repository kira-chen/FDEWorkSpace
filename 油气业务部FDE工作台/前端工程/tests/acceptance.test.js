import test from 'node:test'
import assert from 'node:assert/strict'
import { seed } from '../src/api/seed.js'
import { acceptanceAction } from '../src/api/scenes.js'
import { acceptanceBatches, deliveryPackage, report } from '../src/utils/report.js'
import { inbox, projects } from '../src/api/overview.js'

test('同一版本依次退回、撤回、重新提交和验收，按提交分批且保留当次标准与样本', () => {
  const db = seed()
  const scene = db.scenes.find((s) => s.acceptance.status === '待验收')
  const acceptance = scene.acceptance
  const plan = db.plans.find((p) => p.sceneId === scene.id)
  const submit = (key, note, checks) =>
    acceptanceAction(db, 'acceptance.' + key, { id: scene.id, actor: '王工', note, checks })
  const first = structuredClone(acceptance.snapshot)
  submit('return', '需补充现场核对依据')
  plan.standards.push({ metric: '关键记录有来源', target: '全量', method: '调阅台账' })
  submit('submit', '补充第一批材料')
  submit('withdraw', '更正来源记录')
  submit('submit', '已补齐 <复核> 材料')
  assert.throws(() => submit('pass', '已通过', []), /逐项核对/)
  assert.throws(
    () =>
      submit(
        'pass',
        '已通过',
        plan.standards.map((s) => ({ ...s, metric: '替换', ok: true })),
      ),
    /逐项核对/,
  )
  submit(
    'pass',
    '材料已核实',
    plan.standards.map((s) => ({ ...s, ok: true })),
  )
  const batches = acceptanceBatches(acceptance)
  assert.deepEqual(
    batches.map((b) => b.number),
    [3, 2, 1],
  )
  assert.deepEqual(
    batches.map((b) => b.status),
    ['已验收', '已撤回', '已退回'],
  )
  assert.deepEqual(batches[2].snapshot, first)
  assert.equal(batches[0].events[1].checks.length, plan.standards.length)
  for (const b of batches) {
    assert.deepEqual(
      b.events.map((e) => !!e.snapshot),
      [false, false],
    )
    assert.equal(b.events[0].status, '待验收')
  }
  const prints = batches.map((b) => report(b.snapshot, [...b.events].reverse(), b.number))
  assert.match(prints[0], /第 3 次提交 · 已验收/)
  assert.match(prints[0], /^## Skill$/m)
  assert.match(prints[0], /已补齐 &lt;复核&gt; 材料/)
  assert.match(prints[0], /关键记录有来源.*已核对/)
  assert.ok(prints[0].indexOf('已补齐') < prints[0].indexOf('材料已核实'))
  assert.doesNotMatch(prints[0], /更正来源记录|本地演示|模拟操作/)
  assert.match(prints[1], /更正来源记录/)
  assert.doesNotMatch(prints[2], /关键记录有来源/)
  assert.ok(prints[2].includes(first.tests[0].latest.items[0].input))
})

test('早期验收材料未保存用例明细和分项指标时不引用后续记录', () => {
  const db = seed()
  const scene = db.scenes.find((s) => s.acceptance.status === '待验收')
  const acceptance = scene.acceptance
  const { snapshot, events } = acceptanceBatches(acceptance)[0]
  delete snapshot.plan.standards
  delete snapshot.tests[0].latest
  assert.match(report(snapshot, events), /本次提交未留存用例明细/)
})

test('冻结与导出保留三类文件清单，无原件及后续未引用资源，兼容旧快照', () => {
  const db = seed()
  const scene = db.scenes.find((s) => s.acceptance.status === '待验收')
  const action = (key) =>
    acceptanceAction(db, 'acceptance.' + key, { id: scene.id, actor: '周工', note: '整理范围' })
  action('withdraw')
  const file = (name) => ({
    name,
    type: 'text/plain',
    size: 1,
    uploadedAt: new Date().toISOString(),
    dataUrl: 'data:text/plain;base64,QQ==',
  })
  scene.flows[0].files = [file('流程图.txt')]
  scene.app.files = [file('设计稿.txt')]
  const knowledge = scene.resources.find((r) => r.type === '知识')
  knowledge.files = [file('操作规程.txt')]
  knowledge.later = true
  assert.ok(scene.skills.some((skill) => skill.resourceIds.includes(knowledge.rid)))
  const later = { ...knowledge, rid: 'future', name: '后续资料', files: [file('后期资料.txt')], ready: false }
  scene.resources.push(later)
  scene.app.pages.push({
    rid: 'manual',
    manual: true,
    name: '人工核对',
    fields: '班组、井号',
    description: '现场复核',
    skillIds: [],
  })
  action('submit')
  const batch = acceptanceBatches(scene.acceptance)[0]
  assert.doesNotMatch(JSON.stringify(batch), /dataUrl|后续资料|后期资料/)
  assert.ok(knowledge.files[0].dataUrl)
  // 早期备份可能包含附件正文和多余的后续资源。导出不得污染历史原件或带出额外内容。
  const old = structuredClone(batch)
  old.snapshot.app.files = scene.app.files
  old.snapshot.resources.push(later)
  const markdown = report(old.snapshot, old.events)
  const json = deliveryPackage(old)
  for (const text of [markdown, json]) {
    assert.doesNotMatch(text, /dataUrl|base64|后续资料|后期资料/)
    assert.match(text, /流程图.txt/)
    assert.match(text, /设计稿.txt/)
    assert.match(text, /操作规程.txt/)
  }
  assert.match(markdown, /人工处理/)
  assert.match(markdown, /后续规划 · 本期已引用/)
  assert.ok(old.snapshot.app.files[0].dataUrl)
  old.snapshot.app.mode = '仅集成岗位'
  assert.doesNotMatch(deliveryPackage(old), /设计稿.txt|人工核对/)
  assert.doesNotMatch(report(old.snapshot, old.events), /设计稿.txt|人工核对/)
})

test('未留存新字段的历史单显示未记录，不能臆测后续核对结论', () => {
  const db = seed()
  const scene = db.scenes.find((s) => s.acceptance.status === '已验收')
  const batch = acceptanceBatches(scene.acceptance)[0]
  const s = batch.snapshot
  delete s.tests[0].round
  delete s.tests[0].correct
  delete s.tests[0].total
  delete s.tests[0].latest.items[0].source
  delete s.position.icon
  delete s.position.claim
  delete s.position.name
  delete s.app.description
  delete s.skills[0].resourceIds
  delete batch.events[1].checks
  const markdown = report(s, [...batch.events].reverse())
  assert.match(markdown, /轮次未记录/)
  assert.match(markdown, /核对结果未记录/)
  assert.match(markdown, /输出来源　未记录/)
  assert.doesNotMatch(markdown, /undefined|NaN|null|已核对/)
})

test('工作概览跟随退回、再提交及验收，已验收只计入一项', () => {
  const db = seed()
  const scene = db.scenes.find((s) => s.acceptance.status === '待验收')
  const accepted = () => projects(db).filter((p) => p.status === '已验收').length
  const count = accepted()
  const task = () =>
    inbox(db)
      .filter((t) => t.url === '/acceptance/' + scene.id)
      .map((t) => t.title)
  const apply = (key) =>
    acceptanceAction(db, 'acceptance.' + key, {
      id: scene.id,
      actor: '王工',
      note: '材料核对',
      checks: scene.acceptance.snapshot.plan.standards.map((s) => ({ ...s, ok: true })),
    })
  assert.deepEqual(task(), ['确认交付清单与验收意见'])
  apply('return')
  assert.deepEqual(task(), ['处理退回意见'])
  apply('submit')
  assert.deepEqual(task(), ['确认交付清单与验收意见'])
  apply('pass')
  assert.deepEqual(task(), [])
  assert.equal(accepted(), count + 1)
})

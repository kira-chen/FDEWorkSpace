import test from 'node:test'
import assert from 'node:assert/strict'
import { seed } from '../src/api/seed.js'
import { previewDefinition, previewDraft, previewValues } from '../src/api/preview.js'

test('来电、恢复巡检与报警复核分步带入，计划恢复时间不能替代报警发生时间', async () => {
  const scene = seed().scenes[0]
  const snapshot = structuredClone(scene)
  const [call, patrol, alarm] = scene.app.pages
  const callDefinition = previewDefinition(scene, call)
  assert.equal(callDefinition.skills[0].name, '现场来电受理与电子记录')
  assert.deepEqual(
    callDefinition.resources.map((r) => r.type),
    ['知识', '连接器', '连接器', '连接器'],
  )
  const record = await previewDraft(call, callDefinition, previewValues(callDefinition))
  assert.equal(record.due, '09:00')
  assert.equal(record.well, '甲区 17 号井')
  const patrolDefinition = previewDefinition(scene, patrol)
  assert.deepEqual(previewValues(patrolDefinition, record), [record.well, record.due, '待现场确认'])
  const reviewed = await previewDraft(patrol, patrolDefinition, previewValues(patrolDefinition, record))
  const alarmDefinition = previewDefinition(scene, alarm)
  const data = previewValues(alarmDefinition, reviewed)
  assert.deepEqual(data, ['', '', reviewed.summary])
  const result = await previewDraft(alarm, alarmDefinition, data)
  assert.deepEqual(result.missing, ['报警编号', '发生时间'])
  assert.deepEqual(scene, snapshot)
})

test('自定义功能解析字段，拒绝未绑定 Skill、空白及超长输入', async () => {
  const scene = { skills: [{ rid: 's', name: '按序整理' }] }
  const page = { name: '作业信息', fields: ' 甲、乙,丙；丁\n 甲 ', skillIds: [] }
  const unbound = previewDefinition(scene, page)
  await assert.rejects(previewDraft(page, unbound, ['a']), /尚未绑定有效的 Skill/)
  page.skillIds = ['s']
  const definition = previewDefinition(scene, page)
  assert.deepEqual(definition.labels, ['甲', '乙', '丙', '丁'])
  await assert.rejects(previewDraft(page, definition, [' ']), /至少/)
  await assert.rejects(previewDraft(page, definition, ['a'.repeat(501)]), /500/)
  page.fields = ''
  assert.deepEqual(previewDefinition(scene, page).labels, ['业务描述'])
})

test('产量比对仅在明确同口径时展示差值', async () => {
  const scene = { skills: [{ rid: 's', name: '产量比对' }] }
  const page = { name: '产量比对', fields: '描述', skillIds: ['s'] }
  const definition = previewDefinition(scene, page)
  const [normal, excluded] = await Promise.all([
    previewDraft(page, definition, previewValues(definition)),
    previewDraft(page, definition, ['不同口径，日报238吨，汇总236吨']),
  ])
  assert.match(normal.suggestion, / = 2 吨/)
  assert.doesNotMatch(excluded.suggestion, / = 2 吨/)
})

test('人工功能可单独复核，来电时间格式有误阻止生成，跨功能不带入实际恢复时间', async () => {
  const page = { name: '来电', fields: '来电时间,井号,事项', manual: true, skillIds: [] }
  const scene = { skills: [] }
  const d = previewDefinition(scene, page)
  await assert.rejects(previewDraft(page, d, ['25:10', '甲井', '预计 13:40 恢复']), /24 小时制/)
  const draft = await previewDraft(page, d, ['08:30', '甲井', '预计 13:40 恢复'])
  const recovery = previewDefinition(scene, {
    ...page,
    name: '恢复巡检',
    fields: '井号,计划恢复时间,实际恢复时间,核实状态',
  })
  assert.deepEqual(previewValues(recovery, draft), ['甲井', '13:40', '', '待现场确认'])
  const alarm = previewDefinition(scene, { ...page, name: '报警', fields: '报警编号、发生时间、关联事件' })
  assert.deepEqual(previewValues(alarm, { ...draft, summary: '甲'.repeat(501) }), ['', '', ''])
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CASE_LIMIT,
  createEvaluation,
  evaluationAction,
  evaluationStats,
  roundStats,
  validateEvaluations,
} from '../src/api/evaluation.js'

function fixture(mode = 'pending') {
  const scene = {
    id: 's',
    threshold: 90,
    revision: 1,
    acceptance: { status: '未提交' },
    flows: [{ rid: 'f', name: '来电登记', steps: '受理 → 复核', nodes: [{ skillId: 'k' }] }],
    skills: [{ rid: 'k', name: '来电受理', description: '记录时间', resourceIds: ['kb', 'source'] }],
    resources: [
      { rid: 'kb', type: '知识', name: '交接班手册', description: '填写说明' },
      { rid: 'source', type: '连接器', name: '台账' },
      { rid: 'other', type: '连接器', name: '无关资源' },
    ],
  }
  const task = createEvaluation(scene, mode)
  const db = { scenes: [scene], evaluations: [task] }
  const act = (action, data = {}) => evaluationAction(db, 'evaluation.' + action, { id: task.id, ...data })
  function judge(index, value = '正确') {
    const round = task.rounds.at(-1)
    act('judge', { roundId: round.id, rid: round.items[index].rid, judgement: value })
  }
  return { db, scene, task, act, judge, stats: () => evaluationStats(task, scene) }
}

test('单个对象允许多个命名测试集，Skill 和流程的执行互相隔离', () => {
  const { db, scene, task, act } = fixture()
  const snapshot = structuredClone(task)
  const params = {
    sceneId: scene.id,
    targetType: 'flow',
    targetRid: 'f',
    name: task.name,
    withExamples: true,
  }
  const id = act('create', params)
  assert.throws(() => act('create', params), /同名/)
  act('create', { ...params, name: '补充验证', withExamples: false })
  assert.throws(() => act('run', { id: db.evaluations[0].id }), /添加用例/)
  act('run', { id })
  const round = db.evaluations.find((item) => item.id === id).rounds[0]
  assert.equal(round.target.steps, '受理 → 复核')
  assert.equal(round.target.knowledge, '交接班手册 · 填写说明')
  assert.equal(round.target.connectors, '台账')
  assert.deepEqual(task, snapshot)
  act('delete', { id })
  assert.equal(db.evaluations.length, 2)
  assert.deepEqual(task, snapshot)
  validateEvaluations(db)
})

test('人工判定以已判定结果为分母，只有全量判定才可达标，支持纠正及撤销', () => {
  const { task, scene, act, judge, stats } = fixture()
  assert.equal(stats().accuracy, 100)
  assert.equal(stats().passed, false)
  assert.equal(stats().pending, 2)
  judge(1, '错误')
  judge(2)
  assert.equal(stats().accuracy, 200 / 3)
  assert.equal(stats().status, '未达标')
  scene.threshold = 67
  assert.equal(stats().passed, false)
  scene.threshold = 66
  assert.equal(stats().passed, true)
  judge(1, '待判定')
  assert.equal(stats().passed, false)
  judge(1)
  assert.equal(stats().status, '已达标')
  act('run')
  assert.equal(stats().accuracy, null)
  assert.equal(roundStats(task.rounds[0]).accuracy, 100)
  assert.throws(
    () => act('judge', { roundId: task.rounds[0].id, rid: task.cases[0].rid, judgement: '错误' }),
    /最新/,
  )
})

test('执行中单条超时不会影响其他条，失败项不可判为正确，完整重跑保留历史', () => {
  const { db, task, act, judge, stats } = fixture()
  act('run', { timeout: true })
  const round = task.rounds.at(-1)
  assert.equal(round.items.length, 3)
  assert.equal(stats().failed, 1)
  assert.throws(() => judge(0), /未执行成功/)
  judge(1)
  judge(2)
  assert.equal(stats().accuracy, 100)
  assert.equal(stats().passed, false)
  assert.equal(stats().status, '执行异常')
  act('run')
  assert.equal(stats().pending, 3)
  assert.equal(stats().failed, 0)
  assert.equal(roundStats(round).failed, 1)
  validateEvaluations(db)
})

test('交付包改版、用例内容更新、目标移除都会阻断验收，历史快照不跟随修改', () => {
  const { db, task, scene, act, judge, stats } = fixture('passed')
  const first = structuredClone(task.rounds[0])
  act('save', { name: '回归集', cases: task.cases })
  assert.equal(stats().passed, true)
  const cases = structuredClone(task.cases)
  cases[0].expected = '取证问题已调整'
  act('save', { name: task.name, cases })
  assert.equal(stats().status, '待重测')
  assert.throws(() => judge(0), /最新/)
  act('run')
  assert.equal(task.rounds[1].items[0].output, first.items[0].output)
  scene.revision++
  scene.skills[0].name = '电话登记'
  assert.equal(stats().pending, 0)
  assert.equal(stats().status, '待重测')
  act('run')
  assert.equal(task.targetName, '电话登记')
  assert.deepEqual(task.rounds[0], first)
  scene.skills = []
  assert.equal(stats().status, '目标已移除')
  assert.throws(() => act('run'), /已移除/)
  validateEvaluations(db)
})

test('验收锁定时强制拒绝所有写入，退回后可修改', () => {
  const { task, scene, act } = fixture('passed')
  for (const status of ['已验收', '待验收']) {
    scene.acceptance.status = status
    for (const action of ['create', 'delete', 'run', 'save', 'judge']) {
      assert.throws(() => act(action, { sceneId: scene.id }), /仅供查看/)
    }
  }
  scene.acceptance.status = '已退回'
  act('run')
  assert.equal(task.rounds.length, 2)
})

test('输入校验覆盖空白、超量、非法判定和备份异常', () => {
  const { db, task, act, judge } = fixture('failed')
  assert.throws(() => act('save', { name: ' ', cases: [] }), /名称/)
  assert.throws(() => act('save', { name: task.name, cases: [{ input: ' ', expected: 'x' }] }), /需填写/)
  assert.throws(
    () => act('save', { name: task.name, cases: Array(CASE_LIMIT + 1).fill(task.cases[0]) }),
    /最多/,
  )
  assert.throws(() => judge(1, '未知'), /无效/)
  validateEvaluations(db)
  task.rounds[0].items.pop()
  assert.throws(() => validateEvaluations(db), /不完整/)
})

test('自定义输入缺少输出时阻断判定，补录后重新执行，样例输出不随标准答案变化', () => {
  const { task, act, judge, db, stats } = fixture('passed')
  const cases = structuredClone(task.cases)
  cases.push({ input: '脱敏日报第十九行', expected: '提示复核日期' })
  act('save', { name: '现场核对', cases })
  act('run')
  const old = task.rounds.at(-1)
  assert.equal(old.name, '现场核对')
  assert.equal(old.threshold, 90)
  assert.equal(old.items[0].source, '样例库')
  assert.equal(old.items[3].source, '缺少输出')
  assert.equal(old.items[3].output, '')
  assert.equal(stats().failed, 1)
  assert.throws(() => judge(3), /未执行成功/)
  const revised = structuredClone(task.cases)
  revised[3].output = '请复核日期'
  act('save', { name: '现场核对 2', cases: revised })
  assert.equal(stats().status, '待重测')
  act('run')
  const latest = task.rounds.at(-1)
  assert.equal(old.items[3].source, '缺少输出')
  assert.equal(latest.items[3].source, '录入')
  assert.equal(latest.items[3].output, '请复核日期')
  latest.items.forEach((_, index) => judge(index))
  assert.equal(stats().passed, true)
  validateEvaluations(db)
  task.cases.at(-1).output = '与本轮不符'
  assert.throws(() => validateEvaluations(db), /不完整/)
})

test('仅保存备注不产生判定或篡改判定时间，撤销判定保留备注', () => {
  const { task, act, judge } = fixture('pending')
  const round = task.rounds[0]
  const item = round.items[1]
  function saveNote(note) {
    act('judge', { roundId: round.id, rid: item.rid, judgement: item.judgement, note })
  }
  saveNote('待复核')
  assert.equal(item.judgedAt, undefined)
  judge(1)
  const at = item.judgedAt
  assert.ok(at)
  saveNote('已核对')
  assert.equal(item.judgedAt, at)
  act('judge', { roundId: round.id, rid: item.rid, judgement: '待判定', note: item.note })
  assert.equal(item.judgedAt, undefined)
  assert.equal(item.note, '已核对')
})

import { locked, uid } from './common.js'

export const CASE_LIMIT = 60
export const TEXT_LIMIT = 1200

// 离线样例按目标与输入匹配，不使用用户维护的标准答案生成输出。
// 每行分别为输入、标准答案、样本输出。数值与井号均为示例。
const profiles = [
  [
    /整改|维修反馈/,
    [
      [
        '联合站工单 WO-017，维修方反馈已修复，现场尚未核实。',
        '仅登记已反馈，保留待核实状态。',
        'WO-017 已反馈修复，待中控与现场核实，未关闭。',
      ],
      [
        '工单已过反馈期限，提醒消息未送达。',
        '保留未送达凭证，安排人工跟进。',
        '已逾期，记录提醒未送达，转责任人线下跟进。',
      ],
      [
        '现场已反馈，中控尚无核实记录。',
        '不自动关闭，列出尚缺材料。',
        '缺少中控核实记录，保留待核实状态，待授权人员确认。',
      ],
    ],
  ],
  [
    /来电|电话/,
    [
      [
        '08:10，采油一班来电，甲区 17 号井传感器离线，预计 09:00 恢复，已交值班员跟进。',
        '记录时间、来电班组、井号、现象、预计恢复时间和跟进人。',
        '08:10｜采油一班｜甲区 17 号井｜传感器离线｜预计 09:00 恢复｜值班员跟进',
      ],
      [
        '二班说“那口井还是没恢复”，没有提供井号。',
        '标记井号缺失，发起补充确认，不能推测。',
        '班组为二班，井号待核实。请补充区块和井号。',
      ],
      [
        '同一班组再次来电确认甲区 17 号井传感器已恢复。',
        '关联原记录，保留来电历史，补充恢复信息。',
        '关联甲区 17 号井原记录，追加恢复来电，保留首次报告。',
      ],
    ],
  ],
  [
    /报警|研判|恢复|巡检|油井|SCADA/,
    [
      [
        '甲区 17 号井有 2 条报警，关联到 1 份作业记录。',
        '引用报警与作业记录，保留人工研判环节。',
        '甲区 17 号井，关联报警 2 条、作业记录 1 份，请值班员复核。',
      ],
      [
        '乙区 12 号井作业预计 11:00 恢复，但尚无恢复记录。',
        '识别计划时间及缺失凭据，不能仅按时间推断恢复。',
        '预计 11:00 恢复，尚缺恢复记录，待现场确认。',
      ],
      [
        '丙区 9 号井运行数据未更新，最近采集时间缺失。',
        '提示采集信息缺失，不给出运行结论。',
        '采集时间缺失，当前数据有效性待核实。',
      ],
    ],
  ],
  [
    /晨会|纪要|汇总交班/,
    [
      [
        '早班记录，甲站完成巡检 8 项，晚班需补录设备台账。',
        '分别列出进展和待办。',
        '甲站已完成巡检 8 项，晚班待办为补录设备台账。',
      ],
      [
        '上午例会提出需复核昨日汇总表，未指定负责人。',
        '标出待办和缺失的责任人。',
        '待复核昨日汇总表，责任人待明确。',
      ],
      [
        '一班和二班对 17 号井维护进度记录不一致。',
        '保留分歧，提出人工核实。',
        '17 号井维护进度存在分歧，需两班共同核实。',
      ],
    ],
  ],
  [
    /产量|差异/,
    [
      [
        '东区日报 238 吨，计量汇总 236 吨，求差异。',
        '列出两侧原值，日报多 2 吨。',
        '日报 238 吨，计量汇总 236 吨，日报高出 2 吨。',
      ],
      [
        '日报产油 32 吨，汇总液量 35 吨。',
        '指出统计对象不同，不直接算差值。',
        '产油量与产液量口径不一致，请先核实统计指标。',
      ],
      [
        '西区日报 115 吨，计量数据暂缺。',
        '保留日报值，标记计量缺失，不填 0。',
        '西区日报 115 吨。计量汇总待补录，差异暂不计算。',
      ],
    ],
  ],
  [
    /交接班|交班/,
    [
      [
        '丙站早班完成 8 项巡检，2 项待复核。',
        '分别列出完成项与待复核项。',
        '丙站早班已完成巡检 8 项，下一班需复核 2 项。',
      ],
      [
        '交班记录写明仪表数据延迟，未写跟进人。',
        '保留异常描述，标注跟进人缺失。',
        '仪表数据延迟，跟进人待确认。',
      ],
      ['乙站上班遗留事项已结清，当前无新增。', '不产生新待办。', '乙站遗留事项已结清，无新增交接事项。'],
    ],
  ],
  [
    /日报|提取/,
    [
      [
        '采油日报，甲区开井 35 口，日产油 68.4 吨。',
        '提取区块、开井数和产油量，保留单位。',
        '区块 甲区｜开井 35 口｜产油 68.4 吨',
      ],
      ['乙区今日开井 28 口，产油量未报。', '产油量标为缺失，不得填 0。', '乙区｜开井 28 口｜产油量待补报'],
      [
        '丙区日报中同时出现开井 41 口和 43 口。',
        '列出冲突值，请业务人员确认。',
        '开井数存在冲突，41 口或 43 口，待确认。',
      ],
    ],
  ],
  [
    /.*/,
    [
      [
        '请归纳甲区早班记录，已完成巡检 6 项，待复核 1 项。',
        '分列已完成和待复核数量。',
        '甲区早班已完成巡检 6 项，待复核 1 项。',
      ],
      [
        '原始记录只写了“数量 25”，没有单位。',
        '标出缺少单位，请求补充。',
        '数量 25，单位缺失，请补充计量单位。',
      ],
      [
        '同一份交接报表重复提交两次，记录号均为 A001。',
        '提示存在重复记录并保留来源。',
        '记录号 A001 重复，已标记两次提交，待核实。',
      ],
    ],
  ],
]

function profile(name) {
  return profiles.find(([pattern]) => pattern.test(name))[1]
}

export function demoCases(name) {
  return profile(name).map(([input, expected]) => ({ rid: uid('case'), input, expected }))
}

export function sampleOutput(name, input) {
  return profile(name).find(([prompt]) => prompt === input.trim())?.[2] || ''
}

export function evaluationTarget(task, scene) {
  return (task.targetType === 'skill' ? scene.skills : scene.flows).find((row) => row.rid === task.targetRid)
}

export function roundStats(round) {
  const items = round?.items || []
  const failed = items.filter((item) => item.error).length
  const pending = items.filter((item) => !item.error && item.judgement === '待判定').length
  const correct = items.filter((item) => item.judgement === '正确').length
  const judged = items.length - pending - failed
  return {
    total: items.length,
    failed,
    pending,
    judged,
    correct,
    accuracy: judged ? (correct * 100) / judged : null,
  }
}

export function evaluationStats(task, scene) {
  const target = evaluationTarget(task, scene)
  const latest = task.rounds.at(-1)
  const stats = roundStats(latest)
  const expired = Boolean(
    latest && (latest.revision !== scene.revision || latest.caseRevision !== task.caseRevision),
  )
  const valid = Boolean(target && latest && !expired)
  const passed =
    valid && !stats.failed && !stats.pending && stats.accuracy !== null && stats.accuracy >= scene.threshold
  let status
  if (!target) status = '目标已移除'
  else if (!latest) status = '待执行'
  else if (expired) status = '待重测'
  else if (stats.failed) status = '执行异常'
  else if (stats.pending) status = '待判定'
  else status = passed ? '已达标' : '未达标'
  return {
    ...stats,
    total: latest ? stats.total : task.cases.length,
    pending: valid ? stats.pending : 0,
    valid,
    passed,
    status,
  }
}

function createTask(scene, type, rid, name, withExamples) {
  if (!['skill', 'flow'].includes(type)) throw new Error('请选择 Skill 或关键流程')
  const target = evaluationTarget({ targetType: type, targetRid: rid }, scene)
  if (!target) throw new Error('评测对象已移除，请重新选择')
  return {
    id: uid('eval'),
    sceneId: scene.id,
    targetType: type,
    targetRid: rid,
    targetName: target.name,
    name,
    caseRevision: 1,
    cases: withExamples ? demoCases(target.name) : [],
    rounds: [],
    updatedAt: new Date().toISOString(),
  }
}

function run(task, scene, timeout) {
  const target = evaluationTarget(task, scene)
  if (!target) throw new Error('评测对象已移除，历史结果仍可查看')
  if (!task.cases.length) throw new Error('请先添加用例')
  task.targetName = target.name
  const skillIds = target.nodes?.map((node) => node.skillId) || []
  const skills =
    task.targetType === 'skill' ? [target] : scene.skills.filter((skill) => skillIds.includes(skill.rid))
  const resourceIds = new Set(skills.flatMap((skill) => skill.resourceIds || []))
  function resource(type, fallback) {
    if (!scene.resources) return fallback || ''
    return scene.resources
      .filter((row) => resourceIds.has(row.rid) && row.type === type)
      .map((row) => [row.name, row.description].filter(Boolean).join(' · '))
      .join('；')
  }
  const snapshot = {
    name: target.name,
    description: target.description || '',
    steps: target.steps || '',
    knowledge: resource('知识', scene.knowledge),
    connectors: resource('连接器', scene.connectors),
  }
  const items = task.cases.map(({ rid, input, expected, output }, index) => {
    const response = output?.trim() || sampleOutput(target.name, input)
    const error =
      timeout && index === 0
        ? '读取超时，本条未返回结果'
        : !response
          ? '缺少离线输出，请在测试集中补录后重测'
          : ''
    const source = error ? '缺少输出' : output?.trim() ? '录入' : '样例库'
    return {
      rid,
      input,
      expected,
      source,
      output: error ? '' : response,
      error,
      judgement: '待判定',
      note: '',
    }
  })
  task.rounds.push({
    id: uid('round'),
    ranAt: new Date().toISOString(),
    revision: scene.revision,
    threshold: scene.threshold,
    name: task.name,
    caseRevision: task.caseRevision,
    target: snapshot,
    items,
  })
}

export function createEvaluation(scene, mode) {
  const skill = scene.skills[0]
  const task = createTask(
    scene,
    skill ? 'skill' : 'flow',
    (skill || scene.flows[0]).rid,
    '业务样例验证',
    true,
  )
  if (mode === 'failed') task.cases[1].output = '未提供的数据已按 0 补齐。'
  run(task, scene, false)
  const { items, ranAt } = task.rounds[0]
  items.forEach((item, index) => {
    if (mode === 'pending' && index > 0) return
    item.judgement = '正确'
    item.judgedAt = ranAt
  })
  if (mode === 'failed') {
    Object.assign(items[1], {
      judgement: '错误',
      note: '缺失值需要单独标注，不能自动补零。',
    })
  }
  return task
}

const isText = (value, limit) => typeof value === 'string' && value.length <= limit && value.trim() !== ''
function checkCases(rows) {
  if (!Array.isArray(rows) || rows.length > CASE_LIMIT)
    throw new Error('单个测试集最多 ' + CASE_LIMIT + ' 条用例')
  rows.forEach((row, index) => {
    if (!isText(row.input, TEXT_LIMIT) || !isText(row.expected, TEXT_LIMIT)) {
      throw new Error('第 ' + (index + 1) + ' 条用例的输入和标准答案均需填写，单项最多 ' + TEXT_LIMIT + ' 字')
    }
    if ('output' in row && (typeof row.output !== 'string' || row.output.length > TEXT_LIMIT)) {
      throw new Error('第 ' + (index + 1) + ' 条离线输出最多 ' + TEXT_LIMIT + ' 字')
    }
  })
}

function checkName(db, task, value) {
  if (!isText(value, 40)) throw new Error('请输入 1 至 40 字的测试集名称')
  const name = value.trim()
  if (
    db.evaluations.some(
      (row) =>
        row.id !== task.id &&
        row.sceneId === task.sceneId &&
        row.targetType === task.targetType &&
        row.targetRid === task.targetRid &&
        row.name === name,
    )
  ) {
    throw new Error('该评测对象下已有同名测试集')
  }
  return name
}

export function prepareCases(task, rows) {
  checkCases(rows)
  const previous = new Set(task.cases.map((row) => row.rid))
  return rows.map((row) => {
    const rid = previous.delete(row.rid) ? row.rid : uid('case')
    const next = { rid, input: row.input.trim(), expected: row.expected.trim() }
    if (row.output?.trim()) next.output = row.output.trim()
    return next
  })
}
function saveCases(task, rows) {
  const next = prepareCases(task, rows)
  if (JSON.stringify(next) !== JSON.stringify(task.cases)) {
    task.caseRevision++
    task.cases = next
  }
}

function judge(task, scene, { roundId, rid, judgement, note = '' }) {
  const round = task.rounds.at(-1)
  if (!round || round.id !== roundId || !evaluationStats(task, scene).valid)
    throw new Error('仅能判定当前版本的最新一轮')
  const item = round.items.find((row) => row.rid === rid)
  if (!item || item.error) throw new Error('无法判定未执行成功的用例')
  if (!['正确', '错误', '待判定'].includes(judgement)) throw new Error('判定结果无效')
  if (typeof note !== 'string' || note.length > 300) throw new Error('判定备注不能超过 300 字')
  if (item.judgement !== judgement) {
    if (judgement === '待判定') delete item.judgedAt
    else item.judgedAt = new Date().toISOString()
  }
  Object.assign(item, { judgement, note: note.trim() })
}

export function evaluationAction(db, action, payload) {
  const task = db.evaluations.find((row) => row.id === payload.id)
  const creating = action === 'evaluation.create'
  const scene = db.scenes.find((row) => row.id === (creating ? payload.sceneId : task?.sceneId))
  if (!scene) throw new Error('该评测任务或场景已不存在')
  if (locked(db, scene.id)) throw new Error('验收期间或验收通过后，评测任务仅供查看')
  if (creating) {
    const next = createTask(scene, payload.targetType, payload.targetRid, '', payload.withExamples)
    next.name = checkName(db, next, payload.name)
    db.evaluations.unshift(next)
    return next.id
  }
  if (!task) throw new Error('评测任务已删除')
  switch (action) {
    case 'evaluation.delete':
      db.evaluations.splice(db.evaluations.indexOf(task), 1)
      return
    case 'evaluation.save': {
      if (!evaluationTarget(task, scene)) throw new Error('评测对象已移除')
      const name = checkName(db, task, payload.name)
      saveCases(task, payload.cases)
      task.name = name
      break
    }
    case 'evaluation.run':
      run(task, scene, payload.timeout)
      break
    case 'evaluation.judge':
      judge(task, scene, payload)
      break
    default:
      throw new Error('无法识别此评测操作')
  }
  task.updatedAt = new Date().toISOString()
}

// 导入时允许场景已移除评测目标，但绝不把缺少有效结果的轮次计入达标。
export function validateEvaluations(db) {
  const ensure = (ok) => {
    if (!ok) throw new Error('评测数据不完整，请核对备份文件')
  }
  const validDate = (value) => typeof value === 'string' && Number.isFinite(Date.parse(value))
  const validRev = (value) => Number.isSafeInteger(value) && value > 0
  const uniqueRows = (rows) =>
    rows.every((row) => isText(row.rid, 120)) && new Set(rows.map((row) => row.rid)).size === rows.length
  ensure(Array.isArray(db.evaluations))
  const ids = new Set()
  for (const task of db.evaluations) {
    const scene = db.scenes.find((scene) => scene.id === task.sceneId)
    ensure(
      scene &&
        isText(task.id, 120) &&
        !ids.has(task.id) &&
        isText(task.targetRid, 120) &&
        ['skill', 'flow'].includes(task.targetType) &&
        isText(task.targetName, 500) &&
        validRev(task.caseRevision) &&
        validDate(task.updatedAt) &&
        Array.isArray(task.rounds),
    )
    ids.add(task.id)
    checkName(db, task, task.name)
    checkCases(task.cases)
    ensure(uniqueRows(task.cases))
    ensure(new Set(task.rounds.map((round) => round.id)).size === task.rounds.length)
    for (const round of task.rounds) {
      ensure(
        isText(round.id, 120) &&
          validRev(round.revision) &&
          validRev(round.caseRevision) &&
          validDate(round.ranAt),
      )
      ensure(round.caseRevision <= task.caseRevision && round.revision <= scene.revision)
      ensure(
        round.threshold === undefined ||
          (Number.isInteger(round.threshold) && round.threshold >= 1 && round.threshold <= 100),
      )
      ensure(round.name === undefined || isText(round.name, 40))
      ensure(
        isText(round.target?.name, 500) &&
          ['description', 'steps', 'knowledge', 'connectors'].every(
            (key) => typeof round.target[key] === 'string',
          ),
      )
      checkCases(round.items)
      ensure(round.items.length && uniqueRows(round.items))
      for (const item of round.items) {
        ensure(item.source === undefined || ['录入', '样例库', '缺少输出'].includes(item.source))
        if (item.source) ensure(!!item.error === (item.source === '缺少输出'))
        ensure(
          ['正确', '错误', '待判定'].includes(item.judgement) &&
            typeof item.note === 'string' &&
            item.note.length <= 300,
        )
        ensure(item.judgedAt == null || validDate(item.judgedAt))
        ensure(
          typeof item.error === 'string' &&
            typeof item.output === 'string' &&
            (item.error ? item.judgement === '待判定' : item.output.trim()),
        )
      }
      if (round.caseRevision === task.caseRevision) {
        ensure(
          task.cases.length === round.items.length &&
            task.cases.every(({ rid, input, expected, output }, i) => {
              const item = round.items[i]
              if (output && !item.error && (item.output !== output || item.source !== '录入')) return false
              return item.rid === rid && item.input === input && item.expected === expected
            }),
        )
      }
    }
  }
}

// 候选场景：种子数据 + 增删改查 + 状态
import { createTable, byUpdatedDesc } from './mockPersist'
import { customerRef } from './customerMock'
import { sceneTable, sceneRef } from './sceneMock'

const base = { createdAt: '2026-12-21T09:00:00.000Z', deleted: false, deletedAt: null }
const seed = () => [
  {
    ...base, id: 'CAN-0001', customerId: 'CUS-0001', positionName: '采油厂中控监控分析师',
    workItems: [
      {
        item: '接电话', pain: '作业区呼入电话接个不停，每分钟5-6通电话',
        plan: '通过语音机器人收集并记录呼入电话信息，实现电话自动接听与信息自动记录；预期成效：平均每分钟处理电话由5-6通增加到15通左右，无需再纸笔记录，人效提升50%'
      },
      {
        item: '参数恢复巡检', pain: '现场作业停机导致系统参数异常与报警，在计划停机周期结束后需人工查阅纸笔记录并通过手动输入井号搜索查看恢复情况，挨个搜索效率低',
        plan: '通过油井恢复自动巡检模块，根据当前油井运行状态、运行参数、报警阈值设定，对来电记录中停机恢复到期的油井进行核对，实现油井恢复的自动巡检；预期成效：将人工搜索与参数核对的时间降为0'
      },
      {
        item: '分析处理报警', pain: '报警信息量大，分析处理耗时长（每人每天处理600条，用时4h）',
        plan: '根据报警信息、对应井的多参数历史运行趋势、呼入记录等多维数据，通过报警分析研判模块，对报警信息进行多维度推理分析比对，实现报警信息的智能复核；预期成效：每人每天报警的平均处理时长从4h缩减为2h'
      }
    ],
    proposedAt: '2026-12-21', proposer: { name: '数智公司', dept: '', position: '' },
    solutionNeed: '',
    flowCharts: [],
    baseline: '目前油井的抽油机停机（如现场作业、罐车灌满）、出现故障会触发报警，监控人员会对报警进行分析处理，同时也需接听现场作业电话通知，然后手动纸笔记录作业油井，待作业完毕后系统内检查参数和报警是否恢复正常。一个作业区涉及上百口井，维护压力大。长期状态恢复依赖再次通知和人工系统巡检，进一步增加负担。',
    expectedValue: '',
    commFiles: [],
    otherInfo: '客户为新疆油田数智公司，在采油二厂进行试点，数智公司已规划出场景卡片，预计2027年建设。试点理由：1.已对接到业务单位，已进行需求调研，可拿到部分业务数据；2.可通过试点辅助数智公司进行场景立项与汇报；3.可在短期内完成试点研发（2人，1~2个月）；4.可作为油气专业场景进行打样。',
    status: '已转化', abandonReason: '', sceneId: 'SCN-0001', updatedAt: '2026-12-21T09:00:00.000Z'
  }
]

export const candidateTable = createTable('candidates', 2, seed)

/** 有效关联卡片（存在且未删除）的 ID */
export function liveSceneId(c) {
  const s = c.sceneId && sceneTable.find(c.sceneId)
  return s && !s.deleted ? s.id : null
}

export function listCandidates({ keyword = '', customerId = '', status = '' } = {}) {
  return candidateTable
    .alive()
    .filter((c) => (!keyword || c.positionName.includes(keyword)) && (!customerId || c.customerId === customerId) && (!status || c.status === status))
    .map((c) => ({ ...c, customerRef: customerRef(c.customerId) }))
    .sort(byUpdatedDesc)
}
export function getCandidate(id) {
  const c = candidateTable.find(id)
  if (!c) return null
  return { ...c, customerRef: customerRef(c.customerId), sceneRef: sceneRef(c.sceneId), canConvert: !liveSceneId(c) }
}
export const createCandidate = (data) => candidateTable.insert('CAN', { ...data, status: '候选中', abandonReason: '', sceneId: null })
export function updateCandidate(id, data) {
  const { status, sceneId, ...editable } = data
  return candidateTable.update(id, editable)
}
export function abandonCandidate(id, reason) {
  const candidate = candidateTable.find(id)
  if (!candidate || candidate.deleted || candidate.status !== '候选中') return null
  return candidateTable.update(id, { status: '已放弃', abandonReason: reason })
}
export const removeCandidate = (id) => candidateTable.remove(id)
export const candidateRef = (id) => candidateTable.refOf(id, 'positionName')

// 场景卡片：种子数据 + 增删改查 + 转化 + 卡片内绑定名称快照
import { createTable, byUpdatedDesc, clone } from './mockPersist'
import { customerRef } from './customerMock'
import { candidateTable, candidateRef } from './candidateMock'
import { createPlanForScene } from './planMock'

/** 绑定 { rid, name }：name 为快照，被绑行删除后用于显示「名称（已移除）」 */
const b = (rid, name) => ({ rid, name })

const emptyFlowItem = (rid) => ({ rid, name: '', flowDesc: '', flowSteps: [], flowCharts: [], dataDependencies: [] })
const emptyDelivery = () => ({
  flowList: [], skills: [], knowledge: [], connectors: [],
  ontology: '', acceptance: [], customDevDesc: '', customDev: [], customDevFiles: [], remark: ''
})

const seed = () => [
  {
    id: 'SCN-0001', customerId: 'CUS-0001', candidateId: 'CAN-0001', positionName: '采油厂中控监控分析师',
    painPoint: '接电话：作业区呼入电话接个不停，每分钟5-6通电话\n参数恢复巡检：现场作业停机导致系统参数异常与报警，在计划停机周期结束后需人工查阅纸笔记录并通过手动输入井号搜索查看恢复情况，挨个搜索效率低\n分析处理报警：报警信息量大，分析处理耗时长（每人每天处理600条，用时4h）',
    goal: '',
    customFields: [],
    flowList: [
      {
        rid: 'FL1', name: '接电话',
        flowDesc: '固定座机上下文识别、转写文本六项信息抽取、意图澄清与关键信息补问确认、作业事件建档与续记草稿',
        flowSteps: [
          { rid: 'F1', name: '接听来电', executor: '系统', action: '固定座机来电接入并实时转写', skill: null },
          { rid: 'F2', name: '语音转写并抽取信息', executor: '智能体', action: '转写文本六项信息抽取、意图澄清与关键信息补问确认、作业事件建档与续记草稿', skill: b('S1', '现场来电受理与电子记录') }
        ],
        flowCharts: [],
        dataDependencies: [
          { rid: 'DD1', item: '来电输入(mock不影响效果)', ready: true, note: '接打电话组件调研、电话录音' },
          { rid: 'DD2', item: '油井数据库', ready: true, note: '' }
        ]
      },
      {
        rid: 'FL2', name: '参数恢复巡检',
        flowDesc: '恢复巡检触发核对与逐次核验、参数恢复与报警消除联合核验、未恢复状态整理与持续监控要求交接',
        flowSteps: [
          { rid: 'F1', name: '恢复巡检触发核对', executor: '系统', action: '对来电记录中停机恢复到期的油井进行核对', skill: null },
          { rid: 'F2', name: '参数恢复联合核验', executor: '智能体', action: '根据运行状态、运行参数、报警阈值设定逐次核验并整理未恢复状态', skill: b('S4', '油井恢复巡检') }
        ],
        flowCharts: [],
        dataDependencies: [
          { rid: 'DD1', item: '电话呼入记录', ready: true, note: '' },
          { rid: 'DD2', item: '油井运行历史参数', ready: true, note: '' },
          { rid: 'DD3', item: '油井报警阈值设定', ready: true, note: '' },
          { rid: 'DD4', item: '油井实时运行数据', ready: false, note: '客户数据接口提供情况' }
        ]
      },
      {
        rid: 'FL3', name: '分析处理报警',
        flowDesc: '报警接入核对与作业背景匹配、参数历史趋势与关联证据分析、报警处理字段建议与表单草稿',
        flowSteps: [
          { rid: 'F1', name: '报警接入核对', executor: '系统', action: '报警信息接入并与作业背景匹配', skill: null },
          { rid: 'F2', name: '多维推理分析比对', executor: '智能体', action: '根据报警信息、多参数历史运行趋势、呼入记录等多维数据进行分析比对，给出处理字段建议与表单草稿', skill: b('S6', '油井报警研判') }
        ],
        flowCharts: [],
        dataDependencies: [
          { rid: 'DD1', item: '油井运行历史参数', ready: true, note: '' },
          { rid: 'DD2', item: '油井报警阈值设定', ready: true, note: '' },
          { rid: 'DD3', item: '电话呼入记录', ready: true, note: '' }
        ]
      }
    ],
    skills: [
      { rid: 'S1', name: '现场来电受理与电子记录', desc: '固定座机上下文识别、转写文本六项信息抽取、意图澄清与关键信息补问确认、作业事件建档与续记草稿', knowledge: [], connectors: [] },
      { rid: 'S2', name: '油井SCADA定位与上下文', desc: 'SCADA油井检索与对象校验、运行上下文读取、作业备注生成与同步交接', knowledge: [], connectors: [] },
      { rid: 'S3', name: '油井作业跟进', desc: '启停请求识别与人工操作提醒草稿、短停时长与到期巡检计划草稿、现场启动通知与远程启动结果跟踪', knowledge: [], connectors: [] },
      { rid: 'S4', name: '油井恢复巡检', desc: '恢复巡检触发核对与逐次核验、参数恢复与报警消除联合核验、未恢复状态整理与持续监控要求交接', knowledge: [], connectors: [] },
      { rid: 'S5', name: '油井现场咨询跟进', desc: '未恢复异常提示与等待/咨询选择、等待决定与复查续接、现场咨询问题及外部反馈整理', knowledge: [], connectors: [] },
      { rid: 'S6', name: '油井报警研判', desc: '报警接入核对与作业背景匹配、参数历史趋势与关联证据分析、报警处理字段建议与表单草稿', knowledge: [], connectors: [] },
      { rid: 'S7', name: '油井事件闭环核验', desc: '既有现场处置呼出与反馈时限跟踪、现场反馈理解与恢复复核、电子记录更新草稿与闭环核验', knowledge: [], connectors: [] }
    ],
    knowledge: [],
    connectors: [
      { rid: 'C1', system: 'list_call_intake_records', type: 'MCP', rw: '读', purpose: '分页查询、按井或处理状态筛选并输出表格', ready: true },
      { rid: 'C2', system: 'create_call_intake_record', type: 'MCP', rw: '写', purpose: '持久登记来电；按 request_id 幂等去重', ready: true },
      { rid: 'C3', system: 'update_call_intake_record', type: 'MCP', rw: '写', purpose: '续记处理进度、处理说明、处理人和重启时刻', ready: true },
      { rid: 'C4', system: 'review_call_intake_record', type: 'MCP', rw: '写', purpose: '登记复核结果、时间、复核人及证据来源', ready: true },
      { rid: 'C5', system: 'delete_call_intake_record', type: 'MCP', rw: '写', purpose: '以记录标识和最新版本逻辑删除；可附原因，保留审计', ready: true },
      { rid: 'C6', system: '运行参数自动更新', type: 'MCP', rw: '读写', purpose: '未完成', ready: false },
      { rid: 'C7', system: '工单相关', type: 'MCP', rw: '读写', purpose: '未完成', ready: false }
    ],
    ontology: '',
    acceptance: [],
    customDevDesc: '',
    customDev: [],
    customDevFiles: [],
    remark: '产物呈现分三层——上层应用系统调用数字员工发布的能力接口；中间层为数字员工平台（即上述7个Skill）；底层为业务数据MCP工具（即上述连接器）。',
    createdAt: '2026-12-21T09:00:00.000Z', updatedAt: '2026-12-21T09:00:00.000Z', deleted: false, deletedAt: null
  }
]

export const sceneTable = createTable('scenes', 4, seed)
export const sceneRef = (id) => {
  const row = sceneTable.find(id)
  if (!row) return null
  const current = sourceFields(row)
  return { id, name: current.positionName, deleted: !!row.deleted }
}

function sourceFields(s) {
  const candidate = s.candidateId && candidateTable.find(s.candidateId)
  if (!candidate) return s
  return {
    ...s,
    customerId: candidate.customerId,
    positionName: candidate.positionName,
    painPoint: (candidate.workItems || []).map((row) => row.pain ? `${row.item}：${row.pain}` : row.item).join('\n'),
    goal: candidate.expectedValue || ''
  }
}

// 绑定关系：哪个板块的哪列 → 绑定到哪个板块（按 rid），label 取哪列
export const BIND_SOURCES = { skills: 'name', knowledge: 'name', connectors: 'system' }
const BINDINGS = [
  ['skills', 'knowledge', 'knowledge'],
  ['skills', 'connectors', 'connectors'],
  ['customDev', 'skills', 'skills']
]
/** 刷新绑定名称快照（被绑行仍存在时取当前名称） */
function refreshBindings(s) {
  BINDINGS.forEach(([sec, col, src]) => {
    const label = BIND_SOURCES[src]
    ;(s[sec] || []).forEach((row) => {
      ;[].concat(row[col] || []).forEach((v) => {
        const hit = v.rid && (s[src] || []).find((r) => r.rid === v.rid)
        if (hit) v.name = hit[label]
      })
    })
  })
  // 流程步骤「对应 Skill」嵌在 flowList 的每条流程下
  ;(s.flowList || []).forEach((flow) => {
    ;(flow.flowSteps || []).forEach((row) => {
      const v = row.skill
      if (!v || !v.rid) return
      const hit = (s.skills || []).find((r) => r.rid === v.rid)
      if (hit) v.name = hit.name
    })
  })
}

export function listScenes({ keyword = '', customerId = '' } = {}) {
  return sceneTable
    .alive()
    .filter((s) => (!keyword || sourceFields(s).positionName.includes(keyword)) && (!customerId || s.customerId === customerId))
    .map((s) => { const current = sourceFields(s); return { ...current, customerRef: customerRef(current.customerId), skillCount: current.skills.length } })
    .sort(byUpdatedDesc)
}
export function getScene(id) {
  const s = sceneTable.find(id)
  if (!s) return null
  const current = sourceFields(s)
  return { ...current, customerRef: customerRef(current.customerId), candidateRef: candidateRef(current.candidateId) }
}
export function createScene(data) {
  const candidate = data?.candidateId && candidateTable.find(data.candidateId)
  if (!candidate || candidate.deleted || candidate.status !== '候选中') return null
  const s = sceneTable.insert('SCN', { ...emptyDelivery(), candidateId: null, customFields: [], ...data })
  createPlanForScene(s.id)
  return s
}
export function updateScene(id, patch) {
  const s = sceneTable.find(id)
  if (!s) return null
  const { name, customerId, positionName, painPoint, goal, ...editable } = clone(patch)
  const next = { ...clone(s), ...editable }
  refreshBindings(next)
  return sceneTable.update(id, next)
}
export const removeScene = (id) => sceneTable.remove(id)

/** 候选场景 → 场景卡片（字段映射见 PRD 02 §4），回写候选场景 */
export function convertCandidate(candidateId) {
  const c = candidateTable.find(candidateId)
  if (!c || c.deleted || c.status !== '候选中') return null
  const existing = liveCandidateScene(c)
  if (existing) return existing
  const s = createScene({
    positionName: c.positionName,
    customerId: c.customerId,
    candidateId: c.id,
    painPoint: c.workItems.map((w) => (w.pain ? `${w.item}：${w.pain}` : w.item)).join('\n'),
    goal: c.expectedValue || '',
    flowList: [{ ...emptyFlowItem('F1'), flowDesc: c.solutionNeed || '', flowCharts: clone(c.flowCharts || []) }]
  })
  candidateTable.update(c.id, { sceneId: s.id, status: '已转化' })
  return s
}

function liveCandidateScene(c) {
  const scene = c.sceneId && sceneTable.find(c.sceneId)
  return scene && !scene.deleted ? scene : null
}

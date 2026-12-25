import { check, locked, today, uid } from './common.js'
import { convert } from './convert.js'

export const priorities = ['高', '中', '低']
export const readiness = ['待确认', '可获取', '受限']
export const candidateStatuses = ['候选中', '已转化', '已放弃']

export function newCustomer() {
  return {
    fullName: '',
    region: [],
    mainBusiness: '',
    bizYear: '',
    bizStatus: '',
    iflytekHistory: '',
    departments: '',
    contacts: [{ name: '', dept: '' }],
    iflytekSales: '',
    iflytekConsultant: '',
    remark: '',
  }
}

export function newCandidate(customerId = '') {
  return {
    customerId,
    positionName: '',
    proposedAt: today(0),
    proposer: { name: '', dept: '', position: '' },
    workItems: [{ item: '', pain: '', plan: '' }],
    priority: '中',
    dataReady: '待确认',
    solutionNeed: '',
    flowCharts: [],
    baseline: '',
    expectedValue: '',
    commFiles: [],
    otherInfo: '',
  }
}

function field(value, label, max = 2000, required = false) {
  const result = value == null ? '' : value
  check(typeof result === 'string', label + '格式有误')
  const clean = result.trim()
  check(!required || clean, '请填写' + label)
  check(clean.length <= max, label + '最多填写 ' + max + ' 个字符')
  return clean
}

function fullDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = new Date(value + 'T00:00:00Z')
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value
}

export const fileLimit = 300 * 1024
export const fileCount = 10

// 历史记录只登记过文件信息，保留原始名称和大小。新的附件按实际内容核对大小。
export function validateFiles(list = []) {
  check(Array.isArray(list) && list.length <= fileCount, '每类最多上传 10 个附件')
  const names = new Map()
  return list.map((f) => {
    check(Number.isSafeInteger(f?.size) && f.size >= 0, '文件大小有误')
    check(typeof f.uploadedAt === 'string' && Number.isFinite(Date.parse(f.uploadedAt)), '登记时间有误')
    if (f.dataUrl != null) {
      check(f.size > 0 && f.size <= fileLimit, '附件不能为空或超过 300 KB')
      const encodedLength = Math.ceil(f.size / 3) * 4
      check(typeof f.dataUrl === 'string' && f.dataUrl.length <= encodedLength + 270, '附件内容有误')
      const content = /^data:[\w.+/-]*;base64,([a-zA-Z0-9+/]+={0,2})$/.exec(f.dataUrl)?.[1]
      check(
        content && content.length === encodedLength && atob(content).length === f.size,
        '附件内容与大小不符',
      )
    }
    const name = field(f.name, '文件名', 255, true)
    const key = name.toLowerCase()
    check(!names.has(key) || (!names.get(key) && !f.dataUrl), '同一类附件内文件名不能重复')
    names.set(key, Boolean(f.dataUrl))
    return {
      name,
      size: f.size,
      type: field(f.type, '文件类型', 255),
      uploadedAt: f.uploadedAt,
      ...(f.dataUrl ? { dataUrl: f.dataUrl } : {}),
    }
  })
}

// 明确列出可写字段。通用保存不得改动关联、状态、删除标记或操作时间。
function customerFields(db, data) {
  const fullName = field(data.fullName, '客户全称', 100, true)
  check(
    !db.customers.some((c) => !c.deletedAt && c.id !== data.id && c.fullName === fullName),
    '该客户已建档，请使用现有客户或补充完整的单位名称',
  )
  check(Array.isArray(data.region) && data.region.length === 2, '请选择省份和城市')
  const bizYear = field(data.bizYear, '经营年份', 4)
  check(!bizYear || /^\d{4}$/.test(bizYear), '经营年份应为四位数字')
  check(Array.isArray(data.contacts) && data.contacts.length, '请至少保留一位客户对接人')
  return {
    fullName,
    region: data.region.map((r) => field(r, '所在省市', 50, true)),
    contacts: data.contacts.map((c, i) => ({
      name: field(c.name, `第 ${i + 1} 位对接人姓名`, 40, true),
      dept: field(c.dept, '所属部门', 80),
    })),
    iflytekSales: field(data.iflytekSales, '讯飞销售', 40, true),
    iflytekConsultant: field(data.iflytekConsultant, '讯飞咨询', 40, true),
    mainBusiness: field(data.mainBusiness, '主营业务'),
    bizYear,
    bizStatus: field(data.bizStatus, '经营情况'),
    iflytekHistory: field(data.iflytekHistory, '历史合作情况'),
    departments: field(data.departments, '内部部门划分'),
    remark: field(data.remark, '其他备注'),
  }
}

function activeCustomer(db, id) {
  return db.customers.some((c) => c.id === id && !c.deletedAt)
}

function candidateFields(db, data, previous, historical = false) {
  const converted = previous?.status === '已转化'
  check(!converted || data.customerId === previous.customerId, '已转化场景不可更换客户')
  check(historical || converted || activeCustomer(db, data.customerId), '请选择有效客户或先恢复原客户')
  check(
    fullDate(data.proposedAt) && (historical || data.proposedAt <= today(0)),
    '提出日期应为今天或更早的有效日期',
  )
  check(Array.isArray(data.workItems) && data.workItems.length, '请至少填写一项工作事项')
  const workItems = data.workItems.map((w, i) => ({
    item: field(w.item, `第 ${i + 1} 项工作事项`, 300, true),
    pain: field(w.pain, '痛点', 1000),
    plan: field(w.plan, '对应方案', 1000),
  }))
  check(new Set(workItems.map((w) => w.item)).size === workItems.length, '同一场景内的工作事项名称不能重复')
  const priority = data.priority ?? '中'
  const dataReady = data.dataReady ?? '待确认'
  check(priorities.includes(priority) && readiness.includes(dataReady), '请选择有效的优先级与数据条件')
  return {
    customerId: data.customerId,
    priority,
    dataReady,
    positionName: field(data.positionName, '应用岗位', 80, true),
    proposedAt: data.proposedAt,
    proposer: {
      name: field(data.proposer?.name, '提出人姓名', 40, true),
      dept: field(data.proposer?.dept, '提出人部门', 80),
      position: field(data.proposer?.position, '提出人岗位', 80),
    },
    workItems,
    solutionNeed: field(data.solutionNeed, '需要的解决方案'),
    baseline: field(data.baseline, '现状基线'),
    expectedValue: field(data.expectedValue, '预期价值'),
    otherInfo: field(data.otherInfo, '其他信息'),
    flowCharts: validateFiles(data.flowCharts),
    commFiles: validateFiles(data.commFiles),
  }
}

// 备份中的客户可能已删除，已存日期也可能来自不同时区，不套用新建时的限制。
export function validateDiscovery(db) {
  for (const row of [...db.customers, ...db.candidates]) {
    check(
      row.deletedAt == null ||
        (typeof row.deletedAt === 'string' && Number.isFinite(Date.parse(row.deletedAt))),
      '删除日期有误',
    )
  }
  for (const row of db.customers) {
    const fields = customerFields(row.deletedAt ? { customers: [] } : db, row)
    check(fields.fullName === row.fullName, '请去除客户名称首尾的空白字符')
  }
  for (const row of db.candidates) {
    candidateFields(db, row, row, true)
    field(row.abandonReason, '放弃原因', 500, row.status === '已放弃')
    if (row.decisions !== undefined) {
      check(Array.isArray(row.decisions), '候选评估记录格式有误')
      for (const event of row.decisions) {
        check(
          ['放弃候选', '修订放弃原因', '重新评估', '转为场景卡片'].includes(event?.label),
          '候选评估动作有误',
        )
        check(typeof event.at === 'string' && Number.isFinite(Date.parse(event.at)), '候选评估时间有误')
        field(event.reason, '评估说明', 500)
      }
    }
  }
}

export function discoveryAction(db, action, payload) {
  const isCustomer = action.startsWith('customer.')
  const list = isCustomer ? db.customers : db.candidates
  const row = list.find((i) => i.id === payload.id)
  const now = new Date().toISOString()

  if (!payload.id && (action === 'customer.save' || action === 'candidate.save')) {
    const record = isCustomer
      ? customerFields(db, payload)
      : { ...candidateFields(db, payload), status: '候选中', sceneId: null, abandonReason: '' }
    const id = uid(isCustomer ? 'CUS' : 'CAN')
    list.unshift({ ...record, id, createdAt: now, updatedAt: now, deletedAt: null })
    return id
  }

  check(row, '记录不存在，请返回列表重试')
  if (action === 'candidate.restore' || action === 'customer.restore') {
    check(row.deletedAt, '记录已恢复')
    if (isCustomer) {
      check(
        !list.some((c) => !c.deletedAt && c.fullName === row.fullName),
        '已有同名客户，请先修改在册客户名称再恢复',
      )
    }
    row.deletedAt = null
    row.updatedAt = now
    return row.id
  }

  check(!row.deletedAt, '记录已删除，请先恢复')
  if (!isCustomer && row.sceneId) {
    check(!locked(db, row.sceneId), '当前场景已提交验收，候选信息已锁定')
  }

  function record(label, reason = '') {
    row.decisions ??= []
    row.decisions.unshift({ label, at: now, reason })
  }
  switch (action) {
    case 'customer.save':
      Object.assign(row, customerFields(db, payload))
      break
    case 'candidate.save':
      {
        const changes = candidateFields(db, payload, row)
        if (row.status === '已放弃' && payload.status === row.status) {
          changes.abandonReason = field(payload.abandonReason, '放弃原因', 500, true)
          if (changes.abandonReason !== row.abandonReason) record('修订放弃原因', changes.abandonReason)
        }
        Object.assign(row, changes)
      }
      break
    case 'customer.delete':
    case 'candidate.delete':
      row.deletedAt = now
      break
    case 'candidate.abandon':
      check(row.status === '候选中', '仅候选中的场景可放弃')
      row.abandonReason = field(payload.reason, '放弃原因', 500, true)
      row.status = '已放弃'
      record('放弃候选', row.abandonReason)
      break
    case 'candidate.reopen':
      check(row.status === '已放弃', '仅已放弃的场景可重新评估')
      record('重新评估', row.abandonReason)
      row.status = '候选中'
      row.abandonReason = ''
      break
    case 'candidate.convert':
      check(
        row.status === '候选中' && !row.sceneId && !db.scenes.some((s) => s.candidateId === row.id),
        '该场景无法转化，请核对候选状态和关联场景',
      )
      candidateFields(db, row, row)
      record('转为场景卡片')
      row.updatedAt = now
      return convert(db, row)
    default:
      throw new Error('未知的调研操作')
  }
  row.updatedAt = now
  return row.id
}

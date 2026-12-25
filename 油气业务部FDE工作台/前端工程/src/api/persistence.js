import { validateDiscovery, validateFiles } from './discovery.js'
import { check, now, uid } from './common.js'
import { cleanPreviousSamples } from './upgrade.js'
import { seed } from './seed.js'
import { readiness, validatePackage, gates } from './scenes.js'
import { validatePlans } from './plans.js'
import { validateEvaluations } from './evaluation.js'

export const KEY = 'oilgas.fde.workspace'
export const BACKUP = KEY + '.previous'
export const VERSION = 4
function ensure(value) {
  check(value, '备份缺少有效字段或关联关系，请重新选择工作台导出的 JSON 文件')
}
const text = (x) => typeof x === 'string'
const validId = (x) => text(x) && /^[\w-]{1,120}$/.test(x)
const date = (x) => text(x) && Number.isFinite(Date.parse(x))
const rows = (list, fn) => Array.isArray(list) && list.every(fn)
function validateEvidence(s) {
  const fileList = (files) =>
    files === undefined || rows(files, (f) => text(f.name) && Number.isSafeInteger(f.size) && f.size >= 0)
  ensure(
    rows(
      s.flows,
      (f) =>
        text(f.name) &&
        fileList(f.files) &&
        rows(f.nodes, (n) => text(n.name)) &&
        rows(f.dependencies, (d) => text(d.name)),
    ),
  )
  ensure(rows(s.skills, (k) => text(k.name) && rows(k.resourceIds, text)))
  ensure(rows(s.resources, (r) => text(r.name) && fileList(r.files)))
  ensure(fileList(s.app.files) && rows(s.app.pages, (p) => text(p.name) && rows(p.skillIds, text)))
  ensure(rows(s.extensions, (x) => text(x.name) && text(x.value)))
}
function validateHistory(a) {
  ensure(['未提交', '待验收', '已退回', '已验收'].includes(a.status))
  ensure(
    rows(a.records, (r) => date(r.at) && text(r.actor) && r.actor.trim() && text(r.note) && r.note.trim()),
  )
  let status = '未提交',
    snapshot
  for (const r of [...a.records].reverse()) {
    if (r.status === '待验收') {
      ensure(['已退回', '未提交'].includes(status))
      snapshot = r.snapshot
      ensure(
        snapshot.revision === r.revision &&
          text(snapshot.customer) &&
          text(snapshot.name) &&
          date(snapshot.at),
      )
      ensure(text(snapshot.app.name) && text(snapshot.position.code) && snapshot.position.status === '已发布')
      validateEvidence(snapshot)
      ensure(rows(snapshot.plan.members, (m) => text(m.name)))
      const standards = snapshot.plan.standards
      ensure(
        standards === undefined || rows(standards, (v) => text(v.metric) && text(v.target) && text(v.method)),
      )
      ensure(
        rows(
          snapshot.tests,
          (t) =>
            t.latest === undefined ||
            rows(t.latest.items, (item) => text(item.input) && text(item.expected) && text(item.output)),
        ),
      )
      for (const list of [
        snapshot.flows,
        snapshot.skills,
        snapshot.resources,
        snapshot.app.pages,
        snapshot.plan.tasks,
      ]) {
        ensure(rows(list, (row) => text(row.name)))
      }
      ensure(
        rows(
          snapshot.tests,
          (t) => Number.isFinite(t.accuracy) && t.accuracy >= snapshot.threshold && t.passed,
        ) && snapshot.tests.length,
      )
    } else {
      ensure(
        status === '待验收' &&
          ['已退回', '未提交', '已验收'].includes(r.status) &&
          !r.snapshot &&
          r.revision === snapshot.revision,
      )
    }
    if (r.status === '已验收' && snapshot.plan.standards?.length) {
      ensure(
        rows(r.checks, (c) => c.ok === true) &&
          r.checks.length === snapshot.plan.standards.length &&
          snapshot.plan.standards.every((v, i) =>
            ['metric', 'target', 'method'].every((k) => v[k] === r.checks[i][k]),
          ),
      )
    }
    status = r.status
  }
  ensure(a.status === status && JSON.stringify(a.snapshot) === JSON.stringify(snapshot))
}

function validateDetails(s) {
  const files = (list) =>
    rows(
      validateFiles(list),
      (f) => text(f.name) && Number.isSafeInteger(f.size) && f.size >= 0 && date(f.uploadedAt),
    ) && list.length <= 10
  for (const f of s.flows) {
    ensure(
      validId(f.rid) &&
        files(f.files) &&
        rows(
          f.nodes,
          (n) => text(n.name) && text(n.action) && ['系统', '数字员工', '人工'].includes(n.executor),
        ),
    )
    ensure(rows(f.dependencies, (d) => text(d.name) && typeof d.ready === 'boolean' && text(d.note)))
  }
  ensure(
    rows(
      s.resources,
      (r) =>
        validId(r.rid) &&
        ['知识', '连接器'].includes(r.type) &&
        typeof r.ready === 'boolean' &&
        text(r.description),
    ),
  )
  ensure(
    files(s.app.files) &&
      text(s.app.mode) &&
      s.app.pages.every((p) => text(p.fields) && ['P0', 'P1', 'P2'].includes(p.priority)),
  )
  ensure(s.skills.every((k) => validId(k.rid)))
  for (const k of s.resources) if (k.files) validateFiles(k.files)
  if (s.archive !== undefined)
    ensure(
      rows(
        s.archive,
        (v) =>
          date(v.at) &&
          v.revision < s.revision &&
          text(v.position.version) &&
          Array.isArray(v.flows) &&
          Array.isArray(v.skills) &&
          Array.isArray(v.resources) &&
          Array.isArray(v.app.pages),
      ),
    )
  for (const v of s.archive || []) validateEvidence(v)
  validatePackage(s)
  if (['审核中', '已发布'].includes(s.position.status)) ensure(readiness(s).every((g) => g.ok))
  validateHistory(s.acceptance)
}

export function validate(db) {
  for (const key of ['customers', 'candidates', 'scenes', 'plans', 'evaluations']) {
    ensure(
      rows(db[key], (o) => validId(o.id) && date(o.updatedAt)) &&
        new Set(db[key].map((o) => o.id)).size === db[key].length,
    )
  }
  ensure(
    rows(db.logs, (l) => text(l.title) && date(l.at) && text(l.path) && /^\/[\w-]*(\/[\w-]+)?$/.test(l.path)),
  )
  for (const c of db.customers) {
    ensure(
      text(c.fullName) &&
        c.fullName.trim() &&
        rows(c.region, text) &&
        c.region.length === 2 &&
        rows(c.contacts, (r) => text(r.name) && text(r.dept)) &&
        c.contacts.length &&
        text(c.iflytekSales) &&
        text(c.iflytekConsultant),
    )
  }
  for (const c of db.candidates) {
    ensure(
      db.customers.some((x) => x.id === c.customerId) &&
        text(c.positionName) &&
        text(c.proposer.name) &&
        date(c.proposedAt) &&
        text(c.expectedValue) &&
        text(c.baseline) &&
        rows(c.workItems, (w) => text(w.item) && text(w.pain) && text(w.plan)) &&
        c.workItems.length &&
        Array.isArray(c.flowCharts) &&
        Array.isArray(c.commFiles),
    )
    ensure(['候选中', '已转化', '已放弃'].includes(c.status))
    ensure(
      c.status === '已转化'
        ? db.scenes.some((s) => s.id === c.sceneId && s.candidateId === c.id)
        : !c.sceneId,
    )
  }
  ensure(db.plans.length === db.scenes.length)
  for (const s of db.scenes) {
    ensure(
      db.candidates.some(
        (c) => c.id === s.candidateId && c.sceneId === s.id && c.customerId === s.customerId,
      ) && db.plans.some((p) => p.sceneId === s.id),
    )
    ensure(
      Number.isSafeInteger(s.revision) &&
        s.revision > 0 &&
        text(s.owner) &&
        text(s.criteria) &&
        text(s.position.sop) &&
        text(s.position.code) &&
        /^v\d+\.\d+\.\d+$/.test(s.position.version),
    )
    ensure(
      ['待配置', '审核中', '已驳回', '已发布'].includes(s.position.status) &&
        rows(s.position.history, (r) => date(r.at)),
    )
    ensure(
      rows(
        s.flows,
        (f) =>
          text(f.description) &&
          Array.isArray(f.nodes) &&
          Array.isArray(f.dependencies) &&
          Array.isArray(f.files),
      ) &&
        rows(s.skills, (k) => text(k.description) && Array.isArray(k.resourceIds)) &&
        Array.isArray(s.resources),
    )
    ensure(
      text(s.app.name) &&
        text(s.app.audience) &&
        Array.isArray(s.app.files) &&
        rows(s.app.pages, (p) => text(p.description) && Array.isArray(p.skillIds)),
    )
    validateDetails(s)
  }
  validatePlans(db)
  validateDiscovery(db)
  validateEvaluations(db)
  for (const s of db.scenes) {
    if (['待验收', '已验收'].includes(s.acceptance.status)) {
      ensure(
        s.acceptance.snapshot.revision === s.revision &&
          s.acceptance.snapshot.position.version === s.position.version,
      )
      ensure(
        gates(db, s)
          .slice(1)
          .every((g) => g.ok),
      )
    }
  }
  return db
}

export function parseBackup(raw) {
  let item
  try {
    item = JSON.parse(raw)
  } catch {
    throw new Error('无法解析 JSON 文件')
  }
  check(item?.app === KEY && Number.isInteger(item.version), '请选择本工作台导出的备份')
  check(item.version <= VERSION, '此数据来自较新版本，请升级工作台后重试')
  if (item.version === 1) {
    item.data.logs ??= []
    for (const c of item.data.candidates) {
      c.priority ??= '中'
      c.dataReady ??= '待确认'
    }
    item.version = 2
  }
  if (item.version === 2) {
    // 历史验收材料保持原样，不为未约定的指标、岗位资料或附件编造内容。
    for (const p of item.data.plans) p.standards ??= []
    item.version = 3
  }
  if (item.version === 3) {
    cleanPreviousSamples(item.data)
    item.version = 4
  }
  ensure(item.version === VERSION)
  validate(item.data)
  return item
}
export function envelope(data) {
  return { app: KEY, version: VERSION, stamp: uid('db'), savedAt: now(), data: validate(data) }
}

// 先完成校验与序列化，再写上一次可用快照。主键失败时不发布内存变更。
export function commit(storage, item, base) {
  const raw = JSON.stringify(item)
  const current = storage.getItem(KEY)
  check(current === base, '其他标签页已修改数据，请刷新后重新操作')
  try {
    if (current) storage.setItem(BACKUP, current)
    storage.setItem(KEY, raw)
  } catch {
    throw new Error('本地空间不足或写入被禁用。本次未保存，请导出备份并清理空间。')
  }
  return raw
}
export function restore(storage) {
  const raw = storage.getItem(KEY)
  if (raw) {
    try {
      const current = parseBackup(raw)
      if (JSON.parse(raw).version !== VERSION) {
        const item = envelope(current.data)
        return { item, base: commit(storage, item, raw), notice: '数据格式已升级至版本 ' + VERSION }
      }
      return { item: current, base: raw }
    } catch (error) {
      if (/较新版本|空间不足|其他标签页/.test(error.message)) throw error
    }
  }
  const previous = storage.getItem(BACKUP)
  let item
  if (previous)
    try {
      item = envelope(parseBackup(previous).data)
    } catch {
      /* no usable backup */
    }
  const notice = item
    ? '主数据不可用，已恢复上一份有效快照'
    : raw || previous
      ? '数据损坏，已恢复初始数据'
      : ''
  item ??= envelope(seed())
  const base = JSON.stringify(item)
  if (storage.getItem(KEY) !== raw) throw new Error('数据有变化，请刷新重试')
  storage.setItem(KEY, base)
  return { item, base, notice }
}

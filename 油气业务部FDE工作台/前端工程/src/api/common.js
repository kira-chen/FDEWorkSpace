export function uid(prefix) {
  const key =
    globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2)
  return prefix + '-' + key
}

export function today(offset = 0) {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}

export const copy = (value) => JSON.parse(JSON.stringify(value))
export const now = () => new Date().toISOString()
export function dateTime(value) {
  return value
    ? new Date(value)
        .toLocaleString('zh-CN', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        })
        .replaceAll('/', '-')
    : '—'
}

export function customerName(db, id) {
  const c = db.customers.find((x) => x.id === id)
  return c ? c.fullName + (c.deletedAt ? '（已删除）' : '') : '未知客户'
}
export function sceneName(db, id) {
  const s = db.scenes.find((x) => x.id === id)
  const c = db.candidates.find((x) => x.id === s?.candidateId)
  return c ? c.positionName + (c.deletedAt ? '（已删除）' : '') : '未知场景'
}
export function locked(db, id) {
  return ['待验收', '已验收'].includes(db.scenes.find((s) => s.id === id)?.acceptance?.status)
}

export function check(condition, message) {
  if (!condition) throw new Error(message)
}

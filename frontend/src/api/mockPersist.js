// localStorage 持久化 + 通用表操作（主键、软删除、名称反查）
const PREFIX = 'fde-mgmt:'

// ?resetMock=1：清空本系统全部数据，回到种子
if (new URLSearchParams(location.search).get('resetMock') === '1') {
  Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => localStorage.removeItem(k))
  const url = new URL(location.href)
  url.searchParams.delete('resetMock')
  history.replaceState(history.state, '', url)
}

export const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)))
export const now = () => new Date().toISOString()
/** 模拟异步接口：返回深拷贝，避免页面直接改到数据层 */
export const reply = (v) => Promise.resolve(clone(v))

export function createTable(name, version, seed) {
  const key = PREFIX + name
  let rows = null

  function persist() {
    localStorage.setItem(key, JSON.stringify({ version, data: rows }))
  }
  function load() {
    if (rows) return rows
    try {
      const raw = JSON.parse(localStorage.getItem(key))
      if (raw && raw.version === version && Array.isArray(raw.data)) rows = raw.data
    } catch { /* 数据损坏时回到种子 */ }
    if (!rows) {
      rows = seed()
      persist()
    }
    return rows
  }
  // 前缀 + 4 位序号，取最大序号 +1（含已删除，不复用）
  function nextId(prefix) {
    const max = load().reduce((m, r) => Math.max(m, Number(r.id.split('-')[1]) || 0), 0)
    return `${prefix}-${String(max + 1).padStart(4, '0')}`
  }

  return {
    persist,
    all: () => load(),
    alive: () => load().filter((r) => !r.deleted),
    find: (id) => load().find((r) => r.id === id),
    insert(prefix, data) {
      const t = now()
      const row = { ...clone(data), id: nextId(prefix), createdAt: t, updatedAt: t, deleted: false, deletedAt: null }
      load().push(row)
      persist()
      return row
    },
    update(id, patch) {
      const row = load().find((r) => r.id === id)
      if (!row) return null
      Object.assign(row, clone(patch), { updatedAt: now() })
      persist()
      return row
    },
    remove(id) {
      const row = load().find((r) => r.id === id)
      if (row) Object.assign(row, { deleted: true, deletedAt: now() })
      persist()
    },
    /** 按 ID 反查显示名（含已删除）：null → 外键为空；{ id, name, deleted } */
    refOf(id, nameKey) {
      if (!id) return null
      const row = load().find((r) => r.id === id)
      return row ? { id, name: row[nameKey], deleted: !!row.deleted } : null
    }
  }
}

export const byUpdatedDesc = (a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)

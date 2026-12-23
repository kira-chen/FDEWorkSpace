import { ElMessageBox } from 'element-plus'

export function fmtTime(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}
export const today = () => fmtTime(new Date().toISOString()).slice(0, 10)
export const fmtSize = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)
export const orDash = (v) => (v === null || v === undefined || v === '' ? '—' : v)

// 判断字段值是否为空：字符串空/空白、数组长度为 0、对象的关键 string 字段为空
export function isEmptyValue(v) {
  if (v === null || v === undefined) return true
  if (typeof v === 'string') return v.trim() === ''
  if (Array.isArray(v)) return v.length === 0
  if (typeof v === 'object') return Object.values(v).every((x) => typeof x !== 'string' || x.trim() === '')
  return false
}

export function confirmDelete(name) {
  return ElMessageBox.confirm(`确认删除「${name}」？仅删除本条记录，关联数据不受影响。`, '删除确认', {
    type: 'warning',
    confirmButtonText: '删除',
    cancelButtonText: '取消'
  })
    .then(() => true)
    .catch(() => false)
}

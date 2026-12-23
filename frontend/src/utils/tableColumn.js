// 表格列宽统一规则：EditableTable / ReadonlyTable 共用，避免各处重复判断
// column: { width?, type? }
export function columnMinWidth(column) {
  if (column.width) return undefined
  if (column.type === 'textarea') return 260
  return 140
}

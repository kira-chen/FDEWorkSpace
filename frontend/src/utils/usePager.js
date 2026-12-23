import { ref, computed, watch } from 'vue'

/** 列表前端分页：rows 为整表 ref，返回当前页 page 与当页数据 pageRows；数据变少时自动回落到最后一页 */
export function usePager(rows, pageSize = 10) {
  const page = ref(1)
  const pageRows = computed(() => rows.value.slice((page.value - 1) * pageSize, page.value * pageSize))
  watch(rows, (list) => {
    const last = Math.max(1, Math.ceil(list.length / pageSize))
    if (page.value > last) page.value = last
  })
  return { page, pageSize, pageRows }
}

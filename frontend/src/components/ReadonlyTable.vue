<!-- 通用只读表格：index 列 / checkbox 显示“是”“否” / bind 类型走 BindText / 普通文本走 .pre 样式 / 空态“暂无数据”
  columns: 同 EditableTable 的列配置格式 [{ key, label, type, width, source }]
  bindOptionsOf(source): 可选，bind 类型列按 column.source 取绑定选项 -->
<template>
  <el-table :data="data" border size="small">
    <el-table-column type="index" label="#" width="48" />
    <el-table-column v-for="c in columns" :key="c.key" :label="c.label" :width="c.width" :min-width="columnMinWidth(c)">
      <template #default="{ row }">
        <span v-if="c.type === 'checkbox'">{{ row[c.key] ? '是' : '否' }}</span>
        <BindText v-else-if="c.type === 'bind'" :value="row[c.key]" :options="bindOptionsOf ? bindOptionsOf(c.source) : []" />
        <SmartText v-else :value="row[c.key] || '—'" />
      </template>
    </el-table-column>
    <slot name="extra-column" />
    <template #empty><span class="muted">暂无数据</span></template>
  </el-table>
</template>

<script setup>
import BindText from './BindText.vue'
import SmartText from './SmartText.vue'
import { columnMinWidth } from '@/utils/tableColumn'

defineProps({
  data: { type: Array, required: true },
  columns: { type: Array, required: true },
  bindOptionsOf: { type: Function, default: null }
})
</script>

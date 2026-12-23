<!-- 可编辑表格 / 动态行：增删、上下移；ridPrefix 给行自动编 rid（卡片内绑定用）
  columns: [{ key, label, type: input|textarea|select|checkbox|bind, options, multiple, width, required }] -->
<template>
  <div>
    <el-table :data="modelValue" border size="small" :row-key="rowKey">
      <el-table-column type="index" label="#" width="48" />
      <el-table-column v-for="c in columns" :key="c.key" :label="c.label" :width="c.width" :min-width="columnMinWidth(c)">
        <template #header><span v-if="c.required" class="req">*</span>{{ c.label }}</template>
        <template #default="{ row }">
          <el-input v-if="c.type === 'textarea'" v-model="row[c.key]" type="textarea" :autosize="{ minRows: 3, maxRows: 6 }"
            :class="{ invalid: c.required && touched && !row[c.key] }" />
          <el-select v-else-if="c.type === 'select'" v-model="row[c.key]" clearable placeholder="请选择" style="width: 100%">
            <el-option v-for="o in c.options" :key="o" :label="o" :value="o" />
          </el-select>
          <el-checkbox v-else-if="c.type === 'checkbox'" v-model="row[c.key]" />
          <BindSelect v-else-if="c.type === 'bind'" v-model="row[c.key]" :options="c.options" :multiple="c.multiple" />
          <el-input v-else v-model="row[c.key]" :class="{ invalid: c.required && touched && !row[c.key] }" />
        </template>
      </el-table-column>
      <el-table-column label="操作" :width="sortable ? 90 : 40" fixed="right">
        <template #default="{ $index }">
          <template v-if="sortable">
            <el-button link size="small" title="上移" :icon="ArrowUp" :disabled="$index === 0" @click="move($index, -1)" />
            <el-button link size="small" title="下移" :icon="ArrowDown" :disabled="$index === modelValue.length - 1" @click="move($index, 1)" />
          </template>
          <el-button link size="small" type="danger" title="删除" :icon="Delete" :disabled="modelValue.length <= min" @click="modelValue.splice($index, 1)" />
        </template>
      </el-table-column>
      <template #empty><span class="muted">暂无数据</span></template>
    </el-table>
    <el-button class="add" size="small" :icon="Plus" @click="add">添加一行</el-button>
  </div>
</template>

<script setup>
import { Plus, ArrowUp, ArrowDown, Delete } from '@element-plus/icons-vue'
import BindSelect from './BindSelect.vue'
import { columnMinWidth } from '@/utils/tableColumn'

const props = defineProps({
  modelValue: { type: Array, required: true },
  columns: { type: Array, required: true },
  ridPrefix: { type: String, default: '' },
  min: { type: Number, default: 0 },
  sortable: { type: Boolean, default: true },
  touched: Boolean, // 父表单已尝试保存：必填空值标红
  reservedRids: { type: Array, default: () => [] } // 已被绑定引用过的 rid，新行不复用
})
const rowKey = (r) => r.rid || props.modelValue.indexOf(r)

function add() {
  const row = {}
  props.columns.forEach((c) => (row[c.key] = c.type === 'checkbox' ? false : c.multiple ? [] : c.type === 'bind' ? null : ''))
  if (props.ridPrefix) {
    const rids = props.modelValue.map((r) => r.rid).concat(props.reservedRids)
    const max = rids.reduce((m, rid) => Math.max(m, Number(String(rid || '').slice(props.ridPrefix.length)) || 0), 0)
    row.rid = props.ridPrefix + (max + 1)
  }
  props.modelValue.push(row)
}
function move(i, d) {
  const arr = props.modelValue
  ;[arr[i], arr[i + d]] = [arr[i + d], arr[i]]
}
</script>

<style scoped>
.add { margin-top: var(--sp-2); }
.req { color: var(--el-color-danger); margin-right: 2px; }
.invalid :deep(.el-input__wrapper), .invalid :deep(.el-textarea__inner) { box-shadow: 0 0 0 1px var(--el-color-danger) inset; }
</style>

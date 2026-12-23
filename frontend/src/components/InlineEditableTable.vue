<template>
  <div class="inline-table">
    <el-table :data="modelValue" border size="small" :row-key="rowKey">
      <el-table-column type="index" label="#" width="48" />
      <el-table-column v-for="c in columns" :key="c.key" :label="c.label" :width="c.width" :min-width="columnMinWidth(c)">
        <template #default="{ row, $index }">
          <template v-if="editingIndex === $index">
            <el-input v-if="c.type === 'textarea'" v-model="draft[c.key]" type="textarea" :autosize="{ minRows: 2, maxRows: 5 }" />
            <el-select v-else-if="c.type === 'select'" v-model="draft[c.key]" clearable placeholder="请选择" style="width: 100%"><el-option v-for="o in c.options" :key="o" :label="o" :value="o" /></el-select>
            <el-checkbox v-else-if="c.type === 'checkbox'" v-model="draft[c.key]" />
            <BindSelect v-else-if="c.type === 'bind'" v-model="draft[c.key]" :options="c.options" :multiple="c.multiple" />
            <el-input v-else v-model="draft[c.key]" />
          </template>
          <template v-else>
            <span v-if="c.type === 'checkbox'">{{ row[c.key] ? '是' : '否' }}</span>
            <BindText v-else-if="c.type === 'bind'" :value="row[c.key]" :options="c.options" />
            <SmartText v-else :value="row[c.key] || '—'" />
          </template>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="150" fixed="right"><template #default="{ row, $index }"><template v-if="editingIndex === $index"><el-button link @click="cancel">取消</el-button><el-button link type="primary" @click="confirm">确认</el-button></template><template v-else><el-button link type="primary" :disabled="editingIndex !== null" @click="edit($index)">{{ editLabel }}</el-button><el-button link type="danger" :disabled="modelValue.length <= min || editingIndex !== null" @click="remove($index)">删除</el-button></template></template></el-table-column>
      <template #empty><span class="muted">暂无数据</span></template>
    </el-table>
    <el-button class="add" size="small" :disabled="editingIndex !== null" @click="add">添加一行</el-button>
  </div>
</template>

<script setup>
import { ref } from 'vue'
import BindSelect from './BindSelect.vue'
import BindText from './BindText.vue'
import SmartText from './SmartText.vue'
import { columnMinWidth } from '@/utils/tableColumn'
const props = defineProps({ modelValue: { type: Array, required: true }, columns: { type: Array, required: true }, ridPrefix: { type: String, default: '' }, min: { type: Number, default: 0 }, reservedRids: { type: Array, default: () => [] }, editLabel: { type: String, default: '编辑' } })
const emit = defineEmits(['editing-change'])
const editingIndex = ref(null); const draft = ref(null); const rowKey = (row) => row.rid || props.modelValue.indexOf(row)
function edit(index) { editingIndex.value = index; draft.value = JSON.parse(JSON.stringify(props.modelValue[index])); emit('editing-change', true) }
function cancel() { editingIndex.value = null; draft.value = null; emit('editing-change', false) }
function confirm() { Object.assign(props.modelValue[editingIndex.value], draft.value); cancel() }
function remove(index) { props.modelValue.splice(index, 1) }
function add() { const row = {}; props.columns.forEach((c) => { row[c.key] = c.type === 'checkbox' ? false : c.multiple ? [] : c.type === 'bind' ? null : '' }); if (props.ridPrefix) { const rids = props.modelValue.map((r) => r.rid).concat(props.reservedRids); const max = rids.reduce((m, rid) => Math.max(m, Number(String(rid || '').slice(props.ridPrefix.length)) || 0), 0); row.rid = props.ridPrefix + (max + 1) }; props.modelValue.push(row); edit(props.modelValue.length - 1) }
</script>

<style scoped>.add { margin-top: var(--sp-2); }</style>

<template>
  <div class="work-editor">
    <div v-for="(row, index) in modelValue" :key="index" class="work-row" :class="{ pending: !isConfirmed(row) }">
      <template v-if="editingIndex === index">
        <div class="work-index">{{ index + 1 }}</div>
        <div class="work-edit-content">
          <div class="work-edit-head">
            <label><span class="required">*</span>工作事项</label>
            <div class="row-actions">
              <el-button size="small" @click="cancelEdit">取消</el-button>
              <el-button size="small" type="primary" @click="confirmRow(index)">确认本条</el-button>
            </div>
          </div>
          <div class="work-edit-fields">
            <div class="work-field">
              <el-input v-model="draft.item" type="textarea" :autosize="{ minRows: 2, maxRows: 4 }" placeholder="描述具体工作事项" :class="{ invalid: touched && !draft.item }" />
            </div>
            <div class="work-field">
              <label>痛点</label>
              <el-input v-model="draft.pain" type="textarea" :autosize="{ minRows: 2, maxRows: 4 }" placeholder="描述当前遇到的问题" />
            </div>
            <div class="work-field">
              <label>对应方案</label>
              <el-input v-model="draft.plan" type="textarea" :autosize="{ minRows: 2, maxRows: 4 }" placeholder="填写初步解决思路" />
            </div>
          </div>
        </div>
      </template>

      <template v-else>
        <div class="work-index">{{ index + 1 }}</div>
        <div class="work-summary">
          <div class="work-summary-head">
            <span class="work-item-title">{{ row.item || '未填写工作事项' }}</span>
            <el-tag :type="isConfirmed(row) ? 'success' : 'warning'" size="small">{{ isConfirmed(row) ? '已确认' : '待确认' }}</el-tag>
          </div>
          <div class="summary-grid">
            <div><span class="summary-label">痛点</span><span>{{ row.pain || '—' }}</span></div>
            <div><span class="summary-label">对应方案</span><span>{{ row.plan || '—' }}</span></div>
          </div>
        </div>
        <div class="row-actions">
          <el-button link type="primary" :disabled="editingIndex !== null" @click="edit(index)">编辑</el-button>
          <el-button link type="danger" :icon="Delete" :disabled="modelValue.length <= min || editingIndex !== null" title="删除这一行" @click="remove(index)" />
        </div>
      </template>
    </div>

    <div v-if="touched && hasPendingRows" class="pending-tip">请先编辑并确认每一条工作事项，再保存候选岗位</div>
    <el-button class="add-button" :disabled="editingIndex !== null" :icon="Plus" @click="add">添加一行</el-button>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { Delete, Plus } from '@element-plus/icons-vue'

const props = defineProps({
  modelValue: { type: Array, required: true },
  min: { type: Number, default: 1 },
  touched: Boolean
})
const emit = defineEmits(['editing-change'])

const editingIndex = ref(null)
const draft = ref(null)
const editingNew = ref(false)
const hasPendingRows = computed(() => props.modelValue.some((row) => !isConfirmed(row)))

function isConfirmed(row) {
  return row.confirmed !== false
}

function edit(index) {
  editingIndex.value = index
  editingNew.value = false
  draft.value = JSON.parse(JSON.stringify(props.modelValue[index]))
  emit('editing-change', true)
}

function cancelEdit() {
  if (editingIndex.value !== null && (editingNew.value || !props.modelValue[editingIndex.value].item) && props.modelValue.length > props.min) {
    props.modelValue.splice(editingIndex.value, 1)
  }
  editingIndex.value = null
  draft.value = null
  editingNew.value = false
  emit('editing-change', false)
}

function confirmRow(index) {
  if (!draft.value.item?.trim()) return
  props.modelValue[index] = { ...draft.value, item: draft.value.item.trim(), confirmed: true }
  editingIndex.value = null
  draft.value = null
  editingNew.value = false
  emit('editing-change', false)
}

function add() {
  props.modelValue.push({ item: '', pain: '', plan: '', confirmed: false })
  editingIndex.value = props.modelValue.length - 1
  editingNew.value = true
  draft.value = JSON.parse(JSON.stringify(props.modelValue[editingIndex.value]))
  emit('editing-change', true)
}

function remove(index) {
  if (props.modelValue.length <= props.min || editingIndex.value !== null) return
  props.modelValue.splice(index, 1)
}
</script>

<style scoped>
.work-editor { width: 100%; }
.work-row { display: flex; align-items: flex-start; gap: 12px; padding: 14px 12px; border: 1px solid var(--border-base); border-radius: var(--radius-md); background: var(--bg-surface); }
.work-row + .work-row { margin-top: 10px; }
.work-row.pending { border-color: rgba(183, 121, 31, 0.35); background: rgba(183, 121, 31, 0.035); }
.work-index { display: grid; place-items: center; flex: 0 0 24px; width: 24px; height: 24px; margin-top: 2px; border-radius: 50%; background: var(--bg-sunken); color: var(--c-text-muted); font-size: var(--fs-sm); }
.work-summary, .work-edit-content { flex: 1; min-width: 0; }
.work-summary-head { display: flex; align-items: center; gap: 10px; min-height: 24px; }
.work-item-title { color: var(--c-text-strong); font-weight: var(--fw-medium); }
.summary-grid { display: grid; grid-template-columns: 1fr; gap: 10px; margin-top: 12px; color: var(--c-text-muted); font-size: var(--fs-sm); line-height: 1.55; }
.summary-grid > div { min-width: 0; }
.summary-label { display: block; margin-bottom: 3px; color: var(--c-text-faint); font-size: var(--fs-xs); }
.row-actions { display: flex; align-items: center; gap: 4px; flex: 0 0 auto; min-height: 24px; }
.work-edit-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 24px; }
.work-edit-head label { color: var(--c-text-muted); font-size: var(--fs-sm); font-weight: var(--fw-medium); }
.work-edit-fields { display: grid; grid-template-columns: 1fr; gap: 12px; margin-top: 10px; }
.work-field { min-width: 0; }
.work-field label { display: block; margin-bottom: 6px; color: var(--c-text-muted); font-size: var(--fs-sm); font-weight: var(--fw-medium); }
.required { margin-right: 3px; color: var(--c-danger); }
.invalid :deep(.el-textarea__inner) { box-shadow: 0 0 0 1px var(--c-danger) inset; }
.pending-tip { margin-top: 8px; color: var(--c-warning); font-size: var(--fs-sm); }
.add-button { margin-top: 12px; }
@media (max-width: 900px) {
  .work-row { flex-wrap: wrap; }
  .work-summary, .work-edit-content { flex-basis: calc(100% - 36px); }
}
</style>

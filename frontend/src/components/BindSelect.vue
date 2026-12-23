<!-- 可选可填下拉：选中存 { rid, name }，手填回车存 { text }；multiple 时为数组 -->
<template>
  <el-select :model-value="selValue" filterable allow-create default-first-option clearable :multiple="multiple"
    placeholder="选择或输入后回车" style="width: 100%" @update:model-value="onChange">
    <el-option v-for="o in allOptions" :key="o.value" :label="o.label" :value="o.value" />
  </el-select>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  modelValue: { type: [Object, Array], default: null },
  options: { type: Array, default: () => [] }, // [{ rid, label }]
  multiple: Boolean
})
const emit = defineEmits(['update:modelValue'])
const KEY = 'rid:'
const list = computed(() => [].concat(props.modelValue || []))
// 当前值里已被移除的绑定也放进选项，避免显示成内部值
const allOptions = computed(() => {
  const opts = props.options.map((o) => ({ value: KEY + o.rid, label: o.label, rid: o.rid, name: o.label }))
  list.value.forEach((v) => {
    if (v.rid && !opts.some((o) => o.rid === v.rid)) opts.push({ value: KEY + v.rid, label: `${v.name}（已移除）`, rid: v.rid, name: v.name })
  })
  return opts
})
const toSel = (v) => (v.rid ? KEY + v.rid : v.text)
const selValue = computed(() => (props.multiple ? list.value.map(toSel) : props.modelValue ? toSel(props.modelValue) : ''))
function fromSel(s) {
  const o = allOptions.value.find((x) => x.value === s)
  return o ? { rid: o.rid, name: o.name } : { text: s }
}
function onChange(v) {
  if (props.multiple) emit('update:modelValue', v.map(fromSel))
  else emit('update:modelValue', v ? fromSel(v) : null)
}
</script>

<!-- 所属客户：可输入搜索，只能选不能手填 -->
<template>
  <el-select :model-value="modelValue" filterable placeholder="输入客户全称搜索" style="width: 100%" :disabled="disabled"
    @update:model-value="$emit('update:modelValue', $event)">
    <el-option v-for="o in options" :key="o.value" v-bind="o" />
  </el-select>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { fetchCustomerOptions } from '@/api/customer'

const props = defineProps({ modelValue: { type: String, default: '' }, disabled: Boolean })
defineEmits(['update:modelValue'])
const options = ref([])
onMounted(async () => { options.value = await fetchCustomerOptions(props.modelValue) })
</script>

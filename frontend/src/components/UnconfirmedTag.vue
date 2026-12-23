<!-- 字段值为空时的「待确认」提示标签：PRD 里有该字段，但当前数据未填，需要找客户核实 -->
<template>
  <el-tag v-if="isEmptyValue(value)" type="warning" size="small" class="unconfirmed-tag">待确认</el-tag>
</template>

<script setup>
import { isEmptyValue } from '@/utils/format'

defineProps({ value: { type: [String, Array, Object, Number], default: '' } })
</script>

<style scoped>
.unconfirmed-tag { margin-left: var(--sp-2); }
</style>

<script setup>
defineProps({ status: String })
const colors = { 候选中: 'primary', 已转化: 'success', 已放弃: 'info' }
</script>

<template>
  <el-tag :type="colors[status]" :disable-transitions="true">{{ status }}</el-tag>
</template>

<script setup>
defineProps({ value: String })
const types = {
  已验收: 'success',
  已发布: 'success',
  待验收: 'warning',
  待提交: 'success',
  已退回: 'danger',
  已驳回: 'danger',
  发布审核: 'warning',
  审核中: 'warning',
  方案构建: 'info',
  待配置: 'info',
}
</script>
<template>
  <el-tag :type="types[value] || 'primary'" effect="light">{{ value }}</el-tag>
</template>

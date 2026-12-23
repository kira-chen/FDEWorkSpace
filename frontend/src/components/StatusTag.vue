<template>
  <el-tag :type="tagType(list, value)" disable-transitions>{{ value }}</el-tag>
</template>

<script setup>
import { tagType } from '@/utils/enums'
defineProps({ list: { type: Array, required: true }, value: { type: String, default: '' } })
</script>

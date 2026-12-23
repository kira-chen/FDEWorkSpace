<!-- 列表页分页条（前端分页）：右对齐「共 N 条 ‹ 页码 ›」；total 为 0 时不显示（空态由表格出） -->
<template>
  <div v-if="total > 0" class="list-pager">
    <el-pagination :total="total" :page-size="pageSize" :current-page="page" layout="total, prev, pager, next" background
      @current-change="$emit('update:page', $event)" />
  </div>
</template>

<script setup>
defineProps({
  total: { type: Number, default: 0 },
  page: { type: Number, default: 1 },
  pageSize: { type: Number, default: 10 }
})
defineEmits(['update:page'])
</script>

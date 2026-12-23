<!-- 详情页通用「返回列表」：固定跳对应列表页，不依赖浏览器历史（避免从外部页面/新标签页进入时跳出系统） -->
<template>
  <span class="back-link" @click="router.push(fallback)">
    <el-icon><ArrowLeft /></el-icon>返回列表
  </span>
</template>

<script setup>
import { useRouter } from 'vue-router'
import { ArrowLeft } from '@element-plus/icons-vue'

const { fallback } = defineProps({ fallback: { type: String, required: true } })
const router = useRouter()
</script>

<style scoped>
.back-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--c-text-muted);
  font-size: 13px;
  cursor: pointer;
  margin-right: 10px;
}
.back-link:hover { color: var(--c-accent); }
.back-link .el-icon { font-size: 13px; }
</style>

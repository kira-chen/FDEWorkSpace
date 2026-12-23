<!-- 附件：只记文件名、大小、类型、上传时间，不存内容；readonly 时只展示 -->
<template>
  <div>
    <el-upload v-if="!readonly" :auto-upload="false" :show-file-list="false" multiple :on-change="onChange">
      <el-button size="small" :icon="Upload">选择文件</el-button>
    </el-upload>
    <div v-if="!modelValue.length && readonly" class="muted">—</div>
    <div v-for="(f, i) in modelValue" :key="i" class="file">
      <el-icon><Document /></el-icon>
      <span>{{ f.name }}</span>
      <span class="muted">{{ fmtSize(f.size) }} · {{ fmtTime(f.uploadedAt) }}</span>
      <el-button v-if="!readonly" link type="danger" size="small" @click="modelValue.splice(i, 1)">删除</el-button>
    </div>
  </div>
</template>

<script setup>
import { Upload, Document } from '@element-plus/icons-vue'
import { fmtSize, fmtTime } from '@/utils/format'

const props = defineProps({ modelValue: { type: Array, default: () => [] }, readonly: Boolean })
function onChange(file) {
  props.modelValue.push({ name: file.name, size: file.size || 0, type: file.raw?.type || '', uploadedAt: new Date().toISOString() })
}
</script>

<style scoped>
.file { display: flex; align-items: center; gap: var(--sp-2); font-size: 13px; line-height: 28px; }
</style>

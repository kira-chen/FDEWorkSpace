<script setup>
import { ref } from 'vue'
import { Download, FileText, Paperclip, X } from 'lucide-vue-next'
import { ElMessage } from 'element-plus'
import { dateTime, now } from '../api/common.js'
import { fileLimit, fileCount, validateFiles } from '../api/discovery.js'
import { download } from '../utils/download.js'

const files = defineModel({ type: Array, default: () => [] })
defineProps({ disabled: Boolean })
const emit = defineEmits(['reading'])
const picker = ref(null)
const reading = ref(false)

function read(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () =>
      resolve({
        name: file.name.trim(),
        size: file.size,
        type: file.type,
        uploadedAt: now(),
        dataUrl: reader.result,
      })
    reader.onerror = reader.onabort = () => reject(new Error('未能读取「' + file.name + '」，请重新选择'))
    reader.readAsDataURL(file.slice(0, file.size, 'application/octet-stream'))
  })
}
async function choose(event) {
  const next = [...event.target.files]
  event.target.value = ''
  if (!next.length || reading.value) return
  if (files.value.length + next.length > fileCount)
    return ElMessage.warning('每类最多上传 10 个附件，请重新选择')
  const seen = new Set(files.value.map((f) => f.name.trim().toLowerCase()))
  for (const f of next) {
    const name = f.name.trim().toLowerCase()
    if (seen.has(name)) return ElMessage.warning('已选同名附件「' + f.name + '」，请先移除或更名')
    if (!f.size || f.size > fileLimit)
      return ElMessage.warning('「' + f.name + '」为空或超过 300 KB，请重新选择')
    seen.add(name)
  }
  reading.value = true
  emit('reading', true)
  try {
    const additions = await Promise.all(next.map(read))
    files.value = files.value.concat(validateFiles(additions))
  } catch (e) {
    ElMessage.error(e.message || '附件读取失败，请重试')
  } finally {
    reading.value = false
    emit('reading', false)
  }
}

function save(file) {
  try {
    const [checked] = validateFiles([file])
    const bytes = Uint8Array.from(atob(checked.dataUrl.split(',')[1]), (c) => c.charCodeAt(0))
    download(checked.name, bytes, 'application/octet-stream')
  } catch {
    ElMessage.error('文件内容不可用，请重新上传')
  }
}
</script>

<template>
  <div class="delivery-files">
    <div v-if="!disabled" class="file-picker">
      <input ref="picker" type="file" hidden multiple @change="choose" />
      <el-button
        :icon="Paperclip"
        :loading="reading"
        :disabled="files.length >= fileCount"
        @click="picker.click()"
      >
        {{ reading ? '读取中' : '选择文件' }}
      </el-button>
      <small class="muted">单个不超过 300 KB，已选 {{ files.length }} / {{ fileCount }} 个</small>
    </div>
    <span v-else-if="!files.length">—</span>
    <div v-for="(file, index) in files" :key="index" class="file-row">
      <FileText :size="16" />
      <span class="file-name">{{ file.name }}</span>
      <small class="muted"
        >{{ Math.ceil(file.size / 1024) }} KB · {{ dateTime(file.uploadedAt).slice(0, 10) }}</small
      >
      <el-button v-if="file.dataUrl" type="primary" link :icon="Download" @click="save(file)">下载</el-button>
      <small v-else class="muted">未留存原件</small>
      <el-button
        v-if="!disabled"
        link
        type="danger"
        :icon="X"
        :disabled="reading"
        @click="files = files.filter((_, i) => i !== index)"
        >移除</el-button
      >
    </div>
  </div>
</template>

<style scoped>
.delivery-files {
  width: 100%;
  min-width: 0;
}
.file-picker,
.file-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  line-height: 1.6;
}
.file-row {
  padding: 5px 0;
}
.file-row .el-button {
  margin-left: 0;
}
.file-name {
  overflow-wrap: anywhere;
  min-width: 0;
}
.delivery-files small {
  font-size: 12px;
}
</style>

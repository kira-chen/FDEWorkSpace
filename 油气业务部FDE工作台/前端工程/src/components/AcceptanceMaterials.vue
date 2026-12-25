<script setup>
import { computed } from 'vue'
import { Download, FileDown } from 'lucide-vue-next'
import { dateTime } from '../api/common.js'
import { eventName, materialSections } from '../utils/report.js'
import Stage from './Stage.vue'

const props = defineProps({ batch: { type: Object, required: true } })
defineEmits(['close', 'download'])
const snapshot = computed(() => props.batch.snapshot)
const sections = computed(() => materialSections(snapshot.value, props.batch.events.at(-1)))
</script>

<template>
  <el-drawer
    :model-value="true"
    :title="'第 ' + batch.number + ' 次提交 · 验收材料'"
    size="min(790px, 96vw)"
    @closed="$emit('close')"
  >
    <div class="materials">
      <div class="summary">
        <div class="actions">
          <h2>{{ snapshot.name }}</h2>
          <Stage :value="batch.status" />
        </div>
        <p>
          {{ snapshot.customer }} · 交付包 R{{ snapshot.revision }} · 负责人 {{ snapshot.owner || '未记录' }}
        </p>
        <div v-for="(event, index) in batch.events" :key="index" class="event">
          <strong>{{ eventName(event) }}</strong>　{{ event.actor }} · {{ dateTime(event.at) }}
          <p>{{ event.note }}</p>
        </div>
      </div>
      <details v-for="(section, index) in sections" :key="section.title" :open="index < 2">
        <summary>{{ section.title }}</summary>
        <dl v-if="section.entries.length">
          <div v-for="([label, value], i) in section.entries" :key="i">
            <dt>{{ label }}</dt>
            <dd>{{ value }}</dd>
          </div>
        </dl>
        <p class="muted" v-else>本次提交未列入{{ section.title }}</p>
      </details>
      <p class="muted">
        验收材料仅保留提交时的附件清单，不含原件。验收单记录处理意见，正式签章以双方确认的文件为准。
      </p>
    </div>
    <template #footer>
      <el-button @click="$emit('download', batch, false)"><Download :size="15" />下载交付包</el-button>
      <el-button type="primary" @click="$emit('download', batch, true)"
        ><FileDown :size="15" />下载验收单</el-button
      >
    </template>
  </el-drawer>
</template>

<style scoped>
.materials {
  overflow-wrap: anywhere;
  color: #455870;
  font-size: 13px;
  line-height: 1.7;
}
.summary {
  padding: 16px 18px;
  border: 1px solid #dbe6f6;
  border-radius: 10px;
  background: #f5f9ff;
  margin-bottom: 10px;
}
.summary h2,
strong {
  color: var(--text);
}
.summary p {
  margin-top: 5px;
  white-space: pre-wrap;
}
.event {
  border-top: 1px solid #dce6f6;
  margin-top: 10px;
  padding-top: 10px;
}
details {
  border-bottom: 1px solid var(--line);
}
summary {
  cursor: pointer;
  color: var(--text);
  font-weight: 600;
  font-size: 15px;
  padding: 14px 0;
}
summary:hover {
  color: var(--primary);
}
dl {
  margin: 0 0 14px;
}
dl > div {
  display: grid;
  grid-template-columns: minmax(90px, 24%) minmax(0, 1fr);
  padding: 9px 12px;
  gap: 14px;
}
dl > div:nth-child(odd) {
  background: #f7f9fc;
}
dt {
  font-weight: 550;
}
dd {
  margin: 0;
  white-space: pre-wrap;
}
.muted {
  margin: 12px 0;
}
@media (max-width: 580px) {
  dl > div {
    grid-template-columns: minmax(0, 1fr);
    gap: 3px;
  }
}
</style>

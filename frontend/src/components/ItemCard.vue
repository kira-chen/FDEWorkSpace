<!-- 通用卡片展示：标题 + 若干“标签：内容”纵向行；可用于任何需要卡片式展示一组字段的场景
  title: 卡片标题；rows: [{ label, value }] -->
<template>
  <div class="item-card">
    <div class="item-card-title">{{ title }}</div>
    <div v-for="(r, i) in rows" :key="i" class="item-card-row">
      <span class="item-card-label">{{ r.label }}：</span><SmartText :value="orDash(r.value)" />
    </div>
  </div>
</template>

<script setup>
import { orDash } from '@/utils/format'
import SmartText from './SmartText.vue'

defineProps({
  title: { type: String, default: '' },
  rows: { type: Array, default: () => [] }
})
</script>

<style scoped>
.item-card { border: 1px solid var(--c-border); border-radius: var(--radius); padding: var(--sp-3); margin-bottom: var(--sp-2); background: var(--bg-sunken); }
.item-card:last-child { margin-bottom: 0; }
.item-card-title { font-weight: 600; font-size: 14px; margin-bottom: var(--sp-2); }
.item-card-row { font-size: 14px; margin-bottom: var(--sp-1); }
.item-card-row:last-child { margin-bottom: 0; }
.item-card-label { color: var(--c-text-2); }
</style>

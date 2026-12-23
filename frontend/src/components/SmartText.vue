<template>
  <span class="smart-text">
    <template v-for="(part, index) in parts" :key="`${index}-${part}`">
      <span>{{ part }}</span><wbr v-if="index < parts.length - 1" />
    </template>
  </span>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({ value: { type: [String, Number], default: '' } })
const parts = computed(() => {
  const text = String(props.value ?? '')
  if (!text) return []
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    return [...new Intl.Segmenter('zh-CN', { granularity: 'word' }).segment(text)].map((item) => item.segment)
  }
  return text.split(/(?<=[，。；：、！？,.!?;:、\s])/u).filter(Boolean)
})
</script>

<style scoped>
.smart-text { overflow-wrap: anywhere; word-break: normal; }
</style>

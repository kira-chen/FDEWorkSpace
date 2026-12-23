<!-- 绑定值展示：绑定项取被绑行当前名称；被绑行已删除显示灰字「名称（已移除）」；手填原样 -->
<template>
  <span v-if="!items.length" class="muted">—</span>
  <span v-else>
    <template v-for="(it, i) in items" :key="i">
      <span v-if="i" class="muted">、</span>
      <span :class="{ removed: it.removed }">{{ it.label }}</span>
    </template>
  </span>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({ value: { type: [Object, Array], default: null }, options: { type: Array, default: () => [] } })
const items = computed(() =>
  [].concat(props.value || []).map((v) => {
    if (!v.rid) return { label: v.text }
    const hit = props.options.find((o) => o.rid === v.rid)
    return hit ? { label: hit.label } : { label: `${v.name}（已移除）`, removed: true }
  })
)
</script>

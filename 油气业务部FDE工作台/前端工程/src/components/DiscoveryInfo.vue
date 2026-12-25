<script setup>
defineProps({ entries: { type: Array, required: true } })
</script>

<template>
  <dl class="detail-grid">
    <div v-for="[label, value, full] in entries" :key="label" :class="{ full }">
      <dt>{{ label }}</dt>
      <dd>
        <slot :name="label">{{ value || '—' }}</slot>
      </dd>
    </div>
  </dl>
</template>

<style scoped>
.detail-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px 30px;
  margin: 0;
}
.detail-grid .full {
  grid-column: 1 / -1;
}
dt {
  color: var(--muted);
  font-size: 13px;
  margin: 0 0 6px;
}
dd {
  line-height: 1.65;
  margin: 0;
  color: var(--text);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
@media (max-width: 640px) {
  .detail-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

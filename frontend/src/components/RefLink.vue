<!-- 外键显示：null →「—」；已删除 →「名称（已删除）」纯文本；否则可跳转 -->
<template>
  <span v-if="!value" class="muted">—</span>
  <span v-else-if="value.deleted" class="muted">{{ value.name }}（已删除）</span>
  <router-link v-else class="link" :to="`${base}/${value.id}`">{{ value.name }}</router-link>
</template>

<script setup>
defineProps({ value: { type: Object, default: null }, base: { type: String, required: true } })
</script>

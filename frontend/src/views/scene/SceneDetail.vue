<template>
  <div v-if="s">
    <div class="page-card">
      <div class="page-head"><h2 class="page-title"><BackLink fallback="/scenes" />{{ s.positionName }} - {{ isDesign ? '场景设计' : '基本信息' }}<el-tag v-if="s.deleted" type="info" class="ml">已删除</el-tag></h2></div>
      <SceneDelivery :scene="s" :section="isDesign ? 'design' : 'basic'" :readonly="s.deleted" :initial-tab="isDesign ? 'flow' : 'basic'" @updated="load" />
    </div>
  </div><el-empty v-else-if="!loading" description="岗位卡片不存在" />
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import SceneDelivery from './SceneDelivery.vue'
import BackLink from '@/components/BackLink.vue'
import { fetchScene } from '@/api/scene'
const route = useRoute(); const s = ref(null); const loading = ref(true)
const isDesign = computed(() => route.query.tab === 'design')
async function load() { s.value = await fetchScene(route.params.id); loading.value = false }
onMounted(load)
</script>
<style scoped>.ml { margin-left: var(--sp-2); }</style>

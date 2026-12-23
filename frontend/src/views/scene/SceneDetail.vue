<template>
  <div v-if="s">
    <div class="page-card">
      <div class="page-head"><h2 class="page-title"><BackLink fallback="/scenes" />{{ s.positionName }}<el-tag v-if="s.deleted" type="info" class="ml">已删除</el-tag><router-link v-if="planId" class="link plan-link" :to="`/plans/${planId}`">项目管理</router-link></h2><div v-if="!s.deleted && editing" class="actions"><el-button @click="cancelEdit">取消</el-button><el-button type="primary" @click="saveEdit">保存</el-button></div></div>
      <SceneDelivery ref="delivery" :scene="s" :section="route.query.tab === 'development' ? 'development' : 'basic'" :readonly="s.deleted || !editing" :global-edit="editing" :initial-tab="route.query.tab === 'development' ? 'flow' : 'basic'" @updated="load" />
    </div>
  </div><el-empty v-else-if="!loading" description="场景卡片不存在" />
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import SceneDelivery from './SceneDelivery.vue'
import BackLink from '@/components/BackLink.vue'
import { fetchScene } from '@/api/scene'
import { fetchPlan } from '@/api/plan'
const route = useRoute(); const router = useRouter(); const s = ref(null); const loading = ref(true); const planId = ref(''); const editing = ref(route.query.mode === 'edit'); const delivery = ref(null)
async function load() { s.value = await fetchScene(route.params.id); if (s.value && !planId.value) planId.value = (await fetchPlan(s.value.id)).id; loading.value = false }
function cancelEdit() { editing.value = false; router.replace({ path: route.path }) }
async function saveEdit() { await delivery.value?.saveAll(); ElMessage.success('场景卡片已保存'); cancelEdit() }
onMounted(load)
</script>
<style scoped>.ml { margin-left: var(--sp-2); }.plan-link { margin-left: var(--sp-3); font-size: 14px; font-weight: normal; }.actions { display: flex; gap: var(--sp-2); }</style>

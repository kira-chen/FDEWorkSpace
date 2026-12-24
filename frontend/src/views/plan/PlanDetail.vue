<!-- 项目计划详情（/plans/:id）：顶部所属岗位卡片 + 客户，下方人员配置 + 任务清单 -->
<template>
  <div v-if="p">
    <div class="page-card">
      <div class="page-head">
        <h2 class="page-title"><BackLink fallback="/scenes" />{{ p.sceneRef?.name || '项目管理' }} - 项目管理<el-tag v-if="readonly" type="info" class="ml">岗位卡片已删除，只读</el-tag></h2>
      </div>
      <PlanTables :scene-id="p.sceneId" :readonly="readonly" />
    </div>
  </div>
  <el-empty v-else-if="!loading" description="项目计划不存在" />
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import PlanTables from './PlanTables.vue'
import BackLink from '@/components/BackLink.vue'
import { fetchPlanById } from '@/api/plan'

const route = useRoute()
const p = ref(null)
const loading = ref(true)
const readonly = computed(() => !p.value.sceneRef || p.value.sceneRef.deleted)

onMounted(async () => {
  p.value = await fetchPlanById(route.params.id)
  loading.value = false
})
</script>

<style scoped>
.ml { margin-left: var(--sp-2); }
</style>

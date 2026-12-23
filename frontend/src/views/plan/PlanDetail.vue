<!-- 项目计划详情（/plans/:id）：顶部所属场景卡片 + 客户，下方人员配置 + 任务清单 -->
<template>
  <div v-if="p">
    <div class="page-card">
      <div class="page-head">
        <h2 class="page-title"><BackLink fallback="/plans" />项目管理<el-tag v-if="readonly" type="info" class="ml">场景卡片已删除，只读</el-tag></h2>
        <div v-if="!readonly && editing" class="actions"><el-button @click="cancelEdit">取消</el-button><el-button type="primary" @click="saveEdit">保存</el-button></div>
      </div>
      <el-descriptions :column="2" border>
        <el-descriptions-item label="应用岗位"><RefLink :value="p.sceneRef" base="/scenes" /></el-descriptions-item>
        <el-descriptions-item label="所属客户"><RefLink :value="p.customerRef" base="/customers" /></el-descriptions-item>
      </el-descriptions>
    </div>
    <div class="page-card">
        <PlanTables ref="planTables" :scene-id="p.sceneId" :readonly="readonly || !editing" :global-edit="editing" />
    </div>
  </div>
  <el-empty v-else-if="!loading" description="项目计划不存在" />
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import PlanTables from './PlanTables.vue'
import RefLink from '@/components/RefLink.vue'
import BackLink from '@/components/BackLink.vue'
import { fetchPlanById } from '@/api/plan'

const route = useRoute()
const p = ref(null)
const loading = ref(true)
const readonly = computed(() => !p.value.sceneRef || p.value.sceneRef.deleted)
const editing = ref(route.query.mode === 'edit')
const router = useRouter()
const planTables = ref(null)

onMounted(async () => {
  p.value = await fetchPlanById(route.params.id)
  loading.value = false
})
function startEdit() { editing.value = true; router.replace({ path: route.path, query: { mode: 'edit' } }) }
function cancelEdit() { editing.value = false; router.replace({ path: route.path }) }
async function saveEdit() { await planTables.value?.saveAll(); ElMessage.success('项目计划已保存'); cancelEdit() }
</script>

<style scoped>
.ml { margin-left: var(--sp-2); }
</style>

<template>
  <div class="page-card list-page">
    <div class="page-head"><h2 class="page-title">场景卡片</h2></div>
    <ListToolbar>
      <el-input v-model="q.keyword" placeholder="搜索应用岗位" clearable class="lt-search" :prefix-icon="Search" @input="search" />
      <el-select v-model="q.customerId" placeholder="全部客户" clearable filterable class="lt-filter" @change="onCustomer"><el-option v-for="o in customers" :key="o.value" v-bind="o" /></el-select>
    </ListToolbar>
    <div v-loading="loading" class="scene-grid">
      <article v-for="row in pageRows" :key="row.id" class="scene-card">
        <div class="scene-card-head"><div><h3>{{ row.positionName }}</h3><p>{{ row.customerRef?.name || '—' }}</p></div><span class="scene-meta">{{ row.skillCount }} 个 Skill</span></div>
        <div class="scene-links">
          <button class="scene-link" @click="router.push({ path: `/scenes/${row.id}`, query: { tab: 'basic' } })">基本信息</button>
          <button class="scene-link" @click="router.push({ path: `/scenes/${row.id}`, query: { tab: 'development' } })">场景开发</button>
          <button class="scene-link" @click="openProject(row)">项目管理</button>
          <button class="scene-link" @click="openEffect(row)">效果评测</button>
          <button class="scene-link disabled" disabled>业务价值</button>
        </div>
        <div class="scene-card-foot"><span>更新于 {{ fmtTime(row.updatedAt) }}</span><span class="scene-actions"><button @click="router.push(`/scenes/${row.id}`)">查看</button><button @click="router.push({ path: `/scenes/${row.id}`, query: { mode: 'edit' } })">编辑</button><button class="danger" @click="remove(row)">删除</button></span></div>
      </article>
      <el-empty v-if="!loading && !pageRows.length" description="暂无场景卡片，请从候选岗位转化创建" />
    </div>
    <ListPagination v-model:page="page" :total="rows.length" :page-size="pageSize" />
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Search } from '@element-plus/icons-vue'
import ListToolbar from '@/components/ListToolbar.vue'
import ListPagination from '@/components/ListPagination.vue'
import { usePager } from '@/utils/usePager'
import { fetchScenes, deleteScene } from '@/api/scene'
import { fetchCustomerOptions } from '@/api/customer'
import { fetchPlan } from '@/api/plan'
import { fetchEvaluationByScene } from '@/api/evaluation'
import { fmtTime, confirmDelete } from '@/utils/format'
const route = useRoute(); const router = useRouter(); const q = reactive({ keyword: '', customerId: route.query.customerId || '' }); const customers = ref([]); const rows = ref([]); const loading = ref(false); const { page, pageSize, pageRows } = usePager(rows)
async function load() { loading.value = true; rows.value = await fetchScenes({ ...q }); loading.value = false }
function search() { page.value = 1; load() }; function onCustomer() { router.replace({ query: q.customerId ? { customerId: q.customerId } : {} }); search() }
async function openProject(row) { const plan = await fetchPlan(row.id); router.push(`/plans/${plan.id}`) }
async function openEffect(row) { const workspace = await fetchEvaluationByScene(row.id); router.push(`/effects/${workspace.id}`) }
async function remove(row) { if (!(await confirmDelete(row.positionName))) return; await deleteScene(row.id); ElMessage.success('已删除'); load() }
onMounted(async () => { customers.value = await fetchCustomerOptions(); load() })
</script>

<style scoped>
.scene-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; min-height: 220px; }.scene-card { padding: 20px; border: 1px solid var(--border-base); border-radius: var(--radius-lg); background: var(--bg-surface); }.scene-card-head { display: flex; justify-content: space-between; gap: 16px; }.scene-card h3 { margin: 0; color: var(--c-text-strong); font-size: 18px; }.scene-card p { margin: 8px 0 0; color: var(--c-text-muted); }.scene-meta { color: var(--c-text-muted); font-size: 13px; white-space: nowrap; }.scene-links { display: flex; flex-wrap: wrap; gap: 8px; margin: 24px 0 18px; }.scene-link, .scene-actions button { border: 0; background: none; padding: 0; color: var(--c-accent); cursor: pointer; font: inherit; }.scene-link { padding: 8px 14px; border: 1px solid var(--border-base); border-radius: var(--radius-md); }.scene-link:hover, .scene-actions button:hover { color: var(--c-accent-hover); }.scene-link.disabled { color: var(--c-text-muted); cursor: not-allowed; background: var(--bg-sunken); }.scene-card-foot { display: flex; justify-content: space-between; align-items: center; gap: 12px; color: var(--c-text-muted); font-size: 12px; border-top: 1px solid var(--border-soft); padding-top: 14px; }.scene-actions { display: flex; gap: 12px; }.scene-actions .danger { color: var(--el-color-danger); }
@media (max-width: 900px) { .scene-grid { grid-template-columns: 1fr; } }
</style>

<!-- 项目计划列表：每张有效场景卡片一行（PRD 04 §3） -->
<template>
  <div class="page-card list-page">
    <div class="page-head"><h2 class="page-title">项目管理</h2></div>
    <ListToolbar>
      <el-input v-model="q.keyword" placeholder="搜索应用岗位" clearable class="lt-search" :prefix-icon="Search" @input="search" />
      <el-select v-model="q.customerId" placeholder="全部客户" clearable filterable class="lt-filter" @change="search">
        <el-option v-for="o in customers" :key="o.value" v-bind="o" />
      </el-select>
    </ListToolbar>
    <el-table v-loading="loading" :data="pageRows" border>
      <el-table-column label="应用岗位" min-width="220" show-overflow-tooltip><template #default="{ row }">{{ row.sceneRef?.name || '—' }}</template></el-table-column>
      <el-table-column label="所属客户" min-width="180" show-overflow-tooltip><template #default="{ row }">{{ row.customerRef?.name || '—' }}</template></el-table-column>
      <el-table-column prop="memberCount" label="人员数" width="80" align="center" class-name="col-nowrap" />
      <el-table-column prop="taskCount" label="任务数" width="80" align="center" class-name="col-nowrap" />
      <el-table-column prop="doingCount" label="进行中" width="80" align="center" class-name="col-nowrap" />
      <el-table-column prop="doneCount" label="已完成" width="80" align="center" class-name="col-nowrap" />
      <el-table-column label="最晚结束日期" width="120" class-name="col-nowrap"><template #default="{ row }">{{ orDash(row.latestEnd) }}</template></el-table-column>
      <el-table-column label="更新时间" width="150" class-name="col-nowrap"><template #default="{ row }">{{ fmtTime(row.updatedAt) }}</template></el-table-column>
      <el-table-column label="操作" width="150" fixed="right">
        <template #default="{ row }"><el-button link type="primary" @click="$router.push(`/plans/${row.id}`)">查看</el-button><el-button link type="primary" @click="$router.push({ path: `/plans/${row.id}`, query: { mode: 'edit' } })">编辑</el-button></template>
      </el-table-column>
      <template #empty><el-empty description="暂无项目计划（新建场景卡片时自动创建）" /></template>
    </el-table>
    <ListPagination v-model:page="page" :total="rows.length" :page-size="pageSize" />
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { Search } from '@element-plus/icons-vue'
import ListToolbar from '@/components/ListToolbar.vue'
import ListPagination from '@/components/ListPagination.vue'
import { usePager } from '@/utils/usePager'
import { fetchPlans } from '@/api/plan'
import { fetchCustomerOptions } from '@/api/customer'
import { fmtTime, orDash } from '@/utils/format'

const q = reactive({ keyword: '', customerId: '' })
const customers = ref([])
const rows = ref([])
const loading = ref(false)
const { page, pageSize, pageRows } = usePager(rows)

async function load() {
  loading.value = true
  rows.value = await fetchPlans({ ...q })
  loading.value = false
}
function search() {
  page.value = 1
  load()
}
onMounted(async () => {
  customers.value = await fetchCustomerOptions()
  load()
})
</script>

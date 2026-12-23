<template>
  <div class="page-card list-page">
    <div class="page-head"><h2 class="page-title">岗位候选池</h2></div>
    <ListToolbar>
      <el-input v-model="q.keyword" placeholder="搜索应用岗位" clearable class="lt-search" :prefix-icon="Search" @input="search" />
      <el-select v-model="q.customerId" placeholder="全部客户" clearable filterable class="lt-filter" @change="onCustomer">
        <el-option v-for="o in customers" :key="o.value" v-bind="o" />
      </el-select>
      <el-select v-model="q.status" placeholder="全部状态" clearable class="lt-filter" @change="search">
        <el-option v-for="s in CANDIDATE_STATUS" :key="s.value" :label="s.value" :value="s.value" />
      </el-select>
      <template #right><el-button type="primary" class="lt-create" :icon="Plus" @click="openForm('')">新建候选岗位</el-button></template>
    </ListToolbar>
    <el-table v-loading="loading" :data="pageRows" border>
      <el-table-column label="应用岗位" min-width="140" show-overflow-tooltip>
        <template #default="{ row }">{{ row.positionName }}</template>
      </el-table-column>
      <el-table-column label="所属客户" min-width="180" show-overflow-tooltip><template #default="{ row }">{{ row.customerRef?.name || '—' }}</template></el-table-column>
      <el-table-column label="工作事项与痛点" width="130" align="center" class-name="col-nowrap"><template #default="{ row }">{{ row.workItems.length }} 项</template></el-table-column>
      <el-table-column prop="proposedAt" label="提出时间" width="110" class-name="col-nowrap" />
      <el-table-column label="提出人" width="100" show-overflow-tooltip><template #default="{ row }">{{ row.proposer.name }}</template></el-table-column>
      <el-table-column label="状态" width="96" class-name="col-nowrap"><template #default="{ row }"><StatusTag :list="CANDIDATE_STATUS" :value="row.status" /></template></el-table-column>
      <el-table-column label="更新时间" width="150" class-name="col-nowrap"><template #default="{ row }">{{ fmtTime(row.updatedAt) }}</template></el-table-column>
      <el-table-column label="操作" width="170" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="$router.push(`/candidates/${row.id}`)">查看</el-button>
          <el-button link type="primary" @click="openForm(row.id)">编辑</el-button>
          <el-button link type="danger" @click="remove(row)">删除</el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="暂无候选岗位"><el-button type="primary" @click="openForm('')">新建候选岗位</el-button></el-empty>
      </template>
    </el-table>
    <ListPagination v-model:page="page" :total="rows.length" :page-size="pageSize" />
    <CandidateForm v-model="formVisible" :id="editId" :customer-id="q.customerId" @saved="load" />
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Plus, Search } from '@element-plus/icons-vue'
import CandidateForm from './CandidateForm.vue'
import ListToolbar from '@/components/ListToolbar.vue'
import ListPagination from '@/components/ListPagination.vue'
import { usePager } from '@/utils/usePager'
import StatusTag from '@/components/StatusTag.vue'
import { fetchCandidates, deleteCandidate } from '@/api/candidate'
import { fetchCustomerOptions } from '@/api/customer'
import { CANDIDATE_STATUS } from '@/utils/enums'
import { fmtTime, confirmDelete } from '@/utils/format'

const route = useRoute()
const router = useRouter()
const q = reactive({ keyword: '', customerId: route.query.customerId || '', status: '' })
const customers = ref([])
const rows = ref([])
const loading = ref(false)
const formVisible = ref(false)
const editId = ref('')
const { page, pageSize, pageRows } = usePager(rows)

async function load() {
  loading.value = true
  rows.value = await fetchCandidates({ ...q })
  loading.value = false
}
function search() {
  page.value = 1
  load()
}
function onCustomer() {
  router.replace({ query: q.customerId ? { customerId: q.customerId } : {} })
  search()
}
function openForm(id) {
  editId.value = id
  formVisible.value = true
}
async function remove(row) {
  if (!(await confirmDelete(row.positionName))) return
  await deleteCandidate(row.id)
  ElMessage.success('已删除')
  load()
}
onMounted(async () => {
  customers.value = await fetchCustomerOptions()
  load()
})
</script>

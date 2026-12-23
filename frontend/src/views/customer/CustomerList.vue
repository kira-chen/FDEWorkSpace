<template>
  <div class="page-card list-page">
    <div class="page-head"><h2 class="page-title">客户</h2></div>
    <ListToolbar>
      <el-input v-model="keyword" placeholder="搜索客户全称" clearable class="lt-search" :prefix-icon="Search" @input="search" />
      <template #right><el-button type="primary" class="lt-create" :icon="Plus" @click="openForm('')">新建客户</el-button></template>
    </ListToolbar>
    <el-table v-loading="loading" :data="pageRows" border>
      <el-table-column label="客户全称" min-width="170" show-overflow-tooltip>
        <template #default="{ row }">{{ row.fullName }}</template>
      </el-table-column>
      <el-table-column label="所在省市" width="130" show-overflow-tooltip><template #default="{ row }">{{ row.region.join(' / ') }}</template></el-table-column>
      <el-table-column prop="mainBusiness" label="主营业务" min-width="140" show-overflow-tooltip />
      <el-table-column label="对接人" min-width="160" show-overflow-tooltip><template #default="{ row }">{{ contactText(row.contacts) }}</template></el-table-column>
      <el-table-column prop="iflytekSales" label="讯飞销售" width="96" show-overflow-tooltip />
      <el-table-column prop="candidateCount" label="候选岗位数" width="100" align="center" class-name="col-nowrap" />
      <el-table-column label="更新时间" width="150" class-name="col-nowrap"><template #default="{ row }">{{ fmtTime(row.updatedAt) }}</template></el-table-column>
      <el-table-column label="操作" width="170" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="$router.push(`/customers/${row.id}`)">查看</el-button>
          <el-button link type="primary" @click="openForm(row.id)">编辑</el-button>
          <el-button link type="danger" @click="remove(row)">删除</el-button>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty description="暂无客户"><el-button type="primary" @click="openForm('')">新建客户</el-button></el-empty>
      </template>
    </el-table>
    <ListPagination v-model:page="page" :total="rows.length" :page-size="pageSize" />
    <CustomerForm v-model="formVisible" :id="editId" @saved="load" />
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Plus, Search } from '@element-plus/icons-vue'
import CustomerForm from './CustomerForm.vue'
import ListToolbar from '@/components/ListToolbar.vue'
import ListPagination from '@/components/ListPagination.vue'
import { usePager } from '@/utils/usePager'
import { fetchCustomers, deleteCustomer } from '@/api/customer'
import { fmtTime, confirmDelete } from '@/utils/format'

const keyword = ref('')
const rows = ref([])
const loading = ref(false)
const formVisible = ref(false)
const editId = ref('')
const { page, pageSize, pageRows } = usePager(rows)

async function load() {
  loading.value = true
  rows.value = await fetchCustomers({ keyword: keyword.value })
  loading.value = false
}
function search() {
  page.value = 1
  load()
}
function openForm(id) {
  editId.value = id
  formVisible.value = true
}
async function remove(row) {
  if (!(await confirmDelete(row.fullName))) return
  await deleteCustomer(row.id)
  ElMessage.success('已删除')
  load()
}
function contactText(list = []) {
  if (!list.length) return '—'
  const f = list[0]
  return `${f.name}${f.dept ? `（${f.dept}）` : ''}${list.length > 1 ? ` 等 ${list.length} 人` : ''}`
}
onMounted(load)
</script>

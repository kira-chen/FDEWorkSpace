<template>
  <div v-if="c">
    <div class="page-card">
      <div class="page-head">
        <h2 class="page-title"><BackLink fallback="/customers" />{{ c.fullName }}<el-tag v-if="c.deleted" type="info" class="ml">已删除</el-tag></h2>
        <div v-if="!c.deleted" class="actions">
          <template v-if="editing"><el-button @click="cancelEdit">取消</el-button><el-button type="primary" @click="saveEdit">保存</el-button></template>
          <template v-else><el-button @click="startEdit">编辑</el-button><el-button type="danger" @click="remove">删除</el-button></template>
        </div>
      </div>
      <el-descriptions :column="2" border>
        <el-descriptions-item label="客户全称">{{ c.fullName }}</el-descriptions-item>
        <el-descriptions-item label="所在省市">{{ c.region.join(' / ') }}</el-descriptions-item>
        <el-descriptions-item label="主营业务" :span="2"><span class="pre">{{ orDash(c.mainBusiness) }}</span></el-descriptions-item>
        <el-descriptions-item label="经营情况年份">{{ orDash(c.bizYear) }}</el-descriptions-item>
        <el-descriptions-item label="讯飞销售 / 咨询">{{ c.iflytekSales }} / {{ c.iflytekConsultant }}</el-descriptions-item>
        <el-descriptions-item label="最近一年经营情况" :span="2"><span class="pre">{{ orDash(c.bizStatus) }}</span></el-descriptions-item>
        <el-descriptions-item label="和讯飞的历史合作情况" :span="2"><span class="pre">{{ orDash(c.iflytekHistory) }}</span></el-descriptions-item>
        <el-descriptions-item label="内部部门划分" :span="2"><span class="pre">{{ orDash(c.departments) }}</span></el-descriptions-item>
        <el-descriptions-item label="对接人" :span="2">
          <span v-for="(p, i) in c.contacts" :key="i" class="contact">{{ p.name }}<span v-if="p.dept" class="muted">（{{ p.dept }}）</span></span>
        </el-descriptions-item>
        <el-descriptions-item label="其他备注" :span="2"><span class="pre">{{ orDash(c.remark) }}</span></el-descriptions-item>
        <el-descriptions-item label="更新时间" :span="2">{{ fmtTime(c.updatedAt) }}</el-descriptions-item>
      </el-descriptions>
    </div>
    <div class="page-card">
      <div class="page-head">
        <h3 class="page-title">候选岗位（{{ candidates.length }}）</h3>
        <el-button v-if="!c.deleted" type="primary" :icon="Plus" @click="candVisible = true">新增候选岗位</el-button>
      </div>
      <el-table :data="candidates" border>
        <el-table-column prop="positionName" label="应用岗位" min-width="160" />
        <el-table-column prop="proposedAt" label="提出时间" width="140" />
        <el-table-column label="状态" width="120"><template #default="{ row }"><StatusTag :list="CANDIDATE_STATUS" :value="row.status" /></template></el-table-column>
        <el-table-column label="操作" width="90" fixed="right"><template #default="{ row }"><el-button link type="primary" @click="router.push(`/candidates/${row.id}`)">查看</el-button></template></el-table-column>
        <template #empty><span class="muted">暂无候选岗位</span></template>
      </el-table>
    </div>
    <CustomerForm ref="customerForm" v-model="formVisible" :id="c.id" @saved="onSaved" />
    <CandidateForm v-model="candVisible" :customer-id="c.id" @saved="load" />
  </div>
  <el-empty v-else-if="!loading" description="客户不存在" />
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import CustomerForm from './CustomerForm.vue'
import CandidateForm from '@/views/candidate/CandidateForm.vue'
import BackLink from '@/components/BackLink.vue'
import StatusTag from '@/components/StatusTag.vue'
import { fetchCustomer, fetchCustomerCandidates, deleteCustomer } from '@/api/customer'
import { CANDIDATE_STATUS } from '@/utils/enums'
import { fmtTime, orDash, confirmDelete } from '@/utils/format'

const route = useRoute()
const router = useRouter()
const c = ref(null)
const candidates = ref([])
const loading = ref(true)
const formVisible = ref(false)
const customerForm = ref(null)
const editing = ref(route.query.mode === 'edit')
const candVisible = ref(false)

async function load() {
  c.value = await fetchCustomer(route.params.id)
  candidates.value = c.value ? await fetchCustomerCandidates(c.value.id) : []
  loading.value = false
}
async function remove() {
  if (!(await confirmDelete(c.value.fullName))) return
  await deleteCustomer(c.value.id)
  ElMessage.success('已删除')
  router.push('/customers')
}
onMounted(load)
if (editing.value) formVisible.value = true
function startEdit() { editing.value = true; formVisible.value = true }
function cancelEdit() { editing.value = false; formVisible.value = false; router.replace({ path: route.path }) }
function saveEdit() { customerForm.value?.submit() }
function onSaved() { editing.value = false; formVisible.value = false; router.replace({ path: route.path }); load() }
</script>

<style scoped>
.ml { margin-left: var(--sp-2); }
.contact { margin-right: var(--sp-4); }
</style>

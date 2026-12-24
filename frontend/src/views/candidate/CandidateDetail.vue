<template>
  <div v-if="c" class="page-card">
    <div class="page-head">
      <h2 class="page-title"><BackLink fallback="/candidates" />{{ c.positionName }}<el-tag v-if="c.deleted" type="info" class="ml">已删除</el-tag></h2>
      <div v-if="!c.deleted" class="actions">
        <template v-if="editing"><el-button @click="cancelEdit">取消</el-button><el-button type="primary" @click="saveEdit">保存</el-button></template>
        <template v-else><el-button v-if="c.status === '候选中'" type="primary" :disabled="!c.canConvert" @click="convert">转为岗位卡片</el-button><el-button v-if="c.status === '候选中'" type="danger" @click="abandon">放弃候选</el-button><el-button @click="startEdit">编辑</el-button><el-button type="danger" @click="remove">删除</el-button></template>
      </div>
    </div>
    <el-descriptions :column="2" border>
      <el-descriptions-item label="所属客户"><RefLink :value="c.customerRef" base="/customers" /></el-descriptions-item>
      <el-descriptions-item label="状态"><StatusTag :list="CANDIDATE_STATUS" :value="c.status" /></el-descriptions-item>
      <el-descriptions-item label="应用岗位">{{ c.positionName }}</el-descriptions-item>
      <el-descriptions-item label="关联岗位卡片"><RefLink :value="c.sceneRef" base="/scenes" /></el-descriptions-item>
      <el-descriptions-item label="提出时间">{{ c.proposedAt }}</el-descriptions-item>
      <el-descriptions-item label="提出人">
        {{ [c.proposer.name, c.proposer.dept, c.proposer.position].filter(Boolean).join(' / ') }}
        <UnconfirmedTag :value="c.proposer.dept" /><UnconfirmedTag :value="c.proposer.position" />
      </el-descriptions-item>
      <el-descriptions-item label="工作事项与痛点" :span="2">
        <div v-if="!c.workItems.length" class="muted">暂无数据</div>
        <ItemCard
          v-for="(row, i) in c.workItems" :key="i"
          :title="`工作事项 ${i + 1}：${row.item}`"
          :rows="[{ label: '痛点', value: row.pain }, { label: '对应方案', value: row.plan }]"
        />
      </el-descriptions-item>
      <el-descriptions-item label="需要的解决方案" :span="2">
        <UnconfirmedTag :value="c.solutionNeed" /><SmartText :value="orDash(c.solutionNeed)" />
      </el-descriptions-item>
      <el-descriptions-item label="流程图" :span="2"><AttachmentUpload :model-value="c.flowCharts" readonly /></el-descriptions-item>
      <el-descriptions-item label="现状基线" :span="2"><SmartText :value="orDash(c.baseline)" /></el-descriptions-item>
      <el-descriptions-item label="预期价值" :span="2">
        <UnconfirmedTag :value="c.expectedValue" /><SmartText :value="orDash(c.expectedValue)" />
      </el-descriptions-item>
      <el-descriptions-item label="交流记录" :span="2"><AttachmentUpload :model-value="c.commFiles" readonly /></el-descriptions-item>
      <el-descriptions-item label="其他信息" :span="2"><SmartText :value="orDash(c.otherInfo)" /></el-descriptions-item>
      <el-descriptions-item v-if="c.status === '已放弃'" label="放弃原因" :span="2"><SmartText :value="orDash(c.abandonReason)" /></el-descriptions-item>
      <el-descriptions-item label="更新时间" :span="2">{{ fmtTime(c.updatedAt) }}</el-descriptions-item>
    </el-descriptions>
    <CandidateForm ref="candidateForm" v-model="formVisible" :id="c.id" @saved="onSaved" />
  </div>
  <el-empty v-else-if="!loading" description="候选岗位不存在" />
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import CandidateForm from './CandidateForm.vue'
import RefLink from '@/components/RefLink.vue'
import StatusTag from '@/components/StatusTag.vue'
import AttachmentUpload from '@/components/AttachmentUpload.vue'
import BackLink from '@/components/BackLink.vue'
import UnconfirmedTag from '@/components/UnconfirmedTag.vue'
import ItemCard from '@/components/ItemCard.vue'
import SmartText from '@/components/SmartText.vue'
import { fetchCandidate, abandonCandidate, deleteCandidate, convertToScene } from '@/api/candidate'
import { CANDIDATE_STATUS } from '@/utils/enums'
import { fmtTime, orDash, confirmDelete } from '@/utils/format'

const route = useRoute()
const router = useRouter()
const c = ref(null)
const loading = ref(true)
const formVisible = ref(false)
const candidateForm = ref(null)
const editing = ref(route.query.mode === 'edit')

async function load() {
  c.value = await fetchCandidate(route.params.id)
  loading.value = false
}
async function convert() {
  const ok = await ElMessageBox.confirm(`将「${c.value.positionName}」转为岗位卡片？`, '转为岗位卡片', { confirmButtonText: '确认转化', cancelButtonText: '取消' })
    .then(() => true).catch(() => false)
  if (!ok) return
  const s = await convertToScene(c.value.id)
  if (!s) {
    ElMessage.warning('当前候选岗位无法转化')
    await load()
    return
  }
  ElMessage.success('已生成岗位卡片')
  router.push(`/scenes/${s.id}`)
}
async function abandon() {
  const result = await ElMessageBox.prompt('请输入放弃原因', '放弃候选岗位', {
    confirmButtonText: '确认放弃',
    cancelButtonText: '取消',
    inputPlaceholder: '说明本次不继续推进的原因',
    inputValidator: (value) => value.trim() ? true : '请填写放弃原因'
  }).catch(() => null)
  if (!result) return
  await abandonCandidate(c.value.id, result.value.trim())
  ElMessage.success('已放弃该候选岗位')
  load()
}
async function remove() {
  if (!(await confirmDelete(c.value.positionName))) return
  await deleteCandidate(c.value.id)
  ElMessage.success('已删除')
  router.push('/candidates')
}
onMounted(load)
if (editing.value) formVisible.value = true
function startEdit() { editing.value = true; formVisible.value = true }
function cancelEdit() { editing.value = false; formVisible.value = false; router.replace({ path: route.path }) }
function saveEdit() { candidateForm.value?.submit() }
function onSaved() { editing.value = false; formVisible.value = false; router.replace({ path: route.path }); load() }
</script>

<style scoped>
.ml { margin-left: var(--sp-2); }
.actions { display: flex; gap: var(--sp-2); }
</style>

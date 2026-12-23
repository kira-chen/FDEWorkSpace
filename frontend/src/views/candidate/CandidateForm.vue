<!-- 候选岗位新建 / 编辑抽屉 -->
<template>
  <el-drawer :model-value="modelValue" :title="id ? '编辑候选岗位' : '新建候选岗位'" size="960px" destroy-on-close
    @update:model-value="$emit('update:modelValue', $event)" @open="init">
    <el-form v-if="ready" ref="formRef" :model="form" :rules="rules" label-width="136px">
      <el-form-item label="所属客户" prop="customerId"><CustomerSelect v-model="form.customerId" /></el-form-item>
      <el-form-item label="应用岗位" prop="positionName"><el-input v-model="form.positionName" placeholder="每条只填一个岗位" /></el-form-item>
      <el-form-item label="工作事项与痛点" prop="workItems">
        <WorkItemsEditor v-model="form.workItems" :min="1" :touched="touched" @editing-change="rowEditing = $event" />
      </el-form-item>
      <el-form-item label="提出时间" prop="proposedAt"><el-date-picker v-model="form.proposedAt" value-format="YYYY-MM-DD" /></el-form-item>
      <el-form-item label="提出人" prop="proposer">
        <div class="row3">
          <el-input v-model="form.proposer.name" placeholder="姓名（必填）" />
          <el-input v-model="form.proposer.dept" placeholder="所属部门" />
          <el-input v-model="form.proposer.position" placeholder="所在岗位" />
        </div>
      </el-form-item>
      <el-form-item label="需要的解决方案">
        <el-input v-model="form.solutionNeed" type="textarea" :autosize="{ minRows: 3 }"
          placeholder="数据来源系统 / 用户输入 / 系统分析什么 / 输出对接哪些下游系统" />
      </el-form-item>
      <el-form-item label="流程图"><AttachmentUpload v-model="form.flowCharts" /></el-form-item>
      <el-form-item label="现状基线"><el-input v-model="form.baseline" type="textarea" :autosize="{ minRows: 3 }" placeholder="当前处理量、耗时、人力等" /></el-form-item>
      <el-form-item label="预期价值"><el-input v-model="form.expectedValue" type="textarea" :autosize="{ minRows: 3 }" /></el-form-item>
      <el-form-item label="交流记录"><AttachmentUpload v-model="form.commFiles" /></el-form-item>
      <el-form-item label="其他信息"><el-input v-model="form.otherInfo" type="textarea" :autosize="{ minRows: 3 }" /></el-form-item>
      <el-form-item v-if="form.status === '已放弃'" label="放弃原因"><el-input v-model="form.abandonReason" type="textarea" :autosize="{ minRows: 3 }" /></el-form-item>
    </el-form>
    <template #footer>
      <div class="drawer-foot">
        <el-button @click="$emit('update:modelValue', false)">取消</el-button>
        <el-button type="primary" :loading="saving" :disabled="rowEditing" @click="submit">保存</el-button>
      </div>
    </template>
  </el-drawer>
</template>

<script setup>
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import WorkItemsEditor from '@/components/WorkItemsEditor.vue'
import AttachmentUpload from '@/components/AttachmentUpload.vue'
import CustomerSelect from '@/components/CustomerSelect.vue'
import { fetchCandidate, saveCandidate } from '@/api/candidate'
import { today } from '@/utils/format'

const props = defineProps({ modelValue: Boolean, id: { type: String, default: '' }, customerId: { type: String, default: '' } })
const emit = defineEmits(['update:modelValue', 'saved'])

const empty = () => ({
  customerId: props.customerId, positionName: '', workItems: [{ item: '', pain: '', plan: '', confirmed: false }], proposedAt: today(),
  proposer: { name: '', dept: '', position: '' }, solutionNeed: '', flowCharts: [], baseline: '', expectedValue: '',
  commFiles: [], otherInfo: '', abandonReason: ''
})
const form = ref(empty())
const formRef = ref()
const ready = ref(false)
const saving = ref(false)
const touched = ref(false)
const rowEditing = ref(false)
const rules = {
  customerId: [{ required: true, message: '请选择所属客户', trigger: 'change' }],
  positionName: [{ required: true, message: '请输入应用岗位', trigger: 'blur' }],
  proposedAt: [{ required: true, message: '请选择提出时间', trigger: 'change' }],
  workItems: [{ required: true, validator: (_, v, cb) => (v.length && v.every((w) => w.item?.trim() && w.confirmed !== false) ? cb() : cb(new Error('请填写并确认每条工作事项'))) }],
  proposer: [{ required: true, validator: (_, v, cb) => (v.name ? cb() : cb(new Error('请填写提出人姓名'))) }]
}

async function init() {
  ready.value = false
  rowEditing.value = false
  touched.value = false
  const loaded = props.id ? { ...empty(), ...(await fetchCandidate(props.id)) } : empty()
  loaded.workItems = (loaded.workItems || []).map((row) => ({ ...row, confirmed: row.confirmed !== false }))
  form.value = loaded
  ready.value = true
}
async function submit() {
  if (rowEditing.value) {
    ElMessage.warning('请先确认当前工作事项')
    return
  }
  touched.value = true
  if (!(await formRef.value.validate().catch(() => false))) return
  saving.value = true
  try {
    const { id, createdAt, updatedAt, deleted, deletedAt, customerRef, sceneRef, canConvert, ...data } = form.value
    const saved = await saveCandidate(props.id, data)
    ElMessage.success('已保存')
    emit('update:modelValue', false)
    emit('saved', saved)
  } finally {
    saving.value = false
  }
}
defineExpose({ submit })
</script>

<style scoped>
.row3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--sp-2); width: 100%; }
</style>

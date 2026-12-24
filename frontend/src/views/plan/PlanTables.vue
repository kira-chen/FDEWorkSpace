<!-- 项目计划详情主体：人员配置 + 任务清单（PRD 04） -->
<template>
  <div v-if="plan">
    <div class="block">
      <div class="block-head">
        <span class="block-title">验收标准</span>
        <div v-if="!readonly">
          <template v-if="acceptanceDraft"><el-button size="small" @click="acceptanceDraft = null">取消</el-button><el-button size="small" type="primary" @click="saveAcceptanceDraft">保存</el-button></template>
          <el-button v-else size="small" :icon="Edit" @click="editAcceptance">编辑</el-button>
        </div>
      </div>
      <InlineEditableTable v-if="acceptanceDraft" v-model="acceptanceDraft" :columns="acceptanceCols" rid-prefix="A" />
      <el-table v-else :data="plan.acceptance || []" border size="small"><el-table-column type="index" label="#" width="48" /><el-table-column prop="metric" label="指标" width="180" /><el-table-column prop="target" label="目标值" width="160" /><el-table-column prop="method" label="验证方式" min-width="240" /><template #empty><span class="muted">暂无验收标准</span></template></el-table>
    </div>

    <div class="block">
      <div class="block-head">
        <span class="block-title">人员配置</span>
        <div v-if="!readonly">
          <template v-if="memberDraft"><el-button size="small" @click="memberDraft = null">取消</el-button><el-button size="small" type="primary" @click="saveMemberDraft">保存</el-button></template>
          <el-button v-else size="small" :icon="Edit" @click="editMembers">编辑</el-button>
        </div>
      </div>
      <InlineEditableTable v-if="memberDraft" v-model="memberDraft" :columns="memberCols" rid-prefix="M" :reserved-rids="usedMemberRids" :min="0" edit-label="修改" />
      <el-table v-else :data="plan.members" border size="small">
        <el-table-column type="index" label="#" width="48" />
        <el-table-column v-for="c in memberCols" :key="c.key" :prop="c.key" :label="c.label" :width="c.width" :min-width="columnMinWidth(c)" />
        <template #empty><span class="muted">暂无人员</span></template>
      </el-table>
    </div>

    <div class="block">
      <div class="block-head">
        <span class="block-title">任务清单</span>
        <div class="tools">
          <el-select v-model="typeFilter" placeholder="全部任务类型" clearable size="small" style="width: 200px">
            <el-option v-for="t in TASK_TYPES" :key="t" :label="t" :value="t" />
          </el-select>
          <el-button v-if="!readonly" size="small" type="primary" :icon="Plus" @click="openTask(null)">新增任务</el-button>
        </div>
      </div>
      <el-table :data="visibleTasks" border size="small">
        <el-table-column type="index" label="#" width="48" />
        <el-table-column prop="type" label="任务类型" width="110" />
        <el-table-column prop="name" label="任务名称" min-width="200" />
        <el-table-column label="责任人" width="130"><template #default="{ row }"><BindText :value="row.assignee" :options="memberOptions" /></template></el-table-column>
        <el-table-column label="开始日期" width="110"><template #default="{ row }">{{ row.start || '—' }}</template></el-table-column>
        <el-table-column label="结束日期" width="110"><template #default="{ row }">{{ row.end || '—' }}</template></el-table-column>
        <el-table-column label="状态" width="120">
          <template #default="{ row }">
            <el-select :model-value="row.status" size="small" :disabled="readonly" @change="(v) => changeStatus(row, v)">
              <el-option v-for="s in TASK_STATUS" :key="s.value" :label="s.value" :value="s.value" />
            </el-select>
          </template>
        </el-table-column>
        <el-table-column v-if="!readonly" label="操作" width="190" fixed="right">
          <template #default="{ row, $index }">
            <el-button link size="small" :disabled="$index === 0" @click="move($index, -1)">上移</el-button>
            <el-button link size="small" :disabled="$index === visibleTasks.length - 1" @click="move($index, 1)">下移</el-button>
            <el-button link size="small" type="primary" @click="openTask(row)">编辑</el-button>
            <el-button link size="small" type="danger" @click="removeTask(row)">删除</el-button>
          </template>
        </el-table-column>
        <template #empty><span class="muted">暂无任务</span></template>
      </el-table>
    </div>

    <el-drawer v-model="taskVisible" :title="taskForm.rid ? '编辑任务' : '新增任务'" size="960px" destroy-on-close>
      <el-form ref="taskRef" :model="taskForm" :rules="taskRules" label-width="136px">
        <el-form-item label="任务类型" prop="type">
          <el-select v-model="taskForm.type" placeholder="请选择" style="width: 100%">
            <el-option v-for="t in TASK_TYPES" :key="t" :label="t" :value="t" />
          </el-select>
        </el-form-item>
        <el-form-item label="任务名称" prop="name"><el-input v-model="taskForm.name" /></el-form-item>
        <el-form-item label="责任人"><BindSelect v-model="taskForm.assignee" :options="memberOptions" /></el-form-item>
        <el-form-item label="开始日期" prop="start"><el-date-picker v-model="taskForm.start" value-format="YYYY-MM-DD" style="width: 100%" /></el-form-item>
        <el-form-item label="结束日期" prop="end"><el-date-picker v-model="taskForm.end" value-format="YYYY-MM-DD" style="width: 100%" /></el-form-item>
        <el-form-item label="状态" prop="status">
          <el-select v-model="taskForm.status" style="width: 100%">
            <el-option v-for="s in TASK_STATUS" :key="s.value" :label="s.value" :value="s.value" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <div class="drawer-foot">
          <el-button @click="taskVisible = false">取消</el-button>
          <el-button type="primary" @click="submitTask">保存</el-button>
        </div>
      </template>
    </el-drawer>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Plus, Edit } from '@element-plus/icons-vue'
import InlineEditableTable from '@/components/InlineEditableTable.vue'
import BindSelect from '@/components/BindSelect.vue'
import BindText from '@/components/BindText.vue'
import { fetchPlan, saveMembers, saveAcceptance, saveTask, deleteTask, swapTasks } from '@/api/plan'
import { TASK_TYPES, TASK_STATUS, MEMBER_SIDES, MEMBER_ROLES } from '@/utils/enums'
import { confirmDelete } from '@/utils/format'
import { columnMinWidth } from '@/utils/tableColumn'

const props = defineProps({ sceneId: { type: String, required: true }, readonly: Boolean })
const plan = ref(null)
const memberDraft = ref(null)
const memberTouched = ref(false)
const acceptanceDraft = ref(null)
const typeFilter = ref('')
const taskVisible = ref(false)
const taskForm = ref({})
const taskRef = ref()

const memberCols = [
  { key: 'name', label: '姓名', required: true, width: 160 },
  { key: 'side', label: '所属方', type: 'select', options: MEMBER_SIDES, width: 120 },
  { key: 'role', label: '角色', type: 'select', options: MEMBER_ROLES, width: 150 }
]
const acceptanceCols = [
  { key: 'metric', label: '指标', width: 180 },
  { key: 'target', label: '目标值', width: 160 },
  { key: 'method', label: '验证方式', type: 'textarea' }
]
const memberOptions = computed(() => plan.value.members.map((m) => ({ rid: m.rid, label: m.name || '未命名' })))
const usedMemberRids = computed(() => plan.value.members.map((m) => m.rid).concat(plan.value.tasks.map((t) => t.assignee?.rid).filter(Boolean)))
const visibleTasks = computed(() => plan.value.tasks.filter((t) => !typeFilter.value || t.type === typeFilter.value))
const taskRules = {
  type: [{ required: true, message: '请选择任务类型', trigger: 'change' }],
  name: [{ required: true, message: '请输入任务名称', trigger: 'blur' }],
  status: [{ required: true, message: '请选择状态', trigger: 'change' }],
  start: [{ validator: (_, v, cb) => (taskForm.value.end && v && taskForm.value.end < v ? cb(new Error('开始日期不得晚于结束日期')) : cb()), trigger: 'change' }],
  end: [{ validator: (_, v, cb) => (v && taskForm.value.start && v < taskForm.value.start ? cb(new Error('结束日期不得早于开始日期')) : cb()), trigger: 'change' }]
}

const load = async () => { plan.value = await fetchPlan(props.sceneId) }

function editMembers() {
  memberTouched.value = false
  memberDraft.value = JSON.parse(JSON.stringify(plan.value.members))
}
function editAcceptance() { acceptanceDraft.value = JSON.parse(JSON.stringify(plan.value.acceptance || [])) }
async function saveMemberDraft() {
  memberTouched.value = true
  if (memberDraft.value.some((m) => !m.name)) return ElMessage.warning('请填写人员姓名')
  plan.value = await saveMembers(props.sceneId, memberDraft.value)
  memberDraft.value = null
  ElMessage.success('人员配置已保存')
}
async function saveAcceptanceDraft() {
  plan.value = await saveAcceptance(props.sceneId, acceptanceDraft.value)
  acceptanceDraft.value = null
  ElMessage.success('验收标准已保存')
}
function openTask(row) {
  taskForm.value = row ? JSON.parse(JSON.stringify(row)) : { type: '', name: '', assignee: null, start: '', end: '', status: '未开始' }
  taskVisible.value = true
}
async function submitTask() {
  if (!(await taskRef.value.validate().catch(() => false))) return
  plan.value = await saveTask(props.sceneId, taskForm.value)
  taskVisible.value = false
  ElMessage.success('任务已保存')
}
async function changeStatus(row, status) {
  plan.value = await saveTask(props.sceneId, { ...row, status })
}
async function removeTask(row) {
  if (!(await confirmDelete(row.name))) return
  plan.value = await deleteTask(props.sceneId, row.rid)
}
async function move(i, d) {
  const list = visibleTasks.value
  plan.value = await swapTasks(props.sceneId, list[i].rid, list[i + d].rid)
}
onMounted(load)
</script>

<style scoped>
.block { margin-bottom: var(--sp-5); }
.block-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: var(--sp-3); }
.block-title { font-weight: 600; font-size: 15px; }
.tools { display: flex; gap: var(--sp-2); }
</style>

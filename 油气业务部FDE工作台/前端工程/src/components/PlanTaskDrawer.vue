<script setup>
import { ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import { useWorkspace } from '../stores/workspace.js'
import { TASK_TYPES, TASK_STATES } from '../api/plans.js'
import { today } from '../api/common.js'

const props = defineProps({ plan: Object, readonly: Boolean })
const store = useWorkspace()
const emit = defineEmits(['saved'])
let initial = ''
async function close() {
  if (!visible.value || props.readonly) {
    visible.value = false
    return true
  }
  if (store.busy) return false
  if (
    initial !== JSON.stringify(editing.value) &&
    !(await ElMessageBox.confirm('尚未保存任务信息，确认放弃修改？', '退出编辑', {
      type: 'warning',
      confirmButtonText: '放弃修改',
      cancelButtonText: '继续编辑',
    }).catch(() => false))
  )
    return false
  visible.value = false
  return true
}
onBeforeRouteLeave(close)
onBeforeRouteUpdate(close)
const visible = ref(false)
const editing = ref({})
const form = ref()
const initialStatus = ref('')
watch(
  () => props.readonly,
  () => {
    visible.value = false
  },
)

function open(task, type, memberId) {
  initialStatus.value = task?.status || ''
  editing.value = task
    ? { ...task }
    : {
        name: '',
        type: type || '需求调研',
        memberId: memberId || props.plan.members[0]?.rid,
        start: today(),
        end: today(1),
        status: '未开始',
        reason: '',
        milestone: false,
        description: '',
      }
  initial = JSON.stringify(editing.value)
  visible.value = true
}
defineExpose({ open })

const rules = {
  name: { required: true, whitespace: true, message: '请填写任务名称' },
  type: { required: true, message: '请选择任务类型' },
  memberId: { required: true, message: '请选择责任人' },
  start: { required: true, message: '请选择开始日期' },
  end: [
    { required: true, message: '请选择结束日期' },
    {
      validator: (_, end, done) =>
        done(end && end < editing.value.start ? new Error('结束日期不能早于开始日期') : undefined),
    },
  ],
  status: { required: true, message: '请选择任务状态' },
  reason: { required: true, whitespace: true, message: '请填写阻塞原因' },
}

async function save() {
  if (store.busy || !(await form.value.validate().catch(() => false))) return
  const value = { ...editing.value }
  if (initialStatus.value === '已完成' && value.status !== '已完成') {
    const ok = await ElMessageBox.confirm('重新打开该任务会降低计划完成进度，确认继续？', '重新打开任务', {
      confirmButtonText: '继续',
      cancelButtonText: '取消',
      type: 'warning',
    }).catch(() => false)
    if (!ok) return
  }
  const success = await store.run(
    'plan.task.save',
    { planId: props.plan.id, value },
    (value.rid ? '已更新任务「' : '已新增任务「') + value.name + '」',
  )
  if (success) {
    visible.value = false
    if (!value.rid) emit('saved', success)
  }
}
</script>

<template>
  <el-drawer
    v-model="visible"
    :before-close="close"
    :title="readonly ? '任务详情' : editing.rid ? '编辑任务' : '新增任务'"
    size="min(536px, 100vw)"
    destroy-on-close
    :close-on-click-modal="false"
  >
    <el-form
      ref="form"
      :model="editing"
      :rules="rules"
      :disabled="readonly"
      label-position="top"
      @submit.prevent
    >
      <el-form-item label="任务名称" prop="name">
        <el-input
          v-model.trim="editing.name"
          maxlength="80"
          show-word-limit
          placeholder="如完成井场数据接口联调"
        />
      </el-form-item>
      <div class="pair">
        <el-form-item label="任务类型" prop="type">
          <el-select v-model="editing.type">
            <el-option v-for="type in TASK_TYPES" :key="type" :value="type" />
          </el-select>
        </el-form-item>
        <el-form-item label="责任人" prop="memberId">
          <el-select v-model="editing.memberId" filterable>
            <el-option
              v-for="member in plan.members"
              :key="member.rid"
              :value="member.rid"
              :label="member.name + ' · ' + member.side"
            />
          </el-select>
        </el-form-item>
      </div>
      <div class="pair">
        <el-form-item label="开始日期" prop="start">
          <el-date-picker
            v-model="editing.start"
            value-format="YYYY-MM-DD"
            type="date"
            style="width: 100%"
            placeholder="选择日期"
            @change="form?.validateField('end').catch(() => {})"
          />
        </el-form-item>
        <el-form-item label="结束日期" prop="end">
          <el-date-picker
            v-model="editing.end"
            value-format="YYYY-MM-DD"
            type="date"
            style="width: 100%"
            placeholder="选择日期"
          />
        </el-form-item>
      </div>
      <el-form-item label="任务状态" prop="status">
        <el-radio-group v-model="editing.status">
          <el-radio-button v-for="status in TASK_STATES" :key="status" :value="status">{{
            status
          }}</el-radio-button>
        </el-radio-group>
      </el-form-item>
      <el-form-item v-if="editing.status === '已阻塞'" label="阻塞原因" prop="reason">
        <el-input
          v-model="editing.reason"
          type="textarea"
          :rows="3"
          maxlength="300"
          show-word-limit
          placeholder="说明受阻事项、待协调方与下一步"
        />
      </el-form-item>
      <el-form-item label="交付说明">
        <el-input
          v-model="editing.description"
          type="textarea"
          :autosize="{ minRows: 4, maxRows: 9 }"
          maxlength="1000"
          show-word-limit
          placeholder="记录工作内容、输出物和完成条件"
        />
      </el-form-item>
      <el-checkbox v-model="editing.milestone">标记为里程碑</el-checkbox>
      <p class="muted">计划概览优先显示截止日期最早的未完成里程碑。</p>
    </el-form>
    <template #footer>
      <el-button @click="close">{{ readonly ? '关闭' : '取消' }}</el-button>
      <el-button v-if="!readonly" type="primary" :loading="store.busy" @click="save">保存任务</el-button>
    </template>
  </el-drawer>
</template>

<style scoped>
.pair {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 16px;
}
.pair :deep(.el-form-item) {
  min-width: 0;
}
p {
  font-size: 13px;
  margin: 4px 0;
}
@media (max-width: 450px) {
  .pair {
    display: block;
  }
}
</style>

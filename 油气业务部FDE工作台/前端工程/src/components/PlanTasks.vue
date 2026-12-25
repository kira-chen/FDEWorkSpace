<script setup>
import { computed, ref, watch } from 'vue'
import { ArrowDown, ArrowUp, Columns3, Flag, List, Plus, Search } from 'lucide-vue-next'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useWorkspace } from '../stores/workspace.js'
import { isOverdue, TASK_STATES, TASK_TYPES } from '../api/plans.js'
import PlanTaskDrawer from './PlanTaskDrawer.vue'
import PlanBoard from './PlanBoard.vue'

const props = defineProps({ plan: Object, date: String, readonly: Boolean, initialFilter: String })
const emit = defineEmits(['members'])
const store = useWorkspace()
const drawer = ref()
const view = ref('board')
const keyword = ref('')
const type = ref('')
const memberId = ref('')
const filter = ref(props.initialFilter)
const taskFilters = {
  risks: '全部风险',
  overdue: '已逾期',
  blocked: '已阻塞',
  milestone: '里程碑',
  open: '未完成',
  new: '未开始',
  doing: '进行中',
  done: '已完成',
}
const page = ref(1)
const pageSize = ref(10)
const members = computed(() => new Map(props.plan.members.map((m) => [m.rid, m])))
const tasks = computed(() => {
  const search = keyword.value.trim().toLowerCase()
  return props.plan.tasks.filter((t) => {
    if (search && ![t.name, t.description, t.reason].some((text) => text?.toLowerCase().includes(search)))
      return false
    if (type.value && t.type !== type.value) return false
    if (memberId.value && t.memberId !== memberId.value) return false
    switch (filter.value) {
      case 'risks':
        return isOverdue(t, props.date) || t.status === '已阻塞'
      case 'overdue':
        return isOverdue(t, props.date)
      case 'blocked':
        return t.status === '已阻塞'
      case 'milestone':
        return t.milestone
      case 'open':
        return t.status !== '已完成'
      case 'new':
        return t.status === '未开始'
      case 'doing':
        return t.status === '进行中'
      case 'done':
        return t.status === '已完成'
      default:
        return true
    }
  })
})
const offset = computed(() => (page.value - 1) * pageSize.value)
const paged = computed(() => tasks.value.slice(offset.value, offset.value + pageSize.value))
watch([keyword, type, memberId, filter, pageSize], () => {
  page.value = 1
})
watch(
  () => tasks.value.length,
  (total) => {
    page.value = Math.min(page.value, Math.ceil(total / pageSize.value) || 1)
  },
)
watch(members, (map) => {
  if (memberId.value && !map.has(memberId.value)) memberId.value = ''
})

function filterBy(value = '', member = '') {
  keyword.value = ''
  type.value = ''
  memberId.value = member
  filter.value = value
  page.value = 1
}
defineExpose({ filterBy })

function addTask() {
  if (!props.plan.members.length) {
    ElMessage.warning('请先添加项目成员，再分配任务')
    emit('members')
    return
  }
  drawer.value.open(null, type.value, memberId.value)
}

function afterSave(rid) {
  if (!tasks.value.some((t) => t.rid === rid)) {
    ElMessage.info('新增任务与当前筛选条件不匹配，请重置筛选查看')
  } else if (view.value === 'table') {
    page.value = Math.ceil(tasks.value.length / pageSize.value)
  }
}
function confirm(message, title) {
  return ElMessageBox.confirm(message, title, {
    type: 'warning',
    confirmButtonText: title === '删除任务' ? '删除' : '确认',
    confirmButtonClass: title === '删除任务' ? 'el-button--danger' : '',
    cancelButtonText: '取消',
  }).catch(() => false)
}
async function changeStatus(task, status) {
  if (props.readonly || store.busy || task.status === status) return
  if (
    task.status === '已完成' &&
    !(await confirm('重新打开该任务会降低计划完成进度，确认继续？', '重新打开任务'))
  )
    return
  let reason = ''
  if (status === '已阻塞') {
    const answer = await ElMessageBox.prompt('记录“' + task.name + '”的阻塞原因', '标记阻塞', {
      inputType: 'textarea',
      inputPlaceholder: '说明受阻事项、待协调方与下一步',
      inputValidator: (v) =>
        (v?.trim().length > 0 && v.trim().length <= 300) || '请填写 1 至 300 个字符的阻塞原因',
      confirmButtonText: '确认阻塞',
      cancelButtonText: '取消',
    }).catch(() => false)
    if (!answer) return
    reason = answer.value
  }
  await store.run(
    'plan.task.status',
    { planId: props.plan.id, rid: task.rid, status, reason },
    '任务「' + task.name + '」已更新为' + status,
  )
}

async function remove(task) {
  if (
    !(await confirm(
      '确定删除' +
        (task.milestone ? '里程碑' : '任务') +
        '“' +
        task.name +
        '”？计划进度将重新计算，此操作无法撤销。',
      '删除任务',
    ))
  )
    return
  await store.run(
    'plan.task.delete',
    { planId: props.plan.id, rid: task.rid },
    '已删除任务「' + task.name + '」',
  )
}

async function move(task, index) {
  const target = tasks.value[offset.value + index]
  if (!target || store.busy) return
  const ok = await store.run(
    'plan.task.move',
    { planId: props.plan.id, rid: task.rid, targetRid: target.rid },
    '已调整任务「' + task.name + '」的顺序',
  )
  if (ok) page.value = Math.floor((offset.value + index) / pageSize.value) + 1
}
</script>

<template>
  <div class="toolbar task-actions">
    <el-input
      v-model="keyword"
      :prefix-icon="Search"
      clearable
      placeholder="搜索任务、说明或原因"
      style="width: 204px"
    />
    <el-select v-model="type" clearable placeholder="全部类型" style="width: 130px">
      <el-option v-for="item in TASK_TYPES" :key="item" :value="item" />
    </el-select>
    <el-select v-model="memberId" clearable filterable placeholder="全部责任人" style="width: 136px">
      <el-option v-for="m in plan.members" :key="m.rid" :value="m.rid" :label="m.name + ' · ' + m.side" />
    </el-select>
    <el-select v-model="filter" clearable placeholder="全部任务" style="width: 122px">
      <el-option v-for="(label, key) in taskFilters" :key="key" :value="key" :label="label" />
    </el-select>
    <el-button v-if="keyword || type || memberId || filter" link type="primary" @click="filterBy()"
      >重置</el-button
    >
    <div class="actions view-controls">
      <el-radio-group v-model="view" aria-label="任务视图">
        <el-radio-button value="board"
          ><span class="view-icon"><Columns3 :size="14" />看板</span></el-radio-button
        >
        <el-radio-button value="table"
          ><span class="view-icon"><List :size="14" />列表</span></el-radio-button
        >
      </el-radio-group>
      <el-button v-if="!readonly" type="primary" :icon="Plus" @click="addTask">新增任务</el-button>
    </div>
  </div>
  <el-empty
    v-if="!tasks.length"
    :image-size="92"
    :description="plan.tasks.length ? '没有匹配的任务' : '暂无任务'"
  >
    <el-button v-if="plan.tasks.length" @click="filterBy()">清空筛选</el-button>
    <el-button v-else-if="!readonly" type="primary" @click="addTask">新增任务</el-button>
  </el-empty>
  <PlanBoard
    v-else-if="view === 'board'"
    :tasks="tasks"
    :date="date"
    :members="members"
    :readonly="readonly"
    @edit="(task) => drawer.open(task)"
    @delete="remove"
    @status="changeStatus"
  />
  <template v-else>
    <el-table :data="paged" row-key="rid">
      <el-table-column label="任务" min-width="214">
        <template #default="{ row }">
          <button class="link task-link" @click="drawer.open(row)">
            <Flag v-if="row.milestone" :size="14" aria-label="里程碑" /> {{ row.name }}
          </button>
          <div v-if="row.reason" class="danger note">阻塞原因 · {{ row.reason }}</div>
        </template>
      </el-table-column>
      <el-table-column label="任务类型" width="112" prop="type" />
      <el-table-column label="责任人" width="108" show-overflow-tooltip>
        <template #default="{ row }">{{ members.get(row.memberId)?.name || '—' }}</template>
      </el-table-column>
      <el-table-column label="计划日期" width="145">
        <template #default="{ row }">
          <div class="muted">{{ row.start }} 起</div>
          <div :class="{ danger: isOverdue(row, date) }">
            {{ row.end }} {{ isOverdue(row, date) ? '逾期' : '止' }}
          </div>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="133">
        <template #default="{ row }">
          <el-select
            v-if="!readonly"
            :model-value="row.status"
            :disabled="store.busy"
            @change="(v) => changeStatus(row, v)"
          >
            <el-option v-for="state in TASK_STATES" :key="state" :value="state" />
          </el-select>
          <span v-else>{{ row.status }}</span>
        </template>
      </el-table-column>
      <el-table-column v-if="!readonly" label="操作" fixed="right" width="188">
        <template #default="{ row, $index }">
          <div class="actions row-actions">
            <el-button
              link
              :icon="ArrowUp"
              title="上移"
              aria-label="上移"
              :disabled="offset + $index === 0"
              @click="move(row, $index - 1)"
            />
            <el-button
              link
              :icon="ArrowDown"
              title="下移"
              aria-label="下移"
              :disabled="offset + $index === tasks.length - 1"
              @click="move(row, $index + 1)"
            />
            <el-button type="primary" link @click="drawer.open(row)">编辑</el-button>
            <el-button type="danger" link @click="remove(row)">删除</el-button>
          </div>
        </template>
      </el-table-column>
    </el-table>
    <div class="pager">
      <el-pagination
        v-model:current-page="page"
        :total="tasks.length"
        v-model:page-size="pageSize"
        :page-sizes="[5, 10, 20, 50]"
        layout="total, sizes, prev, pager, next"
        background
      />
    </div>
  </template>
  <PlanTaskDrawer ref="drawer" @saved="afterSave" :plan="plan" :readonly="readonly" />
</template>

<style scoped>
.view-controls {
  margin-left: auto;
}
.row-actions {
  flex-wrap: nowrap;
  gap: 7px;
}
.row-actions :deep(.el-button + .el-button) {
  margin: 0;
}
.view-icon {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.task-link {
  text-align: left;
  white-space: normal;
  overflow-wrap: anywhere;
}
.task-link svg {
  vertical-align: middle;
}
.note {
  font-size: 12px;
  margin-top: 3px;
  line-height: 1.6;
  word-break: break-word;
}
.danger {
  color: #be4443;
}
@media (max-width: 700px) {
  .view-controls {
    margin-left: 0;
    flex-wrap: wrap;
  }
  .task-actions :deep(.el-input) {
    flex: auto;
  }
}
</style>

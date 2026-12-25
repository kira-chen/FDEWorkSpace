<script setup>
import { computed, ref, watch } from 'vue'
import { onBeforeRouteUpdate, onBeforeRouteLeave } from 'vue-router'
import { Plus, Search } from 'lucide-vue-next'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useWorkspace } from '../stores/workspace.js'
import { MEMBER_ROLES, MEMBER_SIDES, isOwner } from '../api/plans.js'

const props = defineProps({ plan: Object, readonly: Boolean })
const emit = defineEmits(['show-tasks'])
const store = useWorkspace()
const scene = computed(() => store.db.scenes.find((row) => row.id === props.plan.sceneId))
const owner = computed(() => props.plan.members.find((row) => isOwner(scene.value, row)))
const editingOwner = computed(() => !!owner.value && member.value.rid === owner.value.rid)
async function setOwner(row) {
  if (store.busy) return
  const ok = await ElMessageBox.confirm(
    '将项目负责人从“' +
      scene.value.owner +
      '”更换为“' +
      row.name +
      '”？场景卡片、工作概览和交付验收将同步更新，已有任务分工保持不变。',
    '更换项目负责人',
    {
      confirmButtonText: '确认更换',
      cancelButtonText: '取消',
      type: 'warning',
    },
  ).catch(() => false)
  if (ok)
    await store.run(
      'plan.member.owner',
      { planId: props.plan.id, rid: row.rid },
      '已将项目负责人更换为' + row.name,
    )
}
const form = ref()
const member = ref({})
const visible = ref(false)
const keyword = ref('')
const page = ref(1)
const size = ref(10)
const sourceId = ref('')
const targetId = ref('')
const source = computed(() => props.plan.members.find((m) => m.rid === sourceId.value))
const target = computed(() => props.plan.members.find((m) => m.rid === targetId.value))
const remaining = (rid) => props.plan.tasks.filter((t) => t.memberId === rid && t.status !== '已完成')
const filtered = computed(() =>
  props.plan.members.filter((row) =>
    [row.name, row.side, row.role, row.duty]
      .join(' ')
      .toLowerCase()
      .includes(keyword.value.trim().toLowerCase()),
  ),
)
const rows = computed(() => filtered.value.slice((page.value - 1) * size.value, page.value * size.value))
watch([keyword, size], () => (page.value = 1))
watch(filtered, (rows) => (page.value = Math.min(page.value, Math.ceil(rows.length / size.value) || 1)))
function transfer(row) {
  if (props.plan.members.length < 2) return ElMessage.warning('请先添加其他成员作为接收人')
  sourceId.value = row.rid
  targetId.value = ''
}
async function submitTransfer() {
  if (!source.value || !target.value || store.busy) return
  const count = remaining(sourceId.value).length
  const text = '已将' + source.value.name + '的 ' + count + ' 项未完成任务转交给' + target.value.name
  if (
    await store.run(
      'plan.member.transfer',
      { planId: props.plan.id, rid: sourceId.value, targetRid: targetId.value },
      text,
    )
  )
    sourceId.value = ''
}
const count = (rid) => props.plan.tasks.filter((t) => t.memberId === rid).length
watch(
  () => props.readonly,
  (value) => {
    if (value) {
      visible.value = false
      sourceId.value = ''
    }
  },
)

let initial = ''
async function close() {
  if (!visible.value) return true
  if (store.busy) return false
  if (
    JSON.stringify(member.value) !== initial &&
    !(await ElMessageBox.confirm('尚未保存成员信息，确认放弃修改？', '退出编辑', {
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
function edit(row) {
  member.value = row ? { ...row } : { name: '', side: '我方', role: 'FDE', duty: '' }
  initial = JSON.stringify(member.value)
  visible.value = true
}

async function save() {
  if (store.busy || !(await form.value.validate().catch(() => false))) return
  const result = await store.run(
    'plan.member.save',
    { planId: props.plan.id, value: { ...member.value } },
    (member.value.rid ? '已更新项目成员 ' : '已添加项目成员 ') + member.value.name,
  )
  if (result) {
    visible.value = false
    if (!member.value.rid) {
      if (!filtered.value.some((m) => m.rid === result)) keyword.value = ''
      page.value = Math.ceil(filtered.value.length / size.value)
    }
  }
}

async function remove(row) {
  if (count(row.rid))
    return ElMessage.warning(
      '该成员仍有 ' + count(row.rid) + ' 项任务。请先转交未完成任务，已完成任务可从任务明细中调整。',
    )
  const ok = await ElMessageBox.confirm('确定从本项目移除“' + row.name + '”？', '移除成员', {
    type: 'warning',
    confirmButtonText: '确认移除',
    confirmButtonClass: 'el-button--danger',
    cancelButtonText: '取消',
  }).catch(() => false)
  if (ok)
    await store.run(
      'plan.member.delete',
      { planId: props.plan.id, rid: row.rid },
      '已移除项目成员 ' + row.name,
    )
}
</script>

<template>
  <div class="toolbar">
    <el-input
      v-model="keyword"
      clearable
      :prefix-icon="Search"
      placeholder="搜索成员、所属方、角色或职责"
      style="width: min(285px, 100%)"
    />
    <el-button v-if="!readonly" type="primary" style="margin-left: auto" :icon="Plus" @click="edit()"
      >添加成员</el-button
    >
  </div>
  <el-alert
    v-if="!owner && !readonly"
    type="warning"
    :closable="false"
    title="原项目负责人未关联我方成员，请在我方成员姓名旁重新指定。"
  />
  <el-table :data="rows" row-key="rid">
    <el-table-column label="姓名" min-width="215">
      <template #default="{ row }">
        <div class="member-name">
          <span>{{ row.name }}</span>
          <el-tag v-if="row.rid && row.rid === owner?.rid" size="small">项目负责人</el-tag>
          <el-button v-else-if="!readonly && row.side === '我方'" link type="primary" @click="setOwner(row)"
            >设为项目负责人</el-button
          >
        </div>
      </template>
    </el-table-column>
    <el-table-column label="所属方" prop="side" width="96" />
    <el-table-column label="项目角色" prop="role" width="120" />
    <el-table-column label="职责说明" min-width="176">
      <template #default="{ row }">{{ row.duty || '—' }}</template>
    </el-table-column>
    <el-table-column label="负责任务" width="100">
      <template #default="{ row }">
        <el-button v-if="count(row.rid)" link type="primary" @click="emit('show-tasks', row.rid)"
          >{{ count(row.rid) }} 项</el-button
        >
        <span v-else>0 项</span>
      </template>
    </el-table-column>
    <el-table-column v-if="!readonly" label="操作" fixed="right" width="206">
      <template #default="{ row }">
        <el-button type="primary" link @click="edit(row)">编辑</el-button>
        <el-button link type="primary" :disabled="!remaining(row.rid).length" @click="transfer(row)"
          >转交任务</el-button
        >
        <el-button
          type="danger"
          link
          :disabled="row.rid === owner?.rid"
          :title="row.rid === owner?.rid ? '请先更换项目负责人' : '移除成员'"
          @click="remove(row)"
          >移除</el-button
        >
      </template>
    </el-table-column>
    <template #empty
      ><el-empty :image-size="82" :description="plan.members.length ? '没有匹配的成员' : '暂无项目成员'"
    /></template>
  </el-table>

  <div class="pager" v-if="filtered.length">
    <el-pagination
      background
      v-model:current-page="page"
      v-model:page-size="size"
      :page-sizes="[5, 10, 20, 50]"
      :total="filtered.length"
      layout="total, sizes, prev, pager, next"
    />
  </div>
  <el-dialog
    :model-value="!!source"
    title="转交未完成任务"
    width="min(500px,95vw)"
    :close-on-click-modal="false"
    @close="sourceId = ''"
  >
    <template v-if="source">
      <p>
        将 {{ source.name }}（{{ source.side }}）的
        {{ remaining(sourceId).length }} 项未完成任务一次转交给其他成员。已完成任务仍保留原责任人。
      </p>
      <div class="task-names">
        <div v-for="task in remaining(sourceId)" :key="task.rid">{{ task.name }} · {{ task.status }}</div>
      </div>
      <el-select v-model="targetId" placeholder="请选择接收人" filterable>
        <el-option
          v-for="row in plan.members.filter((m) => m.rid !== sourceId)"
          :key="row.rid"
          :value="row.rid"
          :label="row.name + ' · ' + row.side + ' · ' + row.role"
        />
      </el-select>
    </template>
    <template #footer>
      <el-button @click="sourceId = ''">取消</el-button>
      <el-button type="primary" :disabled="!target" :loading="store.busy" @click="submitTransfer"
        >确认转交</el-button
      >
    </template>
  </el-dialog>
  <el-dialog
    v-model="visible"
    :before-close="close"
    :title="member.rid ? '编辑成员' : '添加成员'"
    width="min(480px, 95vw)"
    destroy-on-close
    :close-on-click-modal="false"
  >
    <el-alert
      v-if="editingOwner"
      type="info"
      :closable="false"
      title="项目负责人改名将同步更新项目资料。更改所属方前，请先指定其他我方成员为负责人。"
    />
    <el-form ref="form" label-position="top" :model="member" @submit.prevent="save">
      <el-form-item
        label="姓名"
        prop="name"
        :rules="{ required: true, whitespace: true, message: '请填写成员姓名' }"
      >
        <el-input v-model.trim="member.name" maxlength="32" placeholder="请输入姓名，同一方重名可补充部门" />
      </el-form-item>
      <el-form-item label="所属方" prop="side" required>
        <el-radio-group v-model="member.side">
          <el-radio
            v-for="side in MEMBER_SIDES"
            :key="side"
            :value="side"
            :disabled="editingOwner && side === '客户'"
            >{{ side }}</el-radio
          >
        </el-radio-group>
      </el-form-item>
      <el-form-item label="项目角色" prop="role" required>
        <el-select v-model="member.role">
          <el-option v-for="role in MEMBER_ROLES" :key="role" :value="role" />
        </el-select>
      </el-form-item>
      <el-form-item label="职责说明">
        <el-input
          v-model="member.duty"
          type="textarea"
          :rows="3"
          maxlength="300"
          show-word-limit
          placeholder="如负责规程梳理和异常样本确认"
        />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="close">取消</el-button>
      <el-button type="primary" :loading="store.busy" @click="save">保存</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.member-name {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.el-alert {
  margin-bottom: 12px;
}
.task-names {
  padding: 10px 14px;
  margin: 12px 0 16px;
  background: #f5f8fd;
  border-radius: 8px;
  max-height: 220px;
  overflow: auto;
  line-height: 1.8;
  overflow-wrap: anywhere;
}
</style>

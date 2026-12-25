<script setup>
import { computed, ref, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import { Pencil, Plus } from 'lucide-vue-next'
import { copy, locked } from '../api/common.js'
import { standardRows } from '../api/plans.js'
import { useWorkspace } from '../stores/workspace.js'

const props = defineProps({ plan: Object, scene: Object })
const store = useWorkspace()
const readonly = computed(() => locked(store.db, props.scene.id))
const rows = computed(() => props.plan?.standards ?? [])
const visible = ref(false)
const draft = ref([])
const error = ref('')
const modified = computed(() => JSON.stringify(rows.value) !== JSON.stringify(draft.value))
watch([readonly, () => props.plan?.id], () => {
  visible.value = false
})
watch(
  draft,
  () => {
    error.value = ''
  },
  { deep: true },
)
function add() {
  draft.value.push({ metric: '', target: '', method: '' })
}
function edit() {
  draft.value = copy(rows.value)
  if (!draft.value.length) add()
  visible.value = true
}
async function close() {
  if (!visible.value) return true
  if (store.busy) return false
  if (
    modified.value &&
    !(await ElMessageBox.confirm('未保存的验收指标修改将丢失。', '放弃修改？', {
      confirmButtonText: '放弃修改',
      cancelButtonText: '继续编辑',
      type: 'warning',
    }).catch(() => false))
  )
    return false
  visible.value = false
  return true
}
onBeforeRouteLeave(close)
onBeforeRouteUpdate(close)
async function save() {
  if (store.busy) return
  let value
  try {
    value = standardRows(draft.value)
  } catch (e) {
    error.value = e.message
    return
  }
  const removed = rows.value.filter((row) => !value.some((item) => item.metric === row.metric))
  if (
    removed.length &&
    !(await ElMessageBox.confirm(
      '原指标中有 ' +
        removed.length +
        ' 项被更名或移除，场景卡片和交付验收将同步更新。' +
        (value.length ? '' : '缺少指标时不能提交验收。'),
      '确认调整验收指标？',
      { confirmButtonText: '确认保存', cancelButtonText: '继续编辑', type: 'warning' },
    ).catch(() => false))
  )
    return
  if (
    await store.run(
      'plan.standards.save',
      { planId: props.plan.id, value },
      '已更新验收指标，共 ' + value.length + ' 项',
    )
  )
    visible.value = false
}
</script>

<template>
  <div v-if="plan" class="standards">
    <div class="panel-title">
      <h2>
        验收指标 <span class="muted">{{ rows.length }}</span>
      </h2>
      <el-button v-if="!readonly" type="primary" plain :icon="Pencil" @click="edit">维护验收指标</el-button>
    </div>
    <el-table :data="rows" empty-text="暂无验收指标">
      <el-table-column type="index" width="52" />
      <el-table-column label="指标" prop="metric" min-width="150" />
      <el-table-column label="目标值" prop="target" min-width="138" />
      <el-table-column label="验证方式" min-width="260"
        ><template #default="{ row }"
          ><span class="method">{{ row.method }}</span></template
        ></el-table-column
      >
    </el-table>
    <el-drawer
      v-if="visible && !readonly"
      v-model="visible"
      title="维护验收指标"
      size="min(700px,100vw)"
      destroy-on-close
      :close-on-click-modal="false"
      :before-close="close"
    >
      <p class="muted">与场景卡片、交付验收共用。评测准确率目标由场景卡片单独维护。</p>
      <el-form label-position="top" @submit.prevent>
        <div v-for="(row, i) in draft" :key="i" class="editor-row">
          <div class="panel-title">
            <b>指标 {{ i + 1 }}</b
            ><el-button link type="danger" @click="draft.splice(i, 1)">移除</el-button>
          </div>
          <div class="pair">
            <el-form-item label="指标" required
              ><el-input v-model="row.metric" placeholder="如工单字段完整率" maxlength="60"
            /></el-form-item>
            <el-form-item label="目标值" required
              ><el-input v-model="row.target" placeholder="如 ≥ 98%" maxlength="80"
            /></el-form-item>
          </div>
          <el-form-item label="验证方式" required
            ><el-input
              v-model="row.method"
              type="textarea"
              :rows="3"
              placeholder="说明样本范围、校验步骤和计算口径"
              maxlength="500"
              show-word-limit
          /></el-form-item>
        </div>
        <el-button :icon="Plus" @click="add">添加指标</el-button>
      </el-form>
      <template #footer>
        <el-alert v-if="error" :title="error" type="error" show-icon :closable="false" />
        <el-button :disabled="store.busy" @click="close">取消</el-button>
        <el-button type="primary" :loading="store.busy" :disabled="!modified" @click="save"
          >保存指标</el-button
        >
      </template>
    </el-drawer>
  </div>
</template>
<style scoped>
.method {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.pair {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(240px, 100%), 1fr));
  gap: 0 16px;
}
.editor-row {
  border-top: 1px solid var(--line);
  padding-top: 16px;
  margin-top: 16px;
}
.el-alert {
  margin-bottom: 12px;
  text-align: left;
}
</style>

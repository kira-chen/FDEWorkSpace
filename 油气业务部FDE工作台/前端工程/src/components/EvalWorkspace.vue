<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus, Search } from 'lucide-vue-next'
import { useWorkspace } from '../stores/workspace.js'
import { locked } from '../api/common.js'
import { evaluationStats } from '../api/evaluation.js'
import ProjectHead from './ProjectHead.vue'

const props = defineProps({ scene: Object, listQuery: Object })
const store = useWorkspace()
const route = useRoute()
const router = useRouter()
const readOnly = computed(() => locked(store.db, props.scene.id))
const types = { skill: 'Skill', flow: '关键流程' }
const colors = {
  未建任务: 'info',
  目标已移除: 'info',
  已达标: 'success',
  未达标: 'danger',
  执行异常: 'danger',
  待判定: 'warning',
  待重测: 'warning',
  待执行: 'primary',
}
const tasks = computed(() =>
  store.db.evaluations
    .filter((row) => row.sceneId === props.scene.id)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
)
const rows = computed(() => {
  const all = []
  const seen = new Set()
  for (const [type, targets] of [
    ['skill', props.scene.skills],
    ['flow', props.scene.flows],
  ]) {
    for (const target of targets) {
      const matches = tasks.value.filter((t) => t.targetType === type && t.targetRid === target.rid)
      if (!matches.length)
        all.push({
          type,
          rid: target.rid,
          name: target.name,
          id: type + '-' + target.rid,
          stats: { status: '未建任务' },
        })
      for (const task of matches) {
        seen.add(task.id)
        all.push({
          type,
          rid: target.rid,
          name: target.name,
          id: task.id,
          task,
          stats: evaluationStats(task, props.scene),
        })
      }
    }
  }
  for (const task of tasks.value.filter((t) => !seen.has(t.id))) {
    all.push({
      type: task.targetType,
      name: task.targetName,
      id: task.id,
      task,
      stats: evaluationStats(task, props.scene),
    })
  }
  return all
})
const totalTargets = computed(() => props.scene.skills.length + props.scene.flows.length)
const uncovered = computed(() => rows.value.filter((row) => !row.task).length)
const pending = computed(() => rows.value.reduce((sum, row) => sum + (row.stats.pending || 0), 0))
const passed = computed(() => rows.value.filter((row) => row.stats.passed).length)
const tab = ref(Object.hasOwn(types, route.query.group) ? route.query.group : 'all')
const keyword = ref(typeof route.query.find === 'string' ? route.query.find : '')
const status = ref(Object.hasOwn(colors, route.query.status) ? route.query.status : '')
const pendingOnly = ref(route.query.todo === '1')
const sizes = [5, 10, 20, 50]
const page = ref(Math.max(1, parseInt(route.query.no) || 1))
const size = ref(sizes.includes(+route.query.limit) ? +route.query.limit : 10)
const query = computed(() => ({
  ...props.listQuery,
  group: tab.value !== 'all' ? tab.value : undefined,
  find: keyword.value || undefined,
  status: status.value || undefined,
  todo: pendingOnly.value ? '1' : undefined,
  no: page.value > 1 ? String(page.value) : undefined,
  limit: size.value !== 10 ? String(size.value) : undefined,
}))
watch(
  query,
  (value) => {
    if (!route.query.task && !route.query.rid) router.replace({ query: value })
  },
  { flush: 'post' },
)
const filtered = computed(() =>
  rows.value.filter(
    (row) =>
      (tab.value === 'all' || tab.value === row.type) &&
      (!status.value || row.stats.status === status.value) &&
      (!pendingOnly.value || row.stats.pending) &&
      (row.name + ' ' + (row.task?.name || '')).toLowerCase().includes(keyword.value.trim().toLowerCase()),
  ),
)
const visibleRows = computed(() =>
  filtered.value.slice((page.value - 1) * size.value, page.value * size.value),
)
watch([keyword, tab, status, pendingOnly, size], () => (page.value = 1))
watch(filtered, (items) => (page.value = Math.min(page.value, Math.ceil(items.length / size.value) || 1)), {
  immediate: true,
})
function reset() {
  keyword.value = ''
  status.value = ''
  pendingOnly.value = false
  page.value = 1
}
function open(task, view) {
  router.push({ query: { ...query.value, task: task.id, view } })
}
const createOpen = ref(false)
const draft = reactive({ targetType: '', targetRid: '', name: '', withExamples: true })
const targets = computed(() => (draft.targetType === 'skill' ? props.scene.skills : props.scene.flows))
let initial = ''
let suggested = ''
function suggestName() {
  if (draft.name !== suggested) return
  const names = tasks.value
    .filter((t) => t.targetType === draft.targetType && t.targetRid === draft.targetRid)
    .map((t) => t.name)
  suggested = '业务样例验证'
  for (let i = 2; names.includes(suggested); i++) suggested = '业务样例验证 ' + i
  draft.name = suggested
}
function changeType() {
  draft.targetRid = targets.value[0]?.rid || ''
  suggestName()
}
function openCreate(type, rid) {
  if (readOnly.value) return
  const fallback = props.scene.skills.length ? 'skill' : 'flow'
  const current = type === 'flow' || type === 'skill' ? type : fallback
  suggested = ''
  Object.assign(draft, { targetType: current, targetRid: '', name: '', withExamples: true })
  if (!targets.value.length && !rid) draft.targetType = fallback
  if (rid && !targets.value.some((row) => row.rid === rid)) {
    ElMessage.warning('目标不存在，请从场景卡片重新发起评测')
    router.replace({ query: query.value })
    return
  }
  draft.targetRid = rid || targets.value[0]?.rid || ''
  suggestName()
  initial = JSON.stringify(draft)
  createOpen.value = true
}
async function confirmClose() {
  if (!createOpen.value) return true
  if (store.busy) return false
  if (
    initial !== JSON.stringify(draft) &&
    !(await ElMessageBox.confirm('评测任务尚未创建，确定放弃填写的内容？', '取消创建', {
      type: 'warning',
      confirmButtonText: '放弃创建',
      cancelButtonText: '继续填写',
    }).catch(() => false))
  )
    return false
  createOpen.value = false
  return true
}
onBeforeRouteLeave(confirmClose)
onBeforeRouteUpdate(confirmClose)
async function closeCreate() {
  if ((await confirmClose()) && route.query.rid) router.replace({ query: query.value })
}
watch(
  () => route.query.rid,
  (rid) => {
    if (!rid) return
    if (readOnly.value) {
      ElMessage.info('验收期间评测工作区只读')
      router.replace({ query: query.value })
      return
    }
    openCreate(route.query.type, rid)
  },
  { immediate: true },
)
async function create() {
  if (!draft.targetRid || !draft.name.trim()) return ElMessage.warning('请选择评测目标并填写测试集名称')
  const id = await store.run(
    'evaluation.create',
    { ...draft, sceneId: props.scene.id },
    '已创建评测任务「' + draft.name.trim() + '」',
  )
  if (!id) return
  createOpen.value = false
  const next = { query: { ...query.value, task: id, view: 'cases' } }
  if (route.query.rid) router.replace(next)
  else router.push(next)
}
async function remove(task) {
  const text =
    '删除「' +
    task.name +
    '」及其 ' +
    task.cases.length +
    ' 条用例、' +
    task.rounds.length +
    ' 轮历史结果？验收条件将重新计算，此操作无法撤销。'
  if (
    !(await ElMessageBox.confirm(text, '删除评测任务', {
      type: 'warning',
      confirmButtonClass: 'el-button--danger',
      confirmButtonText: '删除',
      cancelButtonText: '取消',
    }).catch(() => false))
  )
    return
  await store.run('evaluation.delete', { id: task.id }, '已删除评测任务「' + task.name + '」')
}
</script>

<template>
  <ProjectHead :scene="scene" :list-query="listQuery">
    <el-button v-if="!readOnly" type="primary" :disabled="!totalTargets" :icon="Plus" @click="openCreate(tab)"
      >新建评测任务</el-button
    >
  </ProjectHead>
  <section class="panel">
    <div class="panel-title">
      <h2>
        评测任务 <span class="muted">{{ tasks.length }}</span>
      </h2>
      <span class="muted"
        >已覆盖 {{ totalTargets - uncovered }} / {{ totalTargets }} 个目标　·　{{ passed }} 项达标　·　{{
          pending
        }}
        条待判定</span
      >
    </div>
    <div class="scope-note">
      评测准确率目标 ≥ {{ scene.threshold }}%。提交验收时至少需一项评测任务，所有已建任务均须达标。{{
        readOnly ? '当前项目' + scene.acceptance.status + '，仅供查看。' : ''
      }}
    </div>
    <el-tabs v-model="tab">
      <el-tab-pane name="all" label="全部目标" />
      <el-tab-pane name="skill" :label="'Skill（' + scene.skills.length + '）'" />
      <el-tab-pane name="flow" :label="'关键流程（' + scene.flows.length + '）'" />
    </el-tabs>
    <div class="toolbar">
      <el-input
        v-model="keyword"
        clearable
        :prefix-icon="Search"
        placeholder="搜索评测目标、测试集"
        style="width: 245px"
      />
      <el-select v-model="status" clearable placeholder="全部状态" style="width: 145px">
        <el-option v-for="(_, name) in colors" :key="name" :value="name" />
      </el-select>
      <el-checkbox v-model="pendingOnly">仅看待判定</el-checkbox>
      <el-button @click="reset">重置</el-button>
    </div>
    <el-table :data="visibleRows" row-key="id">
      <el-table-column label="评测目标 / 测试集" min-width="205">
        <template #default="{ row }">
          <button class="link eval-name" v-if="row.task" @click="open(row.task)">{{ row.name }}</button>
          <span v-else class="eval-name">{{ row.name }}</span>
          <div class="muted">{{ row.task?.name || '暂无测试集' }}</div>
        </template>
      </el-table-column>
      <el-table-column v-if="tab === 'all'" label="类型" width="97"
        ><template #default="{ row }">{{ types[row.type] }}</template></el-table-column
      >
      <el-table-column label="用例数" width="76" align="center"
        ><template #default="{ row }">{{ row.task?.cases.length ?? '—' }}</template></el-table-column
      >
      <el-table-column label="执行轮次" width="90" align="center"
        ><template #default="{ row }">{{ row.task?.rounds.length ?? '—' }}</template></el-table-column
      >
      <el-table-column label="待判定" width="78" align="center"
        ><template #default="{ row }">{{ row.stats.pending ?? '—' }}</template></el-table-column
      >
      <el-table-column label="当前准确率" width="110" align="center"
        ><template #default="{ row }">{{
          row.stats.valid && row.stats.accuracy != null ? Number(row.stats.accuracy.toFixed(2)) + '%' : '—'
        }}</template></el-table-column
      >
      <el-table-column label="评测状态" width="108"
        ><template #default="{ row }"
          ><el-tag :type="colors[row.stats.status]">{{ row.stats.status }}</el-tag></template
        ></el-table-column
      >
      <el-table-column label="操作" :width="readOnly ? 155 : 207" fixed="right">
        <template #default="{ row }">
          <template v-if="row.task">
            <el-button link type="primary" @click="open(row.task, 'cases')">测试集</el-button>
            <el-button
              link
              type="primary"
              :disabled="!row.task.rounds.length"
              @click="open(row.task, row.stats.pending && !readOnly ? 'pending' : 'results')"
              >{{ row.stats.pending && !readOnly ? '去判定' : '测试结果' }}</el-button
            >
            <el-button v-if="!readOnly" link type="danger" @click="remove(row.task)">删除</el-button>
          </template>
          <el-button v-else-if="!readOnly" link type="primary" @click="openCreate(row.type, row.rid)"
            >新建评测任务</el-button
          >
          <span v-else>—</span>
        </template>
      </el-table-column>
      <template #empty>
        <el-empty
          :description="
            !totalTargets
              ? '请先添加 Skill 或关键流程'
              : keyword || status || pendingOnly
                ? '没有匹配的评测目标'
                : '该类型下暂无评测目标'
          "
        >
          <el-button v-if="keyword || status || pendingOnly" @click="reset">清空筛选</el-button>
          <el-button v-else @click="router.push('/scenes/' + scene.id)">查看场景卡片</el-button>
        </el-empty>
      </template>
    </el-table>
    <div v-if="filtered.length" class="pager">
      <el-pagination
        v-model:current-page="page"
        v-model:page-size="size"
        :page-sizes="sizes"
        :total="filtered.length"
        layout="total, sizes, prev, pager, next"
        background
      />
    </div>
  </section>
  <el-dialog
    v-model="createOpen"
    title="新建评测任务"
    width="min(500px, 94vw)"
    :close-on-click-modal="false"
    :before-close="closeCreate"
  >
    <el-form label-position="top" @submit.prevent="create">
      <el-form-item label="目标类型" required>
        <el-radio-group v-model="draft.targetType" @change="changeType">
          <el-radio-button value="skill" :disabled="!scene.skills.length">Skill</el-radio-button>
          <el-radio-button value="flow" :disabled="!scene.flows.length">关键流程</el-radio-button>
        </el-radio-group>
      </el-form-item>
      <el-form-item label="评测目标" required>
        <el-select v-model="draft.targetRid" filterable placeholder="请选择评测目标" @change="suggestName">
          <el-option v-for="row in targets" :key="row.rid" :label="row.name" :value="row.rid" />
        </el-select>
      </el-form-item>
      <el-form-item label="测试集名称" required>
        <el-input v-model="draft.name" placeholder="如晚班异常样例" maxlength="40" show-word-limit />
      </el-form-item>
      <el-checkbox v-model="draft.withExamples">从样例库添加 3 条用例</el-checkbox>
    </el-form>
    <template #footer>
      <el-button @click="closeCreate">取消</el-button>
      <el-button type="primary" :loading="store.busy" @click="create">创建任务</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.eval-name {
  white-space: normal;
  text-align: left;
  overflow-wrap: anywhere;
  font-weight: 600;
}
.el-table .muted {
  font-size: 12px;
}
.scope-note {
  font-size: 13px;
  margin: -4px 0 12px;
  line-height: 1.7;
  color: var(--muted);
}
.panel-title {
  flex-wrap: wrap;
  row-gap: 6px;
}
</style>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Search } from 'lucide-vue-next'
import { useWorkspace } from '../stores/workspace.js'
import { sceneName, customerName, dateTime } from '../api/common.js'
import { evaluationStats } from '../api/evaluation.js'
import EvalTask from '../components/EvalTask.vue'
import EvalWorkspace from '../components/EvalWorkspace.vue'

const store = useWorkspace()
const router = useRouter()
const route = useRoute()
const db = computed(() => store.db)
const scene = computed(() => db.value.scenes.find((row) => row.id === route.params.id))
const activeTask = computed(() =>
  db.value.evaluations.find((row) => row.sceneId === scene.value?.id && row.id === route.query.task),
)
const percent = (n) => (n == null ? '—' : Number(n.toFixed(2)) + '%')
const states = ['未建任务', '待执行', '待重测', '待判定', '已达标', '未达标', '执行异常', '目标已移除']
const colors = {
  已达标: 'success',
  未达标: 'danger',
  执行异常: 'danger',
  待判定: 'warning',
  待重测: 'warning',
  待执行: 'primary',
}
const sizes = [5, 10, 20, 50]
const page = ref(Math.max(1, parseInt(route.query.page) || 1))
const size = ref(sizes.includes(+route.query.size) ? +route.query.size : 10)
const keyword = ref(typeof route.query.q === 'string' ? route.query.q : '')
const filter = ref(states.includes(route.query.state) ? route.query.state : '')
const customer = ref(
  db.value.scenes.some((s) => s.customerId === route.query.customer) ? route.query.customer : '',
)
const pendingOnly = ref(route.query.pending === '1')
const listQuery = computed(() => ({
  q: keyword.value || undefined,
  state: filter.value || undefined,
  customer: customer.value || undefined,
  pending: pendingOnly.value ? '1' : undefined,
  page: page.value > 1 ? String(page.value) : undefined,
  size: size.value !== 10 ? String(size.value) : undefined,
}))
watch(
  listQuery,
  (query) => {
    if (!route.params.id) router.replace({ query })
  },
  { flush: 'post' },
)
function resetFilters() {
  keyword.value = ''
  filter.value = ''
  customer.value = ''
  pendingOnly.value = false
  page.value = 1
}
function summarize(scene) {
  const rows = db.value.evaluations.filter((task) => task.sceneId === scene.id)
  const stats = rows.map((task) => evaluationStats(task, scene))
  const valid = stats.filter((s) => s.valid)
  const correct = valid.reduce((sum, row) => sum + row.correct, 0)
  const judged = valid.reduce((sum, row) => sum + row.judged, 0)
  const pending = valid.reduce((sum, row) => sum + row.pending, 0)
  const passed = stats.filter((row) => row.passed).length
  const outstanding = ['执行异常', '目标已移除', '待重测', '待判定', '未达标', '待执行']
  return {
    id: scene.id,
    name: sceneName(db.value, scene.id),
    customer: customerName(db.value, scene.customerId),
    customerId: scene.customerId,
    total: rows.length,
    cases: rows.reduce((n, row) => n + row.cases.length, 0),
    pending,
    passed,
    status: !rows.length
      ? '未建任务'
      : outstanding.find((name) => stats.some((s) => s.status === name)) || '已达标',
    rounds: rows.reduce((n, row) => n + row.rounds.length, 0),
    accuracy: judged ? (correct * 100) / judged : null,
    correct,
    judged,
    updatedAt: [scene.updatedAt, ...rows.map((t) => t.updatedAt)].filter(Boolean).sort().at(-1),
  }
}
const spaces = computed(() =>
  db.value.scenes.map(summarize).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
)
const customerOptions = computed(() => new Map(spaces.value.map((row) => [row.customerId, row.customer])))
const filtered = computed(() => {
  const search = keyword.value.trim().toLowerCase()
  return spaces.value.filter(
    (row) =>
      (row.name + ' ' + row.customer).toLowerCase().includes(search) &&
      (!filter.value || filter.value === row.status) &&
      (!customer.value || customer.value === row.customerId) &&
      (!pendingOnly.value || row.pending),
  )
})
const visibleRows = computed(() =>
  filtered.value.slice((page.value - 1) * size.value, page.value * size.value),
)
watch([keyword, filter, customer, pendingOnly, size], () => (page.value = 1))
watch(
  filtered,
  (rows) => (page.value = Math.max(1, Math.min(page.value, Math.ceil(rows.length / size.value)))),
  { immediate: true },
)
function open(row, todo = false) {
  router.push({
    path: '/evaluation/' + row.id,
    query: { ...listQuery.value, todo: todo || pendingOnly.value ? '1' : undefined },
  })
}
</script>

<template>
  <div v-if="(route.params.id && !scene) || (route.query.task && !activeTask)" class="panel">
    <el-empty description="评测对象不存在或已被删除">
      <el-button
        @click="router.replace({ path: scene ? '/evaluation/' + scene.id : '/evaluation', query: listQuery })"
        >{{ scene ? '返回评测工作区' : '返回成效分析' }}</el-button
      >
    </el-empty>
  </div>
  <EvalTask v-else-if="activeTask" :key="activeTask.id" :scene="scene" :task="activeTask" />
  <EvalWorkspace v-else-if="scene" :key="scene.id" :scene="scene" :list-query="listQuery" />
  <template v-else>
    <div class="page-head">
      <div>
        <h1>成效分析</h1>
        <p>
          共 {{ spaces.length }} 个评测工作区　·　{{
            spaces.filter((row) => row.status === '已达标').length
          }}
          个已达标　·　{{ spaces.reduce((sum, row) => sum + row.pending, 0) }} 条结果待判定
        </p>
      </div>
    </div>
    <div class="panel">
      <div class="toolbar">
        <el-input
          v-model="keyword"
          clearable
          :prefix-icon="Search"
          placeholder="搜索应用岗位、客户"
          style="width: 240px"
        />
        <el-select v-model="customer" clearable filterable placeholder="全部客户" style="width: 196px">
          <el-option v-for="[id, name] in customerOptions" :key="id" :label="name" :value="id" />
        </el-select>
        <el-select v-model="filter" clearable placeholder="全部状态" style="width: 145px">
          <el-option v-for="name in states" :key="name" :value="name" />
        </el-select>
        <el-checkbox v-model="pendingOnly">仅看待判定</el-checkbox>
        <el-button @click="resetFilters">重置</el-button>
      </div>
      <el-table :data="visibleRows" row-key="id">
        <el-table-column label="评测工作区 / 所属客户" min-width="205">
          <template #default="{ row }">
            <button class="link eval-name" @click="open(row)">{{ row.name }}</button>
            <div class="muted">{{ row.customer }}</div>
          </template>
        </el-table-column>
        <el-table-column label="达标 / 任务" width="104" align="center"
          ><template #default="{ row }">{{ row.passed }} / {{ row.total }}</template></el-table-column
        >
        <el-table-column label="用例数" prop="cases" width="76" align="center" />
        <el-table-column prop="rounds" label="执行轮次" width="90" align="center" />
        <el-table-column label="当前准确率" width="115" align="center">
          <template #default="{ row }">
            <el-tooltip
              :content="
                '各任务当前有效轮次合计，正确 ' +
                row.correct +
                ' 条，已判定 ' +
                row.judged +
                ' 条。达标按任务分别计算。'
              "
              placement="top"
            >
              <span>{{ percent(row.accuracy) }}</span>
            </el-tooltip>
          </template>
        </el-table-column>
        <el-table-column label="待判定" width="84" align="center">
          <template #default="{ row }">
            <button v-if="row.pending" class="link eval-pending" @click="open(row, true)">
              {{ row.pending }} 条</button
            ><span v-else>0</span>
          </template>
        </el-table-column>
        <el-table-column label="评测状态" width="116"
          ><template #default="{ row }">
            <el-tag :type="colors[row.status] || 'info'">{{ row.status }}</el-tag>
          </template></el-table-column
        >
        <el-table-column label="更新时间" width="120"
          ><template #default="{ row }">{{ dateTime(row.updatedAt).slice(5) }}</template></el-table-column
        >
        <el-table-column label="操作" width="102" fixed="right">
          <template #default="{ row }"
            ><el-button link type="primary" @click="open(row)">进入工作区</el-button></template
          >
        </el-table-column>
        <template #empty>
          <el-empty :description="spaces.length ? '没有匹配的工作区' : '候选场景转化后自动创建工作区'">
            <el-button v-if="!spaces.length" @click="router.push('/candidates')">前往场景候选池</el-button>
            <el-button v-else @click="resetFilters">清空筛选</el-button>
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
    </div>
  </template>
</template>
<style scoped>
.eval-name {
  font-weight: 600;
  text-align: left;
  white-space: normal;
  overflow-wrap: anywhere;
}
.eval-pending {
  color: #b56809;
  font-weight: 600;
}
.el-table .muted {
  font-size: 12px;
}
</style>

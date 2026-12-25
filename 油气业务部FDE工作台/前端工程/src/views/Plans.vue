<script setup>
import { computed, ref, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Flag, Search, UsersRound } from 'lucide-vue-next'
import { useWorkspace } from '../stores/workspace.js'
import { customerName, sceneName, today, dateTime } from '../api/common.js'
import { planStats } from '../api/plans.js'
import PlanDetail from '../components/PlanDetail.vue'

const store = useWorkspace()
const router = useRouter()
const route = useRoute()
const date = ref(today())
let timer
onMounted(() => {
  timer = setInterval(() => {
    date.value = today()
  }, 30_000)
})
onUnmounted(() => clearInterval(timer))

const current = computed(() => store.db.plans.find((p) => p.id === route.params.id))
const scene = computed(() => store.db.scenes.find((s) => s.id === current.value?.sceneId))

const keyword = ref(typeof route.query.q === 'string' ? route.query.q : '')
const customer = ref(
  store.db.customers.some((c) => c.id === route.query.customer) ? route.query.customer : '',
)
const risk = ref('')
const page = ref(Math.max(1, parseInt(route.query.page) || 1))
const sizes = [5, 10, 20, 50]
const pageSize = ref(sizes.includes(+route.query.size) ? +route.query.size : 10)
const conditions = {
  risks: '有风险',
  overdue: '有逾期',
  blocked: '有阻塞',
  clear: '无风险',
  finished: '任务已完成',
  empty: '未排期',
}
watch(
  () => route.query.risk,
  (value) => {
    risk.value = Object.hasOwn(conditions, value) ? value : ''
  },
  { immediate: true },
)

const listQuery = computed(() => ({
  q: keyword.value || undefined,
  customer: customer.value || undefined,
  risk: risk.value || undefined,
  page: page.value > 1 ? String(page.value) : undefined,
  size: pageSize.value !== 10 ? String(pageSize.value) : undefined,
}))
watch(
  listQuery,
  (query) => {
    if (!route.params.id) router.replace({ query })
  },
  { flush: 'post' },
)
function reset() {
  keyword.value = ''
  customer.value = ''
  risk.value = ''
  page.value = 1
}

const projects = computed(() => {
  const db = store.db
  const scenes = new Map(db.scenes.map((s) => [s.id, s]))
  return db.plans
    .filter((p) => scenes.has(p.sceneId))
    .map((plan) => {
      const s = scenes.get(plan.sceneId)
      return {
        ...plan,
        ...planStats(plan, date.value),
        title: sceneName(db, plan.sceneId),
        customerId: s.customerId,
        customerName: customerName(db, s.customerId),
        owner: s.owner,
      }
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
})
const customerOptions = computed(() => new Map(projects.value.map((p) => [p.customerId, p.customerName])))
const filtered = computed(() => {
  const search = keyword.value.trim().toLowerCase()
  return projects.value.filter((p) => {
    if (customer.value && customer.value !== p.customerId) return false
    if (
      search &&
      ![p.title, p.customerName, p.owner, ...p.members.map((m) => m.name)].some((text) =>
        text?.toLowerCase().includes(search),
      )
    )
      return false
    switch (risk.value) {
      case 'risks':
        return p.risks > 0
      case 'overdue':
        return p.overdue > 0
      case 'blocked':
        return p.blocked > 0
      case 'clear':
        return p.total && !p.risks && p.done !== p.total
      case 'finished':
        return p.total && p.done === p.total
      case 'empty':
        return !p.total
      default:
        return true
    }
  })
})
const paged = computed(() =>
  filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value),
)
watch([keyword, risk, customer, pageSize], () => {
  page.value = 1
})
watch(
  () => filtered.value.length,
  (total) => {
    page.value = Math.min(page.value, Math.ceil(total / pageSize.value) || 1)
  },
  { immediate: true },
)
function open(row, tab) {
  router.push({ path: '/plans/' + row.id, query: { ...listQuery.value, tab } })
}
</script>

<template>
  <template v-if="route.params.id">
    <PlanDetail
      v-if="current && scene"
      :key="current.id"
      :list-query="listQuery"
      :plan="current"
      :scene="scene"
      :date="date"
    />
    <div v-else class="panel">
      <el-empty description="未找到该项目计划，请返回列表查看其他计划">
        <el-button type="primary" @click="router.push('/plans')">返回项目计划</el-button>
      </el-empty>
    </div>
  </template>
  <template v-else>
    <div class="page-head">
      <div>
        <h1>项目计划</h1>
        <p>
          共 {{ projects.length }} 个项目　·　{{
            projects.filter((p) => p.risks).length
          }}
          个存在交付风险　·　{{ projects.filter((p) => p.percent === 100).length }} 个已完成全部任务
        </p>
      </div>
    </div>
    <section class="panel">
      <div class="toolbar">
        <el-input
          v-model="keyword"
          :prefix-icon="Search"
          clearable
          placeholder="搜索场景、客户或成员"
          style="width: 250px"
        />
        <el-select v-model="customer" clearable filterable placeholder="全部客户" style="width: 196px">
          <el-option v-for="[id, name] in customerOptions" :key="id" :label="name" :value="id" />
        </el-select>
        <el-select v-model="risk" clearable placeholder="全部计划" style="width: 146px">
          <el-option v-for="(label, key) in conditions" :key="key" :label="label" :value="key" />
        </el-select>
        <el-button @click="reset">重置</el-button>
      </div>
      <el-table :data="paged" row-key="id">
        <el-table-column label="场景 / 所属客户" min-width="220">
          <template #default="{ row }">
            <button class="link plan-title" @click="open(row)">{{ row.title }}</button>
            <div class="muted subline">{{ row.customerName }}</div>
          </template>
        </el-table-column>
        <el-table-column label="项目成员" width="110">
          <template #default="{ row }">
            <button
              class="link people"
              :title="row.members.map((m) => m.name).join('、') || '查看成员'"
              @click="open(row, 'members')"
            >
              <UsersRound :size="15" />{{ row.members.length }} 人
            </button>
          </template>
        </el-table-column>
        <el-table-column label="任务进度" min-width="142">
          <template #default="{ row }">
            <div class="progress-label">
              <span>完成 {{ row.done }} / {{ row.total }}</span
              ><b>{{ row.percent }}%</b>
            </div>
            <el-progress
              :percentage="row.percent"
              :show-text="false"
              :stroke-width="6"
              :color="row.percent === 100 ? '#199b75' : 'var(--primary)'"
            />
            <div class="muted subline">{{ row.doing }} 项进行中</div>
          </template>
        </el-table-column>
        <el-table-column label="交付风险" width="146">
          <template #default="{ row }">
            <div v-if="row.risks" class="tags">
              <el-tag v-if="row.overdue" size="small" type="danger">{{ row.overdue }} 逾期</el-tag>
              <el-tag v-if="row.blocked" size="small" type="warning">{{ row.blocked }} 阻塞</el-tag>
            </div>
            <el-tag v-else-if="!row.total" size="small" type="info">未排期</el-tag>
            <el-tag v-else size="small" type="success">{{
              row.percent === 100 ? '任务已完成' : '无风险'
            }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="下一里程碑" min-width="186">
          <template #default="{ row }">
            <template v-if="row.next">
              <div>{{ row.next.name }}</div>
              <span class="people subline" :class="row.next.end < date ? 'late' : 'muted'">
                <Flag :size="13" />{{ row.next.end }}
              </span>
            </template>
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
        <el-table-column label="计划结束日期" width="125" prop="latestEnd">
          <template #default="{ row }">{{ row.latestEnd || '—' }}</template>
        </el-table-column>
        <el-table-column label="更新时间" width="120"
          ><template #default="{ row }">{{ dateTime(row.updatedAt).slice(5) }}</template></el-table-column
        >
        <el-table-column label="操作" width="92" fixed="right">
          <template #default="{ row }"
            ><el-button type="primary" link @click="open(row)">查看计划</el-button></template
          >
        </el-table-column>
        <template #empty>
          <el-empty
            :image-size="88"
            :description="projects.length ? '没有匹配的项目计划' : '暂无计划，请先转化候选场景'"
          >
            <el-button v-if="projects.length" @click="reset">清空筛选</el-button>
            <el-button v-else type="primary" @click="router.push('/candidates')">前往候选池</el-button>
          </el-empty>
        </template>
      </el-table>
      <div class="pager">
        <el-pagination
          v-model:current-page="page"
          v-model:page-size="pageSize"
          :total="filtered.length"
          :page-sizes="sizes"
          layout="total, sizes, prev, pager, next"
          background
        />
      </div>
    </section>
  </template>
</template>

<style scoped>
.plan-title {
  white-space: normal;
  text-align: left;
  overflow-wrap: anywhere;
  font-weight: 600;
}
.subline {
  font-size: 12px;
  margin-top: 4px;
}
.people {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.people svg {
  flex-shrink: 0;
}
.tags {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
.late {
  color: #cc4747;
}
.progress-label {
  display: flex;
  justify-content: space-between;
  margin-bottom: 6px;
  font-size: 13px;
}
</style>

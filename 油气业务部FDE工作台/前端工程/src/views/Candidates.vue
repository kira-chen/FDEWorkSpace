<script setup>
import { computed, h, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import { ArrowLeft, ArrowRight, Pencil, Plus, RotateCcw, Search } from 'lucide-vue-next'
import { useWorkspace } from '../stores/workspace.js'
import { customerName, locked, dateTime } from '../api/common.js'
import { candidateStatuses, priorities, readiness } from '../api/discovery.js'
import DiscoveryEditor from '../components/DiscoveryEditor.vue'
import DeliveryFiles from '../components/DeliveryFiles.vue'
import DiscoveryInfo from '../components/DiscoveryInfo.vue'
import DiscoveryStatus from '../components/DiscoveryStatus.vue'
import DiscoveryTable, { useDiscoveryNavigation } from '../components/DiscoveryTable.vue'

const store = useWorkspace()
const router = useRouter()
const route = useRoute()
const editor = ref()
const { origin, link, updateList, criterion } = useDiscoveryNavigation()
const backUrl = computed(() => origin.value?.url || '/candidates')
const current = computed(() => store.db.candidates.find((c) => c.id === route.params.id))
const customer = computed(() => store.db.customers.find((c) => c.id === current.value?.customerId))
const cardUrl = computed(() => {
  const path = '/scenes/' + current.value?.sceneId
  return origin.value?.path === path ? origin.value.url : path
})
const isLocked = (c) => !!c.sceneId && locked(store.db, c.sceneId)
const hasCustomer = (id) => store.db.customers.some((c) => !c.deletedAt && (!id || c.id === id))
const customerLabel = (id) => customerName(store.db, id)
const tabs = ['全部', ...candidateStatuses, '已删除']
const tab = criterion('status', (v) => tabs.includes(v), '全部')
const q = reactive({
  keyword: criterion('keyword'),
  customerId: criterion('customerId', (id) => store.db.customers.some((c) => c.id === id)),
  priority: criterion('priority', (v) => priorities.includes(v)),
  dataReady: criterion('dataReady', (v) => readiness.includes(v)),
})
const filtered = computed(() => {
  const text = q.keyword.trim().toLowerCase()
  return store.db.candidates.filter((c) => {
    if (q.customerId && c.customerId !== q.customerId) return false
    if (q.priority && (c.priority || '中') !== q.priority) return false
    if (q.dataReady && (c.dataReady || '待确认') !== q.dataReady) return false
    return (
      !text ||
      [
        c.positionName,
        c.proposer.name,
        customerLabel(c.customerId),
        ...c.workItems.flatMap((w) => [w.item, w.pain]),
      ].some((value) => value?.toLowerCase().includes(text))
    )
  })
})
function matchTab(c, value) {
  return value === '已删除' ? !!c.deletedAt : !c.deletedAt && (value === '全部' || value === c.status)
}
const rows = computed(() =>
  filtered.value.filter((c) => matchTab(c, tab.value)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
)
const filtering = computed(() => Object.values(q).some(Boolean))
const emptyText = computed(() => {
  if (filtering.value) return '当前分组没有符合条件的场景'
  return (
    { 已删除: '暂无已删除的候选场景', 已放弃: '暂无已放弃的候选场景', 已转化: '暂无已转化的候选场景' }[
      tab.value
    ] || '暂无候选场景'
  )
})
const overview = computed(() => {
  const c = current.value
  return [
    ['所属客户'],
    ['提出日期', c.proposedAt],
    ['提出人', [c.proposer.name, c.proposer.dept, c.proposer.position].filter(Boolean).join(' · ')],
    ['优先级 / 数据条件', (c.priority || '中') + ' / ' + (c.dataReady || '待确认')],
    ['现状基线', c.baseline],
    ['预期价值', c.expectedValue],
  ]
})

async function quickEntry() {
  if (route.params.id || route.path !== '/candidates') return
  if (route.query.create === '1') {
    await updateList({ create: undefined })
    createCandidate()
  }
}
onMounted(quickEntry)
watch(() => route.query.create, quickEntry)

function clearFilters() {
  updateList({
    status: undefined,
    customerId: undefined,
    keyword: undefined,
    priority: undefined,
    dataReady: undefined,
  })
}

async function createCandidate() {
  if (hasCustomer())
    return editor.value?.open('candidate', null, hasCustomer(q.customerId) ? q.customerId : '')
  const ok = await ElMessageBox.confirm(
    '还没有在册客户。建立客户档案后，即可继续登记候选场景。',
    '请先新建客户',
    {
      confirmButtonText: '新建客户',
      cancelButtonText: '取消',
    },
  ).then(
    () => true,
    () => false,
  )
  if (ok) editor.value.open('customer')
}

function saved({ id, created, kind }) {
  if (!created) return
  if (kind === 'customer') {
    editor.value.open('candidate', null, id)
    return
  }
  router.push(link('/candidates/' + id))
}
function details(row) {
  router.push(link('/candidates/' + row.id))
}

function previewConversion(row) {
  const gaps = []
  if (row.dataReady !== '可获取') gaps.push('数据条件' + (row.dataReady || '待确认'))
  if (!row.baseline) gaps.push('未填写现状基线')
  if (!row.expectedValue) gaps.push('未填写预期价值')
  const count = row.workItems.length
  return h('div', { style: 'line-height:1.7;overflow-wrap:anywhere' }, [
    h('p', customerLabel(row.customerId) + ' · ' + row.positionName),
    h('p', { style: 'margin-top:8px' }, '将生成场景卡片、项目计划和以下 ' + count + ' 条业务流程。'),
    h(
      'ol',
      { style: 'max-height:160px;overflow:auto;margin:8px 0;padding-left:22px' },
      row.workItems.map((w) => h('li', w.item)),
    ),
    row.flowCharts?.length ? h('p', row.flowCharts.length + ' 个流程图附件会放入第一条流程。') : null,
    h('p', '转化后无法更换客户或重复转化，后续由场景卡片维护流程。'),
    gaps.length
      ? h(
          'p',
          { style: 'color:#985602;margin-top:8px' },
          gaps.join('，') + '。可继续转化，请在实施前与客户确认。',
        )
      : null,
  ])
}

async function change(row, action) {
  const name = row.positionName
  const prompts = {
    convert: ['转为场景卡片', '转化', action === 'convert' && previewConversion(row)],
    reopen: ['重新评估', '重新评估', '该记录将回到「候选中」，原放弃原因将留在评估记录中。'],
    delete: [
      '删除候选场景',
      '删除',
      row.sceneId
        ? '记录将移至「已删除」。已关联的场景卡片、项目计划和评测记录会保留，恢复前无法提交验收。'
        : '记录将移至「已删除」，不再计入客户的候选数量。可随时恢复至原状态。',
    ],
    restore: ['恢复候选场景', '恢复', '保留原来的状态及交付关联，恢复后可在原状态分组中查看。'],
  }
  const [title, verb, message] = prompts[action]
  const confirmed = await ElMessageBox.confirm(message, title + '「' + name + '」？', {
    confirmButtonText: '确认' + verb,
    cancelButtonText: '取消',
    type: action === 'delete' ? 'warning' : 'info',
    confirmButtonClass: action === 'delete' ? 'el-button--danger' : '',
  }).then(
    () => true,
    () => false,
  )
  if (!confirmed) return
  const result = await store.run(
    'candidate.' + action,
    { id: row.id },
    '已' + verb + '候选场景「' + name + '」',
  )
  if (!result) return
  if (action === 'convert') router.push('/scenes/' + result)
  if (action === 'delete' && route.params.id) router.replace(backUrl.value)
}

async function abandon(row) {
  await ElMessageBox.prompt('请说明暂不推进「' + row.positionName + '」的原因。', '放弃候选', {
    inputType: 'textarea',
    inputPlaceholder: '例如数据暂不可用、客户需求已变更',
    closeOnClickModal: false,
    beforeClose: async (action, dialog, done) => {
      if (dialog.confirmButtonLoading) return
      if (action !== 'confirm') return done()
      dialog.confirmButtonLoading = true
      const saved = await store.run(
        'candidate.abandon',
        { id: row.id, reason: dialog.inputValue },
        '已放弃候选场景「' + row.positionName + '」',
      )
      dialog.confirmButtonLoading = false
      if (saved) done()
    },
    confirmButtonText: '确认放弃',
    cancelButtonText: '取消',
    inputValidator: (value) => {
      if (!value?.trim()) return '请填写放弃原因'
      return value.trim().length <= 500 || '放弃原因最多填写 500 个字符'
    },
  }).catch(() => null)
}
</script>

<template>
  <div v-if="!route.params.id">
    <div class="page-head">
      <div>
        <el-button v-if="origin" class="back" link :icon="ArrowLeft" @click="router.push(backUrl)">{{
          origin.label
        }}</el-button>
        <h1>场景候选池</h1>
        <p>记录一线业务痛点，结合数据条件和预期价值选择试点岗位。</p>
      </div>
      <el-button type="primary" :icon="Plus" @click="createCandidate">新建候选场景</el-button>
    </div>
    <section class="panel">
      <el-tabs v-model="tab" class="candidate-tabs">
        <el-tab-pane v-for="value in tabs" :key="value" :name="value">
          <template #label
            >{{ value
            }}<span class="tab-count">{{ filtered.filter((c) => matchTab(c, value)).length }}</span></template
          >
        </el-tab-pane>
      </el-tabs>
      <div class="toolbar">
        <el-input
          v-model="q.keyword"
          clearable
          :prefix-icon="Search"
          placeholder="搜索岗位、客户、事项、痛点或提出人"
          style="width: 310px"
        />
        <el-select v-model="q.customerId" clearable filterable placeholder="全部客户" style="width: 196px">
          <el-option v-for="c in store.db.customers" :key="c.id" :label="customerLabel(c.id)" :value="c.id" />
        </el-select>
        <el-select v-model="q.priority" clearable placeholder="全部优先级" style="width: 132px">
          <el-option v-for="p in priorities" :key="p" :value="p" />
        </el-select>
        <el-select v-model="q.dataReady" clearable placeholder="全部数据条件" style="width: 148px">
          <el-option v-for="item in readiness" :key="item" :value="item" />
        </el-select>
        <el-button v-if="filtering || tab !== '全部'" :icon="RotateCcw" @click="clearFilters">重置</el-button>
      </div>
      <DiscoveryTable :rows="rows" :empty="emptyText">
        <el-table-column label="应用岗位 / 所属客户" min-width="196">
          <template #default="{ row }">
            <button class="record-name" type="button" :title="row.positionName" @click="details(row)">
              {{ row.positionName }}
            </button>
            <span class="record-note" :title="customerLabel(row.customerId)">{{
              customerLabel(row.customerId)
            }}</span>
          </template>
        </el-table-column>
        <el-table-column label="工作事项与痛点" min-width="162">
          <template #default="{ row }">
            <span>{{ row.workItems.length }} 项</span>
            <span class="record-note" :title="row.workItems[0]?.pain || row.workItems[0]?.item">{{
              row.workItems[0]?.pain || row.workItems[0]?.item
            }}</span>
          </template>
        </el-table-column>
        <el-table-column label="优先级" width="76">
          <template #default="{ row }"
            ><span class="priority" :data-level="row.priority">{{ row.priority || '中' }}</span></template
          >
        </el-table-column>
        <el-table-column label="数据条件" width="90">
          <template #default="{ row }">{{ row.dataReady || '待确认' }}</template>
        </el-table-column>
        <el-table-column label="提出人 / 日期" width="120">
          <template #default="{ row }">
            <div class="person" :title="row.proposer.name">{{ row.proposer.name }}</div>
            <span class="record-note">{{ row.proposedAt }}</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="98">
          <template #default="{ row }"><DiscoveryStatus :status="row.status" /></template>
        </el-table-column>
        <el-table-column :label="tab === '已删除' ? '删除日期' : '更新日期'" width="109">
          <template #default="{ row }">{{ dateTime(row.deletedAt || row.updatedAt).slice(0, 10) }}</template>
        </el-table-column>
        <el-table-column label="操作" fixed="right" :width="tab === '已删除' ? 70 : 185">
          <template #default="{ row }">
            <el-button
              v-if="row.deletedAt"
              link
              type="primary"
              :disabled="store.busy"
              @click="change(row, 'restore')"
              >恢复</el-button
            >
            <template v-else>
              <el-button v-if="row.sceneId" link type="primary" @click="router.push('/scenes/' + row.sceneId)"
                >场景卡片</el-button
              >
              <el-button
                v-else-if="row.status === '已放弃'"
                link
                type="primary"
                :disabled="store.busy"
                @click="change(row, 'reopen')"
                >重新评估</el-button
              >
              <el-button v-else-if="!hasCustomer(row.customerId)" link type="primary" @click="details(row)"
                >查看详情</el-button
              >
              <el-button v-else link type="primary" :disabled="store.busy" @click="change(row, 'convert')"
                >转化</el-button
              >
              <el-button v-if="isLocked(row)" link type="primary" @click="details(row)">查看详情</el-button>
              <template v-else>
                <el-button link type="primary" @click="editor.open('candidate', row)">编辑</el-button>
                <el-button link type="danger" :disabled="store.busy" @click="change(row, 'delete')"
                  >删除</el-button
                >
              </template>
            </template>
          </template>
        </el-table-column>
        <template #empty>
          <el-button v-if="filtering" @click="clearFilters">清除筛选</el-button>
          <el-button v-else-if="tab === '全部' || tab === '候选中'" type="primary" @click="createCandidate"
            >新建候选场景</el-button
          >
          <el-button v-else @click="clearFilters">查看全部候选</el-button>
        </template>
      </DiscoveryTable>
    </section>
  </div>
  <div v-else-if="current">
    <div class="page-head">
      <div>
        <el-button class="back" link :icon="ArrowLeft" @click="router.push(backUrl)">{{
          origin?.label || '场景候选池'
        }}</el-button>
        <h1>
          {{ current.positionName }} <DiscoveryStatus :status="current.status" />
          <el-tag v-if="current.deletedAt" type="info">已删除</el-tag>
        </h1>
        <p>
          {{ current.deletedAt ? '删除于' : '更新于' }} {{ dateTime(current.deletedAt || current.updatedAt) }}
        </p>
      </div>
      <div v-if="current.deletedAt" class="actions">
        <el-button v-if="current.sceneId" @click="router.push(cardUrl)">查看场景卡片</el-button>
        <el-button type="primary" :disabled="store.busy" @click="change(current, 'restore')"
          >恢复候选场景</el-button
        >
      </div>
      <div v-else class="actions">
        <template v-if="!isLocked(current)">
          <el-button :disabled="store.busy" @click="change(current, 'delete')">删除</el-button>
          <el-button :icon="Pencil" @click="editor.open('candidate', current)">编辑</el-button>
        </template>
        <template v-if="current.status === '候选中'">
          <el-button :disabled="store.busy" @click="abandon(current)">放弃候选</el-button>
          <el-button
            type="primary"
            :disabled="store.busy || !hasCustomer(current.customerId)"
            @click="change(current, 'convert')"
          >
            转为场景卡片<ArrowRight :size="16" style="margin-left: 6px" />
          </el-button>
        </template>
        <el-button v-else-if="current.sceneId" type="primary" @click="router.push(cardUrl)"
          >查看场景卡片</el-button
        >
        <el-button v-else type="primary" :disabled="store.busy" @click="change(current, 'reopen')"
          >重新评估</el-button
        >
      </div>
    </div>
    <div class="stack">
      <el-alert
        v-if="current.deletedAt"
        type="warning"
        :closable="false"
        show-icon
        title="该候选场景已删除，恢复后将回到原状态。"
      />
      <el-alert
        v-if="customer?.deletedAt"
        title="所属客户已删除"
        :closable="false"
        type="warning"
        show-icon
        :description="
          current.deletedAt
            ? '恢复候选场景不会自动恢复所属客户，请分别处理。'
            : current.sceneId
              ? '在客户管理中恢复该客户后，方可提交或通过验收。'
              : '请先恢复原客户，或编辑候选场景并重新选择客户。'
        "
      />
      <el-alert
        v-if="isLocked(current)"
        :closable="false"
        type="info"
        show-icon
        title="关联场景待验收或已验收，来源信息已锁定。"
      />
      <el-alert
        v-if="current.status === '已放弃'"
        :closable="false"
        type="warning"
        show-icon
        title="放弃原因"
        :description="current.abandonReason"
      />
      <section class="panel">
        <div class="panel-title"><h2>需求来源与目标</h2></div>
        <DiscoveryInfo :entries="overview">
          <template #所属客户>
            <RouterLink v-if="customer" class="link" :to="link('/customers/' + customer.id)">{{
              customerLabel(current.customerId)
            }}</RouterLink>
            <span v-else>{{ customerLabel(current.customerId) }}</span>
          </template>
        </DiscoveryInfo>
      </section>
      <section class="panel">
        <div class="panel-title">
          <h2>工作事项与痛点（{{ current.workItems.length }}）</h2>
        </div>
        <el-table :data="current.workItems" class="items">
          <el-table-column type="index" width="46" label="#" />
          <el-table-column label="工作事项" prop="item" min-width="150" />
          <el-table-column label="当前痛点" min-width="190"
            ><template #default="{ row }">{{ row.pain || '—' }}</template></el-table-column
          >
          <el-table-column label="对应方案" min-width="190"
            ><template #default="{ row }">{{ row.plan || '—' }}</template></el-table-column
          >
        </el-table>
      </section>
      <section class="panel">
        <div class="panel-title"><h2>方案与调研材料</h2></div>
        <DiscoveryInfo
          :entries="[
            ['需要的解决方案', current.solutionNeed, true],
            ['流程图'],
            ['交流记录'],
            ['其他信息', current.otherInfo, true],
          ]"
        >
          <template #流程图><DeliveryFiles :model-value="current.flowCharts" disabled /></template>
          <template #交流记录><DeliveryFiles :model-value="current.commFiles" disabled /></template>
        </DiscoveryInfo>
      </section>
      <section v-if="current.decisions?.length" class="panel">
        <div class="panel-title"><h2>评估记录</h2></div>
        <div v-for="(event, i) in current.decisions" :key="i" class="decision">
          <span class="muted">{{ dateTime(event.at) }}</span>
          <strong>{{ event.label }}</strong>
          <span v-if="event.reason"
            >{{ event.label === '重新评估' ? '原放弃原因 · ' : '' }}{{ event.reason }}</span
          >
        </div>
      </section>
    </div>
  </div>
  <el-empty v-else description="候选场景不存在">
    <el-button @click="router.replace(backUrl)">返回{{ origin?.label || '场景候选池' }}</el-button>
  </el-empty>
  <DiscoveryEditor ref="editor" @saved="saved" />
</template>

<style scoped>
.decision {
  display: flex;
  gap: 8px 18px;
  flex-wrap: wrap;
  padding: 10px 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.decision + .decision {
  border-top: 1px solid var(--line);
}
.tab-count {
  margin-left: 6px;
  color: var(--muted);
  font-size: 12px;
}
.candidate-tabs :deep(.el-tabs__header) {
  margin-bottom: 18px;
}
.candidate-tabs :deep(.el-tabs__nav-wrap::after) {
  height: 1px;
}
.candidate-tabs :deep(.is-active .tab-count) {
  color: inherit;
}
.priority {
  display: inline-flex;
  align-items: center;
  gap: 7px;
}
.priority::before {
  content: '';
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #eaa53b;
}
.priority[data-level='高']::before {
  background: #e66d5f;
}
.priority[data-level='低']::before {
  background: #859fc0;
}
.person {
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
.items :deep(.cell) {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.back {
  margin-bottom: 10px;
}
h1 {
  overflow-wrap: anywhere;
}
h1 .el-tag {
  vertical-align: middle;
}
.toolbar .el-input {
  max-width: 100%;
}
</style>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import { ArrowLeft, Pencil, Plus, RotateCcw, Search } from 'lucide-vue-next'
import { useWorkspace } from '../stores/workspace.js'
import { dateTime } from '../api/common.js'
import DiscoveryEditor from '../components/DiscoveryEditor.vue'
import DiscoveryInfo from '../components/DiscoveryInfo.vue'
import DiscoveryStatus from '../components/DiscoveryStatus.vue'
import DiscoveryTable, { useDiscoveryNavigation } from '../components/DiscoveryTable.vue'

const store = useWorkspace()
const router = useRouter()
const route = useRoute()
const editor = ref()
const { origin, link, updateList, criterion } = useDiscoveryNavigation()
const backUrl = computed(() => origin.value?.url || '/customers')
const keyword = criterion('keyword')
const province = criterion('province')
const trash = computed({
  get: () => route.query.deleted === '1',
  set: (value) => updateList({ deleted: value ? '1' : undefined }),
})
const customer = computed(() => store.db.customers.find((c) => c.id === route.params.id))
const byUpdated = (a, b) => b.updatedAt.localeCompare(a.updatedAt)
const customers = computed(() => store.db.customers.filter((c) => !!c.deletedAt === trash.value))
const provinces = computed(() => [...new Set(store.db.customers.map((c) => c.region[0]))])
const rows = computed(() => {
  const search = keyword.value.trim().toLowerCase()
  return customers.value
    .filter((c) => {
      if (province.value && c.region[0] !== province.value) return false
      return [
        c.fullName,
        c.iflytekSales,
        c.iflytekConsultant,
        c.mainBusiness,
        ...c.contacts.flatMap((n) => [n.name, n.dept]),
      ].some((v) => v?.toLowerCase().includes(search))
    })
    .sort(byUpdated)
})
const candidateMap = computed(() => {
  const map = new Map()
  const active = store.db.candidates.filter((c) => !c.deletedAt).sort(byUpdated)
  for (const c of active) {
    if (!map.has(c.customerId)) map.set(c.customerId, [])
    map.get(c.customerId).push(c)
  }
  return map
})
const related = computed(() => candidateMap.value.get(customer.value?.id) || [])
const firstContact = (c) => {
  const first = c.contacts[0]
  if (!first) return '—'
  return (
    first.name +
    (first.dept ? '（' + first.dept + '）' : '') +
    (c.contacts.length > 1 ? ' 等 ' + c.contacts.length + ' 人' : '')
  )
}
const info = computed(() => {
  const c = customer.value
  return [
    ['所在省市', c.region.join(' / ')],
    ['客户对接人', c.contacts.map((p) => [p.name, p.dept].filter(Boolean).join(' · ')).join('\n')],
    ['讯飞销售', c.iflytekSales],
    ['讯飞咨询', c.iflytekConsultant],
    ['主营业务', c.mainBusiness, true],
    ['内部部门划分', c.departments],
    ['最近一年经营情况' + (c.bizYear ? '（' + c.bizYear + '）' : ''), c.bizStatus],
    ['与讯飞的历史合作情况', c.iflytekHistory],
    ['其他备注', c.remark],
  ]
})

function clearFilters() {
  updateList({ keyword: undefined, province: undefined })
}
async function quickCreate() {
  if (route.query.create !== '1' || route.params.id) return
  await updateList({ create: undefined })
  editor.value?.open('customer')
}
onMounted(quickCreate)
watch(() => route.query.create, quickCreate)

function saved({ kind, id, created }) {
  if (!created) return
  router.push(link(kind === 'customer' ? '/customers/' + id : '/candidates/' + id))
}

async function toggleDelete(row) {
  const restore = !!row.deletedAt
  const conflict = restore && store.db.customers.find((c) => !c.deletedAt && c.fullName === row.fullName)
  if (conflict) {
    const inspect = await ElMessageBox.confirm(
      '已有在册客户「' +
        row.fullName +
        '」。请核对两份档案，确认在册名称无误后再决定是否更名。恢复不会合并档案。',
      '同名客户无法恢复',
      { confirmButtonText: '查看在册档案', cancelButtonText: '取消', type: 'warning' },
    ).then(
      () => true,
      () => false,
    )
    if (inspect) router.push(link('/customers/' + conflict.id))
    return
  }
  const label = restore ? '恢复' : '删除'
  const count = candidateMap.value.get(row.id)?.length || 0
  const cards = store.db.scenes.filter((s) => s.customerId === row.id).length
  const note = restore
    ? '恢复后可再次新增和转化候选场景。已删除的候选场景需要单独恢复。'
    : `将保留 ${count} 条未删除的候选场景和 ${cards} 张场景卡片。恢复前不能为该客户新增或转化候选，也不能提交或通过验收。可在「已删除」中恢复。`
  const confirmed = await ElMessageBox.confirm(note, label + '客户「' + row.fullName + '」？', {
    confirmButtonText: '确认' + label,
    cancelButtonText: '取消',
    type: restore ? 'info' : 'warning',
    confirmButtonClass: restore ? '' : 'el-button--danger',
  }).then(
    () => true,
    () => false,
  )
  if (!confirmed) return
  const action = restore ? 'customer.restore' : 'customer.delete'
  const result = await store.run(action, { id: row.id }, '已' + label + '客户「' + row.fullName + '」')
  if (!result) return
  if (!restore && route.params.id === row.id) router.replace(backUrl.value)
}
</script>

<template>
  <div v-if="!route.params.id">
    <div class="page-head">
      <div>
        <h1>客户管理</h1>
        <p>维护客户档案、业务背景与对接人，跟进各单位提出的场景。</p>
      </div>
      <el-button type="primary" :icon="Plus" @click="editor.open('customer')">新建客户</el-button>
    </div>
    <section class="panel">
      <div class="toolbar">
        <el-input
          v-model="keyword"
          :prefix-icon="Search"
          clearable
          placeholder="搜索客户、主营业务、对接人或负责人"
          style="width: 318px"
        />
        <el-select v-model="province" clearable placeholder="全部省份" style="width: 170px">
          <el-option v-for="item in provinces" :key="item" :value="item" />
        </el-select>
        <el-button v-if="keyword || province" :icon="RotateCcw" @click="clearFilters">重置</el-button>
        <el-radio-group v-model="trash" class="switch">
          <el-radio-button :value="false">在册客户</el-radio-button>
          <el-radio-button :value="true">已删除</el-radio-button>
        </el-radio-group>
      </div>
      <DiscoveryTable
        :rows="rows"
        :empty="
          keyword || province
            ? '没有符合筛选条件的客户'
            : trash
              ? '暂无已删除客户'
              : '暂无客户，请先建立客户档案'
        "
      >
        <el-table-column label="客户全称 / 主营业务" min-width="212">
          <template #default="{ row }">
            <button
              type="button"
              class="record-name"
              :title="row.fullName"
              @click="router.push(link('/customers/' + row.id))"
            >
              {{ row.fullName }}
            </button>
            <span class="record-note" :title="row.mainBusiness">{{
              row.mainBusiness || '未填写主营业务'
            }}</span>
          </template>
        </el-table-column>
        <el-table-column label="所在省市" min-width="138" show-overflow-tooltip>
          <template #default="{ row }">{{ row.region.join(' / ') }}</template>
        </el-table-column>
        <el-table-column label="客户对接人" min-width="132" show-overflow-tooltip>
          <template #default="{ row }">{{ firstContact(row) }}</template>
        </el-table-column>
        <el-table-column label="销售 / 咨询" min-width="114" show-overflow-tooltip>
          <template #default="{ row }"
            >{{ row.iflytekSales || '—' }} / {{ row.iflytekConsultant || '—' }}</template
          >
        </el-table-column>
        <el-table-column label="候选场景" width="90" align="center">
          <template #default="{ row }">
            <RouterLink
              v-if="candidateMap.get(row.id)?.length"
              class="link"
              :to="link('/candidates', { customerId: row.id })"
              :title="'查看' + row.fullName + '的候选场景'"
              >{{ candidateMap.get(row.id).length }}</RouterLink
            >
            <span v-else>0</span>
          </template>
        </el-table-column>
        <el-table-column :label="trash ? '删除日期' : '更新日期'" width="111">
          <template #default="{ row }">{{ dateTime(row.deletedAt || row.updatedAt).slice(0, 10) }}</template>
        </el-table-column>
        <el-table-column label="操作" fixed="right" :width="trash ? 74 : 113">
          <template #default="{ row }">
            <el-button v-if="trash" link type="primary" :disabled="store.busy" @click="toggleDelete(row)"
              >恢复</el-button
            >
            <template v-else>
              <el-button link type="primary" @click="editor.open('customer', row)">编辑</el-button>
              <el-button link type="danger" :disabled="store.busy" @click="toggleDelete(row)">删除</el-button>
            </template>
          </template>
        </el-table-column>
        <template #empty>
          <el-button v-if="keyword || province" @click="clearFilters">清除筛选</el-button>
          <el-button v-else-if="!trash" type="primary" @click="editor.open('customer')">新建客户</el-button>
        </template>
      </DiscoveryTable>
    </section>
  </div>
  <div v-else-if="customer">
    <div class="page-head">
      <div>
        <el-button class="back" link :icon="ArrowLeft" @click="router.push(backUrl)">{{
          origin?.label || '客户管理'
        }}</el-button>
        <h1>{{ customer.fullName }} <el-tag v-if="customer.deletedAt" type="info">已删除</el-tag></h1>
        <p>
          {{ customer.deletedAt ? '删除于' : '更新于' }}
          {{ dateTime(customer.deletedAt || customer.updatedAt) }}
        </p>
      </div>
      <el-button
        v-if="customer.deletedAt"
        type="primary"
        :disabled="store.busy"
        @click="toggleDelete(customer)"
        >恢复客户</el-button
      >
      <div class="actions" v-else>
        <el-button :disabled="store.busy" @click="toggleDelete(customer)">删除</el-button>
        <el-button :icon="Pencil" @click="editor.open('customer', customer)">编辑客户</el-button>
        <el-button type="primary" :icon="Plus" @click="editor.open('candidate', null, customer.id, true)"
          >新增候选场景</el-button
        >
      </div>
    </div>
    <div class="stack">
      <el-alert
        v-if="customer.deletedAt"
        type="warning"
        :closable="false"
        show-icon
        title="客户档案已删除，可查阅历史信息。恢复后可继续调研和验收。"
      />
      <section class="panel">
        <div class="panel-title"><h2>客户档案</h2></div>
        <DiscoveryInfo :entries="info" />
      </section>
      <section class="panel">
        <div class="panel-title">
          <h2>候选场景（{{ related.length }}）</h2>
          <RouterLink class="link" :to="link('/candidates', { customerId: customer.id })"
            >在候选池查看</RouterLink
          >
        </div>
        <DiscoveryTable :rows="related" empty="该客户尚未提出候选场景">
          <el-table-column label="应用岗位" min-width="190">
            <template #default="{ row }">
              <button
                type="button"
                class="record-name"
                :title="row.positionName"
                @click="router.push(link('/candidates/' + row.id))"
              >
                {{ row.positionName }}
              </button>
            </template>
          </el-table-column>
          <el-table-column label="提出人" min-width="112" show-overflow-tooltip>
            <template #default="{ row }">{{ row.proposer.name }}</template>
          </el-table-column>
          <el-table-column label="提出日期" prop="proposedAt" width="135" />
          <el-table-column label="状态" width="110">
            <template #default="{ row }"><DiscoveryStatus :status="row.status" /></template>
          </el-table-column>
          <el-table-column label="操作" fixed="right" width="186">
            <template #default="{ row }">
              <el-button v-if="row.sceneId" link type="primary" @click="router.push('/scenes/' + row.sceneId)"
                >场景卡片</el-button
              >
              <el-button link type="primary" @click="router.push(link('/candidates/' + row.id))"
                >查看详情</el-button
              ></template
            >
          </el-table-column>
          <template #empty>
            <el-button
              v-if="!customer.deletedAt"
              type="primary"
              @click="editor.open('candidate', null, customer.id, true)"
              >新增候选场景</el-button
            >
          </template>
        </DiscoveryTable>
      </section>
    </div>
  </div>
  <el-empty v-else description="客户不存在">
    <el-button @click="router.replace(backUrl)">返回{{ origin?.label || '客户管理' }}</el-button>
  </el-empty>
  <DiscoveryEditor ref="editor" @saved="saved" />
</template>

<style scoped>
.switch {
  margin-left: auto;
}
.back {
  margin-bottom: 10px;
}
h1 {
  overflow-wrap: anywhere;
}
@media (max-width: 740px) {
  .switch {
    margin-left: 0;
  }
  .toolbar .el-input {
    max-width: 100%;
  }
}
</style>

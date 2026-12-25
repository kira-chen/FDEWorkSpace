<script setup>
import { ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Search, ArrowRight } from 'lucide-vue-next'
import { projects } from '../api/overview.js'
import { gates } from '../api/scenes.js'
import { dateTime } from '../api/common.js'
import { useWorkspace } from '../stores/workspace.js'
import Stage from './Stage.vue'
import SceneCards from './SceneCards.vue'
const props = defineProps({ acceptance: Boolean })
const store = useWorkspace(),
  route = useRoute()
const router = useRouter(),
  initial = route.query
const keyword = ref(initial.listQ || ''),
  status = ref(initial.listStatus || initial.status || initial.scope || ''),
  customer = ref(initial.listCustomer || ''),
  page = ref(Math.max(1, parseInt(initial.listPage) || 1)),
  size = ref([5, 10, 20, 50].includes(+initial.listSize) ? +initial.listSize : 10)
const list = computed(() =>
  projects(store.db)
    .map((row) =>
      props.acceptance ? { ...row, checkCount: gates(store.db, row.scene).filter((g) => g.ok).length } : row,
    )
    .sort((a, b) => b.scene.updatedAt.localeCompare(a.scene.updatedAt)),
)
const filters = ['方案构建', '发布审核', '应用联调', '效果评测', '待提交', '待验收', '已退回', '已验收']
const rows = computed(() =>
  list.value.filter(
    (r) =>
      [r.name, r.customer, r.scene.owner].some((v) =>
        v.toLowerCase().includes(keyword.value.trim().toLowerCase()),
      ) &&
      (!status.value || (status.value === 'open' ? r.status !== '已验收' : r.status === status.value)) &&
      (!customer.value || customer.value === r.scene.customerId),
  ),
)
watch([keyword, status, customer, size], () => (page.value = 1))
watch(
  [rows, size],
  () => {
    page.value = Math.min(page.value, Math.max(1, Math.ceil(rows.value.length / size.value)))
  },
  { immediate: true },
)
const query = computed(() => ({
  listQ: keyword.value || undefined,
  listCustomer: customer.value || undefined,
  listStatus: status.value || undefined,
  listPage: page.value === 1 ? undefined : String(page.value),
  listSize: size.value === 10 ? undefined : String(size.value),
}))
watch(query, (q) => router.replace({ path: route.path, query: q }), {
  immediate: !!(initial.scope || initial.status),
})
function reset() {
  page.value = 1

  keyword.value = status.value = customer.value = ''
}
const visibleRows = computed(() => rows.value.slice((page.value - 1) * size.value, page.value * size.value))
const emptyText = computed(() =>
  list.value.length ? '暂无符合条件的场景，请调整筛选或重置' : '尚无场景，请先从候选池转化',
)
function acceptanceUrl(row) {
  return { path: '/acceptance/' + row.scene.id, query: query.value }
}
</script>
<template>
  <div class="page-head">
    <div>
      <h1>{{ acceptance ? '交付验收' : '场景卡片' }}</h1>
      <p>
        {{
          acceptance
            ? '核对交付范围、岗位版本和评测结果，记录客户验收意见。'
            : '管理从候选池转化的场景，配置数字员工和上层应用。'
        }}
      </p>
    </div>
    <el-button v-if="!acceptance" type="primary" @click="$router.push('/candidates?status=候选中')"
      >从候选池转化 <ArrowRight :size="15"
    /></el-button>
  </div>
  <section :class="{ panel: acceptance }">
    <div class="toolbar" :class="{ 'card-tools': !acceptance }">
      <el-input
        v-model="keyword"
        clearable
        placeholder="搜索应用岗位、客户、负责人"
        style="width: 260px"
        :prefix-icon="Search"
      />
      <el-select v-model="customer" placeholder="全部客户" clearable filterable style="width: 205px"
        ><el-option
          v-for="c in store.db.customers"
          :key="c.id"
          :label="c.fullName + (c.deletedAt ? '（已删除）' : '')"
          :value="c.id"
      /></el-select>
      <el-select v-model="status" placeholder="全部阶段" clearable style="width: 148px"
        ><el-option label="交付中" value="open" /><el-option v-for="v in filters" :key="v" :value="v"
      /></el-select>
      <el-button @click="reset">重置</el-button>
    </div>
    <el-table v-if="acceptance" :data="visibleRows" :empty-text="emptyText">
      <el-table-column label="应用岗位 / 客户" min-width="225"
        ><template #default="{ row }"
          ><router-link class="link" :to="acceptanceUrl(row)">{{ row.name }}</router-link>
          <p class="muted">{{ row.customer }}</p></template
        ></el-table-column
      >
      <el-table-column label="当前阶段" width="105"
        ><template #default="{ row }"><Stage :value="row.status" /></template
      ></el-table-column>
      <el-table-column label="岗位版本" width="112"
        ><template #default="{ row }"
          >{{ row.scene.position.version }}
          <p class="muted">{{ row.scene.position.status }}</p></template
        ></el-table-column
      >
      <el-table-column label="验收准备" min-width="122"
        ><template #default="{ row }">{{ row.checkCount }} / 5 项就绪</template></el-table-column
      >
      <el-table-column prop="scene.owner" label="负责人" width="91" />
      <el-table-column label="更新时间" min-width="156"
        ><template #default="{ row }">{{ dateTime(row.scene.updatedAt) }}</template></el-table-column
      >
      <el-table-column label="操作" fixed="right" :width="112">
        <template #default="{ row }">
          <router-link class="link" :to="acceptanceUrl(row)">查看验收</router-link>
        </template>
      </el-table-column>
    </el-table>
    <SceneCards v-else-if="visibleRows.length" :rows="visibleRows" :query="query" />
    <el-empty v-else class="panel" :description="emptyText">
      <el-button v-if="list.length" @click="reset">清空筛选</el-button>
      <el-button v-else type="primary" @click="$router.push('/candidates?status=候选中')"
        >从候选池转化</el-button
      >
    </el-empty>
    <div class="pager">
      <el-pagination
        background
        layout="total, sizes, prev, pager, next, jumper"
        v-model:page-size="size"
        :page-sizes="[5, 10, 20, 50]"
        v-model:current-page="page"
        :total="rows.length"
      />
    </div>
  </section>
</template>

<style scoped>
.card-tools {
  margin: 0 0 18px;
}
.card-tools :deep(.el-select),
.card-tools :deep(.el-input) {
  max-width: 100%;
}
@media (max-width: 590px) {
  .card-tools :deep(.el-input) {
    width: 100% !important;
  }
  .card-tools :deep(.el-select) {
    flex: 1;
    min-width: 100px;
  }
}
</style>

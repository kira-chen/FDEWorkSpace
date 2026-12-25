<script>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

const validOrigin = (value) =>
  typeof value === 'string' && /^\/((customers|candidates)(\/[\w-]+)?|scenes\/[\w-]+)(\?|$)/.test(value)

// 限定可返回的业务页面，避免用户反复打开同一关联档案时不断叠加来源。
export function useDiscoveryNavigation() {
  const router = useRouter()
  const route = useRoute()
  const origin = computed(() => {
    const target = route.query.from
    if (!validOrigin(target)) return null
    const resolved = router.resolve(target)
    return {
      path: resolved.path,
      url: resolved.fullPath,
      label: resolved.path.startsWith('/scenes/')
        ? '场景卡片'
        : resolved.path.startsWith('/customers')
          ? resolved.params.id
            ? '客户详情'
            : '客户管理'
          : resolved.params.id
            ? '候选详情'
            : '场景候选池',
    }
  })

  function link(path, query = {}) {
    let ancestor = origin.value?.url
    while (validOrigin(ancestor)) {
      const previous = router.resolve(ancestor)
      if (path === previous.path && Object.entries(query).every(([k, v]) => previous.query[k] === v))
        return previous.fullPath
      ancestor = previous.query.from
    }
    return { path, query: { ...query, from: route.fullPath } }
  }

  function updateList(changes) {
    return router.replace({ path: route.path, query: { ...route.query, page: undefined, ...changes } })
  }

  function criterion(key, valid = () => true, fallback = '') {
    return computed({
      get: () =>
        typeof route.query[key] === 'string' && valid(route.query[key]) ? route.query[key] : fallback,
      set: (value) => updateList({ [key]: value && value !== fallback ? value : undefined }),
    })
  }
  return { origin, link, updateList, criterion }
}
</script>

<script setup>
import { watch } from 'vue'

const props = defineProps({ rows: { type: Array, required: true }, empty: String })
const { updateList } = useDiscoveryNavigation()
const route = useRoute()
const sizes = [5, 10, 20, 50]
const size = computed(() => (sizes.includes(Number(route.query.size)) ? Number(route.query.size) : 10))
const requestedPage = computed(() => Math.max(1, Math.floor(Number(route.query.page)) || 1))
const page = computed(() => Math.min(requestedPage.value, Math.ceil(props.rows.length / size.value) || 1))
watch(page, (value) => {
  if (value !== requestedPage.value) updateList({ page: value === 1 ? undefined : value })
})
const items = computed(() => props.rows.slice((page.value - 1) * size.value, page.value * size.value))
</script>

<template>
  <el-table :data="items" row-key="id" class="discovery-table">
    <slot />
    <template #empty>
      <el-empty :image-size="80" :description="empty">
        <slot name="empty" />
      </el-empty>
    </template>
  </el-table>
  <div v-if="rows.length" class="pager">
    <el-pagination
      :current-page="page"
      @current-change="(p) => updateList({ page: p === 1 ? undefined : p })"
      :page-size="size"
      @size-change="(n) => updateList({ size: n === 10 ? undefined : n })"
      :total="rows.length"
      :page-sizes="sizes"
      layout="total, sizes, prev, pager, next, jumper"
      :pager-count="5"
      background
    />
  </div>
</template>

<style scoped>
.discovery-table :deep(.record-name) {
  display: block;
  max-width: 100%;
  font: inherit;
  color: var(--primary);
  cursor: pointer;
  text-align: left;
  border: 0;
  background: none;
  padding: 0;
  font-weight: 550;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.discovery-table :deep(.record-name:hover) {
  text-decoration: underline;
}
.discovery-table :deep(.record-note) {
  display: block;
  color: var(--muted);
  font-size: 12px;
  margin-top: 2px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.pager .el-pagination {
  flex-wrap: wrap;
  row-gap: 8px;
}
@media (max-width: 640px) {
  .pager {
    justify-content: flex-start;
  }
  .pager :deep(.el-pagination__sizes) {
    margin: 0;
  }
}
</style>

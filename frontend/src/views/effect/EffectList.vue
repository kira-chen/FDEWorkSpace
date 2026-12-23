<!-- 成效分析列表：已建评测的 Skill 一行（PRD 00 占位 /effects，字段自定义见本模块设计） -->
<template>
  <div class="page-card list-page">
    <div class="page-head"><h2 class="page-title">成效分析</h2></div>
    <el-table v-loading="loading" :data="pageRows" border>
      <el-table-column label="应用岗位" min-width="220" show-overflow-tooltip><template #default="{ row }">{{ row.sceneRef?.name || '—' }}</template></el-table-column>
      <el-table-column label="所属客户" min-width="160" show-overflow-tooltip><template #default="{ row }">{{ row.customerRef?.name || '—' }}</template></el-table-column>
      <el-table-column prop="caseCount" label="用例数" width="80" align="center" class-name="col-nowrap" />
      <el-table-column prop="roundCount" label="轮次数" width="80" align="center" class-name="col-nowrap" />
      <el-table-column label="最新准确率" width="110" align="center" class-name="col-nowrap">
        <template #default="{ row }">{{ fmtAccuracy(row.latestAccuracy) }}</template>
      </el-table-column>
      <el-table-column label="更新时间" width="150" class-name="col-nowrap">
        <template #default="{ row }">{{ fmtTime(row.updatedAt) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="150" fixed="right">
        <template #default="{ row }"><el-button link type="primary" @click="$router.push(`/effects/${row.id}`)">查看</el-button><el-button link type="primary" @click="$router.push({ path: `/effects/${row.id}`, query: { mode: 'edit' } })">编辑</el-button></template>
      </el-table-column>
      <template #empty><el-empty description="暂无岗位评测" /></template>
    </el-table>
    <ListPagination v-model:page="page" :total="rows.length" :page-size="pageSize" />
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import ListPagination from '@/components/ListPagination.vue'
import { usePager } from '@/utils/usePager'
import { fetchEvaluations } from '@/api/evaluation'
import { fmtTime } from '@/utils/format'

const rows = ref([])
const loading = ref(false)
const { page, pageSize, pageRows } = usePager(rows)
const fmtAccuracy = (v) => (v === null || v === undefined ? '—' : `${Math.round(v * 100)}%`)

onMounted(async () => {
  loading.value = true
  rows.value = await fetchEvaluations()
  loading.value = false
})
</script>

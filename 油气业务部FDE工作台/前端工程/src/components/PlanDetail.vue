<script setup>
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Flag, TriangleAlert } from 'lucide-vue-next'
import { useWorkspace } from '../stores/workspace.js'
import { locked } from '../api/common.js'
import { planStats } from '../api/plans.js'
import ProjectHead from './ProjectHead.vue'
import PlanStandards from './PlanStandards.vue'
import PlanMembers from './PlanMembers.vue'
import PlanTasks from './PlanTasks.vue'

const props = defineProps({ listQuery: Object, plan: Object, scene: Object, date: String })
const store = useWorkspace()
const route = useRoute()
const router = useRouter()
const tab = computed({
  get: () => (['members', 'standards'].includes(route.query.tab) ? route.query.tab : 'tasks'),
  set: (value) => router.replace({ query: { ...route.query, tab: value === 'tasks' ? undefined : value } }),
})
const tasks = ref()
const readonly = computed(() => locked(store.db, props.scene.id))
const stats = computed(() => planStats(props.plan, props.date))
const riskQuery = ['risks', 'overdue', 'blocked'].includes(route.query.risk) ? route.query.risk : ''

function filterTasks(filter, memberId) {
  tab.value = 'tasks'
  tasks.value?.filterBy(filter, memberId)
}
</script>

<template>
  <ProjectHead :scene="scene" :list-query="listQuery" />
  <div class="stack">
    <el-alert
      v-if="readonly"
      type="info"
      :closable="false"
      show-icon
      :title="'场景' + scene.acceptance.status + '，项目计划已锁定，可查看任务详情。'"
    />
    <section class="panel">
      <div class="overview">
        <button class="metric metric-button first" @click="filterTasks('open')">
          <div class="summary-label">任务完成进度</div>
          <div class="large">
            {{ stats.percent }}%
            <small
              >已完成 {{ stats.done }} / {{ stats.total }} 项 · 剩余 {{ stats.total - stats.done }} 项</small
            >
          </div>
          <el-progress
            :percentage="stats.percent"
            :show-text="false"
            :stroke-width="6"
            :color="stats.percent === 100 ? '#199b75' : 'var(--primary)'"
          />
        </button>
        <button class="metric metric-button" @click="filterTasks('risks')">
          <span class="summary-label"><TriangleAlert :size="15" /> 风险任务</span>
          <span class="large" :class="{ red: stats.risks }">{{ stats.risks }}<small>项</small></span>
          <span class="aside-note">{{ stats.overdue }} 项逾期 · {{ stats.blocked }} 项阻塞</span>
        </button>
        <button class="metric metric-button" @click="filterTasks('milestone')">
          <span class="summary-label"><Flag :size="15" /> 下一里程碑</span>
          <span class="milestone">{{ stats.next?.name || '暂无待完成里程碑' }}</span>
          <span class="aside-note" :class="{ red: stats.next && stats.next.end < date }">
            {{ stats.next ? '计划于 ' + stats.next.end + ' 完成' : '查看全部里程碑' }}
          </span>
        </button>
      </div>
    </section>
    <section class="panel">
      <el-tabs v-model="tab" class="detail-tabs">
        <el-tab-pane name="tasks" :label="'项目任务（' + plan.tasks.length + '）'">
          <PlanTasks
            ref="tasks"
            :plan="plan"
            :date="date"
            :readonly="readonly"
            :initial-filter="riskQuery"
            @members="tab = 'members'"
          />
        </el-tab-pane>
        <el-tab-pane name="members" :label="'项目成员（' + plan.members.length + '）'">
          <PlanMembers :plan="plan" :readonly="readonly" @show-tasks="(id) => filterTasks('', id)" />
        </el-tab-pane>
        <el-tab-pane name="standards" label="验收标准">
          <div class="criteria">
            <div class="panel-title">
              <h2>评测准确率 ≥ {{ scene.threshold }}%</h2>
              <router-link class="link" :to="'/scenes/' + scene.id + '?tab=criteria'">{{
                readonly ? '查看验收约定' : '前往场景卡片维护约定'
              }}</router-link>
            </div>
            <p>{{ scene.criteria || '暂无验收说明' }}</p>
          </div>
          <PlanStandards :plan="plan" :scene="scene" />
        </el-tab-pane>
      </el-tabs>
    </section>
  </div>
</template>

<style scoped>
.overview {
  display: grid;
  grid-template-columns: 1fr 0.85fr 1.35fr;
  gap: 26px;
}
.metric {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: stretch;
  gap: 5px;
  min-width: 0;
}
.metric-button {
  background: transparent;
  font: inherit;
  border: none;
  padding: 0 0 0 26px;
  border-left: 1px solid var(--line);
  color: inherit;
  cursor: pointer;
  text-align: left;
}
.metric-button.first {
  border: 0;
  padding: 0;
}
.metric-button:hover .summary-label {
  color: var(--primary);
}
.summary-label,
.aside-note {
  color: var(--muted);
  font-size: 13px;
}
.summary-label {
  display: flex;
  align-items: center;
  gap: 6px;
}
.large {
  font-size: 25px;
  font-weight: 650;
  line-height: 1.3;
}
.large small {
  font-weight: 400;
  color: var(--muted);
  font-size: 13px;
  margin-left: 6px;
}
.milestone {
  line-height: 1.45;
  font-weight: 600;
  overflow-wrap: anywhere;
  font-size: 16px;
}
.red {
  color: #c94140;
}
.criteria {
  border-bottom: 1px solid var(--line);
  padding-bottom: 15px;
  margin-bottom: 16px;
}
.criteria p {
  margin: 10px 0 0;
  line-height: 1.75;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.detail-tabs :deep(.el-tabs__header) {
  margin-bottom: 18px;
}
@media (max-width: 760px) {
  .overview {
    grid-template-columns: 1fr 1fr;
    gap: 15px;
  }
  .metric:first-child {
    grid-column: 1 / -1;
  }
  .metric:nth-child(2) {
    border-left: 0;
    padding: 0;
  }
  .metric:nth-child(3) {
    padding-left: 15px;
  }
}
</style>

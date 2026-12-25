<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useWorkspace } from '../stores/workspace.js'
import { inbox, projects } from '../api/overview.js'
import { dateTime } from '../api/common.js'
import {
  Building2,
  Layers3,
  PanelsTopLeft,
  ClipboardCheck,
  Plus,
  ArrowRight,
  ChevronRight,
  CalendarDays,
  RadioTower,
  ChartSpline,
  Factory,
  Files,
  Waypoints,
  BookOpenText,
  TriangleAlert,
  Clock3,
} from 'lucide-vue-next'
import Stage from '../components/Stage.vue'
const historyOpen = ref(false),
  search = ref('')
const logs = computed(() =>
  store.db.logs.filter((v) =>
    (v.title + dateTime(v.at)).toLowerCase().includes(search.value.trim().toLowerCase()),
  ),
)
function openHistory() {
  search.value = ''
  historyOpen.value = true
}
const store = useWorkspace()
const rows = computed(() =>
  projects(store.db).sort((a, b) => b.scene.updatedAt.localeCompare(a.scene.updatedAt)),
)
const riskCount = computed(() => rows.value.filter((r) => r.risks).length)
const tasks = computed(() => inbox(store.db))
const stats = computed(() => {
  const active = store.db.candidates.filter((c) => !c.deletedAt)
  return [
    [
      '客户总数',
      store.db.customers.filter((c) => !c.deletedAt).length,
      Building2,
      '/customers',
      'blue',
      '家',
    ],
    [
      '候选场景',
      active.filter((c) => c.status === '候选中').length,
      Layers3,
      '/candidates?status=候选中',
      'purple',
      '个',
    ],
    [
      '交付中项目',
      rows.value.filter((r) => r.status !== '已验收').length,
      PanelsTopLeft,
      '/scenes?scope=open',
      'teal',
      '个',
    ],
    [
      '已验收项目',
      rows.value.filter((r) => r.status === '已验收').length,
      ClipboardCheck,
      '/acceptance?status=已验收',
      'orange',
      '个',
    ],
  ]
})
const date = ref(new Date())
let timer
onMounted(() => {
  timer = setInterval(() => {
    date.value = new Date()
  }, 60000)
})
onBeforeUnmount(() => clearInterval(timer))
const day = computed(() =>
  date.value.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }),
)
const greeting = computed(() =>
  date.value.getHours() < 6
    ? '夜深了'
    : date.value.getHours() < 12
      ? '上午好'
      : date.value.getHours() < 18
        ? '下午好'
        : '晚上好',
)
const icons = [RadioTower, ChartSpline, Factory, Files, Waypoints, BookOpenText]
</script>
<template>
  <div class="home stack">
    <section class="welcome">
      <div><CalendarDays :size="15" /> {{ day }}</div>
      <h1>{{ greeting }}，林知远</h1>
      <p>
        你有 <strong>{{ tasks.length }}</strong> 项待办，<strong>{{ stats[2][1] }}</strong> 个项目正在交付中
      </p>
      <div class="actions">
        <el-button type="primary" @click="$router.push('/candidates?create=1')"
          ><Plus :size="16" />新增候选场景</el-button
        ><el-button @click="$router.push('/customers?create=1')">新建客户</el-button>
      </div>
    </section>
    <section class="stats">
      <RouterLink
        v-for="[title, count, icon, path, color, unit] in stats"
        :to="path"
        :key="title"
        class="panel metric"
        :class="color"
      >
        <i><component :is="icon" :size="23" /></i>
        <div>
          {{ title
          }}<b
            >{{ count }}<small>{{ unit }}</small></b
          >
        </div>
        <ChevronRight :size="15" />
      </RouterLink>
    </section>
    <div class="dashgrid">
      <section class="panel portfolio">
        <div class="panel-title">
          <h2>项目交付进展</h2>
          <div class="actions">
            <router-link class="risk-link" v-if="riskCount" to="/plans?risk=risks"
              ><TriangleAlert :size="14" /> {{ riskCount }} 个项目有风险</router-link
            >
            <router-link to="/plans" class="more">全部计划 <ArrowRight :size="14" /></router-link>
          </div>
        </div>
        <div class="project-list" v-if="rows.length">
          <div class="project-row head">
            <span>应用岗位 / 客户</span><span>当前阶段</span><span>任务进度</span><span>负责人</span>
          </div>
          <RouterLink
            v-for="(r, i) in rows.slice(0, 6)"
            :key="r.scene.id"
            :to="'/scenes/' + r.scene.id"
            class="project-row"
          >
            <div class="project-label" :class="['blue', 'purple', 'teal', 'orange'][i % 4]">
              <i><component :is="icons[i]" :size="18" /></i>
              <div>
                <b>{{ r.name }}</b><small>{{ r.customer }}</small>
              </div>
            </div>
            <span><Stage :value="r.status" /></span>
            <div class="prog">
              <el-progress
                :stroke-width="6"
                :percentage="r.percent"
                :show-text="false"
                :color="r.risks ? '#ed9d41' : r.percent === 100 ? '#1bb08b' : '#3976ee'"
              /><span>{{ r.percent }}%</span>
            </div>
            <span class="owner">{{ r.scene.owner }}</span>
          </RouterLink>
        </div>
        <el-empty v-else description="候选场景转化后，交付项目会显示在这里" />
      </section>
      <section class="panel todos">
        <div class="panel-title">
          <h2>
            待办事项 <em>{{ tasks.length }}</em>
          </h2>
          <Clock3 :size="17" color="#8294ac" />
        </div>
        <div class="todo-scroll">
          <RouterLink v-for="t in tasks" :key="t.url" :to="t.url" class="todo">
            <div>
              <span :class="t.type"
                ><TriangleAlert v-if="t.type === 'danger'" :size="14" /> {{ t.label }}</span
              ><b>{{ t.title }}</b
              ><small>{{ t.name }}</small>
            </div>
            <ChevronRight :size="15" />
          </RouterLink>
          <el-empty v-if="!tasks.length" description="暂无待办事项" :image-size="80" />
        </div>
      </section>
    </div>
    <section class="panel" v-if="store.db.logs.length">
      <div class="panel-title">
        <h2>最近动态</h2>
        <button class="more" @click="openHistory">查看记录 <ArrowRight :size="14" /></button>
      </div>
      <router-link v-for="(log, i) in store.db.logs.slice(0, 4)" :key="i" :to="log.path" class="activity"
        ><span>{{ log.title }}</span
        ><small>{{ dateTime(log.at) }}</small></router-link
      >
    </section>
  </div>
  <el-drawer v-model="historyOpen" title="工作动态" size="500px">
    <el-input v-model="search" placeholder="按操作内容或时间搜索" clearable />
    <router-link
      v-for="(log, i) in logs"
      :key="i"
      :to="log.path"
      @click="historyOpen = false"
      class="activity"
      ><span>{{ log.title }}</span
      ><small>{{ dateTime(log.at) }}</small></router-link
    >
    <el-empty v-if="!logs.length" description="暂无匹配动态" />
  </el-drawer>
</template>
<style scoped>
.risk-link {
  font-size: 13px;
  color: #b66512;
}
.risk-link:hover {
  text-decoration: underline;
}
.welcome {
  background: #edf5ff url('/field.svg') right bottom / auto 100% no-repeat;
  border-radius: 14px;
  padding: 21px 30px;
  border: 1px solid #dae8fc;
}
.welcome > div:first-child {
  color: #4b6891;
  font-size: 13px;
  display: flex;
  align-items: center;
  gap: 8px;
}
.welcome h1 {
  font-size: 26px;
  margin: 6px 0 3px;
  font-weight: 660;
  color: #112e58;
}
.welcome p {
  color: #516e96;
  font-size: 14px;
}
.welcome strong {
  font-size: 16px;
  color: #235dda;
}
.welcome .actions {
  margin-top: 15px;
}
.stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}
.blue {
  --shade: #eaf2ff;
  --ink: #306df5;
}
.teal {
  --shade: #e0f7f3;
  --ink: #0aa487;
}
.purple {
  --shade: #f0ebff;
  --ink: #8256dc;
}
.orange {
  --shade: #fff1de;
  --ink: #e79028;
}
.metric {
  display: flex;
  align-items: center;
  gap: 15px;
  color: #62738c;
  font-size: 13px;
  padding: 18px 21px;
  transition: 0.2s;
}
.metric:hover {
  box-shadow: 0 5px 16px #2954880d;
  border-color: #cadcf5;
  transform: translateY(-1px);
}
.metric i,
.project-label i {
  width: 46px;
  height: 46px;
  display: grid;
  place-items: center;
  background: var(--shade);
  color: var(--ink);
  border-radius: 12px;
  flex: none;
}
.metric b {
  display: block;
  color: var(--text);
  font:
    650 28px/1.15 'Avenir Next',
    sans-serif;
  margin-top: 3px;
}
.metric small {
  font-size: 12px;
  color: var(--muted);
  font-weight: 400;
  margin-left: 7px;
}
.metric > svg,
.todo > svg {
  margin-left: auto;
  color: #adbbce;
}
.dashgrid {
  display: grid;
  grid-template-columns: minmax(0, 2.05fr) minmax(280px, 1fr);
  gap: 18px;
}
.panel-title {
  margin-bottom: 14px;
}
.more {
  display: flex;
  gap: 6px;
  align-items: center;
  font-size: 13px;
  color: #61738c;
}
.more:hover,
.activity:hover,
.project-row:hover b,
.todo:hover b {
  color: var(--primary);
}
.project-row {
  display: grid;
  align-items: center;
  grid-template-columns: minmax(195px, 2.3fr) 1fr minmax(104px, 1.25fr) 0.65fr;
  gap: 10px;
  border-bottom: 1px solid #eef2f7;
  padding: 13px 10px;
  font-size: 13px;
}
.project-row.head {
  background: #f5f8fc;
  color: #72819a;
  font-size: 12px;
  padding-block: 9px;
  border: none;
  border-radius: 6px;
}
.project-label,
.prog,
.todo,
.activity {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
}
.project-label > div {
  min-width: 0;
}
.project-label i {
  width: 34px;
  height: 34px;
  border-radius: 8px;
}
.project-label b,
.project-label small {
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
  display: block;
}
.project-label b,
.todo b {
  font-size: 14px;
  font-weight: 550;
}
.prog {
  gap: 7px;
  font-size: 12px;
}
.prog .el-progress {
  flex: 1;
}
.prog span {
  width: 34px;
}
.project-label small,
.todo small,
.activity small {
  color: var(--muted);
  font-size: 12px;
  margin-top: 3px;
  display: block;
}
.project-row:last-child,
.todo:last-child {
  border: none;
}
.todo-scroll {
  max-height: 457px;
  overflow: auto;
}
.todo {
  padding: 11px 2px;
  border-bottom: 1px solid #eef2f7;
}
.todo span {
  font-size: 12px;
  font-weight: 500;
  display: block;
  margin-bottom: 3px;
}
.todo .primary {
  color: var(--primary);
}
.todo .danger {
  color: #da5151;
}
.todo .success {
  color: #069877;
}
.todo .warning {
  color: #d78720;
}
.todo small {
  overflow-wrap: anywhere;
}
.todos em {
  font: 600 12px/20px sans-serif;
  color: var(--primary);
  background: #ebf2ff;
  border-radius: 6px;
  display: inline-block;
  padding: 0 7px;
  vertical-align: 2px;
  margin-left: 4px;
}
.activity {
  padding: 8px 0;
  font-size: 13px;
  overflow-wrap: anywhere;
}
.activity small {
  margin-left: auto;
  white-space: nowrap;
}
.activity:before {
  content: '';
  width: 6px;
  height: 6px;
  flex-shrink: 0;
  background: #8fb1f5;
  border-radius: 50%;
}
@media (max-width: 1250px) {
  .project-row {
    grid-template-columns: minmax(180px, 1fr) 82px 107px;
  }
  .project-row > span:last-child {
    display: none;
  }
  .metric {
    padding: 17px 14px;
    gap: 10px;
  }
  .welcome {
    background-size: 70% auto;
  }
}
@media (max-width: 1080px) {
  .dashgrid {
    grid-template-columns: 1fr;
  }
  .stats {
    gap: 10px;
  }
  .metric > svg {
    display: none;
  }
  .welcome {
    background-size: 65% auto;
  }
}
@media (max-width: 690px) {
  .stats {
    grid-template-columns: 1fr 1fr;
  }
  .metric i {
    width: 36px;
    height: 36px;
  }
  .metric b {
    font-size: 23px;
  }
  .welcome {
    background-size: 80% auto;
    padding: 16px 16px 92px;
  }
  .project-list {
    overflow: auto;
  }
  .project-row {
    min-width: 430px;
  }
  .activity {
    flex-wrap: wrap;
  }
  .metric {
    padding: 12px 10px;
  }
}
</style>

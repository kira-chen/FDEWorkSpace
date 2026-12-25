<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { ChevronRight, SquarePen } from 'lucide-vue-next'
import { useWorkspace } from '../stores/workspace.js'
import { customerName, dateTime } from '../api/common.js'
import { planStats } from '../api/plans.js'
import { evaluationStats } from '../api/evaluation.js'

const props = defineProps({ scene: Object, source: Object, plan: Object, frozen: Boolean })
defineEmits(['edit', 'select'])
const store = useWorkspace()
const route = useRoute()
const tasks = computed(() => planStats(props.plan))
const tests = computed(() => store.db.evaluations.filter((t) => t.sceneId === props.scene.id))
const passed = computed(() => tests.value.filter((t) => evaluationStats(t, props.scene).passed).length)
const origin = (path) => ({ path, query: { from: route.fullPath } })
</script>
<template>
  <div class="basic">
    <div class="background">
      <section>
        <div class="panel-title">
          <h2>需求背景</h2>
          <router-link class="link" :to="origin('/candidates/' + scene.candidateId)">
            {{ frozen || source.deletedAt ? '查看来源候选' : '查看与维护来源候选' }}
            <ChevronRight :size="14" />
          </router-link>
        </div>
        <div class="goals">
          <div>
            <h4>现状基线</h4>
            <p>{{ source.baseline || '待补充' }}</p>
          </div>
          <div>
            <h4>预期目标</h4>
            <p>{{ source.expectedValue || '待补充' }}</p>
          </div>
        </div>
        <table class="needs">
          <thead>
            <tr>
              <th>工作事项</th>
              <th>现状与痛点</th>
              <th>改进方案</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(w, i) in source.workItems" :key="i">
              <td>{{ w.item }}</td>
              <td>{{ w.pain || '待补充' }}</td>
              <td>{{ w.plan || '待补充' }}</td>
            </tr>
          </tbody>
        </table>
        <p
          v-if="source.solutionNeed && !source.workItems.some((w) => w.plan === source.solutionNeed)"
          class="need"
        >
          <b>方案需求</b>{{ source.solutionNeed }}
        </p>
        <p class="conditions" :class="{ attention: source.dataReady !== '可获取' }">
          <b>数据条件 · {{ source.dataReady || '待确认' }}</b
          >{{ source.otherInfo }}
        </p>
      </section>
      <section>
        <div class="panel-title">
          <h2>交付说明</h2>
          <el-button v-if="!frozen" @click="$emit('edit', 'basic')"
            ><SquarePen :size="15" />编辑交付说明</el-button
          >
        </div>
        <dl class="remarks">
          <dt>交付备注</dt>
          <dd>{{ scene.remark || '无备注' }}</dd>
          <template v-for="x in scene.extensions" :key="x.rid">
            <dt>{{ x.name }}</dt>
            <dd>{{ x.value || '—' }}</dd>
          </template>
        </dl>
      </section>
    </div>
    <aside>
      <section>
        <h2>场景信息</h2>
        <dl>
          <dt>所属客户</dt>
          <dd>
            <router-link class="link" :to="origin('/customers/' + scene.customerId)">{{
              customerName(store.db, scene.customerId)
            }}</router-link>
          </dd>
          <dt>来源候选</dt>
          <dd>
            <router-link class="link" :to="origin('/candidates/' + scene.candidateId)"
              >{{ source.positionName }}{{ source.deletedAt ? '（已删除）' : '' }}</router-link
            >
          </dd>
          <dt>提出人</dt>
          <dd>{{ [source.proposer.name, source.proposer.dept].filter(Boolean).join(' · ') || '—' }}</dd>
          <dt>提出日期</dt>
          <dd>{{ source.proposedAt || '—' }}</dd>
          <dt>优先级</dt>
          <dd>{{ source.priority || '—' }}</dd>
          <dt>岗位编号</dt>
          <dd>{{ scene.position.code || '待配置' }}</dd>
          <dt>岗位版本</dt>
          <dd>
            <button class="link" @click="$emit('select', 'position')">
              {{ scene.position.version }} · {{ scene.position.status }} <ChevronRight :size="14" />
            </button>
          </dd>
          <dt>更新时间</dt>
          <dd>{{ dateTime(scene.updatedAt) }}</dd>
        </dl>
      </section>
      <section>
        <h2>项目进展</h2>
        <router-link class="progress" :to="'/plans/' + plan.id"
          ><span>项目计划</span>{{ tasks.total ? tasks.done + ' / ' + tasks.total + ' 项完成' : '暂无任务'
          }}<ChevronRight :size="15"
        /></router-link>
        <router-link class="progress" :to="'/evaluation/' + scene.id"
          ><span>成效分析</span>{{ tests.length ? passed + ' / ' + tests.length + ' 项达标' : '暂无评测'
          }}<ChevronRight :size="15"
        /></router-link>
        <router-link class="progress" :to="'/acceptance/' + scene.id"
          ><span>交付验收</span>{{ scene.acceptance.status }}<ChevronRight :size="15"
        /></router-link>
      </section>
    </aside>
  </div>
</template>

<style scoped>
.basic {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(270px, 28%, 360px);
  gap: 26px;
  font-size: 13px;
  line-height: 1.75;
  overflow-wrap: anywhere;
  color: #405570;
}
h2 {
  font-size: 16px;
  color: var(--text);
}
.panel-title {
  margin-bottom: 14px;
}
section + section {
  padding-top: 18px;
  margin-top: 22px;
  border-top: 1px solid var(--line);
}
.goals {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}
.goals div {
  padding: 13px 16px;
  background: #f5f7fb;
  border-radius: 8px;
}
.goals div + div {
  background: #eff6ff;
}
.goals h4 {
  margin-bottom: 4px;
  color: #516581;
  font-weight: 600;
}
.goals div + div h4 {
  color: var(--primary);
}
.goals p,
dd,
td,
.conditions,
.need {
  white-space: pre-line;
}
.needs {
  margin: 16px 0;
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
}
th,
td {
  padding: 10px 12px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  vertical-align: top;
}
th {
  font-weight: 550;
  color: #556983;
  background: #f7f9fc;
}
th:first-child {
  width: 22%;
}
th:nth-child(2) {
  width: 34%;
}
td:first-child {
  color: var(--text);
  font-weight: 550;
}
.need {
  margin-bottom: 12px;
}
.conditions {
  background: #f6f8fc;
  padding: 11px 14px;
  border-radius: 8px;
}
.attention {
  color: #875414;
  background: #fff8ea;
}
b {
  font-weight: 600;
  margin-right: 10px;
}
aside {
  padding-left: 22px;
  border-left: 1px solid var(--line);
}
dl {
  margin: 14px 0 0;
  display: grid;
  grid-template-columns: 4em minmax(0, 1fr);
  gap: 12px 14px;
}
.remarks {
  grid-template-columns: minmax(4em, 16%) minmax(0, 1fr);
}
dt {
  color: var(--muted);
}
dd {
  margin: 0;
}
.progress {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 12px;
}
.progress span {
  margin-right: auto;
  color: var(--primary);
}
.progress:hover {
  color: var(--primary);
}
@media (max-width: 1090px) {
  .basic {
    grid-template-columns: minmax(0, 1fr);
    gap: 18px;
  }
  aside {
    padding: 18px 0 0;
    border-left: 0;
    border-top: 1px solid var(--line);
  }
}
@media (max-width: 620px) {
  .goals {
    grid-template-columns: 1fr;
    gap: 10px;
  }
  th,
  td {
    padding: 8px 6px;
  }
}
</style>

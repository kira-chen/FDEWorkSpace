<script setup>
import {
  RadioTower,
  ChartSpline,
  Files,
  Waypoints,
  PanelsTopLeft,
  ChevronRight,
  UserRound,
} from 'lucide-vue-next'
import { sceneTabs } from '../utils/sceneTabs.js'
import { dateTime } from '../api/common.js'
import Stage from './Stage.vue'
const props = defineProps({ rows: Array, query: Object })
const categories = {
  生产监控: RadioTower,
  数据分析: ChartSpline,
  资料整理: Files,
  流程协作: Waypoints,
}
function sections(scene) {
  const count = (type) => scene.resources.filter((r) => r.type === type).length
  return [
    ['flows', sceneTabs.flows, scene.flows.length],
    ['skills', sceneTabs.skills, scene.skills.length],
    ['knowledge', sceneTabs.knowledge, count('知识')],
    ['connectors', sceneTabs.connectors, count('连接器')],
  ]
}
function detail(id, tab) {
  return { path: '/scenes/' + id, query: { ...props.query, tab } }
}
</script>

<template>
  <div class="scene-grid">
    <article v-for="{ scene, name, customer, status } in rows" :key="scene.id" class="panel scene-card">
      <div class="card-head">
        <span class="symbol" :data-icon="scene.position.icon">
          <component :is="categories[scene.position.icon] || PanelsTopLeft" :size="22" />
        </span>
        <div class="identity">
          <h2>
            <router-link class="scene-title" :to="detail(scene.id)">{{ name }}</router-link>
          </h2>
          <p :title="customer">{{ customer }}</p>
        </div>
        <Stage :value="status" />
      </div>
      <div class="sections">
        <router-link
          v-for="[tab, label, count] in sections(scene)"
          :key="tab"
          :to="detail(scene.id, tab)"
          :aria-label="name + ' · ' + label + ' ' + count"
        >
          <b>{{ count }}</b><span>{{ label }}</span>
        </router-link>
      </div>
      <div class="meta">
        <span class="owner" :title="'负责人 ' + scene.owner"><UserRound :size="14" />{{ scene.owner }}</span>
        <router-link class="version" :to="detail(scene.id, 'position')" :aria-label="name + ' · 岗位发布'">
          岗位 {{ scene.position.version }} <span>{{ scene.position.status }}</span><ChevronRight
            :size="14"
          />
        </router-link>
      </div>
      <div class="foot">
        <time :datetime="scene.updatedAt">更新于 {{ dateTime(scene.updatedAt) }}</time>
        <span class="open" aria-hidden="true">查看卡片 <ChevronRight :size="14" /></span>
      </div>
    </article>
  </div>
</template>

<style scoped>
.scene-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
.scene-card {
  position: relative;
  display: flex;
  flex-direction: column;
  transition:
    box-shadow 0.15s,
    border-color 0.15s;
}
.scene-card:hover,
.scene-card:focus-within {
  border-color: #b8d0fb;
  box-shadow: 0 5px 18px #233f730e;
}
.card-head,
.meta,
.foot,
.open,
.version,
.owner {
  display: flex;
  align-items: center;
}
.card-head {
  gap: 11px;
  margin-bottom: 18px;
}
.symbol {
  display: grid;
  place-items: center;
  height: 40px;
  width: 40px;
  border-radius: 11px;
  background: #eaf2ff;
  color: #2967df;
  flex-shrink: 0;
}
.symbol[data-icon='数据分析'] {
  background: #e7f7f4;
  color: #09927f;
}
.symbol[data-icon='资料整理'] {
  background: #f0edff;
  color: #7354c6;
}
.symbol[data-icon='流程协作'] {
  background: #e8f6ff;
  color: #137dae;
}
.identity {
  min-width: 0;
  flex: 1;
}
.identity h2 {
  font-size: 16px;
  line-height: 1.45;
  overflow-wrap: anywhere;
}
.identity p {
  color: var(--muted);
  font-size: 13px;
  margin-top: 3px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.scene-title::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 12px;
}
.scene-title:hover,
.scene-title:focus-visible,
.version:hover {
  color: var(--primary);
}
.sections {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  background: #f6f8fc;
  padding: 9px 0;
  border-radius: 9px;
  margin-top: auto;
}
.sections a,
.version {
  position: relative;
}
.sections a {
  text-align: center;
  color: #61728a;
  font-size: 12px;
  line-height: 1.5;
}
.sections a + a::before {
  content: '';
  width: 1px;
  position: absolute;
  left: 0;
  inset-block: 8px;
  background: #e3e9f2;
}
.sections b {
  display: block;
  color: var(--text);
  font-size: 19px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.sections a:hover,
.sections a:hover b {
  color: var(--primary);
}
.meta,
.foot {
  justify-content: space-between;
  gap: 5px 12px;
  flex-wrap: wrap;
}
.meta {
  margin: 15px 0;
  color: #50617a;
  font-size: 13px;
}
.owner,
.version {
  gap: 5px;
  overflow-wrap: anywhere;
}
.owner svg,
.version svg {
  color: #8394ad;
}
.version span {
  margin-left: 4px;
}
.foot {
  padding-top: 13px;
  border-top: 1px solid #edf0f5;
  font-size: 12px;
  color: var(--muted);
}
.open {
  font-size: 13px;
  color: var(--primary);
  gap: 2px;
}
@media (max-width: 1290px) {
  .scene-card {
    padding: 16px;
  }
  .card-head {
    gap: 8px;
  }
  .identity h2 {
    font-size: 15px;
  }
  .symbol {
    height: 34px;
    width: 34px;
  }
}
@media (max-width: 1200px) {
  .scene-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 890px) and (min-width: 801px), (max-width: 680px) {
  .scene-grid {
    grid-template-columns: 1fr;
    gap: 12px;
  }
}
</style>

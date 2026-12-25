<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, ChevronsUpDown } from 'lucide-vue-next'
import { sceneName, customerName } from '../api/common.js'
import { stage } from '../api/scenes.js'
import { useWorkspace } from '../stores/workspace.js'
import Stage from './Stage.vue'
const props = defineProps({ scene: { type: Object, required: true }, acceptance: Boolean, listQuery: Object })
const store = useWorkspace(),
  route = useRoute(),
  router = useRouter()
const base = computed(() => route.meta.base || route.path.split('/').slice(0, 2).join('/'))
const back = computed(() => ({
  path: base.value,
  query:
    props.listQuery ||
    Object.fromEntries(
      Object.entries(route.query).filter(([k]) =>
        ['listQ', 'listStatus', 'listCustomer', 'listSize', 'listPage'].includes(k),
      ),
    ),
}))
const sections = {
  '/scenes': '场景卡片',
  '/plans': '项目计划',
  '/evaluation': '成效分析',
  '/acceptance': '交付验收',
}
function path(key, id = props.scene.id) {
  const suffix = key === '/plans' ? store.db.plans.find((p) => p.sceneId === id)?.id : id
  return key + '/' + suffix
}
function switchProject(id) {
  if (id !== props.scene.id) router.push({ path: path(base.value, id), query: back.value.query })
}
</script>
<template>
  <div class="page-head">
    <div class="project-heading">
      <div class="actions">
        <button class="iconbtn" title="返回列表" aria-label="返回列表" @click="router.push(back)">
          <ArrowLeft :size="19" />
        </button>
        <h1>{{ sceneName(store.db, scene.id) }}</h1>
        <el-popover v-if="store.db.scenes.length > 1" trigger="click" placement="bottom-start" width="320">
          <template #reference
            ><button class="iconbtn" aria-label="切换项目" title="切换项目">
              <ChevronsUpDown :size="17" /></button
          ></template>
          <div class="project-options">
            <button
              v-for="s in store.db.scenes"
              :key="s.id"
              :class="{ link: s.id === scene.id }"
              @click="switchProject(s.id)"
            >
              {{ sceneName(store.db, s.id) }}<small>{{ customerName(store.db, s.customerId) }}</small>
            </button>
          </div>
        </el-popover>
        <Stage :value="stage(store.db, scene)" />
      </div>
      <p>
        {{ customerName(store.db, scene.customerId) }}　·　负责人 {{ scene.owner }}　·　交付包 R{{
          scene.revision
        }}
      </p>
    </div>
    <div class="actions"><slot /></div>
  </div>
  <nav v-if="base !== '/scenes'" class="switcher" aria-label="项目工作区">
    <template v-for="(title, key) in sections" :key="key">
      <span v-if="key === base" aria-current="page">{{ title }}</span>
      <router-link v-else :to="path(key)">{{ title }}</router-link>
    </template>
  </nav>
</template>
<style scoped>
.project-heading {
  min-width: 0;
}
.project-heading p {
  padding-left: 40px;
  overflow-wrap: anywhere;
}
.project-options {
  max-height: 340px;
  overflow: auto;
}
.project-options button {
  width: 100%;
  padding: 9px 12px;
  border-radius: 6px;
  overflow-wrap: anywhere;
}
.project-options small {
  display: block;
  color: var(--muted);
}
.project-options button:hover {
  background: #eff5ff;
}
.switcher {
  display: flex;
  gap: 27px;
  border-bottom: 1px solid #dae1eb;
  margin-bottom: 18px;
  overflow: auto;
  color: #546780;
}
.switcher > * {
  white-space: nowrap;
  padding-bottom: 10px;
  font-size: 14px;
}
.switcher span,
.switcher a:hover {
  color: var(--primary);
}
.switcher span {
  border-bottom: 2px solid;
  font-weight: 600;
}
@media (max-width: 510px) {
  .switcher {
    gap: 15px;
  }
  .switcher > * {
    font-size: 13px;
  }
  .project-heading p {
    padding: 0;
  }
}
</style>

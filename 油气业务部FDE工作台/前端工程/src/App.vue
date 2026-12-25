<script setup>
import { computed, onMounted, ref, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Bell, Menu, ChevronRight, Search, PanelLeftClose, PanelLeftOpen } from 'lucide-vue-next'
import { menu } from './router.js'
import { useWorkspace } from './stores/workspace.js'
import { inbox } from './api/overview.js'
import { KEY } from './api/persistence.js'
import { sceneName, customerName } from './api/common.js'

const shortcut = /Mac/i.test(navigator.platform) ? '⌘ K' : 'Ctrl K'
const store = useWorkspace(),
  route = useRoute(),
  router = useRouter()
const compact = ref(false),
  mobile = ref(false),
  tools = ref(''),
  keyword = ref('')
const tasks = computed(() => (store.db ? inbox(store.db) : []))
const matches = computed(() => {
  const db = store.db
  if (!db) return []
  const active = (rows) => rows.filter((x) => !x.deletedAt)
  return [
    ...active(db.customers).map((c) => ({ label: '客户', title: c.fullName, url: '/customers/' + c.id })),
    ...active(db.candidates).map((c) => ({
      label: '候选',
      title: c.positionName,
      name: customerName(db, c.customerId),
      url: '/candidates/' + c.id,
    })),
    ...db.scenes.map((s) => ({
      label: '场景',
      title: sceneName(db, s.id),
      name: customerName(db, s.customerId),
      url: '/scenes/' + s.id,
    })),
    ...db.scenes.flatMap((s) =>
      s.skills.map((k) => ({
        label: 'Skill',
        title: k.name,
        name: sceneName(db, s.id),
        url: '/scenes/' + s.id + '?tab=skills&focus=' + k.rid,
      })),
    ),
    ...db.evaluations.map((t) => ({
      label: '评测',
      title: t.name,
      name: sceneName(db, t.sceneId),
      url: '/evaluation/' + t.sceneId + '?task=' + t.id,
    })),
    ...db.plans.map((p) => ({
      label: '计划',
      title: sceneName(db, p.sceneId),
      name: p.members.map((m) => m.name).join(' · '),
      url: '/plans/' + p.id,
    })),
  ].filter((x) => (x.title + ' ' + (x.name || '')).toLowerCase().includes(keyword.value.trim().toLowerCase()))
})
function open(name) {
  keyword.value = ''
  tools.value = name
}
function go(path) {
  tools.value = ''
  mobile.value = false
  router.push(path)
}
function hotkey(e) {
  if (
    route.meta.standalone ||
    !store.db ||
    document.querySelector('.el-overlay:not([style*="display: none"])')
  )
    return
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    open('搜索工作台')
  }
}
function external(e) {
  if (e.key === KEY || !e.key) store.stale = true
}
onMounted(() => {
  store.load()
  window.addEventListener('storage', external)
  window.addEventListener('keydown', hotkey)
})
onUnmounted(() => {
  window.removeEventListener('storage', external)
  window.removeEventListener('keydown', hotkey)
})
function reload() {
  window.location.reload()
}
</script>
<template>
  <div class="workspace" :class="{ compact, mobile }">
    <div class="scrim" v-if="mobile" @click="mobile = false"></div>
    <aside v-if="!route.meta.standalone" class="sidebar">
      <router-link class="brand" to="/" @click="mobile = false"
        ><img src="/mark.svg" alt="" /><span>FDE 工作台<small>油气业务部</small></span></router-link
      >
      <nav>
        <template v-for="item in menu" :key="item.path">
          <div v-if="item.group" class="group">{{ item.group }}</div>
          <router-link
            :title="item.title"
            :to="item.path"
            :class="{ chosen: route.meta.base === item.path }"
            @click="mobile = false"
          >
            <component :is="item.icon" :size="18" /><span>{{ item.title }}</span>
          </router-link>
        </template>
      </nav>
      <div class="user">
        <span class="avatar">林</span><span>林知远<small>FDE 专家</small></span>
      </div>
    </aside>
    <div :class="{ frame: !route.meta.standalone }">
      <router-link class="link" style="margin: 18px 28px 0" v-if="route.meta.standalone" to="/"
        >← 返回工作台</router-link
      >
      <header v-if="!route.meta.standalone" class="topbar">
        <button aria-label="折叠导航" class="iconbtn desktop-only" @click="compact = !compact">
          <component :is="compact ? PanelLeftOpen : PanelLeftClose" :size="18" />
        </button>
        <button aria-label="打开导航" class="iconbtn mobile-only" @click="mobile = true">
          <Menu :size="20" />
        </button>
        <div class="crumb">
          <span>油气业务部</span><ChevronRight :size="14" /><router-link :to="route.meta.base || '/'">{{
            route.meta.title
          }}</router-link
          ><template v-if="route.params.id"><ChevronRight :size="14" />详情</template>
        </div>
        <button class="global-search" @click="open('搜索工作台')">
          <Search :size="16" /><span>搜索客户、场景、计划</span><kbd>{{ shortcut }}</kbd>
        </button>
        <button class="iconbtn bell" aria-label="待办事项" @click="open('待办事项')">
          <Bell :size="18" /><i v-if="tasks.length"></i>
        </button>
      </header>
      <main>
        <el-alert
          v-if="store.temporary"
          type="warning"
          :closable="false"
          class="notice"
          title="此浏览器禁止保存本地文件数据，刷新或关闭后将丢失本次更改。"
          show-icon
        />
        <el-alert v-if="store.stale" type="warning" :closable="false" class="notice"
          >其他页面已修改本地数据，请先保留未提交内容再
          <button class="link" @click="reload">刷新页面</button></el-alert
        >
        <el-alert
          v-if="store.notice"
          type="warning"
          :title="store.notice"
          show-icon
          class="notice"
          @close="store.notice = ''"
        />
        <el-result v-if="store.error" icon="error" title="无法读取本地数据" :sub-title="store.error"
          ><template #extra><el-button @click="store.load">重新读取</el-button></template></el-result
        >
        <RouterView v-else-if="store.db" :key="route.path" />
        <el-skeleton v-else :rows="9" animated />
      </main>
    </div>
    <el-drawer :model-value="!!tools" :title="tools" size="450px" @close="tools = ''">
      <el-input
        v-if="tools === '搜索工作台'"
        v-model="keyword"
        clearable
        placeholder="搜索客户、岗位、成员、Skill 或评测"
        :prefix-icon="Search"
        autofocus
      />
      <button
        class="result-item"
        v-for="row in tools === '搜索工作台' ? matches : tasks"
        :key="row.label + row.url"
        @click="go(row.url)"
      >
        <el-tag :type="row.type || 'info'" size="small">{{ row.label }}</el-tag><span
          >{{ row.title }}<small>{{ row.name }}</small></span
        ><ChevronRight :size="16" />
      </button>
      <el-empty
        v-if="!(tools === '搜索工作台' ? matches : tasks).length"
        :description="tools === '搜索工作台' ? '没有匹配记录' : '暂无待办'"
      />
    </el-drawer>
  </div>
</template>

import { sceneTab } from './utils/sceneTabs.js'
import { createRouter, createWebHashHistory, createMemoryHistory } from 'vue-router'
import {
  LayoutDashboard,
  Building2,
  Layers3,
  PanelsTopLeft,
  CalendarRange,
  ChartNoAxesCombined,
  ClipboardCheck,
} from 'lucide-vue-next'

export const menu = [
  { path: '/', title: '工作概览', icon: LayoutDashboard, component: () => import('./views/Home.vue') },
  {
    path: '/customers',
    title: '客户管理',
    group: '需求调研',
    icon: Building2,
    component: () => import('./views/Customers.vue'),
  },
  {
    path: '/candidates',
    title: '场景候选池',
    icon: Layers3,
    component: () => import('./views/Candidates.vue'),
  },
  {
    path: '/scenes',
    title: '场景卡片',
    group: '项目交付',
    icon: PanelsTopLeft,
    component: () => import('./views/Scenes.vue'),
  },
  { path: '/plans', title: '项目计划', icon: CalendarRange, component: () => import('./views/Plans.vue') },
  {
    path: '/evaluation',
    title: '成效分析',
    icon: ChartNoAxesCombined,
    component: () => import('./views/Evaluation.vue'),
  },
  {
    path: '/acceptance',
    title: '交付验收',
    icon: ClipboardCheck,
    component: () => import('./views/Acceptance.vue'),
  },
]
const routes = menu.map(({ path, title, component }) => ({
  path: path === '/' ? path : path + '/:id?',
  meta: { title, base: path },
  component,
}))
routes.push({
  path: '/data',
  component: () => import('./views/Data.vue'),
  meta: { title: '数据维护', standalone: true },
})
routes.push({ path: '/:pathMatch(.*)*', redirect: '/' })
// 部分浏览器不允许在本地文件上使用 pushState。离线版仅改动 URL 片段。
function fileHistory() {
  const history = createMemoryHistory('#')
  const read = () => location.hash.slice(1) || '/'
  history.replace(read())
  for (const operation of ['push', 'replace']) {
    const update = history[operation]
    history[operation] = (path, state) => {
      update(path, state)
      if (read() === path) return
      if (operation === 'replace') location.replace('#' + path)
      else location.hash = path
    }
  }
  return history
}
const offline = location.protocol === 'file:'
// 仅下钻详情时记住离开的列表。同一页面的筛选、页签、轮次均由当前视图管理。
const listPositions = new Map()
export function workspaceScroll(to, from, saved) {
  if (saved) return saved
  if (to.path === from.path && to.query.task === from.query.task) return false
  if (
    ((!to.params.id && from.params.id) || from.query.from === to.fullPath) &&
    listPositions.has(to.fullPath)
  ) {
    return { top: listPositions.get(to.fullPath) }
  }
  if (to.path === from.path && from.query.task && !to.query.task)
    return { top: listPositions.get(from.path) || 0 }
  // 从待办、准备检查或搜索带目标进入时，直接展示对应工作区。
  if (to.meta?.base === '/scenes' && to.params.id && sceneTab(to.query.tab) !== 'basic') {
    if (to.query.focus) return false
    // 卡片快捷入口只选择目标页签，保留岗位、客户和返回按钮。
    if (from.path === '/scenes') return { top: 0 }
    const target = document.querySelector('.scene .tabbody')
    if (target) return { el: target, top: parseFloat(getComputedStyle(target).scrollMarginTop) || 111 }
  }
  return { top: 0 }
}
export const router = createRouter({
  history: offline ? fileHistory() : createWebHashHistory(),
  routes,
  scrollBehavior: workspaceScroll,
})
router.beforeEach((to, from) => {
  if ((!from.params.id && to.params.id) || to.query.from === from.fullPath)
    listPositions.set(from.fullPath, window.scrollY)
  if (!from.query.task && to.query.task && from.path === to.path) listPositions.set(from.path, window.scrollY)
  if (listPositions.size > 64) listPositions.delete(listPositions.keys().next().value)
})
if (offline)
  window.addEventListener('hashchange', async () => {
    const path = location.hash.slice(1) || '/'
    if (path !== router.currentRoute.value.fullPath) {
      const failed = await router.replace(path)
      if (failed) location.replace('#' + router.currentRoute.value.fullPath)
    }
  })
router.afterEach((to) => {
  document.title = to.meta.title + ' · 油气业务部 FDE 工作台'
})

import { expect, it } from 'vitest'
import { workspaceScroll, menu } from '../src/router.js'
it('同页切换页签、修改筛选保持位置，进入详情定位页首，前进后退尊重浏览器位置', () => {
  const route = { path: '/scenes/SCN1', params: { id: 'SCN1' }, query: { tab: 'flows' } }
  const skill = { ...route, query: { tab: 'skills' } }
  expect(workspaceScroll(skill, route)).toBe(false)
  expect(workspaceScroll({ ...route, query: { q: '井' } }, route)).toBe(false)
  expect(workspaceScroll(route, { path: '/scenes', query: {}, params: {} })).toEqual({ top: 0 })
  expect(workspaceScroll(route, skill, { top: 518 })).toEqual({ top: 518 })
  expect(menu.map((m) => m.path)).not.toContain('/data')
})
it('待办或验收检查带目标时定位到工作区，不把锚点压在吸顶导航后面', () => {
  const scene = {
    meta: { base: '/scenes' },
    params: { id: 's' },
    query: { tab: 'position' },
    path: '/scenes/s',
  }
  const overview = { query: {}, params: {}, path: '/' }
  const root = document.createElement('section')
  root.className = 'scene'
  const panel = document.createElement('div')
  panel.className = 'tabbody'
  panel.style.scrollMarginTop = '111px'
  root.appendChild(panel)
  document.body.appendChild(root)
  try {
    expect(workspaceScroll({ ...scene, query: { tab: 'basic' } }, overview)).toEqual({ top: 0 })
    expect(workspaceScroll({ ...scene, query: { tab: 'unknown' } }, overview)).toEqual({ top: 0 })
    expect(workspaceScroll(scene, { ...overview, path: '/scenes' })).toEqual({ top: 0 })
    expect(workspaceScroll(scene, overview)).toEqual({ el: panel, top: 111 })
    expect(workspaceScroll({ ...scene, query: { tab: 'skills', focus: 'selected' } }, overview)).toBe(false)
    expect(workspaceScroll(scene, overview, { top: 340 })).toEqual({ top: 340 })
  } finally {
    root.remove()
  }
})

import { createRouter, createWebHistory } from 'vue-router'

const routes = [
  { path: '/', redirect: '/customers' },
  { path: '/customers', component: () => import('@/views/customer/CustomerList.vue'), meta: { menu: '/customers' } },
  { path: '/customers/:id', component: () => import('@/views/customer/CustomerDetail.vue'), meta: { menu: '/customers' } },
  { path: '/candidates', component: () => import('@/views/candidate/CandidateList.vue'), meta: { menu: '/candidates' } },
  { path: '/candidates/:id', component: () => import('@/views/candidate/CandidateDetail.vue'), meta: { menu: '/candidates' } },
  { path: '/scenes', component: () => import('@/views/scene/SceneList.vue'), meta: { menu: '/scenes' } },
  { path: '/scenes/:id', component: () => import('@/views/scene/SceneDetail.vue'), meta: { menu: '/scenes' } },
  { path: '/plans', component: () => import('@/views/plan/PlanList.vue'), meta: { menu: '/plans' } },
  { path: '/plans/:id', component: () => import('@/views/plan/PlanDetail.vue'), meta: { menu: '/plans' } },
  { path: '/effects', component: () => import('@/views/effect/EffectList.vue'), meta: { menu: '/effects' } },
  { path: '/effects/:id', component: () => import('@/views/effect/EffectDetail.vue'), meta: { menu: '/effects' } },
  { path: '/:pathMatch(.*)*', redirect: '/customers' }
]

export default createRouter({ history: createWebHistory(), routes })

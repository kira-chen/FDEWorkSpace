// 项目计划接口
import { reply } from './mockPersist'
import * as m from './planMock'

export const fetchPlans = (q) => reply(m.listPlans(q))
export const fetchPlanById = (id) => reply(m.getPlan(id))
/** 按场景卡片取计划（不存在时自动创建） */
export const fetchPlan = (sceneId) => reply(m.getPlanByScene(sceneId))
export const saveMembers = (sceneId, members) => reply(m.saveMembers(sceneId, members))
export const saveAcceptance = (sceneId, acceptance) => reply(m.saveAcceptance(sceneId, acceptance))
export const saveTask = (sceneId, task) => reply(m.saveTask(sceneId, task))
export const deleteTask = (sceneId, rid) => reply(m.removeTask(sceneId, rid))
export const swapTasks = (sceneId, a, b) => reply(m.swapTasks(sceneId, a, b))

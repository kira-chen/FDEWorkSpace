// 场景卡片接口
import { reply } from './mockPersist'
import * as m from './sceneMock'

export const fetchScenes = (q) => reply(m.listScenes(q))
export const fetchScene = (id) => reply(m.getScene(id))
export const createScene = (data) => reply(m.createScene(data))
/** 更新基本信息 / 交付包板块 / 状态（局部字段） */
export const updateScene = (id, patch) => reply(m.updateScene(id, patch))
export const deleteScene = (id) => reply(m.removeScene(id))
export const BIND_SOURCES = m.BIND_SOURCES

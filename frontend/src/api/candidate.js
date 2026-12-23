// 候选场景接口
import { reply } from './mockPersist'
import * as m from './candidateMock'
import { convertCandidate } from './sceneMock'

export const fetchCandidates = (q) => reply(m.listCandidates(q))
export const fetchCandidate = (id) => reply(m.getCandidate(id))
export const saveCandidate = (id, data) => reply(id ? m.updateCandidate(id, data) : m.createCandidate(data))
export const abandonCandidate = (id, reason) => reply(m.abandonCandidate(id, reason))
export const deleteCandidate = (id) => reply(m.removeCandidate(id))
/** 转为场景卡片，返回新卡片 */
export const convertToScene = (id) => reply(convertCandidate(id))

// 成效分析接口
import { reply } from './mockPersist'
import * as m from './evaluationMock'

export const fetchEvaluations = () => reply(m.listEvaluations())
export const fetchEvaluation = (id) => reply(m.getEvaluation(id))
export const fetchEvaluationByScene = (sceneId) => reply(m.getEvaluationByScene(sceneId))
export const createEvaluationTask = (workspaceId, targetType, targetRid) => reply(m.createTask(workspaceId, targetType, targetRid))
export const fetchEvaluationTask = (id) => reply(m.getTask(id))
export const saveCases = (id, cases, setId) => reply(m.saveCases(id, cases, setId))
export const createTestSet = (id, name) => reply(m.createTestSet(id, name))
export const deleteTestSet = (id, setId) => reply(m.deleteTestSet(id, setId))
/** 执行一轮：onProgress(done, total) 用于页面展示进度，不经过 reply（避免整轮等待才回调） */
export const runRound = (id, onProgress, setId) => m.runRound(id, onProgress, setId)
export const judgeItem = (id, roundId, rid, judgement, note) => reply(m.judgeItem(id, roundId, rid, judgement, note))
export const roundAccuracy = m.roundAccuracy
export const roundJudgedCount = m.roundJudgedCount

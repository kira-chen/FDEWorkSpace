import { uid, now, copy, check } from './common.js'
import { createPlan } from './plans.js'

export function convert(db, candidate) {
  check(candidate.status === '候选中' && !candidate.sceneId && !candidate.deletedAt, '候选场景已处理')
  const id = uid('SCN')
  const flows = candidate.workItems.map((w, i) => ({
    rid: uid('F'),
    name: w.item,
    description: (i === 0 && candidate.solutionNeed) || w.plan || '',
    steps: '',
    nodes: [],
    dependencies: [],
    files: i === 0 ? copy(candidate.flowCharts) : [],
  }))
  const scene = {
    id,
    candidateId: candidate.id,
    customerId: candidate.customerId,
    owner: '林知远',
    revision: 1,
    flows,
    skills: [],
    resources: [],
    knowledge: '',
    connectors: '',
    ontology: '',
    criteria: '',
    threshold: 90,
    remark: '',
    extensions: [],
    app: { name: candidate.positionName + '工作台', mode: '独立应用', audience: '', pages: [], files: [] },
    position: { code: '', version: 'v1.0.0', sop: '', status: '待配置', history: [] },
    acceptance: { status: '未提交', records: [] },
    updatedAt: now(),
  }
  db.scenes.unshift(scene)
  db.plans.unshift(createPlan(scene))
  Object.assign(candidate, { status: '已转化', sceneId: id, updatedAt: now() })
  return id
}

import { sceneName, customerName } from './common.js'
import { stage } from './scenes.js'
import { planStats } from './plans.js'
import { evaluationStats } from './evaluation.js'
export function projects(db) {
  return db.scenes.map((scene) => {
    const plan = db.plans.find((p) => p.sceneId === scene.id)
    return {
      scene,
      plan,
      name: sceneName(db, scene.id),
      customer: customerName(db, scene.customerId),
      status: stage(db, scene),
      ...planStats(plan),
    }
  })
}
export function inbox(db) {
  const list = []
  for (const row of projects(db)) {
    const { scene, plan, name, status, risks } = row
    const add = (label, title, url, type, weight) => list.push({ label, title, name, url, type, weight })
    if (risks) add('项目风险', risks + ' 项任务逾期或阻塞', '/plans/' + plan.id + '?risk=risks', 'danger', 1)
    if (status === '待验收')
      add('客户验收', '确认交付清单与验收意见', '/acceptance/' + scene.id, 'success', 3)
    if (status === '待提交' || status === '已退回')
      add(
        '交付验收',
        status === '待提交' ? '提交客户验收' : '处理退回意见',
        '/acceptance/' + scene.id,
        'warning',
        2,
      )
    if (status === '发布审核')
      add('发布审核', '确认岗位发布申请', '/scenes/' + scene.id + '?tab=position', 'primary', 4)
    if (!['待验收', '已验收'].includes(status) && scene.position.status === '已驳回')
      add(
        '岗位整改',
        scene.position.history[0]?.note || '核对驳回原因',
        '/scenes/' + scene.id + '?tab=position',
        'danger',
        2,
      )
    const tests = db.evaluations.filter((t) => t.sceneId === scene.id).map((t) => evaluationStats(t, scene))
    const pending = tests.reduce((sum, t) => sum + t.pending, 0)
    if (pending)
      add('人工判定', pending + ' 条评测结果待判定', '/evaluation/' + scene.id + '?todo=1', 'primary', 2)
    else if (tests.some((t) => !t.passed))
      add('评测跟进', '检查未达标或待执行的评测', '/evaluation/' + scene.id, 'warning', 5)
  }
  return list.sort((a, b) => a.weight - b.weight)
}

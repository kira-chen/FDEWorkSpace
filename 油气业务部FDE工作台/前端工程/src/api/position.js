// 这里维护的是交付给岗位管理员的设计材料。版本号、发布状态和历史不能由表单改写。
export const positionFields = [
  'code',
  'sop',
  'name',
  'icon',
  'description',
  'claim',
  'questions',
  'intake',
  'automation',
]
export const symbols = ['生产监控', '数据分析', '资料整理', '流程协作']

export function positionOutline(scene, candidate) {
  const topic = scene.flows[0]?.name || candidate.positionName
  return {
    name: candidate.positionName,
    icon: '生产监控',
    description: candidate.solutionNeed || '负责' + topic + '，整理来源信息，提示异常并形成待复核结果。',
    claim:
      '供' +
      (scene.app.audience || candidate.proposer.dept || '业务人员') +
      '使用，需具备相关台账的查看权限。',
    questions: [
      '请整理本班的' + topic + '记录。',
      '哪些记录还缺少来源或关键字段？',
      '请汇总尚待复核的事项和跟进人。',
    ].join('\n'),
    intake: scene.app.pages[0]?.fields || '业务编号、时间、来源、事项',
    automation: '交班前汇总' + topic + '未完成事项，提交当班人员复核。',
  }
}

export function positionChecks(s) {
  const p = s.position
  const questions = (p.questions || '')
    .split('\n')
    .map((v) => v.trim())
    .filter(Boolean)
  const present = (value) => Boolean(value?.trim())
  return [
    ['岗位名称', present(p.name)],
    ['岗位图标', present(p.icon)],
    ['岗位描述', present(p.description)],
    ['领用页文案', present(p.claim)],
    ['3 个示例问题', questions.length === 3 && new Set(questions).size === 3],
    ['岗位 SOP', present(p.sop)],
    ['采集字段', present(p.intake)],
    ['Skill', s.skills.length > 0],
    ['自动化任务', present(p.automation)],
  ].map(([label, ok]) => ({ label, ok }))
}

export function nextVersion(version) {
  const parts = version.split('.')
  parts[2] = Number(parts[2]) + 1
  return parts.join('.')
}

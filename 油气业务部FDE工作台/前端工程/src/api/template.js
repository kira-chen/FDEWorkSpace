import { positionOutline } from './position.js'
import { copy, uid, check } from './common.js'

export function canApply(s) {
  return !s.skills.length && !s.app.pages.length && s.flows.every((f) => !f.nodes.length)
}

// 规则模板只预填待确认的设计草稿。不会替用户确认资源、审核、执行任务或签收。
export function scaffold(source, candidate) {
  check(canApply(source), '已有 Skill、步骤或页面，不能套用初始模板')
  const s = copy(source)
  let i = 0
  for (const f of s.flows) {
    const k = {
      rid: uid('K'),
      name: '辅助处理 · ' + ++i + ' · ' + f.name.slice(0, 75),
      description: f.description || '核对输入完整性，生成' + f.name + '草稿并列出待核实项。',
      resourceIds: s.resources.filter((r) => !r.later).map((r) => r.rid),
    }
    s.skills.push(k)
    f.nodes = [
      {
        name: '读取业务记录',
        executor: '系统',
        action: '核对来源与授权范围，缺少关键数据时返回补录。',
        skillId: '',
      },
      { name: '整理业务草稿', executor: '数字员工', action: '汇总依据，标记冲突与缺项。', skillId: k.rid },
      { name: '复核确认', executor: '人工', action: '根据来源核对结果，确认或退回。', skillId: '' },
    ]
    if (s.app.mode !== '仅集成岗位')
      s.app.pages.push({
        rid: uid('P'),
        module: '业务处理',
        name: f.name,
        description: k.description,
        fields: '记录编号、业务日期、班组、事项',
        priority: 'P0',
        skillIds: [k.rid],
      })
  }
  s.app.audience ||= candidate.proposer.dept || candidate.proposer.position || candidate.positionName
  s.position.sop ||= '仅处理已授权的业务记录。先核对来源，再生成摘要与待核实项，最后交由业务人员复核。'
  s.criteria ||= '使用双方确认的脱敏样本进行逐条判定，核对关键字段、异常提示和人工复核。'
  for (const [key, value] of Object.entries(positionOutline(s, candidate))) s.position[key] ||= value
  return s
}

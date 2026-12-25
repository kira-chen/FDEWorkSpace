import { dateTime } from '../api/common.js'

// 一次交付可在同一版本多次提交。以提交事件划分批次，不能用版本号或时间分组。
export function acceptanceBatches(acceptance) {
  const batches = []
  for (const { snapshot, ...event } of [...acceptance.records].reverse()) {
    if (snapshot) batches.push({ number: batches.length + 1, snapshot, events: [] })
    const batch = batches.at(-1)
    batch.events.push(event)
    batch.status = event.status === '未提交' ? '已撤回' : event.status
  }
  return batches.reverse()
}

const entriesOf = (items) => (Array.isArray(items) ? items : [])

export function deliveredResources(scope) {
  return scope.resources.filter((r) => !r.later || scope.skills.some((k) => k.resourceIds?.includes(r.rid)))
}

// 历史备份可能仍带有原件。下载时再次执行本期范围及附件边界，不改写原始存档。
export function deliveryPackage({ number, status, snapshot, events }) {
  const app = snapshot.app.mode === '仅集成岗位' ? { ...snapshot.app, pages: [], files: [] } : snapshot.app
  const materials = { ...snapshot, app, resources: deliveredResources(snapshot) }
  return JSON.stringify(
    { number, status, snapshot: materials, records: events },
    (key, value) => (key === 'dataUrl' ? undefined : value),
    2,
  )
}

export function standardChecked(standard, record) {
  return record?.ok === true && ['metric', 'target', 'method'].every((key) => standard[key] === record[key])
}

export const eventName = (event) =>
  ({
    待验收: '提交验收',
    未提交: '撤回申请',
    已退回: '退回整改',
    已验收: '验收通过',
  })[event.status]

const join = (values) => values.filter(Boolean).join(' · ')
const named = (rows, ids) =>
  rows
    .filter((r) => ids?.includes(r.rid))
    .map((r) => r.name)
    .join('、')
const files = (list) =>
  entriesOf(list)
    .map((f) => {
      const info = join([Number.isFinite(f.size) && f.size + ' 字节', f.uploadedAt && dateTime(f.uploadedAt)])
      return (f.name || '文件名未记录') + (info ? '（' + info + '）' : '')
    })
    .join('、')
const readiness = (flag) => (flag == null ? '就绪情况未记录' : flag ? '已就绪' : '未就绪')
export const accuracy = (t) => (Number.isFinite(t.accuracy) ? t.accuracy.toFixed(2) + '%' : '—')

// 查阅材料与验收单共用各自提交时的原文，避免补写后续变动的档案或重测结果。
export function materialSections(s, decision) {
  const standards = entriesOf(s.plan.standards)
  const resources = deliveredResources(s)
  const rows = [
    {
      title: '业务目标与验收约定',
      entries: [
        ['现状', s.baseline],
        ['目标', s.goal],
        ['验收约定', s.criteria],
        ['评测达标线', '每项准确率 ≥ ' + s.threshold + '%'],
        ...(!standards.length ? [['验收指标', '本次提交未留存分项指标，请按验收约定核对']] : []),
        ...standards.map((standard, i) => [
          standard.metric,
          join([
            '目标 ' + (standard.target || '未记录'),
            '验证方式 ' + (standard.method || '未记录'),
            decision?.status === '已验收' &&
              (standardChecked(standard, decision.checks?.[i]) ? '已核对' : '核对结果未记录'),
          ]),
        ]),
      ],
    },
    {
      title: '评测依据',
      entries: s.tests.flatMap((t) => [
        [
          t.name,
          join([
            t.target,
            t.round ? '第 ' + t.round + ' 轮' : '轮次未记录',
            '正确 ' + (t.correct ?? '—') + ' / ' + (t.total ?? '—'),
            accuracy(t),
            t.latest && dateTime(t.latest.ranAt),
          ]),
        ],
        ...(entriesOf(t.latest?.items).length
          ? t.latest.items.map((item, i) => [
              '用例 ' + (i + 1) + ' · ' + (item.judgement || '判定未记录'),
              [
                '输入　' + (item.input || '未记录'),
                '标准答案　' + (item.expected || '未记录'),
                '实际输出　' + (item.output || item.error || '未记录'),
                '输出来源　' + (item.source || '未记录'),
                item.note && '判定说明　' + item.note,
                item.judgedAt && '判定时间　' + dateTime(item.judgedAt),
              ]
                .filter(Boolean)
                .join('\n'),
            ])
          : [['用例明细', '本次提交未留存用例明细']]),
      ]),
    },
    {
      title: '岗位与业务流程',
      entries: [
        ['发布岗位', join([s.position.name, s.position.code, s.position.version, s.position.status])],
        ['岗位图标', s.position.icon],
        ['岗位描述', s.position.description],
        ['领用页文案', s.position.claim],
        ['示例问题', s.position.questions],
        ['采集字段', s.position.intake],
        ['自动化任务', s.position.automation],
        ['岗位 SOP', s.position.sop],
        ...s.flows.flatMap((f) => [
          [f.name, f.description || f.steps],
          ...entriesOf(f.nodes).map((node, i) => [
            '步骤 ' + (i + 1) + ' · ' + node.name,
            join([node.executor, node.action, node.skillId && 'Skill ' + named(s.skills, [node.skillId])]),
          ]),
          ...entriesOf(f.dependencies).map((d) => ['依赖数据', join([d.name, readiness(d.ready), d.note])]),
          ['流程图清单', files(f.files)],
        ]),
      ],
    },
    {
      title: 'Skill',
      entries: s.skills.map((k) => [k.name, join([k.description, named(resources, k.resourceIds)])]),
    },
    ...['知识', '连接器'].map((type) => ({
      title: type,
      entries: resources
        .filter((r) => r.type === type)
        .map((r) => [
          r.name,
          join([
            r.description,
            r.provider,
            type === '连接器' && r.protocol,
            type === '连接器' && r.access,
            r.later && '后续规划 · 本期已引用',
            readiness(r.ready),
            type === '知识' && entriesOf(r.files).length && '知识原件清单 ' + files(r.files),
          ]),
        ]),
    })),
    {
      title: '应用设计',
      entries: [
        [
          '交付方式',
          s.app.mode === '仅集成岗位' ? s.app.mode : join([s.app.mode, s.app.name, s.app.audience]),
        ],
        ['总体说明', s.app.description],
        ...(s.app.mode === '仅集成岗位' ? [] : s.app.pages).map((page) => [
          join([page.module, page.name]),
          join([
            page.priority,
            page.description,
            page.fields,
            page.manual && !page.skillIds?.length && '人工处理',
            named(s.skills, page.skillIds),
          ]),
        ]),
        ['原型清单', s.app.mode !== '仅集成岗位' && files(s.app.files)],
      ],
    },
    {
      title: '项目成员与任务',
      entries: [
        ...entriesOf(s.plan.members).map((member) => [
          member.name,
          join([member.side, member.role, member.duty]),
        ]),
        ...s.plan.tasks.map((task) => [
          task.name,
          join([
            task.milestone && '里程碑',
            task.type,
            task.status,
            named(entriesOf(s.plan.members), [task.memberId]),
            task.start,
            task.end,
            task.description,
          ]),
        ]),
      ],
    },
    {
      title: '其他交付信息',
      entries: [
        ['业务本体', s.ontology],
        ...entriesOf(s.extensions).map((e) => [e.name, e.value]),
        ['备注', s.remark],
      ],
    },
  ]
  return rows.map((section) => ({ ...section, entries: section.entries.filter(([, value]) => value) }))
}

// 将用户内容作为文本导出，避免表单中的标记改变验收单结构。
const safe = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replace(/[\[\]*_#`|~\\]/g, '\\$&')
    .replace(/[\r\n]+/g, ' ')

export function report(s, records, number) {
  const decision = records[0]
  const lines = [
    '# ' + safe(s.name) + ' · 交付验收单',
    '',
    '> 本单记录验收意见，正式签章以双方确认的文件为准。',
    '',
    '- 客户　' + safe(s.customer),
    '- 提交时间　' + dateTime(s.at),
    '- FDE　' + safe(s.owner || '未记录'),
    '- 交付版本　R' +
      s.revision +
      ' / ' +
      safe(s.position.code) +
      ' ' +
      safe(s.position.version || '版本未记录'),
    '- 本次状态　' +
      (number ? '第 ' + number + ' 次提交 · ' : '') +
      (decision.status === '未提交' ? '已撤回' : safe(decision.status)),
    '',
    '## 本次验收记录',
    '',
    ...[...records]
      .reverse()
      .map(
        (r) => '- ' + dateTime(r.at) + ' · ' + safe(r.actor) + ' · ' + eventName(r) + ' · ' + safe(r.note),
      ),
    ...materialSections(s, decision).flatMap(({ title, entries }) => [
      '',
      '## ' + title,
      '',
      ...(entries.length ? entries.map(([key, value]) => '- **' + safe(key) + '**　' + safe(value)) : ['无']),
    ]),
  ]
  return lines.join('\n')
}

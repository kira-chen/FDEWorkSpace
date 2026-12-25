// 预览仅使用当前交付包和临时输入。避免把示例生成器接入真实接口或持久化层。
const examples = {
  repair: ['整改跟踪', '联合站维修方反馈工单 WO-017 已修复，尚未收到现场核实记录。'],
  reception: ['来电受理', '传感器离线，预计 09:00 恢复，由值班员跟进。'],
  recovery: ['恢复巡检', '甲区 17 号井已到计划恢复时间，现场尚未确认。'],
  alarm: ['报警复核', '同一井号存在一条通信异常报警，需关联来电和巡检信息。'],
  production: ['产量比对', '甲区日报产油 238 吨，同期同口径计量汇总 236 吨。'],
  shift: ['交接班', '东站早班已完成 8 项巡检，另有 2 项待晚班复核。'],
  report: ['日报汇总', '甲区开井 35 口，日产油 68.4 吨，产水量暂未上报。'],
  patrol: ['巡检归档', '东段 4 号点巡检照片已上传，现场记录待复核。'],
  archive: ['资料预审', '井筒工程资料含目录、施工记录、完工报告，缺少复核签字。'],
  general: ['业务记录', '收到一份早班记录，6 项已完成，另 1 项需业务人员复核。'],
}

function kindOf(title) {
  for (const [pattern, kind] of [
    [/整改|维修反馈/, 'repair'],
    [/报警|告警/, 'alarm'],
    [/恢复|到期/, 'recovery'],
    [/来电|电话/, 'reception'],
    [/产量|差异|比对/, 'production'],
    [/交班|交接班|晨会/, 'shift'],
    [/日报|汇总表/, 'report'],
    [/巡检/, 'patrol'],
    [/资料|完整性/, 'archive'],
  ])
    if (pattern.test(title)) return kind
  return 'general'
}

export function previewDefinition(scene, page) {
  const skills = scene.skills.filter((skill) => page.skillIds?.includes(skill.rid))
  const resourceIds = new Set(skills.flatMap((skill) => skill.resourceIds || []))
  const resources = (scene.resources || []).filter((resource) => resourceIds.has(resource.rid))
  const pageKind = kindOf(page.name)
  const kind = pageKind === 'general' ? kindOf(skills.map((skill) => skill.name).join(' ')) : pageKind
  const labels = [
    ...new Set(
      (typeof page.fields === 'string' ? page.fields : '')
        .split(/[、,，;；\n]/)
        .map((label) => label.trim())
        .filter(Boolean),
    ),
  ]
  if (!labels.length) labels.push('业务描述')
  return { kind, skills, resources, labels, manual: !!page.manual && !skills.length }
}

function fieldValue(label, kind) {
  const values = [
    [/井号|井名/, '甲区 17 号井'],
    [/班组/, '采油一班'],
    [/报警编号|告警编号/, 'ALM-017'],
    [/日期/, '12 月 18 日'],
    [/来电时间|登记时间/, '08:10'],
    [/报警时间|发生时间/, '09:06'],
    [/时间/, '09:00'],
    [/核实状态|处理状态/, '待现场确认'],
    [/关联事件/, '甲区 17 号井 08:10 来电，计划恢复时间已到，反馈待确认'],
    [/来源编号|编号|单号|记录号/, 'YW-017'],
    [/复核意见|审批意见/, '待业务负责人核对原始记录'],
    [/事件|事项|内容|描述|记录详情|来源|反馈|详情/, examples[kind][1]],
    [/人员|姓名|负责人|经办人/, '王工'],
    [/区块|区域/, '甲区'],
    [/数量|次数/, '6'],
  ]
  return (
    values.find(([pattern]) => pattern.test(label))?.[1] ||
    (kind === 'general' ? '示例' + label : examples[kind][1])
  )
}

export function previewValues(definition, handoff) {
  return definition.labels.map((label) => {
    if (handoff) {
      if (/井号|井名/.test(label) && handoff.well) return handoff.well
      // 计划恢复时间不可用于推测报警的实际发生时间。
      if (definition.kind === 'recovery' && /计划时间|计划恢复时间|预计恢复时间|到期时间/.test(label))
        return handoff.due || ''
      if (/关联事件/.test(label) && handoff.summary?.length <= 500) return handoff.summary
      if (/核实状态|处理状态/.test(label)) return '待现场确认'
      return ''
    }
    return fieldValue(label, definition.kind).slice(0, 500)
  })
}

function extractTime(text) {
  return text.match(/(?:预计|计划|到期)[^\d]{0,8}((?:[01]?\d|2[0-3])[:：][0-5]\d)(?!\d)/)?.[1]
}

function findings(kind, text, due, name) {
  switch (kind) {
    case 'repair':
      return [
        '整改核实记录',
        '维修回报仅登记为反馈。请分别核对中控与现场记录、恢复凭据和关闭授权，缺失项转人工跟进。',
      ]
    case 'reception':
      return [
        '来电记录',
        due
          ? '预计恢复时间为 ' + due + '。建议在到期时复核现场反馈。'
          : '未识别到预计恢复时间，请联系来电人确认。',
      ]
    case 'recovery':
      return ['巡检复核单', '已按井号和计划时间整理核实信息。请结合现场反馈复核恢复状态，不自动销项。']
    case 'alarm':
      return ['报警复核单', '已整理报警与关联事件。请人工核实井号、时间和现场反馈，保留报警原始记录。']
    case 'production': {
      const amounts = [...text.matchAll(/(-?\d+(?:\.\d+)?)\s*吨/g)].map((match) => Number(match[1]))
      if (
        amounts.length === 2 &&
        text.includes('同口径') &&
        !/不同口径|非同口径|口径不|\d[,，]\d/.test(text) &&
        amounts.every((value) => Number.isFinite(value) && value >= 0 && value < 1e10)
      ) {
        const diff = Math.round((amounts[0] - amounts[1]) * 100) / 100
        return [
          '产量差异记录',
          '按输入顺序计算，' + amounts[0] + ' 吨 − ' + amounts[1] + ' 吨 = ' + diff + ' 吨。请复核统计周期。',
        ]
      }
      return ['产量差异记录', '请补齐并核实两组数据的单位、周期和统计口径，再计算差异。']
    }
    case 'shift':
      return ['交接摘要', '已提取交接信息。请确认未完成事项的责任班组、跟进人和时间。']
    case 'report':
      return [
        '日报核对单',
        /缺|暂未|未报/.test(text)
          ? '发现缺报描述，请保留空值并向来源班组核实。'
          : '请核对数据日期、指标口径与计量单位。',
      ]
    case 'patrol':
      return ['巡检归档单', '已按记录整理巡检信息。请核对巡检地点与现场凭证。']
    case 'archive':
      return [
        '资料预审单',
        /缺|暂未/.test(text) ? '记录中存在缺项，请补齐材料后再复核。' : '请核对目录、签字与归档版本。',
      ]
    default:
      return [name || '业务记录', '已按应用配置整理输入字段。请核实记录内容及后续经办人。']
  }
}

// 预览中的人工确认仅针对记录本身，不代表设备状态、数据真实性或业务结论已获确认。
export async function previewDraft(page, definition, values) {
  if (!definition.manual && !definition.skills.length)
    throw new Error('当前功能尚未绑定有效的 Skill，请先完善应用设计')
  const entries = definition.labels.map((label, index) => ({
    label,
    value: String(values[index] || '').trim(),
  }))
  if (!entries.some((row) => row.value)) throw new Error('请至少填写一项业务信息')
  if (entries.some((row) => row.value.length > 500)) throw new Error('每个字段最多 500 字')
  if (['reception', 'alarm', 'recovery'].includes(definition.kind)) {
    const invalid = entries.find(
      ({ label, value }) =>
        /^(来电|报警|发生|到期|预计恢复|计划恢复|计划)时间$/.test(label) &&
        value &&
        !/^(?:[01]?\d|2[0-3])[:：][0-5]\d$/.test(value),
    )
    if (invalid)
      throw Object.assign(new Error(invalid.label + '请使用 24 小时制，如 08:10'), { field: invalid.label })
  }
  const missing = entries.filter((row) => !row.value).map((row) => row.label)
  const text = entries.map((row) => row.value).join('，')
  const well = entries.find((row) => /井号|井名/.test(row.label))?.value || ''
  const due =
    entries.find((row) => /计划时间|预计恢复时间|计划恢复时间|到期时间/.test(row.label))?.value ||
    extractTime(text) ||
    ''
  const [title, suggestion] = findings(definition.manual ? 'general' : definition.kind, text, due, page.name)
  const summary = entries
    .filter((row) => row.value)
    .map((row) => row.label + ' ' + row.value)
    .join('，')
  await new Promise((resolve) => setTimeout(resolve, 420))
  return { title, well, due, summary, suggestion, entries, missing }
}

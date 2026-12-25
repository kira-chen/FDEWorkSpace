import { positionOutline } from './position.js'
import { newCustomer, newCandidate } from './discovery.js'
import { uid, now, today } from './common.js'
import { convert } from './convert.js'
import { normalize, acceptanceAction } from './scenes.js'
import { createPlan } from './plans.js'
import { createEvaluation } from './evaluation.js'

const accounts = [
  [
    '新疆油田数智公司',
    '新疆维吾尔自治区',
    '克拉玛依市',
    '油气生产数字化、采油厂信息化运维',
    '生产指挥中心',
    '周建明',
  ],
  ['西北油田分公司', '新疆维吾尔自治区', '乌鲁木齐市', '油藏评价、采油及生产运行管理', '生产运行部', '何静'],
  ['长庆油田采气一厂', '陕西省', '西安市', '天然气集输、场站值守和巡检', '集气站', '刘勇'],
  ['渤海油气生产中心', '天津市', '滨海新区', '海上采油、作业管理和报表汇总', '生产技术科', '许芸'],
  ['川东天然气运营公司', '四川省', '成都市', '天然气管网运营与设备管理', '设备管理部', '郑斌'],
  ['东北油田工程研究院', '黑龙江省', '大庆市', '井筒工程技术研究、资料管理', '技术资料室', '唐玲'],
]
const projects = [
  [
    0,
    '采油厂中控监控分析师',
    '现场来电受理与电子记录',
    '集中来电依赖纸笔，报警与作业记录分散',
    '高峰每分钟接听 5–6 通，每人每天约 600 条报警，复核约 4 小时',
    '目标每分钟受理 15 通，报警复核缩短至每天 2 小时',
    '来电受理',
    70,
    'pending',
  ],
  [
    1,
    '油藏动态分析师',
    '产量差异核对',
    '日报与计量汇总需逐井核对',
    '每日用时约 90 分钟',
    '日核对耗时降至 30 分钟',
    '产量比对',
    100,
    'passed',
  ],
  [
    2,
    '集气站交接班助手',
    '场站交接班摘要',
    '跨班组遗留事项容易漏记',
    '每班交接需 40 分钟',
    '缩短至 15 分钟，遗留项都有跟进人',
    '交班核查',
    100,
    'passed',
  ],
  [
    3,
    '海上平台生产日报员',
    '日报字段提取',
    '多个平台日报字段和单位不一致',
    '每日手动汇总 12 份表',
    '完整提取字段并标记冲突值',
    '日报汇总',
    80,
    'failed',
  ],
  [
    4,
    '管线巡检记录员',
    '巡检记录分类',
    '纸质记录检索慢，历史问题难追踪',
    '每周清点两百条记录',
    '按管段归集，缩短资料检索时间',
    '巡检归档',
    40,
  ],
  [
    5,
    '钻完井资料审核员',
    '资料完整性检查',
    '同一口井的工程档案分散',
    '每批约 3 小时',
    '批量定位缺件和版本差异',
    '资料预审',
    20,
  ],
  [
    0,
    '井区生产晨会助理',
    '晨会要点生成',
    '班报归集依赖人工摘抄，遗漏未闭环事项',
    '每日汇总耗时 50 分钟',
    '生成待办清单，准备时间缩短至 15 分钟',
    '汇总交班记录',
  ],
  [
    1,
    '注水报表核对员',
    '报表一致性核查',
    '各站报表字段不一致',
    '每周核对约 60 张报表',
    '识别缺失字段及不一致单位',
    '对照报表',
  ],
  [
    2,
    '场站设备台账员',
    '台账归集',
    '设备资料跨目录检索费时',
    '月末集中整理 2 天',
    '按设备编码归档，支持来源追溯',
    '核对设备编码',
  ],
  [
    0,
    '联合站故障整改跟踪员',
    '整改反馈核对',
    '维修回报和现场核实分散，容易把反馈当作已关闭',
    '技术组安排维修，责任人反馈后仍需中控与现场核实',
    '追踪未反馈和核实未通过事项，保留通知送达与人工跟进证据',
    '登记整改反馈',
  ],
  [5, '工程纪要整理员', '纪要归纳', '多来源纪要难合并', '每周处理 8 份', '合并重复待办', '纪要整理'],
]
function makePackage(scene, c, project, index) {
  const [, name, skill, , , , flow, progress] = project
  const primary = index === 0
  const resources = [
    [
      '知识',
      primary ? '采油二厂交接班规程' : flow + '操作规范',
      '岗位职责、复核边界与例外情况',
      '客户业务部门',
    ],
    [
      '连接器',
      primary ? 'SCADA 历史运行参数' : flow + '数据服务',
      primary ? '仅脱敏样本可用，现场实时数据接口待客户确认' : '按业务编号查询来源和记录明细',
      '信息中心',
    ],
    ['连接器', primary ? '来电记录台账' : flow + '草稿库', '保存草稿，由业务人员复核后提交', '信息中心'],
  ].map(([type, name, description, provider], i) => ({
    rid: uid('R'),
    name,
    type,
    description,
    provider,
    ready: index !== 4 || i !== 1,
    ...(type === '连接器'
      ? { protocol: i === 1 ? 'API' : 'MCP', access: i === 2 ? '写入草稿' : '只读' }
      : { files: [] }),
  }))
  if (primary) {
    resources.splice(2, 1)
    for (const [name, access, description, later] of [
      ['list_call_intake_records', '读', '按井号或处理状态查询来电记录，返回分页明细。'],
      ['create_call_intake_record', '写', '登记来电，按请求编号去重，复核后提交。'],
      ['update_call_intake_record', '写', '续记处理进度、跟进人和预计恢复时刻。'],
      ['review_call_intake_record', '写', '登记复核人、复核时间及证据来源。'],
      ['delete_call_intake_record', '写', '授权人员确认后逻辑删除，保留原因与审计记录。'],
      ['运行参数自动更新', '读写', '待现场确认采集频次、网络和授权范围。', true],
      ['工单相关', '读写', '待确认工单字段与整改反馈的回填权限。', true],
    ])
      resources.push({
        rid: uid('R'),
        name,
        type: '连接器',
        protocol: 'MCP',
        access,
        description,
        provider: '信息中心',
        later: !!later,
        ready: !later,
      })
  }
  scene.resources = resources
  const skills = primary
    ? [
        [skill, '识别来电上下文，抽取时间、班组、井号、事项、预计恢复时间和跟进人，缺项时发起补问。'],
        ['油井 SCADA 定位与上下文', '校验井号，按授权范围读取运行上下文。'],
        ['油井作业跟进', '从来电提取计划恢复时间，形成巡检提醒草稿。'],
        ['油井恢复巡检', '联合查看参数、报警和计划作业记录，列出待核实项。'],
        ['现场咨询跟进', '记录现场反馈，补全下一次复核所需的信息。'],
        ['油井报警研判', '关联作业背景与历史趋势，提供证据索引和复核草稿。'],
        ['油井事件闭环核验', '核对反馈记录和复核人，标注缺失的闭环凭据。'],
      ]
    : [
        [skill, c.solutionNeed],
        ['异常信息核对', '定位缺失项和矛盾信息，附原始记录供人工复核。'],
      ]
  scene.skills = skills.map(([name, description], i) => ({
    rid: uid('K'),
    name,
    description,
    resourceIds: primary
      ? [
          [0, 2, 3, 4],
          [0, 1],
          [0, 2, 4],
          [0, 1, 2],
          [0, 4],
          [0, 1, 2],
          [0, 5],
        ][i].map((j) => resources[j].rid)
      : [resources[0].rid, resources[(i % 2) + 1].rid],
  }))
  const labels = primary ? ['来电受理', '参数恢复巡检', '报警分析复核'] : [flow]
  scene.flows = labels.map((name, i) => {
    const k = scene.skills[[0, 3, 5][i]]
    return {
      rid: uid('F'),
      name,
      description: c.workItems[i].plan,
      files: [],
      nodes: [
        {
          name: primary ? ['接听来电', '到期提醒', '接收报警'][i] : '读取记录',
          executor: '系统',
          action: '校验来源和访问范围',
          skillId: '',
        },
        { name: k.name, executor: '数字员工', action: k.description, skillId: k.rid },
        { name: '人工复核', executor: '人工', action: '核对证据，确认或退回草稿', skillId: '' },
      ],
      dependencies: [
        {
          name: primary ? ['来电转写与坐席信息', '运行参数历史样本', '报警与历史趋势'][i] : flow + '样本',
          ready: true,
          note: primary
            ? [
                '来电使用脱敏转写，通话组件与录音待调研',
                '历史样本已就绪，现场实时数据接口待客户确认',
                '使用历史参数、阈值与来电记录样例',
              ][i]
            : '已完成脱敏',
        },
      ],
    }
  })
  scene.ontology = primary
    ? '油井 → 作业事件 → 报警记录 → 复核单，以井号和事件时间关联。'
    : '业务对象通过记录编号关联来源材料和复核记录。'
  scene.criteria = '按双方确认的脱敏样例逐条复核，缺项须显式提示，输出可追溯至来源，保留人工确认环节。'
  scene.app = {
    name: primary ? '中控值班台' : flow + '工作台',
    audience: c.proposer.dept + '值班人员',
    mode: '独立应用',
    description: primary
      ? '以井号和事件时间串联电话记录、恢复巡检与报警，保留人工复核和交班追踪。'
      : '整理来源材料，展示岗位处理建议并保留复核结果。',
    files: [],
    pages: scene.flows.map((f, i) => ({
      rid: uid('P'),
      name: f.name,
      module: primary ? ['来电管理', '作业跟进', '报警管理'][i] : '业务处理',
      description: f.description,
      fields: primary
        ? ['来电时间、班组、井号、事项', '井号、到期时间、核实状态', '报警编号、发生时间、关联事件'][i]
        : '记录编号、业务日期、来源、复核意见',
      priority: 'P0',
      skillIds: [f.nodes[1].skillId],
    })),
  }
  if (primary) {
    scene.remark =
      '试点仅使用脱敏样本。现场实时接口待确认，通话组件与录音待调研。只提供信息整理、复核和跟进，不执行设备控制。'
    scene.extensions = [
      {
        rid: uid('ext'),
        name: '后续范围',
        value: '启停请求记录与结果跟踪、报警呼出反馈反查、智能交接班与生产信息汇总。',
      },
    ]
  }
  const status = progress >= 70 ? '已发布' : index === 5 ? '审核中' : '待配置'
  scene.position = {
    ...positionOutline(scene, c),
    icon: ['生产监控', '数据分析', '流程协作', '资料整理', '生产监控', '资料整理'][index],
    code: 'IW-OG-' + (1001 + index),
    sop: '读取授权数据，依次完成' + labels.join('、') + '。缺少依据时标为待核实，所有草稿均由业务人员确认。',
    version: 'v1.0.0',
    status,
    history: [],
  }
  if (status !== '待配置')
    scene.position.history.push({
      at: now(),
      status,
      version: 'v1.0.0',
      revision: 1,
      code: scene.position.code,
      note: '试点岗位首版',
    })
  normalize(scene)
}

export function emptyData() {
  return { customers: [], candidates: [], scenes: [], plans: [], evaluations: [], logs: [] }
}
export function seed() {
  const db = emptyData()
  const ago = (hours) => new Date(Date.now() - hours * 3600000).toISOString()
  db.customers = accounts.map(([fullName, province, city, mainBusiness, dept, name], i) => ({
    ...newCustomer(),
    id: uid('CUS'),
    fullName,
    region: [province, city],
    mainBusiness,
    departments: dept + '、信息中心、综合办公室',
    contacts: [{ name, dept }],
    iflytekSales: ['蒋诚', '方妍', '胡洋'][i % 3],
    iflytekConsultant: ['林知远', '陈思源'][i % 2],
    iflytekHistory: i ? '已开展岗位需求调研及样本梳理。' : '采油二厂中控岗位试点，已对接业务与信息化团队。',
    remark: '',
    createdAt: ago(1000 + i),
    updatedAt: ago(i + 1),
  }))
  projects.forEach((project, i) => {
    const [customer, positionName, skill, pain, baseline, expectedValue, item, progress, mode] = project
    const account = db.customers[customer],
      abandoned = i === 10
    const plan =
      i === 0
        ? '抽取来电要素并追问缺项，生成电子记录草稿。'
        : '从业务台账提取数据，完成' + skill + '，标记异常，输出可追溯草稿。'
    const candidate = {
      ...newCandidate(account.id),
      id: uid('CAN'),
      positionName,
      baseline,
      expectedValue,
      solutionNeed: plan,
      workItems: [{ item, pain, plan }],
      proposedAt: today(progress ? -36 + i : -i + 6),
      proposer: { ...account.contacts[0], position: '业务主管' },
      priority: i % 3 === 0 ? '高' : '中',
      dataReady: abandoned ? '受限' : i === 4 || i === 8 ? '待确认' : '可获取',
      createdAt: ago(960 - i),
      updatedAt: ago(i + 1),
      status: abandoned ? '已放弃' : '候选中',
      abandonReason: abandoned ? '现有系统已覆盖该需求，暂不重复建设。' : '',
      sceneId: null,
    }
    if (i === 0)
      candidate.workItems.push(
        {
          item: '参数恢复巡检',
          pain: '纸笔记录分散，需到期逐井检索',
          plan: '到期聚合运行参数和报警状态，整理未恢复清单。',
        },
        {
          item: '报警分析复核',
          pain: '报警量大，跨系统查找作业背景耗时',
          plan: '汇集作业记录、历史参数和报警，为人工复核提供依据。',
        },
      )
    if (i === 0) {
      candidate.dataReady = '待确认'
      candidate.otherInfo =
        '采油二厂试点拟于 2027 年建设。历史参数、报警阈值和电话记录已有部分资料，现场实时运行数据缺失，接口待客户确认，电话组件及录音仍需调研。本期仅使用经业务方确认的脱敏记录。'
    }
    if (i === 9) {
      candidate.proposer.dept = '联合处理站技术组'
      candidate.priority = '高'
      candidate.solutionNeed = candidate.workItems[0].plan =
        '登记维修责任人、整改期限和反馈时间。逾期或通知未送达时保留记录，转人工跟进。'
      candidate.workItems.push(
        {
          item: '整改结果核实',
          pain: '维修方报告已修复时，设备状态仍需确认',
          plan: '核对中控和现场两方反馈。证据不足时维持待核实，未通过时退回整改。',
        },
        {
          item: '整改授权关闭',
          pain: '恢复与关闭记录缺少关联证据',
          plan: '汇总整改、核实与恢复证据，交由授权人员决定是否关闭。',
        },
      )
      candidate.otherInfo = '依据二厂联合处理站调研提炼。先核实整改责任人及反馈凭据，再由现场和中控双向确认。'
    }
    db.candidates.push(candidate)
    if (!progress) return
    convert(db, candidate)
    const scene = db.scenes[0]
    scene.owner = ['林知远', '陈思源', '林知远', '王晨', '赵子航', '陈思源'][i]
    makePackage(scene, candidate, project, i)
    const work = createPlan(scene, progress, account.contacts[0].name)
    if (i === 0) work.tasks[3].description = '用历史运行参数核对字段。现场接口需另行授权确认，不纳入本期。'
    if (i === 4)
      Object.assign(work.tasks[4], {
        start: today(-4),
        end: today(-1),
        status: '已阻塞',
        reason: '客户测试环境尚未开通，待信息中心确认',
      })
    db.plans[0] = work
    if (scene.position.history.length) scene.position.history[0].at = ago(i + 7)
    work.updatedAt = ago(i + 2)
    if (mode) {
      const t = createEvaluation(scene, mode)
      t.updatedAt = ago(i + 1.5)
      t.rounds.forEach((round) => {
        round.ranAt = ago(i + 1.8)
        round.items.forEach((v) => {
          if (v.judgedAt) v.judgedAt = t.updatedAt
        })
      })
      db.evaluations.push(t)
    }
    if (i === 1 || i === 2)
      acceptanceAction(db, 'acceptance.submit', {
        id: scene.id,
        actor: scene.owner,
        note: '已完成试点联调、样例验证和培训交接，请确认本期交付范围。',
      })
    if (i === 2)
      acceptanceAction(db, 'acceptance.pass', {
        id: scene.id,
        actor: '刘勇',
        checks: work.standards.map((r) => ({ ...r, ok: true })),
        note: '符合约定的试点范围，样本核对通过。',
      })
    const a = scene.acceptance
    if (a.snapshot) {
      a.snapshot.at = ago(i + 1 + (i === 2 ? 0.25 : 0))
      a.records.find((v) => v.status === '待验收').at = a.snapshot.at
      if (i === 2) a.records[0].at = ago(i + 1)
    }
    candidate.updatedAt = scene.updatedAt = ago(i + 1)
  })
  db.scenes.reverse()
  db.plans.reverse()
  db.logs = [
    '林知远发起了中控岗位来电受理评测',
    '陈思源提交了油藏动态分析师验收申请',
    '集气站交接班助手通过客户验收',
    '王晨完成了海上平台日报首轮评测',
    '赵子航标记了管线巡检项目阻塞项',
  ].map((title, i) => ({
    title,
    at: ago(i + 1),
    path:
      ['/evaluation/', '/acceptance/', '/acceptance/', '/evaluation/', '/plans/'][i] +
      (i === 4 ? db.plans[i].id : db.scenes[i].id),
  }))
  return db
}

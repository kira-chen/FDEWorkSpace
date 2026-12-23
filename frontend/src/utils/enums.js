// 业务枚举单一定义：value 即存储值，type 为 Tag 颜色
export const CANDIDATE_STATUS = [
  { value: '候选中', type: 'primary' },
  { value: '已转化', type: 'success' },
  { value: '已放弃', type: 'info' }
]
export const TASK_STATUS = [
  { value: '未开始', type: 'info' },
  { value: '进行中', type: 'primary' },
  { value: '已完成', type: 'success' }
]
export const EXECUTORS = [
  { value: '人', color: 'var(--c-exec-human)' },
  { value: '智能体', color: 'var(--c-exec-agent)' },
  { value: '系统', color: 'var(--c-exec-system)' }
]
export const CONNECTOR_TYPES = ['API', 'MCP', '其他']
export const READ_WRITE = ['读', '写', '读写']
export const PRIORITIES = ['P0', 'P1', 'P2']
export const MEMBER_SIDES = ['讯飞', '客户']
export const MEMBER_ROLES = ['项目经理', 'FDE', '开发', '测试', '客户对接人', '其他']
export const TASK_TYPES = ['需求调研', '方案设计', '知识准备', '连接器对接', 'Skill 配置', '定制开发', '测试验收', '上线部署', '培训推广', '其他']
export const JUDGEMENTS = [
  { value: '待判定', type: 'info' },
  { value: '正确', type: 'success' },
  { value: '部分正确', type: 'warning' },
  { value: '错误', type: 'danger' }
]

export const tagType = (list, value) => list.find((s) => s.value === value)?.type || 'info'
export const values = (list) => list.map((s) => s.value)

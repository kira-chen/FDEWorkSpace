// 交付包 8 个板块配置（PRD 03 §3）：改板块 / 列只改这里
// 字段 type：textarea | table | files；表格列 type：input | textarea | select | checkbox | bind（source=绑定来源板块）
import { EXECUTORS, CONNECTOR_TYPES, READ_WRITE, PRIORITIES, values } from '@/utils/enums'

// 业务流程：flowList 动态分组，每条流程含流程名称 + 流程说明 + 流程步骤表 + 流程图 + 数据依赖清单
export const FLOW_ITEM_FIELDS = [
  { key: 'name', label: '流程名称', type: 'input', required: true },
  { key: 'flowDesc', label: '流程说明', type: 'textarea' },
  {
    key: 'flowSteps', label: '流程步骤', type: 'table', rid: 'F', stepBar: true,
    columns: [
      { key: 'name', label: '步骤名称', width: 160 },
      { key: 'executor', label: '执行方', type: 'select', options: values(EXECUTORS), width: 110 },
      { key: 'action', label: '做什么', type: 'textarea' },
      { key: 'skill', label: '对应 Skill', type: 'bind', source: 'skills', width: 200 }
    ]
  },
  { key: 'flowCharts', label: '流程图', type: 'files' },
  {
    key: 'dataDependencies', label: '数据依赖清单', type: 'table', rid: 'DD',
    columns: [
      { key: 'item', label: '数据项', width: 200 },
      { key: 'ready', label: '是否就绪', type: 'checkbox', width: 100 },
      { key: 'note', label: '待办说明', type: 'textarea' }
    ]
  }
]

export const SECTIONS = [
  {
    key: 'flow', title: '业务流程',
    fields: [
      { key: 'flowList', type: 'flowList' }
    ]
  },
  {
    key: 'skills', title: 'Skill',
    fields: [{
      key: 'skills', type: 'table', rid: 'S',
      columns: [
        { key: 'name', label: '名称', width: 160 },
        { key: 'desc', label: '做什么（输入 → 处理 → 输出）', type: 'textarea' },
        { key: 'knowledge', label: '用到的知识', type: 'bind', source: 'knowledge', multiple: true, width: 220 },
        { key: 'connectors', label: '用到的连接器', type: 'bind', source: 'connectors', multiple: true, width: 220 }
      ]
    }]
  },
  {
    key: 'knowledge', title: '知识',
    fields: [{
      key: 'knowledge', type: 'table', rid: 'K',
      columns: [
        { key: 'name', label: '名称', width: 180 },
        { key: 'content', label: '内容说明', type: 'textarea' },
        { key: 'provider', label: '提供方', width: 150 },
        { key: 'obtained', label: '是否已获取', type: 'checkbox', width: 100 }
      ]
    }]
  },
  {
    key: 'connectors', title: '连接器',
    fields: [{
      key: 'connectors', type: 'table', rid: 'C',
      columns: [
        { key: 'system', label: '对接系统', width: 160 },
        { key: 'type', label: '类型', type: 'select', options: CONNECTOR_TYPES, width: 110 },
        { key: 'rw', label: '读写', type: 'select', options: READ_WRITE, width: 110 },
        { key: 'purpose', label: '用途' },
        { key: 'ready', label: '是否已具备', type: 'checkbox', width: 100 }
      ]
    }]
  },
  {
    key: 'customDev', title: '定制化开发',
    hint: '仅当除智能体执行流程被集成外，还需要定开使用页面时填写',
    fields: [
      { key: 'customDevDesc', label: '总体说明', type: 'textarea' },
      {
        key: 'customDev', label: '功能点', type: 'table', rid: 'D',
        columns: [
          { key: 'module', label: '所属模块', width: 130 },
          { key: 'page', label: '页面', width: 130 },
          { key: 'desc', label: '功能描述', type: 'textarea' },
          { key: 'fields', label: '关键字段', type: 'textarea' },
          { key: 'priority', label: '优先级', type: 'select', options: PRIORITIES, width: 100 },
          { key: 'skills', label: '关联 Skill', type: 'bind', source: 'skills', multiple: true, width: 200 }
        ]
      },
      { key: 'customDevFiles', label: '原型 / 设计稿', type: 'files' }
    ]
  },
]

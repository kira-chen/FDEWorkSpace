export const sceneTabs = {
  basic: '基本信息',
  flows: '业务流程',
  skills: 'Skill',
  knowledge: '知识',
  connectors: '连接器',
  ontology: '业务本体',
  app: '应用设计',
  criteria: '验收标准',
  position: '岗位发布',
}

// 保留原型的场景开发入口以及早期的资源依赖链接。
export function sceneTab(value) {
  if (typeof value === 'string' && Object.hasOwn(sceneTabs, value)) return value
  if (value === 'resources') return 'knowledge'
  if (value === 'development') return 'flows'
  return 'basic'
}

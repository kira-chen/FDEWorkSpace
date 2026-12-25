import { normalize } from './scenes.js'

// 只匹配第一版自带的完整样本文案。保留已修改文本、全部业务标识、用户新增内容和历史验收材料。
const legacyCopy = new Map([
  ['演示档案，人员及进度为虚构。', ''],
  [
    '采油二厂试点拟于 2027 年建设。历史参数、报警阈值和电话记录已有部分资料，现场实时运行数据缺失，接口待客户确认，电话组件及录音仍需调研。演示仅使用模拟输入。',
    '采油二厂试点拟于 2027 年建设。历史参数、报警阈值和电话记录已有部分资料，现场实时运行数据缺失，接口待客户确认，电话组件及录音仍需调研。本期仅使用经业务方确认的脱敏记录。',
  ],
  [
    '依据二厂联合处理站调研提炼。流程和字段为演示设计，未连接生产系统。',
    '先核实整改责任人及反馈凭据，再由现场和中控双向确认。',
  ],
  [
    '试点演示仅使用模拟样本。现场实时接口待确认，通话组件与录音待调研。只提供信息整理、复核和跟进，不执行设备控制。',
    '试点仅使用脱敏样本。现场实时接口待确认，通话组件与录音待调研。只提供信息整理、复核和跟进，不执行设备控制。',
  ],
  ['模拟样本已就绪，现场实时数据接口待客户确认', '历史样本已就绪，现场实时数据接口待客户确认'],
  ['来电使用模拟输入，通话组件与录音待调研', '来电使用脱敏转写，通话组件与录音待调研'],
  ['运行参数模拟样本', '运行参数历史样本'],
  ['SCADA 运行参数（模拟）', 'SCADA 历史运行参数'],
  ['仅演示样本可用，现场实时数据接口待客户确认', '仅脱敏样本可用，现场实时数据接口待客户确认'],
  [
    '只对模拟运行参数进行字段联调。真实接口需另行授权确认，不纳入本次演示。',
    '用历史运行参数核对字段。现场接口需另行授权确认，不纳入本期。',
  ],
])
function update(object, field) {
  if (legacyCopy.has(object[field])) object[field] = legacyCopy.get(object[field])
}
export function cleanPreviousSamples(db) {
  for (const c of db.customers) update(c, 'remark')
  for (const c of db.candidates)
    if (['采油厂中控监控分析师', '联合站故障整改跟踪员'].includes(c.positionName)) update(c, 'otherInfo')
  for (const scene of db.scenes) {
    if (
      scene.position.code !== 'IW-OG-1001' ||
      scene.app.name !== '中控值班台' ||
      ['已验收', '待验收'].includes(scene.acceptance.status)
    )
      continue
    update(scene, 'remark')
    for (const f of scene.flows)
      for (const d of f.dependencies) {
        update(d, 'note')
        update(d, 'name')
      }
    for (const r of scene.resources) {
      if (!scene.resources.some((other) => other.name === legacyCopy.get(r.name))) update(r, 'name')
      update(r, 'description')
    }
    normalize(scene)
    for (const task of db.plans.find((p) => p.sceneId === scene.id).tasks) update(task, 'description')
  }
}

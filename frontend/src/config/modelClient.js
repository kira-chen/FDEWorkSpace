// 大模型调用适配层：成效分析模块执行评测轮次时逐条调用
// 改为调用本地转发层（server/modelProxy.js），不再直接持有 Key，解决浏览器 CORS 拦截问题。
// 网关出错时统一捕获，返回 { ok, output, error }，不抛出、不阻塞其他用例。
import { MODEL_PROXY_URL } from './modelApi'

/**
 * 调用模型，返回单条用例的推理结果
 * @param {string} input 用例输入
 * @returns {Promise<{ ok: boolean, output: string, error: string }>}
 */
export async function callModel(input, skill = {}) {
  try {
    const context = [
      `Skill 名称：${skill.name || '未命名 Skill'}`,
      `Skill 描述：${skill.description || '暂无描述'}`,
      `关联知识：${skill.knowledge?.length ? skill.knowledge.join('、') : '无'}`,
      `关联连接器：${skill.connectors?.length ? skill.connectors.join('、') : '无'}`,
      `关键步骤：${skill.steps || '无'}`
    ].join('\n')
    const res = await fetch(MODEL_PROXY_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        messages: [
          { role: 'system', content: `请按照下面的 Skill 定义处理用户输入。\n${context}` },
          { role: 'user', content: input }
        ]
      })
    })
    const data = await res.json().catch(() => null)
    if (!res.ok) {
      const msg = data?.error?.message || data?.message || `HTTP ${res.status}`
      return { ok: false, output: '', error: msg }
    }
    const output = data?.choices?.[0]?.message?.content
    if (typeof output !== 'string' || !output.trim()) {
      return { ok: false, output: '', error: '模型未返回有效内容' }
    }
    return { ok: true, output, error: '' }
  } catch (e) {
    return { ok: false, output: '', error: e?.message || '网络请求失败' }
  }
}

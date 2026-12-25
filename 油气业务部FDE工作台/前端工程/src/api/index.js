import axios from 'axios'
import { copy, now } from './common.js'
import { KEY, restore, commit, envelope, parseBackup } from './persistence.js'
import { seed, emptyData } from './seed.js'
import { discoveryAction } from './discovery.js'
import { plansAction } from './plans.js'
import { evaluationAction } from './evaluation.js'
import { sceneAction, acceptanceAction } from './scenes.js'

const handlers = {
  candidate: discoveryAction,
  customer: discoveryAction,
  scene: sceneAction,
  plan: plansAction,
  evaluation: evaluationAction,
  acceptance: acceptanceAction,
}
export function dispatch(db, action, payload) {
  const handler = handlers[action.split('.')[0]]
  if (!handler) throw new Error('未知业务操作')
  return handler(db, action, payload)
}

// 每个标签页保留最后读到的原文，用于拒绝过期写入。所有请求均由本地 adapter 终止。
let temporary
function browserStorage() {
  if (temporary) return temporary
  try {
    const storage = window.localStorage
    storage.getItem(KEY)
    return storage
  } catch (e) {
    if (window.location.protocol !== 'file:') throw e
    // 只对完全禁用本地文件存储的浏览器启用临时演示。正常写入失败绝不静默降级。
    const data = new Map()
    temporary = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
    return temporary
  }
}
export function createApi(getStorage = browserStorage) {
  let base, item
  return axios.create({
    baseURL: '/api',
    async adapter(config) {
      const storage = getStorage()
      let result, notice
      if (config.method === 'get') {
        const current = restore(storage)
        ;({ base, item, notice } = current)
      } else {
        const { action, payload, title, path } = JSON.parse(config.data)
        let data
        if (action === 'demo.reset') data = seed()
        else if (action === 'demo.empty') data = emptyData()
        else if (action === 'demo.import') data = parseBackup(payload.raw).data
        else {
          data = copy(item.data)
          result = dispatch(data, action, payload)
          data.logs.unshift({ at: now(), title, path })
          data.logs = data.logs.slice(0, 100)
        }
        const next = envelope(data)
        base = commit(storage, next, base)
        item = next
      }
      return {
        status: 200,
        statusText: 'OK',
        config,
        headers: {},
        data: {
          item: copy(item),
          temporary: !!temporary && temporary === storage,
          notice,
          result: result ?? true,
        },
      }
    },
  })
}
export const api = createApi()

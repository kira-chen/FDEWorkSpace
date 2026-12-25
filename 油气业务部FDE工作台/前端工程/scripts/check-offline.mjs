import { JSDOM, VirtualConsole } from 'jsdom'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { KEY } from '../src/api/persistence.js'
import { demoFile as file } from './demo-path.mjs'
const html = await readFile(file, 'utf8')
assert.doesNotMatch(html, /<script[^>]+\bsrc=|<link[^>]+href="(?!data:)/i)
const memory = new Map()
const errors = []
const virtualConsole = new VirtualConsole()
virtualConsole.on('jsdomError', (e) => {
  if (e.type !== 'css parsing') errors.push(e.message)
})
virtualConsole.on('error', (e) => errors.push(String(e)))
// 模拟支持 file:// 存储的浏览器。JSDOM 对 file:// 没有持久化源，此处注入可重入的内存存储。
function open(hash, noStorage) {
  return new JSDOM(html, {
    url: pathToFileURL(file).href + '#' + hash,
    runScripts: 'dangerously',
    virtualConsole,
    pretendToBeVisual: true,
    beforeParse(w) {
      w.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
      w.scrollTo = () => {}
      w.TextDecoder = TextDecoder
      w.TextEncoder = TextEncoder
      if (!noStorage)
        Object.defineProperty(w, 'localStorage', {
          value: { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => memory.set(k, v) },
        })
    },
  })
}
async function check(path, expected, noStorage = false) {
  const { window } = open(path, noStorage)
  try {
    for (let i = 0; i < 60 && !errors.length; i++) {
      if (window.document.querySelector('main')?.textContent?.includes(expected)) break
      await delay(20)
    }
    assert.deepEqual(errors, [])
    const content = window.document.querySelector('main')?.textContent || ''
    assert.ok(content.includes(expected), path + ' 缺少 ' + expected + '，页面显示 ' + content.slice(0, 120))
    assert.equal(window.document.querySelectorAll('script[src],img:not([src^="data:"])').length, 0)
    if (path.startsWith('/scenes') || path.startsWith('/evaluation')) {
      const tabs = Array.from(window.document.querySelectorAll('main [role="tab"]'), (el) =>
        el.textContent.trim(),
      )
      if (path === '/scenes') assert.ok(window.document.querySelector('main article.scene-card'))
      else {
        assert.ok(
          tabs.some((label) => /^Skill(?:（|$)/.test(label)),
          path + ' 未找到 Skill 页签',
        )
        if (path.startsWith('/scenes/')) {
          assert.equal(tabs[0], '基本信息')
          assert.equal(window.document.querySelector('main nav.switcher'), null)
        }
      }
    }
    if (path === '/data') assert.equal(window.document.querySelector('.sidebar'), null)
    else
      assert.doesNotMatch(
        window.document.querySelector('#app').textContent,
        /演示指南|演示数据|模拟审核|模拟验收/,
      )
    console.log('通过', expected)
  } finally {
    window.close()
  }
}
await check('/', '项目交付进展')
const db = JSON.parse(memory.get(KEY)).data
await check('/customers', '客户管理')
await check('/candidates', '联合站故障整改跟踪员')
await check('/scenes', '查看卡片')
await check('/scenes/' + db.scenes[0].id, '实时运行数据缺失')
for (const [tab, label] of Object.entries({
  basic: '编辑交付说明',
  flows: '编辑流程',
  skills: '新增 Skill',
  knowledge: '新增知识',
  connectors: 'list_call_intake_records',
  ontology: '编辑业务本体',
  app: '编辑应用设计',
  criteria: '维护验收指标',
  position: '编辑岗位配置',
}))
  await check('/scenes/' + db.scenes[0].id + '?tab=' + tab, label)
await check('/plans/' + db.plans[0].id, '任务完成进度')
await check('/evaluation/' + db.scenes[0].id, 'Skill')
await check('/acceptance/' + db.scenes[1].id, '验收通过')
await check('/data', '导入 JSON')

await check('/', '刷新或关闭后将丢失', true)

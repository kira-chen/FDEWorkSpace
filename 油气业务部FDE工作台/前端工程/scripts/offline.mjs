import { readFile, writeFile } from 'node:fs/promises'
import { build } from 'vite'
import { demoFile } from './demo-path.mjs'
import vue from '@vitejs/plugin-vue'

// 额外交付离线版本。与开发入口复用同一份 Vue 工程，构建时合并异步模块、样式与本地图形。
const result = await build({
  configFile: false,
  plugins: [vue()],
  base: '/',
  build: {
    write: false,
    copyPublicDir: false,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 4000,
    rollupOptions: { input: 'src/main.js', output: { format: 'iife', inlineDynamicImports: true } },
  },
})
const scripts = result.output.filter((entry) => entry.type === 'chunk')
if (scripts.length !== 1) throw new Error('离线包不能含有其他脚本')
let script = scripts[0].code
let css = result.output
  .filter((entry) => entry.fileName.endsWith('.css'))
  .map((entry) => entry.source)
  .join('\n')
const inline = async (name) =>
  'data:image/svg+xml;base64,' + (await readFile('public/' + name)).toString('base64')
const logo = await inline('mark.svg'),
  field = await inline('field.svg')
script = script.replaceAll('/mark.svg', logo).replace(/<\/script/gi, '<\\/script')
css = css.replaceAll('/field.svg', field)
if (!css.includes(field) || !script.includes(logo)) throw new Error('离线图形未嵌入')
const html =
  '<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>油气业务部 FDE 工作台</title><link rel="icon" href="' +
  logo +
  '"><style>' +
  css +
  '</style></head><body><div id="app"></div><script>' +
  script +
  '</script></body></html>'
await writeFile(demoFile, html)
console.log('已生成 ' + demoFile + '，共 ' + (Buffer.byteLength(html) / 1024 / 1024).toFixed(2) + ' MiB')

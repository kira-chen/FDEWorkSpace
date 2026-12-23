import { readFile, readdir } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'

const root = resolve(new URL('..', import.meta.url).pathname)
const checks = [
  ['frontend/package-lock.json', '前端依赖锁文件'],
  ['frontend/src/main.js', '前端入口'],
  ['frontend/vite.config.js', 'Vite 配置'],
  ['.github/workflows/ci.yml', 'GitHub Actions 工作流']
]

for (const [file, label] of checks) {
  try {
    await readFile(join(root, file))
  } catch {
    throw new Error(`缺少${label}：${file}`)
  }
}

const forbidden = [
  /ak-[a-z0-9]{20,}/i,
  /sk-[a-z0-9]{20,}/i,
  /-----BEGIN (?:RSA |OPENSSH )?PRIVATE KEY-----/i
]
const ignored = new Set(['node_modules', 'dist', '.git'])

async function scan(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (ignored.has(entry.name)) continue
    const path = join(dir, entry.name)
    if (entry.isDirectory()) await scan(path)
    else if (/\.(?:js|vue|json|md|yml|yaml|txt)$/.test(entry.name)) {
      const text = await readFile(path, 'utf8')
      if (forbidden.some((pattern) => pattern.test(text))) {
        throw new Error(`检测到疑似密钥：${relative(root, path)}`)
      }
    }
  }
}

await scan(root)
console.log('仓库检查通过：基础文件完整，未发现疑似密钥')

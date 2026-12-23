// 最小本地转发层：解决浏览器直接调用讯飞模型网关被 CORS 拦截的问题。
// 只做「接前端请求 → 补 key/model → 原样转发给模型网关 → 原样传回响应」，不连数据库、不鉴权、不记日志。
// 与 `npm run dev` 分开的独立进程：node server/modelProxy.js
// 说明见 CLAUDE.md「不引入后端」例外条款（2026-12-20）。

import http from 'node:http'

const PORT = 5290
const UPSTREAM_URL = 'https://maas-api.cn-huabei-1.xf-yun.com/v2/chat/completions'
// 凭据从本地环境读取，不写入仓库
const MODEL_API_KEY = process.env.MODEL_API_KEY || ''
const MODEL_ID = process.env.MODEL_ID || 'xopglm54'

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
}

const server = http.createServer(async (req, res) => {
  setCors(res)

  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }

  if (req.method !== 'POST' || req.url !== '/api/chat') {
    res.writeHead(404, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ message: 'not found' }))
    return
  }

  let body = ''
  req.on('data', (chunk) => {
    body += chunk
  })
  req.on('end', async () => {
    try {
      const payload = JSON.parse(body || '{}')
      const upstreamRes = await fetch(UPSTREAM_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${MODEL_API_KEY}`
        },
        body: JSON.stringify({
          model: MODEL_ID,
          messages: payload.messages
        })
      })
      const text = await upstreamRes.text()
      res.writeHead(upstreamRes.status, { 'Content-Type': 'application/json' })
      res.end(text)
    } catch (e) {
      res.writeHead(502, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ message: e?.message || '转发失败' }))
    }
  })
})

server.listen(PORT, () => {
  console.log(`modelProxy listening on http://localhost:${PORT}`)
})

// 大模型接入配置（成效分析模块用于真实调用模型评测 Skill 效果）
//
// 2026-12-20：浏览器直接调用讯飞模型网关会被 CORS 拦截（网关不返回
// Access-Control-Allow-Origin），已加本地转发层 server/modelProxy.js 解决。
// 前端只调本地转发层地址，不再持有真实 API Key 和 modelId，由转发层补上。
// 启动转发层：cd frontend && npm run proxy

export const MODEL_PROXY_URL = 'http://localhost:5290/api/chat'

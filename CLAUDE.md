# FDE-Management（FDE 日常工作管理系统 · 高保真原型）

## 项目简介

按团队真实业务流程搭建的 **FDE（前线部署工程师）日常工作管理系统高保真原型**：纯前端、本地浏览器可点击交互，数据只存本机浏览器 localStorage，不上传任何地方。

> 业务工作流程（待负责人补充）：确定后由 product 整理进 `docs/PRD/`，作为功能对齐的唯一口径。

## 工程大原则

本工程 = **前端代码 + 浏览器本地存储实现高保真原型**，目标：
1. **完整表达业务流程**——主流程能点通、看起来像真系统；
2. **代码好读**——日后改流程时一眼找到改哪里。

**不做**：生产级性能 / 安全 / 部署、多人协同、边缘异常的面面俱到。异常只处理到「主流程不报错、不白屏」为止。省 token：不写长文档、不做超出任务的改动。

## 技术栈约束（参照 iWorker-Frontend）

| 项 | 选型 |
| --- | --- |
| 框架 | Vue 3（Composition API，`<script setup>`）+ Vite |
| 状态 | Pinia |
| 路由 | Vue Router |
| UI | Element Plus + `@element-plus/icons-vue` |
| 请求封装 | Axios（`frontend/src/api/request.js`，原型阶段数据走本地层） |
| 测试 | Vitest（只给数据层核心逻辑写少量用例） |
| 运行 | Node.js LTS + npm，`cd frontend && npm run dev`（http://localhost:5199） |

- 只用上表技术栈，不新增技术栈 / 语言 / 运行时；确需新增先停下征得负责人同意。普通 npm 库可用，但优先用 Element Plus 自带能力。
- **不引入后端**：不写服务端代码、数据库、部署编排、Docker。
  - **例外（2026-12-20 负责人拍板）**：成效分析模块调用的讯飞模型网关不支持浏览器跨域，前端 fetch 直接调用会被 CORS 拦截（curl 直连可通，浏览器不行）。负责人同意加一个**最小本地转发层**：`server/modelProxy.js`，Node 原生 `http` 写的几十行代码，只做「接前端请求 → 原样转发给模型网关 → 原样传回响应」，不连数据库、不鉴权、不记日志；真实 API Key 从前端挪到这里，前端不再直接持有 Key。与 `npm run dev` 分开的独立进程，不扩展为通用后端，不再新增其他服务端能力。启动：`cd frontend && npm run proxy`（监听 5290，与前端 5199 分开，需要用成效分析真实调用模型时手动单独起）。
- **GitHub 协作（参照 iWorker-Frontend）**：改动经 Pull Request 进 `main`，不直推。日常四步：①`git switch -c <类型>/<简述>` 开临时分支；②本地先在 `frontend` 执行 `npm ci`、`npm run check`、`npm run build` 自测过，再 `git push -u origin <分支名>`；③GitHub 开 PR，点 **Enable auto-merge**；④走开——CI（`.github/workflows/ci.yml`）绿则自动合并、分支自动删除，CI 红则停住等修。分支只是 PR 的临时载体，合并即焚，云端不做长期分支版本管理。main 分支保护规则（Settings → Branches）：勾选「Require a pull request before merging」+「Require status checks to pass before merging」（选中 `前端构建`）；Settings → General 勾选「Automatically delete head branches」。紧急修复或纯文档改动经负责人同意可直推 main。禁止提交 `node_modules`、`dist`、本地环境文件和任何 API Key。详见 `docs/GitHub协作与Actions.md`。

## 目录与数据约定

```
frontend/src/
├── api/        # xxx.js 封装（页面只调这层）+ xxxMock.js 数据与增删改查 + mockPersist.js
├── views/      # 页面（按模块分子目录）
├── components/ # 公共组件
├── stores/     # Pinia
├── router/
├── utils/      # 业务枚举（状态、类型等）单一定义
└── assets/     # 样式令牌
```

- 数据：每个模块一个 `xxxMock.js`（种子数据 + 增删改查 + 状态流转），写操作后调用 `mockPersist.js` 存 localStorage（key 前缀 `fde-mgmt:`）；页面不直接读写 localStorage，数据不散落进组件。
- 改了种子或数据结构：给该模块 `version` +1 即可（旧数据丢弃、回到种子），不写迁移。
- 重置演示数据：`?resetMock=1` 打开一次。种子数据用虚构内容，不放真实客户信息、不写任何密钥。

## 编码规范

- 组件 PascalCase、工具函数 camelCase；组件单一职责；Scoped CSS，用 `assets/` 令牌不硬编码色值
- 同类页面同一范式（列表页 / 抽屉或弹窗编辑 / 删除确认），不自创样式
- 只做必要状态：列表 loading、空态、删除二次确认；不做细粒度错误处理
- 只改与当前任务相关的代码，不顺手重构

## 团队（`.claude/agents/`）

主会话 = 调度与汇报：接负责人需求、派发角色、汇总结果。不亲自大段写代码。

| 角色 | 职责 | 产出 | 不做 |
| --- | --- | --- | --- |
| product | 需求对齐 + 项目管理：业务流程整理成 PRD、拆任务、跟进度、对照 PRD 验收 | `docs/PRD/*.md`、`docs/项目计划.md` | 不改代码；不自行脑补业务规则 |
| developer | 按任务与 PRD 实现页面和数据层，自测主流程能跑 | `frontend/` 代码 | 不定需求口径；不过度设计 |
| qa | 主流程走一遍：不报错、不白屏、刷新数据还在 | 通过 / 不通过 + 问题清单 | 不改代码；不挑体验细节 |
| enduser | 以一线 FDE 身份试用，只判断「能不能用」 | 能用 / 不能用 + 卡点 | 不评代码、视觉、异常 |

工作流：负责人提需求 → product 出 PRD 与任务（口径不清先问负责人）→ developer 实现 → qa 验主流程 → 新页面或流程改版时加 enduser 试用 → 主会话汇报。实现缺陷交 developer 修；口径问题交负责人裁决。小改动只走 developer + qa。

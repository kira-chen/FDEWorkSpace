# GitHub 协作与 Actions

## GitHub Actions 是什么

GitHub Actions 是 GitHub 提供的自动化执行服务。代码推送或 Pull Request 创建后，GitHub 会在临时虚拟机中读取 `.github/workflows/ci.yml`，自动安装 Node 依赖并执行项目检查和构建。

当前项目的 CI 会执行以下步骤：

1. 使用 Node 22 拉取代码。
2. 使用 `npm ci` 按锁文件安装依赖。
3. 执行 `npm run check`，检查基础文件并扫描疑似密钥。
4. 执行 `npm run build`，确认生产包可以正常构建。

CI 通过表示这几个自动检查都成功。它本身不会阻止代码进入 `main`，阻止合并需要在仓库设置中配置分支保护规则。

## 如何让它真正生效

在 GitHub 仓库进入 `Settings → Rules → Rulesets`，为 `main` 创建规则集：

- 目标分支选择 `main`。
- 要求 Pull Request 才能合并。
- 要求合并前检查通过。
- 选择 CI 中的检查名称 `前端构建`。
- 根据团队需要要求至少一名审查者批准。
- 开启合并后自动删除临时分支。

日常开发流程如下：

```bash
git switch -c feat/short-description
cd frontend
npm ci
npm run check
npm run build
git add .
git commit -m "feat: describe the change"
git push -u origin feat/short-description
```

然后创建 Pull Request。CI 通过后再合并到 `main`。当前仓库没有将模型 API Key 写入代码，模型代理从环境变量 `MODEL_API_KEY` 读取凭据。

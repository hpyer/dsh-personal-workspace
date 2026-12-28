# AGENTS.md — Personal Workspace DSH Plugin

本文件为 AI 编程助手（新会话/子代理）提供项目核心约束与开发指南。开始任何开发或重构前，请先阅读 [docs/DESIGN.md](./docs/DESIGN.md)。

---

## 1. 项目定位

- **目标**：面向单用户个人办公的 DeepSeek Harness (DSH) 插件，提供项目管理、任务管理与周期报告（Markdown）生成。
- **不做**：多用户体系、账号权限系统、自建定时调度器。
- **当前阶段**：优先跑通 **MVP 闭环**（任务录入 → 任务完成标记 → 日报生成），不要在未要求时提前引入 SQLite 或复杂架构。

---

## 2. 不可违背的命名与标识

以下标识已在方案中敲定，**不要随意更改或混用大小写**：

- **npm 包名 / 插件模块 ID**：`@hpyer/dsh-personal-workspace`
  - `package.json` 的 `name`、`cordis.patch.yml` 的 `name`、Client 端 `window.__ModuleLoader__.load({ id })` 的 `id` 必须完全一致。
- **Loader 行 ID**（`cordis.patch.yml`）：`personal-workspace`
- **显示名称**：`Personal Workspace`
- **Host HTTP 路由前缀**：`/hpyer-personal-workspace`
- **模型工具前缀**：`hpyer_pw_`（**不要**改回 `pw_` 或 `workspace_`）
  - 固定工具名：
    - `hpyer_pw_list_projects`
    - `hpyer_pw_create_project`
    - `hpyer_pw_add_task`
    - `hpyer_pw_complete_task`
    - `hpyer_pw_generate_report`

---

## 3. DSH 插件开发硬性约束

如涉及 DSH 运行时 API、Slot 或服务签名，**必须先通过 `cordis_inspect` 或 `dsh-doc` 核实**，不要凭记忆假设。

### 运行时与清单
- Node.js 版本要求：`>= 22`。
- `package.json` 的 `engines.dsh` 只声明当前支持的最低 DSH 版本（含 prerelease 后缀，如 `">=0.3.0-rc.4"`），**不设上限**，以便在 DSH 快速迭代期持续兼容。
- `package.json` 必须正确导出 `./locale/*.json`、`./icon`、`./client` 及 `.`，并维护 `files` 列表。

### Host 端规范
- **导出形式**：只使用纯具名导出（`export const inject = ['tools'] as const` + `export function apply(ctx, config)`），**严禁同时 `export default apply` 和具名 `inject`**。
- **可选依赖**：`webServer` 不得放入顶层 `inject`；必须通过 `ctx.inject(['webServer'], ...)` 可选挂载，确保 CLI 模式下模型工具仍可用。
- **资源清理**：所有 `ctx.tools.register`、`ctx.webServer.register` 等副作用必须包裹在 `ctx.effect` 中返回清理函数，保证 HMR 热重载不冲突。
- **工具契约**：每个注册到 `ctx.tools.register` 的工具都必须提供 `output: { schema, render(args, value) }`，`execute` 返回结构化 JSON。
- **路由鉴权**：注册到 `ctx.webServer` 的路由必须显式设置 `auth: 'required'`。

### Client 端规范
- **产物格式**：Client 端产物必须是 **CJS + `window.__ModuleLoader__.load(...)`** 壳，**不能输出 ESM**。
- **禁止 `iframe`**：不要通过 Host 托管 HTML 再用 `iframe` 嵌入；直接使用 DSH 原生 Slot（`sidebar.panellist` + `main`）和宿主模块表提供的 `React`（`require('react')`，不重复打包 React）。
- **禁止引用内部 UI 包**：不要 `require('@deepseek-ai/dsh-client-ui-primitives')` 或其他 DSH 内部 Client 包；使用插件私有 CSS 类名 + 宿主主题变量（`--dsw-alias-*`）适配深浅色主题。

---

## 4. 数据存储与安全底线

- 所有持久化读写必须通过 `WorkspaceStore` 异步接口，禁止在业务/工具代码里散落直接读写文件。
- MVP 阶段使用 `JsonWorkspaceStore`，必须同时满足：
  1. **原子落盘**：写临时文件 → `fsync` → `rename` 覆盖。
  2. **串行写队列**：内存 Promise 队列防止工具调用与 UI 请求并发覆盖。
  3. **写前校验 + 滚动备份**：落盘前校验 `schemaVersion` 与数据结构；保留 `.bak` 及按天快照 `backups/workspace-YYYY-MM-DD.json`。
  4. **软删除**：优先使用 `archivedAt` / `deletedAt` 标记，避免物理删除。
  5. **权限与隐私**：目录 `0o700`、文件 `0o600`；绝不在 JSON 中保存明文 Token/密码（统一走 `ctx.credentials`）。

---

## 5. 报告生成约束

- 周期范围统一为**「周期起始时刻（本地 00:00:00）→ 当前时刻」**，不做完整历史周期。
- 报告聚合引擎与触发入口解耦，供 `hpyer_pw_generate_report` 和 HTTP API 复用。
- 后续扩展 Git 日志采集时，必须使用 `child_process.execFile('git', [...])` 传数组参数防命令注入，并做好非 Git 目录的优雅降级。
- 定时自动生成报告复用 DSH 内置 `schedule` 能力，不在插件内自建定时轮询。

---

## 6. Git 提交规范

采用 **Conventional Commits** 规范，格式为：

```text
<type>(<scope>): <subject>
```

- **常用 `type`**：
  - `feat`：新增功能（如新工具、新 API、新界面能力）
  - `fix`：修复缺陷
  - `docs`：文档变更（`docs/DESIGN.md`、`AGENTS.md`、`README.md` 等）
  - `refactor`：重构（无功能变更或缺陷修复）
  - `chore`：构建脚本、依赖、配置、打包清单等杂项
  - `test`：新增或调整测试
- **建议 `scope`**：`host`、`client`、`store`、`report`、`tools`、`docs`、`build`（跨模块可省略）。
- **书写要求**：
  - `<subject>` 简明扼要（建议 50 字以内），使用中文或英文均可，同一仓库保持风格一致；结尾不加句号。
  - 每次提交聚焦单一变更，避免把重构与新功能混在同一个 commit 中。
- **提交前检查**：
  - 确认未误提交个人数据文件（如 `workspace.json`、`*.bak`、`backups/`）、构建产物临时文件或任何密钥凭证。
  - 提交前至少完成一次类型检查 / 构建验证（代码变更时）。

---

## 7. 版本发布流程

> **约束**：`CHANGELOG.md` **只能在发布新版本时编辑记录**，日常功能开发、缺陷修复或文档调整等其他情况均**不得**编辑 `CHANGELOG.md`。

> **约束**：每次发布前必须先给出建议版本号与判断理由，并**得到用户明确确认后**才可执行后续发布流程（改版本号、写 CHANGELOG、打 tag、推送）。

当用户要求「**发布新版本**」时，严格按以下流程执行：

1. **分析并确认版本号**：读取上一个版本 tag（或初始提交）以来的 `git log` 变动内容，按 SemVer 规范给出建议版本号与理由（存在不兼容变更升级 `major`，新增功能升级 `minor`，仅修复或杂项升级 `patch`），经用户确认后继续。
2. **更新版本号**：更新 `package.json`（及项目内其他声明版本的文件）中的 `version` 字段。
3. **更新 `CHANGELOG.md`**：将本次变动历史整理并记录到 `CHANGELOG.md`，使用 `## [X.Y.Z] - YYYY-MM-DD` 标题格式（GitHub Release Workflow 会自动从该标题段落提取发布描述）。
4. **本地验证**：运行 `pnpm typecheck`、`pnpm build`、`pnpm test` 确保通过。
5. **提交并打 Tag**：提交版本发布 commit（如 `chore(release): vX.Y.Z`），并创建对应版本号 tag（`git tag vX.Y.Z`）。
6. **推送并触发发布**：一次性推送分支与所有 tags（`git push && git push --tags`），由 `.github/workflows/release.yml` 自动完成 npmjs.com 发布与 GitHub Release 创建，**无需等待 GitHub Actions 执行结果**。

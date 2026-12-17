# 我的工作台（Personal Workspace）

> 一款面向个人日常办公的 DeepSeek Harness (DSH) 原生插件，以 Bento 看板形式将项目管理、任务分类跟踪、Git 提交导入与日报/周报/月报逐级聚合归档融为一体。

---

## 界面预览

### 深色模式
![深色模式看板](./docs/images/preview-dark.png)

### 浅色模式
![浅色模式看板](./docs/images/preview-light.png)

---

## 核心能力

- **Bento 个人指挥台**：今日完成进度环形图、近 7 日产出趋势、本周分类分布、报告归档库一屏总览，默认跟随系统深浅色（支持跟随系统 / 浅色 / 深色三选一记忆）。
- **项目管理与目录联动**：
  - **一键从目录新建 / 拖放新建**：支持点击「📂 从目录新建」（macOS 原生目录选择器）或直接拖放本地项目目录；自动提取目录 `README` 一级标题作为项目名称（无标题时回退目录名），并在获取到本地路径时自动检测与填入 Git 仓库路径。
  - **重命名确认与历史同步**：支持点击 `✎` 或双击标题行内修改项目名称；若项目下已有任务，弹窗确认并提供「同步修改历史任务」开关（默认开启）。
  - **安全删除与任务保留**：删除项目时弹窗高亮展示已存在任务数（待办 / 已完成），提供「同步删除历史任务」开关（默认关闭）；删除后自动切换回「全部项目」模式。
  - **拖拽调序与状态流转**：单行项目轨道支持拖拽排序及 `进行中` / `已暂停` / `已完成` 状态切换。
- **Git 近期提交自动导入**：
  - 在**新建项目同步填写仓库**或**已有项目绑定/更换仓库**时，自动读取近期提交并弹出确认窗口；
  - 支持快捷日期范围（`近 7 天`、`近 30 天`、`本月`、`上月`）及自定义起始日期；
  - 支持开关控制：`仅我的提交`、`剔除规范前缀`（自动清理 `feat(scope):` 等并匹配任务分类）、`正文存为备注`（自动过滤 `Signed-off-by` 等 git trailer）；
  - 导入的任务自动标记为已完成，完成时间取 commit 原始提交时间，并按 `projectId + sourceCommitHash` 幂等去重。
- **低摩擦任务流与备注编辑**：快速录入支持自定义任务分类，每条任务支持行内展开编辑多行备注（`Cmd/Ctrl + Enter` 快速保存、`Esc` 取消、支持清空）。
- **报告归档与逐级聚合（Roll-up）**：支持在线预览、编辑并保存日报/周报/月报/季报/半年报/年报快照；生成高周期报告时自动引用已归档下级报告并自动补充未归档任务。
- **双端协同**：既可在 Web 侧边栏「我的工作台」操作，也可在对话中调用 `hpyer_pw_*` 系列模型工具：
  - `hpyer_pw_list_projects` / `hpyer_pw_create_project`
  - `hpyer_pw_add_task` / `hpyer_pw_complete_task`
  - `hpyer_pw_generate_report`
- **安全本地存储**：默认存储于 `~/.dsh-personal-workspace/workspace.json`，采用原子落盘（`fsync` + `rename`）、内存串行写队列、`.bak` 与最近 30 天按天快照备份（目录 `0o700`、文件 `0o600`）。

---

## 隐性设置与约束说明

以下为使用与二次开发本插件时需要注意的隐性默认行为与架构约束：

### 1. 环境兼容与目录选择限制
- **Node.js 与 DSH 版本**：要求 `Node.js >= 22`；`package.json` 的 `engines.dsh` 声明为 `>=0.2.0-0 <1.0.0 || ^0.2.1-0 || ^0.3.0-0`，兼容支持侧边栏菜单（`sidebar.panellist`）的 DSH `0.2.x` 与 `0.3.x`（含 prerelease 版本）。
- **原生目录选择器平台限制**：「📂 从目录新建」与「📂 选择目录」在 macOS 上通过 `osascript` 调用系统原生目录选择弹窗；非 macOS 平台返回 `supported: false`，需在输入框中手动填写仓库路径。
- **拖放目录路径限制**：受浏览器、Electron 32+ 及 macOS `WKWebView` 安全沙箱限制，外部拖放文件夹通常**不暴露本机绝对路径**。因此拖放可自动读取目录名与 `README` 标题，但无法自动填入 Git 仓库路径；如需自动识别并绑定 Git 仓库，请直接使用「📂 从目录新建」或在弹窗内点击「📂 选择目录」。

### 2. 数据快照、软删除与统计口径
- **快照隔离**：任务持久化保存 `category`（分类名称快照）与 `projectName`（项目名称快照）。
  - 在「分类管理」中改名、改色或删除分类，**不会影响历史任务已记录的分类名**。
  - 修改项目名称时若关闭「同步修改历史任务」，或删除项目时选择保留历史任务，历史任务会自动保留原项目名称快照以便溯源。
- **软删除机制**：项目（`archivedAt`）、任务（`deletedAt`）及报告归档（`archivedAt`）均采用软删除标记，不做物理删除，支持撤销与数据恢复。
- **存储路径覆盖**：默认数据文件为 `~/.dsh-personal-workspace/workspace.json`，可通过插件配置 `config.dataFile` 指定到自定义路径（如私有云盘或 Git 同步目录）。
- **报告与 Git 时间口径**：
  - 所有周期报告统一统计**「周期起始时刻（本地时区 00:00:00）→ 当前时刻」**。
  - 从 Git 导入的任务以 commit 的提交时间（`%aI`）作为 `completedAt`，历史提交不会错误计入「今日已完成」或扭曲当日趋势。

### 3. DSH 插件开发硬性约束
- **Host 端导出与生命周期**：
  - 仅使用纯具名导出（`export const inject = ['tools'] as const` 与 `export function apply(ctx, config)`），**严禁**同时使用 `export default`；
  - `webServer` 必须通过 `ctx.inject(['webServer'], ...)` 可选挂载，确保无 Web 服务的纯 CLI 模式模型工具依然可用；
  - 所有工具与路由注册必须包裹在 `ctx.effect` 中返回清理函数。
- **HTTP 路由扁平化约束**：
  - DSH `webServer` 路由采用前缀匹配且不允许同一 `:param` 路径重复注册不同方法。为避免 405 错误与前缀抢占，所有写操作与扩展接口统一采用**无前缀重叠的扁平静态路径**（如 `/api/project-update`、`/api/project-delete`、`/api/project-import-commits`、`/api/task-update` 等），资源 ID 一律通过 JSON body 传递，且所有路由强制设置 `auth: 'required'`。
- **Git 安全执行**：所有 Git 读取命令统一通过 `child_process.execFile('git', [...])` 传数组参数（严禁 shell 字符串拼接），默认跳过 merge commit（`--no-merges`）、限制 5 秒超时，并在非 Git 目录或空仓库时优雅降级。
- **Client 端产物格式**：必须输出 `CJS + window.__ModuleLoader__.load(...)` 壳，外部化 `react` / `react-dom`，不使用 `iframe` 或引用 DSH 内部 UI 包，通过 `--dsw-alias-*` 主题变量适配宿主样式。

---

## 开发与构建

```bash
pnpm install
pnpm typecheck   # TypeScript 类型检查
pnpm build       # 构建 dist/host/index.js (ESM) 与 dist/client/index.js (CJS)
pnpm test        # 运行单元测试
```

## 相关文档

- [架构与存储设计](./docs/DESIGN.md)
- [UI 界面设计方案](./docs/UI_DESIGN.md)
- [插件详情说明](./docs/DETAIL.md)
- [交互原型（浏览器直接打开）](./docs/prototype.html)

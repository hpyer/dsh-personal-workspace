# 我的工作台（Personal Workspace）

> 一款面向个人日常办公的 DeepSeek Harness (DSH) 原生插件，以 Bento 看板形式将项目管理、任务分类跟踪、Git 提交导入与日报/周报/月报逐级聚合归档融为一体。

---

## 界面预览

> 下面三张截图直接来自可交互原型 [docs/prototype.html](./docs/prototype.html)：原型由 `pnpm prototype` 用**当前版本的构建产物**（`dist/client/index.js`）加 mock 数据生成，因此界面、交互与最新实现保持一致。

### 深色模式
![深色模式看板](https://raw.githubusercontent.com/hpyer/dsh-personal-workspace/main/docs/images/preview-dark.png)

### 浅色模式
![浅色模式看板](https://raw.githubusercontent.com/hpyer/dsh-personal-workspace/main/docs/images/preview-light.png)

### 报告工作台（逐级聚合 + AI 优化）
![报告工作台抽屉：原稿与 AI 优化结果并排对比](https://raw.githubusercontent.com/hpyer/dsh-personal-workspace/main/docs/images/preview-report.png)

---

## 插件安装

### 环境要求
- **Node.js**：`>= 22`
- **DeepSeek Harness (DSH)**：`>= 0.3.0-rc.4`（只声明最低版本、不设上限；`0.3.x` 与 `0.4.0-rc.1` 已验证）

### 方式一：通过 DSH Web UI / 桌面端安装（推荐）

1. 打开 DeepSeek Harness（Web UI 或桌面端）。
2. 进入左侧边栏 **插件（Plugins）** 管理页，点击 **添加 / 安装插件**。
3. 输入 npm 包名并确认安装：
   ```text
   @hpyer/dsh-personal-workspace
   ```
4. 安装完成并启用后（如提示请重启/刷新页面），即可在左侧边栏看到 **我的工作台** 入口。

### 方式二：通过 DSH CLI 安装

```bash
# 1. 从 npm 安装到 Web Profile（推荐）
dsh plugin --profile web add @hpyer/dsh-personal-workspace

# 2. 本地源码开发调试（请先在插件根目录执行 pnpm install && pnpm build）
dsh plugin --profile web add link:/path/to/dsh-personal-workspace
```

安装完成后重启 `dsh web`（或桌面端）即可生效。

### 更新与卸载

```bash
# 更新到最新版本
dsh plugin --profile web add @hpyer/dsh-personal-workspace@latest

# 卸载插件（不会删除 ~/.dsh-personal-workspace/workspace.json 中的个人数据）
dsh plugin --profile web remove @hpyer/dsh-personal-workspace
```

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
- **低摩擦任务流与备注编辑**：快速录入支持自定义任务分类，已录入任务点击行内分类徽标即可重新选择或清除分类（归类调整同步影响后续日报/周报聚合），每条任务支持行内展开编辑多行备注（`Cmd/Ctrl + Enter` 快速保存、`Esc` 取消、支持清空）。
- **任务完成进度**：每条任务带 `0-100%` 完成进度（新建默认 `0%`，标记完成自动置 `100%`，取消完成回到 `0%`），可点击任务行的百分比胶囊行内修改（含 `0/25/50/75/100` 快捷键）；模型工具同样支持读取与写入 `progress`。
- **报告归档与逐级聚合（Roll-up）**：支持在线预览、编辑并保存日报/周报/月报/季报/半年报/年报快照；生成高周期报告时自动引用已归档下级报告并自动补充未归档任务。
- **AI 优化提速**：长报告按项目/段落自动分片并行润色（单分片失败回退原文），通过 SSE 边生成边回填预览；结果按报告内容与风格缓存，重复优化秒回。
- **双端协同**：既可在 Web 侧边栏「我的工作台」操作，也可在对话（Web / CLI）中直接调用 `hpyer_pw_*` 系列模型工具（详见 [模型工具使用说明](#模型工具使用说明)）。
- **安全本地存储**：默认存储于 `~/.dsh-personal-workspace/workspace.json`，采用原子落盘（`fsync` + `rename`）、内存串行写队列、`.bak` 与最近 30 天按天快照备份（目录 `0o700`、文件 `0o600`）。

---

## 模型工具使用说明

插件会自动向 DSH 注册 6 个 `hpyer_pw_*` 模型工具。**无论在 Web 对话还是纯 CLI 模式下均可直接使用**，且与侧边栏看板实时共享同一份本地数据（`workspace.json`）。通常你无需手动拼写参数，直接用自然语言向模型下达指令即可自动调用。

### 工具一览

| 工具名 | 用途 | 参数 | 说明 |
| --- | --- | --- | --- |
| `hpyer_pw_list_projects` | 查看项目列表与任务统计 | `status?`: `'active' \| 'paused' \| 'done'`<br>`includeTasks?`: `boolean`<br>`includeDoneTasks?`: `boolean` | 默认返回各项目的待办/已完成计数；设置 `includeTasks: true` 返回未完成待办明细，设置 `includeDoneTasks: true` 返回已完成任务明细（均含 `taskId` 与 `note`）。 |
| `hpyer_pw_create_project` | 创建新项目 | `name` *(必填)*: `string`<br>`repoPath?`: `string` | 创建后默认状态为 `active`，可选绑定本地 Git 仓库路径。 |
| `hpyer_pw_add_task` | 在指定项目下添加待办任务 | `projectId` *(必填)*: `string`<br>`title` *(必填)*: `string`<br>`category?`: `string`<br>`note?`: `string`<br>`createdAt?`: `string`<br>`progress?`: `integer` | `projectId` 可由模型先查列表获取；`category` 支持自定义分类名（如 `迭代开发`、`文档编写`、`需求调研`、`日常运维`）；`note` 支持多行备注；`createdAt` 传 ISO 8601 时间（如 `2026-12-28T14:18:00+08:00`）可指定开始时间，不传则取当前时间；`progress` 为 0-100 的整数，默认 0。 |
| `hpyer_pw_update_task` | 修改任务备注、标题、分类、开始时间或完成进度 | `taskId` *(必填)*: `string`<br>`title?`: `string`<br>`category?`: `string`<br>`note?`: `string`<br>`appendNote?`: `boolean`<br>`createdAt?`: `string`<br>`progress?`: `integer` | 待办与已完成任务均支持修改；`note` 传空字符串 `""` 可清空备注，设置 `appendNote: true` 可在原备注后换行追加；`createdAt` 传 ISO 8601 时间可修正开始时间（影响耗时统计）；`progress` 为 0-100 的整数。 |
| `hpyer_pw_complete_task` | 标记任务为已完成 | `taskId` *(必填)*: `string`<br>`note?`: `string`<br>`appendNote?`: `boolean` | 自动写入完成时间戳（`completedAt`）并把进度置为 `100%`，计入对应周期报告；可选在完成时同步设置、覆盖、追加或清空备注。 |
| `hpyer_pw_generate_report` | 生成 Markdown 周期报告 | `period?`: `'day' \| 'week' \| 'month' \| 'quarter' \| 'half_year' \| 'year'`（默认 `day`）<br>`saveArchive?`: `boolean` | 统计「周期起始 00:00 → 当前时刻」；高周期自动聚合同期已归档下级报告并补齐未归档任务；设置 `saveArchive: true` 可同步保存/更新到报告库。 |

### 常见对话示例

- **查询项目与待办**
  > 「帮我看看工作台里进行中的项目和还没做完的任务。」
  > *(模型会调用 `hpyer_pw_list_projects({ status: "active", includeTasks: true })`)*

- **快速建项 / 记任务**
  > 「在工作台新建一个叫「支付网关重构」的项目，绑定仓库 `/Users/me/code/pay-gateway`，然后加一条『迭代开发』任务：完成回调验签改造，备注需要兼容旧版签名。」
  > *(模型会依次调用 `hpyer_pw_create_project` 与 `hpyer_pw_add_task`)*

- **补充或修改任务备注**
  > 「给「回调验签改造」那条任务追加一条备注：已确认旧版签名保留至下月底。」
  > *(模型会调用 `hpyer_pw_update_task({ taskId, note: "已确认旧版签名保留至下月底", appendNote: true })`)*

- **完成任务打卡（并记录备注）**
  > 「把「回调验签改造」那条任务标为已完成，备注已通过沙箱与灰度回归。」
  > *(模型会先查待办拿到 `taskId`，再调用 `hpyer_pw_complete_task({ taskId, note: "已通过沙箱与灰度回归", appendNote: true })`)*

- **生成并归档日报 / 周报**
  > 「帮我生成今天的日报并归档。」
  > 「汇总一下本周工作周报，先预览一下不要归档。」
  > *(模型会调用 `hpyer_pw_generate_report({ period: "day", saveArchive: true })` 或 `{ period: "week", saveArchive: false }`)*

> **提示**：如果需要每天下班自动生成日报，可直接结合 DSH 内置的定时任务（`schedule`）让模型定时调用 `hpyer_pw_generate_report` 并开启 `saveArchive: true`，无需额外脚本。

---

## 隐性设置与约束说明

以下为使用与二次开发本插件时需要注意的隐性默认行为与架构约束：

### 1. 环境兼容与目录选择限制
- **Node.js 与 DSH 版本**：要求 `Node.js >= 22`；`package.json` 的 `engines.dsh` 声明为 `>=0.3.0-rc.4`，即只要求最低版本、不设上限，便于在 DSH 快速迭代期持续兼容；已在 DSH `0.3.0-rc.4` 与 `0.4.0-rc.1` 上运行验证（含 prerelease 版本）。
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
  - 周报起始日默认**周一**，可在「系统设置 → AI 与报告 → 周报起始日」改为周二至周日；该配置同时影响周报统计区间、`periodKey` 与工作台「本周」统计口径，已归档的历史报告保持原样。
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

pnpm prototype       # 用当前构建产物重新生成交互原型 docs/prototype.html
pnpm prototype:shots # 无头 Chrome 截图，刷新 docs/images 下的 README 预览图
```

### 交互原型与截图

- **原型生成**：`pnpm prototype` 会把 `scripts/prototype/harness.js`（mock 后端）、React/ReactDOM 运行时与 `dist/client/index.js` 一起内联进 `docs/prototype.html`，产出**单文件、离线可用**的交互原型；页面里点选任务、改进度、生成报告等操作走的是真实组件逻辑，只是数据存在内存里，刷新即回到示例数据。
- **原型参数**：`?theme=dark|light` 强制深浅色，`?open=settings|report` 打开设置弹窗 / 报告抽屉，`?optimize=1` 在报告抽屉里自动跑一次 AI 优化（展示并排对比），`?static=1` 关闭动效（用于稳定截图）。
- **截图更新**：`pnpm prototype:shots` 使用无头 Chrome（macOS 默认读取 `/Applications/Google Chrome.app`，其他平台可用 `CHROME` 环境变量指定）依次输出深色看板、浅色看板与报告工作台三张预览图。
- **改版流程**：改动界面后执行 `pnpm build && pnpm prototype && pnpm prototype:shots`，README 预览图与原型即同步到新版本。

## 相关文档

- [架构与存储设计](./docs/DESIGN.md)
- [UI 界面设计方案](./docs/UI_DESIGN.md)
- [插件详情说明](./docs/DETAIL.md)
- [交互原型（浏览器直接打开）](./docs/prototype.html)

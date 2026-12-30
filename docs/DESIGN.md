# Personal Workspace — DSH 插件设计方案

## 1. 项目概述

**Personal Workspace** 是一个面向个人日常办公的 DeepSeek Harness (DSH) 插件，提供轻量级的项目管理、任务跟踪与周期性工作报告自动生成能力。

### 核心原则
- **个人专属**：仅服务单一用户，不做多用户体系与复杂权限管理。
- **双端协同**：Host 端负责持久化存储、报告生成引擎、模型工具与 HTTP API；Client 端在 DSH Web UI 中以原生面板呈现工作台。
- **渐进演进**：MVP 聚焦核心闭环，通过清晰的接口抽象为后续多周期报告、Git 日志聚合与存储升级留出空间。

---

## 2. 命名与标识规范

| 项目 | 规范值 | 说明 |
| :--- | :--- | :--- |
| npm 包名 / 插件模块 ID | `@hpyer/dsh-personal-workspace` | `package.json` `name`、`cordis.patch.yml` `name` 与 Client `__ModuleLoader__` `id` 严格保持一致（全小写） |
| Loader 行 ID | `personal-workspace` | `cordis.patch.yml` 中的 `id` |
| 显示名称 | `我的工作台`（中文）/ `Personal Workspace`（英文） | 插件管理页、侧边栏入口与面板标题（通过 `locale/zh.json`、`locale/en.json` 适配） |
| Host HTTP 路由前缀 | `/hpyer-personal-workspace` | 所有插件 API 挂载在此前缀下 |
| 模型工具前缀 | `hpyer_pw_` | 带个人命名空间，彻底避免与 Playwright（`pw_`）、Password 或 DSH 内置 Workspace 概念冲突 |

---

## 3. 迭代范围与 MVP 闭环

### Phase 1：MVP（第一版）
只做三件事跑通完整闭环：
1. **任务录入**：创建/查看项目，并在项目下录入任务。
2. **任务完成标记**：标记任务完成并自动记录完成时间戳（`completedAt`）。
3. **日报生成与归档**：汇总「今日 00:00:00 至当前时刻」已完成任务，输出 Markdown 格式日报，支持预览、微调、复制与**持久化保存为历史报告记录**。

### Phase 2：多周期层层聚合与数据源扩展（后续迭代）
- 扩展多周期报告与**层层聚合（Roll-up）**：支持 `week` / `month` / `quarter` / `half_year` / `year`（统一遵循「周期起始时刻至当前时刻」口径），优先基于已保存的下级报告（如周报汇总日报、月报汇总周报/日报、季报汇总月报）逐级提炼，并自动补充尚未被下级报告覆盖的完成任务。
- 接入 Git 日志提取：基于项目配置的 `repoPath`，提取周期内的提交记录并与任务合并生成报告。
- 定时自动报告：结合 DSH 内置 `schedule` 能力定时触发日报/周报汇总与润色。

### Phase 3：按需升级（远期）
- 若数据量增长至数万条、单文件超过数 MB 或需要复杂多维检索，可通过已抽象的 `WorkspaceStore` 接口平滑替换为 SQLite 或 DSH 内置 `ctx.storageDomain`。

---

## 4. DSH 插件架构设计

### 4.1 运行环境与版本声明
- **Node.js**：`>= 22`
- **DSH 版本要求**：在 `package.json` 中声明：
  ```json
  "engines": {
    "dsh": ">=0.2.0-0 <1.0.0 || ^0.2.1-0 || ^0.3.0-0"
  }
  ```
  > 注意：DSH 运行在 `0.2.x` / `0.3.x` prerelease 版本时必须包含对应 prerelease 下界（如 `0.2.1-0`、`0.3.0-0`），避免被 SemVer 拒绝加载。

### 4.2 规划目录结构

```text
dsh-personal-workspace/
├── AGENTS.md                  # AI 编程助手项目约束文档
├── docs/
│   ├── DESIGN.md              # 本设计方案文档
│   └── DETAIL.md              # 插件详情页说明（安装展示用）
├── locale/
│   ├── en.json                # 英文元数据与文案
│   └── zh.json                # 中文元数据与文案
├── src/
│   ├── host/
│   │   ├── index.ts           # Host 插件入口（工具注册 + 可选 HTTP 路由）
│   │   ├── store.ts           # WorkspaceStore 接口与安全 JSON 实现
│   │   ├── report.ts          # 周期计算与 Markdown 报告生成引擎
│   │   └── types.ts           # 领域模型类型定义
│   └── client/
│       └── index.tsx          # Client 原生 Slot 入口与工作台组件
├── cordis.patch.yml           # DSH bundle 声明补丁
├── icon.svg                   # 插件图标
└── package.json
```

### 4.3 Host 端设计
1. **入口导出形式**：
   - 使用纯具名导出：`export const inject = ['tools'] as const` 与 `export function apply(ctx, config)`。
   - **禁止**同时使用 `export default apply` 和具名 `inject`，避免服务注入失败。
2. **可选依赖处理**：
   - 顶层硬依赖仅为 `['tools']`，保证在无 Web 服务的纯 CLI 模式下模型工具依然可用。
   - HTTP 路由通过 `ctx.inject(['webServer'], ...)` 可选挂载。
3. **生命周期与 HMR**：
   - 所有 `ctx.tools.register(...)` 与 `ctx.webServer.register(...)` 注册必须包裹在 `ctx.effect(...)` 中并返回清理函数，避免卸载或 HMR 重载时发生重复注册冲突。
4. **HTTP API 规划（前缀 `/hpyer-personal-workspace`，强制 `auth: 'required'`）**：
   - `GET /hpyer-personal-workspace/api/state`：获取项目、任务、分类与报告归档列表
   - `POST /hpyer-personal-workspace/api/projects`：创建项目
   - `PATCH /hpyer-personal-workspace/api/projects/:id`：更新项目状态（`active` / `paused` / `done`）或 `repoPath`
   - `PATCH /hpyer-personal-workspace/api/projects/reorder`：批量更新项目显示顺序（`order`）
   - `POST /hpyer-personal-workspace/api/pick-directory`：由 Host 端唤起系统原生目录选择对话框（如 macOS `osascript`），返回选中目录的绝对路径用于绑定 `repoPath`
   - `GET /hpyer-personal-workspace/api/categories` / `PUT /hpyer-personal-workspace/api/categories`：获取与维护用户自定义任务分类
   - `POST /hpyer-personal-workspace/api/tasks`：添加任务（支持可选 `category` 分类名称快照）
   - `POST /hpyer-personal-workspace/api/tasks/:id/complete`：标记任务完成
   - `GET /hpyer-personal-workspace/api/report?period=day`：生成并返回指定周期报告（支持基于已保存下级报告层层聚合）
   - `GET /hpyer-personal-workspace/api/reports`：获取历史已保存的报告归档列表（可按 `period` 筛选）
   - `POST /hpyer-personal-workspace/api/reports`：保存/更新当前周期的报告归档（支持保存用户润色后的 Markdown）

### 4.4 模型工具设计（统一 `hpyer_pw_` 前缀）

所有工具均遵循 DSH `ToolDefinition` 契约：声明 `name`、`description`、`parameters`、`output: { schema, render }` 与 `execute(args, exec)`。

| 工具名 | 用途 | 核心参数 |
| :--- | :--- | :--- |
| `hpyer_pw_list_projects` | 查看项目列表 | `status?: 'active' \| 'paused' \| 'done'` |
| `hpyer_pw_create_project` | 创建新项目 | `name: string`, `repoPath?: string` |
| `hpyer_pw_add_task` | 在指定项目下添加任务 | `projectId: string`, `title: string` |
| `hpyer_pw_complete_task` | 标记任务完成并记录完成时间 | `taskId: string` |
| `hpyer_pw_generate_report` | 生成指定周期（起始到当前）的 Markdown 报告 | `period?: 'day' \| 'week' \| 'month' \| 'quarter' \| 'half_year' \| 'year'`（MVP 默认 `day`） |

### 4.5 Client 端设计（原生 Slot + React）
- **不使用 `iframe`**：DSH 官方规范明确反对 Host 托管 HTML + `iframe` 方案（无法继承主题 token、深浅色切换与 `ctx.locale`）。
- **挂载位置**：通过 `ctx.slots.inject` 注册到 `sidebar.panellist`（侧边栏入口）与 `main`（主工作台面板），配合 `ctx.layout.selectPanel(...)` 切换。
- **样式与组件**：
  - 使用宿主模块表提供的 `React`（通过 `require('react')` 获取，不额外打包 React）。
  - **禁止** `require('@deepseek-ai/dsh-client-ui-primitives')` 等内部 Client 包。
  - 使用插件私有 CSS 前缀 + 宿主主题变量（`--dsw-alias-*`）保证与 DSH 深浅色主题一致。
- **产物格式**：Client 端最终产物必须为 **CJS + `window.__ModuleLoader__.load({ id: '@hpyer/dsh-personal-workspace', factory(require) { ... } })`** 壳，不能输出 ESM。

---

## 5. 数据模型与存储安全设计

### 5.1 领域模型

```ts
export type ProjectStatus = 'active' | 'paused' | 'done';
export type ReportPeriod = 'day' | 'week' | 'month' | 'quarter' | 'half_year' | 'year';

export interface TaskCategory {
  id: string;
  name: string;          // 分类名称，如 '迭代开发' | '日常运维' | '文档编写'
  color: string;         // 主题色标识或 hex
  order: number;
}

export interface Project {
  id: string;
  name: string;
  status: ProjectStatus;
  order: number;         // 项目排序权重（支持拖拽/调整顺序）
  repoPath?: string;     // 预留：后续用于提取 git log
  createdAt: string;     // ISO 8601
  archivedAt?: string;   // 软删除/归档标记
}

export interface Task {
  id: string;
  projectId: string;
  title: string;
  category?: string;     // 任务分类名称快照（独立于 categories 字典，分类增删改不影响历史任务）
  done: boolean;
  createdAt: string;     // ISO 8601
  completedAt?: string;  // 标记完成时写入 ISO 8601
  deletedAt?: string;    // 软删除标记
}

export interface ReportRecord {
  id: string;
  period: ReportPeriod;
  periodKey: string;         // 如 '2026-12-16' | '2026-W51' | '2026-12' | '2026-Q4' | '2026-H2' | '2026'
  title: string;
  rangeStart: string;        // ISO 8601
  rangeEnd: string;          // ISO 8601
  markdown: string;          // 最终保存的 Markdown 正文（可经用户微调）
  sourceReportIds: string[]; // 聚合引用的下级报告 ID（如月报引用的周报/日报）
  sourceTaskIds: string[];   // 本报告覆盖的任务 ID（用于去重与补漏）
  createdAt: string;         // ISO 8601
  updatedAt: string;         // ISO 8601
  archivedAt?: string;       // 软删除标记
}

export interface WorkspaceData {
  schemaVersion: 1;
  categories: TaskCategory[];
  projects: Project[];
  tasks: Task[];
  reports: ReportRecord[];
}
```

### 5.2 存储抽象与 4 层安全保障

默认存储路径：`~/.dsh-personal-workspace/workspace.json`（可通过插件 `config.dataFile` 覆盖，方便放入私有云盘或 Git 仓库）。

所有业务层代码仅依赖 `WorkspaceStore` 异步接口，底层 `JsonWorkspaceStore` 必须实现以下 4 层安全保障：

1. **防崩溃写坏（原子落盘）**
   - 写入流程：写同目录临时文件 `workspace.json.<pid>.<ts>.tmp` → `fileHandle.sync()`（`fsync`）→ `fs.rename` 原子替换目标文件。
2. **防并发覆盖（内存串行写队列）**
   - 所有 `mutate()` 操作通过 Promise 链严格串行执行「读最新 → 修改 → 落盘」，防止工具调用与 Web UI 并发写造成数据覆盖。
3. **防误操作与逻辑损坏（校验 + 滚动备份 + 软删除）**
   - **写前校验**：落盘前校验 `schemaVersion`、`projects`/`tasks` 结构与关键字段，拒绝写入脏数据。
   - **双层备份**：每次覆盖前保留上一版为 `workspace.json.bak`；每天首次写入时在 `backups/workspace-YYYY-MM-DD.json` 留存按天快照（默认保留最近 30 天）。
   - **软删除**：项目与任务默认打标 `archivedAt` / `deletedAt`，不做物理删除。
4. **隐私与访问控制**
   - 数据目录权限 `0o700`，JSON 与备份文件权限 `0o600`（仅当前操作系统用户可读写）。
   - Host HTTP 路由强制 `auth: 'required'`，并校验请求体大小与入参。
   - JSON 文件中绝不存储任何 API Key / Token；未来若需外部凭据，统一走 DSH `ctx.credentials`。

---

## 6. 报告生成与定时触发设计

### 6.1 周期计算口径
统一采用**「周期起始时刻（本地时区 00:00:00.000）→ 当前时刻」**，不做完整历史周期切片：
- `day`：当日 00:00:00 → now
- `week`：本周起始日 00:00:00 → now（起始日默认**周一**，可在「系统设置 → AI 与报告 → 周报起始日」改为周二至周日）
- `month`：本月 1 日 00:00:00 → now
- `quarter`：本季度首月 1 日 00:00:00 → now
- `half_year`：1 月 1 日或 7 月 1 日 00:00:00 → now
- `year`：当年 1 月 1 日 00:00:00 → now

### 6.2 报告归档与层层聚合策略（Hierarchical Roll-up）
- 每次生成的报告均支持**持久化保存至 `WorkspaceData.reports`**（同一 `period + periodKey` 支持覆盖更新，且允许用户在保存前手动编辑润色）。
- **逐级聚合优先级**（生成上级周期报告时自动溯源，不重复统计、不漏项）：
  - `day`：直接汇总当日 `00:00:00 → now` 已完成任务。
  - `week`：优先聚合本周已保存的 `day` 日报 + 自动补充未被日报覆盖的本周完成任务。
  - `month`：优先聚合本月已保存的 `week` 周报（缺失周降级取该周 `day` 日报）+ 补漏任务。
  - `quarter` / `half_year` / `year`：依次向上聚合 `month` / `quarter` / `half_year` 已保存报告，无下级报告时自动回退至原始完成任务兜底。
- 报告引擎（`src/host/report.ts`）保持无状态纯聚合逻辑，同时服务于 `hpyer_pw_generate_report` 工具与 `GET /api/report` 接口，并返回 `sources` 溯源元数据供 UI 展示「基于哪几份历史报告生成」。

### 6.3 Git 扩展点与定时自动生成策略
- 后续接入 Git 日志时，通过 `child_process.execFile('git', ['log', ...])` 传数组参数（严禁拼接 shell 字符串），按 `--since` / `--until` 提取对应项目的提交记录，并在非 Git 目录或命令失败时优雅降级。
- **不自建 `setInterval` 调度器**。
- 直接复用 DSH 内置的 `schedule` 服务（或用户通过 `schedule_create` 创建定时任务），在指定时间自动向会话投递指令调用 `hpyer_pw_generate_report` 并由模型总结润色，天然获得时区处理、停机补跑与历史留存能力。

### 6.4 AI 优化分片并行与流式回填
- **分片策略**：仅在 `##` / `###` 标题边界切分，保证每片从标题开始；单片段目标 1600 字符、最多 6 片，短报告（<1500 字符）仍走整篇单次调用。
- **并发与降级**：分片并发上限 3，逐片独立超时；任一分片失败或丢失标题结构时回退该片原文，其余分片照常输出，保证整体不失败。
- **流式回填**：新增 SSE 端点 `POST /api/report-optimize-stream`（`start` / `preview` / `chunk` / `done` / `error` 事件），生成过程中按 token 增量推送预览快照（约 40 字符或 120ms 节流，单次生成同样生效），分片完成事件用于进度展示；每次写入后调用 `res.flush()` 并设置 `no-transform`，避免 DSH gzip 中间件缓冲 SSE。原 `POST /api/report-optimize` 保留为 JSON 回退通道。
- **结果缓存**：按「周期 + 标题 + 风格 + 模型 + 报告内容 + 任务备注」哈希缓存 10 分钟（上限 30 条），重复点击「AI 优化」直接命中缓存。

# 我的工作台（Personal Workspace）

> 一款面向个人日常办公的 DeepSeek Harness (DSH) 原生插件，以 Bento 看板形式将项目管理、任务分类跟踪与日报/周报/月报逐级聚合归档融为一体。

---

## 界面预览

### 深色模式
![深色模式看板](./docs/images/preview-dark.png)

### 浅色模式
![浅色模式看板](./docs/images/preview-light.png)

---

## 核心能力

- **Bento 个人指挥台**：今日完成进度环形图、近 7 日产出趋势、本周分类分布、报告归档库一屏总览，默认跟随系统深浅色（支持三选一记忆）。
- **低摩擦项目与任务流**：单行项目轨道支持拖拽调序与系统目录选择；快速录入支持自定义任务分类（名称快照落库，增删改分类不影响历史任务）。
- **报告归档与逐级聚合（Roll-up）**：支持在线编辑并保存日报/周报/月报快照；生成高周期报告时自动引用已归档下级报告并自动补充未归档任务。
- **双端协同**：既可在 Web 侧边栏「我的工作台」操作，也可在对话中调用 `hpyer_pw_*` 系列模型工具：
  - `hpyer_pw_list_projects` / `hpyer_pw_create_project`
  - `hpyer_pw_add_task` / `hpyer_pw_complete_task`
  - `hpyer_pw_generate_report`
- **安全本地存储**：默认存储于 `~/.dsh-personal-workspace/workspace.json`，采用原子落盘（`fsync` + `rename`）、内存串行写队列、`.bak` 与 30 天按天快照备份（目录 `0o700`、文件 `0o600`）。

---

## 开发与构建

要求 **Node.js >= 22**、**DSH `^0.3.0-rc.2`**：

```bash
pnpm install
pnpm typecheck   # TypeScript 类型检查
pnpm build       # 构建 dist/host/index.js (ESM) 与 dist/client/index.js (CJS)
pnpm test        # 运行单元测试
```

## 相关文档

- [架构与存储设计](./docs/DESIGN.md)
- [UI 界面设计方案](./docs/UI_DESIGN.md)
- [交互原型（浏览器直接打开）](./docs/prototype.html)

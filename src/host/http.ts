import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { inspectLocalDirectory } from './directory.js';
import { readRecentGitCommits } from './git.js';
import {
  generateReport,
  getStartOfPeriod,
  normalizeWeekStartDay,
} from './report.js';
import {
  discoverAvailableModels,
  getCachedAvailableModels,
  optimizeReportWithLlm,
  type AiRuntimeHolder,
  type TaskNoteContext,
  type OptimizeReportResult,
} from './reportOptimize.js';
import type {
  AiOptimizeStyle,
  Project,
  ProjectStatus,
  ReportPeriod,
  ReportRecord,
  Task,
  TaskCategory,
  ThemeColor,
  WorkspaceSettings,
  WorkspaceStore,
} from './types.js';

const execFileAsync = promisify(execFile);
const ROUTE_PREFIX = '/hpyer-personal-workspace';
const MAX_BODY_BYTES = 1024 * 1024; // 1MB

const VALID_STATUSES: readonly ProjectStatus[] = ['active', 'paused', 'done'];
const VALID_PERIODS: readonly ReportPeriod[] = [
  'day',
  'week',
  'month',
  'quarter',
  'half_year',
  'year',
];
const VALID_AI_STYLES: readonly AiOptimizeStyle[] = [
  'balanced',
  'concise',
  'detailed',
  'executive',
];

function parseProgressInput(raw: unknown): number {
  if (typeof raw === 'string' && raw.trim() === '') {
    throw new HttpError(400, '进度不能为空');
  }
  const value = typeof raw === 'number' ? raw : Number(String(raw ?? '').trim());
  if (!Number.isFinite(value)) {
    throw new HttpError(400, '进度必须是 0-100 的整数');
  }
  const rounded = Math.round(value);
  if (rounded < 0 || rounded > 100) {
    throw new HttpError(400, '进度必须在 0-100 之间');
  }
  return rounded;
}

export interface WebServerService {
  register(route: {
    kind: 'exact' | 'prefix';
    path: string;
    auth: 'required' | 'anonymous' | 'deny';
    handler: (req: IncomingMessage, res: ServerResponse) => unknown;
  }): (() => void) | void;
}

class HttpError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

async function readJsonBody<T = Record<string, unknown>>(req: IncomingMessage): Promise<T> {
  const preParsed = (req as IncomingMessage & { body?: unknown }).body;
  if (preParsed && typeof preParsed === 'object') {
    return preParsed as T;
  }

  return new Promise<T>((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new HttpError(413, 'Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({} as T);
        return;
      }
      try {
        resolve(JSON.parse(raw) as T);
      } catch {
        reject(new HttpError(400, 'Invalid JSON body'));
      }
    });
    req.on('error', (err) => reject(err));
  });
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  if (res.headersSent || res.writableEnded) return;
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

interface OptimizeRequestBody {
  period?: ReportPeriod;
  title?: string;
  markdown?: string;
  style?: AiOptimizeStyle;
  sourceTaskIds?: string[];
}

interface OptimizePlan {
  period: ReportPeriod;
  title: string;
  markdown: string;
  style: AiOptimizeStyle;
  overrideModel?: { provider?: string; model?: string };
  customPrompt?: string;
  taskNotes: TaskNoteContext[];
  cacheKey: string;
}

const OPTIMIZE_CACHE_TTL_MS = 10 * 60_000;
const OPTIMIZE_CACHE_MAX_ENTRIES = 30;
const optimizeResultCache = new Map<
  string,
  { result: OptimizeReportResult; expiresAt: number }
>();

function buildOptimizeCacheKey(input: {
  period: ReportPeriod;
  title: string;
  markdown: string;
  style: AiOptimizeStyle;
  overrideModel?: { provider?: string; model?: string };
  customPrompt?: string;
  taskNotes: TaskNoteContext[];
}): string {
  const hash = createHash('sha1');
  hash.update(
    JSON.stringify([
      input.period,
      input.title,
      input.style,
      input.overrideModel ?? null,
      input.customPrompt ?? '',
      input.markdown,
      input.taskNotes,
    ]),
  );
  return hash.digest('hex');
}

function readOptimizeCache(key: string): OptimizeReportResult | undefined {
  const entry = optimizeResultCache.get(key);
  if (!entry) return undefined;
  if (Date.now() >= entry.expiresAt) {
    optimizeResultCache.delete(key);
    return undefined;
  }
  return entry.result;
}

function writeOptimizeCache(key: string, result: OptimizeReportResult): void {
  if (optimizeResultCache.size >= OPTIMIZE_CACHE_MAX_ENTRIES) {
    const oldestKey = optimizeResultCache.keys().next().value;
    if (oldestKey) optimizeResultCache.delete(oldestKey);
  }
  optimizeResultCache.set(key, {
    result,
    expiresAt: Date.now() + OPTIMIZE_CACHE_TTL_MS,
  });
}

function sendSse(res: ServerResponse, payload: unknown): void {
  const target = res as ServerResponse & { destroyed?: boolean; flush?: () => void };
  if (target.writableEnded || target.destroyed) return;
  try {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
    // DSH 默认启用 gzip 压缩中间件：SSE 必须显式 flush，否则会滞留在压缩缓冲区
    target.flush?.();
  } catch {
    // 客户端已断开：忽略写入失败，由上层 AbortController 终止模型调用
  }
}

async function buildOptimizePlan(
  store: WorkspaceStore,
  body: OptimizeRequestBody,
): Promise<OptimizePlan> {
  const period: ReportPeriod =
    body.period && VALID_PERIODS.includes(body.period) ? body.period : 'day';
  const title = String(body.title ?? '').trim() || '工作报告';
  const markdown = String(body.markdown ?? '');
  const data = await store.read();
  const settings = data.settings ?? {};
  const useCustom =
    settings.aiModelMode === 'custom' &&
    Boolean(settings.aiCustomProvider?.trim()) &&
    Boolean(settings.aiCustomModel?.trim());

  const requestStyle =
    body.style && VALID_AI_STYLES.includes(body.style) ? body.style : undefined;
  const periodStyle =
    settings.aiPeriodStyles?.[period] &&
    VALID_AI_STYLES.includes(settings.aiPeriodStyles[period]!)
      ? settings.aiPeriodStyles[period]
      : undefined;
  const style: AiOptimizeStyle =
    requestStyle ?? periodStyle ?? settings.aiOptimizeStyle ?? 'balanced';

  const projectNameMap = new Map<string, string>();
  for (const project of data.projects) {
    projectNameMap.set(project.id, project.name);
  }

  const explicitIds = Array.isArray(body.sourceTaskIds)
    ? new Set(body.sourceTaskIds.map((id) => String(id).trim()).filter(Boolean))
    : null;

  const now = new Date();
  const rangeStartMs = getStartOfPeriod(period, now, settings.weekStartDay).getTime();
  const rangeEndMs = now.getTime();

  const matchedTasks = data.tasks.filter((task) => {
    if (task.deletedAt || !task.note?.trim()) return false;
    if (explicitIds && explicitIds.size > 0) {
      return explicitIds.has(task.id);
    }
    if (!task.done || !task.completedAt) return false;
    const ts = new Date(task.completedAt).getTime();
    return ts >= rangeStartMs && ts <= rangeEndMs;
  });

  const taskNotes: TaskNoteContext[] = matchedTasks.map((task) => ({
    projectName:
      task.projectName || projectNameMap.get(task.projectId) || '未分类项目',
    title: task.title,
    category: task.category,
    note: task.note!,
  }));

  const overrideModel = useCustom
    ? {
        provider: settings.aiCustomProvider,
        model: settings.aiCustomModel,
      }
    : undefined;

  return {
    period,
    title,
    markdown,
    style,
    overrideModel,
    customPrompt: settings.aiCustomPrompt,
    taskNotes,
    cacheKey: buildOptimizeCacheKey({
      period,
      title,
      markdown,
      style,
      overrideModel,
      customPrompt: settings.aiCustomPrompt,
      taskNotes,
    }),
  };
}

export function registerWorkspaceRoutes(
  webServer: WebServerService,
  store: WorkspaceStore,
  aiRuntime?: AiRuntimeHolder,
): () => void {
  const cleanups: Array<() => void> = [];

  const mount = (
    method: string,
    subPath: string,
    handler: (req: IncomingMessage, res: ServerResponse) => Promise<void>,
  ) => {
    try {
      const expectedMethod = method.toUpperCase();
      const dispose = webServer.register({
        kind: 'exact',
        path: `${ROUTE_PREFIX}${subPath}`,
        auth: 'required',
        handler: async (req, res) => {
          if (req.method && req.method.toUpperCase() !== expectedMethod) {
            res.setHeader('Allow', expectedMethod);
            sendJson(res, 405, { error: `Method Not Allowed (expected ${expectedMethod})` });
            return;
          }
          try {
            await handler(req, res);
          } catch (err) {
            if (err instanceof HttpError) {
              sendJson(res, err.statusCode, { error: err.message });
            } else {
              const msg = err instanceof Error ? err.message : 'Internal server error';
              sendJson(res, 500, { error: msg });
            }
          }
        },
      });
      if (typeof dispose === 'function') cleanups.push(dispose);
    } catch (err) {
      console.error(`[personal-workspace] Failed to register route ${method} ${ROUTE_PREFIX}${subPath}:`, err);
    }
  };

  // 1. 获取全量工作台状态（纯本地极速返回，不阻塞等待远程 LLM 模型发现）
  mount('GET', '/api/state', async (_req, res) => {
    const data = await store.read();
    const defaultAiModel = aiRuntime?.agentDefaultModel?.currentSelection() ?? null;
    const availableAiModels = getCachedAvailableModels(aiRuntime);
    sendJson(res, 200, {
      categories: [...data.categories].sort((a, b) => a.order - b.order),
      projects: data.projects.filter((p) => !p.archivedAt).sort((a, b) => a.order - b.order),
      tasks: data.tasks.filter((t) => !t.deletedAt),
      reports: data.reports.filter((r) => !r.archivedAt),
      settings: data.settings ?? {},
      defaultAiModel,
      availableAiModels,
    });
  });

  // 1.05 按需获取可用 AI 模型列表（仅在打开系统设置时请求，避免拖慢工作台首屏）
  mount('GET', '/api/ai-models', async (_req, res) => {
    const defaultAiModel = aiRuntime?.agentDefaultModel?.currentSelection() ?? null;
    const availableAiModels = await discoverAvailableModels(aiRuntime);
    sendJson(res, 200, {
      defaultAiModel,
      availableAiModels,
    });
  });

  // 1.1 保存个性化系统设置
  mount('POST', '/api/settings-save', async (req, res) => {
    const body = await readJsonBody<{ settings?: WorkspaceSettings }>(req);
    const raw = body.settings && typeof body.settings === 'object' ? body.settings : {};
    const validThemeColors: readonly ThemeColor[] = [
      'indigo',
      'ocean',
      'emerald',
      'amber',
      'rose',
      'violet',
    ];

    const sanitizedPeriodStyles: Partial<Record<ReportPeriod, AiOptimizeStyle>> = {};
    if (raw.aiPeriodStyles && typeof raw.aiPeriodStyles === 'object') {
      for (const p of VALID_PERIODS) {
        const s = raw.aiPeriodStyles[p];
        if (s && VALID_AI_STYLES.includes(s)) {
          sanitizedPeriodStyles[p] = s;
        }
      }
    }

    const sanitized: WorkspaceSettings = {
      sidebarTitle: typeof raw.sidebarTitle === 'string' ? raw.sidebarTitle.trim().slice(0, 40) : undefined,
      userName: typeof raw.userName === 'string' ? raw.userName.trim().slice(0, 40) : undefined,
      themeColor:
        raw.themeColor && validThemeColors.includes(raw.themeColor)
          ? raw.themeColor
          : 'indigo',
      defaultShowDoneProjects:
        typeof raw.defaultShowDoneProjects === 'boolean' ? raw.defaultShowDoneProjects : undefined,
      defaultShowTodayDone:
        typeof raw.defaultShowTodayDone === 'boolean' ? raw.defaultShowTodayDone : undefined,
      defaultShowEarlierDone:
        typeof raw.defaultShowEarlierDone === 'boolean' ? raw.defaultShowEarlierDone : undefined,
      defaultShowTaskNotes:
        typeof raw.defaultShowTaskNotes === 'boolean' ? raw.defaultShowTaskNotes : undefined,
      defaultTaskCategory:
        typeof raw.defaultTaskCategory === 'string' ? raw.defaultTaskCategory.trim().slice(0, 40) : undefined,
      showTaskDuration: typeof raw.showTaskDuration === 'boolean' ? raw.showTaskDuration : undefined,
      aiModelMode: raw.aiModelMode === 'custom' ? 'custom' : 'system',
      aiCustomProvider:
        typeof raw.aiCustomProvider === 'string' ? raw.aiCustomProvider.trim().slice(0, 80) : undefined,
      aiCustomModel:
        typeof raw.aiCustomModel === 'string' ? raw.aiCustomModel.trim().slice(0, 120) : undefined,
      aiOptimizeStyle:
        raw.aiOptimizeStyle && VALID_AI_STYLES.includes(raw.aiOptimizeStyle)
          ? raw.aiOptimizeStyle
          : 'balanced',
      aiPeriodStyles:
        Object.keys(sanitizedPeriodStyles).length > 0 ? sanitizedPeriodStyles : undefined,
      aiCustomPrompt:
        typeof raw.aiCustomPrompt === 'string' ? raw.aiCustomPrompt.trim().slice(0, 500) : undefined,
      defaultReportPeriod:
        raw.defaultReportPeriod && VALID_PERIODS.includes(raw.defaultReportPeriod)
          ? raw.defaultReportPeriod
          : 'day',
      weekStartDay: normalizeWeekStartDay(raw.weekStartDay),
      gitDefaultOnlyMine:
        typeof raw.gitDefaultOnlyMine === 'boolean' ? raw.gitDefaultOnlyMine : undefined,
      gitDefaultCleanPrefix:
        typeof raw.gitDefaultCleanPrefix === 'boolean' ? raw.gitDefaultCleanPrefix : undefined,
    };

    const { result } = await store.mutate((data) => {
      data.settings = sanitized;
      return sanitized;
    });
    sendJson(res, 200, { settings: result });
  });

  // 2. 创建项目
  mount('POST', '/api/projects', async (req, res) => {
    const body = await readJsonBody<{ name?: string; repoPath?: string }>(req);
    const name = String(body.name ?? '').trim();
    if (!name) throw new HttpError(400, '项目名称不能为空');
    const repoPath = body.repoPath ? String(body.repoPath).trim() : undefined;

    const { result } = await store.mutate((data) => {
      const minOrder = data.projects.length
        ? Math.min(...data.projects.map((p) => p.order)) - 1
        : 0;
      const project: Project = {
        id: createId('proj'),
        name,
        status: 'active',
        order: minOrder,
        repoPath: repoPath || undefined,
        createdAt: new Date().toISOString(),
      };
      data.projects.push(project);
      return project;
    });
    sendJson(res, 201, { project: result });
  });

  // 3. 批量重排项目顺序
  mount('POST', '/api/project-reorder', async (req, res) => {
    const body = await readJsonBody<{ orderedIds?: string[] }>(req);
    if (!Array.isArray(body.orderedIds)) {
      throw new HttpError(400, 'orderedIds must be an array');
    }
    const orderedIds = body.orderedIds;
    await store.mutate((data) => {
      const rank = new Map<string, number>();
      orderedIds.forEach((id, idx) => rank.set(String(id), idx));
      let fallback = orderedIds.length;
      const sorted = [...data.projects].sort((a, b) => {
        const ra = rank.has(a.id) ? rank.get(a.id)! : fallback++;
        const rb = rank.has(b.id) ? rank.get(b.id)! : fallback++;
        return ra - rb;
      });
      sorted.forEach((p, idx) => {
        p.order = idx;
      });
    });
    sendJson(res, 200, { ok: true });
  });

  // 4. 更新项目状态、repoPath 或名称（支持选择是否同步修改历史任务的项目名快照）
  mount('POST', '/api/project-update', async (req, res) => {
    const body = await readJsonBody<{
      id?: string;
      status?: ProjectStatus;
      repoPath?: string;
      name?: string;
      syncTaskProjectName?: boolean;
    }>(req);
    const id = String(body.id ?? '').trim();
    if (!id) throw new HttpError(400, 'Missing project id');
    if (body.status && !VALID_STATUSES.includes(body.status)) {
      throw new HttpError(400, 'Invalid project status');
    }

    const { result } = await store.mutate((data) => {
      const proj = data.projects.find((p) => p.id === id && !p.archivedAt);
      if (!proj) throw new HttpError(404, '项目不存在');
      if (body.status) proj.status = body.status;
      if (body.repoPath !== undefined) {
        const trimmed = String(body.repoPath).trim();
        proj.repoPath = trimmed || undefined;
      }
      let updatedTaskCount = 0;
      if (body.name !== undefined) {
        const trimmedName = String(body.name).trim();
        if (!trimmedName) throw new HttpError(400, '项目名称不能为空');
        const oldName = proj.name;
        proj.name = trimmedName;
        if (oldName !== trimmedName) {
          const syncTasks = body.syncTaskProjectName !== false;
          for (const t of data.tasks) {
            if (t.projectId !== proj.id) continue;
            if (syncTasks) {
              t.projectName = trimmedName;
              if (!t.deletedAt) updatedTaskCount += 1;
            } else if (!t.projectName) {
              // 保留旧名称快照，避免历史任务因未存储快照而跟随显示新名称
              t.projectName = oldName;
            }
          }
        }
      }
      return { project: proj, updatedTaskCount };
    });
    sendJson(res, 200, result);
  });

  // 4.1 软删除项目（扁平静态路径，避免与任何前缀或 :id 路由冲突）
  mount('POST', '/api/project-delete', async (req, res) => {
    const body = await readJsonBody<{ id?: string; deleteTasks?: boolean }>(req);
    const id = String(body.id ?? '').trim();
    if (!id) throw new HttpError(400, 'Missing project id');
    const deleteTasks = body.deleteTasks === true;

    const { result } = await store.mutate((data) => {
      const proj = data.projects.find((p) => p.id === id && !p.archivedAt);
      if (!proj) throw new HttpError(404, '项目不存在');
      const nowIso = new Date().toISOString();
      proj.archivedAt = nowIso;

      let deletedTaskCount = 0;
      for (const t of data.tasks) {
        if (t.projectId !== proj.id || t.deletedAt) continue;
        if (deleteTasks) {
          t.deletedAt = nowIso;
          deletedTaskCount += 1;
        } else if (!t.projectName) {
          // 保留原项目名称快照，使任务在「全部项目」模式下仍可展示所属项目
          t.projectName = proj.name;
        }
      }
      return { ok: true, project: proj, deletedTaskCount };
    });
    sendJson(res, 200, result);
  });

  // 5. 获取/更新任务分类列表（不影响已录入任务的分类快照）
  mount('GET', '/api/categories', async (_req, res) => {
    const data = await store.read();
    sendJson(res, 200, {
      categories: [...data.categories].sort((a, b) => a.order - b.order),
    });
  });

  mount('POST', '/api/categories-save', async (req, res) => {
    const body = await readJsonBody<{ categories?: TaskCategory[] }>(req);
    if (!Array.isArray(body.categories)) {
      throw new HttpError(400, 'categories must be an array');
    }
    const normalized: TaskCategory[] = body.categories.map((c, idx) => ({
      id: String(c.id || createId('cat')),
      name: String(c.name ?? '').trim(),
      color: String(c.color || '#6366f1'),
      order: typeof c.order === 'number' ? c.order : idx,
    })).filter((c) => c.name.length > 0);

    await store.mutate((data) => {
      data.categories = normalized;
    });
    sendJson(res, 200, { categories: normalized });
  });

  // 6. 添加任务
  mount('POST', '/api/tasks', async (req, res) => {
    const body = await readJsonBody<{
      projectId?: string;
      title?: string;
      category?: string;
      note?: string;
      progress?: number;
    }>(req);
    const projectId = String(body.projectId ?? '').trim();
    const title = String(body.title ?? '').trim();
    const category = body.category ? String(body.category).trim() : undefined;
    const note = body.note ? String(body.note).trim() : undefined;
    const progress = body.progress !== undefined ? parseProgressInput(body.progress) : 0;
    if (!projectId || !title) {
      throw new HttpError(400, 'projectId 和 title 不能为空');
    }

    const { result } = await store.mutate((data) => {
      const proj = data.projects.find((p) => p.id === projectId && !p.archivedAt);
      if (!proj) throw new HttpError(404, '所属项目不存在');
      const task: Task = {
        id: createId('task'),
        projectId,
        projectName: proj.name,
        title,
        note: note || undefined,
        category: category || undefined,
        done: false,
        progress,
        createdAt: new Date().toISOString(),
      };
      data.tasks.unshift(task);
      return task;
    });
    sendJson(res, 201, { task: result });
  });

  // 6.1 更新任务（支持编辑备注、标题、分类、开始时间）
  mount('POST', '/api/task-update', async (req, res) => {
    const body = await readJsonBody<{
      id?: string;
      title?: string;
      note?: string;
      category?: string;
      createdAt?: string;
      progress?: number;
    }>(req);
    const id = String(body.id ?? '').trim();
    if (!id) throw new HttpError(400, 'Missing task id');

    const { result } = await store.mutate((data) => {
      const task = data.tasks.find((t) => t.id === id && !t.deletedAt);
      if (!task) throw new HttpError(404, '任务不存在');
      if (body.title !== undefined) {
        const trimmedTitle = String(body.title).trim();
        if (!trimmedTitle) throw new HttpError(400, '任务标题不能为空');
        task.title = trimmedTitle;
      }
      if (body.note !== undefined) {
        const trimmedNote = String(body.note).trim();
        task.note = trimmedNote || undefined;
      }
      if (body.category !== undefined) {
        const trimmedCat = String(body.category).trim();
        task.category = trimmedCat || undefined;
      }
      if (body.createdAt !== undefined) {
        const rawCreatedAt = String(body.createdAt).trim();
        if (!rawCreatedAt) throw new HttpError(400, '开始时间不能为空');
        const parsed = new Date(rawCreatedAt);
        if (Number.isNaN(parsed.getTime())) {
          throw new HttpError(400, '开始时间格式无效');
        }
        task.createdAt = parsed.toISOString();
      }
      if (body.progress !== undefined) {
        task.progress = parseProgressInput(body.progress);
      }
      return task;
    });
    sendJson(res, 200, { task: result });
  });

  // 7. 标记任务完成 / 取消完成 / 软删除 / 恢复
  mount('POST', '/api/task-complete', async (req, res) => {
    const body = await readJsonBody<{ id?: string }>(req);
    const id = String(body.id ?? '').trim();
    if (!id) throw new HttpError(400, 'Missing task id');
    const { result } = await store.mutate((data) => {
      const task = data.tasks.find((t) => t.id === id && !t.deletedAt);
      if (!task) throw new HttpError(404, '任务不存在');
      task.done = true;
      task.progress = 100;
      task.completedAt = task.completedAt || new Date().toISOString();
      return task;
    });
    sendJson(res, 200, { task: result });
  });

  mount('POST', '/api/task-reopen', async (req, res) => {
    const body = await readJsonBody<{ id?: string }>(req);
    const id = String(body.id ?? '').trim();
    if (!id) throw new HttpError(400, 'Missing task id');
    const { result } = await store.mutate((data) => {
      const task = data.tasks.find((t) => t.id === id && !t.deletedAt);
      if (!task) throw new HttpError(404, '任务不存在');
      task.done = false;
      task.progress = 0;
      task.completedAt = undefined;
      return task;
    });
    sendJson(res, 200, { task: result });
  });

  mount('POST', '/api/task-delete', async (req, res) => {
    const body = await readJsonBody<{ id?: string }>(req);
    const id = String(body.id ?? '').trim();
    if (!id) throw new HttpError(400, 'Missing task id');
    const { result } = await store.mutate((data) => {
      const task = data.tasks.find((t) => t.id === id && !t.deletedAt);
      if (!task) throw new HttpError(404, '任务不存在');
      task.deletedAt = new Date().toISOString();
      return task;
    });
    sendJson(res, 200, { task: result });
  });

  mount('POST', '/api/task-restore', async (req, res) => {
    const body = await readJsonBody<{ id?: string }>(req);
    const id = String(body.id ?? '').trim();
    if (!id) throw new HttpError(400, 'Missing task id');
    const { result } = await store.mutate((data) => {
      const task = data.tasks.find((t) => t.id === id);
      if (!task) throw new HttpError(404, '任务不存在');
      task.deletedAt = undefined;
      return task;
    });
    sendJson(res, 200, { task: result });
  });

  // 8. 报告实时逐级聚合 & 报告归档管理
  mount('GET', '/api/report-generate', async (req, res) => {
    const urlObj = new URL(req.url || '/', 'http://localhost');
    const periodParam = (urlObj.searchParams.get('period') || 'day') as ReportPeriod;
    if (!VALID_PERIODS.includes(periodParam)) {
      throw new HttpError(400, 'Invalid report period');
    }
    const data = await store.read();
    const generated = generateReport(data, periodParam, new Date());
    sendJson(res, 200, { report: generated });
  });

  mount('GET', '/api/report-list', async (req, res) => {
    const urlObj = new URL(req.url || '/', 'http://localhost');
    const periodParam = urlObj.searchParams.get('period');
    const data = await store.read();
    const reports = data.reports.filter(
      (r) => !r.archivedAt && (!periodParam || r.period === periodParam),
    );
    sendJson(res, 200, { reports });
  });

  mount('POST', '/api/report-save', async (req, res) => {
    const body = await readJsonBody<{
      id?: string;
      period?: ReportPeriod;
      periodKey?: string;
      title?: string;
      rangeStart?: string;
      rangeEnd?: string;
      markdown?: string;
      sourceReportIds?: string[];
      sourceTaskIds?: string[];
    }>(req);

    const period = body.period;
    if (!period || !VALID_PERIODS.includes(period)) {
      throw new HttpError(400, 'Invalid report period');
    }
    const periodKey = String(body.periodKey ?? '').trim();
    const title = String(body.title ?? '').trim();
    const markdown = String(body.markdown ?? '');
    if (!periodKey || !title) {
      throw new HttpError(400, 'periodKey 和 title 不能为空');
    }

    const { result } = await store.mutate((data) => {
      const nowIso = new Date().toISOString();
      const idx = data.reports.findIndex(
        (r) =>
          !r.archivedAt &&
          ((body.id && r.id === body.id) ||
            (r.period === period && r.periodKey === periodKey)),
      );
      if (idx >= 0) {
        const updated: ReportRecord = {
          ...data.reports[idx],
          title,
          rangeEnd: body.rangeEnd || nowIso,
          markdown,
          sourceReportIds: Array.isArray(body.sourceReportIds)
            ? body.sourceReportIds
            : data.reports[idx].sourceReportIds,
          sourceTaskIds: Array.isArray(body.sourceTaskIds)
            ? body.sourceTaskIds
            : data.reports[idx].sourceTaskIds,
          updatedAt: nowIso,
        };
        data.reports[idx] = updated;
        return updated;
      }

      const created: ReportRecord = {
        id: createId('rep'),
        period,
        periodKey,
        title,
        rangeStart: body.rangeStart || nowIso,
        rangeEnd: body.rangeEnd || nowIso,
        markdown,
        sourceReportIds: Array.isArray(body.sourceReportIds) ? body.sourceReportIds : [],
        sourceTaskIds: Array.isArray(body.sourceTaskIds) ? body.sourceTaskIds : [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      data.reports.unshift(created);
      return created;
    });
    sendJson(res, 200, { report: result });
  });

  mount('POST', '/api/report-delete', async (req, res) => {
    const body = await readJsonBody<{ id?: string }>(req);
    const id = String(body.id ?? '').trim();
    if (!id) throw new HttpError(400, 'Missing report id');
    await store.mutate((data) => {
      const rec = data.reports.find((r) => r.id === id && !r.archivedAt);
      if (!rec) throw new HttpError(404, '报告归档不存在');
      rec.archivedAt = new Date().toISOString();
    });
    sendJson(res, 200, { ok: true });
  });

  // 8.1 AI 一键优化报告（单次请求，兼容缓存；流式场景请用 8.2）
  mount('POST', '/api/report-optimize', async (req, res) => {
    const body = await readJsonBody<OptimizeRequestBody>(req);
    if (!aiRuntime?.llm) {
      throw new HttpError(
        503,
        '当前 DSH 环境未提供模型推理服务（ctx.llm），暂不支持 AI 一键优化',
      );
    }
    const plan = await buildOptimizePlan(store, body);

    const cached = readOptimizeCache(plan.cacheKey);
    if (cached) {
      sendJson(res, 200, { ...cached, style: plan.style, cached: true });
      return;
    }

    const result = await optimizeReportWithLlm(aiRuntime, {
      period: plan.period,
      title: plan.title,
      markdown: plan.markdown,
      overrideModel: plan.overrideModel,
      style: plan.style,
      customPrompt: plan.customPrompt,
      taskNotes: plan.taskNotes,
    });
    writeOptimizeCache(plan.cacheKey, result);
    sendJson(res, 200, { ...result, style: plan.style, cached: false });
  });

  // 8.2 AI 流式优化报告（SSE）：分片完成即推送，客户端可边生成边预览
  mount('POST', '/api/report-optimize-stream', async (req, res) => {
    const body = await readJsonBody<OptimizeRequestBody>(req);
    if (!aiRuntime?.llm) {
      throw new HttpError(
        503,
        '当前 DSH 环境未提供模型推理服务（ctx.llm），暂不支持 AI 一键优化',
      );
    }
    const plan = await buildOptimizePlan(store, body);

    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.socket?.setNoDelay?.(true);

    const ctrl = new AbortController();
    const onClose = () => {
      if (!res.writableEnded) ctrl.abort();
    };
    if (typeof res.on === 'function') res.on('close', onClose);

    const cached = readOptimizeCache(plan.cacheKey);
    if (cached) {
      sendSse(res, {
        type: 'start',
        mode: cached.mode,
        total: cached.chunkCount,
        cached: true,
      });
      sendSse(res, { type: 'done', ...cached, style: plan.style, cached: true });
      res.end();
      return;
    }

    try {
      const result = await optimizeReportWithLlm(aiRuntime, {
        period: plan.period,
        title: plan.title,
        markdown: plan.markdown,
        overrideModel: plan.overrideModel,
        style: plan.style,
        customPrompt: plan.customPrompt,
        taskNotes: plan.taskNotes,
        signal: ctrl.signal,
        onStart: (info) => sendSse(res, { type: 'start', ...info, cached: false }),
        onPreview: (markdown) => sendSse(res, { type: 'preview', markdown }),
        onChunk: (progress) =>
          sendSse(res, {
            type: 'chunk',
            index: progress.index,
            total: progress.total,
            markdown: progress.markdown,
          }),
      });
      writeOptimizeCache(plan.cacheKey, result);
      sendSse(res, { type: 'done', ...result, style: plan.style, cached: false });
      res.end();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'AI 优化失败';
      if (!res.writableEnded) {
        sendSse(res, { type: 'error', error: message });
        res.end();
      }
    }
  });

  // 9. 调用系统原生目录选择对话框（macOS osascript）
  mount('POST', '/api/pick-directory', async (_req, res) => {
    if (process.platform === 'darwin') {
      try {
        const { stdout } = await execFileAsync('osascript', [
          '-e',
          'POSIX path of (choose folder with prompt "选择本地 Git 仓库目录")',
        ]);
        const picked = stdout.trim().replace(/\/+$/, '');
        sendJson(res, 200, { supported: true, path: picked || null });
        return;
      } catch {
        // 用户取消选择
        sendJson(res, 200, { supported: true, cancelled: true, path: null });
        return;
      }
    }
    sendJson(res, 200, { supported: false, path: null });
  });

  // 10. 检查拖放的本地目录信息（目录名 + README 标题 + 是否包含 .git 仓库）
  mount('POST', '/api/inspect-directory', async (req, res) => {
    const body = await readJsonBody<{ path?: string }>(req);
    const rawPath = String(body.path ?? '').trim();
    if (!rawPath) throw new HttpError(400, 'path 不能为空');

    const info = await inspectLocalDirectory(rawPath);
    sendJson(res, 200, info);
  });

  // 11. 读取本地 Git 仓库近期提交记录
  mount('POST', '/api/git-commits', async (req, res) => {
    const body = await readJsonBody<{
      repoPath?: string;
      since?: string;
      until?: string;
      onlyMine?: boolean;
      limit?: number;
    }>(req);
    const repoPath = String(body.repoPath ?? '').trim();
    if (!repoPath) throw new HttpError(400, 'repoPath 不能为空');

    const result = await readRecentGitCommits({
      repoPath,
      since: body.since,
      until: body.until,
      onlyMine: body.onlyMine,
      limit: typeof body.limit === 'number' ? body.limit : undefined,
    });
    sendJson(res, 200, result);
  });

  // 12. 批量导入 Git 提交为已完成任务（按 projectId + sourceCommitHash 去重）
  mount('POST', '/api/project-import-commits', async (req, res) => {
    const body = await readJsonBody<{
      projectId?: string;
      commits?: Array<{
        hash: string;
        title: string;
        committedAt: string;
        category?: string;
        note?: string;
      }>;
    }>(req);
    const projectId = String(body.projectId ?? '').trim();
    if (!projectId) throw new HttpError(400, 'Missing projectId');

    if (!Array.isArray(body.commits)) {
      throw new HttpError(400, 'commits must be an array');
    }

    const items = body.commits;
    const { result } = await store.mutate((data) => {
      const proj = data.projects.find((p) => p.id === projectId && !p.archivedAt);
      if (!proj) throw new HttpError(404, '项目不存在');

      const existingHashes = new Set(
        data.tasks
          .filter((t) => !t.deletedAt && t.projectId === projectId && t.sourceCommitHash)
          .map((t) => t.sourceCommitHash!),
      );

      const created: Task[] = [];
      let skippedCount = 0;

      for (const item of items) {
        const hash = String(item.hash ?? '').trim();
        const title = String(item.title ?? '').trim();
        if (!title) {
          skippedCount += 1;
          continue;
        }
        if (hash && existingHashes.has(hash)) {
          skippedCount += 1;
          continue;
        }
        const rawTime = String(item.committedAt ?? '').trim();
        const parsedDate = rawTime ? new Date(rawTime) : new Date();
        const isoTime = Number.isNaN(parsedDate.getTime())
          ? new Date().toISOString()
          : parsedDate.toISOString();

        const task: Task = {
          id: createId('task'),
          projectId,
          projectName: proj.name,
          title,
          note: item.note ? String(item.note).trim() || undefined : undefined,
          category: item.category ? String(item.category).trim() || undefined : undefined,
          done: true,
          progress: 100,
          createdAt: isoTime,
          completedAt: isoTime,
          sourceCommitHash: hash || undefined,
        };
        created.push(task);
        if (hash) existingHashes.add(hash);
      }

      if (created.length > 0) {
        // 按时间倒序插入列表顶部
        data.tasks.unshift(...created);
      }
      return { tasks: created, importedCount: created.length, skippedCount };
    });

    sendJson(res, 201, result);
  });

  return () => {
    for (const dispose of cleanups) {
      dispose();
    }
  };
}

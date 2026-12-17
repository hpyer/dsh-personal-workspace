import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { generateReport } from './report.js';
import type {
  Project,
  ProjectStatus,
  ReportPeriod,
  ReportRecord,
  Task,
  TaskCategory,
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

export interface WebServerService {
  register(route: {
    method: string;
    path: string;
    auth: 'required' | 'none' | 'optional';
    handler: (req: IncomingMessage, res: ServerResponse, params?: Record<string, string>) => unknown;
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

function extractParamId(req: IncomingMessage, params: Record<string, string> | undefined, segmentIndexFromEnd: number): string {
  if (params?.id) return decodeURIComponent(params.id);
  const urlPath = (req.url || '').split('?')[0];
  const parts = urlPath.split('/').filter(Boolean);
  const raw = parts[parts.length - segmentIndexFromEnd];
  if (!raw) throw new HttpError(400, 'Missing resource id');
  return decodeURIComponent(raw);
}

export function registerWorkspaceRoutes(
  webServer: WebServerService,
  store: WorkspaceStore,
): () => void {
  const cleanups: Array<() => void> = [];

  const mount = (
    method: string,
    subPath: string,
    handler: (
      req: IncomingMessage,
      res: ServerResponse,
      params?: Record<string, string>,
    ) => Promise<void>,
  ) => {
    const dispose = webServer.register({
      method,
      path: `${ROUTE_PREFIX}${subPath}`,
      auth: 'required',
      handler: async (req, res, params) => {
        try {
          await handler(req, res, params);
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
  };

  // 1. 获取全量工作台状态
  mount('GET', '/api/state', async (_req, res) => {
    const data = await store.read();
    sendJson(res, 200, {
      categories: [...data.categories].sort((a, b) => a.order - b.order),
      projects: data.projects.filter((p) => !p.archivedAt).sort((a, b) => a.order - b.order),
      tasks: data.tasks.filter((t) => !t.deletedAt),
      reports: data.reports.filter((r) => !r.archivedAt),
    });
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
  mount('PATCH', '/api/projects/reorder', async (req, res) => {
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

  // 4. 更新项目状态或 repoPath
  mount('PATCH', '/api/projects/:id', async (req, res, params) => {
    const id = extractParamId(req, params, 1);
    const body = await readJsonBody<{ status?: ProjectStatus; repoPath?: string; name?: string }>(req);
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
      if (body.name !== undefined) {
        const trimmedName = String(body.name).trim();
        if (!trimmedName) throw new HttpError(400, '项目名称不能为空');
        proj.name = trimmedName;
      }
      return proj;
    });
    sendJson(res, 200, { project: result });
  });

  // 5. 获取/更新任务分类列表（不影响已录入任务的分类快照）
  mount('GET', '/api/categories', async (_req, res) => {
    const data = await store.read();
    sendJson(res, 200, {
      categories: [...data.categories].sort((a, b) => a.order - b.order),
    });
  });

  mount('PUT', '/api/categories', async (req, res) => {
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
    const body = await readJsonBody<{ projectId?: string; title?: string; category?: string }>(req);
    const projectId = String(body.projectId ?? '').trim();
    const title = String(body.title ?? '').trim();
    const category = body.category ? String(body.category).trim() : undefined;
    if (!projectId || !title) {
      throw new HttpError(400, 'projectId 和 title 不能为空');
    }

    const { result } = await store.mutate((data) => {
      const proj = data.projects.find((p) => p.id === projectId && !p.archivedAt);
      if (!proj) throw new HttpError(404, '所属项目不存在');
      const task: Task = {
        id: createId('task'),
        projectId,
        title,
        category: category || undefined,
        done: false,
        createdAt: new Date().toISOString(),
      };
      data.tasks.unshift(task);
      return task;
    });
    sendJson(res, 201, { task: result });
  });

  // 7. 标记任务完成 / 取消完成 / 软删除 / 恢复
  mount('POST', '/api/tasks/:id/complete', async (req, res, params) => {
    const id = extractParamId(req, params, 2);
    const { result } = await store.mutate((data) => {
      const task = data.tasks.find((t) => t.id === id && !t.deletedAt);
      if (!task) throw new HttpError(404, '任务不存在');
      task.done = true;
      task.completedAt = task.completedAt || new Date().toISOString();
      return task;
    });
    sendJson(res, 200, { task: result });
  });

  mount('POST', '/api/tasks/:id/reopen', async (req, res, params) => {
    const id = extractParamId(req, params, 2);
    const { result } = await store.mutate((data) => {
      const task = data.tasks.find((t) => t.id === id && !t.deletedAt);
      if (!task) throw new HttpError(404, '任务不存在');
      task.done = false;
      task.completedAt = undefined;
      return task;
    });
    sendJson(res, 200, { task: result });
  });

  mount('DELETE', '/api/tasks/:id', async (req, res, params) => {
    const id = extractParamId(req, params, 1);
    const { result } = await store.mutate((data) => {
      const task = data.tasks.find((t) => t.id === id && !t.deletedAt);
      if (!task) throw new HttpError(404, '任务不存在');
      task.deletedAt = new Date().toISOString();
      return task;
    });
    sendJson(res, 200, { task: result });
  });

  mount('POST', '/api/tasks/:id/restore', async (req, res, params) => {
    const id = extractParamId(req, params, 2);
    const { result } = await store.mutate((data) => {
      const task = data.tasks.find((t) => t.id === id);
      if (!task) throw new HttpError(404, '任务不存在');
      task.deletedAt = undefined;
      return task;
    });
    sendJson(res, 200, { task: result });
  });

  // 8. 报告实时逐级聚合 & 报告归档管理
  mount('GET', '/api/report', async (req, res) => {
    const urlObj = new URL(req.url || '/', 'http://localhost');
    const periodParam = (urlObj.searchParams.get('period') || 'day') as ReportPeriod;
    if (!VALID_PERIODS.includes(periodParam)) {
      throw new HttpError(400, 'Invalid report period');
    }
    const data = await store.read();
    const generated = generateReport(data, periodParam, new Date());
    sendJson(res, 200, { report: generated });
  });

  mount('GET', '/api/reports', async (req, res) => {
    const urlObj = new URL(req.url || '/', 'http://localhost');
    const periodParam = urlObj.searchParams.get('period');
    const data = await store.read();
    const reports = data.reports.filter(
      (r) => !r.archivedAt && (!periodParam || r.period === periodParam),
    );
    sendJson(res, 200, { reports });
  });

  mount('POST', '/api/reports', async (req, res) => {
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

  mount('DELETE', '/api/reports/:id', async (req, res, params) => {
    const id = extractParamId(req, params, 1);
    await store.mutate((data) => {
      const rec = data.reports.find((r) => r.id === id && !r.archivedAt);
      if (!rec) throw new HttpError(404, '报告归档不存在');
      rec.archivedAt = new Date().toISOString();
    });
    sendJson(res, 200, { ok: true });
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

  return () => {
    for (const dispose of cleanups) {
      dispose();
    }
  };
}

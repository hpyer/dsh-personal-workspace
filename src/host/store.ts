import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type {
  Task,
  TaskCategory,
  WorkspaceData,
  WorkspaceSettings,
  WorkspaceStore,
} from './types.js';

const MAX_DAILY_BACKUPS = 30;

export const DEFAULT_CATEGORIES: TaskCategory[] = [
  { id: 'cat-dev', name: '迭代开发', color: '#6366f1', order: 0 },
  { id: 'cat-ops', name: '日常运维', color: '#f59e0b', order: 1 },
  { id: 'cat-doc', name: '文档编写', color: '#06b6d4', order: 2 },
  { id: 'cat-plan', name: '需求调研', color: '#10b981', order: 3 },
];

export function createEmptyWorkspaceData(): WorkspaceData {
  return {
    schemaVersion: 1,
    categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    projects: [],
    tasks: [],
    reports: [],
    settings: {},
  };
}

function expandHome(inputPath: string): string {
  if (inputPath === '~') return os.homedir();
  if (inputPath.startsWith('~/')) {
    return path.join(os.homedir(), inputPath.slice(2));
  }
  return inputPath;
}

function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** 旧数据没有 progress 字段：按完成状态补 0/100，并把越界值夹到 0-100。 */
function normalizeTaskProgress(task: Task): Task {
  const raw = (task as Task & { progress?: unknown }).progress;
  const numeric = typeof raw === 'number' ? raw : Number(raw);
  let progress = Number.isFinite(numeric) ? Math.round(numeric) : NaN;
  if (!Number.isFinite(progress)) progress = task.done ? 100 : 0;
  progress = Math.min(100, Math.max(0, progress));
  if (task.done) progress = 100;
  return progress === task.progress ? task : { ...task, progress };
}

function validateWorkspaceData(raw: unknown): WorkspaceData {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid workspace data: expected object');
  }
  const obj = raw as Record<string, unknown>;
  if (obj.schemaVersion !== 1) {
    throw new Error(`Unsupported schemaVersion: ${String(obj.schemaVersion)}`);
  }
  if (!Array.isArray(obj.projects) || !Array.isArray(obj.tasks)) {
    throw new Error('Invalid workspace data: projects and tasks must be arrays');
  }
  const categories = Array.isArray(obj.categories)
    ? (obj.categories as TaskCategory[])
    : DEFAULT_CATEGORIES.map((c) => ({ ...c }));
  const reports = Array.isArray(obj.reports) ? obj.reports : [];
  const settings: WorkspaceSettings =
    obj.settings && typeof obj.settings === 'object' && !Array.isArray(obj.settings)
      ? (obj.settings as WorkspaceSettings)
      : {};

  for (const p of obj.projects) {
    if (!p || typeof p !== 'object' || typeof (p as { id?: unknown }).id !== 'string' || typeof (p as { name?: unknown }).name !== 'string') {
      throw new Error('Invalid project record');
    }
  }
  for (const t of obj.tasks) {
    if (!t || typeof t !== 'object' || typeof (t as { id?: unknown }).id !== 'string' || typeof (t as { title?: unknown }).title !== 'string') {
      throw new Error('Invalid task record');
    }
  }

  const tasks = (obj.tasks as Task[]).map(normalizeTaskProgress);

  return {
    schemaVersion: 1,
    categories,
    projects: obj.projects as WorkspaceData['projects'],
    tasks,
    reports: reports as WorkspaceData['reports'],
    settings,
  };
}

/**
 * 安全 JSON 持久化实现：
 * 1. 原子落盘（同目录临时文件 -> fsync -> rename）
 * 2. 内存 Promise 串行写队列
 * 3. 写前校验 + .bak 与按天快照备份（保留 30 天）
 * 4. 目录 0o700 / 文件 0o600 权限
 */
export class JsonWorkspaceStore implements WorkspaceStore {
  private readonly filePath: string;
  private readonly dirPath: string;
  private readonly bakPath: string;
  private readonly backupsDir: string;
  private writeQueue: Promise<unknown> = Promise.resolve();

  constructor(dataFile?: string) {
    const resolved = dataFile
      ? path.resolve(expandHome(dataFile))
      : path.join(os.homedir(), '.dsh-personal-workspace', 'workspace.json');
    this.filePath = resolved;
    this.dirPath = path.dirname(resolved);
    this.bakPath = `${resolved}.bak`;
    this.backupsDir = path.join(this.dirPath, 'backups');
  }

  private async ensureDirs(): Promise<void> {
    await fs.mkdir(this.dirPath, { recursive: true, mode: 0o700 });
    await fs.mkdir(this.backupsDir, { recursive: true, mode: 0o700 });
    await fs.chmod(this.dirPath, 0o700).catch(() => {});
    await fs.chmod(this.backupsDir, 0o700).catch(() => {});
  }

  private async readInternal(): Promise<WorkspaceData> {
    try {
      const content = await fs.readFile(this.filePath, 'utf8');
      return validateWorkspaceData(JSON.parse(content));
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === 'ENOENT') {
        return createEmptyWorkspaceData();
      }
      // 主文件损坏时尝试从 .bak 恢复
      try {
        const bakContent = await fs.readFile(this.bakPath, 'utf8');
        return validateWorkspaceData(JSON.parse(bakContent));
      } catch {
        throw err;
      }
    }
  }

  private async writeAtomic(filePath: string, content: string): Promise<void> {
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    const handle = await fs.open(tmpPath, 'w', 0o600);
    try {
      await handle.writeFile(content, 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
    await fs.chmod(tmpPath, 0o600).catch(() => {});
    await fs.rename(tmpPath, filePath);
    await fs.chmod(filePath, 0o600).catch(() => {});
  }

  private async createBackups(previousRaw: string | null): Promise<void> {
    if (!previousRaw) return;
    await this.writeAtomic(this.bakPath, previousRaw);

    const todayKey = formatLocalDate(new Date());
    const dailyPath = path.join(this.backupsDir, `workspace-${todayKey}.json`);
    try {
      await fs.access(dailyPath);
    } catch {
      await this.writeAtomic(dailyPath, previousRaw);
      await this.pruneOldDailyBackups();
    }
  }

  private async pruneOldDailyBackups(): Promise<void> {
    try {
      const entries = await fs.readdir(this.backupsDir);
      const snapshots = entries
        .filter((name) => /^workspace-\d{4}-\d{2}-\d{2}\.json$/.test(name))
        .sort();
      if (snapshots.length <= MAX_DAILY_BACKUPS) return;
      const toRemove = snapshots.slice(0, snapshots.length - MAX_DAILY_BACKUPS);
      await Promise.all(
        toRemove.map((name) => fs.unlink(path.join(this.backupsDir, name)).catch(() => {})),
      );
    } catch {
      // 忽略清理异常，不影响主写入
    }
  }

  async read(): Promise<WorkspaceData> {
    return this.writeQueue.then(() => this.readInternal());
  }

  async mutate<T>(
    updater: (data: WorkspaceData) => T | Promise<T>,
  ): Promise<{ data: WorkspaceData; result: T }> {
    const task = this.writeQueue.then(async () => {
      await this.ensureDirs();
      let previousRaw: string | null = null;
      try {
        previousRaw = await fs.readFile(this.filePath, 'utf8');
      } catch {
        previousRaw = null;
      }

      const current = await this.readInternal();
      const draft: WorkspaceData = structuredClone(current);
      const result = await updater(draft);
      const validated = validateWorkspaceData(draft);
      const serialized = JSON.stringify(validated, null, 2) + '\n';

      await this.createBackups(previousRaw);
      await this.writeAtomic(this.filePath, serialized);
      return { data: validated, result };
    });

    this.writeQueue = task.then(
      () => undefined,
      () => undefined,
    );

    return task;
  }
}

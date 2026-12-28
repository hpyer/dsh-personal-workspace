import type {
  AiOptimizeStyle,
  DefaultAiModelInfo,
  DirectoryInspectResult,
  GeneratedReport,
  GitCommitsResponse,
  Project,
  ProjectStatus,
  ReportPeriod,
  ReportRecord,
  Task,
  TaskCategory,
  WorkspaceSettings,
  WorkspaceState,
} from './types';

const API_BASE = '/hpyer-personal-workspace/api';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    const method = (init?.method ?? 'GET').toUpperCase();
    throw new Error(data.error || `Request failed (${res.status}: ${method} ${path})`);
  }
  return data;
}

export const api = {
  getState: () => request<WorkspaceState>('/state'),

  getAiModels: () =>
    request<{
      defaultAiModel: DefaultAiModelInfo | null;
      availableAiModels: DefaultAiModelInfo[];
    }>('/ai-models'),

  createProject: (payload: { name: string; repoPath?: string }) =>
    request<{ project: Project }>('/projects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateProject: (
    id: string,
    payload: {
      status?: ProjectStatus;
      repoPath?: string;
      name?: string;
      syncTaskProjectName?: boolean;
    },
  ) =>
    request<{ project: Project; updatedTaskCount?: number }>('/project-update', {
      method: 'POST',
      body: JSON.stringify({ id, ...payload }),
    }),

  deleteProject: (id: string, deleteTasks = false) =>
    request<{ ok: boolean; project: Project; deletedTaskCount: number }>(
      '/project-delete',
      {
        method: 'POST',
        body: JSON.stringify({ id, deleteTasks }),
      },
    ),

  reorderProjects: (orderedIds: string[]) =>
    request<{ ok: boolean }>('/project-reorder', {
      method: 'POST',
      body: JSON.stringify({ orderedIds }),
    }),

  saveCategories: (categories: TaskCategory[]) =>
    request<{ categories: TaskCategory[] }>('/categories-save', {
      method: 'POST',
      body: JSON.stringify({ categories }),
    }),

  saveSettings: (settings: WorkspaceSettings) =>
    request<{ settings: WorkspaceSettings }>('/settings-save', {
      method: 'POST',
      body: JSON.stringify({ settings }),
    }),

  addTask: (payload: { projectId: string; title: string; category?: string; note?: string }) =>
    request<{ task: Task }>('/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateTask: (
    id: string,
    payload: {
      title?: string;
      note?: string;
      category?: string;
      createdAt?: string;
      progress?: number;
    },
  ) =>
    request<{ task: Task }>('/task-update', {
      method: 'POST',
      body: JSON.stringify({ id, ...payload }),
    }),

  completeTask: (id: string) =>
    request<{ task: Task }>('/task-complete', {
      method: 'POST',
      body: JSON.stringify({ id }),
    }),

  reopenTask: (id: string) =>
    request<{ task: Task }>('/task-reopen', {
      method: 'POST',
      body: JSON.stringify({ id }),
    }),

  deleteTask: (id: string) =>
    request<{ task: Task }>('/task-delete', {
      method: 'POST',
      body: JSON.stringify({ id }),
    }),

  restoreTask: (id: string) =>
    request<{ task: Task }>('/task-restore', {
      method: 'POST',
      body: JSON.stringify({ id }),
    }),

  generateReport: (period: ReportPeriod) =>
    request<{ report: GeneratedReport }>(
      `/report-generate?period=${encodeURIComponent(period)}`,
    ),

  saveReportArchive: (payload: {
    id?: string;
    period: ReportPeriod;
    periodKey: string;
    title: string;
    rangeStart: string;
    rangeEnd: string;
    markdown: string;
    sourceReportIds: string[];
    sourceTaskIds: string[];
  }) =>
    request<{ report: ReportRecord }>('/report-save', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteReportArchive: (id: string) =>
    request<{ ok: boolean }>('/report-delete', {
      method: 'POST',
      body: JSON.stringify({ id }),
    }),

  optimizeReport: (payload: {
    period: ReportPeriod;
    title: string;
    markdown: string;
    style?: AiOptimizeStyle;
    sourceTaskIds?: string[];
  }) =>
    request<{ markdown: string; provider: string; model: string; style?: AiOptimizeStyle }>(
      '/report-optimize',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  pickDirectory: () =>
    request<{ supported: boolean; cancelled?: boolean; path: string | null }>(
      '/pick-directory',
      { method: 'POST' },
    ),

  inspectDirectory: (dirPath: string) =>
    request<DirectoryInspectResult>('/inspect-directory', {
      method: 'POST',
      body: JSON.stringify({ path: dirPath }),
    }),

  getGitCommits: (payload: {
    repoPath: string;
    since?: string;
    until?: string;
    onlyMine?: boolean;
    limit?: number;
  }) =>
    request<GitCommitsResponse>('/git-commits', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  importGitCommits: (
    projectId: string,
    commits: Array<{
      hash: string;
      title: string;
      committedAt: string;
      category?: string;
      note?: string;
    }>,
  ) =>
    request<{ tasks: Task[]; importedCount: number; skippedCount: number }>(
      '/project-import-commits',
      {
        method: 'POST',
        body: JSON.stringify({ projectId, commits }),
      },
    ),
};

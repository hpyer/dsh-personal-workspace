import type {
  DirectoryInspectResult,
  GeneratedReport,
  GitCommitsResponse,
  Project,
  ProjectStatus,
  ReportPeriod,
  ReportRecord,
  Task,
  TaskCategory,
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
    request<{ project: Project; updatedTaskCount?: number }>(
      `/projects/${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    ),

  deleteProject: (id: string, deleteTasks = false) =>
    request<{ ok: boolean; project: Project; deletedTaskCount: number }>(
      `/projects/${encodeURIComponent(id)}/delete`,
      {
        method: 'POST',
        body: JSON.stringify({ deleteTasks }),
      },
    ),

  reorderProjects: (orderedIds: string[]) =>
    request<{ ok: boolean }>('/projects/reorder', {
      method: 'PATCH',
      body: JSON.stringify({ orderedIds }),
    }),

  saveCategories: (categories: TaskCategory[]) =>
    request<{ categories: TaskCategory[] }>('/categories', {
      method: 'PUT',
      body: JSON.stringify({ categories }),
    }),

  addTask: (payload: { projectId: string; title: string; category?: string; note?: string }) =>
    request<{ task: Task }>('/tasks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateTask: (
    id: string,
    payload: { title?: string; note?: string; category?: string },
  ) =>
    request<{ task: Task }>(`/tasks/${encodeURIComponent(id)}/update`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  completeTask: (id: string) =>
    request<{ task: Task }>(`/tasks/${encodeURIComponent(id)}/complete`, {
      method: 'POST',
    }),

  reopenTask: (id: string) =>
    request<{ task: Task }>(`/tasks/${encodeURIComponent(id)}/reopen`, {
      method: 'POST',
    }),

  deleteTask: (id: string) =>
    request<{ task: Task }>(`/tasks/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  restoreTask: (id: string) =>
    request<{ task: Task }>(`/tasks/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
    }),

  generateReport: (period: ReportPeriod) =>
    request<{ report: GeneratedReport }>(
      `/report?period=${encodeURIComponent(period)}`,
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
    request<{ report: ReportRecord }>('/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteReportArchive: (id: string) =>
    request<{ ok: boolean }>(`/reports/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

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
    request<GitCommitsResponse>('/git/commits', {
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
      `/projects/${encodeURIComponent(projectId)}/import-commits`,
      {
        method: 'POST',
        body: JSON.stringify({ commits }),
      },
    ),
};

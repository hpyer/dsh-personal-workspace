import { generateReport } from './report.js';
import type {
  Project,
  ProjectStatus,
  ReportPeriod,
  ReportRecord,
  Task,
  WorkspaceStore,
} from './types.js';

export interface DshToolDefinition<TArgs = Record<string, unknown>, TOut = unknown> {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  output: {
    schema: Record<string, unknown>;
    render: (args: TArgs, value: TOut) => string;
  };
  execute: (args: TArgs, exec?: unknown) => Promise<TOut>;
}

const VALID_PROJECT_STATUSES: readonly ProjectStatus[] = ['active', 'paused', 'done'];
const VALID_PERIODS: readonly ReportPeriod[] = [
  'day',
  'week',
  'month',
  'quarter',
  'half_year',
  'year',
];

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createWorkspaceTools(store: WorkspaceStore): Array<DshToolDefinition<any, any>> {
  const listProjects: DshToolDefinition<{ status?: ProjectStatus }> = {
    name: 'hpyer_pw_list_projects',
    description: '查看个人工作台中的项目列表及各项目待办/已完成任务数统计。',
    parameters: {
      type: 'object',
      properties: {
        status: {
          type: 'string',
          enum: ['active', 'paused', 'done'],
          description: '可选，按项目状态筛选',
        },
      },
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          projects: { type: 'array' },
          total: { type: 'number' },
        },
      },
      render: (_args, value) => {
        const res = value as { projects: Array<Project & { todoCount: number; doneCount: number }> };
        if (!res.projects.length) return '当前工作台暂无项目。';
        return res.projects
          .map(
            (p) =>
              `- [${p.status}] ${p.name} (id: ${p.id}, 待办: ${p.todoCount}, 完成: ${p.doneCount}${p.repoPath ? `, repo: ${p.repoPath}` : ''})`,
          )
          .join('\n');
      },
    },
    execute: async (args) => {
      const data = await store.read();
      const statusFilter = args?.status;
      if (statusFilter && !VALID_PROJECT_STATUSES.includes(statusFilter)) {
        throw new Error(`Invalid status: ${String(statusFilter)}`);
      }
      const visibleTasks = data.tasks.filter((t) => !t.deletedAt);
      const projects = data.projects
        .filter((p) => !p.archivedAt && (!statusFilter || p.status === statusFilter))
        .sort((a, b) => a.order - b.order)
        .map((p) => {
          const pTasks = visibleTasks.filter((t) => t.projectId === p.id);
          return {
            ...p,
            todoCount: pTasks.filter((t) => !t.done).length,
            doneCount: pTasks.filter((t) => t.done).length,
          };
        });
      return { projects, total: projects.length };
    },
  };

  const createProject: DshToolDefinition<{ name: string; repoPath?: string }> = {
    name: 'hpyer_pw_create_project',
    description: '在个人工作台中创建新项目。',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: '项目名称（必填）' },
        repoPath: { type: 'string', description: '可选，绑定的本地 Git 仓库路径' },
      },
      required: ['name'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          project: { type: 'object' },
        },
      },
      render: (_args, value) => {
        const { project } = value as { project: Project };
        return `已创建项目「${project.name}」(id: ${project.id})`;
      },
    },
    execute: async (args) => {
      const name = String(args?.name ?? '').trim();
      if (!name) throw new Error('项目名称不能为空');
      const repoPath = args?.repoPath ? String(args.repoPath).trim() : undefined;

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
      return { project: result };
    },
  };

  const addTask: DshToolDefinition<{
    projectId: string;
    title: string;
    category?: string;
  }> = {
    name: 'hpyer_pw_add_task',
    description: '在指定项目下添加一条待办任务（可指定任务分类名称）。',
    parameters: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: '所属项目 ID' },
        title: { type: 'string', description: '任务标题' },
        category: { type: 'string', description: '可选，任务分类名称（如：迭代开发、文档编写）' },
      },
      required: ['projectId', 'title'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          task: { type: 'object' },
          projectName: { type: 'string' },
        },
      },
      render: (_args, value) => {
        const res = value as { task: Task; projectName: string };
        const cat = res.task.category ? ` [${res.task.category}]` : '';
        return `已向「${res.projectName}」添加任务：${res.task.title}${cat} (id: ${res.task.id})`;
      },
    },
    execute: async (args) => {
      const projectId = String(args?.projectId ?? '').trim();
      const title = String(args?.title ?? '').trim();
      const category = args?.category ? String(args.category).trim() : undefined;
      if (!projectId || !title) {
        throw new Error('projectId 和 title 均为必填项');
      }

      const { result } = await store.mutate((data) => {
        const proj = data.projects.find((p) => p.id === projectId && !p.archivedAt);
        if (!proj) {
          throw new Error(`未找到项目: ${projectId}`);
        }
        const task: Task = {
          id: createId('task'),
          projectId,
          projectName: proj.name,
          title,
          category: category || undefined,
          done: false,
          createdAt: new Date().toISOString(),
        };
        data.tasks.unshift(task);
        return { task, projectName: proj.name };
      });
      return result;
    },
  };

  const completeTask: DshToolDefinition<{ taskId: string }> = {
    name: 'hpyer_pw_complete_task',
    description: '标记指定任务为已完成，并自动记录完成时间戳。',
    parameters: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: '任务 ID' },
      },
      required: ['taskId'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          task: { type: 'object' },
        },
      },
      render: (_args, value) => {
        const { task } = value as { task: Task };
        return `已完成任务：${task.title} (${task.completedAt})`;
      },
    },
    execute: async (args) => {
      const taskId = String(args?.taskId ?? '').trim();
      if (!taskId) throw new Error('taskId 不能为空');

      const { result } = await store.mutate((data) => {
        const task = data.tasks.find((t) => t.id === taskId && !t.deletedAt);
        if (!task) {
          throw new Error(`未找到任务: ${taskId}`);
        }
        task.done = true;
        task.completedAt = task.completedAt || new Date().toISOString();
        return task;
      });
      return { task: result };
    },
  };

  const generateReportTool: DshToolDefinition<{
    period?: ReportPeriod;
    saveArchive?: boolean;
  }> = {
    name: 'hpyer_pw_generate_report',
    description:
      '生成指定周期（周期起始 00:00 至当前时刻）的 Markdown 工作报告；支持基于已归档下级报告逐级聚合，并可选保存归档。',
    parameters: {
      type: 'object',
      properties: {
        period: {
          type: 'string',
          enum: ['day', 'week', 'month', 'quarter', 'half_year', 'year'],
          description: '报告周期，默认为 day（今日日报）',
        },
        saveArchive: {
          type: 'boolean',
          description: '是否同时保存归档至报告库（供后续上级周期聚合引用）',
        },
      },
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          period: { type: 'string' },
          periodKey: { type: 'string' },
          title: { type: 'string' },
          markdown: { type: 'string' },
          sourceReportCount: { type: 'number' },
          supplementTaskCount: { type: 'number' },
          archivedReportId: { type: 'string' },
        },
      },
      render: (_args, value) => {
        const res = value as { markdown: string };
        return res.markdown;
      },
    },
    execute: async (args) => {
      const period: ReportPeriod = args?.period ?? 'day';
      if (!VALID_PERIODS.includes(period)) {
        throw new Error(`不支持的报告周期: ${String(period)}`);
      }

      if (args?.saveArchive) {
        const { result } = await store.mutate((data) => {
          const now = new Date();
          const generated = generateReport(data, period, now);
          const nowIso = now.toISOString();
          const existingIdx = data.reports.findIndex(
            (r) => !r.archivedAt && r.period === period && r.periodKey === generated.periodKey,
          );
          let record: ReportRecord;
          if (existingIdx >= 0) {
            record = {
              ...data.reports[existingIdx],
              title: generated.title,
              rangeEnd: generated.rangeEnd,
              markdown: generated.markdown,
              sourceReportIds: generated.sourceReports.map((r) => r.id),
              sourceTaskIds: generated.allCoveredTaskIds,
              updatedAt: nowIso,
            };
            data.reports[existingIdx] = record;
          } else {
            record = {
              id: createId('rep'),
              period,
              periodKey: generated.periodKey,
              title: generated.title,
              rangeStart: generated.rangeStart,
              rangeEnd: generated.rangeEnd,
              markdown: generated.markdown,
              sourceReportIds: generated.sourceReports.map((r) => r.id),
              sourceTaskIds: generated.allCoveredTaskIds,
              createdAt: nowIso,
              updatedAt: nowIso,
            };
            data.reports.unshift(record);
          }
          return { generated, archivedReportId: record.id };
        });

        return {
          period: result.generated.period,
          periodKey: result.generated.periodKey,
          title: result.generated.title,
          rangeStart: result.generated.rangeStart,
          rangeEnd: result.generated.rangeEnd,
          markdown: result.generated.markdown,
          sourceReportCount: result.generated.sourceReports.length,
          supplementTaskCount: result.generated.supplementTasks.length,
          archivedReportId: result.archivedReportId,
        };
      }

      const data = await store.read();
      const generated = generateReport(data, period, new Date());
      return {
        period: generated.period,
        periodKey: generated.periodKey,
        title: generated.title,
        rangeStart: generated.rangeStart,
        rangeEnd: generated.rangeEnd,
        markdown: generated.markdown,
        sourceReportCount: generated.sourceReports.length,
        supplementTaskCount: generated.supplementTasks.length,
      };
    },
  };

  return [listProjects, createProject, addTask, completeTask, generateReportTool];
}

import { generateReport } from './report.js';
import type {
  Project,
  ProjectStatus,
  ReportPeriod,
  ReportRecord,
  Task,
  WorkspaceStore,
} from './types.js';

export type JsonSchemaScalar = string | number | boolean | null;

export type JsonSchemaType =
  | 'object'
  | 'array'
  | 'string'
  | 'number'
  | 'integer'
  | 'boolean'
  | 'null';

export interface JsonSchemaNode {
  type?: JsonSchemaType;
  oneOf?: JsonSchemaNode[];
  properties?: Record<string, JsonSchemaNode>;
  required?: string[];
  additionalProperties?: boolean;
  items?: JsonSchemaNode;
  enum?: JsonSchemaScalar[];
  const?: JsonSchemaScalar;
  description?: string;
  title?: string;
}

export interface TextContentBlock {
  type: 'text';
  text: string;
}

export interface ToolRunContext {
  readonly signal?: AbortSignal;
  readonly callId?: string;
}

export interface DshToolDefinition<TArgs = Record<string, unknown>, TOut = unknown> {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  output: {
    readonly schema: JsonSchemaNode;
    render: (args: TArgs, value: TOut) => TextContentBlock[];
  };
  execute: (args: TArgs, exec?: ToolRunContext) => Promise<TOut>;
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

function serializeProject(p: Project): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: p.id,
    name: p.name,
    status: p.status,
    order: p.order,
    createdAt: p.createdAt,
  };
  if (p.repoPath) out.repoPath = p.repoPath;
  return out;
}

function serializeTask(t: Task): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: t.id,
    projectId: t.projectId,
    title: t.title,
    done: t.done,
    createdAt: t.createdAt,
  };
  if (t.projectName) out.projectName = t.projectName;
  if (t.category) out.category = t.category;
  if (t.note) out.note = t.note;
  if (t.completedAt) out.completedAt = t.completedAt;
  if (t.sourceCommitHash) out.sourceCommitHash = t.sourceCommitHash;
  return out;
}

const PROJECT_SCHEMA: JsonSchemaNode = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    name: { type: 'string' },
    status: { type: 'string', enum: ['active', 'paused', 'done'] },
    order: { type: 'number' },
    repoPath: { type: 'string' },
    createdAt: { type: 'string' },
  },
  required: ['id', 'name', 'status', 'order', 'createdAt'],
  additionalProperties: false,
};

const TASK_SCHEMA: JsonSchemaNode = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    projectId: { type: 'string' },
    projectName: { type: 'string' },
    title: { type: 'string' },
    category: { type: 'string' },
    note: { type: 'string' },
    done: { type: 'boolean' },
    createdAt: { type: 'string' },
    completedAt: { type: 'string' },
    sourceCommitHash: { type: 'string' },
  },
  required: ['id', 'projectId', 'title', 'done', 'createdAt'],
  additionalProperties: false,
};

export function createWorkspaceTools(store: WorkspaceStore): Array<DshToolDefinition<any, any>> {
  const listProjects: DshToolDefinition<{ status?: ProjectStatus; includeTasks?: boolean }> = {
    name: 'hpyer_pw_list_projects',
    description:
      '查看个人工作台中的项目列表及各项目待办/已完成任务数统计；传入 includeTasks: true 时一并返回各项目下的待办任务明细（含 taskId，便于标记完成）。',
    parameters: {
      type: 'object',
      properties: {
        status: {
          type: 'string',
          enum: ['active', 'paused', 'done'],
          description: '可选，按项目状态筛选',
        },
        includeTasks: {
          type: 'boolean',
          description: '可选，设为 true 时返回每个项目下未完成的待办任务列表（含 id、title、category）',
        },
      },
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          projects: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                ...PROJECT_SCHEMA.properties,
                todoCount: { type: 'integer' },
                doneCount: { type: 'integer' },
                todoTasks: {
                  type: 'array',
                  items: TASK_SCHEMA,
                },
              },
              required: ['id', 'name', 'status', 'order', 'createdAt', 'todoCount', 'doneCount'],
              additionalProperties: false,
            },
          },
          total: { type: 'integer' },
        },
        required: ['projects', 'total'],
        additionalProperties: false,
      },
      render: (_args, value) => {
        const res = value as {
          projects: Array<
            Project & {
              todoCount: number;
              doneCount: number;
              todoTasks?: Array<Record<string, unknown>>;
            }
          >;
        };
        if (!res.projects.length) {
          return [{ type: 'text', text: '当前工作台暂无项目。' }];
        }
        const lines: string[] = [];
        for (const p of res.projects) {
          lines.push(
            `- [${p.status}] ${p.name} (id: ${p.id}, 待办: ${p.todoCount}, 完成: ${p.doneCount}${p.repoPath ? `, repo: ${p.repoPath}` : ''})`,
          );
          if (p.todoTasks?.length) {
            for (const t of p.todoTasks) {
              const cat = t.category ? `[${String(t.category)}] ` : '';
              lines.push(`  - [ ] ${cat}${String(t.title)} (taskId: ${String(t.id)})`);
            }
          }
        }
        return [{ type: 'text', text: lines.join('\n') }];
      },
    },
    execute: async (args, exec) => {
      exec?.signal?.throwIfAborted?.();
      const data = await store.read();
      const statusFilter = args?.status;
      if (statusFilter && !VALID_PROJECT_STATUSES.includes(statusFilter)) {
        throw new Error(`Invalid status: ${String(statusFilter)}`);
      }
      const includeTasks = Boolean(args?.includeTasks);
      const visibleTasks = data.tasks.filter((t) => !t.deletedAt);
      const projects = data.projects
        .filter((p) => !p.archivedAt && (!statusFilter || p.status === statusFilter))
        .sort((a, b) => a.order - b.order)
        .map((p) => {
          const pTasks = visibleTasks.filter((t) => t.projectId === p.id);
          const pending = pTasks.filter((t) => !t.done);
          const item: Record<string, unknown> = {
            ...serializeProject(p),
            todoCount: pending.length,
            doneCount: pTasks.filter((t) => t.done).length,
          };
          if (includeTasks) {
            item.todoTasks = pending.map(serializeTask);
          }
          return item;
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
          project: PROJECT_SCHEMA,
        },
        required: ['project'],
        additionalProperties: false,
      },
      render: (_args, value) => {
        const { project } = value as { project: Project };
        return [{ type: 'text', text: `已创建项目「${project.name}」(id: ${project.id})` }];
      },
    },
    execute: async (args, exec) => {
      exec?.signal?.throwIfAborted?.();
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
        return serializeProject(project);
      });
      return { project: result };
    },
  };

  const addTask: DshToolDefinition<{
    projectId: string;
    title: string;
    category?: string;
    note?: string;
  }> = {
    name: 'hpyer_pw_add_task',
    description: '在指定项目下添加一条待办任务（可指定任务分类名称与备注）。',
    parameters: {
      type: 'object',
      properties: {
        projectId: { type: 'string', description: '所属项目 ID（可通过 hpyer_pw_list_projects 获取）' },
        title: { type: 'string', description: '任务标题' },
        category: { type: 'string', description: '可选，任务分类名称（如：迭代开发、文档编写、需求调研、日常运维）' },
        note: { type: 'string', description: '可选，任务备注说明' },
      },
      required: ['projectId', 'title'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          task: TASK_SCHEMA,
          projectName: { type: 'string' },
        },
        required: ['task', 'projectName'],
        additionalProperties: false,
      },
      render: (_args, value) => {
        const res = value as { task: Task; projectName: string };
        const cat = res.task.category ? ` [${res.task.category}]` : '';
        return [
          {
            type: 'text',
            text: `已向「${res.projectName}」添加任务：${res.task.title}${cat} (id: ${res.task.id})`,
          },
        ];
      },
    },
    execute: async (args, exec) => {
      exec?.signal?.throwIfAborted?.();
      const projectId = String(args?.projectId ?? '').trim();
      const title = String(args?.title ?? '').trim();
      const category = args?.category ? String(args.category).trim() : undefined;
      const note = args?.note ? String(args.note).trim() : undefined;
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
          note: note || undefined,
          done: false,
          createdAt: new Date().toISOString(),
        };
        data.tasks.unshift(task);
        return { task: serializeTask(task), projectName: proj.name };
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
          task: TASK_SCHEMA,
        },
        required: ['task'],
        additionalProperties: false,
      },
      render: (_args, value) => {
        const { task } = value as { task: Task };
        return [{ type: 'text', text: `已完成任务：${task.title} (${task.completedAt})` }];
      },
    },
    execute: async (args, exec) => {
      exec?.signal?.throwIfAborted?.();
      const taskId = String(args?.taskId ?? '').trim();
      if (!taskId) throw new Error('taskId 不能为空');

      const { result } = await store.mutate((data) => {
        const task = data.tasks.find((t) => t.id === taskId && !t.deletedAt);
        if (!task) {
          throw new Error(`未找到任务: ${taskId}`);
        }
        task.done = true;
        task.completedAt = task.completedAt || new Date().toISOString();
        return serializeTask(task);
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
          rangeStart: { type: 'string' },
          rangeEnd: { type: 'string' },
          markdown: { type: 'string' },
          sourceReportCount: { type: 'integer' },
          supplementTaskCount: { type: 'integer' },
          archivedReportId: { type: 'string' },
        },
        required: [
          'period',
          'periodKey',
          'title',
          'rangeStart',
          'rangeEnd',
          'markdown',
          'sourceReportCount',
          'supplementTaskCount',
        ],
        additionalProperties: false,
      },
      render: (_args, value) => {
        const res = value as { markdown: string };
        return [{ type: 'text', text: res.markdown }];
      },
    },
    execute: async (args, exec) => {
      exec?.signal?.throwIfAborted?.();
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

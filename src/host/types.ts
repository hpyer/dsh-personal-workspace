export type ProjectStatus = 'active' | 'paused' | 'done';

export type ReportPeriod =
  | 'day'
  | 'week'
  | 'month'
  | 'quarter'
  | 'half_year'
  | 'year';

/** 周报统计起始日：1=周一 … 7=周日（ISO 语义），默认 1（周一） */
export type WeekStartDay = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface TaskCategory {
  id: string;
  name: string;
  color: string;
  order: number;
}

export interface Project {
  id: string;
  name: string;
  status: ProjectStatus;
  order: number;
  repoPath?: string;
  createdAt: string;
  archivedAt?: string;
}

export interface Task {
  id: string;
  projectId: string;
  projectName?: string;
  title: string;
  note?: string;
  category?: string;
  done: boolean;
  /** 完成进度（0-100 的整数）；新建为 0，完成为 100 */
  progress: number;
  createdAt: string;
  completedAt?: string;
  deletedAt?: string;
  sourceCommitHash?: string;
}

export interface ReportRecord {
  id: string;
  period: ReportPeriod;
  periodKey: string;
  title: string;
  rangeStart: string;
  rangeEnd: string;
  markdown: string;
  sourceReportIds: string[];
  sourceTaskIds: string[];
  createdAt: string;
  updatedAt: string;
  archivedAt?: string;
}

export type AiModelMode = 'system' | 'custom';
export type AiOptimizeStyle = 'balanced' | 'concise' | 'detailed' | 'executive';
export type ThemeColor = 'indigo' | 'ocean' | 'emerald' | 'amber' | 'rose' | 'violet';

export interface WorkspaceSettings {
  sidebarTitle?: string;
  userName?: string;
  themeColor?: ThemeColor;
  defaultShowDoneProjects?: boolean;
  defaultShowTodayDone?: boolean;
  defaultShowEarlierDone?: boolean;
  defaultShowTaskNotes?: boolean;
  defaultTaskCategory?: string;
  showTaskDuration?: boolean;
  aiModelMode?: AiModelMode;
  aiCustomProvider?: string;
  aiCustomModel?: string;
  aiOptimizeStyle?: AiOptimizeStyle;
  aiPeriodStyles?: Partial<Record<ReportPeriod, AiOptimizeStyle>>;
  aiCustomPrompt?: string;
  defaultReportPeriod?: ReportPeriod;
  /** 周报统计从星期几开始（1=周一 … 7=周日），默认 1 */
  weekStartDay?: WeekStartDay;
  gitDefaultOnlyMine?: boolean;
  gitDefaultCleanPrefix?: boolean;
}

export interface WorkspaceData {
  schemaVersion: 1;
  categories: TaskCategory[];
  projects: Project[];
  tasks: Task[];
  reports: ReportRecord[];
  settings?: WorkspaceSettings;
}

export interface WorkspaceStore {
  read(): Promise<WorkspaceData>;
  mutate<T>(
    updater: (data: WorkspaceData) => T | Promise<T>,
  ): Promise<{ data: WorkspaceData; result: T }>;
}

export interface PluginConfig {
  dataFile?: string;
}

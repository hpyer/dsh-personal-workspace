export type ProjectStatus = 'active' | 'paused' | 'done';

export type ReportPeriod =
  | 'day'
  | 'week'
  | 'month'
  | 'quarter'
  | 'half_year'
  | 'year';

export type ThemeMode = 'system' | 'light' | 'dark';
export type ThemeColor = 'indigo' | 'ocean' | 'emerald' | 'amber' | 'rose' | 'violet';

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
}

export interface Task {
  id: string;
  projectId: string;
  projectName?: string;
  title: string;
  note?: string;
  category?: string;
  done: boolean;
  progress: number;
  createdAt: string;
  completedAt?: string;
  sourceCommitHash?: string;
}

export interface DirectoryInspectResult {
  exists: boolean;
  isDirectory: boolean;
  name: string;
  title: string;
  readmeTitle?: string;
  path: string;
  isGitRepo: boolean;
}

export interface GitCommitItem {
  hash: string;
  shortHash: string;
  committedAt: string;
  author: string;
  rawSubject: string;
  cleanTitle: string;
  inferredCategory?: string;
  note?: string;
}

export interface GitCommitsResponse {
  isGitRepo: boolean;
  repoPath: string;
  currentAuthor?: string;
  commits: GitCommitItem[];
  error?: string;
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
}

export interface GeneratedReport {
  period: ReportPeriod;
  periodKey: string;
  title: string;
  rangeStart: string;
  rangeEnd: string;
  markdown: string;
  sourceReports: ReportRecord[];
  supplementTasks: Task[];
  allCoveredTaskIds: string[];
}

export type AiModelMode = 'system' | 'custom';
export type AiOptimizeStyle = 'balanced' | 'concise' | 'detailed' | 'executive';
/** 周报统计起始日：1=周一 … 7=周日 */
export type WeekStartDay = 1 | 2 | 3 | 4 | 5 | 6 | 7;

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
  weekStartDay?: WeekStartDay;
  gitDefaultOnlyMine?: boolean;
  gitDefaultCleanPrefix?: boolean;
}

export interface DefaultAiModelInfo {
  provider: string;
  model: string;
  label?: string;
}

export interface WorkspaceState {
  categories: TaskCategory[];
  projects: Project[];
  tasks: Task[];
  reports: ReportRecord[];
  settings?: WorkspaceSettings;
  defaultAiModel?: DefaultAiModelInfo | null;
  availableAiModels?: DefaultAiModelInfo[];
}

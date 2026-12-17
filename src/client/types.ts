export type ProjectStatus = 'active' | 'paused' | 'done';

export type ReportPeriod =
  | 'day'
  | 'week'
  | 'month'
  | 'quarter'
  | 'half_year'
  | 'year';

export type ThemeMode = 'system' | 'light' | 'dark';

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

export interface WorkspaceState {
  categories: TaskCategory[];
  projects: Project[];
  tasks: Task[];
  reports: ReportRecord[];
}

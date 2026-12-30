import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { useHostColorScheme } from '../hostTheme';
import { ensureStylesInjected } from '../styles';
import type {
  GeneratedReport,
  GitCommitItem,
  Project,
  ProjectStatus,
  ReportPeriod,
  ReportRecord,
  Task,
  ThemeColor,
  ThemeMode,
  WorkspaceSettings,
  WorkspaceState,
} from '../types';
import {
  copyTextToClipboard,
  formatDateTimeLocal,
  formatDuration,
  formatFullDateTime,
  formatHHMM,
  formatShortDateTime,
  formatYMD,
  getGreeting,
  getPathBasename,
  getStartOfWeek,
  getTaskDurationMs,
  isSameDay,
  isTodayIso,
  PERIOD_LABELS,
  STATUS_COLOR_MAP,
} from '../utils';
import { GitCommitImportModal } from './GitCommitImportModal';
import { HpwSelect } from './HpwSelect';
import {
  DeleteProjectModal,
  NewProjectModal,
  RenameProjectConfirmModal,
} from './Modals';
import { ReportDrawer } from './ReportDrawer';
import { SettingsModal, type SettingsTab } from './SettingsModal';

const THEME_STORAGE_KEY = 'hpw-theme-mode';
const THEME_COLOR_STORAGE_KEY = 'hpw-theme-color';
const SIDEBAR_TITLE_STORAGE_KEY = 'hpw-sidebar-title';
const LAST_CATEGORY_STORAGE_KEY = 'hpw-last-category';

// 模块级 SWR 内存快照：切出再切回工作台面板时 0ms 瞬时渲染，后台静默刷新最新状态
let cachedWorkspaceState: WorkspaceState | null = null;

const VALID_THEME_COLORS: readonly ThemeColor[] = [
  'indigo',
  'ocean',
  'emerald',
  'amber',
  'rose',
  'violet',
];

function readStoredThemeColor(): ThemeColor {
  try {
    const val = localStorage.getItem(THEME_COLOR_STORAGE_KEY);
    if (val && VALID_THEME_COLORS.includes(val as ThemeColor)) return val as ThemeColor;
  } catch {
    // ignore
  }
  return 'indigo';
}

function syncThemeColorStorage(color?: ThemeColor): void {
  if (!color || !VALID_THEME_COLORS.includes(color)) return;
  try {
    localStorage.setItem(THEME_COLOR_STORAGE_KEY, color);
  } catch {
    // ignore
  }
}

function syncSidebarTitleStorage(title?: string): void {
  try {
    const trimmed = (title ?? '').trim();
    if (trimmed) {
      localStorage.setItem(SIDEBAR_TITLE_STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(SIDEBAR_TITLE_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

function readStoredLastCategory(): string {
  try {
    return localStorage.getItem(LAST_CATEGORY_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

function readStoredThemeMode(): ThemeMode {
  try {
    const val = localStorage.getItem(THEME_STORAGE_KEY);
    if (val === 'system' || val === 'light' || val === 'dark') return val;
  } catch {
    // ignore
  }
  return 'system';
}

export const Dashboard: React.FC = () => {
  ensureStylesInjected();

  const [data, setData] = useState<WorkspaceState>(
    () =>
      cachedWorkspaceState ?? {
        categories: [],
        projects: [],
        tasks: [],
        reports: [],
      },
  );
  const [loading, setLoading] = useState<boolean>(() => !cachedWorkspaceState);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // 主题模式与配色（默认跟随系统 / 极光靛蓝）
  const [themeMode, setThemeMode] = useState<ThemeMode>(readStoredThemeMode);
  const [themeColor, setThemeColor] = useState<ThemeColor>(readStoredThemeColor);
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true,
  );
  // 宿主 DSH 已解析的深浅色（跟随模式优先于系统偏好；宿主无主题服务时为 undefined）
  const hostScheme = useHostColorScheme();

  // 选择与筛选状态（有缓存快照时直接套用持久化默认展开设置，避免切换面板闪烁）
  const [selectedProjectId, setSelectedProjectId] = useState<string>('ALL');
  const [showDoneProjects, setShowDoneProjects] = useState<boolean>(
    () => cachedWorkspaceState?.settings?.defaultShowDoneProjects ?? false,
  );
  const [showTodayDone, setShowTodayDone] = useState<boolean>(
    () => cachedWorkspaceState?.settings?.defaultShowTodayDone ?? true,
  );
  const [showEarlierDone, setShowEarlierDone] = useState<boolean>(
    () => cachedWorkspaceState?.settings?.defaultShowEarlierDone ?? false,
  );
  const [showTaskNotes, setShowTaskNotes] = useState<boolean>(
    () => cachedWorkspaceState?.settings?.defaultShowTaskNotes ?? true,
  );
  const [archiveFilter, setArchiveFilter] = useState<'all' | 'day' | 'week' | 'higher'>('all');

  // 快速录入状态
  const [quickTitle, setQuickTitle] = useState('');
  const [quickProjectId, setQuickProjectId] = useState<string>('');
  const [quickCategory, setQuickCategory] = useState<string>('');
  const quickInputRef = useRef<HTMLInputElement | null>(null);

  // 弹窗与抽屉状态
  const [showNewProjModal, setShowNewProjModal] = useState(false);
  const [newProjPreset, setNewProjPreset] = useState<{
    name?: string;
    repoPath?: string;
    dropNotice?: string;
  } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTab>('appearance');
  const settingsAppliedRef = useRef(false);
  const [renamingProjId, setRenamingProjId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingRename, setPendingRename] = useState<{
    project: Project;
    newName: string;
    taskCount: number;
  } | null>(null);
  const [deletingProject, setDeletingProject] = useState<Project | null>(null);
  const [gitImportTarget, setGitImportTarget] = useState<{
    project: Project;
    initialCommits?: GitCommitItem[];
    initialAuthor?: string;
  } | null>(null);
  const [editingNoteTaskId, setEditingNoteTaskId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const noteTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [editingTimeTaskId, setEditingTimeTaskId] = useState<string | null>(null);
  const [timeDraft, setTimeDraft] = useState('');
  const [savingTime, setSavingTime] = useState(false);
  const timeInputRef = useRef<HTMLInputElement | null>(null);
  const [editingProgressTaskId, setEditingProgressTaskId] = useState<string | null>(null);
  const [progressDraft, setProgressDraft] = useState('');
  const [savingProgress, setSavingProgress] = useState(false);
  const progressInputRef = useRef<HTMLInputElement | null>(null);
  const [editingCategoryTaskId, setEditingCategoryTaskId] = useState<string | null>(null);
  const [savingCategoryTaskId, setSavingCategoryTaskId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerPeriod, setDrawerPeriod] = useState<ReportPeriod>('day');
  const [viewingRecord, setViewingRecord] = useState<ReportRecord | null>(null);
  const [generatedReport, setGeneratedReport] = useState<GeneratedReport | null>(null);

  // 外部目录拖放状态
  const externalDragDepthRef = useRef(0);
  const [isExternalDragging, setIsExternalDragging] = useState(false);

  // 动效与交互状态
  const [animNewProjId, setAnimNewProjId] = useState<string | null>(null);
  const [animNewTaskId, setAnimNewTaskId] = useState<string | null>(null);
  const [animDoneTaskId, setAnimDoneTaskId] = useState<string | null>(null);
  const [animCompletingId, setAnimCompletingId] = useState<string | null>(null);
  const [animExitingId, setAnimExitingId] = useState<string | null>(null);
  const [animNewArchiveId, setAnimNewArchiveId] = useState<string | null>(null);
  const [kpiBump, setKpiBump] = useState(false);

  // 拖拽排序（虚线占位框）
  const stripRef = useRef<HTMLDivElement | null>(null);
  const [draggingProjId, setDraggingProjId] = useState<string | null>(null);
  const [dragInsertIndex, setDragInsertIndex] = useState<number | null>(null);

  // Toast
  const [toast, setToast] = useState<{
    message: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // 全局极速 Tooltip
  const shellRef = useRef<HTMLDivElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback(
    (message: string, actionLabel?: string, onAction?: () => void) => {
      setToast({ message, actionLabel, onAction });
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => setToast(null), 3400);
    },
    [],
  );

  const triggerKpiBump = useCallback(() => {
    setKpiBump(true);
    window.setTimeout(() => setKpiBump(false), 400);
  }, []);

  const loadState = useCallback(async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const next = await api.getState();
      setData((prev) => {
        const merged: WorkspaceState = {
          ...next,
          availableAiModels:
            next.availableAiModels && next.availableAiModels.length > 0
              ? next.availableAiModels
              : prev.availableAiModels,
        };
        cachedWorkspaceState = merged;
        return merged;
      });
      syncSidebarTitleStorage(next.settings?.sidebarTitle);
      if (!settingsAppliedRef.current) {
        settingsAppliedRef.current = true;
        const s = next.settings ?? {};
        if (s.themeColor && VALID_THEME_COLORS.includes(s.themeColor)) {
          setThemeColor(s.themeColor);
          syncThemeColorStorage(s.themeColor);
        }
        if (typeof s.defaultShowDoneProjects === 'boolean') {
          setShowDoneProjects(s.defaultShowDoneProjects);
        }
        if (typeof s.defaultShowTodayDone === 'boolean') {
          setShowTodayDone(s.defaultShowTodayDone);
        }
        if (typeof s.defaultShowEarlierDone === 'boolean') {
          setShowEarlierDone(s.defaultShowEarlierDone);
        }
        if (typeof s.defaultShowTaskNotes === 'boolean') {
          setShowTaskNotes(s.defaultShowTaskNotes);
        }
        if (s.defaultReportPeriod) {
          setDrawerPeriod(s.defaultReportPeriod);
        }
        if (s.defaultTaskCategory === '__last__') {
          setQuickCategory(readStoredLastCategory());
        } else if (typeof s.defaultTaskCategory === 'string') {
          setQuickCategory(s.defaultTaskCategory);
        }
      }
      setErrorBanner(null);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : '加载工作台数据失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState(Boolean(cachedWorkspaceState));
    const onFocus = () => void loadState(true);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [loadState]);

  // 打开系统设置弹窗时按需拉取可用 AI 模型列表，不阻塞工作台首屏渲染
  useEffect(() => {
    if (!settingsOpen) return;
    let cancelled = false;
    void api
      .getAiModels()
      .then((res) => {
        if (cancelled) return;
        setData((prev) => {
          const merged: WorkspaceState = {
            ...prev,
            defaultAiModel: res.defaultAiModel,
            availableAiModels: res.availableAiModels,
          };
          cachedWorkspaceState = merged;
          return merged;
        });
      })
      .catch(() => {
        // ignore
      });
    return () => {
      cancelled = true;
    };
  }, [settingsOpen]);

  useEffect(() => {
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  // 全局极速 Tooltip 监听
  useEffect(() => {
    const root = shellRef.current;
    const tipEl = tooltipRef.current;
    if (!root || !tipEl) return;

    let currentTarget: HTMLElement | null = null;
    let timer: number | null = null;

    const hide = () => {
      if (timer) window.clearTimeout(timer);
      currentTarget = null;
      tipEl.classList.remove('is-visible');
    };

    const show = (target: HTMLElement) => {
      const text = target.getAttribute('data-tip');
      if (!text) return;
      currentTarget = target;
      tipEl.textContent = text;

      // 重置到 (0, 0) 并暂时关闭变换与过渡，避免上次停靠在视口边缘时挤压折行导致高度/位置错位
      tipEl.style.transition = 'none';
      tipEl.style.transform = 'none';
      tipEl.style.top = '0px';
      tipEl.style.left = '0px';

      const rect = target.getBoundingClientRect();
      const originRect = tipEl.getBoundingClientRect();
      const cbLeft = originRect.left;
      const cbTop = originRect.top;
      const tipWidth = originRect.width;
      const tipHeight = originRect.height;

      let top = rect.top - tipHeight - 8;
      if (top < 8) top = rect.bottom + 8;
      if (top + tipHeight > window.innerHeight - 8) {
        top = Math.max(8, window.innerHeight - tipHeight - 8);
      }

      let left = rect.left + rect.width / 2 - tipWidth / 2;
      if (left < 8) left = 8;
      if (left + tipWidth > window.innerWidth - 8) {
        left = Math.max(8, window.innerWidth - tipWidth - 8);
      }

      tipEl.style.top = `${top - cbTop}px`;
      tipEl.style.left = `${left - cbLeft}px`;
      tipEl.style.transform = '';
      void tipEl.offsetHeight;
      tipEl.style.transition = '';
      tipEl.classList.add('is-visible');
    };

    const onOver = (e: MouseEvent) => {
      const el = (e.target as HTMLElement | null)?.closest('[data-tip]') as HTMLElement | null;
      if (!el) {
        if (currentTarget) hide();
        return;
      }
      if (el === currentTarget) return;
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => show(el), 60);
    };

    const onOut = (e: MouseEvent) => {
      if (!currentTarget) return;
      const related = e.relatedTarget as Node | null;
      if (!related || !currentTarget.contains(related)) hide();
    };

    root.addEventListener('mouseover', onOver);
    root.addEventListener('mouseout', onOut);
    root.addEventListener('mousedown', hide);
    root.addEventListener('scroll', hide, true);
    return () => {
      root.removeEventListener('mouseover', onOver);
      root.removeEventListener('mouseout', onOut);
      root.removeEventListener('mousedown', hide);
      root.removeEventListener('scroll', hide, true);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  const resolvedTheme =
    themeMode === 'system'
      ? (hostScheme ?? (systemDark ? 'dark' : 'light'))
      : themeMode;

  const sortedProjects = useMemo(
    () => [...data.projects].sort((a, b) => a.order - b.order),
    [data.projects],
  );

  // 确保 quickProjectId 始终有效
  useEffect(() => {
    if (sortedProjects.length === 0) return;
    if (!sortedProjects.some((p) => p.id === quickProjectId)) {
      setQuickProjectId(sortedProjects[0].id);
    }
    if (selectedProjectId !== 'ALL' && !sortedProjects.some((p) => p.id === selectedProjectId)) {
      setSelectedProjectId('ALL');
    }
  }, [sortedProjects, quickProjectId, selectedProjectId]);

  useEffect(() => {
    setRenamingProjId(null);
    setRenameDraft('');
  }, [selectedProjectId]);

  const openNewProjectModal = useCallback(
    (preset?: { name?: string; repoPath?: string; dropNotice?: string }) => {
      setNewProjPreset(preset ?? null);
      setShowNewProjModal(true);
    },
    [],
  );

  const startInlineRename = useCallback((proj: Project) => {
    setRenamingProjId(proj.id);
    setRenameDraft(proj.name);
    window.setTimeout(() => {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }, 0);
  }, []);

  const executeRenameProject = useCallback(
    async (project: Project, newName: string, syncTaskProjectName: boolean) => {
      const { project: updated } = await api.updateProject(project.id, {
        name: newName,
        syncTaskProjectName,
      });
      setData((prev) => ({
        ...prev,
        projects: prev.projects.map((p) => (p.id === updated.id ? updated : p)),
        tasks: prev.tasks.map((t) => {
          if (t.projectId !== project.id) return t;
          if (syncTaskProjectName) {
            return { ...t, projectName: updated.name };
          }
          return { ...t, projectName: t.projectName || project.name };
        }),
      }));
      showToast(
        syncTaskProjectName
          ? `已修改项目名称为「${updated.name}」`
          : `已修改项目名称为「${updated.name}」（历史任务保留原名称）`,
      );
    },
    [showToast],
  );

  const handleSubmitInlineRename = useCallback(
    async (project: Project) => {
      const trimmed = renameDraft.trim();
      if (!trimmed) {
        showToast('项目名称不能为空');
        return;
      }
      setRenamingProjId(null);
      if (trimmed === project.name) return;

      const taskCount = data.tasks.filter((t) => t.projectId === project.id).length;
      if (taskCount > 0) {
        setPendingRename({ project, newName: trimmed, taskCount });
        return;
      }

      try {
        await executeRenameProject(project, trimmed, true);
      } catch (err) {
        showToast(err instanceof Error ? err.message : '修改项目名称失败');
      }
    },
    [renameDraft, data.tasks, executeRenameProject, showToast],
  );

  const handleConfirmDeleteProject = useCallback(
    async (project: Project, deleteTasks: boolean) => {
      try {
        const res = await api.deleteProject(project.id, deleteTasks);
        setData((prev) => ({
          ...prev,
          projects: prev.projects.filter((p) => p.id !== project.id),
          tasks: deleteTasks
            ? prev.tasks.filter((t) => t.projectId !== project.id)
            : prev.tasks.map((t) =>
                t.projectId === project.id
                  ? { ...t, projectName: t.projectName || project.name }
                  : t,
              ),
        }));
        setSelectedProjectId('ALL');
        triggerKpiBump();
        showToast(
          deleteTasks && res.deletedTaskCount > 0
            ? `已删除项目「${project.name}」及 ${res.deletedTaskCount} 条历史任务`
            : `已删除项目「${project.name}」`,
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : '删除项目失败');
      }
    },
    [showToast, triggerKpiBump],
  );

  const isExternalFileDrag = useCallback(
    (e: React.DragEvent) => {
      if (draggingProjId) return false;
      const types = Array.from(e.dataTransfer?.types ?? []);
      return types.includes('Files') || types.includes('text/uri-list');
    },
    [draggingProjId],
  );

  const handleExternalDrop = useCallback(
    async (dt: DataTransfer) => {
      // 1. 优先尝试提取本地文件系统绝对路径（Electron / 桌面 Webview / file:// URI）
      let fsPath: string | null = null;
      const files = Array.from(dt.files ?? []);
      if (files.length > 0) {
        const first = files[0] as File & { path?: string };
        if (typeof first.path === 'string' && first.path.trim()) {
          fsPath = first.path.trim();
        } else {
          const webUtils = (
            window as Window & {
              electron?: { webUtils?: { getPathForFile?: (f: File) => string } };
            }
          ).electron?.webUtils;
          if (typeof webUtils?.getPathForFile === 'function') {
            try {
              const p = webUtils.getPathForFile(first);
              if (p && p.trim()) fsPath = p.trim();
            } catch {
              // ignore
            }
          }
        }
      }

      if (!fsPath) {
        const uriList = dt.getData('text/uri-list') || '';
        const firstUri = uriList
          .split(/\r?\n/)
          .map((l) => l.trim())
          .find((l) => l && !l.startsWith('#'));
        if (firstUri?.startsWith('file://')) {
          try {
            let decoded = decodeURIComponent(new URL(firstUri).pathname);
            if (/^\/[A-Za-z]:\//.test(decoded)) decoded = decoded.slice(1);
            fsPath = decoded.replace(/\/+$/, '');
          } catch {
            // ignore
          }
        }
      }

      if (!fsPath) {
        const plain = (dt.getData('text/plain') || '').trim();
        if (plain && (/^(\/|~\/|[A-Za-z]:\\)/.test(plain) || plain.startsWith('file://'))) {
          if (plain.startsWith('file://')) {
            try {
              let decoded = decodeURIComponent(new URL(plain).pathname);
              if (/^\/[A-Za-z]:\//.test(decoded)) decoded = decoded.slice(1);
              fsPath = decoded.replace(/\/+$/, '');
            } catch {
              // ignore
            }
          } else {
            fsPath = plain.replace(/\/+$/, '');
          }
        }
      }

      const buildDropNotice = (info: {
        name: string;
        readmeTitle?: string;
        isGitRepo: boolean;
      }) => {
        const titlePart = info.readmeTitle
          ? `已从 README 提取标题「${info.readmeTitle}」`
          : `已识别目录「${info.name}」`;
        const gitPart = info.isGitRepo
          ? '并自动填入本地 Git 仓库路径'
          : '（该目录未检测到 Git 仓库）';
        return `${titlePart}${gitPart}`;
      };

      if (fsPath) {
        try {
          const info = await api.inspectDirectory(fsPath);
          if (!info.exists || !info.isDirectory) {
            showToast('请拖放本地项目目录（而非单个文件）');
            return;
          }
          openNewProjectModal({
            name: info.title || info.name,
            repoPath: info.isGitRepo ? info.path : '',
            dropNotice: buildDropNotice(info),
          });
          return;
        } catch (err) {
          showToast(err instanceof Error ? err.message : '读取拖放目录失败');
          return;
        }
      }

      // 2. 纯浏览器降级：通过 webkitGetAsEntry 读取目录名与顶层子项指纹，交给 Host 端定位本地路径 + Git + README
      const items = Array.from(dt.items ?? []);
      type WebkitEntry = {
        isDirectory: boolean;
        isFile?: boolean;
        name: string;
        file?: (cb: (f: File) => void, errCb?: () => void) => void;
        createReader?: () => {
          readEntries: (
            cb: (entries: WebkitEntry[]) => void,
            errCb?: () => void,
          ) => void;
        };
      };

      const readAllChildEntries = async (dirEntry: WebkitEntry): Promise<WebkitEntry[]> => {
        if (typeof dirEntry.createReader !== 'function') return [];
        const reader = dirEntry.createReader();
        const collected: WebkitEntry[] = [];
        for (let round = 0; round < 20; round++) {
          const batch = await new Promise<WebkitEntry[]>((resolve) => {
            try {
              reader.readEntries(
                (entries) => resolve(entries),
                () => resolve([]),
              );
            } catch {
              resolve([]);
            }
          });
          if (batch.length === 0) break;
          collected.push(...batch);
          if (collected.length >= 200) break;
        }
        return collected;
      };

      const extractBrowserReadmeTitle = async (
        childEntries: WebkitEntry[],
      ): Promise<string | undefined> => {
        const readmeEntry = childEntries.find(
          (e) => !e.isDirectory && /^readme(\.(md|markdown|mdx|txt))?$/i.test(e.name),
        );
        if (!readmeEntry?.file) return undefined;
        const text = await new Promise<string>((resolve) => {
          try {
            readmeEntry.file!(
              (f) => {
                if (f.size > 512 * 1024) {
                  resolve('');
                  return;
                }
                void f.text().then(resolve, () => resolve(''));
              },
              () => resolve(''),
            );
          } catch {
            resolve('');
          }
        });
        const match = text.replace(/\r\n/g, '\n').match(/^#\s+(.+?)\s*#*$/m);
        if (!match) return undefined;
        const cleaned = match[1]
          .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
          .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
          .replace(/<[^>]+>/g, '')
          .replace(/[*_`~]/g, '')
          .trim();
        return cleaned && cleaned.length <= 80 ? cleaned : undefined;
      };

      for (const item of items) {
        const entry = (item.webkitGetAsEntry?.() ?? null) as WebkitEntry | null;
        if (entry?.isDirectory) {
          const childEntries = await readAllChildEntries(entry);
          const browserReadmeTitle = await extractBrowserReadmeTitle(childEntries);
          const envHint =
            '当前容器未提供本机绝对路径，如需绑定 Git 仓库请点击下方「选择目录」';
          openNewProjectModal({
            name: browserReadmeTitle || entry.name,
            repoPath: '',
            dropNotice: browserReadmeTitle
              ? `已从 README 提取标题「${browserReadmeTitle}」（${envHint}）`
              : `已识别拖放目录「${entry.name}」（${envHint}）`,
          });
          return;
        }
      }

      showToast('请拖放本地项目目录');
    },
    [openNewProjectModal, showToast],
  );

  const getCategoryColor = useCallback(
    (catName?: string) => {
      if (!catName) return '#64748b';
      const found = data.categories.find((c) => c.name === catName);
      return found ? found.color : '#94a3b8';
    },
    [data.categories],
  );

  const pickSystemDirectory = useCallback(async (): Promise<string | null> => {
    try {
      const res = await api.pickDirectory();
      if (res.supported && res.path) return res.path;
      if (res.supported && res.cancelled) return null;
      showToast('当前系统不支持原生弹窗，请在输入框中填写路径');
      return null;
    } catch (err) {
      showToast(err instanceof Error ? err.message : '选择目录失败');
      return null;
    }
  }, [showToast]);

  const handleNewProjectFromLocalDir = useCallback(async () => {
    const picked = await pickSystemDirectory();
    if (!picked) return;
    try {
      const info = await api.inspectDirectory(picked);
      if (!info.exists || !info.isDirectory) {
        showToast('所选路径不是有效目录');
        return;
      }
      const titlePart = info.readmeTitle
        ? `已从 README 提取标题「${info.readmeTitle}」`
        : `已识别目录「${info.name}」`;
      const gitPart = info.isGitRepo
        ? '并自动填入本地 Git 仓库路径'
        : '（该目录未检测到 Git 仓库）';
      openNewProjectModal({
        name: info.title || info.name,
        repoPath: info.isGitRepo ? info.path : '',
        dropNotice: `${titlePart}${gitPart}`,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : '读取目录信息失败');
    }
  }, [pickSystemDirectory, openNewProjectModal, showToast]);

  const probeAndPromptGitImport = useCallback(async (project: Project) => {
    if (!project.repoPath) return;
    const start = new Date();
    start.setDate(start.getDate() - 6);
    const since = `${formatYMD(start)} 00:00:00`;
    try {
      const res = await api.getGitCommits({
        repoPath: project.repoPath,
        since,
        onlyMine: true,
        limit: 120,
      });
      if (!res.isGitRepo) return;
      setGitImportTarget({
        project,
        initialCommits: res.commits,
        initialAuthor: res.currentAuthor,
      });
    } catch {
      // 优雅降级：不阻塞项目创建或绑定主流程
    }
  }, []);

  const openNoteEditor = useCallback((task: Task) => {
    setEditingTimeTaskId(null);
    setEditingCategoryTaskId(null);
    setEditingNoteTaskId((prev) => {
      if (prev === task.id) return null;
      setNoteDraft(task.note ?? '');
      window.setTimeout(() => {
        noteTextareaRef.current?.focus();
      }, 0);
      return task.id;
    });
  }, []);

  const openTimeEditor = useCallback((task: Task) => {
    if (task.done) return;
    setEditingNoteTaskId(null);
    setEditingProgressTaskId(null);
    setEditingCategoryTaskId(null);
    setEditingTimeTaskId((prev) => {
      if (prev === task.id) return null;
      setTimeDraft(formatDateTimeLocal(task.createdAt));
      window.setTimeout(() => {
        timeInputRef.current?.focus();
      }, 0);
      return task.id;
    });
  }, []);

  const handleSaveTaskStartTime = useCallback(
    async (task: Task) => {
      if (savingTime) return;
      const trimmed = timeDraft.trim();
      if (!trimmed) {
        showToast('请选择有效的开始时间');
        return;
      }
      const parsed = new Date(trimmed);
      if (Number.isNaN(parsed.getTime())) {
        showToast('开始时间格式无效');
        return;
      }
      setSavingTime(true);
      try {
        const { task: updated } = await api.updateTask(task.id, {
          createdAt: parsed.toISOString(),
        });
        setData((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === updated.id ? updated : t)),
        }));
        setEditingTimeTaskId(null);
        showToast(`已修改开始时间为 ${formatFullDateTime(updated.createdAt)}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : '修改开始时间失败');
      } finally {
        setSavingTime(false);
      }
    },
    [savingTime, showToast, timeDraft],
  );

  const openProgressEditor = useCallback((task: Task) => {
    if (task.done) return;
    setEditingNoteTaskId(null);
    setEditingTimeTaskId(null);
    setEditingCategoryTaskId(null);
    setEditingProgressTaskId((prev) => {
      if (prev === task.id) return null;
      setProgressDraft(String(task.progress ?? 0));
      window.setTimeout(() => {
        progressInputRef.current?.focus();
        progressInputRef.current?.select();
      }, 0);
      return task.id;
    });
  }, []);

  const handleSaveTaskProgress = useCallback(
    async (task: Task) => {
      if (savingProgress) return;
      const raw = progressDraft.trim();
      const value = Number(raw);
      if (!raw || !Number.isFinite(value) || value < 0 || value > 100) {
        showToast('进度需为 0-100 的数字');
        return;
      }
      setSavingProgress(true);
      try {
        const { task: updated } = await api.updateTask(task.id, {
          progress: Math.round(value),
        });
        setData((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === updated.id ? updated : t)),
        }));
        setEditingProgressTaskId(null);
        showToast(`已更新进度为 ${updated.progress}%`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : '修改进度失败');
      } finally {
        setSavingProgress(false);
      }
    },
    [progressDraft, savingProgress, showToast],
  );

  const handleSaveTaskNote = useCallback(
    async (task: Task) => {
      if (savingNote) return;
      setSavingNote(true);
      try {
        const { task: updated } = await api.updateTask(task.id, { note: noteDraft });
        setData((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === updated.id ? updated : t)),
        }));
        setEditingNoteTaskId(null);
        showToast(updated.note ? '已保存任务备注' : '已清空任务备注');
      } catch (err) {
        showToast(err instanceof Error ? err.message : '保存备注失败');
      } finally {
        setSavingNote(false);
      }
    },
    [noteDraft, savingNote, showToast],
  );

  // 已录入任务就地重新选择分类（传空字符串即清除分类）
  const handleChangeTaskCategory = useCallback(
    async (task: Task, nextCategory: string) => {
      const next = nextCategory.trim();
      if ((task.category ?? '') === next) {
        setEditingCategoryTaskId(null);
        return;
      }
      setSavingCategoryTaskId((prev) => (prev === task.id ? prev : task.id));
      try {
        const { task: updated } = await api.updateTask(task.id, { category: next });
        setData((prev) => ({
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === updated.id ? updated : t)),
        }));
        setEditingCategoryTaskId(null);
        showToast(updated.category ? `已修改分类为「${updated.category}」` : '已清除任务分类');
      } catch (err) {
        showToast(err instanceof Error ? err.message : '修改任务分类失败');
      } finally {
        setSavingCategoryTaskId((prev) => (prev === task.id ? null : prev));
      }
    },
    [showToast],
  );

  // 行内展开分类选择条（不使用浮层，避免任务行层叠上下文导致下拉被遮挡）
  const openCategoryEditor = useCallback((task: Task) => {
    setEditingNoteTaskId(null);
    setEditingTimeTaskId(null);
    setEditingProgressTaskId(null);
    setEditingCategoryTaskId((prev) => (prev === task.id ? null : task.id));
  }, []);

  const openGenerateDrawer = useCallback(
    async (period: ReportPeriod) => {
      setDrawerPeriod(period);
      setViewingRecord(null);
      setDrawerOpen(true);
      try {
        const res = await api.generateReport(period);
        setGeneratedReport(res.report);
      } catch (err) {
        showToast(err instanceof Error ? err.message : '生成报告失败');
      }
    },
    [showToast],
  );

  const openArchiveDrawer = useCallback((rec: ReportRecord) => {
    setDrawerPeriod(rec.period);
    setViewingRecord(rec);
    setGeneratedReport(null);
    setDrawerOpen(true);
  }, []);

  const handleToggleTask = async (task: Task) => {
    if (editingTimeTaskId === task.id) {
      setEditingTimeTaskId(null);
    }
    if (editingCategoryTaskId === task.id) {
      setEditingCategoryTaskId(null);
    }
    if (editingProgressTaskId === task.id) {
      setEditingProgressTaskId(null);
    }
    if (!task.done) {
      setAnimCompletingId(task.id);
      window.setTimeout(async () => {
        try {
          const { task: updated } = await api.completeTask(task.id);
          setData((prev) => ({
            ...prev,
            tasks: prev.tasks.map((t) => (t.id === updated.id ? updated : t)),
          }));
          setAnimDoneTaskId(updated.id);
          window.setTimeout(() => setAnimDoneTaskId(null), 500);
          triggerKpiBump();
          if (drawerOpen && !viewingRecord) {
            const res = await api.generateReport(drawerPeriod);
            setGeneratedReport(res.report);
          }
        } catch (err) {
          showToast(err instanceof Error ? err.message : '操作失败');
        } finally {
          setAnimCompletingId(null);
        }
      }, 220);
      return;
    }

    try {
      const { task: updated } = await api.reopenTask(task.id);
      setData((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === updated.id ? updated : t)),
      }));
      setAnimNewTaskId(updated.id);
      window.setTimeout(() => setAnimNewTaskId(null), 460);
      triggerKpiBump();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '操作失败');
    }
  };

  const handleDeleteTask = (task: Task) => {
    setAnimExitingId(task.id);
    window.setTimeout(async () => {
      try {
        await api.deleteTask(task.id);
        setData((prev) => ({
          ...prev,
          tasks: prev.tasks.filter((t) => t.id !== task.id),
        }));
        triggerKpiBump();
        showToast('已删除任务', '撤销', () => {
          void (async () => {
            const { task: restored } = await api.restoreTask(task.id);
            setData((prev) => ({
              ...prev,
              tasks: [restored, ...prev.tasks],
            }));
            setAnimNewTaskId(restored.id);
            window.setTimeout(() => setAnimNewTaskId(null), 460);
            triggerKpiBump();
          })();
        });
      } catch (err) {
        showToast(err instanceof Error ? err.message : '删除失败');
      } finally {
        setAnimExitingId(null);
      }
    }, 210);
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title) return;
    const targetProjId =
      selectedProjectId === 'ALL' ? quickProjectId : selectedProjectId;
    if (!targetProjId) {
      showToast('请先创建一个项目');
      openNewProjectModal();
      return;
    }
    try {
      const { task } = await api.addTask({
        projectId: targetProjId,
        title,
        category: quickCategory || undefined,
      });
      setQuickTitle('');
      if (data.settings?.defaultTaskCategory === '__last__') {
        try {
          localStorage.setItem(LAST_CATEGORY_STORAGE_KEY, quickCategory);
        } catch {
          // ignore
        }
      }
      setData((prev) => ({ ...prev, tasks: [task, ...prev.tasks] }));
      setAnimNewTaskId(task.id);
      window.setTimeout(() => setAnimNewTaskId(null), 460);
      triggerKpiBump();
      quickInputRef.current?.focus();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '添加任务失败');
    }
  };

  // KPI 与列表派生数据
  const now = new Date();
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

  const totalTodo = data.tasks.filter((t) => !t.done).length;
  const todayDoneCount = data.tasks.filter(
    (t) => t.done && isTodayIso(t.completedAt),
  ).length;
  const todayScope = totalTodo + todayDoneCount;
  const todayPct = todayScope ? Math.round((todayDoneCount / todayScope) * 100) : 0;

  const last7 = useMemo(() => {
    const arr: Array<{ label: string; dateStr: string; count: number; isToday: boolean }> = [];
    const dn = ['日', '一', '二', '三', '四', '五', '六'];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const count = data.tasks.filter(
        (t) => t.done && t.completedAt && isSameDay(new Date(t.completedAt), d),
      ).length;
      arr.push({
        label: i === 0 ? '今' : dn[d.getDay()],
        dateStr: formatYMD(d),
        count,
        isToday: i === 0,
      });
    }
    return arr;
  }, [data.tasks]);
  const max7 = Math.max(1, ...last7.map((x) => x.count));
  const sum7 = last7.reduce((acc, x) => acc + x.count, 0);

  const weekDoneTasks = useMemo(() => {
    const startMs = getStartOfWeek(new Date(), data.settings?.weekStartDay).getTime();
    return data.tasks.filter(
      (t) => t.done && t.completedAt && new Date(t.completedAt).getTime() >= startMs,
    );
  }, [data.tasks, data.settings?.weekStartDay]);

  const catMix = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of weekDoneTasks) {
      const key = t.category || '未分类';
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({
        name,
        count,
        pct: weekDoneTasks.length
          ? Math.round((count / weekDoneTasks.length) * 100)
          : 0,
        color: getCategoryColor(name === '未分类' ? undefined : name),
      }))
      .sort((a, b) => b.count - a.count);
  }, [weekDoneTasks, getCategoryColor]);

  const activeProjects = sortedProjects.filter((p) => p.status !== 'done');
  const doneProjects = sortedProjects.filter((p) => p.status === 'done');
  const displayedProjects = showDoneProjects ? sortedProjects : activeProjects;

  const selectedProj =
    selectedProjectId === 'ALL'
      ? null
      : sortedProjects.find((p) => p.id === selectedProjectId) ?? null;

  const scopedTasks =
    selectedProjectId === 'ALL'
      ? data.tasks
      : data.tasks.filter((t) => t.projectId === selectedProjectId);

  const todoTasks = scopedTasks.filter((t) => !t.done);
  const todayDoneTasks = scopedTasks.filter((t) => t.done && isTodayIso(t.completedAt));
  const earlierDoneTasks = scopedTasks.filter((t) => t.done && !isTodayIso(t.completedAt));

  const filteredReports = data.reports.filter((r) => {
    if (archiveFilter === 'all') return true;
    if (archiveFilter === 'day') return r.period === 'day';
    if (archiveFilter === 'week') return r.period === 'week';
    return r.period !== 'day' && r.period !== 'week';
  });

  const dayRepCount = data.reports.filter((r) => r.period === 'day').length;
  const weekRepCount = data.reports.filter((r) => r.period === 'week').length;
  const hiRepCount = data.reports.filter(
    (r) => r.period !== 'day' && r.period !== 'week',
  ).length;

  const radius = 20;
  const circ = 2 * Math.PI * radius;
  const dashOffset = circ * (1 - todayPct / 100);

  // 虚线占位框拖拽重排逻辑
  const orderedWithPlaceholder = useMemo(() => {
    if (!draggingProjId || dragInsertIndex === null) {
      return displayedProjects.map((p) => ({ type: 'card' as const, project: p }));
    }
    const others = displayedProjects.filter((p) => p.id !== draggingProjId);
    const clampedIdx = Math.max(0, Math.min(dragInsertIndex, others.length));
    const result: Array<
      { type: 'card'; project: Project } | { type: 'placeholder' }
    > = others.map((p) => ({ type: 'card', project: p }));
    result.splice(clampedIdx, 0, { type: 'placeholder' });
    return result;
  }, [displayedProjects, draggingProjId, dragInsertIndex]);

  const commitDragReorder = async () => {
    if (!draggingProjId || dragInsertIndex === null) {
      setDraggingProjId(null);
      setDragInsertIndex(null);
      return;
    }
    const others = displayedProjects.filter((p) => p.id !== draggingProjId);
    const dragged = displayedProjects.find((p) => p.id === draggingProjId);
    if (!dragged) {
      setDraggingProjId(null);
      setDragInsertIndex(null);
      return;
    }
    const clampedIdx = Math.max(0, Math.min(dragInsertIndex, others.length));
    const reorderedVisible = [...others];
    reorderedVisible.splice(clampedIdx, 0, dragged);

    const hidden = sortedProjects.filter(
      (p) => !reorderedVisible.some((v) => v.id === p.id),
    );
    const merged = [...reorderedVisible, ...hidden].map((p, idx) => ({
      ...p,
      order: idx,
    }));

    setDraggingProjId(null);
    setDragInsertIndex(null);
    setData((prev) => ({ ...prev, projects: merged }));

    try {
      await api.reorderProjects(merged.map((p) => p.id));
      showToast('已更新项目排序');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '排序保存失败');
      void loadState(true);
    }
  };

  const renderTaskRow = (t: Task) => {
    const proj = sortedProjects.find((p) => p.id === t.projectId);
    const displayProjName = t.projectName ?? proj?.name;
    const showLegacyProjName =
      selectedProjectId !== 'ALL' &&
      Boolean(t.projectName && proj && t.projectName !== proj.name);
    const isGitImported = Boolean(t.sourceCommitHash || (t.completedAt && t.createdAt === t.completedAt));
    const durationMs =
      data.settings?.showTaskDuration === false ? null : getTaskDurationMs(t);
    const timeStr =
      t.done && t.completedAt
        ? isGitImported
          ? formatShortDateTime(t.completedAt)
          : `${formatShortDateTime(t.createdAt)} → ${formatShortDateTime(t.completedAt)}`
        : formatShortDateTime(t.createdAt);
    const timeTip =
      t.done && t.completedAt
        ? isGitImported
          ? `提交时间：${formatFullDateTime(t.completedAt)}（Git 导入，不计入耗时统计）`
          : `开始：${formatFullDateTime(t.createdAt)} · 完成：${formatFullDateTime(t.completedAt)}${
              durationMs !== null ? ` · 耗时：${formatDuration(durationMs)}` : ''
            }`
        : `开始时间：${formatFullDateTime(t.createdAt)}（点击修改）`;
    const catColor = getCategoryColor(t.category);
    // 任务引用的分类若已被改名或删除，仍需作为「历史分类」展示并可重新选择
    const legacyCategory =
      t.category && !data.categories.some((c) => c.name === t.category)
        ? t.category
        : null;
    const animClass = [
      animNewTaskId === t.id ? 'is-anim-task-enter' : '',
      animDoneTaskId === t.id ? 'is-anim-task-done' : '',
      animCompletingId === t.id ? 'is-anim-completing' : '',
      animExitingId === t.id ? 'is-anim-exit' : '',
    ]
      .filter(Boolean)
      .join(' ');

    const isEditingNote = editingNoteTaskId === t.id;
    const isEditingTime = !t.done && editingTimeTaskId === t.id;
    const isEditingProgress = !t.done && editingProgressTaskId === t.id;
    const isEditingCategory = editingCategoryTaskId === t.id;

    return (
      <div key={t.id} className="hpw-task-wrap">
        <div
          className={`hpw-task-item ${t.done ? 'is-done' : ''} ${animClass}`}
        >
          <button
            type="button"
            className={`hpw-checkbox ${
              t.done || animCompletingId === t.id ? 'is-checked' : ''
            }`}
            data-tip={t.done ? '取消完成标记' : '标记完成'}
            onClick={() => void handleToggleTask(t)}
          >
            <svg
              width="11"
              height="11"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </button>
          <div className="hpw-task-content">
            <span
              className="hpw-task-title"
              data-tip={!showTaskNotes && t.note ? `备注：\n${t.note}` : undefined}
            >
              {t.title}
            </span>
            <button
              type="button"
              className={`hpw-cat-badge hpw-cat-badge-btn ${
                t.category ? 'has-cat' : 'is-empty'
              } ${isEditingCategory ? 'is-editing' : ''}`}
              data-tip={
                t.category ? `分类：${t.category}（点击重新选择）` : '点击选择任务分类'
              }
              style={
                t.category
                  ? {
                      background: `${catColor}20`,
                      color: catColor,
                      borderColor: `${catColor}40`,
                    }
                  : undefined
              }
              onClick={() => openCategoryEditor(t)}
            >
              <span>{t.category ?? '＋ 分类'}</span>
              <svg
                width="9"
                height="9"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>
            {selectedProjectId === 'ALL' && displayProjName ? (
              <span className="hpw-proj-tag">{displayProjName}</span>
            ) : null}
            {showLegacyProjName ? (
              <span className="hpw-proj-tag" data-tip="历史任务保留的原项目名称">
                {t.projectName}
              </span>
            ) : null}
          </div>
          <div className="hpw-task-right">
            {t.done ? (
              <span className="hpw-task-progress is-done" data-tip="任务已完成（进度 100%）">
                {t.progress ?? 100}%
              </span>
            ) : (
              <button
                type="button"
                className={`hpw-task-progress is-editable ${isEditingProgress ? 'is-editing' : ''}`}
                data-tip={`完成进度：${t.progress ?? 0}%（点击修改）`}
                onClick={() => openProgressEditor(t)}
              >
                {t.progress ?? 0}%
              </button>
            )}
            {t.done ? (
              <span className="hpw-task-time" data-tip={timeTip}>
                {timeStr}
              </span>
            ) : (
              <button
                type="button"
                className={`hpw-task-time is-editable ${isEditingTime ? 'is-editing' : ''}`}
                data-tip={timeTip}
                onClick={() => openTimeEditor(t)}
              >
                {timeStr}
              </button>
            )}
            <button
              type="button"
              className={`hpw-task-note-btn ${t.note ? 'has-note' : ''}`}
              data-tip={
                t.note
                  ? showTaskNotes
                    ? '编辑备注说明'
                    : `备注：\n${t.note}\n（点击编辑）`
                  : '添加备注说明'
              }
              onClick={() => openNoteEditor(t)}
            >
              📝
            </button>
            <button
              type="button"
              className="hpw-task-delete"
              data-tip="删除任务"
              onClick={() => handleDeleteTask(t)}
            >
              ✕
            </button>
          </div>
        </div>

        {isEditingCategory ? (
          <div className="hpw-task-cat-editor">
            <div className="hpw-task-cat-editor-left">
              <span className="hpw-task-time-label">任务分类</span>
              <div className="hpw-task-cat-options">
                <button
                  type="button"
                  className={`hpw-cat-chip is-none ${t.category ? '' : 'is-active'}`}
                  disabled={savingCategoryTaskId === t.id}
                  onClick={() => void handleChangeTaskCategory(t, '')}
                >
                  无分类
                </button>
                {data.categories.map((c) => {
                  const active = t.category === c.name;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className={`hpw-cat-chip ${active ? 'is-active' : ''}`}
                      style={{
                        color: c.color,
                        borderColor: `${c.color}${active ? '80' : '33'}`,
                        background: `${c.color}${active ? '26' : '12'}`,
                      }}
                      disabled={savingCategoryTaskId === t.id}
                      onClick={() => void handleChangeTaskCategory(t, c.name)}
                    >
                      <span className="hpw-cat-chip-dot" style={{ background: c.color }} />
                      {c.name}
                    </button>
                  );
                })}
                {legacyCategory ? (
                  <button
                    type="button"
                    className="hpw-cat-chip is-active is-legacy"
                    data-tip="该分类已从分类管理中移除或改名，历史任务保留原名快照"
                    disabled={savingCategoryTaskId === t.id}
                    onClick={() => void handleChangeTaskCategory(t, legacyCategory)}
                  >
                    <span className="hpw-cat-chip-dot" style={{ background: catColor }} />
                    {legacyCategory}（历史分类）
                  </button>
                ) : null}
              </div>
            </div>
            <div className="hpw-task-time-actions">
              {savingCategoryTaskId === t.id ? (
                <span className="hpw-task-cat-hint">保存中...</span>
              ) : null}
              <button
                type="button"
                className="hpw-btn hpw-btn-sm hpw-btn-ghost"
                disabled={savingCategoryTaskId === t.id}
                onClick={() => setEditingCategoryTaskId(null)}
              >
                取消
              </button>
            </div>
          </div>
        ) : null}

        {isEditingTime ? (
          <form
            className="hpw-task-time-editor"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSaveTaskStartTime(t);
            }}
          >
            <div className="hpw-task-time-editor-left">
              <span className="hpw-task-time-label">开始时间</span>
              <input
                ref={timeInputRef}
                type="datetime-local"
                className="hpw-task-time-input"
                value={timeDraft}
                onChange={(e) => setTimeDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setEditingTimeTaskId(null);
                  }
                }}
              />
              <button
                type="button"
                className="hpw-btn hpw-btn-sm hpw-btn-ghost"
                disabled={savingTime}
                onClick={() => setTimeDraft(formatDateTimeLocal(new Date()))}
              >
                设为现在
              </button>
            </div>
            <div className="hpw-task-time-actions">
              <button
                type="button"
                className="hpw-btn hpw-btn-sm hpw-btn-ghost"
                disabled={savingTime}
                onClick={() => setEditingTimeTaskId(null)}
              >
                取消
              </button>
              <button
                type="submit"
                className="hpw-btn hpw-btn-sm hpw-btn-primary"
                disabled={savingTime || !timeDraft}
              >
                {savingTime ? '保存中...' : '保存'}
              </button>
            </div>
          </form>
        ) : null}

        {isEditingProgress ? (
          <form
            className="hpw-task-time-editor"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSaveTaskProgress(t);
            }}
          >
            <div className="hpw-task-time-editor-left">
              <span className="hpw-task-time-label">完成进度</span>
              <input
                ref={progressInputRef}
                type="number"
                min={0}
                max={100}
                step={5}
                className="hpw-task-time-input hpw-task-progress-input"
                value={progressDraft}
                onChange={(e) => setProgressDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setEditingProgressTaskId(null);
                  }
                }}
              />
              <span className="hpw-task-progress-suffix">%</span>
              {[0, 25, 50, 75, 100].map((value) => (
                <button
                  key={value}
                  type="button"
                  className="hpw-btn hpw-btn-sm hpw-btn-ghost"
                  disabled={savingProgress}
                  onClick={() => setProgressDraft(String(value))}
                >
                  {value}%
                </button>
              ))}
            </div>
            <div className="hpw-task-time-actions">
              <button
                type="button"
                className="hpw-btn hpw-btn-sm hpw-btn-ghost"
                disabled={savingProgress}
                onClick={() => setEditingProgressTaskId(null)}
              >
                取消
              </button>
              <button
                type="submit"
                className="hpw-btn hpw-btn-sm hpw-btn-primary"
                disabled={savingProgress || !progressDraft.trim()}
              >
                {savingProgress ? '保存中...' : '保存'}
              </button>
            </div>
          </form>
        ) : null}

        {isEditingNote ? (
          <div className="hpw-task-note-editor">
            <textarea
              ref={noteTextareaRef}
              className="hpw-task-note-textarea"
              value={noteDraft}
              placeholder="输入任务备注说明（支持多行，Cmd/Ctrl + Enter 快速保存）..."
              onChange={(e) => setNoteDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setEditingNoteTaskId(null);
                } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void handleSaveTaskNote(t);
                }
              }}
            />
            <div className="hpw-task-note-actions">
              <span style={{ fontSize: 11, color: 'var(--hpw-text-tertiary)' }}>
                Cmd/Ctrl + Enter 保存 · Esc 取消
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                {t.note ? (
                  <button
                    type="button"
                    className="hpw-btn hpw-btn-sm hpw-btn-danger-ghost"
                    disabled={savingNote}
                    onClick={() => {
                      setNoteDraft('');
                      void (async () => {
                        setSavingNote(true);
                        try {
                          const { task: updated } = await api.updateTask(t.id, { note: '' });
                          setData((prev) => ({
                            ...prev,
                            tasks: prev.tasks.map((x) => (x.id === updated.id ? updated : x)),
                          }));
                          setEditingNoteTaskId(null);
                          showToast('已清空任务备注');
                        } finally {
                          setSavingNote(false);
                        }
                      })();
                    }}
                  >
                    清空
                  </button>
                ) : null}
                <button
                  type="button"
                  className="hpw-btn hpw-btn-sm hpw-btn-ghost"
                  disabled={savingNote}
                  onClick={() => setEditingNoteTaskId(null)}
                >
                  取消
                </button>
                <button
                  type="button"
                  className="hpw-btn hpw-btn-sm hpw-btn-primary"
                  disabled={savingNote}
                  onClick={() => void handleSaveTaskNote(t)}
                >
                  {savingNote ? '保存中...' : '保存'}
                </button>
              </div>
            </div>
          </div>
        ) : showTaskNotes && t.note ? (
          <div
            className="hpw-task-note-preview"
            data-tip="点击编辑备注"
            onClick={() => openNoteEditor(t)}
          >
            {t.note}
          </div>
        ) : null}
      </div>
    );
  };

  const activePeriodKey =
    viewingRecord?.periodKey ?? generatedReport?.periodKey ?? '';
  const existingSamePeriod = data.reports.some(
    (r) => r.period === drawerPeriod && r.periodKey === activePeriodKey,
  );

  return (
    <div
      ref={shellRef}
      className="hpw-shell"
      data-hpw-theme={resolvedTheme}
      data-hpw-follow={themeMode === 'system' ? 'host' : undefined}
      data-hpw-accent={themeColor}
      onDragEnter={(e) => {
        if (!isExternalFileDrag(e)) return;
        e.preventDefault();
        externalDragDepthRef.current += 1;
        setIsExternalDragging(true);
      }}
      onDragOver={(e) => {
        if (!isExternalFileDrag(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
      }}
      onDragLeave={() => {
        if (!isExternalDragging) return;
        externalDragDepthRef.current -= 1;
        if (externalDragDepthRef.current <= 0) {
          externalDragDepthRef.current = 0;
          setIsExternalDragging(false);
        }
      }}
      onDrop={(e) => {
        if (!isExternalFileDrag(e)) return;
        e.preventDefault();
        externalDragDepthRef.current = 0;
        setIsExternalDragging(false);
        void handleExternalDrop(e.dataTransfer);
      }}
    >
      <div ref={tooltipRef} className="hpw-tooltip" role="tooltip" />

      {isExternalDragging ? (
        <div className="hpw-drop-overlay">
          <div className="hpw-drop-card">
            <span className="hpw-drop-icon">📂</span>
            <span className="hpw-drop-title">松开鼠标，以该目录新建项目</span>
            <span className="hpw-drop-sub">
              将自动读取 README 标题（无则取目录名）；如需自动绑定 Git 仓库也可点击「从目录新建」
            </span>
          </div>
        </div>
      ) : null}

      <div className="hpw-viewport">
        {/* 英雄顶栏 */}
        <header className="hpw-hero">
          <h1 className="hpw-hero-title">
            <span>{getGreeting(now, data.settings?.userName)}</span>
            <span className="hpw-hero-date">
              {now.getFullYear()}年{now.getMonth() + 1}月{now.getDate()}日{' '}
              {weekdays[now.getDay()]}
            </span>
          </h1>
          <div className="hpw-hero-actions">
            <button
              type="button"
              className="hpw-btn hpw-btn-icon"
              data-tip="同步最新数据"
              aria-label="同步最新数据"
              onClick={() => {
                void loadState(true);
                showToast('已同步最新数据');
              }}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                <path d="M3 3v5h5" />
                <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                <path d="M16 16h5v5" />
              </svg>
            </button>
            <button
              type="button"
              className="hpw-btn hpw-btn-icon"
              data-tip="打开系统设置"
              aria-label="打开系统设置"
              onClick={() => {
                setSettingsInitialTab('appearance');
                setSettingsOpen(true);
              }}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            </button>
            <button
              type="button"
              className="hpw-btn hpw-btn-primary"
              data-tip={`生成当前周期${PERIOD_LABELS[data.settings?.defaultReportPeriod ?? 'day']}（可在抽屉内切换其他周期）`}
              onClick={() =>
                void openGenerateDrawer(data.settings?.defaultReportPeriod ?? 'day')
              }
            >
              ✨ 生成{PERIOD_LABELS[data.settings?.defaultReportPeriod ?? 'day']}
            </button>
          </div>
        </header>

        {errorBanner ? (
          <div
            className="hpw-notice-box"
            style={{
              background: 'var(--hpw-danger-soft)',
              borderColor: 'var(--hpw-danger)',
              color: 'var(--hpw-danger)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <span>{errorBanner}</span>
            <button
              type="button"
              className="hpw-btn hpw-btn-sm"
              onClick={() => void loadState(false)}
            >
              重试
            </button>
          </div>
        ) : null}

        {/* 1. 四联 KPI Bento 卡 */}
        <section className="hpw-kpi-grid">
          <div className="hpw-card hpw-kpi-card">
            <div className="hpw-kpi-top">
              <span className="hpw-kpi-label">今日完成进度</span>
              <span className="hpw-kpi-pill is-success">今日 +{todayDoneCount}</span>
            </div>
            <div className="hpw-kpi-main">
              <div>
                <div className={`hpw-kpi-num ${kpiBump ? 'is-anim-kpi-bump' : ''}`}>
                  {todayDoneCount}
                  <span
                    style={{
                      fontSize: 14,
                      color: 'var(--hpw-text-tertiary)',
                      fontWeight: 500,
                    }}
                  >
                    {' '}
                    / {todayScope}
                  </span>
                </div>
                <div className="hpw-kpi-sub">剩余 {totalTodo} 项待办</div>
              </div>
              <div className="hpw-ring-wrap">
                <svg width="50" height="50" viewBox="0 0 50 50">
                  <defs>
                    <linearGradient id="hpwRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="var(--hpw-brand-primary)" />
                      <stop offset="100%" stopColor="var(--hpw-brand-secondary)" />
                    </linearGradient>
                  </defs>
                  <circle
                    cx="25"
                    cy="25"
                    r={radius}
                    fill="none"
                    stroke="var(--hpw-bg-hover)"
                    strokeWidth="5"
                  />
                  <circle
                    cx="25"
                    cy="25"
                    r={radius}
                    fill="none"
                    stroke="url(#hpwRingGrad)"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={circ}
                    strokeDashoffset={dashOffset}
                  />
                </svg>
                <div className="hpw-ring-text">{todayPct}%</div>
              </div>
            </div>
          </div>

          <div className="hpw-card hpw-kpi-card">
            <div className="hpw-kpi-top">
              <span className="hpw-kpi-label">近 7 日产出趋势</span>
              <span className="hpw-kpi-pill">累计 {sum7} 项</span>
            </div>
            <div className="hpw-bars">
              {last7.map((d) => (
                <div
                  key={d.dateStr}
                  className={`hpw-bar-col ${d.isToday ? 'is-today' : ''}`}
                  data-tip={`${d.dateStr}：完成 ${d.count} 项`}
                >
                  <div className="hpw-bar-track">
                    <div
                      className={`hpw-bar-fill ${d.count === 0 ? 'is-zero' : ''}`}
                      style={
                        d.count === 0
                          ? undefined
                          : {
                              height: `${Math.max(18, Math.round((d.count / max7) * 100))}%`,
                            }
                      }
                    />
                  </div>
                  <span className="hpw-bar-day">{d.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="hpw-card hpw-kpi-card">
            <div className="hpw-kpi-top">
              <span className="hpw-kpi-label">本周分类分布</span>
              <span className="hpw-kpi-pill">本周 {weekDoneTasks.length} 项</span>
            </div>
            {catMix.length > 0 ? (
              <>
                <div className="hpw-mix-bar">
                  {catMix.map((c) => (
                    <div
                      key={c.name}
                      className="hpw-mix-seg"
                      style={{ width: `${c.pct}%`, background: c.color }}
                      data-tip={`${c.name}：${c.count} 项 (${c.pct}%)`}
                    />
                  ))}
                </div>
                <div className="hpw-mix-legend">
                  {catMix.slice(0, 3).map((c) => (
                    <span key={c.name} className="hpw-mix-item">
                      <span
                        className="hpw-mix-dot"
                        style={{ background: c.color }}
                      />
                      {c.name} {c.pct}%
                    </span>
                  ))}
                </div>
              </>
            ) : (
              <div className="hpw-kpi-sub">本周暂无已完成任务</div>
            )}
          </div>

          <div
            className="hpw-card hpw-kpi-card"
            style={{ cursor: 'pointer' }}
            data-tip="点击快速打开月报聚合视图"
            onClick={() => void openGenerateDrawer('month')}
          >
            <div className="hpw-kpi-top">
              <span className="hpw-kpi-label">报告归档库</span>
              <span className="hpw-kpi-pill is-purple">逐级聚合</span>
            </div>
            <div>
              <div className="hpw-kpi-num">
                {data.reports.length}
                <span
                  style={{
                    fontSize: 13,
                    color: 'var(--hpw-text-tertiary)',
                    fontWeight: 500,
                  }}
                >
                  {' '}
                  份
                </span>
              </div>
              <div className="hpw-kpi-sub">
                日报 {dayRepCount} · 周报 {weekRepCount} · 月/季/年 {hiRepCount}
              </div>
            </div>
          </div>
        </section>

        {/* 2. 单行紧凑项目轨道 */}
        <section className="hpw-project-section">
          <div className="hpw-section-bar">
            <div className="hpw-section-left">
              <span className="hpw-section-heading">📁 项目看板</span>
              <div className="hpw-proj-toolbar-group">
                <button
                  type="button"
                  className={`hpw-proj-seg-btn ${selectedProjectId === 'ALL' ? 'is-active' : ''}`}
                  data-tip="查看全部项目的任务"
                  onClick={() => setSelectedProjectId('ALL')}
                >
                  全部项目 ({data.projects.length})
                </button>
                {doneProjects.length > 0 ? (
                  <button
                    type="button"
                    className={`hpw-proj-seg-btn ${showDoneProjects ? 'is-active' : ''}`}
                    data-tip="在轨道中显示或隐藏已完成项目"
                    onClick={() => setShowDoneProjects((v) => !v)}
                  >
                    已完成 ({doneProjects.length})
                  </button>
                ) : null}
              </div>
              <span className="hpw-proj-toolbar-sep" />
              <button
                type="button"
                className="hpw-btn hpw-btn-accent-soft"
                data-tip="创建一个新项目（也支持直接拖放系统文件夹到界面）"
                onClick={() => openNewProjectModal()}
              >
                + 新建项目
              </button>
              <button
                type="button"
                className="hpw-btn hpw-btn-sm"
                style={{ height: 28 }}
                data-tip="通过系统目录选择器选择本地目录，自动识别 README 标题与 Git 仓库"
                onClick={() => void handleNewProjectFromLocalDir()}
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
                  <path d="M12 10v6" />
                  <path d="M9 13h6" />
                </svg>
                <span>从目录新建</span>
              </button>
            </div>
            <div className="hpw-section-right">
              <span className="hpw-drag-hint">拖拽可调序</span>
              <button
                type="button"
                className="hpw-btn hpw-btn-icon"
                data-tip="向左滚动项目"
                onClick={() =>
                  stripRef.current?.scrollBy({ left: -240, behavior: 'smooth' })
                }
              >
                ◀
              </button>
              <button
                type="button"
                className="hpw-btn hpw-btn-icon"
                data-tip="向右滚动项目"
                onClick={() =>
                  stripRef.current?.scrollBy({ left: 240, behavior: 'smooth' })
                }
              >
                ▶
              </button>
            </div>
          </div>

          <div
            ref={stripRef}
            className="hpw-project-strip"
            onWheel={(e) => {
              if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && stripRef.current) {
                stripRef.current.scrollLeft += e.deltaY;
              }
            }}
            onDragOver={(e) => {
              if (!draggingProjId || !stripRef.current) return;
              e.preventDefault();
              const cards = Array.from(
                stripRef.current.querySelectorAll('[data-drag-proj]'),
              );
              let nextIdx = cards.length;
              for (let i = 0; i < cards.length; i++) {
                const box = cards[i].getBoundingClientRect();
                if (e.clientX < box.left + box.width / 2) {
                  nextIdx = i;
                  break;
                }
              }
              if (nextIdx !== dragInsertIndex) setDragInsertIndex(nextIdx);
            }}
            onDrop={(e) => {
              if (draggingProjId) {
                e.preventDefault();
                void commitDragReorder();
              }
            }}
          >
            {displayedProjects.length === 0 && !loading ? (
              <div
                className="hpw-empty"
                style={{ flex: 1, padding: '18px 14px', cursor: 'pointer' }}
                onClick={() => openNewProjectModal()}
              >
                还没有项目，点击此处、上方「+ 新建项目」或直接拖入本地项目目录开始使用。
              </div>
            ) : (
              orderedWithPlaceholder.map((item, idx) => {
                if (item.type === 'placeholder') {
                  return (
                    <div key={`ph-${idx}`} className="hpw-proj-placeholder">
                      放置到此处
                    </div>
                  );
                }
                const p = item.project;
                const pt = data.tasks.filter((t) => t.projectId === p.id);
                const pTodo = pt.filter((t) => !t.done).length;
                const pDone = pt.filter((t) => t.done).length;
                const pct = pt.length ? Math.round((pDone / pt.length) * 100) : 0;
                const statusTip =
                  p.status === 'active'
                    ? '进行中'
                    : p.status === 'paused'
                      ? '已暂停'
                      : '已完成';

                return (
                  <div
                    key={p.id}
                    draggable
                    data-drag-proj={p.id}
                    className={`hpw-card hpw-proj-card status-${p.status} ${
                      selectedProjectId === p.id ? 'is-selected' : ''
                    } ${animNewProjId === p.id ? 'is-anim-proj-enter' : ''}`}
                    onClick={() => setSelectedProjectId(p.id)}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', p.id);
                      const initialIdx = displayedProjects.findIndex(
                        (x) => x.id === p.id,
                      );
                      requestAnimationFrame(() => {
                        setDraggingProjId(p.id);
                        setDragInsertIndex(initialIdx);
                      });
                    }}
                    onDragEnd={() => {
                      setDraggingProjId(null);
                      setDragInsertIndex(null);
                    }}
                  >
                    <div className="hpw-proj-top">
                      <div className="hpw-proj-name-wrap">
                        <span
                          className="hpw-drag-handle"
                          data-tip="按住拖拽调整顺序"
                        >
                          ⋮⋮
                        </span>
                        <span
                          className="hpw-select-dot"
                          style={{ background: STATUS_COLOR_MAP[p.status] }}
                          data-tip={statusTip}
                        />
                        <span className="hpw-proj-name" data-tip={p.name}>
                          {p.name}
                        </span>
                      </div>
                    </div>
                    <div className="hpw-progress-track">
                      <div
                        className="hpw-progress-fill"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="hpw-proj-foot">
                      <span>
                        待办 {pTodo} · 完成 {pDone}
                      </span>
                      <span>{pct}%</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* 3. 下半区：等高锁高 + 内部独立滚动 */}
        <section className="hpw-main-grid">
          {/* 左：聚焦任务看板 */}
          <div className="hpw-card hpw-panel">
            <div className="hpw-panel-header">
              <div className="hpw-panel-title-group">
                {selectedProj && renamingProjId === selectedProj.id ? (
                  <form
                    className="hpw-inline-edit-wrap"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleSubmitInlineRename(selectedProj);
                    }}
                  >
                    <input
                      ref={renameInputRef}
                      className="hpw-inline-edit-input"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setRenamingProjId(null);
                          setRenameDraft('');
                        }
                      }}
                    />
                    <button
                      type="submit"
                      className="hpw-btn hpw-btn-sm hpw-btn-primary"
                      data-tip="保存项目名称"
                    >
                      ✓
                    </button>
                    <button
                      type="button"
                      className="hpw-btn hpw-btn-sm hpw-btn-ghost"
                      data-tip="取消修改"
                      onClick={() => {
                        setRenamingProjId(null);
                        setRenameDraft('');
                      }}
                    >
                      ✕
                    </button>
                  </form>
                ) : (
                  <>
                    <h2
                      className="hpw-panel-title"
                      style={selectedProj ? { cursor: 'pointer' } : undefined}
                      data-tip={selectedProj ? '双击修改项目名称' : undefined}
                      onDoubleClick={() => {
                        if (selectedProj) startInlineRename(selectedProj);
                      }}
                    >
                      {selectedProj ? selectedProj.name : '🎯 全部聚焦任务'}
                    </h2>
                    {selectedProj ? (
                      <button
                        type="button"
                        className="hpw-btn hpw-btn-icon hpw-btn-ghost"
                        style={{ width: 24, height: 24, fontSize: 12, flexShrink: 0 }}
                        data-tip="修改项目名称"
                        onClick={() => startInlineRename(selectedProj)}
                      >
                        ✎
                      </button>
                    ) : null}
                  </>
                )}
                {selectedProj ? (
                  <HpwSelect
                    value={selectedProj.status}
                    variant="pill"
                    extraClass={`status-${selectedProj.status}`}
                    tip="切换项目状态"
                    options={[
                      { value: 'active', label: '进行中', dotColor: STATUS_COLOR_MAP.active },
                      { value: 'paused', label: '已暂停', dotColor: STATUS_COLOR_MAP.paused },
                      { value: 'done', label: '已完成', dotColor: STATUS_COLOR_MAP.done },
                    ]}
                    onChange={async (val) => {
                      const nextStatus = val as ProjectStatus;
                      try {
                        const { project } = await api.updateProject(selectedProj.id, {
                          status: nextStatus,
                        });
                        setData((prev) => ({
                          ...prev,
                          projects: prev.projects.map((p) =>
                            p.id === project.id ? project : p,
                          ),
                        }));
                        showToast('已更新项目状态');
                      } catch (err) {
                        showToast(err instanceof Error ? err.message : '更新状态失败');
                      }
                    }}
                  />
                ) : (
                  <span style={{ fontSize: 11.5, color: 'var(--hpw-text-tertiary)', whiteSpace: 'nowrap', flexShrink: 0 }}>
                    {data.projects.length} 个项目
                  </span>
                )}
              </div>

              <div className="hpw-panel-actions">
                <button
                  type="button"
                  className={`hpw-note-toggle-btn ${showTaskNotes ? 'is-active' : ''}`}
                  data-tip={
                    showTaskNotes
                      ? '点击收起任务备注（收起后悬停任务或 📝 查看）'
                      : '点击展开任务备注'
                  }
                  onClick={() => setShowTaskNotes((v) => !v)}
                >
                  <span>📝</span>
                  <span>{showTaskNotes ? '收起备注' : '展开备注'}</span>
                </button>
                {selectedProj ? (
                  <div className="hpw-repo-chip-group">
                    <button
                      type="button"
                      className="hpw-repo-chip"
                      data-tip={
                        selectedProj.repoPath
                          ? `当前绑定目录：\n${selectedProj.repoPath}\n点击重新选择系统目录`
                          : '点击调用系统目录选择器绑定 Git 仓库'
                      }
                      onClick={async () => {
                        const picked = await pickSystemDirectory();
                        if (!picked) return;
                        const { project } = await api.updateProject(selectedProj.id, {
                          repoPath: picked,
                        });
                        setData((prev) => ({
                          ...prev,
                          projects: prev.projects.map((p) =>
                            p.id === project.id ? project : p,
                          ),
                        }));
                        showToast(`已绑定仓库目录：${picked}`);
                        void probeAndPromptGitImport(project);
                      }}
                    >
                      <svg
                        width="13"
                        height="13"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        style={{ flexShrink: 0, opacity: 0.85 }}
                      >
                        <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
                      </svg>
                      <span className="hpw-repo-chip-text">
                        {selectedProj.repoPath
                          ? getPathBasename(selectedProj.repoPath)
                          : '选择仓库目录'}
                      </span>
                    </button>
                    {selectedProj.repoPath ? (
                      <>
                        <span className="hpw-repo-divider" />
                        <button
                          type="button"
                          className="hpw-repo-copy-btn"
                          data-tip="复制完整仓库路径"
                          onClick={() => {
                            void copyTextToClipboard(selectedProj.repoPath!).then(
                              () => showToast('已复制仓库路径'),
                              (err) =>
                                showToast(
                                  err instanceof Error ? err.message : '复制路径失败',
                                ),
                            );
                          }}
                        >
                          <svg
                            width="12"
                            height="12"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                          </svg>
                        </button>
                      </>
                    ) : null}
                  </div>
                ) : null}
                {selectedProj ? (
                  <button
                    type="button"
                    className="hpw-btn hpw-btn-icon hpw-btn-danger-ghost"
                    style={{ width: 26, height: 26, fontSize: 13, flexShrink: 0 }}
                    data-tip="删除当前项目"
                    onClick={() => setDeletingProject(selectedProj)}
                  >
                    🗑️
                  </button>
                ) : null}
              </div>
            </div>

            <form className="hpw-quick-add-box" onSubmit={handleAddTask}>
              {selectedProjectId === 'ALL' && sortedProjects.length > 0 ? (
                <HpwSelect
                  value={quickProjectId}
                  variant="compact"
                  tip="选择归属项目"
                  options={sortedProjects.map((p) => ({
                    value: p.id,
                    label: p.name,
                    dotColor: STATUS_COLOR_MAP[p.status],
                  }))}
                  onChange={setQuickProjectId}
                />
              ) : null}
              <HpwSelect
                value={quickCategory}
                variant="compact"
                tip="选择任务分类（可选）"
                options={[
                  {
                    value: '',
                    label: '无分类',
                    dotColor: 'var(--hpw-text-tertiary)',
                  },
                  ...data.categories.map((c) => ({
                    value: c.name,
                    label: c.name,
                    dotColor: c.color,
                  })),
                ]}
                onChange={setQuickCategory}
              />
              <input
                ref={quickInputRef}
                className="hpw-quick-add-input"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="输入任务内容，按 Enter 快速录入..."
                autoComplete="off"
              />
              <button type="submit" className="hpw-btn hpw-btn-sm hpw-btn-primary">
                添加
              </button>
            </form>

            <div className="hpw-panel-scroll">
              <div className="hpw-task-group">
                <div className="hpw-group-toggle" style={{ cursor: 'default' }}>
                  待办 ({todoTasks.length})
                </div>
                {todoTasks.length > 0 ? (
                  <div className="hpw-task-list">{todoTasks.map(renderTaskRow)}</div>
                ) : (
                  <div className="hpw-empty">
                    {loading
                      ? '加载中...'
                      : '暂无待办任务，在上方输入并按 Enter 快速添加。'}
                  </div>
                )}
              </div>

              {todayDoneTasks.length > 0 ? (
                <div className="hpw-task-group">
                  <button
                    type="button"
                    className="hpw-group-toggle"
                    onClick={() => setShowTodayDone((v) => !v)}
                  >
                    {showTodayDone ? '▾' : '▸'} 今日已完成 ({todayDoneTasks.length})
                  </button>
                  {showTodayDone ? (
                    <div className="hpw-task-list">
                      {todayDoneTasks.map(renderTaskRow)}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {earlierDoneTasks.length > 0 ? (
                <div className="hpw-task-group">
                  <button
                    type="button"
                    className="hpw-group-toggle"
                    onClick={() => setShowEarlierDone((v) => !v)}
                  >
                    {showEarlierDone ? '▾' : '▸'} 更早已完成 ({earlierDoneTasks.length})
                  </button>
                  {showEarlierDone ? (
                    <div className="hpw-task-list">
                      {earlierDoneTasks.map(renderTaskRow)}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>

          {/* 右：报告归档中心 */}
          <div className="hpw-card hpw-panel">
            <div className="hpw-panel-header">
              <h2 className="hpw-panel-title">📚 报告归档中心</h2>
              <div className="hpw-filter-pills">
                {(
                  [
                    ['all', '全部'],
                    ['day', '日报'],
                    ['week', '周报'],
                    ['higher', '月报+'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`hpw-filter-pill ${archiveFilter === key ? 'is-active' : ''}`}
                    onClick={() => setArchiveFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="hpw-panel-scroll" style={{ gap: 7 }}>
              {filteredReports.length > 0 ? (
                filteredReports.map((r) => (
                  <div
                    key={r.id}
                    className={`hpw-archive-item ${
                      animNewArchiveId === r.id ? 'is-anim-archive-enter' : ''
                    }`}
                    data-tip="点击查看、编辑或复制归档报告"
                    onClick={() => openArchiveDrawer(r)}
                  >
                    <div className="hpw-archive-top">
                      <span className="hpw-archive-title">{r.title}</span>
                      <span className={`hpw-period-badge p-${r.period}`}>
                        {PERIOD_LABELS[r.period]}
                      </span>
                    </div>
                    <div className="hpw-archive-meta">
                      <span>
                        {r.sourceReportIds?.length
                          ? `源自 ${r.sourceReportIds.length} 份下级报告`
                          : r.sourceTaskIds?.length
                            ? `覆盖 ${r.sourceTaskIds.length} 项任务`
                            : '已归档快照'}
                      </span>
                      <span>
                        {formatYMD(new Date(r.updatedAt))} {formatHHMM(r.updatedAt)}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <div className="hpw-empty">暂无此类归档报告</div>
              )}
            </div>

            <div className="hpw-rollup-shortcuts">
              <button
                type="button"
                className="hpw-rollup-btn"
                onClick={() => void openGenerateDrawer('week')}
              >
                <span>⚡ 聚合周报</span>
                <span>汇总本周日报</span>
              </button>
              <button
                type="button"
                className="hpw-rollup-btn"
                onClick={() => void openGenerateDrawer('month')}
              >
                <span>📅 聚合月报</span>
                <span>汇总周报/日报</span>
              </button>
              <button
                type="button"
                className="hpw-rollup-btn"
                onClick={() => void openGenerateDrawer('quarter')}
              >
                <span>🏆 季/年报</span>
                <span>逐级向上汇总</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* 报告抽屉 */}
      <ReportDrawer
        open={drawerOpen}
        period={drawerPeriod}
        settings={data.settings}
        viewingRecord={viewingRecord}
        generated={generatedReport}
        existingSamePeriod={existingSamePeriod}
        onClose={() => setDrawerOpen(false)}
        onSwitchPeriod={(p) => void openGenerateDrawer(p)}
        onReaggregate={() => {
          void openGenerateDrawer(drawerPeriod);
          showToast(`已重新聚合${PERIOD_LABELS[drawerPeriod]}`);
        }}
        onSaveArchive={async (markdown) => {
          const title = viewingRecord?.title ?? generatedReport?.title ?? '';
          const periodKey =
            viewingRecord?.periodKey ?? generatedReport?.periodKey ?? '';
          const rangeStart =
            viewingRecord?.rangeStart ??
            generatedReport?.rangeStart ??
            new Date().toISOString();
          const rangeEnd = new Date().toISOString();
          const sourceReportIds =
            viewingRecord?.sourceReportIds ??
            generatedReport?.sourceReports.map((r) => r.id) ??
            [];
          const sourceTaskIds =
            viewingRecord?.sourceTaskIds ??
            generatedReport?.allCoveredTaskIds ??
            [];

          const { report } = await api.saveReportArchive({
            id: viewingRecord?.id,
            period: drawerPeriod,
            periodKey,
            title,
            rangeStart,
            rangeEnd,
            markdown,
            sourceReportIds,
            sourceTaskIds,
          });
          setViewingRecord(report);
          setAnimNewArchiveId(report.id);
          window.setTimeout(() => setAnimNewArchiveId(null), 500);
          await loadState(true);
          showToast(`已保存归档「${report.title}」`);
        }}
        onDeleteArchive={async (id) => {
          await api.deleteReportArchive(id);
          setDrawerOpen(false);
          await loadState(true);
          showToast('已移除报告归档');
        }}
        onToast={(msg) => showToast(msg)}
      />

      {/* 弹窗 */}
      {showNewProjModal ? (
        <NewProjectModal
          initialName={newProjPreset?.name}
          initialRepoPath={newProjPreset?.repoPath}
          dropNotice={newProjPreset?.dropNotice}
          onClose={() => {
            setShowNewProjModal(false);
            setNewProjPreset(null);
          }}
          onPickDirectory={pickSystemDirectory}
          onCreate={async (name, repoPath) => {
            const { project } = await api.createProject({ name, repoPath });
            setData((prev) => ({ ...prev, projects: [...prev.projects, project] }));
            setSelectedProjectId(project.id);
            setAnimNewProjId(project.id);
            window.setTimeout(() => setAnimNewProjId(null), 500);
            stripRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
            showToast(`已创建项目「${project.name}」`);
            if (project.repoPath) {
              void probeAndPromptGitImport(project);
            }
          }}
        />
      ) : null}

      {pendingRename ? (
        <RenameProjectConfirmModal
          oldName={pendingRename.project.name}
          newName={pendingRename.newName}
          taskCount={pendingRename.taskCount}
          onClose={() => setPendingRename(null)}
          onConfirm={async (syncTaskProjectName) => {
            try {
              await executeRenameProject(
                pendingRename.project,
                pendingRename.newName,
                syncTaskProjectName,
              );
            } catch (err) {
              showToast(err instanceof Error ? err.message : '修改项目名称失败');
            }
          }}
        />
      ) : null}

      {deletingProject ? (
        <DeleteProjectModal
          projectName={deletingProject.name}
          todoCount={
            data.tasks.filter((t) => t.projectId === deletingProject.id && !t.done).length
          }
          doneCount={
            data.tasks.filter((t) => t.projectId === deletingProject.id && t.done).length
          }
          onClose={() => setDeletingProject(null)}
          onConfirm={async (deleteTasks) => {
            await handleConfirmDeleteProject(deletingProject, deleteTasks);
          }}
        />
      ) : null}

      {gitImportTarget ? (
        <GitCommitImportModal
          project={gitImportTarget.project}
          categories={data.categories}
          existingCommitHashes={
            new Set(
              data.tasks
                .filter(
                  (t) =>
                    t.projectId === gitImportTarget.project.id && Boolean(t.sourceCommitHash),
                )
                .map((t) => t.sourceCommitHash!),
            )
          }
          initialCommits={gitImportTarget.initialCommits}
          initialAuthor={gitImportTarget.initialAuthor}
          defaultOnlyMine={data.settings?.gitDefaultOnlyMine ?? true}
          defaultCleanPrefix={data.settings?.gitDefaultCleanPrefix ?? true}
          onClose={() => setGitImportTarget(null)}
          onImported={(tasks, importedCount) => {
            if (tasks.length > 0) {
              setData((prev) => ({ ...prev, tasks: [...tasks, ...prev.tasks] }));
              triggerKpiBump();
            }
            showToast(`已从 Git 仓库导入 ${importedCount} 条已完成任务`);
          }}
          onToast={(msg) => showToast(msg)}
        />
      ) : null}

      {settingsOpen ? (
        <SettingsModal
          initialTab={settingsInitialTab}
          settings={data.settings ?? {}}
          themeMode={themeMode}
          themeColor={themeColor}
          categories={data.categories}
          defaultAiModel={data.defaultAiModel}
          availableAiModels={data.availableAiModels}
          onClose={(saved) => {
            setSettingsOpen(false);
            // 仅在取消关闭时恢复已保存的配色，保存成功时不覆盖新配色
            if (!saved) {
              const savedColor = data.settings?.themeColor ?? readStoredThemeColor();
              setThemeColor(savedColor);
            }
          }}
          onChangeThemeMode={(mode) => {
            setThemeMode(mode);
            try {
              localStorage.setItem(THEME_STORAGE_KEY, mode);
            } catch {
              // ignore
            }
          }}
          onChangeThemeColor={(color) => {
            setThemeColor(color);
          }}
          onSaveSettings={async (nextSettings: WorkspaceSettings) => {
            const prevSidebarTitle = (data.settings?.sidebarTitle ?? '').trim();
            const { settings: saved } = await api.saveSettings(nextSettings);
            syncSidebarTitleStorage(saved.sidebarTitle);
            if (saved.themeColor) {
              setThemeColor(saved.themeColor);
              syncThemeColorStorage(saved.themeColor);
            }
            setData((prev) => ({ ...prev, settings: saved }));
            if (typeof saved.defaultShowDoneProjects === 'boolean') {
              setShowDoneProjects(saved.defaultShowDoneProjects);
            }
            if (typeof saved.defaultShowTodayDone === 'boolean') {
              setShowTodayDone(saved.defaultShowTodayDone);
            }
            if (typeof saved.defaultShowEarlierDone === 'boolean') {
              setShowEarlierDone(saved.defaultShowEarlierDone);
            }
            if (typeof saved.defaultShowTaskNotes === 'boolean') {
              setShowTaskNotes(saved.defaultShowTaskNotes);
            }
            if (saved.defaultReportPeriod) {
              setDrawerPeriod(saved.defaultReportPeriod);
            }
            const nextSidebarTitle = (saved.sidebarTitle ?? '').trim();
            if (prevSidebarTitle !== nextSidebarTitle) {
              showToast('设置已保存（侧边栏名称如未即时刷新，请刷新页面生效）');
            } else {
              showToast('系统设置已保存');
            }
          }}
          onSaveCategories={async (next) => {
            const { categories } = await api.saveCategories(next);
            setData((prev) => ({ ...prev, categories }));
          }}
          onToast={(msg) => showToast(msg)}
        />
      ) : null}

      {/* Toast */}
      <div className={`hpw-toast ${toast ? 'is-visible' : ''}`} role="status">
        <span>{toast?.message ?? ''}</span>
        {toast?.actionLabel && toast.onAction ? (
          <button
            type="button"
            className="hpw-toast-action"
            onClick={() => {
              toast.onAction?.();
              setToast(null);
            }}
          >
            {toast.actionLabel}
          </button>
        ) : null}
      </div>
    </div>
  );
};

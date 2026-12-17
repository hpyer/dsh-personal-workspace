import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { ensureStylesInjected } from '../styles';
import type {
  GeneratedReport,
  Project,
  ProjectStatus,
  ReportPeriod,
  ReportRecord,
  Task,
  ThemeMode,
  WorkspaceState,
} from '../types';
import {
  formatHHMM,
  formatYMD,
  getGreeting,
  getStartOfWeek,
  isSameDay,
  isTodayIso,
  PERIOD_LABELS,
  STATUS_COLOR_MAP,
} from '../utils';
import { HpwSelect } from './HpwSelect';
import { CategoryModal, NewProjectModal } from './Modals';
import { ReportDrawer } from './ReportDrawer';

const THEME_STORAGE_KEY = 'hpw-theme-mode';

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

  const [data, setData] = useState<WorkspaceState>({
    categories: [],
    projects: [],
    tasks: [],
    reports: [],
  });
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // 主题模式（默认跟随系统）
  const [themeMode, setThemeMode] = useState<ThemeMode>(readStoredThemeMode);
  const [systemDark, setSystemDark] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : true,
  );

  // 选择与筛选状态
  const [selectedProjectId, setSelectedProjectId] = useState<string>('ALL');
  const [showDoneProjects, setShowDoneProjects] = useState(false);
  const [showTodayDone, setShowTodayDone] = useState(true);
  const [showEarlierDone, setShowEarlierDone] = useState(false);
  const [archiveFilter, setArchiveFilter] = useState<'all' | 'day' | 'week' | 'higher'>('all');

  // 快速录入状态
  const [quickTitle, setQuickTitle] = useState('');
  const [quickProjectId, setQuickProjectId] = useState<string>('');
  const [quickCategory, setQuickCategory] = useState<string>('');
  const quickInputRef = useRef<HTMLInputElement | null>(null);

  // 弹窗与抽屉状态
  const [showNewProjModal, setShowNewProjModal] = useState(false);
  const [showCatModal, setShowCatModal] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerPeriod, setDrawerPeriod] = useState<ReportPeriod>('day');
  const [viewingRecord, setViewingRecord] = useState<ReportRecord | null>(null);
  const [generatedReport, setGeneratedReport] = useState<GeneratedReport | null>(null);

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
      setData(next);
      setErrorBanner(null);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : '加载工作台数据失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState(false);
    const onFocus = () => void loadState(true);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [loadState]);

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
      tipEl.classList.add('is-visible');

      const rect = target.getBoundingClientRect();
      const tipRect = tipEl.getBoundingClientRect();
      let top = rect.top - tipRect.height - 8;
      if (top < 8) top = rect.bottom + 8;
      let left = rect.left + rect.width / 2 - tipRect.width / 2;
      if (left < 8) left = 8;
      if (left + tipRect.width > window.innerWidth - 8) {
        left = window.innerWidth - tipRect.width - 8;
      }
      tipEl.style.top = `${top}px`;
      tipEl.style.left = `${left}px`;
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
    themeMode === 'system' ? (systemDark ? 'dark' : 'light') : themeMode;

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
      setShowNewProjModal(true);
      return;
    }
    try {
      const { task } = await api.addTask({
        projectId: targetProjId,
        title,
        category: quickCategory || undefined,
      });
      setQuickTitle('');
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
    const startMs = getStartOfWeek(new Date()).getTime();
    return data.tasks.filter(
      (t) => t.done && t.completedAt && new Date(t.completedAt).getTime() >= startMs,
    );
  }, [data.tasks]);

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
    const timeStr =
      t.done && t.completedAt
        ? `完成 ${formatHHMM(t.completedAt)}`
        : formatHHMM(t.createdAt);
    const catColor = getCategoryColor(t.category);
    const animClass = [
      animNewTaskId === t.id ? 'is-anim-task-enter' : '',
      animDoneTaskId === t.id ? 'is-anim-task-done' : '',
      animCompletingId === t.id ? 'is-anim-completing' : '',
      animExitingId === t.id ? 'is-anim-exit' : '',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <div
        key={t.id}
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
          <span className="hpw-task-title">{t.title}</span>
          {t.category ? (
            <span
              className="hpw-cat-badge"
              style={{
                background: `${catColor}20`,
                color: catColor,
                borderColor: `${catColor}40`,
              }}
            >
              {t.category}
            </span>
          ) : null}
          {selectedProjectId === 'ALL' && proj ? (
            <span className="hpw-proj-tag">{proj.name}</span>
          ) : null}
        </div>
        <div className="hpw-task-right">
          <span className="hpw-task-time">{timeStr}</span>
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
    );
  };

  const activePeriodKey =
    viewingRecord?.periodKey ?? generatedReport?.periodKey ?? '';
  const existingSamePeriod = data.reports.some(
    (r) => r.period === drawerPeriod && r.periodKey === activePeriodKey,
  );

  return (
    <div ref={shellRef} className="hpw-shell" data-hpw-theme={resolvedTheme}>
      <div ref={tooltipRef} className="hpw-tooltip" role="tooltip" />

      <div className="hpw-viewport">
        {/* 英雄顶栏 */}
        <header className="hpw-hero">
          <h1 className="hpw-hero-title">
            <span>{getGreeting(now)}</span>
            <span className="hpw-hero-date">
              {now.getFullYear()}年{now.getMonth() + 1}月{now.getDate()}日{' '}
              {weekdays[now.getDay()]}
            </span>
          </h1>
          <div className="hpw-hero-actions">
            <HpwSelect
              value={themeMode}
              align="right"
              tip="切换主题模式（已自动记住你的偏好）"
              options={[
                { value: 'system', icon: '💻', label: '跟随系统' },
                { value: 'light', icon: '☀️', label: '浅色模式' },
                { value: 'dark', icon: '🌙', label: '深色模式' },
              ]}
              onChange={(val) => {
                const mode = val as ThemeMode;
                setThemeMode(mode);
                try {
                  localStorage.setItem(THEME_STORAGE_KEY, mode);
                } catch {
                  // ignore
                }
              }}
            />
            <button
              type="button"
              className="hpw-btn"
              data-tip="同步最新数据"
              onClick={() => {
                void loadState(true);
                showToast('已同步最新数据');
              }}
            >
              ↻ 刷新
            </button>
            <button
              type="button"
              className="hpw-btn"
              data-tip="基于本周已归档日报自动聚合"
              onClick={() => void openGenerateDrawer('week')}
            >
              📊 聚合周报
            </button>
            <button
              type="button"
              className="hpw-btn hpw-btn-primary"
              data-tip="汇总今日 00:00 至当前时刻已完成任务"
              onClick={() => void openGenerateDrawer('day')}
            >
              ✨ 生成今日日报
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
                      className="hpw-bar-fill"
                      style={{
                        height: `${Math.max(12, Math.round((d.count / max7) * 100))}%`,
                      }}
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
                  全部项目 ({totalTodo})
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
                data-tip="创建一个新项目"
                onClick={() => setShowNewProjModal(true)}
              >
                + 新建项目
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
                onClick={() => setShowNewProjModal(true)}
              >
                还没有项目，点击此处或上方「+ 新建项目」开始你的个人工作台。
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
                <h2 className="hpw-panel-title">
                  {selectedProj ? selectedProj.name : '🎯 全部聚焦任务'}
                </h2>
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
                  <span style={{ fontSize: 11.5, color: 'var(--hpw-text-tertiary)' }}>
                    {data.projects.length} 个项目
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {selectedProj ? (
                  <button
                    type="button"
                    className="hpw-repo-chip"
                    data-tip={
                      selectedProj.repoPath
                        ? `当前绑定：${selectedProj.repoPath}（点击重新选择系统目录）`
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
                    }}
                  >
                    <span>📂</span>
                    <span>
                      {selectedProj.repoPath
                        ? selectedProj.repoPath
                        : '选择仓库目录'}
                    </span>
                  </button>
                ) : null}
                <button
                  type="button"
                  className="hpw-btn hpw-btn-sm"
                  data-tip="自定义增删改任务分类与配色"
                  onClick={() => setShowCatModal(true)}
                >
                  🏷️ 分类管理
                </button>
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
          onClose={() => setShowNewProjModal(false)}
          onPickDirectory={pickSystemDirectory}
          onCreate={async (name, repoPath) => {
            const { project } = await api.createProject({ name, repoPath });
            setData((prev) => ({ ...prev, projects: [...prev.projects, project] }));
            setSelectedProjectId(project.id);
            setAnimNewProjId(project.id);
            window.setTimeout(() => setAnimNewProjId(null), 500);
            stripRef.current?.scrollTo({ left: 0, behavior: 'smooth' });
            showToast(`已创建项目「${project.name}」`);
          }}
        />
      ) : null}

      {showCatModal ? (
        <CategoryModal
          categories={data.categories}
          onClose={() => setShowCatModal(false)}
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

import type {
  Project,
  ReportPeriod,
  ReportRecord,
  Task,
  WeekStartDay,
  WorkspaceData,
} from './types.js';

export const DEFAULT_WEEK_START_DAY: WeekStartDay = 1;

const PERIOD_LABELS: Record<ReportPeriod, string> = {
  day: '日报',
  week: '周报',
  month: '月报',
  quarter: '季报',
  half_year: '半年报',
  year: '年报',
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatYMD(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function formatHHMM(dateOrIso: Date | string): string {
  const d = typeof dateOrIso === 'string' ? new Date(dateOrIso) : dateOrIso;
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/**
 * 归一化周报起始日：非法或缺失时回退为周一（1）
 */
export function normalizeWeekStartDay(value?: number | null): WeekStartDay {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 7) return DEFAULT_WEEK_START_DAY;
  return n as WeekStartDay;
}

/**
 * 统一周期起始时刻（本地时区 00:00:00.000 -> 当前时刻）
 */
export function getStartOfPeriod(
  period: ReportPeriod,
  now: Date,
  weekStartDay: number = DEFAULT_WEEK_START_DAY,
): Date {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  if (period === 'day') return d;
  if (period === 'week') {
    const startDay = normalizeWeekStartDay(weekStartDay);
    // JS getDay(): 0=周日；统一转成 1=周一 … 7=周日
    const day = d.getDay() === 0 ? 7 : d.getDay();
    d.setDate(d.getDate() - ((day - startDay + 7) % 7));
    return d;
  }
  if (period === 'month') {
    d.setDate(1);
    return d;
  }
  if (period === 'quarter') {
    d.setMonth(Math.floor(d.getMonth() / 3) * 3, 1);
    return d;
  }
  if (period === 'half_year') {
    d.setMonth(d.getMonth() < 6 ? 0 : 6, 1);
    return d;
  }
  d.setMonth(0, 1);
  return d;
}

export function getISOWeekKey(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${pad2(weekNo)}`;
}

/**
 * 计算周报 periodKey：
 * 取「周起始日 + 3 天」所在的 ISO 周，保证任意起始日下同一自然周期 key 稳定，
 * 且默认周一场景与历史已归档的 key 完全一致。
 */
export function getWeekPeriodKey(
  date: Date,
  weekStartDay: number = DEFAULT_WEEK_START_DAY,
): string {
  const mid = getStartOfPeriod('week', date, weekStartDay);
  mid.setDate(mid.getDate() + 3);
  return getISOWeekKey(mid);
}

export function getPeriodKey(
  period: ReportPeriod,
  date: Date,
  weekStartDay: number = DEFAULT_WEEK_START_DAY,
): string {
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  if (period === 'day') return formatYMD(date);
  if (period === 'week') return getWeekPeriodKey(date, weekStartDay);
  if (period === 'month') return `${y}-${m}`;
  if (period === 'quarter') return `${y}-Q${Math.floor(date.getMonth() / 3) + 1}`;
  if (period === 'half_year') return `${y}-${date.getMonth() < 6 ? 'H1' : 'H2'}`;
  return String(y);
}

function extractBodyWithoutHeader(markdown: string): string {
  return markdown
    .replace(/^#\s+.*\n?/m, '')
    .replace(/^>\s+.*\n?/gm, '')
    .trim();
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

/**
 * 无状态报告聚合引擎：支持日报直接统计，以及周/月/季/半年/年报基于已归档下级报告逐级聚合 + 补漏
 */
export function generateReport(
  data: WorkspaceData,
  period: ReportPeriod = 'day',
  now: Date = new Date(),
  weekStartDay?: number,
): GeneratedReport {
  const startDay = normalizeWeekStartDay(weekStartDay ?? data.settings?.weekStartDay);
  const start = getStartOfPeriod(period, now, startDay);
  const startMs = start.getTime();
  const endMs = now.getTime();
  const periodKey = getPeriodKey(period, now, startDay);
  const title = `工作${PERIOD_LABELS[period]}（${periodKey}）`;

  const projectMap = new Map<string, Project>();
  for (const p of data.projects) {
    projectMap.set(p.id, p);
  }

  const activeReports = data.reports.filter((r) => {
    if (r.archivedAt) return false;
    const rEnd = new Date(r.rangeEnd).getTime();
    return rEnd >= startMs && rEnd <= endMs;
  });

  let selectedReports: ReportRecord[] = [];
  if (period === 'week') {
    selectedReports = activeReports.filter((r) => r.period === 'day');
  } else if (period === 'month') {
    selectedReports = [
      ...activeReports.filter((r) => r.period === 'week'),
      ...activeReports.filter((r) => r.period === 'day'),
    ];
  } else if (period === 'quarter') {
    const months = activeReports.filter((r) => r.period === 'month');
    const weeks = activeReports.filter((r) => r.period === 'week');
    const days = activeReports.filter((r) => r.period === 'day');
    selectedReports = months.length > 0 ? [...months, ...weeks] : [...weeks, ...days];
  } else if (period === 'half_year' || period === 'year') {
    const higher = activeReports.filter((r) =>
      r.period === 'month' || r.period === 'quarter' || r.period === 'half_year',
    );
    selectedReports =
      higher.length > 0
        ? higher
        : activeReports.filter((r) => r.period === 'week' || r.period === 'day');
  }

  selectedReports.sort(
    (a, b) => new Date(a.rangeStart).getTime() - new Date(b.rangeStart).getTime(),
  );

  const coveredTaskIds = new Set<string>();
  for (const r of selectedReports) {
    for (const id of r.sourceTaskIds ?? []) {
      coveredTaskIds.add(id);
    }
  }

  const inRangeTasks = data.tasks
    .filter((t) => {
      if (t.deletedAt || !t.done || !t.completedAt) return false;
      const ts = new Date(t.completedAt).getTime();
      return ts >= startMs && ts <= endMs;
    })
    .sort(
      (a, b) =>
        new Date(a.completedAt!).getTime() - new Date(b.completedAt!).getTime(),
    );

  const supplementTasks =
    period === 'day'
      ? inRangeTasks
      : inRangeTasks.filter((t) => !coveredTaskIds.has(t.id));

  const rangeText = `${formatYMD(start)} 00:00 ~ ${formatYMD(now)} ${formatHHMM(now)}`;
  const lines: string[] = [`# ${title}`, ''];

  if (period === 'day') {
    lines.push(`> 统计范围：${rangeText}（共完成 ${supplementTasks.length} 项）`, '');
  } else {
    const summaryParts: string[] = [];
    if (selectedReports.length > 0) {
      summaryParts.push(`引用 ${selectedReports.length} 份已归档下级报告`);
    }
    if (supplementTasks.length > 0) {
      summaryParts.push(`自动补充 ${supplementTasks.length} 条未归档完成任务`);
    }
    lines.push(
      `> 统计范围：${rangeText}${summaryParts.length ? ` · ${summaryParts.join(' + ')}` : ''}`,
      '',
    );
  }

  if (selectedReports.length > 0) {
    lines.push('## 已归档阶段报告汇总', '');
    for (const r of selectedReports) {
      const body = extractBodyWithoutHeader(r.markdown);
      lines.push(`### ${r.title}`, body || '- （无正文）', '');
    }
  }

  if (supplementTasks.length > 0) {
    if (period !== 'day') {
      lines.push('## 新增已完成任务（尚未归档至下级报告）', '');
    }
    const grouped = new Map<string, Task[]>();
    for (const t of supplementTasks) {
      const projName = t.projectName || projectMap.get(t.projectId)?.name || '未分类项目';
      const list = grouped.get(projName) ?? [];
      list.push(t);
      grouped.set(projName, list);
    }

    for (const [projName, items] of grouped.entries()) {
      lines.push(`${period === 'day' ? '##' : '###'} ${projName}`);
      for (const item of items) {
        const catPrefix = item.category ? `[${item.category}] ` : '';
        lines.push(`- [x] ${catPrefix}${item.title}`);
      }
      lines.push('');
    }
  }

  if (selectedReports.length === 0 && supplementTasks.length === 0) {
    lines.push('本周期暂无已完成任务或已归档报告。', '');
  }

  return {
    period,
    periodKey,
    title,
    rangeStart: start.toISOString(),
    rangeEnd: now.toISOString(),
    markdown: `${lines.join('\n').trim()}\n`,
    sourceReports: selectedReports,
    supplementTasks,
    allCoveredTaskIds: Array.from(
      new Set([...coveredTaskIds, ...supplementTasks.map((t) => t.id)]),
    ),
  };
}

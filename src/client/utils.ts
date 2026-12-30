import type {
  AiOptimizeStyle,
  ReportPeriod,
  WeekStartDay,
  WorkspaceSettings,
} from './types';

export const PERIOD_LABELS: Record<ReportPeriod, string> = {
  day: '日报',
  week: '周报',
  month: '月报',
  quarter: '季报',
  half_year: '半年报',
  year: '年报',
};

export const AI_STYLE_LABELS: Record<AiOptimizeStyle, string> = {
  balanced: '均衡清晰',
  concise: '极致精简',
  detailed: '详实完整',
  executive: '汇报导向',
};

export const AI_STYLE_OPTIONS: Array<{ value: AiOptimizeStyle; label: string }> = [
  { value: 'balanced', label: '均衡清晰' },
  { value: 'concise', label: '极致精简' },
  { value: 'detailed', label: '详实完整' },
  { value: 'executive', label: '汇报导向' },
];

export const DEFAULT_WEEK_START_DAY: WeekStartDay = 1;

export const WEEK_START_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '1', label: '周一' },
  { value: '2', label: '周二' },
  { value: '3', label: '周三' },
  { value: '4', label: '周四' },
  { value: '5', label: '周五' },
  { value: '6', label: '周六' },
  { value: '7', label: '周日' },
];

export function normalizeWeekStartDay(value?: number | null): WeekStartDay {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(n) || n < 1 || n > 7) return DEFAULT_WEEK_START_DAY;
  return n as WeekStartDay;
}

export function resolvePeriodAiStyle(
  settings: WorkspaceSettings | undefined,
  period: ReportPeriod,
): AiOptimizeStyle {
  return settings?.aiPeriodStyles?.[period] ?? settings?.aiOptimizeStyle ?? 'balanced';
}

export const CAT_PALETTE = [
  '#6366f1',
  '#06b6d4',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
];

function hslToHex(h: number, s: number, l: number): string {
  const sNorm = s / 100;
  const lNorm = l / 100;
  const c = (1 - Math.abs(2 * lNorm - 1)) * sNorm;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = lNorm - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (v: number) =>
    Math.round((v + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * 为新增分类挑选随机默认颜色：
 * 优先从预设色板中随机选择尚未使用过的颜色；若色板已全部使用，则随机生成饱和度/明度协调的 Hex 颜色。
 */
export function pickRandomCategoryColor(usedColors: readonly string[] = []): string {
  const usedSet = new Set(usedColors.map((c) => c.trim().toLowerCase()));
  const unusedPreset = CAT_PALETTE.filter((c) => !usedSet.has(c.toLowerCase()));
  if (unusedPreset.length > 0) {
    return unusedPreset[Math.floor(Math.random() * unusedPreset.length)];
  }
  const hue = Math.floor(Math.random() * 360);
  const sat = 64 + Math.floor(Math.random() * 16); // 64% - 79%
  const light = 50 + Math.floor(Math.random() * 10); // 50% - 59%
  return hslToHex(hue, sat, light);
}

export const STATUS_COLOR_MAP: Record<string, string> = {
  active: 'var(--hpw-success)',
  paused: 'var(--hpw-warning)',
  done: 'var(--hpw-text-tertiary)',
};

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatYMD(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function formatHHMM(dateOrIso: Date | string): string {
  const d = typeof dateOrIso === 'string' ? new Date(dateOrIso) : dateOrIso;
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function formatShortDateTime(dateOrIso: Date | string): string {
  const d = typeof dateOrIso === 'string' ? new Date(dateOrIso) : dateOrIso;
  if (isSameDay(d, new Date())) return formatHHMM(d);
  return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${formatHHMM(d)}`;
}

export function formatFullDateTime(dateOrIso: Date | string): string {
  const d = typeof dateOrIso === 'string' ? new Date(dateOrIso) : dateOrIso;
  return `${formatYMD(d)} ${formatHHMM(d)}`;
}

export function formatDateTimeLocal(dateOrIso: Date | string): string {
  const d = typeof dateOrIso === 'string' ? new Date(dateOrIso) : dateOrIso;
  if (Number.isNaN(d.getTime())) return '';
  return `${formatYMD(d)}T${formatHHMM(d)}`;
}

/**
 * 计算任务耗时（毫秒）。
 * 对于未完成任务、Git 批量导入任务（sourceCommitHash 存在）或创建时间与完成时间一致的任务，返回 null 以在耗时统计中忽略。
 */
export function getTaskDurationMs(task: {
  done: boolean;
  createdAt: string;
  completedAt?: string;
  sourceCommitHash?: string;
}): number | null {
  if (!task.done || !task.completedAt) return null;
  if (task.sourceCommitHash || task.createdAt === task.completedAt) return null;
  const start = new Date(task.createdAt).getTime();
  const end = new Date(task.completedAt).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return null;
  return end - start;
}

export function formatDuration(ms: number): string {
  const totalMinutes = Math.floor(ms / 60000);
  if (totalMinutes < 1) return '不足 1 分钟';
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const mins = totalMinutes % 60;
  if (days > 0) return hours > 0 ? `${days} 天 ${hours} 小时` : `${days} 天`;
  if (hours > 0) return mins > 0 ? `${hours} 小时 ${mins} 分` : `${hours} 小时`;
  return `${mins} 分钟`;
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function isTodayIso(iso?: string): boolean {
  return iso ? isSameDay(new Date(iso), new Date()) : false;
}

export function getStartOfWeek(
  now: Date,
  weekStartDay: number = DEFAULT_WEEK_START_DAY,
): Date {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay() === 0 ? 7 : d.getDay();
  const startDay = normalizeWeekStartDay(weekStartDay);
  d.setDate(d.getDate() - ((day - startDay + 7) % 7));
  return d;
}

export function getGreeting(now: Date = new Date(), userName?: string): string {
  const h = now.getHours();
  const name = (userName ?? '').trim();
  const suffix = name ? `，${name}` : '';
  if (h < 6) return `夜深了${suffix}，早点休息，别太拼啦`;
  if (h < 9) return `早上好${suffix}，新的一天，元气满满`;
  if (h < 12) return `上午好${suffix}，专注推进今天的核心目标`;
  if (h < 14) return `中午好${suffix}，记得好好吃饭、小憩片刻`;
  if (h < 18) return `下午好${suffix}，稳步向前，保持好节奏`;
  if (h < 22) return `晚上好${suffix}，忙碌了一天，辛苦啦`;
  return `夜色已深${suffix}，收尾整理一下准备休息吧`;
}

export function getPathBasename(fullPath: string): string {
  const normalized = fullPath.replace(/[\\/]+$/, '');
  if (!normalized) return fullPath;
  const parts = normalized.split(/[\\/]/);
  return parts[parts.length - 1] || normalized;
}

export async function copyTextToClipboard(text: string): Promise<void> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // fall back to execCommand
    }
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand('copy');
  document.body.removeChild(textarea);
  if (!ok) {
    throw new Error('复制失败，请手动复制');
  }
}

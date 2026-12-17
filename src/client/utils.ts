import type { ReportPeriod } from './types';

export const PERIOD_LABELS: Record<ReportPeriod, string> = {
  day: '日报',
  week: '周报',
  month: '月报',
  quarter: '季报',
  half_year: '半年报',
  year: '年报',
};

export const CAT_PALETTE = [
  '#6366f1',
  '#06b6d4',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
];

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

export function getStartOfWeek(now: Date): Date {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? 6 : day - 1;
  d.setDate(d.getDate() - diff);
  return d;
}

export function getGreeting(now: Date = new Date()): string {
  const h = now.getHours();
  if (h < 6) return '夜深了，早点休息，别太拼啦';
  if (h < 9) return '早上好，新的一天，元气满满';
  if (h < 12) return '上午好，专注推进今天的核心目标';
  if (h < 14) return '中午好，记得好好吃饭、小憩片刻';
  if (h < 18) return '下午好，稳步向前，保持好节奏';
  if (h < 22) return '晚上好，忙碌了一天，辛苦啦';
  return '夜色已深，收尾整理一下准备休息吧';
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

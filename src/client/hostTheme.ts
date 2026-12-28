import { useSyncExternalStore } from 'react';

export type HostColorScheme = 'light' | 'dark';

interface ThemeSnapshotLike {
  active?: { colorScheme?: string } | null;
}

let hostScheme: HostColorScheme | undefined;
const listeners = new Set<() => void>();

function normalizeScheme(value: unknown): HostColorScheme | undefined {
  return value === 'light' || value === 'dark' ? value : undefined;
}

/**
 * 记录宿主 DSH 当前解析出的深浅色（`ctx.theme.getTheme().active.colorScheme`）。
 * 传入非快照值（如 undefined）表示宿主主题服务不可用，回退到系统偏好。
 */
export function setHostColorSchemeFromSnapshot(snapshot: unknown): void {
  const next = normalizeScheme((snapshot as ThemeSnapshotLike | undefined)?.active?.colorScheme);
  if (next === hostScheme) return;
  hostScheme = next;
  for (const listener of listeners) listener();
}

export function getHostColorScheme(): HostColorScheme | undefined {
  return hostScheme;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getServerSnapshot(): undefined {
  return undefined;
}

/** 面板主题在「跟随系统」时优先使用宿主已解析的深浅色。 */
export function useHostColorScheme(): HostColorScheme | undefined {
  return useSyncExternalStore(subscribe, getHostColorScheme, getServerSnapshot);
}

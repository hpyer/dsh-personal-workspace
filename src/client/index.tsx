import React from 'react';
import { Dashboard } from './components/Dashboard';

const PANEL_ID = 'hpyer-personal-workspace';
export const SIDEBAR_TITLE_STORAGE_KEY = 'hpw-sidebar-title';

function readCustomSidebarTitle(): string {
  try {
    return (localStorage.getItem(SIDEBAR_TITLE_STORAGE_KEY) ?? '').trim();
  } catch {
    return '';
  }
}

interface LocaleService {
  t?: (key: string, fallback?: string) => string;
}

interface ClientContext {
  slots: {
    inject(
      slotName: string,
      callback: (...args: unknown[]) => unknown,
    ): (() => void) | void;
    register?: (
      options: Record<string, unknown>,
      component: React.ComponentType<Record<string, unknown>>,
    ) => (() => void) | void;
  };
  inject(deps: readonly string[], callback: (ctx: Record<string, unknown>) => void): void;
  effect(fn: () => (() => void) | void): void;
}

const SidebarIcon: React.FC = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <rect x="3" y="3" width="7" height="9" rx="1.5" />
    <rect x="14" y="3" width="7" height="5" rx="1.5" />
    <rect x="14" y="12" width="7" height="9" rx="1.5" />
    <rect x="3" y="16" width="7" height="5" rx="1.5" />
  </svg>
);

export const inject = ['slots'] as const;

export function apply(ctx: ClientContext): void {
  let localeService: LocaleService | undefined;

  ctx.inject(['locale'], (inner) => {
    localeService = inner.locale as LocaleService | undefined;
  });

  const getLabel = () =>
    readCustomSidebarTitle() ||
    (localeService?.t?.('sidebar.title', '我的工作台') ?? '我的工作台');

  ctx.effect(() => {
    const cleanups: Array<() => void> = [];

    const disposeSidebar = ctx.slots.inject('sidebar.panellist', () => {
      if (typeof ctx.slots.register === 'function') {
        return ctx.slots.register(
          {
            name: 'sidebar.panellist',
            id: PANEL_ID,
            order: 25,
            label: getLabel,
          },
          SidebarIcon,
        );
      }
      return <SidebarIcon />;
    });
    if (typeof disposeSidebar === 'function') cleanups.push(disposeSidebar);

    const disposeMain = ctx.slots.inject('main', () => {
      if (typeof ctx.slots.register === 'function') {
        return ctx.slots.register(
          {
            name: 'main',
            key: PANEL_ID,
          },
          () => <Dashboard />,
        );
      }
      return <Dashboard />;
    });
    if (typeof disposeMain === 'function') cleanups.push(disposeMain);

    return () => {
      for (const dispose of cleanups) {
        dispose();
      }
    };
  });
}

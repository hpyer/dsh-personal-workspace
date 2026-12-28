import React from 'react';
import { Dashboard } from './components/Dashboard';
import { setHostColorSchemeFromSnapshot } from './hostTheme';

const PANEL_ID = 'hpyer-personal-workspace';
const LOCALE_NAMESPACE = 'hpyer-personal-workspace';
const DEFAULT_SIDEBAR_LABEL = '我的工作台';
export const SIDEBAR_TITLE_STORAGE_KEY = 'hpw-sidebar-title';

function readCustomSidebarTitle(): string {
  try {
    return (localStorage.getItem(SIDEBAR_TITLE_STORAGE_KEY) ?? '').trim();
  } catch {
    return '';
  }
}

type Translate = (key: string, params?: Record<string, unknown>) => string;

interface LocaleService {
  register?: (ns: string, locale: string, dict: Record<string, string>) => (() => void) | void;
  bind?: (ns: string) => Translate;
}

interface ThemeService {
  getTheme?: () => unknown;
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
  on?: (name: string, listener: (...args: unknown[]) => void) => (() => void) | void;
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
  let translate: Translate | undefined;

  // 本地化：注册插件命名空间并绑定 t，侧边栏标题跟随 DSH 语言（旧版无 register/bind 时回退中文默认值）
  ctx.inject(['locale'], (inner) => {
    const locale = inner.locale as LocaleService | undefined;
    if (!locale || typeof locale.register !== 'function' || typeof locale.bind !== 'function') {
      return;
    }
    ctx.effect(() => {
      const disposers: Array<() => void> = [];
      const register = (localeId: string, dict: Record<string, string>) => {
        try {
          const dispose = locale.register!(LOCALE_NAMESPACE, localeId, dict);
          if (typeof dispose === 'function') disposers.push(dispose);
        } catch {
          // 命名空间已存在（HMR 或重复加载）时沿用已有词典，不影响面板挂载
        }
      };
      register('zh', { 'sidebar.title': '我的工作台' });
      register('en', { 'sidebar.title': 'Personal Workspace' });
      try {
        translate = locale.bind!(LOCALE_NAMESPACE);
      } catch {
        translate = undefined;
      }
      return () => {
        translate = undefined;
        for (const dispose of disposers) {
          if (typeof dispose === 'function') dispose();
        }
      };
    });
  });

  // 主题：读宿主解析后的深浅色，并跟随 theme/change 实时更新（面板「跟随系统」时优先使用）
  ctx.inject(['theme'], (inner) => {
    const theme = inner.theme as ThemeService | undefined;
    if (!theme || typeof theme.getTheme !== 'function') return;
    const readHostTheme = () => {
      try {
        setHostColorSchemeFromSnapshot(theme.getTheme!());
      } catch {
        setHostColorSchemeFromSnapshot(undefined);
      }
    };
    ctx.effect(() => {
      readHostTheme();
      let dispose: (() => void) | void;
      try {
        dispose = typeof ctx.on === 'function' ? ctx.on('theme/change', readHostTheme) : undefined;
      } catch {
        dispose = undefined;
      }
      return () => {
        if (typeof dispose === 'function') dispose();
        setHostColorSchemeFromSnapshot(undefined);
      };
    });
  });

  const getLabel = () => {
    const custom = readCustomSidebarTitle();
    if (custom) return custom;
    const localized = translate?.('sidebar.title');
    return localized && localized !== 'sidebar.title' ? localized : DEFAULT_SIDEBAR_LABEL;
  };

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

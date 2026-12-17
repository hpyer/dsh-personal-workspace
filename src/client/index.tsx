import React from 'react';
import { Dashboard } from './components/Dashboard';

const PANEL_ID = 'hpyer-personal-workspace';

interface ClientContext {
  slots: {
    inject(
      slotName: string,
      component: React.ComponentType<Record<string, unknown>>,
    ): (() => void) | void;
  };
  layout?: {
    selectPanel?: (id: string) => void;
    activePanel?: string;
  };
  locale?: {
    t?: (key: string, fallback?: string) => string;
  };
  effect(fn: () => (() => void) | void): void;
}

const SidebarEntry: React.FC<{ ctx: ClientContext }> = ({ ctx }) => {
  const isActive = ctx.layout?.activePanel === PANEL_ID;
  const label = ctx.locale?.t?.('sidebar.title', '我的工作台') ?? '我的工作台';

  return (
    <button
      type="button"
      onClick={() => ctx.layout?.selectPanel?.(PANEL_ID)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 9,
        width: '100%',
        padding: '8px 10px',
        border: 'none',
        borderRadius: 8,
        background: isActive
          ? 'var(--dsw-alias-bg-active, rgba(99, 102, 241, 0.16))'
          : 'transparent',
        color: isActive
          ? 'var(--dsw-alias-text-primary, inherit)'
          : 'var(--dsw-alias-text-secondary, inherit)',
        fontSize: 13,
        fontWeight: isActive ? 600 : 500,
        cursor: 'pointer',
        textAlign: 'left',
      }}
    >
      <svg
        width="15"
        height="15"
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
      <span>{label}</span>
    </button>
  );
};

export function apply(ctx: ClientContext): void {
  ctx.effect(() => {
    const cleanups: Array<() => void> = [];

    const disposeSidebar = ctx.slots.inject('sidebar.panellist', () => (
      <SidebarEntry ctx={ctx} />
    ));
    if (typeof disposeSidebar === 'function') cleanups.push(disposeSidebar);

    const disposeMain = ctx.slots.inject('main', () => {
      if (ctx.layout?.activePanel && ctx.layout.activePanel !== PANEL_ID) {
        return null;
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

const STYLE_ID = 'hpw-personal-workspace-styles';

const CSS_TEXT = `
.hpw-shell {
  --hpw-bg-primary: var(--dsw-alias-bg-base, #0d1017);
  --hpw-bg-secondary: var(--dsw-alias-bg-layer-1, #131824);
  --hpw-bg-card: var(--dsw-alias-bg-layer-1, rgba(20, 25, 38, 0.84));
  --hpw-bg-card-hover: var(--dsw-alias-bg-layer-2, rgba(28, 35, 54, 0.96));
  --hpw-bg-hover: rgba(148, 163, 184, 0.08);
  --hpw-bg-active: rgba(99, 102, 241, 0.16);
  --hpw-bg-elevated: var(--dsw-alias-bg-overlay, #141926);
  --hpw-text-primary: var(--dsw-alias-label-primary, #f1f5f9);
  --hpw-text-secondary: var(--dsw-alias-label-secondary, #94a3b8);
  --hpw-text-tertiary: color-mix(in srgb, var(--dsw-alias-label-secondary, #94a3b8) 76%, transparent);
  --hpw-border-primary: var(--dsw-alias-border-l1, rgba(148, 163, 184, 0.16));
  --hpw-border-strong: rgba(148, 163, 184, 0.34);
  --hpw-border-subtle: rgba(148, 163, 184, 0.09);
  --hpw-brand-primary: var(--dsw-alias-brand-primary, #6366f1);
  --hpw-brand-secondary: #22d3ee;
  --hpw-brand-hover: #818cf8;
  --hpw-brand-soft: rgba(99, 102, 241, 0.18);
  --hpw-success: #34d399;
  --hpw-success-soft: rgba(52, 211, 153, 0.15);
  --hpw-warning: #fbbf24;
  --hpw-warning-soft: rgba(251, 191, 36, 0.15);
  --hpw-danger: #f87171;
  --hpw-danger-soft: rgba(248, 113, 113, 0.15);
  --hpw-purple: #a78bfa;
  --hpw-purple-soft: rgba(167, 139, 250, 0.15);
  --hpw-shadow-sm: 0 2px 8px rgba(0, 0, 0, 0.22);
  --hpw-shadow-md: 0 18px 44px rgba(0, 0, 0, 0.48);
  --hpw-glow: 0 0 24px rgba(99, 102, 241, 0.22);
  --hpw-overlay: rgba(4, 6, 12, 0.62);
  --hpw-aurora: radial-gradient(60% 38% at 14% 0%, rgba(99, 102, 241, 0.20) 0%, transparent 70%),
                radial-gradient(45% 32% at 88% 4%, rgba(34, 211, 238, 0.14) 0%, transparent 72%);
  --hpw-add-bg: rgba(99, 102, 241, 0.14);
  --hpw-add-border: rgba(129, 140, 248, 0.48);
  --hpw-tooltip-bg: #1e2538;
  --hpw-tooltip-text: #f8fafc;
  --hpw-tooltip-border: rgba(148, 163, 184, 0.28);
  color-scheme: dark;
}

.hpw-shell[data-hpw-theme="light"] {
  --hpw-bg-primary: #f5f7fc;
  --hpw-bg-secondary: #ffffff;
  --hpw-bg-card: rgba(255, 255, 255, 0.92);
  --hpw-bg-card-hover: #ffffff;
  --hpw-bg-hover: rgba(15, 23, 42, 0.045);
  --hpw-bg-active: rgba(79, 70, 229, 0.10);
  --hpw-bg-elevated: #ffffff;
  --hpw-text-primary: #0f172a;
  --hpw-text-secondary: #475569;
  --hpw-text-tertiary: #94a3b8;
  --hpw-border-primary: rgba(15, 23, 42, 0.10);
  --hpw-border-strong: rgba(15, 23, 42, 0.22);
  --hpw-border-subtle: rgba(15, 23, 42, 0.06);
  --hpw-brand-primary: #4f46e5;
  --hpw-brand-secondary: #0891b2;
  --hpw-brand-hover: #4338ca;
  --hpw-brand-soft: rgba(79, 70, 229, 0.10);
  --hpw-success: #059669;
  --hpw-success-soft: rgba(5, 150, 105, 0.11);
  --hpw-warning: #d97706;
  --hpw-warning-soft: rgba(217, 119, 6, 0.11);
  --hpw-danger: #dc2626;
  --hpw-danger-soft: rgba(220, 38, 38, 0.10);
  --hpw-purple: #7c3aed;
  --hpw-purple-soft: rgba(124, 58, 237, 0.10);
  --hpw-shadow-sm: 0 2px 10px rgba(15, 23, 42, 0.045);
  --hpw-shadow-md: 0 18px 42px rgba(15, 23, 42, 0.16);
  --hpw-glow: 0 6px 20px rgba(79, 70, 229, 0.20);
  --hpw-overlay: rgba(15, 23, 42, 0.30);
  --hpw-aurora: radial-gradient(58% 36% at 12% 0%, rgba(99, 102, 241, 0.12) 0%, transparent 70%),
                radial-gradient(45% 30% at 88% 4%, rgba(6, 182, 212, 0.10) 0%, transparent 72%);
  --hpw-add-bg: rgba(79, 70, 229, 0.07);
  --hpw-add-border: rgba(79, 70, 229, 0.38);
  --hpw-tooltip-bg: #0f172a;
  --hpw-tooltip-text: #f8fafc;
  --hpw-tooltip-border: rgba(15, 23, 42, 0.2);
  color-scheme: light;
}

/*
 * 跟随宿主 DSH 主题（仅面板「跟随系统」时启用）：
 * 用 DSH 公共别名 token 覆盖中性色，品牌色与派生色仍走插件自己的深浅色调色板，
 * 这样宿主切换浅色/深色（含第三方主题）时面板表面、文字与描边同步变化。
 */
.hpw-shell[data-hpw-follow="host"] {
  --hpw-bg-primary: var(--dsw-alias-bg-base, #0d1017);
  --hpw-bg-secondary: var(--dsw-alias-bg-layer-1, #131824);
  --hpw-bg-card: var(--dsw-alias-bg-layer-1, rgba(20, 25, 38, 0.84));
  --hpw-bg-card-hover: var(--dsw-alias-bg-layer-2, rgba(28, 35, 54, 0.96));
  --hpw-bg-elevated: var(--dsw-alias-bg-overlay, #141926);
  --hpw-text-primary: var(--dsw-alias-label-primary, #f1f5f9);
  --hpw-text-secondary: var(--dsw-alias-label-secondary, #94a3b8);
  --hpw-text-tertiary: color-mix(in srgb, var(--dsw-alias-label-secondary, #94a3b8) 76%, transparent);
  --hpw-border-primary: var(--dsw-alias-border-l1, rgba(148, 163, 184, 0.16));
  --hpw-border-strong: var(--dsw-alias-border-l2, rgba(148, 163, 184, 0.34));
}

/* 主题配色预设（深色 + 浅色双模式适配） */
.hpw-shell[data-hpw-accent="ocean"] {
  --hpw-brand-primary: #3b82f6;
  --hpw-brand-secondary: #38bdf8;
  --hpw-brand-hover: #60a5fa;
  --hpw-brand-soft: rgba(59, 130, 246, 0.18);
  --hpw-bg-active: rgba(59, 130, 246, 0.16);
  --hpw-glow: 0 0 24px rgba(59, 130, 246, 0.24);
  --hpw-aurora: radial-gradient(60% 38% at 14% 0%, rgba(59, 130, 246, 0.22) 0%, transparent 70%),
                radial-gradient(45% 32% at 88% 4%, rgba(56, 189, 248, 0.15) 0%, transparent 72%);
  --hpw-add-bg: rgba(59, 130, 246, 0.14);
  --hpw-add-border: rgba(96, 165, 250, 0.48);
}
.hpw-shell[data-hpw-theme="light"][data-hpw-accent="ocean"] {
  --hpw-brand-primary: #2563eb;
  --hpw-brand-secondary: #0284c7;
  --hpw-brand-hover: #1d4ed8;
  --hpw-brand-soft: rgba(37, 99, 235, 0.10);
  --hpw-bg-active: rgba(37, 99, 235, 0.10);
  --hpw-glow: 0 6px 20px rgba(37, 99, 235, 0.20);
  --hpw-aurora: radial-gradient(58% 36% at 12% 0%, rgba(37, 99, 235, 0.12) 0%, transparent 70%),
                radial-gradient(45% 30% at 88% 4%, rgba(2, 132, 199, 0.10) 0%, transparent 72%);
  --hpw-add-bg: rgba(37, 99, 235, 0.07);
  --hpw-add-border: rgba(37, 99, 235, 0.38);
}

.hpw-shell[data-hpw-accent="emerald"] {
  --hpw-brand-primary: #10b981;
  --hpw-brand-secondary: #2dd4bf;
  --hpw-brand-hover: #34d399;
  --hpw-brand-soft: rgba(16, 185, 129, 0.18);
  --hpw-bg-active: rgba(16, 185, 129, 0.16);
  --hpw-glow: 0 0 24px rgba(16, 185, 129, 0.22);
  --hpw-aurora: radial-gradient(60% 38% at 14% 0%, rgba(16, 185, 129, 0.20) 0%, transparent 70%),
                radial-gradient(45% 32% at 88% 4%, rgba(45, 212, 191, 0.14) 0%, transparent 72%);
  --hpw-add-bg: rgba(16, 185, 129, 0.14);
  --hpw-add-border: rgba(52, 211, 153, 0.48);
}
.hpw-shell[data-hpw-theme="light"][data-hpw-accent="emerald"] {
  --hpw-brand-primary: #059669;
  --hpw-brand-secondary: #0d9488;
  --hpw-brand-hover: #047857;
  --hpw-brand-soft: rgba(5, 150, 105, 0.10);
  --hpw-bg-active: rgba(5, 150, 105, 0.10);
  --hpw-glow: 0 6px 20px rgba(5, 150, 105, 0.20);
  --hpw-aurora: radial-gradient(58% 36% at 12% 0%, rgba(5, 150, 105, 0.12) 0%, transparent 70%),
                radial-gradient(45% 30% at 88% 4%, rgba(13, 148, 136, 0.10) 0%, transparent 72%);
  --hpw-add-bg: rgba(5, 150, 105, 0.07);
  --hpw-add-border: rgba(5, 150, 105, 0.38);
}

.hpw-shell[data-hpw-accent="amber"] {
  --hpw-brand-primary: #f59e0b;
  --hpw-brand-secondary: #fb923c;
  --hpw-brand-hover: #fbbf24;
  --hpw-brand-soft: rgba(245, 158, 11, 0.18);
  --hpw-bg-active: rgba(245, 158, 11, 0.16);
  --hpw-glow: 0 0 24px rgba(245, 158, 11, 0.22);
  --hpw-aurora: radial-gradient(60% 38% at 14% 0%, rgba(245, 158, 11, 0.18) 0%, transparent 70%),
                radial-gradient(45% 32% at 88% 4%, rgba(251, 146, 60, 0.14) 0%, transparent 72%);
  --hpw-add-bg: rgba(245, 158, 11, 0.14);
  --hpw-add-border: rgba(251, 191, 36, 0.48);
}
.hpw-shell[data-hpw-theme="light"][data-hpw-accent="amber"] {
  --hpw-brand-primary: #d97706;
  --hpw-brand-secondary: #ea580c;
  --hpw-brand-hover: #b45309;
  --hpw-brand-soft: rgba(217, 119, 6, 0.10);
  --hpw-bg-active: rgba(217, 119, 6, 0.10);
  --hpw-glow: 0 6px 20px rgba(217, 119, 6, 0.20);
  --hpw-aurora: radial-gradient(58% 36% at 12% 0%, rgba(217, 119, 6, 0.12) 0%, transparent 70%),
                radial-gradient(45% 30% at 88% 4%, rgba(234, 88, 12, 0.10) 0%, transparent 72%);
  --hpw-add-bg: rgba(217, 119, 6, 0.07);
  --hpw-add-border: rgba(217, 119, 6, 0.38);
}

.hpw-shell[data-hpw-accent="rose"] {
  --hpw-brand-primary: #f43f5e;
  --hpw-brand-secondary: #fb7185;
  --hpw-brand-hover: #fb7185;
  --hpw-brand-soft: rgba(244, 63, 94, 0.18);
  --hpw-bg-active: rgba(244, 63, 94, 0.16);
  --hpw-glow: 0 0 24px rgba(244, 63, 94, 0.22);
  --hpw-aurora: radial-gradient(60% 38% at 14% 0%, rgba(244, 63, 94, 0.18) 0%, transparent 70%),
                radial-gradient(45% 32% at 88% 4%, rgba(236, 72, 153, 0.14) 0%, transparent 72%);
  --hpw-add-bg: rgba(244, 63, 94, 0.14);
  --hpw-add-border: rgba(251, 113, 133, 0.48);
}
.hpw-shell[data-hpw-theme="light"][data-hpw-accent="rose"] {
  --hpw-brand-primary: #e11d48;
  --hpw-brand-secondary: #db2777;
  --hpw-brand-hover: #be123c;
  --hpw-brand-soft: rgba(225, 29, 72, 0.10);
  --hpw-bg-active: rgba(225, 29, 72, 0.10);
  --hpw-glow: 0 6px 20px rgba(225, 29, 72, 0.20);
  --hpw-aurora: radial-gradient(58% 36% at 12% 0%, rgba(225, 29, 72, 0.11) 0%, transparent 70%),
                radial-gradient(45% 30% at 88% 4%, rgba(219, 39, 119, 0.09) 0%, transparent 72%);
  --hpw-add-bg: rgba(225, 29, 72, 0.07);
  --hpw-add-border: rgba(225, 29, 72, 0.38);
}

.hpw-shell[data-hpw-accent="violet"] {
  --hpw-brand-primary: #8b5cf6;
  --hpw-brand-secondary: #c084fc;
  --hpw-brand-hover: #a78bfa;
  --hpw-brand-soft: rgba(139, 92, 246, 0.18);
  --hpw-bg-active: rgba(139, 92, 246, 0.16);
  --hpw-glow: 0 0 24px rgba(139, 92, 246, 0.24);
  --hpw-aurora: radial-gradient(60% 38% at 14% 0%, rgba(139, 92, 246, 0.22) 0%, transparent 70%),
                radial-gradient(45% 32% at 88% 4%, rgba(192, 132, 252, 0.15) 0%, transparent 72%);
  --hpw-add-bg: rgba(139, 92, 246, 0.14);
  --hpw-add-border: rgba(167, 139, 250, 0.48);
}
.hpw-shell[data-hpw-theme="light"][data-hpw-accent="violet"] {
  --hpw-brand-primary: #7c3aed;
  --hpw-brand-secondary: #9333ea;
  --hpw-brand-hover: #6d28d9;
  --hpw-brand-soft: rgba(124, 58, 237, 0.10);
  --hpw-bg-active: rgba(124, 58, 237, 0.10);
  --hpw-glow: 0 6px 20px rgba(124, 58, 237, 0.20);
  --hpw-aurora: radial-gradient(58% 36% at 12% 0%, rgba(124, 58, 237, 0.12) 0%, transparent 70%),
                radial-gradient(45% 30% at 88% 4%, rgba(147, 51, 234, 0.10) 0%, transparent 72%);
  --hpw-add-bg: rgba(124, 58, 237, 0.07);
  --hpw-add-border: rgba(124, 58, 237, 0.38);
}

.hpw-shell, .hpw-shell * { box-sizing: border-box; }

.hpw-shell {
  position: relative;
  flex: 1;
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  background-color: var(--hpw-bg-primary);
  background-image: var(--hpw-aurora);
  color: var(--hpw-text-primary);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  font-size: 14px;
  overflow: hidden;
  -webkit-font-smoothing: antialiased;
}

/* 统一 5px 极细滚动条 */
.hpw-project-strip::-webkit-scrollbar,
.hpw-panel-scroll::-webkit-scrollbar,
.hpw-select-menu::-webkit-scrollbar,
.hpw-modal-body::-webkit-scrollbar,
.hpw-drawer-content::-webkit-scrollbar,
.hpw-md-editor::-webkit-scrollbar {
  width: 5px;
  height: 5px;
}

.hpw-project-strip::-webkit-scrollbar-track,
.hpw-panel-scroll::-webkit-scrollbar-track,
.hpw-select-menu::-webkit-scrollbar-track,
.hpw-modal-body::-webkit-scrollbar-track,
.hpw-drawer-content::-webkit-scrollbar-track,
.hpw-md-editor::-webkit-scrollbar-track {
  background: transparent;
}

.hpw-project-strip::-webkit-scrollbar-thumb,
.hpw-panel-scroll::-webkit-scrollbar-thumb,
.hpw-select-menu::-webkit-scrollbar-thumb,
.hpw-modal-body::-webkit-scrollbar-thumb,
.hpw-drawer-content::-webkit-scrollbar-thumb,
.hpw-md-editor::-webkit-scrollbar-thumb {
  background: var(--hpw-border-strong);
  border-radius: 999px;
}

.hpw-project-strip::-webkit-scrollbar-thumb:hover,
.hpw-panel-scroll::-webkit-scrollbar-thumb:hover,
.hpw-select-menu::-webkit-scrollbar-thumb:hover,
.hpw-modal-body::-webkit-scrollbar-thumb:hover,
.hpw-drawer-content::-webkit-scrollbar-thumb:hover,
.hpw-md-editor::-webkit-scrollbar-thumb:hover {
  background: var(--hpw-text-tertiary);
}

.hpw-viewport {
  flex: 1;
  min-height: 0;
  padding: 16px 22px 18px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-width: 1380px;
  width: 100%;
  margin: 0 auto;
  overflow: hidden;
}

/* 按钮 */
.hpw-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  padding: 0 13px;
  border-radius: 8px;
  border: 1px solid var(--hpw-border-primary);
  background: var(--hpw-bg-card);
  color: var(--hpw-text-primary);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease, filter 0.15s ease;
  white-space: nowrap;
}

.hpw-btn:hover:not(:disabled) {
  border-color: var(--hpw-border-strong);
  background: var(--hpw-bg-card-hover);
}

.hpw-btn:disabled { opacity: 0.45; cursor: not-allowed; }

.hpw-btn-primary {
  border: 1px solid transparent;
  background: linear-gradient(135deg, var(--hpw-brand-primary), var(--hpw-brand-hover) 52%, var(--hpw-brand-secondary));
  color: #ffffff;
  font-weight: 600;
  box-shadow: var(--hpw-glow);
}

.hpw-btn-primary:hover:not(:disabled) {
  border-color: transparent;
  background: linear-gradient(135deg, var(--hpw-brand-hover), var(--hpw-brand-primary) 55%, var(--hpw-brand-secondary));
  color: #ffffff;
  filter: brightness(1.06);
  box-shadow: 0 4px 24px rgba(99, 102, 241, 0.36);
}

.hpw-btn-accent-soft {
  height: 28px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--hpw-add-border);
  background: var(--hpw-add-bg);
  color: var(--hpw-brand-hover);
  font-size: 12px;
  font-weight: 600;
}

.hpw-btn-accent-soft:hover:not(:disabled) {
  border-color: var(--hpw-brand-primary);
  background: var(--hpw-brand-soft);
  color: var(--hpw-text-primary);
}

.hpw-btn-ghost {
  border-color: transparent;
  background: transparent;
  color: var(--hpw-text-secondary);
}

.hpw-btn-ghost:hover:not(:disabled) {
  border-color: transparent;
  background: var(--hpw-bg-hover);
  color: var(--hpw-text-primary);
}

.hpw-btn-danger {
  border: 1px solid transparent;
  background: var(--hpw-danger);
  color: #ffffff;
  font-weight: 600;
}

.hpw-btn-danger:hover:not(:disabled) {
  border-color: transparent;
  background: var(--hpw-danger);
  color: #ffffff;
  filter: brightness(1.08);
}

.hpw-btn-danger-ghost {
  border-color: transparent;
  background: transparent;
  color: var(--hpw-text-tertiary);
}

.hpw-btn-danger-ghost:hover:not(:disabled) {
  border-color: transparent;
  background: var(--hpw-danger-soft);
  color: var(--hpw-danger);
}

.hpw-btn-sm { height: 26px; padding: 0 10px; font-size: 12px; border-radius: 7px; }
.hpw-btn-icon { width: 28px; height: 28px; padding: 0; }

/* 组合下拉按钮（AI 一键优化 / 重新优化） */
.hpw-split-btn {
  display: inline-flex;
  align-items: stretch;
  height: 26px;
  border-radius: 7px;
  border: 1px solid var(--hpw-border-primary);
  background: var(--hpw-bg-card);
  color: var(--hpw-text-primary);
  overflow: hidden;
  transition: border-color 0.14s ease, background 0.14s ease, box-shadow 0.14s ease;
}
.hpw-split-btn.is-accent {
  border-color: var(--hpw-add-border);
  background: var(--hpw-add-bg);
  color: var(--hpw-brand-hover);
}
.hpw-split-btn.is-accent:hover:not(.is-disabled),
.hpw-split-btn.is-accent.is-open {
  border-color: var(--hpw-brand-primary);
}
.hpw-split-btn.is-open {
  box-shadow: 0 0 0 2px var(--hpw-brand-soft);
}
.hpw-split-btn.is-disabled {
  opacity: 0.45;
}
.hpw-split-main {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 100%;
  padding: 0 9px;
  border: none;
  background: transparent;
  color: inherit;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.14s ease, color 0.14s ease;
}
.hpw-split-caret {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 100%;
  padding: 0;
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.14s ease, color 0.14s ease;
}
.hpw-split-caret svg {
  transition: transform 0.14s ease;
}
.hpw-split-btn.is-open .hpw-split-caret svg {
  transform: rotate(180deg);
}
.hpw-split-main:hover:not(:disabled),
.hpw-split-caret:hover:not(:disabled) {
  background: var(--hpw-brand-soft);
  color: var(--hpw-text-primary);
}
.hpw-split-main:disabled,
.hpw-split-caret:disabled {
  cursor: not-allowed;
}
.hpw-split-divider {
  width: 1px;
  align-self: stretch;
  margin: 4px 0;
  background: var(--hpw-add-border);
  opacity: 0.7;
  flex-shrink: 0;
}
.hpw-split-default-tag {
  font-size: 10px;
  font-weight: 600;
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--hpw-bg-hover);
  color: var(--hpw-text-tertiary);
  flex-shrink: 0;
}

/* 英雄顶栏 */
.hpw-hero {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.hpw-hero-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.02em;
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
}

.hpw-hero-date { font-size: 12.5px; font-weight: 500; color: var(--hpw-text-secondary); }
.hpw-hero-actions { display: flex; align-items: center; gap: 8px; }
.hpw-hero-actions .hpw-btn-icon { width: 32px; height: 32px; }

/* 卡片（不设置 backdrop-filter，避免为内部 position: fixed 浮层创建新包含块导致定位错位） */
.hpw-card {
  background: var(--hpw-bg-card);
  border: 1px solid var(--hpw-border-primary);
  border-radius: 13px;
  box-shadow: var(--hpw-shadow-sm);
  transition: border-color 0.16s ease, box-shadow 0.16s ease, background 0.16s ease;
}

/* KPI 四联卡 */
.hpw-kpi-grid {
  flex-shrink: 0;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.hpw-kpi-card {
  padding: 13px 16px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 8px;
  min-height: 106px;
}

.hpw-kpi-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.hpw-kpi-label { font-size: 12px; font-weight: 600; color: var(--hpw-text-secondary); }
.hpw-kpi-pill {
  font-size: 10.5px;
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--hpw-brand-soft);
  color: var(--hpw-brand-hover);
  font-weight: 600;
}
.hpw-kpi-pill.is-success { background: var(--hpw-success-soft); color: var(--hpw-success); }
.hpw-kpi-pill.is-purple  { background: var(--hpw-purple-soft); color: var(--hpw-purple); }
.hpw-kpi-main { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.hpw-kpi-num { font-size: 25px; font-weight: 700; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; line-height: 1.1; }
.hpw-kpi-sub { font-size: 11.5px; color: var(--hpw-text-tertiary); margin-top: 3px; }

.hpw-ring-wrap { position: relative; width: 50px; height: 50px; flex-shrink: 0; }
.hpw-ring-wrap svg { transform: rotate(-90deg); }
.hpw-ring-text { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; }

.hpw-bars { display: flex; align-items: flex-end; gap: 6px; height: 48px; }
.hpw-bar-col { flex: 1; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 4px; cursor: default; }
.hpw-bar-track { width: 100%; flex: 1; display: flex; align-items: flex-end; background: var(--hpw-bg-hover); border-radius: 4px; overflow: hidden; }
.hpw-bar-fill { width: 100%; border-radius: 4px; background: rgba(148, 163, 184, 0.38); transition: height 0.28s ease, opacity 0.2s ease; }
.hpw-bar-col.is-today .hpw-bar-fill { background: linear-gradient(180deg, var(--hpw-brand-secondary), var(--hpw-brand-primary)); }
.hpw-bar-fill.is-zero { height: 2px !important; opacity: 0.25; border-radius: 2px; }
.hpw-bar-day { font-size: 10px; color: var(--hpw-text-tertiary); }
.hpw-bar-col.is-today .hpw-bar-day { color: var(--hpw-brand-secondary); font-weight: 700; }

.hpw-mix-bar { display: flex; height: 9px; border-radius: 999px; overflow: hidden; background: var(--hpw-bg-hover); gap: 2px; }
.hpw-mix-seg { height: 100%; border-radius: 2px; transition: width 0.3s ease; }
.hpw-mix-legend { display: flex; flex-wrap: wrap; gap: 6px 10px; font-size: 11px; color: var(--hpw-text-secondary); }
.hpw-mix-item { display: inline-flex; align-items: center; gap: 4px; }
.hpw-mix-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }

/* 项目轨道 */
.hpw-project-section { flex-shrink: 0; display: flex; flex-direction: column; gap: 8px; }
.hpw-section-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.hpw-section-left { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.hpw-section-heading { font-size: 12.5px; font-weight: 700; color: var(--hpw-text-secondary); }
.hpw-section-right { display: flex; align-items: center; gap: 8px; }
.hpw-drag-hint { font-size: 11.5px; color: var(--hpw-text-tertiary); user-select: none; }

.hpw-proj-toolbar-group {
  display: inline-flex;
  align-items: center;
  padding: 2px;
  height: 28px;
  border-radius: 8px;
  background: var(--hpw-bg-card);
  border: 1px solid var(--hpw-border-primary);
  gap: 2px;
}

.hpw-proj-seg-btn {
  height: 22px;
  padding: 0 10px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: var(--hpw-text-secondary);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.14s ease;
  white-space: nowrap;
}

.hpw-proj-seg-btn:hover { color: var(--hpw-text-primary); background: var(--hpw-bg-hover); }
.hpw-proj-seg-btn.is-active { background: var(--hpw-brand-soft); color: var(--hpw-brand-hover); font-weight: 600; }
.hpw-proj-toolbar-sep { width: 1px; height: 16px; background: var(--hpw-border-primary); margin: 0 2px; }

.hpw-project-strip {
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding: 2px 2px 6px;
  scroll-behavior: smooth;
  min-height: 82px;
  align-items: stretch;
}

.hpw-proj-card {
  flex: 0 0 202px;
  padding: 10px 12px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 6px;
  position: relative;
  overflow: hidden;
  user-select: none;
}

.hpw-proj-card::before {
  content: "";
  position: absolute;
  top: 0; left: 0; right: 0;
  height: 2.5px;
  background: transparent;
}
.hpw-proj-card.status-active::before { background: linear-gradient(90deg, var(--hpw-brand-primary), var(--hpw-brand-secondary)); }
.hpw-proj-card.status-paused::before { background: var(--hpw-warning); }
.hpw-proj-card.status-done::before   { background: var(--hpw-text-tertiary); }

.hpw-proj-card:hover { border-color: var(--hpw-border-strong); background: var(--hpw-bg-card-hover); }
.hpw-proj-card.is-selected { border-color: var(--hpw-brand-primary); background: var(--hpw-bg-active); box-shadow: var(--hpw-glow); }

.hpw-proj-placeholder {
  flex: 0 0 202px;
  border-radius: 13px;
  border: 2px dashed var(--hpw-brand-primary);
  background: var(--hpw-brand-soft);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 600;
  color: var(--hpw-brand-hover);
  animation: hpwPopIn 0.14s ease, hpwPlaceholderPulse 1.4s ease-in-out infinite;
}

.hpw-proj-top { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
.hpw-proj-name-wrap { display: flex; align-items: center; gap: 6px; min-width: 0; }
.hpw-drag-handle { color: var(--hpw-text-tertiary); font-size: 11px; cursor: grab; flex-shrink: 0; opacity: 0.6; }
.hpw-proj-card:hover .hpw-drag-handle { opacity: 1; }
.hpw-proj-name { font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hpw-progress-track { height: 4px; border-radius: 999px; background: var(--hpw-bg-hover); overflow: hidden; }
.hpw-progress-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, var(--hpw-brand-primary), var(--hpw-brand-secondary)); transition: width 0.25s ease; }
.hpw-proj-foot { display: flex; align-items: center; justify-content: space-between; font-size: 11px; color: var(--hpw-text-tertiary); gap: 6px; }

/* 下半区双列锁高 */
.hpw-main-grid {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(320px, 1fr);
  gap: 14px;
  overflow: hidden;
}

.hpw-panel {
  height: 100%;
  min-height: 0;
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  overflow: hidden;
}

.hpw-panel-header { flex-shrink: 0; display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: nowrap; min-width: 0; }
.hpw-panel-title-group { flex: 1 1 auto; display: flex; align-items: center; gap: 6px; min-width: 0; }
.hpw-panel-title { margin: 0; font-size: 15px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
.hpw-panel-actions { flex: 0 1 auto; display: flex; align-items: center; gap: 6px; min-width: 0; }

.hpw-panel-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  scrollbar-gutter: stable;
  padding-right: 4px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.hpw-repo-chip-group {
  display: inline-flex;
  align-items: center;
  height: 27px;
  border-radius: 7px;
  border: 1px dashed var(--hpw-border-strong);
  background: var(--hpw-bg-hover);
  min-width: 0;
  max-width: 210px;
  flex: 0 1 auto;
  overflow: hidden;
  transition: border-color 0.14s ease, border-style 0.14s ease, background 0.14s ease;
}
.hpw-repo-chip-group:hover {
  border-style: solid;
  border-color: var(--hpw-brand-primary);
}
.hpw-repo-chip {
  display: inline-flex; align-items: center; gap: 5px; height: 100%; padding: 0 8px;
  border: none; background: transparent; color: var(--hpw-text-secondary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px; cursor: pointer; min-width: 0; flex: 1 1 auto; overflow: hidden;
  transition: background 0.14s ease, color 0.14s ease;
}
.hpw-repo-chip-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hpw-repo-chip:hover { background: var(--hpw-bg-card-hover); color: var(--hpw-text-primary); }
.hpw-repo-divider {
  width: 1px;
  height: 14px;
  background: var(--hpw-border-primary);
  flex-shrink: 0;
}
.hpw-repo-copy-btn {
  width: 26px; height: 100%; padding: 0;
  border: none; background: transparent;
  color: var(--hpw-text-tertiary); cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
  transition: background 0.14s ease, color 0.14s ease;
}
.hpw-repo-copy-btn:hover {
  background: var(--hpw-bg-card-hover);
  color: var(--hpw-brand-hover);
}

.hpw-quick-add-box {
  flex-shrink: 0; display: flex; align-items: center; gap: 6px; padding: 4px 6px 4px 10px;
  border-radius: 10px; border: 1px solid var(--hpw-border-primary); background: var(--hpw-bg-primary);
  transition: all 0.15s ease;
}
.hpw-quick-add-box:focus-within { border-color: var(--hpw-brand-primary); box-shadow: 0 0 0 3px var(--hpw-brand-soft); }
.hpw-quick-add-input { flex: 1; min-width: 0; height: 32px; border: none; background: transparent; color: var(--hpw-text-primary); font-size: 13.5px; outline: none; }
.hpw-quick-add-input::placeholder { color: var(--hpw-text-tertiary); }

.hpw-task-group { display: flex; flex-direction: column; gap: 6px; }
.hpw-group-toggle { display: inline-flex; align-items: center; gap: 6px; border: none; background: transparent; color: var(--hpw-text-secondary); font-size: 12px; font-weight: 600; cursor: pointer; padding: 0; width: fit-content; }
.hpw-task-list { display: flex; flex-direction: column; gap: 4px; }

.hpw-task-item {
  display: flex; align-items: center; gap: 10px; padding: 9px 11px; border-radius: 9px;
  border: 1px solid transparent; background: var(--hpw-bg-hover); transition: all 0.14s ease;
}
.hpw-task-item:hover { border-color: var(--hpw-border-primary); background: var(--hpw-bg-card-hover); }

.hpw-checkbox {
  width: 18px; height: 18px; border-radius: 5px; border: 1.5px solid var(--hpw-text-tertiary);
  background: transparent; display: inline-flex; align-items: center; justify-content: center;
  cursor: pointer; flex-shrink: 0; padding: 0; color: transparent; transition: all 0.14s ease;
}
.hpw-checkbox:hover { border-color: var(--hpw-brand-secondary); background: var(--hpw-brand-soft); }
.hpw-checkbox.is-checked { border-color: transparent; background: linear-gradient(135deg, var(--hpw-brand-primary), var(--hpw-brand-secondary)); color: #ffffff; }

.hpw-task-content { flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.hpw-task-title { font-size: 13.5px; line-height: 1.4; color: var(--hpw-text-primary); word-break: break-word; }
.hpw-task-item.is-done { opacity: 0.7; }
.hpw-task-item.is-done .hpw-task-title { color: var(--hpw-text-tertiary); text-decoration: line-through; }

.hpw-cat-badge { font-size: 10.5px; font-weight: 600; padding: 2px 7px; border-radius: 999px; border: 1px solid transparent; white-space: nowrap; }
/* 任务行分类徽标：点击展开行内分类选择条（不弹浮层，避免被后续任务行遮挡） */
.hpw-cat-badge-btn {
  display: inline-flex; align-items: center; gap: 4px; height: 21px; padding: 0 7px;
  font-family: inherit; font-weight: 600; cursor: pointer; max-width: 180px;
  transition: filter 0.14s ease, opacity 0.14s ease, background 0.14s ease, border-color 0.14s ease;
}
.hpw-cat-badge-btn > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hpw-cat-badge-btn.has-cat:hover { filter: brightness(1.08); }
.hpw-cat-badge-btn.is-empty {
  background: transparent; color: var(--hpw-text-tertiary);
  border: 1px dashed var(--hpw-border-primary); font-weight: 500; opacity: 0.8;
}
.hpw-cat-badge-btn.is-empty:hover {
  opacity: 1; color: var(--hpw-text-secondary); border-color: var(--hpw-border-strong);
  background: var(--hpw-bg-primary);
}
.hpw-cat-badge-btn.is-editing { box-shadow: 0 0 0 2px var(--hpw-brand-soft); opacity: 1; }
.hpw-proj-tag { font-size: 10.5px; padding: 2px 7px; border-radius: 999px; background: var(--hpw-bg-primary); border: 1px solid var(--hpw-border-primary); color: var(--hpw-text-secondary); white-space: nowrap; }
.hpw-task-right { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
.hpw-task-time { font-size: 11px; color: var(--hpw-text-tertiary); font-variant-numeric: tabular-nums; white-space: nowrap; }
.hpw-task-progress {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  padding: 1px 6px;
  border-radius: 999px;
  border: 1px solid transparent;
}
.hpw-task-progress.is-editable {
  color: var(--hpw-brand-hover);
  background: var(--hpw-brand-soft);
  border-color: rgba(99, 102, 241, 0.28);
  cursor: pointer;
  font-family: inherit;
  transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}
.hpw-task-progress.is-editable:hover,
.hpw-task-progress.is-editable.is-editing {
  border-color: rgba(99, 102, 241, 0.5);
  color: var(--hpw-brand-primary);
}
.hpw-task-progress.is-done {
  color: var(--hpw-text-tertiary);
  border-color: var(--hpw-border-subtle);
}
.hpw-task-progress-input { width: 64px; }
.hpw-task-progress-suffix { font-size: 12px; color: var(--hpw-text-tertiary); margin-left: -4px; }
.hpw-task-time.is-editable {
  border: 1px solid transparent;
  background: transparent;
  padding: 2px 6px;
  border-radius: 6px;
  cursor: pointer;
  font-family: inherit;
  transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}
.hpw-task-time.is-editable:hover,
.hpw-task-time.is-editable.is-editing {
  background: var(--hpw-brand-soft);
  border-color: rgba(99, 102, 241, 0.32);
  color: var(--hpw-brand-hover);
}

.hpw-task-delete {
  opacity: 0; width: 22px; height: 22px; border-radius: 6px; border: none; background: transparent;
  color: var(--hpw-text-tertiary); cursor: pointer; display: inline-flex; align-items: center; justify-content: center;
}
.hpw-task-item:hover .hpw-task-delete { opacity: 1; }
.hpw-task-delete:hover { background: var(--hpw-danger-soft); color: var(--hpw-danger); }

.hpw-filter-pills { display: flex; gap: 5px; flex-wrap: wrap; }
.hpw-filter-pill {
  height: 26px; padding: 0 10px; border-radius: 999px; border: 1px solid var(--hpw-border-primary);
  background: transparent; color: var(--hpw-text-secondary); font-size: 12px; cursor: pointer;
}
.hpw-filter-pill.is-active { border-color: var(--hpw-brand-primary); background: var(--hpw-brand-soft); color: var(--hpw-brand-hover); font-weight: 600; }

.hpw-archive-item {
  padding: 11px 12px; border-radius: 9px; border: 1px solid var(--hpw-border-primary);
  background: var(--hpw-bg-hover); cursor: pointer; display: flex; flex-direction: column; gap: 5px; transition: all 0.14s ease;
}
.hpw-archive-item:hover { border-color: var(--hpw-brand-primary); background: var(--hpw-bg-card-hover); }
.hpw-archive-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.hpw-archive-title { font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hpw-period-badge { font-size: 10.5px; font-weight: 700; padding: 2px 7px; border-radius: 999px; flex-shrink: 0; }
.hpw-period-badge.p-day   { background: var(--hpw-brand-soft); color: var(--hpw-brand-hover); }
.hpw-period-badge.p-week  { background: var(--hpw-success-soft); color: var(--hpw-success); }
.hpw-period-badge.p-month { background: var(--hpw-purple-soft); color: var(--hpw-purple); }
.hpw-period-badge.p-quarter, .hpw-period-badge.p-half_year, .hpw-period-badge.p-year { background: var(--hpw-warning-soft); color: var(--hpw-warning); }
.hpw-archive-meta { display: flex; justify-content: space-between; font-size: 11px; color: var(--hpw-text-tertiary); }

.hpw-rollup-shortcuts { flex-shrink: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 7px; padding-top: 10px; border-top: 1px solid var(--hpw-border-subtle); }
.hpw-rollup-btn {
  padding: 7px 6px; border-radius: 8px; border: 1px solid var(--hpw-border-primary);
  background: var(--hpw-bg-primary); color: var(--hpw-text-primary); font-size: 12px; font-weight: 500;
  cursor: pointer; display: flex; flex-direction: column; align-items: center; gap: 2px; transition: all 0.14s ease;
}
.hpw-rollup-btn:hover { border-color: var(--hpw-brand-primary); background: var(--hpw-brand-soft); color: var(--hpw-brand-hover); }
.hpw-rollup-btn span:last-child { font-size: 10px; color: var(--hpw-text-tertiary); }

.hpw-empty { padding: 24px 14px; text-align: center; color: var(--hpw-text-tertiary); font-size: 12.5px; border: 1px dashed var(--hpw-border-primary); border-radius: 9px; }

.hpw-input {
  width: 100%; height: 32px; padding: 0 10px; border-radius: 7px;
  border: 1px solid var(--hpw-border-primary); background: var(--hpw-bg-primary);
  color: var(--hpw-text-primary); font-size: 13px; outline: none;
}
.hpw-input:focus { border-color: var(--hpw-brand-primary); box-shadow: 0 0 0 2px var(--hpw-brand-soft); }
.hpw-input-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 12px; }

/* 统一封装下拉组件 (HpwSelect) */
.hpw-select-trigger {
  display: inline-flex; align-items: center; justify-content: space-between; gap: 6px;
  height: 32px; padding: 0 11px; border-radius: 8px; border: 1px solid var(--hpw-border-primary);
  background: var(--hpw-bg-card); color: var(--hpw-text-primary); font-size: 12.5px; font-weight: 500;
  cursor: pointer; transition: background 0.14s ease, border-color 0.14s ease; white-space: nowrap; max-width: 100%;
}
.hpw-select-trigger:hover { border-color: var(--hpw-border-strong); background: var(--hpw-bg-card-hover); }
.hpw-select-trigger.is-open { border-color: var(--hpw-brand-primary); box-shadow: 0 0 0 2px var(--hpw-brand-soft); }
.hpw-select-trigger.is-compact { height: 27px; padding: 0 9px; border-radius: 7px; background: var(--hpw-bg-secondary); font-size: 12px; max-width: 148px; }
.hpw-select-trigger.is-pill { height: 25px; padding: 0 10px; border-radius: 999px; border-color: transparent; font-size: 11.5px; font-weight: 600; }
.hpw-select-trigger.is-pill.status-active { background: var(--hpw-success-soft); color: var(--hpw-success); }
.hpw-select-trigger.is-pill.status-paused { background: var(--hpw-warning-soft); color: var(--hpw-warning); }
.hpw-select-trigger.is-pill.status-done   { background: var(--hpw-bg-hover); color: var(--hpw-text-secondary); }
.hpw-select-label { display: inline-flex; align-items: center; gap: 6px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hpw-select-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
.hpw-select-caret { display: inline-flex; align-items: center; justify-content: center; opacity: 0.72; flex-shrink: 0; transition: transform 0.14s ease; }
.hpw-select-trigger.is-open .hpw-select-caret { transform: rotate(180deg); }

.hpw-select-menu {
  position: fixed; z-index: 95; min-width: 148px; max-width: 260px; max-height: 260px; overflow-y: auto;
  padding: 5px; border-radius: 10px; background: var(--hpw-bg-elevated); border: 1px solid var(--hpw-border-strong);
  box-shadow: var(--hpw-shadow-md); display: flex; flex-direction: column; gap: 2px;
  animation: hpwPopIn 0.14s cubic-bezier(0.22, 1, 0.36, 1); transform-origin: top center;
}
.hpw-select-option {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 7px 9px; border: none; border-radius: 7px; background: transparent;
  color: var(--hpw-text-primary); font-size: 12.5px; cursor: pointer; text-align: left; width: 100%;
}
.hpw-select-option:hover { background: var(--hpw-bg-hover); }
.hpw-select-option.is-active { background: var(--hpw-brand-soft); color: var(--hpw-brand-hover); font-weight: 600; }
.hpw-select-option-left { display: inline-flex; align-items: center; gap: 7px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hpw-select-group-label {
  padding: 5px 9px 3px;
  font-size: 11px;
  font-weight: 600;
  color: var(--hpw-text-tertiary);
  letter-spacing: 0.02em;
  user-select: none;
}
.hpw-select-group-label.has-divider {
  margin-top: 4px;
  padding-top: 7px;
  border-top: 1px solid var(--hpw-border-subtle);
}

/* 弹窗 & 配色组件 */
.hpw-modal-backdrop {
  position: absolute; inset: 0; background: var(--hpw-overlay); backdrop-filter: blur(4px);
  display: flex; align-items: center; justify-content: center; z-index: 40; padding: 16px;
  animation: hpwFadeIn 0.16s ease;
}
.hpw-modal {
  width: 100%; max-width: 460px; background: var(--hpw-bg-elevated);
  border: 1px solid var(--hpw-border-strong); border-radius: 14px;
  box-shadow: var(--hpw-shadow-md); overflow: hidden; display: flex; flex-direction: column;
  animation: hpwModalIn 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}
.hpw-modal-head { padding: 14px 18px; border-bottom: 1px solid var(--hpw-border-primary); display: flex; align-items: center; justify-content: space-between; font-size: 14.5px; font-weight: 700; }
.hpw-modal-body { padding: 16px 18px; display: flex; flex-direction: column; gap: 12px; max-height: 68vh; overflow-y: auto; }
.hpw-modal-foot { padding: 12px 18px; border-top: 1px solid var(--hpw-border-subtle); display: flex; justify-content: flex-end; gap: 8px; background: var(--hpw-bg-primary); }
.hpw-field { display: flex; flex-direction: column; gap: 6px; }
.hpw-field label { font-size: 12px; font-weight: 600; color: var(--hpw-text-secondary); }
.hpw-field-label-row { display: flex; align-items: center; gap: 6px; }
.hpw-help-tip {
  display: inline-flex; align-items: center; justify-content: center;
  width: 14px; height: 14px; border-radius: 50%;
  border: 1px solid var(--hpw-border-strong);
  color: var(--hpw-text-tertiary);
  font-size: 9.5px; font-weight: 700; line-height: 1;
  cursor: help; user-select: none;
  transition: color 0.14s ease, border-color 0.14s ease;
}
.hpw-help-tip:hover { color: var(--hpw-brand-hover); border-color: var(--hpw-brand-primary); }
.hpw-cat-manage-list { display: flex; flex-direction: column; gap: 6px; }
.hpw-cat-row { display: flex; align-items: center; gap: 8px; padding: 7px 10px; border-radius: 8px; background: var(--hpw-bg-hover); border: 1px solid var(--hpw-border-subtle); }

.hpw-color-trigger {
  width: 24px; height: 24px; border-radius: 50%; border: 1.5px solid var(--hpw-border-strong);
  background: var(--hpw-bg-primary); padding: 3px; cursor: pointer; flex-shrink: 0;
  display: inline-flex; align-items: center; justify-content: center; transition: border-color 0.14s ease, transform 0.14s ease;
}
.hpw-color-trigger:hover { border-color: var(--hpw-brand-primary); transform: scale(1.08); }
.hpw-color-trigger-dot { width: 100%; height: 100%; border-radius: 50%; }

.hpw-color-popover {
  position: fixed; z-index: 100; padding: 10px 12px; border-radius: 11px;
  background: var(--hpw-bg-elevated); border: 1px solid var(--hpw-border-strong);
  box-shadow: var(--hpw-shadow-md); display: flex; flex-direction: column; gap: 8px;
  animation: hpwPopIn 0.14s cubic-bezier(0.22, 1, 0.36, 1);
}
.hpw-color-popover-title { font-size: 11px; font-weight: 600; color: var(--hpw-text-tertiary); }
.hpw-color-swatches { display: flex; gap: 7px; align-items: center; }
.hpw-swatch { width: 22px; height: 22px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; padding: 0; transition: transform 0.12s ease; }
.hpw-swatch:hover { transform: scale(1.14); }
.hpw-swatch.is-selected { border-color: var(--hpw-text-primary); transform: scale(1.12); }
.hpw-swatch-custom {
  position: relative; width: 22px; height: 22px; border-radius: 50%;
  background: conic-gradient(#ef4444, #f59e0b, #10b981, #06b6d4, #6366f1, #ec4899, #ef4444);
  border: 2px solid var(--hpw-border-strong); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; overflow: hidden;
}
.hpw-swatch-custom input[type="color"] { position: absolute; inset: -6px; opacity: 0; cursor: pointer; width: 34px; height: 34px; }
.hpw-notice-box { padding: 8px 11px; border-radius: 8px; background: var(--hpw-brand-soft); border: 1px solid rgba(99, 102, 241, 0.24); font-size: 11.5px; color: var(--hpw-text-secondary); line-height: 1.5; }

/* 确认弹窗高亮提示与开关按钮 */
.hpw-highlight-box {
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid rgba(251, 191, 36, 0.34);
  background: var(--hpw-warning-soft);
  color: var(--hpw-text-primary);
  font-size: 12.5px;
  line-height: 1.55;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.hpw-highlight-box.is-danger {
  border-color: rgba(248, 113, 113, 0.36);
  background: var(--hpw-danger-soft);
}
.hpw-highlight-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px 9px;
  border-radius: 999px;
  background: var(--hpw-warning);
  color: #0f172a;
  font-weight: 700;
  font-size: 12.5px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.hpw-highlight-box.is-danger .hpw-highlight-num {
  background: var(--hpw-danger);
  color: #ffffff;
}

.hpw-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid var(--hpw-border-primary);
  background: var(--hpw-bg-primary);
  cursor: pointer;
  user-select: none;
  transition: border-color 0.14s ease, background 0.14s ease;
}
.hpw-switch-row:hover {
  border-color: var(--hpw-border-strong);
}
.hpw-switch-row.is-disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.hpw-switch-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.hpw-switch-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--hpw-text-primary);
}
.hpw-switch-desc {
  font-size: 11.5px;
  color: var(--hpw-text-tertiary);
  line-height: 1.45;
}
.hpw-switch {
  position: relative;
  width: 38px;
  height: 22px;
  border-radius: 999px;
  border: 1px solid var(--hpw-border-strong);
  background: var(--hpw-bg-hover);
  padding: 0;
  cursor: pointer;
  flex-shrink: 0;
  transition: background 0.18s ease, border-color 0.18s ease;
}
.hpw-switch::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--hpw-text-secondary);
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), background 0.18s ease;
}
.hpw-switch.is-on {
  border-color: var(--hpw-brand-primary);
  background: var(--hpw-brand-primary);
}
.hpw-switch.is-on::after {
  transform: translateX(16px);
  background: #ffffff;
}
.hpw-switch.is-on.is-danger {
  border-color: var(--hpw-danger);
  background: var(--hpw-danger);
}
.hpw-switch:disabled {
  cursor: not-allowed;
}

/* 项目标题行内编辑 */
.hpw-inline-edit-wrap {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
.hpw-inline-edit-input {
  height: 27px;
  min-width: 150px;
  max-width: 240px;
  padding: 0 9px;
  border-radius: 7px;
  border: 1px solid var(--hpw-brand-primary);
  background: var(--hpw-bg-primary);
  color: var(--hpw-text-primary);
  font-size: 14px;
  font-weight: 600;
  outline: none;
  box-shadow: 0 0 0 2px var(--hpw-brand-soft);
}

/* 外部目录拖放遮罩层 */
.hpw-drop-overlay {
  position: absolute;
  inset: 0;
  z-index: 50;
  background: var(--hpw-overlay);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  pointer-events: none;
  animation: hpwFadeIn 0.12s ease;
}
.hpw-drop-card {
  padding: 26px 38px;
  border-radius: 16px;
  border: 2px dashed var(--hpw-brand-primary);
  background: var(--hpw-bg-elevated);
  box-shadow: var(--hpw-shadow-md), var(--hpw-glow);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  text-align: center;
}
.hpw-drop-icon { font-size: 32px; line-height: 1; }
.hpw-drop-title { font-size: 15.5px; font-weight: 700; color: var(--hpw-text-primary); }
.hpw-drop-sub { font-size: 12.5px; color: var(--hpw-text-secondary); }

/* 任务行备注按钮与行内备注编辑 */
.hpw-task-wrap {
  display: flex;
  flex-direction: column;
  gap: 0;
}
.hpw-task-note-btn {
  opacity: 0;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  border: none;
  background: transparent;
  color: var(--hpw-text-tertiary);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  transition: opacity 0.14s ease, background 0.14s ease, color 0.14s ease;
}
.hpw-task-item:hover .hpw-task-note-btn,
.hpw-task-note-btn.has-note {
  opacity: 1;
}
.hpw-task-note-btn.has-note {
  color: var(--hpw-brand-hover);
  background: var(--hpw-brand-soft);
}
.hpw-task-note-btn:hover {
  background: var(--hpw-brand-soft);
  color: var(--hpw-brand-hover);
}
.hpw-note-toggle-btn {
  height: 27px;
  padding: 0 9px;
  border-radius: 7px;
  border: 1px solid var(--hpw-border-primary);
  background: var(--hpw-bg-card);
  color: var(--hpw-text-secondary);
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
  white-space: nowrap;
  transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}
.hpw-note-toggle-btn:hover {
  border-color: var(--hpw-border-strong);
  background: var(--hpw-bg-card-hover);
  color: var(--hpw-text-primary);
}
.hpw-note-toggle-btn.is-active {
  border-color: rgba(99, 102, 241, 0.36);
  background: var(--hpw-brand-soft);
  color: var(--hpw-brand-hover);
  font-weight: 600;
}
.hpw-task-note-preview {
  margin: -2px 0 2px 28px;
  padding: 5px 9px;
  border-radius: 7px;
  background: var(--hpw-bg-primary);
  border-left: 2px solid var(--hpw-brand-primary);
  font-size: 11.5px;
  line-height: 1.5;
  color: var(--hpw-text-secondary);
  white-space: pre-wrap;
  word-break: break-word;
  cursor: pointer;
  transition: background 0.14s ease;
}
.hpw-task-note-preview:hover {
  background: var(--hpw-bg-hover);
}
.hpw-task-note-editor {
  margin: 4px 0 4px 28px;
  padding: 9px 10px;
  border-radius: 9px;
  border: 1px solid var(--hpw-brand-primary);
  background: var(--hpw-bg-primary);
  box-shadow: 0 0 0 2px var(--hpw-brand-soft);
  display: flex;
  flex-direction: column;
  gap: 8px;
  animation: hpwFadeIn 0.12s ease;
}
.hpw-task-note-textarea {
  width: 100%;
  min-height: 62px;
  max-height: 180px;
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid var(--hpw-border-primary);
  background: var(--hpw-bg-secondary);
  color: var(--hpw-text-primary);
  font-family: inherit;
  font-size: 12.5px;
  line-height: 1.55;
  resize: vertical;
  outline: none;
}
.hpw-task-note-textarea:focus {
  border-color: var(--hpw-brand-primary);
}
.hpw-task-note-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.hpw-task-time-editor {
  margin: 4px 0 4px 28px;
  padding: 8px 10px;
  border-radius: 9px;
  border: 1px solid var(--hpw-brand-primary);
  background: var(--hpw-bg-primary);
  box-shadow: 0 0 0 2px var(--hpw-brand-soft);
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  animation: hpwFadeIn 0.12s ease;
}

/* 任务行内分类选择条 */
.hpw-task-cat-editor {
  margin: 4px 0 4px 28px;
  padding: 9px 10px;
  border-radius: 9px;
  border: 1px solid var(--hpw-brand-primary);
  background: var(--hpw-bg-primary);
  box-shadow: 0 0 0 2px var(--hpw-brand-soft);
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  animation: hpwFadeIn 0.12s ease;
}
.hpw-task-cat-editor-left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  flex: 1 1 260px;
  min-width: 0;
}
.hpw-task-cat-options { display: flex; flex-wrap: wrap; gap: 5px; min-width: 0; }
.hpw-task-cat-editor .hpw-task-time-actions { flex-shrink: 0; align-items: center; }
.hpw-task-cat-hint { font-size: 11px; color: var(--hpw-text-tertiary); white-space: nowrap; }
.hpw-cat-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 23px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid var(--hpw-border-primary);
  background: var(--hpw-bg-secondary);
  color: var(--hpw-text-secondary);
  font-family: inherit;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.14s ease, background 0.14s ease, filter 0.14s ease, opacity 0.14s ease;
}
.hpw-cat-chip:hover:not(:disabled) { filter: brightness(1.08); border-color: var(--hpw-border-strong); }
.hpw-cat-chip.is-active { box-shadow: 0 0 0 1px currentColor; }
.hpw-cat-chip.is-none {
  background: transparent;
  color: var(--hpw-text-tertiary);
  border-style: dashed;
  font-weight: 500;
}
.hpw-cat-chip.is-none:hover:not(:disabled) { color: var(--hpw-text-secondary); background: var(--hpw-bg-hover); }
.hpw-cat-chip.is-none.is-active {
  color: var(--hpw-text-secondary);
  border-style: solid;
  box-shadow: 0 0 0 1px var(--hpw-border-strong);
}
.hpw-cat-chip.is-legacy { color: var(--hpw-text-secondary); background: var(--hpw-bg-hover); }
.hpw-cat-chip.is-legacy.is-active { box-shadow: 0 0 0 1px var(--hpw-border-strong); }
.hpw-cat-chip:disabled { opacity: 0.55; cursor: progress; }
.hpw-cat-chip-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; }

.hpw-task-time-editor-left {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.hpw-task-time-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--hpw-text-secondary);
  white-space: nowrap;
}
.hpw-task-time-input {
  height: 28px;
  padding: 0 8px;
  border-radius: 7px;
  border: 1px solid var(--hpw-border-primary);
  background: var(--hpw-bg-secondary);
  color: var(--hpw-text-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  outline: none;
}
.hpw-task-time-input:focus {
  border-color: var(--hpw-brand-primary);
  box-shadow: 0 0 0 2px var(--hpw-brand-soft);
}
.hpw-task-time-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

/* Git 提交导入确认弹窗 */
.hpw-modal-lg {
  max-width: 620px;
}
.hpw-git-filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 11px;
  border-radius: 9px;
  background: var(--hpw-bg-primary);
  border: 1px solid var(--hpw-border-primary);
}
.hpw-git-presets {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}
.hpw-git-date-wrap {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--hpw-text-secondary);
}
.hpw-git-date-input {
  height: 26px;
  padding: 0 8px;
  border-radius: 7px;
  border: 1px solid var(--hpw-border-primary);
  background: var(--hpw-bg-card);
  color: var(--hpw-text-primary);
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  outline: none;
}
.hpw-git-date-input:focus {
  border-color: var(--hpw-brand-primary);
}
.hpw-git-options-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--hpw-text-secondary);
}
.hpw-git-toggle-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  user-select: none;
  padding: 4px 8px;
  border-radius: 7px;
  border: 1px solid var(--hpw-border-primary);
  background: var(--hpw-bg-primary);
  color: var(--hpw-text-secondary);
  font-size: 12px;
  transition: border-color 0.14s ease, color 0.14s ease;
}
.hpw-git-toggle-chip:hover {
  border-color: var(--hpw-border-strong);
  color: var(--hpw-text-primary);
}
.hpw-git-toggle-chip.is-active {
  border-color: var(--hpw-brand-primary);
  background: var(--hpw-brand-soft);
  color: var(--hpw-brand-hover);
  font-weight: 600;
}
.hpw-git-commit-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 310px;
  overflow-y: auto;
  padding-right: 2px;
}
.hpw-git-commit-item {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 9px 10px;
  border-radius: 9px;
  border: 1px solid var(--hpw-border-primary);
  background: var(--hpw-bg-hover);
  transition: border-color 0.14s ease, background 0.14s ease;
}
.hpw-git-commit-item:hover:not(.is-imported) {
  border-color: var(--hpw-border-strong);
  background: var(--hpw-bg-card-hover);
}
.hpw-git-commit-item.is-selected {
  border-color: rgba(99, 102, 241, 0.42);
  background: var(--hpw-brand-soft);
}
.hpw-git-commit-item.is-imported {
  opacity: 0.52;
}
.hpw-git-commit-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.hpw-git-commit-title {
  font-size: 13px;
  font-weight: 500;
  color: var(--hpw-text-primary);
  line-height: 1.4;
  word-break: break-word;
}
.hpw-git-commit-note {
  font-size: 11.5px;
  color: var(--hpw-text-secondary);
  line-height: 1.45;
  white-space: pre-wrap;
  word-break: break-word;
  padding: 4px 7px;
  border-radius: 6px;
  background: var(--hpw-bg-primary);
  border-left: 2px solid var(--hpw-border-strong);
}
.hpw-git-commit-meta {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
  font-size: 11px;
  color: var(--hpw-text-tertiary);
}
.hpw-git-hash {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  padding: 1px 5px;
  border-radius: 4px;
  background: var(--hpw-bg-primary);
  border: 1px solid var(--hpw-border-subtle);
}

/* 报告抽屉 */
.hpw-drawer-backdrop {
  position: absolute; inset: 0; background: var(--hpw-overlay); opacity: 0; pointer-events: none;
  transition: opacity 0.2s ease; z-index: 25; backdrop-filter: blur(3px);
}
.hpw-drawer-backdrop.is-open { opacity: 1; pointer-events: auto; }
.hpw-drawer {
  position: absolute; top: 0; right: 0; bottom: 0; width: 560px; max-width: 100%;
  background: var(--hpw-bg-elevated); border-left: 1px solid var(--hpw-border-strong);
  box-shadow: var(--hpw-shadow-md); transform: translateX(100%);
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), width 0.22s cubic-bezier(0.22, 1, 0.36, 1); z-index: 35; display: flex; flex-direction: column;
}
.hpw-drawer.is-comparing { width: min(920px, 94vw); }
.hpw-drawer.is-open { transform: translateX(0); }
.hpw-drawer-header { height: 52px; padding: 0 20px; border-bottom: 1px solid var(--hpw-border-primary); display: flex; align-items: center; justify-content: space-between; flex-shrink: 0; }
.hpw-drawer-title { font-size: 15px; font-weight: 700; display: flex; align-items: center; gap: 8px; }
.hpw-drawer-meta { padding: 12px 20px; border-bottom: 1px solid var(--hpw-border-subtle); background: var(--hpw-bg-primary); display: flex; flex-direction: column; gap: 9px; flex-shrink: 0; }
.hpw-period-tabs { display: flex; gap: 6px; flex-wrap: wrap; }
.hpw-period-tab { height: 26px; padding: 0 11px; border-radius: 999px; border: 1px solid var(--hpw-border-primary); background: var(--hpw-bg-card); color: var(--hpw-text-secondary); font-size: 12px; cursor: pointer; }
.hpw-period-tab.is-active { border-color: var(--hpw-brand-primary); background: var(--hpw-brand-soft); color: var(--hpw-brand-hover); font-weight: 700; }
.hpw-trace-box { padding: 8px 11px; border-radius: 8px; border: 1px solid rgba(99, 102, 241, 0.25); background: var(--hpw-brand-soft); font-size: 12px; line-height: 1.5; }
.hpw-trace-chips { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 4px; }
.hpw-trace-chip { font-size: 11px; padding: 2px 8px; border-radius: 999px; background: var(--hpw-bg-elevated); border: 1px solid var(--hpw-border-primary); color: var(--hpw-text-secondary); }
.hpw-drawer-toolbar { padding: 9px 20px; border-bottom: 1px solid var(--hpw-border-subtle); display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-shrink: 0; }
.hpw-segmented { display: inline-flex; padding: 2px; border-radius: 8px; background: var(--hpw-bg-primary); border: 1px solid var(--hpw-border-primary); }
.hpw-segmented-btn { height: 25px; padding: 0 10px; border: none; border-radius: 6px; background: transparent; color: var(--hpw-text-secondary); font-size: 12px; cursor: pointer; }
.hpw-segmented-btn.is-active { background: var(--hpw-bg-card-hover); color: var(--hpw-text-primary); font-weight: 600; }
.hpw-drawer-content { flex: 1; overflow-y: auto; padding: 16px 20px 24px; }
.hpw-drawer-content.is-comparing { padding: 14px 18px; display: flex; flex-direction: column; overflow: hidden; }
.hpw-diff-stats { display: inline-flex; align-items: center; gap: 6px; padding: 0 8px; height: 24px; border-radius: 6px; background: var(--hpw-bg-primary); border: 1px solid var(--hpw-border-subtle); font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 11.5px; font-weight: 600; }
.hpw-diff-stats .is-add { color: var(--hpw-success); }
.hpw-diff-stats .is-del { color: var(--hpw-danger); }
.hpw-compare-split { flex: 1; min-height: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
.hpw-compare-col { min-height: 0; display: flex; flex-direction: column; border-radius: 10px; border: 1px solid var(--hpw-border-primary); background: var(--hpw-bg-card); overflow: hidden; }
.hpw-compare-col.is-optimized { border-color: var(--hpw-brand-primary); box-shadow: 0 0 0 1px var(--hpw-brand-soft); }
.hpw-compare-col-head { flex-shrink: 0; padding: 8px 12px; border-bottom: 1px solid var(--hpw-border-subtle); background: var(--hpw-bg-primary); display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; font-weight: 600; color: var(--hpw-text-primary); }
.hpw-compare-badge { font-size: 11px; font-weight: 500; padding: 1px 7px; border-radius: 999px; background: var(--hpw-bg-hover); color: var(--hpw-text-secondary); max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hpw-compare-badge.is-brand { background: var(--hpw-brand-soft); color: var(--hpw-brand-hover); }
.hpw-compare-col-body { flex: 1; min-height: 0; overflow-y: auto; padding: 12px 14px 18px; }
.hpw-diff-view { flex: 1; min-height: 0; overflow-y: auto; border-radius: 10px; border: 1px solid var(--hpw-border-primary); background: var(--hpw-bg-primary); padding: 8px 0; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 12px; line-height: 1.65; }
.hpw-diff-line { display: flex; gap: 8px; padding: 1px 12px; white-space: pre-wrap; word-break: break-word; }
.hpw-diff-line.is-add { background: rgba(16, 185, 129, 0.14); color: var(--hpw-text-primary); }
.hpw-diff-line.is-remove { background: rgba(239, 68, 68, 0.13); color: var(--hpw-text-secondary); text-decoration: line-through; text-decoration-color: rgba(239, 68, 68, 0.45); }
.hpw-diff-line.is-equal { color: var(--hpw-text-secondary); }
.hpw-diff-sign { flex-shrink: 0; width: 12px; user-select: none; font-weight: 700; text-align: center; }
.hpw-diff-line.is-add .hpw-diff-sign { color: var(--hpw-success); }
.hpw-diff-line.is-remove .hpw-diff-sign { color: var(--hpw-danger); }
.hpw-diff-text { flex: 1; min-width: 0; }
@media (max-width: 720px) { .hpw-compare-split { grid-template-columns: 1fr; } }
.hpw-md-preview { line-height: 1.65; font-size: 13.5px; }
.hpw-md-preview h1 { margin: 0 0 8px; font-size: 18px; }
.hpw-md-preview h2 { margin: 16px 0 8px; font-size: 14px; padding-bottom: 5px; border-bottom: 1px solid var(--hpw-border-subtle); color: var(--hpw-brand-hover); }
.hpw-md-preview h3 { margin: 10px 0 5px; font-size: 13px; }
.hpw-md-preview blockquote { margin: 0 0 12px; padding: 7px 11px; border-left: 3px solid var(--hpw-brand-primary); background: var(--hpw-bg-hover); border-radius: 0 6px 6px 0; color: var(--hpw-text-secondary); font-size: 12px; }
.hpw-md-preview ul { margin: 0 0 8px; padding-left: 18px; }
.hpw-md-preview li { margin: 4px 0; }
.hpw-md-editor { width: 100%; height: 100%; min-height: 340px; padding: 13px; border-radius: 9px; border: 1px solid var(--hpw-border-primary); background: var(--hpw-bg-primary); color: var(--hpw-text-primary); font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 12.5px; line-height: 1.65; resize: none; outline: none; }
.hpw-drawer-footer { padding: 11px 20px; border-top: 1px solid var(--hpw-border-primary); display: flex; align-items: center; justify-content: space-between; gap: 10px; background: var(--hpw-bg-primary); flex-shrink: 0; }

/* Tooltip & Toast */
.hpw-tooltip {
  position: fixed; top: 0; left: 0; z-index: 120; pointer-events: none;
  max-width: min(360px, calc(100vw - 16px)); padding: 6px 10px; border-radius: 7px;
  background: var(--hpw-tooltip-bg); color: var(--hpw-tooltip-text); border: 1px solid var(--hpw-tooltip-border);
  font-size: 11.5px; font-weight: 500; line-height: 1.45; box-shadow: 0 8px 20px rgba(0, 0, 0, 0.28);
  white-space: pre-line; overflow-wrap: anywhere; word-break: break-word;
  opacity: 0; transform: translateY(3px) scale(0.97); transition: opacity 0.1s ease, transform 0.1s ease;
}
.hpw-tooltip.is-visible { opacity: 1; transform: translateY(0) scale(1); }

.hpw-toast {
  position: absolute; left: 50%; bottom: 20px; transform: translateX(-50%) translateY(16px);
  opacity: 0; pointer-events: none; display: flex; align-items: center; gap: 10px;
  padding: 9px 15px; border-radius: 9px; background: var(--hpw-text-primary); color: var(--hpw-bg-primary);
  font-size: 13px; font-weight: 500; box-shadow: var(--hpw-shadow-md); transition: all 0.18s ease; z-index: 60;
}
.hpw-toast.is-visible { opacity: 1; pointer-events: auto; transform: translateX(-50%) translateY(0); }
.hpw-toast-action { border: none; background: transparent; color: var(--hpw-brand-secondary); font-weight: 700; font-size: 13px; cursor: pointer; padding: 0; }

/* 微动效 Keyframes */
@keyframes hpwFadeIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes hpwModalIn { from { opacity: 0; transform: translateY(10px) scale(0.96); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes hpwPopIn { from { opacity: 0; transform: translateY(-4px) scale(0.96); } to { opacity: 1; transform: translateY(0) scale(1); } }
@keyframes hpwProjEnter {
  0% { opacity: 0; transform: translateY(8px) scale(0.92); }
  60% { opacity: 1; transform: translateY(-2px) scale(1.02); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes hpwTaskEnter {
  0% { opacity: 0; transform: translateY(-10px) scale(0.985); background: var(--hpw-brand-soft); }
  55% { opacity: 1; transform: translateY(0) scale(1); background: var(--hpw-brand-soft); }
  100% { opacity: 1; transform: translateY(0) scale(1); background: var(--hpw-bg-hover); }
}
@keyframes hpwTaskDoneEnter {
  0% { opacity: 0; transform: translateX(-8px); background: var(--hpw-success-soft); }
  55% { opacity: 0.9; transform: translateX(0); background: var(--hpw-success-soft); }
  100% { opacity: 0.7; transform: translateX(0); background: var(--hpw-bg-hover); }
}
@keyframes hpwCheckPop {
  0% { transform: scale(1); }
  45% { transform: scale(1.26); }
  100% { transform: scale(1); }
}
@keyframes hpwArchiveEnter {
  0% { opacity: 0; transform: translateY(-8px) scale(0.98); border-color: var(--hpw-purple); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes hpwKpiBump {
  0% { transform: scale(1); }
  40% { transform: scale(1.12); color: var(--hpw-brand-secondary); }
  100% { transform: scale(1); }
}
@keyframes hpwPlaceholderPulse { 0%, 100% { opacity: 0.85; } 50% { opacity: 1; } }

.hpw-proj-card.is-anim-proj-enter { animation: hpwProjEnter 0.42s cubic-bezier(0.22, 1, 0.36, 1); }
.hpw-task-item.is-anim-task-enter { animation: hpwTaskEnter 0.42s cubic-bezier(0.22, 1, 0.36, 1); }
.hpw-task-item.is-anim-task-done { animation: hpwTaskDoneEnter 0.45s cubic-bezier(0.22, 1, 0.36, 1); }
.hpw-task-item.is-anim-completing {
  background: var(--hpw-success-soft) !important;
  border-color: rgba(52, 211, 153, 0.35) !important;
  transform: translateX(6px);
  opacity: 0.4;
  transition: transform 0.22s ease, opacity 0.22s ease, background 0.16s ease;
}
.hpw-task-item.is-anim-completing .hpw-checkbox { animation: hpwCheckPop 0.24s cubic-bezier(0.22, 1, 0.36, 1); }
.hpw-task-item.is-anim-exit {
  opacity: 0 !important;
  transform: translateX(22px) scale(0.97);
  max-height: 0 !important;
  padding-top: 0 !important;
  padding-bottom: 0 !important;
  margin: 0 !important;
  overflow: hidden;
  border-color: transparent !important;
  transition: all 0.22s cubic-bezier(0.4, 0, 0.2, 1);
}
.hpw-archive-item.is-anim-archive-enter { animation: hpwArchiveEnter 0.42s cubic-bezier(0.22, 1, 0.36, 1); }
.hpw-kpi-num.is-anim-kpi-bump { display: inline-block; animation: hpwKpiBump 0.36s cubic-bezier(0.22, 1, 0.36, 1); }

@media (prefers-reduced-motion: reduce) {
  .hpw-shell *, .hpw-shell *::before, .hpw-shell *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}

@media (max-width: 1040px) {
  .hpw-shell { overflow-y: auto; }
  .hpw-viewport { overflow: visible; height: auto; }
  .hpw-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .hpw-main-grid { grid-template-columns: 1fr; overflow: visible; }
  .hpw-panel { height: 480px; }
}

/* 系统设置弹窗 */
.hpw-settings-modal {
  max-width: 640px;
}
.hpw-settings-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 10px 16px 0;
  border-bottom: 1px solid var(--hpw-border-primary);
  background: var(--hpw-bg-secondary);
  overflow-x: auto;
}
.hpw-settings-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border: none;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--hpw-text-secondary);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: color 0.14s ease, border-color 0.14s ease;
}
.hpw-settings-tab:hover {
  color: var(--hpw-text-primary);
}
.hpw-settings-tab.is-active {
  color: var(--hpw-brand-hover);
  border-bottom-color: var(--hpw-brand-primary);
}
.hpw-settings-body {
  height: min(380px, 60vh);
  max-height: 60vh;
  overflow-y: auto;
}
.hpw-settings-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.hpw-settings-hint {
  font-size: 11.5px;
  line-height: 1.45;
  color: var(--hpw-text-tertiary);
}
.hpw-settings-divider {
  height: 1px;
  background: var(--hpw-border-primary);
  margin: 2px 0;
}
.hpw-settings-group-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--hpw-text-secondary);
}
.hpw-settings-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid var(--hpw-border-primary);
  background: var(--hpw-bg-primary);
  cursor: pointer;
  transition: border-color 0.14s ease;
}
.hpw-settings-toggle-row:hover {
  border-color: var(--hpw-border-strong);
}
.hpw-settings-toggle-row input[type='checkbox'] {
  width: 16px;
  height: 16px;
  accent-color: var(--hpw-brand-primary);
  flex-shrink: 0;
  cursor: pointer;
}
.hpw-settings-toggle-title {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--hpw-text-primary);
}
.hpw-settings-radio-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.hpw-settings-radio-card {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 9px;
  border: 1px solid var(--hpw-border-primary);
  background: var(--hpw-bg-primary);
  cursor: pointer;
  transition: border-color 0.14s ease, background 0.14s ease;
}
.hpw-settings-radio-card.is-selected {
  border-color: var(--hpw-brand-primary);
  background: var(--hpw-brand-soft);
}
.hpw-settings-radio-card input[type='radio'] {
  margin-top: 2px;
  accent-color: var(--hpw-brand-primary);
  flex-shrink: 0;
}
.hpw-settings-two-col {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 12px;
  align-items: start;
}
.hpw-settings-three-col {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.hpw-period-style-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.hpw-period-style-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 8px;
  border-radius: 8px;
  border: 1px solid var(--hpw-border-primary);
  background: var(--hpw-bg-primary);
}
.hpw-period-style-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--hpw-text-secondary);
  white-space: nowrap;
}
.hpw-settings-toggle-compact {
  height: 34px;
  padding: 0 11px;
}
.hpw-theme-swatches {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 34px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--hpw-border-primary);
  background: var(--hpw-bg-primary);
}
.hpw-theme-swatch {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: 2px solid transparent;
  padding: 0;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  font-size: 11px;
  font-weight: 700;
  transition: transform 0.14s ease, box-shadow 0.14s ease;
}
.hpw-theme-swatch:hover {
  transform: scale(1.12);
}
.hpw-theme-swatch.is-active {
  box-shadow: 0 0 0 2px var(--hpw-bg-elevated), 0 0 0 4px var(--hpw-brand-primary);
}
@media (max-width: 560px) {
  .hpw-settings-two-col,
  .hpw-settings-three-col {
    grid-template-columns: 1fr;
  }
  .hpw-period-style-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
`;

export function ensureStylesInjected(): void {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById(STYLE_ID);
  if (existing) {
    // 插件 HMR/升级后样式内容可能变化：复用同一节点但同步最新 CSS，避免旧规则残留
    if (existing.textContent !== CSS_TEXT) existing.textContent = CSS_TEXT;
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS_TEXT;
  document.head.appendChild(style);
}

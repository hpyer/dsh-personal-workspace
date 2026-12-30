import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import type {
  AiOptimizeStyle,
  GeneratedReport,
  ReportPeriod,
  ReportRecord,
  WorkspaceSettings,
} from '../types';
import {
  AI_STYLE_LABELS,
  AI_STYLE_OPTIONS,
  PERIOD_LABELS,
  resolvePeriodAiStyle,
} from '../utils';

interface ReportDrawerProps {
  open: boolean;
  period: ReportPeriod;
  settings?: WorkspaceSettings;
  viewingRecord: ReportRecord | null;
  generated: GeneratedReport | null;
  existingSamePeriod: boolean;
  onClose: () => void;
  onSwitchPeriod: (period: ReportPeriod) => void;
  onReaggregate: () => void;
  onSaveArchive: (markdown: string) => Promise<void>;
  onDeleteArchive: (id: string) => Promise<void>;
  onToast: (msg: string) => void;
}

interface PendingOptimize {
  original: string;
  optimized: string;
  model: string;
  style: AiOptimizeStyle;
  /** 流式生成中：正文仍在增长，暂不可采纳 */
  streaming?: boolean;
}

interface DiffLine {
  type: 'equal' | 'add' | 'remove';
  text: string;
}

const ALL_PERIODS: ReportPeriod[] = [
  'day',
  'week',
  'month',
  'quarter',
  'half_year',
  'year',
];

function computeLineDiff(original: string, optimized: string): DiffLine[] {
  const a = original.replace(/\r\n/g, '\n').split('\n');
  const b = optimized.replace(/\r\n/g, '\n').split('\n');
  const m = a.length;
  const n = b.length;

  // 防止极端超长文本占用过多内存
  if (m * n > 250_000) {
    return [
      ...a.map((text): DiffLine => ({ type: 'remove', text })),
      ...b.map((text): DiffLine => ({ type: 'add', text })),
    ];
  }

  const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ type: 'equal', text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: 'remove', text: a[i] });
      i++;
    } else {
      result.push({ type: 'add', text: b[j] });
      j++;
    }
  }
  while (i < m) {
    result.push({ type: 'remove', text: a[i++] });
  }
  while (j < n) {
    result.push({ type: 'add', text: b[j++] });
  }
  return result;
}

function renderMarkdownBlocks(md: string): React.ReactNode {
  const lines = md.split('\n');
  const nodes: React.ReactNode[] = [];
  let listItems: string[] = [];
  let keyIdx = 0;

  const flushList = () => {
    if (!listItems.length) return;
    nodes.push(
      <ul key={`ul-${keyIdx++}`}>
        {listItems.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>,
    );
    listItems = [];
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      flushList();
      continue;
    }
    if (line.startsWith('# ')) {
      flushList();
      nodes.push(<h1 key={`h1-${keyIdx++}`}>{line.slice(2)}</h1>);
    } else if (line.startsWith('## ')) {
      flushList();
      nodes.push(<h2 key={`h2-${keyIdx++}`}>{line.slice(3)}</h2>);
    } else if (line.startsWith('### ')) {
      flushList();
      nodes.push(<h3 key={`h3-${keyIdx++}`}>{line.slice(4)}</h3>);
    } else if (line.startsWith('> ')) {
      flushList();
      nodes.push(<blockquote key={`bq-${keyIdx++}`}>{line.slice(2)}</blockquote>);
    } else if (line.startsWith('- [x] ') || line.startsWith('- ')) {
      listItems.push(
        line.startsWith('- [x] ') ? `✓ ${line.slice(6)}` : line.slice(2),
      );
    } else {
      flushList();
      nodes.push(
        <p key={`p-${keyIdx++}`} style={{ margin: '6px 0' }}>
          {line}
        </p>,
      );
    }
  }
  flushList();
  return <div className="hpw-md-preview">{nodes}</div>;
}

interface AiStyleSplitButtonProps {
  label: string;
  loadingLabel?: string;
  loading?: boolean;
  disabled?: boolean;
  selectedStyle: AiOptimizeStyle;
  defaultStyle: AiOptimizeStyle;
  mainTip: string;
  menuTitle: string;
  onMainClick: () => void;
  onSelectStyle: (style: AiOptimizeStyle) => void;
}

const AiStyleSplitButton: React.FC<AiStyleSplitButtonProps> = ({
  label,
  loadingLabel = '✨ 优化中...',
  loading = false,
  disabled = false,
  selectedStyle,
  defaultStyle,
  mainTip,
  menuTitle,
  onMainClick,
  onSelectStyle,
}) => {
  const [open, setOpen] = useState(false);
  const [positioned, setPositioned] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (disabled || loading) setOpen(false);
  }, [disabled, loading]);

  useLayoutEffect(() => {
    if (!open) {
      setPositioned(false);
      return;
    }
    const wrap = wrapRef.current;
    const menu = menuRef.current;
    if (!wrap || !menu) return;

    menu.style.animation = 'none';
    menu.style.transform = 'none';
    menu.style.top = '0px';
    menu.style.left = '0px';

    const rect = wrap.getBoundingClientRect();
    const originRect = menu.getBoundingClientRect();
    const cbLeft = originRect.left;
    const cbTop = originRect.top;

    let top = rect.bottom + 6;
    if (top + originRect.height > window.innerHeight - 10) {
      top = Math.max(10, rect.top - originRect.height - 6);
    }
    let left = rect.right - originRect.width;
    if (left + originRect.width > window.innerWidth - 10) {
      left = window.innerWidth - originRect.width - 10;
    }
    if (left < 10) left = 10;

    const finalTop = top - cbTop;
    const finalLeft = left - cbLeft;
    menu.style.top = `${finalTop}px`;
    menu.style.left = `${finalLeft}px`;
    menu.style.animation = '';
    menu.style.transform = '';
    menu.style.visibility = 'visible';

    setPos({ top: finalTop, left: finalLeft });
    setPositioned(true);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (wrapRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    const handleScroll = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      setOpen(false);
    };
    document.addEventListener('mousedown', handleDown);
    document.addEventListener('keydown', handleKey, true);
    document.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleDown);
      document.removeEventListener('keydown', handleKey, true);
      document.removeEventListener('scroll', handleScroll, true);
    };
  }, [open]);

  const isDisabled = disabled || loading;

  return (
    <>
      <div
        ref={wrapRef}
        className={`hpw-split-btn is-accent ${open ? 'is-open' : ''} ${isDisabled ? 'is-disabled' : ''}`}
      >
        <button
          type="button"
          className="hpw-split-main"
          disabled={isDisabled}
          data-tip={mainTip}
          onClick={() => {
            setOpen(false);
            onMainClick();
          }}
        >
          {loading ? loadingLabel : label}
        </button>
        <span className="hpw-split-divider" aria-hidden="true" />
        <button
          type="button"
          className="hpw-split-caret"
          disabled={isDisabled}
          aria-label="选择润色风格"
          aria-expanded={open}
          data-tip="选择其他风格临时生成（不影响全局设置）"
          onClick={() => setOpen((v) => !v)}
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
      </div>

      {open ? (
        <div
          ref={menuRef}
          className="hpw-select-menu"
          role="menu"
          style={{
            top: pos.top,
            left: pos.left,
            minWidth: 168,
            visibility: positioned ? 'visible' : 'hidden',
          }}
        >
          <div className="hpw-select-group-label" role="presentation">
            {menuTitle}
          </div>
          {AI_STYLE_OPTIONS.map((opt) => {
            const active = opt.value === selectedStyle;
            const isDefault = opt.value === defaultStyle;
            return (
              <button
                key={opt.value}
                type="button"
                role="menuitem"
                className={`hpw-select-option ${active ? 'is-active' : ''}`}
                onClick={() => {
                  setOpen(false);
                  onSelectStyle(opt.value);
                }}
              >
                <span className="hpw-select-option-left">
                  <span>{opt.label}</span>
                  {isDefault ? <span className="hpw-split-default-tag">默认</span> : null}
                </span>
                <span>{active ? '✓' : ''}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </>
  );
};

export const ReportDrawer: React.FC<ReportDrawerProps> = ({
  open,
  period,
  settings,
  viewingRecord,
  generated,
  existingSamePeriod,
  onClose,
  onSwitchPeriod,
  onReaggregate,
  onSaveArchive,
  onDeleteArchive,
  onToast,
}) => {
  const defaultStyleForPeriod = resolvePeriodAiStyle(settings, period);
  const [mode, setMode] = useState<'preview' | 'edit'>('preview');
  const [draftMarkdown, setDraftMarkdown] = useState('');
  const [beforeOptimizeMarkdown, setBeforeOptimizeMarkdown] = useState<string | null>(null);
  const [pendingOptimize, setPendingOptimize] = useState<PendingOptimize | null>(null);
  const [compareView, setCompareView] = useState<'split' | 'diff'>('split');
  const [selectedStyle, setSelectedStyle] = useState<AiOptimizeStyle>(defaultStyleForPeriod);
  const [optimizing, setOptimizing] = useState(false);
  const [optimizeProgress, setOptimizeProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setSelectedStyle(defaultStyleForPeriod);
  }, [defaultStyleForPeriod, open]);

  const activeTitle = viewingRecord?.title ?? generated?.title ?? '工作报告';
  const activePeriodKey = viewingRecord?.periodKey ?? generated?.periodKey ?? '';

  const diffLines = useMemo<DiffLine[]>(() => {
    // 流式生成中不做逐行 diff：正文仍在增长，diff 既无意义又会拖慢渲染
    if (!pendingOptimize || pendingOptimize.streaming) return [];
    return computeLineDiff(pendingOptimize.original, pendingOptimize.optimized);
  }, [pendingOptimize]);

  const diffStats = useMemo(() => {
    let added = 0;
    let removed = 0;
    for (const line of diffLines) {
      if (line.type === 'add') added++;
      else if (line.type === 'remove') removed++;
    }
    return { added, removed };
  }, [diffLines]);

  useEffect(() => {
    if (viewingRecord) {
      setDraftMarkdown(viewingRecord.markdown);
      setBeforeOptimizeMarkdown(null);
      setPendingOptimize(null);
    } else if (generated) {
      setDraftMarkdown(generated.markdown);
      setBeforeOptimizeMarkdown(null);
      setPendingOptimize(null);
    }
  }, [viewingRecord, generated]);

  useEffect(() => {
    if (!open) {
      setPendingOptimize(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pendingOptimize) {
          setPendingOptimize(null);
        } else {
          onClose();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose, pendingOptimize]);

  const handleCopy = async () => {
    const textToCopy = pendingOptimize ? pendingOptimize.optimized : draftMarkdown;
    try {
      await navigator.clipboard.writeText(textToCopy);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = textToCopy;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
    onToast(pendingOptimize ? '已复制优化后 Markdown 到剪贴板' : '已复制 Markdown 到剪贴板');
  };

  const handleAiOptimize = async (sourceMarkdown?: string, styleOverride?: AiOptimizeStyle) => {
    if (optimizing) return;
    const baseMarkdown = sourceMarkdown ?? draftMarkdown;
    if (!baseMarkdown.trim()) {
      onToast('当前报告内容为空，无法进行 AI 优化');
      return;
    }
    const targetStyle = styleOverride ?? selectedStyle;
    const sourceTaskIds =
      viewingRecord?.sourceTaskIds ?? generated?.allCoveredTaskIds ?? [];
    const payload = {
      period,
      title: activeTitle,
      markdown: baseMarkdown,
      style: targetStyle,
      sourceTaskIds: sourceTaskIds.length > 0 ? sourceTaskIds : undefined,
    };

    setOptimizing(true);
    setOptimizeProgress(null);
    try {
      let usedStyle: AiOptimizeStyle = targetStyle;
      const done = await api.optimizeReportStream(payload, (event) => {
        if (event.type === 'start') {
          setOptimizeProgress({ done: 0, total: event.total });
          setCompareView('split');
          if (event.prefix) {
            setPendingOptimize({
              original: baseMarkdown,
              optimized: event.prefix,
              model: '生成中',
              style: targetStyle,
              streaming: true,
            });
          }
          return;
        }
        if (event.type === 'preview') {
          setPendingOptimize({
            original: baseMarkdown,
            optimized: event.markdown,
            model: '生成中',
            style: targetStyle,
            streaming: true,
          });
          return;
        }
        if (event.type === 'chunk') {
          setOptimizeProgress({ done: event.index + 1, total: event.total });
        }
      });
      usedStyle = done.style ?? targetStyle;
      setPendingOptimize({
        original: baseMarkdown,
        optimized: done.markdown,
        model: done.model,
        style: usedStyle,
        streaming: false,
      });
      const modeText =
        done.mode === 'chunked'
          ? `分 ${done.chunkCount} 段并行生成${done.degradedCount > 0 ? `（${done.degradedCount} 段回退原文）` : ''}`
          : '整篇生成';
      onToast(
        `已按「${AI_STYLE_LABELS[usedStyle]}」完成 AI 优化（${done.model} · ${modeText}），请对比后决定是否采纳`,
      );
    } catch (streamErr) {
      // 流式通道不可用时回退到普通接口，保证功能可用
      try {
        const res = await api.optimizeReport(payload);
        const usedStyle = res.style ?? targetStyle;
        setPendingOptimize({
          original: baseMarkdown,
          optimized: res.markdown,
          model: res.model,
          style: usedStyle,
          streaming: false,
        });
        onToast(
          `已按「${AI_STYLE_LABELS[usedStyle]}」生成 AI 优化结果（${res.model} · 流式不可用已回退），请对比后决定是否采纳`,
        );
      } catch (err) {
        setPendingOptimize(null);
        onToast(
          err instanceof Error
            ? err.message
            : streamErr instanceof Error
              ? streamErr.message
              : 'AI 优化失败',
        );
      }
    } finally {
      setOptimizing(false);
      setOptimizeProgress(null);
    }
  };

  const handleAcceptOptimize = () => {
    if (!pendingOptimize) return;
    setBeforeOptimizeMarkdown(pendingOptimize.original);
    setDraftMarkdown(pendingOptimize.optimized);
    setPendingOptimize(null);
    onToast('已采纳 AI 优化结果');
  };

  const handleDiscardOptimize = () => {
    setPendingOptimize(null);
    onToast('已放弃本次 AI 优化，保留原稿');
  };

  return (
    <>
      <div
        className={`hpw-drawer-backdrop ${open ? 'is-open' : ''}`}
        onClick={onClose}
      />
      <section
        className={`hpw-drawer ${open ? 'is-open' : ''} ${pendingOptimize ? 'is-comparing' : ''}`}
        aria-label="报告工作台"
      >
        <div className="hpw-drawer-header">
          <div className="hpw-drawer-title">
            <span>📊</span>
            <span>
              {viewingRecord ? `已归档 · ${activeTitle}` : `实时聚合 · ${activeTitle}`}
            </span>
          </div>
          <button
            type="button"
            className="hpw-btn hpw-btn-icon hpw-btn-ghost"
            data-tip="关闭 (Esc)"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="hpw-drawer-meta">
          <div className="hpw-period-tabs">
            {ALL_PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                className={`hpw-period-tab ${period === p ? 'is-active' : ''}`}
                onClick={() => onSwitchPeriod(p)}
              >
                {PERIOD_LABELS[p]}
              </button>
            ))}
          </div>

          {viewingRecord ? (
            <div className="hpw-trace-box">
              <strong>已归档快照</strong> · 周期 <code>{activePeriodKey}</code> · 支持修改后重新保存，或供上级周期引用。
            </div>
          ) : generated ? (
            <div className="hpw-trace-box">
              <div>
                <strong>智能聚合溯源</strong>：
                {period === 'day' ? (
                  <>
                    统计今日 00:00 → 现在，共 <strong>{generated.supplementTasks.length}</strong> 条完成任务
                  </>
                ) : (
                  <>
                    引用 <strong>{generated.sourceReports.length}</strong> 份已归档报告 +{' '}
                    <strong>{generated.supplementTasks.length}</strong> 条新增完成任务
                  </>
                )}
              </div>
              {generated.sourceReports.length > 0 ? (
                <div className="hpw-trace-chips">
                  {generated.sourceReports.map((r) => (
                    <span key={r.id} className="hpw-trace-chip">
                      📄 {r.title}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className="hpw-drawer-toolbar">
          {pendingOptimize ? (
            <>
              <div className="hpw-segmented">
                <button
                  type="button"
                  className={`hpw-segmented-btn ${compareView === 'split' ? 'is-active' : ''}`}
                  onClick={() => setCompareView('split')}
                >
                  并排对比
                </button>
                <button
                  type="button"
                  className={`hpw-segmented-btn ${compareView === 'diff' ? 'is-active' : ''}`}
                  onClick={() => setCompareView('diff')}
                >
                  逐行 Diff
                </button>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                {optimizeProgress ? (
                  <span className="hpw-diff-stats">
                    {optimizeProgress.total > 1
                      ? `✨ ${optimizeProgress.done}/${optimizeProgress.total} 段`
                      : '✨ 实时生成中'}
                  </span>
                ) : null}
                <span className="hpw-diff-stats" data-tip={`模型：${pendingOptimize.model}`}>
                  <span className="is-add">+{diffStats.added}</span>
                  <span className="is-del">-{diffStats.removed}</span>
                </span>
                <button
                  type="button"
                  className="hpw-btn hpw-btn-sm hpw-btn-ghost"
                  disabled={optimizing}
                  onClick={handleDiscardOptimize}
                >
                  放弃
                </button>
                <AiStyleSplitButton
                  label="重新优化"
                  loading={optimizing}
                  selectedStyle={selectedStyle}
                  defaultStyle={defaultStyleForPeriod}
                  mainTip={`基于原稿按「${AI_STYLE_LABELS[selectedStyle]}」重新生成（右侧箭头可切换风格）`}
                  menuTitle="按指定风格重新优化"
                  onMainClick={() => void handleAiOptimize(pendingOptimize.original, selectedStyle)}
                  onSelectStyle={(nextStyle) => {
                    setSelectedStyle(nextStyle);
                    void handleAiOptimize(pendingOptimize.original, nextStyle);
                  }}
                />
                <button
                  type="button"
                  className="hpw-btn hpw-btn-sm hpw-btn-primary"
                  disabled={optimizing}
                  onClick={handleAcceptOptimize}
                >
                  ✓ 采纳优化结果
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="hpw-segmented">
                <button
                  type="button"
                  className={`hpw-segmented-btn ${mode === 'preview' ? 'is-active' : ''}`}
                  onClick={() => setMode('preview')}
                >
                  预览
                </button>
                <button
                  type="button"
                  className={`hpw-segmented-btn ${mode === 'edit' ? 'is-active' : ''}`}
                  onClick={() => setMode('edit')}
                >
                  编辑 Markdown
                </button>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {beforeOptimizeMarkdown !== null ? (
                  <button
                    type="button"
                    className="hpw-btn hpw-btn-sm hpw-btn-ghost"
                    disabled={optimizing}
                    data-tip="恢复 AI 优化前的原始报告内容"
                    onClick={() => {
                      setDraftMarkdown(beforeOptimizeMarkdown);
                      setBeforeOptimizeMarkdown(null);
                      onToast('已还原优化前原稿');
                    }}
                  >
                    ↩️ 还原原稿
                  </button>
                ) : null}
                <AiStyleSplitButton
                  label="✨ AI 一键优化"
                  loading={optimizing}
                  disabled={!draftMarkdown.trim()}
                  selectedStyle={selectedStyle}
                  defaultStyle={defaultStyleForPeriod}
                  mainTip={`按「${AI_STYLE_LABELS[selectedStyle]}」风格提炼汇报正文（右侧箭头可切换风格）`}
                  menuTitle="按指定风格优化"
                  onMainClick={() => void handleAiOptimize(undefined, selectedStyle)}
                  onSelectStyle={(nextStyle) => {
                    setSelectedStyle(nextStyle);
                    void handleAiOptimize(undefined, nextStyle);
                  }}
                />
                <button
                  type="button"
                  className="hpw-btn hpw-btn-sm"
                  disabled={optimizing}
                  data-tip="按最新任务与历史归档重新汇总"
                  onClick={onReaggregate}
                >
                  重新聚合
                </button>
                <button
                  type="button"
                  className="hpw-btn hpw-btn-sm"
                  data-tip="复制 Markdown 正文到剪贴板"
                  onClick={() => void handleCopy()}
                >
                  {copied ? '✓ 已复制' : '复制'}
                </button>
              </div>
            </>
          )}
        </div>

        <div className={`hpw-drawer-content ${pendingOptimize ? 'is-comparing' : ''}`}>
          {pendingOptimize ? (
            compareView === 'split' ? (
              <div className="hpw-compare-split">
                <div className="hpw-compare-col">
                  <div className="hpw-compare-col-head">
                    <span>优化前原稿</span>
                    <span className="hpw-compare-badge">原始</span>
                  </div>
                  <div className="hpw-compare-col-body">
                    {renderMarkdownBlocks(pendingOptimize.original)}
                  </div>
                </div>
                <div className="hpw-compare-col is-optimized">
                  <div className="hpw-compare-col-head">
                    <span>✨ AI 优化结果</span>
                    <span className="hpw-compare-badge is-brand">
                      {pendingOptimize.streaming
                        ? (optimizeProgress?.total ?? 1) > 1
                          ? `生成中 ${optimizeProgress?.done ?? 0}/${optimizeProgress?.total ?? 0} 段`
                          : '实时生成中…'
                        : `${pendingOptimize.model} · ${AI_STYLE_LABELS[pendingOptimize.style]}`}
                    </span>
                  </div>
                  <div className="hpw-compare-col-body">
                    {renderMarkdownBlocks(pendingOptimize.optimized)}
                  </div>
                </div>
              </div>
            ) : (
              <div className="hpw-diff-view">
                {diffLines.map((line, idx) => (
                  <div key={idx} className={`hpw-diff-line is-${line.type}`}>
                    <span className="hpw-diff-sign">
                      {line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '}
                    </span>
                    <span className="hpw-diff-text">{line.text || '\u00A0'}</span>
                  </div>
                ))}
              </div>
            )
          ) : mode === 'edit' ? (
            <textarea
              className="hpw-md-editor"
              value={draftMarkdown}
              onChange={(e) => setDraftMarkdown(e.target.value)}
            />
          ) : (
            renderMarkdownBlocks(draftMarkdown)
          )}
        </div>

        <div className="hpw-drawer-footer">
          <span style={{ fontSize: 11.5, color: 'var(--hpw-text-tertiary)' }}>
            {pendingOptimize
              ? '正在审阅 AI 优化对比：请点击上方「采纳优化结果」或「放弃」后再保存归档'
              : existingSamePeriod
                ? `当前周期（${activePeriodKey}）已有归档，保存将覆盖更新`
                : '保存后将归档至报告库，供上级周期汇总使用'}
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            {viewingRecord && !pendingOptimize ? (
              <button
                type="button"
                className="hpw-btn hpw-btn-sm hpw-btn-ghost"
                style={{ color: 'var(--hpw-danger)' }}
                onClick={() => void onDeleteArchive(viewingRecord.id)}
              >
                删除归档
              </button>
            ) : null}
            <button
              type="button"
              className="hpw-btn hpw-btn-sm hpw-btn-primary"
              disabled={saving || Boolean(pendingOptimize)}
              onClick={async () => {
                setSaving(true);
                try {
                  await onSaveArchive(draftMarkdown);
                } finally {
                  setSaving(false);
                }
              }}
            >
              {saving ? '保存中...' : existingSamePeriod ? '💾 更新归档' : '💾 保存归档'}
            </button>
          </div>
        </div>
      </section>
    </>
  );
};

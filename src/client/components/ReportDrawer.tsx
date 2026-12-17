import React, { useEffect, useState } from 'react';
import { api } from '../api';
import type { GeneratedReport, ReportPeriod, ReportRecord } from '../types';
import { PERIOD_LABELS } from '../utils';

interface ReportDrawerProps {
  open: boolean;
  period: ReportPeriod;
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

const ALL_PERIODS: ReportPeriod[] = [
  'day',
  'week',
  'month',
  'quarter',
  'half_year',
  'year',
];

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

export const ReportDrawer: React.FC<ReportDrawerProps> = ({
  open,
  period,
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
  const [mode, setMode] = useState<'preview' | 'edit'>('preview');
  const [draftMarkdown, setDraftMarkdown] = useState('');
  const [beforeOptimizeMarkdown, setBeforeOptimizeMarkdown] = useState<string | null>(null);
  const [optimizing, setOptimizing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);

  const activeTitle = viewingRecord?.title ?? generated?.title ?? '工作报告';
  const activePeriodKey = viewingRecord?.periodKey ?? generated?.periodKey ?? '';

  useEffect(() => {
    if (viewingRecord) {
      setDraftMarkdown(viewingRecord.markdown);
      setBeforeOptimizeMarkdown(null);
    } else if (generated) {
      setDraftMarkdown(generated.markdown);
      setBeforeOptimizeMarkdown(null);
    }
  }, [viewingRecord, generated]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const handleAiOptimize = async () => {
    if (optimizing) return;
    if (!draftMarkdown.trim()) {
      onToast('当前报告内容为空，无法进行 AI 优化');
      return;
    }
    setOptimizing(true);
    try {
      const prev = draftMarkdown;
      const res = await api.optimizeReport({
        period,
        title: activeTitle,
        markdown: prev,
      });
      setBeforeOptimizeMarkdown(prev);
      setDraftMarkdown(res.markdown);
      onToast(`已完成 AI 提炼优化（${res.model}）`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'AI 优化失败');
    } finally {
      setOptimizing(false);
    }
  };

  return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(draftMarkdown);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = draftMarkdown;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
    onToast('已复制 Markdown 到剪贴板');
  };

  const handleAiOptimize = async () => {
    if (optimizing) return;
    if (!draftMarkdown.trim()) {
      onToast('当前报告内容为空，无法进行 AI 优化');
      return;
    }
    setOptimizing(true);
    try {
      const prev = draftMarkdown;
      const res = await api.optimizeReport({
        period,
        title: activeTitle,
        markdown: prev,
      });
      setBeforeOptimizeMarkdown(prev);
      setDraftMarkdown(res.markdown);
      onToast(`已完成 AI 提炼优化（${res.model}）`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'AI 优化失败');
    } finally {
      setOptimizing(false);
    }
  };

  return (
    <>
      <div
        className={`hpw-drawer-backdrop ${open ? 'is-open' : ''}`}
        onClick={onClose}
      />
      <section className={`hpw-drawer ${open ? 'is-open' : ''}`} aria-label="报告工作台">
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
            <button
              type="button"
              className="hpw-btn hpw-btn-sm hpw-btn-accent-soft"
              disabled={optimizing || !draftMarkdown.trim()}
              data-tip="使用当前 DSH 模型合并零碎任务并提炼汇报正文"
              onClick={() => void handleAiOptimize()}
            >
              {optimizing ? '✨ 优化中...' : '✨ AI 一键优化'}
            </button>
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
        </div>

        <div className="hpw-drawer-content">
          {mode === 'edit' ? (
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
            {existingSamePeriod
              ? `当前周期（${activePeriodKey}）已有归档，保存将覆盖更新`
              : '保存后将归档至报告库，供上级周期汇总使用'}
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            {viewingRecord ? (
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
              disabled={saving}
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

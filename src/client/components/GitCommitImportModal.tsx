import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import type { GitCommitItem, Project, Task, TaskCategory } from '../types';
import { formatHHMM, formatYMD } from '../utils';

type DatePreset = '7d' | '30d' | 'this_month' | 'last_month' | 'custom';

function computePresetRange(preset: Exclude<DatePreset, 'custom'>): {
  since: string;
  until: string;
} {
  const now = new Date();
  if (preset === '7d') {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    return { since: formatYMD(start), until: '' };
  }
  if (preset === '30d') {
    const start = new Date(now);
    start.setDate(now.getDate() - 29);
    return { since: formatYMD(start), until: '' };
  }
  if (preset === 'this_month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { since: formatYMD(start), until: '' };
  }
  // last_month: 上月 1 日 ~ 上月最后一日
  const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const end = new Date(now.getFullYear(), now.getMonth(), 0);
  return { since: formatYMD(start), until: formatYMD(end) };
}

interface GitCommitImportModalProps {
  project: Project;
  categories: TaskCategory[];
  existingCommitHashes: Set<string>;
  initialCommits?: GitCommitItem[];
  initialAuthor?: string;
  defaultOnlyMine?: boolean;
  defaultCleanPrefix?: boolean;
  onClose: () => void;
  onImported: (tasks: Task[], importedCount: number) => void;
  onToast: (msg: string) => void;
}

export const GitCommitImportModal: React.FC<GitCommitImportModalProps> = ({
  project,
  categories,
  existingCommitHashes,
  initialCommits,
  initialAuthor,
  defaultOnlyMine = true,
  defaultCleanPrefix = true,
  onClose,
  onImported,
  onToast,
}) => {
  const defaultRange = useMemo(() => computePresetRange('7d'), []);
  const [preset, setPreset] = useState<DatePreset>('7d');
  const [sinceDate, setSinceDate] = useState(defaultRange.since);
  const [untilDate, setUntilDate] = useState(defaultRange.until);
  const [onlyMine, setOnlyMine] = useState(defaultOnlyMine);
  const [cleanPrefix, setCleanPrefix] = useState(defaultCleanPrefix);
  const [includeBodyNote, setIncludeBodyNote] = useState(true);

  const [commits, setCommits] = useState<GitCommitItem[]>(initialCommits ?? []);
  const [currentAuthor, setCurrentAuthor] = useState<string | undefined>(initialAuthor);
  const [loading, setLoading] = useState(!initialCommits);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [selectedHashes, setSelectedHashes] = useState<Set<string>>(() => {
    const set = new Set<string>();
    for (const c of initialCommits ?? []) {
      if (!existingCommitHashes.has(c.hash)) set.add(c.hash);
    }
    return set;
  });

  const skipFirstFetchRef = useRef(Boolean(initialCommits));
  const existingHashesRef = useRef(existingCommitHashes);
  existingHashesRef.current = existingCommitHashes;

  const fetchCommits = useCallback(
    async (since: string, until: string, mine: boolean) => {
      if (!project.repoPath) return;
      setLoading(true);
      setLoadError(null);
      try {
        const res = await api.getGitCommits({
          repoPath: project.repoPath,
          since: since ? `${since} 00:00:00` : undefined,
          until: until ? `${until} 23:59:59` : undefined,
          onlyMine: mine,
          limit: 120,
        });
        setCurrentAuthor(res.currentAuthor);
        if (!res.isGitRepo) {
          setCommits([]);
          setLoadError('该目录不是有效的 Git 仓库');
          return;
        }
        if (res.error) {
          setLoadError(res.error);
        }
        setCommits(res.commits);
        const existingSet = existingHashesRef.current;
        const nextSelected = new Set<string>();
        for (const c of res.commits) {
          if (!existingSet.has(c.hash)) nextSelected.add(c.hash);
        }
        setSelectedHashes(nextSelected);
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : '读取 Git 提交记录失败');
        setCommits([]);
      } finally {
        setLoading(false);
      }
    },
    [project.repoPath],
  );

  useEffect(() => {
    if (skipFirstFetchRef.current) {
      skipFirstFetchRef.current = false;
      return;
    }
    void fetchCommits(sinceDate, untilDate, onlyMine);
  }, [sinceDate, untilDate, onlyMine, fetchCommits]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, submitting]);

  const categoryMap = useMemo(() => {
    const m = new Map<string, TaskCategory>();
    for (const c of categories) m.set(c.name, c);
    return m;
  }, [categories]);

  const selectableCommits = useMemo(
    () => commits.filter((c) => !existingCommitHashes.has(c.hash)),
    [commits, existingCommitHashes],
  );

  const allSelected =
    selectableCommits.length > 0 &&
    selectableCommits.every((c) => selectedHashes.has(c.hash));

  const toggleAll = () => {
    if (allSelected) {
      setSelectedHashes(new Set());
    } else {
      setSelectedHashes(new Set(selectableCommits.map((c) => c.hash)));
    }
  };

  const toggleOne = (hash: string) => {
    setSelectedHashes((prev) => {
      const next = new Set(prev);
      if (next.has(hash)) next.delete(hash);
      else next.add(hash);
      return next;
    });
  };

  const handleSelectPreset = (nextPreset: Exclude<DatePreset, 'custom'>) => {
    const range = computePresetRange(nextPreset);
    setPreset(nextPreset);
    setSinceDate(range.since);
    setUntilDate(range.until);
  };

  const handleImport = async () => {
    if (submitting) return;
    const chosen = selectableCommits.filter((c) => selectedHashes.has(c.hash));
    if (chosen.length === 0) return;
    setSubmitting(true);
    try {
      const payload = chosen.map((c) => {
        const title = cleanPrefix ? c.cleanTitle : c.rawSubject;
        const category =
          cleanPrefix && c.inferredCategory && categoryMap.has(c.inferredCategory)
            ? c.inferredCategory
            : undefined;
        const note = includeBodyNote ? c.note : undefined;
        return {
          hash: c.hash,
          title,
          committedAt: c.committedAt,
          category,
          note,
        };
      });
      const res = await api.importGitCommits(project.id, payload);
      onImported(res.tasks, res.importedCount);
      onClose();
    } catch (err) {
      onToast(err instanceof Error ? err.message : '导入 Git 提交失败');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="hpw-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="hpw-modal hpw-modal-lg">
        <div className="hpw-modal-head">
          <span>🔀 从 Git 仓库导入已完成任务</span>
          <button
            type="button"
            className="hpw-btn hpw-btn-icon hpw-btn-ghost"
            data-tip="关闭"
            disabled={submitting}
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="hpw-modal-body">
          <div style={{ fontSize: 12.5, color: 'var(--hpw-text-secondary)', lineHeight: 1.5 }}>
            项目 <strong>「{project.name}」</strong> 已绑定本地仓库，可将近期提交直接导入为已完成任务（按提交时间记录完成时刻）。
          </div>

          {/* 快捷时间范围 + 自定义起始日期 */}
          <div className="hpw-git-filter-bar">
            <div className="hpw-git-presets">
              {(
                [
                  ['7d', '近 7 天'],
                  ['30d', '近 30 天'],
                  ['this_month', '本月'],
                  ['last_month', '上月'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`hpw-filter-pill ${preset === key ? 'is-active' : ''}`}
                  onClick={() => handleSelectPreset(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            <label className="hpw-git-date-wrap">
              <span>起始日期</span>
              <input
                type="date"
                className="hpw-git-date-input"
                value={sinceDate}
                max={formatYMD(new Date())}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) return;
                  setPreset('custom');
                  setSinceDate(val);
                  setUntilDate('');
                }}
              />
              {untilDate ? (
                <span style={{ fontSize: 11.5, color: 'var(--hpw-text-tertiary)' }}>
                  ~ {untilDate}
                </span>
              ) : null}
            </label>
          </div>

          {/* 过滤与规范清理选项 */}
          <div className="hpw-git-options-bar">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`hpw-git-toggle-chip ${onlyMine ? 'is-active' : ''}`}
                data-tip={
                  currentAuthor
                    ? `当前 Git 作者：${currentAuthor}`
                    : '未检测到本地 Git 作者配置，将展示全部提交'
                }
                onClick={() => setOnlyMine((v) => !v)}
              >
                {onlyMine ? '✓' : '○'} 仅我的提交
              </button>
              <button
                type="button"
                className={`hpw-git-toggle-chip ${cleanPrefix ? 'is-active' : ''}`}
                data-tip="去除 feat(scope): / fix: 等规范前缀，并自动匹配任务分类"
                onClick={() => setCleanPrefix((v) => !v)}
              >
                {cleanPrefix ? '✓' : '○'} 剔除规范前缀
              </button>
              <button
                type="button"
                className={`hpw-git-toggle-chip ${includeBodyNote ? 'is-active' : ''}`}
                data-tip="将多行提交正文写入任务备注字段"
                onClick={() => setIncludeBodyNote((v) => !v)}
              >
                {includeBodyNote ? '✓' : '○'} 正文存为备注
              </button>
            </div>

            {selectableCommits.length > 0 ? (
              <button
                type="button"
                className="hpw-btn hpw-btn-sm hpw-btn-ghost"
                onClick={toggleAll}
              >
                {allSelected ? '取消全选' : `全选 (${selectableCommits.length})`}
              </button>
            ) : null}
          </div>

          {/* 提交列表 */}
          {loading ? (
            <div className="hpw-empty">正在读取 Git 提交记录...</div>
          ) : loadError ? (
            <div
              className="hpw-notice-box"
              style={{
                background: 'var(--hpw-danger-soft)',
                borderColor: 'var(--hpw-danger)',
                color: 'var(--hpw-danger)',
              }}
            >
              {loadError}
            </div>
          ) : commits.length === 0 ? (
            <div className="hpw-empty">
              该时间范围内暂无符合条件的提交记录，可切换时间范围或关闭「仅我的提交」重试。
            </div>
          ) : (
            <div className="hpw-git-commit-list">
              {commits.map((c) => {
                const alreadyImported = existingCommitHashes.has(c.hash);
                const checked = !alreadyImported && selectedHashes.has(c.hash);
                const displayTitle = cleanPrefix ? c.cleanTitle : c.rawSubject;
                const matchedCat =
                  cleanPrefix && c.inferredCategory
                    ? categoryMap.get(c.inferredCategory)
                    : undefined;
                const dt = new Date(c.committedAt);

                return (
                  <div
                    key={c.hash}
                    className={`hpw-git-commit-item ${checked ? 'is-selected' : ''} ${
                      alreadyImported ? 'is-imported' : ''
                    }`}
                    style={{ cursor: alreadyImported ? 'default' : 'pointer' }}
                    onClick={() => {
                      if (!alreadyImported) toggleOne(c.hash);
                    }}
                  >
                    <button
                      type="button"
                      disabled={alreadyImported}
                      className={`hpw-checkbox ${checked || alreadyImported ? 'is-checked' : ''}`}
                      style={{ marginTop: 2 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (!alreadyImported) toggleOne(c.hash);
                      }}
                    >
                      <svg
                        width="11"
                        height="11"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3"
                      >
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </button>

                    <div className="hpw-git-commit-body">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span className="hpw-git-commit-title">{displayTitle}</span>
                        {matchedCat ? (
                          <span
                            className="hpw-cat-badge"
                            style={{
                              background: `${matchedCat.color}20`,
                              color: matchedCat.color,
                              borderColor: `${matchedCat.color}40`,
                            }}
                          >
                            {matchedCat.name}
                          </span>
                        ) : null}
                        {alreadyImported ? (
                          <span className="hpw-proj-tag">已导入</span>
                        ) : null}
                      </div>

                      {includeBodyNote && c.note ? (
                        <div className="hpw-git-commit-note">{c.note}</div>
                      ) : null}

                      <div className="hpw-git-commit-meta">
                        <span className="hpw-git-hash">{c.shortHash}</span>
                        <span>
                          {formatYMD(dt)} {formatHHMM(dt)}
                        </span>
                        {c.author ? <span>{c.author}</span> : null}
                        {cleanPrefix && c.rawSubject !== c.cleanTitle ? (
                          <span
                            style={{ opacity: 0.72 }}
                            data-tip={`原始提交：${c.rawSubject}`}
                          >
                            原：{c.rawSubject}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="hpw-modal-foot">
          <button
            type="button"
            className="hpw-btn hpw-btn-ghost"
            disabled={submitting}
            onClick={onClose}
          >
            暂不导入
          </button>
          <button
            type="button"
            className="hpw-btn hpw-btn-primary"
            disabled={submitting || selectedHashes.size === 0}
            onClick={() => void handleImport()}
          >
            {submitting ? '导入中...' : `导入所选 (${selectedHashes.size} 条)`}
          </button>
        </div>
      </div>
    </div>
  );
};

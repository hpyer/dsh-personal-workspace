import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import type { TaskCategory } from '../types';
import { pickRandomCategoryColor } from '../utils';
import { ColorPickerTrigger } from './ColorPickerPopover';

interface NewProjectModalProps {
  initialName?: string;
  initialRepoPath?: string;
  dropNotice?: string;
  onClose: () => void;
  onPickDirectory: () => Promise<string | null>;
  onCreate: (name: string, repoPath?: string) => Promise<void>;
}

export const NewProjectModal: React.FC<NewProjectModalProps> = ({
  initialName = '',
  initialRepoPath = '',
  dropNotice,
  onClose,
  onPickDirectory,
  onCreate,
}) => {
  const [name, setName] = useState(initialName);
  const [repoPath, setRepoPath] = useState(initialRepoPath);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await onCreate(trimmed, repoPath.trim() || undefined);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="hpw-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="hpw-modal">
        <div className="hpw-modal-head">
          <span>✨ 新建项目</span>
          <button
            type="button"
            className="hpw-btn hpw-btn-icon hpw-btn-ghost"
            data-tip="关闭"
            onClick={onClose}
          >
            ✕
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          <div className="hpw-modal-body">
            {dropNotice ? (
              <div className="hpw-notice-box">{dropNotice}</div>
            ) : null}
            <div className="hpw-field">
              <label>项目名称 *</label>
              <input
                ref={inputRef}
                className="hpw-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="例如：Q1 支付重构专项"
                required
              />
            </div>
            <div className="hpw-field">
              <label>绑定本地 Git 仓库目录（可选，创建后可自动读取近期提交）</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  className="hpw-input hpw-input-mono"
                  value={repoPath}
                  onChange={(e) => setRepoPath(e.target.value)}
                  placeholder="手动输入或点击右侧调用系统选择..."
                />
                <button
                  type="button"
                  className="hpw-btn"
                  data-tip="调用系统原生目录选择器"
                  onClick={async () => {
                    const picked = await onPickDirectory();
                    if (!picked) return;
                    setRepoPath(picked);
                    if (!name.trim()) {
                      try {
                        const info = await api.inspectDirectory(picked);
                        if (info.isDirectory && info.title) {
                          setName(info.title);
                        }
                      } catch {
                        // ignore
                      }
                    }
                  }}
                >
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />
                  </svg>
                  <span>选择目录</span>
                </button>
              </div>
            </div>
          </div>
          <div className="hpw-modal-foot">
            <button
              type="button"
              className="hpw-btn hpw-btn-ghost"
              onClick={onClose}
            >
              取消
            </button>
            <button
              type="submit"
              className="hpw-btn hpw-btn-primary"
              disabled={submitting || !name.trim()}
            >
              {submitting ? '创建中...' : '创建项目'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface CategoryModalProps {
  categories: TaskCategory[];
  onClose: () => void;
  onSaveCategories: (next: TaskCategory[]) => Promise<void>;
  onToast: (msg: string) => void;
}

export const CategoryModal: React.FC<CategoryModalProps> = ({
  categories,
  onClose,
  onSaveCategories,
  onToast,
}) => {
  const [list, setList] = useState<TaskCategory[]>(() =>
    categories.map((c) => ({ ...c })),
  );
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(() =>
    pickRandomCategoryColor(categories.map((c) => c.color)),
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const persist = async (next: TaskCategory[]) => {
    setList(next);
    await onSaveCategories(next);
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    if (list.some((c) => c.name === trimmed)) {
      onToast('该分类名称已存在');
      return;
    }
    const next: TaskCategory[] = [
      ...list,
      {
        id: `cat-${Date.now()}`,
        name: trimmed,
        color: newColor,
        order: list.length,
      },
    ];
    setNewName('');
    setNewColor(pickRandomCategoryColor(next.map((c) => c.color)));
    await persist(next);
    onToast(`已新增分类「${trimmed}」`);
  };

  return (
    <div
      className="hpw-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="hpw-modal">
        <div className="hpw-modal-head">
          <span>🏷️ 任务分类管理</span>
          <button
            type="button"
            className="hpw-btn hpw-btn-icon hpw-btn-ghost"
            data-tip="关闭"
            onClick={onClose}
          >
            ✕
          </button>
        </div>
        <div className="hpw-modal-body">
          <div className="hpw-notice-box">
            已录入任务保存的是<strong>分类名称快照</strong>，在此新增、改名、改色或删除分类，
            <strong>不会影响任何历史任务的分类名称</strong>。点击任意色点可打开配色组件（支持自定义调色盘）。
          </div>

          <form
            onSubmit={handleAdd}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '9px 10px',
              borderRadius: 9,
              background: 'var(--hpw-bg-primary)',
              border: '1px solid var(--hpw-border-primary)',
            }}
          >
            <ColorPickerTrigger
              color={newColor}
              tip="选择新分类配色"
              onChange={setNewColor}
            />
            <input
              className="hpw-input"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="输入新分类名称，如：线上排查、代码评审"
              required
            />
            <button type="submit" className="hpw-btn hpw-btn-primary">
              新增
            </button>
          </form>

          <div className="hpw-cat-manage-list">
            {list.map((cat) => (
              <div key={cat.id} className="hpw-cat-row">
                <ColorPickerTrigger
                  color={cat.color}
                  tip="点击修改配色"
                  onChange={(nextColor) => {
                    const next = list.map((c) =>
                      c.id === cat.id ? { ...c, color: nextColor } : c,
                    );
                    void persist(next);
                  }}
                />
                <input
                  className="hpw-input"
                  style={{ height: 28, flex: 1 }}
                  value={cat.name}
                  onChange={(e) => {
                    const val = e.target.value;
                    setList((prev) =>
                      prev.map((c) => (c.id === cat.id ? { ...c, name: val } : c)),
                    );
                  }}
                  onBlur={() => {
                    const trimmed = cat.name.trim();
                    if (!trimmed) return;
                    const next = list.map((c) =>
                      c.id === cat.id ? { ...c, name: trimmed } : c,
                    );
                    void persist(next);
                  }}
                />
                <button
                  type="button"
                  className="hpw-btn hpw-btn-sm hpw-btn-ghost"
                  style={{ color: 'var(--hpw-danger)' }}
                  onClick={() => {
                    const next = list.filter((c) => c.id !== cat.id);
                    void persist(next);
                    onToast(`已删除分类「${cat.name}」（历史任务保留原分类）`);
                  }}
                >
                  删除
                </button>
              </div>
            ))}
          </div>
        </div>
        <div className="hpw-modal-foot">
          <button type="button" className="hpw-btn hpw-btn-primary" onClick={onClose}>
            完成
          </button>
        </div>
      </div>
    </div>
  );
};

interface RenameProjectConfirmModalProps {
  oldName: string;
  newName: string;
  taskCount: number;
  onClose: () => void;
  onConfirm: (syncTaskProjectName: boolean) => Promise<void>;
}

export const RenameProjectConfirmModal: React.FC<RenameProjectConfirmModalProps> = ({
  oldName,
  newName,
  taskCount,
  onClose,
  onConfirm,
}) => {
  const [syncTasks, setSyncTasks] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, submitting]);

  const handleConfirm = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onConfirm(syncTasks);
      onClose();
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
      <div className="hpw-modal">
        <div className="hpw-modal-head">
          <span>✏️ 确认修改项目名称</span>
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
          <div style={{ fontSize: 13.5, lineHeight: 1.6, color: 'var(--hpw-text-primary)' }}>
            确定将项目名称从 <strong>「{oldName}」</strong> 修改为{' '}
            <strong>「{newName}」</strong> 吗？
          </div>

          <div className="hpw-highlight-box">
            <span>该项目下当前已存在历史任务</span>
            <span className="hpw-highlight-num">{taskCount} 条</span>
          </div>

          <div
            className="hpw-switch-row"
            onClick={() => setSyncTasks((v) => !v)}
          >
            <div className="hpw-switch-text">
              <span className="hpw-switch-title">同步修改历史任务</span>
              <span className="hpw-switch-desc">
                {syncTasks
                  ? `历史任务所属项目名称将同步更新为「${newName}」`
                  : `历史任务将保留原项目名称「${oldName}」，仅新任务使用新名称`}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={syncTasks}
              className={`hpw-switch ${syncTasks ? 'is-on' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                setSyncTasks((v) => !v);
              }}
            />
          </div>
        </div>
        <div className="hpw-modal-foot">
          <button
            type="button"
            className="hpw-btn hpw-btn-ghost"
            disabled={submitting}
            onClick={onClose}
          >
            取消
          </button>
          <button
            type="button"
            className="hpw-btn hpw-btn-primary"
            disabled={submitting}
            onClick={() => void handleConfirm()}
          >
            {submitting ? '保存中...' : '确认修改'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface DeleteProjectModalProps {
  projectName: string;
  todoCount: number;
  doneCount: number;
  onClose: () => void;
  onConfirm: (deleteTasks: boolean) => Promise<void>;
}

export const DeleteProjectModal: React.FC<DeleteProjectModalProps> = ({
  projectName,
  todoCount,
  doneCount,
  onClose,
  onConfirm,
}) => {
  const totalTasks = todoCount + doneCount;
  const [deleteTasks, setDeleteTasks] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, submitting]);

  const handleConfirm = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await onConfirm(totalTasks > 0 ? deleteTasks : false);
      onClose();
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
      <div className="hpw-modal">
        <div className="hpw-modal-head">
          <span>🗑️ 删除项目</span>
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
          <div style={{ fontSize: 13.5, lineHeight: 1.6, color: 'var(--hpw-text-primary)' }}>
            确定要删除项目 <strong>「{projectName}」</strong> 吗？删除后任务列表将自动切换回「全部项目」模式。
          </div>

          <div className={`hpw-highlight-box ${totalTasks > 0 ? 'is-danger' : ''}`}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={{ fontWeight: 600 }}>已存在任务数</span>
              {totalTasks > 0 ? (
                <span style={{ fontSize: 11.5, opacity: 0.85 }}>
                  待办 {todoCount} 条 · 已完成 {doneCount} 条
                </span>
              ) : (
                <span style={{ fontSize: 11.5, opacity: 0.85 }}>该项目下暂无任务</span>
              )}
            </div>
            <span className="hpw-highlight-num">{totalTasks} 条</span>
          </div>

          <div
            className={`hpw-switch-row ${totalTasks === 0 ? 'is-disabled' : ''}`}
            onClick={() => {
              if (totalTasks > 0) setDeleteTasks((v) => !v);
            }}
          >
            <div className="hpw-switch-text">
              <span className="hpw-switch-title">同步删除历史任务</span>
              <span className="hpw-switch-desc">
                {totalTasks === 0
                  ? '该项目下无历史任务'
                  : deleteTasks
                    ? `开启后将一并删除该项目下的 ${totalTasks} 条历史任务`
                    : '默认不删除，历史任务将在「全部项目」中保留并显示原项目名'}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={deleteTasks}
              disabled={totalTasks === 0}
              className={`hpw-switch ${deleteTasks ? 'is-on is-danger' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                if (totalTasks > 0) setDeleteTasks((v) => !v);
              }}
            />
          </div>
        </div>
        <div className="hpw-modal-foot">
          <button
            type="button"
            className="hpw-btn hpw-btn-ghost"
            disabled={submitting}
            onClick={onClose}
          >
            取消
          </button>
          <button
            type="button"
            className="hpw-btn hpw-btn-danger"
            disabled={submitting}
            onClick={() => void handleConfirm()}
          >
            {submitting ? '删除中...' : '确认删除'}
          </button>
        </div>
      </div>
    </div>
  );
};

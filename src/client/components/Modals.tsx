import React, { useEffect, useRef, useState } from 'react';
import type { TaskCategory } from '../types';
import { CAT_PALETTE } from '../utils';
import { ColorPickerTrigger } from './ColorPickerPopover';

interface NewProjectModalProps {
  onClose: () => void;
  onPickDirectory: () => Promise<string | null>;
  onCreate: (name: string, repoPath?: string) => Promise<void>;
}

export const NewProjectModal: React.FC<NewProjectModalProps> = ({
  onClose,
  onPickDirectory,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [repoPath, setRepoPath] = useState('');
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
              <label>绑定本地 Git 仓库目录（可选，Phase 2 用于提取提交记录）</label>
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
                    if (picked) setRepoPath(picked);
                  }}
                >
                  📂 选择目录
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
  const [newColor, setNewColor] = useState(CAT_PALETTE[0]);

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

import React, { useEffect, useMemo, useState } from 'react';
import type {
  AiOptimizeStyle,
  DefaultAiModelInfo,
  ReportPeriod,
  TaskCategory,
  ThemeColor,
  ThemeMode,
  WorkspaceSettings,
} from '../types';
import {
  AI_STYLE_OPTIONS,
  PERIOD_LABELS,
  WEEK_START_OPTIONS,
  normalizeWeekStartDay,
  pickRandomCategoryColor,
} from '../utils';
import { ColorPickerTrigger } from './ColorPickerPopover';
import { HpwSelect, type SelectOption } from './HpwSelect';

export type SettingsTab = 'appearance' | 'categories' | 'ai' | 'git';

interface SettingsModalProps {
  initialTab?: SettingsTab;
  settings: WorkspaceSettings;
  themeMode: ThemeMode;
  themeColor: ThemeColor;
  categories: TaskCategory[];
  defaultAiModel?: DefaultAiModelInfo | null;
  availableAiModels?: DefaultAiModelInfo[];
  onClose: (saved?: boolean) => void;
  onChangeThemeMode: (mode: ThemeMode) => void;
  onChangeThemeColor: (color: ThemeColor) => void;
  onSaveSettings: (next: WorkspaceSettings) => Promise<void>;
  onSaveCategories: (next: TaskCategory[]) => Promise<void>;
  onToast: (msg: string) => void;
}

const THEME_COLOR_PRESETS: Array<{ id: ThemeColor; label: string; swatch: string }> = [
  { id: 'indigo', label: '极光靛蓝', swatch: 'linear-gradient(135deg, #6366f1, #22d3ee)' },
  { id: 'ocean', label: '深海蔚蓝', swatch: 'linear-gradient(135deg, #3b82f6, #38bdf8)' },
  { id: 'emerald', label: '森屿青绿', swatch: 'linear-gradient(135deg, #10b981, #2dd4bf)' },
  { id: 'amber', label: '暖阳琥珀', swatch: 'linear-gradient(135deg, #f59e0b, #fb923c)' },
  { id: 'rose', label: '绯樱玫红', swatch: 'linear-gradient(135deg, #f43f5e, #ec4899)' },
  { id: 'violet', label: '星云紫韵', swatch: 'linear-gradient(135deg, #8b5cf6, #c084fc)' },
];

const ALL_PERIODS: ReportPeriod[] = [
  'day',
  'week',
  'month',
  'quarter',
  'half_year',
  'year',
];

const STYLE_OPTIONS: Array<{ value: AiOptimizeStyle; label: string }> = [
  { value: 'balanced', label: '均衡清晰（推荐）' },
  { value: 'concise', label: '极致精简' },
  { value: 'detailed', label: '详实完整' },
  { value: 'executive', label: '汇报导向' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  initialTab = 'appearance',
  settings,
  themeMode,
  themeColor,
  categories,
  defaultAiModel,
  availableAiModels = [],
  onClose,
  onChangeThemeMode,
  onChangeThemeColor,
  onSaveSettings,
  onSaveCategories,
  onToast,
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [draft, setDraft] = useState<WorkspaceSettings>(() => ({
    sidebarTitle: settings.sidebarTitle ?? '',
    userName: settings.userName ?? '',
    themeColor: settings.themeColor ?? themeColor,
    defaultShowDoneProjects: settings.defaultShowDoneProjects ?? false,
    defaultShowTodayDone: settings.defaultShowTodayDone ?? true,
    defaultShowEarlierDone: settings.defaultShowEarlierDone ?? false,
    defaultShowTaskNotes: settings.defaultShowTaskNotes ?? true,
    defaultTaskCategory: settings.defaultTaskCategory ?? '',
    showTaskDuration: settings.showTaskDuration ?? true,
    aiModelMode: settings.aiModelMode ?? 'system',
    aiCustomProvider: settings.aiCustomProvider ?? '',
    aiCustomModel: settings.aiCustomModel ?? '',
    aiOptimizeStyle: settings.aiOptimizeStyle ?? 'balanced',
    aiPeriodStyles: settings.aiPeriodStyles ? { ...settings.aiPeriodStyles } : {},
    aiCustomPrompt: settings.aiCustomPrompt ?? '',
    defaultReportPeriod: settings.defaultReportPeriod ?? 'day',
    weekStartDay: settings.weekStartDay ?? 1,
    gitDefaultOnlyMine: settings.gitDefaultOnlyMine ?? true,
    gitDefaultCleanPrefix: settings.gitDefaultCleanPrefix ?? true,
  }));
  const [saving, setSaving] = useState(false);

  // 分类管理状态（即时保存）
  const [catList, setCatList] = useState<TaskCategory[]>(() =>
    categories.map((c) => ({ ...c })),
  );
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState(() =>
    pickRandomCategoryColor(categories.map((c) => c.color)),
  );

  useEffect(() => {
    setCatList(categories.map((c) => ({ ...c })));
  }, [categories]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, saving]);

  const persistCategories = async (next: TaskCategory[]) => {
    setCatList(next);
    await onSaveCategories(next);
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    if (catList.some((c) => c.name === trimmed)) {
      onToast('该分类名称已存在');
      return;
    }
    const next: TaskCategory[] = [
      ...catList,
      {
        id: `cat-${Date.now()}`,
        name: trimmed,
        color: newCatColor,
        order: catList.length,
      },
    ];
    setNewCatName('');
    setNewCatColor(pickRandomCategoryColor(next.map((c) => c.color)));
    await persistCategories(next);
    onToast(`已新增分类「${trimmed}」`);
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await onSaveSettings(draft);
      onClose(true);
    } catch (err) {
      onToast(err instanceof Error ? err.message : '保存设置失败');
    } finally {
      setSaving(false);
    }
  };

  // 将 DSH 已配置的模型按 Provider 分组，顶部固定「跟随系统默认模型」
  const aiModelOptions = useMemo<SelectOption[]>(() => {
    const defaultLabel =
      defaultAiModel?.model
        ? `跟随系统默认（${defaultAiModel.model}）`
        : '跟随系统默认';

    const opts: SelectOption[] = [{ value: '', icon: '✨', label: defaultLabel }];

    const byProvider = new Map<string, DefaultAiModelInfo[]>();
    for (const m of availableAiModels) {
      const list = byProvider.get(m.provider) ?? [];
      list.push(m);
      byProvider.set(m.provider, list);
    }

    // 若已保存的自定义模型不在当前目录中，仍保留在对应分组下以防选中态丢失
    if (
      draft.aiModelMode === 'custom' &&
      draft.aiCustomProvider &&
      draft.aiCustomModel &&
      !availableAiModels.some(
        (m) => m.provider === draft.aiCustomProvider && m.model === draft.aiCustomModel,
      )
    ) {
      const list = byProvider.get(draft.aiCustomProvider) ?? [];
      list.push({ provider: draft.aiCustomProvider, model: draft.aiCustomModel });
      byProvider.set(draft.aiCustomProvider, list);
    }

    for (const [provider, models] of byProvider.entries()) {
      for (const m of models) {
        opts.push({
          value: `${m.provider}::${m.model}`,
          group: provider,
          label: m.label && m.label !== m.model ? `${m.label} (${m.model})` : m.model,
        });
      }
    }
    return opts;
  }, [availableAiModels, defaultAiModel, draft.aiModelMode, draft.aiCustomProvider, draft.aiCustomModel]);

  const currentAiModelValue =
    draft.aiModelMode === 'custom' && draft.aiCustomProvider && draft.aiCustomModel
      ? `${draft.aiCustomProvider}::${draft.aiCustomModel}`
      : '';

  const tabs: Array<{ id: SettingsTab; icon: string; label: string }> = [
    { id: 'appearance', icon: '🎨', label: '外观' },
    { id: 'categories', icon: '🏷️', label: '任务与分类' },
    { id: 'ai', icon: '🤖', label: 'AI 与报告' },
    { id: 'git', icon: '🔀', label: 'Git' },
  ];

  return (
    <div
      className="hpw-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="hpw-modal hpw-modal-lg hpw-settings-modal">
        <div className="hpw-modal-head">
          <span>⚙️ 系统设置</span>
          <button
            type="button"
            className="hpw-btn hpw-btn-icon hpw-btn-ghost"
            data-tip="关闭"
            onClick={() => onClose(false)}
          >
            ✕
          </button>
        </div>

        <div className="hpw-settings-tabs" role="tablist">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`hpw-settings-tab ${activeTab === tab.id ? 'is-active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <span>{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="hpw-modal-body hpw-settings-body">
          {activeTab === 'appearance' ? (
            <div className="hpw-settings-section">
              <div className="hpw-settings-two-col">
                <div className="hpw-field">
                  <label>侧边栏名称</label>
                  <input
                    className="hpw-input"
                    value={draft.sidebarTitle ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, sidebarTitle: e.target.value }))
                    }
                    placeholder="默认：我的工作台"
                    maxLength={40}
                  />
                  <span className="hpw-settings-hint">修改后如未生效请刷新页面</span>
                </div>

                <div className="hpw-field">
                  <label>问候称呼</label>
                  <input
                    className="hpw-input"
                    value={draft.userName ?? ''}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, userName: e.target.value }))
                    }
                    placeholder="如：Hpyer"
                    maxLength={40}
                  />
                </div>
              </div>

              <div className="hpw-settings-two-col">
                <div className="hpw-field">
                  <label>主题模式</label>
                  <HpwSelect
                    value={themeMode}
                    options={[
                      { value: 'system', icon: '💻', label: '跟随系统' },
                      { value: 'light', icon: '☀️', label: '浅色' },
                      { value: 'dark', icon: '🌙', label: '深色' },
                    ]}
                    onChange={(val) => onChangeThemeMode(val as ThemeMode)}
                  />
                </div>

                <div className="hpw-field">
                  <label>主题配色</label>
                  <div className="hpw-theme-swatches" role="radiogroup" aria-label="主题配色">
                    {THEME_COLOR_PRESETS.map((preset) => {
                      const active = (draft.themeColor ?? themeColor) === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          className={`hpw-theme-swatch ${active ? 'is-active' : ''}`}
                          style={{ background: preset.swatch }}
                          data-tip={preset.label}
                          onClick={() => {
                            setDraft((prev) => ({ ...prev, themeColor: preset.id }));
                            onChangeThemeColor(preset.id);
                          }}
                        >
                          {active ? '✓' : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="hpw-settings-divider" />

              <div className="hpw-settings-group-title">默认展开</div>
              <div className="hpw-settings-two-col">
                <label className="hpw-settings-toggle-row">
                  <span className="hpw-settings-toggle-title">已完成项目</span>
                  <input
                    type="checkbox"
                    checked={Boolean(draft.defaultShowDoneProjects)}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        defaultShowDoneProjects: e.target.checked,
                      }))
                    }
                  />
                </label>

                <label className="hpw-settings-toggle-row">
                  <span className="hpw-settings-toggle-title">今日已完成</span>
                  <input
                    type="checkbox"
                    checked={draft.defaultShowTodayDone !== false}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        defaultShowTodayDone: e.target.checked,
                      }))
                    }
                  />
                </label>

                <label className="hpw-settings-toggle-row">
                  <span className="hpw-settings-toggle-title">更早已完成</span>
                  <input
                    type="checkbox"
                    checked={Boolean(draft.defaultShowEarlierDone)}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        defaultShowEarlierDone: e.target.checked,
                      }))
                    }
                  />
                </label>

                <label className="hpw-settings-toggle-row">
                  <span className="hpw-settings-toggle-title">任务备注</span>
                  <input
                    type="checkbox"
                    checked={draft.defaultShowTaskNotes !== false}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        defaultShowTaskNotes: e.target.checked,
                      }))
                    }
                  />
                </label>
              </div>
            </div>
          ) : null}

          {activeTab === 'categories' ? (
            <div className="hpw-settings-section">
              <div className="hpw-settings-two-col">
                <div className="hpw-field">
                  <label>默认任务分类</label>
                  <HpwSelect
                    value={draft.defaultTaskCategory ?? ''}
                    options={[
                      {
                        value: '',
                        label: '无分类',
                        dotColor: 'var(--hpw-text-tertiary)',
                      },
                      {
                        value: '__last__',
                        label: '记住上次选择',
                        icon: '🕘',
                      },
                      ...catList.map((c) => ({
                        value: c.name,
                        label: c.name,
                        dotColor: c.color,
                      })),
                    ]}
                    onChange={(val) =>
                      setDraft((prev) => ({ ...prev, defaultTaskCategory: val }))
                    }
                  />
                </div>

                <div className="hpw-field">
                  <label>耗时展示</label>
                  <label className="hpw-settings-toggle-row hpw-settings-toggle-compact">
                    <span className="hpw-settings-toggle-title">显示任务耗时</span>
                    <input
                      type="checkbox"
                      checked={draft.showTaskDuration !== false}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          showTaskDuration: e.target.checked,
                        }))
                      }
                    />
                  </label>
                </div>
              </div>

              <div className="hpw-settings-divider" />
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span className="hpw-settings-group-title">分类管理</span>
                <span className="hpw-settings-hint">即时生效，不影响历史任务</span>
              </div>

              <form
                onSubmit={handleAddCategory}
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
                  color={newCatColor}
                  tip="选择配色"
                  onChange={setNewCatColor}
                />
                <input
                  className="hpw-input"
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="新分类名称"
                  required
                />
                <button type="submit" className="hpw-btn hpw-btn-primary">
                  新增
                </button>
              </form>

              <div className="hpw-cat-manage-list">
                {catList.map((cat) => (
                  <div key={cat.id} className="hpw-cat-row">
                    <ColorPickerTrigger
                      color={cat.color}
                      tip="点击修改配色"
                      onChange={(nextColor) => {
                        const next = catList.map((c) =>
                          c.id === cat.id ? { ...c, color: nextColor } : c,
                        );
                        void persistCategories(next);
                      }}
                    />
                    <input
                      className="hpw-input"
                      style={{ height: 28, flex: 1 }}
                      value={cat.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCatList((prev) =>
                          prev.map((c) => (c.id === cat.id ? { ...c, name: val } : c)),
                        );
                      }}
                      onBlur={() => {
                        const trimmed = cat.name.trim();
                        if (!trimmed) return;
                        const next = catList.map((c) =>
                          c.id === cat.id ? { ...c, name: trimmed } : c,
                        );
                        void persistCategories(next);
                      }}
                    />
                    <button
                      type="button"
                      className="hpw-btn hpw-btn-sm hpw-btn-ghost"
                      style={{ color: 'var(--hpw-danger)' }}
                      onClick={() => {
                        const next = catList.filter((c) => c.id !== cat.id);
                        void persistCategories(next);
                        onToast(`已删除分类「${cat.name}」（历史任务保留原分类）`);
                      }}
                    >
                      删除
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {activeTab === 'ai' ? (
            <div className="hpw-settings-section">
              <div className="hpw-settings-two-col">
                <div className="hpw-field">
                  <label>AI 模型</label>
                  <HpwSelect
                    value={currentAiModelValue}
                    options={aiModelOptions}
                    onChange={(val) => {
                      if (!val) {
                        setDraft((prev) => ({
                          ...prev,
                          aiModelMode: 'system',
                          aiCustomProvider: '',
                          aiCustomModel: '',
                        }));
                        return;
                      }
                      const idx = val.indexOf('::');
                      if (idx > 0) {
                        setDraft((prev) => ({
                          ...prev,
                          aiModelMode: 'custom',
                          aiCustomProvider: val.slice(0, idx),
                          aiCustomModel: val.slice(idx + 2),
                        }));
                      }
                    }}
                  />
                </div>

                <div className="hpw-field">
                  <label>全局默认润色风格</label>
                  <HpwSelect
                    value={draft.aiOptimizeStyle ?? 'balanced'}
                    options={STYLE_OPTIONS}
                    onChange={(val) =>
                      setDraft((prev) => ({
                        ...prev,
                        aiOptimizeStyle: val as AiOptimizeStyle,
                      }))
                    }
                  />
                </div>
              </div>

              <div className="hpw-settings-two-col">
                <div className="hpw-field">
                  <label>默认报告周期</label>
                  <HpwSelect
                    value={draft.defaultReportPeriod ?? 'day'}
                    options={ALL_PERIODS.map((p) => ({
                      value: p,
                      label: PERIOD_LABELS[p],
                    }))}
                    onChange={(val) =>
                      setDraft((prev) => ({
                        ...prev,
                        defaultReportPeriod: val as ReportPeriod,
                      }))
                    }
                  />
                </div>

                <div className="hpw-field">
                  <div className="hpw-field-label-row">
                    <label>周报起始日</label>
                    <span
                      className="hpw-help-tip"
                      role="img"
                      aria-label="周报起始日说明"
                      data-tip={'周报统计「起始日 00:00 → 当前时刻」，同时影响工作台「本周」统计\n已归档的历史报告不受影响'}
                    >
                      ?
                    </span>
                  </div>
                  <HpwSelect
                    value={String(normalizeWeekStartDay(draft.weekStartDay))}
                    options={WEEK_START_OPTIONS}
                    onChange={(val) =>
                      setDraft((prev) => ({
                        ...prev,
                        weekStartDay: normalizeWeekStartDay(Number(val)),
                      }))
                    }
                  />
                </div>
              </div>

              <div className="hpw-field">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <label>按周期自定义风格（可选）</label>
                  <span className="hpw-settings-hint">未指定时自动跟随全局默认风格</span>
                </div>
                <div className="hpw-period-style-grid">
                  {ALL_PERIODS.map((p) => {
                    const customStyle = draft.aiPeriodStyles?.[p] ?? '';
                    return (
                      <div key={p} className="hpw-period-style-item">
                        <span className="hpw-period-style-label">{PERIOD_LABELS[p]}</span>
                        <HpwSelect
                          value={customStyle}
                          variant="compact"
                          options={[
                            { value: '', label: '跟随全局' },
                            ...AI_STYLE_OPTIONS,
                          ]}
                          onChange={(val) =>
                            setDraft((prev) => {
                              const nextMap = { ...(prev.aiPeriodStyles ?? {}) };
                              if (!val) {
                                delete nextMap[p];
                              } else {
                                nextMap[p] = val as AiOptimizeStyle;
                              }
                              return { ...prev, aiPeriodStyles: nextMap };
                            })
                          }
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="hpw-field">
                <label>附加指令</label>
                <textarea
                  className="hpw-task-note-textarea"
                  value={draft.aiCustomPrompt ?? ''}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, aiCustomPrompt: e.target.value }))
                  }
                  placeholder="可选，如：每条不超过 35 字"
                  maxLength={500}
                />
              </div>
            </div>
          ) : null}

          {activeTab === 'git' ? (
            <div className="hpw-settings-section">
              <div className="hpw-settings-two-col">
                <label className="hpw-settings-toggle-row">
                  <div>
                    <div className="hpw-settings-toggle-title">默认仅看我的提交</div>
                    <div className="hpw-settings-hint">按本地 Git 作者过滤</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.gitDefaultOnlyMine !== false}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        gitDefaultOnlyMine: e.target.checked,
                      }))
                    }
                  />
                </label>

                <label className="hpw-settings-toggle-row">
                  <div>
                    <div className="hpw-settings-toggle-title">自动清洗前缀并匹配分类</div>
                    <div className="hpw-settings-hint">去除 feat:/fix: 等规范前缀</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={draft.gitDefaultCleanPrefix !== false}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        gitDefaultCleanPrefix: e.target.checked,
                      }))
                    }
                  />
                </label>
              </div>
            </div>
          ) : null}
        </div>

        <div className="hpw-modal-foot">
          <button
            type="button"
            className="hpw-btn hpw-btn-ghost"
            onClick={() => onClose(false)}
            disabled={saving}
          >
            取消
          </button>
          <button
            type="button"
            className="hpw-btn hpw-btn-primary"
            onClick={() => void handleSave()}
            disabled={saving}
          >
            {saving ? '保存中...' : '保存设置'}
          </button>
        </div>
      </div>
    </div>
  );
};
import type { AiOptimizeStyle, ReportPeriod } from './types.js';

export interface ModelSelection {
  provider: string;
  model: string;
}

export interface AvailableAiModel {
  provider: string;
  model: string;
  label?: string;
}

export interface AgentDefaultModelService {
  currentSelection(): ModelSelection | undefined;
  listModels?: () => unknown;
  getModels?: () => unknown;
}

export interface LlmStreamChunk {
  type: string;
  text?: string;
}

export interface LlmGenerateOptions {
  provider: string;
  model: string;
  messages: Array<{
    role: 'user';
    content: Array<{ type: 'text'; text: string }>;
  }>;
  system?: string;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface LlmRuntimeService {
  stream(options: LlmGenerateOptions): AsyncIterable<LlmStreamChunk>;
  listModels?: (provider?: string) => unknown;
  getModels?: (provider?: string) => unknown;
  listProviders?: () => unknown;
}

export interface AiRuntimeHolder {
  llm?: LlmRuntimeService;
  agentDefaultModel?: AgentDefaultModelService;
}

function normalizeModelList(raw: unknown, fallbackProvider?: string): AvailableAiModel[] {
  if (!Array.isArray(raw)) return [];
  const results: AvailableAiModel[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string') {
      const model = item.trim();
      if (!fallbackProvider || !model) continue;
      const key = `${fallbackProvider}::${model}`;
      if (seen.has(key)) continue;
      seen.add(key);
      results.push({ provider: fallbackProvider, model });
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const provider =
      typeof obj.provider === 'string' && obj.provider.trim()
        ? obj.provider.trim()
        : typeof obj.providerId === 'string' && obj.providerId.trim()
          ? obj.providerId.trim()
          : (fallbackProvider ?? '');
    const model =
      typeof obj.id === 'string' && obj.id.trim()
        ? obj.id.trim()
        : typeof obj.model === 'string' && obj.model.trim()
          ? obj.model.trim()
          : typeof obj.name === 'string' && obj.name.trim()
            ? obj.name.trim()
            : '';
    if (!provider || !model) continue;
    const key = `${provider}::${model}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const label =
      typeof obj.label === 'string' && obj.label.trim()
        ? obj.label.trim()
        : typeof obj.displayName === 'string' && obj.displayName.trim()
          ? obj.displayName.trim()
          : typeof obj.name === 'string' && obj.name.trim() && obj.name.trim() !== model
            ? obj.name.trim()
            : undefined;
    results.push({ provider, model, label });
  }
  return results;
}

function extractProviderIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    let id = '';
    if (typeof item === 'string') {
      id = item.trim();
    } else if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      if (typeof obj.id === 'string') id = obj.id.trim();
      else if (typeof obj.provider === 'string') id = obj.provider.trim();
      else if (typeof obj.name === 'string') id = obj.name.trim();
    }
    if (id && !seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }
  return ids;
}

const MODEL_LIST_TIMEOUT_MS = 3_000;
const MODEL_CACHE_TTL_MS = 60_000;

interface ModelCacheEntry {
  models: AvailableAiModel[];
  expiresAt: number;
  inFlight?: Promise<AvailableAiModel[]>;
}

const modelCacheByHolder = new WeakMap<AiRuntimeHolder, ModelCacheEntry>();

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export function getCachedAvailableModels(
  holder: AiRuntimeHolder | undefined,
): AvailableAiModel[] {
  if (!holder) return [];
  const cached = modelCacheByHolder.get(holder);
  if (!cached || Date.now() >= cached.expiresAt) return [];
  return cached.models;
}

async function discoverAvailableModelsUncached(
  holder: AiRuntimeHolder,
): Promise<AvailableAiModel[]> {
  const merged: AvailableAiModel[] = [];
  const seen = new Set<string>();
  const append = (items: AvailableAiModel[]) => {
    for (const item of items) {
      const key = `${item.provider}::${item.model}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
  };

  // 1. DSH 标准方式：先通过 ctx.llm.listProviders() 获取所有已注册 Provider，再并发调用 ctx.llm.listModels(provider)（带超时保护）
  if (typeof holder.llm?.listProviders === 'function' && typeof holder.llm?.listModels === 'function') {
    try {
      const providersRaw = await withTimeout(
        Promise.resolve(holder.llm.listProviders()),
        MODEL_LIST_TIMEOUT_MS,
      );
      const providerIds = extractProviderIds(providersRaw);
      const settled = await Promise.allSettled(
        providerIds.map(async (providerId) => {
          const modelsRaw = await withTimeout(
            Promise.resolve(holder.llm!.listModels!(providerId)),
            MODEL_LIST_TIMEOUT_MS,
          );
          return normalizeModelList(modelsRaw, providerId);
        }),
      );
      for (const item of settled) {
        if (item.status === 'fulfilled') {
          append(item.value);
        }
      }
    } catch {
      // ignore
    }
  }

  if (merged.length > 0) return merged;

  // 2. 兼容无参 listModels() / getModels() 的运行时变体
  const candidates: Array<(() => unknown) | undefined> = [
    holder.llm?.listModels?.bind(holder.llm),
    holder.llm?.getModels?.bind(holder.llm),
    holder.agentDefaultModel?.listModels?.bind(holder.agentDefaultModel),
    holder.agentDefaultModel?.getModels?.bind(holder.agentDefaultModel),
  ];
  for (const fn of candidates) {
    if (typeof fn !== 'function') continue;
    try {
      const res = await withTimeout(Promise.resolve(fn()), MODEL_LIST_TIMEOUT_MS);
      append(normalizeModelList(res));
      if (merged.length > 0) return merged;
    } catch {
      // ignore unsupported/failed probe
    }
  }
  return merged;
}

export async function discoverAvailableModels(
  holder: AiRuntimeHolder | undefined,
  options?: { forceRefresh?: boolean },
): Promise<AvailableAiModel[]> {
  if (!holder) return [];
  const existing = modelCacheByHolder.get(holder);
  const now = Date.now();
  if (!options?.forceRefresh && existing && now < existing.expiresAt) {
    return existing.models;
  }
  if (existing?.inFlight) {
    return existing.inFlight;
  }

  const inFlight = discoverAvailableModelsUncached(holder)
    .then((models) => {
      modelCacheByHolder.set(holder, {
        models,
        expiresAt: Date.now() + MODEL_CACHE_TTL_MS,
      });
      return models;
    })
    .catch(() => {
      if (existing) {
        modelCacheByHolder.set(holder, {
          models: existing.models,
          expiresAt: existing.expiresAt,
        });
        return existing.models;
      }
      return [];
    });

  modelCacheByHolder.set(holder, {
    models: existing?.models ?? [],
    expiresAt: existing?.expiresAt ?? 0,
    inFlight,
  });

  return inFlight;
}

const OPTIMIZE_TIMEOUT_MS = 60_000;

const PERIOD_STYLE_GUIDE: Record<ReportPeriod, string> = {
  day: '日报：侧重今日核心推进事项、已完成交付与关键问题处理，条理清晰、精炼准确。',
  week: '周报：按项目归纳本周主要进展与阶段性交付，将同类零散任务合并提炼，突出产出。',
  month:
    '月报：面向月度复盘与汇报，重点将同一项目下零碎、重复的任务合并归纳为成果条目，突出重点项目推进与关键里程碑。',
  quarter:
    '季报：面向季度总结，高度凝练各项目的核心成果、工程质量/效率提升与关键突破，避免流水账。',
  half_year:
    '半年报：从项目维度提炼半年内的关键产出、架构或流程沉淀与业务价值，语言专业干练。',
  year: '年报：面向年度述职与总结，高度概括全年重点项目成果、关键突破与能力沉淀，结构清晰、重点突出。',
};

const OPTIMIZE_STYLE_PROMPTS: Record<AiOptimizeStyle, string> = {
  balanced:
    '表达均衡清晰：兼顾业务进展与关键技术/执行细节，条理分明；如有任务补充备注，可提炼关键上下文做简明补充。',
  concise:
    '极致精简：每条成果控制在 1 句话内，只保留核心结论与关键产出；任务补充备注仅用于理解与合并同类项，不要展开冗长细节。',
  detailed:
    '详实完整：保留并充分吸收任务补充备注中的背景、推进过程、关键数据、技术方案与遗留/下一步说明，使每条成果内容充实有据。',
  executive:
    '汇报导向：突出业务价值、关键结果/指标、里程碑达成与风险/阻塞点，优先从任务补充备注中提炼管理层关注的影响面与结论。',
};

const MAX_SINGLE_NOTE_CHARS = 300;
const MAX_TOTAL_NOTES_CHARS = 6_000;

export interface TaskNoteContext {
  projectName: string;
  title: string;
  category?: string;
  note: string;
}

function formatTaskNoteContextLines(taskNotes?: TaskNoteContext[]): string[] {
  if (!Array.isArray(taskNotes) || taskNotes.length === 0) return [];
  const lines: string[] = [];
  let totalChars = 0;

  for (const item of taskNotes) {
    const rawNote = item.note.replace(/\r\n/g, '\n').trim();
    if (!rawNote) continue;
    const compactNote = rawNote
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .join('；');
    if (!compactNote) continue;

    const clipped =
      compactNote.length > MAX_SINGLE_NOTE_CHARS
        ? `${compactNote.slice(0, MAX_SINGLE_NOTE_CHARS)}…`
        : compactNote;
    const catPart = item.category ? `[${item.category}]` : '';
    const line = `- [${item.projectName}]${catPart} ${item.title}：${clipped}`;

    if (totalChars + line.length > MAX_TOTAL_NOTES_CHARS) {
      break;
    }
    lines.push(line);
    totalChars += line.length;
  }

  return lines;
}

function stripOuterMarkdownFence(text: string): string {
  const trimmed = text.trim();
  const match = trimmed.match(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/i);
  return match ? match[1].trim() : trimmed;
}

export async function optimizeReportWithLlm(
  holder: AiRuntimeHolder | undefined,
  input: {
    period: ReportPeriod;
    title: string;
    markdown: string;
    overrideModel?: { provider?: string; model?: string };
    style?: AiOptimizeStyle;
    customPrompt?: string;
    taskNotes?: TaskNoteContext[];
  },
): Promise<{ markdown: string; provider: string; model: string }> {
  const llm = holder?.llm;
  const modelService = holder?.agentDefaultModel;
  if (!llm || typeof llm.stream !== 'function') {
    throw new Error('当前 DSH 环境未提供模型推理服务（ctx.llm），暂不支持 AI 一键优化');
  }

  const customProvider = input.overrideModel?.provider?.trim();
  const customModel = input.overrideModel?.model?.trim();
  const selection =
    customProvider && customModel
      ? { provider: customProvider, model: customModel }
      : modelService?.currentSelection();

  if (!selection?.provider || !selection?.model) {
    throw new Error('当前未选择默认模型，请先在 DSH 中配置默认模型或在工作台设置中指定模型');
  }

  const rawMarkdown = input.markdown.trim();
  if (!rawMarkdown) {
    throw new Error('当前报告内容为空，无法进行 AI 优化');
  }

  const styleGuide =
    (input.style && OPTIMIZE_STYLE_PROMPTS[input.style]) || OPTIMIZE_STYLE_PROMPTS.balanced;
  const customInstruction = input.customPrompt?.trim();

  const systemLines = [
    '你是一个专业的个人工作报告提炼助手。你的任务是将用户基于原始任务与阶段记录生成的 Markdown 工作报告，整理润色为适合向上级汇报或自我复盘的高质量工作报告。',
    '',
    '请严格遵守以下规则：',
    '1. 事实严谨：严禁编造原文与任务补充备注中不存在的项目、任务、数据或成果。',
    '2. 合并降噪：将同一项目下零碎、重复或细粒度的任务（如多次同类修复、样式微调、杂项提交）合并归纳为精炼的成果条目，去除流水账感。',
    '3. 保留结构标识：保留原文的一级标题（# ...）和统计范围引用行（> ...，如有），正文使用简洁的二级/三级标题（## / ###）与无序列表（- ）。',
    '4. 禁止输出多余解释：直接输出优化后的完整 Markdown 正文，不要在前后添加寒暄或代码块围栏（```）。',
    `5. 周期文风要求：${PERIOD_STYLE_GUIDE[input.period] ?? PERIOD_STYLE_GUIDE.day}`,
    `6. 润色风格偏好：${styleGuide}`,
  ];
  if (customInstruction) {
    systemLines.push(`7. 用户附加要求：${customInstruction}`);
  }
  const systemPrompt = systemLines.join('\n');

  const noteLines = formatTaskNoteContextLines(input.taskNotes);
  const userPromptParts = [
    `报告标题：${input.title}`,
    `报告周期：${input.period}`,
    '',
    '以下为原始报告 Markdown 内容，请进行合并提炼与润色优化：',
    '',
    rawMarkdown,
  ];
  if (noteLines.length > 0) {
    userPromptParts.push(
      '',
      '以下为本次报告涉及任务的补充备注（均属真实工作记录，请按当前润色风格酌情融入，切勿编造未提及内容）：',
      ...noteLines,
    );
  }
  const userPrompt = userPromptParts.join('\n');

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), OPTIMIZE_TIMEOUT_MS);

  let collected = '';
  try {
    for await (const chunk of llm.stream({
      provider: selection.provider,
      model: selection.model,
      system: systemPrompt,
      messages: [
        {
          role: 'user',
          content: [{ type: 'text', text: userPrompt }],
        },
      ],
      temperature: 0.3,
      signal: ctrl.signal,
    })) {
      if (chunk.type === 'text-delta' && typeof chunk.text === 'string') {
        collected += chunk.text;
      }
    }
  } catch (err) {
    if (ctrl.signal.aborted) {
      throw new Error('AI 优化报告超时，请稍后重试');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }

  const cleaned = stripOuterMarkdownFence(collected);
  if (!cleaned) {
    throw new Error('模型未返回有效内容，请稍后重试');
  }

  return {
    markdown: `${cleaned}\n`,
    provider: selection.provider,
    model: selection.model,
  };
}

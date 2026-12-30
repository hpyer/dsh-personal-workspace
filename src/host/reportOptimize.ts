import {
  mergeOptimizedChunks,
  splitMarkdownForOptimize,
  type MarkdownChunk,
} from './markdownChunks.js';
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
/** 分片并行上限：兼顾提速与 Provider 限流 */
const OPTIMIZE_CONCURRENCY = 3;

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

function formatTaskNoteContextLines(
  taskNotes?: TaskNoteContext[],
  include?: (item: TaskNoteContext) => boolean,
): string[] {
  if (!Array.isArray(taskNotes) || taskNotes.length === 0) return [];
  const lines: string[] = [];
  let totalChars = 0;

  for (const item of taskNotes) {
    if (include && !include(item)) continue;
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

function buildSystemPrompt(
  input: {
    period: ReportPeriod;
    style: AiOptimizeStyle;
    customPrompt?: string;
  },
  chunked: boolean,
): string {
  const styleGuide = OPTIMIZE_STYLE_PROMPTS[input.style];
  const systemLines = [
    '你是一个专业的个人工作报告提炼助手。你的任务是将用户基于原始任务与阶段记录生成的 Markdown 工作报告，整理润色为适合向上级汇报或自我复盘的高质量工作报告。',
    '',
    '请严格遵守以下规则：',
    '1. 事实严谨：严禁编造原文与任务补充备注中不存在的项目、任务、数据或成果。',
    '2. 合并降噪：将同一项目下零碎、重复或细粒度的任务（如多次同类修复、样式微调、杂项提交）合并归纳为精炼的成果条目，去除流水账感。',
  ];
  if (chunked) {
    systemLines.push(
      '3. 分段处理：本次只提供报告中的一个片段，你只需输出该片段优化后的 Markdown；保留片段原有的二级/三级标题（## / ###）与无序列表结构，不要输出一级标题（# ...）、统计范围引用行（> ...）或代码块围栏。',
      '4. 禁止输出多余解释：不要补充片段之外的项目或成果，直接输出片段正文，不要添加寒暄、总结或说明文字。',
    );
  } else {
    systemLines.push(
      '3. 保留结构标识：保留原文的一级标题（# ...）和统计范围引用行（> ...，如有），正文使用简洁的二级/三级标题（## / ###）与无序列表（- ）。',
      '4. 禁止输出多余解释：直接输出优化后的完整 Markdown 正文，不要在前后添加寒暄或代码块围栏（```）。',
    );
  }
  systemLines.push(
    `5. 周期文风要求：${PERIOD_STYLE_GUIDE[input.period] ?? PERIOD_STYLE_GUIDE.day}`,
    `6. 润色风格偏好：${styleGuide}`,
  );
  const customInstruction = input.customPrompt?.trim();
  if (customInstruction) {
    systemLines.push(`7. 用户附加要求：${customInstruction}`);
  }
  return systemLines.join('\n');
}

function buildSingleUserPrompt(
  input: { title: string; period: ReportPeriod },
  markdown: string,
  noteLines: string[],
): string {
  const userPromptParts = [
    `报告标题：${input.title}`,
    `报告周期：${input.period}`,
    '',
    '以下为原始报告 Markdown 内容，请进行合并提炼与润色优化：',
    '',
    markdown,
  ];
  if (noteLines.length > 0) {
    userPromptParts.push(
      '',
      '以下为本次报告涉及任务的补充备注（均属真实工作记录，请按当前润色风格酌情融入，切勿编造未提及内容）：',
      ...noteLines,
    );
  }
  return userPromptParts.join('\n');
}

function buildChunkUserPrompt(
  input: { title: string; period: ReportPeriod },
  chunk: MarkdownChunk,
  total: number,
  noteLines: string[],
): string {
  const headingPart = chunk.heading ? `（起始标题：${chunk.heading}）` : '';
  const parts = [
    `报告标题：${input.title}`,
    `报告周期：${input.period}`,
    `片段：第 ${chunk.index + 1}/${total} 段${headingPart}`,
    '',
    '以下是该片段的原始 Markdown，请只优化这一片段：',
    '',
    chunk.markdown,
  ];
  if (noteLines.length > 0) {
    parts.push(
      '',
      '以下为该片段相关任务的补充备注（真实工作记录，可酌情融入，切勿编造未提及内容）：',
      ...noteLines,
    );
  }
  return parts.join('\n');
}

async function runCompletion(
  llm: LlmRuntimeService,
  selection: ModelSelection,
  system: string,
  user: string,
  parentSignal?: AbortSignal,
  onDelta?: (delta: string) => void,
): Promise<string> {
  const ctrl = new AbortController();
  const onParentAbort = () => ctrl.abort();
  if (parentSignal?.aborted) ctrl.abort();
  parentSignal?.addEventListener('abort', onParentAbort);
  const timer = setTimeout(() => ctrl.abort(), OPTIMIZE_TIMEOUT_MS);

  let collected = '';
  try {
    for await (const chunk of llm.stream({
      provider: selection.provider,
      model: selection.model,
      system,
      messages: [
        {
          role: 'user',
          content: [{ type: 'text', text: user }],
        },
      ],
      temperature: 0.3,
      signal: ctrl.signal,
    })) {
      if (chunk.type === 'text-delta' && typeof chunk.text === 'string') {
        collected += chunk.text;
        onDelta?.(chunk.text);
      }
    }
  } catch (err) {
    if (ctrl.signal.aborted) {
      throw new Error(
        parentSignal?.aborted
          ? 'AI 优化已取消'
          : 'AI 优化报告超时，请稍后重试',
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
    parentSignal?.removeEventListener('abort', onParentAbort);
  }

  const cleaned = stripOuterMarkdownFence(collected);
  if (!cleaned) {
    throw new Error('模型未返回有效内容，请稍后重试');
  }
  return cleaned;
}

export interface OptimizeProgress {
  /** 已完成到第几段（0 起） */
  index: number;
  total: number;
  /** 截至当前已完成的 Markdown（含报告头部） */
  markdown: string;
}

export interface OptimizeReportResult {
  markdown: string;
  provider: string;
  model: string;
  mode: 'single' | 'chunked';
  chunkCount: number;
  /** 失败后回退原文的分片数 */
  degradedCount: number;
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
    /** 分片并发上限，默认 3 */
    concurrency?: number;
    /** 外部取消信号（客户端断开连接时触发） */
    signal?: AbortSignal;
    /** 开始生成时回调一次，告知单次还是分片模式，以及分片模式下已固定的报告头部 */
    onStart?: (info: {
      mode: 'single' | 'chunked';
      total: number;
      prefix?: string;
    }) => void;
    /** 生成过程中推送当前完整预览正文（节流） */
    onPreview?: (markdown: string) => void;
    /** 每个分片按顺序完成时回调，用于流式渲染 */
    onChunk?: (progress: OptimizeProgress) => void;
  },
): Promise<OptimizeReportResult> {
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

  const style: AiOptimizeStyle =
    input.style && OPTIMIZE_STYLE_PROMPTS[input.style] ? input.style : 'balanced';
  const { header, chunks } = splitMarkdownForOptimize(rawMarkdown);
  const total = chunks.length;
  const chunked = total >= 2;
  const prefix = chunked && header ? `${header}\n\n` : '';
  input.onStart?.({
    mode: chunked ? 'chunked' : 'single',
    total: chunked ? total : 1,
    prefix,
  });

  // 实时预览节流：按字符增量与时间间隔触发，避免每个 token 都推送
  let previewBuilder: () => string = () => '';
  let lastPreviewAt = 0;
  let lastPreviewLength = 0;
  const maybePreview = (force = false) => {
    if (!input.onPreview) return;
    const markdown = previewBuilder();
    const now = Date.now();
    const grown = markdown.length - lastPreviewLength;
    if (!force && grown < 40 && now - lastPreviewAt < 120) return;
    lastPreviewAt = now;
    lastPreviewLength = markdown.length;
    input.onPreview(markdown);
  };

  if (!chunked) {
    const system = buildSystemPrompt({ period: input.period, style, customPrompt: input.customPrompt }, false);
    const user = buildSingleUserPrompt(input, rawMarkdown, formatTaskNoteContextLines(input.taskNotes));
    let streamed = '';
    previewBuilder = () => streamed;
    const cleaned = await runCompletion(llm, selection, system, user, input.signal, (delta) => {
      streamed += delta;
      maybePreview();
    });
    const markdown = `${cleaned}\n`;
    input.onPreview?.(markdown);
    input.onChunk?.({ index: 0, total: 1, markdown });
    return {
      markdown,
      provider: selection.provider,
      model: selection.model,
      mode: 'single',
      chunkCount: 1,
      degradedCount: 0,
    };
  }

  const system = buildSystemPrompt({ period: input.period, style, customPrompt: input.customPrompt }, true);
  const results: Array<{ text: string; degraded: boolean } | undefined> = new Array(total);
  const partials: string[] = new Array(total).fill('');
  let frontier = 0;
  let flushed = -1;

  previewBuilder = () => {
    const fragments: string[] = [];
    for (let index = 0; index < total; index += 1) {
      const completed = results[index];
      if (completed) {
        fragments.push(completed.text);
        continue;
      }
      fragments.push(partials[index]);
      break;
    }
    return mergeOptimizedChunks(header, fragments);
  };

  const advanceFrontier = () => {
    while (frontier < total && results[frontier]) {
      frontier += 1;
    }
  };

  const flushProgress = () => {
    while (flushed + 1 < total && results[flushed + 1]) {
      flushed += 1;
      const fragments = results.slice(0, flushed + 1).map((item) => item?.text ?? '');
      input.onChunk?.({
        index: flushed,
        total,
        markdown: mergeOptimizedChunks(header, fragments),
      });
    }
  };

  const concurrency = Math.max(1, Math.min(total, input.concurrency ?? OPTIMIZE_CONCURRENCY));
  let cursor = 0;

  const worker = async (): Promise<void> => {
    while (cursor < total) {
      const index = cursor;
      cursor += 1;
      if (input.signal?.aborted) return;
      const chunk = chunks[index];
      const noteLines = formatTaskNoteContextLines(
        input.taskNotes,
        (item) =>
          item.projectName === chunk.heading ||
          chunk.markdown.includes(item.projectName),
      );
      const user = buildChunkUserPrompt(input, chunk, total, noteLines);
      try {
        const text = await runCompletion(llm, selection, system, user, input.signal, (delta) => {
          partials[index] += delta;
          if (index === frontier) maybePreview();
        });
        // 结构校验：片段原有标题若被模型丢弃，回退原文，避免合并后层级错乱
        const keepsHeading = !chunk.heading || /^#{2,3}\s+/m.test(text);
        results[index] = keepsHeading
          ? { text, degraded: false }
          : { text: chunk.markdown, degraded: true };
      } catch (err) {
        if (input.signal?.aborted) throw err;
        results[index] = { text: chunk.markdown, degraded: true };
      }
      advanceFrontier();
      maybePreview(true);
      flushProgress();
    }
  };

  const settled = await Promise.allSettled(
    Array.from({ length: concurrency }, () => worker()),
  );
  if (input.signal?.aborted) {
    throw new Error('AI 优化已取消');
  }
  const rejection = settled.find((item) => item.status === 'rejected');
  if (rejection && rejection.status === 'rejected') {
    throw rejection.reason;
  }

  const degradedCount = results.reduce(
    (acc, item) => acc + (item?.degraded ? 1 : 0),
    0,
  );
  const fragments = results.map((item, index) => item?.text ?? chunks[index].markdown);
  const markdown = mergeOptimizedChunks(header, fragments);
  input.onPreview?.(markdown);
  if (flushed < total - 1) {
    input.onChunk?.({ index: total - 1, total, markdown });
  }

  return {
    markdown,
    provider: selection.provider,
    model: selection.model,
    mode: 'chunked',
    chunkCount: total,
    degradedCount,
  };
}

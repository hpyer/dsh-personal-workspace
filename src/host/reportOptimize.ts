import type { ReportPeriod } from './types.js';

export interface ModelSelection {
  provider: string;
  model: string;
}

export interface AgentDefaultModelService {
  currentSelection(): ModelSelection | undefined;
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
}

export interface AiRuntimeHolder {
  llm?: LlmRuntimeService;
  agentDefaultModel?: AgentDefaultModelService;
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
  },
): Promise<{ markdown: string; provider: string; model: string }> {
  const llm = holder?.llm;
  const modelService = holder?.agentDefaultModel;
  if (!llm || typeof llm.stream !== 'function' || !modelService) {
    throw new Error('当前 DSH 环境未提供模型推理服务（ctx.llm），暂不支持 AI 一键优化');
  }

  const selection = modelService.currentSelection();
  if (!selection?.provider || !selection?.model) {
    throw new Error('当前未选择默认模型，请先在 DSH 中配置并选择默认模型');
  }

  const rawMarkdown = input.markdown.trim();
  if (!rawMarkdown) {
    throw new Error('当前报告内容为空，无法进行 AI 优化');
  }

  const systemPrompt = [
    '你是一个专业的个人工作报告提炼助手。你的任务是将用户基于原始任务与阶段记录生成的 Markdown 工作报告，整理润色为适合向上级汇报或自我复盘的高质量工作报告。',
    '',
    '请严格遵守以下规则：',
    '1. 事实严谨：严禁编造原文中不存在的项目、任务、数据或成果。',
    '2. 合并降噪：将同一项目下零碎、重复或细粒度的任务（如多次同类修复、样式微调、杂项提交）合并归纳为精炼的成果条目，去除流水账感。',
    '3. 保留结构标识：保留原文的一级标题（# ...）和统计范围引用行（> ...，如有），正文使用简洁的二级/三级标题（## / ###）与无序列表（- ）。',
    '4. 禁止输出多余解释：直接输出优化后的完整 Markdown 正文，不要在前后添加寒暄或代码块围栏（```）。',
    `5. 周期文风要求：${PERIOD_STYLE_GUIDE[input.period] ?? PERIOD_STYLE_GUIDE.day}`,
  ].join('\n');

  const userPrompt = [
    `报告标题：${input.title}`,
    `报告周期：${input.period}`,
    '',
    '以下为原始报告 Markdown 内容，请进行合并提炼与润色优化：',
    '',
    rawMarkdown,
  ].join('\n');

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

/**
 * 报告 Markdown 分片工具：
 * 仅在 ## / ### 标题边界切分，保证每个片段都从标题开始，合并时按原顺序拼接即可。
 */

export interface MarkdownChunk {
  index: number;
  /** 片段首个标题文本（不含 # 标记），用于提示词与进度展示 */
  heading?: string;
  markdown: string;
}

export interface SplitMarkdownResult {
  /** 报告头部（一级标题 + 统计范围引用行），不参与分片优化 */
  header: string;
  chunks: MarkdownChunk[];
}

export interface SplitMarkdownOptions {
  /** 单片段目标字符数 */
  targetChunkChars?: number;
  /** 全文低于该字符数时不分片 */
  minTotalChars?: number;
  /** 分片上限，超出后合并相邻分片收敛 */
  maxChunks?: number;
}

const HEADING_RE = /^(#{2,3})\s+(.*)$/;

interface MarkdownBlock {
  text: string;
  heading?: string;
}

function parseBlocks(body: string): MarkdownBlock[] {
  const lines = body.split('\n');
  const blocks: MarkdownBlock[] = [];
  let current: string[] = [];
  let currentHeading: string | undefined;

  const flush = () => {
    const text = current.join('\n').trim();
    if (text) blocks.push({ text, heading: currentHeading });
    current = [];
    currentHeading = undefined;
  };

  for (const line of lines) {
    const match = line.match(HEADING_RE);
    if (match) {
      flush();
      currentHeading = match[2].trim();
      current.push(line);
      continue;
    }
    current.push(line);
  }
  flush();
  return blocks;
}

function packBlocks(blocks: MarkdownBlock[], targetChunkChars: number): MarkdownBlock[][] {
  const chunks: MarkdownBlock[][] = [];
  let current: MarkdownBlock[] = [];
  let size = 0;

  for (const block of blocks) {
    const blockSize = block.text.length + 2;
    if (current.length > 0 && size + blockSize > targetChunkChars) {
      chunks.push(current);
      current = [];
      size = 0;
    }
    current.push(block);
    size += blockSize;
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

function blockGroupSize(group: MarkdownBlock[]): number {
  return group.reduce((acc, block) => acc + block.text.length + 2, 0);
}

/**
 * 分片数超过上限时，反复合并「合并后体积最小」的相邻分片，稳定收敛且保持顺序。
 */
function limitChunks(chunks: MarkdownBlock[][], maxChunks: number): MarkdownBlock[][] {
  const result = [...chunks];
  while (result.length > maxChunks) {
    let bestIndex = 0;
    let bestSize = Number.POSITIVE_INFINITY;
    for (let i = 0; i < result.length - 1; i += 1) {
      const size = blockGroupSize(result[i]) + blockGroupSize(result[i + 1]);
      if (size < bestSize) {
        bestSize = size;
        bestIndex = i;
      }
    }
    const merged = [...result[bestIndex], ...result[bestIndex + 1]];
    result.splice(bestIndex, 2, merged);
  }
  return result;
}

export function splitMarkdownForOptimize(
  markdown: string,
  options: SplitMarkdownOptions = {},
): SplitMarkdownResult {
  const targetChunkChars = options.targetChunkChars ?? 1600;
  const minTotalChars = options.minTotalChars ?? 1500;
  const maxChunks = Math.max(2, options.maxChunks ?? 6);
  const normalized = markdown.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');

  const firstHeadingIndex = lines.findIndex((line) => /^##\s+/.test(line));
  if (firstHeadingIndex <= 0) {
    return { header: normalized.trimEnd(), chunks: [] };
  }

  const header = lines.slice(0, firstHeadingIndex).join('\n').trimEnd();
  const body = lines.slice(firstHeadingIndex).join('\n');
  if (normalized.length < minTotalChars) {
    return { header, chunks: [] };
  }

  const blocks = parseBlocks(body);
  if (blocks.length < 2) {
    return { header, chunks: [] };
  }

  let groups = packBlocks(blocks, targetChunkChars);
  groups = limitChunks(groups, maxChunks);
  if (groups.length < 2) {
    return { header, chunks: [] };
  }

  return {
    header,
    chunks: groups.map((group, index) => ({
      index,
      heading: group[0]?.heading,
      markdown: group.map((block) => block.text).join('\n\n'),
    })),
  };
}

/**
 * 按顺序拼接分片优化结果；header 保持原样（模型不参与改写标题与统计范围）。
 */
export function mergeOptimizedChunks(header: string, fragments: string[]): string {
  const body = fragments
    .map((fragment) => fragment.trim())
    .filter(Boolean)
    .join('\n\n');
  const head = header.trim();
  const merged = head ? `${head}\n\n${body}` : body;
  return `${merged.trimEnd()}\n`;
}

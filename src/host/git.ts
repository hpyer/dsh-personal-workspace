import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const GIT_TIMEOUT_MS = 5000;
const MAX_COMMITS_LIMIT = 200;

export interface ParsedGitCommit {
  hash: string;
  shortHash: string;
  committedAt: string;
  author: string;
  rawSubject: string;
  cleanTitle: string;
  inferredCategory?: string;
  note?: string;
}

export interface GitCommitsResult {
  isGitRepo: boolean;
  repoPath: string;
  currentAuthor?: string;
  commits: ParsedGitCommit[];
  error?: string;
}

const COMMIT_TYPE_CATEGORY_MAP: Record<string, string> = {
  feat: '迭代开发',
  feature: '迭代开发',
  fix: '迭代开发',
  bugfix: '迭代开发',
  hotfix: '迭代开发',
  refactor: '迭代开发',
  perf: '迭代开发',
  style: '迭代开发',
  test: '迭代开发',
  docs: '文档编写',
  doc: '文档编写',
  ops: '日常运维',
  ci: '日常运维',
  build: '日常运维',
  chore: '日常运维',
  deploy: '日常运维',
  release: '日常运维',
  plan: '需求调研',
  research: '需求调研',
  design: '需求调研',
};

const TRAILER_LINE_RE =
  /^(Signed-off-by|Co-authored-by|Reviewed-by|Acked-by|Tested-by|Reported-by|Change-Id|Fixes|Closes|Refs?):\s+.+$/i;

function expandHome(inputPath: string): string {
  if (inputPath === '~') return os.homedir();
  if (inputPath.startsWith('~/')) {
    return path.join(os.homedir(), inputPath.slice(2));
  }
  return inputPath;
}

/**
 * 清理 Conventional Commits / 常见提交规范前缀，并推断对应任务分类
 */
export function parseCommitSubject(rawSubject: string): {
  cleanTitle: string;
  inferredCategory?: string;
} {
  const trimmed = rawSubject.trim();
  if (!trimmed) return { cleanTitle: '' };

  // 1. 标准 Conventional Commits: type(scope)!: subject 或 type: subject
  const convMatch = trimmed.match(/^([a-zA-Z]+)(?:\([^)]*\))?!?\s*[:：]\s*(.+)$/);
  if (convMatch) {
    const typeKey = convMatch[1].toLowerCase();
    const subject = convMatch[2].trim();
    if (subject) {
      return {
        cleanTitle: subject,
        inferredCategory: COMMIT_TYPE_CATEGORY_MAP[typeKey],
      };
    }
  }

  // 2. 方括号前缀格式: [feat] subject / [fix][module] subject
  const bracketMatch = trimmed.match(/^\[([a-zA-Z]+)\](?:\[[^\]]*\])?\s*(.+)$/);
  if (bracketMatch) {
    const typeKey = bracketMatch[1].toLowerCase();
    const subject = bracketMatch[2].trim();
    if (subject) {
      return {
        cleanTitle: subject,
        inferredCategory: COMMIT_TYPE_CATEGORY_MAP[typeKey],
      };
    }
  }

  return { cleanTitle: trimmed };
}

/**
 * 清理 commit body 中的 git trailer 行，保留有意义的说明文字
 */
export function cleanCommitBody(rawBody: string): string | undefined {
  const lines = rawBody
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => !TRAILER_LINE_RE.test(line.trim()));

  // 去除首尾空行并折叠连续多余空行
  const joined = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return joined || undefined;
}

async function readGitConfigValue(repoPath: string, key: string): Promise<string | undefined> {
  try {
    const { stdout } = await execFileAsync('git', ['-C', repoPath, 'config', key], {
      timeout: GIT_TIMEOUT_MS,
    });
    const val = stdout.trim();
    return val || undefined;
  } catch {
    return undefined;
  }
}

/**
 * 安全读取本地 Git 仓库的近期提交记录（全程使用 execFile 数组参数，防命令注入）
 */
export async function readRecentGitCommits(options: {
  repoPath: string;
  since?: string;
  until?: string;
  onlyMine?: boolean;
  limit?: number;
}): Promise<GitCommitsResult> {
  const resolved = path.resolve(expandHome(options.repoPath.trim()));

  try {
    const stat = await fs.stat(resolved);
    if (!stat.isDirectory()) {
      return { isGitRepo: false, repoPath: resolved, commits: [] };
    }
  } catch {
    return { isGitRepo: false, repoPath: resolved, commits: [] };
  }

  // 验证是否位于有效 Git 工作区
  try {
    const { stdout } = await execFileAsync(
      'git',
      ['-C', resolved, 'rev-parse', '--is-inside-work-tree'],
      { timeout: GIT_TIMEOUT_MS },
    );
    if (stdout.trim() !== 'true') {
      return { isGitRepo: false, repoPath: resolved, commits: [] };
    }
  } catch {
    return { isGitRepo: false, repoPath: resolved, commits: [] };
  }

  const authorEmail = await readGitConfigValue(resolved, 'user.email');
  const authorName = await readGitConfigValue(resolved, 'user.name');
  const currentAuthor = authorEmail || authorName;

  const limit = Math.max(1, Math.min(options.limit ?? 100, MAX_COMMITS_LIMIT));
  const args: string[] = [
    '-C',
    resolved,
    'log',
    '--no-merges',
    '-n',
    String(limit),
    '--format=%H%x1f%aI%x1f%an%x1f%s%x1f%b%x1e',
  ];

  if (options.since?.trim()) {
    args.push(`--since=${options.since.trim()}`);
  }
  if (options.until?.trim()) {
    args.push(`--until=${options.until.trim()}`);
  }
  if (options.onlyMine !== false && currentAuthor) {
    args.push(`--author=${currentAuthor}`);
  }

  try {
    const { stdout } = await execFileAsync('git', args, {
      timeout: GIT_TIMEOUT_MS,
      maxBuffer: 4 * 1024 * 1024,
    });

    const records = stdout
      .split('\x1e')
      .map((chunk) => chunk.trim())
      .filter(Boolean);

    const commits: ParsedGitCommit[] = [];
    for (const rec of records) {
      const [hash, committedAt, author, rawSubject, rawBody = ''] = rec.split('\x1f');
      if (!hash || !rawSubject) continue;
      const { cleanTitle, inferredCategory } = parseCommitSubject(rawSubject);
      const note = cleanCommitBody(rawBody);
      commits.push({
        hash: hash.trim(),
        shortHash: hash.trim().slice(0, 7),
        committedAt: (committedAt || new Date().toISOString()).trim(),
        author: (author || '').trim(),
        rawSubject: rawSubject.trim(),
        cleanTitle: cleanTitle || rawSubject.trim(),
        inferredCategory,
        note,
      });
    }

    return {
      isGitRepo: true,
      repoPath: resolved,
      currentAuthor,
      commits,
    };
  } catch (err) {
    // 空仓库（尚无提交）时优雅降级返回空列表
    const stderr = (err as { stderr?: string })?.stderr ?? '';
    if (/does not have any commits yet/i.test(stderr)) {
      return {
        isGitRepo: true,
        repoPath: resolved,
        currentAuthor,
        commits: [],
      };
    }
    return {
      isGitRepo: true,
      repoPath: resolved,
      currentAuthor,
      commits: [],
      error: err instanceof Error ? err.message : '读取 Git 提交记录失败',
    };
  }
}

import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface DirectoryInspectInfo {
  exists: boolean;
  isDirectory: boolean;
  name: string;
  title: string;
  readmeTitle?: string;
  path: string;
  isGitRepo: boolean;
}

const README_NAME_RE = /^readme(\.(md|markdown|mdx|txt))?$/i;

function expandHome(inputPath: string): string {
  if (inputPath === '~') return os.homedir();
  if (inputPath.startsWith('~/')) {
    return path.join(os.homedir(), inputPath.slice(2));
  }
  return inputPath;
}

/**
 * 从 README 文本中提取项目主标题（优先一级标题 # / === / <h1>）
 */
export function extractReadmeTitle(content: string): string | undefined {
  if (!content) return undefined;
  let text = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');

  // 跳过 YAML frontmatter
  if (text.startsWith('---\n')) {
    const endIdx = text.indexOf('\n---\n', 4);
    if (endIdx !== -1) {
      text = text.slice(endIdx + 5);
    }
  }

  const lines = text.split('\n').slice(0, 60);
  let rawHeading: string | undefined;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    // 1. ATX 一级标题: # Title
    const atx = line.match(/^#\s+(.+?)\s*#*$/);
    if (atx) {
      rawHeading = atx[1];
      break;
    }

    // 2. HTML <h1>Title</h1>
    const htmlH1 = line.match(/<h1\b[^>]*>(.*?)<\/h1>/i);
    if (htmlH1) {
      rawHeading = htmlH1[1];
      break;
    }

    // 3. Setext 一级标题: Title \n =====
    if (i + 1 < lines.length && /^={3,}\s*$/.test(lines[i + 1].trim())) {
      if (!line.startsWith('<') && !line.startsWith('![')) {
        rawHeading = line;
        break;
      }
    }
  }

  if (!rawHeading) return undefined;

  const cleaned = rawHeading
    // 移除 Markdown 图片/徽章
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    // Markdown 链接保留文本
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    // 移除内联 HTML 标签
    .replace(/<[^>]+>/g, '')
    // 移除常见格式符
    .replace(/[*_`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned || cleaned.length > 80) return undefined;
  return cleaned;
}

async function readReadmeTitleFromDir(dirPath: string): Promise<string | undefined> {
  try {
    const entries = await fs.readdir(dirPath);
    const candidates = entries
      .filter((name) => README_NAME_RE.test(name))
      .sort((a, b) => {
        const score = (n: string) =>
          n.toLowerCase() === 'readme.md' ? 0 : n.toLowerCase().endsWith('.md') ? 1 : 2;
        return score(a) - score(b);
      });

    for (const filename of candidates) {
      const fullPath = path.join(dirPath, filename);
      const stat = await fs.stat(fullPath).catch(() => null);
      if (!stat || !stat.isFile() || stat.size > 512 * 1024) continue;
      const content = await fs.readFile(fullPath, 'utf8');
      const title = extractReadmeTitle(content);
      if (title) return title;
    }
  } catch {
    // ignore
  }
  return undefined;
}

async function checkIsGitRepo(dirPath: string): Promise<boolean> {
  const hasDotGit = await fs
    .access(path.join(dirPath, '.git'))
    .then(() => true)
    .catch(() => false);
  if (hasDotGit) return true;

  try {
    const { stdout } = await execFileAsync(
      'git',
      ['-C', dirPath, 'rev-parse', '--is-inside-work-tree'],
      { timeout: 2000 },
    );
    return stdout.trim() === 'true';
  } catch {
    return false;
  }
}

export async function inspectLocalDirectory(rawPath: string): Promise<DirectoryInspectInfo> {
  const resolved = path.resolve(expandHome(rawPath.trim()));
  const baseName = path.basename(resolved);

  try {
    const stat = await fs.stat(resolved);
    if (!stat.isDirectory()) {
      return {
        exists: true,
        isDirectory: false,
        name: baseName,
        title: baseName,
        path: resolved,
        isGitRepo: false,
      };
    }

    const [isGitRepo, readmeTitle] = await Promise.all([
      checkIsGitRepo(resolved),
      readReadmeTitleFromDir(resolved),
    ]);

    return {
      exists: true,
      isDirectory: true,
      name: baseName,
      title: readmeTitle || baseName,
      readmeTitle,
      path: resolved,
      isGitRepo,
    };
  } catch {
    return {
      exists: false,
      isDirectory: false,
      name: baseName,
      title: baseName,
      path: resolved,
      isGitRepo: false,
    };
  }
}

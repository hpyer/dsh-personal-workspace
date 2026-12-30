#!/usr/bin/env node
/**
 * 生成 README 界面预览图（docs/images/*.png）。
 *
 * 做法：用无头 Chrome 打开 docs/prototype.html（pnpm prototype 生成的真实面板 + mock 数据），
 * 按 2x 像素密度截图后，用 sips 缩放到 README 友好的宽度。
 *
 * 用法：
 *   pnpm prototype:shots
 *   CHROME="/path/to/chrome" pnpm prototype:shots
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const CHROME =
  process.env.CHROME ||
  (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : 'google-chrome');

const PAGE = path.resolve('docs/prototype.html');
const OUT_DIR = path.resolve('docs/images');
const VIEWPORT = { width: 1500, height: 1000 };
const SCALE = 2;
const OUTPUT_WIDTH = 1500;

const SHOTS = [
  { name: 'preview-dark', query: 'theme=dark&static=1' },
  { name: 'preview-light', query: 'theme=light&static=1' },
  { name: 'preview-report', query: 'theme=dark&static=1&open=report&optimize=1' },
];

function runChrome(args) {
  const result = spawnSync(CHROME, args, { stdio: 'ignore', timeout: 120000 });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error('无头 Chrome 截图失败（exit ' + result.status + '）');
  }
}

function downscale(file) {
  if (process.platform !== 'darwin') return;
  const result = spawnSync('sips', ['-Z', String(OUTPUT_WIDTH), file], { stdio: 'ignore' });
  if (result.error) throw result.error;
}

async function main() {
  await fs.access(PAGE).catch(() => {
    throw new Error('未找到 docs/prototype.html，请先执行 pnpm prototype。');
  });
  await fs.mkdir(OUT_DIR, { recursive: true });

  const outputs = [];
  for (const shot of SHOTS) {
    const profileDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hpw-shots-'));
    const file = path.join(OUT_DIR, shot.name + '.png');
    const url = 'file://' + PAGE + '?' + shot.query;
    try {
      runChrome([
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-crash-reporter',
        '--disable-breakpad',
        '--hide-scrollbars',
        '--run-all-compositor-stages-before-draw',
        '--force-device-scale-factor=' + SCALE,
        '--window-size=' + VIEWPORT.width + ',' + VIEWPORT.height,
        '--virtual-time-budget=6000',
        '--user-data-dir=' + profileDir,
        '--screenshot=' + file,
        url,
      ]);
      await fs.access(file);
      downscale(file);
      const stat = await fs.stat(file);
      outputs.push({ file, kb: Math.round(stat.size / 1024) });
    } finally {
      await fs.rm(profileDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  for (const out of outputs) {
    console.log('screenshot: ' + path.relative(process.cwd(), out.file) + ' (' + out.kb + ' KB)');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

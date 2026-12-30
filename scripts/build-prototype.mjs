import fs from 'node:fs/promises';
import path from 'node:path';
import { build, transform } from 'esbuild';

const PLUGIN_ID = '@hpyer/dsh-personal-workspace';
const CLIENT_BUNDLE = path.resolve('dist/client/index.js');
const OUT_FILE = path.resolve('docs/prototype.html');
const HARNESS = path.resolve('scripts/prototype/harness.js');
const BOOT = path.resolve('scripts/prototype/boot.js');

// 模拟 DSH 宿主主题 token（原型独立打开时的兜底配色，?theme= 可强制深浅色）
const LIGHT_TOKENS = [
  '  --dsw-alias-bg-base: #eef2f8;',
  '  --dsw-alias-bg-layer-1: #ffffff;',
  '  --dsw-alias-bg-layer-2: #ffffff;',
  '  --dsw-alias-bg-overlay: #ffffff;',
  '  --dsw-alias-label-primary: #0f172a;',
  '  --dsw-alias-label-secondary: #475569;',
  '  --dsw-alias-border-l1: rgba(15, 23, 42, 0.10);',
  '  --dsw-alias-border-l2: rgba(15, 23, 42, 0.22);',
  '  --dsw-alias-brand-primary: #4f46e5;',
];

const DSW_TOKENS = [
  ':root {',
  '  color-scheme: dark;',
  '  --dsw-alias-bg-base: #090b10;',
  '  --dsw-alias-bg-layer-1: #0d1017;',
  '  --dsw-alias-bg-layer-2: #131824;',
  '  --dsw-alias-bg-overlay: #141926;',
  '  --dsw-alias-label-primary: #f1f5f9;',
  '  --dsw-alias-label-secondary: #94a3b8;',
  '  --dsw-alias-border-l1: rgba(148, 163, 184, 0.16);',
  '  --dsw-alias-border-l2: rgba(148, 163, 184, 0.34);',
  '  --dsw-alias-brand-primary: #6366f1;',
  '}',
  ':root[data-prototype-scheme="dark"] {',
  '  color-scheme: dark;',
  '}',
  ':root[data-prototype-scheme="light"] {',
  '  color-scheme: light;',
  ...LIGHT_TOKENS,
  '}',
  '@media (prefers-color-scheme: light) {',
  '  :root:not([data-prototype-scheme]) {',
  ...LIGHT_TOKENS,
  '  }',
  '}',
].join('\n');

const BASE_CSS = [
  '* { box-sizing: border-box; }',
  'html, body { margin: 0; height: 100%; }',
  'body {',
  '  background: var(--dsw-alias-bg-base);',
  '  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;',
  '  overflow: hidden;',
  '}',
  '#hpw-prototype-root { height: 100%; display: flex; }',
  '#hpw-prototype-root > * { flex: 1; min-width: 0; }',
  '#hpw-boot-error {',
  '  display: none;',
  '  position: fixed;',
  '  inset: 16px 16px auto 16px;',
  '  z-index: 9999;',
  '  padding: 12px 14px;',
  '  border-radius: 10px;',
  '  background: #7f1d1d;',
  '  color: #fecaca;',
  '  font-family: inherit;',
  '  font-size: 13px;',
  '}',
].join('\n');

function escapeScript(code) {
  return code.replace(/<\/script/gi, '<\\/script');
}

async function buildVendor() {
  const result = await build({
    stdin: {
      contents: [
        "import React from 'react';",
        "import * as ReactDOM from 'react-dom';",
        "import { createRoot } from 'react-dom/client';",
        'window.React = React;',
        'window.ReactDOM = ReactDOM;',
        'window.__hpwCreateRoot = createRoot;',
      ].join('\n'),
      resolveDir: process.cwd(),
      loader: 'js',
    },
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    target: 'es2021',
    minify: true,
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  return result.outputFiles[0].text;
}

async function main() {
  const pkg = JSON.parse(await fs.readFile(path.resolve('package.json'), 'utf8'));
  let clientCode;
  try {
    clientCode = await fs.readFile(CLIENT_BUNDLE, 'utf8');
  } catch {
    throw new Error('未找到 dist/client/index.js，请先执行 pnpm build。');
  }

  const [vendorCode, harnessCode, bootCode] = await Promise.all([
    buildVendor(),
    fs.readFile(HARNESS, 'utf8'),
    fs.readFile(BOOT, 'utf8'),
  ]);

  const minifiedClient = (
    await transform(clientCode, { loader: 'js', minify: true, target: 'es2021', format: 'iife' })
  ).code;

  const title = '我的工作台 — DSH Bento 看板交互原型 v' + pkg.version;

  const html = [
    '<!DOCTYPE html>',
    '<html lang="zh-CN">',
    '<head>',
    '  <meta charset="UTF-8" />',
    '  <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    '  <meta name="generator" content="pnpm prototype (scripts/build-prototype.mjs)" />',
    '  <title>' + title + '</title>',
    '  <!--',
    '    本文件由 pnpm prototype 自动生成，请勿手工编辑。',
    '',
    '    内容构成：',
    '      1. mock 后端（scripts/prototype/harness.js）：内存示例数据 + 拦截 /hpyer-personal-workspace/api/*；',
    '      2. React + ReactDOM 运行时（离线内联，无需联网）；',
    '      3. dist/client/index.js：当前版本构建出的真实面板实现（压缩内联）；',
    '      4. 引导脚本（scripts/prototype/boot.js）：模拟 DSH main 插槽挂载。',
    '',
    '    因此本原型展示的界面与交互与当前版本完全一致，只是数据换成了示例数据。',
    '    URL 参数：?theme=dark|light 指定深浅色，?open=settings|report|git 自动打开弹窗，',
    '    ?optimize=1 自动跑一次 AI 优化，?static=1 关闭动效（用于稳定截图）。',
    '  -->',
    '  <style>',
    DSW_TOKENS.trim(),
    '',
    BASE_CSS.trim(),
    '  </style>',
    '</head>',
    '<body>',
    '  <div id="hpw-boot-error" role="alert"></div>',
    '  <div id="hpw-prototype-root"></div>',
    '',
    '  <script>',
    harnessCode.trim(),
    '  </script>',
    '',
    '  <script>',
    '/* React + ReactDOM（MIT License，离线内联） */',
    escapeScript(vendorCode),
    '  </script>',
    '',
    '  <script>',
    '/* ' + PLUGIN_ID + ' — dist/client/index.js */',
    escapeScript(minifiedClient),
    '  </script>',
    '',
    '  <script>',
    bootCode.trim(),
    '  </script>',
    '</body>',
    '</html>',
    '',
  ].join('\n');

  await fs.mkdir(path.dirname(OUT_FILE), { recursive: true });
  await fs.writeFile(OUT_FILE, html, 'utf8');
  const kb = (Buffer.byteLength(html) / 1024).toFixed(0);
  console.log('Prototype generated: docs/prototype.html (v' + pkg.version + ', ' + kb + ' KB)');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

import fs from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';

const PLUGIN_ID = '@hpyer/dsh-personal-workspace';

async function main() {
  await fs.rm(path.resolve('dist'), { recursive: true, force: true });

  // 1. 构建 Host 端（ESM）
  await build({
    entryPoints: ['src/host/index.ts'],
    outfile: 'dist/host/index.js',
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'esm',
    sourcemap: true,
  });

  // 2. 构建 Client 端（CJS + window.__ModuleLoader__.load 壳）
  const clientResult = await build({
    entryPoints: ['src/client/index.tsx'],
    bundle: true,
    write: false,
    platform: 'browser',
    target: 'es2022',
    format: 'cjs',
    external: ['react', 'react-dom'],
    sourcemap: false,
  });

  const cjsCode = clientResult.outputFiles[0].text;
  const wrappedClient = [
    `window.__ModuleLoader__.load({`,
    `  id: ${JSON.stringify(PLUGIN_ID)},`,
    `  factory: function(require, exports, module) {`,
    `    var _mod = module || { exports: exports || {} };`,
    `    var _exp = _mod.exports;`,
    `    (function(require, exports, module) {`,
    cjsCode,
    `    })(require, _exp, _mod);`,
    `    return _mod.exports;`,
    `  }`,
    `});`,
    '',
  ].join('\n');

  await fs.mkdir(path.resolve('dist/client'), { recursive: true });
  await fs.writeFile(path.resolve('dist/client/index.js'), wrappedClient, 'utf8');

  console.log('Build completed: dist/host/index.js (ESM) & dist/client/index.js (CJS + __ModuleLoader__)');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

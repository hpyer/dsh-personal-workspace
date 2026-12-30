import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const PROJECTS = ['项目甲', '项目乙', '项目丙'];

function buildSection(project, marker) {
  const bullets = Array.from(
    { length: 18 },
    (_, i) =>
      '- [x] [迭代开发] ' + project + ' 第 ' + (i + 1) + ' 项交付内容，补充说明用于拉长片段体积 ' + marker,
  );
  return '### ' + project + '\n' + bullets.join('\n');
}

function buildMarkdown(suffix) {
  return [
    '# 工作周报（2026-W53）',
    '',
    '> 统计范围：2026-12-28 00:00 ~ 2026-12-30 14:00',
    '',
    '## 已归档阶段报告汇总',
    '',
    buildSection('项目甲', suffix),
    '',
    buildSection('项目乙', suffix),
    '',
    buildSection('项目丙', suffix),
    '',
  ].join('\n');
}

test('AI optimize runs chunked parallel generation, streams SSE progress and falls back per shard', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hpw-chunk-test-'));
  const dataFile = path.join(tmpDir, 'workspace.json');

  try {
    const hostMod = await import('../dist/host/index.js');
    const routes = [];
    const llmCalls = [];
    let failProject = null;

    const fakeCtx = {
      tools: { register: () => () => {} },
      effect(fn) {
        fn();
      },
      inject(deps, fn) {
        if (deps.includes('llm')) {
          fn({
            llm: {
              async *stream(options) {
                const user = options.messages[0].content[0].text;
                llmCalls.push(user);
                const fragment = user
                  .split('请只优化这一片段：\n\n')[1]
                  ?.split('\n\n以下为该片段相关任务的补充备注')[0];
                const content = fragment || user;
                const project = PROJECTS.find((name) => content.includes(name));
                if (failProject && project === failProject) {
                  throw new Error('模拟分片生成失败');
                }
                const optimized = content
                  .split('\n')
                  .map((line) => (line.startsWith('- ') ? line + '（已优化）' : line))
                  .join('\n');
                yield { type: 'text-delta', text: optimized };
              },
            },
          });
        }
        if (deps.includes('agentDefaultModel')) {
          fn({
            agentDefaultModel: {
              currentSelection: () => ({ provider: 'deepseek', model: 'deepseek-chat' }),
            },
          });
        }
        if (deps.includes('webServer')) {
          fn({
            webServer: {
              register(route) {
                routes.push(route);
                return () => {};
              },
            },
          });
        }
      },
    };

    hostMod.apply(fakeCtx, { dataFile });

    const findRoute = (subPath) => {
      const target = '/hpyer-personal-workspace' + subPath;
      const route = routes.find((r) => r.path === target);
      assert.ok(route, 'Route ' + subPath + ' should exist');
      return route;
    };

    const invokeJson = async (subPath, body) => {
      const route = findRoute(subPath);
      let statusCode = 200;
      let rawBody = '';
      await route.handler(
        { method: 'POST', url: '/hpyer-personal-workspace' + subPath, body },
        {
          headersSent: false,
          writableEnded: false,
          setHeader() {},
          write() {},
          on() {},
          flushHeaders() {},
          end(chunk) {
            rawBody = String(chunk ?? '');
            this.writableEnded = true;
          },
          get statusCode() {
            return statusCode;
          },
          set statusCode(code) {
            statusCode = code;
          },
        },
      );
      return { statusCode, data: rawBody ? JSON.parse(rawBody) : null };
    };

    const invokeStream = async (body) => {
      const route = findRoute('/api/report-optimize-stream');
      const rawWrites = [];
      await route.handler(
        { method: 'POST', url: '/hpyer-personal-workspace/api/report-optimize-stream', body },
        {
          statusCode: 200,
          headersSent: false,
          writableEnded: false,
          setHeader() {},
          write(chunk) {
            rawWrites.push(String(chunk));
          },
          on() {},
          flushHeaders() {},
          end() {
            this.writableEnded = true;
          },
        },
      );
      return rawWrites
        .join('')
        .split('\n\n')
        .map((block) => block.trim())
        .filter(Boolean)
        .map((block) => JSON.parse(block.replace(/^data:\s*/, '')));
    };

    // 1. 长报告自动分片；单个分片失败时回退原文，其余分片正常返回
    failProject = '项目乙';
    const degraded = await invokeJson('/api/report-optimize', {
      period: 'week',
      title: '工作周报（2026-W53）',
      markdown: buildMarkdown('第一轮'),
      style: 'balanced',
    });
    assert.equal(degraded.statusCode, 200);
    assert.equal(degraded.data.mode, 'chunked');
    assert.ok(degraded.data.chunkCount >= 2);
    assert.equal(degraded.data.degradedCount, 1);
    assert.ok(llmCalls.length >= 2);
    assert.match(degraded.data.markdown, /项目甲 第 1 项交付内容[^\n]*（已优化）/);
    assert.match(degraded.data.markdown, /项目乙 第 1 项交付内容/);
    assert.equal(/项目乙 第 1 项交付内容[^\n]*（已优化）/.test(degraded.data.markdown), false);
    assert.ok(degraded.data.markdown.startsWith('# 工作周报（2026-W53）'));

    // 2. SSE 路由：start -> chunk（按顺序）-> done
    failProject = null;
    llmCalls.length = 0;
    const streamMarkdown = buildMarkdown('第二轮');
    const events = await invokeStream({
      period: 'week',
      title: '工作周报（2026-W53）',
      markdown: streamMarkdown,
      style: 'balanced',
    });

    const startEvent = events.find((e) => e.type === 'start');
    assert.ok(startEvent);
    assert.equal(startEvent.mode, 'chunked');
    assert.ok(startEvent.total >= 2);

    const chunkEvents = events.filter((e) => e.type === 'chunk');
    assert.equal(chunkEvents.length, startEvent.total);
    assert.deepEqual(
      chunkEvents.map((e) => e.index),
      Array.from({ length: startEvent.total }, (_, i) => i),
    );
    assert.ok(chunkEvents[0].markdown.startsWith('# 工作周报（2026-W53）'));

    const doneEvent = events.find((e) => e.type === 'done');
    assert.ok(doneEvent);
    assert.equal(doneEvent.mode, 'chunked');
    assert.equal(doneEvent.cached, false);
    assert.equal(doneEvent.degradedCount, 0);
    assert.equal(doneEvent.markdown, chunkEvents[chunkEvents.length - 1].markdown);
    assert.match(doneEvent.markdown, /项目丙 第 1 项交付内容[^\n]*（已优化）/);

    // 2.1 生成过程中持续推送预览快照（不只是分片完成后）
    const previewEvents = events.filter((e) => e.type === 'preview');
    assert.ok(previewEvents.length >= 2);
    assert.ok(previewEvents.every((e) => e.markdown.startsWith('# 工作周报（2026-W53）')));
    assert.equal(previewEvents[previewEvents.length - 1].markdown, doneEvent.markdown);

    // 3. 相同请求命中缓存：不再调用模型，SSE 直接返回 done
    const callsBeforeCache = llmCalls.length;
    const cachedEvents = await invokeStream({
      period: 'week',
      title: '工作周报（2026-W53）',
      markdown: streamMarkdown,
      style: 'balanced',
    });
    assert.equal(llmCalls.length, callsBeforeCache);
    const cachedDone = cachedEvents.find((e) => e.type === 'done');
    assert.ok(cachedDone);
    assert.equal(cachedDone.cached, true);
    assert.equal(cachedDone.markdown, doneEvent.markdown);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
test('Short reports stream token-level previews in single mode', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hpw-preview-test-'));
  const dataFile = path.join(tmpDir, 'workspace.json');
  const markdown = [
    '# 工作日报（2026-12-30）',
    '',
    '> 统计范围：2026-12-30 00:00 ~ 2026-12-30 18:00',
    '',
    '## 已完成任务',
    '',
    '- [x] [迭代开发] 接口联调',
    '- [x] [文档编写] 更新使用说明',
    '',
  ].join('\n');

  try {
    const hostMod = await import('../dist/host/index.js');
    const routes = [];
    const fakeCtx = {
      tools: { register: () => () => {} },
      effect(fn) {
        fn();
      },
      inject(deps, fn) {
        if (deps.includes('llm')) {
          fn({
            llm: {
              async *stream() {
                yield { type: 'text-delta', text: '# 工作日报（2026-12-30）\n\n' };
                yield { type: 'text-delta', text: '## 核心产出\n\n- [迭代开发] 完成接口联调与回归验证\n' };
                yield { type: 'text-delta', text: '- [文档编写] 更新使用说明并补充示例\n' };
                yield { type: 'text-delta', text: '- 明日计划：补充监控告警\n' };
              },
            },
          });
        }
        if (deps.includes('agentDefaultModel')) {
          fn({
            agentDefaultModel: {
              currentSelection: () => ({ provider: 'deepseek', model: 'deepseek-chat' }),
            },
          });
        }
        if (deps.includes('webServer')) {
          fn({
            webServer: {
              register(route) {
                routes.push(route);
                return () => {};
              },
            },
          });
        }
      },
    };

    hostMod.apply(fakeCtx, { dataFile });

    const route = routes.find(
      (r) => r.path === '/hpyer-personal-workspace/api/report-optimize-stream',
    );
    assert.ok(route);

    const rawWrites = [];
    await route.handler(
      {
        method: 'POST',
        url: '/hpyer-personal-workspace/api/report-optimize-stream',
        body: {
          period: 'day',
          title: '工作日报（2026-12-30）',
          markdown,
          style: 'balanced',
        },
      },
      {
        statusCode: 200,
        headersSent: false,
        writableEnded: false,
        setHeader() {},
        write(chunk) {
          rawWrites.push(String(chunk));
        },
        on() {},
        flushHeaders() {},
        end() {
          this.writableEnded = true;
        },
      },
    );

    const events = rawWrites
      .join('')
      .split('\n\n')
      .map((block) => block.trim())
      .filter(Boolean)
      .map((block) => JSON.parse(block.replace(/^data:\s*/, '')));

    const startEvent = events.find((e) => e.type === 'start');
    assert.ok(startEvent);
    assert.equal(startEvent.mode, 'single');
    assert.equal(startEvent.total, 1);

    const previewEvents = events.filter((e) => e.type === 'preview');
    assert.ok(previewEvents.length >= 2, '单次生成也应持续推送预览');
    for (let i = 1; i < previewEvents.length; i += 1) {
      assert.ok(previewEvents[i].markdown.length >= previewEvents[i - 1].markdown.length);
    }

    const doneEvent = events.find((e) => e.type === 'done');
    assert.ok(doneEvent);
    assert.equal(doneEvent.mode, 'single');
    assert.equal(doneEvent.markdown, previewEvents[previewEvents.length - 1].markdown);
    assert.ok(doneEvent.markdown.includes('完成接口联调'));
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

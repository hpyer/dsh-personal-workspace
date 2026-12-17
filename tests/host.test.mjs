import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

test('built host and client bundles follow DSH constraints', async () => {
  const hostMod = await import('../dist/host/index.js');
  assert.deepEqual(hostMod.inject, ['tools']);
  assert.equal(typeof hostMod.apply, 'function');
  assert.equal('default' in hostMod, false, 'Host must not export default alongside inject');

  const clientCode = await fs.readFile(path.resolve('dist/client/index.js'), 'utf8');
  assert.ok(clientCode.startsWith('window.__ModuleLoader__.load({'));
  assert.ok(clientCode.includes('"@hpyer/dsh-personal-workspace"'));
  assert.ok(clientCode.includes('require("react")'));
});

test('Host apply registers 5 hpyer_pw_* tools and persists safely with backups', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hpw-test-'));
  const dataFile = path.join(tmpDir, 'workspace.json');

  try {
    const hostMod = await import('../dist/host/index.js');
    const registeredTools = new Map();
    let disposed = false;

    const fakeCtx = {
      tools: {
        register(tool) {
          registeredTools.set(tool.name, tool);
          return () => {
            registeredTools.delete(tool.name);
            disposed = true;
          };
        },
      },
      effect(fn) {
        const cleanup = fn();
        this._cleanups.push(cleanup);
      },
      inject() {
        // skip webServer in CLI test
      },
      _cleanups: [],
    };

    hostMod.apply(fakeCtx, { dataFile });

    assert.deepEqual(Array.from(registeredTools.keys()).sort(), [
      'hpyer_pw_add_task',
      'hpyer_pw_complete_task',
      'hpyer_pw_create_project',
      'hpyer_pw_generate_report',
      'hpyer_pw_list_projects',
    ]);

    // 1. 创建项目
    const projRes = await registeredTools.get('hpyer_pw_create_project').execute({
      name: '测试项目 A',
      repoPath: '~/dev/test-a',
    });
    assert.equal(projRes.project.name, '测试项目 A');

    // 2. 并发写入多条任务（验证串行写队列不丢失）
    const added = await Promise.all([
      registeredTools.get('hpyer_pw_add_task').execute({
        projectId: projRes.project.id,
        title: '任务 1',
        category: '迭代开发',
      }),
      registeredTools.get('hpyer_pw_add_task').execute({
        projectId: projRes.project.id,
        title: '任务 2',
        category: '文档编写',
      }),
    ]);

    // 3. 完成任务 1
    await registeredTools.get('hpyer_pw_complete_task').execute({
      taskId: added[0].task.id,
    });

    // 4. 生成并归档今日日报
    const dayReport = await registeredTools.get('hpyer_pw_generate_report').execute({
      period: 'day',
      saveArchive: true,
    });
    assert.ok(dayReport.markdown.includes('[迭代开发] 任务 1'));
    assert.ok(dayReport.archivedReportId);

    // 5. 完成任务 2 后聚合周报（验证引用日报 + 补漏任务 2 且不重复任务 1）
    await registeredTools.get('hpyer_pw_complete_task').execute({
      taskId: added[1].task.id,
    });
    const weekReport = await registeredTools.get('hpyer_pw_generate_report').execute({
      period: 'week',
    });
    assert.equal(weekReport.sourceReportCount, 1);
    assert.equal(weekReport.supplementTaskCount, 1);
    assert.ok(weekReport.markdown.includes('[文档编写] 任务 2'));

    // 6. 验证 .bak 与 backups/ 存在，且文件权限为 0o600
    await fs.access(`${dataFile}.bak`);
    const backupFiles = await fs.readdir(path.join(tmpDir, 'backups'));
    assert.ok(backupFiles.some((f) => /^workspace-\d{4}-\d{2}-\d{2}\.json$/.test(f)));

    const fileStat = await fs.stat(dataFile);
    assert.equal(fileStat.mode & 0o777, 0o600);

    // 7. 清理函数执行
    fakeCtx._cleanups.forEach((fn) => fn?.());
    assert.equal(disposed, true);
    assert.equal(registeredTools.size, 0);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

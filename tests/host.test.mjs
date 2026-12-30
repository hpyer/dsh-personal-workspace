import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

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

test('Host apply registers 6 hpyer_pw_* tools and persists safely with backups', async () => {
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
      'hpyer_pw_update_task',
    ]);

    // 1. 创建项目并验证 output.render 返回 ContentBlock[]
    const projArgs = { name: '测试项目 A', repoPath: '~/dev/test-a' };
    const projRes = await registeredTools.get('hpyer_pw_create_project').execute(projArgs);
    assert.equal(projRes.project.name, '测试项目 A');
    const projBlocks = registeredTools.get('hpyer_pw_create_project').output.render(projArgs, projRes);
    assert.ok(Array.isArray(projBlocks) && projBlocks[0]?.type === 'text');
    assert.ok(projBlocks[0].text.includes('测试项目 A'));

    // 2. 并发写入多条任务（验证串行写队列不丢失，且支持备注）
    const added = await Promise.all([
      registeredTools.get('hpyer_pw_add_task').execute({
        projectId: projRes.project.id,
        title: '任务 1',
        category: '迭代开发',
        note: '初始备注 A',
      }),
      registeredTools.get('hpyer_pw_add_task').execute({
        projectId: projRes.project.id,
        title: '任务 2',
        category: '文档编写',
      }),
    ]);
    assert.equal(added[0].task.note, '初始备注 A');
    assert.equal(added[0].task.progress, 0, '新建任务进度应为 0');
    const addBlocks = registeredTools.get('hpyer_pw_add_task').output.render(
      { projectId: projRes.project.id, title: '任务 1', category: '迭代开发', note: '初始备注 A' },
      added[0],
    );
    assert.ok(addBlocks[0].text.includes('备注: 初始备注 A'));

    // 2.1 查询项目及待办任务列表（验证 includeTasks: true 可拿到 taskId 与备注）
    const listRes = await registeredTools.get('hpyer_pw_list_projects').execute({
      includeTasks: true,
    });
    assert.equal(listRes.total, 1);
    assert.equal(listRes.projects[0].todoTasks.length, 2);
    const listBlocks = registeredTools
      .get('hpyer_pw_list_projects')
      .output.render({ includeTasks: true }, listRes);
    assert.ok(Array.isArray(listBlocks) && listBlocks[0]?.type === 'text');
    assert.ok(listBlocks[0].text.includes('taskId:'));
    assert.ok(listBlocks[0].text.includes('备注: 初始备注 A'));

    // 2.2 更新任务备注（追加、覆盖、清空、报错校验）
    const appendRes = await registeredTools.get('hpyer_pw_update_task').execute({
      taskId: added[0].task.id,
      note: '补充进展 B',
      appendNote: true,
    });
    assert.equal(appendRes.task.note, '初始备注 A\n补充进展 B');
    const updateBlocks = registeredTools
      .get('hpyer_pw_update_task')
      .output.render({ taskId: added[0].task.id, note: '补充进展 B', appendNote: true }, appendRes);
    assert.ok(updateBlocks[0].text.includes('初始备注 A'));
    assert.ok(updateBlocks[0].text.includes('补充进展 B'));

    await assert.rejects(
      () => registeredTools.get('hpyer_pw_update_task').execute({ taskId: added[0].task.id }),
      /至少提供/,
    );

    // 2.3 更新完成进度（0-100 校验）
    const progressRes = await registeredTools.get('hpyer_pw_update_task').execute({
      taskId: added[1].task.id,
      progress: 60,
    });
    assert.equal(progressRes.task.progress, 60);
    const progressBlocks = registeredTools
      .get('hpyer_pw_update_task')
      .output.render({ taskId: added[1].task.id, progress: 60 }, progressRes);
    assert.ok(progressBlocks[0].text.includes('进度: 60%'));
    await assert.rejects(
      () =>
        registeredTools.get('hpyer_pw_update_task').execute({
          taskId: added[1].task.id,
          progress: 120,
        }),
      /进度必须在 0-100 之间/,
    );

    // 3. 完成任务 1 并追加完成备注
    const compRes = await registeredTools.get('hpyer_pw_complete_task').execute({
      taskId: added[0].task.id,
      note: '验收通过',
      appendNote: true,
    });
    assert.equal(compRes.task.done, true);
    assert.equal(compRes.task.progress, 100, '完成任务进度应为 100');
    assert.equal(compRes.task.note, '初始备注 A\n补充进展 B\n验收通过');
    const compBlocks = registeredTools
      .get('hpyer_pw_complete_task')
      .output.render({ taskId: added[0].task.id, note: '验收通过', appendNote: true }, compRes);
    assert.ok(Array.isArray(compBlocks) && compBlocks[0]?.type === 'text');
    assert.ok(compBlocks[0].text.includes('验收通过'));

    // 3.1 验证 includeDoneTasks: true 可查询已完成任务及备注，且支持修改/清空已完成任务备注
    const doneListRes = await registeredTools.get('hpyer_pw_list_projects').execute({
      includeDoneTasks: true,
    });
    assert.equal(doneListRes.projects[0].doneTasks.length, 1);
    assert.equal(doneListRes.projects[0].doneTasks[0].note, '初始备注 A\n补充进展 B\n验收通过');
    const doneListBlocks = registeredTools
      .get('hpyer_pw_list_projects')
      .output.render({ includeDoneTasks: true }, doneListRes);
    assert.ok(doneListBlocks[0].text.includes('- [x]'));
    assert.ok(doneListBlocks[0].text.includes('验收通过'));

    const overwriteDoneRes = await registeredTools.get('hpyer_pw_update_task').execute({
      taskId: added[0].task.id,
      note: '最终归档备注',
    });
    assert.equal(overwriteDoneRes.task.note, '最终归档备注');

    const clearDoneRes = await registeredTools.get('hpyer_pw_update_task').execute({
      taskId: added[0].task.id,
      note: '',
    });
    assert.equal(clearDoneRes.task.note, undefined);

    // 4. 生成并归档今日日报（验证不含任务后置时间）
    const dayReport = await registeredTools.get('hpyer_pw_generate_report').execute({
      period: 'day',
      saveArchive: true,
    });
    assert.ok(dayReport.markdown.includes('- [x] [迭代开发] 任务 1\n'));
    assert.equal(/- \[x\] \[迭代开发\] 任务 1 \(\d{2}:\d{2}\)/.test(dayReport.markdown), false);
    assert.ok(dayReport.archivedReportId);
    const repBlocks = registeredTools
      .get('hpyer_pw_generate_report')
      .output.render({ period: 'day', saveArchive: true }, dayReport);
    assert.ok(Array.isArray(repBlocks) && repBlocks[0]?.type === 'text');

    // 5. 完成任务 2 并覆盖写入备注后聚合周报（验证引用日报 + 补漏任务 2 且不重复任务 1）
    const comp2Res = await registeredTools.get('hpyer_pw_complete_task').execute({
      taskId: added[1].task.id,
      note: '完成文档校对',
    });
    assert.equal(comp2Res.task.note, '完成文档校对');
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

test('Model tools can set a task start time (createdAt)', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hpw-time-test-'));
  const dataFile = path.join(tmpDir, 'workspace.json');

  try {
    const hostMod = await import('../dist/host/index.js');
    const tools = new Map();
    const fakeCtx = {
      tools: {
        register(tool) {
          tools.set(tool.name, tool);
          return () => tools.delete(tool.name);
        },
      },
      effect(fn) {
        fn();
      },
      inject() {
        // CLI 模式无 webServer
      },
    };

    hostMod.apply(fakeCtx, { dataFile });

    const proj = await tools.get('hpyer_pw_create_project').execute({ name: '时间测试项目' });

    const createdArgs = {
      projectId: proj.project.id,
      title: '指定开始时间的任务',
      createdAt: '2026-12-28T14:18:00+08:00',
    };
    const created = await tools.get('hpyer_pw_add_task').execute(createdArgs);
    assert.equal(created.task.createdAt, '2026-12-28T06:18:00.000Z');
    const createdBlocks = tools.get('hpyer_pw_add_task').output.render(createdArgs, created);
    assert.match(createdBlocks[0].text, /开始时间/);

    const updateArgs = {
      taskId: created.task.id,
      createdAt: '2026-12-27T09:00:00+08:00',
    };
    const updated = await tools.get('hpyer_pw_update_task').execute(updateArgs);
    assert.equal(updated.task.createdAt, '2026-12-27T01:00:00.000Z');
    const updatedBlocks = tools.get('hpyer_pw_update_task').output.render(updateArgs, updated);
    assert.match(updatedBlocks[0].text, /开始时间/);

    await assert.rejects(
      () =>
        tools.get('hpyer_pw_add_task').execute({
          projectId: proj.project.id,
          title: '空时间',
          createdAt: '  ',
        }),
      /开始时间不能为空/,
    );
    await assert.rejects(
      () =>
        tools.get('hpyer_pw_update_task').execute({
          taskId: created.task.id,
          createdAt: '不是时间',
        }),
      /开始时间格式无效/,
    );

    const persisted = JSON.parse(await fs.readFile(dataFile, 'utf8'));
    assert.equal(
      persisted.tasks.find((t) => t.id === created.task.id).createdAt,
      '2026-12-27T01:00:00.000Z',
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('Legacy tasks without progress are normalized to 0/100', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hpw-progress-test-'));
  const dataFile = path.join(tmpDir, 'workspace.json');

  try {
    const now = '2026-12-20T02:00:00.000Z';
    await fs.writeFile(
      dataFile,
      JSON.stringify({
        schemaVersion: 1,
        categories: [],
        projects: [{ id: 'p-old', name: '旧项目', status: 'active', order: 0, createdAt: now }],
        tasks: [
          { id: 't-todo', projectId: 'p-old', title: '旧待办', done: false, createdAt: now },
          {
            id: 't-done',
            projectId: 'p-old',
            title: '旧已完成',
            done: true,
            createdAt: now,
            completedAt: now,
          },
        ],
        reports: [],
        settings: {},
      }),
      'utf8',
    );

    const hostMod = await import('../dist/host/index.js');
    const tools = new Map();
    const fakeCtx = {
      tools: {
        register(tool) {
          tools.set(tool.name, tool);
          return () => tools.delete(tool.name);
        },
      },
      effect(fn) {
        fn();
      },
      inject() {
        // CLI 模式无 webServer
      },
    };
    hostMod.apply(fakeCtx, { dataFile });

    const list = await tools.get('hpyer_pw_list_projects').execute({
      includeTasks: true,
      includeDoneTasks: true,
    });
    const project = list.projects[0];
    assert.equal(project.todoTasks[0].progress, 0);
    assert.equal(project.doneTasks[0].progress, 100);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('HTTP routes support inspect-directory, project rename with task sync, and project soft-delete', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hpw-http-test-'));
  const dataFile = path.join(tmpDir, 'workspace.json');
  const gitRepoDir = path.join(tmpDir, 'demo-git-repo');
  const plainDir = path.join(tmpDir, 'demo-plain-dir');
  const plainFile = path.join(tmpDir, 'notes.txt');

  await fs.mkdir(path.join(gitRepoDir, '.git'), { recursive: true });
  await fs.writeFile(
    path.join(gitRepoDir, 'README.md'),
    '# Paper Subscription ![badge](https://example.com/b.svg)\n\n简介内容\n',
    'utf8',
  );
  await fs.mkdir(plainDir, { recursive: true });
  await fs.writeFile(plainFile, 'hello', 'utf8');

  try {
    const hostMod = await import('../dist/host/index.js');
    const routes = [];

    const fakeCtx = {
      tools: { register: () => () => {} },
      effect(fn) {
        fn();
      },
      inject(deps, fn) {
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

    // 验证所有 HTTP 路由均显式声明 kind: 'exact' 与 auth: 'required'
    assert.ok(routes.length > 0);
    for (const r of routes) {
      assert.equal(r.kind, 'exact', `Route ${r.path} must declare kind: 'exact'`);
      assert.equal(r.auth, 'required', `Route ${r.path} must declare auth: 'required'`);
    }

    // 验证 HTTP 方法不匹配时返回 405 Method Not Allowed
    {
      const stateRoute = routes.find((r) => r.path === '/hpyer-personal-workspace/api/state');
      assert.ok(stateRoute);
      let statusCode = 200;
      let rawBody = '';
      const headers = {};
      await stateRoute.handler(
        { method: 'POST', url: '/hpyer-personal-workspace/api/state' },
        {
          headersSent: false,
          writableEnded: false,
          setHeader(k, v) {
            headers[k] = v;
          },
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
      assert.equal(statusCode, 405);
      assert.equal(headers.Allow, 'GET');
      assert.match(JSON.parse(rawBody).error, /Method Not Allowed/);
    }

    const invokeRoute = async (method, routePath, body) => {
      const urlPath = routePath.split('?')[0];
      // DSH 0.4 的 WebRoute 只按路径匹配（无 method 字段），方法校验由 handler 自己返回 405
      const match = routes.find((r) => {
        const rp = r.path.split('/').filter(Boolean);
        const up = urlPath.split('/').filter(Boolean);
        if (rp.length !== up.length) return false;
        return rp.every((seg, idx) => seg.startsWith(':') || seg === up[idx]);
      });
      assert.ok(match, `Route not found: ${method} ${routePath}`);
      let statusCode = 200;
      let rawBody = '';
      const req = {
        method,
        url: routePath,
        body,
      };
      const res = {
        headersSent: false,
        writableEnded: false,
        setHeader() {},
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
      };
      await match.handler(req, res);
      return { statusCode, data: rawBody ? JSON.parse(rawBody) : null };
    };

    // 1. inspect-directory：Git 仓库目录（含 README 标题提取） / 普通目录（回退目录名） / 文件
    const gitRes = await invokeRoute('POST', '/hpyer-personal-workspace/api/inspect-directory', {
      path: gitRepoDir,
    });
    assert.equal(gitRes.statusCode, 200);
    assert.equal(gitRes.data.isDirectory, true);
    assert.equal(gitRes.data.name, 'demo-git-repo');
    assert.equal(gitRes.data.readmeTitle, 'Paper Subscription');
    assert.equal(gitRes.data.title, 'Paper Subscription');
    assert.equal(gitRes.data.isGitRepo, true);

    const plainRes = await invokeRoute('POST', '/hpyer-personal-workspace/api/inspect-directory', {
      path: plainDir,
    });
    assert.equal(plainRes.data.isDirectory, true);
    assert.equal(plainRes.data.name, 'demo-plain-dir');
    assert.equal(plainRes.data.readmeTitle, undefined);
    assert.equal(plainRes.data.title, 'demo-plain-dir');
    assert.equal(plainRes.data.isGitRepo, false);

    const fileRes = await invokeRoute('POST', '/hpyer-personal-workspace/api/inspect-directory', {
      path: plainFile,
    });
    assert.equal(fileRes.data.isDirectory, false);

    // 2. 创建项目与任务
    const p1 = (
      await invokeRoute('POST', '/hpyer-personal-workspace/api/projects', { name: '项目 Alpha' })
    ).data.project;
    const t1 = (
      await invokeRoute('POST', '/hpyer-personal-workspace/api/tasks', {
        projectId: p1.id,
        title: '历史任务 1',
      })
    ).data.task;
    assert.equal(t1.projectName, '项目 Alpha');

    // 3. 重命名项目：不同步修改历史任务
    await invokeRoute('POST', '/hpyer-personal-workspace/api/project-update', {
      id: p1.id,
      name: '项目 Beta',
      syncTaskProjectName: false,
    });
    let state = (await invokeRoute('GET', '/hpyer-personal-workspace/api/state')).data;
    assert.equal(state.projects.find((p) => p.id === p1.id).name, '项目 Beta');
    assert.equal(state.tasks.find((t) => t.id === t1.id).projectName, '项目 Alpha');

    // 4. 重命名项目：同步修改历史任务（默认行为）
    await invokeRoute('POST', '/hpyer-personal-workspace/api/project-update', {
      id: p1.id,
      name: '项目 Gamma',
      syncTaskProjectName: true,
    });
    state = (await invokeRoute('GET', '/hpyer-personal-workspace/api/state')).data;
    assert.equal(state.tasks.find((t) => t.id === t1.id).projectName, '项目 Gamma');

    // 5. 删除项目：默认不删除历史任务，任务保留并保留原项目名快照
    const delKeep = await invokeRoute('POST', '/hpyer-personal-workspace/api/project-delete', {
      id: p1.id,
      deleteTasks: false,
    });
    assert.equal(delKeep.statusCode, 200);
    assert.equal(delKeep.data.deletedTaskCount, 0);
    state = (await invokeRoute('GET', '/hpyer-personal-workspace/api/state')).data;
    assert.equal(state.projects.some((p) => p.id === p1.id), false);
    assert.equal(state.tasks.find((t) => t.id === t1.id).projectName, '项目 Gamma');

    // 6. 删除项目：同步删除历史任务
    const p2 = (
      await invokeRoute('POST', '/hpyer-personal-workspace/api/projects', { name: '项目 Delta' })
    ).data.project;
    const t2 = (
      await invokeRoute('POST', '/hpyer-personal-workspace/api/tasks', {
        projectId: p2.id,
        title: '将被同步删除的任务',
      })
    ).data.task;
    const delAll = await invokeRoute('POST', '/hpyer-personal-workspace/api/project-delete', {
      id: p2.id,
      deleteTasks: true,
    });
    assert.equal(delAll.statusCode, 200);
    assert.equal(delAll.data.deletedTaskCount, 1);
    state = (await invokeRoute('GET', '/hpyer-personal-workspace/api/state')).data;
    assert.equal(state.projects.some((p) => p.id === p2.id), false);
    assert.equal(state.tasks.some((t) => t.id === t2.id), false);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('HTTP routes support reading git commits, deduplicated batch import, and editing task notes', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hpw-git-test-'));
  const dataFile = path.join(tmpDir, 'workspace.json');
  const repoDir = path.join(tmpDir, 'sample-repo');
  const nonGitDir = path.join(tmpDir, 'plain-dir');
  await fs.mkdir(repoDir, { recursive: true });
  await fs.mkdir(nonGitDir, { recursive: true });

  // 初始化真实临时 Git 仓库并生成两条带规范前缀与正文的提交
  await execFileAsync('git', ['init'], { cwd: repoDir });
  await execFileAsync('git', ['config', 'user.name', 'Test User'], { cwd: repoDir });
  await execFileAsync('git', ['config', 'user.email', 'test@example.com'], { cwd: repoDir });

  await fs.writeFile(path.join(repoDir, 'a.txt'), 'v1\n', 'utf8');
  await execFileAsync('git', ['add', '.'], { cwd: repoDir });
  await execFileAsync(
    'git',
    [
      'commit',
      '-m',
      'feat(store): 支持任务备注字段\n\n补充多行备注说明\n\nSigned-off-by: Test User <test@example.com>',
    ],
    { cwd: repoDir },
  );

  await fs.writeFile(path.join(repoDir, 'README.md'), '# Doc\n', 'utf8');
  await execFileAsync('git', ['add', '.'], { cwd: repoDir });
  await execFileAsync('git', ['commit', '-m', 'docs: 更新使用文档'], { cwd: repoDir });

  try {
    const hostMod = await import('../dist/host/index.js');
    const routes = [];

    const fakeCtx = {
      tools: { register: () => () => {} },
      effect(fn) {
        fn();
      },
      inject(deps, fn) {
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

    // 验证所有 HTTP 路由均显式声明 kind: 'exact' 与 auth: 'required'
    assert.ok(routes.length > 0);
    for (const r of routes) {
      assert.equal(r.kind, 'exact', `Route ${r.path} must declare kind: 'exact'`);
      assert.equal(r.auth, 'required', `Route ${r.path} must declare auth: 'required'`);
    }

    // 验证 HTTP 方法不匹配时返回 405 Method Not Allowed
    {
      const stateRoute = routes.find((r) => r.path === '/hpyer-personal-workspace/api/state');
      assert.ok(stateRoute);
      let statusCode = 200;
      let rawBody = '';
      const headers = {};
      await stateRoute.handler(
        { method: 'POST', url: '/hpyer-personal-workspace/api/state' },
        {
          headersSent: false,
          writableEnded: false,
          setHeader(k, v) {
            headers[k] = v;
          },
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
      assert.equal(statusCode, 405);
      assert.equal(headers.Allow, 'GET');
      assert.match(JSON.parse(rawBody).error, /Method Not Allowed/);
    }

    const invokeRoute = async (method, routePath, body) => {
      const urlPath = routePath.split('?')[0];
      // DSH 0.4 的 WebRoute 只按路径匹配（无 method 字段），方法校验由 handler 自己返回 405
      const match = routes.find((r) => {
        const rp = r.path.split('/').filter(Boolean);
        const up = urlPath.split('/').filter(Boolean);
        if (rp.length !== up.length) return false;
        return rp.every((seg, idx) => seg.startsWith(':') || seg === up[idx]);
      });
      assert.ok(match, `Route not found: ${method} ${routePath}`);
      let statusCode = 200;
      let rawBody = '';
      const req = { method, url: routePath, body };
      const res = {
        headersSent: false,
        writableEnded: false,
        setHeader() {},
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
      };
      await match.handler(req, res);
      return { statusCode, data: rawBody ? JSON.parse(rawBody) : null };
    };

    // 1. 非 Git 目录优雅降级
    const nonGitRes = await invokeRoute('POST', '/hpyer-personal-workspace/api/git-commits', {
      repoPath: nonGitDir,
    });
    assert.equal(nonGitRes.statusCode, 200);
    assert.equal(nonGitRes.data.isGitRepo, false);
    assert.equal(nonGitRes.data.commits.length, 0);

    // 2. 读取 Git 提交并验证规范前缀剔除、分类推断与 trailer 清理
    const gitRes = await invokeRoute('POST', '/hpyer-personal-workspace/api/git-commits', {
      repoPath: repoDir,
      onlyMine: true,
    });
    assert.equal(gitRes.statusCode, 200);
    assert.equal(gitRes.data.isGitRepo, true);
    assert.equal(gitRes.data.commits.length, 2);

    const docCommit = gitRes.data.commits.find((c) => c.rawSubject.startsWith('docs:'));
    assert.equal(docCommit.cleanTitle, '更新使用文档');
    assert.equal(docCommit.inferredCategory, '文档编写');

    const featCommit = gitRes.data.commits.find((c) => c.rawSubject.startsWith('feat(store):'));
    assert.equal(featCommit.cleanTitle, '支持任务备注字段');
    assert.equal(featCommit.inferredCategory, '迭代开发');
    assert.equal(featCommit.note, '补充多行备注说明');

    // 3. 批量导入为已完成任务 + 二次导入自动去重
    const proj = (
      await invokeRoute('POST', '/hpyer-personal-workspace/api/projects', {
        name: 'Sample Repo',
        repoPath: repoDir,
      })
    ).data.project;

    const importPayload = gitRes.data.commits.map((c) => ({
      hash: c.hash,
      title: c.cleanTitle,
      committedAt: c.committedAt,
      category: c.inferredCategory,
      note: c.note,
    }));

    const firstImport = await invokeRoute(
      'POST',
      '/hpyer-personal-workspace/api/project-import-commits',
      { projectId: proj.id, commits: importPayload },
    );
    assert.equal(firstImport.statusCode, 201);
    assert.equal(firstImport.data.importedCount, 2);
    assert.equal(firstImport.data.skippedCount, 0);
    assert.equal(firstImport.data.tasks[0].done, true);
    assert.ok(firstImport.data.tasks[0].completedAt);

    const secondImport = await invokeRoute(
      'POST',
      '/hpyer-personal-workspace/api/project-import-commits',
      { projectId: proj.id, commits: importPayload },
    );
    assert.equal(secondImport.data.importedCount, 0);
    assert.equal(secondImport.data.skippedCount, 2);

    // 4. 手动编辑与清空任务备注
    const targetTask = firstImport.data.tasks[0];
    const edited = await invokeRoute('POST', '/hpyer-personal-workspace/api/task-update', {
      id: targetTask.id,
      note: '手动补充的新备注内容',
    });
    assert.equal(edited.statusCode, 200);
    assert.equal(edited.data.task.note, '手动补充的新备注内容');

    const cleared = await invokeRoute('POST', '/hpyer-personal-workspace/api/task-update', {
      id: targetTask.id,
      note: '',
    });
    assert.equal(cleared.data.task.note, undefined);

    // 4.0 已录入任务重新选择分类（含清除分类；历史任务保留分类名称快照的语义不变）
    const recategorized = await invokeRoute(
      'POST',
      '/hpyer-personal-workspace/api/task-update',
      { id: targetTask.id, category: '  线上排查  ' },
    );
    assert.equal(recategorized.statusCode, 200);
    assert.equal(recategorized.data.task.category, '线上排查');
    assert.equal(recategorized.data.task.note, undefined);

    const categoryCleared = await invokeRoute(
      'POST',
      '/hpyer-personal-workspace/api/task-update',
      { id: targetTask.id, category: '' },
    );
    assert.equal(categoryCleared.statusCode, 200);
    assert.equal(categoryCleared.data.task.category, undefined);

    // 4.1 修改待办任务开始时间（校验合法 ISO 与非法格式拦截）
    const todoTask = (
      await invokeRoute('POST', '/hpyer-personal-workspace/api/tasks', {
        projectId: proj.id,
        title: '待办开始时间测试任务',
      })
    ).data.task;
    const customStartIso = '2026-12-20T09:30:00.000Z';
    const updatedStart = await invokeRoute('POST', '/hpyer-personal-workspace/api/task-update', {
      id: todoTask.id,
      createdAt: customStartIso,
    });
    assert.equal(updatedStart.statusCode, 200);
    assert.equal(updatedStart.data.task.createdAt, customStartIso);

    const invalidStart = await invokeRoute('POST', '/hpyer-personal-workspace/api/task-update', {
      id: todoTask.id,
      createdAt: 'not-a-valid-date',
    });
    assert.equal(invalidStart.statusCode, 400);

    // 4.2 完成进度：新建默认 0，更新生效，完成置 100，重开归 0
    assert.equal(todoTask.progress, 0);
    const updatedProgress = await invokeRoute('POST', '/hpyer-personal-workspace/api/task-update', {
      id: todoTask.id,
      progress: 60,
    });
    assert.equal(updatedProgress.statusCode, 200);
    assert.equal(updatedProgress.data.task.progress, 60);

    const invalidProgress = await invokeRoute('POST', '/hpyer-personal-workspace/api/task-update', {
      id: todoTask.id,
      progress: 120,
    });
    assert.equal(invalidProgress.statusCode, 400);

    const completedProgress = await invokeRoute(
      'POST',
      '/hpyer-personal-workspace/api/task-complete',
      { id: todoTask.id },
    );
    assert.equal(completedProgress.data.task.progress, 100);

    const reopened = await invokeRoute('POST', '/hpyer-personal-workspace/api/task-reopen', {
      id: todoTask.id,
    });
    assert.equal(reopened.data.task.progress, 0);

    // 5. 校验所有路由均为扁平静态路径且无任何前缀重叠，彻底杜绝 DSH 路由冲突
    const allPaths = routes.map((r) => r.path);
    assert.equal(allPaths.length, new Set(allPaths).size);
    for (const p of allPaths) {
      assert.equal(p.includes(':'), false, `Route should not contain :param: ${p}`);
      for (const other of allPaths) {
        if (p === other) continue;
        assert.equal(
          other.startsWith(`${p}/`),
          false,
          `Route prefix overlap: ${p} vs ${other}`,
        );
      }
    }

    // 6. 无 ctx.llm 时，report-optimize 返回 503 清晰提示而不影响主流程
    const noLlmRes = await invokeRoute('POST', '/hpyer-personal-workspace/api/report-optimize', {
      period: 'month',
      title: '工作月报（2026-12）',
      markdown: '# 工作月报（2026-12）\n\n- [x] 修复样式 1\n- [x] 修复样式 2\n',
    });
    assert.equal(noLlmRes.statusCode, 503);
    assert.ok(noLlmRes.data.error.includes('ctx.llm'));
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('Host apply integrates optional ctx.llm + ctx.agentDefaultModel for /api/report-optimize', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hpw-ai-test-'));
  const dataFile = path.join(tmpDir, 'workspace.json');

  try {
    const hostMod = await import('../dist/host/index.js');
    const routes = [];
    let capturedLlmOptions = null;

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
                capturedLlmOptions = options;
                yield { type: 'block-start', index: 0, blockType: 'text' };
                yield { type: 'text-delta', index: 0, text: '```markdown\n# 工作月报（2026-12）\n\n' };
                yield { type: 'text-delta', index: 0, text: '## 核心成果\n- 完成工作台交互与稳定性优化（合并 2 项）\n```' };
                yield { type: 'finish', reason: 'stop' };
              },
            },
          });
        }
        if (deps.includes('agentDefaultModel')) {
          fn({
            agentDefaultModel: {
              currentSelection() {
                return { provider: 'deepseek', model: 'deepseek-chat' };
              },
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

    const optRoute = routes.find((r) => r.path === '/hpyer-personal-workspace/api/report-optimize');
    assert.ok(optRoute);

    let statusCode = 200;
    let rawBody = '';
    await optRoute.handler(
      {
        url: '/hpyer-personal-workspace/api/report-optimize',
        body: {
          period: 'month',
          title: '工作月报（2026-12）',
          markdown: '# 工作月报（2026-12）\n\n- [x] 修复样式 1\n- [x] 修复样式 2\n',
        },
      },
      {
        headersSent: false,
        writableEnded: false,
        setHeader() {},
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

    const parsed = JSON.parse(rawBody);
    assert.equal(statusCode, 200);
    assert.equal(parsed.provider, 'deepseek');
    assert.equal(parsed.model, 'deepseek-chat');
    assert.equal(
      parsed.markdown,
      '# 工作月报（2026-12）\n\n## 核心成果\n- 完成工作台交互与稳定性优化（合并 2 项）\n',
    );
    assert.equal(capturedLlmOptions.provider, 'deepseek');
    assert.equal(capturedLlmOptions.model, 'deepseek-chat');
    assert.equal(capturedLlmOptions.sessionId, undefined);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('/api/settings-save persists settings and customizes /api/report-optimize', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hpw-settings-test-'));
  const dataFile = path.join(tmpDir, 'workspace.json');

  try {
    const hostMod = await import('../dist/host/index.js');
    const routes = [];
    let capturedLlmOptions = null;

    const fakeCtx = {
      tools: {
        register() {
          return () => {};
        },
      },
      effect(fn) {
        fn();
      },
      inject(deps, fn) {
        if (deps.includes('llm')) {
          fn({
            llm: {
              listProviders() {
                return ['deepseek-official', 'local-vllm'];
              },
              listModels(provider) {
                if (provider === 'deepseek-official') {
                  return [{ id: 'deepseek-chat', name: 'DeepSeek Chat' }];
                }
                if (provider === 'local-vllm') {
                  return [{ id: 'hosted_vllm/deepseek', name: 'Local DeepSeek' }];
                }
                return [];
              },
              async *stream(options) {
                capturedLlmOptions = options;
                yield { type: 'text-delta', index: 0, text: '# 工作日报\n\n## 核心产出\n- 完成设置系统开发\n' };
              },
            },
          });
        }
        if (deps.includes('agentDefaultModel')) {
          fn({
            agentDefaultModel: {
              currentSelection() {
                return { provider: 'deepseek', model: 'deepseek-chat' };
              },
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

    const invokeRoute = async (routePath, body) => {
      const route = routes.find((r) => r.path === routePath);
      assert.ok(route, `Route ${routePath} should exist`);
      let statusCode = 200;
      let rawBody = '';
      await route.handler(
        { url: routePath, body },
        {
          headersSent: false,
          writableEnded: false,
          setHeader() {},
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
      return { statusCode, data: JSON.parse(rawBody) };
    };

    const saveRes = await invokeRoute('/hpyer-personal-workspace/api/settings-save', {
      settings: {
        sidebarTitle: '效率台',
        userName: 'Hpyer',
        aiModelMode: 'custom',
        aiCustomProvider: 'custom-provider',
        aiCustomModel: 'custom-model-v2',
        aiOptimizeStyle: 'concise',
        aiPeriodStyles: {
          month: 'executive',
        },
        aiCustomPrompt: '每条控制在30字以内',
        defaultShowTaskNotes: false,
        gitDefaultOnlyMine: false,
      },
    });
    assert.equal(saveRes.statusCode, 200);
    assert.equal(saveRes.data.settings.sidebarTitle, '效率台');
    assert.equal(saveRes.data.settings.aiModelMode, 'custom');
    assert.deepEqual(saveRes.data.settings.aiPeriodStyles, { month: 'executive' });
    assert.equal(saveRes.data.settings.defaultShowTaskNotes, false);
    assert.equal(saveRes.data.settings.gitDefaultOnlyMine, false);

    // /api/state 不阻塞等待远程模型发现（未缓存时返回空数组，确保首屏毫秒级响应）
    const stateRes = await invokeRoute('/hpyer-personal-workspace/api/state');
    assert.equal(stateRes.statusCode, 200);
    assert.equal(stateRes.data.settings.userName, 'Hpyer');
    assert.deepEqual(stateRes.data.defaultAiModel, {
      provider: 'deepseek',
      model: 'deepseek-chat',
    });
    assert.deepEqual(stateRes.data.availableAiModels, []);

    // /api/ai-models 按需并发发现可用模型，并写入内存缓存
    const modelsRes = await invokeRoute('/hpyer-personal-workspace/api/ai-models');
    assert.equal(modelsRes.statusCode, 200);
    assert.deepEqual(modelsRes.data.availableAiModels, [
      { provider: 'deepseek-official', model: 'deepseek-chat', label: 'DeepSeek Chat' },
      { provider: 'local-vllm', model: 'hosted_vllm/deepseek', label: 'Local DeepSeek' },
    ]);

    // 命中缓存后 /api/state 可零开销附带模型列表
    const cachedStateRes = await invokeRoute('/hpyer-personal-workspace/api/state');
    assert.equal(cachedStateRes.statusCode, 200);
    assert.deepEqual(cachedStateRes.data.availableAiModels, [
      { provider: 'deepseek-official', model: 'deepseek-chat', label: 'DeepSeek Chat' },
      { provider: 'local-vllm', model: 'hosted_vllm/deepseek', label: 'Local DeepSeek' },
    ]);

    const optRes = await invokeRoute('/hpyer-personal-workspace/api/report-optimize', {
      period: 'day',
      title: '工作日报',
      markdown: '# 工作日报\n\n- [x] 完成设置界面\n',
    });
    assert.equal(optRes.statusCode, 200);
    assert.equal(optRes.data.provider, 'custom-provider');
    assert.equal(optRes.data.model, 'custom-model-v2');
    assert.equal(optRes.data.style, 'concise');
    assert.equal(capturedLlmOptions.provider, 'custom-provider');
    assert.equal(capturedLlmOptions.model, 'custom-model-v2');
    assert.match(capturedLlmOptions.system, /极致精简/);
    assert.match(capturedLlmOptions.system, /每条控制在30字以内/);

    // 周期专属风格优先于全局默认风格
    const monthOptRes = await invokeRoute('/hpyer-personal-workspace/api/report-optimize', {
      period: 'month',
      title: '工作月报',
      markdown: '# 工作月报\n\n- [x] 完成设置界面\n',
    });
    assert.equal(monthOptRes.statusCode, 200);
    assert.equal(monthOptRes.data.style, 'executive');
    assert.match(capturedLlmOptions.system, /汇报导向/);

    // 单次请求临时指定的 style 优先级最高，不影响已保存配置
    const projRes = await invokeRoute('/hpyer-personal-workspace/api/projects', {
      name: '核心网关',
    });
    const taskWithNote = (
      await invokeRoute('/hpyer-personal-workspace/api/tasks', {
        projectId: projRes.data.project.id,
        title: '优化网关鉴权链路',
        category: '迭代开发',
        note: '引入本地 Token 缓存，P99 耗时从 48ms 降至 9ms',
      })
    ).data.task;
    await invokeRoute('/hpyer-personal-workspace/api/task-complete', { id: taskWithNote.id });

    const overrideOptRes = await invokeRoute('/hpyer-personal-workspace/api/report-optimize', {
      period: 'month',
      title: '工作月报',
      markdown: '# 工作月报\n\n- [x] 优化网关鉴权链路\n',
      style: 'detailed',
      sourceTaskIds: [taskWithNote.id],
    });
    assert.equal(overrideOptRes.statusCode, 200);
    assert.equal(overrideOptRes.data.style, 'detailed');
    assert.match(capturedLlmOptions.system, /详实完整/);
    assert.match(
      capturedLlmOptions.messages[0].content[0].text,
      /核心网关.*优化网关鉴权链路.*P99 耗时从 48ms 降至 9ms/,
    );
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('Weekly report range follows settings.weekStartDay (default Monday)', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hpw-week-start-test-'));
  const dataFile = path.join(tmpDir, 'workspace.json');

  try {
    const hostMod = await import('../dist/host/index.js');
    const routes = [];
    const tools = new Map();

    const fakeCtx = {
      tools: {
        register(tool) {
          tools.set(tool.name, tool);
          return () => tools.delete(tool.name);
        },
      },
      effect(fn) {
        fn();
      },
      inject(deps, fn) {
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

    const callRoute = async (routePath, body, query = '') => {
      const fullPath = `/hpyer-personal-workspace${routePath}`;
      const route = routes.find((r) => r.path === fullPath);
      assert.ok(route, `Route ${fullPath} should exist`);
      let statusCode = 200;
      let rawBody = '';
      await route.handler(
        { method: body ? 'POST' : 'GET', url: `${fullPath}${query}`, body },
        {
          headersSent: false,
          writableEnded: false,
          setHeader() {},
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

    const startWeekday = (report) => new Date(report.rangeStart).getDay();
    const assertMidnight = (report) => {
      const d = new Date(report.rangeStart);
      assert.equal(d.getHours(), 0);
      assert.equal(d.getMinutes(), 0);
      assert.equal(d.getSeconds(), 0);
    };

    // 1. 未配置时默认按周一统计周报
    const defaultWeek = (await callRoute('/api/report-generate', undefined, '?period=week')).data
      .report;
    assert.equal(startWeekday(defaultWeek), 1);
    assertMidnight(defaultWeek);

    // 2. 保存周报起始日为周日：HTTP 接口与模型工具口径同步生效
    const saved = await callRoute('/api/settings-save', { settings: { weekStartDay: 7 } });
    assert.equal(saved.statusCode, 200);
    assert.equal(saved.data.settings.weekStartDay, 7);

    const sundayWeek = (await callRoute('/api/report-generate', undefined, '?period=week')).data
      .report;
    assert.equal(startWeekday(sundayWeek), 0);
    assertMidnight(sundayWeek);

    const toolWeek = await tools.get('hpyer_pw_generate_report').execute({
      period: 'week',
      saveArchive: true,
    });
    assert.equal(startWeekday(toolWeek), 0);
    assert.equal(toolWeek.periodKey, sundayWeek.periodKey);
    assert.ok(toolWeek.archivedReportId);

    // 3. 非法起始日回退为周一（1）
    const invalid = await callRoute('/api/settings-save', { settings: { weekStartDay: 9 } });
    assert.equal(invalid.data.settings.weekStartDay, 1);
    const backToMonday = (await callRoute('/api/report-generate', undefined, '?period=week')).data
      .report;
    assert.equal(startWeekday(backToMonday), 1);

    const persisted = JSON.parse(await fs.readFile(dataFile, 'utf8'));
    assert.equal(persisted.settings.weekStartDay, 1);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

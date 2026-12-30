/* eslint-disable */
/**
 * 交互原型运行时（由 scripts/build-prototype.mjs 内联进 docs/prototype.html）
 *
 * 作用：
 * 1. 模拟 DSH 宿主的 window.__ModuleLoader__ 模块加载协议；
 * 2. 拦截插件发出的 /hpyer-personal-workspace/api/* 请求，返回内存中的示例数据；
 * 3. 所有增删改都在内存里生效，因此原型可以直接点着玩，刷新后回到初始示例。
 *
 * 这里没有任何真实文件或网络访问，纯前端演示。
 */
(function () {
  'use strict';

  var now = new Date();
  var pad2 = function (n) { return String(n).padStart(2, '0'); };
  var ymd = function (d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  };
  var dayAt = function (offset, hour, minute) {
    var d = new Date(now);
    d.setDate(d.getDate() + offset);
    d.setHours(hour, minute, 0, 0);
    return d;
  };
  // 今日内的相对时间：确保示例任务的开始/完成时间始终落在「今天 00:05 ~ 现在」之间
  var recentMin = function (minutes) {
    var startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 5, 0, 0);
    var d = new Date(now.getTime() - minutes * 60000);
    return d < startOfDay ? startOfDay : d;
  };
  var iso = function (d) { return d.toISOString(); };
  var timeText = function (d) { return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };

  /* ---------------- 示例数据 ---------------- */
  var categories = [
    { id: 'cat-dev', name: '迭代开发', color: '#6366f1', order: 0 },
    { id: 'cat-doc', name: '文档编写', color: '#06b6d4', order: 1 },
    { id: 'cat-research', name: '需求调研', color: '#10b981', order: 2 },
    { id: 'cat-ops', name: '日常运维', color: '#f59e0b', order: 3 },
    { id: 'cat-review', name: '代码评审', color: '#a78bfa', order: 4 }
  ];

  var projects = [
    {
      id: 'proj-dsh',
      name: 'DSH 我的工作台插件',
      status: 'active',
      order: 0,
      repoPath: '~/development/workspace/hpyer/dsh-personal-workspace',
      createdAt: iso(dayAt(-24, 10, 0))
    },
    {
      id: 'proj-kb',
      name: '个人知识库与工作流',
      status: 'active',
      order: 1,
      repoPath: '~/notes/obsidian-vault',
      createdAt: iso(dayAt(-18, 9, 30))
    },
    {
      id: 'proj-gw',
      name: '网关性能优化专项',
      status: 'active',
      order: 2,
      repoPath: '~/development/workspace/hpyer/api-gateway',
      createdAt: iso(dayAt(-12, 11, 0))
    },
    {
      id: 'proj-ops',
      name: '自动化运维脚本升级',
      status: 'paused',
      order: 3,
      repoPath: '~/development/workspace/hpyer/ops-automation',
      createdAt: iso(dayAt(-30, 14, 0))
    },
    {
      id: 'proj-review',
      name: '年度架构复盘文档',
      status: 'done',
      order: 4,
      repoPath: '',
      createdAt: iso(dayAt(-45, 11, 0))
    }
  ];

  var taskSeed = [
    // 今日待办
    {
      id: 't1', projectId: 'proj-dsh', category: '需求调研',
      title: '核实 DSH 0.4 宿主主题变量与「跟随系统」映射',
      note: '重点核对 --dsw-alias-label-* 在浅色模式下的对比度，以及 color-mix 回退是否生效。',
      done: false, progress: 20, createdAt: recentMin(40)
    },
    {
      id: 't2', projectId: 'proj-dsh', category: '迭代开发',
      title: '实现报告分片并行润色与 SSE 流式回填',
      note: '长报告按项目段落分片，单分片失败回退原文，整体降级计数展示在溯源条。',
      done: false, progress: 45, createdAt: recentMin(95)
    },
    {
      id: 't3', projectId: 'proj-kb', category: '文档编写',
      title: '整理 12 月 AI Agent 工程实践笔记并打标签',
      done: false, progress: 0, createdAt: recentMin(160)
    },
    {
      id: 't4', projectId: 'proj-ops', category: '日常运维',
      title: '评估定时报告触发与 DSH schedule 集成方案',
      note: '复用宿主 schedule 能力，插件内不再自建轮询。',
      done: false, progress: 30, createdAt: dayAt(-1, 17, 30)
    },
    // 今日已完成
    {
      id: 't5', projectId: 'proj-dsh', category: '迭代开发',
      title: '设置页 AI 与报告项改为两列排布并补充问号提示',
      note: '周报起始日说明改为悬停提示，避免设置项段落过长。',
      done: true, progress: 100, createdAt: recentMin(185), completedAt: recentMin(72)
    },
    {
      id: 't6', projectId: 'proj-dsh', category: '文档编写',
      title: '梳理 hpyer_pw_* 模型工具契约与命名规范',
      done: true, progress: 100, createdAt: recentMin(210), completedAt: recentMin(125)
    },
    {
      id: 't7', projectId: 'proj-kb', category: '日常运维',
      title: '核查每日快照目录 0o700 权限与自动清理策略',
      done: true, progress: 100, createdAt: recentMin(265), completedAt: recentMin(152)
    },
    {
      id: 't8', projectId: 'proj-dsh', category: '迭代开发',
      title: '修复 AI 优化无流式输出并补齐非流式回退',
      done: true, progress: 100, createdAt: recentMin(310), completedAt: recentMin(238)
    },
    // 近 7 日历史完成
    {
      id: 't9', projectId: 'proj-dsh', category: '文档编写',
      title: '编写 docs/DESIGN.md 四层存储安全与原子落盘方案',
      done: true, progress: 100, createdAt: dayAt(-1, 10, 0), completedAt: dayAt(-1, 15, 20)
    },
    {
      id: 't10', projectId: 'proj-gw', category: '迭代开发',
      title: '网关限流规则压测并输出 P99 延迟对比',
      done: true, progress: 100, createdAt: dayAt(-1, 9, 0), completedAt: dayAt(-1, 17, 50)
    },
    {
      id: 't11', projectId: 'proj-kb', category: '需求调研',
      title: '完成个人周报/月报逐级聚合字段梳理',
      done: true, progress: 100, createdAt: dayAt(-1, 11, 0), completedAt: dayAt(-1, 16, 10)
    },
    {
      id: 't12', projectId: 'proj-dsh', category: '代码评审',
      title: '评审 JsonWorkspaceStore 写队列与备份实现',
      done: true, progress: 100, createdAt: dayAt(-2, 10, 0), completedAt: dayAt(-2, 14, 0)
    },
    {
      id: 't13', projectId: 'proj-review', category: '文档编写',
      title: '输出 2026 Q4 重点项目复盘提纲',
      done: true, progress: 100, createdAt: dayAt(-2, 11, 0), completedAt: dayAt(-2, 17, 0)
    },
    {
      id: 't14', projectId: 'proj-dsh', category: '需求调研',
      title: '调研 DSH 原生 Slot 与 Client CJS 产物规范',
      done: true, progress: 100, createdAt: dayAt(-3, 9, 0), completedAt: dayAt(-3, 15, 30)
    },
    {
      id: 't15', projectId: 'proj-gw', category: '日常运维',
      title: '排查本地 Node 22 环境与构建脚本兼容性',
      done: true, progress: 100, createdAt: dayAt(-5, 10, 0), completedAt: dayAt(-5, 14, 0)
    },
    {
      id: 't16', projectId: 'proj-dsh', category: '迭代开发',
      title: '项目轨道拖拽虚线占位排序与状态流转',
      done: true, progress: 100, createdAt: dayAt(-5, 13, 0), completedAt: dayAt(-5, 18, 10)
    },
    {
      id: 't17', projectId: 'proj-ops', category: '日常运维',
      title: '巡检脚本接入告警通道并补充干跑模式',
      done: true, progress: 100, createdAt: dayAt(-6, 9, 30), completedAt: dayAt(-6, 16, 45)
    }
  ];

  var tasks = taskSeed.map(function (t) {
    var project = projects.filter(function (p) { return p.id === t.projectId; })[0];
    var out = {
      id: t.id,
      projectId: t.projectId,
      projectName: project ? project.name : undefined,
      title: t.title,
      category: t.category,
      done: t.done,
      progress: t.progress,
      createdAt: iso(t.createdAt)
    };
    if (t.note) out.note = t.note;
    if (t.completedAt) out.completedAt = iso(t.completedAt);
    if (t.sourceCommitHash) out.sourceCommitHash = t.sourceCommitHash;
    return out;
  });

  var todayKey = ymd(now);
  var dayRepro = function (date, markdown, taskIds) {
    var start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    var end = date;
    return {
      id: 'rep-day-' + ymd(date),
      period: 'day',
      periodKey: ymd(date),
      title: '工作日报（' + ymd(date) + '）',
      rangeStart: iso(start),
      rangeEnd: iso(end),
      markdown: markdown,
      sourceReportIds: [],
      sourceTaskIds: taskIds,
      createdAt: iso(end),
      updatedAt: iso(end)
    };
  };

  var reports = [
    dayRepro(
      dayAt(-1, 18, 20),
      [
        '# 工作日报（' + ymd(dayAt(-1, 18, 20)) + '）',
        '',
        '> 统计范围：' + ymd(dayAt(-1, 18, 20)) + ' 00:00 → 18:20（共完成 3 项）',
        '',
        '## DSH 我的工作台插件',
        '- [x] [文档编写] 编写 docs/DESIGN.md 四层存储安全与原子落盘方案（15:20）',
        '',
        '## 网关性能优化专项',
        '- [x] [迭代开发] 网关限流规则压测并输出 P99 延迟对比（17:50）',
        '',
        '## 个人知识库与工作流',
        '- [x] [需求调研] 完成个人周报/月报逐级聚合字段梳理（16:10）'
      ].join('\n'),
      ['t9', 't10', 't11']
    ),
    dayRepro(
      dayAt(-2, 18, 5),
      [
        '# 工作日报（' + ymd(dayAt(-2, 18, 5)) + '）',
        '',
        '> 统计范围：' + ymd(dayAt(-2, 18, 5)) + ' 00:00 → 18:05（共完成 2 项）',
        '',
        '## DSH 我的工作台插件',
        '- [x] [代码评审] 评审 JsonWorkspaceStore 写队列与备份实现（14:00）',
        '',
        '## 年度架构复盘文档',
        '- [x] [文档编写] 输出 2026 Q4 重点项目复盘提纲（17:00）'
      ].join('\n'),
      ['t12', 't13']
    ),
    {
      id: 'rep-week-prev',
      period: 'week',
      periodKey: '2026-W52',
      title: '工作周报（2026-W52）',
      rangeStart: iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 7)),
      rangeEnd: iso(dayAt(-3, 18, 30)),
      markdown: [
        '# 工作周报（2026-W52）',
        '',
        '> 由 3 份已归档日报逐级聚合（覆盖 7 项已完成任务）',
        '',
        '## 本周推进',
        '- [需求调研] 完成 DSH 运行时 Slot 与 CJS 产物规范调研，确定「原生 Slot + 插件私有样式」方案。',
        '- [迭代开发] 项目轨道拖拽虚线占位排序、状态流转与报告归档链路全部打通。',
        '- [文档编写] 输出四层存储安全方案，明确原子落盘、串行写队列与滚动备份口径。',
        '',
        '## 下周计划',
        '- 推进报告 AI 分片润色与周报起始日配置。',
        '- 补充 JSON 存储的旧数据归一化测试。'
      ].join('\n'),
      sourceReportIds: ['rep-day-' + ymd(dayAt(-2, 18, 5)), 'rep-day-' + ymd(dayAt(-1, 18, 20))],
      sourceTaskIds: ['t14', 't15', 't16', 't17'],
      createdAt: iso(dayAt(-3, 18, 30)),
      updatedAt: iso(dayAt(-3, 18, 30))
    },
    {
      id: 'rep-month-prev',
      period: 'month',
      periodKey: '2026-11',
      title: '工作月报（2026-11）',
      rangeStart: iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
      rangeEnd: iso(new Date(now.getFullYear(), now.getMonth() - 1, 28, 18, 0)),
      markdown: [
        '# 工作月报（2026-11）',
        '',
        '> 由 4 份历史周报逐级聚合归档',
        '',
        '## 月度亮点',
        '- 建立统一的个人办公任务分类与知识归档流程，任务录入到日报归档形成闭环。',
        '- 启动 DeepSeek Harness 个人工作台插件立项，确定 Bento 锁高看板与 JSON 存储方案。',
        '',
        '## 下月重点',
        '- 打通 Git 提交导入与报告逐级聚合，补齐 AI 润色能力。'
      ].join('\n'),
      sourceReportIds: ['rep-week-prev'],
      sourceTaskIds: [],
      createdAt: iso(new Date(now.getFullYear(), now.getMonth() - 1, 28, 18, 0)),
      updatedAt: iso(new Date(now.getFullYear(), now.getMonth() - 1, 28, 18, 0))
    }
  ];

  var settings = {
    sidebarTitle: '',
    userName: '',
    themeColor: 'indigo',
    defaultShowDoneProjects: false,
    defaultShowTodayDone: true,
    defaultShowEarlierDone: false,
    defaultShowTaskNotes: true,
    defaultTaskCategory: '',
    showTaskDuration: true,
    aiModelMode: 'system',
    aiOptimizeStyle: 'balanced',
    aiPeriodStyles: { month: 'executive', year: 'executive' },
    aiCustomPrompt: '',
    defaultReportPeriod: 'day',
    weekStartDay: 1,
    gitDefaultOnlyMine: true,
    gitDefaultCleanPrefix: true
  };

  var aiModels = {
    defaultAiModel: { provider: 'deepseek', model: 'deepseek-chat', label: 'DeepSeek Chat' },
    availableAiModels: [
      { provider: 'deepseek', model: 'deepseek-chat', label: 'DeepSeek Chat' },
      { provider: 'deepseek', model: 'deepseek-reasoner', label: 'DeepSeek Reasoner' },
      { provider: 'anthropic', model: 'claude-sonnet-4', label: 'Claude Sonnet 4' }
    ]
  };

  /* ---------------- 周期与报告生成（与宿主实现同口径） ---------------- */
  var PERIOD_LABELS = {
    day: '日报', week: '周报', month: '月报', quarter: '季报', half_year: '半年报', year: '年报'
  };

  var startOfPeriod = function (period) {
    var d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (period === 'day') return d;
    if (period === 'week') {
      var offset = (d.getDay() - (settings.weekStartDay || 1) + 7) % 7;
      d.setDate(d.getDate() - offset);
      return d;
    }
    if (period === 'month') return new Date(now.getFullYear(), now.getMonth(), 1);
    if (period === 'quarter') return new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1);
    if (period === 'half_year') return new Date(now.getFullYear(), now.getMonth() < 6 ? 0 : 6, 1);
    return new Date(now.getFullYear(), 0, 1);
  };

  var isoWeekKey = function (date) {
    var d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    var dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    var yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    var weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
    return d.getUTCFullYear() + '-W' + pad2(weekNo);
  };

  var periodKeyOf = function (period, date) {
    if (period === 'day') return ymd(date);
    if (period === 'week') return isoWeekKey(date);
    if (period === 'month') return date.getFullYear() + '-' + pad2(date.getMonth() + 1);
    if (period === 'quarter') return date.getFullYear() + '-Q' + (Math.floor(date.getMonth() / 3) + 1);
    if (period === 'half_year') {
      return date.getFullYear() + '-' + (date.getMonth() < 6 ? 'H1' : 'H2');
    }
    return String(date.getFullYear());
  };

  var formatRange = function (d) {
    return ymd(d) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  };

  var generateReport = function (period) {
    var start = startOfPeriod(period);
    var end = new Date(now);
    var covered = tasks.filter(function (t) {
      if (!t.done || !t.completedAt) return false;
      var at = new Date(t.completedAt);
      return at >= start && at <= end;
    });
    var byProject = {};
    covered.forEach(function (t) {
      var name = t.projectName || '未命名项目';
      byProject[name] = byProject[name] || [];
      byProject[name].push(t);
    });
    var lines = [
      '# 工作' + PERIOD_LABELS[period] + '（' + periodKeyOf(period, now) + '）',
      '',
      '> 统计范围：' + formatRange(start) + ' → ' + formatRange(end) + '（共完成 ' + covered.length + ' 项）'
    ];
    Object.keys(byProject).forEach(function (name) {
      lines.push('', '## ' + name);
      byProject[name].forEach(function (t) {
        var at = new Date(t.completedAt);
        var label = t.category ? '[' + t.category + '] ' : '';
        lines.push('- [x] ' + label + t.title + '（' + timeText(at) + '）');
      });
    });
    if (covered.length === 0) {
      lines.push('', '_当前周期暂无已完成任务。_');
    }
    var parentReports = reports.filter(function (r) {
      if (period === 'day') return false;
      return r.updatedAt >= iso(start) && r.updatedAt <= iso(end);
    });
    // 与宿主口径一致：已归档下级报告覆盖过的任务不再重复补充
    var coveredByChildren = [];
    parentReports.forEach(function (r) {
      coveredByChildren = coveredByChildren.concat(r.sourceTaskIds || []);
    });
    var supplementTasks = covered.filter(function (t) {
      return coveredByChildren.indexOf(t.id) === -1;
    });

    return {
      period: period,
      periodKey: periodKeyOf(period, now),
      title: '工作' + PERIOD_LABELS[period] + '（' + periodKeyOf(period, now) + '）',
      rangeStart: iso(start),
      rangeEnd: iso(end),
      markdown: lines.join('\n'),
      sourceReports: parentReports,
      supplementTasks: supplementTasks,
      allCoveredTaskIds: covered.map(function (t) { return t.id; })
    };
  };

  var optimizeMarkdown = function (markdown) {
    var intro = [
      '> ✨ 已按「经管视角」润色：统一用「完成 / 推进 / 结论」三段式表达，突出结果与影响，弱化过程描述。',
      ''
    ].join('\n');
    var body = markdown
      .replace(/^- \[x\] /gm, '- ✅ ')
      .replace(/（(\d{2}:\d{2})）/g, '（$1 完成）');
    var firstBreak = body.indexOf('\n');
    return body.slice(0, firstBreak + 1) + '\n' + intro + body.slice(firstBreak + 1);
  };

  /* ---------------- 模拟后端 ---------------- */
  var json = function (payload, status) {
    return new Response(JSON.stringify(payload), {
      status: status || 200,
      headers: { 'Content-Type': 'application/json' }
    });
  };

  var nextId = function (prefix) {
    return prefix + '-' + Math.random().toString(36).slice(2, 8);
  };

  var projectNameOf = function (projectId) {
    var project = projects.filter(function (p) { return p.id === projectId; })[0];
    return project ? project.name : undefined;
  };

  var route = function (path, init) {
    var method = ((init && init.method) || 'GET').toUpperCase();
    var body = {};
    if (init && typeof init.body === 'string' && init.body) {
      try { body = JSON.parse(init.body); } catch (err) { body = {}; }
    }

    if (path === '/state') {
      return json({
        categories: categories,
        projects: projects,
        tasks: tasks,
        reports: reports,
        settings: settings,
        defaultAiModel: aiModels.defaultAiModel,
        availableAiModels: aiModels.availableAiModels
      });
    }
    if (path === '/ai-models') return json(aiModels);

    if (path === '/projects' && method === 'POST') {
      var project = {
        id: nextId('proj'),
        name: body.name || '未命名项目',
        status: 'active',
        order: projects.length,
        repoPath: body.repoPath || '',
        createdAt: iso(new Date())
      };
      projects = projects.concat([project]);
      return json({ project: project });
    }

    if (path === '/project-update') {
      var target = projects.filter(function (p) { return p.id === body.id; })[0];
      if (!target) return json({ error: '项目不存在' }, 404);
      if (body.name) target.name = body.name;
      if (body.status) target.status = body.status;
      if (typeof body.repoPath === 'string') target.repoPath = body.repoPath;
      var updatedTaskCount = 0;
      if (body.name && body.syncTaskProjectName) {
        tasks.forEach(function (t) {
          if (t.projectId === target.id) {
            t.projectName = target.name;
            updatedTaskCount += 1;
          }
        });
      }
      return json({ project: target, updatedTaskCount: updatedTaskCount });
    }

    if (path === '/project-delete') {
      var victim = projects.filter(function (p) { return p.id === body.id; })[0];
      if (!victim) return json({ error: '项目不存在' }, 404);
      var deletedTaskCount = 0;
      projects = projects.filter(function (p) { return p.id !== victim.id; });
      if (body.deleteTasks) {
        deletedTaskCount = tasks.filter(function (t) { return t.projectId === victim.id; }).length;
        tasks = tasks.filter(function (t) { return t.projectId !== victim.id; });
      }
      return json({ ok: true, project: victim, deletedTaskCount: deletedTaskCount });
    }

    if (path === '/project-reorder') {
      var order = body.orderedIds || [];
      projects.sort(function (a, b) { return order.indexOf(a.id) - order.indexOf(b.id); });
      projects.forEach(function (p, i) { p.order = i; });
      return json({ ok: true });
    }

    if (path === '/categories-save') {
      categories = (body.categories || []).map(function (c, i) {
        return { id: c.id || nextId('cat'), name: c.name, color: c.color, order: i };
      });
      return json({ categories: categories });
    }

    if (path === '/settings-save') {
      settings = Object.assign({}, settings, body.settings || {});
      return json({ settings: settings });
    }

    if (path === '/tasks' && method === 'POST') {
      var task = {
        id: nextId('task'),
        projectId: body.projectId,
        projectName: projectNameOf(body.projectId),
        title: body.title,
        category: body.category || undefined,
        note: body.note || undefined,
        done: false,
        progress: typeof body.progress === 'number' ? body.progress : 0,
        createdAt: body.createdAt || iso(new Date())
      };
      tasks = [task].concat(tasks);
      return json({ task: task });
    }

    if (path === '/task-update') {
      var edit = tasks.filter(function (t) { return t.id === body.id; })[0];
      if (!edit) return json({ error: '任务不存在' }, 404);
      if (typeof body.title === 'string') edit.title = body.title;
      if (typeof body.note === 'string') {
        if (body.note === '') delete edit.note;
        else edit.note = edit.note && body.appendNote ? edit.note + '\n' + body.note : body.note;
      }
      if (typeof body.category === 'string') {
        if (body.category === '') delete edit.category;
        else edit.category = body.category;
      }
      if (typeof body.createdAt === 'string') edit.createdAt = body.createdAt;
      if (typeof body.progress === 'number') edit.progress = body.progress;
      return json({ task: edit });
    }

    if (path === '/task-complete' || path === '/task-reopen') {
      var done = tasks.filter(function (t) { return t.id === body.id; })[0];
      if (!done) return json({ error: '任务不存在' }, 404);
      if (path === '/task-complete') {
        done.done = true;
        done.progress = 100;
        done.completedAt = iso(new Date());
      } else {
        done.done = false;
        done.progress = 0;
        delete done.completedAt;
      }
      return json({ task: done });
    }

    if (path === '/task-delete') {
      tasks = tasks.filter(function (t) { return t.id !== body.id; });
      return json({ task: { id: body.id, deletedAt: iso(new Date()) } });
    }
    if (path === '/task-restore') {
      return json({ task: { id: body.id } });
    }

    if (path === '/report-generate') {
      var period = (new URL(location.href)).searchParams.get('period') || 'day';
      return json({ report: generateReport(period) });
    }

    if (path === '/report-save') {
      var record = {
        id: body.id || nextId('rep'),
        period: body.period,
        periodKey: body.periodKey,
        title: body.title,
        rangeStart: body.rangeStart,
        rangeEnd: body.rangeEnd,
        markdown: body.markdown,
        sourceReportIds: body.sourceReportIds || [],
        sourceTaskIds: body.sourceTaskIds || [],
        createdAt: iso(new Date()),
        updatedAt: iso(new Date())
      };
      var exists = reports.some(function (r) { return r.id === record.id; });
      reports = exists
        ? reports.map(function (r) { return r.id === record.id ? Object.assign({}, r, record) : r; })
        : [record].concat(reports);
      return json({ report: record });
    }

    if (path === '/report-delete') {
      reports = reports.filter(function (r) { return r.id !== body.id; });
      return json({ ok: true });
    }

    if (path === '/report-optimize') {
      return json({
        markdown: optimizeMarkdown(body.markdown || ''),
        provider: 'deepseek',
        model: 'deepseek-chat',
        style: body.style || 'balanced'
      });
    }

    if (path === '/report-optimize-stream') {
      var source = body.markdown || '';
      var optimized = optimizeMarkdown(source);
      var encoder = new TextEncoder();
      var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
      return new Response(new ReadableStream({
        start: function (controller) {
          var push = function (payload) {
            controller.enqueue(encoder.encode('data: ' + JSON.stringify(payload) + '\n\n'));
          };
          (async function () {
            push({ type: 'start', mode: 'single', total: 1 });
            await wait(260);
            push({ type: 'preview', markdown: optimized.slice(0, Math.ceil(optimized.length * 0.55)) });
            await wait(320);
            push({ type: 'preview', markdown: optimized });
            await wait(200);
            push({
              type: 'done',
              markdown: optimized,
              provider: 'deepseek',
              model: 'deepseek-chat',
              style: body.style || 'balanced',
              mode: 'single',
              chunkCount: 1,
              degradedCount: 0
            });
            controller.close();
          })().catch(function () { controller.close(); });
        }
      }), {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream; charset=utf-8' }
      });
    }

    if (path === '/pick-directory') {
      return json({ supported: false, path: null });
    }
    if (path === '/inspect-directory') {
      return json({
        exists: false, isDirectory: false, name: '', title: '',
        path: body.path || '', isGitRepo: false
      });
    }

    if (path === '/git-commits') {
      var commits = [
        {
          hash: 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678', shortHash: 'a1b2c3d',
          committedAt: iso(dayAt(0, 16, 12)), author: 'hpyer',
          rawSubject: 'feat(client): 设置页 AI 与报告项改为两列排布',
          cleanTitle: '设置页 AI 与报告项改为两列排布', inferredCategory: '迭代开发'
        },
        {
          hash: 'b2c3d4e5f60718293a4b5c6d7e8f90123456789a', shortHash: 'b2c3d4e',
          committedAt: iso(dayAt(0, 15, 40)), author: 'hpyer',
          rawSubject: 'docs: 说明已录入任务可重新选择分类',
          cleanTitle: '说明已录入任务可重新选择分类', inferredCategory: '文档编写'
        },
        {
          hash: 'c3d4e5f60718293a4b5c6d7e8f90123456789ab', shortHash: 'c3d4e5f',
          committedAt: iso(dayAt(-1, 11, 20)), author: 'hpyer',
          rawSubject: 'fix(report): 修复 AI 优化无流式输出',
          cleanTitle: '修复 AI 优化无流式输出', inferredCategory: '迭代开发'
        }
      ];
      return json({
        isGitRepo: true,
        repoPath: body.repoPath || '',
        currentAuthor: 'hpyer',
        commits: commits
      });
    }

    if (path === '/project-import-commits') {
      var imported = (body.commits || []).map(function (c) {
        var task = {
          id: nextId('task'),
          projectId: body.projectId,
          projectName: projectNameOf(body.projectId),
          title: c.title,
          category: c.category || undefined,
          note: c.note || undefined,
          done: true,
          progress: 100,
          createdAt: c.committedAt,
          completedAt: c.committedAt,
          sourceCommitHash: c.hash
        };
        return task;
      });
      tasks = imported.concat(tasks);
      return json({ tasks: imported, importedCount: imported.length, skippedCount: 0 });
    }

    return json({ error: '原型未实现该接口：' + path }, 404);
  };

  var API_PREFIX = '/hpyer-personal-workspace/api';
  var realFetch = window.fetch ? window.fetch.bind(window) : null;
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    if (url.indexOf(API_PREFIX) === 0) {
      var path = url.slice(API_PREFIX.length).split('?')[0];
      try {
        return Promise.resolve(route(path, init));
      } catch (err) {
        return Promise.resolve(json({ error: String(err) }, 500));
      }
    }
    if (realFetch) return realFetch(input, init);
    return Promise.reject(new Error('原型环境不支持该请求：' + url));
  };

  /* ---------------- 模拟 DSH 模块加载协议 ---------------- */
  window.__hpwPrototypeEntry = null;
  window.__ModuleLoader__ = {
    load: function (entry) {
      window.__hpwPrototypeEntry = function (module) {
        return entry.factory(
          function (name) {
            if (name === 'react') return window.React;
            if (name === 'react-dom') return window.ReactDOM;
            throw new Error('原型环境未提供模块：' + name);
          },
          module.exports,
          module
        );
      };
    }
  };

  window.__hpwPrototype = {
    getState: function () { return { projects: projects, tasks: tasks, reports: reports, categories: categories, settings: settings }; },
    todayKey: todayKey
  };
})();

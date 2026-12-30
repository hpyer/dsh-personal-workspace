/* eslint-disable */
/**
 * 原型引导脚本（由 scripts/build-prototype.mjs 内联进 docs/prototype.html）
 *
 * 模拟 DSH 宿主把插件挂到 main 插槽的过程；「我的工作台」面板本身调用的是
 * dist/client/index.js 中构建出来的真实实现，因此原型与当前版本始终一致。
 *
 * 支持的 URL 参数：
 *   ?theme=dark | light   指定深浅色（默认深色）
 *   ?open=settings        自动打开系统设置弹窗
 *   ?open=report          自动打开报告工作台抽屉
 *   ?open=git             自动打开 Git 提交导入弹窗
 */
(function () {
  'use strict';

  var params = new URLSearchParams(location.search);
  var theme = params.get('theme');
  if (theme === 'dark' || theme === 'light') {
    // 原型独立打开时没有真实宿主，用它把 --dsw-alias-* 兜底 token 也切到对应深浅色
    document.documentElement.setAttribute('data-prototype-scheme', theme);
  }
  if (params.has('static')) {
    // 截图模式：关掉过渡与动画，避免抓到抽屉滑入、图表生长的中间帧
    document.head.insertAdjacentHTML(
      'beforeend',
      '<style>*,*::before,*::after{transition:none!important;animation:none!important;}</style>'
    );
  }
  try {
    if (theme === 'dark' || theme === 'light') {
      localStorage.setItem('hpw-theme-mode', theme);
    } else if (!localStorage.getItem('hpw-theme-mode')) {
      localStorage.setItem('hpw-theme-mode', 'dark');
    }
  } catch (err) {
    /* localStorage 不可用时忽略，仍按系统偏好渲染 */
  }

  var mounted = { main: null };

  var ctx = {
    slots: {
      inject: function (slotName, callback) {
        var element = callback();
        if (slotName === 'main') mounted.main = element;
        return function () {};
      }
    },
    inject: function (deps, callback) {
      // 原型不提供 locale / theme 服务，插件会回退到内置中文与插件配色
      callback({});
    },
    effect: function (fn) {
      fn();
    },
    on: function () {
      return function () {};
    }
  };

  function fail(message) {
    var box = document.getElementById('hpw-boot-error');
    if (box) {
      box.textContent = message;
      box.style.display = 'block';
    }
  }

  try {
    if (typeof window.__hpwPrototypeEntry !== 'function') {
      fail('未找到插件模块：请先执行 pnpm build && pnpm prototype 重新生成原型。');
      return;
    }
    var module = { exports: {} };
    var plugin = window.__hpwPrototypeEntry(module);
    plugin.apply(ctx);
    var container = document.getElementById('hpw-prototype-root');
    window.__hpwCreateRoot(container).render(mounted.main);
  } catch (err) {
    fail('原型渲染失败：' + (err && err.message ? err.message : String(err)));
    throw err;
  }

  var openTarget = params.get('open');
  if (openTarget) {
    var selectors = {
      settings: '[data-tip="打开系统设置"]',
      report: '[data-tip^="生成当前周期"]',
      git: '[data-tip*="Git"], [data-tip*="提交"]'
    };
    var attempts = 0;
    var timer = setInterval(function () {
      attempts += 1;
      var selector = selectors[openTarget];
      var button = selector ? document.querySelector(selector) : null;
      if (button) {
        clearInterval(timer);
        setTimeout(function () {
          button.click();
          // ?optimize=1：抽屉打开后自动触发一次 AI 一键优化，便于截图展示对比视图
          if (params.get('optimize')) {
            var tries = 0;
            var aiTimer = setInterval(function () {
              tries += 1;
              var aiBtn = document.querySelector('.hpw-split-main');
              if (aiBtn) {
                clearInterval(aiTimer);
                aiBtn.click();
              } else if (tries > 40) {
                clearInterval(aiTimer);
              }
            }, 100);
          }
        }, 120);
      } else if (attempts > 40) {
        clearInterval(timer);
      }
    }, 100);
  }
})();

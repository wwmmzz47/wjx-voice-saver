/* 问卷星语音录入助手 · 内容脚本入口 */
(function () {
  'use strict';

  if (window.__WJX_DOCK_READY__) return;
  window.__WJX_DOCK_READY__ = true;

  const WJX = window.WJX;
  if (!WJX || !WJX.Filler || !WJX.Dock) return;

  const DEFAULTS = {
    ver: 2,
    autoAdvanceChoice: false,
    autoAdvanceText: false,
    textDelay: 3000,
    punctCommands: true,
    noteScale: true,
    tts: false,
    allowSubmit: false,
    lang: 'zh-CN'
  };

  const app = {
    settings: Object.assign({}, DEFAULTS),
    filler: null,
    dock: null,
    defaultSettings: function () { return Object.assign({}, DEFAULTS); },
    saveSettings: function () {
      try {
        chrome.storage.local.set({ wjx_settings: app.settings });
      } catch (e) {}
    }
  };

  async function loadSettings() {
    try {
      const r = await chrome.storage.local.get('wjx_settings');
      const s = Object.assign({}, DEFAULTS, r && r.wjx_settings ? r.wjx_settings : {});
      // 老版本存过“自动跳题=开”，这里强制迁移一次，避免键盘输入又出现两次前进
      if (!s.ver || s.ver < 2) {
        s.autoAdvanceChoice = false;
        s.autoAdvanceText = false;
        s.ver = 2;
        try { chrome.storage.local.set({ wjx_settings: s }); } catch (e) {}
      }
      return s;
    } catch (e) {
      return Object.assign({}, DEFAULTS);
    }
  }

  app.filler = new WJX.Filler(window, function () { return app.settings; }, function () {
    // 光标换题时把焦点收回面板，保证 Win+H 说的话一定落进面板输入框
    if (app.dock) app.dock.sync(true);
  });

  app.dock = new WJX.Dock(app);

  function countQuestions() {
    return app.filler.questions.length;
  }

  // 页面是异步渲染的：先等一等，等不到再说
  function waitForSurvey(done) {
    let tries = 0;
    const t0 = Date.now();
    (function tick() {
      app.filler.scan();
      if (countQuestions()) return done(true);
      tries += 1;
      if (Date.now() - t0 > 12000) return done(false);
      setTimeout(tick, 350);
    })();
  }

  // 问卷星翻页 / 换题时重新扫描
  let domTimer = null;
  function onDomChanged() {
    if (domTimer) return;
    domTimer = setTimeout(function () {
      domTimer = null;
      const before = app.filler.questions.length;
      const cur = app.filler.current();
      app.filler.scan();
      const now = app.filler.questions.length;
      if (now !== before || (cur && !document.contains(cur.el))) {
        if (!cur || !document.contains(cur.el)) app.filler.cursor = 0;
        if (app.dock && app.dock.visible) app.dock.sync(true);
      }
    }, 500);
  }

  function observe() {
    try {
      const mo = new MutationObserver(onDomChanged);
      mo.observe(document.documentElement, { childList: true, subtree: true });
    } catch (e) {}
  }

  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (!msg || !msg.type) return;
    if (msg.type === 'WJX_PING') {
      sendResponse({ ok: true, found: countQuestions() > 0, count: countQuestions() });
      return;
    }
    if (msg.type === 'WJX_TOGGLE_DOCK') {
      app.dock.toggle();
      sendResponse({ ok: true, visible: app.dock.visible });
      return;
    }
    if (msg.type === 'WJX_STATE') {
      sendResponse({ ok: true, state: app.filler.state() });
      return;
    }
  });

  (async function boot() {
    app.settings = await loadSettings();
    app.dock.mount();

    let hidden = false;
    try { hidden = sessionStorage.getItem('wjx_dock_hidden') === '1'; } catch (e) {}

    waitForSurvey(function (found) {
      if (found && !hidden) app.dock.show();
      else if (!found) app.dock.hide();
      observe();
    });

    document.addEventListener('keydown', function (e) {
      // 兜底快捷键：Alt+Shift+W（和扩展命令一样，浏览器快捷键被占用时用这个）
      if (e.altKey && e.shiftKey && (e.key === 'W' || e.key === 'w')) {
        e.preventDefault();
        e.stopPropagation();
        app.dock.toggle();
      }
    }, true);
  })();
})();

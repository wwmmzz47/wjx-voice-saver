/* 问卷星语音录入助手 · 页面内操作面板（Shadow DOM，不会被问卷星样式影响）
 * 设计要点：
 *  - 焦点永远在这个面板的输入框上，所以「Win+H 系统听写」说出来的字一定落进这里；
 *  - 填空类题目把输入框里的字实时镜像到真题目里，避免答错位置；
 *  - 选项类题目解析「3 / C / 男 / 本科 / 一和三」后自动点选并跳题。
 */
(function (root) {
  'use strict';
  const WJX = (root.WJX = root.WJX || {});
  if (WJX.Dock) return;

  const CSS = `
  :host { all: initial; }
  * { box-sizing: border-box; }
  .wrap { position: fixed; left: 0; right: 0; bottom: 0; z-index: 2147483647; pointer-events: none;
          display: flex; justify-content: center; padding: 0 12px 12px; }
  .card { pointer-events: auto; width: min(720px, 100%); background: #ffffff; color: #111827;
          border-radius: 14px; box-shadow: 0 12px 34px rgba(0,0,0,.20), 0 0 0 1px rgba(0,0,0,.06);
          font: 13px/1.5 system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif;
          padding: 9px 11px 10px; }
  .row { display: flex; align-items: center; gap: 7px; }
  .grow { flex: 1 1 auto; }
  .dot { width: 7px; height: 7px; border-radius: 50%; background: #9ca3af; flex: none; }
  .dot.on { background: #10b981; box-shadow: 0 0 0 3px rgba(16,185,129,.18); }
  .dot.err { background: #ef4444; }
  .badge { font-size: 11px; font-weight: 600; padding: 2px 7px; border-radius: 999px; background: #eef2ff; color: #4338ca; }
  .badge.soft { background: #f3f4f6; color: #4b5563; font-weight: 500; }
  .title { margin: 6px 0 7px; font-size: 13px; color: #374151; display: -webkit-box;
           -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .cmd { flex: 1 1 auto; min-width: 60px; height: 34px; padding: 0 11px; border-radius: 9px;
         border: 1.5px solid #d1d5db; background: #fff; color: #111827; font: inherit; font-size: 14px; outline: none; }
  .cmd:focus { border-color: #2563eb; box-shadow: 0 0 0 3px rgba(37,99,235,.15); }
  .btn { height: 34px; padding: 0 11px; border-radius: 9px; border: 1px solid #d1d5db; background: #f9fafb;
         color: #374151; font: inherit; font-size: 12px; cursor: pointer; white-space: nowrap; }
  .btn:hover { background: #f3f4f6; }
  .btn.primary { background: #2563eb; border-color: #2563eb; color: #fff; }
  .btn.primary:hover { background: #1d4ed8; }
  .btn.mic { width: 34px; padding: 0; font-size: 15px; }
  .btn.mic.on { background: #10b981; border-color: #10b981; color: #fff; }
  .icon { width: 24px; height: 24px; border: none; background: transparent; color: #6b7280;
          font-size: 14px; line-height: 1; cursor: pointer; border-radius: 6px; }
  .icon:hover { background: #f3f4f6; color: #111827; }
  .bottom { margin-top: 6px; font-size: 11.5px; color: #6b7280; min-height: 16px; }
  .answer { color: #059669; font-weight: 600; }
  .answer.empty { color: #9ca3af; font-weight: 400; }
  .toast { color: #059669; max-width: 42%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .toast.err { color: #ef4444; }
  .progress { color: #9ca3af; margin-left: 6px; }
  .engine { color: #9ca3af; }
  .engine.on { color: #059669; }
  .engine.err { color: #ef4444; }
  .interim { color: #2563eb; font-style: italic; }
  .help, .settings { margin-top: 8px; padding: 8px 10px; background: #f9fafb; border: 1px solid #e5e7eb;
                     border-radius: 9px; font-size: 12px; color: #4b5563; }
  .help li { margin: 3px 0; }
  .help ul { margin: 4px 0 0; padding-left: 18px; }
  .settings label { display: flex; align-items: center; gap: 7px; margin: 5px 0; cursor: pointer; }
  .settings input[type=number] { width: 64px; height: 24px; padding: 0 6px; border: 1px solid #d1d5db; border-radius: 6px; font: inherit; }
  .settings .sep { height: 1px; background: #e5e7eb; margin: 8px 0; }
  .settings .row2 { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
  .dbg { font: 11px/1.55 Consolas, "Courier New", monospace; background: #0f1115; color: #d1fae5;
         border-radius: 8px; padding: 6px 8px; max-height: 110px; overflow: auto;
         white-space: pre-wrap; margin-top: 8px; }
  @media (prefers-color-scheme: dark) {
    .card { background: #17181c; color: #e5e7eb; box-shadow: 0 12px 34px rgba(0,0,0,.5), 0 0 0 1px rgba(255,255,255,.08); }
    .title { color: #cbd5e1; }
    .cmd { background: #0f1115; border-color: #374151; color: #e5e7eb; }
    .btn { background: #1f2937; border-color: #374151; color: #d1d5db; }
    .btn:hover { background: #374151; }
    .btn.primary { background: #2563eb; border-color: #2563eb; color: #fff; }
    .badge { background: #312e81; color: #c7d2fe; }
    .badge.soft { background: #1f2937; color: #9ca3af; }
    .help, .settings { background: #0f1115; border-color: #374151; color: #9ca3af; }
    .icon:hover { background: #1f2937; color: #e5e7eb; }
  }
  `;

  const HTML = `
  <div class="wrap">
    <div class="card" id="card">
      <div class="row">
        <span class="dot" id="dot"></span>
        <span class="badge" id="pos">第 0/0 题</span>
        <span class="badge soft" id="qtype">—</span>
        <span class="grow"></span>
        <button class="icon" id="btnHelp" title="能说什么">?</button>
        <button class="icon" id="btnSettings" title="设置">⚙</button>
        <button class="icon" id="btnClose" title="隐藏（Alt+Shift+W）">×</button>
      </div>
      <div class="title" id="title">正在识别页面上的题目…</div>
      <div class="row">
        <input class="cmd" id="cmd" type="text" autocomplete="off" spellcheck="false"
               placeholder="说答案…（手边没声音就用 Win+H 语音输入，或直接打字）" />
        <button class="btn" id="btnPrev">上一题</button>
        <button class="btn primary" id="btnNext">下一题</button>
        <button class="btn mic" id="btnMic" title="浏览器内置识别（免按键）">🎤</button>
      </div>
      <div class="row bottom">
        <span class="answer empty" id="answer">尚未录入</span>
        <span class="grow"></span>
        <span class="toast" id="toast"></span>
        <span class="progress" id="progress"></span>
        <span class="interim" id="interim"></span>
        <span class="engine" id="engine"></span>
      </div>
      <div class="help" id="help" hidden></div>
      <div class="settings" id="settings" hidden></div>
      <pre class="dbg" id="dbg" hidden></pre>
    </div>
  </div>
  `;

  const TYPE_NAMES = {
    radio: '单选', checkbox: '多选', select: '下拉', text: '填空', textarea: '填空'
  };

  function Dock(app) {
    this.app = app;
    this.filler = app.filler;
    this.host = null;
    this.sr = null;
    this.visible = false;
    this.rec = null;
    this._typingTimer = null;
    this._textTimer = null;
    this._lockUntil = 0;
    this._lastCursor = -1;
    this._mirroring = false;
  }

  Object.defineProperty(Dock.prototype, 'settings', {
    get: function () { return this.app.settings || {}; }
  });

  Dock.prototype.mount = function () {
    if (this.host) return;
    const host = document.createElement('div');
    host.id = 'wjx-voice-dock';
    const sr = host.attachShadow({ mode: 'open' });
    sr.innerHTML = '<style>' + CSS + '</style>' + HTML;
    (document.body || document.documentElement).appendChild(host);

    this.host = host;
    this.sr = sr;
    this.el = {
      dot: sr.getElementById('dot'),
      pos: sr.getElementById('pos'),
      qtype: sr.getElementById('qtype'),
      title: sr.getElementById('title'),
      cmd: sr.getElementById('cmd'),
      answer: sr.getElementById('answer'),
      toast: sr.getElementById('toast'),
      progress: sr.getElementById('progress'),
      interim: sr.getElementById('interim'),
      engine: sr.getElementById('engine'),
      help: sr.getElementById('help'),
      settings: sr.getElementById('settings'),
      dbg: sr.getElementById('dbg'),
      mic: sr.getElementById('btnMic')
    };

    this._bind();
    this._renderHelp();
    this._renderSettings();
    this.sync(true);
  };

  Dock.prototype._bind = function () {
    const self = this;

    this.el.cmd.addEventListener('input', function () { self._onCmdInput(); });
    this.el.cmd.addEventListener('keydown', function (e) {
      // 浏览器要求先有用户手势才允许发声，第一次敲键时顺手解锁音频
      try { WJX.asr.unlock(); } catch (err) {}
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        self._commit(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        self.hide();
      } else if (e.key === 'ArrowUp' && (e.altKey || e.ctrlKey)) {
        e.preventDefault();
        e.stopPropagation();
        self._do('prev');
      } else if (e.key === 'ArrowDown' && (e.altKey || e.ctrlKey)) {
        e.preventDefault();
        e.stopPropagation();
        self._do('next');
      }
    });

    this.sr.getElementById('btnNext').addEventListener('click', function () { self._do('next'); });
    this.sr.getElementById('btnPrev').addEventListener('click', function () { self._do('prev'); });
    this.sr.getElementById('btnClose').addEventListener('click', function () { self.hide(); });
    this.sr.getElementById('btnHelp').addEventListener('click', function () {
      self.el.help.hidden = !self.el.help.hidden;
      self.el.settings.hidden = true;
    });
    this.sr.getElementById('btnSettings').addEventListener('click', function () {
      self.el.settings.hidden = !self.el.settings.hidden;
      self.el.help.hidden = true;
    });
    this.el.mic.addEventListener('click', function () { self.toggleMic(); });

    // 用户直接在题目输入框里打字（比如自己点了输入框），也要能跟上
    document.addEventListener('input', function (e) {
      const q = self.filler.current();
      if (!q || !q.input || e.target !== q.input) return;
      if (self._mirroring) return;
      self.el.cmd.value = q.input.value;
      self._scheduleTextCommit();
    }, true);

    // 用户点了别的题目：跟着切过去
    document.addEventListener('focusin', function (e) {
      const idx = self._questionIndexAt(e.target);
      if (idx < 0 || idx === self.filler.cursor) return;
      self.filler.cursor = idx;
      self.sync(true);
    }, true);
  };

  Dock.prototype._questionIndexAt = function (node) {
    if (!node || !node.closest) return -1;
    const qs = this.filler.questions;
    for (let i = 0; i < qs.length; i++) {
      if (qs[i].el.contains(node)) return i;
    }
    return -1;
  };

  Dock.prototype._onCmdInput = function () {
    const q = this.filler.current();
    if (!q) return;
    const v = this.el.cmd.value;
    if (q.type === 'text' || q.type === 'textarea') {
      if (!q.input) return;
      // 边打边把字写进真正的题目输入框；什么时候跳题由用户按 Enter / 下一题决定
      this._mirroring = true;
      WJX.fillerHelpers.setValue(q.input, v, 'replace');
      this._mirroring = false;
      return;
    }
    this._scheduleCommit();
  };

  Dock.prototype._scheduleCommit = function () {
    const self = this;
    clearTimeout(this._typingTimer);
    this._typingTimer = setTimeout(function () { self._commit(false); }, 800);
  };

  Dock.prototype._labelOf = function (q) {
    if (!q) return '本题';
    if (q.number !== null && q.number !== undefined) return '第' + q.number + '题';
    const t = String(q.title || '').replace(/^[\s*＊]+/, '').trim();
    return t ? '「' + t.slice(0, 8) + '」' : '本题';
  };

  Dock.prototype._scheduleTextCommit = function () {
    const self = this;
    clearTimeout(this._textTimer);
    if (this.settings.autoAdvanceText === false) return;
    const delay = Math.max(800, Number(this.settings.textDelay) || 3000);
    this._textTimer = setTimeout(function () {
      const q = self.filler.current();
      if (!q || !q.input) return;
      const val = String(q.input.value || '').trim();
      if (!val) return;
      if (Date.now() < self._lockUntil) return;
      const label = self._labelOf(q);
      Promise.resolve(self.filler.advance()).then(function (r) {
        self._showResult({ ok: true, message: '✓ ' + label + ' 写上：' + val.slice(0, 24) + (r && r.ok ? ' → 下一题' : '') });
        self.el.cmd.value = '';
        self.sync(true);
      });
    }, delay);
  };

  Dock.prototype._commit = function (force) {
    const self = this;
    clearTimeout(this._typingTimer);
    const v = this.el.cmd.value.trim();

    // 输入框是空的：按 Enter 就当“下一题”
    if (!v) {
      if (force) this._do('next');
      return;
    }
    if (Date.now() < this._lockUntil) return;

    const q = this.filler.current();
    if (!q) return;

    if (q.type === 'text' || q.type === 'textarea') {
      if (force && q.input) {
        this._mirroring = true;
        WJX.fillerHelpers.setValue(q.input, v, 'replace');
        this._mirroring = false;
      }
      const label = this._labelOf(q);
      this._lockUntil = Date.now() + 500;
      Promise.resolve(this.filler.advance()).then(function (r) {
        self._showResult({ ok: true, message: '✓ ' + label + ' 写上：' + v.slice(0, 24) + (r && r.ok ? ' → 下一题' : '') });
        self.el.cmd.value = '';
        self.sync(true);
      });
      return;
    }

    this.el.cmd.value = '';
    const p = this.handleUtterance(v, { autoAdvance: false, source: 'key' });
    if (force && p) {
      p.then(function (res) {
        // 批量填题、撤销这类操作已经自己挪好位置了，不要再跳
        if (res && res.ok && !res.moved) self._do('next');
      });
    }
  };

  Dock.prototype.handleUtterance = function (text, opts) {
    const q = this.filler.current();
    const ctx = {
      type: q ? q.type : 'text',
      options: q ? q.options.map(function (o) { return { text: o.text }; }) : [],
      punctCommands: this.settings.punctCommands
    };
    const intent = WJX.commands.parse(text, ctx);
    this._log('听到「' + text + '」｜题型=' + (q ? q.type : '-') + '｜选项=' + (q ? q.options.length : 0) +
      '｜解析=' + intent.kind + (intent.indexes ? ' ' + JSON.stringify(intent.indexes) : '') +
      (intent.name ? ' ' + intent.name : ''));
    this._lockUntil = Date.now() + 600;
    const self = this;
    return Promise.resolve(this.filler.apply(intent, opts)).then(function (res) {
      // 只有“键盘敲单个答案”才用音阶提示；语音、批量、跳题都用普通提示音
      const useNote = !!(opts && opts.source === 'key' && self.settings.noteScale !== false && res && res.ok &&
        res.optionIndex !== undefined && res.optionIndex !== null && !res.batchCount);
      try {
        self._showResult(res, useNote);
        self.sync(true);
        if (useNote) {
          self._log('声音：音阶第 ' + (res.optionIndex + 1) + ' 个音');
          WJX.asr.note(res.optionIndex);
        }
      } catch (e) {
        // 界面出问题也绝不能把“跳题”这一步带崩
        try { console.warn('[问卷星语音助手] 界面更新出错', e); } catch (e2) {}
      }
      return res;
    }).catch(function (e) {
      // 任何异常都要让用户看见，而不是“没反应”
      try {
        self._showResult({ ok: false, message: '出错：' + (e && e.message ? e.message : e) });
      } catch (e2) {}
      return { ok: false, message: '出错' };
    });
  };

  // 把面板输入框里还没提交的字，先落到“当前这道题”上，再去做别的操作
  Dock.prototype._flushInput = function () {
    const v = this.el.cmd.value.trim();
    if (!v) return null;
    const q = this.filler.current();
    if (!q) return null;
    this.el.cmd.value = '';
    if (q.type === 'text' || q.type === 'textarea') {
      if (q.input) {
        this._mirroring = true;
        WJX.fillerHelpers.setValue(q.input, v, 'replace');
        this._mirroring = false;
      }
      return null;
    }
    return this.handleUtterance(v, { autoAdvance: false, source: 'key' });
  };

  Dock.prototype._do = function (name) {
    const self = this;
    return Promise.resolve(this._flushInput()).then(function () {
      // 跳之前确认这题到底有没有答案：没答案 = 空题跳过，要响旧提示音
      const cur = self.filler.current();
      const skipped = name === 'next' && !(cur && WJX.fillerHelpers.answerOf(cur).length);
      self._lockUntil = Date.now() + 300;
      return Promise.resolve(self.filler.apply({ kind: 'command', name: name })).then(function (res) {
        return { res: res, skipped: skipped };
      });
    }).then(function (out) {
      // quiet = 不响“普通成功音”。空题跳过时 quiet=false → 响旧提示音（780Hz）
      self._showResult(out.res, !out.skipped);
      if (out.res && out.res.ok) {
        self._log(out.skipped ? '声音：空题跳过 → 旧提示音' : '声音：正常前进（静音，音阶已在落答案时响过）');
      }
      self.sync(true);
    });
  };

  Dock.prototype.toggleMic = function () {
    const self = this;
    if (!WJX.asr.supported) {
      this._showResult({ ok: false, message: '此浏览器没有内置语音识别，请用 Win+H 说话（面板会接住）' });
      return;
    }
    if (!this.rec) {
      this.rec = new WJX.asr.Recognizer({
        lang: this.settings.lang || 'zh-CN',
        onFinal: function (t) {
          self.el.interim.textContent = '';
          self.handleUtterance(t, { autoAdvance: true, source: 'voice' });
        },
        onInterim: function (t) {
          self.el.interim.textContent = t ? t.slice(-24) : '';
        },
        onState: function (s) {
          const on = s === 'listening';
          self.el.mic.classList.toggle('on', on);
          self._setEngine(on ? '内置识别：听着' : '内置识别：关', on ? 'on' : '');
        },
        onError: function (err) {
          self.el.mic.classList.remove('on');
          self._setEngine('内置识别失败', 'err');
          self._showResult({ ok: false, message: err.message });
        }
      });
    }
    if (this.rec.listening()) {
      this.rec.stop();
      this._setEngine('内置识别：关', '');
    } else {
      this._setEngine('内置识别：启动中…', '');
      this.rec.start();
    }
  };

  Dock.prototype.sync = function (focus) {
    if (!this.host) return;
    const st = this.filler.state();
    this.el.pos.textContent = !st.count
      ? '未识别到题目'
      : (st.number !== null && st.number !== undefined ? '第 ' + st.number + ' 题' : '第 ' + (st.cursor + 1) + ' 项');
    this.el.progress.textContent = st.count ? '已填 ' + st.answered + '/' + st.count : '';
    this.el.qtype.textContent = TYPE_NAMES[st.type] || (st.type || '—');
    this.el.title.textContent = st.title || (st.count ? '（无题目标题）' : '没找到题目：请确认这是问卷星的答题页');
    const ans = st.answer && st.answer.length ? st.answer.join('、') : '';
    this.el.answer.textContent = ans ? '已填：' + ans.slice(0, 60) : '尚未录入';
    this.el.answer.className = 'answer' + (ans ? '' : ' empty');

    this._highlight();

    const changed = st.cursor !== this._lastCursor;
    this._lastCursor = st.cursor;
    if (changed) {
      this.el.cmd.value = '';
      clearTimeout(this._textTimer);
      this._lockUntil = Date.now() + 400;
    }
    if (focus !== false && changed) this._focusTarget();
  };

  Dock.prototype._focusTarget = function () {
    if (!this.visible) return;
    const q = this.filler.current();
    if (!q) return;
    this.filler.focusCurrent();
    try {
      this.el.cmd.focus({ preventScroll: true });
    } catch (e) {
      try { this.el.cmd.focus(); } catch (e2) {}
    }
  };

  Dock.prototype._highlight = function () {
    const q = this.filler.current();
    const prev = document.querySelectorAll('.wjx-voice-current');
    for (let i = 0; i < prev.length; i++) {
      if (!q || prev[i] !== q.el) prev[i].classList.remove('wjx-voice-current');
    }
    if (q && q.el && !q.el.classList.contains('wjx-voice-current')) {
      q.el.classList.add('wjx-voice-current');
    }
  };

  Dock.prototype._showResult = function (res, quiet) {
    if (!res) return;
    if (res.closeDock) {
      this.hide();
      return;
    }
    if (res.showHelp) {
      this.el.help.hidden = false;
      this.el.settings.hidden = true;
    }
    if (res.message) {
      this.el.toast.textContent = res.message;
      this.el.toast.className = 'toast' + (res.ok ? '' : ' err');
      this._log((res.ok ? '✓ ' : '✗ ') + res.message);
    }
    try {
      if (!res.ok) WJX.asr.beep('error');
      else if (!quiet) WJX.asr.beep('ok');
      if (this.settings.tts && res.message) WJX.asr.speak(res.message);
    } catch (e) {}
  };

  Dock.prototype._setEngine = function (text, cls) {
    this.el.engine.textContent = text || '';
    this.el.engine.className = 'engine' + (cls ? ' ' + cls : '');
  };

  Dock.prototype._log = function (msg) {
    const t = new Date();
    const stamp = String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0') + ':' + String(t.getSeconds()).padStart(2, '0');
    const line = stamp + '  ' + msg;
    console.log('[问卷星语音助手] ' + line);
    if (!this._logBuf) this._logBuf = [];
    this._logBuf.push(line);
    if (this._logBuf.length > 12) this._logBuf.shift();
    if (this.el && this.el.dbg && !this.el.dbg.hidden) {
      this.el.dbg.textContent = this._logBuf.join('\n');
      this.el.dbg.scrollTop = this.el.dbg.scrollHeight;
    }
  };

  Dock.prototype._renderHelp = function () {
    const lines = WJX.commands.helpLines();
    this.el.help.innerHTML = '<b>能说什么</b><ul>' + lines.map(function (l) { return '<li>' + l + '</li>'; }).join('') + '</ul>';
  };

  Dock.prototype._renderSettings = function () {
    const s = this.settings;
    this.el.settings.innerHTML = [
      '<label><input type="checkbox" id="s-choice" ' + (s.autoAdvanceChoice !== false ? 'checked' : '') + '> 麦克风语音答完后自动跳下一题（键盘输入始终不自动跳）</label>',
      '<label><input type="checkbox" id="s-text" ' + (s.autoAdvanceText !== false ? 'checked' : '') + '> 填空题停顿后自动跳下一题</label>',
      '<div class="row2"><span>停顿</span><input type="number" id="s-delay" min="1" max="10" step="0.5" value="' + (Number(s.textDelay) || 3000) / 1000 + '"><span>秒后跳题</span></div>',
      '<div class="sep"></div>',
      '<label><input type="checkbox" id="s-punct" ' + (s.punctCommands !== false ? 'checked' : '') + '> 口述标点（说“逗号”出，）</label>',
      '<label><input type="checkbox" id="s-note" ' + (s.noteScale !== false ? 'checked' : '') + '> 键盘敲选项时播放 哆来咪 音阶（第几项响第几个音）</label>',
      '<label><input type="checkbox" id="s-tts" ' + (s.tts ? 'checked' : '') + '> 语音播报结果（会念出来）</label>',
      '<label><input type="checkbox" id="s-submit" ' + (s.allowSubmit ? 'checked' : '') + '> 允许说“提交”直接交卷</label>',
      '<div class="sep"></div>',
      '<div class="row2"><button class="btn" id="s-reset">恢复默认</button><button class="btn" id="s-rescan">重新扫描题目</button></div>',
      '<div class="row2"><button class="btn" id="s-diag">复制页面结构（排查用）</button><button class="btn" id="s-debug">显示调试日志</button></div>'
    ].join('');

    const self = this;
    function bind(id, key, isNum) {
      const el = self.el.settings.querySelector(id);
      if (!el) return;
      el.addEventListener('change', function () {
        if (isNum) self.app.settings[key] = Math.round(parseFloat(el.value || '3') * 1000);
        else self.app.settings[key] = el.checked;
        self.app.saveSettings();
      });
    }
    bind('#s-choice', 'autoAdvanceChoice');
    bind('#s-text', 'autoAdvanceText');
    bind('#s-punct', 'punctCommands');
    bind('#s-note', 'noteScale');
    bind('#s-tts', 'tts');
    bind('#s-submit', 'allowSubmit');
    bind('#s-delay', 'textDelay', true);

    self.el.settings.querySelector('#s-reset').addEventListener('click', function () {
      self.app.settings = self.app.defaultSettings();
      self.app.saveSettings();
      self._renderSettings();
    });
    self.el.settings.querySelector('#s-rescan').addEventListener('click', function () {
      self.filler.scan();
      self._lastCursor = -1;
      self.sync(true);
      self._showResult({ ok: true, message: '扫描到 ' + self.filler.questions.length + ' 道题' });
    });
    self.el.settings.querySelector('#s-diag').addEventListener('click', function () {
      self._copyDiag();
    });
    self.el.settings.querySelector('#s-debug').addEventListener('click', function () {
      const d = self.el.dbg;
      d.hidden = !d.hidden;
      d.textContent = (self._logBuf || []).join('\n');
    });
  };

  Dock.prototype._copyDiag = function () {
    const self = this;
    const root = document.querySelector('#divQuestion') || document.querySelector('form') || document.body;
    const info = {
      url: location.href,
      found: this.filler.questions.length,
      sampleIds: this.filler.questions.slice(0, 5).map(function (q) { return q.el.id || q.el.className; }),
      html: (root ? root.outerHTML : '').slice(0, 40000)
    };
    const text = JSON.stringify(info, null, 2);
    const done = function () {
      self._showResult({ ok: true, message: '已复制到剪贴板，发给我就能定位问题' });
    };
    function fallback() {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        done();
      } catch (e) {
        self._showResult({ ok: false, message: '复制失败，请按 F12 手动复制 #divQuestion 的内容' });
      }
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(fallback);
      } else {
        fallback();
      }
    } catch (e) {
      fallback();
    }
  };

  Dock.prototype.show = function () {
    if (!this.host) this.mount();
    this.host.style.display = '';
    this.visible = true;
    this.sync(true);
  };

  Dock.prototype.hide = function () {
    if (!this.host) return;
    this.host.style.display = 'none';
    this.visible = false;
    if (this.rec) this.rec.stop();
    try { sessionStorage.setItem('wjx_dock_hidden', '1'); } catch (e) {}
  };

  Dock.prototype.toggle = function () {
    if (this.visible) this.hide();
    else {
      try { sessionStorage.removeItem('wjx_dock_hidden'); } catch (e) {}
      this.show();
    }
  };

  WJX.Dock = Dock;
})(typeof globalThis !== 'undefined' ? globalThis : this);

/* 问卷星语音录入助手 · 语音识别封装
 * 通道 A：浏览器内置识别（Edge 在国内一般可用；Chrome 需要能连上谷歌语音服务）
 * 通道 B 不在这里——那是系统听写（Win+H）把字打进输入框，由 dock.js 监听输入框实现。
 */
(function (root) {
  'use strict';
  const WJX = (root.WJX = root.WJX || {});
  if (WJX.asr) return;

  const SR = root.SpeechRecognition || root.webkitSpeechRecognition || null;

  function Recognizer(opts) {
    opts = opts || {};
    this.opts = {
      lang: opts.lang || 'zh-CN',
      onFinal: opts.onFinal || function () {},
      onInterim: opts.onInterim || function () {},
      onState: opts.onState || function () {},
      onError: opts.onError || function () {}
    };
    this.rec = null;
    this.want = false;
    this.fatal = false;
    this.restarts = 0;
  }

  Recognizer.supported = !!SR;

  Recognizer.prototype._create = function () {
    const self = this;
    const rec = new SR();
    rec.lang = this.opts.lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onstart = function () {
      self.restarts = 0;
      self.opts.onState('listening');
    };

    rec.onresult = function (ev) {
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const r = ev.results[i];
        const txt = (r[0] && r[0].transcript) || '';
        if (r.isFinal) {
          const clean = txt.trim();
          if (clean) self.opts.onFinal(clean);
          else self.opts.onInterim('');
        } else {
          interim += txt;
        }
      }
      if (interim) self.opts.onInterim(interim.trim());
    };

    rec.onerror = function (ev) {
      const code = (ev && ev.error) || 'unknown';
      if (code === 'no-speech' || code === 'aborted') return;
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        self.fatal = true;
        self.want = false;
        self.opts.onError({ code: code, message: '浏览器没给麦克风权限，点地址栏左边的图标允许麦克风后重试。' });
        return;
      }
      if (code === 'network') {
        self.fatal = true;
        self.want = false;
        self.opts.onError({ code: code, message: '连不上浏览器的语音识别服务（Chrome 在国内常见）。请改用 Edge，或直接用面板 + Win+H。' });
        return;
      }
      if (code === 'audio-capture') {
        self.fatal = true;
        self.want = false;
        self.opts.onError({ code: code, message: '没有找到麦克风设备。' });
        return;
      }
      self.opts.onError({ code: code, message: '识别出错：' + code });
    };

    rec.onend = function () {
      self.opts.onState('idle');
      if (!self.want || self.fatal) return;
      self.restarts += 1;
      const delay = Math.min(1200, 180 * self.restarts);
      setTimeout(function () {
        if (self.want) self._safeStart();
      }, delay);
    };

    return rec;
  };

  Recognizer.prototype._safeStart = function () {
    try {
      this.rec.start();
    } catch (e) {
      /* 已经在跑了 */
    }
  };

  Recognizer.prototype.start = function () {
    if (!SR) {
      this.opts.onError({ code: 'unsupported', message: '这个浏览器不支持内置语音识别，请用面板 + Win+H。' });
      return false;
    }
    if (this.want) return true;
    this.want = true;
    this.fatal = false;
    this.restarts = 0;
    this.rec = this._create();
    this.opts.onState('starting');
    this._safeStart();
    return true;
  };

  Recognizer.prototype.stop = function () {
    this.want = false;
    this.opts.onState('idle');
    if (this.rec) {
      try { this.rec.abort(); } catch (e) {}
      this.rec = null;
    }
  };

  Recognizer.prototype.listening = function () {
    return this.want;
  };

  // ---- 提示音：不念文字，避免被麦克风再听回去 ----
  let actx = null;
  function audioCtx() {
    const Ctx = root.AudioContext || root.webkitAudioContext;
    if (!Ctx) return null;
    actx = actx || new Ctx();
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }

  // 哆 来 咪 发 嗦 啦 西（C 大调，往上一个八度继续）
  const SCALE = [523.25, 587.33, 659.25, 698.46, 783.99, 880.0, 987.77];

  function note(index) {
    try {
      const ctx = audioCtx();
      if (!ctx) return;
      const i = Math.max(0, Math.min(20, parseInt(index, 10) || 0));
      const freq = SCALE[i % 7] * Math.pow(2, Math.floor(i / 7));
      const t0 = ctx.currentTime;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.16, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.26);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.28);

      // 加一点泛音，听起来不那么“电子”
      const osc2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2, t0);
      g2.gain.setValueAtTime(0.0001, t0);
      g2.gain.exponentialRampToValueAtTime(0.03, t0 + 0.012);
      g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);
      osc2.connect(g2);
      g2.connect(ctx.destination);
      osc2.start(t0);
      osc2.stop(t0 + 0.18);
    } catch (e) {}
  }

  function unlock() {
    try {
      const ctx = audioCtx();
      if (ctx && ctx.state === 'suspended') ctx.resume();
    } catch (e) {}
  }

  function beep(kind) {
    try {
      const ctx = audioCtx();
      if (!ctx) return;
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(kind === 'error' ? 220 : kind === 'advance' ? 1040 : 780, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.09, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.13);
      osc.start(t0);
      osc.stop(t0 + 0.15);
    } catch (e) {}
  }

  function speak(text) {
    try {
      if (!root.speechSynthesis) return;
      const u = new (root.SpeechSynthesisUtterance || function () {})(String(text));
      u.lang = 'zh-CN';
      u.rate = 1.15;
      root.speechSynthesis.cancel();
      root.speechSynthesis.speak(u);
    } catch (e) {}
  }

  WJX.asr = {
    supported: Recognizer.supported,
    Recognizer: Recognizer,
    beep: beep,
    note: note,
    unlock: unlock,
    speak: speak
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

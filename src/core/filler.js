/* 问卷星语音录入助手 · 页面操作层
 * 负责：找到题目、读题、点选项、填文字、上下题、翻页、撤销。
 * 不依赖 chrome.* API，所以仿真页/测试页里也能直接跑。
 */
(function (root) {
  'use strict';
  const WJX = (root.WJX = root.WJX || {});
  if (WJX.Filler) return;

  const TEXT_TYPES = /^(text|tel|number|email|url|search|date|time|month|week|datetime-local|password)$/;

  function txt(el) {
    if (!el) return '';
    return String(el.innerText || el.textContent || '').replace(/[\s\u3000]+/g, ' ').trim();
  }

  function isUsable(el) {
    if (!el || el.nodeType !== 1) return false;
    const r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2;
  }

  function controls(el) {
    return Array.prototype.slice.call(el.querySelectorAll('input,textarea,select')).filter(function (x) {
      return x.type !== 'hidden' && x.type !== 'button' && x.type !== 'submit' && x.type !== 'reset';
    });
  }

  function titleOf(el) {
    const sels = ['.field-label', '.q-title', '.question-title', '.topic', 'dt', 'legend', 'h3', 'h4', '.title'];
    for (let i = 0; i < sels.length; i++) {
      const node = el.querySelector(sels[i]);
      if (node) {
        const t = txt(node);
        if (t.length > 1) return t;
      }
    }
    const clone = el.cloneNode(true);
    Array.prototype.forEach.call(
      clone.querySelectorAll('input,textarea,select,button,table,[class*="option"],[class*="radio"],[class*="checkbox"],[class*="controlgroup"]'),
      function (n) { if (n.parentNode) n.parentNode.removeChild(n); }
    );
    return txt(clone).slice(0, 160);
  }

  function optionsOf(el, type) {
    const list = Array.prototype.slice.call(el.querySelectorAll('input[type="' + type + '"]'));
    return list.map(function (inp, i) {
      let labelEl = null;
      if (inp.closest) labelEl = inp.closest('label');
      if (!labelEl && inp.id) {
        try {
          labelEl = el.querySelector('label[for="' + CSS.escape(inp.id) + '"]');
        } catch (e) {
          labelEl = null;
        }
      }
      const holder = labelEl || inp.parentElement || inp;
      let text = txt(holder);
      if (WJX.text && WJX.text.stripOptionPrefix) text = WJX.text.stripOptionPrefix(text);
      return { index: i, input: inp, labelEl: labelEl, clickEl: labelEl || inp, holder: holder, text: text };
    });
  }

  function numberOf(el, title) {
    const t = String(title || '').replace(/^[\s*＊·]+/, '');
    const m = /^(\d{1,3})\s*[.．、)）]/.exec(t);
    if (m) return parseInt(m[1], 10);
    const attr = el.getAttribute && el.getAttribute('topic');
    if (attr && /^\d+$/.test(attr)) return parseInt(attr, 10);
    return null;
  }

  function describe(el) {
    const all = controls(el);
    if (!all.length) return null;

    const radios = all.filter(function (x) { return x.type === 'radio'; });
    const checks = all.filter(function (x) { return x.type === 'checkbox'; });
    const selects = all.filter(function (x) { return x.tagName === 'SELECT'; });
    const texts = all.filter(function (x) {
      return x.tagName === 'TEXTAREA' || (x.tagName === 'INPUT' && TEXT_TYPES.test(x.type));
    });

    let type = 'unknown';
    if (radios.length) type = 'radio';
    else if (checks.length) type = 'checkbox';
    else if (selects.length) type = 'select';
    else if (texts.length) type = texts[0].tagName === 'TEXTAREA' ? 'textarea' : 'text';
    if (type === 'unknown') return null;

    const q = {
      el: el,
      type: type,
      title: titleOf(el),
      options: [],
      input: texts[0] || null,
      select: selects[0] || null,
      otherInput: null
    };
    q.number = numberOf(el, q.title);

    if (type === 'radio' || type === 'checkbox') {
      q.options = optionsOf(el, type);
      const free = texts.filter(function (t) {
        return !q.options.some(function (o) { return o.holder.contains(t); });
      });
      q.otherInput = free[0] || null;
    } else if (type === 'select') {
      const raw = Array.prototype.map.call(q.select.options, function (op, i) {
        return { rawIndex: i, text: txt(op), value: op.value, disabled: !!op.disabled };
      });
      q.options = raw.filter(function (o) {
        return o.text && !o.disabled && !/^请选择$/.test(o.text) && o.value !== '';
      });
    }
    return q;
  }

  function discover(doc) {
    const strategies = [legacyBlocks, topicBlocks, fieldBlocks, genericBlocks];
    for (let i = 0; i < strategies.length; i++) {
      const list = strategies[i](doc).filter(function (el) {
        return el && controls(el).length && isUsable(el);
      });
      if (list.length) return finish(list);
    }
    return [];
  }

  function finish(blocks) {
    const out = [];
    blocks.forEach(function (bl) {
      if (out.some(function (x) { return x.el === bl; })) return;
      const q = describe(bl);
      if (q) out.push(q);
    });
    out.sort(function (a, b) {
      const p = a.el.compareDocumentPosition(b.el);
      return p & 4 ? -1 : 1;
    });
    out.forEach(function (q, i) { q.index = i; });
    return out;
  }

  function innermost(list) {
    return list.filter(function (el) {
      return !list.some(function (other) { return other !== el && el.contains(other); });
    });
  }

  function legacyBlocks(doc) {
    const qc = doc.querySelector('#divQuestion') || doc.querySelector('.questionnaire') || doc.querySelector('#questionnaire');
    if (!qc) return [];
    let list = Array.prototype.slice.call(qc.children);
    // 万一题目被包了一层（整个问卷只有一个直接子节点），往下一层找题块
    if (list.length === 1 && controls(list[0]).length > 60) {
      list = Array.prototype.slice.call(qc.querySelectorAll('[topic], .field, div[id^="div"]'));
    }
    return innermost(list);
  }

  function topicBlocks(doc) {
    return innermost(Array.prototype.slice.call(doc.querySelectorAll('[topic]')));
  }

  function fieldBlocks(doc) {
    return Array.prototype.slice.call(doc.querySelectorAll('div.field, .question-item, li.question, .fieldset .field'));
  }

  // 兜底：按单选/多选的 name 分组，再补上文本题
  function genericBlocks(doc) {
    const out = [];
    const groups = {};
    Array.prototype.forEach.call(doc.querySelectorAll('input[type=radio],input[type=checkbox]'), function (inp, i) {
      const key = inp.name || '__anon' + i;
      (groups[key] = groups[key] || []).push(inp);
    });
    Object.keys(groups).forEach(function (k) {
      const list = groups[k];
      if (list.length < 2) return;
      let anc = list[0].parentElement;
      while (anc && !list.every(function (x) { return anc.contains(x); })) anc = anc.parentElement;
      if (anc) out.push(anc);
    });
    Array.prototype.forEach.call(doc.querySelectorAll('input[type=text],textarea,select'), function (inp) {
      if (out.some(function (b) { return b.contains(inp); })) return;
      let anc = inp.parentElement;
      for (let i = 0; i < 5 && anc && anc.parentElement; i++) {
        if (txt(anc).length > 2) break;
        anc = anc.parentElement;
      }
      if (anc) out.push(anc);
    });
    return out;
  }

  function labelOf(q) {
    if (!q) return '本题';
    if (q.number !== null && q.number !== undefined) return '第' + q.number + '题';
    const t = String(q.title || '').replace(/^[\s*＊]+/, '').trim();
    return t ? '「' + t.slice(0, 8) + '」' : '本题';
  }

  function answerOf(q) {
    if (!q) return [];
    if (q.type === 'radio' || q.type === 'checkbox') {
      return q.options.filter(function (o) { return o.input.checked; }).map(function (o) { return o.text; });
    }
    if (q.type === 'select') {
      const op = q.select.options[q.select.selectedIndex];
      if (!op || op.value === '') return [];
      const t = txt(op);
      return t ? [t] : [];
    }
    if (q.input) {
      const v = String(q.input.value || '').trim();
      return v ? [v] : [];
    }
    return [];
  }

  function setValue(el, value, mode) {
    if (!el) return '';
    const doc = el.ownerDocument;
    const win = doc.defaultView;
    const next = mode === 'append' ? String(el.value || '') + String(value == null ? '' : value) : String(value == null ? '' : value);
    try {
      const proto = el.tagName === 'TEXTAREA' ? win.HTMLTextAreaElement.prototype : win.HTMLInputElement.prototype;
      const desc = Object.getOwnPropertyDescriptor(proto, 'value');
      if (desc && desc.set) desc.set.call(el, next);
      else el.value = next;
    } catch (e) {
      el.value = next;
    }
    try {
      el.dispatchEvent(new win.Event('input', { bubbles: true }));
      el.dispatchEvent(new win.Event('change', { bubbles: true }));
    } catch (e) {}
    return el.value;
  }

  function setChecked(inp, on) {
    const doc = inp.ownerDocument;
    const win = doc.defaultView;
    try {
      const desc = Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype, 'checked');
      if (desc && desc.set) desc.set.call(inp, on);
      else inp.checked = on;
    } catch (e) {
      inp.checked = on;
    }
    try {
      inp.dispatchEvent(new win.Event('input', { bubbles: true }));
      inp.dispatchEvent(new win.Event('change', { bubbles: true }));
    } catch (e) {}
  }

  function buttonText(el) {
    if (!el) return '';
    if (el.tagName === 'INPUT') return String(el.value || '');
    return txt(el);
  }

  function findButtonByText(doc, words) {
    const list = doc.querySelectorAll('a,button,input[type=button],input[type=submit],[role="button"]');
    for (let i = 0; i < list.length; i++) {
      const el = list[i];
      const t = buttonText(el).replace(/\s/g, '');
      if (!t || t.length > 14) continue;
      for (let j = 0; j < words.length; j++) {
        if (t === words[j] || t.indexOf(words[j]) === 0) return el;
      }
    }
    return null;
  }

  function clickable(el) {
    if (!el || el.disabled) return false;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1;
  }

  function findNextButton(doc) {
    const ids = ['#btnNext', '#divNext', '.nextbutton', '#ctlNext'];
    for (let i = 0; i < ids.length; i++) {
      const el = doc.querySelector(ids[i]);
      if (el && clickable(el) && !/提交|交卷/.test(buttonText(el))) return el;
    }
    const byText = findButtonByText(doc, ['下一页', '下一步', '下一题', '继续答题']);
    return clickable(byText) ? byText : null;
  }

  function findSubmitButton(doc) {
    const ids = ['#ctlNext', '#submit_button', '#submitbutton', '.submitbutton'];
    for (let i = 0; i < ids.length; i++) {
      const el = doc.querySelector(ids[i]);
      if (el && clickable(el) && /提交|交卷/.test(buttonText(el))) return el;
    }
    const byText = findButtonByText(doc, ['提交答卷', '提交', '交卷']);
    return clickable(byText) ? byText : null;
  }

  function waitFor(fn, timeout) {
    return new Promise(function (resolve) {
      const t0 = Date.now();
      (function tick() {
        let ok = false;
        try { ok = !!fn(); } catch (e) { ok = false; }
        if (ok) return resolve(true);
        if (Date.now() - t0 >= timeout) return resolve(false);
        setTimeout(tick, 200);
      })();
    });
  }

  function Filler(win, getSettings, onChange) {
    this.win = win;
    this.doc = win.document;
    this.getSettings = getSettings || function () { return {}; };
    this.onChange = onChange || function () {};
    this.questions = [];
    this.cursor = 0;
    this.history = [];
    this._timer = null;
    this._lastAutoAt = 0;
  }

  Object.defineProperty(Filler.prototype, 'settings', {
    get: function () { return this.getSettings() || {}; }
  });

  Filler.prototype.scan = function () {
    this.questions = discover(this.doc);
    if (this.cursor >= this.questions.length) this.cursor = Math.max(0, this.questions.length - 1);
    if (this.cursor < 0) this.cursor = 0;
    return this.questions;
  };

  Filler.prototype.current = function () {
    return this.questions[this.cursor] || null;
  };

  Filler.prototype.state = function () {
    const q = this.current();
    let answered = 0;
    for (let i = 0; i < this.questions.length; i++) {
      if (answerOf(this.questions[i]).length) answered += 1;
    }
    return {
      count: this.questions.length,
      cursor: this.cursor,
      index: q ? q.index : -1,
      number: q ? q.number : null,
      title: q ? q.title : '',
      type: q ? q.type : '',
      answer: q ? answerOf(q) : [],
      options: q ? q.options.map(function (o) { return o.text; }) : [],
      answered: answered,
      hasNextPage: !!findNextButton(this.doc),
      hasSubmit: !!findSubmitButton(this.doc),
      url: this.win.location.href
    };
  };

  Filler.prototype.gotoNumber = function (n) {
    const num = parseInt(n, 10);
    if (isNaN(num)) return { ok: false, message: '没听清题号' };
    for (let i = 0; i < this.questions.length; i++) {
      if (this.questions[i].number === num) {
        this.cursor = i;
        this._notify();
        return { ok: true, message: '第 ' + num + ' 题', moved: true };
      }
    }
    if (num >= 1 && num <= this.questions.length) {
      this.cursor = num - 1;
      this._notify();
      return { ok: true, message: '第 ' + num + ' 项', moved: true };
    }
    return { ok: false, message: '没有第 ' + num + ' 题' };
  };

  Filler.prototype.goto = function (index) {
    if (!this.questions.length) return { ok: false, message: '没找到题目' };
    const i = Math.max(0, Math.min(this.questions.length - 1, Number(index) || 0));
    this.cursor = i;
    this._notify();
    return { ok: true, message: '第 ' + (i + 1) + ' 题', moved: true };
  };

  Filler.prototype.focusCurrent = function () {
    const q = this.current();
    if (!q) return null;
    try {
      const r = q.el.getBoundingClientRect();
      if (r.top < 0 || r.bottom > this.win.innerHeight) {
        q.el.scrollIntoView({ block: 'center', behavior: 'auto' });
      }
    } catch (e) {}
    return q;
  };

  Filler.prototype._notify = function () {
    this._lastAutoAt = Date.now();
    try { this.onChange(this); } catch (e) {}
  };

  Filler.prototype._signature = function () {
    return this.questions.map(function (q) { return q.title; }).join('|');
  };

  Filler.prototype._snapshot = function (q, batch) {
    const snap = {
      cursor: q.index !== undefined ? q.index : this.cursor,
      type: q.type,
      checks: q.options.map(function (o) { return !!o.input.checked; }),
      value: q.type === 'select' ? q.select.selectedIndex : (q.input ? q.input.value : ''),
      batch: batch || null
    };
    this.history.push(snap);
    if (this.history.length > 200) this.history.shift();
  };

  Filler.prototype._restore = function (q, snap) {
    if (!q) return;
    if (q.type === 'radio' || q.type === 'checkbox') {
      q.options.forEach(function (o, i) {
        const want = !!snap.checks[i];
        if (o.input.checked === want) return;
        if (want) {
          try { (o.clickEl || o.input).click(); } catch (e) {}
        }
        if (o.input.checked !== want) setChecked(o.input, want);
      });
    } else if (q.type === 'select') {
      q.select.selectedIndex = snap.value;
      try { q.select.dispatchEvent(new q.select.ownerDocument.defaultView.Event('change', { bubbles: true })); } catch (e) {}
    } else if (q.input) {
      setValue(q.input, snap.value || '', 'replace');
    }
  };

  Filler.prototype._indexOfNumber = function (n) {
    const num = parseInt(n, 10);
    if (isNaN(num)) return -1;
    for (let i = 0; i < this.questions.length; i++) {
      if (this.questions[i].number === num) return i;
    }
    return -1;
  };

  // 批量：把一段题号（或从当前题起的 N 题）都选成同一个选项
  Filler.prototype._batch = function (intent) {
    if (!this.questions.length) this.scan();
    if (!intent || !intent.value) return { ok: false, message: '没听懂批量指令' };

    let start;
    let end;
    if (intent.count) {
      start = this.cursor;
      end = Math.min(this.questions.length - 1, start + intent.count - 1);
    } else {
      start = this._indexOfNumber(intent.from);
      end = this._indexOfNumber(intent.to);
      if (start < 0 || end < 0) {
        const miss = start < 0 ? intent.from : intent.to;
        return { ok: false, message: '没找到第 ' + miss + ' 题（看看面板上显示的题号）' };
      }
      if (start > end) {
        const tmp = start;
        start = end;
        end = tmp;
      }
    }
    if (end < start) return { ok: false, message: '题号范围不对' };
    if (end - start + 1 > 200) return { ok: false, message: '一次最多 200 题' };

    const batchId = 'b' + Date.now();
    const done = [];
    const skipped = [];
    let optionLabel = '';
    let mixed = false;

    for (let i = start; i <= end; i++) {
      const q = this.questions[i];
      if (!q) continue;
      const no = q.number !== null && q.number !== undefined ? q.number : i + 1;
      if (q.type !== 'radio' && q.type !== 'checkbox' && q.type !== 'select') {
        skipped.push(no);
        continue;
      }
      let idx = -1;
      if (intent.value.index !== undefined) {
        idx = intent.value.index;
      } else if (WJX.commands && WJX.commands.matchOption) {
        idx = WJX.commands.matchOption(intent.value.text, q.options);
      }
      if (idx < 0 || idx >= q.options.length) {
        skipped.push(no);
        continue;
      }
      if (!optionLabel) optionLabel = q.options[idx].text;
      else if (q.options[idx].text !== optionLabel && intent.value.index !== undefined) mixed = true;
      this._snapshot(q, batchId);
      if (q.type === 'select') this._pickSelect(q, idx);
      else this._clickOption(q.options[idx]);
      if (answerOf(q).length) done.push(no);
      else skipped.push(no);
    }

    if (!done.length) {
      return { ok: false, message: '这一段没有可批量填的选项题' + (skipped.length ? '（跳过 ' + skipped.length + ' 题）' : '') };
    }

    const nextIdx = Math.min(this.questions.length - 1, end + 1);
    this.cursor = nextIdx;
    this._notify();

    const rangeText = intent.count
      ? '从第 ' + done[0] + ' 题起 ' + done.length + ' 题'
      : '第 ' + done[0] + (done.length > 1 ? '–' + done[done.length - 1] : '') + ' 题';

    return {
      ok: true,
      moved: true,
      message: '✓ ' + rangeText + ' 都选「' + optionLabel + '」 · 共 ' + done.length + ' 题' +
        (skipped.length ? ' · 跳过 ' + skipped.length + ' 题' : '') +
        (mixed ? '（各题选项文字不同，按第 ' + (intent.value.index + 1) + ' 项填的）' : ''),
      answer: [optionLabel],
      batchCount: done.length
    };
  };

  Filler.prototype._clickOption = function (o) {
    if (!o || !o.input) return false;
    if (o.input.checked) return true;
    const target = o.clickEl || o.input;
    try { target.click(); } catch (e) {}
    if (!o.input.checked) {
      try { o.input.click(); } catch (e) {}
    }
    if (!o.input.checked) setChecked(o.input, true);
    return !!o.input.checked;
  };

  Filler.prototype._pickSelect = function (q, i) {
    const o = q.options[i];
    if (!o) return false;
    q.select.selectedIndex = o.rawIndex;
    try { q.select.dispatchEvent(new q.select.ownerDocument.defaultView.Event('change', { bubbles: true })); } catch (e) {}
    return true;
  };

  Filler.prototype._select = function (q, intent, opts) {
    if (!q.options.length) return { ok: false, message: '这一题没找到可点的选项' };
    let idxs = intent.indexes.filter(function (i) { return i >= 0 && i < q.options.length; });
    if (!idxs.length) {
      return { ok: false, message: '这题没有第 ' + (intent.indexes[0] + 1) + ' 个选项（一共 ' + q.options.length + ' 个）' };
    }
    if (q.type !== 'checkbox') idxs = [idxs[0]];
    this._snapshot(q);
    const self = this;
    if (q.type === 'select') {
      this._pickSelect(q, idxs[0]);
    } else {
      // 注意：idxs 是数字，必须转成选项对象再点，不能直接 forEach(this._clickOption)
      idxs.forEach(function (i) { self._clickOption(q.options[i]); });
    }

    if (intent.extraText && q.otherInput) setValue(q.otherInput, intent.extraText);

    const picked = answerOf(q);
    if (!picked.length) {
      return { ok: false, message: '没点中（' + q.type + ' · ' + q.options.length + ' 个选项），请手动点一下' };
    }
    // 键盘输入（opts.autoAdvance === false）绝不自动跳题，避免和手动点“下一题”叠加
    const auto = (opts && opts.autoAdvance === false)
      ? false
      : (q.type !== 'checkbox' && this.settings.autoAdvanceChoice !== false);
    if (auto) this._schedule(650);
    return {
      ok: true,
      message: '✓ ' + labelOf(q) + ' ← ' + picked.join('、'),
      answer: picked,
      optionIndex: idxs[0],
      autoAdvance: auto
    };
  };

  Filler.prototype._text = function (q, intent) {
    if (!q.input) return { ok: false, message: '这一题没找到输入框' };
    this._snapshot(q);
    const v = setValue(q.input, intent.content, intent.append ? 'append' : 'replace');
    return { ok: true, message: '✓ ' + labelOf(q) + ' 写上：' + String(v).slice(0, 40), answer: [v] };
  };

  Filler.prototype._schedule = function (ms) {
    const self = this;
    clearTimeout(this._timer);
    this._timer = setTimeout(function () {
      Promise.resolve(self.advance()).then(function () { self._notify(); });
    }, ms);
  };

  Filler.prototype.advance = async function () {
    clearTimeout(this._timer);
    if (!this.questions.length) this.scan();
    if (this.cursor < this.questions.length - 1) {
      this.cursor += 1;
      this._notify();
      return { ok: true, message: '→ ' + labelOf(this.current()), moved: true };
    }
    const btn = findNextButton(this.doc);
    if (btn) {
      const sig = this._signature();
      const doc = this.doc;
      try { btn.click(); } catch (e) {}
      // 注意：必须重新扫描，不能拿旧的 questions 比较，否则永远等不到变化
      const changed = await waitFor(function () {
        return discover(doc).map(function (q) { return q.title; }).join('|') !== sig;
      }, 6000);
      const before = this.questions.length;
      this.scan();
      this.cursor = 0;
      this._notify();
      return {
        ok: true,
        message: changed ? '已翻到下一页（' + before + ' → ' + this.questions.length + ' 题）' : '点了“下一页”，但页面好像没变化',
        moved: true
      };
    }
    if (findSubmitButton(this.doc)) {
      return { ok: false, message: '已经是最后一题，说“提交”交卷（或在设置里允许语音提交）' };
    }
    return { ok: false, message: '已经是最后一题了' };
  };

  Filler.prototype.back = function () {
    if (this.cursor > 0) {
      this.cursor -= 1;
      this._notify();
      return { ok: true, message: '回到第 ' + (this.cursor + 1) + ' 题', moved: true };
    }
    return { ok: false, message: '已经是第一题' };
  };

  Filler.prototype.undo = function () {
    const first = this.history.pop();
    if (!first) return { ok: false, message: '没有可撤销的操作' };

    // 批量操作是一组快照，一次撤销全部
    const items = [first];
    if (first.batch) {
      while (this.history.length && this.history[this.history.length - 1].batch === first.batch) {
        items.push(this.history.pop());
      }
    }

    const self = this;
    const nos = [];
    items.forEach(function (snap) {
      const q = self.questions[snap.cursor];
      self._restore(q, snap);
      if (q) nos.push(q.number !== null && q.number !== undefined ? q.number : snap.cursor + 1);
    });

    const back = items[items.length - 1].cursor;
    this.cursor = Math.max(0, Math.min(this.questions.length - 1, back));
    this._notify();

    if (items.length > 1) {
      const nums = nos.slice().sort(function (a, b) { return a - b; });
      return {
        ok: true,
        moved: true,
        message: '↶ 已撤销 ' + items.length + ' 题（第 ' + nums[0] + '–' + nums[nums.length - 1] + ' 题）'
      };
    }
    const q = this.current();
    return { ok: true, moved: true, message: '↶ 已撤销' + (q ? '「' + labelOf(q) + '」' : '') };
  };

  Filler.prototype.clearCurrent = function () {
    const q = this.current();
    if (!q) return { ok: false, message: '没找到题目' };
    this._snapshot(q);
    if (q.type === 'radio' || q.type === 'checkbox') {
      q.options.forEach(function (o) { if (o.input.checked) setChecked(o.input, false); });
    } else if (q.type === 'select') {
      q.select.selectedIndex = 0;
    } else if (q.input) {
      setValue(q.input, '', 'replace');
    }
    this._notify();
    return { ok: true, message: '已清空第 ' + (q.index + 1) + ' 题' };
  };

  Filler.prototype._command = async function (q, cmd) {
    const self = this;
    switch (cmd.name) {
      case 'next':
        return await this.advance();
      case 'prev':
        return this.back();
      case 'confirm': {
        if (Date.now() - this._lastAutoAt < 900) return { ok: true, message: '（已经跳到下一题了）' };
        if (!answerOf(q).length) return { ok: false, message: '这一题还没填' };
        return await this.advance();
      }
      case 'skip':
        return await this.advance();
      case 'undo':
        return this.undo();
      case 'clear':
        return this.clearCurrent();
      case 'read':
        return { ok: true, message: q.title, speak: q.title };
      case 'goto':
        return this.gotoNumber(cmd.number);
      case 'check': {
        const unfilled = [];
        for (let i = 0; i < this.questions.length; i++) {
          if (!answerOf(this.questions[i]).length) unfilled.push(this.questions[i].number || i + 1);
        }
        if (!unfilled.length) return { ok: true, message: '全部 ' + this.questions.length + ' 项都填好了，可以提交' };
        return {
          ok: false,
          message: '还有 ' + unfilled.length + ' 项没填：' + unfilled.slice(0, 12).join('、') + (unfilled.length > 12 ? ' …' : '')
        };
      }
      case 'all':
        if (q.type !== 'checkbox') return { ok: false, message: '只有多选题能全选' };
        this._snapshot(q);
        q.options.forEach(function (o) { if (!o.input.checked) self._clickOption(o); });
        this._notify();
        return { ok: true, message: '已全选' };
      case 'none':
        if (q.type !== 'checkbox') return { ok: false, message: '只有多选题能全不选' };
        this._snapshot(q);
        q.options.forEach(function (o) { if (o.input.checked) setChecked(o.input, false); });
        this._notify();
        return { ok: true, message: '已全部取消' };
      case 'submit': {
        if (!this.settings.allowSubmit) {
          return { ok: false, message: '为安全起见，提交请自己点一下（设置里可以打开“允许语音提交”）' };
        }
        const btn = findSubmitButton(this.doc);
        if (!btn) return { ok: false, message: '没找到提交按钮' };
        try { btn.click(); } catch (e) {}
        return { ok: true, message: '已点提交' };
      }
      case 'stop':
        return { ok: true, message: '收起面板', closeDock: true };
      case 'help':
        return { ok: true, message: '说“3”“男”“下一题”“撤销”，或看面板里的说明', showHelp: true };
      default:
        return { ok: false, message: '没听清' };
    }
  };

  Filler.prototype.apply = async function (intent, opts) {
    opts = opts || {};
    if (!intent || intent.kind === 'empty') return { ok: false, message: '' };
    if (!this.questions.length) this.scan();
    // 上一题的自动跳转还挂着，说明用户已经在念下一题了：先把跳转落定
    if (this._timer && (intent.kind === 'select' || intent.kind === 'text')) {
      clearTimeout(this._timer);
      this._timer = null;
      await this.advance();
    }
    clearTimeout(this._timer);
    this._timer = null;
    const q = this.current();
    if (!q) return { ok: false, message: '没找到题目，请刷新页面或点面板右上角重新扫描' };

    if (intent.kind === 'select') {
      return this._select(q, intent, opts);
    }
    if (intent.kind === 'batch') {
      return this._batch(intent);
    }
    if (intent.kind === 'text') {
      return this._text(q, intent);
    }
    if (intent.kind === 'command') {
      return await this._command(q, intent);
    }
    if (intent.kind === 'unknown') {
      return { ok: false, message: '这题要选选项，可以说「3」或者选项里的字' };
    }
    return { ok: false, message: '没听清' };
  };

  WJX.Filler = Filler;
  WJX.fillerHelpers = {
    discover: discover,
    answerOf: answerOf,
    setValue: setValue,
    findNextButton: findNextButton,
    findSubmitButton: findSubmitButton,
    titleOf: titleOf
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

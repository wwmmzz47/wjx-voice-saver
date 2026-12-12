/* 问卷星语音录入助手 · 语音指令解析
 * 输入：一句识别出来的话 + 当前题目上下文
 * 输出：结构化意图 { kind: select | text | command | unknown }
 */
(function (root) {
  'use strict';
  const WJX = (root.WJX = root.WJX || {});
  if (WJX.commands) return;
  const T = WJX.text;

  // 全局指令（说这些词永远按指令处理，不管当前是什么题型）
  const GLOBALS = [
    { name: 'next',    re: /^(下一题|下一项|下一个|下题|下一道|继续|下一步|next)$/ },
    { name: 'prev',    re: /^(上一题|上一项|上一个|上题|上一道|回上一题|back|previous)$/ },
    { name: 'confirm', re: /^(确认|确定|好了|可以了|就这样|没问题|ok|okay)$/ },
    { name: 'submit',  re: /^(提交|交卷|提交答卷|完成问卷|结束问卷|submit)$/ },
    { name: 'undo',    re: /^(撤销|撤回|退回|退一步|重来|undo)$/ },
    { name: 'clear',   re: /^(清空|清空重填|重填|清空这题|删除|删掉)$/ },
    { name: 'skip',    re: /^(跳过|跳过这题|这题不填|空|空的|没填|没答|没写|空白|不填|skip)$/ },
    { name: 'check',   re: /^(检查|查漏|查一下|核对|还有几题|还有多少|check)$/ },
    { name: 'read',    re: /^(读题|念题|重复|再说一遍|再说一次|repeat)$/ },
    { name: 'stop',    re: /^(停止|停止录入|结束|暂停|收起|关闭|stop)$/ },
    { name: 'help',    re: /^(帮助|怎么用|指令|教我|help)$/ },
    { name: 'all',     re: /^(全选|全部都选|全部选上|都选)$/ },
    { name: 'none',    re: /^(全不选|都不选|取消全选|清空选项)$/ }
  ];

  const PREFIX = '(?:选择|选|勾选|点选|点击|答|填|第)*';
  const SUFFIX = '(?:个选项|选项|项|个|号|条|题)?';
  const TOKEN = '([0-9]{1,2}|[a-h]|[零〇一二两三四五六七八九十百]{1,4})';
  const ONE_RE = new RegExp('^' + PREFIX + TOKEN + SUFFIX + '$');

  // 批量：第9到20题全选5 / 九到二十题都选完全符合 / 接下来12题都选5
  const NUMTOK = '(\\d{1,3}|[零〇一二两三四五六七八九十百]{1,4})';
  const BATCH_RANGE_RE = new RegExp(
    '^(?:第)?' + NUMTOK + '(?:题)?(?:到|至|~|-)(?:第)?' + NUMTOK + '题?(?:全部|都|全)?(?:勾选|选)(.+)$'
  );
  const BATCH_NEXT_RE = new RegExp(
    '^(?:接下来|接下去|后面|以下|后)(?:的)?' + NUMTOK + '题(?:全部|都|全)?(?:勾选|选)(.+)$'
  );

  const CN_ORD = { '甲': 0, '乙': 1, '丙': 2, '丁': 3, '戊': 4, '己': 5, '庚': 6, '辛': 7 };

  function optionIndexOfToken(tok) {
    const t = String(tok || '').trim().toLowerCase();
    if (!t) return -1;
    if (/^[a-z]$/.test(t)) return T.LETTERS.indexOf(t);
    if (Object.prototype.hasOwnProperty.call(CN_ORD, t)) return CN_ORD[t];
    const n = T.cnToNumber(t);
    return isNaN(n) || n < 1 ? -1 : n - 1;
  }

  function splitTokens(raw) {
    const s = T.toHalf(raw).replace(/[\s\u3000]/g, '');
    const parts = s
      .replace(/^(选择|选|勾选|点选|点击)+/, '')
      .split(/[,，、;；\/]|和|与|及|跟/)
      .map(function (x) {
        return x.replace(/^第?/, '').replace(/(个选项|选项|项|个|号|条)$/, '').trim();
      })
      .filter(function (x) { return !!x; });
    return parts;
  }

  // 选项常写成 “A. 男”“1、男”，比较时把序号前缀去掉
  function cleanOptionText(text) {
    return T.stripPunct(T.stripOptionPrefix(String(text || '')));
  }

  function normOptions(opts) {
    return opts.map(function (o) { return cleanOptionText(o && o.text ? o.text : ''); });
  }

  function matchByText(s, opts) {
    const n = T.stripPunct(s);
    if (!n) return -1;
    const norm = normOptions(opts);
    const exact = norm.indexOf(n);
    if (exact >= 0) return exact;
    if (n.length < 2) return -1;
    let best = -1;
    let bestScore = 0;
    for (let i = 0; i < norm.length; i++) {
      const t = norm[i];
      if (!t) continue;
      let score = 0;
      if (t.indexOf(n) === 0 || n.indexOf(t) === 0) {
        score = Math.min(t.length, n.length) / Math.max(t.length, n.length) + 0.5;
      } else if (t.indexOf(n) >= 0 && n.length >= Math.max(2, t.length * 0.5)) {
        score = 0.4;
      }
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    return bestScore >= 0.5 ? best : -1;
  }

  function findOtherIndex(opts) {
    for (let i = 0; i < opts.length; i++) {
      const t = T.stripPunct(opts[i] && opts[i].text ? opts[i].text : '');
      if (t.indexOf('其他') >= 0 || t.indexOf('其它') >= 0) return i;
    }
    return -1;
  }

  function otherText(raw) {
    const s = String(raw || '');
    let i = s.indexOf('其他');
    if (i < 0) i = s.indexOf('其它');
    if (i < 0) return '';
    return s.slice(i + 2).replace(/^[：:，,、\s]+/, '').trim();
  }

  function parseBatchValue(raw) {
    let s = T.stripPunct(raw);
    s = s.replace(/^(?:选择|选|勾选|第)/, '').replace(/(?:个选项|选项|项|个|号)$/, '');
    const idx = optionIndexOfToken(s);
    if (idx >= 0) return { index: idx };
    return { text: String(raw).trim() };
  }

  function parseBatch(n, text) {
    let m = BATCH_RANGE_RE.exec(n);
    if (m) {
      const from = T.cnToNumber(m[1]);
      const to = T.cnToNumber(m[2]);
      if (!isNaN(from) && !isNaN(to) && from >= 1 && to >= 1) {
        return { kind: 'batch', from: from, to: to, value: parseBatchValue(m[3]), text: text };
      }
    }
    m = BATCH_NEXT_RE.exec(n);
    if (m) {
      const count = T.cnToNumber(m[1]);
      if (!isNaN(count) && count >= 1) {
        return { kind: 'batch', count: count, value: parseBatchValue(m[2]), text: text };
      }
    }
    return null;
  }

  // 多选连敲：135 / 一三五 → 第 1、3、5 项
  const CN_RUN_RE = /^[零〇一二两三四五六七八九]{2,}$/;
  const AR_RUN_RE = /^[1-9]{2,}$/;

  function digitRun(s, opts, chinese) {
    const picked = [];
    for (let i = 0; i < s.length; i++) {
      const v = chinese ? T.cnToNumber(s.charAt(i)) : parseInt(s.charAt(i), 10);
      if (!(v >= 1 && v <= opts.length)) return null;
      if (picked.indexOf(v - 1) < 0) picked.push(v - 1);
    }
    return picked.length ? picked : null;
  }

  function parseChoice(n, raw, ctx) {
    const opts = ctx.options || [];

    // 0. 多选连敲中文数字：一三五 → 第 1、3、5 项
    //    必须放在“单个”之前：中文数字连写时 cnToNumber 会只取最后一位
    if (CN_RUN_RE.test(n)) {
      if (ctx.type !== 'checkbox') return null;
      const picked = digitRun(n, opts, true);
      if (picked) return { kind: 'select', indexes: picked, by: 'digits', text: raw };
      return null;
    }

    // 1. 单个：3 / 第三项 / C / 甲
    const m = ONE_RE.exec(n);
    if (m) {
      const idx = optionIndexOfToken(m[1]);
      if (idx >= 0 && idx < opts.length) {
        return { kind: 'select', indexes: [idx], by: 'number', text: raw };
      }
    }

    // 2. 多选连敲阿拉伯数字：135 → 第 1、3、5 项
    //    放在“单个”之后：选项 ≥ 10 时，12 仍然优先指第 12 项
    if (ctx.type === 'checkbox' && AR_RUN_RE.test(n)) {
      const picked = digitRun(n, opts, false);
      if (picked) return { kind: 'select', indexes: picked, by: 'digits', text: raw };
      return null;
    }

    // 3. 多个：一和三 / A、C
    const parts = splitTokens(raw);
    if (parts.length >= 2) {
      const picked = [];
      let ok = true;
      for (let i = 0; i < parts.length; i++) {
        const idx = optionIndexOfToken(parts[i]);
        if (idx < 0 || idx >= opts.length) { ok = false; break; }
        if (picked.indexOf(idx) < 0) picked.push(idx);
      }
      if (ok && picked.length) {
        return { kind: 'select', indexes: picked, by: 'multi', text: raw };
      }
    }

    // 3. 其他：其他 + 内容
    const other = /^(?:选择|选|勾选)?(?:其他|其它)(.*)$/.exec(n);
    if (other) {
      const idx = findOtherIndex(opts);
      if (idx >= 0) {
        return { kind: 'select', indexes: [idx], by: 'other', extraText: otherText(raw), text: raw };
      }
    }

    // 4. 念选项原文：男 / 本科 / 硕士及以上
    let idx = matchByText(n, opts);
    if (idx < 0) {
      const body = n.replace(/^(?:选择|选|勾选|点选|点击|答)/, '');
      if (body !== n) idx = matchByText(body, opts);
    }
    if (idx >= 0) return { kind: 'select', indexes: [idx], by: 'text', text: raw };

    return null;
  }

  function parse(raw, ctx) {
    ctx = ctx || {};
    const text = T.collapse(raw);
    if (!text) return { kind: 'empty' };
    const n = T.stripPunct(text);

    for (let i = 0; i < GLOBALS.length; i++) {
      if (GLOBALS[i].re.test(n)) return { kind: 'command', name: GLOBALS[i].name, text: text };
    }

    // 批量填同一选项（可以跨题型，只要选项对得上）
    const batch = parseBatch(n, text);
    if (batch) return batch;

    const jump = /^(?:跳到|跳转|去到|去|到|翻到|第)(?:第)?(\d{1,3}|[零〇一二两三四五六七八九十百]{1,4})(?:题|个问题)$/.exec(n);
    if (jump) {
      const num = T.cnToNumber(jump[1]);
      if (!isNaN(num) && num >= 1) {
        return { kind: 'command', name: 'goto', number: num, text: text };
      }
    }

    const type = ctx.type || 'text';
    if (type === 'radio' || type === 'checkbox' || type === 'select') {
      const r = parseChoice(n, text, ctx);
      if (r) return r;
      return { kind: 'unknown', text: text, reason: '选项没听懂' };
    }

    if (type === 'text' || type === 'textarea') {
      if (T.isPureNumber(n)) {
        const num = T.cnToNumber(n);
        if (!isNaN(num)) return { kind: 'text', content: String(num), text: text };
      }
    }

    const content = ctx.punctCommands === false ? text : T.applyPunctCommands(text);
    return { kind: 'text', content: content, text: text };
  }

  function helpLines() {
    return [
      '选项题：说或打「3」「C」「男」「本科」；多选说「一和三」',
      '多选连敲：135 = 第 1、3、5 项（一三五也行；12 正好是选项号时优先单个）',
      '批量：说或打「第9到20题全选5」「接下来12题都选5」「第9到20题都选完全符合」',
      '有“其他”的题：说「其他 自由职业」',
      '填空：直接念或打内容，按 Enter 或点「下一题」前进',
      '通用：「下一题」「上一题」「撤销」「跳过」「读题」「停」',
      '跳题：说或打「跳到第 5 题」',
      '键盘敲选项会响 哆来咪（第几项响第几个音），听完不用抬头也能确认',
      '键盘输入不会自动跳题，跳不跳由你按 Enter /「下一题」决定'
    ];
  }

  WJX.commands = {
    parse: parse,
    helpLines: helpLines,
    matchOption: matchByText,
    GLOBALS: GLOBALS
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

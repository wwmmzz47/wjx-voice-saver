/* 问卷星语音录入助手 · 文本与数字工具（纯函数，页面和 Node 里都能跑） */
(function (root) {
  'use strict';
  const WJX = (root.WJX = root.WJX || {});
  if (WJX.text) return;

  const FW = /[Ａ-Ｚａ-ｚ０-９]/g;
  const PUNCT_ALL = /[\s\u3000。，、；：！？…—－\-·"'“”‘’（）()《》〈〉【】\[\]{}<>.,;:!?~`@#$%^&*_+=|\\/]/g;
  const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

  // 选项前的序号：A. / 甲、 / 1、 / 1) / 1. 等
  // 小数点不算（“1.5 倍”不能被吃成“5 倍”），冒号也不算（“1:30”是时间）
  const OPTION_PREFIX = /^(?:[A-Ha-h甲乙丙丁][.、．)）:：]|\d{1,2}(?:[、)）]|(?:\.|．)(?!\d)))\s*/;

  function toHalf(s) {
    return String(s == null ? '' : s).replace(FW, function (c) {
      return String.fromCharCode(c.charCodeAt(0) - 0xfee0);
    });
  }

  function collapse(s) {
    return String(s == null ? '' : s).replace(/[\s\u3000]+/g, ' ').trim();
  }

  function stripPunct(s) {
    return toHalf(s).replace(PUNCT_ALL, '').toLowerCase();
  }

  function stripOptionPrefix(s) {
    return String(s == null ? '' : s).replace(OPTION_PREFIX, '');
  }

  const DIGIT = {
    '零': 0, '〇': 0, '一': 1, '壹': 1, '二': 2, '两': 2, '贰': 2,
    '三': 3, '叁': 3, '四': 4, '肆': 4, '五': 5, '伍': 5,
    '六': 6, '陆': 6, '七': 7, '柒': 7, '八': 8, '捌': 8, '九': 9, '玖': 9
  };
  const UNIT = { '十': 10, '拾': 10, '百': 100, '佰': 100, '千': 1000, '仟': 1000 };

  function cnToNumber(input) {
    const s = toHalf(input).replace(/\s/g, '');
    if (!s) return NaN;
    if (/^\d+$/.test(s)) return parseInt(s, 10);
    let total = 0;
    let num = 0;
    let seen = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s.charAt(i);
      if (Object.prototype.hasOwnProperty.call(DIGIT, ch)) {
        num = DIGIT[ch];
        seen = true;
      } else if (Object.prototype.hasOwnProperty.call(UNIT, ch)) {
        const u = UNIT[ch];
        total += (num || (u === 10 ? 1 : 0)) * u;
        num = 0;
        seen = true;
      } else {
        return NaN;
      }
    }
    return seen ? total + num : NaN;
  }

  function isPureNumber(s) {
    return /^[零〇一二两三四五六七八九十百千]+$/.test(toHalf(s).replace(/\s/g, ''));
  }

  // 口述标点：说话时念到这些词就替换成符号
  const PUNCT_WORDS = [
    ['左括号', '（'], ['右括号', '）'], ['括号', '（）'],
    ['双引号', '“”'], ['引号', '“”'],
    ['另起一行', '\n'], ['换行', '\n'], ['回车', '\n'],
    ['空一格', ' '], ['空格', ' '],
    ['省略号', '……'], ['破折号', '——'],
    ['感叹号', '！'], ['问号', '？'], ['冒号', '：'], ['分号', '；'],
    ['顿号', '、'], ['逗号', '，'], ['句号', '。'],
    ['斜杠', '/'], ['下划线', '_'], ['百分号', '%'],
    ['加号', '+'], ['减号', '-'], ['等号', '=']
  ];

  function applyPunctCommands(s) {
    let out = String(s == null ? '' : s);
    for (let i = 0; i < PUNCT_WORDS.length; i++) {
      const w = PUNCT_WORDS[i][0];
      const sym = PUNCT_WORDS[i][1];
      if (out.indexOf(w) >= 0) out = out.split(w).join(sym);
    }
    return out;
  }

  WJX.text = {
    toHalf: toHalf,
    collapse: collapse,
    stripPunct: stripPunct,
    stripOptionPrefix: stripOptionPrefix,
    cnToNumber: cnToNumber,
    isPureNumber: isPureNumber,
    applyPunctCommands: applyPunctCommands,
    LETTERS: LETTERS
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);

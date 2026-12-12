/* 指令解析单元测试：node tests/commands.test.mjs */
import '../src/core/text.js';
import '../src/core/commands.js';

const { parse } = globalThis.WJX.commands;
const { cnToNumber } = globalThis.WJX.text;

let pass = 0;
let fail = 0;

function eq(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    pass++;
  } else {
    fail++;
    console.log('FAIL  ' + name + '\n   得到: ' + a + '\n   期望: ' + e);
  }
}

const G2 = [{ text: '男' }, { text: '女' }];
const G4 = [{ text: 'A. 非常不满意' }, { text: 'B. 不满意' }, { text: 'C. 一般' }, { text: 'D. 满意' }];
const EDU = [{ text: '大专' }, { text: '本科' }, { text: '硕士及以上' }];
const OTH = [{ text: '学生' }, { text: '上班族' }, { text: '其他' }];
const YESNO = [{ text: '是' }, { text: '否' }];

const radio = (options) => ({ type: 'radio', options: options, punctCommands: true });

// --- 中文数字 ---
eq('中文数字 三', cnToNumber('三'), 3);
eq('中文数字 十', cnToNumber('十'), 10);
eq('中文数字 二十三', cnToNumber('二十三'), 23);
eq('中文数字 一百零五', cnToNumber('一百零五'), 105);
eq('阿拉伯 12', cnToNumber('12'), 12);

// --- 单选：数字 / 字母 ---
eq('单选 3', parse('3', radio(G4)), { kind: 'select', indexes: [2], by: 'number', text: '3' });
eq('单选 三', parse('三', radio(G4)), { kind: 'select', indexes: [2], by: 'number', text: '三' });
eq('单选 第三项', parse('第三项', radio(G4)), { kind: 'select', indexes: [2], by: 'number', text: '第三项' });
eq('单选 第三个', parse('第三个', radio(G4)), { kind: 'select', indexes: [2], by: 'number', text: '第三个' });
eq('单选 选C', parse('选C', radio(G4)), { kind: 'select', indexes: [2], by: 'number', text: '选C' });
eq('单选 c', parse('c', radio(G4)), { kind: 'select', indexes: [2], by: 'number', text: 'c' });
eq('单选 第一题选B', parse('第一题选B', radio(G4)).kind, 'unknown');

// --- 单选：念选项原文 ---
eq('单选 男', parse('男', radio(G2)), { kind: 'select', indexes: [0], by: 'text', text: '男' });
eq('单选 女。', parse('女。', radio(G2)), { kind: 'select', indexes: [1], by: 'text', text: '女。' });
eq('单选 本科', parse('本科', radio(EDU)), { kind: 'select', indexes: [1], by: 'text', text: '本科' });
eq('单选 硕士', parse('硕士', radio(EDU)), { kind: 'select', indexes: [2], by: 'text', text: '硕士' });
eq('单选 满意（要唯一命中）', parse('满意', radio(G4)), { kind: 'select', indexes: [3], by: 'text', text: '满意' });
eq('单选 超出范围', parse('9', radio(G4)).kind, 'unknown');

// --- 选项前缀：A. / 甲、 / 1、 / 1. 都应该去掉；小数、时间不动 ---
const NUM_OPT = [{ text: '1、男' }, { text: '2、女' }];
const DOT_OPT = [{ text: '1. 男' }, { text: '2. 女' }];
const DEC_OPT = [{ text: '1.5倍' }, { text: '2倍' }];
const TIME_OPT = [{ text: '1:30' }, { text: '2:00' }];
eq('数字序号 男', parse('男', radio(NUM_OPT)), { kind: 'select', indexes: [0], by: 'text', text: '男' });
eq('数字序号 1', parse('1', radio(NUM_OPT)), { kind: 'select', indexes: [0], by: 'number', text: '1' });
eq('点号序号 女', parse('女', radio(DOT_OPT)), { kind: 'select', indexes: [1], by: 'text', text: '女' });
eq('小数选项不被吃', parse('1.5倍', radio(DEC_OPT)), { kind: 'select', indexes: [0], by: 'text', text: '1.5倍' });
eq('时间不被当序号', parse('1:30', radio(TIME_OPT)), { kind: 'select', indexes: [0], by: 'text', text: '1:30' });

// --- 多选 ---
eq('多选 一和三', parse('一和三', { type: 'checkbox', options: G4 }), {
  kind: 'select', indexes: [0, 2], by: 'multi', text: '一和三'
});
eq('多选 选A和C', parse('选A和C', { type: 'checkbox', options: G4 }), {
  kind: 'select', indexes: [0, 2], by: 'multi', text: '选A和C'
});
eq('多选 全选', parse('全选', { type: 'checkbox', options: G4 }), { kind: 'command', name: 'all', text: '全选' });

// --- 多选连敲序号：135 / 一三五 ---
const C5 = [{ text: 'a' }, { text: 'b' }, { text: 'c' }, { text: 'd' }, { text: 'e' }];
const C12 = Array.from({ length: 12 }, (_, i) => ({ text: 'o' + (i + 1) }));
eq('多选连敲 135', parse('135', { type: 'checkbox', options: C5 }), {
  kind: 'select', indexes: [0, 2, 4], by: 'digits', text: '135'
});
eq('多选连敲 一三五', parse('一三五', { type: 'checkbox', options: C5 }), {
  kind: 'select', indexes: [0, 2, 4], by: 'digits', text: '一三五'
});
eq('多选连敲 12（2 项）', parse('12', { type: 'checkbox', options: G2 }), {
  kind: 'select', indexes: [0, 1], by: 'digits', text: '12'
});
eq('多选 12（12 项）仍是第 12 项', parse('12', { type: 'checkbox', options: C12 }), {
  kind: 'select', indexes: [11], by: 'number', text: '12'
});
eq('多选连敲 123（12 项）', parse('123', { type: 'checkbox', options: C12 }), {
  kind: 'select', indexes: [0, 1, 2], by: 'digits', text: '123'
});
eq('多选连敲越界', parse('159', { type: 'checkbox', options: C5 }).kind, 'unknown');
eq('单选不连敲', parse('135', radio(C5)).kind, 'unknown');
eq('单选不连敲中文', parse('一三五', radio(C5)).kind, 'unknown');

// --- 其他 ---
eq('其他+内容', parse('其他 自由职业', radio(OTH)), {
  kind: 'select', indexes: [2], by: 'other', extraText: '自由职业', text: '其他 自由职业'
});
eq('只说其他', parse('其他', radio(OTH)), { kind: 'select', indexes: [2], by: 'other', extraText: '', text: '其他' });

// --- 全局指令（不能被选项文字吃掉） ---
eq('下一题', parse('下一题', radio(YESNO)), { kind: 'command', name: 'next', text: '下一题' });
eq('上一题', parse('上一题', radio(YESNO)), { kind: 'command', name: 'prev', text: '上一题' });
eq('确认', parse('确认', radio(YESNO)), { kind: 'command', name: 'confirm', text: '确认' });
eq('撤销', parse('撤销', radio(YESNO)), { kind: 'command', name: 'undo', text: '撤销' });
eq('跳过', parse('跳过', radio(YESNO)), { kind: 'command', name: 'skip', text: '跳过' });
eq('空', parse('空', radio(YESNO)), { kind: 'command', name: 'skip', text: '空' });
eq('检查', parse('检查', radio(YESNO)), { kind: 'command', name: 'check', text: '检查' });
eq('停止', parse('停止', radio(YESNO)), { kind: 'command', name: 'stop', text: '停止' });
eq('跳到第5题', parse('跳到第5题', radio(YESNO)), { kind: 'command', name: 'goto', number: 5, text: '跳到第5题' });
eq('第3题', parse('第3题', radio(YESNO)), { kind: 'command', name: 'goto', number: 3, text: '第3题' });

// --- 填空 ---
eq('填空 张三', parse('张三', { type: 'text' }), { kind: 'text', content: '张三', text: '张三' });
eq('填空 纯数字转阿拉伯', parse('二十三', { type: 'text' }), { kind: 'text', content: '23', text: '二十三' });
eq('填空 三年级不动', parse('三年级', { type: 'text' }), { kind: 'text', content: '三年级', text: '三年级' });
eq('填空 口述标点', parse('张三丰逗号男', { type: 'text' }), { kind: 'text', content: '张三丰，男', text: '张三丰逗号男' });
eq('填空 关闭口述标点', parse('逗号', { type: 'text', punctCommands: false }), { kind: 'text', content: '逗号', text: '逗号' });
eq('填空里的下一题仍是指令', parse('下一题', { type: 'text' }), { kind: 'command', name: 'next', text: '下一题' });

// --- 下拉 ---
eq('下拉 超出范围', parse('4', { type: 'select', options: EDU }).kind, 'unknown');
eq('下拉 本科', parse('本科', { type: 'select', options: EDU }), { kind: 'select', indexes: [1], by: 'text', text: '本科' });

// --- 批量填同一选项 ---
eq('批量 第9到20题全选5', parse('第9到20题全选5', radio(G4)), {
  kind: 'batch', from: 9, to: 20, value: { index: 4 }, text: '第9到20题全选5'
});
eq('批量 中文数字 + 选项文字', parse('九到二十题都选完全符合', radio(G4)), {
  kind: 'batch', from: 9, to: 20, value: { text: '完全符合' }, text: '九到二十题都选完全符合'
});
eq('批量 接下来12题', parse('接下来12题都选5', radio(G4)), {
  kind: 'batch', count: 12, value: { index: 4 }, text: '接下来12题都选5'
});
eq('批量 第5个', parse('第9到20题都选第5个', radio(G4)), {
  kind: 'batch', from: 9, to: 20, value: { index: 4 }, text: '第9到20题都选第5个'
});
eq('批量 字母', parse('9到20题全选A', radio(G4)), {
  kind: 'batch', from: 9, to: 20, value: { index: 0 }, text: '9到20题全选A'
});
eq('批量 不会误吃“第3题”', parse('第3题', radio(G4)).name, 'goto');

console.log('\n通过 ' + pass + ' 项，失败 ' + fail + ' 项');
if (fail) process.exit(1);

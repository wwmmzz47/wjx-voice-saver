/* 生成「可分发的干净版本」
 * 去掉调试用的东西：仿真页、自测页、本地服务器、options_ui、localhost 权限
 * 用法：node tools/build-release.mjs <源目录> <输出目录>
 */
import fs from 'node:fs';
import path from 'node:path';

const src = path.resolve(process.argv[2]);
const out = path.resolve(process.argv[3]);

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const FILES = [
  'background.js',
  'src/core/text.js',
  'src/core/commands.js',
  'src/core/asr.js',
  'src/core/filler.js',
  'src/content/dock.js',
  'src/content/content.js',
  'src/content/content.css',
  'icons/icon16.png',
  'icons/icon32.png',
  'icons/icon48.png',
  'icons/icon128.png'
];

for (const rel of FILES) {
  const from = path.join(src, rel);
  const to = path.join(out, rel);
  if (!fs.existsSync(from)) {
    console.log('缺少文件：', rel);
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

const m = JSON.parse(fs.readFileSync(path.join(src, 'manifest.json'), 'utf8'));
delete m.options_ui;

const WANT = [
  'https://*.wjx.cn/*',
  'https://*.wjx.top/*',
  'https://*.wjx.com/*',
  'https://*.sojump.com/*'
];
m.host_permissions = WANT.slice();
m.content_scripts = m.content_scripts.map((cs) => {
  const next = Object.assign({}, cs);
  next.matches = WANT.slice();
  return next;
});
m.version = '1.0.2';
m.description = '把纸质问卷答案用语音或键盘录进问卷星：报选项自动点选、填空听写、批量填同一选项、题号定位。';

fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(m, null, 2) + '\n', 'utf8');

/* 附一份给转发对象看的小说明 */
const readme = `问卷星语音录入助手 v${m.version} —— 安装说明

一、安装（Edge 或 Chrome，只需一次）
1. 打开 edge://extensions （Chrome 用 chrome://extensions）
2. 打开左下角「开发人员模式」
3. 点「加载解压缩的扩展」，选中本文件夹（里面能看到 manifest.json 这一层）
4. 打开任意问卷星问卷，页面底部会出现录入面板
   没有出现就点浏览器工具栏的扩展图标，或按 Alt+Shift+W

二、两种输入方式
· 键盘（推荐）：光标已经在面板输入框里，直接敲 1 2 3，答案落到蓝色框那道题，
  再按 Enter 或点「下一题」前进。敲选项时会响 do-re-mi，第几项响第几个音。
· 语音：点面板上的 🎤 用浏览器内置识别；或按 Win+H 用系统听写，
  面板会自动接住你打的字。

三、常用说法 / 打法
· 3 / 第三项 / C / 男 / 本科          选选项
· 一和三                              多选
· 135 / 一三五                       多选连敲第 1、3、5 项
· 第9到20题全选5                      批量填同一项
· 下一题 / 上一题 / 撤销 / 跳过 / 读题
· 跳到第126题                         按真实题号定位
· 检查                                看还有哪几题没填

四、支持的题型
单选、多选、下拉、单行填空、多行填空。
矩阵题没有适配，请手动填；排序、滑块、上传会自动跳过。

五、注意
· 提交默认要你自己点，防止误交。
· 键盘输入永远不会自动跳题，跳不跳由你按 Enter /「下一题」决定。
· 面板 ⚙ 里可以关掉音效、调整是否自动跳题。
`;
fs.writeFileSync(path.join(out, '使用说明.txt'), readme, 'utf8');

console.log('发行版已生成：', out);
console.log('文件数：', fs.readdirSync(out).length, '（含 manifest/说明）');
console.log('manifest 版本：', m.version);
console.log('matches：', m.content_scripts[0].matches.join(' , '));

# 问卷星语音录入助手 · 开发者文档

面向会写 JavaScript、了解浏览器扩展的读者：架构、指令语法、页面适配、测试与发布。用户的安装与日常用法见 [README.md](README.md)。

> 对应版本 v1.0.2。发行包里只有运行代码；`mock/`、`tests/`、`tools/` 在源码仓库中。

## 目录

- [1. 项目概览](#d1)
- [2. 快速开始](#d2)
- [3. 目录结构](#d3)
- [4. 架构与运行机制](#d4)
- [5. 指令语法参考](#d5)
- [6. 页面适配契约](#d6)
- [7. 设置项 Schema](#d7)
- [8. 测试](#d8)
- [9. 构建与发布](#d9)
- [10. 权限与隐私](#d10)
- [11. 已知限制](#d11)
- [12. Roadmap](#d12)
- [13. 贡献指南](#d13)
- [14. 开发避坑](#d14)
- [15. 许可证与声明](#d15)
- [附录 A：小红书发布文案](#appendix-a)
- [附录 B：发布前检查清单](#appendix-b)

---

<a id="d1"></a>
## 1. 项目概览

<a id="d1-1"></a>
### 1.1 定位与非目标

**定位：** 浏览器端“人工录入加速器”。在问卷星答题页注入一个常驻输入面板，把“鼠标找选项”的动作压缩成“键盘敲序号 / 语音报答案”，并在页面 DOM 上完成真实的点选与填字。

**明确不做：**

- 不生成、不推断答案，不做自动答卷、批量刷卷；
- 不绕过问卷星的必答校验、不代替用户提交（默认）；
- 不与任何服务端通信，不做账号体系、云端同步；
- 不做移动端。

这决定了几个设计取向：**默认保守**（不自动跳题、不自动提交）、**可撤销**、**完全本地**。

<a id="d1-2"></a>
### 1.2 技术选型

| 项 | 选择 | 原因 |
| --- | --- | --- |
| 扩展规范 | Manifest V3（`minimum_chrome_version: 114`） | 当前 Chrome/Edge 要求；service worker 足够承担注入与设置初始化 |
| 语言 | 原生 JavaScript（ES2017 级别语法），IIFE + `globalThis.WJX` 命名空间 | 零依赖、零构建，改完刷新即可；核心模块可在 Node 与页面中复用 |
| UI | Shadow DOM（`attachShadow({mode:'open'})`）+ 内联 CSS | 与问卷星页面样式完全隔离，不污染全局 |
| 语音 | Web Speech API（`webkitSpeechRecognition`）+ 系统听写 | 不引入第三方 SDK、不需要服务端；`Win + H` 走系统通道 |
| 音频 | WebAudio `OscillatorNode`，TTS 用 `speechSynthesis` | 音阶提示不依赖音频文件，可离线 |
| 存储 | `chrome.storage.local` | 设置量极小；不需要 `sync` 权限 |
| 测试 | Node 内置断言式脚本 + 浏览器内 DOM 自测页 | 无测试框架依赖 |

<a id="d1-3"></a>
### 1.3 代码规模与模块

约 2.2k 行（含注释与空行，不含图标）：

| 文件 | 行数（约） | 职责 | 依赖 |
| --- | --- | --- | --- |
| `src/core/text.js` | 92 | 全角转半角、标点剥离、中文数字、口述标点 | 无 |
| `src/core/commands.js` | 249 | 把一句话解析成结构化意图 | `text` |
| `src/core/asr.js` | 224 | 语音识别封装、音阶/提示音、TTS | 浏览器 API |
| `src/core/filler.js` | 804 | 题目发现、点选、填字、翻页、撤销 | `commands`（批量按文字匹配时） |
| `src/content/dock.js` | 647 | 面板 UI、输入节流、焦点策略、诊断 | `filler`、`asr` |
| `src/content/content.js` | 139 | 入口装配、设置加载、消息、DOM 监听 | 全部 |
| `background.js` | 82 | 图标/快捷键、补注入、默认设置 | `chrome.*` |
| `src/content/content.css` | 8 | 当前题高亮 | 无 |

<a id="d1-4"></a>
### 1.4 设计原则

1. **纯函数下沉。** `text.js` / `commands.js` 不碰 DOM 和 `chrome.*`，可以直接在 Node 里测。
2. **页面操作与 UI 分离。** `filler.js` 只认 DOM；`dock.js` 只认 `filler` 的返回值。
3. **一条解析管道。** 键盘、`Win + H`、`🎤` 三个入口最终都走 `commands.parse()` → `filler.apply()`，不存在“语音专用逻辑”。
4. **默认不替用户做决定。** 不自动提交；键盘录入不自动跳题；批量只在当前页、只碰能对上的题。
5. **所有写操作可回退。** 点选/填字前先压快照，撤销按“操作组”回滚。

<a id="d2"></a>
## 2. 快速开始

<a id="d2-1"></a>
### 2.1 环境要求

| 工具 | 用途 | 版本 |
| --- | --- | --- |
| Chrome / Edge | 加载扩展、调试 | 114+ |
| Node.js | 跑单元测试、打包脚本 | 18+（实测 v20.2） |
| Python 3 | 可选的本地仿真服务器（`tools/serve.py`） | 3.8+ |

扩展本身没有 npm 依赖，也没有 `package.json` 和构建步骤。

<a id="d2-2"></a>
### 2.2 加载开发版

1. 打开 `chrome://extensions` 或 `edge://extensions`，开启开发者模式。
2. “加载已解压的扩展程序”，选择仓库根目录（能看到 `manifest.json` 的这层）。
3. 开发版 `manifest.json` 额外匹配了 `http://127.0.0.1/wjx-voice/*` 与 `http://localhost/wjx-voice/*`，并带一个指向 `mock/survey.html` 的 `options_ui`，方便直接打开仿真页。

> 注意：开发版的本地匹配把路径写死成了 `/wjx-voice/`，仓库文件夹也必须叫 `wjx-voice`，否则仿真页不会注入面板（改文件夹名或同步改 manifest 均可）。

> 发行版会把 `options_ui` 删掉、把匹配范围收窄到四个问卷星域名，见第 9 章。

<a id="d2-3"></a>
### 2.3 跑测试与仿真页

```bash
# 1) 指令解析单元测试（60 项）
node tests/commands.test.mjs
# 通过 60 项，失败 0 项

# 2) 启动本地服务器（可选，用于浏览器内自测与仿真问卷）
python tools/serve.py 8123
```

浏览器打开：

- 仿真问卷：<http://127.0.0.1:8123/wjx-voice/mock/survey.html>
- DOM 自测：<http://127.0.0.1:8123/wjx-voice/tests/dom-test.html>（应显示“19 通过 / 0 失败”）

Windows 上双击 `启动仿真测试.bat` 等价于上面两步（会自动开两个页面）。

<a id="d2-4"></a>
### 2.4 构建发行版

```bash
node tools/build-release.mjs . ../dist
```

> **警告：** 脚本第一件事是 `fs.rmSync(out, {recursive:true})`，输出目录会被整个删除。不要把输出指到仓库目录或已有数据的目录。

<a id="d2-5"></a>
### 2.5 调试入口

- 面板 `⚙` → **显示调试日志**：面板内滚动显示最近 12 条记录（同时 `console.log`，前缀 `[问卷星语音助手]`）。
- 面板 `⚙` → **复制页面结构**：把 `#divQuestion`（或 `form` / `body`）的前 40000 字符 HTML 连同 `url`、`found`、`sampleIds` 复制到剪贴板。
- 面板 `⚙` → **重新扫描题目**：强制 `filler.scan()` 并重置光标。
- 运行时消息：`WJX_PING` / `WJX_TOGGLE_DOCK` / `WJX_STATE`（见 4.3）。
- 在 DevTools 的 Console 里把执行上下文切到扩展的内容脚本（isolated world）后，可以用 `window.WJX` 访问各模块；页面主世界的 Console 里看不到它。

<a id="d3"></a>
## 3. 目录结构

```text
wjx-voice/
├─ manifest.json          MV3 清单（开发版含 options_ui 与 127.0.0.1 匹配）
├─ background.js          service worker：图标/快捷键、补注入、默认设置
├─ src/
│  ├─ core/
│  │  ├─ text.js          文本归一化 / 中文数字 / 口述标点（纯函数）
│  │  ├─ commands.js      意图解析（纯函数）
│  │  ├─ asr.js           Web Speech 封装 + WebAudio 提示音 + TTS
│  │  └─ filler.js        题目发现与页面操作（不依赖 chrome.*）
│  └─ content/
│     ├─ dock.js          Shadow DOM 面板
│     ├─ content.js       入口：设置、消息、DOM 监听
│     └─ content.css      当前题高亮
├─ icons/                 16 / 32 / 48 / 128 PNG
├─ mock/                  仿真问卷（仅开发）
├─ tests/                 单元测试 + DOM 自测（仅开发）
├─ tools/                 serve.py / build-release.mjs / make-icons.py（仅开发）
├─ 启动仿真测试.bat
└─ 查看扩展文件夹.bat
```

<a id="d4"></a>
## 4. 架构与运行机制

<a id="d4-1"></a>
### 4.1 分层与依赖

```text
manifest.json
  ├─ background.js（service worker）
  │     └─ chrome.scripting.executeScript → 补注入
  └─ content scripts（按序注入，共享 window.WJX）
        text.js → commands.js → asr.js → filler.js → dock.js → content.js

content.js ── 持有 settings / Filler / Dock
    ├─ dock.js ── 面板 UI（Shadow DOM）
    │     ├─ filler.js ── 扫描 / 点选 / 填字 / 翻页 / 撤销
    │     │     └─ commands.js ── 解析意图
    │     │           └─ text.js ── 归一化
    │     └─ asr.js ── 识别 / 提示音 / TTS
    └─ content.css ── 当前题高亮
```

约束：`filler.js` 不引用 `chrome.*`，所以能在仿真页与自测页里直接 `new WJX.Filler(window, ...)`。

<a id="d4-2"></a>
### 4.2 三个运行上下文

| 上下文 | 代码 | 能做什么 | 不能做什么 |
| --- | --- | --- | --- |
| Service worker | `background.js` | 监听图标/快捷键、`scripting` 注入、初始化设置 | 不能直接访问页面 DOM |
| 内容脚本（隔离世界） | `src/**` | 读写页面 DOM、监听事件、发消息 | 不能直接改页面的 JS 变量 |
| 页面主世界 | 问卷星自己的脚本 | 渲染题目、校验、提交 | 看不到 `window.WJX` |

面板用 Shadow DOM 挂在 `document.body`，`z-index: 2147483647`；页面上的高亮用普通 class（`.wjx-voice-current`），因此需要 `content.css`。

<a id="d4-3"></a>
### 4.3 启动与注入时序

1. 页面加载，MV3 按 `manifest.json` 的 `content_scripts.js` 顺序注入（`document_idle`）。
2. `content.js` 用 `window.__WJX_DOCK_READY__` 防重复注入。
3. `loadSettings()` 读取 `wjx_settings`，缺字段用默认值补齐；`ver < 2` 时强制关闭两个自动跳题并回写（历史版本默认开启过，会导致“键盘敲完自己跳、再点一次跳两题”）。
4. `dock.mount()`：创建 `#wjx-voice-dock` host + open ShadowRoot，注入 CSS/HTML，绑定事件（此时面板隐藏）。
5. `waitForSurvey()`：每 350ms `scan()` 一次，最多 12 秒；找到题目就 `show()`，否则 `hide()`（若本标签页 `sessionStorage.wjx_dock_hidden === '1'` 则不弹）。
6. `observe()`：`MutationObserver` 监听 `documentElement` 的 `childList/subtree`，500ms 去抖后重扫；题目数量变化或当前题元素已不在文档中时，重置光标并同步面板。
7. 兜底快捷键：捕获阶段监听 `Alt+Shift+W`（扩展 `commands` 被占用时仍可用）。
8. 用户点图标/按快捷键 → background `ensureInjected()`：先发 `WJX_PING`；无响应则 `insertCSS` + `executeScript`（覆盖“装扩展前就打开的标签页”和更新后的情况）→ 再 PING → 发 `WJX_TOGGLE_DOCK`。

消息协议：

| 消息 | 方向 | 请求 | 响应 |
| --- | --- | --- | --- |
| `WJX_PING` | background → content | — | `{ok:true, found, count}` |
| `WJX_TOGGLE_DOCK` | background → content | — | `{ok:true, visible}` |
| `WJX_STATE` | background → content | — | `{ok:true, state}` |

`CONTENT_FILES` 在 `background.js` 里还有一份注入清单，**必须与 `manifest.json` 的 `content_scripts.js` 保持一致**（含顺序）。

<a id="d4-4"></a>
### 4.4 焦点归属模型（关键设计）

系统听写（`Win + H`）只会把字打进 `document.activeElement`。因此面板的核心约定是：

- **光标长期驻留在面板输入框**。每题切换时 `sync(true)` → `_focusTarget()`：先 `filler.focusCurrent()` 把题目滚进视口，再 `cmd.focus({preventScroll:true})`。
- **用户点页面上的题，面板跟着换题**：捕获阶段监听 `focusin`，命中某题的容器就把 `cursor` 指过去。
- **双向镜像**：面板输入框打字 → 实时写入题目输入框（`_onCmdInput`）；用户直接在题目输入框打字 → 回填面板（文档级 `input` 监听）。后者用一个 `_mirroring` 布尔量防止“写回去 → 又触发监听”的回声。
- **跳题前先落答案**：`_do()` 先 `_flushInput()`，把面板里还没提交的内容落到当前题，再执行上/下一题（避免“点了下一题，字还没进去”）。

代价是：用户点了**当前题的选项**、或点了页面空白处之后，焦点可能离开面板，此时 `Win + H` 不会落到面板；点另一道题的选项时，`focusin` 会顺势把面板切过去并重新取回焦点。UI 没有做全局抢焦点，避免打扰手动操作。

<a id="d4-5"></a>
### 4.5 题目发现（4 层策略）

`discover(doc)` 按顺序尝试，第一个非空结果生效：

| 顺序 | 策略 | 选择器 / 逻辑 | 适用 |
| --- | --- | --- | --- |
| 1 | `legacyBlocks` | `#divQuestion` / `.questionnaire` / `#questionnaire` 的直接子元素；若只有一个子节点且控件 > 60，则下探 `[topic], .field, div[id^="div"]` | 问卷星经典模板 |
| 2 | `topicBlocks` | `[topic]` | 新版用 `topic` 属性标真实题号 |
| 3 | `fieldBlocks` | `div.field, .question-item, li.question, .fieldset .field` | 通用类名模板 |
| 4 | `genericBlocks` | 按 `radio/checkbox` 的 `name` 分组（≥2 个）求最近公共祖先；未被覆盖的 `input[type=text], textarea, select` 向上找 5 层 | 兜底 |

之后统一过滤：

- 容器内必须有可见控件（排除 `hidden/button/submit/reset`），且 `getBoundingClientRect()` 宽高 > 2；
- 策略 1、2 用 `innermost()` 去掉嵌套容器（只保留最内层）；
- `describe()` 生成题目对象；无法识别题型的块被丢弃；
- 按 `compareDocumentPosition` 排成文档顺序，赋 `index`。

`describe()` 的题型判定优先级：`radio` > `checkbox` > `select` > `text/textarea`。`TEXT_TYPES` 覆盖 text/tel/number/email/url/search/date/time/month/week/datetime-local/password。

<a id="d4-6"></a>
### 4.6 题目对象模型与写操作

```js
{
  el,            // 题块容器
  type,          // radio | checkbox | select | text | textarea
  title,         // 题干文本（多选择器回退 + 去控件后取文本，截 160 字）
  number,        // 真实题号，可能为 null
  index,         // 文档顺序
  options: [{ index, input, labelEl, clickEl, holder, text }],
  input,         // 文本题的输入控件
  select,        // 下拉控件
  otherInput     // “其他”旁的补充输入框（若有）
}
```

写操作的两个要点：

- **用原生 setter 赋值**：`HTMLInputElement.prototype.value` 的 descriptor setter，再 `dispatchEvent(input/change)`。直接 `el.value = x` 在 React/Vue 受控组件上可能不触发更新。
- **点选走真实点击**：先 `label.click()`，再退回 `input.click()`，最后 `setChecked()` 兜底；下拉则设置 `selectedIndex`（用过滤前的 `rawIndex`）并派发 `change`。

<a id="d4-7"></a>
### 4.7 指令解析流水线

`commands.parse(raw, ctx)`：

1. `text.collapse()` 压空白，得到 `text`（原文，用于回显/填空）。
2. `text.stripPunct()`：全角转半角、去标点、转小写，得到 `n`（用于匹配）。
3. **全局指令**：逐条正则整句匹配（`GLOBALS`）。
4. **批量**：`BATCH_RANGE_RE` / `BATCH_NEXT_RE`。
5. **跳转**：`^(跳到|跳转|去到|去|到|翻到|第)...(题|个问题)$`。
6. **按题型分支**：
   - `radio/checkbox/select`：`parseChoice()`（单个数字/字母/甲乙丙丁 → 多项 → 其他 → 选项文字）；
   - `text/textarea`：纯中文数字转阿拉伯数字；
   - 其余：原样作为文本。
7. 匹配不上返回 `{kind:'unknown', reason}`。

> 全局指令优先于题型解析，所以“下一题”在填空题里也是指令。反过来，选项文字如果恰好叫“确认/跳过/空”，会被当成指令——这是有意取舍，见 5.8。

<a id="d4-8"></a>
### 4.8 执行层

`Filler.apply(intent, opts)` 按 `intent.kind` 分派：

| kind | 方法 | 行为 |
| --- | --- | --- |
| `select` | `_select()` | 过滤越界索引；非多选只取第一个；压快照；点选/选下拉；写“其他”补充文本；可选自动跳题 |
| `batch` | `_batch()` | 解析区间/数量 → 逐题压快照 → 匹配选项 → 点选 → 统计成功/跳过 → 光标停到区间后 |
| `text` | `_text()` | 压快照；`setValue()` 替换写入 |
| `command` | `_command()` | `next/prev/confirm/submit/undo/clear/skip/check/read/goto/all/none/stop/help` |
| `unknown` | — | 返回提示“这题要选选项…” |

关键细节：

- **键盘永不自动跳**：`dock._commit()` 以 `{autoAdvance:false}` 调用，`_select()` 里的自动跳条件直接短路。
- **语音自动跳**：`🎤` 以 `{autoAdvance:true}` 调用，是否真跳由 `settings.autoAdvanceChoice` 决定（默认 `false`）。
- **批量按文字匹配**时逐题用 `commands.matchOption()`；按序号时逐题检查 `idx < options.length`，不匹配就跳过。
- **`advance()` 在本页最后一题会翻页**：找 `#btnNext/#divNext/.nextbutton/#ctlNext` 或用文字找“下一页/下一步/下一题/继续答题”，点击后最多等 6 秒，用“题目标题签名”判断页面是否变化，然后重扫、光标归零。
- **`back()` 只在当前页内回退**，跨页不支持。

<a id="d4-9"></a>
### 4.9 自动跳题与并发控制

代码里同时存在多个定时器，靠三个机制避免“连说两句丢题”：

| 机制 | 值 | 作用 |
| --- | --- | --- |
| 选项输入去抖 | 800ms | 面板输入框停止输入后解析一次 |
| `_lockUntil` 锁 | 300～600ms | 刚执行完一步，忽略紧接着的重复提交 |
| 自动跳题定时器 | 650ms | 语音答完后延迟跳题，可被下一次操作取消 |

`apply()` 开头有一段关键逻辑：如果还有未落地的自动跳转（`_timer`），而新意图是 `select`/`text`，就先 `await advance()` 把上一题跳过去，再把新答案落到新题。这就是“连说两句不会错位”的原因。测试 `tests/dom-test.html` 里覆盖了这条路径。

填空题的“停顿自动跳”是另一条链路：只有 `autoAdvanceText !== false` 且检测到**题目输入框**的 `input` 事件（不是面板镜像）时，才在 `max(800, textDelay)` 后前进。

<a id="d4-10"></a>
### 4.10 撤销栈

每次写操作前压一份快照：

```js
{ cursor, type, checks: [bool...], value: selectedIndex | inputValue, batch: 'b<ts>' | null }
```

- 历史上限 200 条（`shift()` 丢最旧）。
- 批量操作共享同一个 `batch` 字符串；`undo()` 会把连续同 `batch` 的快照一起弹出，整段回滚。
- 回滚顺序是“从后往前”，单选/多选先尝试 `click()` 恢复真实交互，不行再 `setChecked()`。

<a id="d4-11"></a>
### 4.11 语音与音频

**识别（通道 A）：**

- `webkitSpeechRecognition`，`continuous + interimResults`，`lang` 来自设置（默认 `zh-CN`）。
- `onend` 后自动重启，退避 `min(1200, 180 * n)` 毫秒；`fatal` 错误（`not-allowed` / `service-not-allowed` / `network` / `audio-capture`）不重启。
- `no-speech` / `aborted` 静默忽略。

**系统听写（通道 B）：** 不在 `asr.js` 里，靠 4.4 的焦点模型把字接进面板输入框。

**音频反馈：**

- 音阶：C 大调 7 个音（523.25～987.77 Hz），超过 7 项按八度上移；正弦波 + 三角波泛音，0.26s 衰减。
- 提示音：成功 780 Hz、错误 220 Hz（`advance` 分支 1040 Hz 目前未使用）。
- `unlock()`：浏览器要求用户手势后才能出声，面板在第一次 `keydown` 时 resume AudioContext。
- TTS：`speechSynthesis`，`rate 1.15`，说话前先 `cancel()`。

<a id="d4-12"></a>
### 4.12 设置与持久化

- 存储键：`chrome.storage.local` 的 `wjx_settings`。
- 读取：`content.js#loadSettings()`，`Object.assign(DEFAULTS, stored)`。
- 写入：`app.saveSettings()`；设置面板每次 `change` 立即写。
- 迁移：`ver < 2` 时把 `autoAdvanceChoice/autoAdvanceText` 置 `false` 并回写 `ver: 2`。
- 设置通过 getter 暴露（`filler.settings`、`dock.settings`），修改后无需重启。

字段见第 7 章。

<a id="d4-13"></a>
### 4.13 错误处理与诊断

- `dock.handleUtterance()` 末尾 `.catch()` 把异常转成红色提示，绝不让 UI 异常影响“跳题”已经完成的状态。
- `_showResult()` 负责 toast、提示音、可选 TTS。
- `_log()` 维护 12 条内存日志，同时输出到控制台；面板可展开查看。
- `_copyDiag()` 生成 `{url, found, sampleIds, html}` JSON；`navigator.clipboard` 失败时退回 `textarea + execCommand('copy')`。
- `background.send()` 对 `chrome.runtime.lastError` 静默吞掉（目标页没有内容脚本是正常情况）。

<a id="d5"></a>
## 5. 指令语法参考

<a id="d5-1"></a>
### 5.1 输入归一化

`text.js`：

- `toHalf()`：全角字母/数字转半角（`Ａ`→`A`，`１`→`1`）。
- `collapse()`：连续空白（含全角空格）压成一个空格并 `trim`。
- `stripPunct()`：去空白+中英文标点+符号，转小写。用于匹配，不用于回显。
- `cnToNumber()`：支持阿拉伯数字、中文数字（含 `十/百/千`、`零/〇/两`、大写 `壹贰…`），如“二十三”→“23”、“一百零五”→“105”。
- `isPureNumber()` / `applyPunctCommands()`：前者判断纯中文数字，后者替换口述标点。

<a id="d5-2"></a>
### 5.2 意图类型

```js
{ kind:'select',  indexes:[2], by:'number'|'multi'|'text'|'other'|'digits', extraText?, text }
{ kind:'batch',   from?, to?, count?, value: {index} | {text}, text }
{ kind:'text',    content, text }
{ kind:'command', name, number?, text }
{ kind:'unknown', text, reason }
{ kind:'empty' }
```

<a id="d5-3"></a>
### 5.3 全局指令

去标点、转小写后**整句**匹配：

| name | 触发词 |
| --- | --- |
| `next` | 下一题 / 下一项 / 下一个 / 下题 / 下一道 / 继续 / 下一步 / next |
| `prev` | 上一题 / 上一项 / 上一个 / 上题 / 上一道 / 回上一题 / back / previous |
| `confirm` | 确认 / 确定 / 好了 / 可以了 / 就这样 / 没问题 / ok / okay |
| `submit` | 提交 / 交卷 / 提交答卷 / 完成问卷 / 结束问卷 / submit |
| `undo` | 撤销 / 撤回 / 退回 / 退一步 / 重来 / undo |
| `clear` | 清空 / 清空重填 / 重填 / 清空这题 / 删除 / 删掉 |
| `skip` | 跳过 / 跳过这题 / 这题不填 / 空 / 空的 / 没填 / 没答 / 没写 / 空白 / 不填 / skip |
| `check` | 检查 / 查漏 / 查一下 / 核对 / 还有几题 / 还有多少 / check |
| `read` | 读题 / 念题 / 重复 / 再说一遍 / 再说一次 / repeat |
| `stop` | 停止 / 停止录入 / 结束 / 暂停 / 收起 / 关闭 / stop |
| `help` | 帮助 / 怎么用 / 指令 / 教我 / help |
| `all` | 全选 / 全部都选 / 全部选上 / 都选 |
| `none` | 全不选 / 都不选 / 取消全选 / 清空选项 |

<a id="d5-4"></a>
### 5.4 选项选择

**单个 token**（整句匹配）：

```text
(选择|选|勾选|点选|点击|答|填|第)*  TOKEN  (个选项|选项|项|个|号|条|题)?
TOKEN = [0-9]{1,2} | [a-h] | [零〇一二两三四五六七八九十百]{1,4}
```

支持：`3`、`三`、`第三项`、`第三个`、`选C`、`甲`（甲、乙、丙、丁、戊、己、庚、辛依次映射 0–7）。

**序号前缀**：`A. 男`、`甲、男`、`1、男`、`1) 男`、`1. 男` 会先去掉前缀再匹配；小数点有保护，`1.5倍` 不会被吃成 `5倍`，`1:30` 也不会被当序号。

**多选连敲**（仅 `checkbox`）：

- `135` → 第 1、3、5 项；`一三五` 同样。
- 整串先尝试当**单个**选项号：这题有第 12 项时，`12` 选第 12 项；没有第 12 项时，按第 1、2 项处理。
- 任一位越界则整串不生效，不会只选一半。
- `radio` / `select` 不拆，`135` 或 `一三五` 在单选题上仍然报“没听懂”。
- 中文数字连写必须先按位拆：`cnToNumber('一三五')` 只会得到 5，不能直接当单个数字。

**多个 token**：按 `,，、;；/ 和 与 及 跟` 切分，去除前缀与单位后逐个解析；任一失败则整体回退。

**“其他”**：`^(选择|选|勾选)?(其他|其它)(.*)$`；找选项文本含“其他/其它”的项，`.*` 作为补充文本。

**选项文字匹配** `matchByText()`：

1. 归一化后整串相等 → 命中；
2. 长度 < 2 不做模糊；
3. 双向前缀：`score = minLen/maxLen + 0.5`；
4. 包含且查询长度 ≥ `max(2, 0.5 * 选项长度)`：`score = 0.4`；
5. 取最高分，≥ 0.5 才命中。

因此“满意”不会误命中“非常满意”（有精确项时优先精确）；“非常符”可以命中“非常符合”。

<a id="d5-5"></a>
### 5.5 批量

```text
^(?:第)?NUM(?:题)?(?:到|至|~|-)(?:第)?NUM题?(?:全部|都|全)?(?:勾选|选)(.+)$
^(?:接下来|接下去|后面|以下|后)(?:的)?NUM题(?:全部|都|全)?(?:勾选|选)(.+)$
NUM = \d{1,3} | [零〇一二两三四五六七八九十百]{1,4}
```

第二个正则的捕获组、第一个正则的第 3 个捕获组是“值”：先尝试 token → `{index}`，否则 `{text}`。

边界：

- 区间必须出现“到/至/~/-”才算批量，所以 `第3题` 仍是 `goto`；
- 区间起止都会用真实题号查找，找不到报“没找到第 N 题”；
- 起止反了会自动交换；
- 单次最多 200 题；
- 只遍历当前页 `questions`。

<a id="d5-6"></a>
### 5.6 跳转

```text
^(?:跳到|跳转|去到|去|到|翻到|第)(?:第)?NUM(?:题|个问题)$
```

必须先按真实题号找；找不到时，若 `1 <= n <= questions.length` 退化为“第 n 项”，否则报错。

<a id="d5-7"></a>
### 5.7 文本与口述标点

- 文本题里，纯中文数字会转成阿拉伯数字（`二十三` → `23`）；“三年级”这种混合内容不动。
- 口述标点（`punctCommands !== false` 时）：

| 说 | 出 | 说 | 出 |
| --- | --- | --- | --- |
| 逗号 | ， | 句号 | 。 |
| 问号 | ？ | 感叹号 | ！ |
| 冒号 | ： | 分号 | ； |
| 顿号 | 、 | 省略号 | …… |
| 破折号 | —— | 换行 / 另起一行 / 回车 | `\n` |
| 空格 / 空一格 | 空格 | 括号 / 左括号 / 右括号 | （） |
| 引号 / 双引号 | “” | 斜杠 / 下划线 / 百分号 | / _ % |
| 加号 / 减号 / 等号 | + - = | | |

<a id="d5-8"></a>
### 5.8 优先级与冲突取舍

1. **全局指令 > 批量 > 跳转 > 选项 > 文本**。
2. 选项文字如果正好是“确认”“跳过”“空”“下一题”，会被指令抢走。需要选它时请用序号/字母，或者改选项文案。
3. `第一题选B` 这类带题号前缀的句子不会被当成选项（`ONE_RE` 整句匹配失败），会落到 `unknown`。
4. 单选收到多个索引时只取第一个；多选才全部点。
5. 纯文本在选择题上不做任何猜测，只提示“这题要选选项”。

<a id="d5-9"></a>
### 5.9 新增一条指令

1. 在 `commands.js` 的 `GLOBALS` 里加 `{name, re}`（注意整句锚定、中文变体）。
2. 在 `filler.js#_command` 的 `switch` 里加分支，返回 `{ok, message, moved?, closeDock?, showHelp?}`。
3. 需要出现在 `?` 面板里的，同步 `helpLines()`。
4. 在 `tests/commands.test.mjs` 里补解析用例；涉及 DOM 的补到 `tests/dom-test.html`。

<a id="d6"></a>
## 6. 页面适配契约

<a id="d6-1"></a>
### 6.1 发现策略优先级

见 4.5。新增策略时：

- 注册到 `discover()` 的 `strategies` 数组，位置越靠前优先级越高；
- 返回“题块容器”，不要返回单个 `input`；
- 用 `innermost()` 去掉嵌套（如果新策略可能产生父子重叠）；
- 保证容器内 `controls().length > 0`。

<a id="d6-2"></a>
### 6.2 题号来源

```js
// 1) 题干开头的数字，如 "1. 你的性别" / "12、..." / "3)"
/^(\d{1,3})\s*[.．、)）]/
// 2) topic 属性（纯数字）
el.getAttribute('topic')
```

两个都拿不到就是 `null`，面板显示“第 N 项”。批量与跳转依赖真实题号，因此新模板最好能提供其中之一。

<a id="d6-3"></a>
### 6.3 按钮识别

- 下一题：`#btnNext`、`#divNext`、`.nextbutton`、`#ctlNext`（且文字不能含“提交/交卷”）；否则文字匹配“下一页/下一步/下一题/继续答题”。
- 提交：`#ctlNext`、`#submit_button`、`#submitbutton`、`.submitbutton`（文字需含“提交/交卷”）；否则文字匹配“提交答卷/提交/交卷”。
- 文字匹配限制长度 ≤ 14，避免命中大段容器文本。

<a id="d6-4"></a>
### 6.4 新增一个站点

1. `manifest.json`：`host_permissions` + `content_scripts.matches` 加域名。
2. `tools/build-release.mjs`：`WANT` 数组同步（发行版会用它重写匹配列表）。
3. `filler.js`：加发现策略 / 题干选择器 / 按钮选择器。
4. `mock/`：按目标站点结构做一份仿真页（至少覆盖单选、多选、下拉、填空、翻页）。
5. `tests/dom-test.html`：加识别数量、题号、点选、批量、撤销的断言。
6. 实测：真实页面走一遍“单题 → 批量 → 翻页 → 查漏 → 撤销”。

<a id="d6-5"></a>
### 6.5 iframe 与同源限制

`content_scripts` 没有开启 `all_frames`，所以只注入顶层文档。问卷被 iframe 嵌入时：

- 跨域 iframe：内容脚本根本进不去；
- 同域 iframe：默认也不注入。

如果将来要支持，需要评估 `all_frames: true` 与面板只在顶层显示的配合（避免每个 frame 一个面板）。

<a id="d6-6"></a>
### 6.6 写 DOM 的兼容性

- 受控组件必须走原生 setter + `input/change`；否则框架的内部 state 不会更新，提交时读到旧值。
- `radio/checkbox` 优先 `label.click()`，因为部分页面把事件绑在 `label` 上。
- `select` 保存了过滤前的 `rawIndex`，因为 `q.options` 过滤掉了“请选择”和 `value === ''` 的占位项。
- 目前不派发 jQuery 专有事件；如果某模板依赖 `jQuery.trigger`，需要补。

<a id="d7"></a>
## 7. 设置项 Schema

存储位置：`chrome.storage.local['wjx_settings']`。

```json
{
  "ver": 2,
  "autoAdvanceChoice": false,
  "autoAdvanceText": false,
  "textDelay": 3000,
  "punctCommands": true,
  "noteScale": true,
  "tts": false,
  "allowSubmit": false,
  "lang": "zh-CN"
}
```

| 字段 | 类型 | 默认 | 作用 | UI |
| --- | --- | --- | --- | --- |
| `ver` | number | 2 | 配置版本，用于迁移 | 无 |
| `autoAdvanceChoice` | boolean | false | `🎤` 语音选完选项后自动跳下一题；键盘不受影响 | 复选框 |
| `autoAdvanceText` | boolean | false | 题目输入框内容停顿后自动跳 | 复选框 |
| `textDelay` | number (ms) | 3000 | 停顿多久跳，UI 以秒显示（1–10，步进 0.5） | 数字框 |
| `punctCommands` | boolean | true | 口述标点替换 | 复选框 |
| `noteScale` | boolean | true | 键盘敲选项播放音阶 | 复选框 |
| `tts` | boolean | false | 用 `speechSynthesis` 念结果 | 复选框 |
| `allowSubmit` | boolean | false | 允许“提交”指令真正点击提交按钮 | 复选框 |
| `lang` | string | `zh-CN` | 语音识别语言 | 暂无 UI |

注意：

- 设置是**浏览器级**的，不按问卷隔离。
- “恢复默认”会把 `app.settings` 整体替换为默认值并立即写回（`ver` 也会回到 2），不做逐项合并。
- 迁移逻辑只处理 `ver < 2`；以后再改默认值，需要升 `ver` 并补迁移分支。

<a id="d8"></a>
## 8. 测试

<a id="d8-1"></a>
### 8.1 单元测试（指令解析）

```bash
node tests/commands.test.mjs
# 通过 60 项，失败 0 项
```

覆盖：

- 中文数字（三、十、二十三、一百零五、阿拉伯数字）；
- 单选：数字 / 中文数字 / “第三项” / 字母 / 选项原文 / 越界；
- 选项前缀：数字、字母序号，且不误伤 `1.5倍`、`1:30` 这类文本；
- 多选：`一和三`、`选A和C`、`全选`、连敲 `135`/`一三五`、`12` 的单个优先与越界；
- “其他 + 内容”；
- 全局指令优先级（下一题、撤销、检查、跳题等）；
- 填空：原样、纯数字转换、“三年级”不转换、口述标点、关闭口述标点；
- 下拉；
- 批量：区间、中文数字、相对题数、`第 5 个`、字母、不误吃“第3题”。

用例写法是纯函数断言，无测试框架：`eq(name, actual, expected)`，失败时打印期望/实际并以非零码退出。

<a id="d8-2"></a>
### 8.2 浏览器 DOM 自测

需要本地服务器（`serve.py` 以仓库父目录为根，所以 URL 带 `/wjx-voice/` 前缀）：

```bash
python tools/serve.py 8123
```

打开 `http://127.0.0.1:8123/wjx-voice/tests/dom-test.html`，期望结果：

```text
自测结果：19 通过 / 0 失败
```

覆盖：识别 19 项、真实题号、5/7 点量表选项数、选项文字去序号、点选、连说两句不错位、跳题、跳过、查漏、填空、中文数字学号、批量 4 题、批量一次撤销、提交按钮识别、进度统计。

> 页面里那次 `fetch('/wjx-voice/tests/dom-result.txt')` 只属于自测页，扩展本身没有任何网络请求。

<a id="d8-3"></a>
### 8.3 手工验收清单

| # | 场景 | 期望 |
| --- | --- | --- |
| 1 | 打开真实问卷 | 面板出现，题数正确，蓝框在第一题 |
| 2 | 敲 `1`–`5` | 对应选项被选中，音阶第几项响第几个音 |
| 3 | 敲完按回车 | 落到下一题，输入框清空 |
| 4 | 空输入按回车 | 跳到下一题，响一声轻提示 |
| 5 | 批量 `第9到20题全选5` | 全部选中，提示跳过数量，光标停在第 21 题 |
| 6 | 撤销 | 整段还原 |
| 7 | 分页问卷最后一题按下一题 | 自动点“下一页”，重新扫描，光标回第一题 |
| 8 | 点页面上另一题 | 面板题号/题干跟着变，蓝框跟过去 |
| 9 | 刷新页面 | 设置保持；答案是否保留由问卷星决定 |
| 10 | 提交 | 默认不点，提示用户自己点 |

<a id="d8-4"></a>
### 8.4 新增测试的建议

- 解析层：优先加到 `commands.test.mjs`，保持纯函数、无 DOM。
- DOM 层：加到 `dom-test.html`，用 `iframe` 加载 `mock/survey.html`，断言最终 `checked` / `input.value`，**不要断言提示文案**（文案易变）。
- 涉及定时器的用例，记得 `clearTimeout(f._timer)`，否则会影响后续断言。

<a id="d9"></a>
## 9. 构建与发布

<a id="d9-1"></a>
### 9.1 `build-release.mjs` 做了什么

```bash
node tools/build-release.mjs <源目录> <输出目录>
```

1. 删除并重建输出目录；
2. 按白名单复制 12 个运行文件（`background.js`、`src/**`、4 个图标），不含 `mock/`、`tests/`、`tools/`、`.bat`；
3. 删除 `options_ui`；
4. 把 `host_permissions` 和 `content_scripts.matches` 重写为四个问卷星域名；
5. **强制**写入 `version: "1.0.2"` 与新的 `description`；
6. 生成 `使用说明.txt`（给最终用户的三分钟说明）。

<a id="d9-2"></a>
### 9.2 版本号同步（重要）

需要同步的版本号有三处，发布前必须一起改（当前都是 `1.0.2`）：

| 位置 | 当前值 |
| --- | --- |
| `manifest.json` | `1.0.2` |
| `tools/build-release.mjs` 的 `m.version`（`使用说明.txt` 跟随它生成） | `1.0.2` |
| `README.md` / Release 标签 | `v1.0.2` |

> 历史上出现过源码 manifest 与发行版不一致（`0.5.1` vs `1.0.1`），发布前对照这张表检查一遍。

更稳的做法是把版本号收敛到一个常量（例如读 `manifest.json`），别在脚本里再写一遍——目前没有这么做，属于已知技术债。

<a id="d9-3"></a>
### 9.3 发布流程

1. 改版本号（三处）并提交。
2. `node tests/commands.test.mjs`（60/0）。
3. `python tools/serve.py 8123` → 打开 DOM 自测（19/0）。
4. 加载开发版，在真实问卷上走一遍 8.3 的手工清单。
5. `node tools/build-release.mjs . ../dist`，检查 `dist/manifest.json`。
6. 用浏览器加载 `dist`，再抽查一题。
7. 压缩为 `wjx-voice-v1.0.2.zip`，记录 SHA-256。
8. GitHub 建 Release（tag `v1.0.2`），附 zip 和更新说明。
9. 小红书发布（文案见附录 A），安装包通过网盘/评论置顶分发。

<a id="d9-4"></a>
### 9.4 发行包内容

```text
manifest.json
background.js
使用说明.txt
src/core/{text,commands,asr,filler}.js
src/content/{dock,content}.js + content.css
icons/icon{16,32,48,128}.png
```

当前构建脚本**不会**把 `README.md` 打进发行包。如果希望解压后就能看到完整说明，需要在 `FILES` 里加一行 `'README.md'`，或者手动拷进去再压缩。

<a id="d9-5"></a>
### 9.5 关于应用商店

项目目前走“开发者模式加载”分发：

- 不需要开发者账号和审核；
- 用户会看到“开发者模式扩展”的提示；
- 无法自动更新，只能手动重新加载。

如果要上 Chrome Web Store / Edge 加载项商店，需要额外准备：商店截图、隐私说明、单一用途说明，并把 `host_permissions` 的合理性解释清楚。

<a id="d10"></a>
## 10. 权限与隐私

<a id="d10-1"></a>
### 10.1 权限清单

| 权限 / 清单项 | 用途 | 是否可省 |
| --- | --- | --- |
| `storage` | 保存设置在 `chrome.storage.local` | 否 |
| `scripting` | 对已打开但未注入的标签页补注入 | 可去掉（代价：装扩展前打开的标签页要手动刷新） |
| `activeTab` | 用户点图标/快捷键时允许向当前标签页注入 | 与 `scripting` 配套 |
| `host_permissions`（4 个问卷星域名） | 内容脚本匹配与注入 | 否 |
| `commands`（快捷键 `Alt+Shift+W`，manifest 项） | 显示/隐藏面板 | 可去掉（还有页面内兜底快捷键） |

没有申请：`tabs`（不需要读 URL）、`webRequest`、`cookies`、`clipboardWrite`（用的是页面里的 `navigator.clipboard`/`execCommand`）、`<all_urls>`。

<a id="d10-2"></a>
### 10.2 数据流

```text
用户键盘 / 麦克风 / Win+H
        │
        ▼
面板输入框 ── commands.parse ── filler.apply ── 当前页面 DOM
        │                                      │
        └──────── settings ← chrome.storage.local（本机）
```

- 没有 `fetch` / `XHR` / `sendBeacon` / `WebSocket`；扩展自身不产生任何出站请求。
- 语音识别：`webkitSpeechRecognition` 由浏览器实现，音频是否上传由浏览器厂商决定（Edge→微软，Chrome→谷歌）。插件拿到的只是识别文本。
- 剪贴板：只在用户点“复制页面结构”时写入，内容可能包含问卷题干，外发前请自行脱敏。
- 问卷答案只存在于当前页面，提交由问卷星自己的逻辑完成。

<a id="d10-3"></a>
### 10.3 安全注意

- 无 `eval` / `new Function` / 远程脚本；MV3 默认 CSP 即可。
- 内容脚本运行在隔离世界，页面脚本无法直接调用 `WJX`。
- 面板所有动态文本用 `textContent` 写入；`innerHTML` 只用于静态模板与 `helpLines()`（常量）。
- 页面高亮 class 名带前缀 `wjx-voice-`，避免与问卷星样式冲突。

<a id="d11"></a>
## 11. 已知限制

**页面结构**

- 只适配已见过的模板（`#divQuestion` 经典结构、`[topic]`、`.field` 等）；问卷星改版后可能需要新增策略。
- 题号依赖“题干开头数字”或 `topic` 属性；两者都没有时，批量/跳转按“第 N 项”退化。
- iframe 嵌入的问卷不支持（未开 `all_frames`）。
- 矩阵题没有专门适配：可能被识别成一道选项异常的题，请手动填写，不要对它用批量。

**题型**

- 排序、滑块、上传识别不到，直接跳过。
- 日期/时间输入被当作普通文本，中文内容不一定能被控件接受。

**交互**

- 跨页只能往后（`advance()` 会点“下一页”），不能自动回上一页。
- 面板输入框是单行，多行填空换行要靠页面输入框或语音“换行”。
- 键盘录入永不自动跳题（设计如此），快速连续录入需要自己按回车。
- `Win + H` 依赖焦点在面板输入框；点了页面别处后需要点回面板。
- 撤销栈在内存里，刷新页面即清空。

**容量**

- 单次批量最多 200 题；撤销历史最多 200 步。

**环境**

- macOS 没有 `Win + H`。
- Chrome 的语音服务在国内常不可用；Edge 更稳。
- 未验证的 Chromium 分支浏览器、未验证的移动端。

**数据**

- 插件不保存草稿；刷新页面后答案能否保留取决于问卷星。
- 提交失败/必答校验不会被绕过。

<a id="d12"></a>
## 12. Roadmap

按优先级排列，供参考（非承诺）：

**P0**

- 矩阵题适配（按行/列拆成子题，避免被当成一道怪题）。
- 跨页“上一题”（点页面“上一页”并重扫）。
- 把版本号收敛到单一来源。

**P1**

- 可选的选择器配置 / 站点适配插件化（不改代码适配新模板）。
- 设置导入导出；快捷键自定义。
- 批量时按“选项文字优先、序号兜底”的可选策略。

**P2**

- 应用商店打包与自动更新。
- 多语言（当前 UI 与指令以中文为主）。
- 录入统计（每题耗时、批量占比），纯本地。

<a id="d13"></a>
## 13. 贡献指南

- **报问题**：附上问卷 URL（可脱敏）、面板显示的题数、`⚙ → 复制页面结构` 的内容、调试日志。
- **提 PR**：
  - 保持零依赖、零构建；不要引入框架或打包器；
  - 新逻辑优先放在 `text.js` / `commands.js`（可测），DOM 相关放 `filler.js`；
  - 补测试：解析加 `commands.test.mjs`，DOM 加 `dom-test.html`；
  - 不要在 `filler.js` 里引用 `chrome.*`。
- **代码风格**：2 空格缩进、单引号、语句结尾分号、IIFE 包裹、`function` 为主（与现有代码一致）；注释用中文，解释“为什么”而不是“是什么”。
- **提交信息**：一句话说明改动 + 影响范围，例如 `feat(batch): 支持“第9到20题都选完全符合”`。

<a id="d14"></a>
## 14. 开发避坑

1. **两份注入清单要同步**：`manifest.json` 的 `content_scripts.js` 与 `background.js` 的 `CONTENT_FILES`，顺序都不能错（`text → commands → asr → filler → dock → content`）。
2. **`scripting.executeScript` 会重复注入**：靠 `window.__WJX_DOCK_READY__` 与 `WJX_PING` 双重保险。
3. **翻页后必须重新 `scan()`**：不能拿旧的 `questions` 比较，否则“页面有没有变化”永远等不到。
4. **`_clickOption` 收的是选项对象**，不是索引；直接 `forEach(this._clickOption)` 会把索引当对象用（代码里有注释提醒）。
5. **受控输入必须用原生 setter**：`el.value = x` 在 React/Vue 上可能只改 DOM 不改 state。
6. **`_mirroring` 不能省**：面板写题目、题目回写面板，没有这个标志会无限回声。
7. **`MutationObserver` 要去抖**：问卷星渲染过程中 DOM 变化非常频繁，500ms 去抖 + 只在“题数变化/当前题消失”时重置光标。
8. **音频要先解锁**：没有用户手势，`AudioContext` 处于 suspended，音阶不会响；第一次 `keydown` 时 `unlock()`。
9. **语音 `onend` 自动重启要有上限**：`fatal` 错误必须停，否则会无限重连。
10. **`build-release` 会删输出目录**：不要指向仓库根或桌面。
11. **诊断 HTML 可能含答卷内容**：对外发送前提醒用户脱敏。
12. **自动跳题默认必须关**：历史上默认开启导致过“键盘敲完自己跳、再点一次跳两题”，`ver: 2` 迁移就是为此加的。
13. **本地仿真的路径写死了**：dev manifest 匹配 `/wjx-voice/*`，`serve.py` 也按目录名拼 URL；仓库文件夹改名后两处都要改。

<a id="d15"></a>
## 15. 许可证与声明

**许可证：** 本仓库目前**尚未声明开源许可证**。发布到 GitHub 前请补一个 `LICENSE` 文件（MIT 或 Apache-2.0 都适合这类小工具），并把本节改成对应说明。

> 在没有许可证的情况下，默认是“保留所有权利”：别人可以看代码，但不能合法地复制、修改、再分发。如果希望别人能自由使用和二次开发，请明确选择 MIT。

**声明：**

- 本项目是第三方工具，与问卷星官方无隶属关系；“问卷星”是其运营方的商标。
- 本项目用于**人工录入**已填写的纸质问卷，不用于自动答题、代填、刷问卷或绕过任何校验。
- 使用者应遵守问卷星的服务条款以及所在机构的科研伦理/数据合规要求。

<a id="appendix-a"></a>
## 附录 A：小红书发布文案

> 以下文案可直接复制到小红书，按需改。**注意平台合规：不要出现“自动答题”“刷问卷”“代填”等字眼**，说清楚是“人工录入加速”。

**标题（任选，≤20 字）：**

1. 录 143 题问卷，我只用了 7 分钟
2. 问卷星录入插件，论文党救星
3. 纸质问卷录进问卷星，手不用离开纸

**正文：**

```text
写论文/做调研的姐妹应该都懂：
一沓纸质问卷已经填好，还要一道道录进问卷星。
点鼠标点到手酸，还容易点错行。

我做了个小插件，把这件事变简单了👇

⌨️ 敲数字就选答案
看着纸卷敲 1/2/3/4/5，答案自动落到当前题；
敲完按回车，下一题。键盘录入不会自己乱跳。

🎤 也可以直接说
按 Win+H 念“三”“男”“本科”，
或者点面板上的麦克风说话。

🎵 哆来咪确认
第几项就响第几个音，眼睛不用离开纸卷。

⚡ 一段题一次填完
说“第9到20题全选5”，12 道量表题一次搞定；
填错说“撤销”，整段退回。

🔍 录完查漏
说“检查”，直接告诉你还有哪几题没填。

✅ 安全
提交永远要你自己点；
插件不联网、不上传答案，设置只存本机。

💻 适用
电脑 Edge / Chrome（114+），
问卷星答题页（wjx.cn 等）。
矩阵、排序、滑块、上传题暂不支持。

📦 安装
解压 → 浏览器扩展页开“开发者模式” →
“加载解压缩的扩展” → 选文件夹。
（不是问卷星官方插件，是第三方小工具）

获取方式：【评论区置顶 / 主页】
有问题把面板里的“复制页面结构”发我，我尽量适配。
```

**标签：**

`#问卷星 #毕业论文 #论文问卷 #问卷录入 #效率工具 #浏览器插件 #科研工具 #数据录入 #Edge插件 #Chrome插件 #研究生日常`

**配图建议（5 张）：**

1. 封面：纸质问卷 + 电脑面板同框，大字“143 题 7 分钟”。
2. 面板特写（第 126 题 / 蓝框 / 音阶说明）。
3. 批量指令前后对比（第 9–20 题一次填完）。
4. 设置页（默认不自动提交）。
5. 安装三步截图（扩展页 → 开发者模式 → 加载文件夹）。

<a id="appendix-b"></a>
## 附录 B：发布前检查清单

- [ ] 三处版本号统一为 `1.0.2`（源码 `manifest.json`、`build-release.mjs`、README/Release 标签）。
- [ ] `node tests/commands.test.mjs` → 60 通过 / 0 失败。
- [ ] DOM 自测 → 19 通过 / 0 失败。
- [ ] 真实问卷手工验收（8.3 十条）。
- [ ] 构建发行版，并在干净浏览器配置里加载 `dist` 抽查。
- [ ] 压缩包命名、SHA-256 记录。
- [ ] README 里的域名、版本、链接都是最新。
- [ ] 补 `LICENSE`（当前未声明）。
- [ ] GitHub Release 说明写清楚“开发者模式安装”和“不支持矩阵/排序/滑块/上传”。
- [ ] 小红书文案不含“自动答题/刷问卷/代填”等表述。
- [ ] 安装包里的 `使用说明.txt` 与新版本一致。

---

<p align="center"><sub>问卷星语音录入助手 · 开发者文档 · v1.0.2</sub></p>

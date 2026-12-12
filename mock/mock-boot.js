/* 仿真页启动器
 * - 用 http:// 打开时：由扩展的内容脚本自动注入面板，这里什么都不做
 * - 用 chrome-extension://<扩展ID>/mock/survey.html 打开时：内容脚本不会注入，
 *   这里手动按顺序加载同一套代码，效果和真页面完全一样，且不需要本地服务器
 */
(function () {
  var p = location.protocol;
  if (p !== 'chrome-extension:' && p !== 'extension:') return;

  var files = [
    '../src/core/text.js',
    '../src/core/commands.js',
    '../src/core/asr.js',
    '../src/core/filler.js',
    '../src/content/dock.js',
    '../src/content/content.js'
  ];

  files.forEach(function (f) {
    var s = document.createElement('script');
    s.src = f;
    s.async = false; // 保证按顺序执行
    document.head.appendChild(s);
  });
})();

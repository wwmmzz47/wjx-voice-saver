(function () {
  var LIKERT5 = ['完全不符合', '不太符合', '一般', '比较符合', '完全符合'];
  var LIKERT7 = ['从来没有', '几乎没有', '经常没有', '不确定', '偶尔', '经常', '总是'];

  var QUESTIONS = [
    { n: '', type: 'text', title: '学号' },
    { n: '1', type: 'radio', title: '平时主要照顾你生活和学习的人是',
      opts: ['父亲', '母亲', '父亲和母亲', '外祖父母或祖父母', '其他监护人'] },
    { n: '2', type: 'radio', title: '你的性别', opts: ['男', '女'] },
    { n: '3', type: 'radio', title: '你所在的年级',
      opts: ['7年级', '8年级', '9年级', '高一', '高二', '高三', '职一', '职二', '职三'] },
    { n: '4', type: 'radio', title: '你的家庭所在地：', opts: ['城市', '乡镇', '农村'] },
    { n: '5', type: 'radio', title: '你的家庭经济状况属于以下哪一类？',
      opts: ['低收入', '中低收入', '中高收入', '高收入'] },
    { n: '6', type: 'radio', title: '你父亲的最高学历',
      opts: ['初中及以下', '高中/中专', '大专', '本科', '硕士及以上'] },
    { n: '7', type: 'radio', title: '你母亲的最高学历',
      opts: ['初中及以下', '高中/中专', '大专', '本科', '硕士及以上'] },
    { n: '8', type: 'radio', title: '你的家庭结构是？',
      opts: ['核心家庭（父母和未婚子女）', '单亲家庭', '重组家庭', '联合家庭（三代以上）', '其他'] },
    { n: '9',  type: 'radio', title: '父母能够理解我对电子产品的兴趣。', opts: LIKERT5 },
    { n: '10', type: 'radio', title: '父母会肯定我在使用电子产品过程中表现出的积极想法和努力。', opts: LIKERT5 },
    { n: '11', type: 'radio', title: '即使父母不喜欢我喜欢的电子产品内容，也会尊重我的喜好。', opts: LIKERT5 },
    { n: '12', type: 'radio', title: '当我聊电子产品相关的事情时，父母会试着理解我的感受。', opts: LIKERT5 },
    { n: '126', type: 'radio', title: '早晨一起床，我就乐意去学习。', opts: LIKERT7 },
    { n: '127', type: 'radio', title: '学习时，我感到精力充沛。', opts: LIKERT7 },
    { n: '128', type: 'radio', title: '即使学习不顺利，我也毫不气馁，能够坚持不懈。', opts: LIKERT7 },
    { n: '129', type: 'radio', title: '我能持续学习很长时间，中间不需要休息。', opts: LIKERT7 },
    { n: '142', type: 'radio', title: '全身心投入学习时，我感到很快乐。', opts: LIKERT7 },
    { n: '143', type: 'textarea', title: '关于父母在你使用电子产品过程中的做法，你还有什么想补充的经历、看法或建议？' }
  ];

  var host = document.getElementById('divQuestion');
  var html = [];
  QUESTIONS.forEach(function (q, i) {
    var id = 'div' + (i + 1);
    var name = 'q' + (i + 1);
    html.push('<div class="field ui-field-contain" id="' + id + '" topic="' + (i + 1) + '">');
    html.push('  <div class="field-label"><span class="req">*</span>' +
      (q.n ? q.n + '. ' : '') + q.title + '</div>');
    if (q.type === 'text') {
      html.push('  <input type="text" name="' + name + '">');
    } else if (q.type === 'textarea') {
      html.push('  <textarea name="' + name + '"></textarea>');
    } else {
      html.push('  <div class="ui-controlgroup"><div class="ui-controlgroup-controls">');
      q.opts.forEach(function (o, k) {
        html.push('    <div class="ui-radio"><label><input type="radio" name="' + name + '" value="' + k + '"><span>' + o + '</span></label></div>');
      });
      html.push('  </div></div>');
    }
    html.push('</div>');
  });
  host.innerHTML = html.join('\n');

  document.getElementById('ctlNext').addEventListener('click', function () {
    host.classList.add('hidden');
    document.querySelector('.submitbar').classList.add('hidden');
    document.getElementById('done').classList.remove('hidden');
  });
})();

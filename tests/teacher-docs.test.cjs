// 給老師看的文件要和系統的實際行為一致；改了流程卻忘了改教案時，這裡會擋下來。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const CourseScenarios = require('../course-scenarios.js');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const catalog = { window: {} };
vm.runInNewContext(read('lesson-labels.js'), catalog);
vm.runInNewContext(read('lesson-assessments.js'), catalog);
const context = { location: { pathname: '/' }, document: undefined, console };
context.window = { LessonLabels: catalog.window.LessonLabels, LessonAssessments: catalog.window.LessonAssessments, CourseScenarios, LessonRoute: { start() {} } };
vm.createContext(context);
for (const file of ['block-program-tasks.js', 'block-studio.js', 'block-program.js', 'lesson-routes.js']) vm.runInContext(read(file), context);
const { LessonRoutes: routes } = context.window;
const plans = { 7: read('LESSON_PLAN_GRADE_7.md'), 8: read('LESSON_PLAN_GRADE_8.md') };
const unit = (grade, lesson) => plans[grade].split(/^### 第 \d 課.*$/m)[lesson].split(/^## /m)[0];
const at = (page, anchor) => routes[page].findIndex(step => (step.anchors || []).some(item => (item.up || item) === anchor));

test('teacher documents do not describe behaviour the site no longer has', () => {
  const pages = ['README.md', 'LESSON_PLAN_GRADE_7.md', 'LESSON_PLAN_GRADE_8.md', 'CURRICULUM_ALIGNMENT.md', 'STUDENT_RECORDS.md', 'COURSE_CONTENT_ANALYSIS.md', 'teacher-resources.html', 'guide.html', 'student-records.html', 'student-record-g7-05.html', 'curriculum-alignment.html', 'lesson-plan-grade-7.html', 'lesson-plan-grade-8.html', '1150700.html', 'pythonlab/README.md'];
  const outdated = /重新整理會從第一步|不保存姓名|勾完這一步|可勾選完成標準|僅七年級第 1、2 課|依序開放、全部必做|都完成後，才?會?開放三星|不形成通關門檻|進階學生(再|建立)|選做自訂積木|頁末自訂積木呼叫順序|整行換成上面產生的那一行。<\/li>\s*<li>[^<]*const endpoint = ''/;
  for (const page of pages) assert.doesNotMatch(read(page), outdated, page);
});

test('teacher files and the demo view use the same course and lesson names as the students see', () => {
  const { active } = require('../course-scenarios.js');
  const oldNames = /星際防禦工程師|星際陣列指揮官|擴張型螺旋力場|終極曼陀羅陣|星際防禦網|基礎防禦單元|星艦資料庫|星際通訊|能源庫存分析|招募先遣隊|武器庫洗牌|星際爭霸戰|防禦系統工程師|首席指揮官/;
  const numerals = { 7: '七', 8: '八' };
  for (const grade of [7, 8]) {
    const course = read(`1150${grade}00.html`).match(/<h1>([^<]+)<\/h1>/)[1];
    assert.equal(active.grades[grade].name, course, '示範模式的課名');
    assert.ok(plans[grade].startsWith(`# ${numerals[grade]}年級教案：${course}\n`), '教案的課名');
    for (const file of ['CURRICULUM_ALIGNMENT.md', 'README.md']) assert.match(read(file), new RegExp(`^## ${numerals[grade]}年級(課程)?：${course}$`, 'm'), file);
    for (let lesson = 1; lesson <= 6; lesson++) {
      const { title } = require(`../modules/g${grade}-0${lesson}.json`);
      // 示範模式的標題讀情境設定；和課名不同時，老師投影會看到另一個名字。
      assert.equal(active.grades[grade].cards[lesson - 1].title, title, `${grade} 年級第 ${lesson} 課示範標題`);
      assert.ok(plans[grade].includes(`### 第 ${lesson} 課｜${title}\n`), `${grade} 年級第 ${lesson} 課教案標題`);
      assert.ok(plans[grade].includes(`(teaching-note-g${grade}-0${lesson}.html)`), '教案要能點到上課稿');
      assert.ok(read('STUDENT_RECORDS.md').split(`## ${numerals[grade]}年級\n`)[1].includes(`### 第 ${lesson} 課｜${title}\n`), '紀錄表標題');
      assert.ok(read('CURRICULUM_ALIGNMENT.md').includes(`[${lesson} ${title}](1150${grade}0${lesson}.html)`), '課綱對照標題');
    }
  }
  // 2026/11/10 的分享簡報保留當時的名稱，並在備註說明。單元頁裡的活動素材（例如裝備、艙房能源）仍是現行內容，只核對上面的標題。
  const skip = /^(AGENTS\.md|1150[78]0[1-6]\.html)$/;
  for (const file of fs.readdirSync(root).filter(name => /\.(md|html|js|json)$/.test(name) && !skip.test(name))) assert.doesNotMatch(read(file), oldNames, file);
  for (const folder of ['modules', 'teaching-notes']) for (const file of fs.readdirSync(path.join(root, folder))) assert.doesNotMatch(read(`${folder}/${file}`), oldNames, file);
});

test('grade 7 custom blocks are something everyone tries but nobody is graded on', () => {
  for (const lesson of [5, 6]) {
    // 系統的積木實作要求建立函式，教案就要寫明全班都做、但不列入達標。
    assert.ok(routes[`115070${lesson}.html`].some(step => /建立「.+」函式/.test(step.todo || '')), `第 ${lesson} 課`);
    assert.match(unit(7, lesson), /自訂積木/);
    assert.match(unit(7, lesson), /不列入(七年級)?達標/);
  }
  assert.match(read('CURRICULUM_ALIGNMENT.md'), /資 P-IV-4 .*七年級第 5、6 課為提前體驗，不列入達標/);
});

test('the plans describe activities in the order students meet them', () => {
  assert.ok(at('1150706.html', '#curriculum-lab') < at('1150706.html', '#block-program'));
  const six = unit(7, 6);
  assert.ok(six.indexOf('兩題資料分析') < six.indexOf('按綠旗就能執行'), '七年級第 6 課先分析資料，再排程式');
  // 呼叫順序的排列活動不在學生路線，教案要寫明只在教師示範出現。
  assert.equal(at('1150806.html', '#curriculum-lab'), -1);
  assert.match(unit(8, 6), /只在教師示範/);
});

test('the guide page covers browser, privacy, AI, licence and contact, and every page people start from links to it', () => {
  const page = read('guide.html'), text = page.replace(/<style[\s\S]*?<\/style>/, '').replace(/<[^>]+>/g, '');
  for (const id of ['start', 'browser', 'privacy', 'ai', 'license', 'report']) assert.match(page, new RegExp(`<section id="${id}" class="teacher-step`));
  assert.match(text, /最新版的 Google Chrome/); assert.match(text, /這個網站不使用 AI/); assert.match(text, /只存在學生自己的瀏覽器/);
  assert.match(page, /creativecommons\.org\/licenses\/by\/4\.0/); assert.match(page, /mailto:suyungsheng@mail\.qfm\.kh\.edu\.tw/);
  for (const file of ['index.html', '1150700.html', '1150800.html', 'teacher-resources.html', 'codegame/index.html', 'pythonlab/index.html', '404.html']) assert.match(read(file), /guide\.html/, file);
  for (const file of ['LICENSE', 'LICENSE-CONTENT.md']) assert.ok(fs.existsSync(path.join(root, file)), file);
  // 隱私說明列出的外部服務要和程式一致：任何頁面都不能偷偷多連到別的地方（早期試作頁除外）。
  const allowed = /^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net\/pyodide)/;
  const pages = [...fs.readdirSync(root).filter(file => file.endsWith('.html') && file !== '1150702-blockly-trial.html'), 'codegame/index.html', 'pythonlab/index.html'];
  for (const file of pages) for (const [, url] of read(file).matchAll(/(?:<(?:script|img|iframe|source)[^>]+src=|<link[^>]+rel="(?:stylesheet|preconnect)"[^>]+href=|@import url\()["']?(https?:[^"')]+)/g)) assert.match(url, allowed, `${file} ${url}`);
});

test('the Scratch account guide is reachable, shows one step at a time and never tells teachers to type real names', () => {
  const page = read('scratch_educators.html'), images = [...page.matchAll(/<img src="(imgs\/scratch-educators\/[^"]+)"[^>]* alt="([^"]+)"/g)];
  assert.match(read('teacher-resources.html'), /href="scratch_educators\.html#apply"/);
  assert.equal((page.match(/<section id="[a-z]+" class="teacher-step /g) || []).length, 8);
  assert.deepEqual(images.map(([, file]) => path.basename(file)).sort(), fs.readdirSync(path.join(root, 'imgs/scratch-educators')).sort());
  assert.equal(new Set(images.map(([, , alt]) => alt)).size, images.length, '每張圖的說明要不一樣');
  assert.match(page, /<strong>帳號,密碼<\/strong>/); assert.match(page, /不要放學生的姓名/);
  assert.doesNotMatch(page, /帳號與姓名/);
});

test('the class guide on the teacher page names buttons that really exist', () => {
  const page = read('teacher-resources.html');
  const guide = page.match(/<section id="class-guide"[\s\S]*?(?=<section id="more")/)?.[0];
  assert.ok(guide);
  assert.equal((guide.match(/<h3>/g) || []).length, 5, '上課前、開始上課、上課中、離堂任務、下課前');
  const system = ['course-energy.js', 'progress-file.js', 'learning-guides.js', 'lesson-route.js', 'block-program.js', 'explain-task.js', 'adaptive-practice.js', 'lesson-proofs.js', 'pythonlab/app.js', 'scripts/build-lesson-plans.cjs', 'teacher-resources.html'].map(read).join('\n').replace(guide, '');
  const speech = new Set(['我以為會怎樣，實際怎樣']); // 學生要說的話，不是畫面上的字。
  const names = [...guide.replace(/<[^>]+>/g, '').matchAll(/「([^」]+)」/g)].map(([, name]) => name).filter(name => !speech.has(name));
  assert.ok(names.length > 15);
  for (const name of names) assert.ok(system.includes(name), `系統裡找不到「${name}」`);
  assert.match(guide, /unforte-progress/);
});

test('grade 8 lesson 3 collects the program every student has to build', () => {
  assert.ok(at('1150803.html', '#block-program') > 0 || routes['1150803.html'].some(step => /總和與平均/.test(step.title)));
  assert.ok(require('../modules/g8-03.json').evidence.some(item => /積木程式/.test(item)));
  assert.match(unit(8, 3), /採證重點\*\*：學生組裝的加總與平均程式/);
  assert.doesNotMatch(plans[7] + plans[8] + read('CURRICULUM_ALIGNMENT.md'), /頁末/);
});

test('the teacher page explains the homework, the demo switch, both sessions and what to keep', () => {
  const page = read('teacher-resources.html');
  const guide = page.match(/<section id="class-guide"[\s\S]*?(?=<section id="more")/)[0];
  assert.match(guide, /複製本課紀錄與要求/);
  assert.match(page.match(/<header[\s\S]*?<\/header>/)[0], /<button[^>]*data-demo-toggle[^>]*>開啟教師示範模式<\/button>/, '示範開關在頁首，任何分類都看得到');
  assert.doesNotMatch(guide, /<a href="#teacher-demo">/, '不能只捲到頁尾');
  assert.match(guide, /合併兩節完成證明/);
  assert.match(guide, /檢查說明/);
  assert.match(guide, /檢查了幾次才通過/);
  // 直接上第二節時，大多數課先複習流程圖；說明列出的兩課要和路線一致。
  const second = lesson => routes[`${lesson}.html`].find(step => step.period === 2);
  assert.match(second('1150701').title, /資訊使用判斷/);
  assert.match(second('1150803').title, /能源加總模擬器/);
  // 選單寫「教材」就要真的有檔案可以下載。
  const files = [...page.matchAll(/href="([^"]+)" download/g)].map(match => match[1]);
  assert.deepEqual(files, ['11507.zip', '11508.zip', '1150806-demo.sb3']);
  for (const file of files) assert.ok(fs.existsSync(path.join(root, file)), file);
});

test('students do not meet the teacher link in the homepage header', () => {
  const home = read('index.html');
  assert.doesNotMatch(home.match(/<header[\s\S]*?<\/header>/)[0], /teacher-resources/);
  assert.match(home.match(/<footer[\s\S]*?<\/footer>/)[0], /href="teacher-resources\.html"/);
  assert.doesNotMatch(read('README.md'), /每個單元頁上方有「教師備課/);
});

test('the teacher page shows one category and one step at a time, like the lessons', () => {
  const page = read('teacher-resources.html');
  const tabs = [...page.match(/<nav class="teacher-tabs"[\s\S]*?<\/nav>/)[0].matchAll(/href="#([\w-]+)"/g)].map(match => match[1]);
  assert.deepEqual(tabs, ['first-time', 'prepare', 'class', 'more']);
  for (const id of tabs) assert.match(page, new RegExp(`<section id="${id}" class="teacher-panel"`));
  // 每個階段最多 4 件事；選用和看情況的項目先收起來。
  const steps = page.match(/<section id="class-guide"[\s\S]*?(?=<section id="more")/)[0].split('class="teacher-step ').slice(1);
  assert.equal(steps.length, 5);
  for (const step of steps) assert.ok((step.match(/<ol class="teacher-todo">([\s\S]*?)<\/ol>/)[1].match(/<li>/g) || []).length <= 4);
});

test('teaching notes fit two 45-minute periods, stay short and never print the answers', () => {
  const notes = fs.readdirSync(path.join(root, 'teaching-notes')).filter(name => name.endsWith('.json'));
  assert.equal(notes.length, 12, '12 課都要有上課稿');
  for (const name of notes) {
    const note = JSON.parse(read(`teaching-notes/${name}`)), id = name.replace('.json', '');
    for (const period of ['第一節', '第二節']) assert.equal(note.steps.filter(step => step.group.startsWith(period)).reduce((sum, step) => sum + step.minutes, 0), 45, `${id} ${period}`);
    for (const step of note.steps) {
      assert.ok(step.do.length <= 3, `${id}「${step.name}」一次最多三件事`);
      for (const line of [...step.do, ...(step.paste ? [step.paste] : []), ...(step.say || []), ...(step.ask || [])]) assert.ok(line.replace(/<\/?mark>/g, '').length <= 60, `${id}：句子太長「${line}」`);
    }
    const html = read(`teaching-note-${id}.html`);
    assert.doesNotMatch(html, /正確答案|標準答案|答案是/);
    assert.match(read('teacher-resources.html'), new RegExp(`href="teaching-note-${id}\\.html"`));
    // 稿子裡用黃色標出的按鈕，要在系統裡找得到。
    const lesson = read(`1150${id[1]}0${id[4]}.html`);
    const scripts = [...lesson.matchAll(/<script[^>]*src="([\w.-]+\.js)"/g)].map(match => match[1]).filter(file => !/^(react|lucide|blockly)-/.test(file));
    const system = [lesson, ...['course-energy.js', ...scripts].map(read)].join('\n')
      .replace(/\\u([0-9a-fA-F]{4})/g, (_, code) => String.fromCharCode(parseInt(code, 16)));
    for (const [, button] of html.matchAll(/<mark>「([^」]+)」<\/mark>/g)) assert.ok(system.includes(button), `${id}：系統裡找不到「${button}」`);
  }
});

test('programs are handed in while the copy button is still on screen', () => {
  // 複製程式的按鈕只在積木實作那一步，等到離堂才提醒就來不及了。
  for (const name of fs.readdirSync(path.join(root, 'teaching-notes'))) {
    const id = name.replace('.json', ''), { steps } = JSON.parse(read(`teaching-notes/${name}`));
    const evidence = require(`../modules/${id}.json`).evidence.join('、'), paste = steps.findIndex(step => step.paste);
    if (!/積木程式|測試|重測|驗證|洗牌紀錄/.test(evidence)) { assert.equal(paste, -1, id); continue; }
    assert.ok(paste > 0 && paste < steps.findIndex(step => step.name === '進階挑戰'), `${id} 沒有在實作時提醒交程式`);
    for (const step of steps.filter(step => step.paste)) {
      assert.match(step.paste, /比對通過後.*「複製試跑紀錄」.*貼到作業.*下一步/, id);
      const order = step.do.join('');
      assert.match(order, /「比對檢查」/, id);
      if (order.includes('「執行本組」')) assert.ok(order.indexOf('「執行本組」') < order.lastIndexOf('「比對檢查」'), `${id}：先執行，再比對`);
    }
    assert.match(steps.find(step => step.name === '離堂任務').do.join(''), /確認試跑紀錄已經貼在作業裡/, id);
  }
  const guide = read('teacher-resources.html').split('class="teacher-step ');
  const at = name => guide.findIndex(step => step.includes(`data-step="${name}"`));
  assert.match(guide[at('上課中')], /「比對檢查」[\s\S]*「複製試跑紀錄」/);
  // 老師只需要記一個按鈕，舊名稱不能留在任何文件裡。
  for (const file of ['teacher-resources.html', 'STUDENT_RECORDS.md', 'LESSON_PLAN_GRADE_7.md', 'LESSON_PLAN_GRADE_8.md', 'block-program.js', ...fs.readdirSync(path.join(root, 'teaching-notes')).map(name => `teaching-notes/${name}`)]) assert.doesNotMatch(read(file), /複製多組試跑紀錄|複製程式與結果/, file);
});

test('the start buttons of both grades stay readable', () => {
  // 八年級的主色不能蓋到白底的「開始第二節」，不然會變成深色字配深色底。
  assert.match(read('site-theme.css'), /\.site-course--g8 \.learning-guide__start:not\(\.learning-guide__start--second\) \{ background/);
});

test('the teaching notes say when to fill in each part of the record sheet', () => {
  // 紀錄表的每一格，上課稿都要有一步叫學生寫；這一步學生畫面上也要真的做得到。
  const writing = {
    'g7-01': ['積木大考驗', '資訊判斷'], 'g7-02': ['循序', '選擇', '重複', '三種合起來'], 'g7-03': ['試畫三角形', '五邊形和新圖形', '找出規律', '一支程式畫全部'],
    'g7-04': ['畫自己的螺旋'], 'g7-05': ['猜總邊數', '做印章'], 'g7-06': ['再練一題', '測試三組'],
    'g8-01': ['整理清單', '寫搜尋程式'], 'g8-02': ['播放歌曲', '錄音能不能用'], 'g8-03': ['加總模擬器'],
    'g8-04': ['抽第一個人', '寫抽籤程式'], 'g8-05': ['換不換', '寫排序程式'], 'g8-06': ['誰做什麼事', '組裝和測試']
  };
  for (const [id, names] of Object.entries(writing)) {
    const { steps } = JSON.parse(read(`teaching-notes/${id}.json`));
    for (const name of names) {
      const step = steps.find(item => item.name === name);
      assert.ok(step, `${id} 找不到「${name}」`);
      assert.match(step.do.join(''), /紀錄表|追蹤表|紀錄」<\/mark>，貼到作業/, `${id}「${name}」沒有叫學生寫紀錄`);
    }
  }
  // 這兩處的數字只在網頁上用，紀錄表沒有對應的格子。
  for (const [id, name] of [['g7-04', '猜第幾段'], ['g8-03', '一圈一圈跑']]) {
    assert.match(JSON.parse(read(`teaching-notes/${id}.json`)).steps.find(item => item.name === name).do.join(''), /紙上/);
  }
});

test('every lesson plan describes the warm-up and both periods of hands-on work', () => {
  for (const grade of [7, 8]) {
    const plan = read(`LESSON_PLAN_GRADE_${grade}.md`);
    for (let lesson = 1; lesson <= 6; lesson++) {
      const body = plan.split(`### 第 ${lesson} 課`)[1].split('\n### ')[0], name = `${grade} 年級第 ${lesson} 課`;
      for (const label of ['目標', '引導活動', '實作與檢核', '課綱對應', '採證重點']) assert.ok(body.includes(`**${label}**：`), `${name}缺少「${label}」`);
      assert.match(body.match(/\*\*實作與檢核\*\*：(.*)/)[1], /^第一節.*。第二節/, `${name}的「實作與檢核」要寫兩節各做什麼`);
      // 教案和課綱對照列的代碼要一樣；教案另外說明「不列為」的代碼不算。
      const codes = text => [...new Set([...text.replace(/；資 H-IV-4 不列為[^。；]*/, '').matchAll(/(資|運) ([A-Za-z]-IV-)(\d(?:／\d)*)/g)].flatMap(([, kind, stem, numbers]) => numbers.split('／').map(number => kind + stem + number)))].sort();
      const row = read('CURRICULUM_ALIGNMENT.md').split('\n').find(line => line.includes(`](1150${grade}0${lesson}.html)`) && line.startsWith('| ['));
      assert.deepEqual(codes(body.match(/\*\*課綱對應\*\*：(.*)/)[1]), codes(row.split('|').slice(2, 4).join('|')), name);
    }
  }
});

test('the developer guides only name files that exist, and a new lesson copies the current script list', () => {
  const guide = read('UNIT_AUTHORING_GUIDE.md'), sample = guide.slice(guide.indexOf('```html')).split('```')[1];
  const files = text => [...text.matchAll(/<(?:script src|link rel="stylesheet" href)="([^":]+)"/g)].map(([, file]) => file);
  assert.deepEqual(files(sample), files(read('1150704.html')));
  for (const doc of ['README.md', 'DEVELOPMENT.md', 'UNIT_AUTHORING_GUIDE.md', 'codegame/README.md', 'pythonlab/README.md']) {
    for (const [, file] of read(doc).matchAll(/`((?:tests|scripts|codegame|pythonlab)\/[\w./-]+\.\w+)`/g)) {
      const near = [file, path.posix.join(path.posix.dirname(doc), file)];
      assert.ok(near.some(name => fs.existsSync(path.join(root, name))), `${doc} 提到不存在的檔案：${file}`);
    }
  }
});

test('every teaching note says where to ask for the answers, and shows no raw tags', () => {
  for (const file of fs.readdirSync(root).filter(name => /^teaching-note-g[78]-0\d\.html$/.test(name))) {
    assert.match(read(file), /<a href="mailto:suyungsheng@mail\.qfm\.kh\.edu\.tw">suyungsheng@mail\.qfm\.kh\.edu\.tw<\/a> 索取/, file);
    assert.doesNotMatch(read(file), /&lt;\/?[a-z]|課程管理老師/, `${file} 出現沒處理的標籤或外校老師不認識的稱呼`);
  }
});

test('one destination has one name, and answering always uses the same button name', () => {
  const pages = fs.readdirSync(root).filter(name => name.endsWith('.html') && name !== '1150702-blockly-trial.html').concat('codegame/index.html');
  const text = html => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  for (const page of pages) {
    const html = read(page);
    for (const [, attrs, inner] of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)) {
      const href = attrs.match(/href="([^"]+)"/)?.[1] || '', name = text(inner), direction = attrs.match(/data-course-direction="(\w+)"/)?.[1];
      if (/^(\.\.\/)?index\.html$/.test(href)) assert.match(name, /^(← |回到)?課程首頁$/, `${page} 回首頁的名稱：${name}`);
      else if (direction === 'next') assert.match(name, /^下一課( →)?$/, `${page}：${name}`);
      else if (direction === 'previous') assert.match(name, /^(← )?上一課$/, `${page}：${name}`);
      else if (direction === 'outline') assert.match(name, /^(← )?課程總覽$/, `${page}：${name}`);
      else if (/^teacher-resources\.html$/.test(href)) assert.match(name, /^(← )?教師備課( →)?$/, `${page}：${name}`);
    }
    if (/^1150[78]0[1-6]/.test(page)) for (const [, inner] of html.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)) assert.doesNotMatch(text(inner), /^驗證|單元/, `${page} 的按鈕：${text(inner)}`);
  }
  assert.doesNotMatch(read('lesson-routes.js') + read('lesson-route.js') + read('list-lesson.jsx'), /[上下]一單元|「驗證|任務儀表板|任務首頁/);
  const answers = pages.filter(page => /^1150[78]0[1-6]/.test(page)).concat('curriculum-labs.js', 'lesson-routes.js', 'lesson-route.js', 'lesson-labels.js', 'list-lesson.jsx');
  for (const file of answers) assert.doesNotMatch(read(file), /[>「'"]\s*(核對(總轉角|預測|平均|兩個預測)|檢查(順序|預測|兩題|三題|判斷|牌數|停止條件))/, `${file} 的作答按鈕一律叫「檢查答案」`);
});

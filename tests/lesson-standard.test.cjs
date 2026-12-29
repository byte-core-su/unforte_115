// 12 課的共同標準：任選一課測試，流程、要求與畫面元件都和其他課相同。
// 標準的文字說明在 UNIT_AUTHORING_GUIDE.md「12 課共同標準」。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const CourseScenarios = require('../course-scenarios.js');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const pages = [7, 8].flatMap(grade => [1, 2, 3, 4, 5, 6].map(lesson => `1150${grade}0${lesson}.html`));
const catalog = { window: {} };
vm.runInNewContext(read('lesson-labels.js'), catalog);
vm.runInNewContext(read('lesson-assessments.js'), catalog);
const context = { location: { pathname: '/' }, document: undefined, console };
context.window = { LessonLabels: catalog.window.LessonLabels, LessonAssessments: catalog.window.LessonAssessments, CourseScenarios, LessonRoute: { start() {} } };
vm.createContext(context);
for (const file of ['block-program-tasks.js', 'block-studio.js', 'block-program.js', 'lesson-routes.js']) vm.runInContext(read(file), context);
const { LessonRoutes: routes, BlockProgramTasks: tasks } = context.window;
const plain = value => JSON.parse(JSON.stringify(value));
const every = check => { for (const page of pages) check(page, routes[page]); };

test('every lesson runs the same four stages in the same order, starting from the same intro', () => {
  every((page, steps) => {
    assert.deepEqual(plain(steps[0]), plain(routes[pages[0]][0]), `${page} 的起點`);
    const stages = steps.slice(1).map(step => step.stageName);
    assert.deepEqual([...new Set(stages)], ['探索', '實作', '挑戰', '離堂'], page);
    assert.deepEqual(steps.map(step => step.stage), steps.map(step => step.stage).sort((a, b) => a - b), `${page} 的階段不可以來回`);
    assert.equal(stages.filter(name => name === '離堂').length, 1, page);
    assert.ok(steps.length - 1 >= 4 && steps.length - 1 <= 6, `${page} 有 ${steps.length - 1} 步`);
    assert.deepEqual([...new Set(steps.map(step => step.period))], [1, 2], `${page} 分成兩節`);
  });
});

test('no step can be skipped, and every step has the same kind of guidance and a real check', () => {
  every((page, steps) => {
    for (const step of steps.slice(1)) {
      const where = `${page}／${step.title}`;
      assert.ok(!step.optional && !step.link && !step.questions && !step.entry, `${where} 不可以有其他課沒有的設定`);
      assert.ok(step.todo?.length >= 10, `${where} 要寫「要做什麼」`);
      assert.ok(step.hints?.length >= 1, `${where} 至少一個提示`);
      assert.ok(step.checks?.length >= 1, `${where} 要有成果檢查重點`);
      assert.ok(step.fill?.check || step.activity?.selector, `${where} 要由程式檢查才能往下`);
    }
  });
});

test('every screen has an ordered list of what to press, and later buttons stay locked', () => {
  every((page, steps) => {
    for (const step of steps.slice(1)) for (const part of step.parts || [step]) {
      const anchors = part.anchors || step.anchors || [], actions = part.taskActions || step.taskActions || [];
      const where = `${page}／${part.title || step.title}`;
      // 積木平台自己排順序；作答題由填空、說明、複製、繳交排順序；其他畫面都要列出操作順序。
      const program = [part.completionAnchor, step.activity?.selector, part.activity?.selector, ...anchors].some(value => /block-program/.test(JSON.stringify(value) || ''));
      assert.ok(actions.length || program || step.fill || part.fill, `${where} 沒有寫操作順序 taskActions`);
      for (const action of actions) {
        assert.ok(action.wait ? action.label && action.when : action.target || typeof action.next === 'function', `${where} 的操作要有目標，等待要有條件`);
        if (action.fields) assert.ok(action.target, `${where} 填完要有檢查按鈕`);
      }
    }
  });
  assert.match(read('lesson-route.js'), /const laterControls = /);
});

test('every exploration asks for an answer that can be wrong, not only a button to press', () => {
  // 各課探索階段的作答欄位；只按按鈕、看動畫不算。
  const answers = {
    '1150701.html': 'quiz-options-container', '1150702.html': 'sel-seq-input', '1150703.html': 'poly-angle', '1150704.html': 'spiral-prediction',
    '1150705.html': 'mandala-prediction', '1150706.html': 'g7-data-prediction', '1150801.html': 'list-predict-item', '1150802.html': 'melody-index-first',
    '1150803.html': 'warmup-question', '1150804.html': 'draw-delete-position', '1150805.html': 'g8-sort-stop', '1150806.html': null
  };
  every((page, steps) => {
    const id = answers[page];
    if (id) assert.ok([page, 'list-lesson.jsx', 'curriculum-labs.js'].some(file => read(file).includes(id)), `${page} 找不到 ${id}`);
    else assert.ok(steps.some(step => step.stage === 1 && step.fill), `${page} 的探索要有填空`);
  });
});

test('every main block program is passed the same way and offers the same help', () => {
  every((page, steps) => {
    const [step] = steps.filter(item => item.anchors?.[0] === '#block-program'), task = tasks[page];
    // 除了第一支小程式，每課都要收齊並複製試跑紀錄，才能往下走。
    const handIn = page !== '1150701.html';
    assert.equal(Boolean(tasks[page].toolbar?.handIn), handIn, page);
    assert.equal(step.activity.selector, `#block-program[data-program-${handIn ? 'handed' : 'passed'}]`, page);
    assert.deepEqual(Array.from(step.activity.criteria, item => item.selector), ['trial', 'passed', ...(handIn ? ['handed'] : [])].map(name => `#block-program[data-program-${name}]`), page);
    assert.ok(step.hints.length >= 2 && step.hints.at(-1).includes('流程圖'), page);
    assert.ok(task.plainTalk, `${page} 要有白話說`);
    assert.ok(task.flow.length >= 3 && task.cases.length >= 1 && task.goal.length >= 2, page);
  });
});

test('every challenge ends with the same three-kind practice', () => {
  const expected = plain(routes[pages[0]].at(-2));
  every((page, steps) => {
    const practice = plain(steps.at(-2));
    assert.equal(practice.anchors[0], '#adaptive-practice', page);
    assert.deepEqual(practice, expected, page);
  });
});

test('every exit ticket has checked blanks, one AI question and a submission', () => {
  const [{ todo, hints }] = routes[pages[0]].slice(-1);
  const { QUESTIONS } = (() => { const server = {}; vm.createContext(server); vm.runInContext(read('backend/Code.gs'), server); return server; })();
  every((page, steps) => {
    const exit = steps.at(-1);
    assert.ok(exit.submission && catalog.window.LessonAssessments[page].evidence.length >= 1 && exit.response && exit.answerFormat, page);
    assert.equal(exit.todo, todo, page);
    assert.deepEqual(plain(exit.hints), plain(hints), page);
    assert.ok(exit.fill.parts.filter(part => part.id).length >= 3, `${page} 至少三格`);
    assert.equal(exit.aiReview, page);
    assert.ok(QUESTIONS[page].q && QUESTIONS[page].must && QUESTIONS[page].hint && QUESTIONS[page].words.length >= 6, page);
  });
});

test('every lesson page loads the same shared files and nothing but the font from outside', () => {
  const own = new Set(['quiz-verification.js', 'list-lesson.js', 'react-18.3.1.js', 'lucide-1.72.0.js', 'curriculum-labs.js', 'course-scenarios.js']);
  const shared = html => [...html.matchAll(/<(?:script src|link rel="stylesheet" href)="([^"]+)"/g)].map(([, file]) => file.replace(/^practice-bank-[78]\.js$/, 'practice-bank.js')).filter(file => !own.has(file)).sort(); // 題庫依年級分成兩個檔案
  const expected = shared(read(pages[0]));
  assert.ok(expected.includes('ai-review.js') && expected.includes('lesson-tailwind.css'));
  every(page => {
    const html = read(page);
    assert.deepEqual(shared(html), expected, page);
    assert.doesNotMatch(html, /<(?:script|link)[^>]+(?:src|href)="https?:/, `${page} 不可以載入外部元件`);
    assert.deepEqual([...html.matchAll(/@import url\('([^']+)'\)/g)].map(([, url]) => url),
      ['https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@300;400;500;700&display=swap'], page);
    assert.ok(html.indexOf('href="lesson-tailwind.css"') > html.indexOf('href="site-theme.css"'), `${page} 的樣式順序`);
  });
});

test('no lesson step uses "review" for anything but the look-back action', () => {
  // 回看任何一步再回來，系統會執行 step.review()；放進別的資料會讓學生卡在上一步。
  for (const [page, steps] of Object.entries(routes)) for (const step of steps) assert.ok(step.review === undefined || typeof step.review === 'function', `${page}「${step.title}」`);
});

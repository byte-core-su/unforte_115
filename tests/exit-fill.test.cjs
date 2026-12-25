const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const CourseScenarios = require('../course-scenarios.js');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const pages = [1, 2, 3, 4, 5, 6].flatMap(lesson => [`115070${lesson}.html`, `115080${lesson}.html`]);
const catalog = { window: {} };
vm.runInNewContext(read('lesson-labels.js'), catalog);
vm.runInNewContext(read('lesson-assessments.js'), catalog);
const context = { location: { pathname: '/' }, document: undefined, console };
context.window = { LessonLabels: catalog.window.LessonLabels, LessonAssessments: catalog.window.LessonAssessments, CourseScenarios, LessonRoute: { start() {} } };
vm.createContext(context);
for (const file of ['block-program-tasks.js', 'block-studio.js', 'block-program.js']) vm.runInContext(read(file), context);
vm.runInContext(read('lesson-routes.js'), context);
const routes = context.window.LessonRoutes;

// 每題至少兩組不同的正確寫法，證明學生可以用自己的數據。
const right = {
  '1150701.html': [['移動 10 點', '事件發生後，輪到它', '角色的位置', '不會執行'], ['播放音效', '事件發生後，輪到它', '聽到的聲音', '不會執行']],
  '1150702.html': [[3, 5, 6, 15], [10, 4, 55, 10]],
  '1150703.html': [[360, '360 ÷ 邊數', 6, 60], [360, '360 ÷ 邊數', 7, 51.4]],
  '1150704.html': [[10, 5, 15, 10], [20, 8, 28, 20]],
  '1150705.html': [[5, 6, 30, '圖形數', 8, 40], [3, 12, 36, '邊數', 4, 48]],
  '1150801.html': [[30, 3, '找到了'], [99, 5, '整份清單都比完了']],
  '1150802.html': [[3, 64, 72, 3], [1, 60, 55, 1]],
  '1150803.html': [[0, '不能', '除數是 0，沒辦法除', '清單的長度']],
  '1150804.html': [[30, 29, 0, 1, '已從候選清單刪除'], [28, 27, 2, 3, '已從候選清單刪除']],
  '1150805.html': [[8, 3, '需要', '比較大', 3, 8], [3, 3, '不用', '和右邊一樣大', 3, 3]],
  '1150806.html': [['分配裝備', 10, 6, 12, '不足', '停止分配'], ['分配裝備', 3, 2, 4, '不足', '停止分配']]
};
const blanks = fill => fill.parts.filter(part => typeof part === 'object');
const attempt = (fill, values) => fill.check(Object.fromEntries(blanks(fill).map((blank, index) => [blank.id, values[index]]))) || null;

test('each exit ticket accepts different correct answers from the student', () => {
  for (const [page, samples] of Object.entries(right)) for (const sample of samples) {
    const { fill } = routes[page].at(-1);
    assert.equal(blanks(fill).length, sample.length, page);
    blanks(fill).forEach((blank, index) => assert.ok(blank.number ? sample[index] >= blank.min && sample[index] <= blank.max : blank.options.includes(sample[index]), `${page} ${blank.id}`));
    assert.equal(attempt(fill, sample), null, `${page} ${sample.join('、')}`);
  }
});

test('the defense ticket is checked against the real block program', () => {
  const { fill } = routes['1150706.html'].at(-1);
  let accepted = 0, blockedOut = 0;
  for (const sides of [3, 4, 5, 6]) for (const copies of [2, 4, 6, 8, 12]) for (const width of [2, 6, 10]) {
    const tries = ['擋住了', '沒有擋住'].map(result => attempt(fill, [sides, copies, width, copies * width, '筆跡寬度', width + 1, copies * (width + 1), result]));
    if (tries.every(item => item?.at === 'copies')) blockedOut++;
    else { assert.equal(tries.filter(item => item === null).length, 1); accepted++; }
  }
  assert.ok(accepted > 0 && blockedOut > 0, `擋住 ${accepted}、擋不住 ${blockedOut}`);
});

test('careless answers do not pass any written question', () => {
  let seed = 7;
  const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const steps = pages.flatMap(page => routes[page].filter(step => step.response).map(step => [`${page} ${step.title}`, step.fill]));
  assert.equal(steps.length, 16);
  for (const [name, fill] of steps) {
    assert.ok(fill, `${name} 仍可亂寫`);
    const ids = blanks(fill).map(blank => blank.id);
    assert.equal(new Set(ids).size, ids.length, name);
    let passed = 0;
    for (let turn = 0; turn < 1500; turn++) {
      const problem = attempt(fill, blanks(fill).map(blank => blank.number ? blank.min + Math.floor(random() * Math.min(12, blank.max - blank.min + 1)) : blank.options[Math.floor(random() * blank.options.length)]));
      if (!problem) { passed++; continue; }
      assert.ok(ids.includes(problem.at), name);
      assert.match(problem.say, /[\u4e00-\u9fff]/);
      assert.doesNotMatch(problem.say, /undefined|NaN/);
    }
    assert.ok(passed / 1500 < .05, `${name} 亂填有 ${(passed / 15).toFixed(1)}% 通過`);
    assert.ok(attempt(fill, blanks(fill).map(blank => blank.number ? Math.max(1, blank.min) : blank.options[0])), `${name} 全部選第一個就通過`);
  }
});

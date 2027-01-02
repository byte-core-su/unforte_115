const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const load = file => import(pathToFileURL(path.join(root, 'pythonlab', file)));
const python = requests => {
  const driver = 'import sys,json,importlib.util\ns=importlib.util.spec_from_file_location("runner","pythonlab/runner.py")\nr=importlib.util.module_from_spec(s)\ns.loader.exec_module(r)\nprint(json.dumps([json.loads(r._lab_dispatch(json.dumps(item))) for item in json.load(sys.stdin)],ensure_ascii=False))\n';
  return JSON.parse(execFileSync('python', ['-B', '-X', 'utf8', '-c', driver], { cwd: root, input: JSON.stringify(requests), encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 }));
};
const star = tier => ({ [tier]: { code: 'x', verifiedAt: 1 } });
const finished = { completed: { levels: star(2) }, steps: { learn: true, demo: { changed: true }, guided: true, exit: { status: 'pass' } } };

const today = tier => ({ [tier]: { code: 'x', verifiedAt: Date.parse('2027-01-05T09:00:00+08:00') } });

test('every unit, step and challenge is open, and nothing in the page can lock them again', () => {
  const app = fs.readFileSync(path.join(root, 'pythonlab/app.js'), 'utf8'), shell = ['app.js', 'index.html', 'pythonlab.css'].map(file => fs.readFileSync(path.join(root, 'pythonlab', file), 'utf8')).join('\n');
  assert.doesNotMatch(shell, /is-locked|unitOpen|stepOpen|依序開放|前一單元|才會開下一步|會開放三星/);
  assert.match(app, /\[\.\.\.STEPS, CHALLENGE\]\.map/, '三星挑戰要一直看得到');
});

test('the suggested next step starts from the unit the student chose, and an empty exit ticket never finishes a unit', async () => {
  const { unitDone, nextStep, nextPlace } = await load('unit-path.js');
  const fresh = { completed: {}, steps: {} };
  assert.deepEqual(nextPlace(fresh), { unit: 1, step: 'learn' });
  assert.deepEqual(nextPlace(fresh, 5), { unit: 5, step: 'learn' });
  const two = { completed: { 1: { levels: { ...star(1), ...star(2) } } }, steps: { 1: { exit: { status: '', text: '' } } } };
  assert.equal(nextStep(two, 1), 'exit');
  two.steps[1].exit = { status: 'retry' };
  assert.equal(unitDone(two, 1), false);
  for (const status of ['pass', 'later', 'care']) { two.steps[1].exit = { status }; assert.equal(unitDone(two, 1), true, status); }
  assert.deepEqual(nextPlace(two, 1), { unit: 2, step: 'learn' });
  // 最後一單元做完，回頭找前面沒做的。
  const late = { completed: { 12: finished.completed }, steps: { 12: finished.steps } };
  assert.deepEqual(nextPlace(late, 12), { unit: 1, step: 'learn' });
  // 只寫離堂題，不算完成單元。
  const exitOnly = { completed: {}, steps: { 5: { exit: { status: 'pass' } } } };
  assert.deepEqual([unitDone(exitOnly, 5), nextStep(exitOnly, 5)], [false, 'learn']);
  const all = { completed: {}, steps: {} };
  for (let id = 1; id <= 12; id++) { all.completed[id] = finished.completed; all.steps[id] = finished.steps; }
  assert.deepEqual(nextPlace(all, 7), { unit: 7, step: 'star3' });
});

test('working on a later unit first never marks an earlier exit question as done', async () => {
  const { stepDone, nextPlace } = await load('unit-path.js');
  const free = { completed: { 1: { levels: today(2) }, 5: { levels: today(2) } }, steps: { 1: {}, 5: { exit: { status: 'pass' } } } };
  assert.equal(stepDone(free, 1, 'exit'), false);
  assert.deepEqual(nextPlace(free, 5), { unit: 6, step: 'learn' });
  // 依序開放時的舊紀錄，以及同步過來、本來就沒有離堂資料的星星，維持原本的判斷。
  const old = { completed: { 1: { levels: star(2) }, 2: { levels: star(2) }, 5: { levels: star(3) } }, steps: {} };
  assert.equal(stepDone(old, 1, 'exit'), true, '不用補寫以前沒有的離堂題');
  assert.deepEqual(nextPlace(old), { unit: 3, step: 'learn' });
  const synced = { completed: { 1: { levels: { 2: { verified: true, achievedAt: Date.parse('2027-01-05T09:00:00+08:00') } } }, 2: { levels: { 1: { verified: true, achievedAt: Date.parse('2027-01-05T10:00:00+08:00') } } } }, steps: {} };
  assert.equal(stepDone(synced, 1, 'exit'), true);
});

test('seeing the solution leads to a changed task that the solution cannot pass', async () => {
  const { lessons } = await load('course-data.js'), { retakes } = await load('retake-data.js');
  assert.deepEqual(Object.keys(retakes).map(Number), lessons.map(lesson => lesson.id));
  const requests = lessons.flatMap(({ id, activities }) => [
    { action: 'check', code: retakes[id].solution, tests: retakes[id].tests }, { action: 'check', code: activities[2].solution, tests: retakes[id].tests }, { action: 'check', code: 'print("")', tests: retakes[id].tests }]);
  python(requests).forEach((result, index) => assert.equal(result.results.every(item => item.passed), index % 3 === 0, `第 ${Math.floor(index / 3) + 1} 單元換題 ${index % 3}`));
  assert.match(fs.readFileSync(path.join(root, 'pythonlab/app.js'), 'utf8'), /solutionSeen && !inRetake\(\)/);
});

test('step-by-step running records lines, variables, functions and endless loops', async () => {
  const { lessons } = await load('course-data.js');
  const demos = python(lessons.map(({ activities: [demo] }) => ({ action: 'trace', code: demo.starter, input: demo.input })));
  demos.forEach((result, index) => {
    assert.equal(result.error, null);
    assert.ok(result.steps.length > 1 && result.steps.length <= 30, `第 ${index + 1} 單元示範 ${result.steps.length} 步`);
    assert.equal(result.steps.at(-1).out, result.output.length, '最後一步要看得到全部輸出');
  });
  const [loop, call, failed] = python([{ action: 'trace', code: 'n = 0\nwhile True:\n    n += 1' }, { action: 'trace', code: 'def add(a, b):\n    return a + b\n\nx = add(3, 5)' }, { action: 'trace', code: 'a = 1\nb = a / 0' }]);
  assert.equal(loop.truncated, true);
  assert.equal(loop.steps.length, 300);
  assert.deepEqual(call.steps.map(step => [step.line, step.scope]), [[1, ''], [4, ''], [2, 'add'], [4, '']]);
  assert.equal(call.steps.at(-1).vars.x, '8');
  assert.equal(failed.error.type, 'ZeroDivisionError');
});

test('common mistakes are explained in plain Chinese on the right line', async () => {
  const { explainError } = await load('error-guide.js');
  const cases = [['print(“你好”)', /全形/, 1], ['print（"a"）', /全形/, 1], ['print("你好)', /引號/, 1], ['print("a"\nprint("b")', /沒有關起來/, 1], ['if 1\n    pass', /冒號/, 1], ['x = 1\nif x = 1:\n    pass', /等號/, 2],
    ['if 1:\nprint(1)', /縮排/, 2], [' print(1)', /空格/, 1], ['Print(1)', /大小寫/, 1], ['pritn(1)', /不認識/, 1], ['print(你好)', /引號/, 1], ['a = input()\nprint(a + 1)', /文字不能直接加整數/, 2, '5'],
    ['int("3.5")', /不能變成整數/, 1], ['print(input())', /輸入資料不夠/, 1], ['a = []\nprint(a[0])', /超過清單範圍/, 2], ['print(1 / 0)', /除數是 0/, 1], ['print(1))', /多了一個/, 1], ['{}["西瓜"]', /字典裡沒有/, 1]];
  const results = python(cases.map(([code, , , input = '']) => ({ action: 'run', code, input })));
  const said = new Set();
  results.forEach(({ error }, index) => {
    const [code, expected, line] = cases[index], guide = explainError(error, code);
    assert.match(guide.title, expected, code);
    assert.equal(guide.line, line, code);
    assert.doesNotMatch(guide.title + guide.fix, /SyntaxError|invalid|unterminated/, code);
    assert.match(guide.original, new RegExp(error.type), '保留英文原文讓學生對照');
    said.add(guide.title);
  });
  assert.ok(said.size >= 14, '不同的錯誤要有不同的說明');
});

test('output differences point at the exact line and character', async () => {
  const { compareOutput } = await load('compare-output.js');
  const first = (a, b, more) => compareOutput(a, b, more).first;
  assert.equal(compareOutput('a\nb', 'a\nb\n').same, true);
  assert.deepEqual([first('甲\n我會', '甲\n我會 ').line, first('我會', '我會 ').note, first('我會', '我會 ').at], [2, '多了空格。', 2]);
  assert.equal(first('今天：小安', '今天:小安').note, '全形和半形不同。');
  assert.equal(first('Python', 'python').note, '大小寫不同。');
  assert.equal(first('1\n2', '1').note, '這一行還沒有輸出。');
  assert.equal(first('1', '1\n2').note, '多輸出了這一行。');
  assert.equal(first('80', '80.0', { numeric: true }), null);
  assert.equal(first('80', '81', { numeric: true }).note, '算出來的數字不同。');
});

test('every unit shows the exit question written in its course data', async () => {
  const { lessons } = await load('course-data.js'), { questions } = require('../scripts/student-flow/solve.cjs').loadExplain();
  for (const { id, exit } of lessons) assert.equal(questions[`python-${String(id).padStart(2, '0')}`].q, exit, `第 ${id} 單元`);
});

test('a guided task points at the lines to change, and never hands out a program that passes', async () => {
  const { lessons: units } = await import('../pythonlab/course-data.js'), app = fs.readFileSync(path.join(root, 'pythonlab/app.js'), 'utf8');
  const from = app.indexOf('function linesToChange('), linesToChange = Function(`${app.slice(from, app.indexOf('\n}\n', from) + 2)}; return linesToChange;`)();
  for (const unit of units) {
    const { starter, solution } = unit.activities[1], lines = linesToChange(starter, solution), marked = lines.filter(line => line.mark);
    assert.equal(lines.map(line => line.text).join('\n'), starter, `${unit.id} 只能顯示起始程式`);
    assert.ok(marked.length >= 1 && marked.length <= 3, `${unit.id} 標了 ${marked.length} 行`);
    for (const { text, mark } of lines) if (!mark) assert.ok(solution.split('\n').includes(text), `${unit.id} 沒標到要改的「${text}」`);
  }
  assert.match(app, /currentStep === 'guided' && !done && !teacher\) layers\.push\(\{ id: 'where'/);
});

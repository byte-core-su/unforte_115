// 專案是公開的，所以測試檔不寫答案：需要正確答案時，由這裡照網站的判定規則現場算出來。
const crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), zlib = require('node:zlib');

const root = path.resolve(__dirname, '..', '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const blanksOf = fill => fill.parts.filter(part => typeof part === 'object');

function loadRoutes() {
  const catalog = { window: {} };
  for (const file of ['lesson-labels.js', 'lesson-assessments.js']) vm.runInNewContext(read(file), catalog);
  const context = { location: { pathname: '/' }, document: undefined, console };
  context.window = { LessonLabels: catalog.window.LessonLabels, LessonAssessments: catalog.window.LessonAssessments, CourseScenarios: require('../../course-scenarios.js'), LessonRoute: { start() {} } };
  vm.createContext(context);
  for (const file of ['block-program-tasks.js', 'block-studio.js', 'block-program.js', 'lesson-routes.js']) vm.runInContext(read(file), context);
  return context.window.LessonRoutes;
}

// 從一組起始值開始，依檢查結果指出的那一格，逐一換值到通過為止。variant 不同，起始數字就不同。
function solveFill(fill, variant = 0) {
  const blanks = blanksOf(fill), values = {};
  blanks.forEach((blank, index) => { values[blank.id] = blank.number ? Math.min(blank.max, Math.max(blank.min, 3 + variant * 2 + index)) : blank.options[variant % blank.options.length]; });
  const order = blanks.map(blank => blank.id);
  for (let turn = 0; turn < 60; turn++) {
    const problem = fill.check(values);
    if (!problem) return order.map(id => values[id]);
    const blank = blanks.find(item => item.id === problem.at), from = values[blank.id];
    const numbers = step => Array.from({ length: Math.min(20000, Math.floor((blank.max - blank.min) / step) + 1) }, (_, index) => Number((blank.min + index * step).toFixed(1)));
    const fixes = list => list.find(value => { const next = fill.check({ ...values, [blank.id]: value }); return value !== from && (!next || next.at !== blank.id); });
    const found = blank.number ? fixes(numbers(1)) ?? fixes(numbers(.1)) : fixes(blank.options);
    if (found === undefined) return null;
    values[blank.id] = found;
  }
  return null;
}

function solveExplain({ seal }) {
  const [salt, expected] = seal.split('.'), all = [0, 1, 2, 3, 4, 5], found = [];
  for (const a of all) for (const b of all) for (const c of all) if (a !== b && b !== c && a !== c
    && crypto.createHash('sha256').update(`${salt}:${a}-${b}-${c}`).digest('hex') === expected) found.push([a, b, c]);
  return found.length === 1 ? found[0] : null;
}

function loadExplain() {
  const context = { window: {}, localStorage: { removeItem() {} }, crypto: crypto.webcrypto, TextEncoder };
  vm.runInNewContext(read('explain-task.js'), context);
  return context.window.ExplainTask;
}

const gameSolutions = () => JSON.parse(zlib.gunzipSync(Buffer.from(read('tests/fixtures/codegame-solutions.txt'), 'base64')));

module.exports = { blanksOf, gameSolutions, loadExplain, loadRoutes, solveExplain, solveFill };

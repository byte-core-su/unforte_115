const test = require('node:test');
const assert = require('node:assert/strict');
const { blanksOf: blanks, loadRoutes, solveFill } = require('../scripts/student-flow/solve.cjs');

const pages = [1, 2, 3, 4, 5, 6].flatMap(lesson => [`115070${lesson}.html`, `115080${lesson}.html`]);
const routes = loadRoutes();
const attempt = (fill, values) => fill.check(Object.fromEntries(blanks(fill).map((blank, index) => [blank.id, values[index]]))) || null;

test('each exit ticket accepts different correct answers from the student', () => {
  for (const page of pages) {
    const { fill } = routes[page].at(-1), samples = [0, 1].map(variant => solveFill(fill, variant));
    for (const sample of samples) {
      assert.ok(sample, `${page} 算不出正確答案`);
      blanks(fill).forEach((blank, index) => assert.ok(blank.number ? sample[index] >= blank.min && sample[index] <= blank.max : blank.options.includes(sample[index]), `${page} ${blank.id}`));
      assert.equal(attempt(fill, sample), null, page);
    }
    // 空清單的長度只能是 0；其他課都能用自己的數據作答。
    if (page !== '1150803.html') assert.notDeepEqual(samples[0], samples[1], page);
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

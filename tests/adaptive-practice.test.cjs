const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const CourseScenarios = require('../course-scenarios.js');
const { createQuestion, gradeAttempt, kinds } = require('../adaptive-practice.js');
const matchingIndex = item => item.choices.findIndex((_, index) => item.matchesChoice(index));

const root = path.resolve(__dirname, '..');
for (const grade of [7, 8]) {
  for (let lesson = 1; lesson <= 6; lesson++) {
    const page = `1150${grade}0${lesson}.html`;
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    assert.match(html, /<script src="adaptive-practice\.js" defer><\/script>/, `${page} should load adaptive practice`);
    for (const level of [1, 2, 3]) {
      for (const fixed of [0, 0.25, 0.5, 0.75, 0.999999]) {
        const item = createQuestion(page, level, () => fixed);
        assert.ok(item.prompt.length > 15, `${page} should have a meaningful prompt`);
      assert.match(item.promptHtml, /<mark class="quiz-keyword">[^<]+<\/mark>/, page);
      assert.equal(item.promptHtml.replace(/<\/?mark[^>]*>/g, ''), CourseScenarios.escapeHtml(item.prompt));
        assert.equal(item.choices.length, 4, `${page} level ${level} should have four choices`);
        assert.equal(new Set(item.choices).size, 4, `${page} level ${level} should not duplicate answers`);
        assert.equal(item.choices.filter((_, index) => item.matchesChoice(index)).length, 1);
        assert.equal(Object.hasOwn(item, 'answer'), false);
        assert.equal(item.hints.length, 2);
        assert.ok(item.feedback().length > 5);
      }
      let seed = 17;
      const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
      const numericRanks = new Set();
      for (let index = 0; index < 100; index++) {
        const item = createQuestion(page, level, random);
        const values = item.choices.map(Number);
        if (values.every(Number.isFinite)) {
          assert.ok(values.every(value => value >= 0));
          numericRanks.add(values.filter(value => value < values[matchingIndex(item)]).length);
        }
      }
      if (numericRanks.size) assert.ok(numericRanks.size >= 3, `${page} level ${level}: numeric answer must vary by value rank`);
    }
  }
}

{
  let seed = 49;
  const random = () => { seed = seed * 48271 % 2147483647; return seed / 2147483647; };
  const replacements = new Set();
  const replacementOutcomes = new Set();
  for (const level of [1, 2, 3]) {
    const listPositions = new Set();
    const musicPositions = new Set();
    const musicAnswers = new Set();
    for (let i = 0; i < 60; i++) {
      const list = createQuestion('1150801.html', level, random);
      const equipment = list.prompt.match(/\[([^\]]+)\]/)[1].split('、');
      const listPosition = Number(list.prompt.match(/第 (\d+) 項/)[1]);
      listPositions.add(listPosition);
      assert.equal(list.choices[matchingIndex(list)], equipment[level === 3 ? listPosition : listPosition - 1]);

      const music = createQuestion('1150802.html', level, random);
      const notes = music.prompt.match(/\[([^\]]+)\]/)[1].split('、');
      if (level === 2) {
        const [, a, b] = music.prompt.match(/交換第 (\d+)、(\d+) 項/);
        [notes[a - 1], notes[b - 1]] = [notes[b - 1], notes[a - 1]];
      }
      if (level === 3) {
        const [, replaced, pitch] = music.prompt.match(/第 (\d+) 項改為「(\w+)」/);
        notes[replaced - 1] = pitch;
        replacements.add(pitch);
        replacementOutcomes.add(music.choices[matchingIndex(music)] === pitch);
      }
      const musicPosition = Number(music.prompt.match(/第 (\d+) (?:個音|項)(?:是什麼|是哪個音)/)[1]);
      musicPositions.add(musicPosition);
      const answer = notes[musicPosition - 1];
      assert.equal(music.choices[matchingIndex(music)], answer);
      musicAnswers.add(answer);
    }
    assert.ok(listPositions.size >= 3);
    assert.ok(musicPositions.size >= 3);
    assert.ok(musicAnswers.size >= 4);
  }
  assert.ok(replacements.size >= 4);
  assert.equal(replacementOutcomes.size, 2, 'practice must ask about both changed and unaffected notes');
}

const base = { level: 1, streak: 0, attempts: 0, resolved: false };
const first = gradeAttempt(base, true);
assert.equal(first.streak, 1);
assert.equal(first.level, 1);
const promoted = gradeAttempt({ ...first, resolved: false, attempts: 0 }, true);
assert.equal(promoted.level, 2);
assert.equal(promoted.streak, 0);
const retry = gradeAttempt(base, false);
assert.equal(retry.level, 1);
assert.equal(retry.attempts, 1);
assert.equal(retry.resolved, false);
const fallback = gradeAttempt({ ...retry, level: 2 }, false);
assert.equal(fallback.level, 1);
assert.equal(fallback.resolved, true);
assert.equal(gradeAttempt({ ...base, level: 3, streak: 1 }, true).level, 3, 'challenge is the maximum level');
assert.equal(gradeAttempt({ ...base, resolved: true }, false).attempts, 0, 'resolved question cannot be graded twice');

const source = fs.readFileSync(path.join(root, 'adaptive-practice.js'), 'utf8');
assert.doesNotMatch(source, /localStorage|sessionStorage|fetch\(|XMLHttpRequest/, 'practice should not persist or transmit answers');

// Mount the browser UI with a tiny DOM stand-in and exercise its feedback loop.
const elements = new Map();
const element = selector => {
  if (!elements.has(selector)) elements.set(selector, {
    textContent: '', innerHTML: '', disabled: false, listeners: {},
    addEventListener(type, callback) { this.listeners[type] = callback; },
    insertBefore() {},
    querySelector() { return this.selected || null; }
  });
  return elements.get(selector);
};
const levelButtons = [1, 2, 3].map(level => ({ dataset: { level: String(level) }, setAttribute() {} }));
const section = {
  innerHTML: '', className: '', setAttribute() {},
  querySelector: element,
  querySelectorAll() { return levelButtons; }
};
let inserted = false;
const main = { nextSibling: null, parentNode: { insertBefore(node) { inserted = node === section; } } };
const document = { querySelector: selector => selector === 'main' ? main : null, createElement: tag => tag === 'section' ? section : { querySelector: element }, hasFocus: () => true, addEventListener() {} };
const predictableMath = Object.create(Math);
predictableMath.random = () => 0;
const window = { CourseScenarios, location: { pathname: '/1150703.html' }, addEventListener() {} };
vm.runInNewContext(fs.readFileSync(path.join(root, 'lesson-labels.js'), 'utf8'), { window });
vm.runInNewContext(source, { document, window, Math: predictableMath });
assert.ok(inserted, 'practice card should be inserted beside the lesson main');
  assert.match(element('.adaptive-practice__prompt').innerHTML, /<mark class="quiz-keyword">正 .*邊形<\/mark>/);
assert.match(section.innerHTML, /<legend class="adaptive-practice__question lesson-question">\s*<span[^>]+>題目<\/span>\s*<span class="adaptive-practice__prompt"><\/span>\s*<\/legend>\s*<div class="adaptive-practice__choices">/);
let item = createQuestion('1150703.html', 1, () => 0);
const choiceLabels = [...element('.adaptive-practice__choices').innerHTML.matchAll(/class="adaptive-practice__choice-letter">([A-D])\.<\/span>/g)];
assert.deepEqual(choiceLabels.map(([, letter]) => letter), ['A', 'B', 'C', 'D']);
element('.adaptive-practice__choices').selected = { value: String(matchingIndex(item)) };
element('.adaptive-practice__check').listeners.click();
assert.match(element('.adaptive-practice__feedback').textContent, /首次答對/);
assert.match(element('.adaptive-practice__status').textContent, /結果預測/);
predictableMath.random = () => 0.5;
element('.adaptive-practice__next').listeners.click();
assert.match(element('.adaptive-practice__status').textContent, /找出錯誤/, '兩種題型要輪流出現');
item = createQuestion('1150703.html', 1, () => 0.5, undefined, 'debug');
element('.adaptive-practice__choices').selected = { value: String(matchingIndex(item)) };
element('.adaptive-practice__check').listeners.click();
assert.match(element('.adaptive-practice__status').textContent, /標準/);
predictableMath.random = () => 0;
element('.adaptive-practice__levels').listeners.click({ target: { dataset: { level: '3' } } });
item = createQuestion('1150703.html', 3, () => 0);
assert.match(element('.adaptive-practice__status').textContent, /結果預測/);
element('.adaptive-practice__choices').selected = { value: String((matchingIndex(item) + 1) % 4) };
element('.adaptive-practice__check').listeners.click();
assert.match(element('.adaptive-practice__feedback').innerHTML, /<mark class="quiz-keyword">提示<\/mark>.*可修改選擇後再檢查/);
element('.adaptive-practice__check').listeners.click();
assert.match(element('.adaptive-practice__status').textContent, /標準/);
assert.equal(element('.adaptive-practice__check').disabled, true);
// 每課每級都有兩種題型；答案要隨題目改變，固定選同一個答案或同一個位置不能一直過關。
for (const grade of [7, 8]) for (let lesson = 1; lesson <= 6; lesson++) for (const level of [1, 2, 3]) for (const kind of Object.keys(kinds)) {
  const page = `1150${grade}0${lesson}.html`, where = `${page} 第 ${level} 級 ${kinds[kind]}`;
  let seed = 23;
  const random = () => { seed = seed * 48271 % 2147483647; return seed / 2147483647; };
  const answers = new Map(), places = [0, 0, 0, 0], questions = new Set();
  for (let index = 0; index < 600; index++) {
    const item = createQuestion(page, level, random, undefined, kind), at = matchingIndex(item), text = [item.prompt, ...item.choices, ...item.hints, item.feedback(true)].join('');
    assert.doesNotMatch(text, /undefined|NaN|\[\[|\]\]/, where);
    assert.equal(new Set(item.choices).size, 4, where);
    assert.equal(item.choices.filter((_, choice) => item.matchesChoice(choice)).length, 1, where);
    answers.set(item.choices[at], (answers.get(item.choices[at]) || 0) + 1);
    places[at] += 1;
    questions.add(item.key);
    if (kind === 'debug') {
      item.choices.forEach((choice, step) => assert.ok(choice.startsWith(`第 ${step + 1} 步：`), where));
      assert.ok(!item.hints[0].includes(`第 ${at + 1} 步`), `${where} 的提示不能說出是哪一步`);
    }
  }
  assert.ok(Math.max(...answers.values()) <= 270, `${where} 的答案太常是同一個`);
  assert.ok(Math.max(...places) <= 210, `${where} 的答案太常在同一個位置`);
  assert.ok(questions.size >= 5, `${where} 的題目變化太少`);
}

console.log('adaptive practice for all 12 lessons passed');

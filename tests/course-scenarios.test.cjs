const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const CourseScenarios = require('../course-scenarios.js');
const campus = require('./fixtures/campus-scenario.cjs');
const { createQuestion } = require('../adaptive-practice.js');
const { active, applyPage } = CourseScenarios;
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('instruction highlighting safely emphasizes full parameters, numbers, ranges and controls', () => {
  const { formatInstruction, formatPrompt } = CourseScenarios;
  const sample = '第 2 個參數：[[邊數]]，範圍 3 到 12，按「執行本組」。';
  const markup = formatInstruction(sample);
  for (const keyword of ['第 2 個', '邊數', '3 到 12', '「執行本組」']) {
    assert.ok(markup.includes('<mark class="quiz-keyword">' + keyword + '</mark>'), keyword);
  }
  assert.equal(formatInstruction('輸入「[[邊數]]」'), '輸入「<mark class="quiz-keyword">邊數</mark>」');
  assert.equal(formatInstruction('[[<b>]]'), '<mark class="quiz-keyword">&lt;b&gt;</mark>');
  assert.equal(formatInstruction('<script>'), '&lt;script&gt;');
  assert.equal(formatPrompt('3 到 12'), '3 到 12');
});

test('all 14 pages load the catalog and preserve their default fallback copy', () => {
  for (const grade of [7, 8]) for (let lesson = 0; lesson <= 6; lesson++) {
    const page = `1150${grade}0${lesson}.html`;
    const html = read(page);
    assert.match(html, /<script src="course-scenarios\.js"><\/script>/);
    assert.ok(html.indexOf('src="course-scenarios.js"') < html.indexOf('<body'), page);
    const nodes = [...html.matchAll(/<([a-z][\w-]*)\b[^>]*\bdata-scenario-text="([\w.]+)"[^>]*>([\s\S]*?)<\/\1>/gi)]
      .map(([, , key, fallback]) => ({ dataset: { scenarioText: key }, fallback: fallback.trim() }));
    const root = { querySelectorAll: selector => selector === '[data-scenario-text]' ? nodes : [] };
    applyPage(root, `/materials/${page}`);
    for (const node of nodes) {
      assert.equal(typeof node.textContent, 'string', `${page}: unknown binding ${node.dataset.scenarioText}`);
      if (node.fallback) assert.equal(node.textContent, node.fallback, `${page}: default copy changed`);
    }
    applyPage(root, `/materials/${page}`, campus);
    assert.equal(nodes.find(node => node.dataset.scenarioText === 'name').textContent, campus.grades[grade].name);
    assert.equal(nodes.find(node => node.dataset.scenarioText === 'tagline').textContent, campus.grades[grade].tagline);
  }
});

test('grade overviews keep alternative scenarios and local lesson links', () => {
  for (const grade of [7, 8]) {
    const page = `1150${grade}00.html`;
    const html = read(page);
    const story = html.match(/<details class="course-overview__story">[\s\S]*?<\/details>/)[0];
    const nodes = [...story.matchAll(/data-scenario-text="([\w.]+)"/g)]
      .map(([, key]) => ({ dataset: { scenarioText: key } }));
    assert.doesNotMatch(html, /data-scenario-download|scratch\.mit\.edu/i);
    const root = { querySelectorAll: selector => selector === '[data-scenario-text]' ? nodes : [] };
    applyPage(root, page, campus);
    const text = key => nodes.find(node => node.dataset.scenarioText === key)?.textContent;
    assert.equal(text('briefing.title'), campus.grades[grade].briefing.title);
    for (const [index, card] of campus.grades[grade].cards.entries()) {
      assert.equal(text(`cards.${index}.title`), card.title);
      assert.equal(text(`cards.${index}.description`), card.description);
    }
    assert.deepEqual([...html.matchAll(/class="course-overview__card" href="([^"]+)"/g)].map(([, href]) => href),
      Array.from({ length: 6 }, (_, index) => `1150${grade}0${index + 1}.html`));
  }
});

test('alternate data drives the lesson list operations with one-based positions', () => {
  const html = read('list-lesson.jsx');
  const setup = html.match(/const \{ active: scenario \} = window\.CourseScenarios;\s+const \{ items: scenarioItems \} = scenario\.inventory;/)[0];
  const actions = html.match(/const demoList = [\s\S]+?(?=\s+function DemoList)/)[0];
  const window = { CourseScenarios: { ...CourseScenarios, active: campus } };
  const { demoList, applyListOperation, demoFrames, makeListChallenge, compareLists, equipmentValue } = vm.runInNewContext(
    `${setup}\n${actions}\n({ demoList, applyListOperation, demoFrames, makeListChallenge, compareLists, equipmentValue });`, { window }
  );
  const { supply, priority, repair, signal } = campus.inventory.items;
  const expected = [supply.label, priority.label, repair.label];
  assert.deepEqual(Array.from(applyListOperation(demoList, 'add', null, signal.label)), [...expected, signal.label]);
  assert.deepEqual(Array.from(applyListOperation(demoList, 'insert', 2, signal.label)), [supply.label, signal.label, priority.label, repair.label]);
  assert.deepEqual(Array.from(applyListOperation(demoList, 'delete', 2)), [supply.label, repair.label]);
  assert.deepEqual(Array.from(applyListOperation(demoList, 'replace', 3, signal.label)), [supply.label, priority.label, signal.label]);
  assert.deepEqual(Array.from(demoList), expected);
  assert.deepEqual(Array.from(demoFrames[2].insert), [0, 2, 3, null], 'both existing items move before the new card arrives');
  const last = demoFrames.at(-1);
  const items = [...demoList, signal.label];
  const ordered = positions => Array.from(positions.keys()).sort((a, b) => positions[a] - positions[b]).map(index => items[index]);
  assert.deepEqual(ordered(last.insert), Array.from(applyListOperation(demoList, 'insert', 2, signal.label)));
  assert.deepEqual(ordered(last.add), Array.from(applyListOperation(demoList, 'add', null, signal.label)));

  const mission = makeListChallenge();
  const [first, second, third] = mission.target;
  const replace = applyListOperation(applyListOperation(mission.start, 'replace', 1, first), 'replace', 3, third);
  const rebuild = [first, second, third].reduce((list, item) => applyListOperation(list, 'add', null, item), []);
  assert.equal(compareLists(replace, mission.target), '');
  assert.equal(compareLists(rebuild, mission.target), '');
  assert.match(compareLists([second, first, third], mission.target), /第 1 項/);
  assert.match(compareLists([...mission.target, third], mission.target), /項目數不同/);
  assert.equal(equipmentValue(` ${supply.name} `), supply.label);
  assert.notDeepEqual(Array.from(makeListChallenge(1).target), Array.from(mission.target));
});

test('the capstone still creates 24 numbered entries with replacement labels', async () => {
  const inline = read('1150806.html').match(/<script>([\s\S]+?)<\/script>/)[1];
  const elements = new Map();
  const get = id => {
    if (!elements.has(id)) elements.set(id, {});
    return elements.get(id);
  };
  const window = { CourseScenarios: { ...CourseScenarios, active: campus } };
  const context = { window, document: { getElementById: get, addEventListener() {} }, lucide: { createIcons() {} }, setTimeout: callback => callback() };
  vm.runInNewContext(inline, context);
  await context.prepGenerate();
  const cards = get('prep-modal-deck').innerHTML;
  assert.match(cards, /紅色卡 A/);
  assert.match(cards, /黃色卡 F/);
  assert.deepEqual([...cards.matchAll(/戰力 (\d+)/g)].map(match => Number(match[1])), Array.from({ length: 24 }, (_, i) => i + 1));
});

test('alternate scenarios preserve correct answer positions across all lessons and difficulty levels', () => {
  const rng = () => { let seed = 17; return () => (seed = (seed * 48271) % 2147483647) / 2147483647; };
  for (const grade of [7, 8]) for (let lesson = 1; lesson <= 6; lesson++) for (const level of [1, 2, 3]) {
    const page = `1150${grade}0${lesson}.html`;
    const spaceRandom = rng(), campusRandom = rng();
    for (let sample = 0; sample < 25; sample++) {
      const kind = sample % 2 ? 'debug' : 'predict';
      const space = createQuestion(page, level, spaceRandom, active, kind);
      const changed = createQuestion(page, level, campusRandom, campus, kind);
      assert.doesNotMatch(changed.prompt + changed.choices.join(), /隕石|裝備|防護門檻|補給|雷射/, `${page} level ${level}: 換情境後不能留下原本的用語`);
      assert.deepEqual(changed.choices.map((_, index) => changed.matchesChoice(index)),
        space.choices.map((_, index) => space.matchesChoice(index)), `${page} level ${level}: different rule result`);
      assert.equal(new Set(changed.choices).size, 4);
    }
  }
  const examples = [
    ['1150706.html', 3, /測試門檻.*提高測試標準後門檻再增加 5/],
    ['1150801.html', 2, /館藏索引/],
    ['1150803.html', 3, /借閱量/],
    ['1150806.html', 1, /數字卡/]
  ];
  for (const [page, level, pattern] of examples) assert.match(createQuestion(page, level, () => 0, campus).prompt, pattern);
});

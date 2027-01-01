const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { test } = require('node:test');
const { webcrypto } = require('node:crypto');
const CourseScenarios = require('../course-scenarios.js');
const campus = require('./fixtures/campus-scenario.cjs');

const source = fs.readFileSync(path.join(__dirname, '..', 'curriculum-labs.js'), 'utf8');
const promptText = element => element.innerHTML.replace(/<\/?mark[^>]*>/g, '');

function loadLab(page, scenario = CourseScenarios.active, random = Math.random, quiz = null) {
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) {
      elements.set(id, {
        innerHTML: '', textContent: '', value: '', listeners: {},
        addEventListener(type, callback) { this.listeners[type] = callback; },
        click() { if (!this.disabled && !this.hidden) this.listeners.click?.(); },
        focus() {}
      });
    }
    return elements.get(id);
  };
  const sections = [];
  const makeSection = () => ({
    className: '', innerHTML: '',
    after() {},
    setAttribute(name, value) { this[name] = value; },
    removeAttribute(name) { delete this[name]; },
    querySelector(selector) { return selector === '[data-quiz]' ? quiz : element(selector); }
  });
  const main = { appendChild() {} };
  const document = {
    querySelector(selector) { return selector === '[data-lesson-main]' ? main : null; },
    createElement() {
      const node = makeSection();
      sections.push(node);
      return node;
    }
  };
  const window = { CourseScenarios: { ...CourseScenarios, active: scenario }, location: { pathname: `/${page}` } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../lesson-labels.js'), 'utf8'), { window });
  const context = { document, window, Math: Object.assign(Object.create(Math), { random }),
    crypto: webcrypto, TextEncoder, TextDecoder, atob };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../quiz-verification.js'), 'utf8'), context);
  vm.runInNewContext(source, context);
  return Object.assign(element, { section: sections[0], sorting: sections[1] });
}

const dataRows = get => [...get('#g7-data-result').innerHTML.matchAll(/<tr><td>([A-D])<\/td><td>(\d+)<\/td><td>(\d+)<\/td><td>(是|否)<\/td><td>(\d+|？)<\/td><\/tr>/g)]
  .map(([, id, count, width, blocked, shownCost]) => ({ id, count: Number(count), width: Number(width), cost: Number(count) * Number(width), blocked: blocked === '是', shownCost }));
const total = list => list.reduce((sum, row) => sum + row.cost, 0);

{
  const get = loadLab('1150706.html');
  const result = get('#g7-data-result'), query = get('#g7-data-query'), prediction = get('#g7-data-prediction');
  const run = get('#g7-data-run'), another = get('#g7-data-new'), task = get('#g7-data-average-task');
  const passed = () => get.section['data-lesson-activity'] === '', state = () => get.section['data-task-state'];
  const rows = () => dataRows(get);
  const cheapest = () => rows().filter(row => row.blocked).sort((a, b) => a.cost - b.cost)[0].id;
  const search = id => { query.value = id; get('#g7-data-search').click(); };
  const average = value => { get('#g7-data-average').value = String(value); get('#g7-data-average-check').click(); return get('#g7-data-average-feedback').textContent; };
  assert.match(result.innerHTML, /第 1 題，共 2 題/);
  assert.match(result.innerHTML, /防護強度門檻/);
  const first = result.innerHTML;
  another.click();
  assert.notEqual(result.innerHTML, first, 'new data challenge should differ');

  // 固定示範：有完整算式，但不能抵作答。
  get('#g7-data-demo').click();
  assert.match(result.innerHTML, /固定示範/);
  assert.match(result.innerHTML, /<td>A<\/td><td>4<\/td><td>1<\/td>/);
  assert.match(result.innerHTML, /四組平均＝（4＋18＋40＋20）÷ 4＝20\.5/);
  search('A');
  prediction.value = 'B';
  run.click();
  assert.match(result.innerHTML, /最省資源的是 B/);
  assert.equal(get.section['data-round-done'], undefined, 'worked example cannot complete the practice');
  another.click();
  assert.match(result.innerHTML, /第 1 題/);
  assert.equal(prediction.value, '', 'new data case should clear old prediction');

  // 第 1 題：沒查詢不能核對；選錯要換題，而且還是第 1 題。
  prediction.value = rows().find(row => !row.blocked).id;
  run.click();
  assert.match(result.innerHTML, /先在第 1 步選一個測試編號並查詢/);
  assert.ok(rows().every(row => row.shownCost === '？'));
  search('B');
  assert.match(get('#g7-data-found').textContent, /查到 B 組.*消耗量/);
  run.click();
  assert.match(result.innerHTML, /預測不同.*再產生一題/);
  assert.equal(prediction.disabled, true);
  another.click();
  assert.match(result.innerHTML, /第 1 題/);
  prediction.value = cheapest();
  run.click();
  assert.equal(state(), 'query', 'a previous search does not carry across practice cases');
  search('A');
  // 擋得住、但不是最省的，也不算對。
  prediction.value = rows().filter(row => row.blocked).sort((a, b) => b.cost - a.cost)[0].id;
  run.click();
  assert.match(result.innerHTML, /預測不同/);
  another.click();
  search('A');
  prediction.value = cheapest();
  run.click();
  assert.equal(state(), 'next');
  assert.equal(get.section['data-round-done'], '');
  assert.equal(another.textContent, '做第 2 題');
  assert.equal(task.hidden, true);
  assert.equal(passed(), false, '只做一題不能前進');

  // 第 2 題：選對以後還要算全部四組的平均。
  another.click();
  assert.match(result.innerHTML, /第 2 題，共 2 題/);
  prediction.value = rows().find(row => !row.blocked).id;
  run.click();
  assert.equal(state(), 'retry');
  another.click();
  assert.match(result.innerHTML, /第 2 題/, '第 2 題選錯，不用從第 1 題重來');
  prediction.value = cheapest();
  run.click();
  assert.equal(state(), 'average');
  assert.equal(passed(), false, '沒填平均不能前進');
  assert.equal(another.hidden, true);
  const all = rows(), mean = total(all) / 4, valid = all.filter(row => row.blocked);
  const seen = () => result.innerHTML + get('#g7-data-average-question').innerHTML + get('#g7-data-average-feedback').textContent;
  assert.match(get('#g7-data-average-question').innerHTML, /全部四組/);
  assert.doesNotMatch(seen(), /÷|平均＝/, '送出前就顯示平均的算式或答案');
  assert.match(average(''), /先填一個數字/);
  assert.match(average(total(valid) / valid.length), /這題要算全部四組/);
  assert.match(average(total(all)), /還要再除以組數/);
  assert.match(average(mean + 1), /先把四組的消耗量加起來/);
  assert.doesNotMatch(seen(), /÷|平均＝/, '答錯時說出答案');
  assert.equal(passed(), false);
  assert.match(average(mean), /答對了/);
  assert.equal(passed(), true);
  assert.ok(result.innerHTML.includes(`（${all.map(row => row.cost).join('＋')}）÷ 4＝${mean}`));
  assert.match(result.innerHTML, /寫進紀錄表/);
  const threshold = Number(result.innerHTML.match(/門檻為 (\d+)/)[1]);
  rows().forEach(row => {
    assert.equal(Number(row.shownCost), row.cost);
    assert.equal(row.blocked, row.cost >= threshold);
  });
  another.click();
  assert.equal(passed(), true, '加練不能取消已經完成的紀錄');
}

// 每一題都真的要比較：至少兩組有效、一組無效，最省的只有一組，四組都不同，平均不用取位；四個位置都會是答案。
{
  const check = get => {
    const rows = dataRows(get), valid = rows.filter(row => row.blocked).sort((a, b) => a.cost - b.cost);
    const shown = JSON.stringify(rows);
    assert.ok(valid.length >= 2 && valid.length < 4, `有效組數不對：${shown}`);
    assert.ok(valid[0].cost < valid[1].cost, `最省的不只一組：${shown}`);
    assert.equal(new Set(rows.map(row => `${row.count}-${row.width}`)).size, 4, `參數重複：${shown}`);
    assert.equal(total(rows) * 10 / 4 % 1, 0, `平均要取位：${shown}`);
    return valid[0].id;
  };
  const get = loadLab('1150706.html'), places = new Set();
  for (let turn = 0; turn < 500; turn++) { get('#g7-data-new').click(); places.add(check(get)); }
  assert.deepEqual([...places].sort(), ['A', 'B', 'C', 'D']);
  // 亂數抽不到合格題目時，改用備用題，一樣要合格，而且不會連續兩題相同。
  for (const value of [0, .5, .999]) {
    const stuck = loadLab('1150706.html', CourseScenarios.active, () => value);
    for (let turn = 0, last = ''; turn < 8; turn++) {
      check(stuck);
      assert.notEqual(stuck('#g7-data-result').innerHTML, last);
      last = stuck('#g7-data-result').innerHTML;
      stuck('#g7-data-new').click();
    }
  }
}

for (const scenario of [CourseScenarios.active, campus]) {
  const get = loadLab('1150801.html', scenario);
  const state = get('#g8-search-state');
  const trace = get('#g8-search-trace');
  const prompt = get('#g8-search-prompt');
  const advance = get('#g8-search-advance');
  const step = get('#g8-search-step');
  const stop = get('#g8-search-stop');
  const prediction = get('#g8-search-prediction');
  const reason = get('#g8-search-reason');
  const passed = () => get.section['data-lesson-activity'] === '';
  const comparisons = () => (trace.innerHTML.match(/data-compared/g) || []).length;

  assert.match(get('#g8-search-title').textContent, /示範/);
  assert.ok(promptText(prompt).includes(CourseScenarios.inventorySearchPool(scenario)[1]));
  assert.equal(advance.hidden, true);
  step.click();
  assert.equal(comparisons(), 1);
  assert.equal(advance.hidden, true);
  step.click();
  assert.match(state.textContent, /第 2 項符合，搜尋停止/);
  assert.equal(comparisons(), 2);
  assert.equal(step.disabled, true);
  assert.equal(passed(), false);
  advance.click();

  assert.match(get('#g8-search-title').textContent, /第 1 題：預測/);
  const target = promptText(prompt).match(/「([^」]+)」/)[1];
  const items = [...trace.innerHTML.matchAll(/<span>[^<]+<\/span> (.*?) <small>/g)].map(match => match[1]);
  const index = items.indexOf(target) + 1;
  assert.ok(index >= 3);
  step.click();
  assert.match(state.textContent, /請先選預測/);
  assert.equal(comparisons(), 0);
  prediction.value = '1';
  for (let i = 0; i < index; i++) step.click();
  assert.match(state.textContent, /和預測不同/);
  assert.equal(advance.hidden, true);
  assert.equal(passed(), false);
  get('#g8-search-reset').click();
  assert.equal(prediction.value, '');
  assert.equal(comparisons(), 0);
  assert.ok(promptText(prompt).includes(target));
  prediction.value = String(index);
  for (let i = 0; i < index; i++) step.click();
  assert.match(state.textContent, /預測正確/);
  assert.equal(advance.hidden, false);
  advance.click();

  assert.match(get('#g8-search-title').textContent, /第 2 題：接手/);
  assert.ok(!trace.innerHTML.includes(promptText(prompt).match(/「([^」]+)」/)[1]));
  assert.equal(comparisons(), 2);
  stop.click();
  assert.match(state.textContent, /第 3 項還沒檢查/);
  for (let i = 0; i < 3; i++) step.click();
  assert.equal(comparisons(), 5);
  assert.equal(passed(), false);
  stop.click();
  assert.match(state.textContent, /請先選出.*理由/);
  reason.value = 'last';
  stop.click();
  assert.equal(passed(), false);
  reason.value = 'all';
  stop.click();
  assert.match(state.textContent, /全部 5 項.*兩題都通過/);
  assert.equal(passed(), true);
}

{
  const optionOrder = new Set();
  const decks = new Set();
  const parseCards = text => text.match(/［([\d、]+)］/)[1].split('、').map(Number);
  for (const random of [() => 0, () => 0.4, () => 0.8]) {
    const get = loadLab('1150805.html', CourseScenarios.active, random);
    const passed = () => get.sorting['data-lesson-activity'] === '';
    const state = get('#g8-sort-state');
    const question = get('#g8-sort-question');
    const choice = get('#g8-shuffle-choice');
    const original = parseCards(promptText(get('#g8-shuffle-prompt')));
    decks.add(original.join(','));
    const options = Array.from(choice.innerHTML.matchAll(/<option value="(\w+)">(.*?)<\/option>/g));
    optionOrder.add(options.map(([, value]) => value).join(','));
    for (const [, value, label] of options) {
      const sorted = parseCards(label).sort((a, b) => a - b);
      assert.equal(sorted.join(',') === original.join(','), value === 'valid');
    }

    choice.value = 'extra';
    get('#g8-shuffle-check').click();
    assert.match(get('#g8-shuffle-state').textContent, /總張數相同.*少了一張/);
    assert.equal(get.sorting.hidden, undefined);
    assert.equal(get.sorting['data-route-locked'], '');
    assert.match(promptText(question), /比較 \d+ 和 \d+/);
    assert.equal(get.section['data-lesson-activity'], undefined);
    assert.equal(passed(), false);
    assert.equal(get.section['data-lesson-activity'], undefined, 'sorting is initialized after reload without completing shuffle again');
    for (let comparison = 0; comparison < 2; comparison++) {
      const [, left, right] = promptText(question).match(/比較 (\d+) 和 (\d+)/);
      const swap = Number(left) > Number(right);
      get(swap ? '#g8-sort-keep' : '#g8-sort-swap').click();
      assert.match(state.textContent, /再試一次/);
      get(swap ? '#g8-sort-swap' : '#g8-sort-keep').click();
    }
    assert.deepEqual(parseCards(state.textContent), original);
    assert.equal(passed(), false);
    get('#g8-sort-stop').value = 'pair';
    get('#g8-sort-check').click();
    assert.equal(passed(), false);
    get('#g8-sort-stop').value = 'round';
    get('#g8-sort-check').click();
    assert.equal(passed(), true);
    assert.deepEqual(parseCards(get('#g8-sort-report').value), original);
    assert.match(get('#g8-sort-report').value, /完整一輪都沒交換/);
    get('#g8-sort-retry').click();
    assert.equal(passed(), false);
    assert.equal(get('#g8-sort-evidence').hidden, true);
    assert.equal(get('#g8-sort-report').value, '');
    assert.equal(get('#g8-sort-stop').disabled, false);
    assert.equal(get('#g8-sort-actions').hidden, false);
    assert.match(promptText(question), /比較 \d+ 和 \d+/);

    choice.value = 'valid';
    get('#g8-shuffle-check').click();
    assert.equal(get.section['data-lesson-activity'], '');
    assert.match(get('#g8-shuffle-state').textContent, /開始洗牌實作/);
    get('#g8-shuffle-retry').click();
    assert.equal(get.section['data-lesson-activity'], undefined);
    assert.equal(choice.value, '');
    assert.equal(choice.disabled, false);
    assert.equal(get('#g8-shuffle-retry').hidden, true);
  }
  assert.ok(decks.size > 1);
  assert.ok(optionOrder.size > 1);
}

{
  const get = loadLab('1150706.html', campus);
  get('#g7-data-demo').click();
  get('#g7-data-prediction').value = 'B';
  get('#g7-data-run').click();
  const result = get('#g7-data-result').innerHTML;
  assert.match(result, /緩衝強度門檻為 15/);
  assert.match(result, /<th>攔住測試球<\/th>/);
  assert.match(result, /最省資源的是 B（消耗量 18）.*再產生一題/);
}

{
  const get = loadLab('1150806.html', campus);
  const options = get('#g8-module-options');
  for (const name of campus.duel.modules) {
    assert.ok(options.innerHTML.includes(name));
    options.listeners.click({ target: { dataset: { module: name } } });
  }
  assert.match(get('#g8-module-state').textContent, /建立數字卡庫 → 洗牌數字卡 → 分配數字卡 → 逐項比較。順序正確/);
}

for (const [page, quizType, count] of [['1150701.html', 'g7-safety', 3], ['1150802.html', 'g8-ethics', 2]]) {
  test(`${quizType}: shuffled questions retain grading and can be restarted`, async () => {
    let controls, choice, markup;
    const quiz = {
      dataset: { quiz: quizType },
      set innerHTML(text) {
        markup = text;
        choice = undefined;
        const button = (hidden = false) => ({
          hidden, disabled: false, addEventListener(_type, callback) { this.press = callback; }
        });
        controls = new Map([
          ['fieldset', { querySelector: () => choice }], ['[role="status"]', {}],
          ['[data-quiz-check]', button()], ['[data-quiz-next]', button(true)],
          ['[data-quiz-retry]', button(true)], ['input', { focus() {} }]
        ]);
      },
      querySelector: selector => controls.get(selector)
    };
    const get = loadLab(page, CourseScenarios.active, () => 0.4, quiz);
    const label = suffix => quiz.querySelector('[data-quiz-' + suffix + ']');
    for (let attempt = 0; attempt < 2; attempt++) {
      assert.match(markup, /<legend class="lesson-question" data-question-label="第 1 題 \/ 共 [23] 題">/);
      assert.equal(label('retry').hidden, true);
      assert.equal(get.section['data-lesson-activity'], undefined);
      for (let i = 0; i < count; i++) {
        const options = Array.from(markup.matchAll(/value="(\d)"> ([^<]+)<\/label>/g));
        const appropriate = option => /^(用角色代號|確認授權並|不要輸入|自己錄製|先確認授權及)/.test(option[2]);
        choice = { value: options.find(option => !appropriate(option))[1] };
        await label('check').press();
        assert.match(quiz.querySelector('[role="status"]').textContent, /再想想/);
        assert.equal(label('next').hidden, true);
        choice = { value: options.find(appropriate)[1] };
        await label('check').press();
        assert.match(quiz.querySelector('[role="status"]').textContent, /正確/);
        if (i + 1 < count) label('next').press();
      }
      assert.equal(get.section['data-lesson-activity'], '');
      assert.equal(label('retry').hidden, false);
      label('retry').press();
    }
  });
}

console.log('curriculum-labs challenges passed');

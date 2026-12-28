const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const test = require('node:test');
const { webcrypto } = require('node:crypto');
const CourseScenarios = require('../course-scenarios.js');

function loadLesson(filename, random = Math.random) {
  const html = fs.readFileSync(path.join(__dirname, '..', filename), 'utf8');
  const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)]
    .map(match => match[1]).filter(script => script.trim());
  const elements = new Map();
  const timers = new Set();
  const node = id => ({
    id, value: '', textContent: '', innerHTML: '', className: '', listeners: {}, children: [],
    get valueAsNumber() { return String(this.value).trim() ? Number(this.value) : NaN; },
    options: ['3', '4', '5', '6', 'custom'].map(value => ({ value })),
    setAttribute(name, value) { this[name] = value; },
    removeAttribute(name) { delete this[name]; },
    hasAttribute(name) { return Object.hasOwn(this, name); },
    getAttribute(name) { return this.hasAttribute(name) ? this[name] : null; },
    toggleAttribute(name, enabled) { if (enabled) this.setAttribute(name, ''); else this.removeAttribute(name); },
    addEventListener(name, callback) { this.listeners[name] = callback; },
    appendChild() {}, append() {}, focus() {}, select() {}, cloneNode() { return node(); },
    classList: { add() {}, remove() {}, replace() {}, toggle() {} }
  });
  const get = id => {
    if (!elements.has(id)) elements.set(id, node(id));
    return elements.get(id);
  };
  const context = {
    document: { getElementById: get, addEventListener() {}, createElement: () => node(), createElementNS: () => node() },
    window: { CourseScenarios, addEventListener() {} }, Math: Object.assign(Object.create(Math), { random }),
    crypto: webcrypto, TextEncoder, TextDecoder, atob, lucide: { createIcons() {} },
    setInterval(callback) { timers.add(callback); return callback; },
    clearInterval(callback) { timers.delete(callback); },
    setTimeout(callback) { callback(); }
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../quiz-verification.js'), 'utf8'), context);
  scripts.forEach(script => vm.runInNewContext(script, context, { filename }));
  const finishDrawing = () => {
    for (let step = 0; timers.size && step < 200; step++) {
      for (const callback of timers) callback();
    }
    assert.equal(timers.size, 0, 'drawing should complete');
  };
  return { context, get, finishDrawing };
}

test('block diagnostic highlights questions, seals every solution, and still scores attempts', async () => {
  const { context, get } = loadLesson('1150701.html');
  const questions = vm.runInNewContext('[...basicPool, ...advancedPool]', context);
  const verifier = context.window.QuizVerification;
  for (const { q, seal, options, ...data } of questions) {
    const markup = context.questionMarkup(q);
    const marks = markup.match(/<mark class="quiz-keyword">[^<]+<\/mark>/g) || [];
    assert.ok(marks.length >= 1 && marks.length <= 2, q);
    assert.equal(markup.replace(/<\/?mark[^>]*>/g, ''), CourseScenarios.escapeHtml(q.replace(/\[\[|\]\]/g, '')));
    assert.equal('ans' in data, false);
    const matching = await Promise.all(options.map((_, i) => verifier.verify(seal, i)));
    assert.equal(matching.filter(Boolean).length, 1);
  }
  const options = [];
  const container = get('quiz-options-container');
  container.appendChild = button => options.push(button);
  container.querySelectorAll = () => options.slice(-4);
  context.startQuiz();
  assert.match(get('quiz-question-text').innerHTML, /<mark class="quiz-keyword">/);
  assert.equal(options.length, 4);
  assert.ok(options.every(button => !button.innerHTML.includes('quiz-keyword')));
  const current = vm.runInNewContext('currentQuizQuestions[0]', context);
  const valid = await Promise.all(current.options.map(({ slot }) => verifier.verify(current.seal, slot)));
  await Promise.all([context.selectAnswer(valid.indexOf(true)), context.selectAnswer(valid.indexOf(true))]);
  assert.equal(vm.runInNewContext('currentScore', context), 1);
});

test('block diagnostic keeps the question open until the right block is chosen', async () => {
  const { context, get } = loadLesson('1150701.html');
  const options = [];
  const container = get('quiz-options-container');
  container.appendChild = button => options.push(button);
  container.querySelectorAll = () => options.slice(-4);
  context.startQuiz();
  const current = vm.runInNewContext('currentQuizQuestions[0]', context);
  const valid = await Promise.all(current.options.map(({ slot }) => context.window.QuizVerification.verify(current.seal, slot)));
  await context.selectAnswer(valid.indexOf(false));
  assert.match(get('quiz-check-status').textContent, /再想想/);
  assert.equal(vm.runInNewContext('currentQIndex', context), 0);
  await context.selectAnswer(valid.indexOf(true));
  assert.equal(vm.runInNewContext('currentScore', context), 0, '第二次才答對不計入第一次答對');
  assert.equal(get('quiz-check-status').textContent, '');
});

{
  const { context, get } = loadLesson('1150702.html');
  for (const [kind, ids] of [
    ['seq', ['seq-a', 'seq-b']],
    ['sel', ['sel-hw', 'sel-test', 'sel-daily']],
    ['rep', ['iter-n']]
  ]) {
    context.setNumericExercise(kind);
    const first = ids.map(id => get(id).value).join(',');
    context.setNumericExercise(kind);
    assert.notEqual(ids.map(id => get(id).value).join(','), first, `${kind} should change`);
    context.setNumericExercise(kind, true);
    assert.match(get(kind === 'rep' ? 'iter-out' : `${kind}-out`).textContent, /固定示範/);
  }
  assert.equal(get('seq-a').value, 10);
  assert.equal(get('iter-n').value, 10);
}

const ipoHtml = fs.readFileSync(path.join(__dirname, '..', '1150702.html'), 'utf8');
const choicesIn = (html, field) => {
  const select = html.match(new RegExp(`<select id="${field}"[^>]*>([\\s\\S]*?)<\\/select>`))[1];
  return Array.from(select.matchAll(/<option value="([0-9a-f]{8})">([^<]+)<\/option>/g), ([, value, label]) => ({ value, label }));
};
const ipoFields = kind => ['input', 'proc', 'out'].map(role => `sel-${kind}-${role}`);
const ipoLabels = [/^提供/, /^(將|加權|計數)/, /^(顯示|在畫面顯示)/];
const withOptions = (field, list) => {
  field.options = [{ value: '', textContent: '請選擇...' }, ...list.map(({ value, label }) => ({ value, textContent: label }))];
  Object.defineProperty(field, 'selectedOptions', { configurable: true, get: () => field.options.filter(option => option.value === field.value) });
};
test('IPO choices use opaque values and only the matching input, processing and output pass', async () => {
  const { context, get } = loadLesson('1150702.html');
  for (const [kind, verify] of [['seq', context.checkSeqIPO], ['sel', context.checkSelIPO], ['rep', context.checkRepIPO]]) {
    assert.ok(ipoHtml.includes(`body:has(#${kind}-ipo-msg[data-lesson-activity]) #${kind}-ipo-followup`));
    assert.ok(ipoHtml.includes(`id="${kind}-ipo-followup" class="ipo-followup`));
    const fields = ipoFields(kind);
    if (kind === 'sel') {
      get('sel-out').setAttribute('data-lesson-activity', 'both');
      context.showSelectionTrialProgress();
    }
    const choices = fields.map(id => choicesIn(ipoHtml, id));
    choices.forEach(list => assert.equal(new Set(list.map(choice => choice.value)).size, 3));
    fields.forEach((id, index) => withOptions(get(id), choices[index]));
    const message = get(`${kind}-ipo-msg`);
    const pick = order => fields.forEach((id, index) => { get(id).value = choices[index].find(choice => ipoLabels[order[index]].test(choice.label)).value; });
    pick([0, 0, 2]);
    await verify();
    assert.match(message.textContent, /選了兩次/);
    pick([0, 2, 1]);
    await verify();
    assert.match(message.textContent, /「處理」和「輸出」再想想/, `${kind}: feedback names only the wrong rows`);
    assert.equal(message['data-lesson-activity'], undefined, `${kind}: wrong labels must fail`);
    fields.forEach((id, index) => { get(id).value = choices[index].find(choice => ipoLabels[index].test(choice.label)).value; });
    await verify();
    assert.equal(message['data-lesson-activity'], '', `${kind}: correct IPO categories must pass`);
  }
});

test('selection trials guide students to both outcomes before unlocking IPO', async () => {
  const fields = ['sel-hw', 'sel-test', 'sel-daily'];
  for (const [score, first, firstLabel, secondLabel] of [[60, 'pass', '及格', '不及格'], [59, 'fail', '不及格', '及格']]) {
    const { context, get } = loadLesson('1150702.html');
    const output = get('sel-out');
    const marker = () => output.getAttribute('data-lesson-activity');
    const progress = get('sel-trial-progress');
    const ipo = get('sel-ipo-quiz');
    context.initSelGame();
    assert.match(progress.textContent, /0／2/);
    assert.equal(ipo.hidden, true);
    context.runSelCalc();
    assert.equal(marker(), null, 'blank grades must not count as a failing test');
    ipoFields('sel').forEach((id, index) => { get(id).value = choicesIn(ipoHtml, id).find(choice => ipoLabels[index].test(choice.label)).value; });
    await context.checkSelIPO();
    assert.equal(get('sel-ipo-msg').hasAttribute('data-lesson-activity'), false);
    fields.forEach(id => { get(id).value = score; });
    context.runSelCalc();
    assert.equal(marker(), first);
    assert.match(progress.textContent, new RegExp(`1／2.*已測${firstLabel}.*再產生一題.*測出${secondLabel}`));
    context.runSelCalc();
    assert.equal(marker(), first);
    assert.equal(ipo.hidden, true);
    context.setNumericExercise('sel');
    assert.match(progress.textContent, new RegExp(`1／2.*按「判斷成績」測出${secondLabel}`));
    assert.equal(marker(), first, 'loading data alone must not count as running a test');
    context.runSelCalc();
    assert.equal(marker(), 'both');
    assert.match(progress.textContent, /2／2.*輸入、處理、輸出/);
    assert.equal(ipo.hidden, false);
    await context.checkSelIPO();
    assert.equal(get('sel-ipo-msg').hasAttribute('data-lesson-activity'), true);
    context.runSelCalc();
    assert.equal(marker(), 'both');
  }
});

{
  const { context, get } = loadLesson('1150703.html');
  context.newPolygonCase();
  const first = get('poly-n').value;
  context.newPolygonCase();
  assert.notEqual(get('poly-n').value, first);
  assert.equal(get('poly-angle').value, '', 'angle should remain for the student to solve');
  context.setPolygonPreset(4);
  assert.equal(get('poly-n').value, 4);
}

{
  const { context, get } = loadLesson('1150704.html');
  context.newSpiralCase();
  const first = get('spiral-angle').value;
  context.newSpiralCase();
  assert.notEqual(get('spiral-angle').value, first);
  context.setSpiral(90);
  assert.equal(get('spiral-angle').value, 90);
}

{
  const { context, get } = loadLesson('1150705.html');
  const signature = () => `${get('mandala-shape-select').value === 'custom' ? get('mandala-shape-custom').value : get('mandala-shape-select').value},${get('mandala-count').value}`;
  context.newMandalaCase();
  const first = signature();
  context.newMandalaCase();
  assert.notEqual(signature(), first);
  context.setMandalaPreset(4, 12);
  assert.equal(signature(), '4,12');
}

{
  const { context, get } = loadLesson('1150706.html');
  const ids = ['shield-sides-select', 'shield-count', 'shield-spacing', 'shield-thickness'];
  const signature = () => ids.map(id => get(id).value).join(',');
  context.newDefenseCase();
  const first = signature();
  context.newDefenseCase();
  assert.notEqual(signature(), first);
  context.setDefenseCase(5, 5, 50, 3);
  assert.equal(signature(), '5,5,50,3');
}

test('flow hints show the sequence, decision or loop used in the practice', () => {
  const { context } = loadLesson('1150702.html');
  const hint = context.window.structureFlowHint;
  assert.match(hint('seq'), /開始.*輸入 A 值<\/div>.*輸入 B 值<\/div>.*平均數 = \(A\+B\)\/2.*輸出平均數.*結束/s);
  assert.match(hint('sel'), /輸入作業成績<\/div>.*輸入測驗成績<\/div>.*輸入平時表現<\/div>.*總分 ≥ 60？.*是 → 結果為及格.*否 → 結果為未及格.*輸出總分和結果/s);
  assert.match(hint('rep'), /讀取輸入值，存入 N.*數字和總和都設為 0.*重複N次.*數字加 1.*總和 = 總和 \+ 數字.*輸出總和/s);
});

test('the line drawing animation and program review become available after assembly', () => {
  const { context, get } = loadLesson('1150703.html');
  const html = fs.readFileSync(path.join(__dirname, '..', '1150703.html'), 'utf8');
  assert.match(html, /id="pen-svg-container"[\s\S]*?<details id="pen-program-review"[^>]*\bhidden\b/);
  const review = get('pen-program-review');
  const animation = get('pen-svg-container');
  const message = get('pen-flow-msg');
  let scrolls = 0;
  animation.scrollIntoView = () => { scrolls++; };
  context.initPenGame();
  assert.equal(review.hidden, true);
  [1, 2, 3, 4, 5].forEach(id => context.tryPlacePenItem(id));
  assert.equal(review.hidden, true);
  context.tryPlacePenItem(6);
  assert.equal(review.hasAttribute('hidden'), false);
  assert.match(message.innerHTML, /播放直線動畫/);
  assert.doesNotMatch(message.innerHTML, /右側/);
  assert.match(animation.innerHTML, /<svg/);
  assert.equal(scrolls, 0);
  context.playPenAnimation(true);
  assert.equal(scrolls, 1);
  review.open = true;
  context.initPenGame();
  assert.equal(review.hidden, true);
  assert.equal(review.open, false);
});

test('completed flow puzzles lead to standalone practice without revealing the blocks', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', '1150702.html'), 'utf8');
  assert.doesNotMatch(html, /成功！積木對照|(?:seq|sel|rep)-scratch-(?:wrapper|list)/);
  const { context, get } = loadLesson('1150702.html');
  for (const [kind, count, next, init, place] of [
    ['seq', 6, '開始平均數實作', context.initSeqGame, context.tryPlaceSeqItem],
    ['sel', 10, '開始及格判斷實作', context.initSelGame, context.tryPlaceSelItem],
    ['rep', 9, '開始累加實作', context.initRepGame, context.tryPlaceRepItem]
  ]) {
    const message = get(`${kind}-flow-msg`);
    init();
    for (let id = 1; id < count; id++) place(id);
    assert.equal(message['data-lesson-activity'], undefined);
    place(count);
    assert.equal(message['data-lesson-activity'], '');
    assert.equal(message.textContent, `流程排對了。按下方的「${next}」，照流程自己排積木。`);
    init();
    assert.equal(message['data-lesson-activity'], undefined);
  }
});

test('a finished structure reopens its flow after reload and can be replayed without answering IPO again', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', '1150702.html'), 'utf8');
  assert.match(html, /\[data-l2-review\] \.ipo-followup \{ display: block; \}/);
  for (const [id, suffix, count] of [['seq', 'Seq', 6], ['sel', 'Sel', 10], ['rep', 'Rep', 9]]) {
    const { context, get } = loadLesson('1150702.html');
    const view = get('l2-content-' + id);
    const ipo = get(id + '-ipo-msg');
    const flow = get(id + '-flow-msg');
    assert.ok(html.includes('onclick="reset' + suffix + 'Flow()"'));
    assert.equal(view.hasAttribute('data-l2-review'), false);

    context.switchL2Tab(id, false, true);
    assert.equal(view.hasAttribute('data-l2-review'), true);
    assert.equal(ipo.hasAttribute('data-lesson-activity'), false);
    assert.equal(vm.runInNewContext('c' + suffix + '.length', context), count);
    for (let index = 1; index <= count; index++) context['tryPlace' + suffix + 'Item'](index);
    assert.equal(flow.hasAttribute('data-lesson-activity'), true);
    assert.match(flow.textContent, /下方的「重做積木實作」/);

    context.switchL2Tab(id === 'seq' ? 'sel' : 'seq');
    assert.equal(view.hasAttribute('data-l2-review'), false);
    context.switchL2Tab(id, false, true);
    assert.equal(flow.hasAttribute('data-lesson-activity'), true);
    ipo.setAttribute('data-lesson-activity', '');
    context['reset' + suffix + 'Flow']();
    assert.equal(flow.hasAttribute('data-lesson-activity'), false);
    assert.equal(ipo.hasAttribute('data-lesson-activity'), true);
    assert.equal(vm.runInNewContext('c' + suffix + '.length', context), count);
    context.switchL2Tab(id);
    assert.equal(view.hasAttribute('data-l2-review'), false);
    assert.equal(ipo.hasAttribute('data-lesson-activity'), false);
  }
});

test('polygon progress reports what is missing and accepts any completed open triangle run', () => {
  const { context, get, finishDrawing } = loadLesson('1150703.html');
  const draw = angle => {
    get('poly-angle').value = angle;
    context.runPolygonLab();
    finishDrawing();
  };
  const progress = get('poly-progress');
  const next = get('poly-next-task');
  const complete = () => progress.hasAttribute('data-lesson-activity');
  context.setPolygonPreset(3);
  draw(120);
  assert.match(next.textContent, /試填 90°/);
  assert.equal(get('poly-progress-trial').textContent, '未完成');
  draw(100);
  assert.equal(get('poly-progress-trial').textContent, '已完成');
  assert.equal(get('poly-progress-triangle').textContent, '未完成');
  assert.match(next.textContent, /改為 360° ÷ 3/);
  draw(120);
  assert.match(next.textContent, /選「正五邊形」/);
  context.setPolygonPreset(5);
  draw(72);
  assert.match(next.textContent, /按畫布下方的「3\. 再產生一題」/);
  context.setPolygonPreset(6);
  draw(60);
  assert.equal(complete(), false, 'a preset is not a generated challenge');
  context.newPolygonCase();
  const sides = Number(get('poly-n').value);
  assert.match(next.textContent, new RegExp(`本次新題是正 ${sides} 邊形`));
  draw(360 / sides + 1);
  assert.equal(complete(), false);
  context.setPolygonPreset(4);
  draw(90);
  context.setPolygonPreset(sides);
  draw(360 / sides);
  assert.equal(complete(), true);
  assert.match(next.textContent, /可以按「開始積木實作」/);
  context.setPolygonPreset(3);
  assert.equal(complete(), true);
});

test('guided polygons require the requested side count and angle before the next task', () => {
  const { context, get, finishDrawing } = loadLesson('1150703.html');
  const simulator = get('polygon-simulator');
  const transitions = [];
  const focused = [];
  context.document.body = { classList: { contains: name => name === 'lesson-book-active' } };
  context.Event = class { constructor(type) { this.type = type; } };
  context.window.LessonRoute = { showTask: selector => focused.push(selector) };
  simulator.querySelector = get;
  simulator.dispatchEvent = event => transitions.push(event.type);
  const sides = get('poly-n');
  const state = () => simulator.getAttribute('data-task-state');
  const action = () => get('poly-task-action').textContent;
  const complete = key => get('poly-progress-' + key).hasAttribute('data-lesson-activity');
  const draw = (edges, angle) => {
    sides.value = String(edges);
    get('poly-angle').value = String(angle);
    get('poly-angle').listeners.input();
    context.runPolygonLab();
    finishDrawing();
    return action();
  };
  context.startPolygonTasks();
  assert.deepEqual([...get('poly-question').innerHTML.matchAll(/<mark class="quiz-keyword">([^<]+)<\/mark>/g)].map(match => match[1]),
    ['三角形的邊數', '每次右轉 90°', '終點會不會回到起點']);
  assert.equal(sides.disabled, false);
  assert.equal(get('poly-angle').disabled, false);
  assert.equal(sides.value, '');
  assert.equal(get('poly-angle').value, '');
  sides.value = '3';
  sides.listeners.input();
  assert.equal(state(), 'ready');
  get('poly-angle').value = '90';
  get('poly-angle').listeners.input();
  assert.equal(state(), 'configured');
  draw(3.5, 90);
  assert.match(get('poly-feedback').textContent, /整數/);
  assert.equal(complete('trial'), false);
  assert.equal(draw(4, 90), '修改本題');
  assert.match(get('poly-feedback').textContent, /畫了 4 條邊/);
  assert.equal(complete('trial'), false);
  context.continuePolygonTask();
  assert.equal(focused.at(-1), '#poly-n');
  assert.equal(sides.value, '4');
  assert.equal(get('poly-angle').value, '90');
  assert.equal(draw(3, 100), '修改本題');
  assert.equal(complete('trial'), false);
  assert.equal(draw(3, 90), '修正三角形');
  context.continuePolygonTask();
  assert.equal(sides.value, '3');
  assert.equal(get('poly-angle').value, '90');
  assert.equal(draw(5, 72), '修改本題');
  assert.equal(complete('pentagon'), false, 'closing a different shape cannot pre-complete a later task');
  assert.equal(draw(3, 100), '修改本題');
  context.continuePolygonTask();
  assert.equal(sides.value, '3');
  assert.equal(get('poly-angle').value, '100');
  assert.equal(focused.at(-1), '#poly-angle');
  assert.equal(draw(3, 120), '挑戰五邊形');
  context.continuePolygonTask();
  assert.equal(sides.value, '');
  assert.equal(get('poly-angle').value, '');
  assert.equal(draw(3, 120), '修改本題');
  assert.equal(complete('pentagon'), false);
  assert.equal(draw(5, 144), '修改本題', 'a closed star does not make one full turn');
  assert.equal(draw(5, 72), '抽一個新圖形');
  context.continuePolygonTask();
  const prompt = get('poly-question').innerHTML;
  const target = Number(prompt.match(/正 (\d+) 邊形/)[1]);
  assert.equal(sides.value, '');
  assert.equal(get('poly-angle').value, '');
  assert.equal(draw(5, 72), '修改本題');
  assert.equal(get('poly-progress').hasAttribute('data-lesson-activity'), false);
  context.continuePolygonTask();
  assert.equal(get('poly-question').innerHTML, prompt);
  assert.equal(draw(target, 360 / target), '開始積木實作');
  assert.equal(get('poly-progress').hasAttribute('data-lesson-activity'), true);
  context.continuePolygonTask();
  assert.deepEqual(transitions, ['lessonbookadvance']);
});

test('polygon rule requires both observations before unlocking the general formula', () => {
  const { context, get } = loadLesson('1150703.html');
  const event = { preventDefault() {} };
  const rule = get('polygon-rule');
  get('polygon-rule-triangle').value = '360';
  get('polygon-rule-pentagon').value = '365';
  context.checkPolygonObservation(event);
  assert.equal(rule.getAttribute('data-task-state'), null);
  get('polygon-rule-pentagon').value = '360';
  context.checkPolygonObservation(event);
  assert.equal(rule.getAttribute('data-task-state'), 'formula');
  get('polygon-rule-total').value = '360';
  get('polygon-rule-operation').value = 'multiply';
  context.checkPolygonRule(event);
  assert.equal(rule.hasAttribute('data-lesson-activity'), false);
  get('polygon-rule-operation').value = 'divide';
  context.checkPolygonRule(event);
  assert.equal(rule.hasAttribute('data-lesson-activity'), true);
  assert.equal(get('polygon-rule-result').hidden, false);
});

test('spiral requires an accurate prediction with the new increment', () => {
  const { context, get, finishDrawing } = loadLesson('1150704.html');
  context.setSpiral(90);
  context.runSpiralLab();
  finishDrawing();
  context.newSpiralCase();
  const increment = get('spiral-increment').textContent;
  const round = Number(get('spiral-prediction-prompt').innerHTML.match(/第 (\d+) 次/)[1]);
  const feedback = get('spiral-feedback');
  get('spiral-prediction').value = increment;
  context.runSpiralLab();
  assert.match(feedback.textContent, /再試一次/);
  assert.equal(feedback['data-lesson-activity'], undefined);
  get('spiral-prediction').value = round * increment;
  context.runSpiralLab();
  finishDrawing();
  assert.equal(feedback['data-lesson-activity'], '');
});

test('mandala changes one parameter and verifies total edges', () => {
  const { context, get, finishDrawing } = loadLesson('1150705.html');
  context.setMandalaPreset(4, 12);
  context.runLabAnimation();
  finishDrawing();
  context.newMandalaCase();
  const sides = context.getMandalaShape();
  const count = Number(get('mandala-count').value);
  assert.notEqual(sides === 4, count === 12);
  const feedback = get('mandala-feedback');
  get('mandala-prediction').value = 48;
  context.runLabAnimation();
  assert.match(feedback.textContent, /再試一次/);
  assert.equal(feedback['data-lesson-activity'], undefined);
  get('mandala-prediction').value = sides * count;
  context.runLabAnimation();
  finishDrawing();
  assert.equal(feedback['data-lesson-activity'], '');
});

test('draw deletion checks current position even when it differs from the seat', async () => {
  const { context, get } = loadLesson('1150804.html');
  vm.runInNewContext('classList = [2, 7, 11, 23]', context);
  const draw = context.drawClassData();
  for (let i = 0; i < 20 && !get('draw-delete-form').listeners.submit; i++) await Promise.resolve();
  if (!get('draw-delete-form').listeners.submit) await draw;
  const selected = Number(get('sim-status-text').textContent.match(/座號 (\d+)/)[1]);
  const position = [2, 7, 11, 23].indexOf(selected) + 1;
  assert.doesNotMatch(get('sim-modal-overlay').innerHTML, /value="/);
  const submit = get('draw-delete-form').listeners.submit;
  get('draw-delete-position').value = position === 1 ? 2 : 1;
  submit({ preventDefault() {} });
  assert.match(get('draw-delete-feedback').textContent, /項次的座號不同/);
  assert.equal(vm.runInNewContext('classList.length', context), 4);
  get('draw-delete-position').value = position;
  submit({ preventDefault() {} });
  await draw;
  assert.equal(vm.runInNewContext(`classList.includes(${selected})`, context), false);
  assert.equal(vm.runInNewContext('classList.length', context), 3);
});

test('draw block questions keep choices available and withhold answers', async () => {
  const { context, get } = loadLesson('1150804.html');
  context.initScratchPuzzle2();
  const task = get('scratch-puzzle-container');
  for (let id = 0; id < 7; id++) {
    const items = Array.from(task.innerHTML.matchAll(/clickScratchPoolItem\((\d+)\)/g), match => Number(match[1]));
    assert.equal(items.length, 7);
    const { seal, feedback } = vm.runInNewContext(`Q_FLOW[${id}]`, context);
    const { verify, decodeFeedback } = context.window.QuizVerification;
    const explanation = decodeFeedback(feedback);
    assert.ok(!task.innerHTML.includes(explanation));
    const matching = await Promise.all(items.map(item => verify(seal, item)));
    assert.equal(matching.filter(Boolean).length, 1);
    await context.window.clickScratchPoolItem(items[matching.indexOf(false)]);
    assert.match(get('sp-feedback').textContent, /再試一次/);
    await context.window.clickScratchPoolItem(items[matching.indexOf(true)]);
    assert.ok(task.innerHTML.includes(explanation));
  }
  assert.equal(task['data-lesson-activity'], '');
});

test('melody varies the playback count and checks the positions printed on screen', () => {
  const event = { preventDefault() {} };
  for (let played = 1; played <= 4; played++) {
    const { context, get } = loadLesson('1150802.html', () => (played - 0.5) / 4);
    const html = vm.runInNewContext('renderLessonDetail(lesson)', context);
    assert.ok(html.includes(`播完 ${played} 個音`));
    const form = get('melody-index-check');
    const first = get('melody-index-first');
    const after = get('melody-index-after');
    const feedback = get('melody-index-feedback');
    first.value = '1';
    after.value = String(played);
    context.checkMelodyPositions(event);
    assert.equal(first.getAttribute('aria-invalid'), 'false');
    assert.equal(after.getAttribute('aria-invalid'), 'true');
    assert.match(feedback.textContent, new RegExp(`^第 2 題.*加 ${played} 次`));
    assert.equal(form.hasAttribute('data-lesson-activity'), false);
    first.value = '2';
    after.value = String(played + 1);
    context.checkMelodyPositions(event);
    assert.match(feedback.textContent, /^第 1 題/);
    assert.equal(form.hasAttribute('data-lesson-activity'), false);
    first.value = '1';
    context.checkMelodyPositions(event);
    assert.equal(form.hasAttribute('data-lesson-activity'), true);
    assert.ok(feedback.textContent.includes(`第 ${played + 1} 項`));
    context.resetMelodyPositions();
    assert.equal(form.hasAttribute('data-lesson-activity'), false);
    assert.equal(after.hasAttribute('aria-invalid'), false);
  }
});

test('accumulator warmup accepts only the complete matching combination', async () => {
  const { context, get } = loadLesson('1150803.html');
  const next = get('btn-warm-next');
  get('warm-loop-bar').style = {};
  context.warmNextStep();
  assert.equal(vm.runInNewContext('warmLoopCount', context), 0);
  assert.equal(next.hasAttribute('data-lesson-activity'), false);
  const html = fs.readFileSync(path.join(__dirname, '../1150803.html'), 'utf8');
  const fields = Array.from({ length: 5 }, (_, index) => `q-blank-${index + 1}`);
  const words = ['序號', '改變', '累加值', '累加值', '序號'];
  const choices = fields.map(id => choicesIn(html, id));
  fields.forEach((id, index) => { get(id).value = choices[index].find(choice => choice.label === words[index]).value; });
  fields.forEach((id, index) => withOptions(get(id), choices[index]));
  const firstVal = get(fields[0]).value;
  get(fields[0]).value = choices[0].find(choice => choice.value !== firstVal).value;
  await context.checkWarmupAnswers();
  assert.match(get('warmup-quiz-feedback').innerHTML, /第 1 格再想想/);
  context.crypto = undefined;
  get(fields[0]).value = firstVal;
  await context.checkWarmupAnswers();
  assert.match(get('warmup-quiz-feedback').textContent, /目前無法檢查/);
  assert.ok(fields.every(id => !get(id).disabled));
  context.crypto = webcrypto;
  // 累加值＝序號＋累加值，加號兩邊對調也算對；其他格填錯仍然不行。
  const pickWord = (index, word) => { get(fields[index]).value = choices[index].find(choice => choice.label === word).value; };
  pickWord(3, '序號'); pickWord(4, '累加值');
  const swapped = loadLesson('1150803.html');
  swapped.get('warm-loop-bar').style = {};
  fields.forEach((id, index) => { withOptions(swapped.get(id), choices[index]); swapped.get(id).value = get(id).value; });
  await swapped.context.checkWarmupAnswers();
  assert.match(swapped.get('warmup-quiz-feedback').innerHTML, /五個空格都選對/);
  pickWord(4, '序號');
  await context.checkWarmupAnswers();
  assert.match(get('warmup-quiz-feedback').innerHTML, /第 4 格再想想/);
  pickWord(3, '累加值');
  await context.checkWarmupAnswers();
  assert.match(get('warmup-quiz-feedback').innerHTML, /五個空格都選對/);
  assert.ok(fields.every(id => get(id).disabled));
  for (let loop = 0; loop < 4; loop++) {
    context.warmNextStep();
    assert.equal(next.hasAttribute('data-lesson-activity'), false);
  }
  context.warmNextStep();
  assert.equal(next.hasAttribute('data-lesson-activity'), true);
  assert.equal(get('warm-total-text').innerText, 15);
  context.warmReset();
  assert.equal(next.hasAttribute('data-lesson-activity'), false);
  assert.ok(fields.every(id => !get(id).disabled));
});

test('duel quiz samples three questions and checks their shuffled choices', async () => {
  const { context, get } = loadLesson('1150806.html');
  context.initQuiz();
  const round = vm.runInNewContext('activeQuiz', context);
  const { verify } = context.window.QuizVerification;
  assert.equal(round.length, 3);
  assert.equal(new Set(round.map(question => question.q)).size, 3);
  const pick = await Promise.all(round.map(async question => {
    const matches = await Promise.all(question.choices.map(({ slot }) => verify(question.seal, slot)));
    assert.equal(matches.filter(Boolean).length, 1);
    return matches.indexOf(true);
  }));
  const feedback = get('quiz-feedback');
  context.document.querySelector = () => null;
  await context.checkSecretQuiz();
  assert.match(feedback.textContent, /未填寫完整.*第 1、2、3 題/);
  context.document.querySelector = selector => ({ value: String(pick[Number(selector.match(/quiz-(\d)/)[1])]) });
  await context.checkSecretQuiz();
  assert.match(feedback.innerHTML, /答對了/);
  assert.ok(get('secret-content-screen').hasAttribute('data-lesson-activity'));
});

console.log('lesson numeric cases passed');

// 進階挑戰的操作：從畫面讀題目，自己解出答案，再點選、填數字、換積木或移動積木。
// 解答來自網頁當下那一題（測試時由 PracticeQuestions 攔下），操作全部經過真正的畫面元件。
const assert = require('node:assert/strict');

// 在網頁載入題庫時記住目前這一題；學生的畫面看不到這個變數。
const spy = () => {
  let api;
  Object.defineProperty(window, 'PracticeQuestions', {
    configurable: true, get: () => api,
    set(value) { api = { ...value, createQuestion: (...inputs) => (window.__practice = value.createQuestion(...inputs)) }; }
  });
};
const look = page => page.evaluate(() => {
  const root = document.querySelector('#adaptive-practice'), part = name => root.querySelector(`.adaptive-practice__${name}`), item = window.__practice;
  return {
    kind: root.dataset.kind, input: item.input, hands: item.hands, key: item.key, solution: item.solution, passed: root.hasAttribute('data-lesson-activity'),
    label: part('question-label').textContent, prompt: part('prompt').textContent, feedback: part('feedback').textContent, result: part('feedback').getAttribute('data-result'),
    resolved: part('check').disabled, next: part('next').hidden ? '' : part('next').textContent, stage: root.querySelector('.practice-stage').hidden ? '' : root.querySelector('.practice-stage').innerText,
    done: [...root.querySelectorAll('.adaptive-practice__status [data-done]')].map(item => item.textContent), move: Boolean(item.panels[0].move), options: item.options || [], choices: item.choices || []
  };
});

// 填入答案；wrong 代表故意答錯，turn 讓每次錯的都不一樣。
async function fill(page, state, wrong, turn) {
  await enter(page, state, wrong, turn);
  await page.waitForTimeout(150); // 作答後頁面會帶到下一個動作，等它停下來再按，和學生的速度一樣
}
async function enter(page, state, wrong, turn = 0) {
  const at = selector => page.locator(`#adaptive-practice ${selector}`);
  if (state.input === 'number') return at('.practice-number input').fill(String(Number(state.solution) + (wrong ? turn + 1 : 0)));
  if (state.input === 'choice' || state.input === 'pick') {
    const values = await at('input[type="radio"]').evaluateAll(items => items.map(item => item.value)), others = values.filter(value => value !== String(state.solution));
    return at(`input[type="radio"][value="${wrong ? others[turn % others.length] : state.solution}"]`).check();
  }
  if (state.move) {
    // 目標順序：一格一格往上移，和學生按 ▲ 一樣。
    const lines = () => at('.practice-program li').evaluateAll(items => items.map(item => Number(item.dataset.line)));
    const wanted = state.solution.order;
    if (wrong) {
      // 往下移一格，而且移完還是不對。
      const rows = await page.evaluate(() => {
        const now = [...document.querySelectorAll('#adaptive-practice .practice-program li')].map(item => Number(item.dataset.line));
        return now.flatMap((line, place) => document.querySelector(`#adaptive-practice li[data-line="${line}"] [data-move="1"]:not(:disabled)`) && !window.__practice.check({ values: [], order: now.with(place, now[place + 1]).with(place + 1, line) }).ok ? [line] : []);
      });
      assert.ok(rows.length, `${state.label}：每一種移法都對，等於不用想`);
      return at(`li[data-line="${rows[turn % rows.length]}"] [data-move="1"]`).click();
    }
    for (const [place, line] of wanted.entries()) for (let now = (await lines()).indexOf(line); now > place; now--) await at(`li[data-line="${line}"] [data-move="-1"]`).click();
    assert.deepEqual(await lines(), wanted, '▲▼ 沒有把積木移到想要的位置');
    return;
  }
  // 答錯時：從畫面現在的樣子改一個地方，而且改完確定還是不對。
  const values = !wrong ? state.solution.values : await page.evaluate(turn => {
    const item = window.__practice, now = item.slots.map((_, slot) => document.querySelector(`#adaptive-practice [data-slot="${slot}"]`).value || item.solution.values[slot]);
    const changed = now.flatMap((value, slot) => (item.options[slot] || [1, 2, 3, 4, 5, 6, 7, 8, 9].map(more => String(Number(value) + more))).filter(other => other !== value).map(other => now.with(slot, other)));
    const wrong = changed.filter(values => item.check({ values }).ok === false);
    return wrong[turn % wrong.length];
  }, turn);
  assert.ok(values, `${state.label}：找不到可以示範答錯的改法`);
  for (const [slot, value] of values.entries()) {
    const control = at(`[data-slot="${slot}"]`);
    if (state.options[slot]) await control.selectOption(value); else await control.fill(value);
  }
}

// 做完一輪。slip：第一題故意答錯一次，確認提示、改對、同題型的新題都照順序出現。
async function answer({ page }, { slip = false, rest = false, until = 3 } = {}) {
  const kinds = [], before = rest ? (await look(page)).done.length : 0;
  let hands = 0, retry = '';
  for (let turn = 0; turn < 12; turn++) {
    let state = await look(page);
    if (state.done.length >= until) break;
    if (state.resolved) { await page.locator('#adaptive-practice .adaptive-practice__next').click(); await page.waitForTimeout(60); state = await look(page); }
    const check = page.locator('#adaptive-practice .adaptive-practice__check'), where = state.label;
    if (retry) assert.equal(state.kind, retry, `${where}：改對以後應該再做同題型的新題`);
    else assert.ok(!kinds.includes(state.kind), `${where}：同一輪重複了題型`);
    if (slip && !turn) {
      await fill(page, state, true);
      await check.click();
      const wrong = await look(page);
      assert.match(wrong.feedback, /還不對。提示 1／3/, `${where}：答錯沒有給提示\\n${wrong.feedback}`);
      assert.equal(wrong.done.length, 0);
      await fill(page, state, false);
      await check.click();
      const fixed = await look(page);
      assert.match(fixed.feedback, /改對了/, `${where}：改對了沒有通過\\n${state.prompt}\\n${fixed.feedback}`);
      assert.equal(fixed.done.length, 0, '改對的題目不能直接達標');
      retry = state.kind;
      continue;
    }
    await fill(page, state, false);
    await check.click();
    const result = await look(page);
    assert.match(result.feedback, /第一次就答對/, `${where}：正確答案沒有通過\\n${state.prompt}\\n${JSON.stringify(state.solution)}\\n${result.feedback}`);
    if (state.kind !== 'compare') assert.ok(result.stage, `${where}：看不到執行結果`);
    kinds.push(state.kind);
    hands += state.hands ? 1 : 0;
    retry = '';
    assert.equal(result.done.length, before + kinds.length, `${where}：達標紀錄不對`);
  }
  const { passed, done } = await look(page);
  assert.ok((passed || until < 3) && done.length === until && before + kinds.length === until, `進階挑戰沒有通過：${kinds}`);
  if (!before && until === 3) assert.ok(hands > 0, `這一輪沒有動手題：${kinds}`);
  return kinds;
}
// 接著做完這一輪剩下的題型。
const answerRest = ({ page, until }) => answer({ page }, { rest: true, until });
module.exports = { spy, look, fill, answer, answerRest };

// 像新學生一樣把 12 課從入口走到完成證明，再試先上第二節、進度檔、換人使用、CodeGame 和 Python Lab。
// 用法：npm run check:flow　手機：加上 -- --phone
// 只跑幾項：npm run check:flow -- 1150703 second numbers codegame python
// （second 是先上第二節、進度檔和換人使用；numbers 是數字亂填）
// 離堂題的 AI 判讀接到測試用的假後端，不會連到真的 Claude，也不花費額度。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const { chromium } = require('playwright-core');
const { createPreviewServer } = require('./preview.cjs');
const { loadLayoutAssets } = require('./lesson-layout-assets.cjs');
const createBuilder = require('./student-flow/build-program.cjs');
const { blanks, tasks } = require('./student-flow/lesson-tasks.cjs');
const { backend, good, junk } = require('../tests/fixtures/ai-backend.cjs');
const solutions = require('../tests/fixtures/codegame-solutions.json');

const root = path.resolve(__dirname, '..');
const lessons = [7, 8].flatMap(grade => [1, 2, 3, 4, 5, 6].map(lesson => `1150${grade}0${lesson}`));
const phone = process.argv.includes('--phone');
const chosen = process.argv.slice(2).filter(value => !value.startsWith('--'));
const size = phone ? { width: 390, height: 720 } : { width: 1366, height: 768 };
const endpoint = fs.readFileSync(path.join(root, 'ai-review.js'), 'utf8').match(/const endpoint = '([^']*)'/)[1];
const student = { className: '801', seat: '05', name: '流程測試' };
const done = '.lesson-route--completion [data-action="done"]';
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'unforte-flow-'));

async function openContext(browser, useAssets) {
  const context = await browser.newContext({ viewport: size, isMobile: phone, hasTouch: phone, acceptDownloads: true });
  await useAssets(context);
  const server = backend();
  if (endpoint) await context.route(endpoint, route => route.fulfill({
    contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
    body: server.context.doPost({ postData: { contents: route.request().postData() } }).text
  }));
  // Python 執行環境：預設從網路下載；沒有網路的電腦可用 PYODIDE_DIR 指到已下載的資料夾。
  await context.route('https://cdn.jsdelivr.net/pyodide/**', async route => {
    if (!process.env.PYODIDE_DIR) return route.continue();
    const file = path.join(process.env.PYODIDE_DIR, path.basename(new URL(route.request().url()).pathname));
    if (!fs.existsSync(file)) return route.abort();
    const types = { '.wasm': 'application/wasm', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
    return route.fulfill({ body: fs.readFileSync(file), headers: { 'access-control-allow-origin': '*', 'content-type': types[path.extname(file)] || 'application/octet-stream' } });
  });
  return { context, server };
}

async function openPage(context, address) {
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  await page.goto(address);
  await page.waitForTimeout(700);
  return { page, errors };
}

// 學生能用的操作：看不見、停用或還沒輪到的都不能按。
function toolsFor(page) {
  const usable = selector => page.evaluate(selector => [...document.querySelectorAll(selector)].some(item => item.getClientRects().length && !item.disabled && !item.closest('[inert]')), selector);
  return {
    page, has: usable, wait: ms => page.waitForTimeout(ms),
    text: selector => page.evaluate(selector => document.querySelector(selector)?.textContent || '', selector),
    click: selector => page.evaluate(selector => {
      const target = [...document.querySelectorAll(selector)].find(item => item.getClientRects().length && !item.disabled && !item.closest('[inert]'));
      if (!target) return false;
      window.LessonRoute?.showTask(target);
      target.click();
      return true;
    }, selector),
    set: (selector, value) => page.evaluate(([selector, value]) => {
      const field = document.querySelector(selector);
      const type = { SELECT: HTMLSelectElement, TEXTAREA: HTMLTextAreaElement }[field.tagName] || HTMLInputElement;
      Object.getOwnPropertyDescriptor(type.prototype, 'value').set.call(field, String(value));
      for (const name of ['input', 'change']) field.dispatchEvent(new Event(name, { bubbles: true }));
    }, [selector, value])
  };
}

const stateOf = page => page.evaluate(done => {
  const record = JSON.parse(localStorage.getItem(`unforte:lesson:v1:${location.pathname}`)) || {};
  const next = document.querySelector(`${done}:not(:disabled)`), program = [...document.querySelectorAll('.block-program')].find(item => item.getClientRects().length);
  const visible = selector => Boolean(document.querySelector(selector)?.getClientRects().length);
  return {
    step: document.querySelector('.lesson-book__step').textContent, help: document.querySelector('.lesson-book__glance').textContent,
    task: document.querySelector('[data-book-task]').hidden ? '' : document.querySelector('[data-book-task]').textContent,
    page: document.querySelector('[data-book-page]').textContent, turn: document.querySelector('.lesson-book').hasAttribute('data-book-turn'),
    finished: record.route?.finished === true && visible('.lesson-route__title'), startAt: record.route?.startAt, energy: record.energy,
    ready: Boolean(next) && !document.querySelector('.lesson-route--completion').hidden,
    blanks: visible('[data-action="check-fill"]') && !document.querySelector('[data-fill-feedback][data-ready]')
      ? [...document.querySelectorAll('[data-fill]')].map(field => field.dataset.fill).join() : '',
    review: Boolean(document.querySelector('[data-lesson-ai]:not([hidden])')) && !document.querySelector('[data-ai-feedback][data-ready]'),
    program: program && {
      id: program.id, guide: program.getAttribute('data-program-guide'), passed: program.hasAttribute('data-program-passed'),
      coaching: program.hasAttribute('data-program-coaching') && Boolean(program.querySelector('[data-coach-target]')),
      cases: program.querySelector('[data-program-case]').options.length, current: Number(program.querySelector('[data-program-case]').value)
    }
  };
}, done);

// 積木實作：先確認空的程式不會過關，再真的拖出一整題。
async function workOnProgram(walk, program) {
  const { page, tools: { click, set, text, wait }, builder, built } = walk, at = `#${program.id} `;
  await page.evaluate(() => document.querySelector('.lesson-program-result[open] button')?.click());
  if (program.guide === 'variables') {
    await set(`${at}[data-program-variable-name]`, await text(`${at}[data-program-variable-prompt] mark`));
    return click(`${at}[data-program-variable-form] button`);
  }
  if (program.guide === 'functions') {
    await set(`${at}[data-program-function-name]`, await text(`${at}[data-program-function-name-target]`));
    const names = await page.evaluate(at => [...document.querySelectorAll(`${at}[data-program-function-parameter]`)].map(field => field.closest('label').querySelector('mark').textContent), at);
    for (const [index, name] of names.entries()) await set(`${at}[data-program-function-parameter="${index}"]`, name);
    return click(`${at}[data-program-function-form] button[type=submit]`);
  }
  if (program.coaching) return click(`${at}[data-coach-target]`);
  if (!built.has(program.id)) {
    built.add(program.id);
    await click(`${at}[data-program-run]`);
    await wait(150);
    const { program: empty, ready } = await stateOf(page);
    assert.ok(!empty.passed && !ready, `${program.id} 還沒放積木就通過了`);
    await page.evaluate(() => document.querySelector('.lesson-program-result[open] button')?.click());
    if (phone) await click(`${at}[data-program-tab=build]`); // 手機執行後會切到舞台分頁
    await wait(150);
    const different = await builder.build(program.id);
    assert.deepEqual(different, [], `${program.id} 拖出來的程式和目標不同`);
    return true;
  }
  if (program.guide === 'compare') return click(`${at}[data-program-compare]`);
  // 換資料再測：固定次數的正多邊形要自己改數字，其他題目由變數帶入。
  if (program.guide === 'cases' || (program.guide === 'edit' && walk.lesson === '1150704' && !walk.moved)) {
    walk.moved = true;
    if (program.guide === 'edit') await click(`${at}[data-program-run]`);
    await set(`${at}[data-program-case]`, (program.current + 1) % program.cases);
    if (program.id === 'polygon-fixed-block-program') {
      await wait(150);
      if (phone) await click(`${at}[data-program-tab=build]`);
      await wait(150);
      await builder.fillSlots(program.id);
    }
    return click(`${at}[data-program-run]`);
  }
  if (program.guide === 'copy' || program.guide === 'copy-all') {
    await click(`${at}[data-program-${program.guide}]`);
    await wait(200);
    return page.evaluate(at => {
      const output = document.querySelector(`${at}[data-program-output]`);
      if (output && !output.hidden) { output.select(); output.dispatchEvent(new Event('copy', { bubbles: true })); }
    }, at);
  }
  return click(`${at}[data-program-run]`);
}

async function answerBlanks({ page, tools: { wait } }, names) {
  const answers = blanks[names];
  assert.ok(answers, `scripts/student-flow/lesson-tasks.cjs 沒有這題填空的答案：${names}`);
  const submit = values => page.evaluate(values => {
    document.querySelectorAll('[data-fill]').forEach((field, index) => {
      // 選單沒有這個選項時會變成空白，等於沒有作答。
      field.value = values[index];
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    document.querySelector('[data-action="check-fill"]').click();
    return document.querySelector('[data-fill-feedback]').hasAttribute('data-ready');
  }, values);
  for (const careless of [answers.map(() => ''), answers.map(() => '隨便'), answers.map((_, index) => answers[(index + 1) % answers.length])])
    if (String(careless) !== String(answers)) assert.equal(await submit(careless), false, `填空亂填「${careless}」就通過了`);
  assert.equal(await submit(answers), true, '填空的正確答案沒有通過');
  await wait(150);
}

async function answerReview({ page, server, lesson, tools: { wait } }) {
  const write = answer => page.evaluate(answer => {
    const field = document.querySelector('[data-ai-answer]');
    field.focus();
    field.value = answer;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('[data-ai-code]').value = 'blue whale';
    return document.querySelector('[data-action="ai-review"]').disabled;
  }, answer);
  const before = server.calls.length;
  for (const careless of [...junk.slice(0, 8), await page.evaluate(() => document.querySelector('.lesson-question[for="lesson-ai-answer"]').textContent)])
    assert.equal(await write(careless), true, `離堂說明「${careless}」不應該可以送出`);
  assert.equal(server.calls.length, before, '亂寫的內容不能用掉 AI 額度');
  assert.equal(await write(good[`${lesson}.html`][0]), false, '正確的說明被擋下來');
  await page.evaluate(() => document.querySelector('[data-action="ai-review"]').click());
  await page.waitForSelector('[data-ai-feedback][data-ready]');
  await wait(150);
}

// 起點：看完示範、完成暖身，再按「開始第一節」。
async function startLesson(walk, second) {
  const { page, tools: { click, has, wait } } = walk;
  if (await has('[data-entry-add]') && !second) { while (await click('[data-entry-add]')) await wait(60); }
  const choices = second ? 0 : await page.evaluate(() => document.querySelectorAll('[data-entry-position]').length);
  for (let index = 0; index < choices; index++) {
    await page.evaluate(index => { const choice = document.querySelectorAll('[data-entry-position]')[index]; if (choice && !choice.closest('[inert]') && !choice.closest('fieldset:disabled')) choice.click(); }, index);
    await wait(80);
  }
  assert.ok(await click(second ? '[data-lesson-second]' : '[data-lesson-start]'), '起點的開始按鈕按不下去');
  await wait(300);
  if (!second || !await page.evaluate(() => Boolean(document.querySelector('[data-action="review-flow-check"]')))) return;
  // 直接上第二節要先複習流程圖：排錯不能開始，排對才可以。
  const press = action => page.evaluate(action => document.querySelector(`[data-action="${action}"]`)?.click(), action);
  const cards = await page.evaluate(() => document.querySelectorAll('[data-action="review-flow-card"]').length);
  const place = order => page.evaluate(order => { for (const card of order) document.querySelector(`[data-action="review-flow-card"][data-card="${card}"]`).click(); }, order);
  const order = Array.from({ length: cards }, (_, index) => index);
  await place([...order].reverse());
  await press('review-flow-check');
  await press('review-flow-start');
  assert.equal((await stateOf(page)).step, '', '流程圖排錯也能開始第二節');
  await place([...order].reverse()); // 再點一次放回待排區
  await place(order);
  await press('review-flow-check');
  await press('review-flow-start');
  await wait(300);
  assert.notEqual((await stateOf(page)).step, '', '流程圖排對了卻不能開始第二節');
}

// 從目前的位置一直做到「本課結束」。
async function finishLesson(walk) {
  const { page, tools, lesson } = walk, seen = new Set();
  const limit = lesson === '1150701' ? 70 : 20; // 第 1 課有計時測驗，畫面會停得比較久
  let last = '', still = 0;
  for (let turn = 0; turn < 400; turn++) {
    await tools.wait(300);
    const state = await stateOf(page);
    if (state.finished) return state;
    const mark = JSON.stringify([state.step, state.help, state.task, state.page]);
    still = mark === last ? still + 1 : 0;
    last = mark;
    assert.ok(still < limit, `卡在「${state.step}」：${state.help}（${state.task || '沒有可按的動作'}）`);
    if (!seen.has(state.step)) {
      seen.add(state.step);
      // 剛到這一步：還沒做任何事，「下一步」不能按。
      assert.equal(state.ready, false, `「${state.step}」什麼都還沒做就可以按下一步`);
      await page.evaluate(done => document.querySelector(done)?.click(), done);
      assert.equal((await stateOf(page)).step, state.step, `「${state.step}」沒做完就跳到下一步`);
    }
    if (state.turn) { await page.evaluate(() => document.querySelector('[data-book-next]').click()); await tools.wait(60); }
    if (state.blanks) { await answerBlanks(walk, state.blanks); continue; }
    if (!state.program && await tools.has('[data-response]') && !await page.evaluate(() => document.querySelector('[data-response]').value)) await tools.set('[data-response]', '我把次數從三改成五，結果跟著改變。');
    if (state.review) { await answerReview(walk); continue; }
    await tools.click('[data-check]:not(:checked)');
    if ((await stateOf(page)).ready) {
      await page.evaluate(done => { document.querySelector('.lesson-program-result[open] button')?.click(); document.querySelector(done).click(); }, done);
      continue;
    }
    if (state.program) { await workOnProgram(walk, state.program); continue; }
    for (const task of tasks) {
      if (!(await Promise.all(task.when.map(tools.has))).some(Boolean)) continue;
      await task.run(tools);
      break;
    }
  }
  throw Error('步驟太多，沒有走到本課結束');
}

async function downloadProof({ page }, kind = 'course') {
  await page.evaluate(kind => document.querySelector(`[data-action="open-proof"][data-proof="${kind}"]`).click(), kind);
  for (const [name, value] of Object.entries({ class: student.className, seat: student.seat, name: student.name })) await page.fill(`[data-proof-${name}]`, value);
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('[data-proof-download]')]);
  assert.match(file.suggestedFilename(), /\.png$/);
}

async function openLesson(browser, tools, lesson, watch = false) {
  const { context, server } = await openContext(browser, tools.useAssets);
  const { page, errors } = await openPage(context, `${tools.origin}${lesson}.html`);
  const walk = { context, server, page, errors, lesson, tools: toolsFor(page), builder: await createBuilder(page, phone), built: new Set() };
  // 新學生：示範還沒看完就不能開始，後面的關卡也都沒開。
  const locked = await page.evaluate(() => ({
    start: document.querySelector('[data-lesson-start]').disabled, second: document.querySelector('[data-lesson-second]')?.disabled ?? true,
    open: [...document.querySelectorAll('.lesson-book__progress button')].filter(button => !button.disabled && Number(button.dataset.node) > 0).length,
    energy: document.querySelector('[data-book-energy]').textContent
  }));
  assert.ok(locked.start && locked.second, '示範還沒看完就可以開始上課');
  assert.equal(locked.open, 0, '新學生的闖關地圖已經有開放的關卡');
  assert.match(locked.energy, /0／/, '新學生已經有能量');
  if (watch) {
    await page.evaluate(() => { const play = document.querySelector('[data-preview-play]'); LessonRoute.showTask(play); play.click(); });
    await page.waitForFunction(() => !document.querySelector('[data-lesson-second]')?.disabled || !document.querySelector('[data-lesson-start]').disabled, null, { timeout: 120000 });
  } else {
    // 示範是固定長度的動畫，只有一課真的看完，其他課直接當成看過。
    await page.evaluate(() => localStorage.setItem(`unforte:lesson:v1:${location.pathname}`, JSON.stringify({ previewSeen: true })));
    await page.reload();
    await page.waitForTimeout(700);
  }
  return walk;
}

const clean = walk => assert.deepEqual([...new Set(walk.errors)], [], '網頁出現程式錯誤');

async function wholeLesson(browser, tools, lesson) {
  const walk = await openLesson(browser, tools, lesson, lesson === '1150703');
  try {
    await startLesson(walk);
    const { energy } = await finishLesson(walk);
    assert.equal(energy[0], energy[1], '走完全部步驟，能量卻沒有滿');
    await downloadProof(walk);
    clean(walk);
  } catch (error) { await capture(walk.page, lesson, error); throw error; } finally { await walk.context.close(); }
}

// 先上第二節，回頭補第一節；再把紀錄搬到另一臺乾淨的電腦，最後換人使用。
async function secondFirstThenMove(browser, tools) {
  const lesson = '1150704', walk = await openLesson(browser, tools, lesson);
  let next;
  try {
    await startLesson(walk, true);
    const second = await finishLesson(walk);
    assert.ok(second.startAt > 1, '沒有從第二節開始');
    assert.equal(await walk.page.evaluate(() => Boolean(document.querySelector('[data-action="open-proof"][data-proof="course"]'))), false, '只上第二節就拿到全課的證明');
    walk.built.clear();
    await walk.tools.click('[data-action="makeup-first"]');
    await walk.tools.wait(500);
    if (await walk.tools.has('[data-lesson-start]')) await startLesson(walk);
    await finishLesson(walk);
    await downloadProof(walk);
    clean(walk);

    const overview = `${tools.origin}1150700.html`, file = path.join(folder, 'progress.json');
    await walk.page.goto(overview);
    await walk.page.click('[data-progress-download]');
    assert.equal(await walk.page.inputValue('[data-student="name"]'), student.name, '完成證明填過的姓名沒有帶到進度檔');
    const [saved] = await Promise.all([walk.page.waitForEvent('download'), walk.page.click('.progress-dialog button[value="ok"]')]);
    await saved.saveAs(file);

    next = (await openContext(browser, tools.useAssets)).context;
    const { page } = await openPage(next, overview);
    await page.setInputFiles('[data-progress-upload]', file);
    await page.click('.progress-dialog button[value="ok"]');
    await page.waitForFunction(() => /完成 1／/.test(document.querySelector('[data-progress-rank]').textContent));
    await page.goto(`${tools.origin}${lesson}.html`);
    await page.waitForTimeout(700);
    assert.equal((await stateOf(page)).finished, true, '讀回進度檔後，這一課沒有顯示完成');

    await page.goto(overview);
    await page.click('[data-progress-switch]');
    await page.click('.progress-dialog button[value="ok"]');
    assert.equal(await page.isVisible('.progress-dialog'), true, '沒有確認就清除了上一位的紀錄');
    await page.check('[data-saved]');
    await page.click('.progress-dialog button[value="ok"]');
    await page.waitForFunction(() => /完成 0／/.test(document.querySelector('[data-progress-rank]').textContent));
    assert.equal(await page.evaluate(name => JSON.stringify(localStorage).includes(name), student.name), false, '換人使用後還留著上一位的姓名');
  } catch (error) { await capture(walk.page, '先上第二節', error); throw error; } finally { await walk.context.close(); await next?.close(); }
}

// 數字亂填：範圍外的值要請學生改，不能當掉、停在「正在畫」，或偷偷換成別的數字。
async function carelessNumbers(browser, tools) {
  const fields = [
    ['1150702', '#seq-a', 'button[onclick="runSeqCalc()"]', '#seq-out', ['']],
    ['1150702', '#sel-hw', 'button[onclick="runSelCalc()"]', '#sel-out', ['', '-1', '101']],
    ['1150702', '#iter-n', 'button[onclick="runIterCalc()"]', '#iter-out', ['', '-1', '0', '2.5', '999999999']],
    ['1150703', '#poly-n', '#poly-run', '#poly-feedback', ['', '-1', '2', '3.5', '999999999']],
    ['1150704', '#spiral-angle', '#spiral-run', '#spiral-feedback', ['', '999999999']],
    ['1150705', '#mandala-count', '#mandala-run', '#mandala-feedback', ['', '-1', '0', '2.5', '999999999']]
  ];
  const { context } = await openContext(browser, tools.useAssets);
  try {
    for (const [lesson, field, button, output, values] of fields) for (const value of values) {
      const { page, errors } = await openPage(context, `${tools.origin}${lesson}.html`);
      await toolsFor(page).set(field, value);
      await page.evaluate(button => { const target = document.querySelector(button); target.disabled = false; target.click(); }, button);
      await page.waitForTimeout(150);
      assert.match(await toolsFor(page).text(output), /請填|請先輸入|都要輸入/, `${lesson} 的 ${field} 填「${value}」沒有請學生修改`);
      clean({ errors });
      await page.close();
    }
  } finally { await context.close(); }
}

async function codeGame(browser, tools) {
  const { context } = await openContext(browser, tools.useAssets), { page, errors } = await openPage(context, `${tools.origin}codegame/index.html`);
  try {
    for (const [id, value] of Object.entries({ name: student.name, id: '12', class: student.className })) await page.fill(`#${id}-input`, value);
    await page.click('#student-form .primary-button');
    await page.evaluate(() => { document.querySelector('#run-speed').innerHTML = '<option value="30">快</option>'; });
    const level = () => page.evaluate(() => ({ kind: document.querySelector('#main-action').dataset.kind, done: Number(document.querySelector('#total-complete').textContent.split('/')[0]) }));
    const run = async commands => {
      await page.evaluate(() => { const clear = document.querySelector('#clear-program'); if (!clear.disabled) clear.click(); });
      await page.click('.slot[data-section=main][data-index="0"]');
      for (const command of commands) await page.click(`#command-palette [data-command=${command}]`);
      await page.click('#main-action');
      await page.waitForFunction(() => document.querySelector('#main-action').dataset.kind !== 'wait', null, { timeout: 20000 });
      return level();
    };
    while (await page.evaluate(() => document.querySelector('#demo-dialog').open)) { await page.click('#demo-next'); await page.waitForTimeout(120); }
    const wrong = await run(['light']);
    assert.ok(wrong.done === 0 && wrong.kind !== 'next', 'CodeGame 1-1 只放一張圖卡就過關');
    for (const [index, id] of ['1-1', '1-2'].entries()) {
      const { done: count, kind } = await run(solutions[id].main);
      assert.ok(count === index + 1 && kind === 'next', `CodeGame ${id} 的正確解沒有過關`);
      await page.click('#main-action');
      await page.waitForTimeout(250);
      while (await page.evaluate(() => document.querySelector('#demo-dialog').open)) { await page.click('#demo-next'); await page.waitForTimeout(120); }
    }
    clean({ errors });
  } catch (error) { await capture(page, 'CodeGame', error); throw error; } finally { await context.close(); }
}

async function pythonLab(browser, tools) {
  const { context } = await openContext(browser, tools.useAssets), { page, errors } = await openPage(context, `${tools.origin}pythonlab/index.html`);
  try {
    const guide = () => page.evaluate(() => `${document.querySelector('#main-action')?.textContent}｜${document.querySelector('#guide-text')?.textContent}`);
    const go = async () => {
      await page.click('#main-action');
      await page.waitForTimeout(300);
      await page.waitForFunction(() => !/請稍等/.test(document.querySelector('#main-action')?.textContent || ''), null, { timeout: 90000 });
    };
    const write = code => page.evaluate(code => { const field = document.querySelector('#code'); field.value = code; field.dispatchEvent(new Event('input', { bubbles: true })); }, code);
    const stars = () => page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('pythonlab-v1'))?.completed?.[1]?.levels || {}).length);
    await page.waitForTimeout(600);
    await page.click('.hero .button');
    await page.waitForTimeout(400);
    // 讀概念 → 預測 → 執行示範 → 逐行看。
    await go();
    await go();
    await page.keyboard.type('3');
    await go();
    if (/重新載入 Python/.test(await toolsFor(page).text('#main-action'))) {
      return '這臺電腦連不到 cdn.jsdelivr.net，沒有執行 Python';
    }
    // 照著頁尾走到第一個有星星的任務；中間的改寫照任務說明填。
    const answers = { 引導: 'print("你好，Python！")\nprint("我會修改程式了")', 示範: 'print("歡迎來到 Python Lab")\nprint("Hello World!")' };
    const challenge = () => page.evaluate(() => /三行學習宣言/.test(document.body.innerText));
    for (let turn = 0; turn < 30 && !await challenge(); turn++) {
      if (/改/.test(await toolsFor(page).text('#main-action'))) await write(await page.evaluate(() => /修改歡迎訊息/.test(document.body.innerText)) ? answers.引導 : answers.示範);
      await go();
    }
    assert.ok(await challenge(), `Python Lab 走不到第一個任務：${await guide()}`);
    await write('print("我會觀察")\nprint("亂寫")');
    await go();
    await go();
    assert.equal(await stars(), 0, 'Python Lab 亂寫的程式拿到星星');
    await write('print("我會觀察")\nprint("我會修改")\nprint("我會驗證")');
    for (let turn = 0; turn < 3 && !await stars(); turn++) await go();
    assert.equal(await stars(), 1, `Python Lab 正確的程式沒有過關：${await guide()}`);
    clean({ errors });
  } catch (error) { await capture(page, 'PythonLab', error); throw error; } finally { await context.close(); }
}

async function capture(page, name, error) {
  const image = path.join(folder, `${name}.png`);
  await page.screenshot({ path: image, timeout: 4000 }).then(() => { error.message += `\n截圖 ${image}`; }, () => {});
}

async function main() {
  const launch = process.env.LAYOUT_BROWSER_PATH ? { executablePath: process.env.LAYOUT_BROWSER_PATH } : { channel: 'chrome' };
  const browser = await chromium.launch(launch).catch(error => { throw Error(`無法啟動 Chrome。請安裝 Chrome 或設定 LAYOUT_BROWSER_PATH。\n${error.message}`); });
  const server = createPreviewServer();
  const failed = [];
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}/`, tools = { origin, useAssets: await loadLayoutAssets(origin) };
    const queue = [...lessons.map(lesson => [lesson, () => wholeLesson(browser, tools, lesson)]),
      ['second', () => secondFirstThenMove(browser, tools)], ['numbers', () => carelessNumbers(browser, tools)], ['codegame', () => codeGame(browser, tools)], ['python', () => pythonLab(browser, tools)]]
      .filter(([name]) => !chosen.length || chosen.includes(name));
    if (!queue.length) throw Error('沒有這個檢查項目。');
    const work = async () => {
      for (let item = queue.shift(); item; item = queue.shift()) {
        const [name, run] = item, started = Date.now();
        try {
          const skipped = await run();
          console.log(skipped ? `略過 ${name}：${skipped}` : `通過 ${name}（${Math.round((Date.now() - started) / 1000)} 秒）`);
        } catch (error) {
          failed.push(name);
          console.error(`失敗 ${name} — ${error.message}`);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.max(2, Math.min(4, Math.floor(os.cpus().length / 2))) }, work));
    if (failed.length) throw Error(`學生流程有 ${failed.length} 項沒有通過：${failed.join('、')}`);
    console.log(`學生流程檢查通過（${phone ? '手機' : '電腦'}）。`);
  } finally {
    await browser.close();
    server.close();
    if (!failed.length) fs.rmSync(folder, { recursive: true, force: true });
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});

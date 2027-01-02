// 像新學生一樣把 12 課從入口走到完成證明，再試先上第二節、進度檔、換人使用、CodeGame 和 Python Lab。
// 用法：npm run check:flow　手機：加上 -- --phone
// 只跑幾項：npm run check:flow -- 1150703 second practice numbers codegame python demo teacher
// （second 是先上第二節、進度檔和換人使用；owner 是下一位沒按「換人使用」就打開；practice 是進階挑戰六種題型；numbers 是數字亂填；demo 是老師在學生電腦上示範；teacher 是教師備課和上課稿）
// 填空和離堂說明的正確答案照網站的判定規則現場算出來（scripts/student-flow/solve.cjs），不寫在公開的檔案裡。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const { chromium } = require('playwright-core');
const { createPreviewServer } = require('./preview.cjs');
const { loadLayoutAssets } = require('./lesson-layout-assets.cjs');
const createBuilder = require('./student-flow/build-program.cjs');
const { tasks } = require('./student-flow/lesson-tasks.cjs');
const { blanksOf, gameSolutions, loadExplain, loadRoutes, solveExplain, solveFill } = require('./student-flow/solve.cjs');
const practice = require('./student-flow/practice.cjs');
const solutions = gameSolutions(), lessonRoutes = loadRoutes(), explain = loadExplain();

const root = path.resolve(__dirname, '..');
const lessons = [7, 8].flatMap(grade => [1, 2, 3, 4, 5, 6].map(lesson => `1150${grade}0${lesson}`));
const phone = process.argv.includes('--phone');
const chosen = process.argv.slice(2).filter(value => !value.startsWith('--'));
const size = phone ? { width: 390, height: 720 } : { width: 1366, height: 768 };
const student = { className: '801', seat: '05', name: '流程測試' };
const done = '.lesson-route--completion [data-action="done"]';
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'unforte-flow-'));

async function openContext(browser, useAssets) {
  const context = await browser.newContext({ viewport: size, isMobile: phone, hasTouch: phone, acceptDownloads: true });
  await useAssets(context);
  await context.addInitScript(practice.spy);
  // Python 執行環境：預設從網路下載；沒有網路的電腦可用 PYODIDE_DIR 指到已下載的資料夾。
  await context.route('https://cdn.jsdelivr.net/pyodide/**', async route => {
    if (!process.env.PYODIDE_DIR) return route.continue();
    const file = path.join(process.env.PYODIDE_DIR, path.basename(new URL(route.request().url()).pathname));
    if (!fs.existsSync(file)) return route.abort();
    const types = { '.wasm': 'application/wasm', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json' };
    return route.fulfill({ body: fs.readFileSync(file), headers: { 'access-control-allow-origin': '*', 'content-type': types[path.extname(file)] || 'application/octet-stream' } });
  });
  return { context };
}

// 教師端要用學生看得到的名詞。上課稿黃色標出的按鈕自動核對；沒有標色的名詞列在這裡。
const vocabulary = {
  '1150701': ['事件', '動作', '控制', '外觀'], '1150702': ['循序', '選擇', '重複', '輸入', '處理', '輸出'],
  '1150703': ['總轉角', '每次轉角', '公式'], '1150704': ['長度起始值', '每段增加'], '1150705': ['邊數', '圖形數', '換色'],
  '1150706': ['消耗量', '自訂重測', '圖形數', '筆跡寬度'], '1150801': ['清單操作', '位置'], '1150802': ['索引', '第幾個音'],
  '1150803': ['序號', '累加值', '編號', '艙房能源', '總能源', '總和'], '1150804': ['候選清單', '已選清單', '座號', '項次'],
  '1150805': ['相鄰', '交換'], '1150806': ['建立裝備庫', '洗牌', '分配裝備', '逐項對決']
};
// 教師檔案提到、只有手機才有的兩頁。
const phoneTabs = ['排積木', '看結果'];
// 這些按鈕在課程總覽，不在單元頁。
const onOverview = ['下載進度檔', '讀回進度檔'];
const plain = text => text.replace(/<[^>]+>/g, '').replace(/[\s「」]/g, '');

// 記下這一頁真的顯示過的文字；看不見的不算。
function watchScreen() {
  const seen = new Set();
  setInterval(() => {
    if (!document.body) return;
    const shown = [document.body.innerText, ...[...document.querySelectorAll('text, option')].filter(item => (item.closest('select') || item).getClientRects().length).map(item => item.textContent)];
    const fresh = shown.join('\n').split('\n').map(line => line.trim()).filter(line => line && !seen.has(line));
    for (const line of fresh) seen.add(line);
    if (fresh.length) console.debug('@@seen' + fresh.join('\n'));
    for (const item of document.querySelectorAll('button, a, summary, label')) {
      const name = item.getClientRects().length ? (item.innerText ?? item.textContent).trim() : '';
      if (name && !seen.has('#' + name)) { seen.add('#' + name); console.debug('@@press' + name); }
    }
  }, 200);
}

// 按鈕上寫的字要和上課稿一樣；說明文字提到它不算。按鈕可以多寫秒數、筆數或步驟名稱。
function sameWords(lesson, { shown, pressed }) {
  const note = fs.readFileSync(path.join(root, 'teaching-notes', `g${lesson[4]}-0${lesson[6]}.json`), 'utf8'), screen = plain(shown.join('\n')), names = pressed.map(plain);
  const buttons = [...note.matchAll(/<mark>「([^」]+)」<\/mark>/g)].map(([, name]) => name).filter(name => !onOverview.includes(name));
  assert.deepEqual([...new Set(buttons)].filter(name => !names.some(text => text.includes(plain(name)))), [], '上課稿提到的按鈕，學生走完全課都沒看到');
  if (phone) for (const name of phoneTabs) assert.ok(names.includes(name), `教師檔案說手機有「${name}」，學生畫面找不到`);
  // 教案「實作與檢核」引號裡的名稱，學生也要在畫面上看得到；「全部展開」只有教師示範才有。
  const plan = fs.readFileSync(path.join(root, `LESSON_PLAN_GRADE_${lesson[4]}.md`), 'utf8').split(`### 第 ${lesson[6]} 課`)[1].split('\n### ')[0];
  const practice = plan.match(/\*\*實作與檢核\*\*：(.*)/)[1];
  assert.deepEqual([...practice.matchAll(/「([^」]+)」/g)].map(([, name]) => name).filter(name => name !== '全部展開' && !screen.includes(plain(name))), [], '教案提到的名稱，學生走完全課都沒看到');
  for (const word of vocabulary[lesson]) {
    assert.ok(note.includes(word), `上課稿沒有用到學生畫面的名詞「${word}」`);
    assert.ok(screen.includes(plain(word)), `學生畫面找不到「${word}」`);
  }
}

async function openPage(context, address) {
  const page = await context.newPage(), errors = [], shown = [], pressed = [];
  page.on('console', message => { if (message.text().startsWith('@@seen')) shown.push(message.text().slice(6)); if (message.text().startsWith('@@press')) pressed.push(message.text().slice(7)); });
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept());
  await page.addInitScript(watchScreen);
  await page.goto(address);
  await page.waitForTimeout(700);
  return { page, errors, shown, pressed };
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
    review: Boolean(document.querySelector('[data-lesson-explain]:not([hidden])')) && !document.querySelector('[data-explain-feedback][data-ready]'),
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
  // 選原組：先故意選擋不住的那一組重測，確定不算，再換成擋得住又最省的一組。
  if (program.guide === 'base') {
    if (!walk.wrongBase) {
      walk.wrongBase = true;
      // 執行以前，三組看到的文字、亮起的按鈕、小助手都要一樣。
      const seen = [];
      for (const index of [0, 1, 2]) {
        await set(`${at}[data-program-case]`, index);
        await set(`${at}[data-program-value="width"]`, 3);
        await wait(500);
        const { help, task } = await stateOf(page);
        seen.push(JSON.stringify([help, task, ...await page.evaluate(at => [...document.querySelectorAll(`${at}[data-program-next], ${at}[data-program-edited]`)].map(item => item.textContent)
          .concat([...document.querySelectorAll(`${at}button`)].filter(item => item.getClientRects().length).map(item => `${item.textContent.trim()}${item.disabled ? '關' : ''}${getComputedStyle(item).backgroundColor}`)), at)])
          .replace(/測試[一二三]/g, '某組').replace(/\d+ → \d+|維持 \d+/g, '數值'));
      }
      assert.equal(seen[0], seen[1], '執行前就看得出「測試一」不對');
      assert.equal(seen[2], seen[1], '執行前就看得出「測試三」不對');
      await set(`${at}[data-program-case]`, 0);
      await set(`${at}[data-program-value="width"]`, 3);
      await click(`${at}[data-program-run]`);
      await page.waitForFunction(at => !document.querySelector(at.trim()).hasAttribute('data-program-playing'), at, { timeout: 30000 });
      await page.evaluate(() => document.querySelector('.lesson-program-result[open] button')?.click());
      const after = await stateOf(page);
      assert.ok(!after.ready && after.program.guide === 'base', '用擋不住的組別當原組也算重測');
      assert.doesNotMatch(after.help, /測試二/, '提示直接說出該選哪一組');
    }
    return set(`${at}[data-program-case]`, 1);
  }
  // 重測：預設資料都跑過了，自己改一個數字再執行。
  if (program.guide === 'fields') {
    const edited = () => page.locator(`${at}[data-program-edited]`).textContent();
    if (!walk.tooMany) {
      // 先一次改每一個數字：紀錄留著，但不能當成重測，也不能往下走。
      walk.tooMany = true;
      const originals = await page.evaluate(at => [...document.querySelectorAll(`${at}[data-program-value]`)].map(field => [field.dataset.programValue, field.value, Number(field.value) > Number(field.min) ? Number(field.value) - 1 : Number(field.value) + 1]), at);
      for (const [name, , changed] of originals) await set(`${at}[data-program-value="${name}"]`, changed);
      assert.match(await edited(), new RegExp(`這次的設定（原組「.+」，一次改了 ${originals.length} 個數字）`));
      await click(`${at}[data-program-run]`);
      await page.waitForFunction(at => !document.querySelector(at.trim()).hasAttribute('data-program-playing'), at, { timeout: 30000 });
      await page.evaluate(() => document.querySelector('.lesson-program-result[open] button')?.click());
      const after = await stateOf(page);
      assert.ok(!after.ready && after.program.guide === 'fields', `同時改 ${originals.length} 個數字也算重測`);
      for (const [name, value] of originals) await set(`${at}[data-program-value="${name}"]`, value);
      return true;
    }
    const [name, value] = await page.evaluate(at => { const field = [...document.querySelectorAll(`${at}[data-program-value]`)].at(-1); return [field.dataset.programValue, Number(field.value) > Number(field.min) ? Number(field.value) - 1 : Number(field.value) + 1]; }, at);
    await set(`${at}[data-program-value="${name}"]`, value);
    assert.match(await edited(), /這次的設定（原組「.+」，只改了.+）/);
    await click(`${at}[data-program-run]`);
    await page.waitForFunction(at => !document.querySelector(at.trim()).hasAttribute('data-program-playing'), at, { timeout: 30000 });
    assert.match(await edited(), /自訂重測（原組「.+」，只改了.+）/);
    return true;
  }
  if (program.guide === 'copy-all') {
    await click(`${at}[data-program-copy-all]`);
    await wait(200);
    return page.evaluate(at => {
      const output = document.querySelector(`${at}[data-program-output]`);
      if (output && !output.hidden) { output.select(); output.dispatchEvent(new Event('copy', { bubbles: true })); }
    }, at);
  }
  return click(`${at}[data-program-run]`);
}

async function answerBlanks({ page, lesson, tools: { wait } }, names) {
  const { fill } = lessonRoutes[`${lesson}.html`].find(step => step.fill && String(blanksOf(step.fill).map(blank => blank.id)) === names) || {};
  const answers = fill && solveFill(fill)?.map(String);
  assert.ok(answers, `算不出這題填空的答案：${names}`);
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

async function answerReview({ page, lesson, tools: { wait } }) {
  await arrange(page, `${lesson}.html`);
  await wait(150);
}
// 把說明排完整：先排一組不對的，確認過不了、也不會直接說出答案，再換成對的。
async function arrange(page, key) {
  const answer = solveExplain(explain.questions[key]), others = [0, 1, 2, 3, 4, 5].filter(card => !answer.includes(card));
  await page.waitForTimeout(300); // 填空通過後畫面會翻到說明題，等它停下來。
  const check = page.locator('[data-action="explain-check"]'), feedback = page.locator('[data-explain-feedback]');
  const pick = async card => { await page.locator(`[data-explain-card="${card}"]`).click(); await page.waitForSelector(`[data-explain-card="${card}"][aria-pressed="true"]`, { timeout: 2000 }); }, clear = async () => { for (const slot of [0, 1, 2]) await page.locator(`[data-explain-slot="${slot}"]`).click(); };
  assert.equal(await check.isDisabled(), true, '還沒選句子就能檢查說明');
  for (const card of others) await pick(card);
  await check.click();
  await page.waitForFunction(() => /還有不對的地方/.test(document.querySelector('[data-explain-feedback]').textContent), null, { timeout: 4000 });
  for (const card of answer) assert.ok(!(await feedback.textContent()).includes(explain.questions[key].cards[card]), `${key} 的提示說出了答案`);
  assert.equal(await check.isDisabled(), true, '同一組句子不用再送一次');
  await clear();
  for (const card of answer) await pick(card);
  await check.click();
  await page.waitForSelector('[data-explain-feedback][data-ready]');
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
  const stageLimit = 100; // 舞台動畫最多等 30 秒，再久就當成卡住
  let last = '', still = 0, playing = 0;
  for (let turn = 0; turn < 400; turn++) {
    await tools.wait(300);
    const state = await stateOf(page);
    if (state.finished) {
      // 完成畫面：徽章不蓋住教材，前往下一課只有一個按鈕。
      const end = await page.evaluate(() => {
        const toast = document.querySelector('[data-book-toast]'), view = document.querySelector('.lesson-book__viewport').getBoundingClientRect(), map = document.querySelector('.lesson-book__progress').getBoundingClientRect(), box = toast.getBoundingClientRect();
        return { shown: toast.classList.contains('is-shown'), covers: toast.classList.contains('is-shown') && (box.bottom > view.top + 6 || box.right > map.left + 1), next: [...document.querySelectorAll('a, button')].filter(item => item.checkVisibility() && /前往下一單元/.test(item.textContent)).length, last: !document.querySelector('a[data-course-direction="next"]') };
      });
      assert.equal(end.covers, false, '徽章蓋住教材或闖關地圖');
      if (!end.last && !await page.evaluate(() => Boolean(document.querySelector('[data-action="makeup-first"]')))) assert.equal(end.next, 1, '前往下一單元的按鈕不是剛好一個');
      return state;
    }
    const mark = JSON.stringify([state.step, state.help, state.task, state.page]);
    // 舞台還在演，畫面本來就不會變，另外計時；演完才開始算有沒有卡住。
    playing = await page.evaluate(() => Boolean(document.querySelector('[data-program-playing]'))) ? playing + 1 : 0;
    assert.ok(playing < stageLimit, `「${state.step}」的舞台動畫超過 30 秒還沒演完`);
    still = mark === last && !playing ? still + 1 : 0;
    last = mark;
    assert.ok(still < limit, `卡在「${state.step}」：${state.help}（${state.task || '沒有可按的動作'}）`);
    if (!seen.has(state.step)) {
      seen.add(state.step);
      // 剛到這一步：還沒做任何事，「下一步」不能按。
      assert.equal(state.ready, false, `「${state.step}」什麼都還沒做就可以按下一步`);
      await page.evaluate(done => document.querySelector(done)?.click(), done);
      assert.equal((await stateOf(page)).step, state.step, `「${state.step}」沒做完就跳到下一步`);
    }
    // 到離堂任務時，回去看一次積木實作（補複製程式），再照畫面的按鈕回來。
    if (walk.wentBack === false && await page.locator('.lesson-route__title', { hasText: '離堂任務' }).count()) {
      walk.wentBack = true;
      await lookBack(walk, state.step);
      continue;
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

// 從離堂任務回看積木實作：複製鈕還要能用，再一路按「下一步」回到離堂任務。
async function lookBack({ page, tools }, home) {
  const map = page.locator('.lesson-book__progress button');
  const names = await page.evaluate(() => [...document.querySelectorAll('.lesson-book__progress button')].map(button => button.textContent));
  const program = names.findLastIndex(name => /自由組裝|積木實作|通用程式|綠旗/.test(name));
  assert.ok(program > 0, `闖關地圖找不到積木實作：${names.join('、')}`);
  await page.click('.lesson-book__progress > summary');
  await map.nth(program).click();
  await tools.wait(600);
  assert.notEqual((await stateOf(page)).step, home, '闖關地圖點不回積木實作');
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('.block-program')].filter(item => item.getClientRects().length).every(item => !item.querySelector('[data-program-copy]').disabled)), '回看時不能複製程式');
  for (let press = 0; press < 8 && (await stateOf(page)).step !== home; press++) {
    const next = page.locator('[data-book-task]'), more = page.locator('.lesson-route--completion [data-action="review-next"], .lesson-route--completion [data-action="resume"]');
    await (await next.isVisible() ? next : more.first()).click();
    await tools.wait(500);
  }
  assert.equal((await stateOf(page)).step, home, '回看之後回不到離堂任務');
}

async function downloadProof({ page }, kind = 'course') {
  await page.evaluate(kind => document.querySelector(`[data-action="open-proof"][data-proof="${kind}"]`).click(), kind);
  for (const [name, value] of Object.entries({ class: student.className, seat: student.seat, name: student.name })) await page.fill(`[data-proof-${name}]`, value);
  const [file] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('[data-proof-download]')]);
  assert.match(file.suggestedFilename(), /\.png$/);
}

async function openLesson(browser, tools, lesson, watch = false) {
  const { context } = await openContext(browser, tools.useAssets);
  const { page, errors, shown, pressed } = await openPage(context, `${tools.origin}${lesson}.html`);
  const walk = { context, page, errors, shown, pressed, lesson, tools: toolsFor(page), builder: await createBuilder(page, phone), built: new Set() };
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
    await page.evaluate(() => LessonRoute.showTask(document.querySelector('[data-lesson-start]')));
    await page.waitForTimeout(500);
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
    walk.wentBack = false;
    await startLesson(walk);
    const { energy } = await finishLesson(walk);
    assert.ok(walk.wentBack, '沒有測到回看');
    assert.equal(energy[0], energy[1], '走完全部步驟，能量卻沒有滿');
    await downloadProof(walk);
    clean(walk);
    sameWords(lesson, walk);
  } catch (error) { await capture(walk.page, lesson, error); throw error; } finally { await walk.context.close(); }
}

// 教師備課寫「按某某」，畫面上的按鈕就要一字不差。
async function pressNamed(page, selector, name) {
  const item = page.locator(selector).filter({ visible: true }).first();
  assert.equal((await item.innerText()).trim(), name, '教師備課寫的按鈕，和畫面不同');
  await item.click();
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
    assert.equal(await walk.tools.text('[data-action="makeup-first"]'), '補做第一節');
    await walk.tools.click('[data-action="makeup-first"]');
    await walk.tools.wait(500);
    if (await walk.tools.has('[data-lesson-start]')) await startLesson(walk);
    await finishLesson(walk);
    await downloadProof(walk);
    clean(walk);

    const overview = `${tools.origin}1150700.html`, file = path.join(folder, 'progress.json');
    await walk.page.goto(overview);
    assert.equal((await walk.page.innerText('#progress-file-title')).trim(), '我的闖關紀錄');
    assert.match(await walk.page.innerText('label:has([data-progress-upload])'), /^讀回進度檔/);
    await pressNamed(walk.page, '[data-progress-download]', '下載進度檔');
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
    await pressNamed(page, '[data-progress-switch]', '換人使用');
    await page.click('.progress-dialog button[value="ok"]');
    assert.equal(await page.isVisible('.progress-dialog'), true, '沒有確認就清除了上一位的紀錄');
    await page.check('[data-saved]');
    await page.click('.progress-dialog button[value="ok"]');
    await page.waitForFunction(() => /完成 0／/.test(document.querySelector('[data-progress-rank]').textContent));
    assert.equal(await page.evaluate(name => JSON.stringify(localStorage).includes(name), student.name), false, '換人使用後還留著上一位的姓名');
  } catch (error) { await capture(walk.page, '先上第二節', error); throw error; } finally { await walk.context.close(); await next?.close(); }
}

// 共用電腦：上一位沒有按「換人使用」就離開，下一位打開課程、CodeGame 或 Python Lab 都要先確認是誰的紀錄。
async function nextStudent(browser, tools) {
  const { context } = await openContext(browser, tools.useAssets);
  const lesson = `${tools.origin}1150704.html`, stored = page => page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('unforte:lesson:')).length);
  let { page, errors } = await openPage(context, `${tools.origin}1150700.html`);
  try {
    const leave = page => page.evaluate(student => {
      localStorage.setItem('unforte:lesson:v1:/1150701.html', '{"energy":[3,10]}');
      localStorage.setItem('unforte:lesson:v1:/1150704.html', '{"previewSeen":true}');
      localStorage.setItem('unforte-student-v1', JSON.stringify(student));
      localStorage.setItem('unforte-last-active-v1', String(Date.now()));
    }, student);
    const open = page => page.locator('.progress-dialog');
    assert.equal(await open(page).count(), 0, '新學生不該被問紀錄是誰的');
    await leave(page);
    await page.reload();
    await page.waitForTimeout(300);
    assert.equal(await open(page).count(), 0, '同一個分頁繼續用，不該一直問');
    // 閒置超過 8 分鐘，畫面自己跳出確認。
    await page.evaluate(() => localStorage.setItem('unforte-last-active-v1', String(Date.now() - 9 * 60000)));
    await page.mouse.click(5, 5);
    await page.waitForSelector('.progress-dialog');
    assert.match(await open(page).innerText(), new RegExp(`${student.className} 班.*號 ${student.name[0]}○`), '沒有說明是誰的紀錄');
    assert.doesNotMatch(await open(page).innerText(), new RegExp(student.name), '還沒確認是本人，就看得到完整姓名');
    assert.match(await open(page).innerText(), /^這是你的紀錄嗎？/);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    assert.equal(await open(page).isVisible(), true, '按 Esc 就能跳過確認');
    await page.click('.progress-dialog button[value="ok"]');
    await open(page).waitFor({ state: 'detached' }); // 對話框關好，才會記下已經確認過
    await page.reload();
    await page.waitForTimeout(300);
    assert.equal(await open(page).count(), 0, '確認過還一直問');
    await page.close();
    for (const url of [lesson, `${tools.origin}codegame/index.html`, `${tools.origin}pythonlab/index.html`]) {
      ({ page, errors } = await openPage(context, url));
      await page.waitForSelector('.progress-dialog', { timeout: 5000 }).catch(() => assert.fail(`${url} 沒有先確認是誰的紀錄`));
      if (url !== lesson) { await page.close(); continue; }
      // 不是我 → 看不到完整姓名、不能下載上一位的紀錄、沒勾選不能清除 → 清除，從空白開始。
      await pressNamed(page, '.progress-dialog [data-cancel]', '不是我，換我使用');
      await page.waitForSelector('[data-saved]');
      await page.click('.progress-dialog [data-cancel]');
      await page.waitForFunction(() => /這是你的紀錄嗎/.test(document.querySelector('.progress-dialog')?.textContent));
      await page.click('.progress-dialog [data-cancel]');
      await page.waitForSelector('[data-saved]');
      assert.doesNotMatch(await open(page).innerText(), new RegExp(`${student.name}|先下載`), '不是本人還看得到姓名，或下載得到紀錄');
      assert.deepEqual(await open(page).locator('button').allInnerTexts(), ['取消', '清除，換我使用']);
      assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('.progress-dialog'), '::backdrop').backgroundColor), 'rgb(23, 32, 51)', '後面的畫面沒有遮住');
      await page.click('.progress-dialog button[value="ok"]');
      assert.equal(await open(page).isVisible(), true, '沒有勾選就清除了');
      await page.check('[data-saved]');
      await Promise.all([page.waitForNavigation(), page.click('.progress-dialog button[value="ok"]')]);
      await page.waitForTimeout(700);
      assert.equal(await open(page).count(), 0);
      assert.equal(await stored(page), 0, '換人後還留著上一位的進度');
      assert.equal(await page.evaluate(name => JSON.stringify(localStorage).includes(name), student.name), false, '換人後還留著上一位的姓名');
      clean({ errors });
      await leave(page);
      await page.close();
    }
    // 證明上的姓名和登記的不同：要先提醒，不直接開立。
    ({ page, errors } = await openPage(context, `${tools.origin}1150700.html`));
    await page.click('.progress-dialog button[value="ok"]');
    await page.click('[data-progress-download]');
    await page.fill('[data-student="name"]', '別人');
    await page.click('.progress-dialog button[value="ok"]');
    assert.match(await open(page).innerText(), /登記的是/, '姓名不同卻沒有提醒');
    clean({ errors });
  } catch (error) { await capture(page, '換下一位使用', error); throw error; } finally { await context.close(); }
}

// 進階挑戰：每課每級每種題型都真的操作一次；再試三層提示、重新整理、再挑戰一輪和專注作答模式。
async function challenge(browser, tools) {
  const { context } = await openContext(browser, tools.useAssets);
  try {
    for (const lesson of lessons) {
      const { page, errors } = await openPage(context, `${tools.origin}${lesson}.html?route=all`);
      const total = await page.evaluate(() => Object.values(PracticeQuestions.kindsByLevel).flat().length);
      assert.equal(total, 16);
      // 一輪接一輪做，直到這一課六種題型都出現過。
      const seen = new Set(), levels = page.locator('#adaptive-practice [data-level]');
      for (let turn = 0; turn < 12 && (seen.size < 6 || turn < 3); turn++) {
        for (const kind of await practice.answer({ page }, { slip: turn === 0 })) seen.add(kind);
        await levels.nth((turn + 1) % 3).click();
        assert.equal((await practice.look(page)).done.length, 0, `${lesson}：新的一輪沒有重新開始`);
        // 從這裡開始的新一輪，要等三種題型都達標才算完成。
        await page.evaluate(() => document.querySelector('#adaptive-practice').removeAttribute('data-lesson-activity'));
      }
      assert.equal(seen.size, 6, `${lesson}：十二輪只出現 ${[...seen]}`);
      clean({ errors });
      await page.close();
    }
    await hintsAndRecords(context, tools);
  } finally { await context.close(); }
}

async function hintsAndRecords(context, tools) {
  const { page, errors } = await openPage(context, `${tools.origin}1150704.html`);
  try {
    // 直接把紀錄放到進階挑戰這一步，用學生的畫面操作。
    await page.evaluate(() => {
      const key = `unforte:lesson:v1:${location.pathname}`;
      sessionStorage.setItem('at', '1');
      localStorage.setItem(key, JSON.stringify({ previewSeen: true }));
    });
    await page.addInitScript(() => {
      let api;
      Object.defineProperty(window, 'LessonRoute', { configurable: true, get: () => api, set(value) {
        api = value;
        const { start } = value;
        value.start = config => {
          if (sessionStorage.getItem('at')) {
            sessionStorage.removeItem('at');
            const current = config.steps.findIndex(step => step.anchors?.[0] === '#adaptive-practice'), version = JSON.stringify(config.steps.map(step => [step.title, step.anchors, Boolean(step.optional)]));
            localStorage.setItem(`unforte:lesson:v1:${location.pathname}`, JSON.stringify({ previewSeen: true, route: { current, startAt: 1, version } }));
          }
          start(config);
        };
      } });
    });
    await page.reload();
    await page.waitForTimeout(700);
    const check = page.locator('#adaptive-practice .adaptive-practice__check'), next = page.locator('#adaptive-practice .adaptive-practice__next'), task = page.locator('[data-book-task]');
    let state = await practice.look(page);
    // 還沒作答、沒有改變就按檢查，不算答錯。
    await check.click();
    assert.doesNotMatch((await practice.look(page)).feedback, /提示 1/, '沒有作答就被算成答錯');
    const seen = [];
    for (let turn = 0; turn < 4; turn++) {
      await practice.fill(page, state, true, turn);
      await check.click();
      const now = await practice.look(page);
      seen.push(now.feedback);
      if (turn < 3) assert.match(now.feedback, new RegExp(`提示 ${turn + 1}／3`), `第 ${turn + 1} 次答錯的提示不對：${now.feedback}`);
      if (!turn) { await check.click(); assert.match((await practice.look(page)).feedback, /還沒有改變|和剛才一樣/, '同樣的答案再按一次，不能用掉下一層提示'); }
    }
    assert.equal(new Set(seen).size, 4, '三層提示和說明要不一樣');
    state = await practice.look(page);
    assert.ok(state.resolved && /一起看這一題怎麼做/.test(state.feedback) && state.next.includes('再做一題'), '提示用完後，要看說明再做同題型的新題');
    await page.waitForFunction(() => /再做一題/.test(document.querySelector('[data-book-task]').textContent), null, { timeout: 3000 }).catch(() => assert.fail('頁尾沒有指出下一件事'));
    await task.click();
    const again = await practice.look(page);
    assert.ok(again.kind === state.kind && again.key !== state.key, '沒有換成同題型的新題');
    await practice.fill(page, again, false);
    await check.click();
    assert.equal((await practice.look(page)).done.length, 1);
    // 重新整理後，達標的題型還在，而且換成別的題型。
    await page.reload();
    await page.waitForTimeout(700);
    let back = await practice.look(page);
    assert.ok(back.done.length === 1 && back.kind !== state.kind, '重新整理後，達標紀錄不見了');
    // 還沒作答、答錯一次、改對等補測：重新整理都不能換掉指定的題型。
    await page.reload();
    await page.waitForTimeout(700);
    assert.equal((await practice.look(page)).key, back.key, '還沒作答就重新整理，題目被換掉了');
    await practice.fill(page, back, true);
    await check.click();
    await page.reload();
    await page.waitForTimeout(700);
    const wrong = await practice.look(page);
    assert.ok(wrong.key === back.key && /提示 1／3/.test(wrong.feedback), '答錯後重新整理，題目或提示不見了');
    await practice.fill(page, wrong, false);
    await check.click();
    assert.match((await practice.look(page)).feedback, /改對了/);
    await page.reload();
    await page.waitForTimeout(700);
    const makeup = await practice.look(page);
    assert.ok(makeup.kind === back.kind && makeup.key !== back.key && !makeup.resolved, '重新整理跳過了指定的補測題型');
    back = makeup;
    // 專注作答模式：離開 3 秒以上，還沒檢查過的題目會換掉，題型不變。
    await page.evaluate(() => { const box = document.querySelector('.adaptive-practice__focus-enabled'); box.checked = true; box.dispatchEvent(new Event('change')); });
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await page.waitForTimeout(3300);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    const replaced = await practice.look(page);
    assert.ok(replaced.key !== back.key && replaced.kind === back.kind && replaced.done.length === 1, '專注作答模式沒有換題，或動到達標紀錄');
    await practice.answerRest({ page });
    await page.reload();
    await page.waitForTimeout(700);
    assert.equal((await practice.look(page)).done.length, 3, '通過後重新整理，紀錄不見了');
    assert.equal(await page.locator(`${done}`).isEnabled(), true, '通過後不能按下一步');
    assert.equal(await page.locator('.adaptive-practice__question').isVisible(), false, '通過後重新整理，不能出現一題無法作答的題目');
    assert.equal(await page.locator('.adaptive-practice__done').isVisible(), true, '通過後重新整理，沒有說明已經通過');
    await page.locator('#adaptive-practice [data-level]').nth(1).click();
    assert.equal(await page.locator('.adaptive-practice__question').isVisible(), true, '再挑戰一輪沒有出題');
    assert.ok(!(await practice.look(page)).resolved, '再挑戰一輪的題目不能作答');
    // 加練：本課仍是已達標，頁尾只指向「下一步」；重新整理、做到一半都一樣。
    const extra = async (count, when) => {
      assert.match(await page.locator('.adaptive-practice__extra').innerText(), new RegExp(`本課已達標｜加練 ${count}／3`), `${when}：沒有說明本課已達標`);
      assert.equal(await page.locator('#adaptive-practice[data-lesson-activity]').count(), 1, `${when}：達標紀錄被加練蓋掉了`);
      assert.equal(await page.locator(done).isEnabled(), true, `${when}：加練時不能按下一步`);
    };
    await extra(0, '開始加練');
    await practice.answerRest({ page, until: 1 });
    await extra(1, '加練一題');
    await page.reload();
    await page.waitForTimeout(700);
    await extra(1, '加練到一半重新整理');
    assert.equal(await page.locator('.adaptive-practice__question').isVisible(), true, '加練到一半重新整理，題目不見了');
    await practice.answerRest({ page });
    await extra(3, '加練完成');
    await page.reload();
    await page.waitForTimeout(700);
    await extra(3, '加練完成後重新整理');
    // 還沒完成的地方要直接標出來：選單說要選積木，空格說要填數字。
    for (const [level, kind] of [[2, 'transfer'], [1, 'reverse'], [1, 'predict']]) {
      await page.evaluate(([level, kind]) => AdaptivePractice.show(level, kind), [level, kind]);
      await page.evaluate(() => { document.querySelector('.adaptive-practice__exercise').hidden = false; });
      await check.click();
      const open = await page.evaluate(() => ({
        fields: [...document.querySelectorAll('#adaptive-practice [data-answer]')].map(field => [field.tagName, field.getAttribute('aria-invalid'), field.parentElement.querySelector('.adaptive-practice__open')?.textContent]),
        text: document.querySelector('.adaptive-practice__feedback').textContent, result: document.querySelector('.adaptive-practice__feedback').dataset.result }));
      const menus = open.fields.filter(([tag]) => tag === 'SELECT').length;
      assert.ok(open.result === 'blank' && open.fields.length && open.fields.every(([tag, marked, tip]) => marked === 'true' && tip === (tag === 'SELECT' ? '← 還沒選' : '← 還沒填')), `${kind} 沒有標出還沒完成的地方：${JSON.stringify(open)}`);
      assert.equal(/選單/.test(open.text), menus > 0, `${kind} 的說明和欄位不符：${open.text}`);
      assert.equal(/數字/.test(open.text), menus < open.fields.length, `${kind} 的說明和欄位不符：${open.text}`);
      // 剛按完檢查就去填別格，游標不能被帶回第一格，否則數字會打進錯的格子。
      assert.equal(await page.evaluate(async () => {
        const fields = document.querySelectorAll('#adaptive-practice [data-answer]');
        if (fields.length < 2) return true;
        document.querySelector('.adaptive-practice__check').click();
        fields[1].focus();
        await new Promise(done => setTimeout(done, 300));
        return document.activeElement === fields[1];
      }), true, '正在填別格時，游標被帶回第一格');
      await practice.fill(page, await practice.look(page), false);
      assert.equal(await page.locator('.adaptive-practice__open').count(), 0, '填好以後，標示沒有拿掉');
    }
    assert.equal(await page.evaluate(text => localStorage.getItem(`unforte:lesson:v1:${location.pathname}`).includes(text), state.prompt.slice(0, 12)), false, '題目和作答內容不該存下來');
    clean({ errors });
  } catch (error) { await capture(page, '進階挑戰', error); throw error; }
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
    // 關卡列表：五個單元的關卡數不同，每一欄還是要上下對齊，也不能超出畫面。
    await page.click('#back-to-levels');
    await page.waitForSelector('body.level-list-view');
    for (const width of [1366, 1000, 390]) {
      await page.setViewportSize({ width, height: 768 });
      const list = await page.evaluate(() => ({ columns: [...new Set([...document.querySelectorAll('.level-buttons')].map(group => [...group.children].slice(0, 4).map(card => Math.round(card.getBoundingClientRect().left)).join()))].length, wide: document.documentElement.scrollWidth > innerWidth, cards: document.querySelectorAll('.level-buttons .level-button').length }));
      assert.deepEqual(list, { columns: 1, wide: false, cards: 33 }, `寬 ${width} 時，CodeGame 關卡列表沒有對齊`);
    }
    clean({ errors });
  } catch (error) { await capture(page, 'CodeGame', error); throw error; } finally { await context.close(); }
}

async function pythonLab(browser, tools) {
  const { context } = await openContext(browser, tools.useAssets);
  let { page, errors } = await openPage(context, `${tools.origin}pythonlab/index.html`);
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
    // 新學生：12 個單元、每一步和三星挑戰都點得進去。
    assert.equal(await page.locator('.lesson-card > a').count(), 12, 'Python Lab 還有單元沒開放');
    await page.locator('.lesson-card > a').nth(11).click();
    for (const step of ['demo', 'guided', 'star1', 'star2', 'exit', 'star3', 'learn']) {
      await page.locator(`#unit-steps [data-step="${step}"]`).click();
      await page.waitForFunction(step => location.hash === `#unit=12&step=${step}` && document.querySelector('#unit-steps [aria-current]')?.dataset.step === step, step, { timeout: 3000 }).catch(() => assert.fail(`第 12 單元的 ${step} 點不進去`));
    }
    // 先寫完離堂題：主要按鈕要帶回沒做的步驟，不能按了沒反應。
    await page.evaluate(() => { location.hash = ''; });
    await page.waitForSelector('.hero .button');
    assert.match(await page.locator('.hero .button').innerText(), /第 12 單元/, '首頁沒有接著學生選的單元');
    await page.close();
    // 從首頁放好紀錄再進去；在 Python Lab 裡改，離開時會被它自己的存檔蓋掉。
    ({ page, errors } = await openPage(context, `${tools.origin}index.html`));
    await page.evaluate(() => {
      localStorage.setItem('pythonlab-v1', JSON.stringify({ steps: { 5: { exit: { status: 'pass', text: '因為每次重複都會把數字加進總和' } } } }));
      localStorage.setItem('unforte-last-active-v1', String(Date.now()));
      sessionStorage.setItem('unforte-owner-ok', '1');
    });
    await page.goto(`${tools.origin}pythonlab/index.html#unit=5&step=exit`);
    await page.waitForFunction(() => /回去做/.test(document.querySelector('#main-action')?.textContent || ''), null, { timeout: 4000 }).catch(async () => assert.fail(`先寫離堂題以後，沒有帶回沒做的步驟：${await guide()}`));
    await page.click('#main-action');
    await page.waitForFunction(() => location.hash === '#unit=5&step=learn', null, { timeout: 3000 });
    await page.evaluate(() => { location.hash = 'unit=1&step=learn'; });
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
    // 離堂題和 12 課一樣：把說明排完整，通過後頁尾才會換成下一步。
    await page.evaluate(() => { location.hash = 'unit=1&step=exit'; });
    await page.waitForSelector('[data-explain-card]');
    assert.match(await guide(), /選第 1 句/);
    await arrange(page, 'python-01');
    await page.waitForFunction(() => document.querySelector('#main-action').dataset.kind === 'next', null, { timeout: 3000 });
    clean({ errors });
  } catch (error) { await capture(page, 'PythonLab', error); throw error; } finally { await context.close(); }
}

// 教師備課和上課稿：分類、步驟和舊連結都打得開，任何寬度都不超出畫面。
async function teacherPages(browser, tools) {
  const { context } = await openContext(browser, tools.useAssets);
  const { page, errors } = await openPage(context, `${tools.origin}teacher-resources.html`);
  try {
    const shown = () => page.evaluate(() => [...document.querySelectorAll('.teacher-panel')].filter(panel => panel.getClientRects().length).map(panel => panel.id));
    const fits = async place => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${place}超出畫面`);
    assert.deepEqual(await shown(), ['first-time'], '第一次打開，沒有只顯示「第一次使用」');
    for (const id of ['prepare', 'class', 'more', 'first-time']) {
      await page.click(`.teacher-tabs a[href="#${id}"]`);
      await page.waitForFunction(id => document.querySelector(`#${id}`).getClientRects().length, id);
      assert.deepEqual(await shown(), [id]);
      await fits(`教師備課 ${id} `);
    }
    // 其他頁面的舊連結，會打開對應的分類。
    for (const [hash, id] of [['grade-8', 'prepare'], ['course-map', 'prepare'], ['class-guide', 'class'], ['site-guide', 'more']]) {
      await page.goto('about:blank');
      await page.goto(`${tools.origin}teacher-resources.html#${hash}`);
      assert.deepEqual(await shown(), [id], `#${hash} 沒有打開「${id}」`);
    }
    for (const [file, place] of [['teacher-resources.html#class', '上課操作'], ...fs.readdirSync(path.join(root, 'teaching-notes')).map(name => [`teaching-note-${name.replace('.json', '')}.html`, '上課稿']),
      ['lesson-plan-grade-7.html', '七年級教案'], ['lesson-plan-grade-8.html', '八年級教案'], ['curriculum-alignment.html', '課綱對照'], ['guide.html', '使用說明']]) {
      await page.goto(`${tools.origin}${file}`);
      const total = await page.locator('.teacher-steps__map button').count();
      assert.ok(total >= 5, `${place}沒有分步驟`);
      assert.equal(await page.evaluate(() => { const next = document.querySelector('[data-steps-next]'); return [...next.querySelectorAll('*')].every(item => getComputedStyle(item).color === getComputedStyle(next).color); }), true, `${place}的「下一步」按鈕有字和底色太接近`);
      for (let index = 0; index < total; index++) {
        assert.equal(await page.locator('.teacher-step:visible').count(), 1, `${place}一次出現好幾個步驟`);
        await fits(`${place}第 ${index + 1} 步`);
        if (index < total - 1) await page.click('[data-steps-next]');
      }
      assert.equal(await page.locator('[data-steps-next]').isVisible(), false);
      const last = await page.locator('.teacher-step:visible').getAttribute('data-step');
      await page.reload();
      assert.equal(await page.locator('.teacher-step:visible').getAttribute('data-step'), last, `${place}重新整理後跳回第一步`);
    }
    // 從別的頁面點進來，直接打開那一課；同一頁裡再換 # 也會跟著換。
    for (const [file, name] of [['lesson-plan-grade-7.html#lesson-3', '迴圈多邊形'], ['lesson-plan-grade-8.html#data-trace-rubric', '四級規準'], ['lesson-plan-grade-8.html#section-3', '清單基本操作與搜尋'], ['curriculum-alignment.html#g8-05', '洗牌與相鄰比較排序'], ['guide.html#report', '問題回報'], ['guide.html#license', '授權']]) {
      await page.goto(`${tools.origin}${file}`);
      assert.equal(await page.locator('.teacher-step:visible').getAttribute('data-step'), name, `${file} 沒有打開「${name}」`);
    }
    // 小手機：按鈕的字不能被切掉，讀屏聽得到完整名稱；用 Tab 移動時，焦點不能被底部操作列蓋住。
    const size = page.viewportSize();
    await page.setViewportSize({ width: 320, height: 600 });
    for (const id of ['g7-02', 'g7-06', 'g8-04']) {
      await page.goto(`${tools.origin}teaching-note-${id}.html`);
      await page.addStyleTag({ content: 'html { scroll-behavior: auto !important; }' });
      const total = await page.locator('.teacher-steps__map button').count();
      for (let index = 0; index < total; index++) {
        const bar = await page.evaluate(() => [...document.querySelectorAll('.teacher-steps__bar > *')].filter(item => getComputedStyle(item).visibility !== 'hidden')
          .map(item => ({ text: item.innerText.trim(), cut: item.scrollWidth > item.clientWidth + 1, name: item.getAttribute('aria-label') })));
        assert.ok(bar.every(item => !item.cut), `${id} 第 ${index + 1} 步的按鈕字被切掉`);
        if (index < total - 1) assert.match(bar.at(-1).name, /^下一步｜.+/, '讀屏聽不到下一步的名稱');
        await page.evaluate(() => scrollTo(0, 0));
        for (const summary of await page.locator('.teacher-step:not([hidden]) summary').all()) {
          await page.locator('.teacher-steps__map button[aria-current]').focus();
          for (let press = 0; press < 20 && !await summary.evaluate(node => node === document.activeElement); press++) await page.keyboard.press('Tab');
          assert.ok(await summary.evaluate(node => node === document.activeElement && node.getBoundingClientRect().bottom <= document.querySelector('.teacher-steps__bar').getBoundingClientRect().top + 1), `${id} 第 ${index + 1} 步的「${await summary.textContent()}」被底部操作列蓋住`);
        }
        await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
        assert.ok(await page.evaluate(() => document.querySelector('.teacher-step:not([hidden])').getBoundingClientRect().bottom <= document.querySelector('.teacher-steps__bar').getBoundingClientRect().top), `${id} 第 ${index + 1} 步捲到底，最後一項還是被蓋住`);
        if (index < total - 1) await page.click('[data-steps-next]');
      }
    }
    // 列印要全部展開，印完恢復原狀。
    const open = () => page.evaluate(() => [...document.querySelectorAll('.note-step details')].map(item => item.open));
    const before = await open();
    await page.evaluate(() => dispatchEvent(new Event('beforeprint')));
    assert.ok((await open()).every(Boolean), '列印時還有內容收著');
    await page.evaluate(() => dispatchEvent(new Event('afterprint')));
    assert.deepEqual(await open(), before, '印完沒有恢復原狀');
    await page.setViewportSize(size);
    // 去看設定再回來，要回到剛才的分類。
    await page.goto(`${tools.origin}teacher-resources.html#more`);
    await page.locator('a[href="guide.html#privacy"]:visible').click();
    await page.locator('a[href="teacher-resources.html"]').first().click();
    await page.waitForSelector('.teacher-tabs a[aria-current]');
    assert.deepEqual(await shown(), ['more'], '從使用說明回來，沒有回到剛才的分類');
    // 補充資料：Scratch 教師帳戶圖解。從教師備課點得到，每一步的圖都打得開。
    for (const view of [size, { width: 390, height: 720 }]) {
      await page.setViewportSize(view);
      await page.goto(`${tools.origin}teacher-resources.html#more`);
      await page.locator('a[href="scratch_educators.html#apply"]:visible').click();
      await page.waitForSelector('.teacher-steps.is-stepped');
      for (let step = 1; step <= 8; step++) {
        assert.equal(await page.locator('.teacher-step:visible').count(), 1, '圖解一次要只看到一步');
        for (const image of await page.locator('.teacher-step:visible img').all()) {
          await image.scrollIntoViewIfNeeded();
          await page.waitForFunction(item => item.complete && item.naturalWidth > 0, await image.elementHandle(), { timeout: 5000 });
        }
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `圖解第 ${step} 步左右超出畫面`);
        if (step < 8) await page.click('[data-steps-next]');
      }
      assert.equal(await page.locator('[data-steps-next]:visible').count(), 0);
      await page.locator('.home-nav a').click();
      await page.waitForSelector('#scratch-account:visible');
    }
    await page.setViewportSize(size);
    // 複製的作業要附上教材網址，學生才點得進去。
    await page.goto(`${tools.origin}student-record-g7-01.html`);
    await page.evaluate(() => { navigator.clipboard.write = async items => { window.copied = await (await items[0].getType('text/plain')).text(); }; });
    await page.getByRole('button', { name: /複製/ }).first().click();
    await page.waitForFunction(() => window.copied);
    assert.match(await page.evaluate(() => window.copied), /教材網址：http.*1150701\.html/);
    // 瀏覽器不讓網頁直接複製時，備用的內容要和正常複製一樣，不能漏掉課名和網址。
    for (const works of [true, false]) {
      await page.goto(`${tools.origin}student-record-g8-03.html`);
      const [text, box] = await page.evaluate(async works => {
        let text = '';
        navigator.clipboard.write = async () => { throw Error('拒絕'); };
        document.execCommand = () => { text = getSelection().toString(); return works; };
        document.querySelector('.copy-table-button').click();
        await new Promise(resolve => setTimeout(resolve, 100));
        return [text, document.querySelector('.copy-fallback')?.textContent || ''];
      }, works);
      for (const part of [/八年級第 3 課/, /教材網址：http.*1150803\.html/, /必交項目/, /空清單/]) assert.match(text, part, '備用複製的內容不完整');
      assert.equal(Boolean(box), !works, '複製失敗時要留下可以按 Ctrl+C 的框');
      if (!works) assert.match(await page.locator('#copy-status').textContent(), /Ctrl\+C/);
      // 之後複製成功，舊的手動框要收掉。
      await page.evaluate(() => { navigator.clipboard.write = async () => {}; document.querySelector('.copy-table-button').click(); });
      await page.waitForFunction(() => /已複製/.test(document.getElementById('copy-status').textContent));
      assert.equal(await page.locator('.copy-fallback').count(), 0, '複製成功後還留著舊的手動框');
    }
    // 選了八年級，看完上課稿或紀錄表再回來，還是八年級；網址寫明年級時以網址為準。
    const grade = () => page.evaluate(() => document.querySelector('[name="course-map-grade"]:checked').id.at(-1));
    await page.goto(`${tools.origin}teacher-resources.html#prepare`);
    await page.click('label[for="course-map-grade-8"]');
    for (const [file, back] of [['teaching-note-g8-03.html', true], ['student-record-g8-03.html', false], ['1150803.html', false]]) {
      await page.goto(`${tools.origin}${file}`);
      if (back) await page.locator('a[href="teacher-resources.html"]').first().click();
      else await page.goto(`${tools.origin}teacher-resources.html`);
      await page.waitForSelector('.teacher-tabs a[aria-current]');
      assert.deepEqual([await grade(), await shown()], ['8', ['prepare']], `從 ${file} 回來，年級或分類跑掉了`);
    }
    await page.goto('about:blank');
    await page.goto(`${tools.origin}teacher-resources.html#grade-7`);
    assert.equal(await grade(), '7', '網址指定七年級卻打開別的年級');
    // 示範中的教材，第一個畫面就看得出是示範，也回得去教師備課。
    await page.goto(`${tools.origin}teacher-resources.html`);
    await page.click('#teacher-demo-toggle');
    await page.goto(`${tools.origin}1150701.html`);
    const bar = page.locator('.lesson-route__demo');
    await bar.waitFor();
    const box = await bar.boundingBox();
    assert.ok(box.y >= 0 && box.y + box.height <= page.viewportSize().height + 1, '示範提示不在第一個畫面');
    await fits('示範中的教材');
    await bar.locator('a', { hasText: '回教師備課' }).click();
    await page.waitForSelector('.teacher-tabs a[aria-current]');
    clean({ errors });
  } catch (error) { await capture(page, '教師頁', error); throw error; } finally { await context.close(); }
}

// 老師在學生的電腦上示範：做了什麼都不能存下來，也不能讀到或改到學生的紀錄。
async function teacherDemo(browser, tools) {
  const { context } = await openContext(browser, tools.useAssets);
  const { page, errors } = await openPage(context, `${tools.origin}index.html`);
  try {
    const owner = { name: '陳小華', studentId: '110203', className: '702', source: '手動設定' };
    await page.evaluate(owner => {
      localStorage.setItem('codegame.student.v1', JSON.stringify(owner));
      localStorage.setItem(`codegame.codehour.v1:${JSON.stringify([owner.className, owner.studentId])}`, JSON.stringify({ version: 1, currentLevel: '1-2', levels: {}, demos: [], opened: [] }));
      localStorage.setItem('pythonlab-v1', JSON.stringify({ drafts: { '1-2': { code: 'print("學生的程式")', input: '' } } }));
      localStorage.setItem('unforte-student-v1', JSON.stringify({ className: '702', seat: '3', name: '陳小華' }));
      localStorage.setItem('unforte:lesson:v1:/1150705.html', JSON.stringify({ route: { current: 1, startAt: 1 }, note: '學生的紀錄' }));
    }, owner);
    const saved = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([key]) => key !== 'unforte:ai:v1').sort()));
    const before = await saved();
    const untouched = async place => assert.equal(await saved(), before, `示範${place}時改到了學生的紀錄`);
    await page.goto(`${tools.origin}teacher-resources.html`);
    await page.click('#teacher-demo-toggle');
    assert.ok(await page.locator('[data-demo-state]').isVisible(), '開啟示範以後，畫面沒有說明目前是示範中');

    await page.goto(`${tools.origin}1150705.html`);
    await page.waitForSelector('.lesson-route__demo', { state: 'attached' });
    const nodes = page.locator('.lesson-route__nodes button');
    assert.ok(await nodes.count() > 4, '示範時不能直接跳到各步驟');
    // 能直接點進去的步驟，讀屏不能說「尚未開啟」；終點仍要走完才有。
    const names = await nodes.evaluateAll(list => list.map(node => [node.getAttribute('aria-label'), node.disabled]));
    for (const [name, disabled] of names) assert.equal(/尚未開啟/.test(name), disabled, `示範模式的名稱和狀態不一致：${name}`);
    assert.ok(names.some(([name]) => /教師示範，可直接開啟/.test(name)));
    for (let index = 0; index < await nodes.count(); index++) { await nodes.nth(index).evaluate(node => node.click()); await page.waitForTimeout(120); }
    await untouched('課程');

    await page.goto(`${tools.origin}codegame/index.html`);
    await page.waitForTimeout(400);
    assert.doesNotMatch(await page.locator('body').innerText(), /陳小華/, 'CodeGame 示範時讀到學生的資料');
    await page.evaluate(() => { document.querySelector('#run-speed').innerHTML = '<option value="30">快</option>'; window.CodeGameLearning.setStudent({ name: '老師', studentId: 'T1', className: '示範' }); });
    if (await page.locator('.slot[data-section=main][data-index="0"]').isHidden()) await page.locator('.level-panel button:visible').first().click();
    while (await page.evaluate(() => document.querySelector('#demo-dialog').open)) { await page.click('#demo-next'); await page.waitForTimeout(120); }
    await page.click('.slot[data-section=main][data-index="0"]');
    for (const command of solutions['1-1'].main) await page.click(`#command-palette [data-command=${command}]`);
    await page.click('#run-program');
    await page.waitForFunction(() => document.querySelector('#total-complete').textContent.trim().startsWith('1 '), null, { timeout: 20000 }).catch(() => assert.fail('CodeGame 示範時不能過關'));
    assert.match(await page.locator('#save-status').textContent(), /不會存檔/);
    await untouched(' CodeGame ');

    await page.goto(`${tools.origin}pythonlab/index.html#unit=1&step=guided`);
    await page.waitForSelector('#code', { state: 'attached' });
    assert.doesNotMatch(await page.inputValue('#code'), /學生的程式/, 'Python Lab 示範時讀到學生的程式');
    await page.evaluate(() => { const field = document.querySelector('#code'); field.value = 'print("老師的示範")'; field.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.locator('#unit-steps [data-step="star2"]').click();
    await page.waitForTimeout(200);
    await page.locator('#unit-steps [data-step="guided"]').click();
    await page.waitForFunction(() => /老師的示範/.test(document.querySelector('#code')?.value || ''), null, { timeout: 3000 }).catch(() => assert.fail('Python Lab 示範時切換步驟，剛寫的程式不見了'));
    assert.match(await page.locator('#save-state').textContent(), /不會存檔/);
    assert.deepEqual(await page.evaluate(() => ['#progress-file', '#chrome-progress', '#reset-progress'].map(id => { document.querySelector('#settings-dialog').open || document.querySelector('#settings-dialog').showModal(); return document.querySelector(id).getClientRects().length; })), [0, 0, 0], '示範時還看得到會動到學生紀錄的設定');
    await page.evaluate(() => document.querySelector('#settings-dialog').close());
    await page.waitForTimeout(5500); // 計時每 5 秒存一次。
    await untouched(' Python Lab ');

    // 結束示範：接回學生自己的紀錄。
    await page.locator('.teacher-demo-badge button').click();
    await page.waitForFunction(() => !document.querySelector('.teacher-demo-badge') && document.querySelector('#unit-steps'));
    const mine = page.getByRole('button', { name: '是我的，繼續' });
    if (await mine.isVisible().catch(() => false)) await mine.click();
    assert.match(await page.evaluate(() => localStorage.getItem('pythonlab-v1')), /學生的程式/, '結束示範後，學生的程式不見了');
    clean({ errors });
  } catch (error) { await capture(page, '教師示範', error); throw error; } finally { await context.close(); }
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
      ['second', () => secondFirstThenMove(browser, tools)], ['owner', () => nextStudent(browser, tools)], ['practice', () => challenge(browser, tools)], ['numbers', () => carelessNumbers(browser, tools)], ['codegame', () => codeGame(browser, tools)], ['python', () => pythonLab(browser, tools)], ['demo', () => teacherDemo(browser, tools)], ['teacher', () => teacherPages(browser, tools)]]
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

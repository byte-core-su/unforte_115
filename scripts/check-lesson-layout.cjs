const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const { chromium } = require('playwright-core');
const { createPreviewServer } = require('./preview.cjs');
const { loadLayoutAssets } = require('./lesson-layout-assets.cjs');
const { files } = require('../modules/registry.json');

const lessons = files.map(file => require(path.join('..', 'modules', file)));
const desktop = { width: 1366, height: 840 };
const phone = { width: 390, height: 720 };
const narrow = { width: 320, height: 600 };
const laptop = { width: 1366, height: 650 }; // 768 高的筆電扣掉瀏覽器工具列
const viewport = '.lesson-book__viewport';
const nextPage = '[data-book-next]';
const continueStep = '[data-action="done"]';

function seedLesson({ anchor, submission }) {
  Object.defineProperty(window, 'LessonRoute', {
    configurable: true,
    set(api) {
      Object.defineProperty(window, 'LessonRoute', { configurable: true, writable: true, value: api });
      const start = api.start;
      api.start = config => {
        const key = 'unforte:lesson:v1:' + location.pathname;
        localStorage.removeItem(key);
        if (anchor || submission) {
          const current = config.steps.findIndex(step => submission
            ? step.submission
            : step.anchors?.some(locator => locator === anchor || locator.up === anchor) ||
              step.parts?.some(section => section.anchors?.includes(anchor)));
          if (current < 1) throw Error('找不到巡檢步驟 ' + (anchor || '離堂任務'));
          const version = JSON.stringify(config.steps.map(step => [step.title, step.anchors, Boolean(step.optional)]));
          localStorage.setItem(key, JSON.stringify({ route: { current, startAt: 1, version } }));
        }
        start(config);
      };
    }
  });
}

// 巡檢會連續開很多頁：當成已經確認過的同一位學生，才不會一直出現「這是你的紀錄嗎？」。
function sameStudent() {
  try { sessionStorage.setItem('unforte-owner-ok', '1'); localStorage.setItem('unforte-last-active-v1', String(Date.now())); } catch { /* 空白頁不能存。 */ }
}

async function frame(page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function place(page, selector) {
  const target = page.locator(selector).first();
  // 積木工作檯在手機上分頁顯示，先由課程切到目標所在的分頁，再確認看得到。
  await target.waitFor({ state: 'attached' });
  await target.evaluate(element => window.LessonRoute.showTask(element));
  await target.waitFor();
  await frame(page);
}

// 逐頁翻過去：放得進一頁的方框不能被頁緣切開；還有下一頁時，頁底或頁尾要看得出來。
async function wholeBoxes(page) {
  const next = page.locator('[data-book-next]');
  // 內容剛改變時，分頁會在下一格畫面重新計算。
  await frame(page);
  await frame(page);
  for (let turn = 0; turn < 12; turn++) {
    const look = () => page.evaluate(() => {
      const viewport = document.querySelector('.lesson-book__viewport');
      const bounds = viewport.getBoundingClientRect();
      const bottom = bounds.bottom - (parseFloat(viewport.style.getPropertyValue('--book-clip')) || 0);
      const found = [];
      // 收合的內容，以及自己能捲動的區塊裡面，不算被頁緣切開。
      const scrollsInside = element => {
        for (let parent = element.parentElement; parent !== viewport; parent = parent.parentElement) {
          if (getComputedStyle(parent).overflowY !== 'visible') return true;
        }
        return false;
      };
      if (!viewport.hasAttribute('data-book-scroll')) for (const element of viewport.querySelectorAll('*')) {
        const box = element.getBoundingClientRect();
        if (box.height < 24 || box.width < 60 || box.height > bounds.height - 24 || element.closest('svg, [data-program-canvas]')) continue;
        const style = getComputedStyle(element);
        if (style.visibility === 'hidden' || ['absolute', 'fixed'].includes(style.position) || !element.checkVisibility() || scrollsInside(element)) continue;
        const framed = (parseFloat(style.borderTopWidth) > 0 && parseFloat(style.borderBottomWidth) > 0) ||
          (parseFloat(style.borderTopLeftRadius) > 0 && style.backgroundColor !== 'rgba(0, 0, 0, 0)');
        const cut = (box.top < bottom - 3 && box.bottom > bottom + 3) || (box.top < bounds.top - 3 && box.bottom > bounds.top + 3);
        if (framed && cut) found.push(`方框被頁緣切開 ${element.className || element.tagName}`);
      }
      const button = document.querySelector('[data-book-next]');
      const book = document.querySelector('.lesson-book');
      if (!button.disabled && !book.hasAttribute('data-book-has-more')) found.push('還有下一頁卻沒有提示');
      const below = document.querySelector('[data-book-more-below]');
      if (below.getClientRects().length && below.getBoundingClientRect().top < bottom - 1) found.push('「下面還有內容」蓋住教材');
      return found;
    });
    // 內容高度剛改變時會重新分頁，電腦忙的時候慢一點：等它停下來再判斷，停下來還是切開才算錯。
    let problems = await look();
    for (let wait = 0; problems.length && wait < 10; wait++) { await new Promise(resolve => setTimeout(resolve, 200)); problems = await look(); }
    assert.deepEqual(problems, []);
    if (!await next.isVisible() || await next.isDisabled()) return;
    await next.click();
    await frame(page);
  }
}

async function onPage(page, selectors) {
  const outside = await page.evaluate(({ viewport, selectors }) => {
    const bounds = document.querySelector(viewport).getBoundingClientRect();
    return selectors.flatMap(selector => {
      const element = document.querySelector(selector);
      if (!element?.getClientRects().length || getComputedStyle(element).visibility === 'hidden') return [`${selector} 找不到或隱藏`];
      const box = element.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0 || box.left < bounds.left - 2 || box.right > bounds.right + 2 ||
        box.top < bounds.top - 2 || box.bottom > bounds.bottom + 2) return [`${selector} 超出版面`];
      if (element.matches('button, input, select, textarea, summary')) {
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        if (!element.contains(hit)) return [`${selector} 遭遮擋`];
      }
      return [];
    });
  }, { viewport, selectors });
  assert.ok(!outside.length, `題目、參考資料或作答區被分開或裁切（${outside.join('、')}）`);
}

async function flipsStayInStep(page) {
  const step = page.locator('.lesson-book__step');
  const label = await step.textContent();
  let turns = 0;
  do {
    const status = await page.locator(viewport).evaluate(book => {
      const frame = book.getBoundingClientRect();
      const horizontal = document.documentElement.scrollWidth <= window.innerWidth + 2;
      const content = [...book.querySelectorAll('h1,h2,h3,h4,h5,h6,p,summary,button,input,select,textarea,pre,img,svg,video,canvas,li,td')]
        .some(element => {
          const box = element.getBoundingClientRect();
          return box.width > 0 && box.height > 0 && box.bottom > frame.top + 1 && box.top < frame.bottom - 1 &&
            getComputedStyle(element).visibility === 'visible';
        });
      // 主要按鈕只能有一個：翻頁、現在要做的事，或前往下一步。
      const turn = document.querySelector('.lesson-book').hasAttribute('data-book-turn');
      const task = document.querySelector('[data-book-task]');
      const mains = Number(turn) + Number(!task.hidden && Boolean(task.textContent));
      return { horizontal, content, mains, marked: document.querySelectorAll('[data-now]').length };
    });
    const number = await page.locator('[data-book-page]').textContent();
    assert.ok(status.horizontal, `教材第 ${number} 頁超出螢幕寬度`);
    assert.ok(status.content, `教材第 ${number} 頁空白`);
    assert.equal(status.mains, 1, `教材第 ${number} 頁有 ${status.mains} 個主要按鈕，學生不知道要按什麼`);
    assert.ok(status.marked <= 1, `教材第 ${number} 頁同時標出 ${status.marked} 個操作位置`);
    assert.equal(await step.textContent(), label, '教材翻頁跳到了另一個課程步驟');
    if (await page.locator(nextPage).isDisabled()) return;
    await page.locator(nextPage).click();
    await frame(page);
  } while (++turns < 32);
  throw Error('本步超過 32 頁或翻頁停在原處');
}

async function opening(page) {
  await page.locator('[data-preview-seek]').waitFor();
  const start = page.locator('[data-lesson-start]');
  const next = page.locator(nextPage);
  const seek = page.locator('[data-preview-seek]');
  const play = page.locator('[data-preview-play]');
  const finish = page.locator('[data-preview-finish]');
  const assertPreviewLocked = async () => {
    assert.ok(await next.isDisabled(), '沒看完範例就能按本步下一頁');
    assert.ok(await start.isDisabled(), '第一次觀看可跳過開頭動畫');
    assert.ok(await page.locator('[data-lesson-second]').isDisabled(), '沒看完範例就能開始第二節');
    assert.ok(await page.locator('#learning-guide').isHidden(), '觀看完成前顯示了下一個任務');
    assert.equal(await page.locator('[data-book-page]').textContent(), '1 / 1', '範例被拆成不同任務頁');
  };
  await assertPreviewLocked();
  await place(page, '[data-preview-play]');
  await onPage(page, ['[data-preview-play]']);
  await page.locator(viewport).focus();
  await page.keyboard.press('PageDown');
  await assertPreviewLocked();
  const duration = Number(await seek.getAttribute('max'));
  await seek.evaluate(element => {
    element.value = element.max;
    element.dispatchEvent(new Event('input', { bubbles: true }));
  });
  assert.ok(await finish.isDisabled(), '拖曳時間軸到最後就能通過觀看');
  await assertPreviewLocked();
  // The real click, seek and route callbacks run in Chrome; only the playback clock is accelerated.
  await page.clock.install();
  await place(page, '[data-preview-play]');
  await play.click();
  await page.clock.fastForward(duration + 100);
  await finish.waitFor();
  assert.ok(await finish.isEnabled(), '播完整段後未通過觀看');
  assert.ok(await page.locator('#learning-guide').isVisible(), '看完範例仍未顯示開課任務');
  assert.ok(await page.locator('[data-lesson-second]').isEnabled(), '看完範例仍無法開始第二節');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('unforte:lesson:v1:' + location.pathname)).previewSeen), true,
    '觀看完成未保存');
  await flipsStayInStep(page);
  await place(page, '[data-preview-seek]');
  await onPage(page, ['[data-preview-seek]']);
}

// 三級、每一種題型都實際顯示一次：電腦上題目、程式和作答要在同一頁；手機先看到題目，積木不能超出畫面。
async function practice(page) {
  const wide = await page.evaluate(() => innerWidth >= 1024);
  const [question, programs, check] = ['.adaptive-practice__question', '.adaptive-practice__programs', '.adaptive-practice__check'];
  const combinations = await page.evaluate(() => Object.entries(PracticeQuestions.kindsByLevel).flatMap(([level, kinds]) => kinds.map(kind => [Number(level), kind])));
  assert.equal(combinations.length, 16, '題型數量不對');
  for (const [level, kind] of combinations) {
    try {
      await page.evaluate(([level, kind]) => AdaptivePractice.show(level, kind), [level, kind]);
      await place(page, question);
      await onPage(page, wide ? [question, programs, check] : [question]);
      const spills = await page.evaluate(() => {
        const card = document.querySelector('.adaptive-practice__card').getBoundingClientRect();
        return [...document.querySelectorAll('.practice-block, .adaptive-practice__work :is(input, select, button, label)')].filter(item => item.getClientRects().length)
          .filter(item => { const box = item.getBoundingClientRect(); return box.right > card.right - 6 || box.left < card.left + 6 || item.matches('input, select, button') && box.width < 16; }).map(item => item.textContent.trim() || item.tagName);
      });
      assert.deepEqual(spills, [], '積木或作答區超出畫面');
      assert.ok(await page.locator('#adaptive-practice [data-answer]:visible, #adaptive-practice [data-move]:visible').count(), '沒有可以作答的地方');
      if (!wide) { await place(page, check); await onPage(page, [check]); }
      // 按下檢查以後，回饋一定要在畫面上。
      await page.evaluate(() => {
        for (const field of document.querySelectorAll('#adaptive-practice [data-answer]')) {
          if (field.type === 'radio') field.checked ||= field === document.querySelector('#adaptive-practice [data-answer]');
          else if (field.tagName === 'SELECT') field.selectedIndex = field.options.length - 1; else field.value = '77';
        }
        document.querySelector('.adaptive-practice__check').click();
      });
      // 分頁重新排版、再把回饋帶到眼前需要幾格畫面，電腦忙的時候會久一點。
      for (let turn = 0; turn < 3; turn++) await frame(page);
      await page.waitForFunction(() => {
        const view = document.querySelector('.lesson-book__viewport').getBoundingClientRect(), box = document.querySelector('.adaptive-practice__feedback').getBoundingClientRect();
        return box.top >= view.top - 2 && box.bottom <= view.bottom + 2;
      }, null, { timeout: 3000 }).catch(() => {});
      await onPage(page, ['.adaptive-practice__feedback']);
    } catch (error) { throw Error(`第 ${level} 級 ${kind}：${error.message}`); }
  }
  // 題目每次不同：再多抽一些，答對、三層提示和看說明的回饋都要放得進一頁，不能靠運氣通過。
  const tall = await page.evaluate(async () => {
    const root = document.querySelector('#adaptive-practice'), feedback = root.querySelector('.adaptive-practice__feedback'), check = root.querySelector('.adaptive-practice__check'), found = {};
    const page = document.querySelector('.lesson-book__viewport').getBoundingClientRect().height;
    for (const [level, kinds] of Object.entries(PracticeQuestions.kindsByLevel)) for (const kind of kinds) for (let turn = 0; turn < (kind === 'compare' ? 24 : 8); turn++) {
      AdaptivePractice.show(Number(level), kind);
      const options = [...root.querySelectorAll('[name="practice-answer"]')];
      for (let step = 0; step < 4 && !check.disabled; step++) {
        if (options.length) options[(turn + step) % options.length].checked = true;
        else for (const field of root.querySelectorAll('[data-answer]')) if (field.tagName === 'SELECT') field.selectedIndex = (turn + step) % field.options.length; else field.value = String(70 + step);
        check.click();
        const { height } = feedback.getBoundingClientRect();
        if (height > page - 4 && !(found[`${level} ${kind}`]?.height > height)) found[`${level} ${kind}`] = { height, text: feedback.textContent.slice(0, 60) };
      }
    }
    return Object.entries(found).map(([name, { height, text }]) => `第 ${name}：回饋高 ${Math.round(height)}，一頁只有 ${Math.round(page)}（${text}…）`);
  });
  assert.deepEqual(tall, [], '回饋比一頁還長');
}

async function submission(page) {
  await place(page, '[data-action="check-fill"]');
  await onPage(page, ['.lesson-fill', '[data-action="check-fill"]']);
  assert.ok(await page.locator(continueStep).isDisabled(), '空白離堂題可以直接繼續');
  // 每一格都亂填：不能通過，也不能勾選已繳交。
  for (const field of await page.locator('[data-fill]').all()) {
    if (await field.evaluate(element => element.tagName === 'SELECT')) await field.selectOption({ index: 1 });
    else await field.fill('1');
  }
  await page.locator('[data-action="check-fill"]').click();
  assert.ok(await page.locator(continueStep).isDisabled(), '亂填離堂題可以直接繼續');
  assert.ok(await page.locator('[data-check]').isDisabled(), '離堂題沒通過就能勾選已繳交');
  assert.match(await page.locator('[data-fill-feedback]').textContent(), /第 \d+ 格/, '沒有指出要修改哪一格');
}

async function assembly(page) {
  assert.ok(await page.locator('#block-program [data-question-label="組裝任務"] mark.quiz-keyword').count(), '組裝任務缺少重點標記');
  assert.ok(await page.locator('#block-program .block-program__goal > p:nth-child(2) mark.quiz-keyword').count(), '預期成果缺少重點標記');
  const action = await page.locator('#block-program [data-program-variable-name]:visible').count()
    ? '#block-program [data-program-variable-name]'
    : await page.locator('#block-program [data-program-function-name]:visible').count()
      ? '#block-program [data-program-function-name]' : '#block-program [data-program-palette-heading]';
  await place(page, action);
  await onPage(page, [action]);
  const flow = page.locator('[data-book-flow]');
  assert.ok(await flow.isVisible(), '自由組裝沒有直接可見的流程圖提示');
  await flow.click();
  await page.locator('.lesson-flow-hint[open]').waitFor();
  await page.waitForTimeout(100);
  assert.ok(await page.locator('.lesson-flow-hint[open]').isVisible(), '流程圖提示不應自動關閉');
  await page.locator('.lesson-flow-hint[open] button').click();
  assert.equal(await page.locator(`${viewport} .lesson-route--completion:visible`).count(), 0,
    '積木實作後方出現只有達標摘要的頁面');
}

const modularLessons = {
  '1150705.html': { variables: ['N', 'X'], functions: [['畫正多邊形', '邊數', 'define-single', 'single']],
    groups: [['define-single', ['polygonRepeat', 'polygonSide', 'polygonTurn']], ['', ['readEdges', 'readCopies', 'pen', 'draw', 'single', 'nextShape']]],
    nest: [['polygonSide', 'polygonRepeat'], ['polygonTurn', 'polygonRepeat'], ['single', 'draw'], ['nextShape', 'draw']] },
  '1150706.html': { variables: ['邊數', '圖形數', '筆跡寬度'], functions: [['畫防禦網', '邊數、圖形數、筆跡寬度', 'define-draw', 'draw']],
    groups: [['define-draw', ['preparePen', 'setPenWidth', 'repeatShapes', 'repeatEdges', 'defenseSide', 'defenseTurn', 'defenseRotate']], ['', ['readEdges', 'readCopies', 'readWidth', 'draw', 'report']]],
    nest: [['repeatEdges', 'repeatShapes'], ['defenseSide', 'repeatEdges'], ['defenseTurn', 'repeatEdges'], ['defenseRotate', 'repeatShapes']] },
  '1150806.html': { variables: [], functions: [['建立裝備庫', '庫存數', 'define-inventory', 'inventory'], ['洗牌', '', 'define-shuffle', 'shuffle'], ['分配裝備', '每隊需求', 'define-deal', 'deal'], ['逐項對決', '', 'define-duel', 'duel']],
    groups: [['define-inventory', ['clearInventory', 'fillInventory']], ['define-shuffle', ['copyInventory', 'mixDeck']], ['define-deal', ['checkStock', 'assignTeams']], ['define-duel', ['compareTeams', 'reportTeams']], ['', ['inventory', 'shuffle', 'deal', 'duel']]], nest: [] }
};

async function modularAssembly(page, entry) {
  const task = modularLessons[entry];
  const root = '#block-program ';
  const click = async selector => { await place(page, root + selector); await page.locator(root + selector).click(); };
  const fill = async (selector, value) => { await place(page, root + selector); await page.locator(root + selector).fill(value); };
  const parameter = index => `[data-program-function-parameter="${index}"]`;
  const names = parameters => parameters ? parameters.split('、') : [];
  const fillParameters = async parameters => {
    const required = names(parameters);
    assert.equal(await page.locator(root + '[data-program-function-parameter]').count(), required.length);
    if (!required.length) {
      assert.ok(await page.locator(root + '[data-program-function-parameters]').isHidden());
      assert.match(await page.locator(root + '[data-program-function-prompt]').textContent(), /不需要參數/);
    }
    for (const [index, name] of required.entries()) {
      const field = page.locator(root + parameter(index));
      assert.equal(await field.locator('..').locator('mark.quiz-keyword').textContent(), name);
      assert.ok(await field.evaluate(element => element.required));
      await fill(parameter(index), name);
      await onPage(page, [root + parameter(index), root + 'label:has(' + parameter(index) + ') mark.quiz-keyword']);
    }
  };
  const getDraft = () => page.evaluate(() => JSON.parse(localStorage.getItem('unforte:lesson:v1:' + location.pathname)).program);
  for (const name of task.variables) {
    await fill('[data-program-variable-name]', name);
    await click('[data-program-variable-form] button[type="submit"]');
  }
  const call = task.functions[0][3];
  const canvas = page.locator(root + '[data-program-canvas]');
  assert.ok(await canvas.isHidden(), '建立函式前就能組裝積木');
  await fill('[data-program-function-name]', '錯誤名稱');
  await fillParameters(task.functions[0][1]);
  await click('[data-program-function-form] button[type="submit"]');
  assert.ok(await canvas.isHidden(), '錯誤函式名稱也能解鎖');
  assert.ok(!(await getDraft())?.blocks?.includes(task.functions[0][2]), '錯誤名稱也建立了函式');
  await fill('[data-program-function-name]', task.functions[0][0]);
  const last = names(task.functions[0][1]).length - 1;
  await fill(parameter(last), '');
  await click('[data-program-function-form] button[type="submit"]');
  assert.equal(await page.locator(root + parameter(last)).getAttribute('aria-invalid'), 'true');
  assert.match(await page.locator(root + '[data-program-function-status]').textContent(), /尚未填寫/);
  assert.ok(!(await getDraft())?.blocks?.includes(task.functions[0][2]), '漏填參數也建立了函式');
  await fill(parameter(last), '錯誤參數');
  await click('[data-program-function-form] button[type="submit"]');
  assert.ok(!(await getDraft())?.blocks?.includes(task.functions[0][2]), '錯誤參數也建立了函式');
  assert.equal(await page.locator(root + parameter(last)).getAttribute('aria-invalid'), 'true');
  assert.ok((await page.locator(root + '[data-program-function-status]').textContent()).includes(names(task.functions[0][1])[last]));
  for (const [name, parameters, definition] of task.functions) {
    await fill('[data-program-function-name]', name);
    await fillParameters(parameters);
    await click('[data-program-function-form] button[type="submit"]');
    assert.ok((await getDraft()).blocks.includes(definition), '未保存建立的函式');
  }
  await place(page, root + '[data-program-canvas]');
  await page.waitForFunction(() => document.querySelector('#block-program').programStudio?.workspace);
  const board = await page.evaluate(call => {
    const { workspace } = document.querySelector('#block-program').programStudio;
    const inside = area => area.getAllBlocks(false).map(block => block.type);
    return { tops: workspace.getTopBlocks(false).length, call: inside(workspace.getFlyout().getWorkspace()).includes('block-program:' + call) };
  }, call);
  assert.ok(board.call, '建立後仍無法呼叫');
  assert.equal(board.tops, task.functions.length + 1, '缺少獨立定義區');
  // 依參考排法把積木接到畫布上，後面的執行、逐步與比對都走學生的操作按鈕。
  await page.evaluate(() => {
    const config = window.BlockProgramTasks[location.pathname.split('/').at(-1)];
    const prepared = window.BlockStudio.prepare(config.assembly(config).task, config.studio);
    const { programStudio } = document.querySelector('#block-program');
    window.Blockly.serialization.workspaces.load(programStudio.toState({ program: prepared.goal, parents: prepared.goalParents,
      branchChoices: [null, null], slots: window.BlockStudio.solution(prepared) }), programStudio.workspace, { recordUndo: true });
  });
  await page.waitForFunction(count => document.querySelector('#block-program').programStudio.model.program.length === count,
    task.groups.reduce((sum, [, blocks]) => sum + blocks.length, task.functions.length));
  for (const [child, parent] of task.nest) assert.equal((await getDraft()).parents[child], parent, '積木無法移入函式中的迴圈');
  await click('[data-program-run]');
  await page.waitForFunction(() => document.querySelector('#block-program [data-program-feedback]').textContent);
  assert.ok(await page.locator('#block-program [data-program-result]').isVisible(), '執行後看不到結果');
  assert.ok((await getDraft()).runs.some(run => run.passed), '學生組裝的函式未實際執行成功');
  await click('[data-program-step]');
  assert.ok(await page.locator('#block-program [data-program-player]').isVisible(), '逐步執行沒有開啟');
  await click('[data-step-move="1"]');
  assert.equal(await page.locator('#block-program .is-running').count(), 1, '逐步執行沒有標出目前的積木');
  await click('[data-step-close]');
  // 每一組測試資料都執行過、也重測過，才輪到比對檢查。
  await page.locator(root + '[data-program-compare][inert]').waitFor({ state: 'attached', timeout: 5000 });
  const cases = await page.locator(root + '[data-program-case] option').count();
  for (let index = 1; index < cases; index++) {
    await page.locator(root + '[data-program-case]').selectOption({ index });
    await click('[data-program-run]');
    await page.waitForFunction(() => !document.querySelector('#block-program').hasAttribute('data-program-playing'), null, { timeout: 20000 });
  }
  // 有重測的課：預設資料都跑過了，還要自己改一個數字再執行。
  if (await page.evaluate(() => window.BlockProgramTasks[location.pathname.split('/').at(-1)].toolbar.retest === true)) {
    if (await page.locator('#block-program[data-program-guide="base"]').count()) await page.locator(root + '[data-program-case]').selectOption({ index: 1 }); // 擋得住、又最省的一組
    await page.locator('#block-program[data-program-guide="fields"]').waitFor({ state: 'attached', timeout: 20000 });
    await page.locator(root + '[data-program-value]').last().fill('7');
    await click('[data-program-run]');
  }
  await page.locator(root + '[data-program-compare]:not([inert])').waitFor({ timeout: 20000 });
  await click('[data-program-compare]');
  await page.locator('#block-program[data-program-passed]').waitFor();
  assert.equal(await page.locator('#block-program[data-program-handed]').count(), 0, '還沒複製試跑紀錄就算完成');
  assert.equal(await page.locator('#block-program').getAttribute('data-program-guide'), 'copy-all', '比對通過後沒有提示複製試跑紀錄');
}

async function melody(page) {
  const form = '#melody-index-check';
  await onPage(page, ['#melody-index-example', '#melody-index-first', '#melody-index-after', '#melody-index-verify']);
  await page.locator(`${form} summary`).click();
  await page.locator('#route-music-blocks').waitFor();
  await page.locator('#route-music-pseudocode').waitFor();
  await page.locator(`${form} summary`).click();
  await flipsStayInStep(page);
  assert.ok(await page.locator(continueStep).isDisabled(), '只用翻頁即可進入音符播放');
  await place(page, '#melody-index-first');
  await onPage(page, ['#melody-index-example', '#melody-index-first', '#melody-index-after', '#melody-index-verify']);
  const question = await page.locator('label[for="melody-index-after"]').textContent();
  const played = Number(question.match(/播完\s+(\d+)\s+個音/)?.[1]);
  assert.ok(played >= 1 && played <= 4, '音符題缺少本次播放的音符數');
  await page.locator('#melody-index-first').fill('1');
  await page.locator('#melody-index-after').fill(String(played));
  await page.locator('#melody-index-verify').click();
  assert.ok(await page.locator(continueStep).isDisabled(), '音符題答錯時可以繼續');
  await page.locator('#melody-index-after').fill(String(played + 1));
  await page.locator('#melody-index-verify').click();
  assert.equal(await page.locator(`${viewport} .lesson-route--completion:visible`).count(), 0,
    '音符題答對後出現只有達標摘要的頁面');
  const next = page.getByRole('button', { name: '下一步｜開始播放', exact: true });
  await next.waitFor();
  await page.locator('.lesson-book__assistant summary').click();
  await page.getByRole('heading', { name: '怎樣算達標', exact: true }).waitFor();
  await page.locator('.lesson-book__assistant summary').click();
  await next.click();
  await page.locator('#btn-play').waitFor();
  assert.ok(await page.locator(form).isHidden(), '播放任務仍顯示上一個步驟');
}

async function dataQuestion(page) {
  await place(page, '#g7-data-search');
  await onPage(page, ['#g7-data-query', '#g7-data-search']);
  await page.locator('#g7-data-query').selectOption('A');
  await page.locator('#g7-data-search').click();
  assert.match(await page.locator('#g7-data-found').textContent(), /查到 A 組/);
  assert.equal(await page.locator('#g7-data-result tbody tr').count(), 4, '查詢後無法看全部資料');
  await place(page, '#g7-data-prediction');
  await onPage(page, ['label[for="g7-data-prediction"]', '#g7-data-prediction', '#g7-data-run']);
}

async function polygons(page) {
  const first = '#polygon-rule-triangle';
  const second = '#polygon-rule-pentagon';
  await place(page, first);
  await onPage(page, ['#polygon-rule-observation .lesson-question', first, second, '#polygon-rule-observe']);
  await page.locator(first).fill('360');
  await page.locator(second).fill('360');
  await page.locator('#polygon-rule-observe').click();
  await place(page, '#polygon-rule-total');
  await onPage(page, ['#polygon-rule-form .lesson-question', '#polygon-rule-total', '#polygon-rule-operation', '#polygon-rule-check']);
}

async function listPrediction(page) {
  const next = page.getByRole('button', { name: '下一格', exact: true });
  await next.waitFor();
  while (await next.isEnabled()) await next.click();
  await page.locator('[data-list-next]').click();
  await place(page, '#list-predict-item');
  await onPage(page, ['.list-mission__items', 'label[for="list-predict-item"]', '#list-predict-item',
    'label[for="list-predict-length"]', '#list-predict-length', '.list-mission button[type="submit"]']);
}

async function drawingQuestion(page, name) {
  const action = name === 'spiral' ? 'newSpiralCase' : 'newMandalaCase';
  await page.evaluate(action => window[action](), action);
  const field = `#${name}-prediction`;
  await place(page, field);
  await onPage(page, [`label[for="${name}-prediction"]`, field]);
}

const common = [
  { name: '開頭動畫與翻頁', check: opening },
  { name: '進階挑戰', anchor: '#adaptive-practice', check: practice },
  { name: '積木實作', anchor: '#block-program', check: assembly },
  { name: '離堂題', submission: true, check: submission }
];
const special = [
  { entry: '1150703.html', name: '多邊形公式', anchor: '#polygon-rule', check: polygons },
  { entry: '1150704.html', name: '螺旋預測', anchor: '#route-spiral-prediction', check: page => drawingQuestion(page, 'spiral') },
  { entry: '1150705.html', name: '曼陀羅預測', anchor: '#route-mandala-parameters', check: page => drawingQuestion(page, 'mandala') },
  { entry: '1150706.html', name: '查詢與資料預測', anchor: '#curriculum-lab', check: dataQuestion },
  { entry: '1150801.html', name: '刪除預測', anchor: '#route-list-missions', check: listPrediction },
  { entry: '1150802.html', name: '音符範例與作答', anchor: '#melody-index-check', check: melody }
];
for (const entry of Object.keys(modularLessons)) special.push({ entry, name: '函式建立與組裝實測', anchor: '#block-program', check: page => modularAssembly(page, entry) });
const standardCases = [...lessons.flatMap(({ entry }) => common.map(test => ({ entry, ...test }))), ...special];

async function inspect(browser, origin, size, cases, fail, useAssets) {
  const context = await browser.newContext({ viewport: size, isMobile: size.width < 600, hasTouch: size.width < 600 });
  await context.addInitScript(sameStudent);
  try {
    await useAssets(context);
    for (const { entry, name, check, anchor, submission } of cases) {
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('requestfailed', request => {
        const reason = request.failure()?.errorText;
        if (request.resourceType() === 'script' && reason !== 'net::ERR_ABORTED') errors.push(`${request.url()} ${reason}`);
      });
      page.on('response', response => {
        if (response.request().resourceType() === 'script' && response.status() >= 400) {
          errors.push(`${response.url()} HTTP ${response.status()}`);
        }
      });
      try {
        page.setDefaultTimeout(5000);
        await page.addInitScript(seedLesson, { anchor, submission });
        await page.goto(new URL(entry, origin).href, { waitUntil: 'load', timeout: 25000 });
        await page.locator('.lesson-book').waitFor();
        await page.evaluate(() => document.fonts.ready.then(() => true));
        await frame(page);
        await check(page);
        await wholeBoxes(page);
        assert.equal(errors.length, 0, '頁面腳本執行失敗');
      } catch (error) {
        await fail(page, entry, size, name, error, errors);
      } finally {
        await page.close();
      }
    }
    console.log(`${size.width}×${size.height} 已檢查 ${cases.length} 組畫面`);
  } finally {
    await context.close();
  }
}

// CodeGame 和 Python Lab 沿用同一條規則：主要按鈕只有一個，而且一直看得到。
// 提示分三層，而且任何一層都不能說出缺的是哪一塊積木。先把變數和函式建好，從空白畫布開始問。
async function inspectHints(browser, origin, size, fail, useAssets) {
  const pages = ['1150702.html', '1150705.html', '1150803.html'];
  for (const entry of pages) {
    const context = await browser.newContext({ viewport: size });
    await context.addInitScript(sameStudent);
    const page = await context.newPage(), errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      await useAssets(context);
      await page.addInitScript(seedLesson, { anchor: '#block-program' });
      await page.goto(new URL(entry, origin).href);
      await page.waitForFunction(() => document.querySelector('#block-program')?.programStudio);
      for (let turn = 0; turn < 12; turn++) {
        const busy = await page.evaluate(() => {
          const root = document.querySelector('#block-program'), form = root.querySelector(`[data-program-${{ variables: 'variable', functions: 'function' }[root.dataset.programGuide]}-form]`);
          if (!form) return false;
          const fill = (field, from) => { field.value = from.textContent; };
          if (root.dataset.programGuide === 'variables') fill(form.querySelector('input'), root.querySelector('[data-program-variable-prompt] mark'));
          else {
            fill(form.querySelector('[data-program-function-name]'), form.querySelector('[data-program-function-name-target]'));
            form.querySelectorAll('[data-program-function-parameter]').forEach(field => fill(field, field.closest('label').querySelector('mark')));
          }
          form.querySelector('button').click();
          return true;
        });
        if (!busy) break;
        await frame(page);
      }
      await page.locator('#block-program [data-program-hint]').waitFor({ state: 'visible' });
      const said = [];
      for (let layer = 0; layer < 3; layer++) {
        await page.locator('#block-program [data-program-hint]').click();
        said.push(await page.evaluate(() => document.querySelector('#block-program [data-program-hint-text]').textContent));
      }
      const names = await page.evaluate(() => {
        const studio = document.querySelector('#block-program').programStudio, task = window.BlockProgramTasks[location.pathname.split('/').pop()];
        const ids = studio.workspace.getFlyout().getWorkspace().getTopBlocks(false).map(block => block.type.split(':').at(-1));
        return ids.filter(id => task.blocks[id] || studio.model.slots[id]).map(id => studio.initialText(id));
      });
      assert.ok(names.length > 3, '要讀得到工具箱裡的積木');
      said.forEach((text, layer) => {
        assert.match(text, new RegExp(`^提示 ${layer + 1}／3 `));
        for (const name of names) assert.ok(!text.includes(name), `提示說出了答案：${text}`);
      });
      assert.equal(new Set(said).size, 3, '三層要說不同的事');
      assert.deepEqual(errors, []);
    } catch (error) {
      await fail(page, entry, size, '積木提示', error, errors);
    } finally { await context.close(); }
  }
  console.log(`${size.width}×${size.height} 已檢查 ${pages.length} 課的積木提示`);
}

async function inspectLabs(browser, origin, size, fail, useAssets) {
  const context = await browser.newContext({ viewport: size });
  await context.addInitScript(sameStudent);
  const done = { levels: { 1: { code: 'x', verifiedAt: 1 }, 2: { code: 'x', verifiedAt: 1 } } };
  const python = steps => ({ 'pythonlab-v1': JSON.stringify({ completed: steps === 'exit' ? { 1: done } : {}, steps: steps ? { 1: { learn: true, demo: { changed: true }, guided: true } } : {} }) });
  const student = JSON.stringify({ name: '測試', studentId: '1', className: '701', source: '手動設定' });
  const cases = [['pythonlab/index.html#unit=1&step=learn', '看懂', python('')], ['pythonlab/index.html#unit=1&step=star1', '初階', python('star1')], ['pythonlab/index.html#unit=1&step=exit', '離堂', python('exit')],
    ['codegame/index.html', '關卡', { 'codegame.student.v1': student }]];
  try {
    await useAssets(context);
    for (const [entry, name, data] of cases) {
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      try {
        await page.goto(new URL('index.html', origin).href);
        await page.evaluate(values => { localStorage.clear(); Object.assign(localStorage, values); }, data);
        await page.goto(new URL(entry, origin).href);
        await page.locator('#main-action').waitFor({ timeout: 8000 });
        await frame(page);
        const state = await page.evaluate(() => {
          const box = document.querySelector('#main-action').getBoundingClientRect();
          return { count: document.querySelectorAll('#main-action').length, text: document.querySelector('#main-action').textContent, visible: box.top >= 0 && box.bottom <= innerHeight && box.right <= innerWidth,
            wide: document.documentElement.scrollWidth > innerWidth, at: location.hash };
        });
        assert.equal(state.count, 1);
        assert.match(state.text, /^(現在要做|請稍等|下一步)｜./);
        assert.ok(state.visible, '主要按鈕不在畫面內');
        assert.ok(!state.wide, '畫面左右超出');
        if (entry.includes('#')) assert.equal(state.at, entry.slice(entry.indexOf('#')), '沒有停在目前的步驟');
        assert.equal(errors.length, 0, '頁面腳本執行失敗');
      } catch (error) {
        await fail(page, entry.replace(/[/#?=&]/g, '-'), size, name, error, errors);
      } finally {
        await page.close();
      }
    }
    // 確認紀錄是誰的、換人使用：兩個對話框都要完整放進畫面，按鈕不能被切掉。
    const owner = await context.newPage();
    try {
      await owner.goto(new URL('1150700.html', origin).href);
      await owner.evaluate(() => {
        for (const file of ['1150701', '1150702', '1150703', '1150801', '1150806']) localStorage.setItem(`unforte:lesson:v1:/${file}.html`, '{"energy":[1,9]}');
        localStorage.setItem('unforte-student-v1', '{"className":"801","seat":"05","name":"巡檢測試"}');
      });
      await owner.evaluate(() => { window.ProgressFile.claim(); localStorage.setItem('unforte-last-active-v1', '1'); document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); });
      for (const title of ['這是你的紀錄嗎', '換下一位使用']) {
        await owner.waitForFunction(title => document.querySelector('.progress-dialog h2')?.textContent.includes(title), title, { timeout: 3000 });
        const outside = await owner.evaluate(() => [...document.querySelectorAll('.progress-dialog, .progress-dialog button')].filter(item => { const box = item.getBoundingClientRect(); return box.top < 0 || box.left < 0 || box.bottom > innerHeight + 1 || box.right > innerWidth + 1; }).map(item => item.textContent.trim().slice(0, 12)));
        assert.deepEqual(outside, [], `「${title}」有內容超出畫面`);
        if (title.startsWith('這是')) await owner.click('.progress-dialog [data-cancel]');
      }
    } catch (error) {
      await fail(owner, '1150700', size, '確認紀錄是誰的', error, []);
    } finally {
      await owner.close();
    }
    // 筆電的高度：有 P1、P2 的關卡，排程式時不必捲動就看得到全部動作圖卡。
    if (size.width > 900) {
      const page = await context.newPage();
      try {
        await page.setViewportSize({ width: 1366, height: 640 });
        await page.goto(new URL('codegame/index.html?teacher=1', origin).href);
        for (const id of ['2-4', '4-4', '5-5']) {
            await page.locator(`.level-button[aria-label^="${id} "]`).click();
            await page.evaluate(() => scrollTo(0, 0));
            await frame(page);
            const gap = await page.evaluate(() => document.querySelector('#game-foot').getBoundingClientRect().top - document.querySelector('#command-palette').getBoundingClientRect().bottom);
            assert.ok(gap >= 0, `${id} 動作圖卡被頁尾蓋住 ${Math.round(-gap)}px`);
        }
      } catch (error) {
        await fail(page, 'codegame-palette', size, '圖卡', error, []);
      } finally { await page.close(); }
    }
    console.log(`${size.width}×${size.height} 已檢查 CodeGame 與 Python Lab ${cases.length} 個畫面`);
  } finally {
    await context.close();
  }
}

async function main() {
  const launch = process.env.LAYOUT_BROWSER_PATH
    ? { executablePath: process.env.LAYOUT_BROWSER_PATH }
    : { channel: 'chrome' };
  let browser;
  try {
    browser = await chromium.launch(launch);
  } catch (error) {
    throw Error(`無法啟動 Chrome。請安裝 Chrome 或設定 LAYOUT_BROWSER_PATH。\n${error.message}`);
  }
  const server = createPreviewServer();
  let failures = 0;
  let screenshotDirectory;
  const fail = async (page, entry, size, name, error, scriptErrors) => {
    failures++;
    console.error(`失敗 ${entry} ${size.width}×${size.height} ${name} — ${error.message}`);
    if (scriptErrors.length) console.error(scriptErrors.join('\n'));
    try {
      screenshotDirectory ??= fs.mkdtemp(path.join(os.tmpdir(), 'unforte-layout-'));
      const folder = await screenshotDirectory;
      const image = path.join(folder, `${entry}-${size.width}-${name}.png`);
      await page.screenshot({ path: image, timeout: 4000 });
      console.error(`截圖 ${image}`);
    } catch (screenshotError) {
      console.error(`截圖失敗 ${screenshotError.message}`);
    }
  };
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const origin = `http://127.0.0.1:${server.address().port}/`;
    const useAssets = await loadLayoutAssets(origin, lessons.map(lesson => lesson.entry));
    const challenges = standardCases.filter(test => test.check === practice);
    // 只看進階挑戰：npm run check:layout -- practice
    const results = await Promise.allSettled(process.argv.includes('practice') ? [laptop, desktop, phone, narrow].map(size => inspect(browser, origin, size, challenges, fail, useAssets)) : [
      inspect(browser, origin, laptop, challenges, fail, useAssets),
      inspect(browser, origin, desktop, standardCases, fail, useAssets),
      inspect(browser, origin, phone, standardCases, fail, useAssets),
      inspect(browser, origin, narrow, [...challenges, standardCases.find(test => test.entry === '1150802.html' && test.check === opening),
        special.find(test => test.check === melody), ...special.filter(test => ['1150706.html', '1150806.html'].includes(test.entry) && test.name === '函式建立與組裝實測')], fail, useAssets),
      inspectLabs(browser, origin, desktop, fail, useAssets),
      inspectLabs(browser, origin, phone, fail, useAssets),
      inspectHints(browser, origin, desktop, fail, useAssets)
    ]);
    for (const result of results) if (result.status === 'rejected') throw result.reason;
    if (failures) throw Error(`${failures} 組版面檢查未通過，請先修正再發布。`);
    console.log(`${lessons.length} 課的版面巡檢通過。`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});

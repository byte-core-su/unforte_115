// 12 課各種活動的正確做法。每一項：畫面上有 when 就執行 run(tools)。
// 新增一種活動時，要在這裡加一項；沒有加，流程檢查會停在那一步並指出是哪一課。
const blanks = {
  'block,when,what,idle': ['移動 10 點', '事件發生後，輪到它', '角色的位置', '不會執行'],
  'from,to,before,after': ['3', '5', '6', '15'],
  'total,rule,sides,angle': ['360', '360 ÷ 邊數', '6', '60'],
  'start,grow,first,second': ['10', '5', '15', '10'],
  'sides,copies,before,which,to,after': ['5', '6', '30', '圖形數', '8', '40'],
  'sides,copies,width,cost,which,to,cost2,result': ['3', '4', '6', '24', '筆跡寬度', '7', '28', '擋住了'],
  'item,from,to,heard': ['3', '64', '72', '3'],
  'target,count,why': ['30', '3', '找到了'],
  'size,can,why,first': ['0', '不能', '除數是 0，沒辦法除', '清單的長度'],
  'a,b,c,d,why': ['30', '29', '0', '1', '已從候選清單刪除'],
  'left,right,swap,why,low,high': ['8', '3', '需要', '比較大', '3', '8'],
  'block,stock,need,total,enough,then': ['分配裝備', '10', '6', '12', '不足', '停止分配'],
  'shape,edge,times': ['畫圖形的迴圈裡', '畫邊的迴圈裡', '6'],
  'what,start,step,next': ['每個音的高低', '1', '增加 1', '5'],
  'now,step,next': ['2', '增加 1', '3'],
  'build,count,order,less': ['變多', '不變', '順序會打亂', '6']
};

const structures = ['seq', 'sel', 'rep'];
const drawing = name => ({
  when: [`#${name}-run`],
  async run({ page, click, set, has, wait }) {
    const feedback = `#${name}-feedback`;
    if (await page.evaluate(selector => document.querySelector(selector).getAttribute('data-task-state') === 'running', feedback)) return wait(1500);
    const counted = await page.evaluate(selector => document.querySelector(selector).hasAttribute('data-lesson-count'), feedback);
    if (!await has(`#${name}-prediction`) && counted) await click(`#${name}-new-case`);
    if (await has(`#${name}-prediction`)) {
      await set(`#${name}-prediction`, await page.evaluate(name => name === 'spiral'
        ? document.querySelector('#spiral-prediction-prompt').textContent.match(/第 (\d+)/)[1] * document.querySelector('#spiral-increment').textContent
        : getMandalaShape() * document.querySelector('#mandala-count').value, name));
    }
    await click(`#${name}-run`);
    await wait(2500);
  }
});

const tasks = [
  // 各課共用：進階挑戰。答錯會換選項，再出現同一題就記得答案；連續兩題第一次答對才會通過。
  { when: ['#adaptive-practice .adaptive-practice__check'], async run({ page }) {
    const passed = await page.evaluate(() => {
      const part = name => document.querySelector(`.adaptive-practice__${name}`), known = {};
      for (let turn = 0; turn < 4000; turn++) {
        const seen = known[part('prompt').textContent] ??= { wrong: [] };
        const choices = [...document.querySelectorAll('.adaptive-practice__choices label')], textOf = label => label.querySelector('.adaptive-practice__choice-text').textContent;
        const choice = choices.find(label => textOf(label) === seen.right) || choices.find(label => !seen.wrong.includes(textOf(label)));
        choice.querySelector('input').click();
        part('check').click();
        const right = /答對/.test(part('feedback').textContent);
        if (right) seen.right = textOf(choice); else seen.wrong.push(textOf(choice));
        if (document.querySelector('#adaptive-practice').hasAttribute('data-lesson-activity')) return true;
        if (part('check').disabled) part('next').click();
      }
      return false;
    });
    if (!passed) throw Error('進階挑戰一直沒有通過');
  } },
  // 七年級第 1 課：總測驗。
  { when: ['#quiz-questions-container'], async run({ page, wait }) {
    const picked = [0, 0, 0];
    for (let turn = 0; turn < 4; turn++) {
      await page.evaluate(picked => { picked.forEach((choice, index) => document.querySelectorAll(`input[name="quiz-${index}"]`)[choice]?.click()); checkSecretQuiz(); }, picked);
      await wait(1500);
      const feedback = await page.evaluate(() => document.querySelector('#quiz-feedback').textContent);
      if (/答對/.test(feedback)) return;
      for (const number of feedback.match(/\d+/g) || []) picked[number - 1]++;
    }
  } },
  { when: ['[data-quiz-next]'], run: ({ click }) => click('[data-quiz-next]') },
  { when: ['[data-quiz-check]'], async run({ page, click, text, wait }) {
    for (let index = 0; index < 3; index++) {
      await page.evaluate(index => document.querySelectorAll('[data-quiz] input')[index].click(), index);
      await click('[data-quiz-check]');
      await wait(120);
      if (/正確。/.test(await text('[data-quiz] [role=status]'))) return;
    }
  } },
  { when: ['#quiz-start-screen button'], run: ({ click }) => click('#quiz-start-screen button') },
  { when: ['#quiz-options-container button:not(:disabled)'], async run({ click, wait }) { await click('#quiz-options-container button:not(:disabled)'); await wait(900); } },
  // 七年級第 2 課：試算、輸入／處理／輸出配對、流程排序。
  { when: [...structures.map(kind => `#${kind}-source-container button`), '#seq-a', '#sel-hw', '#iter-n'], async run({ page, click, set, wait }) {
    const kind = await page.evaluate(kinds => kinds.find(kind => document.querySelector(`#l2-content-${kind}`).getClientRects().length), structures);
    if (await page.evaluate(kind => document.querySelector(`#${kind}-ipo-msg`).hasAttribute('data-lesson-activity'), kind)) {
      const count = await page.evaluate(kind => document.querySelectorAll(`#${kind}-source-container button`).length, kind);
      for (let index = 0; index < count; index++) await page.evaluate(([kind, index]) => document.querySelectorAll(`#${kind}-source-container button`)[index]?.click(), [kind, index]);
      return;
    }
    if (kind === 'seq') await click('button[onclick="runSeqCalc()"]');
    if (kind === 'rep') await click('button[onclick="runIterCalc()"]');
    if (kind === 'sel') for (const score of [80, 40]) {
      for (const field of ['sel-hw', 'sel-test', 'sel-daily']) await set(`#${field}`, score);
      await click('button[onclick="runSelCalc()"]');
    }
    for (const [role, pattern] of [['input', '^提供'], ['proc', '^(將|加權|計數)'], ['out', '^(顯示|在畫面顯示)']]) {
      await page.evaluate(([selector, pattern]) => {
        const field = document.querySelector(selector);
        field.value = [...field.options].find(option => new RegExp(pattern).test(option.textContent.trim())).value;
      }, [`#sel-${kind}-${role}`, pattern]);
    }
    await click(`#${kind}-ipo-quiz button`);
    await wait(200);
  } },
  // 七年級第 3 課：正多邊形。
  { when: ['#poly-task-action'], run: ({ click }) => click('#poly-task-action') },
  { when: ['#poly-run'], async run({ click, set, text, wait }) {
    const question = await text('#poly-question'), sides = /五邊/.test(question) ? 5 : Number(question.match(/正 (\d+) 邊/)?.[1] || 3);
    await set('#poly-n', sides);
    await set('#poly-angle', /任務 1/.test(await text('#poly-task-title')) ? 90 : 360 / sides);
    await click('#poly-run');
    await wait(1500 + sides * 620);
  } },
  { when: ['#polygon-rule-observe'], async run({ click, set }) { await set('#polygon-rule-triangle', 360); await set('#polygon-rule-pentagon', 360); await click('#polygon-rule-observe'); } },
  { when: ['#polygon-rule-check'], async run({ click, set }) { await set('#polygon-rule-total', 360); await set('#polygon-rule-operation', 'divide'); await click('#polygon-rule-check'); } },
  drawing('spiral'),
  drawing('mandala'),
  // 七年級第 6 課：找出夠用而且最省的方案。
  { when: ['#g7-data-query'], async run({ page, click, set }) {
    if (await page.evaluate(() => document.querySelector('#curriculum-lab').getAttribute('data-task-state') === 'query')) {
      await set('#g7-data-query', 'A');
      return click('#g7-data-search');
    }
    await set('#g7-data-prediction', await page.evaluate(() => {
      const needed = Number(document.querySelector('#g7-data-result p').textContent.match(/為 (\d+)/)[1]);
      return [...document.querySelectorAll('#g7-data-result tbody tr')].map(row => [...row.cells].map(item => item.textContent.trim()))
        .map(([name, width, times]) => [name, width * times]).filter(([, cost]) => cost >= needed).sort((a, b) => a[1] - b[1])[0][0];
    }));
    return click('#g7-data-run');
  } },
  // 八年級第 1 課：清單。
  { when: ['#route-list-missions'], async run({ page, click, set, has, wait }) {
    if (await click('#route-list-missions [data-list-next]')) return;
    if (await has('#list-predict-item')) {
      const { length, options } = await page.evaluate(() => ({
        length: document.querySelectorAll('.list-mission__items li').length,
        options: [...document.querySelector('#list-predict-item').options].map(option => option.value).filter(Boolean)
      }));
      for (const option of options) {
        await set('#list-predict-item', option);
        await set('#list-predict-length', length - 1);
        await wait(50);
        await click('.list-mission button[type="submit"]');
        await wait(150);
        if (await has('#route-list-missions [data-list-next]') || !await has('#list-predict-item')) return;
      }
      return;
    }
    if (await page.evaluate(() => {
      const next = [...document.querySelectorAll('.list-demo__controls button')].find(button => button.textContent.trim() === '下一格' && !button.disabled);
      next?.click();
      return Boolean(next);
    })) return;
    const goal = await page.evaluate(() => {
      let box = [...document.querySelectorAll('#route-list-missions *')].find(item => !item.children.length && item.textContent.trim().startsWith('目標清單'));
      while (box && !box.querySelector('li')) box = box.parentElement;
      return [...[...box.querySelectorAll('ol, ul')].at(-1).querySelectorAll('li')].map(item => item.innerText.replace(/^\s*\d+[.\s]*/, '').trim());
    });
    await page.evaluate(() => document.querySelector('[data-list-action="clear"]').click());
    await wait(80);
    for (const item of goal) {
      await page.evaluate(value => {
        const field = document.querySelector('[data-list-action="add"]').parentElement.querySelector('input');
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, value);
        field.dispatchEvent(new Event('input', { bubbles: true }));
      }, item);
      await wait(60);
      await page.evaluate(() => document.querySelector('[data-list-action="add"]').click());
      await wait(60);
    }
  } },
  { when: ['#g8-search-advance'], run: ({ click }) => click('#g8-search-advance') },
  { when: ['#g8-search-step', '#g8-search-stop'], async run({ page, click, set, has }) {
    if (await has('#g8-search-prediction')) await set('#g8-search-prediction', await page.evaluate(() => {
      const target = document.querySelector('#g8-search-prompt mark').textContent.trim();
      return [...document.querySelectorAll('#g8-search-trace li')].findIndex(item => item.textContent.includes(target)) + 1;
    }));
    if (await click('#g8-search-step')) return;
    await set('#g8-search-reason', 'all');
    await click('#g8-search-stop');
  } },
  // 八年級第 2 課：旋律。
  { when: ['#melody-index-verify'], async run({ click, set, text }) {
    const played = Number((await text('label[for="melody-index-after"]')).match(/播完\s*(\d+)/)[1]);
    await set('#melody-index-first', 1);
    await set('#melody-index-after', played + 1);
    await click('#melody-index-verify');
  } },
  { when: ['#btn-play'], async run({ page, click }) {
    await click('#btn-play');
    await page.waitForFunction(() => document.querySelector('#song-title').hasAttribute('data-lesson-activity'), null, { timeout: 60000 });
  } },
  // 八年級第 3 課：累加與統計。
  { when: ['#btn-warm-next'], run: ({ click }) => click('#btn-warm-next') },
  { when: ['#btn-warm-verify'], async run({ page, click, wait }) {
    for (const [index, label] of ['序號', '改變', '累加值', '累加值', '序號'].entries()) await page.selectOption(`#q-blank-${index + 1}`, { label });
    await click('#btn-warm-verify');
    await wait(200);
  } },
  { when: ['#sim-next-case'], run: ({ click }) => click('#sim-next-case') },
  { when: ['#sim-btn-next'], async run({ click, wait }) { await click('#sim-btn-next'); await wait(350); } },
  // 八年級第 4～6 課：抽籤、排序、洗牌與對決。
  { when: ['#btn-reveal-pattern'], run: ({ click }) => click('#btn-reveal-pattern') },
  { when: ['#draw-delete-position'], async run({ page, click, set, wait }) {
    await set('#draw-delete-position', await page.evaluate(() => classList.indexOf(Number(document.querySelector('#draw-delete-form strong').textContent)) + 1));
    await click('#draw-delete-form button');
    await wait(200);
  } },
  { when: ['#route-draw-simulator'], async run({ page, click, wait }) {
    const created = await page.evaluate(() => document.querySelector('#route-draw-simulator').hasAttribute('data-lesson-cases'));
    await click(created ? '#btn-draw' : '#btn-create-data');
    await wait(2600);
  } },
  { when: ['#g8-shuffle-check'], async run({ click, set }) { await set('#g8-shuffle-choice', 'valid'); await click('#g8-shuffle-check'); } },
  { when: ['#g8-sort-check'], async run({ click, set }) { await set('#g8-sort-stop', 'round'); await click('#g8-sort-check'); } },
  { when: ['#g8-sort-swap'], async run({ click, text }) {
    const [, left, right] = (await text('#g8-sort-question')).match(/比較 (\d+) 和 (\d+)/);
    await click(Number(left) > Number(right) ? '#g8-sort-swap' : '#g8-sort-keep');
  } },
  { when: ['#route-duel-simulator', '#btn-sim-prep', '#btn-sim-enemy', '#btn-sim-battle', 'button[onclick*="Prep"]'], async run({ page, wait }) {
    await page.evaluate(() => {
      const usable = button => button && button.getClientRects().length && !button.disabled && !button.closest('[inert]');
      const inner = [...document.querySelectorAll('button')].find(button => usable(button) && /prep/i.test(String(button.onclick)) && button.id !== 'btn-sim-prep');
      (inner || ['#btn-sim-battle', '#btn-sim-enemy', '#btn-sim-prep'].map(selector => document.querySelector(selector)).find(usable))?.click();
    });
    await wait(900);
  } }
];

module.exports = { blanks, tasks };

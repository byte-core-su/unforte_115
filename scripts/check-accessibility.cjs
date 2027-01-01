// 無障礙檢查：用 axe-core 掃過每一種畫面（WCAG 2.1 A、AA 和建議做法），再檢查鍵盤操作、放大文字和減少動畫。
// npm run check:a11y；可以只掃幾頁：node scripts/check-accessibility.cjs index.html 1150703.html
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');
const { chromium } = require('playwright-core');
const { createPreviewServer } = require('./preview.cjs');
const { loadLayoutAssets } = require('./lesson-layout-assets.cjs');
const { blanksOf, loadRoutes, solveFill } = require('./student-flow/solve.cjs');

const root = path.resolve(__dirname, '..');
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const only = process.argv.slice(2);
const lessons = [7, 8].flatMap(grade => [1, 2, 3, 4, 5, 6].map(lesson => `1150${grade}0${lesson}.html`));
// 不是上課用的頁面：老師自己還在改的草稿和早期試作。
const skipped = new Set(['scratch_educators.html', '1150702-blockly-trial.html']);
const sizes = [{ width: 1366, height: 768 }, { width: 390, height: 720 }];
const problems = new Map(), routes = loadRoutes();

async function scan(page, place) {
  await page.evaluate(() => Promise.all(document.getAnimations().filter(item => item.effect?.getTiming().iterations !== Infinity).map(item => item.finished.catch(() => {}))));
  const found = await page.evaluate(async source => {
    if (!window.axe) (0, eval)(source);
    const { violations } = await window.axe.run({ exclude: ['.block-program__canvas svg', '.blocklyComputeCanvas', '.blocklyWidgetDiv', '.blocklyDropDownDiv'] }, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'], resultTypes: ['violations'] });
    // 課程總覽的圖卡名稱是「第幾課＋課名」，不把整張卡片的說明念一遍。
    const fine = (id, node) => id === 'label-content-name-mismatch' && /course-overview__card/.test(node.html);
    return violations.map(({ id, help, nodes }) => ({ id, help, nodes: nodes.filter(node => !fine(id, node)).map(node => ({ at: node.target.join(' '), html: node.html.slice(0, 160), why: (node.any[0] || node.all[0] || node.none[0])?.message || '' })) }));
  }, axe);
  for (const { id, help, nodes } of found) for (const node of nodes) {
    const key = `${id}｜${node.at.replace(/\d+/g, 'N')}`;
    if (!problems.has(key)) problems.set(key, { id, help, place, count: 0, ...node });
    problems.get(key).count++;
  }
}

// 只用 Tab 走一圈：每個停留點都看得到、沒有被蓋住，也不會困在原地。
async function keyboard(page, place) {
  await page.evaluate(() => { document.activeElement?.blur(); scrollTo(0, 0); });
  const seen = new Set();
  for (let press = 0; press < 90; press++) {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(20);
    const stop = await page.evaluate(() => {
      const item = document.activeElement;
      if (!item || item === document.body) return null;
      const box = item.getBoundingClientRect(), style = getComputedStyle(item);
      const around = item.closest('label') || item;
      const ring = [item, around].some(node => { const s = getComputedStyle(node); return (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'; });
      item.dataset.a11yStop ||= String(Math.random());
      return { id: item.dataset.a11yStop, name: (item.getAttribute('aria-label') || item.innerText || item.value || item.tagName).trim().slice(0, 30), html: item.outerHTML.slice(0, 120), shown: style.visibility !== 'hidden' && box.width > 0 && box.height > 0, inside: box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth, ring };
    });
    if (!stop || seen.has(stop.id)) break;
    seen.add(stop.id);
    for (const [ok, why] of [[stop.shown, '焦點停在看不見的元件'], [!stop.shown || stop.inside, '焦點跑到畫面外'], [stop.ring, '看不出焦點在哪裡']])
      if (!ok) { const key = `鍵盤｜${why}｜${stop.html.replace(/\d+/g, 'N').slice(0, 70)}`; if (!problems.has(key)) problems.set(key, { id: '鍵盤', help: why, place, count: 0, at: stop.name, html: stop.html, why: '' }); problems.get(key).count++; }
  }
  return seen.size;
}

// 只用鍵盤排出七年級第 1 課的兩塊積木。
async function buildByKeyboard(page) {
  const press = async (...keys) => { for (const key of keys) { await page.keyboard.press(key); await page.waitForTimeout(250); } };
  const onToolbox = () => page.evaluate(() => Boolean(document.activeElement.closest('[class*="blocklyToolboxFlyout"], .blocklyFlyout')));
  for (let turn = 0; turn < 40 && !await onToolbox(); turn++) await press('Tab');
  assert.ok(await onToolbox(), '用 Tab 走不到積木工具箱');
  await press('ArrowDown', 'Enter', 'Enter');
  await page.waitForFunction(() => /2／4/.test(document.querySelector('[data-program-coach-panel]').textContent), null, { timeout: 3000 }).catch(() => assert.fail('用鍵盤放好第一塊積木，引導沒有往下走'));
  await press('t', 'ArrowDown', 'ArrowDown', 'Enter', 'Enter');
  await page.waitForFunction(() => /按「執行本組」/.test(document.querySelector('[data-program-next]').textContent), null, { timeout: 3000 }).catch(() => assert.fail('用鍵盤接不上第二塊積木'));
  assert.ok(!await page.evaluate(() => [...document.querySelectorAll('.blocklyToast svg')].some(icon => icon.getBoundingClientRect().height > 60)), '鍵盤操作的提示訊息，圖示大到蓋住畫布');
}

(async () => {
  const server = createPreviewServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}/`, useAssets = await loadLayoutAssets(origin);
  const browser = await chromium.launch(process.env.LAYOUT_BROWSER_PATH ? { executablePath: process.env.LAYOUT_BROWSER_PATH } : { channel: 'chrome' });
  const wanted = file => !only.length || only.includes(file);
  let screens = 0, stops = 0;
  try {
    // 每個工作用自己的分頁；同時跑四個。
    const open = async size => {
  const context = await browser.newContext({ viewport: size, isMobile: size.width < 500, hasTouch: size.width < 500, reducedMotion: 'reduce' });
  await useAssets(context);
  // Scratch 積木的亮色底白字是刻意保留的，另外提供黑字；這裡檢查的是黑字。
  await context.addInitScript(() => { try { localStorage.setItem('unforte-block-text-v1', 'black'); } catch {} });
  // 直接從某一步開始，不用先做完前面的步驟。
  await context.addInitScript(() => {
    addEventListener('DOMContentLoaded', () => document.head.insertAdjacentHTML('beforeend', '<style>html, body, * { scroll-behavior: auto !important; }</style>'));
    let api;
    Object.defineProperty(window, 'LessonRoute', { configurable: true, get: () => api, set(value) {
      api = value;
      const { start } = value;
      value.start = config => {
        const at = sessionStorage.getItem('a11y-step');
        if (at !== null) {
          sessionStorage.removeItem('a11y-step');
          const version = JSON.stringify(config.steps.map(step => [step.title, step.anchors, Boolean(step.optional)]));
          localStorage.setItem(`unforte:lesson:v1:${location.pathname}`, JSON.stringify({ previewSeen: true, route: { current: Number(at), startAt: 1, version } }));
        }
        start(config);
      };
    } });
  });
    return context;
    };
    const plain = async (page, visit, file) => {
    await visit(file);
    stops += await keyboard(page, file);
    const tabs = await page.evaluate(() => [...document.querySelectorAll('.teacher-tabs a')].map(link => link.getAttribute('href')));
    for (const tab of tabs.length ? tabs : ['']) {
      if (tab) await page.click(`.teacher-tabs a[href="${tab}"]`);
      for (;;) {
        await page.evaluate(() => document.querySelectorAll('details').forEach(item => { item.open = true; }));
        await scan(page, `${file}${tab} ${await page.evaluate(() => [...document.querySelectorAll('.teacher-step')].find(step => step.getClientRects().length)?.dataset.step || '')}`); screens++;
        const next = page.locator('[data-steps-next]:visible').first();
        if (!await next.count()) break;
        await next.click();
      }
    }
    };
    const lesson = async (page, visit, file) => {
    await visit(file, `${file} 第一次打開`);
    stops += await keyboard(page, `${file} 第一次打開`);
    for (const [index, step] of routes[file].entries()) {
      if (!index) continue;
      const place = `${file} 第 ${index} 步 ${step.title}`;
      await page.evaluate(at => sessionStorage.setItem('a11y-step', at), index);
      await page.reload();
      await page.waitForTimeout(500);
      assert.ok((await page.locator('.lesson-book__step').first().textContent()).includes(`第 ${index}`), `${place} 沒有打開`);
      if (index === 1 || index === routes[file].length - 1) stops += await keyboard(page, place);
      if (file === '1150701.html' && step.anchors?.[0] === '#block-program' && page.viewportSize().width > 500) await buildByKeyboard(page);
      if (step.submission) { // 離堂任務：填空通過後，才看得到說明題。
        const answers = solveFill(step.fill).map(String), ids = blanksOf(step.fill).map(blank => blank.id);
        await page.evaluate(([ids, answers]) => { ids.forEach((id, at) => { const field = document.querySelector(`[data-fill="${id}"]`); field.value = answers[at]; field.dispatchEvent(new Event('input', { bubbles: true })); }); document.querySelector('[data-action="check-fill"]').click(); }, [ids, answers]);
        await page.waitForTimeout(200);
        await page.locator('[data-explain-card]').first().click();
      }
      for (let turn = 0; turn < 12; turn++) {
        await scan(page, place); screens++;
        const next = page.locator('[data-book-next]:visible:not(:disabled)').first();
        if (!await next.count() || await next.getAttribute('aria-disabled') === 'true') break;
        await next.click();
        await page.waitForTimeout(150);
      }
    }
    // 闖關地圖。
    const map = page.locator('.lesson-book__progress > summary');
    if (await map.count()) { await map.click(); await page.waitForTimeout(250); await scan(page, `${file} 闖關地圖`); screens++; }
    };
    const single = place => async (page, visit, file) => { await visit(file, place); stops += await keyboard(page, place); };
    const jobs = [
      ...lessons.map(file => [file, lesson]),
      ...fs.readdirSync(root).filter(name => name.endsWith('.html') && !skipped.has(name) && !lessons.includes(name)).map(file => [file, plain]),
      ['codegame/index.html', single('CodeGame')], ['codegame/index.html?teacher=1', single('CodeGame 示範')], ['pythonlab/index.html', single('Python Lab 首頁')],
      ...['learn', 'demo', 'guided', 'star1', 'star2', 'exit', 'star3'].map(step => [`pythonlab/index.html#unit=3&step=${step}`, single(`Python Lab ${step}`)])
    ].filter(([file]) => wanted(file.split(/[?#]/)[0])).flatMap(job => sizes.map(size => [...job, size]));
    await Promise.all(Array.from({ length: 4 }, async () => {
      while (jobs.length) {
        const [file, run, size] = jobs.shift(), context = await open(size), page = await context.newPage();
        const visit = async (file, place = file) => { await page.goto(origin + file); await page.waitForTimeout(500); await scan(page, place); screens++; };
        await run(page, visit, file);
        await context.close();
      }
    }));
  } finally { await browser.close(); server.close(); }
  console.log(`掃過 ${screens} 個畫面，鍵盤走過 ${stops} 個停留點。`);
  for (const item of [...problems.values()].sort((a, b) => a.id.localeCompare(b.id))) console.log(`\n[${item.id}] ${item.help}（${item.count} 次）\n  ${item.place}\n  ${item.at}\n  ${item.html}\n  ${item.why}`);
  assert.equal(problems.size, 0, `有 ${problems.size} 種無障礙問題`);
  console.log('無障礙檢查通過。');
})().catch(error => { console.error(error.message); process.exitCode = 1; });

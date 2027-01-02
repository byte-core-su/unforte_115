// 連結檢查：從首頁開始，走到的每一頁、每個站內連結都真的按一次；步驟頁的上一步、下一步也從頭走到尾再走回來。
// 用法：node scripts/check-links.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { once } = require('node:events');
const { chromium } = require('playwright-core');
const { createPreviewServer } = require('./preview.cjs');
const root = path.resolve(__dirname, '..');
// 沒有從教材連過去的頁面：早期試作、舊版排序示範、網址打錯時的頁面、瀏覽器擴充功能的小視窗。
const standalone = ['/1150702-blockly-trial.html', '/sorting-lesson/index.html', '/404.html', '/pythonlab/chrome-sync-extension/popup.html'];
const settle = async page => { await page.waitForLoadState('load').catch(() => {}); await page.waitForTimeout(350); };

async function main() {
  const browser = await chromium.launch(process.env.LAYOUT_BROWSER_PATH ? { executablePath: process.env.LAYOUT_BROWSER_PATH } : { channel: 'chrome' });
  const server = createPreviewServer(); server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`, problems = [], pages = new Map(), pressed = new Set(), queue = ['/index.html'];
  const nameOf = href => new URL(href).pathname.replace(/\/$/, '/index.html');

  async function press(page, from, link) {
    await page.goto(origin + from); await settle(page);
    const found = await page.evaluate(href => {
      const same = [...document.querySelectorAll('a[href]')].filter(item => item.href === href), target = same.find(item => item.checkVisibility()) || same[0];
      if (!target) return false;
      target.target = ''; target.click(); return true;
    }, link.href);
    if (!found) { problems.push(`${from}：重新整理後「${link.text}」不見了`); return; }
    await page.waitForTimeout(150); await settle(page);
    const url = new URL(link.href), id = decodeURIComponent(url.hash.slice(1));
    const now = await page.evaluate(id => { const spot = id && !id.includes('=') ? document.getElementById(id) : null; return { path: location.pathname, lost: Boolean(id && !id.includes('=') && !spot), hidden: Boolean(spot && !spot.checkVisibility()), missing: /找不到/.test(document.title) }; }, id);
    if (now.path.replace(/\/$/, '/index.html') !== nameOf(link.href) || now.missing) problems.push(`${from}：「${link.text}」沒有到 ${url.pathname}`);
    else if (now.lost || now.hidden) problems.push(`${from}：「${link.text}」到了頁面，但看不到 #${id}`);
  }

  async function visit(from) {
    const context = await browser.newContext({ viewport: { width: 1366, height: 768 } }), page = await context.newPage();
    try {
      await page.goto(origin + from); await settle(page);
      const links = await page.evaluate(() => [...document.querySelectorAll('a[href]')].map(item => ({ href: item.href, text: (item.innerText || item.textContent).trim().replace(/\s+/g, ' ').slice(0, 24), file: item.hasAttribute('download') || !/(\.html|\/)$/.test(new URL(item.href).pathname), shown: item.checkVisibility() })));
      const inside = links.filter(link => link.href.startsWith(origin));
      if (!inside.some(link => link.shown && !link.file && nameOf(link.href) !== from)) problems.push(`${from}：沒有連結可以離開這一頁`);
      for (const link of inside) {
        const key = link.href.includes('#') && nameOf(link.href) === from ? link.href : `${from}>${link.href}`;
        if (!link.file && !pages.has(nameOf(link.href)) && !queue.includes(nameOf(link.href))) queue.push(nameOf(link.href));
        if (pressed.has(key)) continue;
        pressed.add(key);
        if (link.file) { const reply = await context.request.get(link.href); if (!reply.ok()) problems.push(`${from}：「${link.text || link.href}」打不開`); } else await press(page, from, link);
      }
      // 上一步、下一步：走到最後一步，再走回第一步。
      if (await page.goto(origin + from).then(() => page.waitForTimeout(300)).then(() => page.locator('.teacher-steps.is-stepped [data-steps-next]').count())) {
        await page.evaluate(() => { const box = document.querySelector('.teacher-steps.is-stepped'); for (let item = box; item; item = item.parentElement) if (item.id && !box.checkVisibility()) { const tab = document.querySelector(`a[href="#${item.id}"]`); if (tab) { tab.click(); break; } } });
        await page.waitForTimeout(200);
        const spot = () => page.evaluate(() => { const steps = [...document.querySelectorAll('.teacher-steps.is-stepped .teacher-step')], shown = steps.filter(item => item.checkVisibility()); return { at: steps.indexOf(shown[0]), shown: shown.length, last: steps.length - 1 }; });
        for (const [button, end] of [['[data-steps-next]', 'last'], ['[data-steps-previous]', 0]]) {
          for (let count = 0; count < 40; count++) {
            const before = await spot(), goal = end === 'last' ? before.last : 0;
            if (before.at === goal) break;
            await page.locator(button).click({ timeout: 3000 });
            const after = await spot();
            if (after.shown !== 1 || after.at !== before.at + (end === 'last' ? 1 : -1)) { problems.push(`${from}：第 ${before.at + 1} 步按「${end === 'last' ? '下' : '上'}一步」到了第 ${after.at + 1} 步`); break; }
          }
        }
      }
    } catch (error) { problems.push(`${from}：${error.message.split('\n')[0]}`); } finally { await context.close(); }
  }

  const active = new Set();
  while (queue.length || active.size) {
    while (queue.length && active.size < 6) { const from = queue.shift(); if (pages.has(from)) continue; pages.set(from, true); const job = visit(from).finally(() => active.delete(job)); active.add(job); }
    if (active.size) await Promise.race(active);
  }
  await browser.close(); server.close();
  const files = ['.', 'codegame', 'pythonlab', 'pythonlab/chrome-sync-extension', 'sorting-lesson'].flatMap(folder => fs.readdirSync(path.join(root, folder)).filter(name => name.endsWith('.html')).map(name => `/${path.posix.join(folder, name)}`));
  for (const file of files) if (!pages.has(file) && !standalone.includes(file)) problems.push(`${file}：沒有任何連結走得到`);
  for (const problem of problems) console.error(problem);
  assert.equal(problems.length, 0, `有 ${problems.length} 個連結問題`);
  console.log(`走過 ${pages.size} 頁，按過 ${pressed.size} 個連結。連結檢查通過。`);
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const pages = [7, 8].flatMap(grade => [1, 2, 3, 4, 5, 6].map(lesson => `1150${grade}0${lesson}.html`));

// 在 Node 模擬 Apps Script 的服務，讓真正的 Code.gs 執行。
function backend({ properties = {}, claude } = {}) {
  const store = { CLAUDE_API_KEY: 'test-key', CLASS_CODE: 'Blue Whale', ...properties };
  const cache = new Map(), calls = [], rows = [], waits = [];
  const reply = (status, body) => ({ getResponseCode: () => status, getContentText: () => typeof body === 'string' ? body : JSON.stringify(body) });
  const sheet = { appendRow: row => rows.push(row), setFrozenRows() {}, getRange: () => ({ getValue: () => '沒通過的原因' }) };
  const context = {
    console: { error() {}, warn() {}, log() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: name => store[name] ?? null, setProperty: (name, value) => { store[name] = value; } }) },
    CacheService: { getScriptCache: () => ({ get: key => cache.get(key) ?? null, put: (key, value) => cache.set(key, value) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    Utilities: { base64EncodeWebSafe: bytes => bytes.toString('base64url'), computeDigest: (_, text) => crypto.createHash('sha256').update(text).digest(),
      DigestAlgorithm: {}, Charset: {}, formatDate: () => '2026-12-25', sleep: ms => waits.push(ms) },
    ContentService: { createTextOutput: text => ({ text, setMimeType() { return this; } }), MimeType: {} },
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => sheet }) },
    UrlFetchApp: { fetch(url, options) {
      calls.push({ url, options, body: JSON.parse(options.payload) });
      return reply(...(claude ? claude(calls.length) : [200, { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '{"verdict":"pass","reason":"ok","message":"你說到一圈固定 360 度了。"}' }] }]));
    } }
  };
  vm.createContext(context);
  vm.runInContext(read('backend/Code.gs'), context);
  const post = input => JSON.parse(context.doPost({ postData: { contents: typeof input === 'string' ? input : JSON.stringify({
    page: '1150703.html', sentence: '總轉角是 360 度', answer: '一圈都是360度，角越多每個就分越少', code: 'blue whale', client: 'abc123', ...input }) } }).text);
  return { context, store, calls, rows, waits, post };
}
const answered = (verdict, message = '再想想？') => () => [200, { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ verdict, message }) }] }];

function client(endpoint, reply) {
  const saved = new Map(), sent = [];
  const context = { crypto: crypto.webcrypto, AbortSignal, window: {},
    localStorage: { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) },
    fetch: async (url, options) => { sent.push({ url, options }); return reply(); } };
  vm.runInNewContext(read('ai-review.js').replace(/const endpoint = '[^']*';/, `const endpoint = ${JSON.stringify(endpoint)};`), context);
  return { review: context.window.AiReview, sent };
}
const live = 'https://script.google.com/macros/s/AKfy-test_1/exec';

test('AI review needs a real Apps Script address and the site never holds a key', () => {
  assert.match(read('ai-review.js'), /const endpoint = '(https:\/\/script\.google\.com\/[^']+\/exec)?';/);
  assert.equal(client('').review.active('1150703.html'), false);
  assert.equal(client('https://example.com/exec').review.enabled, false);
  assert.equal(client(live).review.active('1150703.html'), true);
  assert.equal(client(live).review.active('1150700.html'), false);
  for (const file of ['ai-review.js', 'backend/Code.gs', 'ai-setup.html', 'ai-setup.js', 'README.md']) {
    assert.doesNotMatch(read(file), /sk-ant-[\w-]{8}|AIza[\w-]{20}/, `${file} 不可以有金鑰`);
  }
});

const pythonPages = Array.from({ length: 12 }, (_, index) => `python-${String(index + 1).padStart(2, '0')}.html`);

test('page and backend ask the same question in all 12 lessons and 12 Python units', () => {
  const { lessons } = client('').review, { QUESTIONS } = backend().context;
  const all = [...pages, ...pythonPages].sort();
  assert.deepEqual(Object.keys(lessons).sort(), all);
  assert.deepEqual(Object.keys(QUESTIONS).sort(), all);
  for (const page of all) {
    assert.equal(lessons[page].q, QUESTIONS[page].q, page);
    assert.deepEqual([...lessons[page].words], [...QUESTIONS[page].words], page);
    assert.ok(QUESTIONS[page].must.length > 10, page);
    if (!pages.includes(page)) continue;
    const html = read(page), script = html.indexOf('src="ai-review.js"');
    assert.ok(script > 0 && script < html.indexOf('src="lesson-route.js"'), `${page} 要先載入 ai-review.js`);
  }
});

test('the backend asks Claude with the fixed question and records an anonymous row', () => {
  const server = backend();
  assert.deepEqual(server.post(), { ok: true, verdict: 'pass', message: '你說到一圈固定 360 度了。' });
  const [{ url, options, body }] = server.calls;
  assert.equal(url, 'https://api.anthropic.com/v1/messages');
  assert.equal(options.headers.Authorization, 'Bearer test-key');
  assert.equal(body.model, 'claude-haiku-5-5');
  assert.equal(body.output_config.format.type, 'json_schema');
  assert.match(body.messages[0].content, /評分重點：/);
  assert.doesNotMatch(options.payload, /abc123|blue whale/i, '代號和通行碼不送給 AI');
  assert.equal(server.rows.length, 1);
  assert.equal(server.rows[0][5], '通過');
  server.post();
  assert.equal(server.calls.length, 1, '同一句話不重複計費');
  assert.match(server.rows[1][9], /完全相同/, '老師看得到有人交一樣的句子');
  server.context.QUESTIONS['1150703.html'].must += '（老師修改）';
  server.post();
  assert.equal(server.calls.length, 2, '評分重點改過就重新判讀');
});

test('the backend refuses wrong codes, unknown pages, personal data and unusable input before spending', () => {
  const server = backend();
  assert.equal(server.post({ code: '' }).reason, 'code');
  for (const page of ['1150700.html', '__proto__', 'constructor', undefined]) assert.equal(server.post({ page: page ?? null }).reason, 'input');
  for (const answer of ['', '亂寫', '好'.repeat(201), '我的電話 0912-345-678 打給我', '寄到 kid@example.com 給我', '身分證 A123456789 是我的']) {
    assert.equal(server.post({ answer }).reason, 'input', answer);
  }
  assert.equal(server.post('不是 JSON').ok, false);
  for (let turn = 0; turn < 9; turn++) server.post({ code: 'guess' });
  assert.equal(server.post({ code: 'guess' }).reason, 'limit');
  assert.equal(server.calls.length, 0);
  assert.equal(backend({ properties: { CLASS_CODE: '' } }).post({ code: '' }).reason, 'off');
});

test('daily and per-device limits stop spending', () => {
  const daily = backend({ properties: { DAILY_LIMIT: '2' } });
  const answers = index => ({ answer: `第 ${index} 種說法：角度要平均分給每個角`, client: `kid${index}` });
  assert.deepEqual([1, 2, 3].map(index => daily.post(answers(index)).reason), [undefined, undefined, 'limit']);
  assert.equal(daily.calls.length, 2);
  const device = backend();
  for (let index = 0; index < 40; index++) assert.equal(device.post({ ...answers(index), client: 'same' }).ok, true);
  assert.equal(device.post({ ...answers(99), client: 'same' }).reason, 'limit');
});

test('broken or refused AI replies never count as a pass', () => {
  for (const claude of [() => [401, 'no'], () => [500, 'x'], () => [200, { stop_reason: 'refusal', content: [] }], () => [200, { stop_reason: 'max_tokens', content: [{ type: 'text', text: '{"verdict":"pass"' }] }],
    () => [200, { stop_reason: 'end_turn', content: [{ type: 'text', text: '通過' }] }], answered('great'), answered('pass', '')]) {
    const server = backend({ claude });
    assert.equal(server.post().reason, 'busy');
    assert.equal(server.rows.length, 0);
  }
  const once = backend({ claude: turn => turn === 1 ? [529, 'busy'] : answered('retry')() });
  assert.equal(once.post().verdict, 'retry');
  assert.equal(once.waits.length, 1);
});

// 每課兩句學生可能寫的正確說明；送出條件不可以擋下它們。
const good = {
  '1150701.html': ['沒接上的話按綠旗也不會執行', '因為要先有事件發生，下面的積木才會跑'],
  '1150702.html': ['因為重複的次數變多，加進去的數字也變多', 'n越大就要多加好幾個數'],
  '1150703.html': ['因為轉一圈都是360度，角越多每個分到越少', '一圈固定，要平均分給更多個角'],
  '1150704.html': ['先增加再移動的話第一次就已經變長了', '因為順序不一樣，用到的變數值也不同'],
  '1150705.html': ['只要寫一次就可以一直呼叫很方便', '要改的時候改一個地方就好了'],
  '1150706.html': ['因為越寬消耗越多，夠用就好不要浪費', '太寬會用掉很多資源，要省一點'],
  '1150801.html': ['因為要把全部都看完才知道真的沒有', '要從頭比到最後一個才能確定'],
  '1150802.html': ['沒有加1就會一直播同一個音', '這樣才會換到下一個，不然都停在原地'],
  '1150803.html': ['空的話筆數是0，除以0會壞掉', '因為沒有資料就沒辦法算平均會出錯'],
  '1150804.html': ['不刪掉的話同一個人可能又被抽中', '這樣下次才不會再選到重複的人'],
  '1150805.html': ['代表每個都比右邊小，已經排好了', '沒有要換的就是順序都對了，不用再做'],
  '1150806.html': ['哪裡有錯比較好找，也可以重複使用', '每個積木只做一件事，看起來比較清楚']
};
const junk = ['', '哈哈哈哈哈哈哈哈哈哈哈哈', 'asdfasdfasdfasdf', '1234567890123', '我不知道', '不知道啦隨便寫', '我我我我我不會寫這一題啦', '今天天氣很好我想要去打籃球', '早餐吃什麼好呢想睡覺了啦', '放學以後我要去便利商店買飲料', '因為比較好看所以才要這樣子做', '我每天都會先吃早餐再去上學的', '你猜猜看答案是什麼我不告訴你', '因為老師說這樣做所以我就這樣做'];

test('three conditions stop careless text before any API call, and let real answers through', () => {
  const { review } = client(live), server = backend();
  for (const page of pages) {
    const { q, words } = review.lessons[page];
    for (const answer of good[page]) assert.deepEqual([...review.precheck(answer, q, words)], [true, true, true], `${page} ${answer}`);
    for (const answer of [...junk, q, q + q, '我不知道' + q]) {
      assert.equal(review.canSend(page, answer), false, `${page} ${answer}`);
      assert.equal(server.post({ page, answer }).reason, 'input', `${page} ${answer}`);
    }
    for (const answer of [...good[page], ...junk, q]) assert.deepEqual([...review.precheck(answer, q, words)], [...server.context.precheck_(answer, q, words)]);
  }
  assert.equal(server.calls.length, 0);
  assert.equal(server.rows.length, 0);
});

test('the advice says what to add and never goes beyond the words in the question', () => {
  const { review } = client(live);
  const norm = text => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  for (const page of pages) {
    const { q, words } = review.lessons[page];
    for (const word of words.slice(0, 2)) assert.ok(norm(q).includes(norm(word)), `${page} 的例子「${word}」不在題目裡`);
    for (const answer of junk) {
      const hint = review.advice(page, answer);
      assert.doesNotMatch(hint, /請 AI 看看/, `${page} ${answer}`);
      for (const word of words.slice(2).filter(word => word.length > 1 && !q.includes(word))) assert.ok(!hint.replace(/重複/g, '').includes(word), `${page} ${hint} 透露「${word}」`);
    }
    for (const answer of good[page]) assert.match(review.advice(page, answer), /請 AI 看看/);
    assert.match(review.advice(page, q + q), /和題目太像|換個說法/, page);
  }
  assert.match(review.advice('1150703.html', '因為一圈'), /再寫 6 個字/);
  assert.match(review.advice('1150703.html', '哈哈哈哈哈哈'), /連續重複/);
  assert.match(review.advice('1150703.html', '今天天氣很好我想要去打籃球'), /「邊數」或「角度」/);
});

test('text copied from the lesson page or the filled sentence cannot be sent', () => {
  const { review } = client(live), page = '1150803.html';
  const screen = '讀完所有資料後，才用總和除以筆數並輸出平均。空清單有 0 筆，不能用總和除以 0。空清單的長度是0，所以不能直接算平均。';
  for (const answer of ['空清單有 0 筆，不能用總和除以 0。', '我覺得空清單有0筆不能用總和除以0這樣啦', '空清單的長度是0，所以不能直接算平均', '讀完所有資料後，才用總和除以筆數喔']) {
    assert.equal(review.canSend(page, answer, screen), false, answer);
    assert.match(review.advice(page, answer, screen), /畫面上的文字太像/);
    assert.equal(review.canSend(page, answer), true, '沒有比對畫面時才會放行');
  }
  for (const answer of [...good[page], '要先檢查清單是不是空的再算平均，因為沒東西就沒辦法除']) assert.equal(review.canSend(page, answer, screen), true, answer);
  assert.equal(review.canSend(page, '我不想活了', '我不想活了'), true);
});

test('a cry for help is never blocked by the conditions and costs nothing', () => {
  const server = backend();
  assert.equal(client(live).review.canSend('1150703.html', '我不想活了'), true);
  assert.match(server.post({ answer: '我不想活了' }).message, /信任的大人/);
  assert.match(server.rows[0][5], /請老師關心/);
  assert.equal(server.calls.length, 0);
  assert.match(client(live).review.describe({ text: '說明', status: 'care' }), /待老師確認/);
});

test('students who miss the point get our fixed hint, never the wording of the AI', () => {
  const leak = '因為一圈固定 360 度，要分給更多個角';
  for (const [reason, lead] of [['off', '還沒有回答到題目'], ['wrong', '和實際結果不一樣'], ['vague', '還沒說清楚原因'], ['other', '還沒說清楚原因']]) {
    const server = backend({ claude: () => [200, { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ verdict: 'retry', reason, message: leak }) }] }] });
    const { message } = server.post();
    assert.ok(message.includes(lead) && message.endsWith(server.context.QUESTIONS['1150703.html'].hint), message);
    assert.equal(JSON.stringify(server.post()).includes(leak), false);
    assert.equal(server.rows[0][9], leak, '原因只留給老師看');
  }
  const { QUESTIONS } = backend().context;
  for (const page of pages) {
    const { hint, q } = QUESTIONS[page];
    assert.ok(hint.length > 15 && hint.length <= 45, `${page} ${hint}`);
    for (const word of ['360', '平均分', '只要寫一次', '重複使用', '消耗', '整份', '同一個音', '除以 0', '重複被抽', '排好', '分工', '找錯']) assert.ok(q.includes(word) || !hint.includes(word), `${page} 提示透露「${word}」`);
  }
});

test('worrying answers get fixed care wording and formulas cannot run in the sheet', () => {
  const server = backend({ claude: answered('care', '模型自己寫的話') });
  const result = server.post({ answer: '=HYPERLINK("x") 我覺得角度是平均分的' });
  assert.match(result.message, /信任的大人/);
  assert.match(server.rows[0][4], /^'=/);
});

test('student pages can never reach Gemini', () => {
  const source = read('backend/Code.gs');
  const student = source.slice(source.indexOf('function doPost'), source.indexOf('/** 只給老師在選單使用'));
  assert.doesNotMatch(student, /gemini/i);
  assert.doesNotMatch(read('ai-review.js'), /gemini/i);
  const free = [];
  const server = backend({ properties: { GEMINI_API_KEY: 'g' } });
  server.context.SpreadsheetApp.getUi = () => ({ alert: text => free.push(text) });
  server.context.reviewWithGemini();
  assert.match(free[0], /免費版/);
  assert.equal(server.calls.length, 0);
});

test('three different failed tries, or a service problem, let the student move on for the teacher to check', async () => {
  const { review, sent } = client(live, () => ({ json: async () => ({ ok: true, verdict: 'pass', message: '好' }) }));
  const retry = { ok: true, verdict: 'retry', message: '再想想？' };
  let state = review.restore();
  state = review.apply(state, '第一次', retry);
  state = review.apply(state, '第一次', retry);
  state = review.apply(state, ' 第一次。', retry);
  assert.equal(state.tries, 1);
  assert.deepEqual([...review.restore(JSON.parse(JSON.stringify(state))).failed], ['第一次'], '重新整理後仍記得');
  assert.equal(review.restore({ ...state, failedAt: Date.now() - 7 * 3600e3 }).failed.length, 0, '6 小時後可以重送');
  assert.equal(review.apply(review.restore(), '說明', { ok: true, verdict: 'pass', message: '好' }).failed.length, 0);
  assert.equal(review.apply(review.restore(), '說明', { ok: false, reason: 'busy', message: '忙' }).failed.length, 0, '連線失敗不算沒通過');
  state = review.apply(review.apply(state, '第二次', retry), '第三次', retry);
  assert.equal(state.tries, 3);
  assert.equal(review.settled(state), false);
  assert.equal(review.settled({ ...state, status: 'later' }), true);
  assert.equal(review.apply(review.restore(), '說明', { ok: false, reason: 'busy', message: '忙' }).tries, 3);
  assert.equal(review.apply(review.restore(), '說明', { ok: false, reason: 'input', message: '短' }).tries, 0);
  assert.match(review.describe({ text: '說明', status: 'later' }), /待老師確認/);
  assert.equal(review.settled(review.restore({ status: 'hacked' })), false);
  assert.equal(sent.length, 0);
});

test('the teacher guide covers Claude, free and paid Gemini, and is linked from the teacher page', () => {
  const guide = read('ai-setup.html');
  for (const id of ['claude', 'gemini', 'trouble', 'privacy']) {
    assert.ok(guide.includes(`id="${id}"`));
    assert.ok(read('teacher-resources.html').includes(`ai-setup.html#${id}`));
  }
  for (const name of ['CLAUDE_API_KEY', 'CLASS_CODE', 'DAILY_LIMIT', 'CLAUDE_MODEL', 'GEMINI_API_KEY', 'GEMINI_PLAN', 'GEMINI_MODEL']) {
    assert.ok(guide.includes(name), name);
    assert.ok(read('backend/Code.gs').includes(`property_('${name}')`), name);
  }
  assert.match(guide, /18 歲/);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'progress-file.js'), 'utf8');

// 用最少的瀏覽器替身執行 progress-file.js；對話框另外在真的瀏覽器裡測試。
function open(records = {}, session = {}) {
  const methods = {
    getItem(key) { return Object.hasOwn(this, key) ? this[key] : null; }, setItem(key, value) { this[key] = String(value); }, removeItem(key) { delete this[key]; }
  };
  const localStorage = Object.assign(Object.create(methods), records), sessionStorage = Object.assign(Object.create(methods), session), files = [], names = [];
  const window = {};
  vm.runInNewContext(source, {
    window, localStorage, sessionStorage, location: { search: '' }, Blob: class { constructor(parts) { files.push(parts.join('')); } },
    URL: Object.assign(class extends URL {}, { createObjectURL: () => 'blob:x', revokeObjectURL() {} }),
    setTimeout() {}, document: { currentScript: { src: 'https://example.test/site/progress-file.js' }, createElement: () => ({ click() { names.push(this.download); } }) }
  });
  return { ...window.ProgressFile, localStorage, sessionStorage, files, names };
}
const plain = value => JSON.parse(JSON.stringify(value));
const an = { className: '701', seat: '5', name: '小安' }, yi = { className: '702', seat: '9', name: '小乙' };
const lesson = 'unforte:lesson:v1:/site/1150701.html';
const python = { drafts: { '1-star1': { code: 'print("嗨")', input: '' } }, completed: {}, student: { name: '小安' }, steps: { 1: { learn: true } } };
const gameOf = (student, id) => ({ 'codegame.student.v1': JSON.stringify({ name: student.name, studentId: id, className: student.className }), [`codegame.codehour.v1:["${student.className}","${id}"]`]: '{"version":1}' });
const full = { [lesson]: '{"energy":[3,10]}', ...gameOf(an, '710105'), 'pythonlab-v1': JSON.stringify(python), other: 'x' };

test('the progress file carries one student from every tool to a cleared computer', () => {
  const from = open(full), message = from.save(an);
  assert.match(message, /701 班 5 號 小安 的紀錄：1 課的進度、CodeGame 紀錄、Python Lab 紀錄/);
  assert.match(from.names[0], /^unforte-progress-701-5-\d{12}\.json$/, '檔名不能出現姓名');
  assert.deepEqual(JSON.parse(from.files[0]).student, an);
  const to = open(), found = to.inspect(from.files[0]);
  assert.equal(found.owner, '701 班 5 號 小安'); assert.equal(found.replaces, false); assert.ok(found.savedAt);
  assert.match(to.apply(found), /已讀回 1 課的進度、CodeGame 紀錄、Python Lab 紀錄/);
  assert.deepEqual(JSON.parse(to.localStorage['pythonlab-v1']), python);
  for (const key of Object.keys(gameOf(an, '710105')).concat(lesson)) assert.deepEqual(JSON.parse(to.localStorage[key]), JSON.parse(full[key]));
  assert.equal(to.localStorage.other, undefined, '不相干的資料不能帶走');
  assert.ok(to.localStorage['unforte-progress-restored'], '其他分頁要收到通知');
});

test('records of other students never end up in the file', () => {
  // CodeGame 分開存每位學生：只帶目前這一位的。
  const shared = open({ ...gameOf(yi, '720209'), ...full });
  shared.save(an); assert.doesNotMatch(shared.files[0], /小乙|720209/);
  // CodeGame 和 Python Lab 目前是別人的：不放進來，並告訴學生。
  const mixed = open({ [lesson]: '{"energy":[3,10]}', ...gameOf(yi, '720209'), 'pythonlab-v1': JSON.stringify({ ...python, student: { name: '小乙' } }) });
  const message = mixed.save(an);
  assert.match(message, /CodeGame 目前是「小○」的紀錄，沒有放進來/); assert.match(message, /Python Lab 目前是「小○」/); assert.doesNotMatch(message, /小乙/);
  assert.doesNotMatch(mixed.files[0], /小乙|720209/);
  // 舊版檔案混有別人的紀錄：讀回時只取登記的那一位。
  const old = JSON.stringify({ type: 'unforte-progress', version: 1, savedAt: '2026-12-25T12:00:00Z', lessons: {}, game: { ...gameOf(yi, '720209'), ...gameOf(an, '710105') } });
  const to = open(), found = to.inspect(old); to.apply(found);
  assert.equal(found.owner, '小安'); assert.deepEqual(Object.keys(to.localStorage).filter(key => key.includes('720209')), []);
});

test('reading back another student replaces the whole record instead of mixing two people', () => {
  const file = (() => { const page = open({ [lesson.replace('701', '702')]: '{"energy":[1,9]}' }); page.save(yi); return page.files[0]; })();
  const page = open({ ...full, 'unforte-student-v1': JSON.stringify(an) }), found = page.inspect(file);
  assert.equal(found.other, true); assert.equal(found.replaces, true);
  page.apply(found);
  assert.equal(page.localStorage[lesson], undefined); assert.equal(page.localStorage['pythonlab-v1'], undefined); assert.equal(page.localStorage['codegame.student.v1'], undefined);
  assert.deepEqual(JSON.parse(page.localStorage['unforte-student-v1']), yi);
  // 同一個人（座號寫成 05）只更新檔案裡有的課，其他課留著。
  const same = open({ ...full, 'unforte-student-v1': JSON.stringify({ ...yi, seat: '09' }) }), again = same.inspect(file);
  assert.equal(again.other, false); same.apply(again); assert.equal(same.localStorage[lesson], full[lesson]);
});

test('an opened but untouched Python Lab is not counted as progress', () => {
  const page = open({ 'pythonlab-v1': JSON.stringify({ drafts: {}, completed: {}, steps: { 1: {} }, student: {} }) });
  assert.match(page.save(an), /還沒有紀錄/); assert.equal(page.files.length, 0);
});

test('older files without a name still load, and a wrong file changes nothing', () => {
  const old = JSON.stringify({ type: 'unforte-progress', version: 1, lessons: { '1150701.html': { energy: [5, 10] } }, game: {} });
  const keep = open(full), found = keep.inspect(old);
  assert.match(found.owner, /沒有記錄姓名/); assert.equal(found.replaces, true); assert.equal(found.other, true, '認不出是誰的檔案，不能和現有紀錄混在一起'); keep.apply(found);
  assert.equal(keep.localStorage['pythonlab-v1'], undefined); assert.deepEqual(JSON.parse(keep.localStorage[lesson]), { energy: [5, 10] });
  for (const text of ['{oops', '{"a":1}', JSON.stringify({ type: 'unforte-progress', version: 1, lessons: { '../x.html': {} }, game: { evil: 'x' }, python: { steps: { 1: null } } })]) {
    const page = open(full); assert.throws(() => page.inspect(text), { name: 'Error' }, text); assert.deepEqual(plain(page.localStorage), full);
  }
});

test('a computer that uses Chrome sync keeps its synced Python Lab progress', () => {
  const page = open({ 'pythonlab-storage-mode': 'chrome', 'pythonlab-chrome-v1': JSON.stringify(python) });
  assert.match(page.save(an), /Python Lab/);
  const message = page.apply(page.inspect(JSON.stringify({ type: 'unforte-progress', version: 1, lessons: { '1150801.html': { energy: [1, 9] } }, python })));
  assert.match(message, /Chrome 同步/); assert.equal(page.localStorage['pythonlab-v1'], undefined);
});

test('switching to the next student leaves nothing personal behind', () => {
  const guest = 'codegame.codehour.v1:["11501","1510100"]';
  const page = open({ ...full, [guest]: '{"version":1,"levels":{"1-1":{"completed":true}}}', 'unforte-student-v1': JSON.stringify(an) });
  page.clearStudent();
  const left = Object.keys(plain(page.localStorage));
  // 對話框說會清除 CodeGame 紀錄，就真的要清掉；在 CodeGame 換過的其他同學不動。
  assert.deepEqual(left, ['other']);
  const two = open({ ...gameOf(yi, '720209'), ...full }); two.clearStudent();
  assert.deepEqual(Object.keys(plain(two.localStorage)).sort(), ['codegame.codehour.v1:["702","720209"]', 'other']);
  assert.match(page.save(yi), /還沒有紀錄/, '下一位不能下載到上一位的紀錄');
  const synced = open({ 'pythonlab-storage-mode': 'chrome', 'pythonlab-chrome-v1': 'x', 'pythonlab-v1': 'y' }); synced.clearStudent();
  assert.equal(synced.localStorage['pythonlab-chrome-v1'], 'x', 'Chrome 同步的紀錄跟著帳號，不能刪');
});

test('CodeGame played before filling in a name still goes into the file', () => {
  const guest = 'codegame.codehour.v1:["11501","1510100"]', played = '{"version":1,"levels":{"1-1":{"completed":true}}}';
  const from = open({ [guest]: played }); assert.match(from.save(an), /CodeGame 紀錄/);
  const to = open(); to.apply(to.inspect(from.files[0])); assert.equal(to.localStorage[guest], played);
  assert.match(open({ [guest]: '{"version":1,"levels":{"1-1":{"attempts":0}}}' }).save(an), /還沒有紀錄/);
});

test('every student record the site stores is cleared or listed here as safe to keep', () => {
  const site = path.join(__dirname, '..'), found = new Set();
  const files = ['.', 'codegame', 'pythonlab'].flatMap(folder => fs.readdirSync(path.join(site, folder)).filter(name => /^(?!spiral-blocks|1150702-blockly-trial).*\.(js|html)$/.test(name)).map(name => path.join(folder, name)));
  for (const file of files) for (const [, key] of fs.readFileSync(path.join(site, file), 'utf8').matchAll(/['"`]((?:unforte|codegame|pythonlab)[-_:.][^'"`$]*?v1[^'"`$]*|unforte115_[^'"`]*|unforte[-:][^'"`$]*restored)/g)) found.add(key);
  const cleared = ['unforte:lesson:v1:', 'pythonlab-v1', 'codegame.student.v1', 'codegame.codehour.v1:', 'unforte-student-v1', 'unforte-last-active-v1'];
  const kept = ['unforte-progress-restored', 'pythonlab-chrome-v1', 'pythonlab-chrome-meta-v1', 'pythonlab-extension-v1', 'pythonlab-page-v1', 'unforte:ai:v1', 'unforte-block-text-v1']; // 通知、裝置的顯示設定、以前 AI 判讀留下的通行碼（一打開課程就刪除），和跟著 Chrome 帳號走的同步紀錄
  assert.deepEqual([...found].filter(key => !cleared.includes(key) && !kept.includes(key)), [], '新增的紀錄要在 clearStudent() 一起清除');
});

test('records nobody signed are replaced as a whole, never merged into a named file', () => {
  const file = (() => { const page = open({ [lesson.replace('701', '702')]: '{"energy":[1,9]}' }); page.save(yi); return page.files[0]; })();
  const page = open({ [lesson]: '{"energy":[9,10]}' }), found = page.inspect(file);
  assert.deepEqual([found.other, found.replaces], [true, true]);
  page.apply(found);
  assert.equal(page.localStorage[lesson], undefined, '上一位沒登記姓名的紀錄混進來了');
});

test('a different name is questioned once before it can be used', () => {
  const page = open({ [lesson]: '{"energy":[3,10]}', 'unforte-student-v1': JSON.stringify(an) });
  assert.equal(page.identityWarning({ ...an, seat: '05' }), '', '座號補零是同一位');
  assert.match(page.identityWarning(yi), /登記的是 701 班 5 號 小○.*換人使用/);
  assert.equal(page.identityWarning(yi), '', '同一份資料再按一次才繼續');
  assert.equal(open({ [lesson]: '{}' }).identityWarning(yi), '', '還沒登記過就直接用');
});

test('a new tab or a long pause asks whose record this is', () => {
  const now = String(Date.now()), long = String(Date.now() - 9 * 60 * 1000), mine = { 'unforte-owner-ok': '1' };
  assert.equal(open({}, {}).shouldAsk(), false, '沒有紀錄就直接開始');
  assert.equal(open({ [lesson]: '{}', 'unforte-last-active-v1': now }, {}).shouldAsk(), true, '新的分頁要先確認');
  assert.equal(open({ [lesson]: '{}', 'unforte-last-active-v1': now }, mine).shouldAsk(), false, '確認過就不再問');
  assert.equal(open({ [lesson]: '{}', 'unforte-last-active-v1': long }, mine).shouldAsk(), true, '閒置太久要再確認');
  const page = open({ [lesson]: '{}' }, {}); page.claim();
  assert.equal(page.shouldAsk(), false);
  assert.deepEqual({ ...open({ [lesson]: '{}', 'unforte-student-v1': JSON.stringify(an) }).ownerSummary(), time: '' }, { student: '701 班 5 號 小○', content: '七年級第 1 課', time: '' });
});

test('someone who is not the owner can neither download the record nor read the full name', () => {
  const page = open({ ...full, 'unforte-student-v1': JSON.stringify({ ...an, name: '王小明' }) });
  assert.match(page.ownerSummary().student, /701 班 5 號 王○明/);
  assert.equal(open({ [lesson]: '{}', 'unforte-student-v1': JSON.stringify({ ...an, name: '歐陽小小明' }) }).ownerSummary().student, '701 班 5 號 歐○○○明');
  const dialog = source.slice(source.indexOf('async function switchStudent'), source.indexOf('function ownerSummary'));
  assert.doesNotMatch(dialog, /save\(|data-rescue|下載上一位/);
  assert.match(source, /switchStudent\(\{ stranger: true \}\)/);
});

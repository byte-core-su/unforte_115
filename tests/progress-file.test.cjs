const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '..', 'progress-file.js'), 'utf8');

// 用最少的瀏覽器替身執行 progress-file.js；localStorage 的鍵要能用 Object.keys 列出。
function open(records = {}, answer = true) {
  const methods = { getItem(key) { return Object.hasOwn(this, key) ? this[key] : null; }, setItem(key, value) { this[key] = String(value); } };
  const localStorage = Object.assign(Object.create(methods), records), files = [], asked = [];
  const window = { confirm: text => { asked.push(text); return answer; } };
  vm.runInNewContext(source, {
    window, localStorage, Blob: class { constructor(parts) { files.push(parts.join('')); } },
    URL: Object.assign(class extends URL {}, { createObjectURL: () => 'blob:x', revokeObjectURL() {} }),
    setTimeout() {}, document: { currentScript: { src: 'https://example.test/site/progress-file.js' }, createElement: () => ({ click() {} }) }
  });
  return { ...window.ProgressFile, localStorage, files, asked };
}
const file = text => ({ size: text.length, text: async () => text });
const python = { drafts: { '1-star1': { code: 'print("嗨")', input: '' } }, completed: {}, steps: { 1: { learn: true } }, student: { name: '小安' } };
const full = { 'unforte:lesson:v1:/site/1150701.html': '{"energy":[3,10]}', 'codegame.student.v1': '{"name":"小安"}', 'codegame.codehour.v1:["701","5"]': '{"version":1}', 'pythonlab-v1': JSON.stringify(python), other: 'x' };

test('the progress file carries lessons, CodeGame and Python Lab to a cleared computer', async () => {
  const from = open(full);
  assert.match(from.download(), /1 課的進度、CodeGame 紀錄、Python Lab 紀錄/);
  const to = open();
  const result = await to.restore(file(from.files[0]));
  assert.equal(result.done, true); assert.equal(to.asked.length, 0);
  assert.deepEqual(JSON.parse(to.localStorage['pythonlab-v1']), python);
  for (const key of Object.keys(full).filter(key => !['other', 'pythonlab-v1'].includes(key))) assert.equal(to.localStorage[key], full[key]);
  assert.equal(to.localStorage.other, undefined, '不相干的資料不能帶走');
  assert.ok(to.localStorage['unforte-progress-restored'], '其他分頁要收到通知');
});

test('an opened but untouched Python Lab is not counted as progress', () => {
  const page = open({ 'pythonlab-v1': JSON.stringify({ drafts: {}, completed: {}, steps: { 1: {} }, student: {} }) });
  assert.match(page.download(), /還沒有紀錄/); assert.equal(page.files.length, 0);
});

test('older files still load, and refusing or choosing a wrong file changes nothing', async () => {
  const old = JSON.stringify({ type: 'unforte-progress', version: 1, lessons: { '1150701.html': { energy: [5, 10] } }, game: {} });
  const keep = open(full); await keep.restore(file(old));
  assert.equal(keep.localStorage['pythonlab-v1'], full['pythonlab-v1'], '舊檔沒有 Python Lab，不能清掉現有紀錄');
  for (const [text, answer] of [[old, false], ['{oops', true], ['{"a":1}', true], [JSON.stringify({ type: 'unforte-progress', version: 1, lessons: { '../x.html': {} }, game: { evil: 'x' }, python: { steps: { 1: null } } }), true]]) {
    const page = open(full, answer), result = await page.restore(file(text));
    assert.equal(result.done, false, text); assert.deepEqual({ ...page.localStorage }, full);
  }
});

test('a computer that uses Chrome sync keeps its synced Python Lab progress', async () => {
  const page = open({ 'pythonlab-storage-mode': 'chrome', 'pythonlab-chrome-v1': JSON.stringify(python) });
  assert.match(page.download(), /Python Lab/);
  const result = await page.restore(file(JSON.stringify({ type: 'unforte-progress', version: 1, lessons: { '1150801.html': { energy: [1, 9] } }, python })));
  assert.equal(result.done, true); assert.match(result.message, /Chrome 同步/); assert.equal(page.localStorage['pythonlab-v1'], undefined);
});

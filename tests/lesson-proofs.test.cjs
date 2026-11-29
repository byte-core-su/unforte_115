const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createRecord, attachRecord, readRecord, combineFiles } = require('../lesson-proofs.js');

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jg+cAAAAASUVORK5CYII=', 'base64');
const lesson = '1150702.html';
const fileFor = (kind, name = '801 班 05 號', page = lesson) => attachRecord(png, createRecord(page, kind, name));

test('a student can combine original PNG proofs issued from separate sessions', async () => {
  const first = fileFor('first', '８０１ 班 ０５ 號');
  const second = fileFor('second');
  const combined = await combineFiles([second, first]);
  assert.equal(combined.lesson, lesson);
  assert.equal(combined.kind, 'course');
  assert.equal(combined.learner, '801 班 05 號');
  assert.equal(first.type, 'image/png');
  assert.equal(readRecord(new Uint8Array(await first.arrayBuffer())).kind, 'first');
  assert.match(combined.issued, /^\d{4}-\d{2}-\d{2}$/);
});

test('proof combining requires one original per period for the same learner and lesson', async () => {
  const first = fileFor('first');
  await assert.rejects(combineFiles([first]), /同時選擇兩張/);
  await assert.rejects(combineFiles([first, fileFor('first')]), /各選一張第一節和第二節/);
  await assert.rejects(combineFiles([first, fileFor('course')]), /各選一張第一節和第二節/);
  await assert.rejects(combineFiles([first, fileFor('second', '801 班 06 號')]), /資料|座號或姓名不一致/);
  await assert.rejects(combineFiles([first, fileFor('second', '801 班 05 號', '1150703.html')]), /屬於同一課/);
  await assert.rejects(combineFiles([first, new Blob([png])]), /原始 PNG/);
  const damaged = new Uint8Array(await fileFor('second').arrayBuffer());
  damaged[damaged.length - 20] ^= 1;
  await assert.rejects(combineFiles([first, new Blob([damaged])]), /原始 PNG/);
  assert.throws(() => createRecord(lesson, 'first', '  '), /輸入班級座號或姓名/);
});

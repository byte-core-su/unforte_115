const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createRecord, describeLearner, attachRecord, readRecord, combineFiles } = require('../lesson-proofs.js');

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jg+cAAAAASUVORK5CYII=', 'base64');
const lesson = '1150702.html';
const student = { className: '801', seatNumber: '05', name: '測試學生' };
const fileFor = (kind, identity = student, page = lesson) => attachRecord(png, createRecord(page, kind, identity));
const legacy = (kind, learner = '801 班 05 號') => attachRecord(png, { version: 1, lesson, kind, learner, issued: '2026-11-29' });

test('a student can combine original PNG proofs issued from separate sessions', async () => {
  const first = await fileFor('first', { ...student, className: '８０１ 班', seatNumber: '０５ 號' });
  const second = await fileFor('second');
  const combined = await combineFiles([second, first]);
  assert.equal(combined.lesson, lesson);
  assert.equal(combined.kind, 'course');
  assert.deepEqual(combined.identity, { className: '801', seatNumber: '5', name: '測試學生' });
  assert.equal(describeLearner(combined), '班級 801｜座號 05｜姓名 測試學生');
  assert.equal(first.type, 'image/png');
  assert.equal((await readRecord(new Uint8Array(await first.arrayBuffer()))).kind, 'first');
  assert.match(combined.issued, /^\d{4}-\d{2}-\d{2}$/);
});

test('proof combining requires one original per period for the same learner and lesson', async () => {
  const first = await fileFor('first');
  await assert.rejects(combineFiles([first]), /同時選擇兩張/);
  await assert.rejects(combineFiles([first, await fileFor('first')]), /各選一張第一節和第二節/);
  await assert.rejects(combineFiles([first, await fileFor('course')]), /各選一張第一節和第二節/);
  for (const change of [{ className: '802' }, { seatNumber: '06' }, { name: '另一位學生' }]) {
    const second = await fileFor('second', { ...student, ...change });
    await assert.rejects(combineFiles([first, second]), /班級、座號或姓名不一致/);
  }
  await assert.rejects(combineFiles([first, await fileFor('second', student, '1150703.html')]), /屬於同一課/);
  await assert.rejects(combineFiles([first, new Blob([png])]), /原始 PNG/);
  assert.throws(() => createRecord(lesson, 'first', { ...student, className: ' ' }), /填寫班級/);
  assert.throws(() => createRecord(lesson, 'first', { ...student, seatNumber: '00' }), /有效的座號/);
  assert.throws(() => createRecord(lesson, 'first', { ...student, name: ' ' }), /填寫姓名/);
});

test('proof checks detect changes to image data and to the proof metadata', async () => {
  const second = await fileFor('second');
  const modifiedImage = new Uint8Array(await second.arrayBuffer());
  modifiedImage[45] ^= 1; // Inside the image data, outside the proof metadata.
  await assert.rejects(readRecord(modifiedImage), /圖片或資料已變更/);
  const damagedMetadata = new Uint8Array(await second.arrayBuffer());
  damagedMetadata[damagedMetadata.length - 20] ^= 1;
  await assert.rejects(readRecord(damagedMetadata), /原始 PNG/);
});

test('legacy pairs keep working and can combine with a structured proof using class and seat', async () => {
  const oldFirst = await legacy('first');
  const oldCourse = await combineFiles([oldFirst, await legacy('second')]);
  assert.equal(oldCourse.version, 1);
  assert.equal(describeLearner(oldCourse), '801 班 05 號');
  const second = await fileFor('second');
  const course = await combineFiles([second, oldFirst]);
  assert.deepEqual(course.identity, { ...student, seatNumber: '5' });
  await assert.rejects(combineFiles([await legacy('first', '801班05號另一位學生'), second]), /不一致/);
  await assert.rejects(combineFiles([await legacy('first', '測試學生'), second]), /缺少可核對的班級和座號/);
});

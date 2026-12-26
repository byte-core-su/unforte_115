const { test } = require('node:test');
const assert = require('node:assert/strict');
// 真的切換分頁後會不會換題，由 scripts/check-student-flow.cjs 的 practice 驗證。
const { createFocusMode } = require('../adaptive-practice.js');

test('focus mode measures absence, defaults off, and replaces once at 3 seconds', () => {
  let time = 0, replacements = 0, eligible = true;
  const mode = createFocusMode({ now: () => time, canReplace: () => eligible, replace: () => replacements++ });
  mode.update(true); time += 5000; mode.update(false);
  assert.equal(replacements, 0);
  mode.setEnabled(true);
  mode.update(true); time += 2999; mode.update(false);
  assert.equal(replacements, 0);
  mode.update(true); time += 1000; mode.update(true); time += 2000; mode.update(false);
  assert.equal(replacements, 1, 'repeated blur/hidden events must not restart the timer');
  mode.update(false);
  assert.equal(replacements, 1, 'focus/visible events must not replace twice');
  mode.update(true); time += 60000; mode.update(false);
  assert.equal(replacements, 2, 'long absences work without a background timer');
  eligible = false;
  mode.update(true); time += 5000; mode.update(false);
  assert.equal(replacements, 2, 'submitted questions are protected');
  eligible = true;
  mode.update(true); time += 5000; mode.setEnabled(false); mode.update(false);
  mode.setEnabled(true); mode.update(false);
  assert.equal(replacements, 2, 'disabling discards any pending absence');
  mode.update(true); time += 5000; mode.reset(); mode.update(false);
  assert.equal(replacements, 2, 'a new question discards the old absence');
});

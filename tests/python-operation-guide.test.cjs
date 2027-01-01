const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const load = file => import(pathToFileURL(path.resolve(__dirname, '../pythonlab', file)));
  const { mainAction, isBlank } = await load('operation-guide.js');
  const { lessons } = await load('course-data.js');
  assert.equal(isBlank('# 只有註解\n\n'), true);
  assert.equal(isBlank('print(1)'), false);
  let checked = 0;
  for (const lesson of lessons) {
    for (const [stage, step] of ['demo', 'guided', 'star1', 'star2', 'star3'].entries()) {
      const activity = lesson.activities[stage], needsInput = /\binput\s*\(/.test(activity.solution);
      const base = { step, activity, code: activity.starter, input: activity.input, ready: true, busy: false, runtimeState: 'ready' };
      const get = more => mainAction({ ...base, ...more });
      const kinds = [];
      const next = more => { const item = get(more); kinds.push(item); assert.ok(item.label && item.text && ['do', 'wait', 'next'].includes(item.kind), `${lesson.id}/${step}`); return item; };
      assert.equal(next({ busy: true }).kind, 'wait', '執行中不能再叫學生按執行');
      assert.equal(next({ ready: false }).kind, 'wait');
      assert.equal(next({ ready: false, runtimeState: 'error' }).action, 'retry');
      assert.equal(next({ code: ' # 空的 \n' }).action, 'reset', '刪光程式不能當成執行完成');
      if (needsInput) assert.equal(next({ input: '' }).action, 'load-input');
      const run = { code: base.code, input: base.input, ok: true };
      assert.equal(next({ trace: { at: 0, last: 2 } }).action, 'trace-next');
      assert.equal(next({ trace: { at: 2, last: 2 } }).action, 'trace-close');
      if (step === 'demo') {
        assert.equal(next({}).action, 'guess');
        assert.equal(next({ demo: { guess: '2' } }).action, 'run');
        assert.equal(next({ demo: { guess: '2', ran: true }, run }).action, 'trace');
        assert.equal(next({ demo: { guess: '2', ran: true, traced: true }, run }).action, 'edit');
        assert.equal(next({ demo: { guess: '2', ran: true, traced: true }, run, code: 'print(1)' }).action, 'run');
        assert.equal(next({ demo: { guess: '2', ran: true, traced: true, changed: true } }).kind, 'next');
      } else {
        const code = activity.solution, tried = { code, run: { ...run, code } };
        assert.equal(next({}).action, 'edit');
        assert.equal(next({ code }).action, 'run');
        assert.equal(next({ code, run: { ...run, code, ok: false, line: 3 } }).label, '修改第 3 行');
        assert.equal(next(tried).action, 'check', '試跑成功不等於通過');
        assert.equal(next({ ...tried, check: { code, ok: false } }).action, 'edit');
        assert.equal(next({ code: `${code}\n#`, run: tried.run, check: { code, ok: false } }).action, 'run', '改過的程式不沿用舊結果');
        assert.equal(next({ ...tried, check: { code, ok: true }, passed: true }).kind, 'next');
        assert.equal(next({ passed: true }).kind, 'next', '回看已完成的步驟可以直接往下');
        assert.equal(next({ passed: true, check: { code: base.code, ok: false } }).kind, 'do');
      }
      checked += kinds.length;
    }
  }
  const exit = more => mainAction({ step: 'exit', exit: { ready: false, picked: 0, ...more } });
  assert.deepEqual([exit({}).action, exit({}).label], ['exit-pick', '選第 1 句']);
  assert.equal(exit({ picked: 2 }).label, '選第 3 句');
  assert.equal(exit({ picked: 3, ready: true }).action, 'exit-check');
  assert.equal(exit({ picked: 3, advice: '還有不對的地方。' }).action, 'exit-swap');
  assert.equal(exit({ settled: true }).kind, 'next');
  console.log(`Student guide: ${checked} situations each give exactly one main action.`);
})().catch(error => { console.error(error); process.exitCode = 1; });

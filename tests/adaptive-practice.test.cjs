// 進階挑戰的關卡規則：每輪三種不同題型、至少一題動手改、答錯先給三層提示、改對後要再答對同題型的新題。
// 題目本身由 practice-bank.test.cjs 驗證；畫面操作由 scripts/check-student-flow.cjs 的 practice 驗證。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { newRound, nextKind, grade, passed, kinds, kindsByLevel, createQuestion, seeded, restoreRound, programMarkup, answerMarkup, GOAL } = require('../adaptive-practice.js');

const root = path.resolve(__dirname, '..');
const rng = seed => () => (seed = seed * 48271 % 2147483647) / 2147483647;
const start = (round, random) => ({ ...round, kind: nextKind(round, random), wrong: 0, retry: false, resolved: false });

test('all twelve lessons load the practice files in order', () => {
  for (const grade of [7, 8]) for (let lesson = 1; lesson <= 6; lesson++) {
    const page = `1150${grade}0${lesson}.html`, html = fs.readFileSync(path.join(root, page), 'utf8');
    const files = ['practice-blocks.js', `practice-bank-${grade}.js`, 'practice-questions.js', 'adaptive-practice.js'].map(file => html.indexOf(`<script src="${file}" defer></script>`));
    assert.ok(files.every((at, index) => at > (files[index - 1] ?? 0)), page);
  }
});

test('a round has three different kinds, always with hands-on work, and varies between rounds', () => {
  const random = rng(5), rounds = new Set(), firsts = new Set();
  let recent = [], fresh = 0;
  for (let turn = 0; turn < 400; turn++) {
    let round = newRound(turn % 3 + 1, recent);
    while (!passed(round)) {
      round = start(round, random);
      assert.ok(kindsByLevel[round.level].includes(round.kind), `第 ${round.level} 級不該出${round.kind}`);
      assert.ok(!round.done.includes(round.kind), '同一輪不能重複題型');
      round = grade(round, true);
    }
    assert.equal(round.done.length, GOAL);
    assert.ok(round.done.some(kind => kinds[kind].hands), `這一輪沒有動手題：${round.done}`);
    fresh += round.done.filter(kind => !recent.includes(kind)).length;
    rounds.add([...round.done].sort().join());
    firsts.add(round.done[0]);
    recent = round.done;
  }
  assert.ok(rounds.size >= 10, `題型組合只有 ${rounds.size} 種`);
  assert.ok(firsts.size >= 5);
  assert.ok(fresh / 400 >= 1.6, `新的一輪平均只有 ${fresh / 400} 種題型和上一輪不同`);
});

test('only a first-try answer counts, and a corrected answer needs a new question of the same kind', () => {
  const random = rng(9);
  let round = start(newRound(2), random);
  const { kind } = round;
  round = grade(round, false);
  assert.deepEqual([round.wrong, round.resolved, round.done.length], [1, false, 0]);
  round = grade(round, true);
  assert.deepEqual([round.resolved, round.retry, round.done.length], [true, true, 0], '改對了還不算達標');
  round = start(round, random);
  assert.equal(round.kind, kind, '接著要做同題型的新題');
  round = grade(round, true);
  assert.deepEqual([round.done, round.level], [[kind], 3], '新題第一次就對才達標，並升一級');
  assert.equal(grade(round, false).wrong, 0, '結束的題目不能再作答');
});

test('three layers of hints come before the explanation, then the level drops where possible', () => {
  let round = { ...newRound(3), kind: 'fix' };
  for (const layer of [1, 2, 3]) { round = grade(round, false); assert.deepEqual([round.wrong, round.resolved], [layer, false]); }
  round = grade(round, false);
  assert.deepEqual([round.resolved, round.retry, round.level, round.done.length], [true, true, 2, 0]);
  assert.equal(start(round, rng(3)).kind, 'fix');
  // 基礎級沒有情境遷移：留在標準級，題型才不會消失。
  let story = { ...newRound(2), kind: 'transfer' };
  for (let turn = 0; turn < 4; turn++) story = grade(story, false);
  assert.equal(story.level, 2);
  assert.equal(grade({ ...newRound(1), kind: 'debug', wrong: 3 }, false).level, 1, '最低就是基礎');
  assert.equal(grade({ ...newRound(3), kind: 'debug' }, true).level, 3, '最高就是挑戰');
});

test('hands-on questions really have something to change', () => {
  const random = rng(21);
  for (const page of ['1150703.html', '1150804.html']) for (const kind of Object.keys(kinds)) for (let index = 0; index < 30; index++) {
    const item = createQuestion(page, 3, random, undefined, kind), html = item.panels.map((panel, at) => programMarkup(item, panel, at)).join('') + answerMarkup(item);
    const controls = (html.match(/data-answer/g) || []).length, moves = (html.match(/data-move/g) || []).length;
    if (kinds[kind].hands) assert.ok(/<(select|input type="text")[^>]*data-answer/.test(html) || moves >= 4, `${kind} 沒有可以修改的地方`);
    else assert.ok(controls && !moves, kind);
    assert.doesNotMatch(html, /undefined|\[object/);
  }
});

test('answers stay on the page: nothing is sent, and only the results are saved', () => {
  const source = ['practice-blocks.js', 'practice-bank-7.js', 'practice-bank-8.js', 'practice-questions.js', 'adaptive-practice.js'].map(file => fs.readFileSync(path.join(root, file), 'utf8')).join('\n');
  assert.doesNotMatch(source, /localStorage|sessionStorage|fetch\(|XMLHttpRequest|sendBeacon|eval\(|new Function/);
  const [saved] = source.match(/write\('practice', \{[^}]+\}/), [now] = source.match(/const now = \{ kind: round[^}]+\}/);
  assert.deepEqual(saved.match(/(\w+)(?=:|,| \}|\})/g).filter(word => word !== 'round'), ['level', 'level', 'done', 'done', 'recent', 'recent', 'seen', 'now', 'cleared', 'extra']);
  assert.deepEqual(now.match(/\w+(?=:|, seed|, avoid|, wrong)/g).filter((word, at, all) => all.indexOf(word) === at), ['kind', 'seed', 'avoid', 'wrong', 'retry', 'resolved']);
});

test('reloading keeps the same question and hint layer, so an assigned retry cannot be skipped', () => {
  const save = (round, extra = {}) => ({ level: round.level, done: round.done, recent: round.recent, now: { kind: round.kind, seed: 4242, avoid: '', wrong: round.wrong, retry: round.retry, resolved: round.resolved, ...extra } });
  for (const kind of Object.keys(kinds)) for (const level of [1, 2, 3].filter(level => kindsByLevel[level].includes(kind))) {
    const ask = () => createQuestion('1150802.html', level, seeded(4242), undefined, kind).key;
    assert.equal(ask(), ask(), '同一個種子要出同一題');
    let round = { ...newRound(level), kind };
    assert.deepEqual([restoreRound(save(round)).round.kind, restoreRound(save(round)).seed], [kind, 4242], '還沒作答：同一題');
    round = grade(grade(round, false), false);
    const half = restoreRound(save(round));
    assert.deepEqual([half.round.kind, half.round.wrong, half.seed], [kind, 2, 4242], '答錯兩次：同一題、同一層提示');
    for (const ended of [grade(round, true), grade(grade(round, false), false)]) {
      const back = restoreRound(save(ended));
      assert.equal(back.seed, 0);
      for (let turn = 1; turn < 20; turn++) assert.equal(nextKind(back.round, rng(turn * 991)), kind, '補測不能換成別的題型');
    }
  }
  const won = grade({ ...newRound(1), kind: 'fix' }, true), next = restoreRound(save(won)).round;
  for (let turn = 1; turn < 20; turn++) assert.notEqual(nextKind(next, rng(turn * 991)), 'fix', '達標的題型不再出');
});

test('a damaged or older practice record still opens', () => {
  for (const saved of [undefined, {}, { done: ['fix'] }, { level: 9, done: ['nope', 'fix', 'fix'], recent: 'x', now: 3 }, { level: 1, done: [], now: { kind: 'compare', seed: 5 } }, { level: 2, done: [], now: { kind: 'fix', seed: -1, wrong: 99 } }]) {
    const { round } = restoreRound(saved);
    assert.ok([1, 2, 3].includes(round.level) && round.done.every(kind => kinds[kind]) && new Set(round.done).size === round.done.length);
    assert.ok(kindsByLevel[round.level].includes(nextKind(round, rng(3))));
  }
  assert.equal(nextKind(restoreRound({ level: 2, done: [], now: { kind: 'fix', seed: -1, wrong: 1 } }).round, rng(8)), 'fix', '種子壞掉時，題型還是留著');
});

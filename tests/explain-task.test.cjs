const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadExplain, loadRoutes, solveExplain } = require('../scripts/student-flow/solve.cjs');
const { seal } = require('../scripts/seal-explain.cjs');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const Explain = loadExplain(), routes = loadRoutes();
const keys = Object.keys(Explain.questions);

test('every lesson and Python unit has one sealed question with six different sentences', async () => {
  assert.deepEqual(keys, [7, 8].flatMap(grade => [1, 2, 3, 4, 5, 6].map(lesson => `1150${grade}0${lesson}.html`)).concat(Array.from({ length: 12 }, (_, index) => `python-${String(index + 1).padStart(2, '0')}`)));
  for (const key of keys) {
    const { q, cards, look, seal: sealed } = Explain.questions[key], answer = solveExplain(Explain.questions[key]);
    assert.match(q, /[？?]/); assert.match(sealed, /^[0-9a-f]{24}\.[0-9a-f]{64}$/);
    assert.equal(cards.length, 6); assert.equal(new Set(cards).size, 6);
    for (const card of cards) assert.ok(card.length >= 6 && card.length <= 46 && !/[。，]$/.test(card), `${key}「${card}」`);
    assert.ok(answer, `${key} 要剛好有一組答案`);
    assert.equal(await Explain.firstWrong(key, answer), -1);
    // 提示只請學生回想，不能照抄任何一句。
    assert.ok(cards.every(card => !look.includes(card)), key);
  }
});

test('the answers are not written in the site, and nothing is sent anywhere', () => {
  const source = read('explain-task.js');
  assert.doesNotMatch(source, /fetch\(|XMLHttpRequest|sendBeacon|https?:\/\/|answer:/);
  for (const page of fs.readdirSync(root).filter(file => /\.(html|js)$/.test(file))) assert.doesNotMatch(read(page), /script\.google\.com|ai-review\.js/, page);
  for (const file of ['ai-review.js', 'ai-setup.html', 'backend']) assert.ok(!fs.existsSync(path.join(root, file)), file);
});

test('the first wrong sentence is pointed out only after three different sets, and reordering gains nothing', async () => {
  const key = keys[2], answer = solveExplain(Explain.questions[key]);
  assert.equal(await Explain.firstWrong(key, [answer[1], answer[0], answer[2]]), 0);
  assert.equal(await Explain.firstWrong(key, [answer[0], answer[2], answer[1]]), 1);
  const other = [0, 1, 2, 3, 4, 5].find(card => !answer.includes(card));
  assert.equal(await Explain.firstWrong(key, [answer[0], answer[1], other]), 2);
  const { advice, restore } = Explain;
  assert.equal(advice(['0-1-2'], 1), ''); assert.equal(advice(['0-1-2', '3-4-5'], 1), '');
  assert.match(advice(['0-1-2', '3-4-5', '0-1-3'], 1), /先從「所以」這一句改起/);
  // 同樣三句一直換順序，不會換到位置提示。
  const shuffled = ['0-1-2', '0-2-1', '1-0-2', '1-2-0', '2-0-1', '2-1-0'];
  for (let count = 2; count <= 6; count++) { assert.match(advice(shuffled.slice(0, count), 1), /只換順序/); assert.doesNotMatch(advice(shuffled.slice(0, count), 1), /先從/); }
  // 試過的排法都記得，隔一組再送也不算。
  const state = restore({ picks: [0, 1, 2], missed: ['0-1-2', '3-4-5'], tries: 2 });
  assert.equal(Explain.ready(state), false); assert.match(Explain.message(state), /這個排法試過了/);
});

test('saved work is restored safely, and explanations passed before this version still count', () => {
  const { restore, settled, ready, describe } = Explain, plain = value => JSON.parse(JSON.stringify(value));
  assert.deepEqual(plain(restore(null).picks), [null, null, null]);
  assert.deepEqual(plain(restore({ picks: [2, 2, 9], passed: true, tries: -4 })), { picks: [2, null, null], passed: false, tries: 0, missed: [], note: '' });
  for (const status of ['pass', 'care', 'later']) {
    const old = restore({ status, text: '因為轉一圈都是360度，角越多每個分到越少', tries: 1 });
    assert.equal(settled(old), true); assert.match(describe(keys[2], old), /^我的說明：因為轉一圈/);
    assert.equal(settled(restore(plain(old))), true, '存檔再讀回仍然算完成');
  }
  assert.equal(settled(restore({ status: 'retry', text: '亂寫' })), false);
  assert.equal(ready(restore({ picks: [0, 1, 2] })), true);
  assert.equal(ready(restore({ picks: [0, 1, 2], missed: '0-1-2' })), false, '同一組不對的句子不用再送');
  assert.deepEqual(plain(restore({ missed: ['0-1-2', 'x', '0-1-2', '9-9-9'] }).missed), ['0-1-2']);
  const done = { ...restore({ picks: [0, 1, 2], tries: 2 }), passed: true }, text = describe(keys[0], done);
  assert.match(text, /^我的說明：因為.+，所以.+。例如：.+。（檢查 2 次通過）$/);
});

test('each exit step uses its own question', () => {
  for (const [page, steps] of Object.entries(routes)) { assert.equal(steps.at(-1).explain, page); assert.equal(steps.filter(step => step.explain).length, 1); assert.match(read(page), /<script src="explain-task\.js" defer>/); }
});

test('the sealing tool shuffles the sentences and refuses incomplete drafts', () => {
  const draft = '# 備註\n@x 為什麼？\n甲一\n甲二\n甲三\n乙一\n乙二\n乙三\n想一想\n';
  const [[key, item]] = seal(draft), answer = solveExplain(item);
  assert.equal(key, 'x'); assert.deepEqual(answer.map(index => item.cards[index]), ['甲一', '甲二', '甲三']); assert.equal(item.look, '想一想');
  assert.throws(() => seal('@x 為什麼？\n甲一\n'), /要有 3 句/);
});

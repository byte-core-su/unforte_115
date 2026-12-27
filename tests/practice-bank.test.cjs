// 進階挑戰題庫的自動驗證：答案正確、每一題都解得開、亂改不會過、變化足夠、換情境也成立。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { active } = require('../course-scenarios.js');
const blocks = require('../practice-blocks.js');
const { createQuestion, kinds, kindsByLevel, bank } = require('../practice-questions.js');
const oracle = require('./fixtures/practice-oracle.cjs');
const campus = require('./fixtures/campus-scenario.cjs');

const pages = [7, 8].flatMap(grade => [1, 2, 3, 4, 5, 6].map(lesson => `1150${grade}0${lesson}.html`));
const rng = seed => () => (seed = seed * 48271 % 2147483647) / 2147483647;
const round = value => typeof value === 'number' ? Math.round(value * 1000) / 1000 : value;
const names = Object.keys(kinds);
const samples = 20;
function each(visit) {
  for (const page of pages) for (const level of [1, 2, 3]) for (const kind of kindsByLevel[level]) visit(page, level, kind, `${page} 第 ${level} 級 ${kinds[kind].name}`);
}

test('every unit has at least two programs per level, and enough question kinds', () => {
  assert.deepEqual([1, 2, 3].map(level => kindsByLevel[level].length >= [3, 5, 6][level - 1]), [true, true, true]);
  for (const page of pages) for (const level of [1, 2, 3]) {
    const models = bank[page](active).filter(model => model.level === level);
    assert.ok(models.length >= 2, `${page} 第 ${level} 級只有 ${models.length} 支程式`);
    assert.equal(new Set(models.map(model => model.id)).size, models.length);
    for (const kind of kindsByLevel[level]) assert.ok(createQuestion(page, level, rng(11), active, kind), `${page} 第 ${level} 級沒有${kinds[kind].name}`);
  }
});

test('an independent interpreter gets the same result for every program in every question', () => {
  let compared = 0;
  each((page, level, kind, where) => {
    const random = rng(101 + level);
    for (let index = 0; index < samples; index++) {
      const { program } = createQuestion(page, level, random, active, kind);
      const versions = [program.right, ...program.lines.flatMap((line, at) => line.wrongs.map(wrong => program.right.with(at, wrong)))];
      for (const code of versions) for (const given of program.tests) {
        const mine = blocks.run(code, given), other = oracle.run(code, given), label = `${where}\n${code.join('\n')}\n${JSON.stringify(given)}`;
        assert.equal(Boolean(mine.error), Boolean(other.error), `${label}\n${mine.error}／${other.error}`);
        if (mine.error) continue;
        assert.deepEqual(mine.said.map(round), other.said.map(round), label);
        assert.deepEqual(mine.notes.map(round), other.notes.map(round), label);
        assert.deepEqual(mine.segments.map(line => line.map(value => Math.round(value * 100) / 100 + 0)), other.lines.map(line => line.map(value => Math.round(value * 100) / 100 + 0)), label);
        assert.deepEqual(Object.values(mine.lists), Object.values(other.lists), label);
        assert.deepEqual(Object.values(mine.vars).map(round), Object.values(other.vars).map(round), label);
        compared += 1;
      }
    }
  });
  assert.ok(compared > 10000, `只比對了 ${compared} 次`);
});

test('the correct program reaches the goal, and the written answer passes', () => {
  each((page, level, kind, where) => {
    const random = rng(7 + level);
    for (let index = 0; index < samples; index++) {
      const item = createQuestion(page, level, random, active, kind);
      const { program } = item;
      assert.ok(program.wanted.every(result => !result.error), `${where}：正確的程式不能出錯 ${program.right.join('/')}`);
      assert.equal(program.failing(program.right), -1, where);
      const result = item.check(item.solution);
      assert.equal(result.ok, true, `${where}：解答沒有通過\n${item.prompt}`);
      assert.ok(kind === 'compare' || result.stage, `${where}：答對後要看得到執行結果`);
      if (item.input === 'number') assert.ok(Number.isInteger(Number(item.solution)), `${where}：答案 ${item.solution} 不是整數\n${program.right.join('\n')}`);
    }
  });
});

test('one block is wrong, only one, and the goal tells it apart', () => {
  each((page, level, kind, where) => {
    if (!['debug', 'fix'].includes(kind)) return;
    const random = rng(19 + level);
    for (let index = 0; index < samples; index++) {
      const item = createQuestion(page, level, random, active, kind), { program } = item;
      if (kind === 'debug') {
        const shown = item.panels[0].cells.map(cell => cell.parts.join('')), different = shown.flatMap((text, at) => text === program.right[at].trim() ? [] : [at]);
        assert.deepEqual(different, [item.solution], where);
        const code = program.right.with(item.solution, program.right[item.solution].match(/^\s*/)[0] + shown[item.solution]);
        assert.ok(program.failing(code) >= 0, `${where}：寫錯的積木沒有影響結果`);
        for (const [at] of shown.entries()) assert.equal(item.check(String(at)).ok, at === item.solution, where);
      } else {
        const untouched = item.check({ values: item.slots, order: item.panels[0].move ? program.right.map((_, at) => at) : undefined });
        assert.equal(untouched.ok, false, `${where}：什麼都沒改就通過`);
        if (item.panels[0].move) {
          // 任意移動一格，大多數還是不對：不能靠亂按過關。
          const [from, to] = item.panels[0].move, lines = program.right.map((_, at) => at), tries = Array.from({ length: to - from }, (_, step) => lines.with(from + step, from + step + 1).with(from + step + 1, from + step));
          assert.ok(to - from >= 2, `${where}：只有兩塊積木可以移動`);
          assert.ok(tries.some(order => !item.check({ values: [], order }).ok), where);
        }
        assert.ok(item.start, `${where}：一開始要看得到目前的執行結果`);
      }
    }
  });
});

test('blank, careless and unchanged answers never pass', () => {
  each((page, level, kind, where) => {
    const random = rng(31 + level);
    for (let index = 0; index < 15; index++) {
      const item = createQuestion(page, level, random, active, kind);
      if (item.input !== 'edit') {
        assert.equal(item.check('').blank, true, where);
        if (item.input === 'number') for (const typed of ['abc', '一', '1e3', '1 2']) assert.equal(item.check(typed).blank, true, `${where}：${typed}`);
        if (item.input === 'number') assert.equal(item.check(String(Number(item.solution) + 1)).ok, false, where);
        if (item.input === 'choice') assert.equal(item.choices.filter(choice => item.check(choice).ok).length, 1, where);
        continue;
      }
      if (item.panels[0].move) continue;
      const wrong = item.solution.values.map((value, slot) => item.options[slot] ? item.options[slot].find(option => option !== value) : String(Number(value) + 1));
      assert.equal(item.check({ values: item.solution.values.map((value, slot) => slot ? value : '') }).blank, true, where);
      for (const [slot, value] of wrong.entries()) {
        const values = item.solution.values.with(slot, value), result = item.check({ values });
        if (result.ok) assert.equal(kind === 'reverse' ? 'reverse' : program(item, values), -1, `${where}：改錯卻通過`);
        assert.ok(kind !== 'reverse' || !result.ok, `${where}：答案 ${item.solution.values} 旁邊的 ${value} 也通過`);
      }
    }
  });
  function program(item, values) { return item.program.failing(item.assemble({ values })); }
});

test('any number or block a student could enter is judged without crashing', () => {
  const typed = ['0', '-1', '-20', '1', '1.5', '999', '999999', '100000'];
  each((page, level, kind, where) => {
    if (!kinds[kind].hands) return;
    const random = rng(37 + level), pick = items => items[Math.floor(random() * items.length)];
    for (let index = 0; index < 40; index++) {
      const item = createQuestion(page, level, random, active, kind), order = item.program.right.map((_, at) => at);
      if (item.panels[0].move) for (let step = 0; step < 4; step++) { const [from, to] = item.panels[0].move, at = from + Math.floor(random() * (to - from)); [order[at], order[at + 1]] = [order[at + 1], order[at]]; }
      const values = item.slots.map((_, slot) => item.options[slot] ? pick(item.options[slot]) : pick(typed));
      const result = item.check({ values, order });
      if (result.whole) { assert.ok(result.blank && values.includes('1.5'), where); continue; }
      assert.equal(typeof result.ok, 'boolean', where);
      assert.ok(result.stage, `${where}：看不到執行結果`);
      assert.doesNotMatch(result.stage + result.note, /undefined|NaN|Infinity/, `${where} ${values}\n${result.stage}`);
      if (result.ok && !item.panels[0].move && kind !== 'reverse') assert.equal(item.program.failing(item.assemble({ values })), -1, where);
    }
  });
});

// 學生看得到的全部內容：題目、積木、選項和一開始的執行結果。
const visible = item => [item.prompt, JSON.stringify(item.panels.map(panel => panel.cells.map(cell => cell.parts))), item.start, [...(item.choices || [])].sort().join(), JSON.stringify((item.options || []).map(options => options && [...options].sort()))].join('|');

test('everything needed to work out the answer is on the screen', () => {
  each((page, level, kind, where) => {
    if (!['predict', 'reverse', 'transfer'].includes(kind)) return;
    const random = rng(61 + level), seen = new Map();
    for (let index = 0; index < 60; index++) {
      const item = createQuestion(page, level, random, active, kind), { program } = item, screen = visible(item), answer = JSON.stringify(item.solution);
      // 畫面一模一樣，答案就一定要一樣。
      assert.equal(seen.get(screen) ?? answer, answer, `${where}：同樣的畫面有兩個答案\n${item.prompt}`);
      seen.set(screen, answer);
      if (kind === 'transfer') continue;
      // 沒寫在題目裡的開始資料，換成別的內容，結果也不能改變。
      const start = program.tests[0].start || {}, hidden = Object.keys(start).filter(name => ![start[name]].flat().every(value => item.prompt.includes(String(value))));
      if (!hidden.length && !program.tests[0].seed) continue;
      const other = { ...program.tests[0], seed: 4321, start: { ...start, ...Object.fromEntries(hidden.map(name => [name, Array.isArray(start[name]) ? start[name].map((_, at) => 500 + at * 7) : 77])) } };
      const say = test => { const { ask } = program.model, state = program.execute(program.right, test); return JSON.stringify(ask.of(state, program.p)); };
      if (kind === 'reverse' || item.input === 'number') assert.equal(say(other), say(program.tests[0]), `${where}：題目沒有寫出 ${hidden.join('、')} 的內容\n${item.prompt}`);
    }
  });
});

test('whole-number answers do not accept decimals, and the reminder is not a wrong answer', () => {
  let checked = 0;
  each((page, level, kind, where) => {
    const random = rng(67 + level);
    for (let index = 0; index < samples; index++) {
      const item = createQuestion(page, level, random, active, kind);
      if (item.input === 'number') {
        for (const extra of [.01, -.01, .001, .4, .5]) { const result = item.check(String(Math.round((Number(item.solution) + extra) * 1000) / 1000)); assert.ok(!result.ok && result.whole, `${where}：${item.solution} 加 ${extra} 也通過`); }
        assert.equal(item.check(`${item.solution}.0`).ok, true, where);
        checked += 1;
      }
      if (item.input !== 'edit' || item.panels[0].move) continue;
      for (const [slot, value] of item.solution.values.entries()) if (!item.options[slot]) {
        assert.ok(Number.isInteger(Number(value)), where);
        for (const extra of [.01, -.01, .4]) { const typed = String(Math.round((Number(value) + extra) * 100) / 100), result = item.check({ values: item.solution.values.with(slot, typed) }); assert.ok(!result.ok, `${where}：${value} 填成 ${typed} 也通過`); }
        checked += 1;
      }
      // 原本就在積木裡的小數，不能因為提醒而洩漏錯在哪一格。
      if (kind === 'fix') assert.ok(!item.check({ values: item.slots }).whole, where);
    }
  });
  assert.ok(checked > 500);
});

test('comparing two programs explains what differs, on which data, and why each one passes or fails', () => {
  each((page, level, kind, where) => {
    if (kind !== 'compare') return;
    const random = rng(73 + level);
    for (let index = 0; index < 60; index++) {
      const item = createQuestion(page, level, random, active, kind), text = item.explain(false), stage = item.check(item.solution).stage, label = `${where}\n${text}\n${stage}`;
      assert.match(text, /不一樣的積木：程式 A 是「.+，程式 B 是「/, label);
      // 回饋太長時，最小的手機一頁放不下；詳細的結果放在執行結果區。
      assert.ok(text.length <= 190, `${label}\n說明 ${text.length} 字`);
      const failed = item.sides.filter(side => !side.fits);
      assert.deepEqual(failed.map(side => side.name).sort().join(''), { '只有程式 A': 'B', '只有程式 B': 'A', '兩個程式都可以': '', '兩個程式都不行': 'AB' }[item.solution], label);
      // 不對的程式，寫出來的結果一定要和目標看得出差別；達成的要一模一樣。
      for (const side of item.sides) (side.fits ? assert.equal : assert.notEqual)(side.result, side.goal, label);
      for (const name of ['A', 'B']) assert.match(stage, new RegExp(`程式 ${name}：(達成目標|沒有達成)`), label);
      assert.match(stage, /目標<\/span> <strong>[^<]+/, label);
      assert.doesNotMatch(stage, /undefined|NaN|\[\[/, label);
      assert.equal(item.reviewStage(), stage, where);
    }
  });
});

test('working-backwards hints talk about what the blank really is', () => {
  const expected = [[/^總和改變 .*第 __ 項/, /項次.*內容/], [/第 __ 項|^(第幾個|項次)設為 __$/, /項次/], [/^插入 __|^替換 .*為 __$/, /內容.*不是項次/], [/^重複直到 .*第 項次 項 ＝ __/, /內容.*不是項次/], [/^重複直到/, /什麼時候停/],
    [/^重複 __/, /重複的次數/], [/[＋－×÷] __|__ [＋－×÷]/, /算式/], [/（.*__.*）/, /自訂積木/], [/^如果/, /條件/], [/設為 __$|^面向 __/, /一開始的值/], [/改變 __$|^(移動|右轉|左轉) __/, /每做一次/], [/^輸入/, /變數|門檻/]];
  const met = new Set();
  each((page, level, kind, where) => {
    if (kind !== 'reverse') return;
    const random = rng(79 + level);
    for (let index = 0; index < 60; index++) {
      const item = createQuestion(page, level, random, active, kind), cell = item.panels[0].cells.find(({ parts }) => parts.some(part => typeof part !== 'string'));
      const line = cell.parts.map(part => typeof part === 'string' ? part : '__').join(''), rule = expected.findIndex(([pattern]) => pattern.test(line)), label = `${where}\n${line}\n${item.hints.join('\n')}`;
      assert.ok(rule >= 0, label);
      met.add(rule);
      assert.match(item.hints[0], expected[rule][1], label);
      // 加減乘除只在空格真的放進算式時才提。
      assert.equal(/加的往回/.test(item.hints[0]), rule === 6, label);
      // 試填的例子要跑得出結果；填項次的題目不能問「大一點還是小一點」的數。
      assert.doesNotMatch(item.hints[2], /停不下來|「」|（空的）|才能計算|undefined|NaN/, label);
      if (/項次/.test(item.hints[0]) && !/不是項次/.test(item.hints[0])) assert.doesNotMatch(item.hints[2], /要填大一點/, label);
      const [answer] = item.solution.values;
      if (Number(answer) >= 10 && !item.prompt.includes(answer)) for (const hint of item.hints.slice(0, 2)) assert.ok(!(hint.match(/\d+(\.\d+)?/g) || []).includes(answer), `${label}\n提示直接說出 ${answer}`);
    }
  });
  assert.equal(met.size, expected.length, '每一種空格都要檢查到');
});

test('an unfinished answer says exactly which places are still open', () => {
  let menus = 0, numbers = 0;
  each((page, level, kind, where) => {
    const random = rng(83 + level);
    for (let index = 0; index < samples; index++) {
      const item = createQuestion(page, level, random, active, kind);
      if (item.input !== 'edit' || item.panels[0].move) continue;
      const full = item.solution.values;
      for (const slot of full.keys()) {
        assert.deepEqual(item.check({ values: full.with(slot, '') }).open, [slot], where);
        if (item.options[slot]) menus += 1;
        else { numbers += 1; assert.deepEqual(item.check({ values: full.with(slot, '八') }).open, [slot], where); assert.deepEqual(item.check({ values: full.with(slot, '1.7') }).open, [slot], where); }
      }
      assert.deepEqual(item.check({ values: full.map(() => '') }).open, [...full.keys()], where);
      assert.equal(item.check({ values: full }).open, undefined, where);
    }
  });
  assert.ok(menus > 50 && numbers > 50);
});

test('hints come in three layers and never give the answer away', () => {
  each((page, level, kind, where) => {
    const random = rng(43 + level);
    for (let index = 0; index < samples; index++) {
      const item = createQuestion(page, level, random, active, kind);
      assert.equal(new Set(item.hints).size, 3, where);
      const text = item.hints.join('｜').replace(/\[\[|\]\]/g, '');
      if (item.hints.some(hint => !hint || hint.length < 8)) assert.fail(`${where}：提示太短`);
      if (kind === 'debug') assert.ok(!text.includes(`「${item.program.right[item.solution].trim()}」`), `${where}：提示說出正確的積木`);
      if (kind === 'predict') assert.ok(!new RegExp(`(?<![\\d.])${String(item.solution).replace(/[.*+?^$()|[\]\\]/g, '\\$&')}(?![\\d.])。`).test(item.hints[2]) , `${where}：第三層提示就是答案\n${item.hints[2]}`);
      if (kind === 'reverse') assert.doesNotMatch(text, new RegExp(`(如果填|如果輸入|輸入) ${item.solution.values[0]}[，「 ]`), where);
      if (kind === 'compare') assert.doesNotMatch(text, /只有程式|都可以|都不行/, where);
      if (kind === 'fix') assert.doesNotMatch(text, /改成/, where);
      // 「現在」和「目標」寫得一樣時，要說清楚差在哪裡；提示不直接說角度。
      const pair = text.match(/現在的結果是「(.*?)」，目標是「(.*?)」。(.{0,8})/s);
      if (pair && pair[1] === pair[2]) assert.match(pair[3], /轉的角度/, `${where}\n${text}`);
      if (pair) assert.doesNotMatch(pair[0], /[左右]轉 \d/, where);
    }
  });
});

test('questions vary: values, answers, positions, programs and stories', () => {
  each((page, level, kind, where) => {
    const random = rng(59 + level), keys = new Set(), models = new Set(), answers = new Map(), places = new Map(), total = 150;
    for (let index = 0; index < total; index++) {
      const item = createQuestion(page, level, random, active, kind);
      keys.add(item.key);
      models.add(item.model);
      const answer = JSON.stringify(kind === 'fix' ? [item.solution, item.slots, item.panels[0].move] : item.solution);
      answers.set(answer, (answers.get(answer) || 0) + 1);
      const place = item.input === 'choice' ? item.choices.indexOf(item.solution) : item.input === 'pick' ? item.solution : item.options?.findIndex(Boolean) >= 0 ? (slot => item.options[slot].indexOf(item.solution.values[slot]))(item.options.findIndex(Boolean)) : null;
      if (place !== null) places.set(place, (places.get(place) || 0) + 1);
    }
    assert.ok(keys.size >= 20, `${where} 只有 ${keys.size} 種題目`);
    assert.ok(Math.max(...answers.values()) <= total * .5, `${where}：同一個答案太常出現 ${[...answers].sort((a, b) => b[1] - a[1])[0]}`);
    if (places.size) assert.ok(places.size > 1 && Math.max(...places.values()) <= total * .75, `${where}：答案太常在同一個位置 ${JSON.stringify([...places])}`);
  });
  // 指定避開剛做過的程式時，就換另一支。
  for (const page of pages) for (const level of [1, 2, 3]) for (const kind of kindsByLevel[level]) {
    const random = rng(71), first = createQuestion(page, level, random, active, kind);
    const others = new Set(Array.from({ length: 12 }, () => createQuestion(page, level, random, active, kind, { avoid: [first.model] }).model));
    const makers = new Set(Array.from({ length: 40 }, () => createQuestion(page, level, random, active, kind).model));
    if (makers.size > 1) assert.ok(!others.has(first.model), `${page} 第 ${level} 級 ${kinds[kind].name}：又出同一支程式`);
  }
});

test('questions read well: marks, length and no leftovers', () => {
  each((page, level, kind, where) => {
    const random = rng(83 + level);
    for (let index = 0; index < samples; index++) {
      const item = createQuestion(page, level, random, active, kind);
      const text = [item.prompt, ...item.hints, item.explain(false), item.explain(true), ...(item.choices || [])].join('\n');
      assert.doesNotMatch(text.replace(/\[\[([^\]]+)\]\]/g, '$1'), /undefined|NaN|\[\[|\]\]|\{|\}|。。|，。|null/, `${where}\n${text}`);
      assert.match(item.promptHtml, /<mark class="quiz-keyword">[^<]+<\/mark>/, where);
      assert.ok(item.prompt.length >= 12 && item.prompt.length <= 170, `${where}：題目 ${item.prompt.length} 字\n${item.prompt}`);
      for (const panel of item.panels) {
        assert.ok(panel.cells.length >= 3 && panel.cells.length <= 11, `${where}：積木 ${panel.cells.length} 塊`);
        for (const cell of panel.cells) assert.ok(cell.parts.filter(part => typeof part === 'string').join('').length <= 38, `${where}：積木文字太長 ${cell.parts.join('')}`);
      }
      if (kind === 'compare') assert.ok(item.panels[0].cells.some(cell => cell.differs), where);
      if (kind === 'transfer') assert.match(item.prompt, /^新情境：/, where);
    }
  });
});

test('another course scenario gives the same questions with its own words', () => {
  each((page, level, kind, where) => {
    const space = rng(97), school = rng(97);
    for (let index = 0; index < 12; index++) {
      const a = createQuestion(page, level, space, active, kind), b = createQuestion(page, level, school, campus, kind);
      const words = [b.prompt, ...b.hints, b.explain(false), ...b.panels.flatMap(panel => panel.cells.map(cell => cell.parts.join('')))].join('');
      assert.doesNotMatch(words, /隕石|裝備|防護門檻|補給|雷射|護盾/, `${where}：換情境後不能留下原本的用語\n${words}`);
      assert.equal(a.model, b.model, where);
      assert.ok(b.check(b.solution).ok, where);
    }
  });
});

test('endless loops and impossible values stop with a message', () => {
  assert.match(blocks.run(['當綠旗被點擊', '  重複直到 1 ＞ 2', '    移動 1 點']).error, /停不下來/);
  assert.match(blocks.run(['當綠旗被點擊', '  重複 999999999 次', '    移動 1 點']).error, /停不下來/);
  assert.match(blocks.run(['當綠旗被點擊', '  說出 5 ÷ 0']).error, /除數是 0/);
  assert.match(blocks.stage(blocks.run(['當空白鍵被按下', '  移動 1 點'])), /沒有動作/);
  assert.doesNotMatch(blocks.stage(blocks.run(['當綠旗被點擊', '  說出 「<b>」'])), /<b>/);
  assert.deepEqual(names, ['predict', 'debug', 'fix', 'reverse', 'transfer', 'compare']);
});

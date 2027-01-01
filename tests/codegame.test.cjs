const { test } = require('node:test');
const assert = require('node:assert/strict');
const levels = require('../codegame/levels.js');
const solutions = require('../scripts/student-flow/solve.cjs').gameSolutions();
const { Machine, run, countChanges } = require('../codegame/engine.js');
const { ProgressStore, emptyRecord } = require('../codegame/progress.js');

test('33 levels of our own: well-formed maps in a fixed order, and no trace of another game', () => {
    const { readdirSync, readFileSync } = require('node:fs'), { join } = require('node:path'), folder = join(__dirname, '..', 'codegame');
    assert.deepEqual([1, 2, 3, 4, 5].map(group => levels.filter(level => level.group === group).length), [8, 7, 9, 4, 5]);
    assert.equal(new Set(levels.map(level => level.id)).size, 33);
    for (const level of levels) {
        const width = level.board[0].length, goals = level.goals.map(String);
        assert.ok(level.board.every(row => row.length === width && row.every(cell => cell === null || (Number.isInteger(cell) && cell >= 0 && cell <= 5))), level.id);
        assert.ok(goals.length && new Set(goals).size === goals.length, level.id);
        for (const [row, col] of [...level.goals, [level.start.row, level.start.col]]) assert.notEqual(level.board[row]?.[col] ?? null, null, level.id);
        assert.ok([0, 1, 2, 3].includes(level.start.direction), level.id);
    }
    // 換方向、左右相反也不能和別關一樣（暖身A、B 刻意共用一座樓梯）。
    const turn = board => board[0].map((_, col) => board.map(row => row[col]).reverse());
    const shape = level => { let map = level.board.map((row, r) => row.map((cell, c) => `${cell}${level.goals.some(([a, b]) => a === r && b === c) ? '*' : ''}`)); const all = []; for (let i = 0; i < 8; i++) { all.push(JSON.stringify(map)); map = turn(map); if (i === 3) map = map.map(row => [...row].reverse()); } return all.sort()[0]; };
    const maps = levels.filter(level => level.group < 4 && level.id !== '暖身B').map(shape);
    assert.equal(new Set(maps).size, maps.length);
    for (const file of readdirSync(folder)) { assert.doesNotMatch(file, /light-?bot/i); assert.doesNotMatch(readFileSync(join(folder, file), 'utf8'), /light-?bot|code hour|原版/i, file); }
});

for (const level of levels) test(`${level.id}: independent witness solves the level within its instruction capacity`, () => {
    const result = run(level, solutions[level.id]);
    assert.equal(result.status, 'won');
    assert.deepEqual(new Set(result.lit), new Set(level.goals.map(([r, c]) => `${r},${c}`)));
    assert.ok(result.steps < 100);
});

const custom = (board, goals = [[0, board[0].length - 1]]) => ({ board, goals, start: { row: 0, col: 0, direction: 0 }, capacity: { main: 12, p1: 8, p2: 8 }, commands: ['forward', 'jump', 'left', 'right', 'light', 'p1', 'p2'] });
test('height and hole rules: blocked movement continues, equal-height jumping is blocked', () => {
    const machine = new Machine(custom([[0, 1, 1, null]]), { main: ['forward', 'jump', 'jump', 'forward', 'forward', 'light'] });
    assert.equal(machine.step().last.blocked, true);
    assert.equal(machine.step().robot.col, 1);
    assert.equal(machine.step().last.blocked, true);
    assert.equal(machine.step().robot.col, 2);
    assert.equal(machine.step().last.blocked, true);
    assert.equal(machine.step().status, 'running');
    assert.equal(machine.step().status, 'ended');
    assert.equal(run(custom([[3, 0]]), { main: ['jump', 'light'] }).status, 'won');
    assert.equal(run(custom([[0, 2]]), { main: ['jump', 'light'] }).lit.length, 0);
});
test('light toggles off and completion stops at the final light', () => {
    const machine = new Machine(custom([[0, 0]], [[0, 0], [0, 1]]), { main: ['light', 'light', 'light', 'forward', 'light', 'light'] });
    assert.equal(machine.step().lit.length, 1); assert.equal(machine.step().lit.length, 0);
    machine.step(); machine.step(); assert.equal(machine.step().status, 'won');
    assert.equal(machine.step().steps, 5); assert.equal(machine.snapshot().lit.length, 2);
});
test('nested calls return, empty calls return, and recursive loops are bounded', () => {
    assert.equal(run(custom([[0, 0]]), { main: ['p1', 'light'], p1: ['p2'], p2: ['forward'] }).status, 'won');
    assert.equal(run(custom([[0, 0]]), { main: ['p1', 'forward', 'light'] }).status, 'won');
    const machine = new Machine(custom([[0, 0]]), { main: ['p1'], p1: ['p1'] });
    machine.step(); machine.step();
    assert.equal(machine.status, 'limit'); assert.equal(machine.steps, 2);
    assert.equal(run(custom([[0, 0]]), { main: ['p1'], p1: ['p1', 'right'] }).steps, 2);
});
test('endless loops stop as soon as the same state comes back; finished procedures are not mistaken for loops', () => {
    const line = custom([[0, 0, 0, 0]], [[0, 0], [0, 3]]);
    const stuck = run(line, { main: ['p1'], p1: ['forward', 'p1'] });
    assert.equal(stuck.status, 'limit'); assert.ok(stuck.steps <= 10); assert.deepEqual(stuck.last.command, 'p1');
    assert.ok(run(line, { main: ['p1'], p1: ['light', 'p2'], p2: ['right', 'p1'] }).steps < 60);
    // 同一個程序做完、回來再叫一次，狀態相同也不算無窮迴圈。
    assert.equal(run(line, { main: ['p1', 'p1', 'p1', 'light'], p1: ['left', 'right'] }).status, 'ended');
    assert.equal(run(line, { main: ['p1', 'p1'], p1: ['p2', 'p2'], p2: ['left', 'right'] }).status, 'ended');
});
test('early loop detection agrees with a plain interpreter on random programs', () => {
    const { Machine: M } = require('../codegame/engine.js');
    class Plain extends M { repeats() { return false; } }
    let seed = 7; const random = size => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % size; };
    let looped = 0;
    for (let round = 0; round < 4000; round++) {
        const level = levels[random(levels.length)], pick = section => Array.from({ length: random(level.capacity[section] + 1) }, () => level.commands[random(level.commands.length)]);
        const programs = { main: pick('main'), p1: pick('p1'), p2: pick('p2') }, fast = run(level, programs), plain = new Plain(level, programs, { limit: 2000 });
        do plain.step(); while (plain.status === 'running');
        assert.equal(fast.status, plain.status, `${level.id} ${JSON.stringify(programs)}`);
        if (fast.status === 'limit') { looped++; assert.ok(fast.steps < 2000); } else assert.equal(fast.steps, plain.steps);
    }
    assert.ok(looped > 100);
});
test('rejects unavailable commands and over-capacity programs', () => {
    assert.throws(() => new Machine(levels[0], { main: ['jump'] }), TypeError);
    assert.throws(() => new Machine(levels[0], { main: Array(6).fill('forward') }), RangeError);
});
function memoryStorage() { const values = new Map(); return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }; }
test('student/class records and drafts survive a fresh store without leaking to another student', () => {
    const storage = memoryStorage(), store = new ProgressStore(storage, levels), student = { className: 'A', studentId: '01' };
    const record = emptyRecord(); record.currentLevel = '3-6'; record.levels['1-1'] = { programs: solutions['1-1'], completed: true, attempts: 2, fails: 0, elapsedMs: 4500, bestCommands: 3, bestProgram: solutions['1-1'], completedAt: '2026-10-09T01:00:00Z', lastRun: { status: 'won', steps: 3 } };
    assert.equal(store.save(student, record), true);
    assert.deepEqual(new ProgressStore(storage, levels).load({ ...student, name: '改名' }), record);
    assert.deepEqual(store.load({ ...student, studentId: '02' }), emptyRecord());
    assert.deepEqual(store.load({ ...student, className: 'B' }), emptyRecord());
});
test('malformed saved commands are sanitized and storage failures remain usable', () => {
    const storage = memoryStorage(), store = new ProgressStore(storage, levels), student = { className: 'A', studentId: '01' };
    const record = emptyRecord(); record.levels['1-1'] = { programs: { main: ['jump', 'forward', 'light', 'p1'], p1: ['forward'] }, attempts: -2, elapsedMs: NaN, lastRun: { status: 'won', steps: -1 } };
    store.save(student, record); const loaded = store.load(student).levels['1-1'];
    assert.deepEqual(loaded.programs, { main: ['forward', 'light'], p1: [], p2: [] }); assert.equal(loaded.attempts, 0); assert.equal(loaded.lastRun, null);
    const unavailable = new ProgressStore({ getItem() { throw Error('denied'); }, setItem() { throw Error('quota'); } }, levels);
    assert.deepEqual(unavailable.load(student), emptyRecord()); assert.equal(unavailable.available, false); assert.equal(unavailable.save(student, emptyRecord()), false);
});

test('every level has a reachable bonus target, room to spare and two hints that do not list the answer', () => {
    const { guides } = require('../codegame/guides.js');
    const names = { forward: '前進', left: '左轉', right: '右轉', jump: '跳躍', light: '點燈' };
    assert.deepEqual(Object.keys(guides), levels.map(level => level.id));
    for (const level of levels) {
        const { par, hints } = guides[level.id], best = solutions[level.id];
        assert.equal(run(level, best).status, 'won');
        assert.equal(Object.values(best).flat().length, par, `${level.id} 加分星門檻`);
        if (level.group === 1 && level.id !== '1-1') assert.ok(level.capacity.main >= par + 2, `${level.id} 要留多走兩步的空間`);
        assert.equal(hints.length, 2);
        for (const hint of hints) assert.ok(Object.values(names).filter(name => hint.includes(name)).length <= 1, `${level.id} 的提示不能列出整串動作`);
    }
});

test('warm-up levels sit before the jumps and each adds one new idea', () => {
    const ids = levels.map(level => level.id), at = id => levels.find(level => level.id === id);
    assert.deepEqual(ids.slice(13, 24), ['2-6', '暖身A', '暖身B', '3-1', '3-2', '暖身C', '3-3', '3-4', '暖身D', '3-5', '3-6']);
    assert.deepEqual(at('暖身A').board, at('暖身B').board);
    assert.deepEqual(at('暖身A').goals, at('暖身B').goals);
    // 上一關的程式不能原封不動過下一關，一定要再想一步。
    assert.throws(() => run(at('暖身B'), solutions['暖身A']), RangeError);
    assert.notEqual(run(at('暖身B'), { main: ['p1'], p1: solutions['暖身A'].p1, p2: [] }).status, 'won');
    // 暖身D 只用一個程序做不到，才需要 P2。
    const moves = ['forward', 'left', 'right', 'light'];
    for (let length = 1; length <= 7; length++) for (let code = 0; code < 4 ** length; code++) {
        const p1 = Array.from({ length }, (_, index) => moves[Math.floor(code / 4 ** index) % 4]);
        if (run(at('暖身D'), { main: ['p1'], p1: [...p1, 'p1'], p2: [] }, { limit: 120 }).status === 'won') assert.fail(`暖身D 只用 P1 就過關：${p1}`);
    }
});

test('debug levels start broken, need exactly the stated number of fixes, and stay within the limit', () => {
    const debug = levels.filter(level => level.fixes);
    assert.deepEqual(debug.map(level => level.id), ['4-1', '4-2', '4-3', '4-4']);
    const edits = (level, programs) => ['main', 'p1', 'p2'].flatMap(section => {
        const list = programs[section], next = [], put = value => next.push({ ...programs, [section]: value });
        for (let i = 0; i <= list.length; i++) {
            if (i < list.length) { put(list.toSpliced(i, 1)); for (const command of level.commands) put(list.with(i, command)); }
            if (i + 1 < list.length) put(list.toSpliced(i, 2, list[i + 1], list[i]));
            if (list.length < level.capacity[section]) for (const command of level.commands) put(list.toSpliced(i, 0, command));
        }
        return next;
    });
    for (const level of debug) {
        assert.notEqual(run(level, level.broken).status, 'won', `${level.id} 一開始不能就過關`);
        assert.equal(countChanges(level.broken, solutions[level.id]), level.fixes.star, level.id);
        assert.ok(level.fixes.max > level.fixes.star, `${level.id} 要多留一次修改`);
        if (level.fixes.star > 1) for (const one of edits(level, level.broken)) assert.notEqual(run(level, one, { limit: 300 }).status, 'won', `${level.id} 只改一處不能過關`);
    }
    // 換掉、多放、少放、相鄰對調都算一處。
    const base = { main: ['forward', 'light', 'left'], p1: [], p2: [] };
    for (const [main, count] of [[['forward', 'light', 'left'], 0], [['forward', 'light', 'right'], 1], [['forward', 'left'], 1], [['forward', 'light', 'light', 'left'], 1], [['light', 'forward', 'left'], 1], [['jump'], 3], [[], 3]]) assert.equal(countChanges(base, { main, p1: [], p2: [] }), count, main.join());
});

test('a condition card guards only the next card; stacked conditions are skipped together', () => {
    const road = { ...custom([[0, 0, 0]], [[0, 2]]), marks: { green: [[0, 1]], purple: [] } };
    road.commands = [...road.commands, 'ifgreen', 'ifpurple'];
    const steps = main => { const machine = new Machine(road, { main }); const seen = []; do { machine.step(); if (machine.last) seen.push(machine.last.command); } while (machine.status === 'running'); return seen; };
    assert.deepEqual(steps(['ifgreen', 'forward', 'left']), ['ifgreen', 'left']);
    assert.deepEqual(steps(['forward', 'ifgreen', 'left', 'right']), ['forward', 'ifgreen', 'left', 'right']);
    assert.deepEqual(steps(['forward', 'ifpurple', 'ifgreen', 'left', 'right']), ['forward', 'ifpurple', 'right']);
    assert.deepEqual(steps(['forward', 'ifgreen', 'ifpurple', 'left', 'right']), ['forward', 'ifgreen', 'ifpurple', 'right']);
    assert.deepEqual(steps(['ifgreen']), ['ifgreen'], '後面沒有圖卡也不會出錯');
});

test('condition levels are only won when a condition card really decided something', () => {
    // 這兩組不用「如果」也能碰巧亮完所有燈，不能算過關。
    for (const [id, programs] of [['5-4', { main: ['p1'], p1: ['forward', 'forward', 'p2', 'p2', 'left', 'p1'], p2: ['forward', 'forward', 'left', 'forward', 'light'] }], ['5-5', { main: ['p1'], p1: ['forward', 'forward', 'light', 'p2', 'p2', 'left', 'p1'], p2: ['right', 'forward', 'right', 'forward', 'left', 'forward', 'forward'] }]]) {
        const level = levels.find(item => item.id === id), result = run(level, programs);
        assert.equal(result.lit.length, level.goals.length, id); assert.equal(result.status, 'ended', id); assert.equal(result.last.needsCondition, true);
        // 放了「如果」但從來沒成立過，也不算用到。
        const idle = { ...programs, main: ['p1'], p1: ['ifgreen', 'forward', ...programs.p1.slice(1)] };
        if (idle.p1.length <= level.capacity.p1) assert.notEqual(run(level, idle).status, 'won');
    }
    for (const [id, longest] of [['5-1', 6], ['5-2', 5], ['5-3', 6]]) {
        const level = levels.find(item => item.id === id), moves = level.commands.filter(command => !command.startsWith('if') && command !== 'p1'), p2 = solutions[id].p2;
        for (let length = 1; length <= longest; length++) for (let code = 0; code < moves.length ** length; code++) {
            const p1 = Array.from({ length }, (_, index) => moves[Math.floor(code / moves.length ** index) % moves.length]);
            if (run(level, { main: ['p1'], p1: [...p1, 'p1'].slice(0, level.capacity.p1), p2 }, { limit: 150 }).status === 'won') assert.fail(`${id} 不用「如果」就過關：${p1}`);
        }
    }
    // 有顏色的格子不會同時是藍色目標，記號才不會混在一起。
    for (const level of levels.filter(item => item.marks)) for (const [row, col] of Object.values(level.marks).flat()) {
        assert.notEqual(level.board[row][col], null); assert.ok(!level.goals.some(([r, c]) => r === row && c === col), level.id);
    }
});

test('the number of fixes is saved for debug levels and damaged values are dropped', () => {
    const storage = memoryStorage(), store = new ProgressStore(storage, levels), student = { className: 'A', studentId: '01' }, record = emptyRecord();
    record.levels['4-1'] = { programs: solutions['4-1'], completed: true, bestCommands: 7, bestChanges: 1 };
    store.save(student, record); assert.equal(store.load(student).levels['4-1'].bestChanges, 1);
    record.levels['4-1'].bestChanges = 99; store.save(student, record); assert.equal(store.load(student).levels['4-1'].bestChanges, null);
});

test('levels that were open before the warm-ups were added stay open', () => {
    const data = new Map(), storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
    const store = new ProgressStore(storage, levels), student = { className: '701', studentId: '1' };
    const old = { version: 1, currentLevel: '3-3', demos: ['2-1', '3-1'], levels: Object.fromEntries(['2-6', '3-1', '3-2'].map(id => [id, { completed: true }])) };
    store.save(student, old);
    const loaded = store.load(student);
    assert.deepEqual(loaded.opened, ['3-1', '3-3']);
    assert.deepEqual(loaded.demos, ['2-1', '暖身B']);
    assert.equal(loaded.currentLevel, '3-3');
    // 新學生的紀錄不會因為過了 3-2 就跳過暖身C。
    const fresh = emptyRecord(); fresh.levels = { '3-2': { completed: true } }; store.save(student, fresh);
    assert.deepEqual(store.load(student).opened, []);
});

test('concept demos finish on their own boards and do not solve the level', () => {
    const { demos } = require('../codegame/guides.js');
    assert.deepEqual(Object.keys(demos), ['2-1', '2-4', '暖身B', '5-1', '5-4']);
    for (const [id, demo] of Object.entries(demos)) {
        const machine = new Machine(demo, demo.programs);
        do machine.step(); while (machine.status === 'running');
        assert.equal(machine.status, 'won', id);
        assert.ok(machine.steps <= 15, id);
        const level = levels.find(item => item.id === id), fits = ['main', 'p1', 'p2'].every(section => demo.programs[section].length <= level.capacity[section]);
        assert.ok(!fits || run(level, demo.programs, { limit: 500 }).status !== 'won', `${id} 的示範不能直接照抄過關`);
    }
});

test('failed tries and seen demos survive reload; damaged values are dropped', () => {
    const data = new Map(), storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
    const store = new ProgressStore(storage, levels), student = { className: '701', studentId: '1' }, record = emptyRecord();
    record.demos.push('2-1', 'bad');
    record.levels['1-1'] = { programs: { main: [], p1: [], p2: [] }, attempts: 2, fails: 2 };
    store.save(student, record);
    assert.deepEqual(store.load(student).demos, ['2-1']);
    assert.equal(store.load(student).levels['1-1'].fails, 2);
});

test('maps redrawn: old records keep the finished mark but drop programs and counts made for the old maps', () => {
    const data = new Map(), storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
    const store = new ProgressStore(storage, levels), student = { className: '701', studentId: '1' };
    const done = id => ({ programs: solutions[id], completed: true, attempts: 3, bestCommands: 7, bestProgram: solutions[id], completedAt: '2026-12-20T01:00:00Z', lastRun: { status: 'won', steps: 9 } });
    store.save(student, { version: 1, currentLevel: '2-1', levels: { '1-3': done('1-3'), '暖身A': done('暖身A'), '4-1': done('4-1') } });
    const { levels: kept, maps } = store.load(student);
    assert.equal(maps, 2);
    assert.equal(kept['1-3'].completed, true); assert.equal(kept['1-3'].attempts, 3); assert.equal(kept['1-3'].completedAt, '2026-12-20T01:00:00Z');
    assert.deepEqual(kept['1-3'].programs, { main: [], p1: [], p2: [] });
    assert.deepEqual([kept['1-3'].bestCommands, kept['1-3'].bestProgram, kept['1-3'].lastRun], [null, null, null]);
    assert.equal(kept['暖身A'].bestCommands, 7); assert.equal(kept['4-1'].bestCommands, 7);
    // 換過以後再存，就照新地圖的紀錄保留。
    const now = store.load(student); now.levels['1-3'] = { ...kept['1-3'], ...done('1-3'), bestCommands: 5 }; store.save(student, now);
    assert.equal(store.load(student).levels['1-3'].bestCommands, 5);
});

test('written out step by step, the procedure and loop levels do not fit in the main program', () => {
    for (const level of levels.filter(item => item.group === 2 || item.group === 3)) {
        const machine = new Machine(level, solutions[level.id]); let moves = 0;
        do { machine.step(); if (!['p1', 'p2'].includes(machine.last.command)) moves++; } while (machine.status === 'running');
        assert.equal(machine.status, 'won'); assert.ok(moves > level.capacity.main, level.id);
        if (level.group === 3) assert.equal(level.capacity.main, 1, level.id);
    }
});

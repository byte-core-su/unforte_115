const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const window = {};
for (const file of ['block-program-tasks.js', 'block-studio.js', 'block-program.js']) {
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), { window, AbortController });
}
const execute = (task, program, input, operands = task.addition?.solution) =>
  window.BlockProgram.execute(task, program, input, task.variables, task.branch?.solution, operands);
const compare = (task, program, operands = task.addition?.solution) =>
  window.BlockProgram.compare(task, program, task.variables, task.branch?.solution, operands);
const keys = {
  '1150701.html': ['flag','move'], '1150702.html': ['readN','reset','loop','calculate','branch','report'],
  '1150703.html': ['readEdges','calculateAngle','pen','draw'], '1150704.html': ['start','update','draw'],
  '1150705.html': ['readEdges','readCopies','pen','draw'], '1150706.html': ['readEdges','readCopies','readWidth','draw','report'],
  '1150801.html': ['start','compare','report'], '1150802.html': ['notes','play'],
  '1150803.html': ['reset','sum','guard','average'], '1150804.html': ['setup','pick','add','remove'],
  '1150805.html': ['copy','sort','report'], '1150806.html': ['inventory','shuffle','deal','duel']
};
test('all lesson programs run their cases and each required block matters', () => {
  for (const [file, program] of Object.entries(keys)) {
    const task = window.BlockProgramTasks[file];
    for (const { name, values } of task.cases) {
      assert.equal(execute(task, program, values).passed, true, file + ' ' + name);
    }
    for (const block of program) {
      const incomplete = program.filter(id => id !== block);
      assert.ok(task.cases.some(({ values }) => !execute(task, incomplete, values).passed),
        file + ' missing ' + block);
    }
  }
});

test('every free assembly uses its own placed blocks to execute preset cases', () => {
  for (const [id, config] of Object.entries({ ...window.BlockProgramTasks, ...window.BlockProgramPractice })) {
    const { task, draft } = config.assembly(config, { blocks: config.goal, variables: config.variables });
    assert.equal(task.freeAssembly, true, id);
    let rejectsEmptyBodies = false;
    for (const { values } of task.cases) {
      const operands = id === 'polygon-fixed-block-program' ? [values.edges, values.angle] : task.values?.solution || task.addition?.solution;
      const run = (blocks = task.goal, parents = task.goalParents) => window.BlockProgram.execute(
        task, blocks, values, task.variables, task.branch?.solution, operands, parents);
      assert.equal(run().passed, true, id);
      if (task.procedures?.length) {
        // Older drafts retain their main program but never silently create a definition.
        assert.ok(draft.blocks.every(block => !task.blocks[block].define));
        assert.match(run(draft.blocks, draft.parents).error, /先建立函式/);
      } else assert.equal(run(draft.blocks, draft.parents).passed, true, id + ' upgraded draft');
      if (!run(task.goal, {}).passed) rejectsEmptyBodies = true;
      assert.ok(!run([]).passed, id + ' empty workspace');
    }
    if (Object.keys(task.goalParents).length) assert.ok(rejectsEmptyBodies, id + ' control bodies must matter');
  }
});

test('the three custom-block lessons require student-built definitions, calls and real body execution', () => {
  const { execute } = window.BlockProgram;
  for (const [page, count] of [['1150705.html', 1], ['1150706.html', 1], ['1150806.html', 4]]) {
    const config = window.BlockProgramTasks[page];
    const { task } = config.assembly(config);
    assert.equal(task.procedures.length, count);
    assert.ok(task.learningGoal && task.expectedOutcome && task.debugHint);
    const run = (program, parents, input = task.cases[0].values) => execute(task, program, input, task.variables, undefined, undefined, parents);
    for (const { values } of task.cases) assert.equal(run(task.goal, task.goalParents, values).passed, true, page);
    for (const item of task.procedures) {
      assert.ok(task.blocks[item.id].define);
      assert.equal(task.blocks[item.call].definition, item.id);
      assert.match(run(task.goal.filter(id => id !== item.id), task.goalParents).error, /先建立函式/);
      assert.match(run(task.goal.filter(id => id !== item.call), task.goalParents).error, /尚未呼叫/);
      assert.match(run(task.goal.filter(id => id !== item.body[0]), task.goalParents).error, /工作還不完整/);
      const wrong = { ...task.goalParents };
      delete wrong[item.body[0]];
      assert.match(run(task.goal, wrong).error, /工作還不完整/);
    }
    if (page === '1150705.html') {
      const bad = { ...task.goalParents, polygonTurn: 'define-single' };
      assert.ok(!run(task.goal, bad).passed, 'rotating outside inner loop must change the path');
    }
    if (page === '1150706.html') {
      const bad = { ...task.goalParents, defenseRotate: 'repeatEdges' };
      assert.ok(!run(task.goal, bad).passed, 'incorrect nested loop must change defense geometry');
    }
    if (page === '1150806.html') {
      const wrong = Array.from(task.goal);
      const a = wrong.indexOf('checkStock'), b = wrong.indexOf('assignTeams');
      [wrong[a], wrong[b]] = [wrong[b], wrong[a]];
      // A faulty order might still stop in an insufficient case; no partial allocation is allowed.
      const result = run(wrong, task.goalParents, task.cases[1].values);
      assert.ok(!result.passed || (!result.team && !result.enemy));
    }
  }
});

test('fixed polygons need two correct literal values before the general program computes its turn from the edge count', () => {
  const fixedConfig = window.BlockProgramPractice['polygon-fixed-block-program'];
  const { task: fixed } = fixedConfig.assembly(fixedConfig);
  assert.equal(fixed.variables, undefined);
  assert.equal(fixed.toolbar.compare, false);
  assert.equal(fixed.toolbar.requiredRuns, 2);
  const draw = (testCase, operands) => window.BlockProgram.execute(fixed, fixed.goal, testCase.values, [], undefined, operands, fixed.goalParents);
  assert.equal(draw(fixed.cases[0], [3, 120]).passed, true);
  assert.equal(draw(fixed.cases[0], [4, 90]).passed, false);
  assert.equal(draw(fixed.cases[1], [3, 120]).passed, false);
  assert.equal(draw(fixed.cases[1], [5, 144]).passed, false);
  assert.equal(draw(fixed.cases[1], [5, 72]).passed, true);

  const genericConfig = window.BlockProgramTasks['1150703.html'];
  const { task, draft } = genericConfig.assembly(genericConfig, {
    blocks: ['readEdges', 'readAngle', 'pen', 'draw', 'side', 'corner'], parents: { side: 'draw', corner: 'draw' },
    variables: ['邊數', '每次轉角']
  });
  assert.deepEqual(Array.from(task.fields, field => field.key), ['edges']);
  assert.deepEqual(Array.from(draft.blocks), Array.from(task.goal));
  for (const edges of [3, 5, 7, 11, 12]) {
    const result = window.BlockProgram.execute(task, draft.blocks, { edges }, draft.variables, undefined, undefined, draft.parents);
    assert.equal(result.angle, 360 / edges);
    assert.equal(result.passed, true);
  }
});

test('spiral executes the values placed in the slots and compares the path as well as the lengths', () => {
  const config = window.BlockProgramTasks['1150704.html'];
  const { task } = config.assembly(config);
  const { execute, compare } = window.BlockProgram;
  const { values: input } = task.cases[1];
  const solution = Array.from(task.values.solution);
  const run = operands => execute(task, task.goal, input, task.variables, undefined, operands, task.goalParents);
  const correct = run(solution);
  assert.equal(correct.passed, true);
  assert.deepEqual(Array.from(correct.rows, row => row[1]).slice(0, 3), [20, 35, 50]);
  assert.match(run([null, ...solution.slice(1)]).error, /設為的值.*空格/);

  const swapped = run(['growth', 'eight', 'start', 'length', 'ninety']);
  assert.equal(swapped.error, undefined);
  assert.equal(swapped.passed, false);
  assert.deepEqual(Array.from(swapped.rows, row => row[1]).slice(0, 3), [20, 25, 30]);
  const wrongTurn = run([...solution.slice(0, 4), 'zero']);
  assert.equal(wrongTurn.error, undefined);
  assert.equal(wrongTurn.rows.length, 8);
  assert.equal(wrongTurn.points.at(-1)[1], 0);
  assert.equal(wrongTurn.passed, false);
  const wrongCount = run(['start', 'growth', ...solution.slice(2)]);
  assert.equal(wrongCount.rows.length, 15);
  assert.equal(wrongCount.passed, false);

  const { results } = compare(task, task.goal, task.variables, undefined, ['zero', ...solution.slice(1)], task.goalParents);
  assert.deepEqual(Array.from(results, ({ result }) => result.passed), [true, false]);

  const edited = run([0, 3, 2.5, 'length', -45]);
  assert.equal(edited.error, undefined);
  assert.deepEqual(Array.from(edited.rows, row => row[1]), [2.5, 5, 7.5]);
  assert.equal(edited.heading, -3 * Math.PI / 4);
  assert.equal(edited.passed, false);
  assert.match(run(['start', 2.5, 'growth', 'length', 90]).error, /重複次數.*整數/);
  assert.match(run([Infinity, 8, 'growth', 'length', 90]).error, /設為的值.*空格/);
  const typedSolution = compare(task, task.goal, task.variables, undefined,
    ['start', 8, 'growth', 'length', 90], task.goalParents);
  assert.equal(typedSolution.sameOrder, true);
  assert.ok(typedSolution.results.every(({ result }) => result.passed));
});

test('spiral keeps the arrangement from an older draft and leaves the new value slots to fill', () => {
  const config = window.BlockProgramTasks['1150704.html'];
  const { task, draft } = config.assembly(config, {
    blocks: ['start', 'repeatBlock', 'draw', 'update'],
    parents: { draw: 'repeatBlock', update: 'repeatBlock' },
    variables: ['長度']
  });
  assert.deepEqual(Array.from(draft.blocks), ['pen', 'start', 'repeatBlock', 'draw', 'corner', 'update']);
  assert.equal(draft.parents.corner, 'repeatBlock');
  assert.equal(draft.operands, undefined);
  const result = window.BlockProgram.execute(task, draft.blocks, task.cases[0].values, draft.variables,
    undefined, task.values.solution, draft.parents);
  assert.equal(result.rows[0][1], 0);
});

test('standalone sequence reads both numbers, then calculates and displays the average', () => {
  const task = window.BlockProgramPractice['seq-block-program'];
  assert.deepEqual(Array.from(task.cases, ({ values }) => execute(task, task.goal, values).text), ['平均數是 19', '平均數是 12.5']);
  assert.ok(compare(task, ['readB', 'readA', 'calculate', 'report']).results.every(({ result }) => result.passed));
  for (const program of [['readA', 'calculate', 'readB', 'report'], ['readA', 'readB', 'report', 'calculate'], ['readA', 'readB', 'calculate']]) {
    assert.ok(compare(task, program).results.every(({ result }) => !result.passed));
  }
  assert.equal(execute(task, task.goal, { a: 0, b: 77 }).text, '平均數是 38.5');
  const reversed = execute(task, ['readB', 'readA', 'calculate', 'report'], { a: 0, b: 77 });
  assert.deepEqual(Array.from(reversed.inputReads, ({ label, value }) => [label, value]), [['B', 77], ['A', 0]]);
});

test('standalone branch, loop and shuffle execute correctly and need every block', () => {
  const [branch, loop, shuffle] = ['sel', 'rep', 'shuffle'].map(id => window.BlockProgramPractice[id + '-block-program']);
  for (const task of [branch, loop, shuffle]) {
    assert.ok(compare(task, task.goal).results.every(({ result }) => result.passed));
    for (const block of task.goal) {
      const incomplete = task.goal.filter(id => id !== block);
      assert.ok(compare(task, incomplete).results.every(({ result }) => !result.passed), block);
    }
  }
  assert.deepEqual(Array.from(branch.cases, ({ values }) => execute(branch, branch.goal, values).text),
    ['總分 60｜及格', '總分 59｜未及格']);
  assert.equal(execute(loop, loop.goal, { n: 4 }).text, '1 加到 4 的總和是 10');
  assert.deepEqual(Array.from(execute(loop, loop.goal, { n: 4 }).rows, row => row[1]), [1, 3, 6, 10]);
  for (const { values } of shuffle.cases) {
    const before = [...values.data];
    const result = execute(shuffle, shuffle.goal, values);
    assert.deepEqual(Array.from(result.shuffled).sort(), [...before].sort());
    assert.deepEqual(Array.from(values.data), before);
    assert.equal(result.source.length, 0);
    assert.equal(result.rows.length, before.length);
  }
  assert.ok(compare(shuffle, ['setup', 'pick', 'remove', 'add']).results.every(({ result }) => !result.passed));
});

test('comparison reports every case, missing blocks, and valid alternative orders', () => {
  for (const [file, program] of Object.entries(keys)) {
    const task = window.BlockProgramTasks[file];
    assert.deepEqual(Array.from(task.goal), program, file);
    assert.ok(Object.values(task.blocks).every(block => block.view?.length >= 3), file);
    assert.ok(compare(task, program).results.every(({ result }) => result.passed), file);
  }
  const spiral = window.BlockProgramTasks['1150704.html'];
  const alternative = compare(spiral, ['start', 'draw', 'update']);
  assert.equal(alternative.sameOrder, false);
  assert.ok(alternative.results.every(({ result }) => result.passed));

  const statistics = window.BlockProgramTasks['1150803.html'];
  const misplaced = compare(statistics, ['reset', 'sum', 'average', 'guard']);
  assert.equal(misplaced.sameOrder, false);
  assert.equal(misplaced.results[0].result.passed, true);
  assert.match(misplaced.results[2].result.error, /除以 0/);
  assert.deepEqual(Array.from(compare(statistics, ['reset', 'sum', 'average']).missing), ['guard']);
});

test('both grade seven conditional programs evaluate the result blocks placed by the learner', () => {
  const selection = window.BlockProgramPractice['sel-block-program'];
  const combined = window.BlockProgramTasks['1150702.html'];
  for (const [task, swappedOutcomes] of [[selection, ['未及格', '及格']], [combined, ['達標', '未達標']]]) {
    const check = choices => window.BlockProgram.compare(task, task.goal, task.variables, choices, task.addition?.solution);
    for (const choices of [undefined, [null, null], ['qualified', null], ['qualified', 'qualified']]) {
      const incomplete = check(choices);
      assert.equal(incomplete.sameOrder, false);
      assert.ok(incomplete.results.every(({ result }) => /各放入一塊/.test(result.error)));
    }
    const swapped = check(['unqualified', 'qualified']);
    assert.equal(swapped.sameOrder, false);
    assert.deepEqual(Array.from(swapped.results, ({ result }) => result.passed), [false, false]);
    assert.deepEqual(Array.from(swapped.results, ({ result }) => result.text.split('｜').at(-1)), swappedOutcomes);
    assert.ok(check(task.branch.solution).results.every(({ result }) => result.passed));
  }
});

test('grades and defense settings are read separately before they are used', () => {
  const selection = window.BlockProgramPractice['sel-block-program'];
  const defense = window.BlockProgramTasks['1150706.html'];
  for (const [task, values, expected] of [
    [selection, { hw: 0, test: 100, daily: 95 }, '總分 59｜未及格'],
    [defense, { edges: 5, copies: 2, width: 8 }, /消耗量 16$/]
  ]) {
    const reads = task.goal.slice(0, 3);
    assert.equal(new Set(reads.flatMap(id => task.blocks[id].variables)).size, 3);
    const result = execute(task, task.goal, values);
    assert.equal(result.passed, true);
    assert.equal(typeof expected === 'string' ? result.text === expected : expected.test(result.text), true);
    assert.deepEqual(Array.from(result.inputReads, ({ label, value }) => [label, value]),
      Array.from(task.fields, ({ key, label }) => [label, values[key]]));
    for (const missing of reads) {
      assert.match(execute(task, task.goal.filter(id => id !== missing), values).error, /先分別讀取/);
    }
  }
});

test('combined program uses the sum of 1 through N to determine both outcomes', () => {
  const task = window.BlockProgramTasks['1150702.html'];
  const run = n => execute(task, task.goal, { n });
  assert.deepEqual(Array.from(task.fields, field => field.key), ['n']);
  assert.equal(run(1).text, '1 加到 1 的總和 1｜平均 1｜未達標');
  assert.equal(run(4).text, '1 加到 4 的總和 10｜平均 2.5｜未達標');
  assert.equal(run(5).text, '1 加到 5 的總和 15｜平均 3｜達標');
  assert.equal(run(20).text, '1 加到 20 的總和 210｜平均 10.5｜達標');
  assert.deepEqual(Array.from(run(5).rows, row => row[1]), [1, 3, 6, 10, 15]);
  assert.match(execute(task, ['calculate', 'branch', 'loop', 'report'], { n: 5, a: 50, b: 70 }).error, /先從 1 累加到 N/);
  assert.match(execute(task, ['readN', 'reset', 'loop', 'branch', 'calculate', 'report'], { n: 5 }).error, /先算出平均/);
  assert.match(task.blocks.calculate.view[2], /總和 ÷ N/);
  assert.match(task.blocks.branch.view[2], /平均 ≥ 3/);
  assert.match(task.flow[0], /存入變數 N/);
  assert.match(task.flow[2].label, /從 1 累加到 N/);
  assert.match(task.flow[3], /總和 ÷ N/);
});

test('variable-controlled loops use the values stored by their read blocks', () => {
  const repeat = window.BlockProgramPractice['rep-block-program'];
  const combined = window.BlockProgramTasks['1150702.html'];
  for (const task of [repeat, combined]) {
    assert.ok(task.variables.includes('N'));
    const program = task.goal.filter(id => id !== 'readN');
    assert.match(execute(task, [...program, 'readN'], { n: 5 }).error, /在迴圈前放入/);
    const result = execute(task, task.goal, { n: 6 });
    assert.equal(result.rows.length, 6);
    assert.equal(result.total, 21);
    assert.deepEqual(Array.from(result.inputReads, ({ label, value }) => [label, value]), [['N', 6]]);
  }
  const polygon = window.BlockProgramTasks['1150703.html'];
  const mandala = window.BlockProgramTasks['1150705.html'];
  assert.equal(execute(polygon, polygon.goal, { edges: 4, angle: 90 }).points.length - 1, 4);
  assert.equal(execute(mandala, mandala.goal, { edges: 4, copies: 3 }).points.length - 1, 12);
  assert.equal(execute(mandala, mandala.goal, { edges: 4, copies: 5 }).points.length - 1, 20);
});

test('the two operands in the accumulator are needed and evaluated in either order', () => {
  for (const task of [window.BlockProgramPractice['rep-block-program'], window.BlockProgramTasks['1150702.html']]) {
    for (const operands of [null, ['number', null], ['unknown', 'number']]) {
      assert.match(execute(task, task.goal, { n: 3 }, operands).error, /加法式的兩個空格/);
    }
    const repeated = execute(task, task.goal, { n: 3 }, ['number', 'number']);
    assert.equal(repeated.total, 6);
    assert.equal(repeated.passed, false); // The wrong formula happens to give the right total for N = 3.
    assert.equal(execute(task, task.goal, { n: 4 }, ['number', 'number']).total, 8);
    assert.ok(compare(task, task.goal, ['total', 'n']).results.every(({ result }) => !result.passed));
    assert.ok(compare(task, task.goal, ['number', 'total']).results.every(({ result }) => result.passed));
  }
});

test('branch placement starts empty on old drafts, can be fixed, and survives reload', async () => {
  const task = window.BlockProgramPractice['sel-block-program'];
  let draft = { blocks: ['read', 'calculate', 'choose', 'report'], variables: task.variables };
  function mount(activeTask = task, activeDraft = draft) {
    const nodes = new Map();
    const events = new Map();
    const pageEvents = new Map();
    const flags = new Set();
    const get = selector => {
      if (!nodes.has(selector)) nodes.set(selector, { value: '0', focus() {}, addEventListener() {}, replaceChildren() {}, classList: { remove() {} } });
      return nodes.get(selector);
    };
    get('[data-program-script]').querySelector = get;
    get('[data-program-script]').querySelectorAll = () => [];
    get('[data-program-variable-form]').querySelector = get;
    get('[data-program-script]').contains = () => false;
    const outcomeButtons = Object.fromEntries(Object.keys(activeTask.branch.outcomes).map(id => [id, {
      dataset: { programOutcome: id }, setAttribute() {}
    }]));
    const root = {
      querySelector: get, querySelectorAll: selector => selector === '[data-program-outcome]' ? Object.values(outcomeButtons) : [],
      ownerDocument: { addEventListener: (name, listener, { signal }) => pageEvents.set(name, event => {
        if (!signal.aborted) listener(event);
      }) },
      addEventListener: (name, listener) => events.set(name, listener),
      toggleAttribute: (name, state) => state ? flags.add(name) : flags.delete(name),
      removeAttribute: name => flags.delete(name)
    };
    window.BlockProgram.mount(root, activeTask, { draft: activeDraft, onSave: saved => { draft = saved; } });
    const click = (dataset, attribute) => events.get('click')({ target: {
      closest: () => outcomeButtons[dataset.programOutcome] || { dataset, hasAttribute: name => name === attribute }
    } });
    const script = () => get('[data-program-script]').innerHTML;
    const comparison = () => get('[data-program-comparison]').innerHTML;
    const check = () => click({}, 'data-program-compare');
    const place = async (id, slot) => {
      await click({ programOutcome: id });
      await click({ programBranchSlot: String(slot) });
    };
    const slot = index => click({ programBranchSlot: String(index) });
    const remove = index => events.get('keydown')({ key: 'Delete', preventDefault() {}, target: {
      dataset: { programBranchSlot: String(index) }
    } });
    const dragOut = index => {
      const placed = { dataset: { programBranchSlot: String(index) }, isConnected: true };
      events.get('dragstart')({ target: { closest: () => placed }, dataTransfer: { setData() {} } });
      pageEvents.get('drop')({ target: {}, preventDefault() {} });
    };
    return { flags, script, comparison, check, place, slot, remove, dragOut, outcomeButtons, copyAll: get('[data-program-copy-all]') };
  }
  const ui = mount();
  assert.match(ui.script(), /讀取作業成績[\s\S]*讀取測驗成績[\s\S]*讀取平時成績/);
  assert.equal((ui.script().match(/放入結果積木/g) || []).length, 2);
  const visibleBranch = ui.script().replace(/<[^>]*>/g, '');
  assert.equal((visibleBranch.match(/那麼/g) || []).length, 1);
  assert.match(ui.script(), /data-program-branch-slot="0"[\s\S]*?<span class="block-program__tile is-control is-stack">否則<\/span>[\s\S]*?data-program-branch-slot="1"[\s\S]*?block-program__c-foot/);
  await ui.check();
  assert.equal(ui.flags.has('data-program-passed'), false);
  await ui.place('unqualified', 0);
  assert.deepEqual(Array.from(draft.blocks), Array.from(task.goal));
  assert.equal(ui.outcomeButtons.unqualified.disabled, true);
  assert.equal(ui.outcomeButtons.unqualified.draggable, false);
  await ui.place('unqualified', 1);
  assert.deepEqual(Array.from(draft.branchChoices), ['unqualified', null]);
  await ui.place('qualified', 1);
  await ui.check();
  assert.equal(ui.flags.has('data-program-passed'), false);
  assert.doesNotMatch(ui.comparison(), /查看參考積木順序/);
  const reopened = mount();
  assert.match(reopened.script(), /那麼：變數 結果 設為 未及格/);
  assert.ok(Object.values(reopened.outcomeButtons).every(button => button.disabled));
  await reopened.slot(1);
  await reopened.slot(0);
  assert.deepEqual(Array.from(draft.branchChoices), ['qualified', 'unqualified']);
  reopened.remove(1);
  assert.equal(reopened.outcomeButtons.unqualified.disabled, false);
  assert.equal(reopened.outcomeButtons.unqualified.draggable, true);
  await reopened.place('unqualified', 1);
  await reopened.check();
  assert.equal(reopened.flags.has('data-program-passed'), true);
  assert.match(reopened.comparison(), /查看參考積木順序/);
  reopened.dragOut(0);
  assert.deepEqual(Array.from(draft.branchChoices), [null, 'unqualified']);
  assert.equal(reopened.outcomeButtons.qualified.disabled, false);
  assert.equal(reopened.flags.has('data-program-passed'), false);

  const revisedTask = window.BlockProgramTasks['1150702.html'];
  const legacy = {
    blocks: ['calculate', 'branch', 'loop', 'report'], variables: ['平均', '結果', '總和'],
    branchChoices: ['qualified', 'unqualified'], runs: [{ key: 'old', text: '平均 60｜及格' }]
  };
  const revised = mount(revisedTask, legacy);
  assert.match(revised.script(), /總和 ÷ N/);
  assert.match(revised.script(), /那麼：變數 結果 設為 達標/);
  assert.equal(revised.copyAll.disabled, true);
  revised.remove(1);
  assert.equal(draft.version, revisedTask.draftVersion);
  assert.equal(draft.runs.length, 0);
});

test('variable dependencies are enforced by execution and comparison', () => {
  const groups = [window.BlockProgramTasks, window.BlockProgramPractice];
  const prepared = groups.flatMap(group => Object.values(group));
  assert.equal(prepared.filter(task => task.variables?.length).length, 13);
  for (const task of prepared) {
    if (!task.variables?.length) continue;
    for (const name of task.variables) {
      const otherNames = task.variables.filter(variable => variable !== name);
      const execution = window.BlockProgram.execute(task, task.goal, task.cases[0].values, otherNames);
      assert.equal(execution.passed, undefined);
      assert.equal(execution.error, '請先新增變數：' + name + '。');
      const checked = window.BlockProgram.compare(task, task.goal, otherNames);
      assert.ok(checked.results.every(({ result }) => result.error === execution.error));
    }
    assert.ok(compare(task, task.goal).results.every(({ result }) => result.passed));
  }
  for (const file of ['1150701.html', '1150805.html', '1150806.html']) {
    assert.equal(window.BlockProgramTasks[file].variables, undefined);
  }
});

test('creating variables unlocks dependent blocks and preserves an existing draft across reload', async () => {
  const task = window.BlockProgramPractice['seq-block-program'];
  let saved;
  function mount(draft) {
    const nodes = new Map();
    const events = new Map();
    const makeNode = () => ({
      value: '0', addEventListener(type, callback) { this[type] = callback; }, replaceChildren() {}, focus() {}
    });
    const get = selector => {
      if (!nodes.has(selector)) nodes.set(selector, makeNode());
      return nodes.get(selector);
    };
    const palette = task.goal.map(id => ({ dataset: { programAdd: id } }));
    get('[data-program-variable-form]').querySelector = get;
    const flags = new Set();
    const root = {
      querySelector: get, querySelectorAll: selector => selector === '[data-program-add]' ? palette : [],
      addEventListener: (type, callback) => events.set(type, callback),
      removeAttribute: name => flags.delete(name),
      toggleAttribute(name, on) { if (on) flags.add(name); else flags.delete(name); }
    };
    window.BlockProgram.mount(root, task, { draft, onSave: next => { saved = next; } });
    const click = attr => events.get('click')({ target: {
      closest: () => ({ dataset: {}, hasAttribute: name => name === attr })
    } });
    const declare = name => {
      get('[data-program-variable-name]').value = name;
      get('[data-program-variable-form]').submit({ preventDefault() {} });
    };
    return { root, palette, flags, click, declare, feedback: get('[data-program-feedback]'),
      status: get('[data-program-variable-status]'), prompt: get('[data-program-variable-prompt]') };
  }

  const fresh = mount();
  assert.match(fresh.root.innerHTML, /新增變數/);
  assert.match(fresh.prompt.innerHTML, /<mark class="quiz-keyword">A<\/mark>（1／3）/);
  assert.ok(fresh.palette.every(block => block.disabled && !block.draggable));
  fresh.declare('Ｂ');
  assert.match(fresh.prompt.innerHTML, /<mark class="quiz-keyword">A<\/mark>（2／3）/);
  assert.equal(fresh.palette[1].disabled, false);
  assert.equal(fresh.palette[1].draggable, true);
  assert.equal(fresh.palette[2].disabled, true);
  fresh.declare('B');
  assert.deepEqual(Array.from(saved.variables), ['B']);
  assert.match(fresh.status.textContent, /已經建立/);
  fresh.declare('不存在');
  assert.match(fresh.status.textContent, /請輸入本題積木上的變數名稱/);
  const legacy = mount({ blocks: task.goal });
  await legacy.click('data-program-compare');
  assert.ok(!legacy.flags.has('data-program-passed'));
  assert.match(legacy.feedback.textContent, /請先新增變數/);
  task.variables.forEach(legacy.declare);
  assert.deepEqual(Array.from(saved.blocks), Array.from(task.goal));
  assert.deepEqual(Array.from(saved.variables), Array.from(task.variables));
  const resumed = mount(saved);
  assert.match(resumed.prompt.innerHTML, /從積木工具箱開始組裝/);
  assert.match(resumed.status.textContent, /已建立的變數：A、B、平均數/);
  await resumed.click('data-program-compare');
  assert.ok(resumed.flags.has('data-program-passed'));
  await resumed.click('data-program-reset');
  assert.deepEqual(Array.from(saved.blocks), []);
  assert.deepEqual(Array.from(saved.variables), Array.from(task.variables));
  assert.ok(resumed.palette.every(block => !block.disabled));
});

test('dropping outside removes a program block, while ordering, taps and cancelled drags keep their meaning', () => {
  const task = window.BlockProgramTasks['1150701.html'];
  const nodes = new Map();
  const events = new Map();
  const pageEvents = new Map();
  const focus = [];
  const makeNode = () => {
    const classes = new Set();
    return {
      value: '0', isConnected: true, style: {}, classList: {
        add: value => classes.add(value), remove: value => classes.delete(value), contains: value => classes.has(value)
      },
      addEventListener() {}, setAttribute() {}, replaceChildren() {}, setPointerCapture() {},
      remove() { this.isConnected = false; }, focus() { focus.push(this); }
    };
  };
  const get = selector => {
    if (!nodes.has(selector)) nodes.set(selector, makeNode());
    return nodes.get(selector);
  };
  const palette = task.goal.map(id => {
    const button = get(`[data-program-add="${id}"]`);
    button.dataset = { programAdd: id };
    return button;
  });
  const work = get('[data-program-work]');
  const script = get('[data-program-script]');
  script.contains = target => target === script || Boolean(target?.inScript);
  script.querySelectorAll = () => [];
  script.querySelector = () => null;
  const outside = { closest: () => null };
  work.closest = () => null;
  script.closest = () => null;
  let point = outside;
  let preview;
  const drafts = [];
  const flags = new Set();
  const root = {
    ownerDocument: {
      elementFromPoint: () => point,
      addEventListener: (type, callback, { signal }) => pageEvents.set(type, event => {
        if (!signal.aborted) callback(event);
      })
    },
    querySelector: get, querySelectorAll: selector => selector === '[data-program-add]' ? palette : [],
    addEventListener: (type, callback) => events.set(type, callback),
    append: node => { preview = node; },
    removeAttribute: flag => flags.delete(flag),
    toggleAttribute: (flag, on) => on ? flags.add(flag) : flags.delete(flag)
  };
  const programBlock = index => ({
    ...makeNode(), dataset: { programDrag: String(index), programPick: String(index) },
    firstElementChild: { cloneNode: makeNode }
  });
  window.BlockProgram.mount(root, task, { draft: { blocks: task.goal }, onSave: next => drafts.push(Array.from(next.blocks)) });
  const transfer = { setData() {} };
  function eventOn(type, target, props = {}) {
    const event = { type, target, clientY: 20, dataTransfer: transfer, preventDefault() { this.prevented = true; }, ...props };
    (pageEvents.get(type) || events.get(type))(event);
    return event;
  }
  const drag = source => eventOn('dragstart', { closest: () => source });
  const touch = (type, source, x) => eventOn(type, { closest: () => source },
    { clientX: x, pointerType: 'touch', pointerId: 1, isPrimary: true, button: 0 });

  assert.doesNotMatch(script.innerHTML, /data-program-edit/);
  eventOn('click', { closest: () => ({ dataset: {}, hasAttribute: name => name === 'data-program-compare' }) });
  assert.equal(flags.has('data-program-passed'), true);
  drag(programBlock(0));
  assert.equal(eventOn('dragover', outside).prevented, true);
  assert.ok(work.classList.contains('is-drop-outside'));
  eventOn('dragend', outside);
  assert.equal(drafts.length, 0);
  assert.ok(!work.classList.contains('is-drop-outside'));
  drag(programBlock(0));
  eventOn('drop', script);
  assert.deepEqual(drafts.at(-1), ['move', 'flag']);
  drag(programBlock(1));
  assert.equal(eventOn('dragover', work).prevented, true, 'the margin past the dashed border is outside the drop list');
  eventOn('drop', work);
  assert.deepEqual(drafts.at(-1), ['move']);
  assert.equal(flags.has('data-program-passed'), false);
  assert.equal(palette[0].disabled, false);
  drag(palette[0]);
  assert.equal(eventOn('dragover', outside).prevented, undefined);
  eventOn('drop', outside);
  assert.deepEqual(drafts.at(-1), ['move']);
  drag(palette[0]);
  eventOn('drop', script);
  assert.deepEqual(drafts.at(-1), ['move', 'flag']);

  const source = programBlock(0);
  touch('pointerdown', source, 5);
  touch('pointerup', source, 5);
  assert.deepEqual(drafts.at(-1), ['move', 'flag']);
  touch('pointerdown', source, 5);
  touch('pointermove', source, 30);
  assert.ok(preview?.isConnected && work.classList.contains('is-drop-outside'));
  touch('pointercancel', source, 30);
  assert.ok(!preview.isConnected && !work.classList.contains('is-drop-outside'));
  assert.deepEqual(drafts.at(-1), ['move', 'flag']);
  point = script;
  touch('pointerdown', source, 5);
  touch('pointermove', source, 30);
  touch('pointerup', source, 30);
  assert.deepEqual(drafts.at(-1), ['flag', 'move']);
  point = outside;
  touch('pointerdown', source, 5);
  touch('pointermove', source, 30);
  touch('pointerup', source, 30);
  assert.deepEqual(drafts.at(-1), ['move']);
  assert.equal(eventOn('keydown', source, { key: 'Delete' }).prevented, true);
  assert.deepEqual(drafts.at(-1), []);
  assert.equal(focus.at(-1), palette[1]);
});

test('melody completion counts two successful runs with different third notes', () => {
  const task = window.BlockProgramTasks['1150802.html'];
  const fields = new Map();
  const events = new Map();
  const attributes = new Set();
  const note = {
    dataset: { programValue: 'note' },
    get valueAsNumber() { return Number(this.value); },
    reportValidity: () => true, labels: [{ textContent: '第 3 音' }], addEventListener(name, callback) { this[name] = callback; }
  };
  const root = {
    querySelector(selector) {
      if (!fields.has(selector)) fields.set(selector, {
        value: '0', addEventListener() {}, replaceChildren() {}, querySelector: () => ({})
      });
      return fields.get(selector);
    },
    querySelectorAll: selector => selector === '[data-program-value]' ? [note] : [],
    addEventListener: (type, listener) => { events.set(type, listener); },
    removeAttribute: name => { attributes.delete(name); },
    toggleAttribute(name, value) { if (value) attributes.add(name); else attributes.delete(name); }
  };
  window.BlockProgram.mount(root, task, { draft: { blocks: task.goal, variables: task.variables } });
  const click = attr => events.get('click')({ target: {
    closest: () => ({ dataset: {}, hasAttribute: name => name === attr })
  } });
  const hint = () => fields.get('[data-program-next]').textContent;
  const toolbar = fields.get('[data-program-toolbar]');
  assert.match(hint(), /執行本組.*0／2 組通過/);
  assert.match(toolbar.className, /is-run/);
  click('data-program-compare');
  assert.ok(attributes.has('data-program-passed'));
  assert.ok(!attributes.has('data-program-two-runs'));
  assert.match(hint(), /執行本組.*0／2 組通過/);
  click('data-program-run');
  assert.match(hint(), /改第 3 個音.*執行本組.*1／2 組通過/);
  click('data-program-run');
  assert.ok(!attributes.has('data-program-two-runs'));
  assert.match(hint(), /1／2 組通過/);
  note.value = String(Number(note.value) + 1);
  note.input();
  assert.doesNotMatch(hint(), /先改/);
  click('data-program-run');
  assert.ok(attributes.has('data-program-two-runs'));
  // 只改測試資料、程式沒動，先前的比對結果仍有效，直接進到複製。
  assert.ok(attributes.has('data-program-passed'));
  assert.match(hint(), /比對已通過.*複製試跑紀錄/);
  assert.match(toolbar.className, /is-copy-all/);
});

test('shuffle follows the same order as every lesson: run, check, copy, next', async () => {
  const task = window.BlockProgramPractice['shuffle-block-program'];
  const nodes = new Map();
  const events = new Map();
  const get = selector => {
    if (!nodes.has(selector)) nodes.set(selector, {
      value: '0', addEventListener(name, callback) { this[name] = callback; }, replaceChildren() {},
      querySelector: () => ({}), select() { this.selectionStart = 0; this.selectionEnd = this.value.length; }
    });
    return nodes.get(selector);
  };
  const root = {
    querySelector: get, querySelectorAll: () => [],
    addEventListener: (type, callback) => events.set(type, callback), removeAttribute() {}, toggleAttribute() {}
  };
  window.BlockProgram.mount(root, task, { draft: { blocks: task.goal, variables: task.variables } });
  const hint = () => get('[data-program-next]').textContent;
  const toolbar = get('[data-program-toolbar]');
  const click = (attr, button = {}) => events.get('click')({ target: {
    closest: () => Object.assign(button, { dataset: {}, hasAttribute: name => name === attr })
  } });
  assert.match(hint(), /執行本組/);
  await click('data-program-run');
  assert.match(hint(), /比對檢查/);
  await click('data-program-compare');
  assert.match(hint(), /複製試跑紀錄/);
  assert.match(toolbar.className, /is-copy-all$/);
  await click('data-program-copy-all', get('[data-program-copy-all]'));
  // 測試環境沒有剪貼簿：留下文字框，真的複製到才算完成。
  const output = get('[data-program-output]');
  assert.equal(output.hidden, false);
  assert.match(hint(), /按「複製試跑紀錄」/);
  output.copy();
  assert.match(hint(), /下一步/);
});

test('grade 8 lesson 3 asks for all three kinds of list and names what is missing', async () => {
  const config = window.BlockProgramTasks['1150803.html'];
  const { task } = config.assembly(config);
  const nodes = new Map(), events = new Map(), flags = new Set();
  const get = selector => {
    if (!nodes.has(selector)) nodes.set(selector, {
      value: '0', addEventListener(name, callback) { this[name] = callback; }, replaceChildren() {},
      querySelector: () => ({}), select() { this.selectionStart = 0; this.selectionEnd = this.value.length; }
    });
    return nodes.get(selector);
  };
  const root = {
    querySelector: get, querySelectorAll: () => [], addEventListener: (type, callback) => events.set(type, callback),
    hasAttribute: name => flags.has(name), removeAttribute: name => flags.delete(name),
    toggleAttribute(name, on) { if (on) flags.add(name); else flags.delete(name); }
  };
  window.BlockProgram.mount(root, task, { draft: { blocks: task.goal, parents: task.goalParents, variables: task.variables } });
  const hint = () => get('[data-program-next]').textContent;
  const click = (attr, button = {}) => events.get('click')({ target: {
    closest: () => Object.assign(button, { dataset: {}, hasAttribute: name => name === attr })
  } });
  const choose = index => { get('[data-program-case]').value = String(index); get('[data-program-case]').change(); };
  assert.match(hint(), /收件紀錄 0／3，還缺「120、80、150」、「只有 80」、「空清單」/);
  // 同一組重跑三次，只算一筆。
  for (let time = 0; time < 3; time++) await click('data-program-run');
  assert.match(hint(), /換成「只有 80」.*收件紀錄 1／3，還缺「只有 80」、「空清單」/);
  // 先比對也會通過，但還沒收齊，不算完成。
  await click('data-program-compare');
  assert.ok(flags.has('data-program-passed'));
  assert.match(hint(), /收件紀錄 1／3/);
  assert.ok(!flags.has('data-program-handed'));
  // 只換測試資料，程式沒改，比對通過的結果仍然有效。
  choose(1);
  assert.ok(flags.has('data-program-passed'), '換測試資料不應該取消通過');
  await click('data-program-run');
  assert.match(hint(), /換成「空清單」.*收件紀錄 2／3，還缺「空清單」/);
  choose(2);
  await click('data-program-run');
  assert.match(hint(), /比對已通過.*複製試跑紀錄/);
  assert.ok(!flags.has('data-program-handed'));
  await click('data-program-copy-all', get('[data-program-copy-all]'));
  const output = get('[data-program-output]');
  for (const name of ['120、80、150', '只有 80', '空清單']) assert.ok(output.value.includes(name), `複製的內容缺少「${name}」`);
  output.copy();
  assert.ok(flags.has('data-program-handed'));
});


// 測試共用：有測試資料選單，也有可以改的數字欄。
function mountWithFields(lesson, draft = {}) {
  const config = window.BlockProgramTasks[lesson];
  const { task } = config.assembly(config);
  const nodes = new Map(), events = new Map(), flags = new Set();
  const get = selector => {
    if (!nodes.has(selector)) nodes.set(selector, {
      value: '0', addEventListener(name, callback) { this[name] = callback; }, replaceChildren() {}, setAttribute() {}, removeAttribute() {},
      querySelector: () => ({ setAttribute() {}, removeAttribute() {} }), select() { this.selectionStart = 0; this.selectionEnd = this.value.length; }
    });
    return nodes.get(selector);
  };
  const fields = Object.fromEntries(task.fields.map(({ key }) => [key, {
    dataset: { programValue: key }, value: '', get valueAsNumber() { return this.value === '' ? NaN : Number(this.value); },
    reportValidity: () => true, addEventListener(name, callback) { this[name] = callback; }
  }]));
  const attributes = new Map();
  const root = {
    getAttribute: name => attributes.get(name) ?? null, setAttribute: (name, value) => attributes.set(name, value),
    querySelector: get, querySelectorAll: selector => selector === '[data-program-value]' ? Object.values(fields) : [],
    addEventListener: (type, callback) => events.set(type, callback), hasAttribute: name => flags.has(name), removeAttribute: name => flags.delete(name),
    toggleAttribute(name, on) { if (on) flags.add(name); else flags.delete(name); }
  };
  let saved;
  window.BlockProgram.mount(root, task, { draft: { blocks: task.goal, parents: task.goalParents, variables: task.variables, ...draft }, onSave: value => { saved = structuredClone(value); } });
  const click = (attr, button = {}) => events.get('click')({ target: { closest: () => Object.assign(button, { dataset: {}, hasAttribute: name => name === attr }) } });
  const ui = {
    flags, get saved() { return saved; }, hint: () => get('[data-program-next]').textContent, edited: () => get('[data-program-edited]'),
    // 學生看得到、讀屏唸得到的提示：文字、亮起的按鈕、小助手的下一步。組名和數字換成同一個記號再比。
    guidance: () => [get('[data-program-next]').textContent, get('[data-program-edited]').textContent, get('[data-program-toolbar]').className, attributes.get('data-program-guide'), get('[data-program-restore]').hidden]
      .map(item => String(item).replace(/測試[一二三]/g, '某組').replace(/\d+ → \d+|維持 \d+/g, '數值')),
    restoreButton: () => get('[data-program-restore]'), restore: () => click('data-program-restore'),
    choose(index) { get('[data-program-case]').value = String(index); get('[data-program-case]').change(); },
    edit(values) { for (const [key, value] of Object.entries(values)) { fields[key].value = String(value); fields[key].input(); } },
    run: () => click('data-program-run'), compare: () => click('data-program-compare'),
    async copy(attr = 'data-program-copy-all') { await click(attr, get(`[${attr}]`)); const output = get('[data-program-output]'); output.copy(); return output.value; },
    async all() { for (const index of [0, 1, 2]) { ui.choose(index); await ui.run(); } }
  };
  return ui;
}

test('a retest changes exactly one number from the case the student picked', async () => {
  for (const [lesson, index, base, many, one, label] of [
    ['1150706.html', 1, '測試二', { edges: 4, copies: 3, width: 9 }, { edges: 5, copies: 2, width: 9 }, '筆跡寬度'],
    ['1150806.html', 2, '剛好分完', { stock: 11, count: 5 }, { stock: 11, count: 6 }, '庫存數']
  ]) {
    const ui = mountWithFields(lesson);
    await ui.all();
    ui.choose(index);
    assert.match(ui.hint(), new RegExp(`現在是「${base}」.*只改一個數字.*收件紀錄 3／4`), lesson);
    await ui.run(); // 沒改就重跑，不算
    assert.match(ui.hint(), /只改一個數字.*3／4/);
    // 一次改好幾個：紀錄留著，但不算重測，比對和複製後也不能往下走。
    ui.edit(many);
    assert.match(ui.hint(), /這次改了 [23] 個數字，看不出是哪一個造成的/);
    await ui.run();
    assert.match(ui.hint(), /這次改了 [23] 個數字.*3／4/);
    await ui.compare();
    assert.ok(ui.flags.has('data-program-passed'));
    assert.match(await ui.copy(), new RegExp(`自訂試跑（原組「${base}」，一次改了 ${Object.keys(many).length} 個數字）`));
    assert.ok(!ui.flags.has('data-program-handed'), `${lesson}：同時改多個數字也通過了`);
    // 只留一個不同，才算。
    ui.edit(one);
    assert.match(ui.hint(), /按「執行本組」重測/);
    await ui.run();
    const report = await ui.copy();
    assert.match(report, new RegExp(`自訂重測（原組「${base}」，只改了${label}）`));
    assert.ok(ui.flags.has('data-program-handed'), `${lesson}：只改一個數字卻不算`);
    // 重新整理之後，結果相同。
    const again = mountWithFields(lesson, ui.saved);
    await again.compare();
    await again.copy();
    assert.ok(again.flags.has('data-program-handed'), `${lesson}：重新整理後重測不見了`);
  }
});

test('grade 7 lesson 6 only accepts the cheapest case that really blocks as the starting case', async () => {
  const ready = async () => { const ui = mountWithFields('1150706.html'); await ui.all(); return ui; };
  // 三組裡兩組擋得住、消耗量不同，最便宜的那組又擋不住：兩個條件都要看。
  const report = await (await ready()).copy();
  assert.deepEqual([...report.matchAll(/固定測試點：(.+?)｜消耗量 (\d+)/g)].map(([, hit, cost]) => [hit, Number(cost)]), [['未擋住', 4], ['擋住', 20], ['擋住', 48]]);
  // 還沒選以前不說哪一組對，只說怎麼比。
  const start = await ready();
  assert.match(start.hint(), /先找出擋住的組別，再比較消耗量.*選一組當原組/);
  assert.doesNotMatch(start.hint(), /測試二/);
  // 擋不住的「測試一」、擋得住但不是最省的「測試三」，只改一個數字也不算。
  for (const [index, name, edit, reason, cost] of [[0, '測試一', { width: 3 }, /沒有擋住測試點。先排除沒擋住的組別/, 6], [2, '測試三', { width: 11 }, /擋得住，但還可以更省。再比較擋住的組別/, 44]]) {
    const ui = await ready();
    ui.choose(index);
    ui.edit(edit);
    await ui.run();
    assert.match(ui.hint(), new RegExp(`原組「${name}」`));
    assert.match(ui.hint(), reason);
    assert.match(ui.hint(), /3／4/);
    assert.match(ui.edited().textContent, /^自訂試跑/);
    assert.doesNotMatch(ui.hint(), /測試二/, '提示直接說出答案');
    assert.match(await ui.copy('data-program-copy'), new RegExp(`消耗量 ${cost}`));
    // 換一個還沒跑過的數字，又回到執行前的中性提示。
    ui.edit({ width: edit.width === 3 ? 4 : 10 });
    assert.match(ui.hint(), /按「執行本組」重測/);
    assert.match(ui.edited().textContent, /^這次的設定/);
    ui.edit(edit);
    await ui.compare();
    const text = await ui.copy();
    assert.match(text, new RegExp(`自訂試跑（原組「${name}」，只改了筆跡寬度）`));
    assert.doesNotMatch(text, /自訂重測/);
    assert.ok(!ui.flags.has('data-program-handed'), `用「${name}」當原組也通過了`);
    // 換對原組後可以接著完成，剛才的試跑也留著。
    ui.choose(1);
    ui.edit({ width: 9 });
    await ui.run();
    assert.match(await ui.copy(), /自訂試跑[\s\S]*自訂重測（原組「測試二」，只改了筆跡寬度）/);
    assert.ok(ui.flags.has('data-program-handed'));
  }
  // 執行以前，三組看到的提示、按鈕和小助手都一樣，不能靠畫面猜出哪一組對。
  for (const edit of [{ width: 3 }, { copies: 5 }, { width: 3, copies: 5 }, {}]) {
    const seen = [];
    for (const index of [0, 1, 2]) { const ui = await ready(); ui.choose(index); ui.edit(edit); seen.push(ui.guidance()); }
    assert.deepEqual(seen[0], seen[1], `改 ${JSON.stringify(edit)} 時，執行前就看得出答案`);
    assert.deepEqual(seen[2], seen[1], `改 ${JSON.stringify(edit)} 時，執行前就看得出答案`);
  }
  // 重測從擋住變成擋不住，也算。改到最細也一樣。
  const thin = await ready();
  thin.choose(1);
  thin.edit({ width: 1 });
  await thin.run();
  await thin.compare();
  assert.match(await thin.copy(), /自訂重測（原組「測試二」[\s\S]*未擋住｜消耗量 2(?!\d)/);
  assert.ok(thin.flags.has('data-program-handed'));
  const miss = await ready();
  miss.choose(1);
  miss.edit({ width: 6 });
  await miss.run();
  await miss.compare();
  assert.match(await miss.copy(), /自訂重測（原組「測試二」[\s\S]*未擋住｜消耗量 12/);
  assert.ok(miss.flags.has('data-program-handed'));
  // 三組還沒跑完就先改，不算；跑完再做一次才算。
  const early = mountWithFields('1150706.html');
  early.choose(1);
  early.edit({ width: 8 });
  await early.run();
  await early.all();
  assert.match(early.hint(), /3／4/);
});

test('records from the previous preset numbers are dropped, and edited numbers can be put back', async () => {
  const ui = mountWithFields('1150706.html');
  await ui.all();
  const old = { ...ui.saved, runs: ui.saved.runs.map((entry, index) => index !== 1 ? entry : { ...entry, inputKey: JSON.stringify({ edges: 3, copies: 3, width: 4 }) }) };
  const back = mountWithFields('1150706.html', old);
  assert.match(back.hint(), /收件紀錄 2／4，還缺「測試二」/);
  // 選單已經是「測試二」、數字卻被改過：請他改回來，不是叫他換成同一組。
  back.choose(1);
  back.edit({ width: 8 });
  assert.match(back.hint(), /先把數字改回原組「測試二」/);
  assert.equal(back.restoreButton().hidden, false);
  await back.restore();
  assert.equal(back.edited().hidden, true);
  assert.equal(back.restoreButton().hidden, true);
  assert.match(back.hint(), /按「執行本組」/);
});

test('a number set is compared with the picked case, not with whichever case is closest', async () => {
  // 相對「剛好分完」改了兩欄；相對「足夠有剩」只改一欄。學生選的是前者，所以不算。
  const ui = mountWithFields('1150806.html');
  await ui.all();
  ui.edit({ stock: 24, count: 5 });
  await ui.run();
  assert.match(ui.hint(), /這次改了 2 個數字.*3／4/);
  // 同樣的數字，改以「足夠有剩」為原組，就只改了一欄。
  ui.choose(0);
  ui.edit({ count: 5 });
  await ui.run();
  assert.doesNotMatch(ui.hint(), /收件紀錄/);
  // 改到和另一組預設一樣，不算重測，名稱也用那一組的。
  const same = mountWithFields('1150806.html');
  await same.all();
  same.edit({ stock: 24 });
  assert.match(same.hint(), /和「足夠有剩」一樣，不算重測/);
  await same.run();
  assert.match(same.hint(), /3／4/);
  assert.doesNotMatch(await same.copy(), /自訂/);
});

test('edited numbers never keep the preset name in the record or on screen', async () => {
  const ui = mountWithFields('1150806.html');
  ui.choose(2);
  assert.equal(ui.edited().hidden, true);
  await ui.run();
  assert.match(await ui.copy(), /^試跑 1\n剛好分完\n庫存數：12\n每隊需求：6\n/);
  ui.edit({ stock: 11 });
  assert.equal(ui.edited().hidden, false);
  assert.equal(ui.edited().textContent, '這次的設定（原組「剛好分完」，只改了庫存數）｜庫存數：12 → 11｜每隊需求：維持 6');
  await ui.run();
  assert.equal(ui.edited().textContent, '自訂重測（原組「剛好分完」，只改了庫存數）｜庫存數：12 → 11｜每隊需求：維持 6');
  assert.match(await ui.copy('data-program-copy'), /^自訂重測（原組「剛好分完」，只改了庫存數）\n庫存數：12 → 11\n每隊需求：維持 6\n[\s\S]*兩隊共需 12 件，庫存 11 件，短缺 1 件/);
  ui.edit({ stock: 13 });
  await ui.run();
  assert.match(await ui.copy(), /庫存數：12 → 13\n每隊需求：維持 6\n[\s\S]*庫存 13 件，剩 1 件/);
  // 其他可以改數字的課，同一套規則。
  for (const [id, config] of Object.entries(window.BlockProgramTasks)) {
    const { task } = config.assembly(config);
    if (!task.fields?.length) continue;
    const other = mountWithFields(id), [{ key, min, max }] = task.fields, value = task.cases[0].values[key];
    const next = Array.from({ length: max - min + 1 }, (_, index) => min + index).find(number => number !== value && !task.cases.some(item => item.values[key] === number));
    other.edit({ [key]: next });
    await other.run();
    const report = await other.copy();
    assert.ok(new RegExp(`自訂(重測|試跑)（原組「${task.cases[0].name}」，只改了`).test(report) && report.includes(`${value} → ${next}`), `${id}：改過數字卻還用預設名稱`);
  }
});

test('records that must be handed in survive many extra tries', async () => {
  const ui = mountWithFields('1150806.html');
  await ui.all();
  ui.edit({ stock: 11 });
  await ui.run();
  for (let count = 1; count <= 5; count++) { ui.edit({ stock: 20, count }); await ui.run(); }
  await ui.compare();
  const report = await ui.copy();
  for (const name of ['足夠有剩', '數量不足', '剛好分完']) assert.match(report, new RegExp(`\\n${name}\\n`), `${name}被擠掉了`);
  assert.match(report, /自訂重測/);
  assert.ok(ui.flags.has('data-program-handed'));
  assert.equal(ui.saved.runs.length, 8);
});

test('records saved before the original case was stored are still judged by their own title', async () => {
  const ui = mountWithFields('1150806.html');
  await ui.all();
  ui.edit({ stock: 11, count: 5 });
  await ui.run();
  const old = change => ({ ...ui.saved, runs: ui.saved.runs.map(({ base, ...entry }, index) => index < 3 ? entry : { ...entry, ...change, text: '剛好分完\n' + entry.text }) });
  const two = mountWithFields('1150806.html', old({}));
  assert.match(two.hint(), /3／4/);
  const one = mountWithFields('1150806.html', old({ inputKey: JSON.stringify({ stock: 11, count: 6 }) }));
  await one.compare();
  assert.match(one.hint(), /比對已通過.*複製試跑紀錄/);
});


test('duel palette reading order cannot pass and its reference appears after a valid program', async () => {
  const math = Object.create(Math);
  math.random = () => 0.999999;
  const target = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'block-program.js'), 'utf8'), { window: target, Math: math });
  const task = window.BlockProgramTasks['1150806.html'];
  function mount() {
    const nodes = new Map();
    const events = {};
    const flags = new Set();
    const root = {
      querySelector(selector) {
        if (!nodes.has(selector)) nodes.set(selector, { value: '0', addEventListener() {}, replaceChildren() {} });
        return nodes.get(selector);
      },
      querySelectorAll: () => [],
      addEventListener: (name, callback) => { events[name] = callback; },
      removeAttribute: name => flags.delete(name),
      toggleAttribute(name, on) { if (on) flags.add(name); else flags.delete(name); }
    };
    target.BlockProgram.mount(root, task);
    const displayed = Array.from(root.innerHTML.matchAll(/data-program-add="([^"]+)"/g), match => match[1]);
    const click = (programAdd, action) => events.click({ detail: 1, target: {
      closest: () => ({ dataset: { programAdd }, hasAttribute: name => name === action })
    } });
    return { root, displayed, flags, click };
  }

  const ui = mount();
  assert.deepEqual([...ui.displayed].sort(), [...task.goal].sort());
  assert.notDeepEqual(ui.displayed, Array.from(task.goal), 'even an identity shuffle must be changed');
  for (const id of ui.displayed) await ui.click(id);
  await ui.click(undefined, 'data-program-compare');
  assert.equal(ui.flags.has('data-program-passed'), false);
  assert.doesNotMatch(ui.root.querySelector('[data-program-comparison]').innerHTML, /查看參考積木順序/);

  math.random = () => 0.5;
  const second = mount();
  assert.notDeepEqual(second.displayed, ui.displayed);
  for (const id of task.goal) await second.click(id);
  await second.click(undefined, 'data-program-compare');
  assert.equal(second.flags.has('data-program-passed'), true);
  assert.match(second.root.querySelector('[data-program-comparison]').innerHTML, /查看參考積木順序/);
});

test('beginner mistakes always get a Chinese explanation, never a raw script error', () => {
  const run = (config, blocks, input) => {
    const { task } = config.assembly(config, { blocks: config.goal, variables: config.variables });
    return window.BlockProgram.execute(task, blocks, input, task.variables, task.branch?.solution, task.addition?.solution, {});
  };
  assert.match(run(window.BlockProgramTasks['1150701.html'], ['move'], {}).error, /當綠旗被點擊/);
  assert.match(run(window.BlockProgramTasks['1150701.html'], ['move', 'flag'], {}).error, /當綠旗被點擊/);
  assert.match(run(window.BlockProgramPractice['shuffle-block-program'], ['pick'], { data: [1, 2] }).error, /建立原牌堆/);
  for (const [id, config] of Object.entries({ ...window.BlockProgramTasks, ...window.BlockProgramPractice })) {
    const { task } = config.assembly(config, { blocks: config.goal, variables: config.variables });
    const operands = task.values?.solution || task.addition?.solution;
    for (const { values } of task.cases) for (let offset = 0; offset < task.goal.length; offset++) {
      const rotated = [...task.goal.slice(offset), ...task.goal.slice(0, offset)];
      for (let size = 1; size <= rotated.length; size++) {
        const result = window.BlockProgram.execute(task, rotated.slice(0, size), values, task.variables, task.branch?.solution, operands, {});
        assert.doesNotMatch(String(result.error || result.text), /undefined|NaN|null|Cannot/, `${id} ${rotated.slice(0, size)}`);
      }
    }
  }
});

test('step-by-step records replay the same run, blame the failing block, and reject decoys', () => {
  for (const [id, config] of Object.entries({ ...window.BlockProgramTasks, ...window.BlockProgramPractice })) {
    const { task } = config.assembly(config, { blocks: config.goal, variables: config.variables });
    for (const { values } of task.cases) {
      const operands = id === 'polygon-fixed-block-program' ? [values.edges, values.angle] : task.values?.solution || task.addition?.solution;
      const trace = [];
      const result = window.BlockProgram.execute(task, task.goal, values, task.variables, task.branch?.solution, operands, task.goalParents, trace);
      assert.equal(result.passed, true, id);
      assert.ok(trace.length > 0 && trace.length <= 1500, id);
      assert.ok(trace.every(frame => Object.hasOwn(task.blocks, frame.id)), id);
      assert.equal(trace.at(-1).rows, result.rows.length, id + ' 最後一步要和結果一致');
      assert.equal(trace.at(-1).text, result.text, id);
      assert.doesNotMatch(JSON.stringify(trace), /NaN|undefined/, id);
    }
  }
  const { task } = window.BlockProgramTasks['1150801.html'].assembly(window.BlockProgramTasks['1150801.html'], { blocks: [], variables: ['位置'] });
  const failed = window.BlockProgram.execute(task, ['start', 'report'], task.cases[0].values, task.variables, undefined, undefined, {}, []);
  assert.equal(failed.errorBlock, 'report');
  for (const config of Object.values(window.BlockProgramTasks)) {
    assert.equal(Object.keys(config.decoys).length, 2);
    const { task: base } = config.assembly(config, { blocks: config.goal, variables: config.variables });
    const mixed = { ...base, blocks: { ...base.blocks, ...config.decoys } };
    const { values } = base.cases[0];
    const run = blocks => window.BlockProgram.execute(mixed, blocks, values, base.variables, base.branch?.solution, base.values?.solution || base.addition?.solution, base.goalParents);
    assert.equal(run(base.goal).passed, true);
    assert.equal(run([...base.goal, 'decoy1']).passed, false, '用了干擾積木不算通過');
  }
});

// 拖曳畫布：每個圓形空格與變數選單都會影響執行結果。
const studioTask = key => {
  const config = window.BlockProgramTasks[key] || window.BlockProgramPractice[key];
  return window.BlockStudio.prepare(config.assembly(config).task, config.studio);
};
const studioKeys = Object.keys({ ...window.BlockProgramTasks, ...window.BlockProgramPractice });
const runStudio = (task, slots, values, program = task.goal) => window.BlockProgram.execute(
  task, program, values, task.variables, task.branch?.solution, undefined, task.goalParents, undefined, slots);

test('every studio block has a slot-aware definition and the intended slots pass every case', () => {
  for (const key of studioKeys) {
    const task = studioTask(key);
    const { studio } = window.BlockProgramTasks[key] || window.BlockProgramPractice[key];
    for (const id of task.goal) assert.ok(task.blocks[id].define || studio.blocks[id], `${key} ${id} 沒有新積木`);
    for (const { name, values } of task.cases) {
      const slots = window.BlockStudio.solution(task, values);
      assert.equal(window.BlockStudio.checkSlots(task, task.goal, slots, values), undefined, `${key} ${name}`);
      const result = runStudio(task, slots, values);
      assert.equal(result.passed, true, `${key} ${name} ${result.error || result.text}`);
    }
  }
});

test('blank slots stop with a Chinese message and wrong numbers never pass every case', () => {
  for (const key of studioKeys) {
    const task = studioTask(key);
    for (const id of task.goal) for (const part of task.blocks[id].parts.filter(item => item.slot)) {
      const attempt = value => task.cases.map(({ values }) => {
        const slots = window.BlockStudio.solution(task, values);
        slots[id][part.slot] = value;
        return { result: runStudio(task, slots, values), problem: window.BlockStudio.checkSlots(task, task.goal, slots, values) };
      });
      const where = `${key} ${id}.${part.slot}`;
      const blank = attempt('');
      assert.ok(blank.some(({ result }) => /還有空格沒填/.test(result.error || '')), where);
      assert.ok(blank.every(({ result, problem }) => !result.passed || result.stopped ? problem?.id === id && problem.blank : true), where);
      const wrong = attempt('97');
      if (task.blocks[id].free.includes(part.slot)) assert.ok(wrong.every(({ result, problem }) => result.passed && !problem), where);
      else {
        assert.ok(wrong.some(({ result }) => !result.passed), `${where} 填 97 也通過`);
        assert.ok(wrong.every(({ problem }) => problem?.id === id && problem.question), `${where} 沒有提示`);
      }
      for (const { result } of [...blank, ...wrong]) if (result.error) assert.doesNotMatch(result.error, /undefined|not a|Cannot/i, where);
    }
  }
});

test('storing into the wrong variable is reported and older drafts keep their choices', () => {
  const task = studioTask('1150702.html');
  const { values } = task.cases[0];
  const slots = window.BlockStudio.solution(task, values);
  slots.readN.V = '平均';
  assert.match(runStudio(task, slots, values).error, /「N」還沒有值/);
  assert.equal(window.BlockStudio.checkSlots(task, task.goal, slots, values).id, 'readN');
  const upgraded = window.BlockStudio.readSlots(task, { blocks: task.goal, operands: ['total', null] });
  assert.equal(upgraded.accumulate.A, '總和');
  assert.equal(upgraded.accumulate.B, '');
  assert.equal(upgraded.loop.COUNT, 'N');
  const damaged = window.BlockStudio.readSlots(task, { slots: { loop: { COUNT: '<b>' }, reset: { VALUE: '5' } } });
  assert.equal(damaged.loop.COUNT, '10');
  assert.equal(damaged.reset.VALUE, '5');
});

test('stage lists follow the program and never mark items outside the list', () => {
  for (const key of studioKeys) {
    const task = studioTask(key);
    if (!task.scene) continue;
    for (const { values } of task.cases) {
      const trace = [];
      const result = window.BlockProgram.execute(task, task.goal, values, task.variables, task.branch?.solution, undefined,
        task.goalParents, trace, window.BlockStudio.solution(task, values));
      assert.equal(result.passed, true, key);
      assert.ok(trace.some(({ lists }) => lists.length), `${key} 沒有清單可看`);
      for (const { lists } of trace) for (const { items, focus } of lists) assert.ok(focus.every(index => index in items), key);
    }
  }
  const sorting = studioTask('1150805.html');
  const trace = [];
  const { values } = sorting.cases[0];
  window.BlockProgram.execute(sorting, sorting.goal, values, [], undefined, undefined, sorting.goalParents, trace, window.BlockStudio.solution(sorting, values));
  // 每一步都要留下當時的樣子，不可以全部指向最後的清單。
  assert.notDeepEqual(trace.find(({ lists }) => lists.length).lists[0].items, trace.at(-1).lists[0].items);
});

// 條件與算式由學生自己組，所以意思相同的寫法都要算對，寫錯的都要抓得到。
const passesAll = (task, change, outcomes = task.branch?.solution) => task.cases.every(({ values }) => {
  const slots = window.BlockStudio.solution(task, values);
  change(slots);
  return window.BlockProgram.execute(task, task.goal, values, task.variables, outcomes, undefined, task.goalParents, undefined, slots).passed;
});
const op = (sign, A, B) => ({ op: sign, A, B });

test('students can write a condition in different ways and wrong ones are caught', () => {
  const { checkSlots, branchAnswer, solution } = window.BlockStudio;
  const task = studioTask('1150702.html');
  const swapped = [...task.branch.solution].reverse();
  const use = cond => slots => { slots.branch.COND = cond; };
  assert.ok(passesAll(task, use(op('≥', '平均', '3'))));
  assert.ok(passesAll(task, use(op('≤', '3', '平均'))));
  assert.ok(passesAll(task, use(op('＜', '平均', '3')), swapped));
  assert.ok(!passesAll(task, use(op('＜', '平均', '3'))));
  for (const wrong of [op('＞', '平均', '3'), op('＞', '平均', '2'), op('＝', '平均', '3'), op('≥', '總和', '3'), op('≥', '平均', '2')]) {
    const caught = !passesAll(task, use(wrong));
    // 「＝ 3」在這三組資料下剛好分得開，提示仍會說明要用哪種比較。
    assert.ok(caught || wrong.op === '＝', JSON.stringify(wrong));
    const slots = solution(task);
    slots.branch.COND = wrong;
    assert.equal(checkSlots(task, task.goal, slots, task.cases[0].values).id, 'branch');
  }
  const slots = solution(task);
  slots.branch.COND = op('＜', '平均', '3');
  assert.equal(branchAnswer(task, slots).flipped, true);
  slots.branch.COND = op('≥', '3', '平均');
  assert.equal(branchAnswer(task, slots).flipped, false);

  const grades = studioTask('sel-block-program');
  assert.ok(!passesAll(grades, current => { current.choose.COND = op('＞', '總分', '59'); }));
  const search = studioTask('1150801.html');
  assert.ok(!passesAll(search, current => { current.compare.COND = op('＞', '找到的位置', '0'); }));
  assert.ok(!passesAll(search, current => { current.compare.COND = op('＞', '位置', '清單的長度'); }));
  assert.ok(passesAll(search, current => { current.compare.COND = op('或', op('＜', '清單的長度', '位置'), op('≥', '找到的位置', '1')); }));
  const endless = solution(search);
  endless.compare.COND = op('＞', '找到的位置', '99');
  assert.match(runStudio(search, endless, search.cases[1].values).error, /停不下來/);
  const sorting = studioTask('1150805.html');
  assert.ok(!passesAll(sorting, current => { current.ifSwap.COND = op('＜', '左項', '右項'); }));
  assert.ok(passesAll(sorting, current => { current.ifSwap.COND = op('＜', '右項', '左項'); }));
  const stock = studioTask('1150806.html');
  assert.ok(!passesAll(stock, current => { current.checkStock.COND = op('≤', '待分配清單的長度', op('×', '參數 每隊需求', '2')); }));
  assert.ok(passesAll(stock, current => { current.checkStock.COND = op('＜', '待分配清單的長度', op('＋', '參數 每隊需求', '參數 每隊需求')); }));
  const average = studioTask('1150803.html');
  assert.ok(passesAll(average, current => { current.guard.COND = op('＜', '清單的長度', '1'); }));
  assert.ok(!passesAll(average, current => { current.average.VALUE = op('÷', '清單的長度', '總和'); }));
});

test('half-built conditions ask for the missing part and published drafts are converted', () => {
  const { checkSlots, readSlots, outdated } = window.BlockStudio;
  const plain = value => JSON.parse(JSON.stringify(value));
  const task = studioTask('1150702.html');
  const slots = window.BlockStudio.solution(task);
  slots.branch.COND = op('≥', '平均', '');
  assert.match(runStudio(task, slots, task.cases[0].values).error, /平均 ≥ □.*還有空格沒填/);
  assert.equal(checkSlots(task, task.goal, slots, {}, true).blank, true);

  const published = { blocks: task.goal, slots: { ...slots, branch: { A: '平均', B: '4' } } };
  assert.equal(outdated(task, published), true);
  assert.deepEqual(plain(readSlots(task, published).branch.COND), op('≥', '平均', '4'));
  assert.equal(outdated(task, { slots }), false);
  assert.deepEqual(plain(readSlots(task, { slots }).branch.COND), op('≥', '平均', ''));

  const average = studioTask('1150803.html');
  const converted = readSlots(average, { blocks: average.goal, slots: { addItem: { V: '總和', A: '總和', B: '' }, guard: { A: '清單的長度', B: '0' }, average: { A: '總和', B: '清單的長度' } } });
  assert.deepEqual(plain(converted.addItem.VALUE), op('＋', '總和', ''));
  assert.deepEqual(plain(converted.guard.COND), op('＝', '清單的長度', '0'));
  const search = studioTask('1150801.html');
  assert.equal(readSlots(search, { blocks: search.goal, slots: { compare: {} } }).compare.COND.op, '或');
  // 竄改過的草稿不能帶進奇怪的運算。
  const damaged = readSlots(task, { slots: { ...slots, branch: { COND: { op: 'eval', A: '1', B: '2' } } } });
  assert.equal(damaged.branch.COND, '');
});

test('a few blocks are enough to see something happen, like in Scratch', () => {
  const task = studioTask('1150704.html');
  const { solution, initial } = window.BlockStudio;
  const { values } = task.cases[0];
  const attempt = (program, parents = {}, slots = Object.fromEntries(Object.entries(task.blocks).map(([id, block]) => [id, initial(block)]))) => {
    const trace = [];
    return { ...window.BlockProgram.execute(task, program, values, task.variables, undefined, undefined, parents, trace, slots), trace };
  };
  // 沒下筆：角色會動，但沒有線。
  const moved = attempt(['draw']);
  assert.equal(moved.error, undefined);
  assert.equal(moved.points, undefined);
  assert.equal(moved.trace.at(-1).at[0], 10);
  // 先走再下筆：線從角色所在的位置開始。
  assert.equal(attempt(['draw', 'pen']).points[0][0], 10);
  // 沒有先設定長度：從 0 開始，照樣畫得出來，並說明原因。
  const inside = { update: 'repeatBlock', draw: 'repeatBlock', corner: 'repeatBlock' };
  const spiral = attempt(['pen', 'repeatBlock', 'update', 'draw', 'corner'], inside, solution(task, values));
  assert.equal(spiral.points.length, 9);
  assert.match([...spiral.tips].join(), /「長度」還沒有先設定/);
});

test('drawings keep their real size while any size of the right shape passes', () => {
  for (const [key, block] of [['1150703.html', 'side'], ['1150705.html', 'polygonSide'], ['polygon-fixed-block-program', 'side']]) {
    const task = studioTask(key);
    for (const { values } of task.cases) {
      const [normal, double] = ['35', '70'].map(step => {
        const slots = window.BlockStudio.solution(task, values);
        slots[block].STEP = step;
        return runStudio(task, slots, values);
      });
      assert.ok(normal.passed && double.passed, key);
      assert.ok(Math.abs(double.points[1][0] - normal.points[1][0] * 2) < 1e-9, `${key} 沒有照實放大`);
    }
  }
  const lines = studioTask('1150702.html');
  const { values } = lines.cases[0];
  const picture = lines.picture(runStudio(lines, window.BlockStudio.solution(lines, values), values));
  assert.equal(picture.bars.map(({ value }) => value).join(), '1,2,3');
  assert.equal(picture.mean, 2);
});

test('function lessons run a partial program instead of refusing, but do not pass it', () => {
  for (const key of ['1150705.html', '1150706.html', '1150806.html']) {
    const task = studioTask(key), { values } = task.cases[0];
    const attempt = program => window.BlockProgram.execute(task, program, values, task.variables, undefined, undefined, task.goalParents, [], window.BlockStudio.solution(task, values));
    assert.equal(attempt(task.goal).passed, true, key);
    const definitions = task.goal.filter(id => task.blocks[id].define);
    const first = task.goal.find(id => !task.goalParents[id] && !task.blocks[id].define);
    const partial = attempt([first, ...definitions]);
    assert.equal(partial.passed, false, key);
    assert.ok(partial.structure, `${key} 沒有說明函式還缺什麼`);
  }
});

test('running a board without connected blocks leaves no empty step to replay', () => {
  for (const key of studioKeys) {
    const task = studioTask(key), trace = [];
    const result = window.BlockProgram.execute(task, [], task.cases[0].values, task.variables, undefined, undefined, {}, trace, window.BlockStudio.solution(task));
    assert.match(result.error, /先加入積木/);
    assert.equal(trace.length, 0, key);
  }
});

test('long runs still end on the real result and endless ones stop in Chinese', () => {
  const task = studioTask('1150705.html'), { values } = task.cases[0];
  const attempt = count => {
    const slots = window.BlockStudio.solution(task, values), trace = [];
    for (const slot of Object.values(slots)) if (Object.hasOwn(slot, 'COUNT')) slot.COUNT = count;
    return { trace, result: window.BlockProgram.execute(task, task.goal, values, task.variables, undefined, undefined, task.goalParents, trace, slots) };
  };
  const long = attempt('40');
  assert.equal(long.trace.cut, true);
  assert.equal(long.trace.at(-1).phase, 'final');
  assert.equal(long.trace.at(-1).points, long.result.points.length);
  assert.match(attempt('200').result.error, /執行太多步/);
});

test('programs that only match one set of data by luck do not pass every case', () => {
  const lucky = (key, block, name, value) => {
    const task = studioTask(key);
    assert.ok(task.cases.some(({ values }) => {
      const slots = window.BlockStudio.solution(task, values);
      assert.ok(Object.hasOwn(slots[block], name), `${key} ${block}.${name}`);
      slots[block][name] = value;
      return !runStudio(task, slots, values).passed;
    }), `${key} ${block}.${name}=${value}`);
  };
  lucky('shuffle-block-program', 'add', 'I', '原牌堆的長度');
  for (const value of ['1', '清單的長度']) {
    const task = studioTask('1150803.html');
    const [id, part] = Object.entries(task.blocks).flatMap(([id, block]) => block.parts.filter(part => part.bool).map(part => [id, part]))[0];
    assert.ok(task.cases.some(({ values }) => {
      const slots = window.BlockStudio.solution(task, values);
      slots[id][part.slot] = { op: '＝', A: '總和', B: value };
      return !runStudio(task, slots, values).passed;
    }), `總和＝${value}`);
  }
});

test('no student-facing text leaks undefined or NaN when setup blocks are missing', () => {
  for (const key of studioKeys) {
    const task = studioTask(key), { values } = task.cases[0];
    for (const missing of task.goal) {
      if (task.blocks[missing].define) continue;
      const result = window.BlockProgram.execute(task, task.goal.filter(id => id !== missing && task.goalParents?.[id] !== missing), values,
        task.variables, task.branch?.solution, undefined, task.goalParents || {}, [], window.BlockStudio.solution(task, values));
      assert.doesNotMatch(JSON.stringify([result.text, result.rows, result.error, result.tips, result.structure]) || '', /undefined|NaN|Infinity/, `${key} 少了 ${missing}`);
    }
  }
});

test('the two-way stop condition gives a different hint once the 或 block is in place', () => {
  const task = studioTask('1150801.html'), { values } = task.cases[0];
  const ask = condition => {
    const slots = window.BlockStudio.solution(task, values);
    const id = task.goal.find(item => task.blocks[item].parts.some(part => part.bool));
    slots[id].COND = condition;
    return window.BlockStudio.checkSlots(task, task.goal, slots, values).question;
  };
  assert.match(ask(''), /把「或」拖進來/);
  const started = ask({ op: '或', A: '', B: { op: '＞', A: '位置', B: '清單的長度' } });
  assert.doesNotMatch(started, /拖進來/);
  assert.match(started, /已經找到/);
});

test('every slot hint highlights exactly one short key phrase and stays readable on a phone', () => {
  let count = 0;
  for (const key of studioKeys) {
    const task = studioTask(key);
    const { ask } = Object.fromEntries([['ask', Object.entries(task.blocks).flatMap(([id, block]) => Object.entries(block.ask).map(([name, text]) => [`${key} ${id}.${name}`, text]))]]);
    for (const [where, text] of ask) {
      count++;
      const marks = text.match(/\[\[[^\]]+\]\]/g) || [];
      assert.equal(marks.length, 1, `${where} 要剛好標一個重點`);
      assert.ok(marks[0].length - 4 <= 16, `${where} 標示太長`);
      assert.ok(text.replace(/\[\[|\]\]/g, '').length <= 56, `${where} 提示太長`);
    }
    // 要用算式回答的格子，都要說從哪裡拿積木。
    for (const id of task.goal) for (const part of task.blocks[id].parts.filter(item => item.slot)) {
      const { answers } = part;
      if (answers.length && answers.every(answer => typeof answer === 'object')) assert.match(task.blocks[id].ask[part.slot] || '', /從「運算」/, `${key} ${id}.${part.slot}`);
    }
  }
  assert.ok(count > 80);
});

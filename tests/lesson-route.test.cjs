const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const CourseScenarios = require('../course-scenarios.js');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const catalog = { window: {} };
vm.runInNewContext(read('lesson-assessments.js'), catalog);
vm.runInNewContext(read('lesson-labels.js'), catalog);
const pages = [7, 8].flatMap(grade => [1, 2, 3, 4, 5, 6].map(lesson => `1150${grade}0${lesson}.html`));
const LessonProofs = require('../lesson-proofs.js');
const retiredAssembly = {
  '1150703.html': ['route-pen-line', 'route-square-manual-panel', 'route-square-loop-panel'],
  '1150705.html': ['route-define-polygon', 'route-assemble-mandala', 'route-nested-block'],
  '1150706.html': ['route-defense-program'],
  '1150804.html': ['route-initialize-list', 'route-draw-and-remove']
};

new vm.Script(read('lesson-route.js'), { filename: 'lesson-route.js' });

{
  const window = { CourseScenarios, TeacherDemo: { isOn: () => false } };
  const source = read('lesson-route.js').replace('  window.LessonRoute =', '  window.packBookPages = packBookPages;\n  window.LessonRoute =');
  vm.runInNewContext(source, { window });
  const pack = (blocks, height) => JSON.parse(JSON.stringify(window.packBookPages(
    blocks.map(([start, end, heading]) => ({ start, end, heading })), height)));
  assert.deepEqual(pack([[6, 180], [220, 560], [220, 655], [680, 815]], 600),
    [{ start: 6, end: 180 }, { start: 220, end: 815 }], 'keeps both columns together and uses the gap between cards');
  assert.deepEqual(pack([[0, 80], [100, 540], [570, 630]], 500),
    [{ start: 0, end: 80 }, { start: 100, end: 540 }, { start: 570, end: 630 }], 'keeps the whole activity on the next page');
  assert.deepEqual(pack([[0, 140], [160, 1100], [1140, 1300]], 600),
    [{ start: 0, end: 140 }, { start: 160, end: 1100 }, { start: 1140, end: 1300 }], 'keeps an oversized activity on its own page');
  assert.deepEqual(pack([[0, 45, true], [55, 800]], 600),
    [{ start: 0, end: 800 }], 'keeps a heading with its activity even on a short screen');
}

for (const page of pages) {
  const html = read(page);
  const assessments = html.indexOf('src="lesson-assessments.js"');
  const guide = html.indexOf('src="learning-guides.js"');
  const engine = html.indexOf('src="lesson-route.js"');
  const proofs = html.indexOf('src="lesson-proofs.js"');
  const programScript = html.indexOf('src="block-program.js"');
  const preview = html.indexOf('src="lesson-preview.js"');
  const routes = html.indexOf('src="lesson-routes.js"');
  assert.ok(html.includes('href="lesson-route.css"'), `${page} should load the route styles`);
  assert.ok(assessments !== -1 && assessments < guide && guide < engine && engine < routes, `${page} should load assessment data, guide and routes in order`);
  assert.ok(proofs >= 0 && proofs < engine, `${page} should load the proof tools before the route`);
  assert.ok(programScript >= 0 && programScript < preview && preview < routes, `${page} should load the result preview before starting the route`);

  let started;
  const window = {
    LessonLabels: catalog.window.LessonLabels,
    LessonAssessments: catalog.window.LessonAssessments,
    CourseScenarios,
    LearningGuide: catalog.window.LessonAssessments[page],
    LessonRoute: { start: config => { started = config; } }
  };
  vm.runInNewContext(read('block-program-tasks.js'), { window });
  vm.runInNewContext(read('lesson-routes.js'), { window, location: { pathname: `/${page}` } });
  assert.ok(started, `${page} should start a learning route`);
  assert.equal(started.lesson.id, page);
  assert.equal(started.lesson.title, catalog.window.LessonAssessments[page].title);
  const { steps, references = [], program, extraPrograms, next, teacherFinish } = started;
  for (const id of retiredAssembly[page] || []) {
    const index = html.indexOf(`id="${id}"`);
    assert.ok(index >= 0 && html.slice(Math.max(0, index - 480), index).includes('hidden data-retired-assembly'),
      `${page}: keep ${id} outside the student activities even when an active region contains it`);
    assert.ok(!steps.some(step => JSON.stringify(step.anchors || []).includes(`#${id}"`)));
  }
  assert.equal(started.freeAssembly, true);
  for (const exercise of [program, ...Object.values(extraPrograms || {})]) {
    assert.equal(exercise.assembly(exercise).task.freeAssembly, true);
  }
  assert.equal(steps[0].title, '認識任務');
  assert.equal(steps[0].anchors[0], '#learning-guide');
  assert.equal(steps[0].checks, undefined, `${page}: introduction has no completion checklist`);
  const { entry } = steps[0];
  if (page === '1150801.html') {
    const { tool, chip, pack } = CourseScenarios.active.inventory.items;
    assert.deepEqual(Array.from(entry.items), [tool.label, chip.label, pack.label]);
    assert.ok([0, 1].includes(entry.correct), "only an earlier list entry may be requested");
    assert.equal(entry.choices, undefined);
  } else {
    assert.equal(entry, undefined, `${page}: students can start directly`);
  }
  assert.deepEqual(Array.from(steps.slice(-2), step => step.title), ['換題練習', '離堂任務'], `${page} should end with practice and the exit task`);
  assert.ok(steps.filter(step => step.response).every(step => step.answerFormat), `${page}: written responses state what belongs in the answer`);
  assert.ok(program?.cases.length && steps.some(step => step.anchors.includes('#block-program')), `${page} should include the simulator step`);
  assert.ok(program.flow?.length >= 3, `${page}: the simulator has a flowchart`);
  assert.ok(steps.slice(1).some(step => step.period === 1 && !step.optional), `${page}: first period has required work`);
  for (const step of steps.slice(1).filter(step => !step.optional)) {
    assert.ok(step.activity || step.response || step.submission, `${page}: ${step.title} requires student work`);
    for (const part of step.parts?.slice(0, -1) || []) {
      assert.ok(part.activity, `${page}: ${part.title} requires an activity before the next part`);
    }
  }
  const secondPeriod = steps.findIndex(step => step.period === 2);
  assert.ok(secondPeriod > 1 && steps.slice(secondPeriod).every(step => step.period === 2), `${page}: clear second period boundary`);
  if (page === '1150703.html') {
    assert.equal(steps[secondPeriod].anchors[0], '#polygon-fixed-block-program');
    assert.equal(steps[secondPeriod].activity.selector, '#polygon-fixed-block-program[data-program-two-runs]');
    assert.equal(steps[secondPeriod + 1].anchors[0], '#polygon-rule');
    assert.equal(steps[secondPeriod + 2].anchors[0], '#block-program');
    assert.equal(extraPrograms['polygon-fixed-block-program'].variables, undefined);
  } else {
    assert.equal(steps[secondPeriod].anchors.includes('#block-program'), !['1150701.html', '1150803.html'].includes(page));
  }
  const firstOptional = steps.findIndex(step => step.optional);
  if (firstOptional >= 0) assert.ok(steps.slice(firstOptional, -1).every(step => step.optional), `${page}: extensions follow required activities`);
  if (page === '1150702.html') {
    for (const [index, id, label] of [[1, 'seq', '開始平均數實作'], [2, 'sel', '開始及格判斷實作'], [3, 'rep', '開始累加實作']]) {
      const step = steps[index];
      assert.equal(step.parts[0].nextLabel, label);
      assert.equal(step.parts[0].reviewNextLabel, '重做積木實作');
      assert.equal(step.parts[0].completionAnchor, `#${id}-flow-completion`);
      assert.ok(html.includes(`id="${id}-flow-completion"`));
      assert.equal(step.parts[0].earlyCompletion.anchor, `#${id}-demo-completion`);
      assert.equal(step.parts[0].earlyCompletion.until, `#${id}-ipo-msg[data-lesson-activity]`);
      assert.ok(html.includes(`id="${id}-demo-completion" data-l2-progress`));
      assert.ok(step.parts[0].activity.selector.includes(`#${id}-flow-msg[data-lesson-activity]`));
      assert.equal(step.parts[1].anchors[0], `#${id}-block-program`);
      assert.equal(step.parts[1].resume, true);
      window.structureFlowHint = structure => structure;
      assert.equal(step.parts[1].flowHint(), id);
      assert.equal(step.activity.selector, `#${id}-block-program[data-program-passed]`);
      assert.equal(extraPrograms[`${id}-block-program`].cases.length, 2);
      assert.equal(extraPrograms[`${id}-block-program`].shufflePalette, true);
    }
  }
  const lessonProgram = steps.find(step => step.anchors.includes('#block-program'));
  if (page.startsWith('11507')) {
    assert.ok(!lessonProgram.optional, `${page}: block programming is required`);
    assert.match(lessonProgram.activity.selector, /data-program-passed/);
  }
  if (page === '1150701.html') {
    assert.equal(steps[2], lessonProgram);
    assert.ok(!lessonProgram.optional);
  }
  if (page === '1150704.html') {
    const spiral = steps[1];
    assert.equal(spiral.anchors[0], '#route-spiral-prediction');
    assert.ok(html.includes('id="route-spiral-prediction"'));
    assert.ok(spiral.activity.selector.includes('#spiral-feedback[data-lesson-activity]'));
    assert.doesNotMatch(html, /src="spiral-blocks\.js"|id="loop-target-container"/);
  }
  const redraw = {
    '1150703.html': ['poly', 'poly-angle'],
    '1150704.html': ['spiral', 'spiral-prediction-task'],
    '1150705.html': ['mandala', 'mandala-prediction-task']
  }[page];
  if (redraw) {
    const [prefix, input] = redraw;
    assert.match(html, new RegExp(`id="${prefix}-feedback"[^>]*>[^<]*</div>\\s*<div class="lesson-next-case">\\s*<button[^>]*id="${prefix}-new-case"[^>]*aria-controls="${input}"[^>]*>3\\. 再產生一題</button>`));
  }
  for (const answer of ({
    '1150703.html': [/正多邊形積木範例/],
    '1150704.html': [/設定探測車指令/, /螺旋圖形的積木範例/, /spiral-formula-reveal/],
    '1150705.html': [/動態變數架構預覽/, /id="v-func-call"/]
  })[page] || []) {
    assert.doesNotMatch(html, answer, `${page}: the drawing preview must not reveal an assembly solution`);
  }
  if (page === '1150802.html') {
    assert.match(steps[1].parts[0].activity.selector, /#melody-index-check\[data-lesson-activity\]/);
    assert.equal(steps[1].anchors[0], '#melody-index-check');
    const questionPanel = html.match(/<form id="melody-index-check" data-book-unit[^>]*>([\s\S]*?)<\/form>/)?.[1];
    assert.match(questionPanel, /id="melody-index-example"[\s\S]*?設為 1[\s\S]*?加 1[\s\S]*?id="melody-index-first"[\s\S]*?id="melody-index-after"/,
      'the program excerpt stays with both answer fields when the book paginates');
    assert.match(questionPanel, /<details[^>]*>[\s\S]*?id="route-music-pseudocode"[\s\S]*?id="route-music-blocks"[\s\S]*?<\/details>/);
    assert.equal(steps[2], lessonProgram);
    assert.equal(steps[3].title, '錄音與素材判斷');
    assert.match(lessonProgram.activity.selector, /data-program-two-runs/);
  }
  if (page === '1150803.html') {
    assert.equal(steps[4], lessonProgram);
    assert.ok(!lessonProgram.optional);
  }
  if (page === '1150805.html') {
    const shuffle = steps[1];
    assert.equal(shuffle.parts[1].anchors[0], '#shuffle-block-program');
    assert.ok(extraPrograms['shuffle-block-program'].flow?.length >= 3);
    assert.equal(shuffle.parts[1].activity.selector, '#shuffle-block-program[data-program-passed]');
    assert.equal(shuffle.parts[2].anchors[0], '#sorting-lab');
    assert.equal(shuffle.parts[2].resume, true);
    assert.equal(shuffle.activity.selector, '#sorting-lab[data-lesson-activity]');
    assert.equal(extraPrograms['shuffle-block-program'].cases.length, 2);
  }
  assert.match(html, /src="block-program\.js"/);
  assert.doesNotMatch(html, /scratch\.mit\.edu|href="[^"]*\.sb3/i);
  const practice = steps.at(-2);
  assert.equal(practice.optional, page !== '1150801.html', `${page}: only grade 8 lesson 1 requires practice`);
  assert.equal(practice.activity.selector, '#adaptive-practice[data-lesson-activity]');
  assert.ok(!steps.at(-1).optional, `${page}: submission is the last required step`);
  assert.ok(steps.at(-1).submission && steps.at(-1).response, `${page}: exit requires an answer and submission confirmation`);
  const referenceIds = [...html.matchAll(/<details id="(route-lesson-(?:objectives|key-points))"/g)].map(([, id]) => `#${id}`);
  assert.deepEqual(Array.from(references), referenceIds, `${page}: lesson references belong in the header`);
  assert.ok(steps.every(step => (step.anchors || []).every(anchor => !referenceIds.includes(anchor))), `${page}: references should remain available during each step`);
  for (const step of steps.slice(1)) {
    assert.ok(step.todo && step.todo.length > 8, `${page} / ${step.title}: needs a clear instruction`);
    assert.ok(Array.isArray(step.checks) && step.checks.length, `${page} / ${step.title}: needs completion checks`);
    assert.ok(Array.isArray(step.hints) && step.hints.length, `${page} / ${step.title}: needs at least one hint`);
    assert.ok(step.activity?.selector && step.activity?.pending || step.response, `${page} / ${step.title}: needs observable work or a written answer`);
    if (step.anchors?.length > 1) {
      assert.equal(step.parts.reduce((count, part) => count + (part.anchorCount || 1), 0), step.anchors.length);
      assert.ok(step.parts.every(part => part.title && part.todo));
    }
  }
  if (html.includes('curriculum-labs.js') && page !== '1150806.html') {
    assert.ok(steps.some(step => (step.anchors || []).includes('#curriculum-lab')));
  }
  const simulators = new Set(['#block-program', ...Object.keys(extraPrograms || {}).map(id => '#' + id)]);
  const generated = new Map([['#learning-guide', 'learning-guides.js'], ['#adaptive-practice', 'adaptive-practice.js'], ['#curriculum-lab', 'curriculum-labs.js'], ['#sorting-lab', 'curriculum-labs.js']]);
  for (const locator of steps.flatMap(step => [...(step.anchors || []), ...(step.parts || []).flatMap(part => part.anchors || [])])) {
    const selectors = typeof locator === 'string' ? [locator] : locator.common || [locator.up];
    for (const selector of selectors) {
      assert.match(selector, /^#[\w-]+$/, `${page}: use a fixed ID`);
      if (simulators.has(selector)) {
        assert.ok(html.includes('src="lesson-route.js"'));
      } else if (generated.has(selector)) {
        const file = generated.get(selector);
        assert.ok(html.includes(`src="${file}"`));
        assert.ok(read(file).includes(`.id = '${selector.slice(1)}'`));
      } else {
        assert.equal(html.split(`id="${selector.slice(1)}"`).length - 1, 1, `${page}: missing or duplicate ${selector}`);
      }
    }
  }
  const lesson = Number(page[6]);
  assert.equal(next?.href, lesson < 6 ? `1150${page[4]}0${lesson + 1}.html` : undefined);
  assert.equal(teacherFinish.href, `1150${page[4]}00.html`);
}

// Exercise the preview clock and the first-view requirement without waiting in real time.
{
  let now = 0;
  let frameId = 0;
  const frames = new Map();
  function advance(milliseconds) {
    now += milliseconds;
    const ready = [...frames.values()];
    frames.clear();
    ready.forEach(callback => callback(now));
  }
  function node() {
    const handlers = new Map();
    return {
      dataset: {}, style: {}, classList: { add() {}, remove() {} },
      get valueAsNumber() { return Number(this.value); },
      setAttribute(name, value) { this[name] = value; },
      removeAttribute(name) { delete this[name]; },
      toggleAttribute() {}, querySelectorAll: () => [],
      addEventListener: (type, callback) => handlers.set(type, callback),
      click: () => handlers.get('click')?.(), input: () => handlers.get('input')?.()
    };
  }
  const document = {
    hidden: false, addEventListener(_name, callback) { this.visibility = callback; },
    createElement() {
      const root = node();
      const controls = new Map(['play', 'finish', 'seek', 'time', 'watch'].map(name => [`[data-preview-${name}]`, node()]));
      const groups = new Map();
      root.querySelector = selector => controls.get(selector);
      root.querySelectorAll = selector => {
        if (!groups.has(selector)) groups.set(selector, [...root.innerHTML.matchAll(new RegExp(`<\\w+\\b[^>]*\\s${selector.slice(1, -1)}(?:="([^"]+)")?(?=\\s|>)[^>]*>`, 'g'))]
          .map(match => Object.assign(node(), { disabled: /\sdisabled(?=\s|>)/.test(match[0]), dataset: { previewChapter: match[1] } })));
        return groups.get(selector);
      };
      return root;
    }
  };
  const window = { CourseScenarios, matchMedia: () => ({ matches: false }) };
  const runtime = { window, document, performance: { now: () => now },
    requestAnimationFrame(callback) { frames.set(++frameId, callback); return frameId; },
    cancelAnimationFrame: id => frames.delete(id) };
  for (const file of ['block-program-tasks.js', 'block-program.js', 'lesson-preview.js']) vm.runInNewContext(read(file), runtime);
  const host = { append(root) { this.preview = root; } };
  const previewFocus = {
    '1150701.html': /事件｜何時開始[\s\S]*?變數｜記住數值[\s\S]*?素材授權/,
    '1150702.html': /輸入[\s\S]*?離開迴圈[\s\S]*?平均達到 3/,
    '1150703.html': /3 次 × 90° ＝ 270°[\s\S]*?3 次 × 120° ＝ 360°[\s\S]*?5 次 × 72° ＝ 360°[\s\S]*?360° ÷ 7/,
    '1150704.html': /先更新，再移動<\/span><strong>第一輪走 10 點<\/strong>[\s\S]*?先移動，再更新<\/span><strong>第一輪走 0 點/,
    '1150705.html': /只換邊數 N[\s\S]*?5 × 10 ＝ 50[\s\S]*?只把圖形數 X 從 12 改成 10/,
    '1150706.html': /重測前 → 重測後<\/span><strong>48 → 32/,
    '1150801.html': /清單長度[\s\S]*?找到第一筆[\s\S]*?找不到/,
    '1150802.html': /聽原本旋律[\s\S]*?聽換音後/,
    '1150803.html': /350 ÷ 3[\s\S]*?80 ÷ 1 ＝ 80[\s\S]*?不能用總和除以 0/,
    '1150804.html': /已選人數[\s\S]*?下一輪只從留下的候選人抽/,
    '1150805.html': /第一輪結束[\s\S]*?兩邊相等，不交換[\s\S]*?比完 4 輪就停止/,
    '1150806.html': /建立裝備庫[\s\S]*?剛好分完<\/td><td>12／12<\/td><td>剩 0 件/
  };
  for (const page of pages) {
    assert.ok(window.LessonPreview.mount(page, host), `${page}: the required preview must load`);
    assert.match(host.preview.innerHTML, /data-preview-chapter=/, `${page}: named preview chapters`);
    assert.match(host.preview.innerHTML, /max="[1-9]\d+"[^>]*data-preview-seek/, `${page}: positive preview duration`);
    assert.match(host.preview.innerHTML, previewFocus[page], `${page}: opening models the lessons' core behavior`);
  }
  window.LessonPreview.mount('1150704.html', host);
  assert.match(host.preview.innerHTML, /將「長度」設為<\/span><strong>0 點/);
  assert.match(host.preview.innerHTML, /將「長度」增加 10 點<\/span><strong>0 ＋ 10 ＝ 10/);
  assert.match(host.preview.innerHTML, /前三段走 10、20、30 點/);
  window.LessonPreview.mount('1150801.html', host);
  assert.match(host.preview.innerHTML, /變數「最後登記」<\/span><strong>導航晶片<\/strong>[\s\S]*?清單「登記紀錄」/);
  assert.match(host.preview.innerHTML, /變數「最後登記」<\/span><strong>補給包<\/strong>[\s\S]*?<li>🔫 雷射光槍<\/li><li>導航晶片<\/li><li class="is-active">補給包<\/li>/);
  window.LessonPreview.mount('1150802.html', host);
  assert.match(host.preview.innerHTML, /索引加 1｜1 → 2/);
  assert.match(host.preview.innerHTML, /沒有可讀的下一項，迴圈停止/);
  assert.match(host.preview.innerHTML, /只替換第 3 項<\/span><strong>67 → 69/);
  let completions = 0;
  const preview = window.LessonPreview.mount('1150702.html', host, { required: true, onComplete: () => completions++ });
  assert.match(host.preview.innerHTML, /6 ÷ 3 ＝ 2/);
  assert.match(host.preview.innerHTML, /平均達到 3 嗎？[\s\S]*?未達標/);
  const chapters = host.preview.querySelectorAll('[data-preview-chapter]');
  const chapter = chapters.at(-1);
  const play = host.preview.querySelector('[data-preview-play]');
  const finish = host.preview.querySelector('[data-preview-finish]');
  const seek = host.preview.querySelector('[data-preview-seek]');
  assert.equal(chapter.disabled, false);
  chapter.click();
  assert.ok(seek.valueAsNumber > 0);
  assert.equal(chapter['aria-current'], 'step');
  assert.equal(frames.size, 0);
  play.click();
  assert.equal(finish.disabled, true);
  advance(60000);
  assert.equal(completions, 0, 'jumping to and playing the last chapter leaves the preceding chapters unfinished');
  assert.equal(play.textContent, '補看未播放處');
  play.click();
  advance(500);
  play.click();
  const paused = seek.valueAsNumber;
  advance(60000);
  assert.equal(seek.valueAsNumber, paused, 'pausing preserves position');
  play.click();
  assert.equal(completions, 0);
  document.hidden = true;
  document.visibility();
  advance(120000);
  document.hidden = false;
  document.visibility();
  advance(500);
  assert.equal(seek.valueAsNumber, paused + 500, 'background time is excluded from playback');
  assert.equal(completions, 0);
  preview.setVisible(false);
  assert.equal(completions, 0);
  preview.setVisible(true);
  seek.value = '0';
  seek.input();
  assert.equal(chapters[0]['aria-current'], 'step');
  advance(60000);
  assert.equal(completions, 0, 'scrubbing does not count as playback');
  play.click();
  advance(60000);
  assert.equal(completions, 1);
  play.click();
  assert.equal(finish.disabled, false);
  finish.click();
  assert.equal(completions, 1);
}

// Exercise the student view across a task with two interactive panels.
{
  function element(parent) {
    const children = [];
    const attrs = new Set();
    const listeners = {};
    const button = {};
    const message = {};
    const criteria = {};
    const criteriaCount = {};
    const flowContent = {};
    const countdown = {};
    const proofControl = { addEventListener() {} };
    const entryStatus = {};
    const entryAdd = { addEventListener(_name, click) { this.click = click; } };
    const entryPositions = [0, 1, 2].map(position => ({ dataset: { entryPosition: String(position) },
      parentElement: {}, focus() {}, setAttribute() {} }));
    const node = {
      children, parentElement: parent, isConnected: true,
      classList: { add() {} }, style: { setProperty() {} },
      contains: other => other === node || children.some(child => child.contains(other)),
      setAttribute: name => attrs.add(name), removeAttribute: name => attrs.delete(name),
      hasAttribute: name => attrs.has(name),
      toggleAttribute(name, on) { if (on) attrs.add(name); else attrs.delete(name); },
      after(...siblings) { for (const sibling of siblings) sibling.parentElement = node.parentElement; },
      append(child) { child.parentElement = node; },
      before() {}, focus() {}, querySelectorAll: selector => selector === '[data-entry-position]' ? entryPositions : [],
      querySelector: selector => ({ '[data-action="done"]': button, '.lesson-route__msg': message,
        '[data-route-criteria]': criteria, '[data-route-criteria-count]': criteriaCount,
        '[data-flow-hint-content]': flowContent, '[data-flow-hint-seconds]': countdown,
        '[data-proof-download]': proofControl, '[data-proof-check]': proofControl,
        '[data-entry-add]': entryAdd, '[data-entry-value]': entryStatus, '[data-entry-prompt]': entryStatus })[selector],
      addEventListener: (name, callback) => { listeners[name] = callback; },
      showModal() { this.open = true; },
      close() { this.open = false; listeners.close?.(); },
      action: (name, data = {}) => listeners.click({ target: { closest: selector => selector === '[data-action]' ? { dataset: { action: name, ...data } } : null } }),
      pickEntry: position => listeners.click({ target: { closest: selector => selector === '[data-entry-position]' ? entryPositions[position] : null } }),
      input: value => listeners.input({ target: { matches: selector => selector === '[data-response]', value } }),
      submit: checked => listeners.change({ target: { closest: selector => selector === '[data-check]' ? { checked, dataset: { check: '0' } } : null } }),
      node: index => listeners.click({ target: { closest: () => ({ dataset: { node: String(index) } }) } }),
      compareDocumentPosition: () => 0,
      button
    };
    if (parent) parent.children.push(node);
    return node;
  }
  const body = element();
  const intro = element(body);
  const missionCard = element(intro);
  intro.querySelector = selector => selector === '.learning-guide__card' ? missionCard : undefined;
  const guide = element(body);
  const main = element(body);
  const firstFrame = element(main);
  const secondFrame = element(body);
  const first = element(firstFrame);
  const flowControls = element(first);
  const second = element(secondFrame);
  const practice = element(body);
  const legacy = element(main);
  const start = element(guide);
  const startSecond = element(guide);
  let advanceOpening;
  let beginSecond;
  let preview;
  start.addEventListener = (_, callback) => { advanceOpening = callback; };
  startSecond.addEventListener = (_, callback) => { beginSecond = callback; };
  const lookup = new Map([['main', main], ['#learning-guide', guide], ['[data-lesson-start]', start], ['#first', first],
    ['.learning-guide__status', element(guide)],
    ['[data-lesson-second]', startSecond], ['#flow-controls', flowControls], ['#second', second], ['#block-program', practice]]);
  const created = [];
  const document = {
    body, querySelector: selector => lookup.get(selector),
    getElementById: id => id === 'learning-guide-heading' ? intro : undefined,
    createElement: () => { const node = element(); created.push(node); return node; }
  };
  let refresh;
  let savedRoute;
  let now = 0;
  const flowTimers = new Map();
  function advanceCountdown(milliseconds) {
    const [[callback, due]] = flowTimers;
    now += milliseconds;
    assert.ok(now >= due);
    flowTimers.delete(callback);
    callback();
  }
  const reviewed = [];
  const window = {
    CourseScenarios, TeacherDemo: { isOn: () => false }, LessonProofs, dispatchEvent() {},
    LessonPreview: { mount(_page, _host, options) { preview = options; return { setVisible() {} }; } }
  };
  vm.runInNewContext(read('lesson-route.js'), {
    window, document, location: { pathname: '/test.html' },
    localStorage: { getItem: () => savedRoute, setItem: (_, value) => { savedRoute = value; } },
    MutationObserver: class { constructor(callback) { refresh = callback; } observe() {} },
    setTimeout(callback, delay) {
      if (delay !== 300) { flowTimers.set(callback, now + delay); return callback; }
      callback();
      return 0;
    }, performance: { now: () => now }, clearTimeout: callback => flowTimers.delete(callback), requestAnimationFrame() {}, Event: class {}, Node: {}
  });
  const config = { lesson: { id: '1150702.html', title: '程式三大結構' },
    program: { flow: ['輸入資料', { label: '資料有符合條件嗎？', branches: ['有 → 納入結果', '沒有 → 跳過'] }, '顯示結果'] }, steps: [
    { title: '看任務', anchors: ['#learning-guide'] },
    { title: '完成兩項操作', anchors: ['#first'], review: reviewing => reviewed.push(reviewing),
      parts: [
        { title: '第一項', nextLabel: '開始實作', completionAnchor: '#flow-controls',
          reviewTodo: '重新排列流程圖', reviewNextLabel: '重做積木實作',
          activity: { selector: '#first-passed', pending: '先完成第一項。' } },
        { title: '第二項', anchors: ['#second'], resume: true }
      ],
      activity: { selector: '#both-passed', pending: '先完成兩項。', criteria: [
        { selector: '#first-passed', label: '完成第一項', pending: '先完成第一項。' },
        { selector: '#both-passed', label: '完成第二項', pending: '再完成第二項。' }
      ] } },
    { title: '再做一題' },
    { title: '積木程式實作', period: 2, anchors: ['#block-program'], activity: { selector: '#practice-passed', pending: '先比對積木。' } },
    { title: '選做', optional: true },
    { title: '交件', checks: ['試跑並記錄結果'], response: '你改了哪一個條件或次數？', submission: true,
      questions: { before: '先猜結果會怎麼變？', during: '哪一輪開始不同？', after: '變化的原因是什麼？' } }
  ] };
  window.LessonRoute.start(config);
  const [panel, completion, progress] = created;
  const hidden = item => item.hasAttribute('data-route-locked') || item.hasAttribute('data-route-outside-task') ||
    Boolean(item.parentElement && hidden(item.parentElement));
  assert.equal(hidden(intro), false);
  assert.ok(hidden(first) && hidden(second));
  assert.equal(preview.required, true);
  assert.equal(start.disabled, true);
  assert.equal(startSecond.disabled, true);
  assert.doesNotMatch(progress.innerHTML, /data-proof="(?:first|second|course)"/);
  assert.match(progress.innerHTML, /合併兩節完成證明/);
  advanceOpening();
  beginSecond();
  assert.equal(savedRoute, undefined);
  assert.ok(hidden(first) && hidden(practice));
  preview.onComplete();
  assert.equal(start.disabled, false);
  assert.equal(startSecond.disabled, false);
  advanceOpening();
  assert.ok(hidden(intro) && hidden(guide) && hidden(second) && hidden(legacy));
  assert.equal(hidden(first), false);
  assert.equal(completion.parentElement, flowControls);
  assert.match(completion.innerHTML, /開始實作/);
  assert.equal(completion.button.disabled, true);
  assert.match(completion.querySelector('[data-route-criteria]').innerHTML, /criterion-number[^>]*>1<.*[\s\S]*?待完成/);
  assert.match(completion.querySelector('.lesson-route__msg').textContent, /下一步做第 1 項/);
  lookup.set('#first-passed', first);
  refresh();
  assert.equal(completion.button.disabled, false);
  completion.action('done');
  assert.match(panel.innerHTML, /第二項/);
  assert.notEqual(completion.parentElement, flowControls);
  const paused = savedRoute;
  assert.equal(hidden(first), true);
  assert.equal(hidden(second), false);
  assert.equal(completion.button.disabled, true);
  assert.equal(completion.querySelector('[data-route-criteria-count]').textContent, '已完成 1／2 項');
  assert.match(completion.querySelector('.lesson-route__msg').textContent, /下一步做第 2 項.*再完成第二項/);
  completion.action('previous-part');
  assert.equal(reviewed.at(-1), true);
  assert.match(panel.innerHTML, /重新排列流程圖/);
  assert.doesNotMatch(panel.innerHTML, /重做積木實作/);
  assert.match(completion.innerHTML, /重做積木實作/);
  assert.equal(completion.parentElement, flowControls);
  assert.equal(completion.hidden, false);
  assert.ok(!hidden(first) && hidden(second));
  assert.equal(savedRoute, paused, 'review should keep the active part and its saved progress');
  completion.action('next-part');
  assert.equal(reviewed.at(-1), false);
  assert.ok(hidden(first) && !hidden(second));
  assert.equal(completion.button.disabled, true);
  lookup.set('#both-passed', second);
  completion.action('done');
  assert.ok(hidden(first) && hidden(second));
  progress.node(1);
  assert.equal(reviewed.at(-1), true);
  assert.ok(!hidden(first) && hidden(second));
  assert.doesNotMatch(completion.innerHTML, /data-action="review-program"/);
  lookup.delete('#first-passed');
  completion.action('next-part');
  assert.ok(hidden(first) && !hidden(second));
  assert.match(completion.innerHTML, /繼續：再做一題/);
  completion.action('review-next');
  assert.ok(hidden(first) && hidden(second));
  assert.match(completion.innerHTML, /前往積木程式實作/);
  completion.action('done');
  assert.equal(hidden(practice), false);
  assert.equal(completion.button.disabled, true);
  assert.match(progress.innerHTML, /data-proof="first"[^>]*>第一節完成證明/);
  assert.doesNotMatch(progress.innerHTML, /data-proof="(?:second|course)"/);
  progress.node(1);
  completion.action('next-part');
  assert.match(completion.innerHTML, /繼續：積木程式實作/);
  completion.action('review-program');
  assert.equal(hidden(practice), false);
  assert.equal(completion.button.disabled, true);
  lookup.set('#practice-passed', practice);
  completion.action('done');
  completion.action('skip');
  assert.match(panel.innerHTML, /交件/);
  assert.match(completion.innerHTML, /怎樣算達標[\s\S]*<label for="lesson-route-response" class="lesson-question" data-question-label="離堂題目">你改了哪一個條件或次數？<\/label>\s*<textarea id="lesson-route-response" data-response/);
  for (const label of ['操作前先在心裡猜', '操作中觀察', '做完後想一想']) {
    assert.ok(panel.innerHTML.includes(`class="lesson-question" data-question-label="${label}"`));
  }
  assert.equal(completion.button.disabled, true);
  completion.input('我增加了重複次數。');
  completion.action('done');
  for (const kind of ['first', 'second', 'course']) assert.match(panel.innerHTML, new RegExp(`data-proof="${kind}"`));
  const finished = savedRoute;
  progress.node(1);
  completion.action('next-part');
  assert.match(completion.innerHTML, /重做積木實作/);
  completion.action('review-program');
  assert.equal(hidden(practice), false);
  assert.match(completion.innerHTML, /回看：交件/);
  assert.doesNotMatch(completion.innerHTML, /回看：選做/);
  completion.action('review-next');
  assert.equal(hidden(practice), true);
  assert.match(panel.innerHTML, /class="lesson-question" data-question-label="題目">你改了哪一個條件或次數？[\s\S]*我的紀錄/);
  assert.match(completion.innerHTML, /回到終點/);
  completion.action('resume');
  assert.match(panel.innerHTML, /本課學習路線已完成/);
  assert.equal(savedRoute, finished, 'replaying an activity should preserve the completed route');
  savedRoute = paused;
  lookup.delete('#both-passed');
  config.steps[1].parts[1].flowHint = () => '<p>提示圖</p>';
  window.LessonRoute.start(config);
  const [resumedPanel, resumedCompletion] = created.slice(3);
  assert.match(resumedPanel.innerHTML, /第二項/);
  assert.ok(hidden(first) && !hidden(second));
  assert.match(resumedCompletion.innerHTML, /流程圖提示/);
  assert.doesNotMatch(resumedCompletion.innerHTML, /回看前一小步/);
  resumedCompletion.action('flow-hint');
  const dialog = created.at(-1);
  assert.equal(dialog.open, true);
  assert.equal(dialog.querySelector('[data-flow-hint-content]').innerHTML, '<p>提示圖</p>');
  const remaining = () => dialog.querySelector('[data-flow-hint-seconds]').textContent;
  assert.equal(remaining(), '5');
  assert.equal(flowTimers.size, 1);
  advanceCountdown(2000);
  assert.equal(remaining(), '3');
  dialog.close();
  assert.equal(flowTimers.size, 0);
  resumedCompletion.action('flow-hint');
  assert.equal(created.at(-1), dialog);
  assert.equal(dialog.open, true);
  assert.equal(remaining(), '5');
  assert.equal(flowTimers.size, 1);
  for (const seconds of ['4', '3', '2', '1']) {
    advanceCountdown(1000);
    assert.equal(dialog.open, true);
    assert.equal(remaining(), seconds);
  }
  advanceCountdown(1000);
  assert.equal(dialog.open, false);
  assert.equal(flowTimers.size, 0);
  assert.ok(hidden(first) && !hidden(second));
  assert.equal(resumedCompletion.button.disabled, true);
  assert.equal(savedRoute, paused);

  savedRoute = undefined;
  const lessonOffset = created.length;
  lookup.delete('#practice-passed');
  window.LessonRoute.start(config);
  const [secondPanel, secondCompletion, secondProgress] = created.slice(lessonOffset);
  assert.equal(startSecond.disabled, true);
  preview.onComplete();
  beginSecond();
  assert.match(secondPanel.innerHTML, /流程圖排序複習/);
  assert.match(secondPanel.innerHTML, /class="lesson-question" data-question-label="排序題"/);
  assert.match(secondProgress.innerHTML, /目前：流程圖排序複習/);
  assert.ok(hidden(guide) && hidden(first) && hidden(practice));
  assert.equal(secondCompletion.hidden, true);
  const deck = Array.from(secondPanel.innerHTML.matchAll(/data-card="(\d)"/g), match => Number(match[1]));
  assert.notDeepEqual(deck, [0, 1, 2]);
  secondPanel.action('review-flow-back');
  assert.ok(!hidden(guide) && hidden(practice));
  assert.equal(startSecond.disabled, false);
  beginSecond();
  secondPanel.action('review-flow-check');
  secondPanel.action('review-flow-start');
  secondProgress.node(3);
  assert.ok(hidden(practice));
  assert.equal(JSON.parse(savedRoute).route, undefined, 'the warmup must not save entry to practice');
  const choose = (...ids) => ids.forEach(id => secondPanel.action('review-flow-card', { card: String(id) }));
  choose(1, 0, 2);
  secondPanel.action('review-flow-check');
  assert.match(secondPanel.innerHTML, /請再想想第 1 個步驟/);
  assert.doesNotMatch(secondPanel.innerHTML, /review-flow-start/);
  choose(1, 2, 1, 2);
  secondPanel.action('review-flow-check');
  assert.match(secondPanel.innerHTML, /順序正確/);
  assert.ok(hidden(practice));
  secondPanel.action('review-flow-start');
  assert.equal(hidden(practice), false);
  assert.match(secondPanel.innerHTML, /積木程式實作/);
  assert.match(secondProgress.innerHTML, /is-unrecorded[^>]*><button[^>]*data-node="1" disabled/);
  assert.equal(JSON.parse(savedRoute).route.startAt, 3);
  secondPanel.action('makeup-first');
  assert.equal(JSON.parse(savedRoute).route.current, 3, 'period one makeup is available after period two is finished');
  assert.match(secondCompletion.innerHTML, /流程圖提示/);
  secondCompletion.action('flow-hint');
  const practiceHint = created.at(-1);
  assert.equal(practiceHint.open, true);
  assert.match(practiceHint.querySelector('[data-flow-hint-content]').innerHTML, /輸入資料.*資料有符合條件嗎？[\s\S]*沒有 → 跳過[\s\S]*顯示結果/s);
  assert.equal(practiceHint.querySelector('[data-flow-hint-seconds]').textContent, '5');
  practiceHint.close();
  secondCompletion.action('done');
  assert.equal(hidden(practice), false, 'entering period two must still require its first activity');
  lookup.set('#practice-passed', practice);
  secondCompletion.action('done');
  secondCompletion.action('skip');
  secondCompletion.input('我增加了重複次數。');
  secondCompletion.submit(true);
  secondCompletion.action('done');
  assert.match(secondPanel.innerHTML, /本課第二節已完成/);
  assert.match(secondPanel.innerHTML, /data-action="makeup-first">補做第一節/);
  assert.match(secondPanel.innerHTML, /data-proof="second"[^>]*>第二節完成證明/);
  assert.doesNotMatch(secondPanel.innerHTML, /data-proof="(?:first|course)"/);
  const restoredOffset = created.length;
  window.LessonRoute.start(config);
  assert.equal(preview.required, false);
  assert.match(created[restoredOffset].innerHTML, /本課第二節已完成/);
  const [restoredPanel, restoredCompletion, restoredProgress] = created.slice(restoredOffset);
  const beforeProof = created.length;
  restoredPanel.action('open-proof', { proof: 'course' });
  assert.equal(created.length, beforeProof, 'second period alone cannot issue a course certificate');
  restoredPanel.action('open-proof', { proof: 'second' });
  const proofDialog = created.at(-1);
  assert.ok(proofDialog.open);
  assert.match(proofDialog.innerHTML, /第二節完成證明[\s\S]*程式三大結構/);
  for (const [label, field] of [['班級', 'class'], ['座號', 'seat'], ['姓名', 'name']]) {
    assert.match(proofDialog.innerHTML, new RegExp(`<label>${label}<input[^>]*data-proof-${field}[^>]*required`));
  }
  proofDialog.close();
  restoredPanel.action('combine-proofs');
  assert.ok(proofDialog.open);
  assert.equal((proofDialog.innerHTML.match(/type="file" data-proof-file/g) || []).length, 2);
  assert.match(proofDialog.innerHTML, /data-proof-download disabled/);
  proofDialog.close();

  const secondResult = JSON.parse(savedRoute);
  const programDraft = { blocks: ['display-result'] };
  savedRoute = JSON.stringify({ ...secondResult, program: programDraft });
  lookup.delete('#first-passed');
  lookup.delete('#both-passed');
  restoredPanel.action('makeup-first');
  assert.equal(hidden(first), false);
  assert.ok(hidden(second) && hidden(practice));
  assert.match(restoredProgress.innerHTML, /正在補做第一節。第二節已完成/);
  assert.match(restoredProgress.innerHTML, /is-done[^>]*><button[^>]*data-node="3"/);
  assert.match(restoredProgress.innerHTML, /is-skipped[^>]*><button[^>]*data-node="4"/);
  assert.match(restoredProgress.innerHTML, /data-proof="second"/);
  assert.doesNotMatch(restoredProgress.innerHTML, /data-proof="(?:first|course)"/);
  assert.equal(restoredCompletion.button.disabled, true);
  restoredCompletion.action('done');
  assert.equal(JSON.parse(savedRoute).route.current, 1, 'makeup still requires passing the first period activity');
  restoredProgress.node(3);
  assert.equal(hidden(practice), false);
  restoredCompletion.action('review-next');
  assert.match(restoredPanel.innerHTML, /我增加了重複次數。/);
  restoredCompletion.action('resume');
  assert.equal(hidden(first), false);
  lookup.set('#first-passed', first);
  restoredCompletion.action('done');
  const makeupOffset = created.length;
  window.LessonRoute.start(config);
  const [makeupPanel, makeupCompletion, makeupProgress] = created.slice(makeupOffset);
  assert.equal(hidden(second), false, 'reloading makeup resumes its saved part');
  assert.match(makeupProgress.innerHTML, /data-proof="second"/);
  assert.match(makeupProgress.innerHTML, /is-skipped[^>]*><button[^>]*data-node="4"/);
  assert.equal(makeupCompletion.button.disabled, true);
  lookup.set('#both-passed', second);
  makeupCompletion.action('done');
  assert.match(makeupCompletion.innerHTML, /data-action="done">完成第一節/);
  makeupCompletion.action('done');
  assert.match(makeupPanel.innerHTML, /本課學習路線已完成/);
  assert.doesNotMatch(makeupPanel.innerHTML, /data-action="makeup-first"/);
  for (const kind of ['first', 'second', 'course']) assert.match(makeupPanel.innerHTML, new RegExp(`data-proof="${kind}"`));
  const completed = JSON.parse(savedRoute);
  assert.equal(completed.route.current, config.steps.length - 1);
  assert.equal(completed.route.finished, true);
  assert.equal(completed.route.submitted, true);
  assert.deepEqual(completed.route.skipped, secondResult.route.skipped);
  assert.deepEqual(completed.route.answers, secondResult.route.answers);
  assert.deepEqual(completed.program, programDraft);

  const legacySteps = JSON.parse(completed.route.version);
  legacySteps.splice(1, 0, ['依序點選積木', ['#legacy'], false]);
  savedRoute = JSON.stringify({ ...completed, route: { ...completed.route,
    current: completed.route.current + 1, version: JSON.stringify(legacySteps) } });
  const migratedOffset = created.length;
  window.LessonRoute.start({ ...config, freeAssembly: true });
  for (const kind of ['first', 'second', 'course']) {
    assert.match(created[migratedOffset].innerHTML, new RegExp(`data-proof="${kind}"`));
  }
  assert.deepEqual(JSON.parse(savedRoute).program, programDraft);

  // A route with a first-period entry activity still requires it when students make up that period.
  config.steps[0].entry = { items: ['裝備', '工具', '芯片'], correct: 1 };
  savedRoute = JSON.stringify(secondResult);
  const entryStartOffset = created.length;
  window.LessonRoute.start(config);
  created[entryStartOffset].action('makeup-first');
  assert.equal(JSON.parse(savedRoute).route.current, 0);
  assert.equal(start.disabled, true);
  assert.equal(startSecond.disabled, true);
  assert.match(start.textContent, /補做第一節/);
  const entryReloadOffset = created.length;
  window.LessonRoute.start(config);
  const entry = created[entryReloadOffset + 3];
  assert.equal(start.disabled, true);
  advanceOpening();
  assert.equal(JSON.parse(savedRoute).route.current, 0);
  entry.querySelector('[data-entry-add]').click();
  entry.pickEntry(1);
  assert.equal(start.disabled, false);
  advanceOpening();
  assert.equal(JSON.parse(savedRoute).route.current, 1);
  assert.match(created[entryReloadOffset + 2].innerHTML, /data-proof="second"/);
}

// CodeGame keeps its own guided route. Python Lab offers independent units.
const codegame = read('codegame/lightbot.js');
assert.match(codegame, /function levelOpen\(item\)/);
assert.match(codegame, /button\.disabled = !open/);
assert.match(codegame, /function stuckHint\(\)/);
for (const file of ['lesson-route.js', 'course-home.js', 'codegame/lightbot.js', 'pythonlab/app.js']) {
  assert.match(read(file), /window\.TeacherDemo/);
}
const storage = new Map();
let replaced;
const demo = {
  window: {}, URL, URLSearchParams,
  location: { search: '?example=empty&route=all', href: 'https://example.test/1150803.html?example=empty&route=all#energy-trace', replace(url) { replaced = url; } },
  sessionStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) }
};
vm.runInNewContext(read('teacher-demo.js'), demo);
assert.equal(demo.window.TeacherDemo.isOn(), true);
assert.equal(demo.window.TeacherDemo.showAll(), true);
demo.window.TeacherDemo.end();
assert.equal(storage.size, 0);
assert.equal(replaced, 'https://example.test/1150803.html?example=empty#energy-trace');
for (const folder of ['codegame', 'pythonlab']) {
  assert.ok(read(`${folder}/teacher-demo.js`).endsWith(read('teacher-demo.js')));
  assert.match(read(`${folder}/index.html`), /src="teacher-demo\.js"/);
}
assert.match(read('teacher-resources.html'), /id="teacher-demo-toggle"/);
assert.match(read('lesson-route.js'), /const blocked = !demo && firstPending >= 0/, 'demo mode should not require ticking completion checks');

console.log('learning routes: 12 block programming lessons and CodeGame use guided paths; Python Lab keeps teacher-demo support');

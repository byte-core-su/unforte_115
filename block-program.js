(() => {
  'use strict';

  function missingVariables(task, program, declared) {
    const names = new Set(program.flatMap(id => task.blocks[id]?.variables || []));
    return [...names].filter(name => !declared.has(name));
  }

  const declarationMessage = names => '請先新增變數：' + names.join('、') + '。';
  const choiceAt = (choices, id) => typeof id === 'string' && Object.hasOwn(choices, id) ? choices[id] : undefined;
  const literalLimit = 1000000;
  const isLiteral = value => Number.isFinite(value) && Math.abs(value) <= literalLimit;
  const literalFor = (choices, value) => isLiteral(value) ? value : choiceAt(choices, value)?.number;

  function definitionOwner(task, id, parents) {
    const seen = new Set();
    for (let parent = parents[id]; parent && !seen.has(parent); parent = parents[parent]) {
      if (task.blocks[parent]?.define) return parent;
      seen.add(parent);
    }
    return undefined;
  }

  function validateDefinitions(task, program, parents) {
    for (const item of task.procedures || []) {
      if (!program.includes(item.id)) throw new Error(`請先建立函式「${item.name}」。`);
      if (!program.includes(item.call)) throw new Error(`主程式尚未呼叫「${item.name}」。`);
      if (definitionOwner(task, item.call, parents)) throw new Error('本題的函式呼叫要放在主程式，不要放進函式定義。');
      const required = task.goal.filter(id => definitionOwner(task, id, task.goalParents) === item.id);
      if (required.some(id => !program.includes(id) || definitionOwner(task, id, parents) !== item.id)) {
        throw new Error(`函式「${item.name}」的工作還不完整，請檢查定義內的積木及分工。`);
      }
    }
  }

  function execute(task, program, input, variables = [], branchChoices, operands, parents = {}) {
    const state = { input, rows: [], text: '' };
    const addition = task.addition;
    const values = task.values;
    const declared = new Set(variables);
    const getValue = slot => {
      const operand = operands?.[slot];
      const literal = literalFor(values.choices, operand);
      if (literal !== undefined) return literal;
      const choice = choiceAt(values.choices, operand);
      if (!choice) throw new Error(`請在「${values.slots[slot][1]}」的空格輸入數字或放入變數。`);
      if (choice.variable && !declared.has(choice.variable)) throw new Error(declarationMessage([choice.variable]));
      const value = choice.read(state);
      if (!Number.isFinite(value)) throw new Error(`「${choice.label}」還沒有可用的數值。`);
      return value;
    };
    const run = ids => {
      for (const id of ids) {
        if (state.stopped) break;
        if (id === addition?.id) {
          if (!Array.isArray(operands) || operands.length !== addition.solution.length ||
              !addition.solution.every((_, index) => Object.hasOwn(addition.choices, operands[index]))) {
            throw new Error('請在加法式的兩個空格各放入一塊變數積木。');
          }
          state.additionCorrect = addition.solution.every(operand => operands.includes(operand));
        }
        const block = task.blocks[id];
        const slot = values?.slots.findIndex(([blockId]) => blockId === id) ?? -1;
        const value = slot >= 0 ? getValue(slot) : undefined;
        if (block.define) continue;
        if (block.invoke) block.invoke(state, () => run(program.filter(child => parents[child] === block.definition)));
        else if (block.control) block.control(state, () => run(program.filter(child => parents[child] === id)), value);
        else block.run(state, branchChoices, operands, value);
      }
    };
    try {
      if (!program.length) throw new Error('先加入積木，再執行。');
      const missing = missingVariables(task, program, declared);
      if (missing.length) throw new Error(declarationMessage(missing));
      validateDefinitions(task, program, parents);
      if (task.loop) {
        const { before, times } = task.loop;
        const first = program.slice(0, before.length);
        if (!before.every((id, index) => first[index] === id)) throw new Error('先把初始化積木放在迴圈之前。');
        run(first);
        for (let index = 0; index < times; index++) run(program.slice(first.length));
      } else run(program.filter(id => !parents[id]));
      state.passed = state.additionCorrect !== false && task.pass(state);
    } catch (error) {
      state.error = error.message;
    }
    return state;
  }

  function graph(state, labels = []) {
    const points = state.points;
    if (!points?.length) return '';
    const extent = [...points, ...(state.marker ? [state.marker] : []), ...labels.map(({ x, y }) => [x, y])];
    const [xs, ys] = [0, 1].map(axis => extent.map(point => point[axis]));
    const [left, top] = [xs, ys].map(values => Math.min(...values) - 12);
    const [width, height] = [Math.max(...xs) - left + 12, Math.max(...ys) - top + 12];
    const [x, y] = points.at(-1);
    const stroke = state.width ? `stroke-width="${state.width}"` : 'stroke-width="2" vector-effect="non-scaling-stroke"';
    return `<svg viewBox="${left} ${top} ${width} ${height}" role="img" aria-label="程式執行後的移動路徑">
      <polyline fill="none" stroke="#2563eb" pathLength="1" ${stroke} points="${points.map(point => point.join(',')).join(' ')}"/>
      <circle cx="${x}" cy="${y}" r="3" fill="#1d4ed8"/>
      ${state.marker ? `<circle cx="${state.marker[0]}" cy="${state.marker[1]}" r="3" fill="#b91c1c"/>` : ''}
      ${labels.map(({ x, y, value, at }) =>
        `<text class="lesson-preview__dimension" data-draw-label="${at}" x="${x}" y="${y}" font-size="${Math.max(width, height) * .1}" text-anchor="middle" dominant-baseline="central">${escape(value)}</text>`).join('')}
    </svg>`;
  }

  const categories = {
    motion: '動作', looks: '外觀', event: '事件', control: '控制', variable: '變數',
    list: '清單', custom: '函式積木', pen: '畫筆', music: '音樂'
  };
  const escape = value => String(value).replace(/[&<>"']/g, character =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const instruction = value => window.CourseScenarios?.formatInstruction?.(value) ?? escape(value).replace(/\[\[([^\]]+)\]\]/g, '<mark class="quiz-keyword">$1</mark>');
  const plainInstruction = value => String(value).replace(/\[\[([^\]]+)\]\]/g, '$1');
  const textLabel = label => label.replace(/[{}\[\]<>]/g, '');

  function labelMarkup(label) {
    return label.split(/(\{[^}]+\}|\[[^\]]+\]|<[^>]+>|⚑)/).map(part => {
      if (part === '⚑') return '<span class="block-program__flag" aria-label="綠旗">⚑</span>';
      const shape = { '{': 'value', '[': 'menu', '<': 'condition' }[part[0]];
      return shape ? `<span class="block-program__field is-${shape}">${escape(part.slice(1, -1))}</span>` : escape(part);
    }).join('');
  }

  function blockMarkup([category, shape, label, inside, otherwise], heading, renderChild) {
    const tile = (kind, form, name) =>
      `<span class="block-program__tile is-${kind} is-${form}">${labelMarkup(name)}</span>`;
    if (!inside) return tile(category, shape, label);
    const body = (entries, render) => `<span class="block-program__c-body">${entries.map(([kind, name], index) =>
      render?.(index) ?? tile(kind, 'stack', name)).join('')}</span>`;
    return `<span class="block-program__c is-${category}">${heading ?? tile(category, 'stack', label)}${body(inside, renderChild)}
      ${otherwise ? tile(category, 'stack', '否則') + body(otherwise) : ''}
      <span class="block-program__tile is-${category} block-program__c-foot" aria-hidden="true">${label.startsWith('重複') ? '↶' : ''}</span></span>`;
  }

  const branchNames = ['那麼', '否則'];
  const outcomeLabel = value => `變數 [結果] 設為 {${value}}`;
  const outcomeMarkup = value => blockMarkup(['variable', 'stack', outcomeLabel(value)]);
  const operandSides = ['加法左側', '加法右側'];
  const reporterMarkup = label => `<span class="block-program__reporter">${escape(label)}</span>`;
  const additionTip = '檢查加法式。每輪要把哪兩個值加起來？';

  function compare(task, program, variables, branchChoices, operands, parents = {}) {
    const results = task.cases.map(({ name, values }) => ({
      name, result: execute(task, program, values, variables, branchChoices, operands, parents)
    }));
    const sameBranch = !task.branch || task.branch.solution.every((id, index) => branchChoices?.[index] === id);
    const sameAddition = !task.addition || results.every(({ result }) => result.additionCorrect === true);
    const sameValues = !task.values || task.values.solution.every((id, index) => {
      const actual = operands?.[index];
      if (actual === id) return true;
      const expected = literalFor(task.values.choices, id);
      return expected !== undefined && literalFor(task.values.choices, actual) === expected;
    });
    const sameOrder = sameBranch && sameAddition && sameValues && task.goal.length === program.length && task.goal.every((id, index) => id === program[index]);
    const missing = task.goal.filter(id => !program.includes(id));
    return { results, sameOrder, missing };
  }

  function summary(result) {
    if (result.additionCorrect === false && !result.error) return [result.text, additionTip].filter(Boolean).join('｜');
    if (result.error || result.text) return result.error || result.text;
    if (result.points) return `移動 ${result.points.length - 1} 次。`;
    if (result.rows.length) return `執行紀錄共 ${result.rows.length} 筆。`;
    return '沒有輸出。';
  }

  function createNotePlayer() {
    let audio;
    function stop() {
      if (audio) void audio.close().catch(() => {});
      audio = undefined;
    }

    function play(notes) {
      if (!window.AudioContext || !notes.length) return false;
      stop();
      const context = new window.AudioContext();
      audio = context;
      const now = context.currentTime;
      notes.forEach((note, index) => {
        const oscillator = context.createOscillator();
        const volume = context.createGain();
        const time = now + index * 0.4;
        oscillator.frequency.value = 440 * 2 ** ((note - 69) / 12);
        volume.gain.setValueAtTime(0.12, time);
        volume.gain.exponentialRampToValueAtTime(0.001, time + 0.32);
        oscillator.connect(volume).connect(context.destination);
        oscillator.start(time);
        oscillator.stop(time + 0.34);
        if (index === notes.length - 1) oscillator.onended = () => {
          if (audio === context) stop();
        };
      });
      return true;
    }

    return { play, stop };
  }

  function mount(root, task, { draft, onSave, freeAssembly = false } = {}) {
    if (freeAssembly && task.assembly) ({ task, draft } = task.assembly(task, draft));
    const branch = task.branch;
    const addition = task.addition;
    const values = task.values;
    const operandSlots = values?.slots || (addition ? operandSides.map(side => [addition.id, side]) : []);
    const operandChoices = values?.choices || Object.fromEntries(Object.entries(addition?.choices || {})
      .map(([id, label]) => [id, { label, variable: label }]));
    const hasOperandChoices = Object.keys(operandChoices).length > 0;
    const operandLabel = id => isLiteral(id) ? String(id) : choiceAt(operandChoices, id)?.label;
    const operandReady = id => {
      if (values && isLiteral(id)) return true;
      const choice = choiceAt(operandChoices, id);
      return Boolean(choice && (!choice.variable || declared.has(choice.variable)));
    };
    const procedures = task.procedures || [];
    const palette = Object.entries(task.blocks).filter(([, block]) => !block.define);
    const variableNames = task.variables || [];
    const savedVariables = Array.isArray(draft?.variables) ? draft.variables : [];
    const declared = new Set(savedVariables.filter(name => variableNames.includes(name)));
    if (task.shufflePalette) {
      for (let i = palette.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [palette[i], palette[j]] = [palette[j], palette[i]];
      }
      if (palette.every(([id], index) => id === task.goal[index])) palette.push(palette.shift());
    }
    const program = Array.isArray(draft?.blocks)
      ? [...new Set(draft.blocks.filter(id => typeof id === 'string')
        .flatMap(id => task.legacyBlocks && Object.hasOwn(task.legacyBlocks, id) ? task.legacyBlocks[id] : [id])
        .filter(id => Object.hasOwn(task.blocks, id)))]
      : [];
    const parents = Object.create(null);
    function canNest(id, parent) {
      if (!task.blocks[id] || task.blocks[id].define) return false;
      if (!parent) return true;
      if (!program.includes(parent) || !(task.blocks[parent]?.control || task.blocks[parent]?.define)) return false;
      for (let ancestor = parent; ancestor; ancestor = parents[ancestor]) {
        if (ancestor === id || (task.blocks[id].definition && task.blocks[ancestor]?.define)) return false;
      }
      return true;
    }
    function setParent(id, parent) {
      if (parent) parents[id] = parent;
      else delete parents[id];
    }
    if (task.freeAssembly && draft?.parents) {
      for (const id of program) {
        const parent = draft.parents[id];
        if (typeof parent === 'string' && canNest(id, parent)) setParent(id, parent);
      }
    }
    const branchChoices = branchNames.map((_, index) => {
      const id = draft?.branchChoices?.[index];
      return branch && program.includes(branch.id) && typeof id === 'string' && Object.hasOwn(branch.outcomes, id) ? id : null;
    });
    if (branchChoices[0] === branchChoices[1]) branchChoices[1] = null;
    const operands = operandSlots.map(([owner], index) => {
      const id = draft?.operands?.[index];
      return program.includes(owner) && operandReady(id) ? id : null;
    });
    const slotIsPlaced = slot => program.includes(operandSlots[slot]?.[0]);
    const sameExercise = draft?.version === task.draftVersion;
    const runs = sameExercise && Array.isArray(draft?.runs) ? draft.runs.filter(entry =>
      typeof entry?.key === 'string' && entry.key.length <= 1000 &&
      typeof entry.text === 'string' && entry.text.length <= 16000).slice(-8) : [];
    const notePlayer = createNotePlayer();
    const remainingFunctions = () => procedures.filter(item => !program.includes(item.id));
    let insertionTarget = '';
    let result;
    let checked;
    let copiedReport = '';
    let currentReport = '';
    const { requiredRuns, runTarget = requiredRuns || 1, change = '換一組測試資料', compareEdits, compareFirst, compare: compareCases = true, copy: copyMode,
      copyBeforeCheck } = task.toolbar || {};
    root.innerHTML = `
      <h3>${escape(task.title ? `自由組裝｜${task.title}` : '積木實作｜自由組裝')}</h3>
      ${task.learningGoal ? `<div class="block-program__goal" data-book-unit>
        <p class="lesson-question lesson-question--compact" data-question-label="組裝任務">${instruction(task.learningGoal)}</p>
        <p><strong>預期成果：</strong>${instruction(task.expectedOutcome)}</p>
      </div>` : ''}
      ${variableNames.length ? `<form class="block-program__variables" data-program-variable-form>
        <h4>建立變數</h4>
        <p class="lesson-question lesson-question--compact" data-question-label="本步任務" data-program-variable-prompt></p>
        <div class="block-program__actions">
          <label>變數名稱 <input type="text" data-program-variable-name maxlength="40" autocomplete="off" placeholder="輸入變數名稱" required></label>
          <button type="submit">新增變數</button>
        </div>
        <p data-program-variable-status role="status"></p>
      </form>` : ''}
      ${procedures.length ? `<form class="block-program__variables block-program__functions" data-program-function-form data-book-unit novalidate>
        <h4>建立函式積木（自訂積木）</h4>
        <p>${instruction('[[函式]]把一件工作寫成獨立模組；[[參數]]是呼叫時提供的資料。')}</p>
        <p class="lesson-question lesson-question--compact" data-question-label="本步任務" data-program-function-prompt></p>
        <div class="block-program__function-fields">
          <label class="block-program__function-field"><span>函式名稱（必填）：<span data-program-function-name-target></span></span><input type="text" data-program-function-name maxlength="40" autocomplete="off" required placeholder="輸入函式名稱"></label>
          <div class="block-program__function-parameters" data-program-function-parameters></div>
        </div>
        <div class="block-program__actions">
          <button type="submit">建立函式積木</button>
        </div>
        <p data-program-function-status role="status"></p>
      </form>` : ''}
      <p class="block-program__assembly-intro">${instruction('[[拖曳或點選積木]]來組裝。點選已放入的積木後，可交換位置，或移到程式末端、放進迴圈。' + (compareCases ? '先試跑，再用「比對檢查」測所有預設資料。' : '把[[固定的次數與角度]]直接填入積木，再執行本組。'))}</p>
      <div class="block-program__workspace">
        <div><h4 data-program-palette-heading tabindex="-1">積木工具箱</h4><button type="button" class="block-program__jump" data-program-jump="work">前往程式區</button>${procedures.length ? '<label class="block-program__destination">點選積木時加入 <select data-program-insertion-target><option value="">主程式</option></select></label>' : ''}<div class="block-program__palette">${Object.entries(categories).map(([category, name]) => {
          const group = palette.filter(([, block]) => block.view[0] === category);
          return group.length ? `<div class="block-program__category is-${category}"><h5>${name}</h5>
            ${group.map(([id, block]) => `<button type="button" class="block-program__grab" data-program-add="${id}" draggable="true">${blockMarkup(block.view)}</button>`).join('')}</div>` : '';
        }).join('')}${branch ? `<div class="block-program__category is-variable"><h5>分支結果</h5>
          <p>拖入分支，或先點結果積木，再點放置位置。</p>
          ${Object.entries(branch.outcomes).map(([id, label]) => `<button type="button" class="block-program__grab" data-program-outcome="${id}" draggable="true" disabled aria-pressed="false">${outcomeMarkup(label)}</button>`).join('')}
        </div>` : ''}${hasOperandChoices ? `<div class="block-program__category is-variable"><h5>${values ? '數值積木' : '運算用變數'}</h5>
          <p>${values ? '可直接在空格輸入或修改數字。也可把數值積木拖進空格，或先點積木再點空格。' : '把變數積木拖入加法式，或先點變數，再點空格。'}</p>
          ${Object.entries(operandChoices).map(([id, { label }]) => `<button type="button" class="block-program__grab" data-program-operand="${id}" disabled aria-pressed="false">${reporterMarkup(label)}</button>`).join('')}
        </div>` : ''}</div></div>
        <div data-program-work><h4 tabindex="-1">程式區・自由組裝</h4>
        <button type="button" class="block-program__jump" data-program-jump="palette">回到積木區</button>
        <button type="button" class="block-program__jump" data-program-jump="test">前往測試與結果</button>
        <p>把積木拖出下方虛線框再放開，即可移除。</p>
        ${procedures.length ? '<p>先組裝各個「定義」區，只把該函式負責的工作放進去；主程式使用「呼叫」積木來執行它們。</p>' : ''}
        ${task.loop ? `<p>初始化後，後續積木會放在「重複 ${task.loop.times} 次」中。</p>` : ''}
        <ol data-program-script></ol></div>
      </div>
      <section class="block-program__testing">
      <h4 data-program-test-heading tabindex="-1">測試與結果</h4>
      <button type="button" class="block-program__jump" data-program-jump="edit">回到程式區</button>
      ${task.fields.length > 1 ? '<p>各欄的數值可分開修改，填好後按「執行本組」。</p>' : ''}
      <div class="block-program__cases">
        <label>測試資料 <select data-program-case>${task.cases.map(({ name }, index) => `<option value="${index}">${name}</option>`).join('')}</select></label>
        ${task.fields.map(({ key, label, min, max }) => `<label class="block-program__test-field"><span>${instruction(`[[${label}]]`)} <small>（${instruction(`${min} 到 ${max}`)}）</small></span><input data-program-value="${key}" aria-label="${escape(label)}，範圍 ${min} 到 ${max}" type="number" min="${min}" max="${max}" required></label>`).join('')}
      </div>
      <p data-program-input></p>
      <p class="block-program__toolbar-note">${compareCases ? '執行本組看一組結果，比對檢查測所有預設資料。' : '選擇測試圖形，執行核對積木裡的數字。'} 清空可重排，複製可把單次或多次結果貼到作業。</p>
      <p class="block-program__toolbar-hint" role="status"><strong>現在要做的事</strong> <span data-program-next></span></p>
      <div class="block-program__actions" data-program-toolbar>
        <button type="button" data-program-run>執行本組</button>
        ${compareCases ? '<button type="button" data-program-compare>比對檢查</button>' : ''}
        <button type="button" data-program-reset>清空積木</button>
        <button type="button" data-program-copy disabled>複製程式與結果</button>
        <button type="button" data-program-copy-all disabled>複製多組試跑紀錄</button>
      </div>
      <p role="status" data-program-feedback></p>
      <textarea data-program-output aria-label="可複製的積木程式試跑紀錄" rows="5" readonly hidden></textarea>
      <div data-program-comparison></div>
      <div data-program-result></div>
      </section>`;
    const script = root.querySelector('[data-program-script]');
    const work = root.querySelector('[data-program-work]');
    root.querySelector('h3').tabIndex = -1;
    const jumpTo = heading => {
      heading.focus({ preventScroll: true });
      if (heading.dispatchEvent(new Event('lessonbookreveal', { bubbles: true, cancelable: true }))) {
        heading.scrollIntoView({ behavior: 'instant', block: 'start' });
      }
    };
    root.querySelector('[data-program-jump="work"]').addEventListener('click', () => jumpTo(work.querySelector('h4')));
    root.querySelector('[data-program-jump="palette"]').addEventListener('click', () => jumpTo(root.querySelector('[data-program-palette-heading]')));
    root.querySelector('[data-program-jump="test"]').addEventListener('click', () => jumpTo(root.querySelector('[data-program-test-heading]')));
    root.querySelector('[data-program-jump="edit"]').addEventListener('click', () => jumpTo(work.querySelector('h4')));
    const feedback = root.querySelector('[data-program-feedback]');
    const stage = root.querySelector('[data-program-result]');
    const comparison = root.querySelector('[data-program-comparison]');
    const copy = root.querySelector('[data-program-copy]');
    const copyAll = root.querySelector('[data-program-copy-all]');
    const toolbar = root.querySelector('[data-program-toolbar]');
    const nextHint = root.querySelector('[data-program-next]');
    const output = root.querySelector('[data-program-output]');
    const inputs = [...root.querySelectorAll('[data-program-value]')];
    const caseSelect = root.querySelector('[data-program-case]');
    const selected = () => task.cases[Number(caseSelect.value)];
    const currentInput = () => ({ ...selected().values,
      ...Object.fromEntries(inputs.map(field => [field.dataset.programValue, field.valueAsNumber])) });
    const runKey = input => JSON.stringify([program, input, ...(branch ? [branchChoices] : []),
      ...(operandSlots.length ? [operands] : []), ...(task.freeAssembly ? [program.map(id => parents[id] || '')] : [])]);
    const hasCurrentTrial = () => Boolean(result) || runs.some(entry => entry.key === runKey(currentInput()));
    const variableForm = variableNames.length ? root.querySelector('[data-program-variable-form]') : null;
    const functionForm = procedures.length ? root.querySelector('[data-program-function-form]') : null;
    const targetSelect = procedures.length ? root.querySelector('[data-program-insertion-target]') : null;
    const functionPrompt = functionForm?.querySelector('[data-program-function-prompt]');
    const functionName = functionForm?.querySelector('[data-program-function-name]');
    const functionParameters = functionForm?.querySelector('[data-program-function-parameters]');
    const functionNameTarget = functionForm?.querySelector('[data-program-function-name-target]');
    const functionStatus = functionForm?.querySelector('[data-program-function-status]');
    let displayedFunction;

    function saveDraft() {
      onSave?.({
        blocks: program, caseIndex: Number(caseSelect.value), runs, variables: [...declared],
        ...(task.draftVersion === undefined ? {} : { version: task.draftVersion }),
        ...(branch ? { branchChoices: [...branchChoices] } : {}),
        ...(operandSlots.length ? { operands: [...operands] } : {}),
        ...(task.freeAssembly ? { parents: { ...parents } } : {}),
        fields: Object.fromEntries(inputs.map(input => [input.dataset.programValue, input.value]))
      });
    }

    const recordedInputs = passedOnly => new Set(runs.filter(entry =>
      !passedOnly || (entry.passed === true && typeof entry.inputKey === 'string'))
      .map(entry => typeof entry.inputKey === 'string' ? entry.inputKey : entry.key));
    const allReports = () => runs.map(({ text }, index) => `試跑 ${index + 1}\n${text}`).join('\n\n');

    function showRunCount() {
      copyAll.disabled = runs.length === 0;
      copyAll.textContent = runs.length ? `複製多組試跑紀錄（${runs.length} 筆）` : '複製多組試跑紀錄';
      const count = recordedInputs(true).size;
      if (root.getAttribute?.('data-program-successful-runs') !== String(count)) root.setAttribute?.('data-program-successful-runs', String(count));
      if (requiredRuns === 2) root.toggleAttribute('data-program-two-runs', count >= 2);
      root.toggleAttribute('data-program-three-runs', count >= 3);
    }

    function updateToolbar() {
      if (task.freeAssembly) root.toggleAttribute('data-program-trial', hasCurrentTrial());
      const show = (message, button, guidance = button || '') => {
        if (nextHint.textContent !== plainInstruction(message)) {
          nextHint.textContent = plainInstruction(message);
          if (window.CourseScenarios?.formatInstruction) nextHint.innerHTML = instruction(message);
        }
        toolbar.className = `block-program__actions${button ? ' is-' + button : ''}`;
        if (root.getAttribute?.('data-program-guide') !== guidance) root.setAttribute?.('data-program-guide', guidance);
      };
      const missing = missingVariables(task, task.goal, declared);
      if (missing.length) return show(declarationMessage(missing), null, 'variables');
      if (remainingFunctions().length) return show('先建立函式積木，再組裝定義與主程式。', null, 'functions');
      const incomplete = procedures.find(item => task.goal.some(id => definitionOwner(task, id, task.goalParents) === item.id &&
        (!program.includes(id) || definitionOwner(task, id, parents) !== item.id)));
      if (incomplete) return show(`先完成「${incomplete.name}」的定義區。${incomplete.purpose}`, null, 'palette');
      if (procedures.some(item => !program.includes(item.call))) return show('將剛建立的呼叫積木放入主程式，想想它們應依什麼順序執行。', null, 'palette');
      if (!program.some(id => !task.blocks[id].define)) return show(procedures.length ? '選擇要組裝的定義區，從積木工具箱加入動作。' : '先從積木區加入積木。', null, 'palette');
      if (addition && program.includes(addition.id) && operands.includes(null)) {
        return show('把變數積木放進加法式的兩個空格。', null, 'values');
      }
      if (values && operands.some((choice, slot) => choice === null && slotIsPlaced(slot))) {
        const message = hasOperandChoices ? '在程式的空格輸入數字，或放入變數積木。' : '把固定數字直接填入積木空格。';
        return show(message, null, 'values');
      }
      if (branch && program.includes(branch.id) && branchChoices.includes(null)) {
        return show('把兩塊「分支結果」積木分別放入「那麼」和「否則」。', null, 'branches');
      }
      if (checked === false) return show('看下方的比對結果，修正積木後再檢查。', null, 'edit');
      if (result && !result.passed && checked !== true) return show('看下方結果，調整積木或測試資料，再按「執行本組」重試。', 'run', 'edit');
      const inputsRun = recordedInputs(requiredRuns);
      const count = compareEdits ? runs.length : inputsRun.size;
      if (!compareCases && count >= runTarget) return show('兩個圖形都試畫成功。接著比較它們的總轉角。');
      const needsMore = count < runTarget && (checked !== true || runTarget > 1 || copyMode);
      const input = currentInput();
      const trialKey = runKey(input);
      const inputKey = JSON.stringify(input);
      const triedHere = runs.some(entry => entry.key === trialKey);
      const alreadyTried = compareEdits ? triedHere : inputsRun.has(inputKey);
      const needsExample = checked === undefined && !triedHere;
      const needsCopyResult = copyMode === 'copy' && !currentReport && copiedReport === '';
      if (!compareFirst && (needsMore || needsExample || needsCopyResult)) {
        const progress = runTarget > 1 ? `（${Math.min(count, runTarget)}／${runTarget}${requiredRuns ? ' 組通過' : ' 次已記錄'}）` : '';
        const repeat = needsMore && alreadyTried ? `先${change}，再` : '';
        return show(`${repeat}按「執行本組」看結果${progress}。`, 'run',
          repeat ? (compareEdits ? 'edit' : 'cases') : 'run');
      }
      const report = copyMode === 'copy-all' ? allReports() : currentReport;
      if (copyMode && (copyBeforeCheck || checked === true) && report && report !== copiedReport) {
        const label = copyMode === 'copy-all' ? '複製多組試跑紀錄' : '複製程式與結果';
        return show(`按「${label}」，把紀錄貼到作業。`, copyMode);
      }
      if (checked === true) return show('比對已通過。可按下方的下一步。');
      return show('按「比對檢查」，確認預設測試是否全部通過。', 'compare');
    }

    async function copyReport(report) {
      if (!report) return;
      output.hidden = true;
      try {
        await navigator.clipboard.writeText(report);
        copiedReport = report;
        feedback.textContent = '已複製。請貼到本課作業。';
        updateToolbar();
      } catch {
        output.value = report;
        output.hidden = false;
        output.select();
        feedback.textContent = '請複製下方紀錄，貼到本課作業。';
      }
    }

    // 點選交換：先點一塊（標示為已選），再點另一塊就互換位置；再點同一塊取消。
    let picked = null;
    let pickedOutcome = null;
    let pickedOperand = null;

    function invalidate(message = '') {
      root.removeAttribute('data-program-passed');
      picked = null;
      pickedOutcome = null;
      pickedOperand = null;
      checked = undefined;
      notePlayer.stop();
      result = undefined;
      currentReport = '';
      output.hidden = true;
      stage.replaceChildren();
      comparison.replaceChildren();
      window.LessonRoute?.markProgramResultPrevious?.(root);
      feedback.textContent = message;
      copy.disabled = true;
      updateToolbar();
    }

    function renderOperand(index) {
      const operand = operands[index];
      const label = operandLabel(operand);
      const name = escape(operandSlots[index][1]);
      const literal = literalFor(operandChoices, operand);
      if (values && (operand === null || literal !== undefined)) {
        return `<span class="block-program__number-slot" data-program-operand-slot="${index}" draggable="false">
          <input type="number" step="any" min="-${literalLimit}" max="${literalLimit}" value="${literal ?? ''}"
            placeholder="數字" aria-label="${name}" data-program-number-slot="${index}">
          <button type="button" data-program-number-drag="${index}" draggable="true" aria-label="拖動或編輯${name}"
            ${operand === null ? 'hidden' : ''}><span aria-hidden="true">↔</span></button>
        </span>`;
      }
      return `<button type="button" data-program-operand-slot="${index}" draggable="${Boolean(label)}"
        aria-label="${name}：${label ? escape(label) : '空格'}" aria-keyshortcuts="Delete Backspace">${reporterMarkup(label || '□')}</button>`;
    }

    function focusOperand(index, options) {
      const slot = script.querySelector(`[data-program-operand-slot="${index}"]`);
      (slot?.querySelector?.('[data-program-number-slot]') || slot)?.focus(options);
    }

    const valueSlot = id => values?.slots.findIndex(([owner]) => owner === id) ?? -1;
    function valueLabel(id, selections) {
      const label = task.blocks[id].view[2];
      const slot = valueSlot(id);
      return slot < 0 ? label : label.replace('{□}', `{${operandLabel(selections[slot]) || '□'}}`);
    }

    function renderAssignment() {
      const slots = operandSides.map((_, index) => renderOperand(index));
      return `<span class="block-program__tile is-variable is-stack">${labelMarkup('變數 [總和] 設為')}
        <span class="block-program__addition">${slots.join('<span aria-hidden="true">＋</span>')}</span></span>`;
    }

    function renderValueBlock(view, index, slot, handle) {
      const [before, after] = view[2].split('{□}');
      const dragLabel = label => label
        ? `<span class="block-program__drag-label" data-program-drag="${index}" draggable="true">${labelMarkup(label)}</span>` : '';
      return `<span class="block-program__tile is-${view[0]} is-${view[1]} block-program__editable">
        <span>${dragLabel(before)}${renderOperand(slot)}${dragLabel(after)}</span>${handle}</span>`;
    }

    function render() {
      const renderRows = (parent = undefined) => program.map((id, index) => {
        if (parents[id] !== parent || task.blocks[id].define) return '';
        const isBranch = id === branch?.id;
        const isAddition = id === addition?.id;
        const slot = valueSlot(id);
        const view = task.blocks[id].view;
        const heading = isAddition ? [view[0], 'stack', view[2]] : view;
        const handle = `<button type="button" class="block-program__grab block-program__pick${picked === index ? ' is-picked' : ''}${slot >= 0 ? ' block-program__handle' : ''}" data-program-drag="${index}" data-program-pick="${index}" draggable="true" aria-pressed="${picked === index}" aria-keyshortcuts="Delete Backspace" aria-label="第 ${index + 1} 塊：${escape(textLabel(valueLabel(id, operands)))}。${picked === null ? '點選後，再點另一塊即可交換位置' : picked === index ? '已選取，再點一次取消' : `點這裡與第 ${picked + 1} 塊交換`}。鍵盤可按 Delete 移除">${slot >= 0 ? '<span aria-hidden="true">↕</span>' : blockMarkup(heading)}</button>`;
        const tile = slot >= 0 ? renderValueBlock(view, index, slot, handle) : handle;
        const control = task.blocks[id].control;
        return `<li data-program-row="${index}" class="block-program__row${isBranch || control ? ' block-program__c is-control block-program__branch' : ''}">
          ${isAddition && view[3] ? blockMarkup(view, handle, child => child === 1 ? renderAssignment() : undefined) : tile}
          ${isAddition && !view[3] ? renderAssignment() : ''}
          ${control ? `<ol class="block-program__c-body" data-program-body="${id}">${renderRows(id).join('')}
            <li><button type="button" data-program-append="${id}">放入這個區塊末端</button></li></ol>
            <span class="block-program__tile is-control block-program__c-foot" aria-hidden="true">↶</span>` : ''}
          ${isBranch ? `${branchNames.map((name, slot) => `${slot ? blockMarkup(['control', 'stack', name]) : ''}
            <div class="block-program__c-body">
              <button type="button" data-program-branch-slot="${slot}" draggable="${Boolean(branchChoices[slot])}"
                ${branchChoices[slot] ? `aria-pressed="${pickedOutcome === branchChoices[slot]}"` : ''} aria-keyshortcuts="Delete Backspace"
                aria-label="${name}：${branchChoices[slot] ? escape(textLabel(outcomeLabel(branch.outcomes[branchChoices[slot]]))) : '空的放置位置'}">
                ${branchChoices[slot] ? outcomeMarkup(branch.outcomes[branchChoices[slot]]) : '放入結果積木'}
              </button>
            </div>`).join('')}
            <span class="block-program__tile is-control block-program__c-foot" aria-hidden="true"></span>` : ''}
        </li>`;
      }).filter(Boolean);
      const rows = renderRows();
      if (procedures.length) {
        const active = procedures.filter(item => program.includes(item.id));
        script.innerHTML = active.map(item => `<li class="block-program__definition" data-program-definition="${item.id}">
          <div class="block-program__definition-heading">${blockMarkup(task.blocks[item.id].view)}<p>${instruction(item.purpose)}</p></div>
          <ol class="block-program__c-body" data-program-body="${item.id}">${renderRows(item.id).join('') || '<li>將這個函式負責的積木放在這裡。</li>'}
            <li><button type="button" data-program-append="${item.id}">放入這個定義末端</button></li></ol></li>`).join('') +
          `<li class="block-program__definition block-program__main"><h5>主程式｜呼叫與執行</h5><ol data-program-body="">${rows.join('') || '<li>把主程式的積木放在這裡。</li>'}
            <li><button type="button" data-program-append="">移到主程式末端</button></li></ol></li>`;
        targetSelect.innerHTML = '<option value="">主程式</option>' + active.map(item => `<option value="${item.id}">定義：${escape(item.name)}</option>`).join('');
        targetSelect.value = active.some(item => item.id === insertionTarget) ? insertionTarget : '';
        insertionTarget = targetSelect.value;
        showFunctionForm();
      } else if (task.loop && rows.length > task.loop.before.length) {
        const split = task.loop.before.length;
        script.innerHTML = rows.slice(0, split).join('') +
          `<li class="block-program__c is-control">
            <span class="block-program__tile is-control is-stack">${labelMarkup(`重複 {${task.loop.times}} 次`)}</span>
            <ol class="block-program__c-body">${rows.slice(split).join('')}</ol>
            <span class="block-program__tile is-control block-program__c-foot" aria-hidden="true">↶</span>
          </li>`;
      } else script.innerHTML = (rows.join('') || '<li>把第一塊積木拖到這裡，或從積木區點選加入。</li>') +
        (task.freeAssembly && program.length ? '<li><button type="button" data-program-append="">移到主程式末端</button></li>' : '');
      for (const button of root.querySelectorAll('[data-program-add]')) {
        const id = button.dataset.programAdd;
        const missing = missingVariables(task, [id], declared);
        const undefinedCall = task.blocks[id].definition && !program.includes(task.blocks[id].definition);
        button.hidden = Boolean(undefinedCall);
        button.disabled = program.includes(id) || missing.length > 0 || remainingFunctions().length > 0 || Boolean(undefinedCall);
        button.draggable = !button.disabled;
        button.title = missing.length ? declarationMessage(missing) : '';
      }
      if (branch) for (const button of root.querySelectorAll('[data-program-outcome]')) {
        button.disabled = !program.includes(branch.id) || branchChoices.includes(button.dataset.programOutcome);
        button.draggable = !button.disabled;
        button.setAttribute('aria-pressed', String(pickedOutcome === button.dataset.programOutcome));
      }
      for (const button of root.querySelectorAll('[data-program-operand]')) {
        const id = button.dataset.programOperand;
        button.disabled = !operandSlots.some((_, slot) => slotIsPlaced(slot)) || !operandReady(id);
        button.draggable = !button.disabled;
        button.setAttribute('aria-pressed', String(pickedOperand === id));
      }
    }

    function checkVariables() {
      const missing = missingVariables(task, program.length ? program : task.goal, declared);
      if (!missing.length) return true;
      feedback.textContent = declarationMessage(missing);
      return false;
    }

    function showComparison() {
      if (!checkVariables()) return;
      if (!program.length) {
        feedback.textContent = '先加入積木，再比對檢查。';
        return;
      }
      if (task.freeAssembly && !hasCurrentTrial()) {
        feedback.textContent = '請先執行本組，看看目前程式會產生什麼結果。';
        return;
      }
      const { results } = compare(task, program, declared, branchChoices, operands, parents);
      const allPassed = results.every(({ result }) => result.passed);
      checked = allPassed;
      root.toggleAttribute('data-program-passed', allPassed);
      const order = allPassed ? '目前的程式通過各組測試。' :
        results.some(({ result }) => result.additionCorrect === false) ? additionTip :
        '看下方哪一組結果不同，再修改程式重試。';
      feedback.textContent = allPassed ? '所有測試都通過。' : '有測試未通過，請查看下方結果。';
      function referenceRows(parent) {
        return task.goal.filter(id => task.goalParents?.[id] === parent).map(id => {
        const view = task.blocks[id].view;
        const complete = id === branch?.id ? [...view, ...branch.solution.map(choice => [['variable', outcomeLabel(branch.outcomes[choice])]])] :
          valueSlot(id) >= 0 ? [view[0], view[1], valueLabel(id, values.solution)] : view;
        if (id === addition?.id && view[3]) {
          const [category, shape, label, [increment]] = view;
          const formula = addition.solution.map(key => addition.choices[key]).join(' ＋ ');
          return `<li>${blockMarkup([category, shape, label, [increment, ['variable', `變數 [總和] 設為 {（${formula}）}`]]])}</li>`;
        }
        if (task.blocks[id].control || task.blocks[id].define) return `<li class="block-program__c is-control">${blockMarkup(complete)}
          <ol class="block-program__c-body">${referenceRows(id)}</ol>
          <span class="block-program__tile is-control block-program__c-foot" aria-hidden="true"></span></li>`;
        return `<li>${blockMarkup(complete)}</li>`;
        }).join('');
      }
      const reference = allPassed || (!task.freeAssembly && !task.shufflePalette && !branch)
        ? `<details class="lesson-reference"><summary>查看參考積木順序</summary><ol>${referenceRows()}</ol></details>` : '';
      comparison.innerHTML = `<p>${escape(order)}</p><ul>${results.map(({ name, result }) =>
        `<li><strong>${escape(name)}｜${result.passed ? '通過' : '再檢查'}</strong>
          ${instruction(summary(result))}${!result.passed && !result.error && task.debugHint ? `<p class="block-program__debug-hint"><strong>除錯提示：</strong>${instruction(task.debugHint)}</p>` : ''}</li>`).join('')}</ul>${reference}`;
      updateToolbar();
      if (!window.LessonRoute?.showProgramResult?.(root, '比對檢查', feedback.textContent, comparison)) {
        window.LessonRoute?.showTask?.(comparison);
      }
    }

    function saveEdit(message) {
      invalidate(message);
      saveDraft();
      render();
    }

    function removeBlock(index) {
      if (task.blocks[program[index]]?.define) return;
      if (program[index] === branch?.id) branchChoices.fill(null);
      const [removed] = program.splice(index, 1);
      operandSlots.forEach(([owner], slot) => { if (removed === owner) operands[slot] = null; });
      for (const child of program) if (parents[child] === removed) setParent(child, parents[removed]);
      delete parents[removed];
      saveEdit('已移除積木。');
    }

    function placeOutcome(id, slot) {
      if (!branch || !program.includes(branch.id) || !Object.hasOwn(branch.outcomes, id) || !branchNames[slot]) return;
      const previous = branchChoices.indexOf(id);
      if (previous >= 0) branchChoices[previous] = branchChoices[slot];
      branchChoices[slot] = id;
      saveEdit(`已將「${branch.outcomes[id]}」放入「${branchNames[slot]}」。`);
    }

    function removeOutcome(slot) {
      branchChoices[slot] = null;
      saveEdit('已移除分支結果積木。');
    }

    function placeOperand(id, slot, source) {
      if (!slotIsPlaced(slot) || !operandReady(id)) return;
      if (source !== undefined) operands[source] = operands[slot];
      operands[slot] = id;
      saveEdit(`已將「${operandLabel(id)}」放入「${operandSlots[slot][1]}」。`);
    }

    function removeOperand(slot) {
      operands[slot] = null;
      saveEdit(values ? '已移除數值積木。' : '已移除運算用變數積木。');
    }

    const slotSelector = drag => drag.outcome ? '[data-program-branch-slot]' :
      drag.operand !== undefined ? '[data-program-operand-slot]' : null;

    function clearDrop() {
      script.querySelectorAll('[data-drop]').forEach(row => row.removeAttribute('data-drop'));
      if (branch) script.querySelectorAll('[data-branch-drop]').forEach(slot => slot.removeAttribute('data-branch-drop'));
      if (operandSlots.length) script.querySelectorAll('[data-operand-drop]').forEach(slot => slot.removeAttribute('data-operand-drop'));
      script.classList.remove('is-drop-end');
      work.classList.remove('is-drop-outside');
    }
    function destination(target, y) {
      const row = target.closest('[data-program-row]');
      const body = target.closest('[data-program-body]');
      const parent = body?.dataset.programBody;
      if (!row || (body && !body.contains(row))) return { position: program.length, parent };
      const rect = row.getBoundingClientRect();
      return { position: Number(row.dataset.programRow) + (y > rect.top + rect.height / 2 ? 1 : 0), parent };
    }
    function showDrop(drag, target, y) {
      clearDrop();
      const selector = slotSelector(drag);
      if (selector) {
        if (script.contains(target)) target.closest(selector)?.setAttribute(drag.outcome ? 'data-branch-drop' : 'data-operand-drop', '');
        else if (drag.slot !== undefined) work.classList.add('is-drop-outside');
        return;
      }
      if (!script.contains(target)) {
        if (drag.index !== undefined) work.classList.add('is-drop-outside');
        return;
      }
      const { position } = destination(target, y);
      const row = script.querySelector(`[data-program-row="${position}"]`);
      if (row) row.setAttribute('data-drop', '');
      else script.classList.add('is-drop-end');
    }
    function finishDrop(drag, target, y) {
      if (!target) return false;
      const selector = slotSelector(drag);
      if (selector) {
        if (!script.contains(target)) {
          if (drag.slot === undefined) return false;
          if (drag.outcome) removeOutcome(drag.slot);
          else removeOperand(drag.slot);
          return true;
        }
        const slot = target.closest(selector);
        if (!slot) return false;
        const index = Number(drag.outcome ? slot.dataset.programBranchSlot : slot.dataset.programOperandSlot);
        if (index === drag.slot) return false;
        if (drag.outcome) placeOutcome(drag.outcome, index);
        else placeOperand(drag.operand, index, drag.slot);
        return true;
      }
      if (!script.contains(target)) {
        if (drag.index === undefined) return false;
        removeBlock(drag.index);
        return true;
      }
      const { position, parent } = destination(target, y);
      return placeBlock(drag.id || program[drag.index], position, parent, drag.index);
    }

    function placeBlock(id, position, parent, oldIndex) {
      if (!canNest(id, parent || undefined) || (oldIndex === undefined && (remainingFunctions().length || (task.blocks[id].definition && !program.includes(task.blocks[id].definition))))) return false;
      parent ||= undefined;
      if (oldIndex !== undefined) {
        if (position > oldIndex) position--;
        if (position === oldIndex && parents[id] === parent) return false;
        program.splice(oldIndex, 1);
      }
      setParent(id, parent);
      program.splice(position, 0, id);
      saveEdit(oldIndex === undefined ? '已加入積木。' : '已移動積木。');
      return true;
    }

    let touch;
    let suppressOperandClick = null;
    function dragFrom(source) {
      const { programAdd, programDrag, programOutcome, programBranchSlot, programOperand, programNumberDrag } = source.dataset;
      const programOperandSlot = programNumberDrag ?? source.dataset.programOperandSlot;
      if (programBranchSlot !== undefined) {
        const slot = Number(programBranchSlot);
        return branchChoices[slot] ? { outcome: branchChoices[slot], slot } : null;
      }
      if (programOutcome) return { outcome: programOutcome };
      if (programOperandSlot !== undefined) {
        const slot = Number(programOperandSlot);
        return operands[slot] !== null ? { operand: operands[slot], slot } : null;
      }
      if (programOperand) return { operand: programOperand };
      return programAdd ? { id: programAdd } : { index: Number(programDrag) };
    }

    root.addEventListener('dragstart', event => {
      const source = event.target.closest('[data-program-add], [data-program-drag], [data-program-outcome], [data-program-branch-slot], [data-program-operand], [data-program-number-drag], button[data-program-operand-slot]');
      if (!source || source.disabled) return;
      if (touch?.source === source) { event.preventDefault(); return; }
      const drag = dragFrom(source);
      if (!drag || (drag.id && missingVariables(task, [drag.id], declared).length)) return;
      const page = root.ownerDocument;
      const listeners = new AbortController();
      const options = { capture: true, signal: listeners.signal };
      const stop = () => { listeners.abort(); clearDrop(); };
      // Accept drops elsewhere on this page so that cancelling the native drag never deletes a block.
      const selector = slotSelector(drag);
      const fromPalette = drag.id || (selector && drag.slot === undefined);
      const accepts = target => {
        if (!source.isConnected || source.disabled) return false;
        if (!script.contains(target)) return !fromPalette;
        return !selector || Boolean(target.closest(selector));
      };
      const effect = fromPalette ? 'copy' : 'move';
      event.dataTransfer.effectAllowed = effect;
      event.dataTransfer.setData('text/plain', String(drag.outcome ?? drag.operand ?? drag.id ?? drag.index));
      page.addEventListener('dragover', event => {
        showDrop(drag, event.target, event.clientY);
        if (!accepts(event.target)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = effect;
      }, options);
      page.addEventListener('drop', event => {
        stop();
        if (!accepts(event.target)) return;
        event.preventDefault();
        finishDrop(drag, event.target, event.clientY);
      }, options);
      page.addEventListener('dragend', stop, options);
    });

    root.addEventListener('pointerdown', event => {
      suppressOperandClick = null;
      const source = event.target.closest('[data-program-drag], [data-program-branch-slot][draggable="true"], [data-program-operand][draggable="true"], [data-program-number-drag], [data-program-operand-slot][draggable="true"]');
      if (!source || source.disabled || !event.isPrimary || event.pointerType === 'mouse' || event.button !== 0) return;
      const drag = dragFrom(source);
      if (!drag) return;
      touch = { ...drag, source, pointer: event.pointerId, x: event.clientX, y: event.clientY };
      source.setPointerCapture(event.pointerId);
    });
    root.addEventListener('pointermove', event => {
      if (touch?.pointer !== event.pointerId) return;
      if (!touch.preview) {
        if (Math.hypot(event.clientX - touch.x, event.clientY - touch.y) < 8) return;
        const editable = touch.index !== undefined && touch.source.closest?.('.block-program__editable');
        touch.preview = (editable || touch.source.firstElementChild || touch.source).cloneNode(true);
        touch.preview.classList.add('block-program__drag-preview');
        touch.preview.setAttribute('aria-hidden', 'true');
        touch.preview.inert = true;
        touch.source.classList.add('is-dragging');
        root.append(touch.preview);
      }
      touch.preview.style.left = `${event.clientX + 14}px`;
      touch.preview.style.top = `${event.clientY + 14}px`;
      showDrop(touch, root.ownerDocument.elementFromPoint(event.clientX, event.clientY), event.clientY);
    });
    function endTouch(event) {
      if (touch?.pointer !== event.pointerId) return;
      const drag = touch;
      touch = undefined;
      if (!drag.preview) return;
      drag.preview.remove();
      drag.source.classList.remove('is-dragging');
      clearDrop();
      if (event.type === 'pointerup' && drag.source.isConnected) {
        if (drag.operand !== undefined && drag.slot === undefined) suppressOperandClick = drag.source;
        const target = root.ownerDocument.elementFromPoint(event.clientX, event.clientY);
        // Replace the source even on a no-op drop so the gesture can't turn into a tile click.
        if (!finishDrop(drag, target, event.clientY)) render();
      }
    }
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(event, endTouch);

    function changeCase() {
      const { values } = selected();
      for (const input of inputs) input.value = values[input.dataset.programValue];
      root.querySelector('[data-program-input]').textContent = Array.isArray(values.data)
        ? `清單：${values.data.join('、') || '空清單'}${values.target === undefined ? '' : `｜目標：${values.target}`}`
        : '';
      invalidate();
    }

    function run() {
      if (!checkVariables()) return;
      if (inputs.some(input => !input.reportValidity())) return;
      const input = currentInput();
      result = execute(task, program, input, declared, branchChoices, operands, parents);
      const feedbackMessage = result.error || (result.additionCorrect === false ? additionTip :
        result.passed ? '這組測試通過。' : `結果還未達標。${task.debugHint || '請檢查積木與順序。'}`);
      feedback.textContent = plainInstruction(feedbackMessage);
      if (window.CourseScenarios?.formatInstruction) feedback.innerHTML = instruction(feedbackMessage);
      const readSummary = result.inputReads?.length
        ? '依序讀取：' + result.inputReads.map(({ label, value }) => `${label}＝${value}`).join('、') : '';
      stage.innerHTML = `<p></p>${graph(result)}${result.rows.length ?
        `<div class="block-program__table"><table><thead><tr>${task.columns.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
        <tbody>${result.rows.map(row => `<tr>${row.map(value => `<td>${value}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}`;
      stage.querySelector('p').textContent = [readSummary, result.text].filter(Boolean).join('｜');
      if (window.CourseScenarios?.formatInstruction) stage.querySelector('p').innerHTML = instruction([readSummary, result.text].filter(Boolean).join('｜'));
      copy.disabled = !program.length;
      if (program.length) {
        currentReport = [
          selected().name,
          ...inputs.map(field => `${task.fields.find(item => item.key === field.dataset.programValue)?.label ?? field.labels[0].textContent.trim()}：${field.value}`),
          root.querySelector('[data-program-input]').textContent,
          declared.size ? '已建立的變數：' + [...declared].join('、') : '',
          task.loop ? `前 ${task.loop.before.length} 塊執行一次，後續積木重複 ${task.loop.times} 次。` : '',
          ...describeProgram(),
          readSummary,
          summary(result),
          task.columns.join('｜'),
          ...result.rows.map(row => row.join('｜'))
        ].filter(Boolean).join('\n');
        const key = runKey(input);
        const prior = runs.findIndex(entry => entry.key === key);
        if (prior >= 0) runs.splice(prior, 1);
        runs.push({ key, inputKey: JSON.stringify(input), passed: result.passed === true, text: currentReport });
        if (runs.length > 8) runs.shift();
        showRunCount();
        saveDraft();
      }
      if (result.notes?.length && !notePlayer.play(result.notes)) {
        feedback.textContent += ' 此瀏覽器無法播放音符，可查看下方索引表。';
      }
      updateToolbar();
      if (!window.LessonRoute?.showProgramResult?.(root, '本組執行結果', `${feedbackMessage}${feedback.textContent.includes('此瀏覽器無法播放音符') ? ' 此瀏覽器無法播放音符，可查看下方索引表。' : ''}`, stage)) {
        window.LessonRoute?.showTask?.(stage);
      }
    }

    function describeProgram(parent, depth = 0) {
      return program.filter(id => parents[id] === parent).flatMap((id, index) => {
            const indent = '  '.repeat(depth);
            const line = `${indent}${index + 1}. ${textLabel(valueLabel(id, operands))}`;
            if (id === addition?.id) {
              const formula = operands.map(key => addition.choices[key] || '□').join(' ＋ ');
              return [line, `${indent}   總和 = ${formula}`];
            }
            if (task.blocks[id].control || task.blocks[id].define) return [line, ...describeProgram(id, depth + 1)];
            return id === branch?.id ? [line, ...branchNames.map((name, slot) => {
              const outcome = branch.outcomes[branchChoices[slot]];
              return `   ${name}：${outcome === undefined ? '（空白）' : textLabel(outcomeLabel(outcome))}`;
            })] : [line];
      });
    }

    root.addEventListener('click', async event => {
      const numberSlot = event.target.dataset?.programNumberSlot;
      if (numberSlot !== undefined && pickedOperand !== null) {
        event.preventDefault();
        placeOperand(pickedOperand, Number(numberSlot));
        focusOperand(numberSlot, { preventScroll: true });
        return;
      }
      const button = event.target.closest('button');
      if (!button || button.disabled) return;
      if (button === suppressOperandClick && event.detail !== 0) {
        suppressOperandClick = null;
        return;
      }
      const { programAdd, programPick, programOutcome, programBranchSlot, programOperand, programOperandSlot, programAppend } = button.dataset;
      if (button.dataset.programNumberDrag !== undefined) {
        focusOperand(button.dataset.programNumberDrag, { preventScroll: true });
        return;
      }
      if (programAppend !== undefined) {
        if (picked === null) feedback.textContent = '先點選程式區裡要移動的積木。';
        else {
          const id = program[picked];
          if (placeBlock(id, program.length, programAppend || undefined, picked)) {
            script.querySelector(`[data-program-pick="${program.indexOf(id)}"]`)?.focus({ preventScroll: true });
          }
        }
        return;
      }
      if (programOperand) {
        picked = null;
        pickedOutcome = null;
        pickedOperand = pickedOperand === programOperand ? null : programOperand;
        render();
        feedback.textContent = pickedOperand ? `已選「${operandLabel(pickedOperand)}」，再點要填的空格。` : '已取消選取。';
        if (pickedOperand && event.detail === 0) {
          const empty = operands.findIndex((operand, slot) => operand === null && slotIsPlaced(slot));
          focusOperand(empty >= 0 ? empty : operandSlots.findIndex((_, slot) => slotIsPlaced(slot)));
        }
        return;
      }
      if (programOperandSlot !== undefined) {
        if (pickedOperand) placeOperand(pickedOperand, Number(programOperandSlot));
        else feedback.textContent = `先從工具箱選一塊${values ? '數值' : '運算用變數'}積木，或拖曳已放入的積木。`;
        focusOperand(programOperandSlot, { preventScroll: true });
        return;
      }
      if (programOutcome) {
        picked = null;
        pickedOperand = null;
        pickedOutcome = pickedOutcome === programOutcome ? null : programOutcome;
        render();
        feedback.textContent = pickedOutcome ? `已選「${branch.outcomes[pickedOutcome]}」，點「那麼」或「否則」的放置位置。` : '已取消選取。';
        if (pickedOutcome && event.detail === 0) script.querySelector('[data-program-branch-slot="0"]')?.focus();
        return;
      }
      if (programBranchSlot !== undefined) {
        pickedOperand = null;
        const slot = Number(programBranchSlot);
        const placed = branchChoices[slot];
        if (pickedOutcome) {
          if (pickedOutcome === placed) {
            pickedOutcome = null;
            render();
            feedback.textContent = '已取消選取。';
          } else placeOutcome(pickedOutcome, slot);
        } else if (placed) {
          picked = null;
          pickedOutcome = placed;
          render();
          feedback.textContent = '再點另一個分支即可移動或交換積木。';
        } else feedback.textContent = '先從積木區選一塊「分支結果」積木。';
        script.querySelector(`[data-program-branch-slot="${slot}"]`)?.focus({ preventScroll: true });
        return;
      }
      if (programPick !== undefined) {
        pickedOutcome = null;
        pickedOperand = null;
        const target = Number(programPick);
        if (picked === null) {
          picked = target;
          render();
          feedback.textContent = `已選第 ${target + 1} 塊。再點另一塊即可交換位置；再點同一塊取消。`;
        } else if (picked === target) {
          picked = null;
          render();
          feedback.textContent = '已取消選取。';
        } else {
          const first = picked;
          const a = program[first], b = program[target];
          const parentA = parents[a], parentB = parents[b];
          if (!canNest(a, parentB) || !canNest(b, parentA)) {
            feedback.textContent = '請選擇其他放置位置。';
            return;
          }
          setParent(a, parentB);
          setParent(b, parentA);
          [program[first], program[target]] = [program[target], program[first]];
          saveEdit(`已交換第 ${first + 1} 塊和第 ${target + 1} 塊。`);
        }
        script.querySelector(`[data-program-pick="${target}"]`)?.focus({ preventScroll: true });
      } else if (programAdd) {
        if (missingVariables(task, [programAdd], declared).length) return;
        if (procedures.length) {
          if (!placeBlock(programAdd, program.length, insertionTarget || undefined)) {
            feedback.textContent = '這塊積木不能放在目前的區域；請選擇主程式或其他定義。';
            return;
          }
        } else {
          program.push(programAdd);
          saveEdit('已加入積木。');
        }
        if (event.detail === 0) {
          (root.querySelector('[data-program-add]:not(:disabled)') || root.querySelector('[data-program-run]')).focus();
        }
      } else if (button.hasAttribute('data-program-run')) run();
      else if (button.hasAttribute('data-program-compare')) showComparison();
      else if (button.hasAttribute('data-program-reset')) {
        program.forEach(id => delete parents[id]);
        program.splice(0, program.length, ...program.filter(id => task.blocks[id].define));
        branchChoices.fill(null);
        operands.fill(null);
        saveEdit('已清空積木。');
      } else if (button === copy) await copyReport(currentReport);
      else if (button === copyAll) await copyReport(allReports());
    });
    root.addEventListener('input', event => {
      const field = event.target;
      const numberSlot = field.dataset?.programNumberSlot;
      if (numberSlot === undefined || !slotIsPlaced(Number(numberSlot))) return;
      const number = field.valueAsNumber;
      const valid = isLiteral(number);
      operands[Number(numberSlot)] = valid ? number : null;
      const handle = field.parentElement.querySelector('[data-program-number-drag]');
      handle.hidden = !valid;
      const invalid = !valid && (field.value !== '' || field.validity.badInput);
      if (invalid) field.setAttribute('aria-invalid', 'true');
      else field.removeAttribute('aria-invalid');
      invalidate(invalid ? `請輸入 ${-literalLimit} 到 ${literalLimit} 之間的數字。` : '');
      saveDraft();
    });
    root.addEventListener('keydown', event => {
      const { programPick: focused, programBranchSlot: slot, programNumberDrag } = event.target.dataset;
      const operandSlot = programNumberDrag ?? event.target.dataset.programOperandSlot;
      const deleting = event.key === 'Delete' || event.key === 'Backspace';
      if (deleting && operandSlot !== undefined) {
        event.preventDefault();
        if (operands[operandSlot] !== null) {
          removeOperand(Number(operandSlot));
          focusOperand(operandSlot, { preventScroll: true });
        }
        return;
      }
      if (deleting && slot !== undefined) {
        event.preventDefault();
        if (branchChoices[slot]) {
          removeOutcome(slot);
          script.querySelector(`[data-program-branch-slot="${slot}"]`)?.focus({ preventScroll: true });
        }
        return;
      }
      if (deleting && focused !== undefined) {
        event.preventDefault();
        const index = Number(focused);
        const id = program[index];
        removeBlock(index);
        (script.querySelector(`[data-program-pick="${Math.min(index, program.length - 1)}"]`) ||
          root.querySelector(`[data-program-add="${id}"]`)).focus({ preventScroll: true });
        return;
      }
      if (event.key !== 'Escape' || (picked === null && pickedOutcome === null && pickedOperand === null)) return;
      picked = null;
      pickedOutcome = null;
      pickedOperand = null;
      render();
      if (focused !== undefined) script.querySelector(`[data-program-pick="${focused}"]`)?.focus();
      if (slot !== undefined) script.querySelector(`[data-program-branch-slot="${slot}"]`)?.focus();
      if (operandSlot !== undefined) focusOperand(operandSlot);
      feedback.textContent = '已取消選取。';
    });
    function showFunctionForm(message = '') {
      if (!functionForm) return;
      const remaining = remainingFunctions();
      const item = remaining[0];
      functionForm.hidden = !item || missingVariables(task, task.goal, declared).length > 0;
      if (!item || functionForm.hidden) return;
      functionPrompt.innerHTML = instruction(`第 ${procedures.length - remaining.length + 1}／${procedures.length} 個函式：[[${item.name}]]。${item.purpose} ${item.parameters.length
        ? `本函式需要 [[${item.parameters.length} 個參數]]，請依下方各欄提示輸入。` : '本函式 [[不需要參數（0 個）]]，只填函式名稱即可。'}`);
      functionNameTarget.innerHTML = instruction(`[[${item.name}]]`);
      if (displayedFunction !== item.id) {
        displayedFunction = item.id;
        functionName.removeAttribute('aria-invalid');
        functionParameters.innerHTML = item.parameters.map((name, index) => `<label class="block-program__function-field"><span>第 ${index + 1} 個參數（必填）：${instruction(`[[${name}]]`)}</span><input type="text" data-program-function-parameter="${index}" maxlength="40" autocomplete="off" required placeholder="輸入第 ${index + 1} 個參數名稱"></label>`).join('');
        functionParameters.hidden = item.parameters.length === 0;
      }
      functionStatus.innerHTML = instruction(message || `已建立 ${procedures.length - remaining.length}／${procedures.length} 個函式。`);
    }
    if (functionForm) {
      const normalize = value => value.trim().normalize('NFKC').replace(/\s+/g, '');
      targetSelect.addEventListener('change', () => { insertionTarget = targetSelect.value; });
      functionForm.addEventListener('submit', event => {
        event.preventDefault();
        const item = remainingFunctions()[0];
        if (!item) return;
        const parameterFields = [...functionParameters.querySelectorAll('[data-program-function-parameter]')];
        const typedParameters = parameterFields.map(field => normalize(field.value));
        [functionName, ...parameterFields].forEach(field => field.removeAttribute('aria-invalid'));
        const report = (field, message) => {
          field.setAttribute('aria-invalid', 'true');
          showFunctionForm(message);
          field.focus();
          window.LessonRoute?.showTask?.(field);
        };
        if (normalize(functionName.value) !== normalize(item.name)) {
          report(functionName, `函式名稱${functionName.value.trim() ? '不符' : '尚未填寫'}，請輸入 [[${item.name}]]。`); return;
        }
        const wrong = item.parameters.findIndex((name, i) => typedParameters[i] !== normalize(name));
        if (wrong >= 0) {
          report(parameterFields[wrong], `第 ${wrong + 1} 個參數${typedParameters[wrong] ? '名稱不符' : '尚未填寫'}，請輸入 [[${item.parameters[wrong]}]]。`); return;
        }
        program.push(item.id);
        functionName.value = '';
        insertionTarget ||= item.id;
        saveEdit(`已建立函式「${item.name}」。請自行組裝定義內容。`);
        if (remainingFunctions().length) { functionName.focus(); }
        else if (root.getAttribute?.('data-program-guide') === 'palette') jumpTo(root.querySelector('[data-program-palette-heading]'));
      });
      functionForm.addEventListener('input', event => event.target.removeAttribute('aria-invalid'));
    }
    if (variableForm) {
      const field = variableForm.querySelector('[data-program-variable-name]');
      const status = variableForm.querySelector('[data-program-variable-status]');
      const prompt = variableForm.querySelector('[data-program-variable-prompt]');
      const total = missingVariables(task, task.goal, new Set()).length;
      const showDeclarations = (message = '') => {
        const names = declared.size ? [...declared].join('、') : '尚未建立';
        const declarationStatus = (message ? message + ' ' : '') + '已建立的變數：' + names + '。';
        status.textContent = declarationStatus;
        if (window.CourseScenarios?.formatInstruction) status.innerHTML = instruction(declarationStatus);
        const remaining = missingVariables(task, task.goal, declared);
        prompt.innerHTML = remaining.length
          ? instruction(`輸入 [[${remaining[0]}]]（${total - remaining.length + 1}／${total}），再按「新增變數」。`)
          : procedures.length ? '變數已備妥。接著建立函式積木。' : '變數已備妥。請從積木工具箱開始組裝。';
      };
      showDeclarations();
      variableForm.addEventListener('submit', event => {
        event.preventDefault();
        const typed = field.value.trim().normalize('NFKC').toUpperCase();
        const name = variableNames.find(candidate => candidate.toUpperCase() === typed);
        if (!name) {
          showDeclarations('請輸入本題積木上的變數名稱。');
        } else if (declared.has(name)) {
          showDeclarations('「' + name + '」已經建立。');
        } else {
          declared.add(name);
          field.value = '';
          invalidate();
          showDeclarations('已新增「' + name + '」。');
          saveDraft();
          render();
        }
        if (root.getAttribute?.('data-program-guide') === 'functions' && functionName) {
          window.LessonRoute?.showTask?.(functionName);
        } else if (root.getAttribute?.('data-program-guide') === 'palette' && document.body?.classList.contains('lesson-book-active')) {
          window.LessonRoute?.showTask?.(root.querySelector('[data-program-palette-heading]'));
        } else field.focus();
      });
    }
    caseSelect.addEventListener('change', () => { changeCase(); saveDraft(); });
    for (const input of inputs) input.addEventListener('input', () => { invalidate(); saveDraft(); });
    output.addEventListener('copy', () => {
      if (output.selectionStart !== 0 || output.selectionEnd !== output.value.length) return;
      copiedReport = output.value;
      updateToolbar();
    });
    if (sameExercise && Number.isInteger(draft?.caseIndex) && task.cases[draft.caseIndex]) caseSelect.value = String(draft.caseIndex);
    changeCase();
    for (const input of inputs) {
      const value = sameExercise ? draft?.fields?.[input.dataset.programValue] : undefined;
      if (typeof value === 'string' && value.length <= 20) input.value = value;
    }
    render();
    showRunCount();
    updateToolbar();
  }

  window.BlockProgram = { mount, execute, compare, graph, createNotePlayer };
})();

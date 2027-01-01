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

  function execute(task, program, input, variables = [], branchChoices, operands, parents = {}, trace, slots) {
    const state = { input, rows: [], text: '', slots };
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
    // 逐步執行紀錄：每執行一塊就記下當時的變數、筆跡與輸出，供畫面重播。
    let current, steps = 0;
    const traceLimit = 1500;
    const show = value => Array.isArray(value) ? (value.join('、') || '空清單')
      : typeof value === 'number' ? String(Number(value.toFixed(2))) : value;
    const listsOf = state => task.scene(state).filter(([, items]) => Array.isArray(items))
      .map(([name, items, focus = [], tone = '']) => ({ name, items: [...items], focus: focus.filter(index => index >= 0 && index < items.length), tone }));
    const note = (id, phase, round) => {
      if (!trace || !id) return;
      if (trace.length >= traceLimit && phase !== 'final') { trace.cut = true; return; }
      trace.push({ id, phase, round, points: state.points?.length || 0, track: state.points, at: state.points?.at(-1) || state.pos, heading: state.heading,
        ...(task.picture ? { picture: task.picture(state) } : {}), ...(task.scene ? { lists: listsOf(state) } : {}), rows: state.rows.length, text: state.text,
        watch: (task.watch || []).map(([, source]) => show(typeof source === 'function' ? source(state) : state[source])) });
    };
    const run = ids => {
      for (const id of ids) {
        if (state.stopped) break;
        current = id;
        if (task.lesson && ++steps > 20000) throw new Error('執行太多步了，程式先停下來。把重複次數改小一點。');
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
        if (block.decoy) { state.extra = true; note(id, 'extra'); continue; }
        if (block.invoke) note(id, 'call');
        if (block.invoke) block.invoke(state, () => run(program.filter(child => parents[child] === block.definition)));
        else if (block.control) {
          let round = 0;
          block.control(state, () => {
            current = id;
            note(id, 'round', ++round);
            run(program.filter(child => parents[child] === id));
          }, value);
          const last = trace?.at(-1);
          if (!round) note(id, 'skip');
          // 迴圈結束時才寫下的結果，也要有自己的一步。
          else if (last && (last.text !== state.text || last.rows !== state.rows.length)) note(id, 'end');
        } else {
          block.run(state, branchChoices, operands, value);
          note(id, 'done');
        }
      }
    };
    try {
      if (!program.length) throw new Error('先加入積木，再執行。');
      const missing = missingVariables(task, program, declared);
      if (missing.length) throw new Error(declarationMessage(missing));
      // 新畫布：函式還沒排完也先演出已經放好的部分，只是不算通過。
      try { validateDefinitions(task, program, parents); } catch (error) {
        if (!task.lesson) throw error;
        state.structure = error.message;
      }
      if (task.loop) {
        const { before, times } = task.loop;
        const first = program.slice(0, before.length);
        if (!before.every((id, index) => first[index] === id)) throw new Error('先把初始化積木放在迴圈之前。');
        run(first);
        for (let index = 0; index < times; index++) run(program.slice(first.length));
      } else run(program.filter(id => !parents[id]));
      if (trace?.cut) note(current, 'final');
      state.passed = !state.structure && state.additionCorrect !== false && !state.extra && task.pass(state);
    } catch (error) {
      state.errorBlock = current;
      note(current, trace?.cut ? 'final' : 'error');
      // 自己寫的提示用 Error；其他型別代表缺少前置資料，不把英文訊息丟給學生。
      state.error = error.name === 'Error' ? error.message
        : '有一塊積木還拿不到需要的資料。請檢查前面是不是少了「建立」或「設定」的積木。';
    }
    // 判定完才整理顯示用的小數，例如 3.3333333333333335 顯示成 3.33。
    if (task.lesson) {
      const tidy = value => String(value).replace(/-?\d+\.\d{3,}(?:e-?\d+)?|-?\d+(?:\.\d+)?e-\d+/g, number => String(Number(Number(number).toFixed(2))));
      state.text = tidy(state.text);
      state.rows = state.rows.map(row => row.map(cell => typeof cell === 'number' || typeof cell === 'string' ? tidy(cell) : cell));
      trace?.forEach(frame => { frame.text = tidy(frame.text); });
    }
    return state;
  }

  function graph(state, labels = [], visible = Infinity) {
    const points = state.points;
    if (!points?.length) return '';
    const extent = [...points, ...(state.marker ? [state.marker] : []), ...labels.map(({ x, y }) => [x, y])];
    const [xs, ys] = [0, 1].map(axis => extent.map(point => point[axis]));
    const [left, top] = [xs, ys].map(values => Math.min(...values) - 12);
    const [width, height] = [Math.max(...xs) - left + 12, Math.max(...ys) - top + 12];
    const drawn = points.slice(0, Math.max(1, visible));
    const [x, y] = drawn.at(-1);
    const stroke = state.width ? `stroke-width="${state.width}"` : 'stroke-width="2" vector-effect="non-scaling-stroke"';
    return `<svg viewBox="${left} ${top} ${width} ${height}" role="img" aria-label="程式執行後的移動路徑">
      <polyline fill="none" stroke="#2563eb" pathLength="1" ${stroke} points="${drawn.map(point => point.join(',')).join(' ')}"/>
      <circle cx="${x}" cy="${y}" r="3" fill="#1d4ed8"/>
      ${state.marker ? `<circle cx="${state.marker[0]}" cy="${state.marker[1]}" r="3" fill="#b91c1c"/>` : ''}
      ${labels.map(({ x, y, value, at }) =>
        `<text class="lesson-preview__dimension" data-draw-label="${at}" x="${x}" y="${y}" font-size="${Math.max(width, height) * .1}" text-anchor="middle" dominant-baseline="central">${escape(value)}</text>`).join('')}
    </svg>`;
  }

  // 舞台：比例固定，移動 70 就是 35 的兩倍長。放不下時才縮小，並標出一格是幾點。
  const boundsOf = points => points.length ? [0, 1].map(axis => Math.min(...points.map(point => point[axis])))
    .concat([0, 1].map(axis => Math.max(...points.map(point => point[axis])))) : null;
  function stageView(base, frames, marker) {
    const spots = frames.flatMap(({ at, track, points }, index) => [...(at ? [at] : []), ...(track && track !== frames[index + 1]?.track ? track.slice(0, points) : [])]);
    const [left, top, right, bottom] = boundsOf([[0, 0], ...(base ? [base.slice(0, 2), base.slice(2)] : []), ...spots, ...(marker ? [marker] : [])]);
    const height = Math.max(bottom - top, (right - left) / 1.5, 40);
    const pad = height * .1;
    const [cx, cy] = [(left + right) / 2, (top + bottom) / 2];
    return { left: cx - (height + pad * 2) * .75, top: cy - height / 2 - pad, width: (height + pad * 2) * 1.5, height: height + pad * 2 };
  }
  function stageMarkup(view, frame, { marker, width: pen } = {}, last = true) {
    const { left, top, width, height } = view;
    const span = Math.max(width, height);
    const step = [10, 20, 50, 100, 200, 500, 1000, 5000].find(size => span / size <= 16) || span / 10;
    const lines = [];
    for (let x = Math.ceil(left / step) * step; x <= left + width; x += step) lines.push(`M${x} ${top}v${height}`);
    for (let y = Math.ceil(top / step) * step; y <= top + height; y += step) lines.push(`M${left} ${y}h${width}`);
    const drawn = (frame.track || []).slice(0, frame.points);
    const [x, y] = frame.at || [0, 0];
    const stroke = pen ? `stroke-width="${pen}"` : 'stroke-width="3" vector-effect="non-scaling-stroke"';
    return `<svg class="block-program__stage" viewBox="${left} ${top} ${width} ${height}" role="img" aria-label="${last ? '舞台：角色走過的路徑' : '舞台：角色目前的位置'}">
      <path d="${lines.join('')}" stroke="#e2e8f0" stroke-width="1" vector-effect="non-scaling-stroke"/>
      ${drawn.length > 1 ? `<polyline fill="none" stroke="#2563eb" stroke-linecap="round" stroke-linejoin="round" ${stroke} points="${drawn.map(point => point.join(',')).join(' ')}"/>` : ''}
      ${marker && last ? `<circle cx="${marker[0]}" cy="${marker[1]}" r="3" fill="#b91c1c"/>` : ''}
      <g transform="translate(${x} ${y}) rotate(${(frame.heading || 0) * 180 / Math.PI}) scale(${span * .04})">
        <path d="M1.5 0 -1 1.15 -.45 0 -1 -1.15z" fill="#f59e0b" stroke="#92400e" stroke-width=".18" stroke-linejoin="round"/></g>
    </svg><small class="block-program__scale">一格 ${Number(step.toFixed(0))} 點</small>`;
  }
  // 長條圖：看得到每一輪加了多少，以及平均落在哪裡。
  function pictureMarkup({ bars, mean, limit, max = 0, unit }) {
    const shown = bars.filter(({ value }) => Number.isFinite(value)).slice(0, 40);
    const peak = Math.max(max, limit || 0, Number.isFinite(mean) ? mean : 0, ...shown.map(({ value }) => value), 4);
    const width = 240, height = 120, slot = Math.min(44, (width - 50) / Math.max(shown.length, 4));
    const at = value => height - Math.max(0, value) / peak * (height - 14);
    const level = (value, colour, text, dash) => `<path d="M0 ${at(value)}H${width - 48}" stroke="${colour}" stroke-width="2"${dash ? ' stroke-dasharray="5 4"' : ''}/>
      <text x="${width - 46}" y="${at(value) + (dash ? 10 : -1)}" fill="${colour}" font-size="10" font-weight="700">${text}</text>`;
    return `<svg class="block-program__picture" viewBox="-4 0 ${width + 8} ${height + 16}" role="img" aria-label="長條圖：${shown.map(({ label, value }) => `${escape(label)} 是 ${escape(value)}`).join('、') || '還沒有資料'}">
      <path d="M0 ${height}H${width - 48}" stroke="#64748b" stroke-width="1.5"/>
      ${shown.map(({ label, value }, index) => {
        const x = index * slot + slot * .12, w = slot * .76, tall = height - at(value);
        const cells = peak <= 20 && Number.isInteger(value) ? Array.from({ length: Math.max(0, value - 1) }, (_, cell) => `M${x} ${at(cell + 1)}h${w}`).join('') : '';
        return `<rect x="${x}" y="${at(value)}" width="${w}" height="${tall}" fill="#60a5fa" stroke="#1d4ed8"/><path d="${cells}" stroke="#1d4ed8" stroke-width=".8"/>
          <text x="${x + w / 2}" y="${height + 11}" text-anchor="middle" fill="#334155" font-size="${Math.min(10, slot * .6)}">${escape(label)}</text>`;
      }).join('')}
      ${limit === undefined ? '' : level(limit, '#b91c1c', `${unit} ${limit}`, true)}
      ${Number.isFinite(mean) ? level(mean, '#c2410c', `平均 ${Number(mean.toFixed(2))}`) : ''}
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

  function compare(task, program, variables, branchChoices, operands, parents = {}, slots) {
    const results = task.cases.map(({ name, values }) => ({
      name, result: execute(task, program, values, variables, branchChoices, operands, parents, undefined, slots)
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
    const lesson = task.studio;
    if (freeAssembly && task.assembly) ({ task, draft } = task.assembly(task, draft));
    const decoyIds = freeAssembly ? Object.keys(task.decoys || {}) : [];
    if (decoyIds.length) task = { ...task, blocks: { ...task.blocks, ...task.decoys } };
    // 新的拖曳畫布。積木檔沒載入時，沿用原本的點選式編輯器。
    const Studio = freeAssembly && lesson && window.BlockStudio?.ready?.() ? window.BlockStudio : null;
    if (Studio) task = Studio.prepare(task, lesson);
    let studio = null;
    let challenge = decoyIds.length > 0 && draft?.challenge === true;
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
    const presetVariables = task.presetVariables || [];
    const declared = new Set([...presetVariables, ...savedVariables.filter(name => variableNames.includes(name))]);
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
        .filter(id => Object.hasOwn(task.blocks, id) && (challenge || !task.blocks[id].decoy)))]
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
    const slots = Studio ? Studio.readSlots(task, draft) : undefined;
    const slotIsPlaced = slot => program.includes(operandSlots[slot]?.[0]);
    // 預設資料改版後，標題是「測試二」、數字卻是舊的紀錄不能留，否則會和新的混在一起。
    const outOfDate = entry => {
      const preset = task.cases.find(item => item.name === entry.text.split('\n')[0]);
      return Boolean(preset) && (Number.isInteger(entry.base) || Boolean(task.retestScore)) && typeof entry.inputKey === 'string' && entry.inputKey !== JSON.stringify(preset.values);
    };
    const sameExercise = draft?.version === task.draftVersion;
    const runs = sameExercise && Array.isArray(draft?.runs) ? draft.runs.filter(entry =>
      typeof entry?.key === 'string' && entry.key.length <= 1000 &&
      typeof entry.text === 'string' && entry.text.length <= 16000 && !outOfDate(entry)).slice(-8) : [];
    const notePlayer = createNotePlayer();
    const remainingFunctions = () => procedures.filter(item => !program.includes(item.id));
    let insertionTarget = '';
    let result;
    let checked;
    let copiedReport = '';
    let currentReport = '';
    const { requiredRuns, runTarget = requiredRuns || 1, change = '換一組測試資料', compareEdits, compareFirst, compare: compareCases = true,
      handIn = false, cases: neededCases = 0, retest = false } = task.toolbar || {};
    root.innerHTML = `
      <h3>${escape(task.title ? `自由組裝｜${task.title}` : '積木實作｜自由組裝')}</h3>
      ${task.learningGoal ? `<div class="block-program__goal" data-book-unit>
        <p class="lesson-question lesson-question--compact" data-question-label="組裝任務">${instruction(task.learningGoal)}</p>
        <p><strong>預期成果：</strong>${instruction(task.expectedOutcome)}</p>
        ${task.plainTalk ? `<p class="block-program__plain"><strong>白話說：</strong>${instruction(task.plainTalk)}</p>` : ''}
        ${task.freeAssembly ? '<button type="button" class="block-program__about" data-program-about aria-expanded="false">看說明</button>' : ''}
      </div>` : ''}
      ${task.coach ? `<div class="block-program__coach" data-program-coach-panel hidden>
        <p role="status"><strong>跟我做 <span data-program-coach-count></span></strong> <span data-program-coach-text></span></p>
        <button type="button" data-program-coach-skip>我會了，自己排</button>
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
      <p class="block-program__assembly-intro">${Studio ? instruction('從左邊[[拖出積木]]，靠近時會自動接上。把變數拖進[[圓形空格]]，或點一下打數字；[[六角形空格]]放條件。') : instruction('[[拖曳或點選積木]]來組裝。點選已放入的積木後，可交換位置，或移到程式末端、放進迴圈。' + (compareCases ? '先試跑，再用「比對檢查」測所有預設資料。' : '把[[固定的次數與角度]]直接填入積木，再執行本組。'))}</p>
      ${task.freeAssembly ? `<div class="block-program__tabs" role="group" aria-label="切換畫面">
        <button type="button" data-program-tab="build" aria-pressed="true">排積木</button>
        <button type="button" data-program-tab="result" aria-pressed="false">看結果</button>
      </div>` : ''}
      <div class="block-program__workspace">
        ${Studio ? `<div data-program-work data-program-panel="build" class="block-program__studio">
          <div class="block-program__studio-bar" data-program-hint-panel>
            <h4 tabindex="-1" data-program-palette-heading>程式區</h4>
            <button type="button" data-program-hint>給我一個提示</button>
            <button type="button" data-program-undo disabled aria-label="復原">↶<span> 復原</span></button>
            <button type="button" data-program-redo disabled aria-label="重做">↷<span> 重做</span></button>
            <button type="button" class="block-program__zoom" data-program-zoom="-1" aria-label="縮小積木">－</button>
            <button type="button" class="block-program__zoom" data-program-zoom="1" aria-label="放大積木">＋</button>
            <button type="button" data-program-center>${procedures.length ? '換一區' : '回到起點'}</button>
            <p role="status" data-program-hint-text></p>
          </div>
          <div class="block-program__canvas" data-program-canvas tabindex="-1" role="group" aria-label="積木畫布"></div>
        </div>` : `<div data-program-panel="build" data-program-palette><h4 data-program-palette-heading tabindex="-1">積木工具箱</h4><button type="button" class="block-program__jump" data-program-jump="work">前往程式區</button>${procedures.length ? '<label class="block-program__destination">點選積木時加入 <select data-program-insertion-target><option value="">主程式</option></select></label>' : ''}<div class="block-program__palette">${Object.entries(categories).map(([category, name]) => {
          const group = palette.filter(([, block]) => block.view[0] === category);
          return group.length ? `<div class="block-program__category is-${category}" data-program-category><h5>${name}</h5>
            ${group.map(([id, block]) => `<button type="button" class="block-program__grab" data-program-add="${id}" draggable="true">${blockMarkup(block.view)}</button>`).join('')}</div>` : '';
        }).join('')}${branch ? `<div class="block-program__category is-variable"><h5>分支結果</h5>
          <p>拖入分支，或先點結果積木，再點放置位置。</p>
          ${Object.entries(branch.outcomes).map(([id, label]) => `<button type="button" class="block-program__grab" data-program-outcome="${id}" draggable="true" disabled aria-pressed="false">${outcomeMarkup(label)}</button>`).join('')}
        </div>` : ''}${hasOperandChoices ? `<div class="block-program__category is-variable"><h5>${values ? '數值積木' : '運算用變數'}</h5>
          <p>${values ? '可直接在空格輸入或修改數字。也可把數值積木拖進空格，或先點積木再點空格。' : '把變數積木拖入加法式，或先點變數，再點空格。'}</p>
          ${Object.entries(operandChoices).map(([id, { label }]) => `<button type="button" class="block-program__grab" data-program-operand="${id}" disabled aria-pressed="false">${reporterMarkup(label)}</button>`).join('')}
        </div>` : ''}</div></div>
        <div data-program-work data-program-panel="build"><h4 tabindex="-1">程式區・自由組裝</h4>
        <button type="button" class="block-program__jump" data-program-jump="palette">回到積木區</button>
        <button type="button" class="block-program__jump" data-program-jump="test">前往測試與結果</button>
        ${task.freeAssembly ? `<div class="block-program__hint" data-program-hint-panel>
          <button type="button" data-program-hint>給我一個提示</button>
          <button type="button" data-program-undo disabled>↶ 復原</button>
          <button type="button" data-program-delete hidden>刪除這塊</button>
          <p role="status" data-program-hint-text></p>
        </div>` : ''}
        <p>把積木拖出下方虛線框再放開，即可移除。</p>
        ${procedures.length ? '<p>先組裝各個「定義」區，只把該函式負責的工作放進去；主程式使用「呼叫」積木來執行它們。</p>' : ''}
        ${task.loop ? `<p>初始化後，後續積木會放在「重複 ${task.loop.times} 次」中。</p>` : ''}
        <ol data-program-script></ol></div>`}
      </div>
      <section class="block-program__testing" data-program-panel="result">
      <h4 data-program-test-heading tabindex="-1">測試與結果</h4>
      <button type="button" class="block-program__jump" data-program-jump="edit">回到程式區</button>
      ${task.fields.length > 1 ? '<p>各欄的數值可分開修改，填好後按「執行本組」。</p>' : ''}
      <div class="block-program__cases">
        <label>測試資料 <select data-program-case>${task.cases.map(({ name }, index) => `<option value="${index}">${name}</option>`).join('')}</select></label>
        ${task.fields.map(({ key, label, min, max }) => `<label class="block-program__test-field"><span>${instruction(`[[${label}]]`)} <small>（${instruction(`${min} 到 ${max}`)}）</small></span><input data-program-value="${key}" aria-label="${escape(label)}，範圍 ${min} 到 ${max}" type="number" min="${min}" max="${max}" required></label>`).join('')}
      </div>
      <p data-program-input></p>
      ${task.fields.length ? '<p class="block-program__edited" data-program-edited hidden></p><button type="button" class="block-program__restore" data-program-restore hidden>改回原組的數字</button>' : ''}
      <p class="block-program__toolbar-note">${compareCases ? '執行本組看一組結果，比對檢查測所有預設資料。' : '選擇測試圖形，執行核對積木裡的數字。'} 清空可重排。複製試跑紀錄會把每一組的程式和結果一起貼到作業。</p>
      <p class="block-program__toolbar-hint" role="status"><strong>現在要做的事</strong> <span data-program-next></span></p>
      <div class="block-program__actions" data-program-toolbar>
        <button type="button" data-program-run>執行本組</button>
        ${compareCases ? '<button type="button" data-program-compare>比對檢查</button>' : ''}
        ${task.freeAssembly ? '<button type="button" data-program-step>一步一步跑</button><details class="block-program__more" data-program-more><summary>更多</summary><div>' : ''}
        <button type="button" data-program-reset>清空積木</button>
        <button type="button" data-program-copy disabled>只複製這一組</button>
        <button type="button" data-program-copy-all disabled>複製試跑紀錄</button>
        ${decoyIds.length ? `<label class="block-program__challenge"><input type="checkbox" data-program-challenge ${challenge ? 'checked' : ''}> 挑戰模式：工具箱混入 ${decoyIds.length} 塊用不到的積木</label>
        <p data-program-challenge-note></p>` : ''}
        ${task.freeAssembly && Studio ? `<label class="block-program__challenge"><input type="checkbox" data-block-text ${document.documentElement?.classList?.contains('dark-block-text') ? 'checked' : ''}> 積木字改成黑色，看得更清楚</label>` : ''}
        ${task.freeAssembly ? '</div></details>' : ''}
      </div>
      <p role="status" data-program-feedback></p>
      <textarea data-program-output aria-label="可複製的積木程式試跑紀錄" rows="5" readonly hidden></textarea>
      <div data-program-player hidden></div>
      <div data-program-comparison></div>
      <div data-program-result></div>
      </section>`;
    const script = Studio ? document.createElement('ol') : root.querySelector('[data-program-script]');
    const work = root.querySelector('[data-program-work]');
    root.querySelector('h3').tabIndex = -1;
    const jumpTo = heading => {
      heading.focus({ preventScroll: true });
      if (heading.dispatchEvent(new Event('lessonbookreveal', { bubbles: true, cancelable: true }))) {
        heading.scrollIntoView({ behavior: 'instant', block: 'start' });
      }
    };
    root.querySelector('[data-program-jump="work"]')?.addEventListener('click', () => jumpTo(work.querySelector('h4')));
    root.querySelector('[data-program-jump="palette"]')?.addEventListener('click', () => jumpTo(root.querySelector('[data-program-palette-heading]')));
    root.querySelector('[data-program-jump="test"]')?.addEventListener('click', () => jumpTo(root.querySelector('[data-program-test-heading]')));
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
    // 這組數字和「原組」（目前選的測試資料）差在哪裡。改到和某一組預設資料一樣，就算那一組。
    const fieldLabel = key => task.fields.find(item => item.key === key)?.label ?? inputs.find(field => field.dataset.programValue === key)?.labels[0].textContent.trim();
    const originOf = input => {
      const same = task.cases.findIndex(item => JSON.stringify(item.values) === JSON.stringify(input));
      return same >= 0 ? same : Number(caseSelect.value);
    };
    const changesFrom = (base, input) => inputs.map(field => field.dataset.programValue)
      .filter(key => input[key] !== task.cases[base].values[key])
      .map(key => ({ key, label: fieldLabel(key), from: task.cases[base].values[key], to: input[key] }));
    // 有些課的原組要從實測結果裡選（例如擋得住、又最省的一組）。三組都有結果以前，還不能判斷。
    const caseScores = () => task.cases.slice(0, neededCases).map(item => runs.findLast(entry => entry.passed === true && entry.inputKey === JSON.stringify(item.values))?.score);
    const goodBase = base => {
      if (!task.retestScore) return true;
      const scores = caseScores();
      return !scores.includes(undefined) && Number.isFinite(scores[base]) && scores[base] === Math.min(...scores.filter(Number.isFinite));
    };
    function trialName(input) {
      const base = originOf(input), changes = changesFrom(base, input), { name } = task.cases[base];
      if (!changes.length) return name;
      if (changes.length === 1 && !goodBase(base)) return `自訂試跑（原組「${name}」，只改了${changes[0].label}）`;
      return changes.length === 1 ? `自訂重測（原組「${name}」，只改了${changes[0].label}）` : `自訂試跑（原組「${name}」，一次改了 ${changes.length} 個數字）`;
    }
    // 每一欄都寫出來：改過的寫「原值 → 新值」，沒改的寫「維持」。
    function trialValues(input) {
      const changes = changesFrom(originOf(input), input);
      return inputs.map(field => {
        const key = field.dataset.programValue, change = changes.find(item => item.key === key);
        return `${fieldLabel(key)}：${change ? `${change.from} → ${change.to}` : changes.length ? `維持 ${input[key]}` : input[key]}`;
      });
    }
    // 舊紀錄沒有記原組，由第一行的組名找回來。
    const baseOf = entry => Number.isInteger(entry.base) && task.cases[entry.base] ? entry.base
      : task.cases.findIndex(item => item.name === entry.text.split('\n')[0]);
    // 這組數字用現在的程式、現在的原組跑過了沒有。
    const triedFrom = (base, input) => runs.some(entry => entry.key === runKey(input) && baseOf(entry) === base);
    // 只改一個數字、程式判斷也正確，才算一次重測。
    const isRetest = entry => {
      if (entry.passed !== true || typeof entry.inputKey !== 'string' || (task.retestScore && entry.retest !== true)) return false;
      const base = baseOf(entry), input = JSON.parse(entry.inputKey);
      return base >= 0 && !task.cases.some(item => JSON.stringify(item.values) === entry.inputKey) && changesFrom(base, input).length === 1;
    };
    let chosenBase = ''; // 學生自己選過的原組；選了以後，下一步才是改數字。
    const runKey = input => JSON.stringify([program, input, ...(branch ? [branchChoices] : []),
      ...(operandSlots.length ? [operands] : []), ...(Studio ? [program.map(id => slots[id])] : []), ...(task.freeAssembly ? [program.map(id => parents[id] || '')] : [])]);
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
        ...(coachOff ? { coachOff } : {}),
        ...(challenge ? { challenge } : {}),
        ...(branch ? { branchChoices: [...branchChoices] } : {}),
        ...(operandSlots.length ? { operands: [...operands] } : {}),
        ...(task.freeAssembly ? { parents: { ...parents } } : {}),
        ...(studio ? { slots: { ...slots }, workspace: studio.save() } : {}),
        fields: Object.fromEntries(inputs.map(input => [input.dataset.programValue, input.value]))
      });
    }

    // 復原：每次修改前的樣子都留著，最多 30 步。
    const snapshot = () => ({ program: [...program], parents: { ...parents }, branchChoices: [...branchChoices], operands: [...operands] });
    const history = [];
    let committed = snapshot();
    function commit() {
      if (studio) return;
      const next = snapshot();
      if (JSON.stringify(next) === JSON.stringify(committed)) return;
      history.push(committed);
      if (history.length > 30) history.shift();
      committed = next;
    }
    function forgetHistory() {
      history.length = 0;
      committed = snapshot();
    }
    function undo() {
      if (studio) { studio.undo(); return; }
      const previous = history.pop();
      if (!previous) return;
      program.splice(0, program.length, ...previous.program);
      for (const id of Object.keys(parents)) delete parents[id];
      Object.assign(parents, previous.parents);
      branchChoices.splice(0, branchChoices.length, ...previous.branchChoices);
      operands.splice(0, operands.length, ...previous.operands);
      committed = snapshot();
      invalidate('已復原上一個動作。');
      saveDraft();
      render();
    }

    // 工作檯：電腦三欄並排，手機用分頁。版面切換與 CSS 使用相同條件。
    const media = query => window.matchMedia?.(query)?.matches === true;
    const inBook = () => Boolean(task.freeAssembly && root.closest?.('.lesson-book'));
    const wideBench = () => inBook() && media('(min-width: 1000px) and (min-height: 600px)');
    const narrowBench = () => inBook() && media('(max-width: 999px) and (min-height: 480px)');
    function setView(view) {
      root.setAttribute?.('data-program-view', view);
      studio?.setWatching(view === 'step');
      for (const tab of root.querySelectorAll('[data-program-tab]')) {
        tab.setAttribute('aria-pressed', String(tab.dataset.programTab === (view === 'build' ? 'build' : 'result')));
      }
    }
    if (task.freeAssembly) {
      root.setAttribute?.('data-program-bench', '');
      setView('build');
      // 課程的「下一步」指到收起或捲出範圍的位置時，先切到那一欄再捲過去。
      root.addEventListener('lessonbookreveal', event => {
        if (!wideBench() && !narrowBench()) return;
        const panel = event.target.closest('[data-program-panel]');
        if (!panel) return;
        if (narrowBench() && root.getAttribute('data-program-view') !== 'step') setView(panel.dataset.programPanel);
        if (document.activeElement !== event.target) event.target.focus?.({ preventScroll: true });
        const box = event.target.getBoundingClientRect();
        const frame = panel.getBoundingClientRect();
        if (box.top < frame.top || box.bottom > frame.bottom) panel.scrollTop += box.top - frame.top - 12;
      });
    }

    // 一步一步跑：重播同一次執行的紀錄，不會重新計算，所以隨機題也和結果一致。
    const playerBox = root.querySelector('[data-program-player]');
    let player = null;
    let playTimer = 0;
    function markRow(name, id) {
      if (Studio) { studio?.mark(name === 'data-running' ? 'is-running' : 'is-error', id); return null; }
      for (const row of script.querySelectorAll?.(`[${name}]`) || []) row.removeAttribute(name);
      const row = id === undefined ? null : script.querySelector(`[data-program-row="${program.indexOf(id)}"]`);
      row?.setAttribute(name, '');
      return row;
    }
    function stopPlayer() {
      stopRun();
      if (!player) return;
      clearTimeout(playTimer);
      player = null;
      root.removeAttribute('data-program-stepping');
      playerBox.hidden = true;
      playerBox.replaceChildren();
      markRow('data-running');
      if (root.getAttribute('data-program-view') === 'step') setView('result');
    }
    function describeFrame({ id, phase, round }) {
      const name = textLabel(valueLabel(id, operands));
      if (phase === 'error' || phase === 'final' && result.error) return `停在「[[${name}]]」。${result.error}`;
      if (phase === 'final') return '中間的步驟太多，直接跳到執行完的結果。';
      if (phase === 'call') return `呼叫「[[${name.replace(/^呼叫 /, '')}]]」，接著執行它的定義。`;
      if (phase === 'extra') return `「[[${name}]]」對結果沒有幫助。`;
      const repeats = /重複|逐對/.test(name);
      if (phase === 'round') return repeats ? `「[[${name}]]」：第 [[${round}]] 輪` : `「[[${name}]]」：條件成立，執行裡面的積木`;
      if (phase === 'skip') return repeats ? `「[[${name}]]」：不需要重複` : `「[[${name}]]」：條件不成立，跳過裡面的積木`;
      if (phase === 'end') return `「[[${name}]]」：${repeats ? '重複結束' : '完成'}`;
      return `執行「[[${name}]]」`;
    }
    // 舞台、說話泡泡與清單監看。每課只出現用得到的部分。
    // 舞台大小先依參考圖形決定，同一課每次執行的比例都一樣，才比得出長短。
    const references = Studio ? task.cases.map(({ values }) => execute(task, task.goal, values, task.variables, branch?.solution,
      undefined, task.goalParents, undefined, Studio.solution(task, values)).points || []) : [];
    const hasSprite = references.some(points => points.length);
    const baseView = task.view || boundsOf(references.flat());
    function sceneMarkup(frames, index) {
      const frame = frames[index];
      const last = index === frames.length - 1;
      const said = frames.slice(0, index + 1).findLast?.(({ id, text }) => text && task.blocks[id]?.view[0] === 'looks')?.text;
      frames.view ??= hasSprite ? stageView(baseView, frames, result?.marker) : null;
      return `${frames.view ? stageMarkup(frames.view, frame, result, last) : ''}
        ${frame.picture ? pictureMarkup(frame.picture) : ''}
        ${(frame.lists || []).map(({ name, items, focus, tone }) => `<div class="block-program__list${tone ? ' is-' + tone : ''}">
          <p><strong>${escape(name)}</strong> <small>長度 ${items.length}</small></p>
          <ol role="list">${items.map((item, position) => `<li${focus.includes(position) ? ' class="is-focus"' : ''}><small>${position + 1}</small>${escape(item)}</li>`).join('') || '<li class="is-empty">空的</li>'}</ol></div>`).join('')}
        ${said ? `<p class="block-program__bubble">${escape(said)}</p>` : ''}`;
    }
    const listNames = frame => new Set((frame.lists || []).map(({ name }) => name));
    function watchMarkup(frames, index) {
      const frame = frames[index], before = frames[index - 1], shown = listNames(frame);
      return (task.watch || []).map(([name], slot) => {
        if (shown.has(name)) return '';
        const value = frame.watch[slot];
        const changed = value !== before?.watch[slot] && value !== undefined;
        return `<li${changed ? ' class="is-changed"' : ''}><span>${escape(name)}</span><strong>${value === undefined ? '—' : escape(value)}</strong></li>`;
      }).join('');
    }

    // 還沒執行時，舞台就先擺好：角色在起點，清單是目前的測試資料。
    function showIdle() {
      if (!studio || result) return;
      const input = currentInput(), state = { input, rows: [] };
      const lists = (task.scene?.(state) || []).filter(([, items]) => Array.isArray(items)).map(([name, items]) => ({ name, items, focus: [], tone: '' }));
      const frames = [{ points: 0, lists, watch: [], ...(task.picture ? { picture: task.picture(state) } : {}) }];
      if (!hasSprite && !lists.length && !task.picture) return;
      stage.innerHTML = `<div class="block-program__scene" data-program-idle>${sceneMarkup(frames, 0)}</div>`;
    }

    // 按「執行本組」時，照著剛才的紀錄演一遍：積木發亮，角色與資料跟著動。結果已經算好，隨時可以打斷。
    let runTimer = 0;
    function stopRun() {
      if (!runTimer) return;
      clearTimeout(runTimer);
      runTimer = 0;
      stage.removeAttribute('data-playing');
      root.removeAttribute('data-program-playing');
      stage.querySelector('[data-program-scene]')?.style.removeProperty('min-height');
      studio?.clearMark('is-glowing');
    }
    function playRun(animate) {
      const box = stage.querySelector('[data-program-scene]');
      if (!box?.querySelector || !result.trace?.length) return;
      // 第一格是執行前的樣子，只放一塊積木時也看得到角色從起點出發。
      const frames = hasSprite ? [{ points: 0, watch: [] }, ...result.trace] : result.trace;
      const draw = index => {
        box.querySelector('[data-scene-view]').innerHTML = sceneMarkup(frames, index);
        box.querySelector('[data-scene-watch]').innerHTML = watchMarkup(frames, index);
      };
      const end = frames.length - 1;
      draw(end);
      if (!animate || end < 1 || media('(prefers-reduced-motion: reduce)')) return;
      stage.setAttribute('data-playing', '');
      root.setAttribute('data-program-playing', ''); // 演完才顯示通過或未達標。
      box.style.minHeight = `${box.offsetHeight}px`; // 播放時高度不變，畫面才不會跳動。
      const panel = stage.closest('[data-program-panel]'), view = panel.getBoundingClientRect();
      const hidden = box.getBoundingClientRect().bottom - view.bottom + 10;
      if (hidden > 0) panel.scrollTop += Math.max(0, Math.min(hidden, feedback.getBoundingClientRect().top - view.top - 8));
      const pace = frames.length < 5 ? 600 : Math.max(24, Math.min(420, 3600 / frames.length));
      const next = index => {
        draw(index);
        studio?.mark('is-glowing', frames[index].id, { quietly: true });
        const wait = task.tempo ? task.tempo[frames[index].id] || task.tempo.other : pace;
        runTimer = setTimeout(() => { if (index < end) next(index + 1); else stopRun(); }, wait);
      };
      next(0);
    }

    function showFrame(index) {
      const { frames } = player;
      player.index = Math.max(0, Math.min(frames.length - 1, index));
      const frame = frames[player.index];
      const last = player.index === frames.length - 1;
      playerBox.querySelector('[data-step-count]').textContent = `第 ${player.index + 1}／${frames.length} 步${last ? '（結束）' : ''}`;
      playerBox.querySelector('[data-step-text]').innerHTML = instruction(describeFrame(frame));
      playerBox.querySelector('[data-step-watch]').innerHTML = watchMarkup(frames, player.index);
      const rows = result.rows.slice(0, frame.rows);
      playerBox.querySelector('[data-step-output]').innerHTML = `<div class="block-program__scene">${sceneMarkup(frames, player.index)}</div>
        ${rows.length ? `<div class="block-program__table"><table><thead><tr>${task.columns.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
          <tbody>${rows.slice(-4).map(row => `<tr>${row.map(value => `<td>${escape(value)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}
        ${frame.text && !playerBox.querySelector('.block-program__bubble') && task.blocks[frame.id]?.view[0] !== 'looks' ? `<p>${escape(frame.text)}</p>` : ''}
        ${last && result.trace.cut ? '<p>步驟太多，只顯示前面的部分。</p>' : ''}`;
      playerBox.querySelector('[data-step-move="-1"]').disabled = player.index === 0;
      playerBox.querySelector('[data-step-move="1"]').disabled = last;
      playerBox.querySelector('[data-step-play]').textContent = player.playing ? '暫停' : last ? '從頭播放' : '自動播放';
      const row = markRow('data-running', frame.id);
      const panel = work;
      if (row && (wideBench() || narrowBench())) {
        const box = row.getBoundingClientRect();
        const area = panel.getBoundingClientRect();
        if (box.top < area.top + 8 || box.top > area.bottom - 60) panel.scrollTop += box.top - area.top - area.height / 3;
      }
    }
    function playNext() {
      clearTimeout(playTimer);
      if (!player?.playing) return;
      if (player.index >= player.frames.length - 1) {
        player.playing = false;
        showFrame(player.index);
        return;
      }
      showFrame(player.index + 1);
      // 步驟多時加快，整段大約不超過一分鐘。
      playTimer = setTimeout(playNext, Math.max(60, Math.min(900, 60000 / player.frames.length)));
    }
    function startPlayer() {
      const frames = result?.trace;
      if (!frames?.length) return false;
      stopPlayer();
      player = { frames, index: 0, playing: false };
      root.setAttribute('data-program-stepping', '');
      playerBox.hidden = false;
      playerBox.innerHTML = `<p class="block-program__step-head"><strong data-step-count></strong> <button type="button" data-step-close>結束逐步執行</button></p>
        <div class="block-program__actions">
          <button type="button" data-step-move="-1">上一步</button>
          <button type="button" data-step-move="1">下一步</button>
          <button type="button" data-step-play>自動播放</button>
        </div>
        <p data-step-text role="status"></p>
        <ul class="block-program__watch" data-step-watch role="list" aria-label="目前的資料"></ul>
        <div data-step-output></div>`;
      if (narrowBench()) setView('step');
      showFrame(0);
      playerBox.querySelector('[data-step-move="1"]').focus({ preventScroll: true });
      return true;
    }

    const recordedInputs = passedOnly => new Set(runs.filter(entry =>
      !passedOnly || (entry.passed === true && typeof entry.inputKey === 'string'))
      .map(entry => typeof entry.inputKey === 'string' ? entry.inputKey : entry.key));
    const allReports = () => runs.map(({ text }, index) => `試跑 ${index + 1}\n${text}`).join('\n\n');

    // 要交的試跑紀錄：指定的每一組資料都要各通過一次，同一組重跑不重複計算；有重測的再加一筆「只改一個數字」。
    const dataNames = keys => keys.map(item => `「${item.name}」`).join('、');
    function records() {
      const passed = recordedInputs(true);
      if (!neededCases) {
        const count = compareEdits ? runs.length : recordedInputs(requiredRuns).size;
        return { count: Math.min(count, runTarget), total: runTarget, missing: [] };
      }
      const wanted = task.cases.slice(0, neededCases);
      const keys = wanted.map(item => JSON.stringify(item.values));
      const missing = wanted.filter((_, index) => !passed.has(keys[index]));
      const again = retest && runs.some(isRetest);
      return { count: neededCases - missing.length + (again ? 1 : 0), total: neededCases + (retest ? 1 : 0), missing, needsRetest: retest && !again };
    }
    // 每一組要交的資料，留最新通過的那一筆；重測也是。
    const isNeeded = entry => neededCases > 0 && entry.passed === true && (retest && isRetest(entry)
      ? runs.findLast(isRetest) === entry
      : task.cases.slice(0, neededCases).some(item => JSON.stringify(item.values) === entry.inputKey) && runs.findLast(item => item.passed === true && item.inputKey === entry.inputKey) === entry);
    // 程式比對通過、紀錄收齊、也複製過，這一步才算完成。
    function updateHandIn() {
      if (!handIn) return;
      const { count, total } = records();
      root.toggleAttribute('data-program-handed', root.hasAttribute?.('data-program-passed') === true && count >= total && copiedReport !== '' && copiedReport === allReports());
    }

    function showRunCount() {
      copyAll.disabled = runs.length === 0;
      copyAll.textContent = runs.length ? `複製試跑紀錄（${runs.length} 筆）` : '複製試跑紀錄';
      const count = recordedInputs(true).size;
      if (root.getAttribute?.('data-program-successful-runs') !== String(count)) root.setAttribute?.('data-program-successful-runs', String(count));
      if (requiredRuns === 2) root.toggleAttribute('data-program-two-runs', count >= 2);
      root.toggleAttribute('data-program-three-runs', count >= 3);
      const failed = runs.findIndex(entry => entry.passed === false);
      root.toggleAttribute('data-program-recovered', failed >= 0 && runs.slice(failed).some(entry => entry.passed === true));
    }

    let coachOff = draft?.coachOff === true;
    const coachPanel = task.coach ? root.querySelector('[data-program-coach-panel]') : null;
    // 跟我做：一次只亮一個動作。目前步驟由積木與執行狀態推得，重新整理也能接續。
    function coachStage() {
      if (!coachPanel || coachOff || root.hasAttribute?.('data-program-passed')) return null;
      const { order } = task.coach;
      const missing = order.find(id => !program.includes(id));
      if (missing && studio?.model.loose.includes(missing)) return ['loose', '', order.length];
      if (missing) return [missing, `[data-program-add="${missing}"]`, order.indexOf(missing) + 1];
      if (order.some((id, index) => program[index] !== id)) return ['order', '[data-program-pick]', order.length];
      return result?.passed || runs.some(entry => entry.passed && entry.key === runKey(currentInput()))
        ? ['compare', '[data-program-compare]', order.length + 2] : ['run', '[data-program-run]', order.length + 1];
    }
    // 找出目前離完成最近的一步，分三層說明：先想方向，再看是哪一類積木，最後看要檢查哪裡。
    // 每一層都用問句引導，不直接說出缺哪一塊、該接在哪一塊下面。
    const blockName = id => studio ? (program.includes(id) ? studio.text(id) : studio.initialText(id)) : textLabel(task.blocks[id].view[2].replaceAll('{□}', '□'));
    const kindName = id => task.blocks[id].view[0] === 'custom' ? '函式' : categories[task.blocks[id].view[0]] || '其他';
    const PASSED = '這組資料已經通過。接著依畫面的「下一步」繼續。';
    function nextRepair() {
      const parentOf = id => parents[id] || undefined;
      const goalParent = id => task.goalParents?.[id];
      const ids = task.goal.filter(id => !task.blocks[id].define);
      const siblingsOf = id => ids.filter(item => goalParent(item) === goalParent(id));
      const beforeOf = id => siblingsOf(id).slice(0, siblingsOf(id).indexOf(id)).filter(item => program.includes(item)).at(-1);
      const loose = studio?.model.loose || [], looseCount = studio?.model.looseCount || 0;
      // 畫布上用紫框標出積木；沒有畫布時改標程式區裡的那一塊。
      const show = id => studio ? { block: id } : { selector: `[data-program-pick="${program.indexOf(id)}"]` };
      const seen = id => studio ? `看紫框的「${blockName(id)}」` : `看「${blockName(id)}」`;
      const containers = ids.some(id => goalParent(id) && !task.blocks[goalParent(id)].define);
      const home = id => {
        const parent = goalParent(id);
        if (parent && task.blocks[parent].define) return `「${blockName(id)}」是[[哪一個「定義」]]負責的工作？把它接到那一區。`;
        if (parent) return `「${blockName(id)}」要放在[[另一塊積木的裡面]]，不是接在下面。想想是哪一塊。`;
        return containers ? `「${blockName(id)}」不用放進別的積木裡面，它在[[最外面那一串]]。` : `從綠旗開始唸一遍，唸到哪裡[[需要它]]，「${blockName(id)}」就接在那裡。`;
      };
      const layered = (key, guide, ...steps) => ({ key, guide, steps });

      const missing = ids.find(id => !program.includes(id));
      if (missing && loose.includes(missing)) return layered(`loose:${missing}`, 'edit',
        { text: '旁邊有積木[[還沒接上]]。沒接上的積木不會執行。' },
        { text: `${seen(missing)}：[[什麼事做完以後]]，才輪到它？`, ...show(missing) },
        { text: home(missing), ...show(missing) });
      if (missing) {
        const count = ids.filter(id => !program.includes(id)).length, before = beforeOf(missing), parent = goalParent(missing), kind = kindName(missing);
        const spot = before ? { to: before } : !parent ? { to: null } : task.blocks[parent].define ? { to: parent } : { to: parent, input: 'DO' };
        const place = before || task.blocks[parent]?.define ? '下面' : '裡面', starts = task.blocks[missing].view[1] === 'hat';
        return layered(`missing:${missing}`, 'palette',
          { text: starts ? `還少 ${count} 塊積木。[[什麼事發生時]]，程式要開始執行？` : before ? `還少 ${count} 塊積木。做完「${blockName(before)}」以後，[[接著要做什麼]]？`
            : !parent ? `還少 ${count} 塊積木。按下綠旗以後，[[第一件事要做什麼]]？`
              : task.blocks[parent].define ? `還少 ${count} 塊積木。「${blockName(parent)}」這一區，[[第一件事要做什麼]]？`
                : `還少 ${count} 塊積木。「${blockName(parent)}」裡面，[[第一件事要做什麼]]？` },
          { text: `需要的是[[「${kind}」類]]的積木。到工具箱那一類，一塊一塊讀讀看。`, shelf: task.blocks[missing].view[0], browse: true },
          { text: starts ? '還少[[開始的積木]]。哪一塊能讓程式開始執行？'
            : before || parent ? `${studio ? '看綠框那一塊' : `看「${blockName(before || parent)}」`}：它的[[${place}]]少了一塊「${kind}」類的積木。哪一塊做的事和目標一樣？`
              : `${studio ? '看綠框：綠旗的[[下面]]' : '程式區的[[最上面]]'}少了一塊「${kind}」類的積木。哪一塊做的事和目標一樣？`,
            ...(studio ? { shelf: task.blocks[missing].view[0], browse: true, ...(starts ? {} : spot) } : { zone: parent || '' }) });
      }
      const extra = program.find(id => task.blocks[id].decoy);
      if (extra) return layered(`extra:${extra}`, 'edit',
        { text: '有一塊積木[[用不到]]。再讀一次目標，哪一塊做的事沒有要求？' },
        { text: `用不到的是一塊[[「${kindName(extra)}」類]]的積木。` },
        { text: `${seen(extra)}：目標[[有要你做這件事嗎]]？沒有的話，${studio ? '拖回工具箱就會刪除' : '點它，再按「刪除這塊」'}。`, ...show(extra) });
      const misplaced = ids.find(id => parentOf(id) !== goalParent(id));
      if (misplaced) return layered(`place:${misplaced}`, 'edit',
        { text: '有一塊積木的[[位置不對]]。從綠旗開始一塊一塊唸，再和流程圖比一比。' },
        { text: `${seen(misplaced)}：放在現在的位置，它會[[在什麼時候做]]？做幾次？`, ...show(misplaced) },
        { text: home(misplaced), ...show(misplaced) });
      if (!studio) {
        const emptySlot = operands.findIndex((value, slot) => value === null && slotIsPlaced(slot));
        if (emptySlot >= 0) return { text: `「[[${operandSlots[emptySlot][1]}]]」的空格還沒填。`, selector: `[data-program-operand-slot="${emptySlot}"]` };
      }
      // 空格和選單：先說有一格不對，再指出是哪一塊，最後才問那一格要想的問題。
      const slotRepair = problem => layered(`slot:${problem.id}.${problem.name}:${problem.blank}`, 'values',
        { text: problem.blank ? '積木都有了，還有一格[[沒有填]]。' : '積木都有了，但是有一格的[[內容不對]]。' },
        { text: `${seen(problem.id)}：把每一格都[[唸出來]]，意思通順嗎？`, block: problem.id },
        { text: `看紫框的${problem.menu ? '選單' : problem.blank ? '空格' : '格子'}：${problem.question}`, block: problem.id, cell: problem.menu ? undefined : problem.name,
          shelf: /「運算」|角形積木|圓形積木/.test(problem.question) ? 'operator' : undefined });
      const blank = studio && Studio.checkSlots(task, program, slots, currentInput(), true);
      if (blank) return slotRepair(blank);
      if (branch) {
        const outcomes = studio ? Studio.branchAnswer(task, slots).outcomes : branch.solution;
        const wrong = outcomes.findIndex((choice, slot) => branchChoices[slot] !== choice);
        const spot = studio ? { block: branch.id } : { selector: `[data-program-branch-slot="${wrong}"]` };
        if (wrong >= 0) return layered(`branch:${wrong}:${Boolean(branchChoices[wrong])}`, 'values',
          { text: branchChoices[wrong] ? '條件放好了，但是[[兩種結果]]和目標不一樣。' : '條件放好了，但是[[還有一種結果]]沒有放。' },
          { text: `先想一組會成立的數字，再想一組不成立的。它們各會[[走到哪一邊]]？`, ...spot },
          { text: `看「[[${branchNames[wrong]}]]」${branchChoices[wrong] ? '' : '，現在是空的'}：條件${wrong ? '不' : ''}成立時，應該出現哪個結果？`, ...spot });
      }
      const passed = result?.passed || hasPassedHere();
      if (!studio && passed) return { text: PASSED };
      if (checked !== true) {
        for (const id of ids) {
          const siblings = siblingsOf(id), actual = program.filter(item => siblings.includes(item));
          const index = siblings.findIndex((item, position) => actual[position] !== item);
          if (index >= 0 && !passed) return layered(`order:${siblings[index]}`, 'edit',
            { text: '積木都有了，但是[[先後順序]]不對。從綠旗開始唸一遍，再和流程圖比一比。' },
            { text: `${seen(siblings[index])}：輪到它之前，[[別的積木已經用到它的結果]]了嗎？`, ...show(siblings[index]) },
            { text: `「${blockName(siblings[index])}」要[[早一點做]]。往上找找，它應該在哪一塊之前？`, ...show(siblings[index]) });
        }
        const wrong = studio && Studio.checkSlots(task, program, slots, currentInput());
        // 條件和算式有很多種寫法：這組資料已經通過，就先讓學生去比對。
        const flipped = branch && wrong?.id === branch.id && Studio.branchAnswer(task, slots).flipped;
        if (wrong && !flipped && !(wrong.expression && result?.passed && checked === undefined)) return slotRepair(wrong);
      }
      if (passed || checked === true) return { text: PASSED };
      if (!studio && operandSlots.length && result) return { text: `積木都放對了。請檢查空格裡的數值：${operandSlots.map(([, name]) => `[[${name}]]`).join('、')}。` };
      return { text: looseCount ? '主要的積木都放對了。旁邊沒接上的積木不會執行。按「[[執行本組]]」看看結果。' : '積木都放對了。按「[[執行本組]]」看看結果。', selector: '[data-program-run]' };
    }
    let hintKey = '', hintLayer = 0; // 同一個問題再按一次，才說下一層
    const hasPassedHere = () => runs.some(entry => entry.passed && entry.key === runKey(currentInput()));
    let guiding = false; // 底部小助手正在轉述提示。
    function clearHint() {
      const text = root.querySelector('[data-program-hint-text]');
      if (!text) return;
      if (text.textContent) text.textContent = '';
      for (const element of root.querySelectorAll('[data-hint-target]')) element.removeAttribute('data-hint-target');
      root.querySelector('[data-program-hint]').textContent = '給我一個提示';
      studio?.unguide();
      if (guiding) { guiding = false; nextHint.removeAttribute('data-focus'); updateGuide(); }
    }
    function showHint() {
      studio?.flush();
      clearHint();
      const { key = '', guide, steps, ...only } = nextRepair();
      hintLayer = steps && key === hintKey ? Math.min(hintLayer + 1, steps.length - 1) : 0;
      hintKey = key;
      const { text, selector, zone, block, to, input, cell, shelf, browse } = steps ? steps[hintLayer] : only;
      if (studio && (block || browse) && narrowBench()) setView('build');
      // 先切到這塊積木該去的區域，學生直接點選就會放對地方。
      if (zone !== undefined && zone !== insertionTarget) {
        insertionTarget = zone;
        render();
      }
      const message = root.querySelector('[data-program-hint-text]');
      // 提示自己標好了要想的那一句，不另外標數字和名稱。
      const markup = steps ? `<b class="block-program__layer">提示 ${hintLayer + 1}／${steps.length}</b> ${window.CourseScenarios?.formatPrompt?.(text) ?? instruction(text)}` : instruction(text);
      message.innerHTML = markup;
      if (steps) root.querySelector('[data-program-hint]').textContent = hintLayer < steps.length - 1 ? '再多一點提示' : '再看一次提示';
      // 底部的小助手跟著說同一件事，不讓兩邊的指示互相矛盾。
      if (studio && (steps || selector)) {
        guiding = true;
        nextHint.innerHTML = markup;
        if (steps) nextHint.setAttribute('data-focus', text);
        root.setAttribute?.('data-program-guide', guide || 'run');
      }
      // 文字先寫好，畫布的高度定了才取景。
      if (studio && (block || browse)) studio.guide(block, { to, input, cell, shelf, browse });
      const target = selector && root.querySelector(selector);
      target?.setAttribute('data-hint-target', '');
      if (target && (wideBench() || narrowBench())) target.scrollIntoView({ behavior: 'instant', block: 'nearest', inline: 'center' });
    }
    function updateCoach() {
      if (!coachPanel) return;
      const stage = coachStage();
      root.toggleAttribute('data-program-coaching', Boolean(stage));
      coachPanel.hidden = !stage;
      for (const element of root.querySelectorAll('[data-coach-target]')) element.removeAttribute('data-coach-target');
      if (!stage) return;
      const [name, selector, number] = stage;
      const text = root.querySelector('[data-program-coach-text]');
      const markup = instruction(task.coach.steps[name]);
      if (text.innerHTML !== markup) text.innerHTML = markup;
      root.querySelector('[data-program-coach-count]').textContent = `${number}／${task.coach.order.length + 2}`;
      // 底部的「下一步」與小助手跟著同一個指示走，不另給一套說法。
      if (nextHint.innerHTML !== markup) nextHint.innerHTML = markup;
      root.setAttribute?.('data-program-guide', { order: 'edit', run: 'run', compare: 'compare' }[name] || 'palette');
      if (studio) studio.mark('is-hinted', name === 'loose' ? task.coach.order.at(-1) : task.coach.order.includes(name) ? name : undefined, { toolbox: name !== 'loose' });
      if (selector) for (const element of root.querySelectorAll(selector)) element.setAttribute('data-coach-target', '');
    }

    function updateToolbar() {
      updateGuide();
      showEdited();
      updateHandIn();
      updateCoach();
    }

    // 改過數字時，在測試資料下面寫出原組和改了什麼，和複製的紀錄同一套說法。
    function showEdited() {
      const line = task.fields.length ? root.querySelector('[data-program-edited]') : null;
      if (!line) return;
      const input = currentInput(), valid = inputs.every(field => Number.isFinite(field.valueAsNumber));
      const edited = valid && changesFrom(originOf(input), input).length > 0;
      line.hidden = !edited;
      if (edited) {
        // 還沒執行，只寫改了什麼；執行後才和紀錄用同一個標題（自訂重測或自訂試跑）。
        const base = originOf(input), changes = changesFrom(base, input);
        const title = triedFrom(base, input) ? trialName(input)
          : `這次的設定（原組「${task.cases[base].name}」，${changes.length === 1 ? `只改了${changes[0].label}` : `一次改了 ${changes.length} 個數字`}）`;
        line.textContent = [title, ...trialValues(input)].join('｜');
      } else line.textContent = '';
      root.querySelector('[data-program-restore]').hidden = inputs.every(field => field.valueAsNumber === selected().values[field.dataset.programValue]);
    }

    function updateGuide() {
      if (task.freeAssembly) root.toggleAttribute('data-program-trial', hasCurrentTrial());
      const show = (message, button, guidance = button || '') => {
        if (nextHint.textContent !== plainInstruction(message)) {
          nextHint.textContent = plainInstruction(message);
          if (window.CourseScenarios?.formatInstruction) nextHint.innerHTML = instruction(message);
        }
        toolbar.className = `block-program__actions${button ? ' is-' + button : ''}`;
        if (root.getAttribute?.('data-program-guide') !== guidance) root.setAttribute?.('data-program-guide', guidance);
        const more = task.freeAssembly && button?.startsWith?.('copy') ? root.querySelector('[data-program-more]') : null;
        if (more) more.open = true;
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
      if (studio?.model.loose.length) return show('有積木還沒接上。把它拖到綠旗那一串接好，才會執行。', null, 'edit');
      if (Studio && Studio.checkSlots(task, program, slots, currentInput(), true)) {
        return show('把積木上空白的格子填好：圓形放變數或數字，六角形放條件。', null, 'values');
      }
      if (branch && program.includes(branch.id) && branchChoices.includes(null)) {
        return show('把兩塊「分支結果」積木分別放入「那麼」和「否則」。', null, 'branches');
      }
      if (checked === false) return show('看下方的比對結果，修正積木後再檢查。', null, 'edit');
      if (result && !result.passed && checked !== true) return show('看下方結果，調整積木或測試資料，再按「執行本組」重試。', 'run', 'edit');
      const { count, total, missing: missingCases, needsRetest } = records();
      if (!compareCases && count >= runTarget) return show('兩個圖形都試畫成功。接著比較它們的總轉角。');
      const input = currentInput();
      const inputKey = JSON.stringify(input);
      const triedHere = runs.some(entry => entry.key === runKey(input));
      const alreadyTried = compareEdits ? triedHere : recordedInputs(requiredRuns || neededCases).has(inputKey);
      const needsExample = checked === undefined && !triedHere;
      if (!compareFirst && neededCases && count < total) {
        const progress = `（收件紀錄 ${count}／${total}${missingCases.length ? `，還缺${dataNames(missingCases)}` : '，還缺一筆重測'}）`;
        if (missingCases.length) {
          return missingCases.some(item => JSON.stringify(item.values) === inputKey)
            ? show(`按「執行本組」看結果${progress}。`, 'run')
            : missingCases.includes(selected())
              ? show(`先把數字改回原組「${selected().name}」，再按「執行本組」${progress}。`, null, 'restore')
              : show(`測試資料換成「${missingCases[0].name}」，再按「執行本組」${progress}。`, 'run', 'cases');
        }
        const { name } = selected(), changes = changesFrom(Number(caseSelect.value), input);
        if (!changes.length && task.retestHint && chosenBase !== name) return show(`${task.retestHint}。用「測試資料」選一組當原組（現在是「${name}」），再只改一個數字重測${progress}。`, null, 'base');
        if (!changes.length) return show(`選一組當原組（現在是「${name}」），只改一個數字，再按「執行本組」重測${progress}。`, null, 'fields');
        if (changes.length > 1) return show(`這次改了 ${changes.length} 個數字，看不出是哪一個造成的。只留一個不同，其他改回原組「${name}」的數字${progress}。`, null, 'fields');
        const same = task.cases.find(item => JSON.stringify(item.values) === inputKey);
        if (same) return show(`這樣和「${same.name}」一樣，不算重測。換成別的數字${progress}。`, null, 'fields');
        // 原組選得對不對，執行以後才說。執行前三組的提示、按鈕都一樣，不能靠畫面猜出答案。
        const base = Number(caseSelect.value);
        if (triedFrom(base, input) && !goodBase(base)) return show(`原組「${name}」${caseScores()[base] === null ? task.retestMiss : task.retestMore}，重選一組當原組${progress}。`, null, 'base');
        return show(`按「執行本組」重測${progress}。`, 'run');
      }
      const needsMore = count < total && (checked !== true || total > 1 || handIn);
      if (!compareFirst && (needsMore || needsExample)) {
        const progress = total > 1 ? `（${count}／${total}${requiredRuns ? ' 組通過' : ' 次已記錄'}）` : '';
        const repeat = needsMore && alreadyTried ? `先${change}，再` : '';
        return show(`${repeat}按「執行本組」看結果${progress}。`, 'run',
          repeat ? (compareEdits ? 'edit' : 'cases') : 'run');
      }
      if (checked === true && handIn && allReports() !== copiedReport) return show('比對已通過。按「複製試跑紀錄」，馬上貼到作業。', 'copy-all');
      if (checked === true) return show(handIn ? '試跑紀錄已複製。貼到作業後，再按下方的下一步。' : '比對已通過。可按下方的下一步。');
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

    let keepPass = false;
    // 只換測試資料、程式沒改時（sameProgram），比對通過的結果仍然有效。
    function invalidate(message = '', sameProgram = false) {
      clearHint();
      const stillPassed = sameProgram && checked === true;
      if (!keepPass && !stillPassed) root.removeAttribute('data-program-passed');
      stopPlayer();
      markRow('data-error');
      picked = null;
      pickedOutcome = null;
      pickedOperand = null;
      if (!stillPassed) checked = undefined;
      notePlayer.stop();
      result = undefined;
      currentReport = '';
      output.hidden = true;
      stage.replaceChildren();
      showIdle();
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
      if (studio) return studio.text(id);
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

    // 每個區域末端的按鈕：平常用來指定新積木要放哪裡，選了積木時用來搬移。
    function appendButton(parent) {
      const name = parent ? `「${textLabel(valueLabel(parent, operands)).replace(/^定義 /, '')}」裡` : procedures.length ? '主程式' : '最外層';
      const active = picked === null && insertionTarget === parent;
      const label = !task.freeAssembly ? '移到主程式末端' : picked !== null ? `移到這裡（${name}）` : active ? `▶ 新積木會放在${name}` : `改放在${name}`;
      return `<button type="button" data-program-append="${parent}"${active ? ' class="is-target"' : ''} aria-pressed="${active}">${escape(label)}</button>`;
    }

    function render() {
      if (Studio) {
        root.toggleAttribute?.('data-program-started', program.some(id => !task.blocks[id].define));
        updateHistoryButtons();
        showFunctionForm();
        updateCoach();
        return;
      }
      if (insertionTarget && !program.includes(insertionTarget)) insertionTarget = '';
      root.toggleAttribute?.('data-program-started', program.some(id => !task.blocks[id].define));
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
            <li>${appendButton(id)}</li></ol>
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
            <li>${appendButton(item.id)}</li></ol></li>`).join('') +
          `<li class="block-program__definition block-program__main"><h5>主程式｜呼叫與執行</h5><ol data-program-body="">${rows.join('') || '<li>把主程式的積木放在這裡。</li>'}
            <li>${appendButton('')}</li></ol></li>`;
        targetSelect.innerHTML = '<option value="">主程式</option>' + active.map(item => `<option value="${item.id}">定義：${escape(item.name)}</option>`).join('');
        targetSelect.value = active.some(item => item.id === insertionTarget) ? insertionTarget : definitionOwner(task, insertionTarget, parents) || '';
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
        (task.freeAssembly && program.length ? `<li>${appendButton('')}</li>` : '');
      for (const button of root.querySelectorAll('[data-program-add]')) {
        const id = button.dataset.programAdd;
        const missing = missingVariables(task, [id], declared);
        const undefinedCall = task.blocks[id].definition && !program.includes(task.blocks[id].definition);
        button.hidden = Boolean(undefinedCall) || (Boolean(task.blocks[id].decoy) && !challenge);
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
      if (task.freeAssembly) {
        for (const group of root.querySelectorAll('[data-program-category]')) {
          group.hidden = [...group.querySelectorAll('[data-program-add]')].every(button => button.hidden);
        }
        root.toggleAttribute?.('data-program-all-used', task.goal.every(id => program.includes(id)));
        const deleteButton = root.querySelector('[data-program-delete]');
        if (deleteButton) deleteButton.hidden = picked === null;
        const undoButton = root.querySelector('[data-program-undo]');
        if (undoButton) undoButton.disabled = history.length === 0;
      }
      updateCoach();
    }

    function checkVariables() {
      studio?.flush();
      const missing = missingVariables(task, program.length ? program : task.goal, declared);
      if (!missing.length) return true;
      feedback.textContent = declarationMessage(missing);
      return false;
    }

    // 函式的定義會一直在畫布上，所以要看綠旗那一串有沒有積木。
    const ownStart = task.goal.some(id => task.blocks[id].view[1] === 'hat' && !task.blocks[id].define);
    const nothingToRun = () => Boolean(studio) && !(ownStart && !studio.model.looseCount) && !program.some(id => !parents[id] && !task.blocks[id].define);
    function showComparison() {
      if (!checkVariables()) return;
      if (!program.length || nothingToRun()) {
        feedback.textContent = '先加入積木，再比對檢查。';
        return;
      }
      if (task.freeAssembly && !hasCurrentTrial()) {
        feedback.textContent = '請先執行本組，看看目前程式會產生什麼結果。';
        return;
      }
      const { results } = compare(task, program, declared, branchChoices, operands, parents, slots);
      const allPassed = results.every(({ result }) => result.passed);
      checked = allPassed;
      root.toggleAttribute('data-program-passed', allPassed || keepPass);
      if (challenge && allPassed) root.setAttribute('data-program-challenge-passed', '');
      stopPlayer();
      updateChallenge();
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
      if (showInBench(comparison)) return;
      if (!window.LessonRoute?.showProgramResult?.(root, '比對檢查', feedback.textContent, comparison)) {
        window.LessonRoute?.showTask?.(comparison);
      }
    }

    // 工作檯裡結果就在旁邊（手機切到結果頁），不再另開視窗蓋住積木。
    function showInBench(target) {
      const narrow = narrowBench();
      if (!narrow && !wideBench()) return false;
      if (narrow) setView('result');
      const panel = target.closest('[data-program-panel]');
      const top = feedback.getBoundingClientRect().top - panel.getBoundingClientRect().top;
      if (top < 0 || top > panel.clientHeight * .6) panel.scrollTop += top - 60;
      return true;
    }

    function updateChallenge() {
      const box = decoyIds.length ? root.querySelector('[data-program-challenge]') : null;
      if (!box) return;
      const ready = challenge || root.hasAttribute('data-program-passed');
      box.disabled = !ready;
      root.toggleAttribute('data-program-challenge-on', challenge);
      root.querySelector('[data-program-challenge-note]').textContent = !ready ? '通過「比對檢查」後就能開啟。'
        : challenge ? '用不到的積木要留在工具箱。通過紀錄已保留，不會影響進度。' : '想再難一點？開啟後會清空積木，從頭排一次。通過紀錄會保留。';
    }

    function setChallenge(on) {
      if (on) keepPass = keepPass || root.hasAttribute('data-program-passed');
      challenge = on;
      if (studio) {
        if (on) studio.clear();
        studio.setChallenge(on);
        syncStudio();
      }
      const kept = program.filter(id => task.blocks[id].define || (!on && !task.blocks[id].decoy));
      program.splice(0, program.length, ...kept);
      for (const id of Object.keys(parents)) if (!program.includes(id)) delete parents[id];
      if (on) { branchChoices.fill(null); operands.fill(null); }
      insertionTarget = '';
      saveEdit(on ? '挑戰開始！工具箱裡有用不到的積木，選出需要的就好。' : '已關閉挑戰模式。');
      forgetHistory();
      render();
      updateChallenge();
      setView('build');
    }

    function updateHistoryButtons() {
      if (!studio) return;
      root.querySelector('[data-program-undo]').disabled = !studio.canUndo();
      root.querySelector('[data-program-redo]').disabled = !studio.canRedo();
    }
    // 畫布有變動時，把新的排法抄回執行用的資料。
    function syncStudio() {
      const next = studio.model;
      program.splice(0, program.length, ...next.program);
      for (const id of Object.keys(parents)) delete parents[id];
      Object.assign(parents, next.parents);
      branchChoices.splice(0, branchChoices.length, ...next.branchChoices);
      Object.assign(slots, next.slots);
    }

    function saveEdit(message) {
      commit();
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
      const source = event.target.closest('[data-program-add], [data-program-outcome], [data-program-drag], [data-program-branch-slot][draggable="true"], [data-program-operand][draggable="true"], [data-program-number-drag], [data-program-operand-slot][draggable="true"]');
      if (!source || source.disabled || !event.isPrimary || event.pointerType === 'mouse' || event.button !== 0) return;
      const drag = dragFrom(source);
      if (!drag || (drag.id && missingVariables(task, [drag.id], declared).length)) return;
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
        if (drag.index === undefined && drag.slot === undefined) suppressOperandClick = drag.source;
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
      invalidate('', true);
    }

    function unusedNote() {
      if (!task.freeAssembly || challenge) return '';
      const count = task.goal.filter(id => !program.includes(id)).length;
      return count ? `工具箱裡還有 ${count} 塊積木沒用到。` : '';
    }

    function run(stepping = false) {
      if (!checkVariables()) return;
      if (studio) clearHint();
      stopRun();
      if (stepping && result?.trace?.length && startPlayer()) return;
      if (inputs.some(input => !input.reportValidity())) return;
      const input = currentInput();
      stopPlayer();
      const trace = [];
      result = execute(task, program, input, declared, branchChoices, operands, parents, trace, slots);
      result.trace = trace;
      markRow('data-error', result.error ? result.errorBlock : undefined);
      const looseNote = studio?.model.looseCount ? `有 ${studio.model.looseCount} 塊沒接到綠旗下面，不會執行。` : '';
      const extraOnly = result.extra && !result.error;
      // 只放了幾塊也照樣演出來，再說明缺了什麼。
      const tips = studio && !result.error ? [...(result.tips || []), ...(result.pos && !result.points ? ['角色動了，但還沒有「下筆」，所以沒有留下線。'] : []), ...(result.structure ? [result.structure] : [])].join('') : '';
      // 結果對了，但函式裡直接用外面的變數：提醒改用參數，不影響通過。
      const outside = studio && result.passed && (task.procedures || []).length ? Studio.checkSlots(task, program.filter(id => definitionOwner(task, id, parents)), slots, input) : undefined;
      const better = outside ? `還可以更好：「${studio.text(outside.id)}」改用傳進來的參數，函式才能重複使用。` : '';
      const unfinished = studio && !result.error && !result.extra && task.goal.some(id => !program.includes(id));
      const feedbackMessage = nothingToRun() ? '綠旗下面還沒有積木。' + (looseNote || (program.some(id => !task.blocks[id].define) ? '函式要先有「呼叫」積木接在綠旗下面，才會執行。' : '先從工具箱拖一塊接上去。')) : result.error || (extraOnly && '程式裡有用不到的積木。想想拿掉哪一塊，結果也不會變？') || (result.additionCorrect === false ? additionTip :
        result.passed ? '這組測試通過。' + tips + better : unfinished ? `程式跑完了，看看畫面上的結果。${tips}${looseNote}任務還沒完成，可以繼續加積木。` : `結果還未達標。${tips}${looseNote || unusedNote()}${task.debugHint || '請檢查積木與順序。'}`);
      feedback.textContent = plainInstruction(feedbackMessage);
      if (window.CourseScenarios?.formatInstruction) feedback.innerHTML = instruction(feedbackMessage);
      const readSummary = result.inputReads?.length
        ? '依序讀取：' + result.inputReads.map(({ label, value }) => `${label}＝${value}`).join('、') : '';
      stopRun();
      const bubble = !result.error && trace.some(({ id, text }) => text && task.blocks[id]?.view[0] === 'looks');
      stage.innerHTML = `${trace.length ? '<div class="block-program__scene" data-program-scene><div data-scene-view></div><ul class="block-program__watch" data-scene-watch role="list" aria-label="變數監看"></ul></div>' : ''}<p></p>${result.rows.length ?
        `<div class="block-program__table"><table><thead><tr>${task.columns.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
        <tbody>${result.rows.map(row => `<tr>${row.map(value => `<td>${value}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}`;
      // 說話泡泡已經寫出結果時，下面只留讀到的資料，不重複一次。
      const outcome = [readSummary, bubble ? '' : result.text].filter(Boolean).join('｜');
      stage.querySelector('p').textContent = outcome;
      if (window.CourseScenarios?.formatInstruction) stage.querySelector('p').innerHTML = instruction(outcome);
      copy.disabled = !program.length;
      if (program.length) {
        currentReport = [
          trialName(input),
          ...trialValues(input),
          root.querySelector('[data-program-input]').textContent,
          declared.size ? '已建立的變數：' + [...declared].join('、') : '',
          task.loop ? `前 ${task.loop.before.length} 塊執行一次，後續積木重複 ${task.loop.times} 次。` : '',
          ...describeProgram(),
          readSummary,
          summary(result),
          result.passed && task.reportNote ? task.reportNote(input) : '',
          task.columns.join('｜'),
          ...result.rows.map(row => row.join('｜'))
        ].filter(Boolean).join('\n');
        const key = runKey(input);
        const base = originOf(input);
        chosenBase = ''; // 剛才選這組是為了執行，不是選原組。
        const prior = runs.findIndex(entry => entry.key === key && baseOf(entry) === base);
        if (prior >= 0) runs.splice(prior, 1);
        // 標題寫「自訂重測」的才算重測，所以在執行當下就決定。
        runs.push({ key, inputKey: JSON.stringify(input), base, passed: result.passed === true, text: currentReport,
          ...(task.retestScore ? { score: task.retestScore(input, result), retest: goodBase(base) } : {}) });
        // 最多留 8 筆。先丟多試的，要交的那幾筆不能被擠掉。
        if (runs.length > 8) runs.splice(Math.max(0, runs.findIndex(entry => !isNeeded(entry))), 1);
        showRunCount();
        saveDraft();
      }
      if (result.notes?.length && !notePlayer.play(result.notes)) {
        feedback.textContent += ' 此瀏覽器無法播放音符，可查看下方索引表。';
      }
      updateToolbar();
      playRun(false);
      if (stepping && startPlayer()) return;
      if (showInBench(stage)) { playRun(true); return; }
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
      if (button.dataset.programHint !== undefined) { showHint(); return; }
      if (button.dataset.programNumberDrag !== undefined) {
        focusOperand(button.dataset.programNumberDrag, { preventScroll: true });
        return;
      }
      if (programAppend !== undefined) {
        if (picked === null && task.freeAssembly) {
          insertionTarget = programAppend;
          render();
          feedback.textContent = '接下來點選的積木會放在這裡。';
          script.querySelector(`[data-program-append="${programAppend}"]`)?.focus({ preventScroll: true });
        } else if (picked === null) feedback.textContent = '先點選程式區裡要移動的積木。';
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
          clearHint();
          const near = task.freeAssembly ? root.querySelector('[data-program-hint-text]') : null;
          if (near) near.textContent = '已選取。點另一塊可交換，點虛線框可搬過去，再點一次取消。';
        } else if (picked === target) {
          picked = null;
          clearHint();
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
        if (task.freeAssembly) {
          // 目前的區域放不下這塊時，改放主程式，不讓學生卡住。
          const target = canNest(programAdd, insertionTarget || undefined) ? insertionTarget : '';
          if (task.blocks[programAdd].control) insertionTarget = programAdd;
          else insertionTarget = target;
          if (!placeBlock(programAdd, program.length, target || undefined)) {
            insertionTarget = target;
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
      } else if (button.dataset.programTab) {
        if (button.dataset.programTab === 'build') stopPlayer();
        setView(button.dataset.programTab);
      } else if (button.dataset.programAbout !== undefined) {
        const open = root.toggleAttribute('data-about-open');
        button.setAttribute('aria-expanded', String(open));
        button.textContent = open ? '收起說明' : '看說明';
      } else if (button.dataset.programDelete !== undefined) {
        if (picked !== null) removeBlock(picked);
      } else if (button.dataset.programUndo !== undefined) undo();
      else if (button.dataset.programRedo !== undefined) studio?.redo();
      else if (button.dataset.programCenter !== undefined) studio?.center();
      else if (button.dataset.programZoom !== undefined) studio?.zoom(Number(button.dataset.programZoom));
      else if (button.dataset.programStep !== undefined) run(true);
      else if (button.dataset.stepClose !== undefined) {
        stopPlayer();
        root.querySelector('[data-program-step]').focus({ preventScroll: true });
      } else if (button.dataset.stepMove !== undefined) {
        player.playing = false;
        clearTimeout(playTimer);
        showFrame(player.index + Number(button.dataset.stepMove));
      } else if (button.dataset.stepPlay !== undefined) {
        player.playing = !player.playing;
        if (player.playing && player.index === player.frames.length - 1) player.index = -1;
        if (player.playing) playNext();
        else { clearTimeout(playTimer); showFrame(player.index); }
      } else if (button.hasAttribute('data-program-run')) run();
      else if (button.hasAttribute('data-program-compare')) showComparison();
      else if (button.hasAttribute('data-program-reset') && studio) {
        studio.clear();
        syncStudio();
        saveEdit('已清空積木。按「復原」可以救回來。');
      } else if (button.hasAttribute('data-program-reset')) {
        program.forEach(id => delete parents[id]);
        program.splice(0, program.length, ...program.filter(id => task.blocks[id].define));
        branchChoices.fill(null);
        operands.fill(null);
        saveEdit('已清空積木。');
      } else if (button.hasAttribute?.('data-program-restore')) {
        changeCase();
        saveDraft();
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
    // 拖曳後焦點會離開工作檯，所以在整頁收 Ctrl＋Z；只處理目前看得到的這個工作檯。
    if (task.freeAssembly) root.ownerDocument?.addEventListener?.('keydown', event => {
      if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.key.toLowerCase() !== 'z') return;
      if (event.target.matches?.('input, textarea, [contenteditable]') || !root.getClientRects().length || !(studio ? studio.canUndo() : history.length)) return;
      if (studio && event.target.closest?.('[data-program-canvas]') && event.target !== root.querySelector('[data-program-canvas]')) return;
      event.preventDefault();
      undo();
    });
    root.addEventListener('change', event => {
      if (event.target.matches?.('[data-program-challenge]')) setChallenge(event.target.checked);
      else if (event.target.matches?.('[data-program-number-slot]')) { commit(); const button = root.querySelector('[data-program-undo]'); if (button) button.disabled = history.length === 0; }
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
      targetSelect?.addEventListener('change', () => { insertionTarget = targetSelect.value; render(); });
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
        studio?.define(item.id);
        functionName.value = '';
        insertionTarget ||= item.id;
        saveEdit(`已建立函式「${item.name}」。請自行組裝定義內容。`);
        forgetHistory();
        if (task.freeAssembly) render();
        if (remainingFunctions().length) { functionName.focus(); }
        else if (root.getAttribute?.('data-program-guide') === 'palette') jumpTo(root.querySelector('[data-program-palette-heading]'));
      });
      functionForm.addEventListener('input', event => event.target.removeAttribute('aria-invalid'));
    }
    if (variableForm) {
      const field = variableForm.querySelector('[data-program-variable-name]');
      const status = variableForm.querySelector('[data-program-variable-status]');
      const prompt = variableForm.querySelector('[data-program-variable-prompt]');
      const total = missingVariables(task, task.goal, new Set(presetVariables)).length;
      const showDeclarations = (message = '') => {
        const names = declared.size ? [...declared].join('、') : '尚未建立';
        const declarationStatus = (message ? message + ' ' : '') + '已建立的變數：' + names + '。';
        status.textContent = declarationStatus;
        if (window.CourseScenarios?.formatInstruction) status.innerHTML = instruction(declarationStatus);
        const remaining = missingVariables(task, task.goal, declared);
        prompt.innerHTML = remaining.length
          ? instruction(`輸入 [[${remaining[0]}]]（${total - remaining.length + 1}／${total}），再按「新增變數」。${presetVariables.length ? `其他 ${presetVariables.length} 個變數已經幫你準備好。` : ''}`)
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
    root.querySelector('[data-program-coach-skip]')?.addEventListener('click', () => {
      coachOff = true;
      saveDraft();
      updateToolbar();
      jumpTo(root.querySelector('[data-program-palette-heading]'));
    });
    caseSelect.addEventListener('change', () => { chosenBase = selected().name; changeCase(); saveDraft(); });
    for (const input of inputs) input.addEventListener('input', () => { invalidate('', true); saveDraft(); });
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
    if (Studio) {
      studio = Studio.create(root.querySelector('[data-program-canvas]'), task, {
        key: root.id || 'block-program', saved: draft?.slots && !Studio.outdated(task, draft) ? draft.workspace : null, challenge,
        model: { program, parents, branchChoices, slots },
        onChange() { syncStudio(); saveEdit(''); },
        onMove() { saveDraft(); },
        onHistory: updateHistoryButtons,
        onReady: updateCoach
      });
      root.programStudio = studio;
      showIdle();
    }
    render();
    showRunCount();
    updateToolbar();
    updateChallenge();
  }

  window.BlockProgram = { mount, execute, compare, graph, createNotePlayer };
})();

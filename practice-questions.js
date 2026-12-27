// 把一支「正確的程式」變成六種題型。答案一律由 practice-blocks.js 執行得出，不另外手寫。
(() => {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const { run, stage, drawing, show, describe, categoryOf } = node ? require('./practice-blocks.js') : window.PracticeBlocks;
  const { active, plainPrompt, formatPrompt, escapeHtml } = node ? require('./course-scenarios.js') : window.CourseScenarios;
  const bank = node ? { ...require('./practice-bank-7.js'), ...require('./practice-bank-8.js') } : window.PracticeBank;

  // hands：學生要真的改程式或填參數，再執行驗證。每輪至少一題。
  const kinds = {
    predict: { name: '結果預測', hint: '從第一塊積木開始，一塊一塊照順序做，每做一步就把現在的結果寫下來。' },
    debug: { name: '找出錯誤', hint: '把目標從頭唸一遍，每唸到一件事，就找出負責那件事的積木來對。' },
    fix: { name: '程式修正', hands: true, hint: '先比對「目標」和「現在的執行結果」差在哪裡，再找是哪一塊造成的。' },
    reverse: { name: '逆向推理', hands: true, hint: '先看目標，再從最後一塊積木往回想：空格要是多少，結果才會剛好一樣？' },
    transfer: { name: '情境遷移', hands: true, hint: '先在題目裡圈出數字和條件，再想每一個要放進哪一塊積木。' },
    compare: { name: '程式比較', hint: '分開看：先照程式 A 走一遍，再照程式 B 走一遍，各自和目標比。' }
  };
  // 各級會出現的題型。情境遷移和程式比較要先看懂一支程式才做得來，所以從標準級開始。
  const kindsByLevel = { 1: ['predict', 'debug', 'fix', 'reverse'], 2: Object.keys(kinds), 3: Object.keys(kinds) };
  const labels = ['基礎', '標準', '挑戰'];

  // 逆向推理的第一層提示：看空格在積木裡負責什麼。填項次的題目和加減乘除無關，不能用同一句話。
  const blankRoles = [
    ['sumItem', /改變 .*第 __ 項/, '空格填的是[[項次]]，加進去的卻是那一項的[[內容]]，兩個不一樣。先想總和還差多少。'],
    ['place', /^(插入|替換) .*第 __ 項/, '空格填的是[[項次]]，也就是要放在第幾個位置，不是清單的內容。先看目標讀的是哪一項，再想要放在哪裡。'],
    ['index', /第 __ 項|^(第幾個|項次|位置)設為 __$/, '空格填的是[[項次]]，也就是排在第幾個，不是那一項的內容。先找到想要的那一個，再數它的位置；清單中途改變過，就用改變後的樣子數。'],
    ['content', /^插入 __|^替換 .*為 __$/, '空格填的是要放進清單的[[內容]]，不是項次。想一想：目標看到的數，是從清單的哪一項讀出來的？'],
    ['stopItem', /^重複直到 .*第 .+ 項 ＝ __$/, '空格填的是清單裡的[[內容]]，不是項次。先想程式停在哪一項，目標才會成立。'],
    ['stop', /^重複直到/, '這一格決定[[什麼時候停]]。先想停下來的那一刻，條件左邊的數是多少。'],
    ['condition', /^如果/, '這一格是[[條件的分界]]。先想哪些數要符合、哪些不要，結果才會和目標一樣。'],
    ['times', /^重複 __ 次/, '這一格是[[重複的次數]]。先看每重複一次，結果會改變多少，再想要幾次才會到目標。'],
    ['formula', /[＋－×÷] __|__ [＋－×÷]/, '這一格會放進[[算式]]一起算。先算出其他部分是多少，再從目標往回推：加的往回是減，乘的往回是除。'],
    ['pass', /（.*__.*）/, '這個數會[[傳進自訂積木]]。先看自訂積木拿這個數做什麼，再從目標往回推。'],
    ['each', /^(移動|右轉|左轉) __|改變 __$/, '這一格是[[每做一次改變多少]]。先看這塊積木一共做幾次，再想每次要多少才會到目標。'],
    ['start', /設為 __$|^面向 __/, '這一格是[[一開始的值]]。先看後面的積木一共改變了多少，再從目標往回推。']
  ];
  const roleOf = text => blankRoles.find(([, pattern]) => pattern.test(text)) || ['other', null, undefined];

  const tools = random => {
    const int = (low, high) => low + Math.floor(random() * (high - low + 1));
    const shuffle = items => { const result = [...items]; for (let i = result.length - 1; i > 0; i--) { const j = int(0, i); [result[i], result[j]] = [result[j], result[i]]; } return result; };
    return { random, int, shuffle, pick: items => items[int(0, items.length - 1)], sample: (items, count) => shuffle(items).slice(0, count) };
  };
  const call = (value, ...inputs) => typeof value === 'function' ? value(...inputs) : value;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const numbers = /-?\d+(?:\.\d+)?/g;

  // 一次出題用的程式：每一行正確的文字、錯的寫法，以及可以挖空的數字。
  function prepare(model, p) {
    const lines = model.code(p).map(entry => {
      const [marked, ...wrongs] = [entry].flat();
      const text = marked.replace(/[{}]/g, ''), marks = [];
      let shift = 0;
      for (const match of marked.matchAll(/\{([^}]*)\}/g)) { marks.push({ from: match.index - shift, to: match.index - shift + match[1].length }); shift += 2; }
      return { text, marks, wrongs: wrongs.filter(wrong => wrong !== text) };
    });
    const names = { vars: call(model.vars, p) || [], lists: call(model.lists, p) || [], library: model.library };
    const tests = (model.tests?.(p) || [{}]).map(test => ({ ...names, ...test }));
    const watch = call(model.watch, p);
    const execute = (code, test = tests[0]) => run(code, test);
    // 只看題目在意的結果。畫的線不管先後和方向，所以不同的正確寫法都算對。
    const result = state => state.error ? { error: state.error } : watch.map(what => what === 'say' ? state.said.map(show) : what === 'notes' ? state.notes.map(show)
      : what === 'draw' ? [...new Set(state.segments.map(([a, b, c, d]) => [[a, b], [c, d]].map(point => point.map(value => (Math.round(value * 10) / 10 || 0).toFixed(1)).join()).sort().join('~')))].sort()
        : (state.lists[what] || [state.vars[what]]).map(show));
    const right = lines.map(line => line.text), wanted = tests.map(test => result(execute(right, test)));
    // 第一組不符合的測試；全部符合時是 -1。
    const failing = code => tests.findIndex((test, index) => !same(result(execute(code, test)), wanted[index]));
    return { model, p, lines, right, names, tests, watch, execute, result, wanted, failing };
  }

  // 錯的寫法一定要真的達不到目標，而且改別的積木補不回來，才能問「哪一塊寫錯」。
  function bugsOf(program) {
    const { lines, right, failing } = program;
    return lines.flatMap((line, at) => line.wrongs.map(wrong => ({ at, wrong, code: right.with(at, wrong) })))
      .filter(({ at, code }) => failing(code) >= 0 && !lines.some((line, other) => other !== at && line.wrongs.some(text => failing(code.with(other, text)) < 0)));
  }
  const swapsOf = ({ model, right, failing }) => (model.swaps || []).map(([a, b]) => ({ a, b, code: right.with(a, right[b]).with(b, right[a]) })).filter(({ code }) => failing(code) >= 0);

  // 寫法不同、結果相同的程式：條件左右對調、「改變」寫成「設為」、加法前後對調。
  const mirror = { '＞': '＜', '＜': '＞', '≥': '≤', '≤': '≥', '＝': '＝' };
  const rewrites = [
    line => line.replace(/^(\s*(?:如果|重複直到)) ([^＞＜≥≤＝]+?) ([＞＜≥≤＝]) ([^＞＜≥≤＝]+)$/, (all, head, left, sign, right) => /而且|或/.test(all) ? all : `${head} ${right} ${mirror[sign]} ${left}`),
    line => line.replace(/^(\s*)(.+?)改變 ([^-].*)$/, '$1$2設為 $2 ＋ $3'),
    line => line.replace(/^(\s*.+?設為) ([^\s＋－×÷()]+) ([＋×]) ([^\s＋－×÷()]+)$/, '$1 $4 $3 $2')
  ];
  function twinOf({ right, failing, model, p }, { shuffle }) {
    const options = [...(call(model.twins, p) || []), ...right.flatMap((line, at) => rewrites.map(rewrite => rewrite(line)).filter(text => text !== line).map(text => right.with(at, text)))];
    return shuffle(options).find(code => failing(code) < 0);
  }

  // ---- 畫面用的積木 ----
  // 帽子下面的積木不縮排；迴圈、條件和定義裡面的才往內縮。
  const plainCell = text => ({ category: categoryOf(text), depth: Math.max(0, (text.length - text.trimStart().length) / 2 - 1), parts: [text.trim()] });
  const cellsOf = code => code.map(plainCell);
  const splitNumbers = (text, slots, blank) => {
    const parts = [], source = text.trim();
    let end = 0;
    for (const match of source.matchAll(numbers)) {
      parts.push(source.slice(end, match.index), { slot: slots.push(blank ? '' : match[0]) - 1 });
      end = match.index + match[0].length;
    }
    return [...parts, source.slice(end)].filter(part => part !== '');
  };
  // 錯的寫法只差在數字：讓學生直接改數字。其他的錯：整塊積木換一塊。
  const numericOnly = line => line.wrongs.length > 0 && line.wrongs.every(wrong => wrong.replace(numbers, '#') === line.text.replace(numbers, '#'));

  function given(program, test) {
    const { model, p, names } = program, said = [];
    if (model.given) return model.given(p);
    for (const name of names.lists) if (test.start?.[name]) said.push(test.start[name].length ? `${name}一開始是 [${test.start[name].join('、')}]` : `${name}一開始是空的`);
    for (const name of names.vars) if (test.start?.[name] !== undefined) said.push(`執行前，${name}是 ${test.start[name]}`);
    // 輸入的資料照程式詢問的順序說明，例如「輸入寬度 4」。
    const asks = program.right.flatMap(line => line.trim().match(/^詢問(.+?)，存入/)?.[1] || []);
    if (test.answers?.length) said.push(`輸入${test.answers.map((answer, at) => `${asks[at].replace(/（.*）$/, '')} [[${answer}]]`).join('、')}`);
    return said.length ? `${said.join('，')}。` : '';
  }
  const goalText = ({ model, p }) => p.story ?? model.goal(p);
  const quote = line => `「${line.trim().replace(/「/g, '『').replace(/」/g, '』')}」`;
  const askOf = ({ model, p }, state) => state.error ? null : (value => typeof value === 'number' ? Math.round(value * 100) / 100 : value)(model.ask.of(state, p));
  const items = list => list.map(item => show(item) || '（空的）').join('、');
  // 監看「畫的圖」和「說的話」時兩個都說明；只說過話、沒有演奏的情境不提演奏。
  const outcome = ({ names, watch }, state, { angles = true } = {}) => state.error ? state.error : watch.filter(what => watch.length < 2 || what !== 'notes' && what !== 'say' || (what === 'notes' ? state.notes : state.said).length).map(what => what === 'say' ? state.said.length ? `說出 ${state.said.slice(-6).map(word => typeof word === 'string' ? `『${word || '（空的）'}』` : show(word)).join('、')}` : '什麼都沒說' : what === 'notes' ? state.notes.length ? `演奏 ${items(state.notes.slice(0, 20))}` : '沒有演奏'
    : what === 'draw' ? describe(state.segments, { angles }) : `${what}是 ${names.lists.includes(what) ? `[${items(state.lists[what])}]` : show(state.vars[what])}`).join('，');
  // 提示裡並排「現在」和「目標」：不直接說角度；只差在角度時，才提醒去看角度。
  function contrast(program, now, goal) {
    const [mine, wanted] = [now, goal].map(state => outcome(program, state, { angles: false }));
    return `現在的結果是「${mine}」，目標是「${wanted}」。${mine === wanted ? '兩張圖[[轉的角度]]不一樣。' : ''}`;
  }

  // 第三層提示：帶學生看執行到一半的樣子，不能出現答案。
  function halfway(program, code, test, answer) {
    const { names } = program, state = program.execute(code, test), text = snapshot => [...names.vars.map(name => `${name}是 ${show(snapshot.vars[name])}`), ...names.lists.map(name => `${name}是 [${snapshot.lists[name].map(show).join('、')}]`)].join('，');
    const round = state.trace.filter(item => item.note === 1).at(0), first = round || state.trace[Math.max(0, Math.ceil(state.trace.length / 2) - 1)];
    const safe = first && names.vars.length + names.lists.length > 0 && !Object.values(first.vars).some(value => show(value) === show(answer));
    return safe ? `${round ? '第一圈做完時' : '做到一半時'}，${text(first)}。[[接著往下走]]。` : '拿紙寫下每一塊積木做完後的結果，[[一塊都不要跳過]]。';
  }

  // 排順序的題目：同一層、相鄰、裡面沒有包別的積木才可以移動。至少要有三塊，只有兩塊時按一下就對，不用想。
  function movableAround(right, { a, b }) {
    const indent = at => right[at]?.search(/\S/), level = indent(a);
    const movable = at => at >= 0 && indent(at) === level && !(indent(at + 1) > level) && !/^(當|定義|否則)/.test(right[at].trim());
    let from = Math.min(a, b), to = Math.max(a, b);
    if (!movable(from) || !movable(to)) return null;
    while (movable(from - 1)) from--;
    while (movable(to + 1)) to++;
    return to - from >= 2 ? [from, to] : null;
  }

  const makers = {
    predict(program, { shuffle, int, random }) {
      const { model, p, right, tests } = program;
      const pool = bugsOf(program).filter(({ code }) => { const value = askOf(program, program.execute(code)); return typeof value === 'number' ? Number.isInteger(value) && !model.ask.options : typeof value === 'string' && value !== '' && Boolean(model.ask.options); });
      // 有時候拿「和目標不同的程式」來預測，學生要照積木走，不能只看數字猜。
      const code = pool.length && random() < .35 ? pool[int(0, pool.length - 1)].code : right;
      const state = program.execute(code), answer = askOf(program, state), options = model.ask.options?.(p);
      if (options && !options.map(String).includes(String(answer))) return null;
      return {
        prompt: `${given(program, tests[0])}照著程式執行，[[${model.ask.text}]]是${options ? '什麼' : '多少'}？`, panels: [{ cells: cellsOf(code) }],
        ...(options ? { input: 'choice', choices: shuffle(options.map(String)) } : { input: 'number', unit: '' }), solution: String(answer),
        third: halfway(program, code, tests[0], answer), reveal: `答案是「${show(answer)}」。`, after: state
      };
    },
    debug(program, { pick }) {
      const bugs = bugsOf(program);
      if (!bugs.length) return null;
      const { at, code } = pick(bugs), test = Math.max(0, program.failing(code));
      const state = program.execute(code, program.tests[test]);
      return {
        prompt: `目標：${goalText(program)}。[[哪一塊積木寫錯了]]？`, panels: [{ cells: cellsOf(code), pick: true }], input: 'pick', solution: at,
        third: `${given({ ...program, model: { ...program.model, given: test ? null : program.model.given } }, program.tests[test])}${contrast(program, state, program.execute(program.right, program.tests[test]))}[[哪一塊會影響這個結果]]？`,
        reveal: `寫錯的是${quote(code[at])}。`, always: `應該是${quote(program.right[at])}。`, after: program.execute(program.right)
      };
    },
    fix(program, { pick, shuffle, random }) {
      const { right, lines } = program, bugs = bugsOf(program), swaps = swapsOf(program).map(swap => ({ ...swap, move: movableAround(right, swap) })).filter(({ move }) => move);
      if (!bugs.length && !swaps.length) return null;
      if (swaps.length && (!bugs.length || random() < .4)) {
        const { a, b, code, move } = pick(swaps);
        return edit(program, { cells: cellsOf(code), code, move, asks: '積木都對，但[[順序排錯了]]。用 ▲▼ 排回正確的順序。', told: `正確的順序是：${right.slice(move[0], move[1] + 1).map(quote).join('→')}。`, solution: { order: right.map((_, at) => at === a ? b : at === b ? a : at), values: [] } });
      }
      const { at, wrong, code } = pick(bugs), slots = [], options = [], solved = [];
      const cells = lines.map((line, index) => {
        const text = code[index], cell = plainCell(text);
        if (!line.wrongs.length) return cell;
        if (numericOnly(line)) { const parts = splitNumbers(text, slots); [...line.text.matchAll(numbers)].forEach(([value]) => solved.push(value)); return { ...cell, parts }; }
        const slot = slots.push(text.trim()) - 1;
        solved.push(line.text.trim());
        options[slot] = shuffle([line.text, ...line.wrongs]).map(item => item.trim());
        return { ...cell, parts: [{ slot, whole: true }] };
      });
      return edit(program, { cells, code, slots, options, asks: '有[[一塊積木寫錯了]]，請把它改好。', told: `把${quote(wrong)}改成${quote(right[at])}。`, solution: { values: solved } });
    },
    reverse(program, { pick, shuffle, random }) {
      const { model, p, lines, right, tests } = program;
      const input = model.backInput?.(p);
      if (input && (random() < .5 || !lines.some(line => line.marks.length))) return reverseInput(program, input, random);
      const marks = lines.flatMap((line, at) => line.marks.map((mark, index) => ({ at, index, ...mark })));
      const custom = (model.back || []).map(([index, text]) => ({ ...marks[index], text: text(p) }));
      const choices = shuffle(model.back ? custom : marks);
      for (const mark of choices) {
        const line = right[mark.at], value = line.slice(mark.from, mark.to), fill = number => right.with(mark.at, line.slice(0, mark.from) + number + line.slice(mark.to));
        const goal = mark.text ? null : askOf(program, program.execute(right));
        const reached = code => mark.text ? program.failing(code) < 0 : (state => !state.error && same(show(askOf(program, state) ?? ''), show(goal)))(program.execute(code));
        const near = [Number(value) - 1, Number(value) + 1].filter(number => number !== Number(value));
        if (!mark.text && (goal === null || goal === undefined || goal === '') || near.some(number => reached(fill(number)))) continue;
        const lead = line.length - line.trimStart().length, slots = [''], source = line.trim();
        const cell = { ...plainCell(line), parts: [source.slice(0, mark.from - lead), { slot: 0 }, source.slice(mark.to - lead)].filter(part => part !== '') };
        const [role, , hint] = roleOf(`${source.slice(0, mark.from - lead)}__${source.slice(mark.to - lead)}`);
        return edit(program, {
          cells: cellsOf(right).with(mark.at, cell), code: fill(''), slots, reached, tests: mark.text ? tests : tests.slice(0, 1),
          prompt: `${given(program, tests[0])}${mark.text || `想讓[[${model.ask.text}是 ${show(goal)}]]`}，空格要填多少？`,
          hint, role, third: tryHint(program, { mark, role, goal, value: Number(value), line, fill }, random),
          told: `空格要填 ${value}。`, solution: { values: [value] }
        });
      }
      return null;
    },
    transfer(program, { pick, shuffle }) {
      const { lines, right, p } = program;
      if (!p.story) return null;
      const bugs = bugsOf(program), slots = [], options = [], solved = [];
      const whole = lines.map((line, at) => at).filter(at => !numericOnly(lines[at]) && !lines[at].marks.length && bugs.some(bug => bug.at === at));
      const chosen = new Set(shuffle(whole).slice(0, lines.some(line => line.marks.length) ? 1 : 2));
      const cells = lines.map((line, at) => {
        const cell = plainCell(line.text), source = line.text.trim(), lead = line.text.length - source.length;
        if (chosen.has(at)) {
          const slot = slots.push('') - 1;
          solved.push(source);
          options[slot] = shuffle([line.text, ...line.wrongs]).map(item => item.trim());
          return { ...cell, parts: [{ slot, whole: true }] };
        }
        if (!line.marks.length) return cell;
        const parts = [];
        let end = 0;
        for (const { from, to } of line.marks) { parts.push(source.slice(end, from - lead), { slot: slots.push('') - 1 }); solved.push(source.slice(from - lead, to - lead)); end = to - lead; }
        return { ...cell, parts: [...parts, source.slice(end)].filter(part => part !== '') };
      });
      if (!slots.length) return null;
      return edit(program, { cells, code: null, slots, options, prompt: `新情境：${p.story}。把程式的[[空格填好]]。`,
        third: `題目裡用顏色標出來的地方，每一個都對應到一塊積木。${given(program, program.tests[0])}達成時的結果是「${outcome(program, program.execute(right), { angles: false })}」，[[你的程式差在哪裡]]？`,
        told: `完整的程式是：${right.map(quote).join('→')}。`, solution: { values: solved } });
    },
    compare(program, tool) {
      const { right, tests, failing } = program, bugs = tool.shuffle(bugsOf(program)), twin = twinOf(program, tool);
      const swapped = swapsOf(program), wrong = [...bugs, ...swapped];
      if (!wrong.length) return null;
      const cases = [['A', 2], ['B', 2], ...(twin ? [['both', 2]] : []), ...(wrong.length > 1 ? [['none', 1]] : [])].flatMap(([name, weight]) => Array(weight).fill(name));
      const which = tool.pick(cases), good = twin && tool.random() < .5 ? twin : right, bad = tool.pick(wrong).code, other = wrong.find(({ code }) => !same(code, bad))?.code;
      const [a, b] = which === 'A' ? [good, bad] : which === 'B' ? [bad, good] : which === 'both' ? tool.shuffle([right, twin]) : [bad, other];
      const fits = [a, b].map(code => failing(code) < 0), texts = { A: '只有程式 A', B: '只有程式 B', both: '兩個程式都可以', none: '兩個程式都不行' };
      const answer = texts[fits[0] ? fits[1] ? 'both' : 'A' : fits[1] ? 'B' : 'none'];
      // 用同一組資料比較兩個程式：先找兩個都不對的那一組，沒有的話就用其中一個不對的。
      const wrongAt = [a, b].map(code => tests.map((test, index) => same(program.result(program.execute(code, test)), program.wanted[index]) ? -1 : index).filter(index => index >= 0));
      const common = wrongAt[0].find(index => wrongAt[1].includes(index)), at = common ?? Math.max(0, ...[a, b].map(failing)), test = tests[at];
      const data = index => given({ ...program, model: { ...program.model, given: null } }, tests[index]) || (index ? '' : program.model.given?.(program.p) || '');
      // 兩個都不對，卻不是錯在同一組資料時，另一個用自己出錯的那一組說明，並放在後面。
      const apart = side => !fits[side] && !wrongAt[side].includes(at);
      // 每個程式各自的結果：放在執行結果區，和畫出來的圖一起看。
      const sides = [a, b].map((code, side) => {
        const index = apart(side) ? wrongAt[side][0] : at, state = program.execute(code, tests[index]);
        return { name: 'AB'[side], fits: fits[side], apart: apart(side), data: plainPrompt(data(index)), goal: outcome(program, program.execute(right, tests[index])), result: outcome(program, state), segments: state.error ? [] : state.segments };
      }).sort((x, y) => Number(x.apart) - Number(y.apart));
      const lines = a.flatMap((line, index) => line === b[index] ? [] : [index]), blocksOf = code => lines.slice(0, 3).map(index => quote(code[index])).join('、');
      return {
        prompt: `目標：${goalText(program)}。[[哪一個程式能達成目標]]？`, panels: [{ title: '程式 A', cells: cellsOf(a) }, { title: '程式 B', cells: cellsOf(b) }].map((panel, index) => ({ ...panel, cells: panel.cells.map((cell, line) => ({ ...cell, differs: a[line] !== b[line] && index >= 0 })) })),
        input: 'choice', choices: tool.shuffle(Object.values(texts)), solution: answer,
        third: `兩個程式只有標出來的積木不一樣。${data(at)}目標的結果是「${outcome(program, program.execute(right, test), { angles: false })}」。[[只看不一樣的地方]]，各走一遍。`,
        reveal: `答案是「${answer}」。`, always: `\n不一樣的積木：程式 A 是${blocksOf(a)}，程式 B 是${blocksOf(b)}。\n${fits[0] && fits[1] ? '寫法不同，結果一樣。' : ''}`, sides
      };
    }
  };

  // 程式比較的執行結果：先寫資料和目標，再分別看兩個程式做出什麼、有沒有達成。
  function compared(sides) {
    const line = (label, text) => `<li><span>${label}</span> <strong>${escapeHtml(text)}</strong></li>`;
    const facts = ({ data, goal }) => `${data ? line('資料', data) : ''}${line('目標', goal)}`;
    return `<ul>${facts(sides[0])}</ul>${sides.map(side => `<h4>程式 ${side.name}：${side.fits ? '達成目標' : '沒有達成'}</h4>${side.apart ? `<ul>${line('換一組', side.data)}${line('目標', side.goal)}</ul>` : ''}${side.segments.length ? drawing(side.segments) : ''}<ul>${line('結果', side.result)}</ul>`).join('')}`;
  }

  // 提示用的試填數：離答案有一點距離，學生要自己判斷方向和大小。
  const guessNear = (value, random) => { const away = 2 + Math.floor(random() * 2); return random() < .5 && value - away > 0 ? value - away : value + away; };

  // 逆向推理的第三層提示：試填一個數給學生看。試的數要能正常執行，問法要符合空格的意思。
  function tryHint(program, { mark, role, goal, value, line, fill }, random) {
    const said = state => mark.text ? outcome(program, state, { angles: false }) : show(askOf(program, state) ?? ''), wanted = mark.text ? said(program.execute(program.right)) : show(goal);
    if (role === 'stopItem') return `停下來的時候，${program.model.ask.text}要是 ${wanted}。對著清單數一數，那時候看到的是[[哪一項的內容]]？`;
    // 轉角題：線畫出來看不出差多少，改算一共轉了幾度。
    const turn = mark.text && /^\s*右轉/.test(line), times = mark.text && role === 'times' && program.right[mark.at + 1] && program.right.find(row => /^\s*右轉 \d/.test(row));
    const count = turn && program.right.slice(0, mark.at).findLast(row => /^\s*重複 \d+ 次/.test(row));
    const first = guessNear(value, random), away = first > value ? 1 : -1, tries = [first, value - 2 * away, value - 3 * away, value + 3 * away, value + 2 * away, value - 4 * away, value - away, value + away].filter(number => number > 0);
    if (count || times) { const degrees = Number((turn ? count : times).match(/\d+/)[0]) * tries[0]; return `先試一個數：如果填 ${tries[0]}，一共會轉 ${show(degrees)} 度，比轉一圈的 360 度[[多還是少]]？`; }
    const works = number => { const state = program.execute(fill(number)), text = said(state); return !state.error && text !== '' && !/（空的）/.test(text) && text !== wanted; };
    const guess = tries.find(works);
    if (guess === undefined) return ['index', 'place'].includes(role) ? '從第 1 項開始，一項一項念出[[項次和內容]]，念到想要的那一個就停。' : '從最小的數開始，[[一個一個試走]]，把每次的結果寫下來和目標比。';
    const result = `先試一個${['index', 'place', 'sumItem'].includes(role) ? '位置' : '數'}：如果填 ${guess}，結果是「${said(program.execute(fill(guess)))}」，`;
    if (['index', 'place'].includes(role)) return `${result}不是目標。要的位置在它的[[前面還是後面]]？`;
    if (role === 'sumItem') return `${result}和目標差多少？要換成內容[[大一點還是小一點]]的那一項？`;
    return `${result}${mark.text ? '和目標比一比，' : '和目標差多少？'}[[要填大一點還是小一點]]？`;
  }

  // 逆向推理的另一種：程式不變，推回「要輸入多少」。least 代表要找剛好能達成的最小值。
  function reverseInput(program, { at, label, least }, random) {
    const { model, p, right, tests } = program, answers = tests[0].answers;
    const feed = value => [{ ...tests[0], answers: answers.with(at, value) }], valueOf = value => { const state = program.execute(right, feed(value)[0]); return askOf(program, state); };
    let value = Number(answers[at]);
    const goal = least ? p.yes : valueOf(value);
    if (least) { value = 0; while (value < 500 && valueOf(value) !== goal) value += 1; if (value < 1 || value >= 500) return null; }
    const reached = number => valueOf(number) === goal && (!least || valueOf(number - 1) !== goal);
    if (!least && (reached(value - 1) || reached(value + 1))) return null;
    const asks = right.flatMap(line => line.trim().match(/^詢問(.+?)，存入/)?.[1] || []), rest = answers.map((answer, index) => index === at ? '' : `${asks[index].replace(/（.*）$/, '')} [[${answer}]]`).filter(Boolean).join('、'), others = rest ? `輸入${rest}。` : '', guess = guessNear(value, random);
    return edit(program, {
      cells: [{ category: 'sensing', depth: 0, parts: [`輸入${label}`, { slot: 0 }] }, ...cellsOf(right)], code: null, slots: [''], feed: values => feed(Number(values[0])), extra: 1,
      reached: (_, given) => reached(Number(given[0].answers[at])),
      hint: least ? '先找出門檻，再想[[剛好達到]]門檻的是哪一個數。' : '輸入的數會[[存進變數]]。先找出哪幾塊積木用到它，再從目標往回推。',
      prompt: `${others}想讓[[${model.ask.text}是「${show(goal)}」]]，${label}${least ? '[[最少]]' : ''}要輸入多少？`,
      third: least ? `先試兩個數：輸入 ${value + 3} 是「${show(valueOf(value + 3))}」，輸入 ${Math.max(0, value - 3)} 是「${show(valueOf(Math.max(0, value - 3)))}」。[[剛好變成「${show(goal)}」]]的是哪一個數？`
        : `先試一個數：如果輸入 ${guess}，結果是「${show(valueOf(guess))}」，和目標差多少？[[要大一點還是小一點]]？`,
      told: `${label}要輸入 ${value}。`, solution: { values: [String(value)] }
    });
  }

  // 可以動手改的題目：答案是改完的程式，用全部測試執行一次，達到目標就通過。
  function edit(program, { cells, code, slots = [], options = [], move, asks, prompt, hint, third, told, solution, reached, feed, extra = 0, tests = program.tests }) {
    const now = code && !slots.includes('') ? program.execute(code, program.tests[Math.max(0, program.failing(code))]) : null;
    const assemble = ({ values = slots, order }) => (order || program.right.map((_, at) => at)).map(at => {
      const cell = cells[at + extra], lead = program.right[at].match(/^\s*/)[0];
      return lead + cell.parts.map(part => typeof part === 'string' ? part : String(values[part.slot] ?? '')).join('');
    });
    const first = Math.max(0, code && !slots.includes('') ? program.failing(code) : 0);
    return {
      prompt: prompt ?? `目標：${goalText(program)}。${asks}`, panels: [{ cells, move }], input: 'edit', slots, options, solution, assemble, feed: feed || (() => tests),
      passes: reached || (candidate => program.failing(candidate) < 0),
      third: third ?? `${given({ ...program, model: { ...program.model, given: first ? null : program.model.given } }, program.tests[first])}${now ? contrast(program, now, program.execute(program.right, program.tests[first])) : ''}[[差在哪一塊]]？`,
      hint, reveal: told, before: now
    };
  }

  // 一支程式能不能出某種題型，由內容決定：沒有生活情境就不出情境遷移，沒有可推回來的數字就不出逆向推理。
  function createQuestion(page, level, random = Math.random, scenario = active, kind = 'predict', { avoid = [] } = {}) {
    const models = bank[page]?.(scenario).filter(model => model.level === level);
    if (!models || !kindsByLevel[level].includes(kind)) return null;
    const tool = tools(random);
    const fresh = models.filter(model => !avoid.includes(model.id));
    for (const model of [...tool.shuffle(fresh), ...tool.shuffle(models.filter(model => !fresh.includes(model)))]) {
      if (kind === 'transfer' && !model.life) continue;
      for (let attempt = 0; attempt < 40; attempt++) {
        const base = model.draw(tool), life = kind === 'transfer' ? model.life(base, tool) : null;
        const program = prepare(model, { ...base, ...life }), item = makers[kind](program, tool);
        if (item) return finish(item, { kind, level, model, program });
      }
    }
    return null;
  }

  function finish(item, { kind, level, model, program }) {
    const text = plainPrompt(item.prompt), { names, tests } = program;
    const key = [kind, model.id, text, ...item.panels.flatMap(panel => panel.cells.map(cell => cell.parts.map(part => part.slot === undefined ? part : item.slots[part.slot]).join('')))].join('|');
    const looks = state => state ? stage(state, { vars: names.vars, lists: names.lists }) : '';
    const result = item.sides ? compared(item.sides) : looks(item.after || program.execute(program.right, tests[0]));
    // 答案是整數的空格不收小數；學生沒動過的原本數字不提醒，才不會洩漏錯在哪裡。
    const fraction = (value, slot) => value !== '' && !Number.isInteger(Number(value)) && Number.isInteger(Number(item.solution.values[slot])) && value !== String(item.slots[slot]);
    return {
      ...item, kind, level, model: model.id, key, hands: Boolean(kinds[kind].hands), prompt: text, promptHtml: formatPrompt(item.prompt),
      hints: [item.hint || kinds[kind].hint, call(model.hint, program.p), item.third],
      // 回傳 blank（還沒作答）、ok，以及執行後的舞台畫面。
      check(response) {
        if (item.input === 'edit') {
          const values = response.values.map(value => String(value ?? '').trim());
          // open：還沒完成的是哪幾格，畫面才能直接標出來。
          const slotsWhere = test => values.flatMap((value, slot) => test(value, slot) ? [slot] : []);
          const open = slotsWhere((value, slot) => value === '' || !item.options[slot] && !/^-?\d+(\.\d+)?$/.test(value));
          if (open.length) return { blank: true, open };
          const broken = slotsWhere((value, slot) => !item.options[slot] && fraction(value, slot));
          if (broken.length) return { blank: true, whole: true, open: broken };
          const code = item.assemble({ ...response, values }), feed = item.feed(values), ok = item.passes(code, feed);
          const at = ok ? 0 : Math.max(0, feed.length < 2 ? 0 : feed.findIndex((test, index) => !same(program.result(program.execute(code, test)), program.wanted[index])));
          const test = feed[at], state = program.execute(code, test);
          return { ok, test: feed.length, stage: looks(state), note: at > 0 && !ok ? `換一組資料測試：${plainPrompt(given({ ...program, model: { ...model, given: null } }, test))}` : '' };
        }
        const value = String(response ?? '').trim();
        if (value === '' || item.input === 'number' && !/^-?\d+(\.\d+)?$/.test(value)) return { blank: true };
        // 預測題的答案都是整數（題庫測試會核對），所以要完全相同。
        if (item.input === 'number' && !Number.isInteger(Number(value))) return { blank: true, whole: true };
        const ok = item.input === 'number' ? Number(value) === Number(item.solution) : value === String(item.solution);
        return { ok, stage: ok ? result : '' };
      },
      start: looks(item.before),
      explain: solved => `${solved ? '' : item.reveal}${item.always || ''}${call(model.rule, program.p)}`,
      reviewStage: () => result,
      program
    };
  }

  const api = { createQuestion, kinds, kindsByLevel, labels, bank, escapeHtml };
  if (node) module.exports = api;
  else window.PracticeQuestions = api;
})();

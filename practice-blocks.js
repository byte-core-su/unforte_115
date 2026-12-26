// 進階挑戰用的小型積木語言：一行文字就是一塊積木，畫面顯示的文字和實際執行的內容是同一份。
// 每一題的答案都由這裡真的執行得出；學生改過的程式也用同一套規則執行。
(() => {
  'use strict';
  const LIMIT = 3000; // 執行步數上限：超過就當作停不下來
  const round = value => typeof value === 'number' ? Math.round(value * 1e6) / 1e6 : value;
  const show = value => typeof value === 'number' ? String(Math.round(value * 100) / 100) : String(value ?? '');
  const fail = message => { throw Object.assign(new Error(message), { student: true }); };

  // ---- 運算式 ----
  // names：這支程式的變數、清單和參數名稱，長的先比對，才不會把「平均分數」讀成「平均」。
  function tokenize(text, names) {
    const tokens = [], words = ['的長度', '的第', '項', '而且', '或', '隨機取數', '到', ...'＋－×÷＝＞＜≥≤()（）'];
    let rest = text.trim();
    while (rest) {
      const quoted = rest.match(/^「([^」]*)」/), number = rest.match(/^-?\d+(\.\d+)?/);
      const name = names.find(item => rest.startsWith(item)), word = words.find(item => rest.startsWith(item));
      if (quoted) { tokens.push({ text: quoted[1], type: 'string' }); rest = rest.slice(quoted[0].length); }
      else if (number) { tokens.push({ text: number[0], type: 'number' }); rest = rest.slice(number[0].length); }
      else if (name) { tokens.push({ text: name, type: 'name' }); rest = rest.slice(name.length); }
      else if (word) { tokens.push({ text: word === '（' ? '(' : word === '）' ? ')' : word, type: 'word' }); rest = rest.slice(word.length); }
      else fail(`看不懂「${rest}」`);
      rest = rest.trimStart();
    }
    return tokens;
  }

  function parseExpression(text, names) {
    const tokens = tokenize(text, names);
    let at = 0;
    const peek = () => tokens[at]?.type === 'word' ? tokens[at].text : null;
    const take = word => { if (peek() !== word) fail(`「${text}」少了「${word}」`); at += 1; };
    const chain = (next, operators) => () => {
      let left = next();
      while (operators.includes(peek())) { const op = tokens[at++].text; left = { op, left, right: next() }; }
      return left;
    };
    function value() {
      const token = tokens[at++];
      if (!token) fail('還有空格沒有填');
      if (token.type === 'number') return { value: Number(token.text) };
      if (token.type === 'string') return { value: token.text };
      if (token.text === '(') { const inside = either(); take(')'); return inside; }
      if (token.text === '隨機取數') { const from = value(); take('到'); return { random: [from, sum()] }; }
      if (token.type !== 'name') fail(`看不懂「${text}」`);
      if (peek() === '的長度') { at += 1; return { length: token.text }; }
      if (peek() === '的第') { at += 1; const index = sum(); take('項'); return { item: token.text, index }; }
      return { name: token.text };
    }
    const product = chain(value, ['×', '÷']), sum = chain(product, ['＋', '－']);
    const compare = chain(sum, ['＝', '＞', '＜', '≥', '≤']), both = chain(compare, ['而且']), either = chain(both, ['或']);
    const tree = either();
    if (at < tokens.length) fail(`看不懂「${text}」`);
    return tree;
  }

  // ---- 積木 ----
  // 類別決定顏色，和 Scratch、本站積木實作平台一致。
  const shapes = [
    ['event', /^當(.+?)被(?:點擊|按下)$/, (state, event) => ({ hat: event })],
    ['custom', /^定義 (.+?)（(.*)）$/, (_, name, inputs) => ({ define: name, inputs: inputs.split('、').filter(Boolean) })],
    ['control', /^重複 (.+) 次$/, (e, count) => ({ repeat: e(count) })],
    ['control', /^重複直到 (.+)$/, (e, test) => ({ until: e(test) })],
    ['control', /^如果 (.+)$/, (e, test) => ({ test: e(test) })],
    ['control', /^否則$/, () => ({ otherwise: true })],
    ['control', /^停止這個程式$/, () => ({ stop: true })],
    ['pen', /^(下筆|停筆)$/, (_, pen) => ({ pen: pen === '下筆' })],
    ['motion', /^移動 (.+) 點$/, (e, distance) => ({ move: e(distance) })],
    ['motion', /^(右轉|左轉) (.+) 度$/, (e, side, angle) => ({ turn: e(angle), sign: side === '右轉' ? 1 : -1 })],
    ['motion', /^面向 (.+) 度$/, (e, angle) => ({ face: e(angle) })],
    ['motion', /^x 座標設為 (.+)$/, (e, x) => ({ x: e(x) })],
    ['looks', /^說出 (.+)$/, (e, words) => ({ say: e(words) })],
    ['music', /^演奏 (.+)$/, (e, note) => ({ play: e(note) })],
    ['sensing', /^詢問(.+?)，存入 (.+)$/, (_, question, name) => ({ ask: question.trim(), into: name })],
    ['list', /^添加 (.+) 到 (.+)$/, (e, item, list) => ({ add: e(item), list })],
    ['list', /^插入 (.+) 到 (.+)的第 (.+) 項$/, (e, item, list, index) => ({ insert: e(item), list, index: e(index) })],
    ['list', /^替換 (.+?)的第 (.+?) 項為 (.+)$/, (e, list, index, item) => ({ replace: e(item), list, index: e(index) })],
    ['list', /^刪除 (.+)的所有項目$/, (_, list) => ({ clear: list })],
    ['list', /^刪除 (.+?)的第 (.+) 項$/, (e, list, index) => ({ remove: e(index), list })],
    ['list', /^交換 (.+?)的第 (.+) 項和第 (.+) 項$/, (e, list, left, right) => ({ swap: [e(left), e(right)], list })],
    ['variable', /^(.+?)設為 (.+)$/, (e, name, to) => ({ set: name, to: e(to) })],
    ['variable', /^(.+?)改變 (.+)$/, (e, name, by) => ({ change: name, by: e(by) })],
    ['custom', /^(.+?)（(.*)）$/, (e, name, inputs) => ({ call: name, inputs: inputs.split('、').filter(Boolean).map(e) })]
  ];
  const categoryOf = line => shapes.find(([, pattern]) => pattern.test(line.trim()))?.[0] || 'control';
  const builtins = ['x 座標', 'y 座標', '方向'];

  // lines：一行一塊積木，開頭每兩個空白代表放進上一層的開口。
  function parse(lines, vars = [], lists = []) {
    const inputs = lines.flatMap(line => line.match(/^定義 .+?（(.*)）$/)?.[1].split('、').filter(Boolean) || []);
    const names = [...new Set([...builtins, ...vars, ...lists, ...inputs])].sort((a, b) => b.length - a.length);
    const root = [], stack = [{ depth: -1, body: root }];
    lines.forEach((source, line) => {
      const depth = (source.length - source.trimStart().length) / 2, text = source.trim();
      const shape = shapes.find(([, pattern]) => pattern.test(text));
      if (!shape) fail(`看不懂積木「${text}」`);
      const block = { line, body: [], ...shape[2](part => parseExpression(part, names), ...text.match(shape[1]).slice(1)) };
      for (const name of [block.set, block.change, block.into]) if (name && !names.includes(name)) fail(`沒有「${name}」這個變數`);
      if (block.list && !lists.includes(block.list) || block.clear && !lists.includes(block.clear)) fail(`沒有「${block.list || block.clear}」這個清單`);
      while (stack.at(-1).depth >= depth) stack.pop();
      stack.at(-1).body.push(block);
      stack.push({ depth, body: block.body });
    });
    return root;
  }

  // 執行一次。test 可以給：answers（詢問的回答，依序）、vars、lists（開始前就有的資料）、events、seed。
  function run(lines, { vars = [], lists = [], answers = [], start = {}, events = ['綠旗'], seed = 1, library = {} } = {}) {
    const state = {
      vars: Object.fromEntries(vars.map(name => [name, start[name] ?? 0])), lists: Object.fromEntries(lists.map(name => [name, [...(start[name] || [])]])),
      x: 0, y: 0, heading: 90, pen: false, said: [], notes: [], segments: [], turned: 0, asked: [], counts: {}, trace: [], steps: 0
    };
    const queue = [...answers];
    let random = seed, program;
    const next = () => (random = random * 48271 % 2147483647) / 2147483647;
    const listOf = name => state.lists[name] || fail(`沒有「${name}」這個清單`);
    const number = value => { const result = Number(value); return Number.isFinite(result) && value !== '' ? result : fail('要用數字才能計算'); };
    const numeric = value => value !== '' && Number.isFinite(Number(value));
    function evaluate(node, local) {
      if ('value' in node) return node.value;
      if (node.random) { const low = number(evaluate(node.random[0], local)), high = number(evaluate(node.random[1], local)); return low + Math.floor(next() * (high - low + 1)); }
      if (node.length) return listOf(node.length).length;
      if (node.item) return listOf(node.item)[number(evaluate(node.index, local)) - 1] ?? '';
      if (node.name) {
        if (node.name in local) return local[node.name];
        if (node.name === 'x 座標') return round(state.x);
        if (node.name === 'y 座標') return round(state.y);
        if (node.name === '方向') return state.heading;
        return node.name in state.vars ? state.vars[node.name] : fail(`「${node.name}」是清單，要說清楚是第幾項或長度`);
      }
      const left = evaluate(node.left, local);
      if (node.op === '而且') return left && evaluate(node.right, local);
      if (node.op === '或') return left || evaluate(node.right, local);
      const right = evaluate(node.right, local);
      if (node.op === '＝') return numeric(left) && numeric(right) ? Number(left) === Number(right) : String(left) === String(right);
      if ('＞＜≥≤'.includes(node.op)) {
        const order = numeric(left) && numeric(right) ? Number(left) - Number(right) : String(left) < String(right) ? -1 : Number(String(left) > String(right));
        return { '＞': order > 0, '＜': order < 0, '≥': order >= 0, '≤': order <= 0 }[node.op];
      }
      const a = number(left), b = number(right);
      if (node.op === '÷' && b === 0) fail('除數是 0，沒辦法除');
      return round({ '＋': a + b, '－': a - b, '×': a * b, '÷': a / b }[node.op]);
    }
    const snapshot = (line, note) => { if (state.trace.length < 400) state.trace.push({ line, note, vars: { ...state.vars }, lists: Object.fromEntries(Object.entries(state.lists).map(([name, items]) => [name, [...items]])) }); };
    const STOP = Symbol('stop');
    function body(blocks, local) {
      for (let index = 0; index < blocks.length; index++) {
        const block = blocks[index], value = node => evaluate(node, local);
        if (++state.steps > LIMIT) { state.endless = true; return STOP; }
        if (!block.otherwise) state.counts[block.line] = (state.counts[block.line] || 0) + 1;
        if (block.stop) return STOP;
        if (block.repeat) {
          const count = number(value(block.repeat));
          for (let turn = 0; turn < Math.round(count); turn++) { if (body(block.body, local) === STOP) return STOP; snapshot(block.line, turn + 1); if (++state.steps > LIMIT) { state.endless = true; return STOP; } }
        } else if (block.until) {
          for (let turn = 1; !value(block.until); turn++) { if (body(block.body, local) === STOP) return STOP; snapshot(block.line, turn); if (++state.steps > LIMIT) { state.endless = true; return STOP; } }
        } else if (block.test) {
          const met = value(block.test), other = blocks[index + 1]?.otherwise ? blocks[index + 1] : null;
          if (met ? body(block.body, local) === STOP : other && body(other.body, local) === STOP) return STOP;
        } else if ('pen' in block) state.pen = block.pen;
        else if (block.move) {
          const distance = number(value(block.move)), angle = state.heading * Math.PI / 180, from = [state.x, state.y];
          state.x += distance * Math.sin(angle); state.y += distance * Math.cos(angle);
          if (state.pen) state.segments.push([...from, state.x, state.y].map(round));
        } else if (block.turn) { const angle = number(value(block.turn)) * block.sign; state.turned = round(state.turned + angle); state.heading = round(((state.heading + angle) % 360 + 360) % 360); }
        else if (block.face) state.heading = number(value(block.face));
        else if (block.x) state.x = number(value(block.x));
        else if (block.say) state.said.push(value(block.say));
        else if (block.play) state.notes.push(value(block.play));
        else if (block.ask) { const reply = queue.shift() ?? ''; state.asked.push([block.ask, reply]); if (block.into in state.vars) state.vars[block.into] = reply; }
        else if (block.add) listOf(block.list).push(value(block.add));
        else if (block.insert) listOf(block.list).splice(number(value(block.index)) - 1, 0, value(block.insert));
        else if (block.replace) { const at = number(value(block.index)) - 1; if (at in listOf(block.list)) listOf(block.list)[at] = value(block.replace); }
        else if (block.clear) state.lists[block.clear] = [];
        else if (block.remove) { const at = number(value(block.remove)) - 1; if (at >= 0) listOf(block.list).splice(at, 1); }
        else if (block.swap) { const items = listOf(block.list), [a, b] = block.swap.map(node => number(value(node)) - 1); if (a in items && b in items) [items[a], items[b]] = [items[b], items[a]]; }
        else if (block.set) state.vars[block.set] = value(block.to);
        else if (block.change) state.vars[block.change] = round(number(state.vars[block.change]) + number(value(block.by)));
        else if (block.call) {
          const inputs = block.inputs.map(value), definition = program.find(item => item.define === block.call);
          if (definition) { if (body(definition.body, Object.fromEntries(definition.inputs.map((name, at) => [name, inputs[at] ?? '']))) === STOP) return STOP; }
          else if (library[block.call]) library[block.call](state, inputs, next);
          else fail(`還沒有定義「${block.call}」`);
        }
        if (!block.repeat && !block.until && !block.test) snapshot(block.line);
      }
    }
    try {
      program = parse(lines, vars, lists);
      // 帽子積木下面的積木放在同一層：把它們接到帽子的開口，各自成為一段程式。
      for (const event of events) for (const hat of program.filter(block => block.hat === event)) body(hat.body, {});
    } catch (error) {
      if (!error.student && !(error instanceof RangeError)) throw error;
      state.error = error.student ? error.message : '自己呼叫自己，停不下來';
    }
    if (state.endless) state.error = '一直重複，停不下來';
    return state;
  }

  // ---- 畫面 ----
  // 用文字說明畫出來的線：幾條、多長、每次轉幾度、有沒有斷開、有沒有回到起點。縮放後看起來一樣的兩張圖，靠這裡分得出來。
  // angles 設成 false 時不說角度；提示用，才不會直接說出答案。
  function describe(segments, { angles = true } = {}) {
    if (!segments.length) return '沒有畫出線';
    const tidy = value => show(Math.round(value * 10) / 10), list = (values, most) => values.length > most ? `${values.slice(0, most).join('、')}…` : values.join('、');
    const lengths = segments.map(([a, b, c, d]) => tidy(Math.hypot(c - a, d - b))), heading = ([a, b, c, d]) => Math.atan2(c - a, d - b) * 180 / Math.PI;
    const joined = segments.slice(1).map((line, at) => Math.hypot(line[0] - segments[at][2], line[1] - segments[at][3]) < .5);
    const turns = segments.slice(1).flatMap((line, at) => {
      if (!joined[at]) return [];
      const angle = ((heading(line) - heading(segments[at])) % 360 + 360) % 360;
      return [angle > 180.05 ? `左轉 ${tidy(360 - angle)} 度` : `右轉 ${tidy(angle)} 度`];
    }), pieces = joined.filter(together => !together).length + 1;
    // 連續一樣的合在一起，例如「右轉 60 度 5 次」。
    const runs = turns.reduce((all, turn) => { if (all.at(-1)?.[0] === turn) all.at(-1)[1] += 1; else all.push([turn, 1]); return all; }, []).map(([turn, count]) => count > 1 ? `${turn} ${count} 次` : turn);
    const same = values => new Set(values).size === 1;
    const said = [`畫了 ${segments.length} 條線`, same(lengths) ? `每條 ${lengths[0]} 點` : `長度依序是 ${list(lengths, 6)}`];
    if (angles && turns.length) said.push(same(turns) ? `每次${turns[0]}` : `依序${list(runs, 3)}`);
    if (pieces > 1) said.push(`分成 ${pieces} 段沒有連在一起`);
    said.push(Math.hypot(segments.at(-1)[2] - segments[0][0], segments.at(-1)[3] - segments[0][1]) < .5 ? '最後回到起點' : '最後沒有回到起點');
    return said.join('，');
  }
  const escape = value => String(value).replace(/[&<>"']/g, mark => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[mark]);
  // 把畫出來的線縮放到固定大小的小舞台。
  function drawing(segments) {
    const xs = segments.flatMap(([a, , b]) => [a, b]), ys = segments.flatMap(([, a, , b]) => [a, b]);
    const left = Math.min(...xs), top = Math.min(...ys.map(y => -y)), size = Math.max(Math.max(...xs) - left, Math.max(...ys.map(y => -y)) - top, 1);
    const pad = size * .06, width = size + pad * 2;
    return `<svg class="practice-stage__drawing" viewBox="${[left - pad - (size - (Math.max(...xs) - left)) / 2, top - pad - (size - (Math.max(...ys.map(y => -y)) - top)) / 2, width, width].map(value => value.toFixed(2)).join(' ')}" role="img" aria-label="畫出 ${segments.length} 條線">${segments.map(([x1, y1, x2, y2]) => `<line x1="${x1}" y1="${-y1}" x2="${x2}" y2="${-y2}"/>`).join('')}</svg>`;
  }
  // 執行結果：說的話、畫的圖、演奏的音、清單和變數，有什麼就顯示什麼。
  function stage(state, { vars = [], lists = [] } = {}) {
    const rows = [], row = (label, value) => rows.push(`<li><span>${escape(label)}</span> <strong>${escape(value)}</strong></li>`);
    for (const [question, reply] of state.asked) row(`輸入${question}`, show(reply));
    if (state.segments.length) row('畫圖', describe(state.segments).replace('畫了 ', ''));
    if (state.said.length) row('說出', state.said.slice(-6).map(show).join('、'));
    if (state.notes.length) row('演奏', state.notes.slice(0, 16).map(show).join('、'));
    for (const name of lists) row(name, state.lists[name].length ? state.lists[name].map(show).join('、') : '（空的）');
    for (const name of vars) row(name, show(state.vars[name]) || '（空的）');
    if (state.error) rows.push(`<li class="practice-stage__error">${escape(state.error)}</li>`);
    else if (!state.steps) rows.push('<li class="practice-stage__error">角色沒有動作</li>');
    return `${state.segments.length ? drawing(state.segments) : ''}<ul>${rows.join('')}</ul>`;
  }

  const api = { parse, run, stage, drawing, describe, show, categoryOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.PracticeBlocks = api;
})();

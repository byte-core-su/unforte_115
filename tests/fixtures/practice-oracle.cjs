// 第二套獨立寫的執行方法，只給測試用：把積木文字逐行翻成 JavaScript 再執行。
// 和 practice-blocks.js 不共用任何程式碼；兩邊結果相同，題目的答案才可信。
const names = text => `$[${JSON.stringify(text)}]`;

function expression(text, scope) {
  const strings = [];
  let code = text.trim().replace(/「([^」]*)」/g, (_, value) => `\u0001${strings.push(value) - 1}\u0002`);
  const known = [...scope.vars, ...scope.lists, ...scope.inputs, 'x 座標', '方向'].sort((a, b) => b.length - a.length);
  const marks = [];
  for (const name of known) code = code.split(name).join(`\u0003${marks.push(name) - 1}\u0004`);
  const name = index => marks[index];
  // 由內往外處理「清單的第 … 項」，索引本身可能是算式。
  code = code.replace(/隨機取數 (\S+) 到 (.+)$/, 'random(($1),($2))');
  code = code.replace(/\u0003(\d+)\u0004的長度/g, (_, index) => `${names(name(index))}.length`);
  while (/\u0003(\d+)\u0004的第/.test(code)) code = code.replace(/\u0003(\d+)\u0004的第 ((?:(?!的第).)*?) 項/, (_, index, at) => `item(${names(name(index))},(${at}))`);
  code = code.replace(/\u0003(\d+)\u0004/g, (_, index) => name(index) === 'x 座標' ? 'Math.round(turtle.x*1e6)/1e6' : name(index) === '方向' ? 'turtle.heading' : names(name(index)));
  const compare = part => {
    const [, left, sign, right] = part.match(/^(.*?)([＝＞＜≥≤])(.*)$/) || [];
    return sign ? `test(${math(left)},"${sign}",${math(right)})` : math(part);
  };
  const math = part => part.replace(/＋/g, '+').replace(/－/g, '-').replace(/×/g, '*').replace(/÷/g, '/').replace(/([+*/-]) -/g, '$1 -');
  code = code.split(' 或 ').map(part => part.split(' 而且 ').map(compare).join(' && ')).join(' || ');
  // 加法兩邊要當成數字；題庫沒有把文字相加的情況。
  return code.replace(/\u0001(\d+)\u0002/g, (_, index) => JSON.stringify(strings[index]));
}

function run(lines, { vars = [], lists = [], answers = [], start = {}, events = ['綠旗'], seed = 1, library = {} } = {}) {
  const inputs = [...new Set(lines.flatMap(line => line.match(/^定義 .+（(.*)）$/)?.[1].split('、').filter(Boolean) || []))], scope = { vars, lists, inputs };
  const e = text => `(sound(${expression(text, scope)}))`, output = [], stack = [];
  const depthOf = line => (line.length - line.trimStart().length) / 2;
  const rules = [
    [/^當(.+)被.+$/, event => `on[${JSON.stringify(event)}].push(() => {`], [/^定義 (.+)（(.*)）$/, (name, list) => `make[${JSON.stringify(name)}] = (${list ? list.split('、').map((_, index) => `p${index}`).join() : ''}) => {${list ? list.split('、').map((input, index) => `const old${index} = ${names(input)}; ${names(input)} = p${index};`).join('') : ''}`],
    [/^重複直到 (.+)$/, test => `while (!${e(test)}) { tick();`], [/^重複 (.+) 次$/, count => `for (let n${output.length} = Math.round(${e(count)}); n${output.length} > 0; n${output.length}--) { tick();`],
    [/^如果 (.+)$/, test => `if ${e(test)} {`], [/^否則$/, () => 'else {'], [/^停止這個程式$/, () => 'throw stop;'], [/^下筆$/, () => 'turtle.pen = true;'], [/^停筆$/, () => 'turtle.pen = false;'],
    [/^移動 (.+) 點$/, distance => `walk(${e(distance)});`], [/^右轉 (.+) 度$/, angle => `turtle.heading = turn(turtle.heading + ${e(angle)});`], [/^左轉 (.+) 度$/, angle => `turtle.heading = turn(turtle.heading - ${e(angle)});`],
    [/^面向 (.+) 度$/, angle => `turtle.heading = ${e(angle)};`], [/^x 座標設為 (.+)$/, x => `turtle.x = ${e(x)};`], [/^說出 (.+)$/, words => `said.push(${e(words)});`], [/^演奏 (.+)$/, note => `notes.push(${e(note)});`],
    [/^詢問.+，存入 (.+)$/, name => `${names(name)} = replies.shift();`], [/^添加 (.+) 到 (.+)$/, (item, list) => `${names(list)}.push(${e(item)});`],
    [/^插入 (.+) 到 (.+)的第 (.+) 項$/, (item, list, at) => `${names(list)}.splice(${e(at)} - 1, 0, ${e(item)});`], [/^替換 (.+?)的第 (.+?) 項為 (.+)$/, (list, at, item) => `put(${names(list)}, ${e(at)}, ${e(item)});`],
    [/^刪除 (.+)的所有項目$/, list => `${names(list)}.length = 0;`], [/^刪除 (.+?)的第 (.+) 項$/, (list, at) => `if (${e(at)} > 0) ${names(list)}.splice(${e(at)} - 1, 1);`],
    [/^交換 (.+?)的第 (.+) 項和第 (.+) 項$/, (list, a, b) => `exchange(${names(list)}, ${e(a)}, ${e(b)});`], [/^(.+?)設為 (.+)$/, (name, value) => `${names(name)} = ${e(value)};`],
    [/^(.+?)改變 (.+)$/, (name, value) => `${names(name)} = Number(${names(name)}) + ${e(value)};`],
    [/^(.+)（(.*)）$/, (name, list) => `callBlock(${JSON.stringify(name)}, [${list ? list.split('、').map(e).join() : ''}]);`]
  ];
  // 帽子積木同一層的積木都屬於它，直到下一個帽子。
  const opens = text => /^(當|定義|重複|如果|否則)/.test(text);
  for (const line of lines) {
    const depth = depthOf(line), text = line.trim(), [pattern, write] = rules.find(([rule]) => rule.test(text));
    while (stack.length && stack.at(-1).depth >= depth) output.push(stack.pop().end);
    output.push(write(...text.match(pattern).slice(1)));
    if (opens(text)) {
      const list = text.match(/^定義 .+（(.*)）$/)?.[1];
      stack.push({ depth, end: text.startsWith('當') ? '});' : `${list ? list.split('、').map((input, index) => `${names(input)} = old${index};`).join('') : ''}};` .replace(/;$/, text.startsWith('定義') ? ';' : '') });
    }
  }
  while (stack.length) output.push(stack.pop().end);
  const $ = Object.create(null), state = { said: [], notes: [], lines: [] };
  for (const name of vars) $[name] = start[name] ?? 0;
  for (const name of lists) $[name] = [...(start[name] || [])];
  const stop = Symbol('stop'), on = { 綠旗: [], 空白鍵: [] }, make = {}, turtle = { x: 0, y: 0, heading: 90, pen: false };
  let steps = 0, value = seed;
  const next = () => (value = value * 48271 % 2147483647) / 2147483647;
  const tick = () => { if (++steps > 3000) throw Error('endless'); };
  const number = input => { if (input === '' || !Number.isFinite(Number(input))) throw Error('number'); return Number(input); };
  const test = (a, sign, b) => {
    const both = a !== '' && b !== '' && !Number.isNaN(Number(a)) && !Number.isNaN(Number(b)), [x, y] = both ? [Number(a), Number(b)] : [String(a), String(b)];
    return { '＝': x === y, '＞': x > y, '＜': x < y, '≥': x >= y, '≤': x <= y }[sign];
  };
  const helpers = {
    sound: result => { if (typeof result === 'number' && !Number.isFinite(result)) throw Error('divide'); return result; },
    $, on, make, turtle, stop, tick, test, said: state.said, notes: state.notes, replies: [...answers],
    item: (list, at) => list[at - 1] ?? '', put: (list, at, item) => { if (at >= 1 && at <= list.length) list[at - 1] = item; },
    exchange: (list, a, b) => { if ([a, b].every(at => at >= 1 && at <= list.length)) { const keep = list[a - 1]; list[a - 1] = list[b - 1]; list[b - 1] = keep; } },
    random: (low, high) => number(low) + Math.floor(next() * (number(high) - number(low) + 1)), turn: angle => (angle % 360 + 360) % 360,
    walk: distance => { const { x, y } = turtle, angle = turtle.heading / 180 * Math.PI; turtle.x += distance * Math.sin(angle); turtle.y += distance * Math.cos(angle); if (turtle.pen) state.lines.push([x, y, turtle.x, turtle.y]); },
    callBlock: (name, inputs) => {
      if (make[name]) { tick(); make[name](...inputs); return; }
      const view = Object.defineProperties({}, Object.fromEntries(lists.map(list => [list, { enumerable: true, get: () => $[list], set(items) { $[list] = items; } }])));
      library[name]({ vars: $, lists: view }, inputs, next);
    }
  };
  try {
    new Function(...Object.keys(helpers), output.join('\n'))(...Object.values(helpers));
    for (const event of events) for (const script of on[event]) try { script(); } catch (error) { if (error !== stop) throw error; }
  } catch (error) { state.error = error.message; }
  return { ...state, vars: Object.fromEntries(vars.map(name => [name, $[name]])), lists: Object.fromEntries(lists.map(name => [name, $[name]])) };
}
module.exports = { run };

// 把 Python 的英文錯誤翻成國中生看得懂的話。只說明語法怎麼修，不提題目的解法。
const wide = { '（': '(', '）': ')', '，': ',', '：': ':', '；': ';', '“': '"', '”': '"', '‘': "'", '’': "'", '＂': '"', '＇': "'", '「': '"', '」': '"', '＝': '=', '＋': '+', '－': '-', '＊': '*', '／': '/', '＜': '<', '＞': '>', '［': '[', '］': ']', '【': '[', '】': ']', '％': '%', '＃': '#', '　': '半形空格', '、': ',', '。': '.' };
const known = ['print', 'input', 'int', 'float', 'str', 'range', 'len', 'for', 'while', 'if', 'elif', 'else', 'def', 'return', 'import', 'break', 'continue', 'sorted', 'sum', 'max', 'min', 'type', 'list', 'dict', 'True', 'False', 'None', 'append', 'math'];

function distance(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let last = row[0]; row[0] = i;
    for (let j = 1; j <= b.length; j++) { const keep = row[j]; row[j] = Math.min(row[j] + 1, row[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1)); last = keep; }
  }
  return row[b.length];
}
function similar(name, code) {
  const names = new Set([...known, ...(code.match(/\b[A-Za-z_]\w*(?=\s*(?:=(?!=)|,.*=|\bin\b))/g) || []), ...[...code.matchAll(/\bdef\s+(\w+)\s*\(([^)]*)\)/g)].flatMap(m => [m[1], ...m[2].split(',').map(x => x.trim())])]);
  names.delete(name); names.delete('');
  const exact = [...names].find(item => item.toLowerCase() === name.toLowerCase());
  return exact || [...names].filter(item => item.length > 2 && distance(item, name) <= (name.length > 4 ? 2 : 1)).sort((a, b) => distance(a, name) - distance(b, name))[0];
}
const blockWord = message => (message.match(/after '?(\w+)'?|after (\w+) definition/) || []).slice(1).find(Boolean);
const typeNames = { str: '文字', int: '整數', float: '小數', list: '清單', dict: '字典', NoneType: '沒有結果（None）', bool: '真假值', function: '函式', builtin_function_or_method: '函式' };
const typeName = name => typeNames[name] || name;

function explain(type, message, line, code) {
  let m;
  if (type === 'SyntaxError') {
    if ((m = message.match(/invalid (?:non-printable )?character '?(.)?'? ?\(?U\+([0-9A-F]+)/))) {
      const mark = String.fromCodePoint(parseInt(m[2], 16)), to = wide[mark];
      return to ? { title: `用到全形的「${mark}」`, fix: to.length > 1 ? '把它刪掉，改按一般的空白鍵。' : `切換成英文輸入法，把「${mark}」改成半形的 ${to} 。`, mark } : { title: `多了 Python 看不懂的「${mark}」`, fix: '中文字要放在引號裡，其他符號請刪掉。', mark };
    }
    if (/unterminated (triple-quoted )?(f-)?string/.test(message)) return { title: '引號沒有成對', fix: '文字的前面和後面都要有引號，而且要同一種。' };
    if ((m = message.match(/'(.)' was never closed/))) return { title: `有一個 ${m[1]} 沒有關起來`, fix: `從這一行的 ${m[1]} 開始數，補上對應的 ${{ '(': ')', '[': ']', '{': '}' }[m[1]] || '括號'} 。`, mark: m[1] };
    if ((m = message.match(/unmatched '(.)'/))) return { title: `多了一個 ${m[1]}`, fix: '左右括號的數量要一樣，把多的刪掉，或補上前面少的。', mark: m[1] };
    if ((m = message.match(/closing parenthesis '(.)' does not match opening parenthesis '(.)'/))) return { title: `${m[2]} 和 ${m[1]} 不是一對`, fix: '用哪一種括號開始，就用同一種結束。', mark: m[1] };
    if (/expected ':'/.test(message)) return { title: '這一行最後少了冒號', fix: 'if、elif、else、for、while、def 的那一行，最後要加半形的 : 。' };
    if (/Maybe you meant '==' or ':=' instead of '='/.test(message)) return { title: '比較時少了一個等號', fix: '= 是把值存進變數；比較是不是一樣，要用 == 。', mark: '=' };
    if (/cannot assign to/.test(message)) return { title: '等號左邊要放變數名稱', fix: '右邊算出結果，再存進左邊的變數。左邊不能是數字、文字或算式。' };
    if (/forgot a comma/.test(message)) return { title: '兩個項目中間少了逗號', fix: '括號裡放兩個以上的東西時，中間要用半形逗號隔開。' };
    if (/Missing parentheses in call to '(\w+)'/.test(message)) return { title: `${message.match(/'(\w+)'/)[1]} 後面少了括號`, fix: '把要輸出的內容放進 ( ) 裡。' };
    if (/leading zeros/.test(message)) return { title: '數字前面不能多寫 0', fix: '例如 08 要寫成 8 。' };
    if (/outside (function|loop)|not properly in loop/.test(message)) return { title: `${message.match(/'(\w+)'/)?.[1] || '這個指令'} 放錯位置`, fix: '檢查縮排：return 要在函式裡，break 和 continue 要在迴圈裡。' };
    if (/invalid decimal literal/.test(message)) return { title: '數字和文字黏在一起', fix: '名稱不能用數字開頭；數字和文字中間要有運算符號或逗號。' };
    if (/^\s*(else|elif)\b/.test(line)) return { title: 'else 或 elif 找不到對應的 if', fix: '檢查它有沒有和 if 對齊，上面的內容有沒有縮排。' };
    return { title: '這一行的寫法 Python 看不懂', fix: '依序檢查：括號和引號有沒有成對、有沒有少逗號、指令有沒有拼對。' };
  }
  if (type === 'IndentationError' || type === 'TabError') {
    if (type === 'TabError') return { title: 'Tab 和空格混在一起', fix: '把這一行前面的空白刪掉，重新按 Tab 鍵縮排。' };
    if (/expected an indented block/.test(message)) return { title: `${blockWord(message) || '冒號'} 下面的內容要縮排`, fix: '在這一行最前面按一次 Tab，往右移四格。' };
    if (/unexpected indent/.test(message)) return { title: '這一行前面多了空格', fix: '不在 if、迴圈或函式裡面的程式，要靠最左邊。' };
    return { title: '這一行沒有和上面對齊', fix: '同一層的程式，前面的空格數要一樣。' };
  }
  if (type === 'NameError' || type === 'UnboundLocalError') {
    const name = message.match(/(?:name|variable) '([^']+)'/)?.[1] || '';
    if (type === 'UnboundLocalError') return { title: `${name} 還沒有值就拿來用`, fix: '在函式裡面，先用 = 設定它的值，再使用。', mark: name };
    if (/[^\x00-\x7f]/.test(name)) return { title: `「${name}」沒有加引號`, fix: '直接寫出來的文字，前後都要加半形引號。', mark: name };
    const near = similar(name, code);
    if (near && near.toLowerCase() === name.toLowerCase()) return { title: `${name} 的大小寫不對`, fix: `Python 會分大小寫，要寫成 ${near} 。`, mark: name };
    if (near) return { title: `Python 不認識 ${name}`, fix: `是不是要寫 ${near} ？請檢查拼字。`, mark: name };
    return { title: `Python 不認識 ${name}`, fix: `如果是文字，要加引號；如果是變數，要先用 ${name} = … 設定它的值。`, mark: name };
  }
  if (type === 'TypeError') {
    if ((m = message.match(/can only concatenate str \(not "(\w+)"\) to str/))) return { title: `文字不能直接加${typeName(m[1])}`, fix: '要計算，先用 int() 或 float() 把文字變成數字；要一起顯示，在 print() 裡用逗號隔開。' };
    if ((m = message.match(/unsupported operand type\(s\) for ([^:]+): '(\w+)' and '(\w+)'/))) return { title: `${typeName(m[2])}和${typeName(m[3])}不能用 ${m[1]} 計算`, fix: '兩邊都要是數字。input() 讀到的是文字，要先轉換。' };
    if ((m = message.match(/'(\S+)' not supported between instances of '(\w+)' and '(\w+)'/))) return { title: `${typeName(m[2])}和${typeName(m[3])}不能比大小`, fix: 'input() 讀到的是文字，要先用 int() 或 float() 變成數字。' };
    if ((m = message.match(/'(\w+)' object is not callable/))) return { title: `${typeName(m[1])}後面不能接括號`, fix: '檢查是不是少了乘號或逗號，或是把 print 這類名稱拿去當變數。' };
    if ((m = message.match(/missing (\d+) required positional argument/))) return { title: `呼叫函式時少給了 ${m[1]} 個值`, fix: '看看 def 那一行有幾個參數，呼叫時就要給幾個。' };
    if (/takes .* positional argument.* but/.test(message)) return { title: '呼叫函式時給的值太多了', fix: '看看 def 那一行有幾個參數，呼叫時就給幾個。' };
    if ((m = message.match(/'(\w+)' object is not iterable/))) return { title: `${typeName(m[1])}不能一個一個取出來`, fix: 'for 後面要放清單或 range()。要重複幾次，寫 range(次數)。' };
    if ((m = message.match(/'(\w+)' object is not subscriptable/))) return { title: `${typeName(m[1])}不能用 [ ] 取值`, fix: '[ ] 只能用在清單、字典和文字後面。' };
    if (/can't multiply sequence|cannot be interpreted as an integer/.test(message)) return { title: '這裡需要整數', fix: 'input() 讀到的是文字，要先用 int() 變成整數。' };
    if (/list indices must be integers|string indices must be/.test(message)) return { title: '[ ] 裡面要放整數', fix: '第一項是 0，第二項是 1。' };
    return { title: '資料的種類不對', fix: '用 type() 看看這一行的資料是文字還是數字。' };
  }
  if (type === 'ValueError') {
    if ((m = message.match(/invalid literal for int\(\) with base \d+: (.*)/))) return { title: `${m[1] === "''" ? '空白的一行' : m[1]} 不能變成整數`, fix: /^'-?\d+\.\d+'$/.test(m[1]) ? '有小數點的數字要用 float()。' : '看看「輸入資料」那一行是不是數字，有沒有多空一行。' };
    if ((m = message.match(/could not convert string to float: (.*)/))) return { title: `${m[1] === "''" ? '空白的一行' : m[1]} 不能變成數字`, fix: '看看「輸入資料」那一行是不是數字，有沒有多空一行。' };
    return { title: '給的值不合適', fix: '檢查這一行用到的資料內容。' };
  }
  if (type === 'ZeroDivisionError') return { title: '除數是 0', fix: '數字不能除以 0。先判斷，再計算。' };
  if (type === 'IndexError') return { title: '取的位置超過清單範圍', fix: '第一項的位置是 0，最後一項是「長度減 1」。空清單沒有任何一項可以取。' };
  if (type === 'KeyError') return { title: `字典裡沒有 ${message}`, fix: '先用 in 檢查有沒有這個名稱，也檢查有沒有打錯字或多空格。' };
  if (type === 'AttributeError') {
    m = message.match(/'(\w+)' object has no attribute '(\w+)'/);
    const near = m && similar(m[2], 'append = 0\nsort = 0\nstrip = 0\njoin = 0\nremove = 0\nsqrt = 0\npi = 0');
    return { title: m ? `${typeName(m[1])}沒有 ${m[2]} 這個功能` : '沒有這個功能', fix: near ? `是不是要寫 ${near} ？請檢查拼字。` : '檢查點後面的名稱有沒有拼對。', mark: m?.[2] };
  }
  if (type === 'EOFError') return { title: '輸入資料不夠', fix: '每執行一次 input()，就要有一行資料。補上資料，或檢查迴圈有沒有停下來。' };
  if (type === 'RecursionError') return { title: '函式一直呼叫自己，停不下來', fix: '檢查函式裡面是不是又寫了自己的名字。' };
  if (type === 'ModuleNotFoundError') return { title: '找不到這個工具', fix: '檢查 import 後面的名稱。這裡只能用 Python 內建的工具，例如 math。' };
  if (type === 'RuntimeError' && /20,000/.test(message)) return { title: '輸出太多了', fix: '迴圈可能停不下來，檢查停止的條件。' };
  return { title: '程式在這裡停住了', fix: '先看這一行，再用「逐行執行」找出是哪一步開始不對。' };
}

export function explainError(error, code = '') {
  const source = String(code).split('\n'), number = Number(error?.line) || null;
  const line = number ? source[number - 1] ?? '' : '';
  const message = String(error?.message || '').replace(/ \((?:detected at line \d+; )?student\.py, line \d+\)$/, '').replace(/ \(detected at line \d+\)/, '');
  const guide = explain(error?.type, message, line, String(code));
  return { ...guide, line: number, source: line, mark: guide.mark && line.includes(guide.mark) ? guide.mark : '', original: `${error?.type || ''}: ${message}` };
}
// 逾時沒有行號，另外說明。
export const timeoutGuide = { title: '程式停不下來', fix: '超過 8 秒，已經幫你停止。檢查迴圈的條件：每一輪有沒有東西在改變？', line: null, source: '', mark: '', original: '執行超過 8 秒' };

// 逐行比較預期輸出和學生的輸出，指出第一個不同的地方。比對規則和 runner.py 相同：只能省略最後一次換行。
const lines = text => String(text ?? '').replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
const sameNumber = (a, b) => {
  const x = Number(a), y = Number(b);
  return a.trim() !== '' && b.trim() !== '' && Number.isFinite(x) && Number.isFinite(y) && Math.abs(x - y) <= Math.max(1e-9 * Math.max(Math.abs(x), Math.abs(y)), 1e-12);
};
const half = text => text.normalize('NFKC');

function note(expected, actual, numeric) {
  if (actual === undefined) return '這一行還沒有輸出。';
  if (expected === undefined) return '多輸出了這一行。';
  if (actual === '') return '這一行是空的。';
  if (expected === '') return '這一行應該是空的。';
  if (expected.replace(/\s/g, '') === actual.replace(/\s/g, '')) return actual.length > expected.length ? '多了空格。' : actual.length < expected.length ? '少了空格。' : '空格的位置不同。';
  if (half(expected) === half(actual)) return '全形和半形不同。';
  if (expected.toLowerCase() === actual.toLowerCase()) return '大小寫不同。';
  if (numeric || (Number.isFinite(Number(expected)) && Number.isFinite(Number(actual)))) return '算出來的數字不同。';
  if (expected.startsWith(actual)) return '後面還少了內容。';
  if (actual.startsWith(expected)) return '後面多了內容。';
  return '內容不同。';
}

export function compareOutput(expected, actual, { numeric = false } = {}) {
  const want = lines(expected), got = actual === '' || actual === undefined ? [] : lines(actual);
  if (want.length === 1 && want[0] === '' && !got.length) return { same: true, rows: [], first: null };
  const rows = [];
  for (let i = 0; i < Math.max(want.length, got.length); i++) {
    const a = want[i], b = got[i];
    const same = a === b || (numeric && a !== undefined && b !== undefined && sameNumber(a, b));
    let at = 0;
    if (!same && a !== undefined && b !== undefined) while (at < Math.min(a.length, b.length) && a[at] === b[at]) at++;
    rows.push({ line: i + 1, expected: a, actual: b, same, at, note: same ? '' : note(a, b, numeric) });
  }
  return { same: rows.every(row => row.same), rows, first: rows.find(row => !row.same) || null };
}
// 空格看不見，換成記號學生才找得到。
export const visible = text => text.replaceAll(' ', '␣').replaceAll('\t', '⇥');

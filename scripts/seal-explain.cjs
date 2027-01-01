// 把離堂說明題的草稿寫進 explain-task.js。草稿含答案，請放在專案外面，不要上傳。
// 用法：node scripts/seal-explain.cjs <草稿.txt>
// 草稿每題九行：@代號 題目、三句對的（因為、所以、例如）、三句不對的（同樣順序）、一行回想提示；# 開頭且不在題目裡的第一行是備註。
const crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path');

function seal(draft, random = max => crypto.randomInt(max)) {
  const blocks = draft.split(/^@/m).slice(1).map(block => block.split(/\r?\n/).map(line => line.trim()).filter(Boolean));
  return blocks.map(([head, ...lines]) => {
    const [, key, q] = head.match(/^(\S+)\s+(.+)$/) || [];
    if (!key || lines.length !== 7) throw new Error(`${head}：要有 3 句對的、3 句不對的和 1 行提示。`);
    if (new Set(lines).size !== 7) throw new Error(`${head}：有重複的句子。`);
    const order = [0, 1, 2, 3, 4, 5];
    for (let i = 5; i > 0; i--) { const j = random(i + 1); [order[i], order[j]] = [order[j], order[i]]; }
    const salt = crypto.randomBytes(12).toString('hex');
    const answer = [0, 1, 2].map(line => order.indexOf(line)).join('-');
    return [key, { q, cards: order.map(line => lines[line]), look: lines[6], seal: `${salt}.${crypto.createHash('sha256').update(`${salt}:${answer}`).digest('hex')}` }];
  });
}

if (require.main === module) {
  const file = path.join(__dirname, '..', 'explain-task.js'), source = fs.readFileSync(file, 'utf8');
  const start = source.indexOf('  const questions = {\n'), end = source.indexOf('\n  };\n', start);
  if (!process.argv[2] || start < 0 || end < 0) { console.error('用法：node scripts/seal-explain.cjs <草稿.txt>'); process.exit(1); }
  const text = value => `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  const rows = seal(fs.readFileSync(process.argv[2], 'utf8')).map(([key, item]) => `    ${text(key)}: { q: ${text(item.q)},\n      cards: [${item.cards.map(text).join(',\n        ')}],\n      look: ${text(item.look)},\n      seal: '${item.seal}' }`);
  fs.writeFileSync(file, `${source.slice(0, start)}  const questions = {\n${rows.join(',\n')}${source.slice(end)}`);
  console.log(`已更新 ${rows.length} 題。`);
}
module.exports = { seal };

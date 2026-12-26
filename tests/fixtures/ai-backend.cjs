// 離堂題 AI 判讀的假後端和例句；單元測試與 scripts/check-student-flow.cjs 共用。不會連到真的 Claude。
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', '..', file), 'utf8');

// 在 Node 模擬 Apps Script 的服務，讓真正的 Code.gs 執行。
function backend({ properties = {}, claude } = {}) {
  const store = { CLAUDE_API_KEY: 'test-key', CLASS_CODE: 'Blue Whale', ...properties };
  const cache = new Map(), calls = [], rows = [], waits = [];
  const reply = (status, body) => ({ getResponseCode: () => status, getContentText: () => typeof body === 'string' ? body : JSON.stringify(body) });
  const sheet = { appendRow: row => rows.push(row), setFrozenRows() {}, getRange: () => ({ getValue: () => '沒通過的原因' }) };
  const context = {
    console: { error() {}, warn() {}, log() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: name => store[name] ?? null, setProperty: (name, value) => { store[name] = value; } }) },
    CacheService: { getScriptCache: () => ({ get: key => cache.get(key) ?? null, put: (key, value) => cache.set(key, value) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    Utilities: { base64EncodeWebSafe: bytes => bytes.toString('base64url'), computeDigest: (_, text) => crypto.createHash('sha256').update(text).digest(),
      DigestAlgorithm: {}, Charset: {}, formatDate: () => '2026-12-25', sleep: ms => waits.push(ms) },
    ContentService: { createTextOutput: text => ({ text, setMimeType() { return this; } }), MimeType: {} },
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => sheet }) },
    UrlFetchApp: { fetch(url, options) {
      calls.push({ url, options, body: JSON.parse(options.payload) });
      return reply(...(claude ? claude(calls.length) : [200, { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '{"verdict":"pass","reason":"ok","message":"你說到一圈固定 360 度了。"}' }] }]));
    } }
  };
  vm.createContext(context);
  vm.runInContext(read('backend/Code.gs'), context);
  const post = input => JSON.parse(context.doPost({ postData: { contents: typeof input === 'string' ? input : JSON.stringify({
    page: '1150703.html', sentence: '總轉角是 360 度', answer: '一圈都是360度，角越多每個就分越少', code: 'blue whale', client: 'abc123', ...input }) } }).text);
  return { context, store, calls, rows, waits, post };
}

// 每課兩句學生可能寫的正確說明；送出條件不可以擋下它們。
const good = {
  '1150701.html': ['沒接上的話按綠旗也不會執行', '因為要先有事件發生，下面的積木才會跑'],
  '1150702.html': ['因為重複的次數變多，加進去的數字也變多', 'n越大就要多加好幾個數'],
  '1150703.html': ['因為轉一圈都是360度，角越多每個分到越少', '一圈固定，要平均分給更多個角'],
  '1150704.html': ['先增加再移動的話第一次就已經變長了', '因為順序不一樣，用到的變數值也不同'],
  '1150705.html': ['只要寫一次就可以一直呼叫很方便', '要改的時候改一個地方就好了'],
  '1150706.html': ['因為越寬消耗越多，夠用就好不要浪費', '太寬會用掉很多資源，要省一點'],
  '1150801.html': ['因為要把全部都看完才知道真的沒有', '要從頭比到最後一個才能確定'],
  '1150802.html': ['沒有加1就會一直播同一個音', '這樣才會換到下一個，不然都停在原地'],
  '1150803.html': ['空的話筆數是0，除以0會壞掉', '因為沒有資料就沒辦法算平均會出錯'],
  '1150804.html': ['不刪掉的話同一個人可能又被抽中', '這樣下次才不會再選到重複的人'],
  '1150805.html': ['代表每個都比右邊小，已經排好了', '沒有要換的就是順序都對了，不用再做'],
  '1150806.html': ['哪裡有錯比較好找，也可以重複使用', '每個積木只做一件事，看起來比較清楚']
};
const junk = ['', '哈哈哈哈哈哈哈哈哈哈哈哈', 'asdfasdfasdfasdf', '1234567890123', '我不知道', '不知道啦隨便寫', '我我我我我不會寫這一題啦', '今天天氣很好我想要去打籃球', '早餐吃什麼好呢想睡覺了啦', '放學以後我要去便利商店買飲料', '因為比較好看所以才要這樣子做', '我每天都會先吃早餐再去上學的', '你猜猜看答案是什麼我不告訴你', '因為老師說這樣做所以我就這樣做'];

module.exports = { backend, good, junk };

/*
 * 離堂題的 AI 判讀（選用）。
 * 老師依 ai-setup.html 部署好後端，再把「網頁應用程式網址」貼在下一行；留空就不顯示，也不會連線。
 * 這個網址可以公開。API 金鑰只能放在後端，絕對不要寫在這裡。
 */
(() => {
  const endpoint = 'https://script.google.com/macros/s/AKfycbx7ccrcxgr_tU9Kz9DNy-WeBYVWlGYiWOJNcJz2l5ySyvLiSR7XU2RaeqDLa07vaPBm8g/exec';

  const maxLength = 200;
  const triesBeforeLater = 3;
  // 題目和詞要和 backend/Code.gs 的 QUESTIONS 一致，tests/ai-review.test.cjs 會核對。
  const lessons = {
    '1150701.html': { q: '為什麼積木要接在「當綠旗被點擊」下面？沒有接上會怎樣？', words: ['綠旗', '積木', '事件', '執行', '接', '開始', '跑', '啟動', '觸發', '動'] },
    '1150702.html': { q: 'N 變大時，總和為什麼也跟著變大？', words: ['總和', 'n', '次數', '數字', '加', '重複', '累', '變大', '變多'] },
    '1150703.html': { q: '為什麼邊數愈多，每次轉的角度愈小？', words: ['邊數', '角度', '360', '圈', '度', '分', '除', '角', '邊'] },
    '1150704.html': { q: '為什麼兩種放法，第一輪走的長度不同？', words: ['長度', '第一輪', '增加', '移動', '順序', '變數'] },
    '1150705.html': { q: '用函式畫圖形，比一直複製積木好在哪裡？', words: ['函式', '複製', '重複', '呼叫', '改', '一次', '短', '方便', '參數', '定義', '積木'] },
    '1150706.html': { q: '筆跡愈寬愈容易擋住，為什麼不直接用最寬的？', words: ['筆跡', '擋住', '消耗', '寬', '資源', '浪費', '省', '擋', '用量', '成本'] },
    '1150801.html': { q: '為什麼找不到的時候，要比的次數最多？', words: ['次數', '找不到', '清單', '全部', '整份', '最後', '比完', '比過', '比到', '看完', '看過', '每一'] },
    '1150802.html': { q: '讀取位置為什麼每次要加 1？沒有加會怎樣？', words: ['讀取位置', '加1', '下一個', '下一項', '同一', '重複', '音', '位置', '編號'] },
    '1150803.html': { q: '為什麼要先檢查清單是不是空的，再算平均？', words: ['清單', '平均', '空', '除', '0', '零', '筆數', '長度'] },
    '1150804.html': { q: '抽到的人，為什麼要從候選清單刪除？', words: ['候選清單', '抽到', '刪', '重複', '抽', '清單', '再選'] },
    '1150805.html': { q: '一整輪都沒有交換，為什麼就可以停止排序？', words: ['交換', '排序', '順序', '排好', '大小', '完成', '相鄰', '右邊', '左邊'] },
    '1150806.html': { q: '把程式拆成幾個自訂積木，有什麼好處？', words: ['積木', '拆', '分工', '重複', '找錯', '除錯', '好讀', '清楚', '修改', '方便', '分開', '看懂'] },
    // 以下是 Python Lab 的 12 個單元。
    'python-01.html': { q: '註解寫在程式裡，執行時為什麼不會出現在畫面上？', words: ['註解', '執行', '#', '井', '人', '說明', '電腦', 'python', '跳過', 'print', '輸出'] },
    'python-02.html': { q: 'print(name) 和 print("name") 的結果為什麼不同？', words: ['name', 'print', '引號', '變數', '文字', '內容', '存', '字串', '值'] },
    'python-03.html': { q: '輸入 80，直接相加為什麼會變成 8080？', words: ['相加', '8080', '文字', '字串', '數字', '型態', '轉', '接', 'int', 'input'] },
    'python-04.html': { q: '分數剛好 60 分時，條件寫 > 60 和 >= 60，結果為什麼不同？', words: ['分數', '條件', '60', '等於', '包含', '大於', '成立', '及格', '剛好'] },
    'python-05.html': { q: 'total = 0 為什麼要放在迴圈外面？放進迴圈裡會怎樣？', words: ['total', '迴圈', '歸零', '0', '重新', '每次', '每一', '累', '加'] },
    'python-06.html': { q: '外圈跑 2 次、內圈跑 3 次，為什麼總共會印 6 行？', words: ['外圈', '內圈', '每次', '每一', '每跑', '乘', '重新', '3'] },
    'python-07.html': { q: '為什麼要先檢查是不是 -1，再做計算？', words: ['檢查', '計算', '停止', '結束', '資料', '算進', '平方', '加', '記號'] },
    'python-08.html': { q: 'n 是 0 的時候，為什麼不能直接算平均？', words: ['平均', '0', '除', '清單', '空', '沒有', '筆', '錯誤'] },
    'python-09.html': { q: 'return 和 print 有什麼不同？為什麼函式要用 return？', words: ['return', 'print', '回傳', '顯示', '交回', '結果', '計算', '使用', '再用', '存'] },
    'python-10.html': { q: '商品編號是 1，為什麼要寫 prices[code - 1]，而不是 prices[code]？', words: ['編號', 'prices', '索引', '0', '第一', '開始', '位置', '減', '下一'] },
    'python-11.html': { q: '用 sorted(values) 排序以後，原來的清單為什麼沒有改變？', words: ['sorted', '清單', '新', '另', '原', '複製', '回傳', '排好'] },
    'python-12.html': { q: '計票前，為什麼要先用 in 檢查選項在不在字典裡？', words: ['檢查', '字典', '沒有', '不存在', '錯誤', '無效', '鍵', '選項', '名稱', '票'] }
  };

  const enabled = /^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/.test(endpoint);
  const storeKey = 'unforte:ai:v1';
  let memory = {};
  function store(patch) {
    try { memory = { ...memory, ...JSON.parse(localStorage.getItem(storeKey) || '{}') }; } catch { /* 無法讀取時只在這一頁記住。 */ }
    if (patch) {
      memory = { ...memory, ...patch };
      try { localStorage.setItem(storeKey, JSON.stringify(memory)); } catch { /* 同上。 */ }
    }
    return memory;
  }
  // 隨機代號只用來計次，不含學生資料。
  function client() {
    const saved = store().client;
    if (/^[a-z0-9]{12}$/.test(saved || '')) return saved;
    const made = [...crypto.getRandomValues(new Uint8Array(12))].map(value => 'abcdefghijkmnpqrstuvwxyz23456789'[value % 32]).join('');
    store({ client: made });
    return made;
  }

  // 送出條件：三項都符合才能問 AI，避免亂寫也花費額度。只擋明顯亂寫，不判斷對錯。
  // backend/Code.gs 有同一段，修改時兩邊要一起改。
  function precheck(text, question, words) {
    var plain = String(text).normalize('NFKC').toLowerCase().replace(/我?(不知道|不清楚|不曉得|看不懂|隨便寫?|亂寫)/g, '').replace(/[^\p{L}\p{N}]/gu, '');
    var asked = question.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    var fresh = 0;
    for (var i = 1; i < plain.length; i++) if (asked.indexOf(plain.slice(i - 1, i + 1)) < 0) fresh++;
    var kinds = new Set(plain.match(/\p{Script=Han}/gu) || []).size;
    return [
      plain.length >= 10,
      kinds >= 6 && fresh >= 4 && new Set(plain).size >= plain.length * 0.35 && !/(.)\1{3}/u.test(plain),
      words.some(function (word) { return plain.indexOf(word) >= 0; })
    ];
  }
  const careWords = /不想活|想死|自殺|自殘|割腕|傷害自己|活不下去/; // 求助訊息一律送出，由後端回覆，不花費額度。
  const letters = text => String(text).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  // 照抄畫面：和本頁文字連續 14 個字相同，或去掉相同的片段後，自己寫的不到 8 個字。
  // 先重述題目再說明原因是正常寫法，所以題目本身不算在 14 個字內。
  function copied(text, source, question) {
    const answer = letters(text), screen = letters(source), asked = letters(question);
    let own = 0;
    for (let at = 0; at < answer.length;) {
      let size = 0;
      while (at + size < answer.length && (screen.includes(answer.slice(at, at + size + 1)) || asked.includes(answer.slice(at, at + size + 1)))) size++;
      if (size >= 14 && !asked.includes(answer.slice(at, at + size))) return true;
      if (size >= 7) at += size;
      else { own++; at++; }
    }
    return own < 8;
  }
  // 整課的文字，包含目前收起來的步驟；不含作答區自己。
  function screenText(sentence) {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const parts = [sentence];
    while (walker.nextNode()) if (!walker.currentNode.parentElement?.closest('script, style, textarea, [data-lesson-ai]')) parts.push(walker.currentNode.data);
    return parts.join('');
  }
  function conditions(page, text, source = '') {
    const { q, words } = lessons[page];
    const done = precheck(text, q, words);
    done[1] = done[1] && !(source && copied(text, source, q));
    return done;
  }
  const canSend = (page, text, source) => careWords.test(text) || conditions(page, text, source).every(Boolean);

  // 告訴學生下一步補什麼。只談寫法和題目裡已有的詞，不透露答案。
  function advice(page, text, source = '') {
    const { q, words } = lessons[page];
    const done = conditions(page, text, source);
    const typed = text.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '');
    const count = typed.replace(/我?(不知道|不清楚|不曉得|看不懂|隨便寫?|亂寫)/g, '').length; // 和 precheck 算法相同。
    if (!typed) return '先寫下你的想法，有錯字沒關係。';
    if (careWords.test(text) || done.every(Boolean)) return '可以按「請 AI 看看」了。';
    if (/(.)\1{3}/u.test(text)) return '有個字連續重複了，先把它刪掉。';
    if (!done[0]) return typed.length > count && count < 4 ? '「不知道」不算字數。先寫你剛才操作時看到什麼。' : `再寫 ${10 - count} 個字。可以用「因為……所以……」把原因說完整。`;
    if (!done[1]) {
      if (precheck(text, q, words)[1]) return '這段和畫面上的文字太像了。看懂以後，換成自己的話寫。';
      if (new Set(text.match(/\p{Script=Han}/gu) || []).size < 6) return '用中文寫一句完整的話。';
      return precheck(text, '', words)[1] ? '和題目太像了。不用重抄題目，直接寫你的理由。' : '重複的字太多了，換個說法再寫一次。';
    }
    return `還沒說到這題在問什麼。再看看題目，把${examples(page)}寫進句子裡。`;
  }
  const examples = page => lessons[page].words.slice(0, 2).map(word => `「${word}」`).join('或');

  const escapeHtml = text => String(text ?? '').replace(/[&<>"']/g, mark => `&#${mark.charCodeAt(0)};`);
  const blank = () => ({ text: '', status: '', message: '', tries: 0, failed: [], failedAt: 0 });
  const remember = 6 * 60 * 60 * 1000; // 沒通過的句子記 6 小時，和後端相同；老師調整評分重點後才不會一直擋住。
  const hasFailed = (state, text) => Boolean(letters(text)) && state.failed.includes(letters(text));
  function restore(saved) {
    if (!saved || typeof saved !== 'object') return blank();
    return {
      text: String(saved.text ?? '').slice(0, maxLength),
      status: ['pass', 'retry', 'care', 'later'].includes(saved.status) ? saved.status : '',
      message: String(saved.message ?? '').slice(0, 200),
      tries: Math.max(0, Math.min(99, Number(saved.tries) || 0)),
      ...(Array.isArray(saved.failed) && Date.now() - saved.failedAt < remember ? { failed: saved.failed.map(String).slice(-10), failedAt: Number(saved.failedAt) } : { failed: [], failedAt: 0 })
    };
  }
  const settled = state => ['pass', 'care', 'later'].includes(state?.status);
  const statusLine = state => state.status === 'later' ? '已先交給老師確認，可以往下做。' : state.message || '三項都打勾，就能請 AI 看看。';

  function markup(page, state) {
    const code = store().code || '';
    return `<label for="lesson-ai-answer" class="lesson-question" data-question-label="用自己的話說">${escapeHtml(lessons[page].q)}</label>
      <textarea id="lesson-ai-answer" data-ai-answer rows="2" maxlength="${maxLength}" placeholder="寫一句完整的話。不要寫姓名、座號或電話。">${escapeHtml(state.text)}</textarea>
      <ul class="lesson-ai__checks" role="list" aria-label="送出條件" data-ai-checks></ul>
      <label class="lesson-ai__code" data-ai-code-row ${code ? 'hidden' : ''}>班級通行碼 <input type="text" data-ai-code autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="40" placeholder="問老師" value="${escapeHtml(code)}"></label>
      <div class="lesson-fill__actions">
        <button type="button" data-action="ai-review">請 AI 看看</button>
        <button type="button" class="lesson-ai__later" data-action="ai-later" ${!settled(state) && state.tries >= triesBeforeLater ? '' : 'hidden'}>先往下做，交給老師看</button>
      </div>
      <p class="lesson-fill__feedback" data-ai-feedback role="status" ${settled(state) ? 'data-ready' : ''}>${escapeHtml(statusLine(state))}</p>
      <p class="lesson-ai__note">回饋由 AI（Claude）產生，可能會看錯，以老師為準。匿名代號 ${client().slice(0, 6)}。<a href="ai-setup.html#privacy" target="_blank" rel="noopener">AI 會收到什麼？</a></p>`;
  }

  /** 送出一次判讀。一定會回傳結果，不會丟出錯誤。 */
  async function send({ page, sentence, answer, code }) {
    const offline = { ok: false, reason: 'busy', message: '連不上 AI，請過一會兒再試一次。' };
    try {
      // text/plain 不會觸發瀏覽器的預先檢查，Apps Script 才收得到。
      const response = await fetch(endpoint, {
        method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ page, sentence, answer, code, client: client() }), signal: AbortSignal.timeout(45000)
      });
      const data = await response.json();
      if (data.ok === true && ['pass', 'retry', 'care'].includes(data.verdict)) return data;
      return data.ok === false && data.message ? data : offline;
    } catch { return offline; }
  }

  // 學生看到的狀態只由這裡決定。同一句話重送不算新的一次。
  function apply(state, answer, result) {
    const next = { ...state, text: answer };
    if (result.ok) {
      if (result.verdict === 'retry' && !hasFailed(state, answer)) {
        next.tries += 1;
        next.failed = [...state.failed, letters(answer)].slice(-10);
        next.failedAt = Date.now();
      }
      return { ...next, status: result.verdict, message: result.message };
    }
    // 服務忙碌或次數用完不是學生的問題，馬上讓他先往下做；通行碼錯則要試過幾次。
    // 後端還沒更新到有這一題的版本時，也一樣放行。
    if (['busy', 'limit', 'off'].includes(result.reason) || /沒有開放/.test(result.message)) next.tries = Math.max(next.tries, triesBeforeLater);
    else if (result.reason === 'code') next.tries += 1;
    return { ...next, status: '', message: result.message };
  }

  function mount(root, { page, state, sentence, change }) {
    let current = state;
    const find = selector => root.querySelector(selector);
    const labels = ['寫滿 10 個字', '用自己的話，沒有亂打或照抄畫面', `提到這題的詞，例如${examples(page)}`];
    const field = find('[data-ai-answer]'), codeField = find('[data-ai-code]');
    const button = find('[data-action="ai-review"]'), later = find('[data-action="ai-later"]'), feedback = find('[data-ai-feedback]');
    function update(next, message) {
      current = next;
      feedback.textContent = message || statusLine(next);
      feedback.toggleAttribute('data-ready', settled(next));
      later.hidden = settled(next) || next.tries < triesBeforeLater;
      change(next);
    }
    let source = screenText(sentence());
    field.addEventListener('focus', () => { source = screenText(sentence()); showChecks(); });
    function showChecks() {
      const done = conditions(page, field.value, source);
      find('[data-ai-checks]').innerHTML = labels.map((label, index) => `<li${done[index] ? ' data-done' : ''}><span aria-hidden="true">${done[index] ? '✓' : '○'}</span>${label}<span class="lesson-ai__sr">${done[index] ? '（已符合）' : '（還沒符合）'}</span></li>`).join('');
      // 同一句已經沒通過，就不用再連線等一次。
      const again = hasFailed(current, field.value);
      button.disabled = again || !canSend(page, field.value, source);
      button.textContent = again ? '改寫後再送' : '請 AI 看看';
    }
    showChecks();
    if (!state.status && !state.message) feedback.textContent = advice(page, field.value, source);
    field.addEventListener('input', event => {
      event.stopPropagation();
      showChecks();
      update({ ...current, text: field.value, status: '', message: '' }, hasFailed(current, field.value) ? '這句剛才沒有通過，改寫後再送出。' : advice(page, field.value, source));
    });
    root.addEventListener('click', async event => {
      const action = event.target.closest('[data-action]')?.dataset.action;
      if (action === 'ai-later') { update({ ...current, status: 'later' }); return; }
      if (action !== 'ai-review' || button.disabled) return;
      const answer = field.value.trim(), code = codeField.value.trim();
      if (!code) { find('[data-ai-code-row]').hidden = false; update({ ...current, status: '' }, '請先輸入老師給的班級通行碼。'); codeField.focus(); return; }
      button.disabled = field.readOnly = true;
      button.textContent = 'AI 正在看…';
      feedback.textContent = '正在看你的說明，大約要幾秒鐘。';
      const result = await send({ page, sentence: sentence(), answer, code });
      field.readOnly = false;
      if (result.ok) store({ code });
      if (result.reason === 'code') store({ code: '' });
      find('[data-ai-code-row]').hidden = Boolean(store().code);
      update(apply(current, answer, result));
      showChecks();
      if (result.reason === 'code') codeField.focus();
    });
  }

  const describe = state => `我的說明：${state.text.trim()}（${state.status === 'pass' ? 'AI 已看過' : '待老師確認'}，匿名代號 ${client().slice(0, 6)}）`;

  window.AiReview = { enabled, lessons, precheck, copied, screenText, canSend, advice, active: page => enabled && Boolean(lessons[page]), restore, settled, markup, mount, describe, apply };
})();

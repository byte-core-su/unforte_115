/*
 * 離堂說明題：從 6 句裡選 3 句，照「因為 → 所以 → 例如」排成一段說明。
 * 全部在這個網頁判斷，不連線、不使用 AI，也不會把作答送出去。
 * 題目檔只存加鹽的雜湊，不寫出答案；要改題目請看 scripts/seal-explain.cjs。
 */
(() => {
  'use strict';
  const questions = {
    '1150701.html': { q: '為什麼積木要接在「當綠旗被點擊」下面？沒有接上會怎樣？',
      cards: ['沒有接上的積木，按了綠旗也不會執行',
        '「移動 10 點」放在旁邊沒接上，角色會停在原地',
        '「移動 10 點」放在旁邊沒接上，角色還是會走 10 點',
        '綠旗是開始的訊號，只會啟動接在它下面的積木',
        '綠旗會找出畫面上所有的積木，一起啟動',
        '沒有接上的積木，只是會晚一點才執行'],
      look: '想想剛才把積木拉開、沒有接在綠旗下面時，角色有沒有動。',
      seal: 'd2862ea33d3b210a0ca9e91f.60684749b7b7ce901b090bf01930ac7f4205be635505fa71626cd8bd7bb76366' },
    '1150702.html': { q: 'N 是正整數。N 變大時，總和為什麼也跟著變大？',
      cards: ['N 從 3 改成 4，總和還是 6',
        'N 變大，每一圈加的數字就變小',
        'N 從 3 改成 4，總和從 6 變成 10',
        'N 變大，加進總和的數字就變多',
        '迴圈的次數固定不變，N 只是用來顯示',
        '迴圈的次數由 N 決定，每一圈都會再加一個數'],
      look: '回想積木實作：N 改變以後，重複的次數有沒有跟著變？',
      seal: '7916f2737e575f1e233787cf.ee76a7c201f4282c84922a2ce400500fd91ef6e48ea5fd93cfef4e4c5e57eddf' },
    '1150703.html': { q: '畫正多邊形時，為什麼邊數愈多，每次轉的角度愈小？',
      cards: ['三角形每次轉 60 度，六邊形每次轉 120 度',
        '三角形每次轉 120 度，六邊形每次轉 60 度',
        '邊數愈多，每個角分到的度數就愈少',
        '邊數愈多，每個角都要多轉一點',
        '走完一圈，總共要轉的角度固定是 360 度',
        '邊數愈多，總共要轉的角度也愈多'],
      look: '看看三角形和五邊形的總轉角，兩個一樣嗎？',
      seal: '424edf7974ad4d0030b96231.87922b9ef84553ca4bf4e9f36d8ae93e0cbcfc1c1880b637c613ed2db6f9c5c8' },
    '1150704.html': { q: '為什麼兩種放法，第一輪走的長度不同？',
      cards: ['起始 10、增加 5：兩種放法第一輪都走 15 點',
        '「長度增加」放在移動前面，第一輪移動前就先加過一次',
        '「長度增加」放在移動後面，第一輪移動前就先加過一次',
        '積木由上往下執行，先後順序會影響長度',
        '起始 10、增加 5：放前面走 15 點，放後面走 10 點',
        '積木的順序不重要，長度只看起始值'],
      look: '用手指著積木，由上往下走一圈。第一次移動以前，長度加過了嗎？',
      seal: 'a0ac85c8bfc65700f4451b2b.2b5b58dc85e361cf669168c8de8884eef20562b452157d8ee4d237a8878f979a' },
    '1150705.html': { q: '用函式畫圖形，比一直複製積木好在哪裡？',
      cards: ['用了函式以後，就不能再改圖形',
        '畫 12 個圖形，就呼叫同一個函式 12 次',
        '函式會自己想出新的畫法，不用先寫步驟',
        '畫 12 個圖形，就要寫 12 個不同的函式',
        '要改圖形時，只改函式裡的一個地方就好',
        '畫圖形的步驟寫在函式裡，只需要寫一次'],
      look: '回想積木實作：函式定義了幾次？呼叫了幾次？',
      seal: '655bb2b0ec112092868cb278.4d9c672c6086ac124863423c0e1c65a06f39a79c5a2923d5f505f0ff49d325c7' },
    '1150706.html': { q: '筆跡愈寬愈容易擋住，為什麼不直接用最寬的？',
      cards: ['筆跡愈寬，消耗量就愈小，愈寬愈省',
        '4 個圖形，寬度從 6 改成 10，消耗量還是 24',
        '消耗量等於圖形數乘以筆跡寬度',
        '消耗量只看圖形數，和筆跡寬度無關',
        '筆跡愈寬，消耗量就愈大，夠擋住就好',
        '4 個圖形，寬度從 6 改成 10，消耗量從 24 變成 40'],
      look: '看看你的測試紀錄：筆跡寬度變大時，消耗量怎麼變？',
      seal: 'd55a14dd0c637409b6fee798.591ac93510e20be065ed94b7ade07575d70622fe7f26ea56ef262a4a1847cfcf' },
    '1150801.html': { q: '從第一項開始，一項一項找。為什麼找不到的時候，要比的次數最多？',
      cards: ['只要第一項不同，就能確定清單裡沒有',
        '找不到時，比較的次數會等於清單長度',
        '清單有 5 項，找不到時要比 6 次',
        '找不到時，比 1 次就可以停止',
        '要每一項都比過，才能確定清單裡沒有',
        '清單有 5 項，找不到時要比 5 次'],
      look: '回想找不到的那一次：程式是比到第幾項才停下來的？',
      seal: 'fc86f39c6e8907cd7d5f0a12.57d36b7e11d16806bd6f33e57f10323c6cf3f3e9effef1f0b3f44ef3e066169e' },
    '1150802.html': { q: '每播完一個音，讀取位置為什麼要加 1？',
      cards: ['清單是 Do、Re、Mi，播完 Do 再加 1，接著會播 Re',
        '清單是 Do、Re、Mi，播完 Do 再加 1，接著會播 Mi',
        '加 1 以後，下一次就會讀到後面一項',
        '讀取位置記著現在這個音有多高',
        '加 1 以後，下一個音就會變高一點',
        '讀取位置記著現在播到清單的第幾項'],
      look: '回想積木實作：讀取位置改變以後，播出來的是清單的哪一項？',
      seal: '3d975eb99d4e13205e2bf3ba.335cf4839d5585fe97b12e2875339dc29a7316c3bc77dab1749c8cb33b3da7cf' },
    '1150803.html': { q: '為什麼要先檢查清單是不是空的，再算平均？',
      cards: ['平均要用總和除以筆數',
        '平均要用筆數除以總和',
        '清單是空的，筆數是 0，不能拿來除',
        '長度是 0 時，先算完平均，再檢查清單',
        '長度是 0 時，先說「沒有資料」，不計算平均',
        '清單是空的，平均就等於 0'],
      look: '回想空清單的測試：算式裡的除數是多少？',
      seal: '9bb8f2615ad228808820f7aa.31bc1fdbf4d745fb60ad1eafd7c99ce19557c008d65ee36294dc08ccd90eae5d' },
    '1150804.html': { q: '抽到的人，為什麼要從候選清單刪除？',
      cards: ['每一輪都是從已選清單裡抽人',
        '候選有 30 人，抽完刪掉以後還是 30 人',
        '抽到的人沒有刪掉，下一輪就可能再抽到他',
        '候選有 30 人，抽完刪掉以後剩 29 人',
        '每一輪都是從候選清單裡抽人',
        '抽到的人沒有刪掉，候選清單也會自己變短'],
      look: '看看兩份清單：抽一輪以後，各多了或少了幾人？',
      seal: '2f98b9b6db9be72a2321792e.a8270ee0409edcd47ce214523b6d448b89f9949cf33f58118b7697f2feaddb1a' },
    '1150805.html': { q: '一整輪都沒有交換，為什麼就可以停止排序？',
      cards: ['都沒有交換，表示每一對的順序都錯了',
        '一整輪只會比最前面和最後面的數',
        '2、3、5、7 比完一輪都不用交換，可以停止',
        '2、5、3、7 比完一輪都不用交換，可以停止',
        '一整輪會把每一對相鄰的數都比過',
        '都沒有交換，表示每一對的順序都對了'],
      look: '回想最後一輪：那一輪比了哪幾對？再把句子裡的數字，照同樣的方法比一次。',
      seal: '75e141ad7952494e21db559f.2b7bce8ca0f565761871dffa895730b41e634923861bc3fa02e883039ab0e76b' },
    '1150806.html': { q: '把程式拆成幾個自訂積木，有什麼好處？',
      cards: ['哪裡出錯，就先檢查負責那件事的積木',
        '兩隊分到的件數不對，就先看「逐項對決」',
        '兩隊分到的件數不對，就先看「分配裝備」',
        '每個自訂積木只負責一件事',
        '每個自訂積木都要做完全部的事',
        '哪裡出錯，就要把全部的積木重寫'],
      look: '想想四個自訂積木的分工：哪一塊負責把裝備分給兩隊？',
      seal: '2077cb1dbfd104140e4bc7aa.c5308543e4efb3d628c59a125fb57089a11504349e62fe175122b8436c420e21' },
    'python-01': { q: '註解寫在程式裡，執行時為什麼不會出現在畫面上？',
      cards: ['# 後面的字，是寫給人看的說明',
        '# 後面的字，是要印到畫面上的內容',
        '程式只有一行「# 打招呼」，畫面上什麼都不會出現',
        'Python 執行時會跳過註解',
        '程式只有一行「# 打招呼」，畫面上會出現「打招呼」',
        'Python 執行時會先印出註解'],
      look: '回想示範：有 # 的那一行執行以後，輸出區多了什麼？',
      seal: '2c2c6495d43e8f42de94685d.a1d3703da361153e5aab3998113f7e40df68b954b1db311982770437ddd8c05b' },
    'python-02': { q: '先執行 name = "小明"。print(name) 和 print("name") 的結果為什麼不同？',
      cards: ['沒有引號的 name 是變數，有引號的 "name" 是文字',
        '有沒有引號都一樣，Python 會自己判斷',
        'name = "小明" 時，print("name") 會印出 小明',
        'name = "小明" 時，print(name) 會印出 小明',
        'print(name) 會印出變數裡存的內容',
        'print(name) 會印出 name 這四個字母'],
      look: '回到示範，把這兩行都執行一次，比比看畫面上各印出什麼。',
      seal: '0ca91a681d82caa71778425f.e39b1ddab978e31fbd98d769c95eb5d2a9ad6859d630b56baf67e592ccfaa62a' },
    'python-03': { q: '輸入 80，直接相加為什麼會變成 8080？',
      cards: ['input() 讀進來的資料都是文字',
        '兩段文字相加，會直接接在一起',
        '先用 print() 印出來，80 加 80 就會是 160',
        'input() 讀進來的數字會自動變成整數',
        '兩段文字相加，會算出數字的總和',
        '先用 int() 轉成整數，80 加 80 就會是 160'],
      look: '想想 "80" 和 80 哪裡不同。',
      seal: '94dc3718ae7489a0c3fe7ad7.67e3678c1d0e7c07a356298c3f40f1cea5a82c6502de72992062819cd4111532' },
    'python-04': { q: '分數剛好 60 分時，條件寫 > 60 和 >= 60，結果為什麼不同？',
      cards: ['60 >= 60 成立，60 > 60 不成立',
        '>= 包含剛好相等，> 不包含',
        '滿 100 元打折，條件寫成 >= 100，剛好買 100 元就沒有打折',
        '60 > 60 成立，60 >= 60 不成立',
        '> 和 >= 都包含剛好相等',
        '滿 100 元打折，條件寫成 > 100，剛好買 100 元就沒有打折'],
      look: '把 60 分別代進兩個條件，念念看：60 大於 60 嗎？',
      seal: 'fd22f6a73660b3843de30daf.d0e9c077894adbcf47cdeaa42fde149be27ebdc242c614128b9e153882d26124' },
    'python-05': { q: 'total = 0 為什麼要放在迴圈外面？放進迴圈裡會怎樣？',
      cards: ['依序加 1、2、3，歸零放在迴圈最前面，最後還是 6',
        '迴圈裡面的程式，只有第一圈會做',
        'total = 0 放進迴圈，每一圈都會重新歸零',
        '迴圈裡面的程式，每一圈都會重做一次',
        '依序加 1、2、3，歸零放在迴圈最前面，最後只剩 3',
        'total = 0 放進迴圈，總和會累加得更快'],
      look: '一圈一圈寫下 total 的數字：每一圈開始時，它是多少？',
      seal: '396d9dc00f29057af3952feb.055e25fa7b71c6c759d90de58352a7332da0556cf433913e00ca706d242aa748' },
    'python-06': { q: '外圈跑 2 次、內圈跑 3 次，為什麼總共會印 6 行？',
      cards: ['外圈改成 4 次，就會印 12 行',
        '外圈每跑 1 次，內圈就要從頭跑完 3 次',
        '總共的行數是 2 乘以 3',
        '外圈改成 4 次，就會印 7 行',
        '總共的行數是 2 加 3',
        '外圈全部跑完以後，內圈才開始跑'],
      look: '回想逐行執行：外圈跑一次的時候，內圈印了幾行？',
      seal: '4fd5e682d74214b0a2271043.b6b31b3707a49cd86eaa3d43e66bcbb2143c72cc85300745226a5f0d450ec237' },
    'python-07': { q: '輸入 -1 代表停止。為什麼要先檢查是不是 -1，再做計算？',
      cards: ['先檢查，才能在計算以前就停下來',
        '依序輸入 5、-1，兩個數都會算進去',
        '依序輸入 5、-1，只會計算 5',
        '-1 也是要計算的資料，只是比較小',
        '-1 是停止的記號，不是要計算的資料',
        '先計算再檢查，結果都一樣'],
      look: '想想輸入 -1 的那一刻，程式應該再算一次嗎？',
      seal: '20ffbc5f8690b0acf184df6f.c91fb09f80f11f89e5bd68b63fce28a82906223a1423f135c0d2485d1baef4e5' },
    'python-08': { q: 'n 是 0 的時候，為什麼不能直接算平均？',
      cards: ['清單是空的，就先算完平均，再檢查 n',
        '平均是 n 除以總和',
        '清單是空的，就先印出「沒有資料」，不算平均',
        'n 是 0 時，除法沒辦法算，程式會出錯',
        'n 是 0 時，平均剛好就是 0',
        '平均是總和除以 n'],
      look: '把 0 代進算式裡的 n，看看除數變成多少。',
      seal: 'ec659bc73574ba5922e86083.8d37a691e595111c9df7ea547ece159d5a942f37fd99b26ce06f398f1d46309d' },
    'python-09': { q: 'add(a, b) 只有一行 return a + b。為什麼要用 return，不用 print？',
      cards: ['print 和 return 都會把結果交回去',
        '用 return，後面的程式就能接著用這個結果',
        '用 return，結果會自動顯示在畫面上',
        'print 只是顯示在畫面上，return 會把結果交回去',
        'x = add(2, 3) 可以把結果存起來，再拿去加 1',
        'x = add(2, 3) 一執行，畫面上就會出現 5'],
      look: '想想：想把算好的數字再拿去算一次，要怎麼拿到它？',
      seal: '37c41cffcbebf6af49682983.df785498e44950baa2705abf9a3774cccda1e8873506cd6f75b6b385f2cbeec7' },
    'python-10': { q: '商品編號是 1，為什麼要寫 prices[code - 1]，而不是 prices[code]？',
      cards: ['編號要先減 1，才會對到正確的位置',
        '編號 1 的商品，價格放在 prices[1]',
        '編號 1 的商品，價格放在 prices[0]',
        '編號要先加 1，才會對到正確的位置',
        '商品編號和清單的索引都從 1 開始',
        '商品編號從 1 開始，清單的索引從 0 開始'],
      look: '清單的第一項，索引是多少？',
      seal: '6eb72a3debf4a2d7af837c0e.d1432f847225de9da16b6bc1d0bf2e21db54f7445bbcf8ca80b0d3f7e74bf5b0' },
    'python-11': { q: '用 sorted(values) 排序以後，原來的清單為什麼沒有改變？',
      cards: ['values 是 [3, 1, 2]，排序後 values 變成 [1, 2, 3]',
        'values 是 [3, 1, 2]，排序後 values 還是 [3, 1, 2]',
        'sorted() 會另外做出一個新的清單',
        '原來的清單會變成空的',
        '原來的清單會保持原本的順序',
        'sorted() 會直接改掉原來的清單'],
      look: '想想排好的結果存到哪裡了。',
      seal: 'ddac2a8a3f201de8b5ab592d.0d800e86d9f281a27a1122356faeec7a986087851aa79e80b13c9e1ee9a9b9f5' },
    'python-12': { q: '計票前，為什麼要先用 in 檢查選項在不在字典裡？',
      cards: ['字典裡沒有這個選項時，直接加票也沒關係',
        '選項只有 A 和 B，有人投 C，就不計入票數',
        '先用 in 檢查，票數就會自動加 1',
        '先用 in 檢查，就能跳過無效的票',
        '選項只有 A 和 B，有人投 C，就算給 A',
        '字典裡沒有這個選項時，直接加票會出錯'],
      look: '想想投了不存在的選項時，程式要拿哪一個票數來加？',
      seal: '22c9dc4d0f489ee209af968e.d0ab3844578b2aa751d32bd8f35f8b54ac0df65a6821905e59751452334221c3' }
  };

  const parts = ['因為', '所以', '例如'];
  const escapeHtml = text => String(text ?? '').replace(/[&<>"']/g, mark => `&#${mark.charCodeAt(0)};`);
  const has = key => Object.hasOwn(questions, key);

  // 以前用 AI 判讀時留下的通行碼和代號，已經用不到。
  try { localStorage.removeItem('unforte:ai:v1'); } catch { /* 無法讀寫時沒有東西要清。 */ }

  async function matches(seal, picks) {
    const [salt, expected] = seal.split('.');
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${picks.join('-')}`));
    return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('') === expected;
  }
  // 找出第一句不對的位置；全對時回傳 -1。
  async function firstWrong(key, picks) {
    const { seal } = questions[key];
    if (await matches(seal, picks)) return -1;
    for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) for (let c = 0; c < 6; c++) {
      if (a === b || b === c || a === c || !(await matches(seal, [a, b, c]))) continue;
      return [a, b, c].findIndex((card, index) => card !== picks[index]);
    }
    return 0;
  }

  // missed：試過而且不對的排法，同一種不會再算一次。
  const blank = () => ({ picks: [null, null, null], passed: false, tries: 0, missed: [], note: '' });
  function restore(saved) {
    if (!saved || typeof saved !== 'object') return blank();
    // 以前自己寫、由 AI 看過或交給老師看的說明，仍然算完成。
    if (['pass', 'care', 'later'].includes(saved.status)) return { ...blank(), passed: true, text: String(saved.text ?? '').slice(0, 200) };
    const seen = new Set();
    const picks = [0, 1, 2].map(index => { const card = saved.picks?.[index]; if (!Number.isInteger(card) || card < 0 || card > 5 || seen.has(card)) return null; seen.add(card); return card; });
    const text = typeof saved.text === 'string' && saved.text ? { text: saved.text.slice(0, 200) } : {};
    return { picks, passed: saved.passed === true && (Boolean(text.text) || picks.every(card => card !== null)), tries: Math.max(0, Math.min(999, Number(saved.tries) || 0)), missed: [...new Set([saved.missed].flat().filter(item => /^[0-5]-[0-5]-[0-5]$/.test(item)))].slice(0, 120), note: String(saved.note ?? '').slice(0, 200), ...text };
  }
  const settled = state => state?.passed === true || ['pass', 'care', 'later'].includes(state?.status);
  const full = state => state.picks.every(card => card !== null);
  const ready = state => !state.passed && full(state) && !state.missed.includes(state.picks.join('-'));
  const nextSlot = state => state.picks.indexOf(null);

  const message = state => {
    if (state.passed) return '說明排好了。';
    if (full(state)) return ready(state) ? '三句都放好了，從頭讀一次，再按「檢查說明」。' : state.missed.at(-1) === state.picks.join('-') ? state.note : '這個排法試過了，還是不對。先換掉一句。';
    return `${state.note ? `${state.note} ` : ''}選一句接在「${parts[nextSlot(state)]}」後面。`;
  };
  // 只請學生回想；換過三組不同的句子還不對，才指出從哪一句開始改。同樣三句只是換順序，不算新的一組。
  function advice(missed, wrong) {
    const set = item => item.split('-').sort().join(), groups = new Set(missed.map(set)), now = missed.filter(item => set(item) === set(missed.at(-1))).length;
    if (groups.size >= 3) return `先從「${parts[wrong]}」這一句改起。`;
    return now >= 2 ? '只換順序還是不對，先一句一句想：這句話和你測試的結果一樣嗎？' : '';
  }
  const cardText = (key, state, index) => state.picks[index] === null ? '' : questions[key].cards[state.picks[index]];

  function markup(key, state) {
    const { q, cards } = questions[key];
    if (state.passed && state.text) return `<p class="lesson-question" data-question-label="離堂說明">${escapeHtml(q)}</p><p class="explain-old">${escapeHtml(state.text)}</p><p class="lesson-fill__feedback" data-explain-feedback role="status" data-ready>說明已經完成。</p>`;
    const order = cards.map((_, index) => index).sort(() => Math.random() - .5);
    return `<p class="lesson-question" data-question-label="把說明排完整">${escapeHtml(q)}</p>
      <ol class="explain-line" role="list">${parts.map((part, index) => `<li><b>${part}</b><button type="button" data-explain-slot="${index}"></button></li>`).join('')}</ol>
      <div class="explain-cards" role="group" aria-label="6 句裡有 3 句是對的">${order.map(card => `<button type="button" data-explain-card="${card}">${escapeHtml(cards[card])}</button>`).join('')}</div>
      <div class="lesson-fill__actions"><button type="button" data-action="explain-check">檢查說明</button></div>
      <p class="lesson-fill__feedback" data-explain-feedback role="status"></p>`;
  }

  function mount(root, { key, state, change }) {
    let current = state, checking = false;
    const check = root.querySelector('[data-action="explain-check"]'), feedback = root.querySelector('[data-explain-feedback]');
    if (!check) return;
    function show() {
      for (const slot of root.querySelectorAll('[data-explain-slot]')) {
        const index = Number(slot.dataset.explainSlot), text = cardText(key, current, index);
        slot.textContent = text || (index === nextSlot(current) ? '點下面的一句放進來' : '還沒放');
        slot.disabled = current.passed || !text;
        slot.toggleAttribute('data-filled', Boolean(text));
        slot.toggleAttribute('data-next', !text && index === nextSlot(current));
        slot.setAttribute('aria-label', `${parts[index]}：${slot.textContent}${text && !current.passed ? '。按一下拿掉' : ''}`);
      }
      for (const card of root.querySelectorAll('[data-explain-card]')) {
        const used = current.picks.includes(Number(card.dataset.explainCard));
        card.setAttribute('aria-pressed', String(used));
        card.disabled = current.passed || (!used && full(current));
      }
      check.disabled = checking || !ready(current);
      const say = message(current);
      if (feedback.textContent !== say) feedback.textContent = say;
      feedback.toggleAttribute('data-ready', current.passed);
    }
    function update(next) { current = next; show(); change(current); }
    root.addEventListener('click', async event => {
      const card = event.target.closest('[data-explain-card]'), slot = event.target.closest('[data-explain-slot]');
      if (checking || current.passed) return;
      if (card || slot) {
        const picks = [...current.picks], chosen = card ? Number(card.dataset.explainCard) : null, at = slot ? Number(slot.dataset.explainSlot) : picks.indexOf(chosen);
        if (slot || at >= 0) picks[at] = null;
        else if (nextSlot(current) >= 0) picks[nextSlot(current)] = chosen;
        update({ ...current, picks });
        // 拿掉以後這一格不能再按，焦點移到第一句可以選的。
        if (slot) root.querySelector('[data-explain-card]:not(:disabled)')?.focus({ preventScroll: true });
        return;
      }
      if (!event.target.closest('[data-action="explain-check"]') || !ready(current)) return;
      checking = true; check.disabled = true;
      let wrong;
      try { wrong = await firstWrong(key, current.picks); } catch { checking = false; show(); feedback.textContent = '目前無法檢查。請用 HTTPS 網址重新開啟教材。'; return; }
      checking = false;
      const tries = current.tries + 1;
      if (wrong < 0) { update({ ...current, passed: true, tries, missed: [], note: '' }); return; }
      const missed = [...current.missed, current.picks.join('-')];
      update({ ...current, tries, missed, note: `還有不對的地方。${questions[key].look}${advice(missed, wrong)}` });
    });
    show();
  }

  // 學生要貼到班級平台的文字。附上檢查次數，老師看得出是想過還是一直試。
  const describe = (key, state) => state.text ? `我的說明：${state.text}` : `我的說明：因為${cardText(key, state, 0)}，所以${cardText(key, state, 1)}。例如：${cardText(key, state, 2)}。（檢查 ${state.tries} 次通過）`;

  window.ExplainTask = { questions, parts, has, restore, settled, ready, markup, mount, describe, firstWrong, message, advice };
})();

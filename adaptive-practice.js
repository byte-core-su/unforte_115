// Rule-based practice for the twelve lessons. No account, network request or saved score.
(() => {
  const { active, escapeHtml, plainPrompt, formatPrompt } = typeof module !== 'undefined' && module.exports
    ? require('./course-scenarios.js') : window.CourseScenarios;
  const lessonPages = /^1150[78]0[1-6]\.html$/;
  const labels = ['基礎', '標準', '挑戰'];
  // 每課每級都有兩種題型，輪流出現：連續兩題都答對，就一定答對過兩種。
  const kinds = { predict: '結果預測', debug: '找出錯誤' };
  const rand = (min, max, random) => min + Math.floor(random() * (max - min + 1));
  const shuffle = (items, random) => {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = rand(0, i, random);
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  };
  const question = (prompt, options, answer, hints, explanation, random) => {
    const unique = [...new Set(options.map(String))];
    if (unique.length !== 4 || !unique.includes(String(answer))) throw new Error(`Invalid practice question: ${prompt}`);
    const choices = shuffle(unique, random);
    const solution = String(answer);
    const text = plainPrompt(prompt);
    return {
      prompt: text, promptHtml: formatPrompt(prompt), choices, hints, key: `${text}|${unique.join('|')}`,
      matchesChoice: index => choices[index] === solution,
      feedback: showSolution => showSolution ? `${explanation} 正確答案是「${solution}」。` : explanation
    };
  };
  const numeric = (prompt, answer, mistakes, hints, explanation, random) => {
    const plausible = [...new Set(mistakes)].filter(value => value >= 0 && value !== answer);
    const nearby = [1, 2, 3].flatMap(step => [answer - step, answer + step])
      .filter(value => value >= 0 && !plausible.includes(value));
    const take = (matches, count) => [
      ...shuffle(plausible.filter(matches), random), ...shuffle(nearby.filter(matches), random)
    ].slice(0, count);
    const smaller = rand(0, Math.min(3, Math.floor(answer)), random);
    const choices = [answer, ...take(value => value < answer, smaller), ...take(value => value > answer, 3 - smaller)];
    const item = question(prompt, choices, answer, hints, explanation, random);
    return { ...item, key: item.prompt };
  };

  // 「找出錯誤」：目標加上四個步驟，其中一步寫錯。每一步都寫成 [正確, 錯誤]，出題時隨機挑一步換成錯的。
  // 錯的寫法一定達不到目標，其他三步一定正確，所以只有一個答案。
  function bugOf(page, level, { n, step, start, random, scenario }) {
    const pick = items => items[rand(0, items.length - 1, random)];
    const far = pick([20, 30, 40, 50, 60]);
    switch (`${page.slice(0, 7)}-${level}`) {
      case '1150701-1': return { goal: `按下[[綠旗]]後，先[[右轉 90 度]]，再[[移動 ${far} 點]]，最後說「你好」[[${n} 秒]]`,
        steps: [['當綠旗被點擊', '當空白鍵被按下'], ['右轉 90 度', '左轉 90 度'], [`移動 ${far} 點`, `移動 -${far} 點`], [`說出「你好」${n} 秒`, `說出「你好」${n + 2} 秒`]],
        hint: '把目標從頭唸一遍，每唸到一件事，就對一對那一步。', rule: '積木上的文字和數字都要和目標一樣。' };
      case '1150701-2': return { goal: `每次按綠旗，分數都[[從 0 開始]]；[[加 ${n} 次，每次 ${step} 分]]，最後說出分數`,
        steps: [['當綠旗被點擊', '當空白鍵被按下'], ['分數設為 0', '分數改變 0'], [`重複 ${n} 次：分數改變 ${step}`, `重複 ${n} 次：分數設為 ${step}`], ['說出 分數（變數）', '說出「分數」這兩個字']],
        hint: '想想第二次按綠旗時，每一步會讓分數變成多少。', rule: '「設為」直接換成新的數，「改變」是在原來的數上加。' };
      case '1150701-3': return { goal: `分數[[從 ${start} 開始]]，做 [[${n} 次]]：碰到邊緣就[[扣 1 分]]，沒碰到就往前[[移動 ${far} 點]]`,
        steps: [[`分數設為 ${start}`, '分數設為 0'], [`重複 ${n} 次`, `重複 ${n + 1} 次`], ['如果碰到邊緣，那麼分數改變 -1', '如果碰到邊緣，那麼分數設為 -1'], [`否則移動 ${far} 點`, `否則移動 -${far} 點`]],
        hint: '分別想想：碰到邊緣時會做什麼？沒碰到時會做什麼？', rule: '條件的兩種情況都要和目標對一對。' };
      case '1150702-1': { const [thing, unit] = pick([['成績', '分'], ['身高', '公分'], ['步數', '步']]); return { goal: `輸入[[兩筆${thing}]]，算出[[平均]]並說出幾${unit}`,
        steps: [[`詢問第一筆${thing}，存入 A`, `詢問第一筆${thing}，存入 平均`], [`詢問第二筆${thing}，存入 B`, `詢問第二筆${thing}，存入 A`], ['平均設為 (A ＋ B) ÷ 2', '平均設為 A ＋ B ÷ 2'], ['說出 平均', '說出 B']],
        hint: '拿 10 和 20 走一遍，看看每一步之後各個變數是多少。', rule: '依序是輸入、處理、輸出，前一步存好的資料後一步才能用。' }; }
      case '1150702-2': return { goal: `從 [[1 加到 ${n}]]，說出總和`,
        steps: [['總和設為 0', `總和設為 ${n}`], ['數字設為 0', '數字設為 1'], [`重複 ${n} 次：數字改變 1，再把總和改變 數字`, `重複 ${n} 次：數字改變 1，再把總和改變 1`], ['說出 總和', '說出 數字']],
        hint: '只走第一圈：做完以後，數字和總和應該各是多少？', rule: '迴圈前先設好起點，每一圈才加上正確的數。' };
      case '1150702-3': { const line = 5 * rand(10, 16, random); return { goal: `算出 ${n} 科的平均；[[${line} 分以上（含 ${line} 分）]]說「達標」，其他說「再加油」`,
        steps: [[`平均設為 總分 ÷ ${n}`, `平均設為 總分 ÷ ${n + 1}`], [`如果 平均 ≥ ${line}`, `如果 平均 ＞ ${line}`], ['成立時：說「達標」', '成立時：說「再加油」'], ['不成立時：說「再加油」', '不成立時：說「達標」']],
        hint: `用三個平均試試看：比 ${line} 高、剛好 ${line}、比 ${line} 低。`, rule: '剛好等於門檻的那一個數，最容易看出條件對不對。' }; }
      case '1150703-1': { const sides = pick([3, 4, 5, 6, 8]); return { goal: `畫出[[正 ${sides} 邊形]]，[[每邊 ${far} 點]]`,
        steps: [['下筆', '停筆'], [`重複 ${sides} 次`, `重複 ${sides - 1} 次`], [`每次移動 ${far} 點`, `每次移動 ${far / 2} 點`], [`每次右轉 ${360 / sides} 度`, `每次右轉 ${180 / sides} 度`]],
        hint: '有幾條邊就重複幾次；全部轉完要剛好一圈。', rule: '正多邊形每次轉 360 ÷ 邊數，重複的次數等於邊數。' }; }
      case '1150703-2': return { goal: '使用者輸入[[任何邊數]]，程式都能畫出那個正多邊形',
        steps: [['詢問邊數，存入 邊數', '邊數設為 4'], ['每次轉角設為 360 ÷ 邊數', '每次轉角設為 180 ÷ 邊數'], ['重複 邊數 次', '重複 4 次'], [`每次移動 ${far} 點，右轉 每次轉角 度`, `每次移動 ${far} 點，右轉 邊數 度`]],
        hint: '假設使用者輸入 6，照著每一步走一遍。', rule: '要能畫任何邊數，次數和角度都要跟著「邊數」變。' };
      case '1150703-3': { const sides = pick([3, 4, 5, 6, 8]), gap = far + 10; return { goal: `先畫一個[[正 ${sides} 邊形]]，再[[不留線]]地移動 ${gap} 點，準備好[[畫下一個]]`,
        steps: [[`重複 ${sides} 次：移動 ${far} 點，右轉 ${360 / sides} 度`, `重複 ${sides} 次：移動 ${far} 點，右轉 ${180 / sides} 度`], ['停筆', '下筆'], [`移動 ${gap} 點`, `右轉 ${gap} 度`], ['下筆', '停筆']],
        hint: '每一步之後，筆是放下的還是提起來的？角色在哪裡？', rule: '移動到新位置前要停筆，開始畫之前再下筆。' }; }
      case '1150704-1': return { goal: `第一段長度 [[${start}]]，每畫一段就[[增加 ${step}]]，一共畫 [[${n} 段]]`,
        steps: [[`長度設為 ${start}`, '長度設為 0'], [`重複 ${n} 次`, `重複 ${n - 1} 次`], ['移動 長度 點，右轉 90 度', `移動 ${start} 點，右轉 90 度`], [`長度改變 ${step}`, `長度設為 ${step}`]],
        hint: '算出前三段應該多長，再照著程式走三圈。', rule: '長度要存在變數裡，每一圈畫的時候用變數，畫完再更新。' };
      case '1150704-2': return { goal: `第一段畫 [[${start} 點]]，[[畫完一段才增加 ${step}]]，每段都轉直角`,
        steps: [[`長度設為 ${start}`, `長度設為 ${start + step}`], ['每一圈先移動 長度 點', `每一圈先移動 ${step} 點`], ['接著右轉 90 度', '接著右轉 長度 度'], [`最後長度改變 ${step}`, `最後長度改變 -${step}`]],
        hint: '第一段和第二段各畫多長？寫下來和目標比一比。', rule: '更新放在畫線之後，第一段才會是一開始設定的長度。' };
      case '1150704-3': { const first = step * n; return { goal: `從外往內畫：第一段 [[${first} 點]]，每段[[減少 ${step}]]，長度[[小於 ${step} 就停]]`,
        steps: [[`長度設為 ${first}`, '長度設為 0'], [`重複直到 長度 ＜ ${step}`, `重複直到 長度 ＞ ${step}`], ['移動 長度 點，右轉 90 度', `移動 ${first} 點，右轉 90 度`], [`長度改變 -${step}`, `長度改變 ${step}`]],
        hint: '剛開始時，停止條件成立了嗎？走兩圈以後呢？', rule: '「重複直到」在條件成立時停止，更新要讓它一步步接近停止條件。' }; }
      case '1150705-1': { const copies = pick([4, 6, 8, 9, 12]); return { goal: `把同一個圖形畫 [[${copies} 次]]，剛好[[轉完一圈]]`,
        steps: [['筆跡全部清除，下筆', '筆跡全部清除，停筆'], [`重複 ${copies} 次`, `重複 ${copies / (copies === 9 ? 3 : 2)} 次`], ['每次畫一個完整的圖形', '每次只畫一條邊'], [`每次右轉 ${360 / copies} 度`, `每次右轉 ${copies} 度`]],
        hint: '次數乘上每次轉的角度，應該是多少？', rule: '重複次數 × 每次轉的角度要等於 360 度。' }; }
      case '1150705-2': { const sides = pick([3, 5, 6, 8]); return { goal: `做一個函式，給它[[任何邊數]]都能畫；這次畫[[正 ${sides} 邊形]]`,
        steps: [['定義 畫多邊形（邊數）', '定義 畫多邊形（沒有參數）'], ['定義裡：重複 邊數 次', '定義裡：重複 4 次'], [`定義裡：每次移動 ${far} 點，右轉 360 ÷ 邊數 度`, `定義裡：每次移動 ${far} 點，右轉 90 度`], [`主程式：呼叫 畫多邊形（${sides}）`, `主程式：呼叫 畫多邊形（${sides + 1}）`]],
        hint: `把 ${sides} 傳進去，看看定義裡哪裡會用到它。`, rule: '函式裡要用參數，不能寫死數字；呼叫時再傳入這次要的值。' }; }
      case '1150705-3': { const sides = pick([3, 5]), copies = pick([4, 6, 8, 9, 12]); return { goal: `一個圖形是[[正 ${sides} 邊形]]，一共畫 [[${copies} 個]]，排成一圈`,
        steps: [[`主程式：重複 ${copies} 次`, `主程式：重複 ${sides} 次`], [`主程式：每次呼叫 畫多邊形（${sides}）`, `主程式：每次呼叫 畫多邊形（${copies}）`], [`主程式：每次右轉 ${360 / copies} 度`, `主程式：每次右轉 ${360 / sides} 度`], ['定義裡：每畫一條邊，右轉 360 ÷ 邊數 度', '定義裡：每畫一條邊，右轉 360 ÷ 圖形數 度']],
        hint: '分清楚兩種重複：畫幾條邊，和畫幾個圖形。', rule: '邊數決定一個圖形怎麼轉，圖形數決定整圈怎麼轉。' }; }
      case '1150706-1': { const line = rand(12, 30, random), { shortOutcome, practiceThreshold } = scenario.defense; return { goal: `消耗量是「圖形數 × 寬度」；[[達到${practiceThreshold} ${line}]] 就說「${shortOutcome}」`,
        steps: [['詢問圖形數，存入 圖形數', '詢問圖形數，存入 消耗量'], ['詢問寬度，存入 寬度', '詢問寬度，存入 圖形數'], ['消耗量設為 圖形數 × 寬度', '消耗量設為 圖形數 ＋ 寬度'], [`如果 消耗量 ≥ ${line}，說「${shortOutcome}」`, `如果 消耗量 ＜ ${line}，說「${shortOutcome}」`]],
        hint: '拿圖形數 5、寬度 8 走一遍，看看每個變數變成多少。', rule: '輸入要存進對的變數，算完再和門檻比較。' }; }
      case '1150706-2': { const line = rand(12, 30, random); return { goal: `試過每一組設定，找出[[達到 ${line}]]、而且[[消耗量最少]]的那一組`,
        steps: [['最少設為 9999（很大的數）', '最少設為 0'], ['每一組：消耗量設為 圖形數 × 寬度', '每一組：消耗量設為 圖形數 ÷ 寬度'], [`如果 消耗量 ≥ ${line} 而且 消耗量 ＜ 最少`, `如果 消耗量 ≥ ${line} 而且 消耗量 ＞ 最少`], ['那麼最少設為 消耗量', `那麼最少設為 ${line}`]],
        hint: '假設第一組就達到門檻，「最少」有沒有被換成它？', rule: '找最小值時，起點要夠大，遇到更小的才換掉。' }; }
      case '1150706-3': { const line = rand(12, 30, random), alarm = scenario.defense.advancedCondition.replace(/後$/, ''); return { goal: `平常門檻是 [[${line}]]；[[${alarm}]]時門檻[[再加 5]]，消耗量達到門檻才有效`,
        steps: [[`門檻設為 ${line}`, `門檻設為 ${line + 5}`], [`如果${alarm}，那麼門檻改變 5`, `如果${alarm}，那麼門檻設為 5`], ['消耗量設為 圖形數 × 寬度', '消耗量設為 圖形數 ＋ 寬度'], ['如果 消耗量 ≥ 門檻，說「有效」', `如果 消耗量 ≥ ${line}，說「有效」`]],
        hint: `分兩次想：一次沒有${alarm}，一次有。門檻各是多少？`, rule: '門檻會變，就要存在變數裡，比較時也要用變數。' }; }
      case '1150801-1': case '1150801-2': case '1150801-3': {
        const { items: inventory, supplement } = scenario.inventory;
        const [a, b, c] = shuffle(['supply', 'priority', 'tool', 'chip'].map(key => inventory[key].practice ?? inventory[key].name), random);
        if (level === 1) return { goal: `不管清單原本有什麼，最後要[[依序]]是「${a}、${b}、${c}」`,
          steps: [['刪除清單的所有項目', '刪除清單的第 1 項'], [`添加「${a}」到清單`, `添加「${c}」到清單`], [`添加「${b}」到清單`, `插入「${b}」到清單第 1 項`], [`添加「${c}」到清單`, `添加「${a}」到清單`]],
          hint: '每做一步，就把清單現在的樣子寫下來。', rule: '「添加」放到最後面，「插入」會讓後面的項目往後移。' };
        if (level === 2) return { goal: `清單是 [${a}、${b}、${c}]。先在[[最前面]]放入「${supplement}」，再刪掉[[最後一項]]，然後說出[[第 2 項]]和[[總共幾項]]`,
          steps: [[`插入「${supplement}」到清單第 1 項`, `添加「${supplement}」到清單`], ['刪除清單的第 4 項', '刪除清單的第 3 項'], ['說出 清單的第 2 項', '說出 清單的第 1 項'], ['說出 清單的長度', '說出 清單的第 3 項']],
          hint: '放入新的一項以後，清單一共有幾項？', rule: '插入以後項目變多，後面每一項的位置都會改變。' };
        return { goal: `從[[第 1 項]]開始找「${c}」，[[找到就停]]；找不到就[[比完整份]]才停`,
          steps: [['位置設為 1', '位置設為 2'], ['重複直到 找到了 或 位置 ＞ 清單的長度', '重複直到 找到了 而且 位置 ＞ 清單的長度'], [`如果 清單的第 位置 項 ＝ ${c}，記下找到了`, `如果 清單的第 1 項 ＝ ${c}，記下找到了`], ['否則位置改變 1', '否則位置設為 1']],
          hint: '分兩次想：要找的東西在第 1 項，和根本不在清單裡。', rule: '循序搜尋有兩種停止的情況，符合其中一種就要停。' };
      }
      case '1150802-1': return { goal: `清單有 [[${n} 個音]]，[[從第一個音]]依序演奏到最後`,
        steps: [['索引設為 1', '索引設為 0'], [`重複 ${n} 次`, `重複 ${n - 1} 次`], ['演奏 清單的第 索引 項', '演奏 清單的第 1 項'], ['索引改變 1', '索引設為 1']],
        hint: '走兩圈看看：第一圈和第二圈各演奏第幾項？', rule: '索引從 1 開始，每演奏一個音就加 1。' };
      case '1150802-2': return { goal: `一首歌有 [[${n} 個音]]，要[[倒著演奏]]：從最後一個音到第一個音`,
        steps: [[`索引設為 ${n}`, '索引設為 1'], [`重複 ${n} 次`, `重複 ${n - 1} 次`], ['演奏 清單的第 索引 項', '演奏 清單的第 1 項'], ['索引改變 -1', '索引改變 1']],
        hint: '第一圈和第二圈，應該各演奏第幾項？', rule: '倒著走時從最後一項開始，索引每次減 1。' };
      case '1150802-3': { const place = rand(2, 3, random), pitch = pick(['Do', 'Re', 'Mi', 'Fa', 'Sol']); return { goal: `4 個音的歌，把[[第 ${place} 個音換成 ${pitch}]]，總數不變，再從頭[[全部演奏]]`,
        steps: [[`替換清單的第 ${place} 項為 ${pitch}`, `插入 ${pitch} 到清單的第 ${place} 項`], ['索引設為 1', `索引設為 ${place}`], ['重複 4 次：演奏第 索引 項', `重複 ${place} 次：演奏第 索引 項`], ['每次演奏後，索引改變 1', `每次演奏後，索引改變 ${place}`]],
        hint: '先看清單變成幾個音，再看演奏時從第幾項走到第幾項。', rule: '「替換」不會改變清單長度，「插入」會多一項。' }; }
      case '1150803-1': return { goal: `把清單裡的 [[${n} 個數全部加起來]]，說出總和`,
        steps: [['總和設為 0', '總和設為 清單的第 1 項'], [`重複 ${n} 次，每次看下一項`, `重複 ${n - 1} 次，每次看下一項`], ['每次把總和改變 目前項目', '每次把總和設為 目前項目'], ['說出 總和', '說出 清單的長度']],
        hint: '從第 1 項開始，拿 [5、5、5…] 走兩圈，總和應該是多少？', rule: '累加前先歸零，每一圈都加上目前這一項。' };
      case '1150803-2': return { goal: `算出清單 ${n} 筆資料的[[平均]]並說出來`,
        steps: [['逐項把 目前項目 加進總和', '逐項把總和設為 目前項目'], ['筆數設為 清單的長度', '筆數設為 清單的第 1 項'], ['平均設為 總和 ÷ 筆數', '平均設為 筆數 ÷ 總和'], ['說出 平均', '說出 總和']],
        hint: '拿 [10、20、30] 走一遍，每個變數應該是多少？', rule: '平均＝總和 ÷ 筆數，兩個數都要先算對。' };
      case '1150803-3': return { goal: `「${pick(scenario.statistics.exampleListNames)}」清單[[沒有資料]]時說「沒有資料」並結束；[[有資料]]才算出平均`,
        steps: [['如果 清單的長度 ＝ 0', '如果 清單的長度 ＝ 1'], ['成立時：說「沒有資料」', '成立時：說「平均是 0」'], ['說完就停止這個程式', '說完繼續往下算平均'], ['平均設為 總和 ÷ 清單的長度', `平均設為 總和 ÷ ${n}`]],
        hint: '分兩次想：一次清單是空的，一次有很多筆資料。', rule: '除以 0 沒有答案，所以要先檢查筆數，再決定要不要算。' };
      case '1150804-1': { const people = rand(5, 9, random); return { goal: `從 [[${people} 位候選人]]抽出 1 位，記到[[已選]]，下次[[不會再抽到]]他`,
        steps: [['項次設為 隨機取數 1 到 候選清單的長度', '項次設為 隨機取數 1 到 已選清單的長度'], ['添加 候選清單的第 項次 項 到已選清單', '添加 項次 到已選清單'], ['刪除 候選清單的第 項次 項', '刪除 已選清單的第 1 項'], ['說出 已選清單的最後一項', '說出 候選清單的第 1 項']],
        hint: '假設抽到第 3 項，兩個清單各會怎麼變？', rule: '抽到的人要從候選清單搬到已選清單。' }; }
      case '1150804-2': { const draws = rand(2, 5, random); return { goal: `抽出 [[${draws} 位]][[不重複]]的同學，放進已選清單`,
        steps: [['一開始先清空已選清單', '一開始先清空候選清單'], [`重複 ${draws} 次`, `重複 ${draws + 1} 次`], ['每次把抽到的人加到已選清單', '每次把抽到的人加到候選清單'], ['每次把抽到的人從候選清單刪除', '每次把候選清單的最後一人刪除']],
        hint: '抽完第一次以後，兩個清單各剩下誰？', rule: '抽一位就搬一位，候選少一人，已選就多一人。' }; }
      case '1150804-3': { const people = rand(5, 9, random); return { goal: `[[${people} 位]]同學全部抽完為止，每人[[剛好一次]]`,
        steps: [['重複直到 候選清單的長度 ＝ 0', '重複直到 已選清單的長度 ＝ 0'], ['項次設為 隨機取數 1 到 候選清單的長度', `項次設為 隨機取數 1 到 ${people}`], ['添加 候選清單的第 項次 項 到已選清單', '添加 候選清單的第 1 項 到已選清單'], ['刪除 候選清單的第 項次 項', '刪除 候選清單的所有項目']],
        hint: '想想抽到剩 2 個人的時候，每一步還對不對。', rule: '候選清單會越來越短，取數範圍和停止條件都要跟著它。' }; }
      case '1150805-1': case '1150805-2': case '1150805-3': {
        const up = random() < 0.5, order = up ? '由小到大' : '由大到小', sign = up ? '＞' : '＜', opposite = up ? '＜' : '＞', length = rand(4, 7, random);
        if (level === 1) return { goal: `[[${order}]]排，從頭依序比較[[相鄰的兩項]]`,
          steps: [['先看第 1 項和第 2 項', '先看第 1 項和第 3 項'], [`如果 左項 ${sign} 右項`, `如果 左項 ${opposite} 右項`], ['成立時：兩項交換', '成立時：刪除右項'], ['接著看第 2 項和第 3 項', '接著看第 3 項和第 4 項']],
          hint: '拿三張牌排排看，每一步都照著做。', rule: `${order}排時，左項${up ? '比較大' : '比較小'}才要交換。` };
        if (level === 2) return { goal: `${length} 個數要[[${order}]]，完成[[第一輪]]：每一對相鄰的數都比過`,
          steps: [['位置設為 1', '位置設為 2'], [`重複 ${length - 1} 次`, `重複 ${length - 2} 次`], [`如果 第 位置 項 ${sign} 下一項，就交換`, `如果 第 位置 項 ${opposite} 下一項，就交換`], ['位置改變 1', '位置改變 2']],
          hint: `${length} 個數排成一排，相鄰的有幾對？`, rule: '一輪要從第一對比到最後一對，對數比項數少 1。' };
        return { goal: `把 ${length} 個數[[${order}]][[全部排好]]`,
          steps: [[`重複 ${length - 1} 輪`, '重複 1 輪'], ['每一輪都從第 1 對開始比', '每一輪都從第 2 對開始比'], [`左項 ${sign} 右項時，兩項交換`, `左項 ${sign} 右項時，刪除左項`], ['每排好一輪，下一輪少比 1 對', '每排好一輪，下一輪少比 2 對']],
          hint: '每一輪結束後，哪一個位置一定排好了？', rule: '每一輪會把一個數排到最後面，所以下一輪少比一對。' };
      }
      case '1150806-1': case '1150806-2': case '1150806-3': {
        const { item, modules: [build, mix, share, duel] } = scenario.duel, stock = n * 2 + step;
        if (level === 1) return { goal: `一共 [[${stock} 件]]${item}，打亂後兩隊[[各拿 ${n} 件]][[不同]]的，再[[一件一件]]比`,
          steps: [[`${build}：放入編號 1 到 ${stock}`, `${build}：放入編號 1 到 ${n}`], [`${mix}：把順序隨機打亂`, `${mix}：把順序由小排到大`], [`${share}：兩隊輪流各拿 ${n} 件，拿走就刪除`, `${share}：兩隊都拿最前面的 ${n} 件`], [`${duel}：第 1 件對第 1 件，比完 ${n} 件`, `${duel}：只比第 1 件`]],
          hint: '每個函式做完後，手上有哪些資料？和目標對一對。', rule: '每個函式只負責一件事，做完的結果要讓下一個函式能用。' };
        if (level === 2) return { goal: `兩隊各分 [[${n} 件]]；[[不夠分就先說明並停止]]，最後說出剩幾件`,
          steps: [[`如果 庫存的長度 ＜ ${n} × 2`, `如果 庫存的長度 ＜ ${n}`], ['成立時：說「不夠分」並停止', '成立時：說「不夠分」再繼續分'], [`重複 ${n} 次：我方拿第 1 件並刪除，對手也拿第 1 件並刪除`, `重複 ${n} 次：我方拿第 1 件並刪除，對手拿第 1 件不刪除`], ['說出 庫存的長度', '說出 庫存的第 1 項']],
          hint: `分別用 ${n * 2 - 1} 件和 ${n * 2 + 1} 件走一遍。`, rule: '分配前先確認數量夠兩隊用，拿走的要從庫存刪除。' };
        return { goal: `兩隊各 [[${n} 件]]，一件一件比：[[比較大的得 1 分]]，[[一樣大都不加分]]`,
          steps: [['兩隊的分數都設為 0', '兩隊的分數都設為 1'], [`重複 ${n} 次，每次比下一件`, `重複 ${n - 1} 次，每次比下一件`], ['如果 我方 ＞ 對手，我方分數改變 1', '如果 我方 ≥ 對手，我方分數改變 1'], ['如果 對手 ＞ 我方，對手分數改變 1', '如果 對手 ＞ 我方，我方分數改變 1']],
          hint: '用三種情況試試看：我方大、對手大、一樣大。', rule: '平手的時候最容易看出比較符號對不對；分數也要從 0 開始算。' };
      }
      default: return null;
    }
  }
  function debugQuestion(page, level, context) {
    const { goal, steps, hint, rule } = bugOf(page, level, context);
    const wrong = rand(0, steps.length - 1, context.random);
    const choices = steps.map(([right, bad], index) => `第 ${index + 1} 步：${index === wrong ? bad : right}`);
    const prompt = `目標：${goal}。下面[[哪一步寫錯了]]？`;
    if (new Set(choices).size !== 4) throw new Error(`Invalid debug question: ${prompt}`);
    return {
      prompt: plainPrompt(prompt), promptHtml: formatPrompt(prompt), choices, hints: [hint, '照著每一步走一遍，再和目標比一比。'], key: `${plainPrompt(prompt)}|${choices.join('|')}`,
      matchesChoice: index => index === wrong,
      feedback: showSolution => `${showSolution ? `寫錯的是第 ${wrong + 1} 步。` : ''}應該改成「${steps[wrong][0].replace(/「/g, '『').replace(/」/g, '』')}」。${rule}`
    };
  }

  function createQuestion(page, level, random = Math.random, scenario = active, kind = 'predict') {
    const n = rand(3, level === 3 ? 8 : 6, random);
    const step = rand(2, 6, random);
    const start = rand(2, 12, random);
    if (kind === 'debug') return debugQuestion(page, level, { n, step, start, random, scenario });
    switch (page) {
      case '1150701.html': {
        if (level === 1) {
          const scenes = shuffle([
            ['按下綠旗後開始執行', '當綠旗被點擊'], ['按下空白鍵後開始執行', '當空白鍵被按下'], ['角色碰到邊緣時才去做', '如果碰到邊緣'],
            ['同一件事要做 10 次', '重複 10 次'], ['角色往前走', '移動 10 點'], ['角色換一個方向', '右轉 90 度'], ['畫面上出現一句話', '說出「你好」2 秒']
          ], random).slice(0, 4);
          const [[scene, answer]] = scenes;
          return question(`想要「[[${scene}]]」，應先找[[哪一塊積木]]？`, scenes.map(([, block]) => block), answer, ['把每一塊積木唸出來，想想它會讓角色做什麼。', '有的積木決定什麼時候開始，有的決定做什麼、做幾次。'], `「${answer}」會做到「${scene}」。`, random);
        }
        if (level === 2) {
          const reset = random() < 0.5, first = reset ? '設為' : '改變';
          return numeric(`分數現在是 [[${start}]]。先執行[[「分數${first} ${step}」]]，再執行[[「分數改變 ${n}」]]，現在是幾分？`, reset ? step + n : start + step + n, [reset ? start + step + n : step + n, start + n, start + step], ['比較「設為」和「改變」：哪一個會用到原來的分數？', reset ? `「設為 ${step}」會丟掉原來的 ${start}。` : `「改變 ${step}」是在 ${start} 上再加。`], '「設為」直接換成新的數，「改變」是在原來的數上加。', random);
        }
        return numeric(`分數[[從 ${start} 分開始]]，[[每次答對增加 ${step} 分]]，[[連續答對 ${n} 題]]後是多少分？`, start + step * n, [step * n, start + step, start + step * (n + 1)], ['先算每次增加的總量。', `增加量是 ${step} × ${n}，再加上初始分數。`], `初始值 ${start} 加上 ${n} 次各 ${step} 分。`, random);
      }
      case '1150702.html':
        if (level === 1) return numeric(`[[依序執行]][[「加 ${step}」再「乘 ${n}」]]，[[初始值 ${start}]] 的結果是多少？`, (start + step) * n, [start * n + step, start + step + n, (start + step) * (n + 1)], ['請依程式順序，不能先乘。', `先算 ${start} + ${step}，再乘 ${n}。`], '循序結構必須按照積木的先後順序計算。', random);
        if (level === 2) return numeric(`[[初始值 ${start}]]，把[[「增加 ${step}」重複 ${n} 次]]，最後是多少？`, start + step * n, [step * n, start + step, (start + step) * n], ['重複的是「增加」，不是設定初始值。', `總共增加 ${step} × ${n}。`], '迴圈每次更新一次，共更新指定次數。', random);
        const score = start + step + n;
        const limit = score + rand(-2, 2, random);
        const holds = score > limit, less = step + n;
        return numeric(`[[分數是 ${score}]]。[[如果分數大於 ${limit}]]，那麼分數改變 ${step}；[[否則]]分數改變 ${less}。最後是幾分？`, score + (holds ? step : less), [score + (holds ? less : step), score, score + step + less], ['注意是「大於」，剛好一樣不算大於。', '先判斷條件成不成立，只會做其中一邊。'], `${score} ${holds ? '大於' : '沒有大於'} ${limit}，所以只做「${holds ? '如果' : '否則'}」那一邊。`, random);
      case '1150703.html': {
        const sides = [3, 4, 5, 6, 8, 9, 10, 12][rand(0, 7, random)];
        if (level === 1) return numeric(`畫[[正 ${sides} 邊形]]，重複「前進、轉彎」[[需要幾次]]？`, sides, [sides - 1, sides + 1, sides * 2], ['每次重複完成一條邊。', '邊數與重複次數相同。'], '正多邊形有幾條邊，就執行幾次。', random);
        if (level === 2) return numeric(`畫[[正 ${sides} 邊形]]，[[每次應轉幾度]]才閉合？`, 360 / sides, [180 / sides, 180 - 360 / sides, 360 / sides * 2], ['一圈共 360 度。', `用 360 ÷ ${sides}。`], `外角為 360 ÷ ${sides} 度。`, random);
        const other = sides === 3 ? 6 : 3;
        return numeric(`[[正 ${sides} 邊形的外角]]，比[[正 ${other} 邊形的外角]][[相差幾度]]？`, Math.abs(360 / sides - 360 / other), [360 / sides, 360 / other, (360 / sides + 360 / other) / 2], ['先分別算兩個外角。', `分別用 360 ÷ ${sides} 與 360 ÷ ${other}，再取差。`], '先求各圖形外角，再比較差值。', random);
      }
      case '1150704.html':
        if (level === 1) return numeric(`變數[[從 ${start} 開始]]，執行[[一次「改變 ${step}」]]後是多少？`, start + step, [start, step, start + 2 * step], ['「改變」要加在目前數值上。', `算 ${start} + ${step}。`], '更新後的值是原值加增加量。', random);
        if (level === 2) return numeric(`變數從 ${start} 開始，每輪[[畫完才增加 ${step}]]；[[第 ${n} 輪畫線時]]使用多少？`, start + (n - 1) * step, [(n - 1) * step, start + (n - 2) * step, start + n * step], ['第一輪尚未增加。', `畫第 ${n} 輪前只更新 ${n - 1} 次。`], '更新在畫線之後，所以第 n 輪使用初始值加 n−1 次增加量。', random);
        return numeric(`變數從 ${start} 開始，每輪[[先增加 ${step} 再畫線]]；[[第 ${n} 輪畫線時]]使用多少？`, start + n * step, [n * step, start + (n - 1) * step, start + (n + 1) * step], ['第一輪畫之前就已增加一次。', `畫第 ${n} 輪前已更新 ${n} 次。`], '更新在畫線之前，所以第 n 輪使用初始值加 n 次增加量。', random);
      case '1150705.html': {
        const copies = [4, 6, 8, 9, 12][rand(0, 4, random)];
        if (level === 1) return numeric(`將同一個圖形[[旋轉繪製 ${copies} 次]]，[[每次應旋轉幾度]]才繞完一圈？`, 360 / copies, [180 / copies, 90, 720 / copies], ['完整一圈是 360 度。', `用 360 ÷ ${copies}。`], '每次旋轉角度乘上次數應等於 360 度。', random);
        if (level === 2) return numeric(`每次繪製 [[${n} 條邊]]，共繪製 [[${copies} 個圖形]]，[[總共執行幾次]]畫邊動作？`, n * copies, [n + copies, n * (copies - 1), (n + 1) * copies], ['每個圖形都要完成所有邊。', `算 ${n} × ${copies}。`], '重複的圖形數乘上每個圖形的邊數。', random);
        return numeric(`自訂積木的[[「旋轉角度」設為 ${360 / copies} 度]]。[[重複呼叫幾次]]才會繞完一圈？`, copies, [Math.floor(copies / 2), copies - 1, copies + 1], ['角度總和要達到 360 度。', `算 360 ÷ ${360 / copies}。`], '參數不同時，呼叫次數也要跟著調整。', random);
      }
      case '1150706.html': {
        const { practiceThreshold, shortOutcome, advancedCondition } = scenario.defense;
        const threshold = rand(12, 20, random);
        const costs = [threshold - rand(2, 5, random), threshold + rand(1, 3, random), threshold + rand(5, 8, random), threshold + rand(10, 14, random)];
        const shuffled = shuffle(costs, random);
        const labelsByIndex = ['A', 'B', 'C', 'D'];
        const detail = shuffled.map((cost, index) => `${labelsByIndex[index]}：消耗量 ${cost}`).join('；');
        if (level === 1) return question(`[[${practiceThreshold} ${threshold}]]，${detail}。哪組[[消耗量最少且能${shortOutcome}]]？`, labelsByIndex, labelsByIndex[shuffled.indexOf(costs[1])], ['先排除低於門檻的組合。', '再比較剩下通過門檻的消耗量。'], `消耗量達到 ${threshold} 才有效；最小有效值為 ${costs[1]}。`, random);
        const base = rand(2, 4, random);
        const pairs = shuffle([0, 1, 2, 3].map(offset => ({ count: base + offset, width: offset + 2 })), random);
        const actualCosts = pairs.map(item => item.count * item.width);
        const increase = level === 3 ? 5 : 0;
        const required = threshold + increase;
        const viable = actualCosts.map((cost, index) => ({ cost, index })).filter(item => item.cost >= required).sort((a, b) => a.cost - b.cost);
        const best = viable[0];
        const options = labelsByIndex.map(label => `${label} 組`);
        const rows = labelsByIndex.map((label, index) => `${label}：${pairs[index].count} 個圖形 × 寬度 ${pairs[index].width}`).join('；');
        return question(`[[${practiceThreshold} ${threshold}]]${increase ? `，${advancedCondition}門檻再增加 ${increase}` : ''}；${rows}。哪組[[有效且消耗量最少]]？`, options, `${labelsByIndex[best.index]} 組`, ['每組消耗量＝圖形數 × 寬度。', '先找出達到目前門檻的組合，再比較消耗量。'], `目前門檻是 ${required}，有效組合的最小消耗量是 ${best.cost}。`, random);
      }
      case '1150801.html': {
        const { items: inventory, supplement } = scenario.inventory;
        const items = shuffle(['supply', 'priority', 'tool', 'chip'].map(key => inventory[key].practice ?? inventory[key].name), random);
        const position = rand(1, level === 1 ? items.length : items.length - 1, random);
        if (level === 1) {
          return question(`清單是 [${items.join('、')}]，[[第 ${position} 項]]是什麼？`, items, items[position - 1],
            ['Scratch 清單索引從 1 開始。', `從左邊數第 ${position} 個項目。`],
            '清單項次由左到右從 1 開始計數。', random);
        }
        if (level === 2) {
          return question(`清單是 [${items.join('、')}]，[[在第 ${position} 項插入「${supplement}」]]。[[插入後第 ${position + 1} 項]]是什麼？`,
            [...items.slice(0, -1), supplement], items[position - 1],
            ['插入會讓原本同一位置的項目往後移。', `插入後第 ${position + 1} 項是原本的第 ${position} 項。`],
            '從插入位置起，原有項目的索引都增加 1。', random);
        }
        return question(`清單是 [${items.join('、')}]，[[刪掉第 ${position} 項]]後，[[新的第 ${position} 項]]是什麼？`, items, items[position],
          ['刪除後，後面的項目往前移。', `原本第 ${position + 1} 項會移到第 ${position} 項。`],
          '從刪除位置的下一項起，原有項目的索引都減少 1。', random);
      }
      case '1150802.html': {
        const pitches = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'];
        const notes = shuffle(pitches, random).slice(0, 4);
        const position = rand(1, notes.length, random);
        if (level === 1) {
          return question(`音符清單 [${notes.join('、')}] 依索引播放，[[第 ${position} 個音]]是什麼？`, notes, notes[position - 1],
            ['索引 1 對應第一個音。', `由左到右數第 ${position} 項。`],
            '逐項走訪時，播放順序與清單索引一致。', random);
        }
        const otherPositions = notes.map((_, index) => index + 1).filter(index => index !== position);
        const other = otherPositions[rand(0, otherPositions.length - 1, random)];
        if (level === 2) {
          const [left, right] = [position, other].sort((a, b) => a - b);
          return question(`音符清單 [${notes.join('、')}]，[[交換第 ${left}、${right} 項]]後，[[第 ${position} 個音]]是什麼？`, notes, notes[other - 1],
            ['交換只改變兩個位置。', `看原本的第 ${other} 項，它會移到第 ${position} 項。`],
            '交換後，程式會依新的順序讀取清單。', random);
        }
        const available = pitches.filter(pitch => !notes.includes(pitch));
        const replacement = available[rand(0, available.length - 1, random)];
        const target = rand(0, 1, random) === 0 ? position : other;
        const answer = target === position ? replacement : notes[target - 1];
        const choices = [...new Set([answer, replacement, notes[position - 1], ...notes])].slice(0, 4);
        return question(`音符清單 [${notes.join('、')}]，把[[第 ${position} 項改為「${replacement}」]]，播放到[[第 ${target} 項]]是哪個音？`, choices, answer,
          ['替換只影響指定位置，清單長度不變。', `比較被替換的第 ${position} 項和要讀的第 ${target} 項。`],
          `只有第 ${position} 項換成 ${replacement}。更新清單後，第 ${target} 項是 ${answer}。`, random);
      }
      case '1150803.html': {
        const values = [rand(2, 8, random), rand(3, 9, random), rand(2, 8, random)];
        if (level === 1) {
          const sum = values.reduce((total, value) => total + value, 0);
          return numeric(`清單 [${values.join('、')}] 的[[總和]]是多少？`, sum, [values.length, sum - values[0], sum + values[0]], ['逐項加到累加器。', '不要把清單長度當作資料值。'], '總和是所有項目的累計結果。', random);
        }
        if (level === 2) {
          const even = [rand(2, 6, random) * 2, rand(2, 6, random) * 2];
          const sum = even[0] + even[1];
          return numeric(`清單 [${even.join('、')}] 的[[平均]]是多少？`, sum / 2, [...even, sum], ['先求總和，再除以筆數。', '此清單有 2 筆資料。'], '平均＝總和 ÷ 筆數。', random);
        }
        const { exampleListNames } = scenario.statistics;
        const listName = exampleListNames[rand(0, exampleListNames.length - 1, random)];
        const shape = rand(0, 2, random), average = rand(4, 9, random), empty = '沒有資料';
        const list = shape === 0 ? [] : shape === 1 ? [0, 0, 0] : [average * 2, 0]; // 空清單、全部是 0、其中一筆是 0
        const answer = shape === 0 ? empty : shape === 1 ? '0' : String(average);
        const others = shape === 0 ? ['0', '1', '什麼都不說'] : shape === 1 ? [empty, '3', '1'] : [empty, '0', String(average * 2)];
        return question(`「${listName}」清單是 [[[${list.join('、')}]]]。程式：[[如果清單的長度 ＝ 0，就說「沒有資料」，否則說出 總和 ÷ 長度]]。會說出什麼？`.replace('[[[', '[[［').replace(']]]', '］]]'), [answer, ...others], answer, ['先數清單有幾項。0 也是一筆資料。', '長度是 0 才會說「沒有資料」，其他情況都會算平均。'], shape === 0 ? '清單裡沒有任何一項，長度是 0，不能拿來除。' : `清單有 ${list.length} 項，所以會算平均：${list.reduce((sum, value) => sum + value, 0)} ÷ ${list.length}。`, random);
      }
      case '1150804.html': {
        const length = rand(5, 9, random);
        const draws = rand(1, Math.min(length - 2, level === 1 ? 3 : 5), random);
        if (level === 1) return numeric(`[[候選清單有 ${length} 人]]，[[不重複抽出 ${draws} 人]]後，[[候選清單剩幾人]]？`, length - draws, [draws, length, length - draws - 1], ['每抽出一人，就從候選清單移除一人。', `計算 ${length} − ${draws}。`], '移除後候選數量逐次減一。', random);
        if (level === 2) return numeric(`[[原本 ${length} 張]]不同的牌，[[已選清單有 ${draws} 張]]且不重複。[[兩個清單合計]]仍有幾張？`, length, [draws, length - draws, length + draws], ['抽取是在兩個清單間移動資料。', '候選變少多少，已選就增加多少。'], '不重複抽取不會憑空增加或遺失項目。', random);
        const removes = random() < 0.5;
        return numeric(`候選清單有 [[${length} 人]]。每次抽一人，抽完[[${removes ? '就從候選清單刪除' : '只加到已選，沒有從候選清單刪除'}]]。[[抽了 ${draws} 次]]後，下一次會從幾人裡面抽？`, removes ? length - draws : length, [removes ? length : length - draws, draws, length - draws - 1, length + draws], ['看清楚抽完以後，候選清單有沒有變少。', removes ? `每抽一次少 1 人，一共少 ${draws} 人。` : '沒有刪除，候選清單的人數就不會變，也可能抽到同一個人。'], removes ? '抽到就刪除，候選清單會越來越短，所以不會重複。' : '候選清單沒有變短，抽過的人還在裡面，可能重複抽到。', random);
      }
      case '1150805.html': {
        const a = rand(1, 12, random);
        const otherNumbers = Array.from({ length: 12 }, (_, index) => index + 1).filter(value => value !== a);
        const b = otherNumbers[rand(0, otherNumbers.length - 1, random)];
        const remaining = Array.from({ length: 12 }, (_, index) => index + 1).filter(value => value !== a && value !== b);
        const c = remaining[rand(0, remaining.length - 1, random)];
        if (level === 1) {
          const up = random() < 0.5, bigger = a > b, swap = bigger === up;
          const say = (big, change) => `左邊比較${big ? '大' : '小'}，${change ? '要交換' : '不用交換'}`;
          return question(`要[[${up ? '由小到大' : '由大到小'}]]排，現在比較相鄰的[[左邊 ${a}、右邊 ${b}]]。應該怎麼做？`, [say(true, true), say(true, false), say(false, true), say(false, false)], say(bigger, swap), ['先比大小，再看題目要從哪一邊開始排。', `想想排好以後，${a} 和 ${b} 誰應該在左邊。`], `${up ? '由小到大' : '由大到小'}排，左邊應該是比較${up ? '小' : '大'}的數，因此${swap ? '要交換' : '不用交換'}。`, random);
        }
        if (level === 2) {
          const correct = a > b ? `[${b}、${a}、${c}]` : `[${a}、${b}、${c}]`;
          return question(`[[由小到大]]排序 [${a}、${b}、${c}]，[[只比較前兩項]]後，清單為何？`, [`[${b}、${a}、${c}]`, `[${a}、${b}、${c}]`, `[${a}、${c}、${b}]`, `[${c}、${b}、${a}]`], correct, ['只比較前兩項，第三項不變。', '左邊大於右邊時才交換前兩項。'], '一次相鄰比較只會檢查被比較的兩個位置。', random);
        }
        const values = [a, b, c];
        if (values[0] > values[1]) [values[0], values[1]] = [values[1], values[0]];
        if (values[1] > values[2]) [values[1], values[2]] = [values[2], values[1]];
        const correct = `[${values.join('、')}]`;
        const options = [
          [a, b, c], [a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a]
        ].map(items => `[${items.join('、')}]`).filter(value => value !== correct).slice(0, 3).concat(correct);
        return question(`[[由小到大]]排序 [${a}、${b}、${c}]，完成[[第一輪兩次相鄰比較]]後，清單為何？`, options, correct, ['先比較第 1、2 項，再比較當時的第 2、3 項。', '每一步都在更新後的清單上繼續比較。'], '第一輪會把當時的最大值逐步移向右端。', random);
      }
      case '1150806.html':
        if (level === 1) {
          const { modules, activity } = scenario.duel;
          if (random() < 0.5) {
            const at = rand(0, modules.length - 2, random), after = modules[at + 1];
            return question(`主程式剛做完[[「${modules[at]}」]]，[[緊接著]]應該呼叫哪個自訂積木？`, modules, after, ['剛做完的這一步準備好了什麼？誰會用到它？', `建立、洗牌、分配、${activity}有先後依賴。`], `「${modules[at]}」做完以後，就輪到「${after}」。`, random);
          }
          const index = rand(1, modules.length - 1, random);
          const before = modules[index], prior = modules[index - 1];
          return question(`主程式要執行[[「${before}」]]，[[緊接在它之前]]應完成哪個自訂積木？`, modules, prior, ['想想每一步需要前一步產生什麼資料。', `建立、洗牌、分配、${activity}有先後依賴。`], `「${prior}」應在「${before}」之前完成。`, random);
        }
        if (level === 2) return numeric(`${scenario.duel.inventory}[[有 ${n * 2 + step} 件]]，[[兩隊各分 ${n} 件]]後[[還剩幾件]]？`, step, [n, 2 * n, n + step], ['兩隊各取相同數量。', `總共分出 ${n} × 2 件。`], '剩餘量＝原庫存 − 兩隊分配總量。', random);
        {
          const left = rand(-1, 3, random), stock = n * 2 + left, say = count => `兩隊各拿 ${n} 件，剩 ${count} 件`, short = '說「不夠分」就停止，兩隊都沒有拿';
          const answer = left < 0 ? short : say(left);
          return question(`[[兩隊各需要 ${n} 件]]${scenario.duel.item}，[[庫存有 ${stock} 件]]。分配前會先檢查：[[庫存小於 ${n} × 2 就停止]]。會發生什麼事？`, [short, ...shuffle([0, 1, 2, 3, 4].filter(count => count !== left), random).slice(0, left < 0 ? 3 : 2).map(say), ...(left < 0 ? [] : [answer])], answer, ['先算兩隊一共需要幾件，再和庫存比。', `兩隊一共需要 ${n * 2} 件。剛好夠也可以分。`], left < 0 ? `需要 ${n * 2} 件，庫存只有 ${stock} 件，所以先停下來。` : `需要 ${n * 2} 件，庫存 ${stock} 件夠分，剩 ${left} 件。`, random);
        }
      default:
        return null;
    }
  }

  function gradeAttempt(state, correct) {
    if (state.resolved) return state;
    if (correct) {
      const streak = state.attempts === 0 ? state.streak + 1 : 0;
      return { ...state, level: streak >= 2 ? Math.min(3, state.level + 1) : state.level, streak: streak >= 2 ? 0 : streak, resolved: true };
    }
    const attempts = state.attempts + 1;
    return { ...state, attempts, streak: 0, level: attempts >= 2 ? Math.max(1, state.level - 1) : state.level, resolved: attempts >= 2 };
  }

  // Measure the whole absence on return: background timers may be throttled.
  function createFocusMode({ now = () => performance.now(), canReplace, replace }) {
    let enabled = false;
    let awaySince = null;
    return {
      setEnabled(value) { enabled = Boolean(value); awaySince = null; },
      reset() { awaySince = null; },
      update(away) {
        if (!enabled) { awaySince = null; return; }
        if (away) {
          if (awaySince === null) awaySince = now();
          return;
        }
        const elapsed = awaySince === null ? 0 : now() - awaySince;
        awaySince = null;
        if (elapsed >= 3000 && canReplace()) replace();
      }
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { createQuestion, gradeAttempt, createFocusMode, kinds };
  if (typeof document === 'undefined') return;
  const page = window.location.pathname.split('/').pop();
  if (!lessonPages.test(page)) return;
  const main = document.querySelector('main');
  if (!main) return;
  const section = document.createElement('section');
  section.id = 'adaptive-practice';
  section.className = 'adaptive-practice';
  section.setAttribute('aria-label', '本課自適應練習');
  section.innerHTML = `<div class="adaptive-practice__card">
    <div class="adaptive-practice__head">
      <h2>進階挑戰：兩種題型各答對一題</h2>
      <p class="adaptive-practice__status" aria-live="polite"></p>
    </div>
    <div data-book-unit>
      <fieldset class="adaptive-practice__exercise">
        <legend class="adaptive-practice__question lesson-question">
          <span class="adaptive-practice__question-label">題目</span>
          <span class="adaptive-practice__prompt"></span>
        </legend>
        <div class="adaptive-practice__choices"></div>
      </fieldset>
      <div class="adaptive-practice__actions">
        <button type="button" class="adaptive-practice__check">${window.LessonLabels.checkPrediction}</button>
        <button type="button" class="adaptive-practice__next">換一題（重新累計）</button>
      </div>
      <p class="adaptive-practice__feedback" role="status" aria-live="polite"></p>
    </div>
    <div class="adaptive-practice__toolbar">
      <p>想換難度，答完這一題再選：</p>
      <div class="adaptive-practice__levels" role="group" aria-label="手動選擇練習難度">
        <button type="button" data-level="1">基礎</button>
        <button type="button" data-level="2">標準</button>
        <button type="button" data-level="3">挑戰</button>
      </div>
    </div>
    <p class="adaptive-practice__instructions">「結果預測」和「找出錯誤」輪流出現，連續兩題都第一次就答對才算通過，並提高難度。同一題答錯兩次會顯示詳解並降低難度。重新整理後會重置，作答資料不保存。</p>
    <p class="adaptive-practice__note">這是形成性練習，不能取代作品、資料追蹤與教師評量；繳交時請依本課的必交項目準備。</p>
  </div>`;
  main.parentNode.insertBefore(section, main.nextSibling);

  const focusControls = document.createElement('div');
  focusControls.className = 'adaptive-practice__focus';
  focusControls.innerHTML = `<label class="adaptive-practice__focus-toggle"><input type="checkbox" class="adaptive-practice__focus-enabled" aria-describedby="adaptive-focus-help"><span>專注作答模式（預設關閉）</span></label><p id="adaptive-focus-help">開啟後，離開分頁或切換視窗滿 3 秒，返回時會更換尚未按過「${window.LessonLabels.checkPrediction}」的題目，清除本題選擇並保持難度，不扣分。已檢查的題目保留供訂正；需要切到 Scratch 或查資料時，請先關閉。此模式僅作用於本區練習，不影響課程操作，也不是可靠的防作弊機制。</p><p class="adaptive-practice__focus-notice" role="status" aria-live="polite">專注作答模式已關閉，可自由切換視窗。</p>`;
  section.querySelector('.adaptive-practice__card').insertBefore(focusControls, section.querySelector('.adaptive-practice__note'));

  const prompt = section.querySelector('.adaptive-practice__prompt');
  const choices = section.querySelector('.adaptive-practice__choices');
  const status = section.querySelector('.adaptive-practice__status');
  const feedback = section.querySelector('.adaptive-practice__feedback');
  const check = section.querySelector('.adaptive-practice__check');
  const next = section.querySelector('.adaptive-practice__next');
  const focusEnabled = focusControls.querySelector('.adaptive-practice__focus-enabled');
  const focusNotice = focusControls.querySelector('.adaptive-practice__focus-notice');
  let state = { level: 1, streak: 0, attempts: 0, resolved: false };
  let current;
  let previous = '';
  let kind = 'debug';
  const updateStatus = () => {
    status.textContent = `難度：${labels[state.level - 1]}｜題型：${kinds[kind]}｜連續答對 ${state.streak}／2`;
    section.querySelectorAll('[data-level]').forEach(button => {
      button.setAttribute('aria-pressed', String(Number(button.dataset.level) === state.level));
    });
  };
  // 題型固定輪流；專注模式換題時，只換同一種題型的新題。
  const newQuestion = (keepKind = false) => {
    if (!keepKind) kind = kind === 'predict' ? 'debug' : 'predict';
    const create = random => createQuestion(page, state.level, random, undefined, kind);
    focusMode.reset();
    let attempts = 0;
    do { current = create(); } while (current.key === previous && ++attempts < 15);
    // Even a run of repeated random values must not leave the same question.
    if (current.key === previous) {
      current = [0, 0.5, 0.999999].map(value => create(() => value)).find(item => item.key !== previous) || current;
    }
    previous = current.key;
    section.setAttribute('data-kind', kind);
    state = { ...state, attempts: 0, resolved: false };
    prompt.innerHTML = current.promptHtml;
    choices.innerHTML = current.choices.map((choice, index) => `<label>
      <input type="radio" name="adaptive-choice" value="${index}">
      <span class="adaptive-practice__choice-letter">${'ABCD'[index]}.</span>
      <span class="adaptive-practice__choice-text">${escapeHtml(choice)}</span>
    </label>`).join('');
    feedback.textContent = `選一個答案，再按「${window.LessonLabels.checkPrediction}」。`;
    check.disabled = false;
    next.textContent = '換一題（重新累計）';
    updateStatus();
  };
  const focusMode = createFocusMode({
    canReplace: () => !state.resolved && state.attempts === 0,
    replace: () => {
      newQuestion(true);
      focusNotice.textContent = '離開已滿 3 秒，已更換未提交的題目並清除選擇；難度與連續答對紀錄不變，不扣分。';
    }
  });
  let pageFocused = document.hasFocus();
  const updateFocus = () => focusMode.update(document.hidden || !pageFocused);
  focusEnabled.addEventListener('change', () => {
    focusMode.setEnabled(focusEnabled.checked);
    focusNotice.textContent = focusEnabled.checked
      ? '專注作答模式已開啟。需要切到 Scratch 或查資料時，請先關閉。'
      : '專注作答模式已關閉，可自由切換視窗。';
    pageFocused = document.hasFocus();
    updateFocus();
  });
  window.addEventListener('blur', () => { pageFocused = false; updateFocus(); });
  window.addEventListener('focus', () => { pageFocused = true; updateFocus(); });
  document.addEventListener('visibilitychange', () => {
    pageFocused = document.hasFocus();
    updateFocus();
  });
  section.querySelector('.adaptive-practice__levels').addEventListener('click', event => {
    const level = Number(event.target.dataset.level);
    if (![1, 2, 3].includes(level)) return;
    state = { level, streak: 0, attempts: 0, resolved: false };
    newQuestion();
  });
  check.addEventListener('click', () => {
    if (state.resolved) return;
    const selected = choices.querySelector('input:checked');
    if (!selected) { feedback.textContent = '請先選一個答案，再說出理由。'; return; }
    const correct = current.matchesChoice(Number(selected.value));
    const nextState = gradeAttempt(state, correct);
    // 連續兩道新題第一次就答對才算通過；題型輪流出現，所以兩種題型一定各答對一題。
    const cleared = correct && !state.attempts && state.streak >= 1;
    if (cleared) section.setAttribute('data-lesson-activity', '');
    if (correct) feedback.textContent = `${state.attempts ? '修正後答對。' : '首次答對。'}${current.feedback()} ${cleared ? `兩種題型都答對，挑戰通過！${nextState.level > state.level ? '已提高難度，想再試可以繼續。' : ''}` : '再換一題，連續兩題第一次就答對，才算通過。'}`;
    else if (nextState.resolved) feedback.textContent = `先看這一題怎麼做。${current.hints[1]} ${current.feedback(true)}下一題改用較基礎的資料；請重新預測。`;
    else feedback.innerHTML = formatPrompt(`[[提示]]　${current.hints[0]}可修改選擇後再檢查一次。`);
    state = nextState;
    if (state.resolved) { check.disabled = true; next.textContent = '練習下一題'; }
    updateStatus();
  });
  next.addEventListener('click', () => {
    if (!state.resolved) state = { ...state, streak: 0 };
    newQuestion();
  });
  newQuestion();
})();

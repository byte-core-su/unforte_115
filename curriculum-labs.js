(() => {
  const { active, escapeHtml, formatPrompt, inventorySearchPool } = window.CourseScenarios;
  const { defense, duel } = active;
  const page = window.location.pathname.split('/').pop();
  const main = document.querySelector('main');
  if (!main) return;

  const labs = {
    '1150701.html': {
      title: '資訊使用情境判斷',
      intro: '想一想，使用積木程式和網路素材時，怎麼[[保護個資與帳號]]，並[[確認素材能不能使用]]？',
      html: `<div class="curriculum-lab__questions" data-quiz="g7-safety"></div>`
    },
    '1150706.html': {
      title: escapeHtml(defense.labTitle),
      intro: `使用匿名範例資料，先搜尋指定測試、比較${escapeHtml(defense.labResult)}，再計算平均資源消耗；將結論用於改良${escapeHtml(defense.project)}。`,
      html: `
        <div data-book-unit>
          <p>一共兩題。第 1 題練習查資料和比較，第 2 題還要算出四組的平均。</p>
          <div class="curriculum-lab__controls">
            <label>1. 選擇要查的測試編號 <select id="g7-data-query"></select></label>
            <button type="button" id="g7-data-search">查詢這一組</button>
          </div>
          <p id="g7-data-found" role="status"></p>
          <div id="g7-data-result" class="curriculum-lab__result" aria-live="polite"></div>
          <label for="g7-data-prediction" class="lesson-question lesson-question--spaced" data-question-label="2. 提交預測">哪一組<mark class="quiz-keyword">有效</mark>，而且<mark class="quiz-keyword">消耗資源最少</mark>？</label>
          <div class="curriculum-lab__controls">
            <select id="g7-data-prediction"><option value="">選一組作為答案</option><option>A</option><option>B</option><option>C</option><option>D</option></select>
            <button type="button" id="g7-data-run">核對預測</button>
          </div>
          <div id="g7-data-average-task" hidden>
            <label for="g7-data-average" id="g7-data-average-question" class="lesson-question lesson-question--spaced" data-question-label="3. 算平均"></label>
            <div class="curriculum-lab__controls">
              <input id="g7-data-average" type="number" inputmode="decimal" step="any" min="0" placeholder="平均消耗量">
              <button type="button" id="g7-data-average-check">核對平均</button>
            </div>
            <p id="g7-data-average-feedback" role="status"></p>
          </div>
          <div class="curriculum-lab__controls">
            <button type="button" id="g7-data-new" class="curriculum-lab__secondary">再產生一題</button>
            <button type="button" id="g7-data-demo" class="curriculum-lab__secondary">固定示範</button>
          </div>
        </div>
        <p class="curriculum-lab__task">兩題都做完後，把第 2 題的四組消耗量、選擇理由和平均算式寫進本課紀錄表。</p>`
    },
    '1150801.html': {
      title: '循序搜尋：逐項檢查清單',
      intro: '看完示範後，先預測比對範圍，再接手一個還沒查完的搜尋。',
      html: `
        <h3 id="g8-search-title" tabindex="-1"></h3>
        <p id="g8-search-prompt" class="lesson-question lesson-question--spaced" data-question-label="搜尋任務"></p>
        <div class="curriculum-lab__result">
          <ol id="g8-search-trace" aria-label="清單與已比對項目"></ol>
          <p id="g8-search-state" role="status"></p>
        </div>
        <div class="curriculum-lab__controls" data-book-unit>
          <label id="g8-search-prediction-label" hidden><span class="lesson-question lesson-question--compact" data-question-label="預測題">從第 1 項<mark class="quiz-keyword">比到第幾項</mark>？</span>
            <select id="g8-search-prediction"></select>
          </label>
          <label id="g8-search-reason-label" hidden><span class="lesson-question lesson-question--compact" data-question-label="題目">為什麼可以<mark class="quiz-keyword">回報找不到</mark>？</span>
            <select id="g8-search-reason">
              <option value="">先選理由</option>
            </select>
          </label>
          <button type="button" id="g8-search-step">檢查下一項</button>
          <button type="button" id="g8-search-stop" class="curriculum-lab__secondary" hidden>停止，回報找不到</button>
          <button type="button" id="g8-search-reset" class="curriculum-lab__secondary" hidden>重新預測</button>
          <button type="button" id="g8-search-advance" hidden></button>
        </div>`
    },
    '1150802.html': {
      title: '音訊與作品使用判斷',
      intro: '先判斷錄音和旋律能不能使用或分享。錄音比對會在你的瀏覽器中完成。',
      html: `<div class="curriculum-lab__questions" data-quiz="g8-ethics"></div>`
    },
    '1150805.html': {
      title: '洗牌前後有哪些牌？',
      intro: '洗牌會打亂順序。每種牌的張數都應和原來一樣。',
      html: `
        <div id="g8-shuffle-task">
        <details class="lesson-reference" open>
          <summary>示範：從牌堆移走一張牌</summary>
          <div class="curriculum-lab__result">
            <p>操作前：牌堆 ［1、2、3、3］，洗牌清單是空的。</p>
            <p>抽到第 3 項。把這張 3 加到洗牌清單，再從牌堆刪掉第 3 項。</p>
            <p>操作後：牌堆 ［1、2、3］，洗牌清單 ［3］。原牌堆空了就停止。</p>
          </div>
        </details>
        <h3>找出正確的洗牌結果</h3>
        <div data-book-unit>
          <label for="g8-shuffle-choice" id="g8-shuffle-prompt" class="lesson-question lesson-question--spaced" data-question-label="題目"></label>
          <div class="curriculum-lab__controls">
            <select id="g8-shuffle-choice">
              <option value="">請選一個洗牌結果</option>
            </select>
            <button type="button" id="g8-shuffle-check">檢查牌數</button>
            <button type="button" id="g8-shuffle-retry" class="curriculum-lab__secondary" hidden>重做洗牌判斷</button>
          </div>
          <p id="g8-shuffle-state" class="curriculum-lab__result" role="status"></p>
        </div>
        </div>`,
      sortingHtml: `
          <h2 id="g8-sort-title">比較相鄰兩項</h2>
          <div id="g8-sort-actions" data-book-unit>
            <p id="g8-sort-question" class="lesson-question lesson-question--spaced" data-question-label="判斷題" aria-live="polite"></p>
            <div class="curriculum-lab__controls" role="group" aria-labelledby="g8-sort-question">
              <button type="button" id="g8-sort-swap">交換</button>
              <button type="button" id="g8-sort-keep">不交換</button>
            </div>
          </div>
          <div id="g8-sort-stop-task" hidden>
            <div id="g8-sort-trace" class="curriculum-lab__result"></div>
            <div data-book-unit>
              <label for="g8-sort-stop" class="lesson-question lesson-question--spaced" data-question-label="停止條件">比較完一整輪後，哪個情況可以<mark class="quiz-keyword">提早停止排序</mark>？</label>
              <div class="curriculum-lab__controls">
                <select id="g8-sort-stop">
                  <option value="">請選停止條件</option>
                </select>
                <button type="button" id="g8-sort-check">檢查停止條件</button>
              </div>
            </div>
          </div>
          <p id="g8-sort-state" class="curriculum-lab__result" role="status"></p>
          <div id="g8-sort-evidence" class="curriculum-lab__result" hidden>
            <button type="button" id="g8-sort-copy">複製洗牌與排序紀錄</button>
            <button type="button" id="g8-sort-retry" class="curriculum-lab__secondary">重做相鄰比較</button>
            <p id="g8-sort-copy-status" role="status"></p>
            <textarea id="g8-sort-report" aria-label="洗牌與排序紀錄" rows="3" readonly hidden></textarea>
          </div>`
    },
    '1150806.html': {
      title: `用自訂積木分工完成${escapeHtml(duel.activity)}`,
      intro: '把一大段程式拆成具名的自訂積木。先決定呼叫順序，再到 積木程式建立並測試各段功能。',
      html: `
        <div data-book-unit>
          <p id="g8-module-question" class="lesson-question lesson-question--spaced" data-question-label="排序題">想一想點綠旗後要先做什麼。依執行順序點選下方<mark class="quiz-keyword">四個自訂積木</mark>。</p>
          <div class="curriculum-lab__controls" id="g8-module-options" role="group" aria-labelledby="g8-module-question"></div>
          <div id="g8-module-state" class="curriculum-lab__result" aria-live="polite"></div>
          <button type="button" id="g8-module-reset" class="curriculum-lab__secondary">重排呼叫順序</button>
        </div>
        <p class="curriculum-lab__task">積木程式實作提示：建立${duel.modules.map(name => `「${escapeHtml(name)}」`).join('')}四個自訂積木，分別測試。改變${escapeHtml(duel.item)}數量，看看裝備不足時程式怎麼處理。</p>`
    }
  };

  const lab = labs[page];
  if (!lab) return;
  const section = document.createElement('section');
  section.id = 'curriculum-lab';
  section.className = 'curriculum-lab';
  section.setAttribute('aria-labelledby', 'curriculum-lab-title');
  const intro = /[？?]/.test(lab.intro)
      ? `<p class="lesson-question lesson-question--spaced" data-question-label="思考題">${formatPrompt(lab.intro)}</p>` : `<p>${lab.intro}</p>`;
  section.innerHTML = `<div class="curriculum-lab__card"><h2 id="curriculum-lab-title">${lab.title}</h2>${intro}${lab.html}</div>`;
  // Dynamic lessons replace app-container contents; keep the lab outside that render root.
  if (main.id === 'app-container') main.insertAdjacentElement('afterend', section);
  else main.appendChild(section);

  const randomInt = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
  const shuffle = items => {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = randomInt(0, i);
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  };

  const optionsHtml = choices => shuffle(choices).map(([value, label]) =>
    `<option value="${value}">${label}</option>`).join('');

  const safety = [
    ['準備[[分享 積木程式]]時，哪種做法較合適？', ['在作品說明寫出全班真實姓名', '用角色代號，分享前檢查個資', '公開同學的帳號密碼'], '5c109d84ddf02b5fe7b24165.1f1f27ba8c365b4797dc38220ca317f2d41d228a976d57844f033f01931c5fd6', '5YWs6ZaL5L2c5ZOB5LiN5oeJ5YyF5ZCr5Y+v6L6o6K2Y5ZCM5a2455qE5YCL5Lq66LOH5paZ44CC'],
    ['想使用[[網路上的圖片或音樂]]，應先做什麼？', ['確認授權並標示來源或改用可使用素材', '只要能下載就直接使用', '刪掉作者名稱再上傳'], '8e914be9ebcb65cf141fe7ee.8f034b70656bd228508885bbd0c41d931fa0849ef1bebde7007e647eccf4c9df', '57Sg5p2Q55qE5ZCI55CG5L2/55So6IiH5o6I5qyK6ZyA6KaB5YWI56K66KqN44CC'],
    ['收到[[要求輸入 積木程式密碼]]的[[陌生連結]]，應如何處理？', ['立即輸入，避免帳號失效', '轉傳全班', '不要輸入，向教師確認並使用官方網站'], 'c248bcfcf6bce448c8b8f84b.8f549dc92052e658cdb34676b1359fe3d65cc2fa0058448cd18742c1c879923f', '5LiN5piO6YCj57WQ5Y+v6IO95piv6Yej6a2a6aCB6Z2i77yb5LiN6KaB5rSp6Zyy5a+G56K844CC']
  ];
  const ethics = [
    ['要用[[錄音做旋律比對]]，[[哪一種資料]]最適合？', ['包含其他同學談話的錄音', '自己錄製且不含他人個資的短音檔', '未經同意的班級錄影'], '2f7c83812e61243a8c22c648.f81d56fac70283cf2677c9e274721b432f7e9e1517e5c326e17a0caf3bba72ee', '5o6h55So6Ieq5bex55qE55+t6YyE6Z+z77yM6YG/5YWN5pS26YCy5LuW5Lq66IGy6Z+z6IiH5YCL6LOH44CC'],
    ['打算[[公開分享改編旋律]]時，應如何[[處理來源]]？', ['先確認授權及可使用範圍', '只要標題不同就不用理會授權', '由系統自動比對就代表可以公開'], 'a2fbb9abbfa6a310dc5d2589.c33121e1e04642c10143ca03febaf8379984ef5f1cc6e1f8cdaf15646307f699', '5q+U5bCN5Yqf6IO95LiN5pyD5o6I5LqI5L2c5ZOB5oiW6YyE6Z+z55qE5L2/55So5qyK44CC']
  ];
  const quizRoot = section.querySelector('[data-quiz]');
  if (quizRoot) {
    const { verify, decodeFeedback, unavailable } = window.QuizVerification;
    const bank = quizRoot.dataset.quiz === 'g7-safety' ? safety : ethics;
    let questions = shuffle(bank);
    let questionIndex = 0;
    function showQuestion() {
      const [question, options, seal, encodedFeedback] = questions[questionIndex];
      const choices = shuffle(options.map((label, slot) => ({ label, slot })));
      quizRoot.innerHTML = `<div data-book-unit><fieldset>
        <legend class="lesson-question" data-question-label="第 ${questionIndex + 1} 題 / 共 ${questions.length} 題">${formatPrompt(question)}</legend>
        ${choices.map(({ label }, position) => `<label><input type="radio" name="lab-q-${questionIndex}" value="${position}"> ${label}</label>`).join('')}
      </fieldset>
      <div class="curriculum-lab__controls">
        <button type="button" data-quiz-check>${window.LessonLabels.checkJudgment}</button>
        <button type="button" data-quiz-next hidden>下一題</button>
        <button type="button" data-quiz-retry class="curriculum-lab__secondary" hidden>重新作答</button>
      </div>
      <p class="curriculum-lab__result" role="status"></p></div>`;
      const fieldset = quizRoot.querySelector('fieldset');
      const check = quizRoot.querySelector('[data-quiz-check]');
      const next = quizRoot.querySelector('[data-quiz-next]');
      const retry = quizRoot.querySelector('[data-quiz-retry]');
      const result = quizRoot.querySelector('[role="status"]');
      check.addEventListener('click', async () => {
        if (check.disabled) return;
        const selected = fieldset.querySelector('input:checked');
        if (!selected) { result.textContent = '請先選擇。'; return; }
        check.disabled = fieldset.disabled = true;
        let correct;
        try {
          correct = await verify(seal, choices[Number(selected.value)]?.slot);
          result.textContent = `${correct ? '正確。' : '再想想。'}${decodeFeedback(encodedFeedback)}`;
        } catch {
          correct = false;
          result.textContent = unavailable;
        }
        if (!correct) { check.disabled = fieldset.disabled = false; return; }
        if (questionIndex + 1 === questions.length) {
          retry.hidden = false;
          section.setAttribute('data-lesson-activity', '');
          return;
        }
        next.hidden = false;
      });
      next.addEventListener('click', () => {
        questionIndex++;
        showQuestion();
        quizRoot.querySelector('input').focus();
      });
      retry.addEventListener('click', () => {
        questionIndex = 0;
        questions = shuffle(bank);
        section.removeAttribute('data-lesson-activity');
        showQuestion();
        quizRoot.querySelector('input').focus();
      });
    }
    showQuestion();
  }

  if (page === '1150706.html') {
    const demoRecords = [
      { id: 'A', count: 4, width: 1, blocked: false },
      { id: 'B', count: 6, width: 3, blocked: true },
      { id: 'C', count: 8, width: 5, blocked: true },
      { id: 'D', count: 5, width: 4, blocked: true }
    ];
    // 抽不到合格題目時用的備用題，每一題都符合 fair 的條件。
    const spareCases = [
      { threshold: 15, pairs: [[2, 3], [5, 4], [4, 4], [3, 4]] },
      { threshold: 18, pairs: [[3, 3], [9, 2], [6, 4], [7, 3]] },
      { threshold: 20, pairs: [[2, 5], [8, 3], [4, 5], [3, 4]] },
      { threshold: 14, pairs: [[6, 2], [7, 2], [8, 1], [9, 4]] }
    ];
    // 公平的題目：至少兩組有效、一組無效，才真的要比較；最省的只有一組；四組參數都不同；平均最多一位小數，不用取位。
    const fair = ({ threshold, pairs }) => {
      const costs = pairs.map(([count, width]) => count * width);
      const valid = costs.filter(value => value >= threshold).sort((a, b) => a - b);
      return valid.length >= 2 && valid.length < pairs.length && valid[0] < valid[1]
        && new Set(pairs.map(String)).size === pairs.length && costs.reduce((total, value) => total + value, 0) % 2 === 0;
    };
    let records = [];
    let threshold = 15;
    let demo = false;
    let firstDone = false;
    let round = 1; // 第 1 題練習查詢和比較，第 2 題再加上平均。
    let previous = '';
    let searched = false;
    let checked = false;
    let averaged = false;
    const result = section.querySelector('#g7-data-result');
    const query = section.querySelector('#g7-data-query');
    const found = section.querySelector('#g7-data-found');
    const prediction = section.querySelector('#g7-data-prediction');
    const another = section.querySelector('#g7-data-new');
    const averageTask = section.querySelector('#g7-data-average-task');
    const averageField = section.querySelector('#g7-data-average');
    const averageFeedback = section.querySelector('#g7-data-average-feedback');
    query.innerHTML = '<option value="">選一組查詢</option>' + demoRecords.map(item => `<option value="${item.id}">${item.id}</option>`).join('');
    const cost = item => item.count * item.width;
    const sum = list => list.reduce((total, item) => total + cost(item), 0);
    const bestOf = () => records.filter(item => item.blocked).sort((a, b) => cost(a) - cost(b))[0];
    const correct = () => checked && prediction.value === bestOf().id;
    const working = () => `（${records.map(cost).join('＋')}）÷ ${records.length}＝${sum(records) / records.length}`;
    const signature = item => `${item.threshold}:${item.pairs.join(' ')}`;
    const newCase = () => {
      if (firstDone) round = 2;
      const draw = () => ({ threshold: randomInt(12, 22), pairs: Array.from({ length: 4 }, () => [randomInt(2, 9), randomInt(1, 5)]) });
      const usable = item => fair(item) && signature(item) !== previous;
      let next = draw();
      for (let attempts = 0; !usable(next) && attempts < 200; attempts++) next = draw();
      if (!usable(next)) next = spareCases.map(item => ({ ...item, pairs: shuffle(item.pairs) })).find(usable);
      previous = signature(next);
      threshold = next.threshold;
      records = shuffle(next.pairs).map(([count, width], index) => ({ id: demoRecords[index].id, count, width, blocked: count * width >= threshold }));
      demo = false;
      resetCase();
    };
    const resetCase = () => {
      searched = !demo && round === 2; // 第 1 題已經練過查詢，第 2 題直接比較。
      checked = false;
      averaged = false;
      query.value = '';
      found.textContent = '';
      prediction.value = '';
      prediction.disabled = false;
      averageField.value = '';
      averageField.disabled = false;
      averageFeedback.textContent = '';
      run(false);
    };
    const run = (reveal = true) => {
      if (reveal && !demo && searched && prediction.value && !checked) {
        checked = true;
        prediction.disabled = true;
        if (correct()) { firstDone = true; section.setAttribute('data-round-done', ''); }
      }
      const state = demo || (checked && !correct()) ? 'retry' : averaged ? 'done' : checked ? (round === 1 ? 'next' : 'average') : searched ? 'predict' : 'query';
      const feedback = {
        retry: demo ? '看完固定示範後，按「再產生一題」自己做。' : '預測不同。對照表格的門檻與消耗量，再按「再產生一題」試一次。',
        done: '把四組消耗量、選這一組的理由和平均算式，寫進紀錄表。',
        next: '預測符合條件。按「做第 2 題」，這次還要算平均。',
        average: '預測符合條件。接著算全部四組的平均。',
        predict: '比較表格，在第 2 步選出達到門檻且消耗量最小的一組。',
        query: '先在第 1 步選一個測試編號並查詢。'
      }[state];
      const showResults = demo || checked;
      const best = bestOf();
      const summary = showResults ? `有效且最省資源的是 ${best.id}（消耗量 ${cost(best)}）。${demo || averaged ? `四組平均＝${working()}。` : ''}` : '';
      section.setAttribute('data-task-state', state);
      another.textContent = state === 'next' ? '做第 2 題' : '再產生一題';
      another.hidden = section.querySelector('#g7-data-demo').hidden = state === 'average'; // 還沒算平均以前，不讓題目被換掉。
      averageTask.hidden = !['average', 'done'].includes(state);
      section.querySelector('#g7-data-average-question').innerHTML = averageTask.hidden ? ''
        : `四組的消耗量是 ${records.map(item => `${item.id} ${cost(item)}`).join('、')}。<mark class="quiz-keyword">全部四組</mark>的平均消耗量是多少？`;
      result.innerHTML = `<p>${demo ? '固定示範' : `第 ${round} 題，共 2 題`}；本題${escapeHtml(defense.labThreshold)}為 ${threshold}，圖形數 × 筆跡寬度達到門檻才算${escapeHtml(defense.outcome)}。</p><table><caption>測試資料（消耗量＝圖形數 × 筆跡寬度）</caption><thead><tr><th>編號</th><th>圖形數</th><th>寬度</th><th>${escapeHtml(defense.outcome)}</th><th>消耗量</th></tr></thead><tbody>${records.map(item => `<tr><td>${item.id}</td><td>${item.count}</td><td>${item.width}</td><td>${item.blocked ? '是' : '否'}</td><td>${showResults ? cost(item) : '？'}</td></tr>`).join('')}</tbody></table><p>${summary}${feedback}</p>`;
    };
    section.querySelector('#g7-data-search').addEventListener('click', () => {
      const record = records.find(item => item.id === query.value);
      if (!record) { found.textContent = '請先選擇要查的測試編號。'; return; }
      searched = true;
      found.textContent = `查到 ${record.id} 組。圖形數 ${record.count}，筆跡寬度 ${record.width}，消耗量 ${cost(record)}。${defense.labResult}：${record.blocked ? '有效' : '未通過'}。`;
      run(false);
      window.LessonRoute?.showTask?.(found);
    });
    section.querySelector('#g7-data-run').addEventListener('click', () => {
      run();
      window.LessonRoute?.showTask?.(averageTask.hidden ? result : averageTask);
    });
    // 送出以前不顯示平均值；算錯時只說漏了哪一步。
    section.querySelector('#g7-data-average-check').addEventListener('click', () => {
      if (!correct() || round !== 2 || averaged) return;
      const value = averageField.value.trim() === '' ? NaN : Number(averageField.value);
      const valid = records.filter(item => item.blocked);
      const near = number => Math.abs(value - number) < .06;
      if (value === sum(records) / records.length) {
        averaged = true;
        averageField.disabled = true;
        averageFeedback.textContent = `答對了。平均＝${working()}。`;
        section.setAttribute('data-lesson-activity', '');
        run(false);
      } else averageFeedback.textContent = !Number.isFinite(value) ? '先填一個數字。'
        : near(sum(valid) / valid.length) ? `這題要算全部四組。沒有${defense.outcome}的也要加進去。`
        : near(sum(records)) ? '這是四組的總和，還要再除以組數。'
        : '先把四組的消耗量加起來，再除以 4。可以用計算機。';
      window.LessonRoute?.showTask?.(averageTask);
    });
    another.addEventListener('click', newCase);
    section.querySelector('#g7-data-demo').addEventListener('click', () => {
      records = demoRecords.map(item => ({ ...item }));
      threshold = 15;
      demo = true;
      resetCase();
    });
    newCase();
  }

  if (page === '1150801.html') {
    const pool = inventorySearchPool(active);
    const found = shuffle(pool).slice(0, randomInt(4, 6));
    const missing = shuffle(pool).slice(0, 5);
    const cases = [
      { title: '示範：找到就停止', list: pool.slice(0, 4), target: pool[1], checked: 0 },
      { title: '第 1 題：預測比對範圍', list: found, target: found[randomInt(2, found.length - 1)], checked: 0 },
      { title: '第 2 題：接手搜尋到最後', list: missing, target: pool.find(item => !missing.includes(item)), checked: 2 }
    ];
    const title = section.querySelector('#g8-search-title');
    const prompt = section.querySelector('#g8-search-prompt');
    const trace = section.querySelector('#g8-search-trace');
    const state = section.querySelector('#g8-search-state');
    const prediction = section.querySelector('#g8-search-prediction');
    const predictionLabel = section.querySelector('#g8-search-prediction-label');
    const reason = section.querySelector('#g8-search-reason');
    reason.innerHTML += optionsHtml([
      ['some', '已經比到不符合的項目'],
      ['all', '每一項都比過，而且都不符合'],
      ['last', '只要比過最後一個項目就好']
    ]);
    const reasonLabel = section.querySelector('#g8-search-reason-label');
    const step = section.querySelector('#g8-search-step');
    const stop = section.querySelector('#g8-search-stop');
    const retry = section.querySelector('#g8-search-reset');
    const advance = section.querySelector('#g8-search-advance');
    let stage = 0;
    let checked = 0;
    let passed = false;
    const current = () => cases[stage];

    function showTrace() {
      const { list, target } = current();
      trace.innerHTML = list.map((item, index) => {
        const checkedItem = index < checked;
        const result = checkedItem ? (item === target ? '符合' : '不符') : '未比對';
        return `<li${checkedItem ? ' data-compared' : ''}><span>第 ${index + 1} 項</span> ${escapeHtml(item)} <small>${result}</small></li>`;
      }).join('');
    }

    function begin() {
      const lessonCase = current();
      checked = lessonCase.checked;
      passed = false;
      title.textContent = lessonCase.title;
      const task = ['按「檢查下一項」，看[[搜尋停在哪裡]]。', '先選[[比對範圍]]，再逐項核對。', '隊員只比過前兩項就回報找不到。請接手，決定[[何時才能停止]]。'][stage];
      prompt.innerHTML = formatPrompt(`尋找「[[${lessonCase.target}]]」。${task}`);
      predictionLabel.hidden = stage !== 1;
      prediction.innerHTML = '<option value="">先選答案</option>' + lessonCase.list.map((_, index) =>
        `<option value="${index + 1}">第 ${index + 1} 項</option>`).join('');
      prediction.value = '';
      prediction.disabled = false;
      reasonLabel.hidden = true;
      step.hidden = false;
      step.disabled = false;
      stop.hidden = stage !== 2;
      stop.disabled = false;
      retry.hidden = true;
      advance.hidden = true;
      advance.textContent = stage === 0 ? '開始第 1 題' : '進入第 2 題';
      state.textContent = stage === 2 ? '前兩項已比過，都不符合。' : '從第 1 項開始比對。';
      showTrace();
    }

    step.addEventListener('click', () => {
      const { list, target } = current();
      if (passed || checked >= list.length) return;
      if (stage === 1 && !prediction.value) {
        state.textContent = '請先選預測會比到第幾項。';
        prediction.focus();
        return;
      }
      prediction.disabled = true;
      const item = list[checked++];
      showTrace();
      if (item === target) {
        passed = stage === 0 || Number(prediction.value) === checked;
        state.textContent = `第 ${checked} 項符合，搜尋停止。${stage === 1 ? (passed ? '預測正確。' : '實際停下的位置和預測不同。看完比對紀錄後，再試一次。') : '後面的項目不用再比。'}`;
        step.disabled = true;
        advance.hidden = !passed;
        retry.hidden = passed;
        (passed ? advance : retry).focus();
        return;
      }
      const atEnd = checked === list.length;
      state.textContent = `第 ${checked} 項不符。${atEnd ? '清單已比完，請回報結果。' : `還有 ${list.length - checked} 項未比對。`}`;
      if (atEnd) {
        step.disabled = true;
        reasonLabel.hidden = false;
        reason.focus();
      }
    });
    stop.addEventListener('click', () => {
      if (stage !== 2 || passed) return;
      if (checked < current().list.length) {
        state.textContent = `還沒比完。第 ${checked + 1} 項還沒檢查，現在不能回報找不到。`;
        return;
      }
      if (reason.value !== 'all') {
        state.textContent = reason.value
          ? '再對照紀錄：如果最後一項剛好符合，就要回報找到。請選出這次回報找不到的理由。'
          : '請先選出回報找不到的理由。';
        reason.focus();
        return;
      }
      passed = true;
      stop.disabled = true;
      reason.disabled = true;
      state.textContent = `已檢查全部 ${checked} 項，沒有符合的項目。回報正確，兩題都通過了。`;
      section.setAttribute('data-lesson-activity', '');
    });
    retry.addEventListener('click', () => {
      begin();
      prediction.focus();
    });
    advance.addEventListener('click', () => {
      if (!passed || stage === 2) return;
      stage++;
      begin();
      title.focus();
    });
    begin();
  }

  if (page === '1150805.html') {
    const sorting = document.createElement('section');
    sorting.id = 'sorting-lab';
    sorting.className = 'curriculum-lab';
    sorting.setAttribute('data-route-locked', '');
    sorting.setAttribute('aria-labelledby', 'g8-sort-title');
    sorting.innerHTML = `<div class="curriculum-lab__card">${lab.sortingHtml}</div>`;
    section.after(sorting);

    const get = id => (id.startsWith('sort-') ? sorting : section).querySelector(`#g8-${id}`);
    const asList = items => `［${items.join('、')}］`;
    const [first, second, repeated] = shuffle([2, 3, 4, 5, 6, 7]).slice(0, 3);
    const deck = [first, second, repeated, repeated].sort((a, b) => a - b);
    const shuffled = shuffle(deck);
    if (shuffled.every((card, index) => card === deck[index])) shuffled.push(shuffled.shift());
    const values = [...shuffled];
    const counts = `${first} 和 ${second} 各一張，${repeated} 有兩張`;
      get('shuffle-prompt').innerHTML = formatPrompt(`原牌堆是 ${asList(deck)}。哪個結果[[保留了每張牌]]？`);
    const trace = [];
    let index = 0;
    let sortFinished = false;

    function compare(position, round) {
      const before = asList(values);
      const [left, right] = [values[position], values[position + 1]];
      const swap = left > right;
      if (swap) [values[position], values[position + 1]] = [right, left];
      trace.push([round, before, `${left} 和 ${right}`, swap ? '交換' : '不交換', asList(values)]);
      return swap;
    }

    function askComparison(message = '') {
      get('sort-state').textContent = message;
      get('sort-question').innerHTML = formatPrompt(`目前順序 ${asList(values)}。[[比較 ${values[index]} 和 ${values[index + 1]}]]，[[要交換嗎]]？`);
    }

    const shuffleChoice = get('shuffle-choice');
    shuffleChoice.innerHTML += optionsHtml([
      ['extra', asList(shuffle([first, second, second, repeated]))],
      ['valid', asList(shuffled)],
      ['missing', asList(shuffle([first, second, repeated]))]
    ]);
    const shuffleCheck = get('shuffle-check');
    const shuffleRetry = get('shuffle-retry');
    shuffleCheck.addEventListener('click', () => {
      const feedback = {
        extra: `總張數相同，但數字 ${second} 多了一張，數字 ${repeated} 少了一張。`,
        missing: `數字 ${repeated} 原本有兩張，這裡只剩一張。`,
        valid: `正確。${counts}，與原牌堆相同。`
      };
      get('shuffle-state').textContent = feedback[shuffleChoice.value] || '請先選一個結果。';
      if (shuffleChoice.value !== 'valid') return;
      shuffleCheck.disabled = shuffleChoice.disabled = true;
      get('shuffle-state').textContent += ' 按「開始洗牌實作」，試著用積木做出洗牌程式。';
      shuffleRetry.hidden = false;
      section.setAttribute('data-lesson-activity', '');
    });
    shuffleRetry.addEventListener('click', () => {
      shuffleChoice.value = '';
      shuffleCheck.disabled = shuffleChoice.disabled = false;
      shuffleRetry.hidden = true;
      get('shuffle-state').textContent = '';
      section.removeAttribute('data-lesson-activity');
      shuffleChoice.focus();
    });

    function answerComparison(swap) {
      if (index >= 2) return;
      if (swap !== (values[index] > values[index + 1])) {
        askComparison('再試一次。左邊比右邊大才交換。');
        return;
      }
      compare(index++, 1);
      if (index < 2) {
        askComparison('答對了。');
        return;
      }
      compare(2, 1);
      for (let round = 2; round < values.length; round++) {
        let changed = false;
        for (let position = 0; position < values.length - round; position++) {
          if (compare(position, round)) changed = true;
        }
        if (!changed) break;
      }
      sortFinished = true;
      get('sort-actions').hidden = true;
      get('sort-state').textContent = `前兩次判斷正確。其餘比較已完成，結果是 ${asList(values)}。`;
      get('sort-trace').innerHTML = `<details class="lesson-reference"><summary>看每次比較的紀錄</summary>
        <ol>${trace.map(([round, before, pair, action, after]) => `<li>第 ${round} 輪：${before} 比較 ${pair}，${action} → ${after}</li>`).join('')}</ol></details>`;
      get('sort-stop-task').hidden = false;
      get('sort-stop').focus();
    }

    get('sort-swap').addEventListener('click', () => answerComparison(true));
    get('sort-keep').addEventListener('click', () => answerComparison(false));
    const stopChoice = get('sort-stop');
    stopChoice.innerHTML += optionsHtml([
      ['pair', '有一對相鄰的牌沒交換'],
      ['round', '完整一輪都沒交換'],
      ['equal', '遇到兩張數值相同的牌']
    ]);
    const sortCheck = get('sort-check');
    const report = get('sort-report');
    get('sort-retry').addEventListener('click', () => {
      values.splice(0, values.length, ...shuffled);
      index = 0;
      sortFinished = false;
      trace.length = 0;
      stopChoice.value = '';
      sortCheck.disabled = stopChoice.disabled = false;
      report.value = '';
      report.hidden = true;
      get('sort-copy-status').textContent = '';
      get('sort-trace').innerHTML = '';
      get('sort-evidence').hidden = true;
      get('sort-stop-task').hidden = true;
      get('sort-actions').hidden = false;
      sorting.removeAttribute('data-lesson-activity');
      askComparison();
      get('sort-swap').focus();
    });
    askComparison();
    sortCheck.addEventListener('click', () => {
      if (!sortFinished) return;
      if (stopChoice.value !== 'round') {
        get('sort-state').textContent = '請再判斷。只比完一對，後面仍可能有需要交換的牌。';
        return;
      }
      sortCheck.disabled = stopChoice.disabled = true;
      get('sort-state').textContent = '正確。完整一輪都沒交換，就可以提早停止。';
      report.value = [
        `洗牌：${asList(deck)} → ${asList(shuffled)}。${counts}。`,
        '輪次\t操作前清單\t比較的項目\t動作\t操作後清單',
        ...trace.map(row => row.join('\t')),
        '停止條件：完整一輪都沒交換，可以提早停止。'
      ].join('\n');
      get('sort-evidence').hidden = false;
      sorting.setAttribute('data-lesson-activity', '');
      get('sort-copy').focus();
    });
    get('sort-copy').addEventListener('click', async () => {
      if (!report.value) return;
      try {
        await navigator.clipboard.writeText(report.value);
        get('sort-copy-status').textContent = '已複製。請貼到本課作業。';
      } catch {
        report.hidden = false;
        report.select();
        get('sort-copy-status').textContent = '請複製下方紀錄，貼到本課作業。';
      }
    });
  }

  if (page === '1150806.html') {
    const order = duel.modules;
    const chosen = [];
    const options = section.querySelector('#g8-module-options');
    const state = section.querySelector('#g8-module-state');
    const choices = shuffle(order);
    if (choices.every((name, index) => name === order[index])) choices.push(choices.shift());
    options.innerHTML = choices.map(name => `<button type="button" data-module="${escapeHtml(name)}">${escapeHtml(name)}</button>`).join('');
    const show = () => { state.textContent = `主程式：綠旗 → ${chosen.join(' → ') || '請依序選擇自訂積木'}。${chosen.length === order.length ? (chosen.every((name, index) => name === order[index]) ? '順序正確，接著在積木程式模擬器製作與測試各積木。' : `順序不合理：分配前要先建立並洗牌，${duel.activity}前要先分配。`) : ''}`; };
    options.addEventListener('click', event => {
      const name = event.target.dataset.module;
      if (!name || chosen.includes(name)) return;
      chosen.push(name);
      event.target.disabled = true;
      if (chosen.length === order.length && chosen.every((item, index) => item === order[index])) section.setAttribute('data-lesson-activity', '');
      show();
    });
    section.querySelector('#g8-module-reset').addEventListener('click', () => { chosen.length = 0; options.querySelectorAll('button').forEach(button => { button.disabled = false; }); show(); });
    show();
  }
})();

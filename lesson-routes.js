// 12 個 積木程式單元的學習路線設定。每課固定為：
// 認識任務 → 網頁活動與實作 → 換題練習 → 離堂任務
// 活動以操作結果開啟下一步；閱讀、回顧與離堂任務要先留下作答。
(() => {
  'use strict';
  const page = location.pathname.split('/').pop();
  const guide = window.LearningGuide || {};
  const labels = window.LessonLabels;
  const drawLesson = window.LessonAssessments['1150804.html'];
  const draw = drawLesson.activity;
  const milestone = (selector, label, pending = label) => ({ selector, label, pending });
  const go = (label, target, when) => ({ label, target, when });
  const press = (target, { label, focus, when } = {}) => ({ label, target, focus, when, activate: true });
  const quizActions = [
    press('#curriculum-lab [data-quiz-next]'),
    press('#curriculum-lab [data-quiz-retry]'),
    go('前往本題', '#curriculum-lab .lesson-question')
  ];
  const drawingActions = (name, run, label) => [
    go('修改本題預測', `#${name}-prediction`, `#${name}-feedback[data-task-state="retry"]`),
    press(`#${name}-new-case`, { label: '再產生一題', when: `body:has(#${name}-feedback[data-lesson-count]:not([data-task-state="running"])):has(#${name}-prediction-task[hidden])` }),
    press(run, { label, when: `#${name}-feedback:not([data-task-state="running"])` })
  ];
  const activity = (selector, pending, criteria) => ({ selector, pending, criteria });
  const achieved = (selector, pending, criteria) => activity(`${selector}[data-lesson-activity]`, pending, criteria);
  const countAt = (selector, name, max) => Math.min(max, Number(document.querySelector(selector)?.getAttribute(name)) || 0);
  function programActivity(root = '#block-program', minimum = 0, runLabel = '') {
    const compared = `${root}[data-program-passed]`;
    const runMarker = minimum === 2 ? 'data-program-two-runs' : 'data-program-three-runs';
    const nextAction = () => document.querySelector(`${root} [data-program-next]`)?.textContent?.trim() ||
      '組裝程式並執行本組，再按「比對檢查」。';
    const milestones = [milestone(`${root}[data-program-trial]`, '按「執行本組」，看目前的程式跑出什麼結果', nextAction)];
    if (minimum) {
      milestones.push(milestone(`${root}[${runMarker}]`,
        () => `${runLabel}（${countAt(root, 'data-program-successful-runs', minimum)}／${minimum} 組通過）`,
        () => countAt(root, 'data-program-successful-runs', minimum) === 0 ? nextAction() :
          '更換測試資料，再按「執行本組」。只計入輸入不同且執行通過的測試資料。'));
    }
    milestones.push(milestone(compared, '用目前組裝的程式按「比對檢查」，讓預設測試全部通過', nextAction));
    return activity(compared + (minimum ? `[${runMarker}]` : ''), nextAction, milestones);
  }
  const exitAnswers = {
    '1150701.html': ['選一塊積木。它[[何時執行]]，會[[改變什麼]]？', '我選＿＿積木。它在＿＿時執行，執行後＿＿會改變。'],
    '1150702.html': ['你改了[[哪一個條件或次數]]？[[執行結果有什麼變化]]？', '我把＿＿從＿＿改為＿＿。執行結果從＿＿變成＿＿。'],
    '1150703.html': ['比較三角形和五邊形，你發現[[總轉角]]有什麼共同點？通用程式怎麼用[[邊數算出每次轉角]]？', '兩種圖形的總轉角都是＿＿度。已知邊數時，每次轉角的算式是＿＿。'],
    '1150704.html': ['把[[「長度增加」移到「移動」前後]]，[[第一輪移動距離]]有什麼差異？', '先增加再移動，第一輪走＿＿點。先移動再增加，第一輪走＿＿點。'],
    '1150705.html': ['你[[改了哪個數值]]？[[圖形有什麼變化]]？', '我把＿＿從＿＿改成＿＿，畫出來的圖形＿＿。'],
    '1150706.html': ['三組實測中，哪組[[有效又最省資源]]？你[[改了哪個參數]]，[[重測結果]]如何？', '第＿＿組有效，消耗量是＿＿。我把＿＿從＿＿改成＿＿，重測結果是＿＿。'],
    '1150801.html': ['選一筆搜尋紀錄。程式在[[第幾次比較後停下來]]？為什麼？', '我搜尋＿＿，比到第＿＿次就停止，原因是＿＿。'],
    '1150802.html': ['你改了[[清單中的哪一項]]？[[播放到哪裡]]時聽出差異？', '我把第＿＿項的音符值從＿＿改成＿＿，播到第＿＿個音時聽出差異。'],
    '1150803.html': ['[[空清單]]可以直接[[算平均]]嗎？請用[[清單長度]]說明原因。', '空清單的長度是＿＿，所以＿＿直接算平均，原因是＿＿。'],
    '1150804.html': ['抽到一個座號並刪除後，[[兩份清單各增減幾人]]？為什麼[[下一輪不會再抽到他]]？', '候選清單從＿＿人變成＿＿人。已選清單從＿＿人變成＿＿人。下一輪抽不到同一個人，因為＿＿。'],
    '1150805.html': ['選一次[[相鄰比較]]。哪兩個數[[有沒有交換]]？為什麼？', '我比較左邊的＿＿和右邊的＿＿。這次＿＿交換，因為＿＿。'],
    '1150806.html': ['[[裝備不足]]時，你的[[哪個自訂積木]]要先做檢查？要[[檢查什麼]]？', '「＿＿」積木先檢查＿＿和＿＿。裝備不足時，它會＿＿。']
  };

  const intro = (extra, warmup) => ({
    title: '認識任務',
    anchors: ['#learning-guide', ...extra],
    entry: warmup,
    todo: warmup ? '登記一筆新資料，看變數和清單怎麼變，再依項次找回一筆舊資料。' : '看完今天的任務和繳交項目，就可以開始。'
  });

  function listWarmup() {
    const { items, registrationExample } = window.CourseScenarios.active.inventory;
    return {
      items: registrationExample.map(key => items[key].label),
      correct: Math.floor(Math.random() * 2)
    };
  }
  const program = step => ({
    title: '積木實作｜自由組裝',
    anchors: ['#block-program'],
    activity: programActivity(),
    ...step,
    hints: [...(step.hints || []), '做到一半卡住，可以按下方工具列的「[[流程圖]]」，確認程式的步驟。']
  });
  const practice = (optional = true) => ({
    title: '換題練習',
    anchors: ['#adaptive-practice'],
    taskActions: [go('前往本題', '#adaptive-practice .lesson-question')],
    optional,
    activity: achieved('#adaptive-practice', optional ? '請先答對一題，或按「略過選做」。' : '答對一題後，就能前往離堂任務。'),
    todo: `先選「標準」（沒把握就選「基礎」）。每題先預測答案，再按「${labels.checkPrediction}」。`,
    checks: ['至少答對一題，並讀完回饋'],
    hints: ['答錯會先給提示，可以[[同一題再試一次]]。', '覺得太難就[[改選「基礎」]]，選級不影響成績。']
  });
  const exit = () => ({
    title: '離堂任務',
    todo: '先回答本頁的離堂題，再把答案與必交成果繳交到老師指定的班級平台。繳交後回到本頁勾選確認。',
    submission: true,
    evidence: guide.evidence,
    checks: [guide.successCriteria || '已依老師說明檢查成果'],
    hints: ['有積木程式時，可回到實作步驟[[複製程式與試跑紀錄]]，再貼到作業。']
  });
  const route = (introExtra, middle, { warmup, requirePractice = false } = {}) => {
    const steps = [
      intro(introExtra, warmup), ...middle.filter(step => !step.optional),
      ...middle.filter(step => step.optional), practice(!requirePractice), exit()
    ];
    const plannedStart = steps.findIndex(step => step.secondPeriod);
    const secondPeriod = plannedStart >= 0 ? plannedStart : steps.findIndex(step => step.anchors?.includes('#block-program'));
    return steps.map((step, index) => ({ ...step, period: index < secondPeriod ? 1 : 2 }));
  };
  function structure(name, title, { runs, demoTodo, pending, practiceTitle, nextLabel, practiceTodo, checks, hints }) {
    const simulator = `#${name}-block-program`;
    return {
      title, anchors: [{ common: ['#l2-tab-seq', '#l2-content-rep'] }],
      enter: () => window.switchL2Tab?.(name),
      review: reviewing => window.switchL2Tab?.(name, false, reviewing),
      todo: `${demoTodo} ${practiceTodo}`,
      parts: [
        { title: `${title}：看懂流程`, todo: demoTodo, nextLabel,
          completionAnchor: `#${name}-flow-completion`,
          earlyCompletion: { anchor: `#${name}-demo-completion`, until: `#${name}-ipo-msg[data-lesson-activity]` },
          reviewTodo: '可重新排列流程圖，或按流程圖下方的「重做積木實作」。',
          reviewNextLabel: '重做積木實作',
          taskActions: [
            go('開始排流程圖', `#${name}-source-container button`, `#${name}-ipo-msg[data-lesson-activity]`),
            ...(name === 'sel' ? [
              go('開始配對', '#sel-ipo-quiz select', runs),
              go('更換成績，測另一種結果', '#sel-hw', '#sel-out[data-lesson-activity]:not([data-lesson-activity="both"])')
            ] : [go('開始配對', `#${name}-ipo-quiz select`, runs)]),
            go('前往運算實驗', { seq: '#seq-a', sel: '#sel-hw', rep: '#iter-n' }[name])
          ],
          activity: activity(
          `body:has(${runs}):has(#${name}-ipo-msg[data-lesson-activity]):has(#${name}-flow-msg[data-lesson-activity])`, pending, [
            ...(name === 'sel' ? [
              milestone('#sel-out:is([data-lesson-activity="pass"],[data-lesson-activity="both"])', '算出一次及格的結果',
                '調整成績後按「判斷成績」，讓總分達到 60 分。'),
              milestone('#sel-out:is([data-lesson-activity="fail"],[data-lesson-activity="both"])', '算出一次未及格的結果',
                '換一組成績再按「判斷成績」，讓總分低於 60 分。')
            ] : [milestone(runs, name === 'seq' ? '算出平均數並核對預測' : '執行累加並核對預測',
              name === 'seq' ? '輸入兩個數，預測平均數，再按「計算」核對。' : '設定 N，預測總和，再按「計算」核對。')]),
            milestone(`#${name}-ipo-msg[data-lesson-activity]`, '完成輸入、處理、輸出的 IPO 配對',
              '在下方分出輸入、處理、輸出，再按「驗證配對」。'),
            milestone(`#${name}-flow-msg[data-lesson-activity]`, '排好流程圖並通過檢查',
              '照執行的先後順序，逐一點選「待排積木」。')
          ]
        ) },
        { title: practiceTitle, anchors: [simulator], resume: true, flowHint: () => window.structureFlowHint(name),
          todo: `先新增本題需要的變數。${practiceTodo}`,
          reviewTodo: '要從頭排一次，可按「清空積木」。已建立的變數仍可使用。排好後再試跑及比對。',
          hints }
      ],
      activity: programActivity(simulator),
      checks,
      hints: ['先找出[[輸入的資料]]，再找[[計算或判斷]]，最後確認[[程式要顯示什麼]]。']
    };
  }


  const routes = {
    '1150701.html': route([], [
      { title: '積木大考驗', anchors: [{ up: '#route-scratch-diagnostic' }],
        taskActions: [press('#quiz-start-screen button', { label: '開始測驗' }), go('前往本題', '#quiz-question-text')],
        activity: achieved('#quiz-result-screen', '先完成 10 題，看完作答結果。'),
        todo: '按「開始測驗」完成 [[10 題積木診斷]]，看完結果。',
        checks: ['完成 10 題並看完結果', '選一塊積木，寫下何時執行、會改變什麼'],
        hints: ['先看積木顏色：[[黃色是事件]]、[[藍色是動作]]、橘色是控制、紫色是外觀、橘紅色是變數。', '答錯沒關係，[[診斷是用來找起點]]，不影響進入下一課。'] },
      program({ title: '綠旗小程式｜自由組裝',
        todo: '在模擬器排好事件和動作積木，執行後確認角色往前移動。',
        checks: ['執行後角色移動 10 點', '能說出哪塊積木讓程式開始'],
        hints: ['從黃色「[[當綠旗被點擊]]」開始，下面接藍色「[[移動 10 點]]」。'] }),
      { title: '資訊使用判斷', anchors: ['#curriculum-lab'], secondPeriod: true,
        taskActions: quizActions,
        activity: achieved('#curriculum-lab', '依序完成三個情境，每題答對後才能繼續。'),
        todo: `每次看一個情境，選一個做法後按「${labels.checkJudgment}」。`,
        checks: ['三題都檢查過，並讀完每題的原因'],
        hints: ['想一想：這樣做會不會讓別人知道你的[[真實姓名、帳號或密碼]]？', '網路上的圖片、音樂要[[先確認授權]]；看不出來就改用可使用的素材。'] }
    ]),
    '1150702.html': route([], [
      structure('seq', '循序結構', {
        runs: '#seq-out[data-lesson-activity]',
        demoTodo: '先預測[[平均數]]，再計算核對。完成 [[IPO 配對]]後排好流程圖，接著開始平均數實作。',
        pending: '先計算核對、答對 IPO 配對，再排好流程圖。',
        practiceTitle: '循序結構：自由組裝平均數程式', nextLabel: '開始平均數實作',
        practiceTodo: '排好積木，讀取 [[A、B]] 並顯示[[平均數]]。執行一組資料，再按「比對檢查」。',
        checks: ['程式能顯示整數和小數兩組平均數'],
        hints: ['想想哪些變數要[[先取得數值]]，才能拿來計算。']
      }),
      structure('sel', '選擇結構', {
        runs: '#sel-out[data-lesson-activity="both"]',
        demoTodo: '試出[[一次及格、一次不及格]]，完成 IPO 配對，再排出兩條分支的流程。',
        pending: '先試出兩種結果、答對 IPO 配對，再排好流程圖。',
        practiceTitle: '選擇結構：自由組裝及格判斷', nextLabel: '開始及格判斷實作',
        practiceTodo: '排積木算出加權總分，用[[六角形的運算積木]]組出「如果」的條件，再把兩塊設定結果的積木分別放進「那麼」和「否則」。試跑後按「比對檢查」。',
        checks: ['剛好 60 分顯示及格，低於 60 分顯示未及格'],
        hints: ['先算總分，再判斷它是否[[大於或等於 60]]。']
      }),
      structure('rep', '重複結構', {
        runs: '#iter-out[data-lesson-activity]',
        demoTodo: '先預測 1 加到 N 的總和，再執行、完成 IPO 配對並排好流程圖。',
        pending: '先執行核對、答對 IPO 配對，再排好流程圖。',
        practiceTitle: '重複結構：自由組裝累加程式', nextLabel: '開始累加實作',
        practiceTodo: '新增變數 N，用積木把輸入值存入 N。把數字與總和歸零，再重複 N 次。把用來累加的兩塊變數積木放進加法式，試跑後按「比對檢查」。',
        checks: ['N 為 1 和 5 時，兩組累加結果都正確'],
        hints: ['每一輪先讓數字加 1，再將總和設為「[[原來的總和 ＋ 目前的數字]]」。']
      }),
      program({
         todo: '新增變數 N，用積木把輸入值存入 N。在迴圈的加法式放入兩塊變數積木，從 [[1 累加到 N]] 再求平均。用[[六角形的運算積木]]判斷平均是否達到 3，完成兩條分支後，先預測再分別執行[[兩組資料]]。',
        checks: ['已組合三種結構並測過兩組資料', '選一段分支或迴圈，記下預測與實際結果；結果不同時，找出第一個造成差異的積木'],
        hints: ['先把數字和總和歸零。每一輪讓數字加 1，再將總和設為「[[原來的總和 ＋ 目前的數字]]」。重複 N 次後，用[[總和 ÷ N]] 算平均。'] })
    ]),
    '1150703.html': route([], [
      { title: '畫三角形、五邊形與修正', anchors: [{ up: '#route-polygon' }],
        enter: () => window.startPolygonTasks?.(),
        taskActions: [
          press('#poly-task-action'),
          press('#poly-run', { label: '啟動探測車繪圖', when: '#polygon-simulator[data-task-state="configured"]' }),
          go('填入邊數與轉角', '#poly-n', '#polygon-simulator[data-task-state="ready"]')
        ],
        activity: achieved('#poly-progress', () => document.getElementById('poly-next-task')?.textContent || '依照「本關進度」完成繪圖。', [
          milestone('#poly-progress-trial[data-lesson-activity]', '用 90° 畫三角形，觀察未閉合的結果'),
          milestone('#poly-progress-triangle[data-lesson-activity]', '修正轉角，讓三角形閉合'),
          milestone('#poly-progress-pentagon[data-lesson-activity]', '畫出閉合的正五邊形'),
          milestone('#poly-progress-challenge[data-lesson-activity]', '抽一個新圖形，把它畫到閉合')
        ]),
        todo: '先填入三角形的[[邊數與 90 度]]試畫，再依序修正三角形、畫五邊形和新圖形。換圖形時，[[重新填寫兩格]]。',
        checks: ['觀察三角形未閉合，再修正到閉合', '五邊形和新圖形的邊數與題目相符，且圖形閉合'],
        hints: ['[[每畫一條邊就重複一次]]。讓探測車繞一圈，觀察終點和方向。'] },
      program({
        title: '積木實作｜用固定數值畫圖',
        anchors: ['#polygon-fixed-block-program'],
        replaces: '積木實作｜自由組裝',
        secondPeriod: true,
        startLabel: '開始積木實作',
        activity: activity('#polygon-fixed-block-program[data-program-two-runs]', () =>
          document.querySelector('#polygon-fixed-block-program [data-program-next]')?.textContent || '兩個圖形都要用固定數值試跑成功。'),
        todo: '組裝畫筆、重複、移動和右轉積木。先把三角形的[[固定重複次數與轉角]]填進積木，執行後再換成五邊形的兩個數字。',
        checks: ['三角形、五邊形各有一次閉合的試跑紀錄'],
        hints: ['用上一節的試畫結果。三角形[[重複 3 次、每次轉 120°]]，五邊形[[重複 5 次、每次轉 72°]]。'] }),
      { title: '整理紀錄並歸納公式', anchors: ['#polygon-rule'],
        startLabel: '比較總轉角',
        focusTarget: '#polygon-rule h4',
        taskActions: [
          press('#polygon-rule-observe', { when: '#polygon-rule:not([data-task-state])' }),
          press('#polygon-rule-check', { when: '#polygon-rule[data-task-state="formula"]' })
        ],
        activity: achieved('#polygon-rule', '先核對兩組總轉角，再寫出每次轉角的公式。'),
        todo: '先比較兩組試畫的[[總轉角]]。找出共同點後，推算任意邊數的[[每次轉角]]。',
        checks: ['算出兩組總轉角並驗證公式'],
        hints: ['先用[[重複次數 × 每次轉角]]算總轉角，再想想怎麼把總角度平均分給每一條邊。'] },
      program({
        title: '積木實作｜公式與變數',
        startLabel: '用變數寫通用程式',
        activity: programActivity('#block-program', 2, '用兩種不同邊數驗證通用程式'),
        todo: '新增「[[邊數]]」和「[[每次轉角]]」。讀入邊數，用剛才的公式算角度，再用同一組積木試畫不同圖形。',
        checks: ['兩種不同邊數都試跑成功', '三角形、五邊形與七邊形的預設測試都通過'],
        hints: ['先讀入[[邊數]]，再把每次轉角設為[[360 ÷ 邊數]]。迴圈每次移動一段並右轉這個角度。'] })
    ]),
    '1150704.html': route([], [
      { title: '預測螺旋的移動點數', anchors: ['#route-spiral-prediction'],
        taskActions: drawingActions('spiral', '#spiral-run', '啟動螺旋繪圖'),
        activity: achieved('#spiral-feedback', '畫過示範和新題，再答對新題的移動點數。', [
          milestone('#spiral-feedback:is([data-lesson-count="1"],[data-lesson-count="2"])', '執行並畫完一種角度的螺旋',
            '選一個角度，按「啟動螺旋繪圖」，等圖畫完。'),
          milestone('#spiral-feedback[data-lesson-challenge]', '用「再產生一題」預測[[指定輪次的移動點數]]，再畫圖核對',
            () => document.querySelector('#spiral-prediction-task:not([hidden])')
              ? '填寫這一題的移動點數，再按「啟動螺旋繪圖」核對。'
              : '按畫布下方的「3. 再產生一題」。頁面會帶你到預測欄。'),
          milestone('#spiral-feedback[data-lesson-count="2"]', '用兩種不同角度完成繪圖',
            '換一個還沒畫過的角度，重新執行並等圖畫完。')
        ]),
        todo: '先畫一次螺旋，再按畫布下方的「3. 再產生一題」。預測指定輪次的移動點數後，再按「啟動螺旋繪圖」。',
        checks: ['試過兩種螺旋', '答對新題指定的移動長度'],
        hints: ['從 0 開始，每次用[[同一個增加量]]更新長度。'] },
      program({
        todo: '把繪圖指令分開組裝。空格可以直接輸入數字，也可以放入變數積木。交換「增加長度」和「移動」的位置各跑一次，留下[[第一段比起始長度多一個增加量]]的程式，再按「比對檢查」。',
        checks: ['螺旋作品完成', '追蹤表寫出前三圈的變數值', '說得出更新積木換位置後的差異'],
        hints: ['[[長度]]每輪都會更新。角度與次數可以在這一次試跑中用固定數字。從結果抄下[[前三輪移動長度]]。'] })
    ]),
    '1150705.html': route([], [
      { title: '換參數畫曼陀羅', anchors: [{ up: '#route-mandala-parameters' }],
        taskActions: drawingActions('mandala', '#mandala-run', '執行繪圖'),
        activity: achieved('#mandala-feedback', '畫完兩組不同參數的圖形，並答對新題的總邊數。', [
          milestone('#mandala-feedback:is([data-lesson-count="1"],[data-lesson-count="2"])', '選好邊數和圖形數，執行並畫完一組曼陀羅'),
          milestone('#mandala-feedback[data-lesson-challenge]', '預測新圖形的總邊數並執行核對',
            () => document.querySelector('#mandala-prediction-task:not([hidden])')
              ? '填寫總邊數，再按「執行繪圖」核對。'
              : '按畫布下方的「3. 再產生一題」。頁面會帶你到預測欄。'),
          milestone('#mandala-feedback[data-lesson-count="2"]', '畫完兩組不同參數的曼陀羅', '更換邊數或圖形數，再執行一次。')
        ]),
        todo: '先用一組[[邊數 N]] 和 [[圖形數 X]] 畫一次。再按畫布下方的「3. 再產生一題」，預測總邊數並按「執行繪圖」核對。',
        checks: ['畫了兩組不同設定的圖形', '答對新題的總邊數'],
        hints: ['N 決定[[每個小圖形的邊數]]，X 決定[[一圈畫幾個]]。'] },
      { title: '曼陀羅延伸', anchors: [{ up: '#route-rainbow-mandala' }], optional: true,
        parts: [
          { title: '彩虹曼陀羅', todo: '播放換色示範，找出每次換色應放在哪一個迴圈裡。' }
        ],
        response: '記下你選的一項：自訂積木的[[參數控制什麼]]，或[[顏色積木該放在哪裡]]？',
        answerFormat: '選一題回答。可以寫「參數＿＿控制＿＿」，也可以寫「換色積木放在＿＿，因為＿＿」。',
        todo: '看換色示範，想想把換色放在不同迴圈時會得到什麼結果。',
        checks: ['寫下一項做法與原因'],
        hints: ['N 控制邊數；要讓每個圖形換一次顏色，就把[[換色放在畫圖形的迴圈裡]]。'] },
      program({
        todo: '新增 [[N]] 和 [[X]]。先建立「畫正多邊形」函式與[[邊數參數]]，組好定義，再由主程式重複呼叫。執行兩組設定，觀察圖形怎麼變。',
        checks: ['兩組不同設定的圖形完成', '寫出迴圈或變數如何控制圖形'],
        hints: ['沿用上一課的正多邊形畫法。[[邊數 N]]和[[圖形數 X]]是兩筆可更換的輸入，同一組設定在單次繪圖時固定。'] })
    ]),
    '1150706.html': route([{ up: '#defense-briefing-title' }], [
      { title: '資料分析', anchors: ['#curriculum-lab'],
        taskActions: [
          press('#g7-data-new', { focus: '#g7-data-query', when: '#curriculum-lab[data-task-state="retry"]' }),
          go('比較表格並選答案', '#g7-data-prediction', '#curriculum-lab[data-task-state="predict"]'),
          go('查詢測試資料', '#g7-data-query'),
        ],
        activity: achieved('#curriculum-lab', '第 1 步先查一筆資料，第 2 步選出有效且最省的一組，再按「核對預測」。'),
        todo: '先選一個測試編號並按「查詢這一組」。再比較各組資料，選答案後按「核對預測」。',
        checks: ['正確預測有效又最省資源的一組', '能說出平均資源消耗怎麼算'],
        hints: ['[[先刪掉擋不住的組]]，再從剩下的比消耗量。', '消耗量＝[[圖形數 × 筆跡寬度]]。'] },
      program({
        activity: programActivity('#block-program', 3, '用三組不同的防禦網參數分別執行'),
        todo: '建立「畫防禦網」函式與 [[3 個參數：邊數、圖形數、筆跡寬度]]，組好定義，再由主程式讀值、呼叫及回報。用同一測試點試三組設定，選最省的一組並重測，複製試跑紀錄。',
        checks: ['作品能一鍵啟動', '三組測試表完成，並修正重測一次', '能用 60 秒說明作品'],
        hints: ['先設定參數，再繪圖，最後用[[同一個測試點]]比較各組結果。'] })
    ]),
    '1150801.html': route([], [
      { title: '清單操作任務', anchors: ['#route-list-missions'],
        taskActions: [
          press('#route-list-missions [data-list-next]'),
          go('前往添加與插入示範', '#route-list-missions .list-demo__controls button'),
          go('前往目前操作', '#route-list-missions [data-list-action]:not(:disabled), #route-list-missions select')
        ],
        activity: achieved('#route-list-missions', '先答對刪除預測，再將裝備整理成目標清單。', [
          milestone('#route-list-missions[data-lesson-challenge]', '完成清單操作的預測，開啟目標清單挑戰',
            '比較添加和插入，完成刪除後的項次與長度預測，再進入挑戰。'),
          milestone('#route-list-missions[data-lesson-activity]', '讓目前清單和目標的項目、順序都一致',
            '看「目前清單」和「目標清單」的差異，修改到兩邊一致。')
        ]),
        todo: '比較[[添加和插入]]，預測[[刪除後的結果]]，再自行用按鈕或積木做出指定清單。記下[[操作前後的順序和長度]]。',
        checks: ['答對刪除後的第 2 項和清單長度', '目前清單的項目、順序和數量都與目標一致'],
        hints: ['[[索引值從 1 開始]]：第 1 項就是最上面那一個。', '插入會讓後面的項目[[往後移一格]]；刪除後，後面的項目[[往前補]]。'] },
      { title: '循序搜尋', anchors: ['#curriculum-lab'],
        taskActions: [
          press('#g8-search-advance'),
          press('#g8-search-reset'),
          go('先預測比較到第幾項', '#g8-search-prediction'),
          go('填寫停止原因', '#g8-search-reason'),
          press('#g8-search-step')
        ],
        activity: achieved('#curriculum-lab', '看完示範，答對比對範圍，再接手搜尋並正確回報。'),
        todo: '觀察示範何時停下。接著做兩題，先預測會比到第幾項，再判斷何時能回報找不到。',
        checks: ['預測的比對範圍與逐項核對的結果一致', '接手未完成的搜尋，檢查剩餘項目後才回報找不到'],
        hints: ['循序搜尋[[從第 1 項開始一項一項比]]，[[找到就停]]。', '[[全部比完都沒有]]，才能說「找不到」。'] },
      program({
        todo: '記下前面四種清單操作的結果，再在模擬器排好搜尋積木，分別測找到和找不到。',
        checks: ['有四種操作的前後對照', '搜尋程式能執行，兩筆紀錄都寫出在哪裡停和為什麼'],
        hints: ['從第 1 項開始比，[[找到或比完才停止]]。'] })
    ], { warmup: page === '1150801.html' ? listWarmup() : undefined, requirePractice: true }),
    '1150802.html': route([], [
      { title: '讀懂清單點播', anchors: ['#melody-index-check', { up: '#route-song-library' }, { up: '#song-title' }],
        parts: [
          { title: '讀懂音符程式', todo: '對照上方的〈小星星〉範例。第 1 題填[[起始位置]]，第 2 題依[[本題播完的音符數]]填下一個位置。',
            nextLabel: '開始播放',
            activity: achieved('#melody-index-check', '在第 1、2 題各填一個項次，再按「檢查兩題答案」。'),
            taskActions: [press('#melody-index-verify', { label: '核對' })] },
          { title: '播放清單並記錄音符', todo: '選一首曲目，按「依序播放清單」，記下依序亮起的[[前四個音]]。', anchorCount: 2,
            taskActions: [press('#btn-play', { when: '#song-title:not([data-lesson-activity])' })] }
        ],
        activity: achieved('#song-title', '按「依序播放清單」，等一首曲目播完。'),
        response: '[[音符清單記了什麼]]？變數「第幾個音」[[開始是多少]]，[[每播完一個音又怎麼變]]？',
        answerFormat: '音符清單記錄＿＿。程式先讀第＿＿項；每播完一個音，讀取位置就＿＿。',
        todo: '播放一首曲目時，對照積木與清單亮起的位置。記下前四個音，再寫出「第幾個音」怎麼變。',
        checks: ['完整播放一首，按順序記下前四個音', '說得出「第幾個音」怎麼決定讀哪一項'],
        hints: ['「[[第幾個音 改變 1]]」讓下一圈讀下一項。'] },
      { title: '彈奏挑戰', anchors: [{ up: '#route-audio-comparison' }], optional: true,
        activity: achieved('#route-audio-comparison', '試著上傳自己的短錄音，執行一次比對。'),
        todo: '選一段自己的短錄音，和原曲比對。請選沒有他人聲音或個資的檔案。',
        checks: ['完成一次比對，並看懂結果'],
        hints: ['結果會[[受雜音影響]]，只是練習回饋，不是評分。'] },
      program({
        activity: programActivity('#block-program', 2, '換成兩個不同的第 3 個音，各執行一次'),
        todo: '排好積木，按「執行本組」播放短旋律。改掉[[第 3 個音]]再執行一次，比較差異，最後按「比對檢查」。',
        checks: ['短旋律能依序播放', '改動一項後，說得出聽到的差異', '寫好索引對照表（第幾項＝哪個音）'],
        hints: ['第一項的索引是 1。改第 3 個音時，[[記下原本和改後的數值]]。'] }),
      { title: '錄音與素材判斷', anchors: ['#curriculum-lab'],
        taskActions: quizActions,
        activity: achieved('#curriculum-lab', '依序完成兩個情境，每題答對後才能繼續。'),
        todo: `每個情境選一個做法，按「${labels.checkJudgment}」。`,
        checks: ['每題都檢查過，並讀完原因'],
        hints: ['分享錄音前想一想：裡面有沒有[[別人的聲音或個資]]？', '現成的旋律或音檔要[[先確認授權]]。'] }
    ]),
    '1150803.html': route([], [
      { title: '暖身：變數累加', anchors: [{ up: '#route-accumulator-warmup' }],
        focusTarget: '#accumulator-warmup:is([data-task-state="answer"], [data-task-state="verify"]) #warmup-question, #accumulator-warmup:is([data-task-state="run"], [data-task-state="complete"]) #warm-results-heading',
        taskActions: [
          press('#btn-warm-next', { focus: '#warm-results-heading', when: '#accumulator-warmup[data-task-state="run"]' }),
          press('#btn-warm-verify', { when: '#accumulator-warmup[data-task-state="verify"]' }),
          go('填寫五個空格', '#warmup-question', '#accumulator-warmup[data-task-state="answer"]')
        ],
        activity: achieved('#btn-warm-next', '把五個空格選對，再按「執行下一圈」完成五圈。', [
          milestone('#accumulator-warmup:is([data-task-state="run"], [data-task-state="complete"])', '五個空格通過驗證'),
          milestone('#btn-warm-next[data-lesson-activity]', '執行五圈，看到累加值變成 15')
        ]),
        todo: '填完[[五個空格]]後驗證邏輯，再逐圈執行，觀察[[序號和累加值]]。',
        checks: ['五個空格選對', '逐圈執行，看到 1 加到 5 的總和是 15'],
        hints: ['每一圈先讓[[序號加 1]]，再[[把序號加進累加值]]。'] },
      { title: '能源加總模擬器', anchors: [{ up: '#route-energy-total' }], secondPeriod: true,
        taskActions: [press('#sim-next-case'), press('#sim-btn-next')],
        activity: achieved('#sim-btn-next', '請完成多筆、單筆和空清單三組資料的測試。', [
          milestone('#sim-btn-next[data-lesson-cases~="multiple"]', '讓多筆資料逐筆加總，並顯示平均',
            '保留兩筆以上的數值，按「讀取並加總」直到顯示平均。'),
          milestone('#sim-btn-next[data-lesson-cases~="single"]', '用只有一筆的清單算出平均',
            '輸入一個數值並按「套用」，再執行到顯示平均。'),
          milestone('#sim-btn-next[data-lesson-cases~="empty"]', '執行空清單並看到無法求平均的提示',
            '清空輸入欄並按「套用」，再執行一次。')
        ]),
        todo: '按「讀取並加總」一次跑一圈，追蹤「目前項目、累計總和、已處理筆數」；再用「套用」測只有一筆和留空（空清單）。',
        checks: ['多筆資料追蹤到最後', '測過只有一筆的資料', '測過空清單，知道為什麼不能直接算平均'],
        hints: ['[[總和＝總和＋這一項]]。', '[[空清單有 0 筆]]，除以 0 沒有意義，要先判斷。'] },
      { title: '從計算到程式', anchors: [{ up: '#route-accumulator-loop' }],
        activity: achieved('#btn-reveal-pattern', '先按「找出重複的步驟」，看到索引的改寫。'),
        response: '要讓程式下一圈讀取下一項，[[「編號」該怎麼變]]？',
        answerFormat: '這一圈讀第＿＿項。編號＿＿後，下一圈就讀第＿＿項。',
        todo: '按「找出重複的步驟」，看具體的計算怎麼改寫成用「編號」變數的迴圈。',
        checks: ['說得出「第 1 項、第 2 項…」怎麼改寫成「第 編號 項」'],
        hints: ['找出[[每一行哪個數字在變]]，那個數字就適合變成變數。'] },
      program({ title: '總和與平均｜自由組裝',
        todo: '排好積木後按「比對檢查」，核對[[多筆、單筆和空清單]]三組結果。切換資料後，也可以按「執行本組」看逐筆累計。',
        checks: ['總和與平均正確', '單筆資料結果正確', '空清單時程式不會出錯（有先判斷）'],
        hints: ['算平均前先判斷「[[清單的長度 ＝ 0]]」，成立就說明沒有資料並停止程式。'] })
    ]),
    '1150804.html': route([], [
      { title: '抽籤模擬器', anchors: [{ up: '#route-draw-simulator' }],
        taskActions: [
          go('填寫抽中座號的項次', '#draw-delete-position'),
          press('#btn-draw', { label: '抽下一輪', when: '#route-draw-simulator[data-lesson-cases~="1"]' }),
          press('#btn-draw', { label: '抽出第 1 名隊員' }),
          press('#btn-create-data', { when: '#route-draw-simulator:not([data-lesson-cases])' })
        ],
        activity: achieved('#route-draw-simulator', '抽滿四輪，每輪都要找對候選清單中的項次才能刪除。', [
          milestone('#route-draw-simulator[data-lesson-cases~="ready"]', '建立 1 到 30 號的候選清單',
            '先按「依序填入座號」，等候選清單建立完成。'),
          ...Array.from({ length: 4 }, (_, index) => milestone(
            `#route-draw-simulator[data-lesson-cases~="${index + 1}"]`,
            `第 ${index + 1} 輪抽出一人，核對並刪除他在候選清單的項次`,
            '按「抽出 1 名隊員」，找到座號目前的項次，填好後按「核對並刪除」。'))
        ]),
        todo: draw.preview,
        questions: { before: draw.questions.before, during: draw.questions.during },
        checks: ['抽完 4 輪，且每輪都驗證過清單項次', '看得出座號和項次的差別，也核對了兩份清單的人數'],
        hints: ['抽到的人[[如果不刪掉]]，下一次可能又被抽到。'] },
      program({
        todo: draw.practice,
        questions: { after: draw.questions.after },
        checks: [drawLesson.successCriteria],
        hints: ['隨機範圍要用「[[1 到 清單的長度]]」，不要寫死 30。'] })
    ]),
    '1150805.html': route([], [
      { title: '洗牌與排序挑戰', anchors: ['#curriculum-lab'],
        todo: '先判斷洗牌結果，再動手寫洗牌程式，最後練習相鄰比較排序。',
        parts: [
          { title: '洗牌示範：核對每張牌', todo: '看示範如何移走一張牌，再找出保留原牌堆每張牌的結果。',
            taskActions: [go('前往洗牌判斷', '#g8-shuffle-check')],
            activity: achieved('#curriculum-lab', '請先選出保留每張牌的洗牌結果。'), nextLabel: '開始洗牌實作',
            reviewNextLabel: '重做洗牌實作' },
          { title: '洗牌實作：自由組裝', anchors: ['#shuffle-block-program'],
            todo: '排好積木，每輪[[抽一張牌]]、[[放進新牌堆]]，再[[從原牌堆刪除]]。執行一組並複製洗牌紀錄，再按「比對檢查」。',
            activity: programActivity('#shuffle-block-program'),
            nextLabel: '開始相鄰比較' },
          { title: '排序練習：比較相鄰兩項', anchors: ['#sorting-lab'], resume: true,
            taskActions: [go('判斷何時停止', '#g8-sort-stop'), go('比較這兩張牌', '#g8-sort-question')],
            todo: '判斷相鄰兩張牌是否要交換，再選出可以提早停止的條件。' }
        ],
        activity: achieved('#sorting-lab', '請完成相鄰比較與停止條件的判斷。'),
        checks: ['能按大小決定是否交換，並在一整輪都沒交換時停止'],
        hints: ['洗牌前後要數[[每種牌有幾張]]。排序時，[[左邊比右邊大才交換]]。'] },
      program({
        startLabel: '開始排序積木實作', resumeLabel: '繼續排序積木實作', reviewLabel: '重做排序積木實作',
        todo: '排好排序積木，執行兩組資料。把排序追蹤和洗牌實作的紀錄貼到本課作業。',
        checks: ['排序程式能執行，並有比較與交換紀錄', '洗牌和排序前後，每個數值出現的次數都相同'],
        hints: ['[[前項比後項大才交換]]。比對[[各數值各有幾筆]]，例如原來有兩個 3，處理後也要有兩個 3。'] })
    ]),
    '1150806.html': route([], [
      { title: '觀察對決的分工', anchors: [{ up: '#route-duel-simulator' }, { up: '#route-duel-program' }],
        parts: [
          { title: '執行一次對決', todo: '完成整備和對決，觀察結算時兩隊各有哪些裝備。',
            taskActions: ['#btn-sim-battle', '#btn-sim-enemy', '#btn-sim-prep'].map(target => press(target)),
            activity: achieved('#arena-status', '先完成一次對決，看到戰鬥結算。') },
          { title: '讀懂對決的清單分工', todo: '閱讀程式，找出建立、洗牌與分配各自改動了哪份清單。' }
        ],
        activity: achieved('#arena-status', '完成整備、遭遇敵軍與對決，看到戰鬥結算。'),
        response: '[[建立、洗牌與提取]]，這三段[[各對清單做了什麼]]？',
        answerFormat: '建立裝備庫時，＿＿清單會＿＿。洗牌時，＿＿清單會＿＿。分配裝備時，兩隊的清單會＿＿。',
        todo: '執行一次對決。看完後對照程式，找出建立、洗牌與分配各自改動了哪份清單。',
        checks: ['看到一次戰鬥結算', '說得出三段程式各自的工作'],
        hints: ['先找出[[每一段用到哪一個清單]]。'] },
      { title: '避免抽到重複裝備', anchors: [{ up: '#route-unique-equipment' }], optional: true,
        activity: achieved('#secret-content-screen', '答對練習題就能開啟防止重複抽取的程式。'),
        todo: '做完練習題，看看程式怎麼避免抽到同一件裝備。',
        checks: ['答對練習題並看過程式範例'],
        hints: ['看完後，用自己的話說說程式[[怎麼避免抽到一樣的裝備]]。'] },
      program({
        todo: '建立 [[4 個自訂積木]]，組裝各自的[[函式定義]]，再用[[主程式]]依分工呼叫。測「足夠有剩」「數量不足」「剛好分完」，修正後重測。',
        checks: ['四個自訂積木能運作，清單流程圖標出各積木的分工', '數量不足就停止；分配成功時，檢查兩隊沒有重複裝備，並記下剩餘數量', '記下修正後的重測結果'],
        hints: ['分配前確認[[庫存至少是每隊需求的兩倍]]。'] })
    ])
  };
  for (const [entry, steps] of Object.entries(routes)) {
    const [response, answerFormat] = exitAnswers[entry];
    Object.assign(steps.at(-1), { response, answerFormat });
  }

  const next = guide.next ? { href: guide.next, label: '前往下一單元' } : null;
  const teacherFinish = guide.overview ? { href: guide.overview, label: '回到課程總覽' } : null;
  const objectives = '#route-lesson-objectives';
  const keyPoints = '#route-lesson-key-points';
  const references = {
    '1150801.html': [objectives],
    '1150802.html': [objectives],
    '1150803.html': [objectives, keyPoints],
    '1150804.html': [keyPoints],
    '1150805.html': [objectives, keyPoints],
    '1150806.html': [objectives, keyPoints]
  };

  window.LessonRoutes = routes;
  const practiceIds = {
    '1150702.html': ['seq-block-program', 'sel-block-program', 'rep-block-program'],
    '1150703.html': ['polygon-fixed-block-program'],
    '1150805.html': ['shuffle-block-program']
  };
  const extraPrograms = Object.fromEntries((practiceIds[page] || []).map(id => [id, window.BlockProgramPractice?.[id]]));
  if (routes[page] && window.LessonRoute) window.LessonRoute.start({
    lesson: { id: page, title: window.LessonAssessments[page].title },
    steps: routes[page], references: references[page], program: window.BlockProgramTasks?.[page], freeAssembly: true, extraPrograms, next, teacherFinish
  });
})();

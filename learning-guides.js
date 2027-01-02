(() => {
  const { active, escapeHtml, formatPrompt } = window.CourseScenarios;
  const { defense, inventory, duel } = active;
  const oneMinute = 'https://suyungsheng-kh.github.io/one_minute/docs/';
  const videos = {
    'control-sequence': { title: '循序結構' },
    'control-selection': { title: '選擇結構' },
    'control-repetition': { title: '重複結構' },
    'loop-repeat': { title: '重複幾次？把相同動作交給迴圈' },
    lists: { title: '清單', file: 'series/scratch/videos/scratch-lists-yunjhe-v1.mp4' },
    'search-linear': { title: '循序搜尋' },
    'bubble-sort': { title: '氣泡排序', file: 'series/sorting/videos/bubble-sort.mp4' },
    'custom-block-jump': { title: '把跳躍，變成一個積木' },
    'custom-block-height': { title: '同一個積木，跳得不一樣' },
    'custom-block-repeat': { title: '高度與次數，各管一件事' }
  };
  const lessonVideos = {
    '1150701.html': [
      ['control-sequence', '小廚師按下綠旗後，依序輸入、更新再讀出餐號。',
        '「綠旗小程式」也從點綠旗開始。執行「移動 10 點」後，看角色的 x 座標怎麼變。']
    ],
    '1150702.html': [
      ['control-sequence', '小廚師先輸入、更新餐號，最後才讀出新標籤。',
        '「循序結構」先讀入 A、B，再算出平均，最後顯示結果。若[[先顯示]]，會發生什麼事？'],
      ['control-selection', '小廚師依「要」或「不要」走到果醬或原味的分支。',
        '「選擇結構」改用「總分 ≥ 60」判斷。試比較總分 60 和 59 各走哪一條分支。'],
      ['control-repetition', '每輪放一片吐司。迴圈做完，才說一次「出餐」。',
        '「重複結構」每輪把下一個數字加進總和。從 1 加到 N 之後，才顯示一次總和。']
    ],
    '1150703.html': [
      ['loop-repeat', '勇者先前進、再收星，兩個動作做完才算一輪。',
        '先讓探測車畫出一段直線。畫多邊形時，每輪「移動一段、右轉一次」，畫幾條邊就做幾輪。']
    ],
    '1150705.html': [
      ['custom-block-repeat', '「高度」控制每次跳多高，「次數」控制跳幾次。',
        '畫曼陀羅時，「邊數 N」控制每個小圖形有幾條邊，「圖形數 X」控制小圖形畫幾個。']
    ],
    '1150706.html': [
      ['custom-block-height', '同一個跳躍積木，換「高度」輸入就能跳得更高。',
        '排好防禦網主程式後，在實作裡改「筆跡寬度」，用同一個紅點比較能否擋住，以及消耗量怎麼變。']
    ],
    '1150801.html': [
      ['lists', '勇者背包把新道具加到末端。刪除一項後，排在後面的道具會往前補位。',
        '星艦裝備庫也按項次記錄裝備。先完成「登記紀錄」暖身，再比較添加到最後和插入指定位置。'],
      ['search-linear', '從一串未排序的數字裡找 11，由第 1 項開始逐項比對。',
        '本課接著在裝備清單裡找指定裝備。找到就停，全部比完才回報找不到。']
    ],
    '1150802.html': [
      ['lists', '勇者按項次取出背包道具，替換一項時，清單長度不變。',
        '《小星星》的清單每項存一個音。「第幾個音」指向要播的位置。[[只換第 3 項]]，[[哪個位置]]聽起來會變？']
    ],
    '1150803.html': [
      ['loop-repeat', '前進、收星這一組動作每輪做一次，輪數做滿才離開迴圈。',
        '暖身時，每輪先把「序號」加 1，再把序號加進「累加值」。換成能源清單後，每輪改為加進一筆能源值。']
    ],
    '1150804.html': [
      ['lists', '從背包刪除某一項後，排在後面的道具往前補位。',
        '抽到隊員時，先找出座號目前在候選清單第幾項，再核對並刪除。下一輪只從留下的人抽。']
    ],
    '1150805.html': [
      ['bubble-sort', '相鄰兩個數字，左邊大於右邊才交換。第一輪結束，最大的數就移到最右端。',
        '本課先洗牌，再用這個規則把數字由小到大排好。洗牌和排序都要保留原來的每一張牌。']
    ],
    '1150806.html': [
      ['custom-block-jump', '定義「跳一下」只記下做法，呼叫時才會真的跳。',
        '先跑一次對決，再找主程式在哪裡呼叫「建立裝備庫、洗牌、分配、對決」這四個自訂積木。']
    ]
  };

  function mountLessonVideos(card, clips, startButton) {
    if (!clips?.length) return;
    const details = document.createElement('details');
    details.className = 'learning-guide__video';
    const summary = clips.length === 1 ? videos[clips[0][0]].title : `一分鐘認識（${clips.length} 集）`;
    details.innerHTML = `
      <summary>延伸動畫（選看）｜${escapeHtml(summary)}</summary>
      ${clips.length > 1 ? `<label>選擇影片 <select>${clips.map(([id], index) =>
        `<option value="${index}">${escapeHtml(videos[id].title)}</option>`).join('')}</select></label>` : ''}
      <p><strong>影片示範</strong> <span data-video-example></span></p>
      <p class="learning-guide__video-prompt"><strong>本課怎麼用</strong> <span data-video-application></span></p>
      <video controls playsinline preload="none"></video>
      <p class="learning-guide__video-status" role="status" hidden>影片暫時無法播放。可開啟影片原頁，或繼續本課活動。</p>
      <a target="_blank" rel="noopener">影片原頁、字幕與練習 ↗</a>`;
    const select = details.querySelector('select');
    const video = details.querySelector('video');
    const example = details.querySelector('[data-video-example]');
    const application = details.querySelector('[data-video-application]');
    const prompt = details.querySelector('.learning-guide__video-prompt');
    const status = details.querySelector('.learning-guide__video-status');
    const original = details.querySelector('a');

    function loadClip() {
      const [id, scene, takeaway] = clips[select ? Number(select.value) : 0];
      const { title, file = `media/${id}.mp4` } = videos[id];
      const source = `${oneMinute}${file}`;
      if (video.getAttribute('src') === source && !video.error) return;
      video.pause();
      status.hidden = true;
      example.textContent = scene;
      application.innerHTML = formatPrompt(takeaway);
      const asksAQuestion = /[？?]/.test(takeaway);
      prompt.classList.toggle('lesson-question', asksAQuestion);
      if (asksAQuestion) prompt.setAttribute('data-question-label', '想一想');
      else prompt.removeAttribute('data-question-label');
      video.setAttribute('aria-label', `${title}｜一分鐘認識`);
      video.poster = `${oneMinute}posters/${id}.jpg`;
      video.src = source;
      original.href = `${oneMinute}lesson.html?id=${id}`;
    }

    video.addEventListener('error', () => { status.hidden = false; });
    select?.addEventListener('change', loadClip);
    details.addEventListener('toggle', () => {
      if (details.open) loadClip();
      else video.pause();
    });
    startButton.addEventListener('click', () => {
      video.pause();
      details.open = false;
    });
    card.append(details);
  }

  const guides = {
    '1150701.html': {
      grade: '七年級｜第 1 課',
      action: '辨認 積木，練習判斷個資、素材授權和可疑連結。',
      exit: '選一塊積木，說明何時執行、會改變什麼；再舉一個公開作品前要檢查的資訊安全情境。'
    },
    '1150702.html': {
      grade: '七年級｜第 2 課',
      action: '先預測程式結果，再用循序、選擇和重複三種結構試跑。',
      exit: '選一段分支或迴圈，先預測更改條件或次數後的結果，再執行並指出第一個差異。'
    },
    '1150703.html': {
      grade: '七年級｜第 3 課',
      action: '用迴圈畫三角形和五邊形，試試轉角改變後圖形會怎麼變。',
      exit: '換一個邊數，寫出重複次數與轉角，實際繪圖後說明圖形是否閉合。'
    },
    '1150704.html': {
      grade: '七年級｜第 4 課',
      action: '用變數改變每輪的邊長，比較更新積木放在「移動」前後的螺旋。',
      exit: '自選初始值與增加量，預測前三輪數值；移動更新積木後比較第一輪的差異。'
    },
    '1150705.html': {
      grade: '七年級｜第 5 課',
      action: '用迴圈和變數畫曼陀羅，換兩組設定觀察圖形差異。',
      exit: '比較兩組不同設定，指出哪個數值改變圖形、為什麼。'
    },
    '1150706.html': {
      grade: '七年級｜第 6 課',
      action: `做一個可調整參數的${defense.project}，用測試結果找出有效且省資源的設定。`,
      exit: '用自己的三組參數測試表，說明哪組有效且較省資源，並指出一次修正與重測。'
    },
    '1150801.html': {
      grade: '八年級｜第 1 課',
      action: `比較變數和清單怎麼存同一筆資料，再練習增刪清單，從第 1 項開始逐項找${inventory.kind}。`,
      exit: '換一個目標項目，先猜位置，再記錄找到或找不到的每次比較與停止原因。'
    },
    '1150802.html': {
      grade: '八年級｜第 2 課',
      action: '用清單記下《小星星》的音符，讓變數「第幾個音」指向現在要播的位置。',
      exit: '改動一個音符或交換兩項，預測播放順序並驗證，說明清單索引如何控制旋律。'
    },
    '1150803.html': {
      grade: '八年級｜第 3 課',
      action: '清單保留每筆資料，變數「累計總和」每讀一筆就更新。用這個方法比較多筆、單筆和空清單。',
      exit: '換一組數值，追蹤每輪累計值；再用空清單說明平均值為何不能直接計算。'
    },
    '1150804.html': {
      grade: '八年級｜第 4 課',
      missionGoal: '從全班抽出四位不同的同學。每輪抽到的座號都要從候選清單移除。',
      action: '先用網頁模擬器試抽，再在積木程式模擬器組裝出抽籤程式。',
      exit: '記錄一次抽取前後兩個清單，指出候選數量與已選數量各變多少，以及避免重複的原因。'
    },
    '1150805.html': {
      grade: '八年級｜第 5 課',
      action: '試著把牌隨機移到新清單，再用 積木程式把數字由小排到大，比較洗牌和排序。',
      exit: '用新數字牌預測第一次比較是否交換，執行後核對；再說明洗牌與排序的目標差別。'
    },
    '1150806.html': {
      grade: '八年級｜第 6 課',
      action: '用四個自訂積木完成對決，再測試裝備夠用、不夠用和會不會重複。',
      exit: `用一組新的${duel.item}清單，展示自訂積木呼叫順序、邊界測試與一次修正後的結果。`
    }
  };

  const page = window.location.pathname.split('/').pop() || 'index.html';
  const info = guides[page];
  if (!info) return;
  const assessment = window.LessonAssessments?.[page];
  const guide = assessment ? { ...info, ...assessment } : info;
  // Shared with lesson-route.js, which turns the exit task and evidence into route steps.
  window.LearningGuide = { page, ...guide };
  const main = document.querySelector('[data-lesson-main]');
  if (!main) return;

  const section = document.createElement('section');
  section.id = 'learning-guide';
  const gradeClass = page.startsWith('11508') ? 'site-course--g8' : 'site-course--g7';
  document.body.classList.add('site-course', gradeClass);
  section.className = 'learning-guide';
  section.setAttribute('aria-label', '本課學習導航');
  const planGrade = page.startsWith('11508') ? 8 : 7;
  const lessonNumber = Number(page.slice(6, 7));
  const { title: missionTitle } = active.grades[planGrade].cards[lessonNumber - 1];
  const title = guide.title || missionTitle;
  const heading = missionTitle === title ? title : `${missionTitle}（${title}）`;
  const mission = document.createElement('section');
  mission.id = 'learning-guide-heading';
  mission.className = 'learning-guide learning-guide--mission';
  mission.setAttribute('aria-labelledby', 'learning-guide-title');
  mission.innerHTML = `
    <div class="learning-guide__card">
      <div class="learning-guide__top">
        <span class="learning-guide__tag">${escapeHtml(guide.grade)}</span>
      </div>
      <h1 id="learning-guide-title">${escapeHtml(heading)}</h1>
      <p>${escapeHtml(guide.missionGoal || guide.action)}</p>
    </div>`;
  section.innerHTML = `
    <div class="learning-guide__card">
      <div class="learning-guide__grid">
        <div class="learning-guide__item"><strong>從哪裡開始</strong>${guide.missionGoal ? `<div>${escapeHtml(guide.action)}</div>` : ''}
          <div data-opening-criteria></div>
          <button type="button" class="learning-guide__start" data-lesson-start disabled>載入活動中…</button>
          <button type="button" class="learning-guide__start learning-guide__start--second" data-lesson-second disabled>開始第二節</button>
          <p class="learning-guide__status" role="status"></p>
        </div>
        <div class="learning-guide__item"><strong>最後交什麼</strong>
          ${guide.evidence?.length ? `<ul class="evidence-list" role="list">${guide.evidence.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : '<p>依老師在班級平台公布的作業要求繳交。</p>'}
        </div>
      </div>
      <div class="learning-guide__links">
        <a href="${escapeHtml(guide.overview || `1150${planGrade}00.html`)}" data-course-direction="outline">← 課程總覽</a>
        <details class="learning-guide__story"><summary>課程介紹</summary></details>
      </div>
    </div>
  `;
  main.parentNode.insertBefore(section, main);
  section.before(mission);
  mountLessonVideos(mission.querySelector('.learning-guide__card'), lessonVideos[page], section.querySelector('[data-lesson-start]'));
  const story = section.querySelector('.learning-guide__story');
  const header = document.querySelector('body > header');
  if (header) story.append(header);
  else story.remove();
})();

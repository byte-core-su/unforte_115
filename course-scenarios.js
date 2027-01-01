// Scenario copy and example data only. Lesson rules, assessment and styling live elsewhere.
(() => {
  const item = (name, icon, variants = {}) => ({ name, label: icon ? `${icon} ${name}` : name, ...variants });
  // 課名與各課名稱和課程總覽、modules/ 一致；示範模式的標題也讀這裡。
  const space = {
    grades: {
      7: {
        name: '積木程式結構與幾何創作',
        tagline: '用迴圈與變數創作，再用資料驗證',
        intro: '先練習讀積木和排程式，再用迴圈與變數畫圖。最後寫一支可以調整參數的程式，換幾組設定測試。',
        archive: '11507.zip',
        briefing: {
          title: '六課怎麼接在一起',
          intro: '從讀懂一塊積木開始，接著學會重複畫圖，再用變數讓圖形變化。最後用測試資料，說明為什麼選這一組設定。',
          role: '寫程式的人，也是測試的人',
          practice: '先決定邊數和圖形數量（輸入），再用迴圈重複畫圖（處理），看看畫出的圖形（輸出）。',
          designTitle: '換個顏色試試',
          design: '幫自己的圖形換一種顏色，看看放在背景上是否清楚。',
          application: '磁磚花紋、雪花圖案，或是用同一支程式畫出不同大小的標誌。'
        },
        cards: [
          { title: '起步診斷：讀懂積木', description: '用 10 題看看自己認得哪些積木。答對才會進到下一題，想再練可以重做。接著組裝你的第一個綠旗小程式。' },
          { title: '程式三大結構', description: '改一組數字試跑，配對輸入、處理和輸出，再排出循序、選擇和重複的流程圖。' },
          { title: '迴圈多邊形', description: '用迴圈畫正多邊形，試算邊數、重複次數和每次轉角的關係。' },
          { title: '變數螺旋圖騰', description: '用變數記住每一段的長度，每畫一段就加長，看看螺旋怎麼畫出來。' },
          { title: '幾何曼陀羅', description: '重複畫出正多邊形，每畫一次就轉個角度。再體驗把常用的畫法做成有參數的自訂積木。' },
          { title: '參數測試與資料應用', description: '先從四組資料選出有效又最省的一組，再寫一支可調參數的程式，測試三組設定，只改一個數字重測。' }
        ]
      },
      8: {
        name: '積木程式：清單與資料演算法',
        tagline: '用清單處理資料，看懂每一步怎麼變',
        intro: '在六課裡練習',
        archive: '11508.zip',
        briefing: {
          title: '六課怎麼接在一起',
          intro: '一個變數一次只存一個值。要把座號、音符或數字按順序放在一起，可以用',
          role: '整理資料的人，也是檢查結果的人',
          application: '購物車清單、遊戲排行榜、班級點名。'
        },
        cards: [
          { title: '清單基本操作與搜尋', description: '試試新增、插入、替換和刪除，看看每次操作後，項目的位置和清單長度怎麼變。再逐項比對，找出指定的項目。' },
          { title: '音符清單與索引走訪', description: '用清單存下〈小星星〉的音符，再依序讀出來播放。改掉一個音，聽聽看哪裡不同。' },
          { title: '清單統計：總和與平均', description: '逐筆累加，算出總和與平均。再試只有一筆和一筆都沒有的清單。' },
          { title: '不重複的隨機抽取', description: '從候選清單抽出 4 個人。抽到的座號要移走，才不會重複。' },
          { title: '洗牌與相鄰比較排序', description: '先把牌的順序打亂，確認一張都沒少，再比較相鄰兩張，由小排到大。' },
          { title: '自訂積木與清單專題', description: '用四個自訂積木完成建立、洗牌、分配與對決，再測試裝備夠用、不夠用和剛好分完。' }
        ]
      }
    },
    defense: {
      project: '防禦網', tabTitle: '防禦網', labTitle: '防禦資源資料分析',
      labResult: '防禦結果', labThreshold: '防護強度門檻', practiceThreshold: '防護門檻',
      outcome: '擋住隕石', shortOutcome: '擋住', advancedCondition: '警報升級後',
      simulation: {
        briefingTitle: '防禦網為什麼還沒啟動？',
        launch: '🛡️ 啟動防禦網', arena: '阿爾法基地雷達防禦屏',
        waiting: '等待啟動！請留意防禦網是否存在「孔洞」讓隕石穿透，以及「筆跡寬度」的強度影響。',
        thin: '💥 警告！防禦網太薄 (強度不足)，被高能隕石輕易貫穿了！請增加筆跡寬度。',
        gap: '💥 警告！防禦網存在幾何孔洞，隕石從死角穿透！請增加陣列圖形數量。',
        passed: '這一組設定擋住了這次測試的隕石。', passedDetail: '記下這組設定，再比較能不能用更少資源擋住隕石。',
        finish: '🏆 完成防禦工程，回到總覽'
      }
    },
    inventory: {
      kind: '裝備', supplement: '補給',
      registrationExample: ['tool', 'chip', 'pack'],
      items: {
        supply: item('能量電池', '🔋', { practice: '電池', collect: '收集能量電池' }),
        priority: item('基礎防護罩', '🛡️', { search: '防護罩', practice: '護盾' }),
        repair: item('奈米修復劑', '🔧', { search: '修復劑', collect: '取得修復劑' }),
        tool: item('雷射光槍', '🔫', { search: '雷射槍', practice: '雷射', collect: '裝載雷射槍' }),
        engine: item('推進器', '🚀'),
        chip: item('導航晶片', '', { practice: '晶片' }),
        signal: item('通訊器', '📡'),
        pack: item('補給包', ''),
        upgrade: item('量子力場盾', '✨'),
        ore: item('星際礦石', '💎', { collect: '採集礦石' }),
        core: item('終極核心', '✨')
      },
      tutorial: [
        { title: '🛸 任務一：收集能源 (添加)', desc: '星際旅程即將開始，基地配發了備用能源。請點擊按鈕，把它存入星艦裝備庫中。', button: '存入 {supply}' },
        { title: '🛸 任務二：緊急防禦 (插入)', desc: '警告！偵測到前方有碎星石群！你需要馬上啟動防護。請將「{priority}」【插入】到裝備庫的第 1 個位置，取得最高啟動權限！', button: '將 {priority} 插入第 1 項' },
        { title: '🛸 任務三：裝備升級 (替換)', desc: '太棒了！指揮艦隊遠端傳送了升級數據。請將第 1 項的{priorityName}直接【替換】為「{upgrade}」。', button: '替換第 1 項為 {upgrade}' },
        { title: '🛸 任務四：消耗能源 (刪除)', desc: '穿越碎星石帶消耗了星艦大量能量。請使用掉裝備庫裡的「{supply}」（將它從清單中刪除）。', button: '消耗(刪除) {supply}' }
      ]
    },
    statistics: { exampleListNames: ['能源', '得分', '庫存'] },
    duel: {
      item: '裝備', inventory: '裝備庫', activity: '對決', opponent: '👾 未知戰艦',
      costumeLabel: '武器',
      types: ['🛡️能量盾', '🔫雷射槍', '🚀追蹤彈', '⚔️激光劍'],
      modules: ['建立裝備庫', '洗牌裝備', '分配裝備', '逐一對決']
    }
  };

  const scenarios = { space };
  const activeId = 'space';
  const active = scenarios[activeId];
  const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  // Authors use [[關鍵詞]] to mark the words students need for the task.
  const promptMarkers = /\[\[([^\]]+)\]\]/g;
  const plainPrompt = text => text.replace(promptMarkers, '$1');
  const formatPrompt = text => escapeHtml(text).replace(promptMarkers, '<mark class="quiz-keyword">$1</mark>');
  // Instructions additionally emphasize named controls/identifiers and visible numerical constraints.
  // Keep question generation and printed teacher materials on their existing explicit-marker contract.
  const instructionTokens = /\[\[([^\]]+)\]\]|(「[^」\[]+」)|((?:第\s*)?[−-]?\d+(?:\.\d+)?(?:\s*(?:\/|／|到|至|–)\s*\d+(?:\.\d+)?)*(?:\s*(?:%|％|°|度|秒|點|筆|項|次|輪|個|組|題|張|人|分|件|格|邊|節))?)/g;
  function formatInstruction(value) {
    const text = String(value ?? '');
    let result = '', end = 0;
    for (const match of text.matchAll(instructionTokens)) {
      result += escapeHtml(text.slice(end, match.index));
      result += `<mark class="quiz-keyword">${escapeHtml(match[1] ?? match[2] ?? match[3])}</mark>`;
      end = match.index + match[0].length;
    }
    return result + escapeHtml(text.slice(end));
  }
  const format = (template, values) => template.replace(/\{(\w+)\}/g, (token, key) => Object.hasOwn(values, key) ? values[key] : token);
  const inventorySearchPool = scenario => ['supply', 'priority', 'repair', 'tool', 'engine', 'chip', 'signal', 'pack'].map(key => {
    const entry = scenario.inventory.items[key];
    return entry.search ?? entry.name;
  });

  function applyPage(root, pathname, scenario = active) {
    const match = pathname.split('/').pop().match(/^1150([78])0([0-6])\.html$/);
    if (!match) return;
    const [, grade, lesson] = match;
    const course = scenario.grades[grade];
    const tabTitle = grade === '7'
      ? (lesson === '0' ? `課程首頁 - ${course.name}` : `LESSON 6 - ${scenario.defense.tabTitle}`)
      : (lesson === '1' ? `LESSON 1 ${course.cards[0].title}` : `${course.tagline}${['0', '3'].includes(lesson) ? '' : ` - LESSON ${lesson}`}`);
    const values = {
      ...course,
      intro: course.introByLesson?.[lesson] ?? course.intro,
      footer: `© 演算法與程式設計 - ${course.name}`,
      tabTitle,
      defense: scenario.defense
    };
    for (const node of root.querySelectorAll('[data-scenario-text]')) {
      const value = node.dataset.scenarioText.split('.').reduce((parent, key) => parent && Object.hasOwn(parent, key) ? parent[key] : undefined, values);
      if (typeof value === 'string') node.textContent = value;
    }
    // Archives are local files, not external destinations.
    if (/^[\w-]+(?:\/[\w-]+)*\.zip$/i.test(course.archive)) {
      for (const link of root.querySelectorAll('[data-scenario-download]')) link.setAttribute('href', course.archive);
    }
  }

  const api = { scenarios, activeId, active, applyPage, escapeHtml, plainPrompt, formatPrompt, formatInstruction, format, inventorySearchPool };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else {
    window.CourseScenarios = api;
    document.addEventListener('DOMContentLoaded', () => applyPage(document, window.location.pathname));
  }
})();

// 12 個 積木程式單元的學習路線設定。每課固定為：
// 認識任務 → 網頁活動與實作 → 進階挑戰 → 離堂任務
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
  const press = (target, { label, focus, when, say } = {}) => ({ label, target, focus, when, say, activate: true });
  // 先由上到下填完空的欄位，再按檢查；沒通過就回到欄位修改。
  const answer = (fields, target, { label, retry, when } = {}) => ({ fields, target, label, retry, when });
  // 動畫播放時先等一下，不催學生按別的按鈕。
  const wait = (label, when) => ({ label, when, wait: true });
  const quizActions = [
    press('#curriculum-lab [data-quiz-next]'),
    answer('#curriculum-lab [data-quiz] input', '#curriculum-lab [data-quiz-check]')
  ];
  const drawingActions = (name, run, label) => [
    wait('等圖畫完', `#${name}-feedback[data-task-state="running"]`),
    answer(`#${name}-prediction`, run, { label: '填寫預測', retry: '修改預測', when: `#${name}-prediction-task:not([hidden])` }),
    press(`#${name}-new-case`, { label: '再產生一題', when: `body:has(#${name}-feedback[data-lesson-count]:not([data-task-state="running"])):has(#${name}-prediction-task[hidden])` }),
    press(run, { label })
  ];
  const activity = (selector, pending, criteria) => ({ selector, pending, criteria });
  const achieved = (selector, pending, criteria) => activity(`${selector}[data-lesson-activity]`, pending, criteria);
  // 積木實作的共同標準：先執行看到畫面，再讓全部預設測試通過。
  // 要交程式的課，再加上「複製試跑紀錄」：按鈕只在這一步，離開後就要回頭找。
  function programActivity(root = '#block-program', handIn = true) {
    const nextAction = () => document.querySelector(`${root} [data-program-next]`)?.textContent?.trim() ||
      '組裝程式並執行本組，再按「比對檢查」。';
    return activity(`${root}${handIn ? '[data-program-handed]' : '[data-program-passed]'}`, nextAction, [
      milestone(`${root}[data-program-trial]`, '按「執行本組」，看目前的程式跑出什麼結果', nextAction),
      milestone(`${root}[data-program-passed]`, '用目前組裝的程式按「比對檢查」，讓預設測試全部通過', nextAction),
      ...(handIn ? [milestone(`${root}[data-program-handed]`, '收齊試跑紀錄，按「複製試跑紀錄」，貼到作業', nextAction)] : [])
    ]);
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

  // 作答填空：句子裡的空格由學生填，按「檢查答案」時真的驗算。數字可以用自己的實測，但前後必須說得通。
  // check 回傳第一個要修改的空格與提醒；全部正確時不回傳。
  const num = (id, label, min, max) => ({ id, label, number: true, min, max });
  const pick = (id, label, ...options) => ({ id, label, options });
  const no = (at, say) => ({ at, say });
  // 除得盡就要完全相同，除不盡才接受取到小數第 1 位。
  const near = (value, answer) => Number.isInteger(answer) ? value === answer : Math.abs(value - answer) < 0.06;
  const searchList = [12, 7, 30, 5, 18];
  const melody = [60, 60, 64, 67, 65];
  function defense(edges, copies, width) {
    const entry = window.BlockProgramTasks['1150706.html'];
    const task = window.BlockStudio.prepare(entry.assembly(entry).task, entry.studio);
    const input = Object.fromEntries(Object.keys(task.cases[0].values).map((key, index) => [key, [edges, copies, width][index]]));
    const result = window.BlockProgram.execute(task, task.goal, input, task.variables, undefined, undefined, task.goalParents, undefined, window.BlockStudio.solution(task, input));
    return { cost: copies * width, blocked: /：擋住/.test(result.text) };
  }
  const exitFills = {
    '1150701.html': {
      parts: ['我選', pick('block', '積木', '移動 10 點', '右轉 15 度', '說出 你好！', '播放音效'), '積木。它在', pick('when', '何時執行', '網頁一打開', '事件發生後，輪到它', '程式結束以後'), '時執行，執行後', pick('what', '改變什麼', '角色的方向', '角色說的話', '角色的位置', '聽到的聲音'), '會改變。如果沒有按綠旗，這塊積木', pick('idle', '沒按綠旗時', '照樣會執行', '不會執行', '會執行一半'), '。'],
      check: v => v.when !== '事件發生後，輪到它' ? no('when', '想想「當綠旗被點擊」：沒有按綠旗，下面的積木會自己動嗎？')
        : v.what !== { '移動 10 點': '角色的位置', '右轉 15 度': '角色的方向', '說出 你好！': '角色說的話', '播放音效': '聽到的聲音' }[v.block] ? no('what', '再看一次你選的積木：它執行完，畫面或聲音哪裡不同？')
          : v.idle !== '不會執行' ? no('idle', '起跑的槍聲還沒響，選手會先跑嗎？') : null
    },
    '1150702.html': {
      parts: ['我把 N 從', num('from', '原本的 N', 1, 100), '改為', num('to', '改後的 N', 1, 100), '。從 1 加到 N 的總和，從', num('before', '原本的總和', 0, 9999), '變成', num('after', '改後的總和', 0, 9999), '。'],
      check: v => v.from === v.to ? no('to', '改後的 N 要和原本不同，才看得出變化。')
        : v.before !== v.from * (v.from + 1) / 2 ? no('before', '從 1 一直加到原本的 N，再算一次。也可以回積木實作跑跑看。')
          : v.after !== v.to * (v.to + 1) / 2 ? no('after', '從 1 一直加到改後的 N，再算一次。') : null
    },
    '1150703.html': {
      parts: ['兩種圖形的總轉角都是', num('total', '總轉角', 0, 9999), '度。每次轉角的算式是', pick('rule', '算式', '邊數 ÷ 360', '360 × 邊數', '360 ÷ 邊數', '180 ÷ 邊數'), '。例如正', num('sides', '自選邊數', 3, 36), '邊形，每次要轉', num('angle', '每次轉角', 0, 360), '度。'],
      check: v => v.total !== 360 ? no('total', '畫完一圈會回到原來的方向。轉一整圈是幾度？')
        : v.rule !== '360 ÷ 邊數' ? no('rule', '一整圈要平均分給每一個角，該用什麼除以什麼？')
          : !near(v.angle, 360 / v.sides) ? no('angle', '把你選的邊數代進算式，再算一次。除不盡時取到小數第 1 位。') : null
    },
    '1150704.html': {
      parts: ['起始長度', num('start', '起始長度', 1, 200), '點，每次增加', num('grow', '每次增加', 1, 100), '點。先增加再移動，第一輪走', num('first', '先增加再移動', 0, 999), '點；先移動再增加，第一輪走', num('second', '先移動再增加', 0, 999), '點。'],
      check: v => v.first !== v.start + v.grow ? no('first', '移動之前，長度已經先加過一次了。')
        : v.second !== v.start ? no('second', '第一次移動時，長度加過了嗎？') : null
    },
    '1150705.html': {
      parts: ['原本邊數', num('sides', '原本邊數', 3, 12), '、圖形數', num('copies', '原本圖形數', 1, 36), '，一共畫', num('before', '原本總邊數', 0, 999), '條邊。我把', pick('which', '改哪個數值', '邊數', '圖形數'), '改成', num('to', '改後數值', 1, 36), '，變成一共畫', num('after', '改後總邊數', 0, 9999), '條邊。'],
      check: v => {
        if (v.before !== v.sides * v.copies) return no('before', '每個圖形有幾條邊？一共畫幾個圖形？');
        if (v.to === (v.which === '邊數' ? v.sides : v.copies)) return no('to', '要改成和原本不同的數值，才看得出變化。');
        if (v.which === '邊數' && v.to < 3) return no('to', '正多邊形至少要有 3 條邊。');
        return v.after !== v.to * (v.which === '邊數' ? v.copies : v.sides) ? no('after', '只換掉你改的那個數值，另一個不變，再算一次總邊數。') : null;
      }
    },
    '1150706.html': {
      parts: ['擋得住的一組：邊數', num('sides', '邊數', 3, 12), '、圖形數', num('copies', '圖形數', 1, 36), '、筆跡寬度', num('width', '筆跡寬度', 1, 20), '，消耗量', num('cost', '消耗量', 0, 9999), '。我把', pick('which', '改哪個參數', '圖形數', '筆跡寬度'), '改成', num('to', '改後數值', 1, 36), '再測，消耗量變成', num('cost2', '改後消耗量', 0, 9999), '，測試點', pick('result', '重測結果', '沒有擋住', '擋住了'), '。'],
      check: v => {
        if (!defense(v.sides, v.copies, v.width).blocked) return no('copies', '這一組擋不住測試點。回到積木實作，找一組結果是「擋住」的數值。');
        if (v.cost !== v.copies * v.width) return no('cost', '消耗量＝圖形數 × 筆跡寬度，再算一次。');
        if (v.to === (v.which === '圖形數' ? v.copies : v.width)) return no('to', '要改成和原本不同的數值。');
        if (v.which === '筆跡寬度' && v.to > 20) return no('to', '筆跡寬度請填 1 到 20。');
        const next = v.which === '圖形數' ? defense(v.sides, v.to, v.width) : defense(v.sides, v.copies, v.to);
        return v.cost2 !== next.cost ? no('cost2', '用改後的數值，再算一次圖形數 × 筆跡寬度。')
          : (v.result === '擋住了') !== next.blocked ? no('result', '和實際執行的結果不同。把這組數值放進積木實作，再跑一次。') : null;
      }
    },
    '1150801.html': {
      lead: `清單依序是 ${searchList.join('、')}。任選一個數字，用循序搜尋找找看。`,
      parts: ['我搜尋', num('target', '要找的數字', 0, 999), '，比到第', num('count', '比較次數', 0, 99), '次就停止，原因是', pick('why', '停止原因', '整份清單都比完了', '找到了', '數字太大'), '。'],
      check: v => {
        const index = searchList.indexOf(v.target);
        return v.count !== (index < 0 ? searchList.length : index + 1) ? no('count', '從第 1 項開始，一項一項比，數一數比了幾次。')
          : v.why !== (index < 0 ? '整份清單都比完了' : '找到了') ? no('why', '看看你選的數字，清單裡有沒有？') : null;
      }
    },
    '1150802.html': {
      lead: `音符清單依序是 ${melody.join('、')}。任選一項，改成別的音符值。`,
      parts: ['我把第', num('item', '第幾項', 1, melody.length), '項的音符值從', num('from', '原本的值', 0, 127), '改成', num('to', '改後的值', 0, 127), '，播到第', num('heard', '第幾個音', 1, 99), '個音時聽出差異。'],
      check: v => v.from !== melody[v.item - 1] ? no('from', '對照上面的清單，你選的那一項原本是多少？')
        : v.to === v.from ? no('to', '改後的值要和原本不同，才聽得出差異。')
          : v.heard !== v.item ? no('heard', '程式依序播放。改動的那一項，會是第幾個播出來的音？') : null
    },
    '1150803.html': {
      parts: ['空清單的長度是', num('size', '清單長度', 0, 99), '，所以', pick('can', '能不能', '可以', '不能'), '直接算平均，原因是', pick('why', '原因', '總和會太大', '除數是 0，沒辦法除', '清單沒有名稱'), '。程式要先檢查', pick('first', '先檢查什麼', '總和', '平均', '清單的長度'), '。'],
      check: v => v.size !== 0 ? no('size', '空清單裡有幾筆資料？')
        : v.can !== '不能' ? no('can', '平均＝總和 ÷ 筆數。筆數是你剛填的數字時，除得出來嗎？')
          : v.why !== '除數是 0，沒辦法除' ? no('why', '把你填的長度放進「總和 ÷ 筆數」看看。')
            : v.first !== '清單的長度' ? no('first', '要先看哪一個數，才知道清單是不是空的？') : null
    },
    '1150804.html': {
      parts: ['候選清單從', num('a', '原本候選人數', 1, 99), '人變成', num('b', '候選剩下', 0, 99), '人，已選清單從', num('c', '原本已選人數', 0, 99), '人變成', num('d', '已選變成', 0, 99), '人。下一輪抽不到同一個人，因為他', pick('why', '原因', '已經坐下了', '已從候選清單刪除', '座號比較大'), '。'],
      check: v => v.b !== v.a - 1 ? no('b', '抽走一個人並刪除後，候選清單會差幾人？')
        : v.d !== v.c + 1 ? no('d', '抽到的人會加進已選清單，人數會差幾人？')
          : v.why !== '已從候選清單刪除' ? no('why', '下一輪是從哪一份清單抽的？他還在裡面嗎？') : null
    },
    '1150805.html': {
      parts: ['從小排到大。我比較左邊的', num('left', '左邊的數', 0, 999), '和右邊的', num('right', '右邊的數', 0, 999), '。這次', pick('swap', '有沒有交換', '不用', '需要'), '交換，因為左邊', pick('why', '原因', '比較小', '比較大', '和右邊一樣大'), '。比完以後，左邊是', num('low', '比完後的左邊', 0, 999), '，右邊是', num('high', '比完後的右邊', 0, 999), '。'],
      check: v => v.why !== (v.left > v.right ? '比較大' : v.left < v.right ? '比較小' : '和右邊一樣大') ? no('why', '再比一次你填的兩個數，左邊比較大還是比較小？')
        : (v.swap === '需要') !== v.left > v.right ? no('swap', '從小排到大時，小的要在左邊。這兩個數的位置需要換嗎？')
          : v.low !== Math.min(v.left, v.right) ? no('low', '照你判斷的「需要」或「不用」交換，左邊現在是哪個數？')
            : v.high !== Math.max(v.left, v.right) ? no('high', '左邊放好了，右邊就是另一個數。') : null
    },
    '1150806.html': {
      parts: [pick('block', '哪個自訂積木', '洗牌', '逐項對決', '分配裝備', '建立裝備庫'), '積木要先檢查裝備夠不夠。例如庫存', num('stock', '庫存數', 1, 24), '件，每隊需要', num('need', '每隊需求', 1, 12), '件，兩隊一共需要', num('total', '兩隊總需求', 0, 99), '件。這時裝備', pick('enough', '夠不夠', '足夠', '不足'), '，程式會', pick('then', '怎麼處理', '停止分配', '繼續分配'), '。'],
      check: v => v.block !== '分配裝備' ? no('block', '要把裝備分給兩隊的，是哪一個積木？')
        : v.total !== v.need * 2 ? no('total', '每隊的件數，乘上兩隊。')
          : v.enough !== (v.stock >= v.total ? '足夠' : '不足') ? no('enough', '比較庫存和兩隊一共需要的件數。')
            : v.stock >= v.total ? no('stock', '計算正確！題目問的是「裝備不足」，請改成一組不夠分的庫存。')
              : v.then !== '停止分配' ? no('then', '不夠分還繼續，兩隊會拿到一樣多的裝備嗎？') : null
    }
  };
  const mandalaFill = {
    parts: ['要讓每個圖形換一次顏色，換色積木放在', pick('shape', '每個圖形換色', '畫邊的迴圈裡', '畫圖形的迴圈裡', '兩個迴圈的外面'), '。要讓每條邊都換顏色，就放在', pick('edge', '每條邊換色', '兩個迴圈的外面', '畫圖形的迴圈裡', '畫邊的迴圈裡'), '。畫 6 個圖形，每個圖形換一次，一共換', num('times', '換色次數', 0, 99), '次。'],
    check: v => v.shape !== '畫圖形的迴圈裡' ? no('shape', '哪一個迴圈是每跑一圈，就畫好一個圖形？')
      : v.edge !== '畫邊的迴圈裡' ? no('edge', '哪一個迴圈是每跑一圈，就畫好一條邊？')
        : v.times !== 6 ? no('times', '一個圖形換一次，一共有幾個圖形？') : null
  };
  const songFill = {
    parts: ['音符清單記錄', pick('what', '清單記了什麼', '歌曲的名稱', '每個音的高低', '唱歌的人'), '。「第幾個音」一開始是', num('start', '開始是多少', 0, 99), '，每播完一個音就', pick('step', '怎麼變', '減少 1', '變回 1', '增加 1'), '，所以播完第 4 個音後會變成', num('next', '播完第 4 個音後', 0, 99), '。'],
    check: v => v.what !== '每個音的高低' ? no('what', '看看清單裡的數字，數字變大時，聲音有什麼不同？')
      : v.start !== 1 ? no('start', '第一個播的是清單的第幾項？')
        : v.step !== '增加 1' ? no('step', '要輪到下一個音，座號要怎麼變？')
          : v.next !== 5 ? no('next', '播完第 4 個音，接下來要讀第幾項？') : null
  };
  const indexFill = {
    parts: ['這一圈讀第', num('now', '這一圈第幾項', 1, 99), '項。編號', pick('step', '編號怎麼變', '不變', '增加 1', '變回 1'), '後，下一圈就讀第', num('next', '下一圈第幾項', 0, 100), '項。'],
    check: v => v.step !== '增加 1' ? no('step', '要讀到後面一項，編號要怎麼變？')
      : v.next !== v.now + 1 ? no('next', '用你填的這一圈，往後數一項。') : null
  };
  const listFill = {
    parts: ['建立裝備庫時，裝備清單的項目會', pick('build', '建立時', '變少', '變多', '不變'), '。洗牌時，項目數量', pick('count', '洗牌時的數量', '變多', '變少', '不變'), '，', pick('order', '洗牌時的順序', '順序會打亂', '順序不變'), '。取出 6 件給小隊後，裝備清單會少', num('less', '少幾件', 0, 99), '件。'],
    check: v => v.build !== '變多' ? no('build', '建立裝備庫，是把編號一個一個加進清單。')
      : v.count !== '不變' ? no('count', '洗牌會丟掉牌，或多出牌嗎？')
        : v.order !== '順序會打亂' ? no('order', '洗牌前後，同一張牌還在原來的位置嗎？')
          : v.less !== 6 ? no('less', '每取出一件，清單就會少一項。') : null
  };

  const intro = () => ({
    title: '認識任務',
    anchors: ['#learning-guide'],
    todo: '看完今天的任務和繳交項目，就可以開始。'
  });
  const program = step => ({
    title: '積木實作｜自由組裝',
    anchors: ['#block-program'],
    activity: programActivity(),
    ...step,
    hints: [...(step.hints || []), '做到一半卡住，可以按下方工具列的「[[流程圖]]」，確認程式的步驟。']
  });
  const practice = () => ({
    title: '進階挑戰',
    replaces: '換題練習',
    anchors: ['#adaptive-practice'],
    focusTarget: '#adaptive-practice:not([data-round-done]) .adaptive-practice__question, #adaptive-practice[data-round-done] .adaptive-practice__done',
    taskActions: [{ next: () => window.AdaptivePractice?.task() }],
    activity: achieved('#adaptive-practice', '三種題型都要達標，其中至少一題要動手改程式。第一次就答對，那種題型就達標。'),
    todo: '一次做一題，完成三種不同的題型就通過挑戰。題型每次都不一樣，至少有一題要自己修改程式，再按「執行檢查」看結果。',
    checks: ['三種題型都達標，至少一題動手改程式'],
    hints: ['先圈出題目裡[[用顏色標出來的字]]，每一個都和一塊積木有關。', '答錯沒關係，提示會[[一層一層]]出現。改對以後，再做一題同題型的新題，確定自己真的懂了。']
  });
  const exit = () => ({
    title: '離堂任務',
    todo: '先把離堂題的空格填好，按「檢查答案」。通過後，到老師指定的班級平台繳交答案與必交成果，再回來勾選確認。',
    submission: true,
    evidence: guide.evidence,
    checks: [guide.successCriteria || '已依老師說明檢查成果'],
    hints: ['有積木程式時，可按「闖關地圖」回到積木實作，在「更多」裡[[複製試跑紀錄]]，再貼到作業。']
  });
  // 12 課都是同樣的四階段，每一步都必做，也都要通過檢查才能往下。
  // 標準寫在 UNIT_AUTHORING_GUIDE.md，由 tests/lesson-standard.test.cjs 逐課核對。
  const stages = ['探索', '實作', '挑戰', '離堂'];
  const route = middle => {
    const steps = [
      intro(), ...middle.filter(step => !step.challenge),
      ...middle.filter(step => step.challenge), practice(), exit()
    ];
    const isProgram = step => step.anchors?.length === 1 && /^#(.+-)?block-program$/.test(step.anchors[0]);
    const firstProgram = steps.findIndex(isProgram), lastProgram = steps.findLastIndex(isProgram);
    const stageOf = index => index === 0 ? 0 : index < firstProgram ? 1 : index <= lastProgram ? 2 : index < steps.length - 1 ? 3 : 4;
    const plannedStart = steps.findIndex(step => step.secondPeriod);
    const secondPeriod = plannedStart >= 0 ? plannedStart : steps.findIndex(step => step.anchors?.includes('#block-program'));
    return steps.map((step, index) => ({ ...step, period: index < secondPeriod ? 1 : 2, stage: stageOf(index), stageName: stages[stageOf(index) - 1] || '' }));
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
            go('依順序點選步驟', `#${name}-source-container button`, `#${name}-ipo-msg[data-lesson-activity]`),
            answer(`#${name}-ipo-quiz select`, `#${name}-ipo-quiz button`, { label: '選擇配對', retry: '修改配對', when: runs }),
            ...{
              seq: [answer('#seq-a, #seq-b', '[onclick="runSeqCalc()"]', { label: '填寫數字' })],
              sel: [press('[onclick="setNumericExercise(\'sel\')"]', { label: '再產生一題', when: '#sel-trial-progress[data-need-case]', say: '已經測出一種結果。按「再產生一題」換一組成績，測出另一種。' }), answer('#sel-hw, #sel-test, #sel-daily', '[onclick="runSelCalc()"]', { label: '填寫成績', retry: '更換成績，測另一種結果' })],
              rep: [answer('#iter-n', '[onclick="runIterCalc()"]', { label: '填寫 N' })]
            }[name]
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
      activity: programActivity(simulator, false),
      checks,
      hints: ['先找出[[輸入的資料]]，再找[[計算或判斷]]，最後確認[[程式要顯示什麼]]。']
    };
  }


  const routes = {
    '1150701.html': route([
      { title: '積木大考驗', anchors: [{ up: '#route-scratch-diagnostic' }],
        taskActions: [press('#quiz-start-screen button', { label: '開始測驗' }), go('選出正確的積木', '#quiz-question-text')],
        activity: achieved('#quiz-result-screen', '10 題都要答對。答錯可以再選一次。'),
        todo: '按「開始測驗」完成 [[10 題積木診斷]]。答錯就再選一次，答對才會進入下一題。',
        checks: ['10 題都答對，並看完結果', '選一塊積木，寫下何時執行、會改變什麼'],
        hints: ['先看積木顏色：[[黃色是事件]]、[[藍色是動作]]、橘色是控制、紫色是外觀、橘紅色是變數。', '答錯沒關係，[[同一題可以再選]]。分數只是幫你找起點，不影響進入下一步。'] },
      program({ title: '綠旗小程式｜自由組裝', activity: programActivity('#block-program', false),
        todo: '在模擬器排好事件和動作積木，執行後確認角色往前移動。',
        checks: ['執行後角色移動 10 點', '能說出哪塊積木讓程式開始'],
        hints: ['從黃色「[[當綠旗被點擊]]」開始，下面接藍色「[[移動 10 點]]」。'] }),
      { title: '進階挑戰｜資訊使用判斷', replaces: '資訊使用判斷', anchors: ['#curriculum-lab'], secondPeriod: true, challenge: true,
        taskActions: quizActions,
        activity: achieved('#curriculum-lab', '依序完成三個情境，每題答對後才能繼續。'),
        todo: `每次看一個情境，選一個做法後按「${labels.checkJudgment}」。`,
        checks: ['三題都檢查過，並讀完每題的原因'],
        hints: ['想一想：這樣做會不會讓別人知道你的[[真實姓名、帳號或密碼]]？', '網路上的圖片、音樂要[[先確認授權]]；看不出來就改用可使用的素材。'] }
    ]),
    '1150702.html': route([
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
    '1150703.html': route([
      { title: '畫三角形、五邊形與修正', anchors: [{ up: '#route-polygon' }],
        enter: () => window.startPolygonTasks?.(),
        taskActions: [
          press('#poly-task-action'),
          wait('等探測車畫完', '#polygon-simulator[data-task-state="running"]'),
          answer('#poly-n, #poly-angle', '#poly-run', { label: '填入邊數與轉角', retry: '修改邊數與轉角' })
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
          answer('#polygon-rule-triangle, #polygon-rule-pentagon', '#polygon-rule-observe', { label: '填寫總轉角', when: '#polygon-rule:not([data-task-state])' }),
          answer('#polygon-rule-total, #polygon-rule-operation', '#polygon-rule-check', { label: '完成公式', when: '#polygon-rule[data-task-state="formula"]' })
        ],
        activity: achieved('#polygon-rule', '先核對兩組總轉角，再寫出每次轉角的公式。'),
        todo: '先比較兩組試畫的[[總轉角]]。找出共同點後，推算任意邊數的[[每次轉角]]。',
        checks: ['算出兩組總轉角並驗證公式'],
        hints: ['先用[[重複次數 × 每次轉角]]算總轉角，再想想怎麼把總角度平均分給每一條邊。'] },
      program({
        title: '積木實作｜公式與變數',
        startLabel: '用變數寫通用程式',
        todo: '新增「[[邊數]]」和「[[每次轉角]]」。讀入邊數，用剛才的公式算角度，再用同一組積木試畫不同圖形。',
        checks: ['兩種不同邊數都試跑成功', '三角形、五邊形與七邊形的預設測試都通過'],
        hints: ['先讀入[[邊數]]，再把每次轉角設為[[360 ÷ 邊數]]。迴圈每次移動一段並右轉這個角度。'] })
    ]),
    '1150704.html': route([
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
    '1150705.html': route([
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
      { title: '進階挑戰｜曼陀羅換色', replaces: '曼陀羅延伸', anchors: [{ up: '#route-rainbow-mandala' }], challenge: true,
        parts: [
          { title: '彩虹曼陀羅', todo: '播放換色示範，找出每次換色應放在哪一個迴圈裡。' }
        ],
        response: '[[換色積木該放在哪個迴圈]]？放的位置不同，[[會換幾次顏色]]？',
        answerFormat: '每個圖形換一次，放在＿＿；每條邊都換，放在＿＿。',
        fill: mandalaFill,
        todo: '看換色示範，想想把換色放在不同迴圈時會得到什麼結果。',
        checks: ['分得出兩個迴圈各控制什麼'],
        hints: ['N 控制邊數；要讓每個圖形換一次顏色，就把[[換色放在畫圖形的迴圈裡]]。'] },
      program({
        todo: '新增 [[N]] 和 [[X]]。先建立「畫正多邊形」函式與[[邊數參數]]，組好定義，再由主程式重複呼叫。執行兩組設定，觀察圖形怎麼變。',
        checks: ['兩組不同設定的圖形完成', '寫出迴圈或變數如何控制圖形'],
        hints: ['沿用上一課的正多邊形畫法。[[邊數 N]]和[[圖形數 X]]是兩筆可更換的輸入，同一組設定在單次繪圖時固定。'] })
    ]),
    '1150706.html': route([
      { title: '資料分析', anchors: ['#curriculum-lab'],
        taskActions: [
          press('#g7-data-new', { focus: '#g7-data-result', when: '#curriculum-lab:is([data-task-state="retry"],[data-task-state="next"])' }),
          answer('#g7-data-average', '#g7-data-average-check', { label: '算出四組的平均', retry: '修改平均', when: '#curriculum-lab[data-task-state="average"]' }),
          answer('#g7-data-prediction', '#g7-data-run', { label: '比較表格並選答案', when: '#curriculum-lab[data-task-state="predict"]' }),
          answer('#g7-data-query', '#g7-data-search', { label: '選一個測試編號' })
        ],
        activity: achieved('#curriculum-lab', '做完兩題，並算出第 2 題四組的平均。', [
          milestone('#curriculum-lab[data-round-done]', '第 1 題：查一筆資料，選出有效又最省的一組',
            '第 1 步先查一筆資料，第 2 步選出有效且最省的一組，再按「核對預測」。'),
          milestone('#curriculum-lab[data-lesson-activity]', '第 2 題：選出有效又最省的一組，再算[[全部四組]]的平均',
            () => document.querySelector('#curriculum-lab[data-task-state="average"]')
              ? '把四組消耗量加起來，再除以 4，填好後按「核對平均」。'
              : '第 2 題：比較各組資料，選出有效且最省的一組，再按「核對預測」。')
        ]),
        todo: '第 1 題先查一筆資料，再比較各組，選出有效又最省的一組。第 2 題選好後，再算出[[全部四組]]的平均消耗量，寫進紀錄表。',
        checks: ['兩題都選出有效又最省資源的一組', '算出四組的平均消耗量'],
        hints: ['[[先刪掉擋不住的組]]，再從剩下的比消耗量。', '消耗量＝[[圖形數 × 筆跡寬度]]。', '算平均時，擋不住的組也要加進去。'] },
      program({
        todo: '建立「畫防禦網」函式與 [[3 個參數：邊數、圖形數、筆跡寬度]]，組好定義，再由主程式讀值、呼叫及回報。用同一測試點試三組設定，選有效又最省的一組當原組，[[只改一個數字]]重測，最後按「比對檢查」並複製試跑紀錄。',
        checks: ['作品能一鍵啟動', '三組測試表完成，並修正重測一次', '能用 60 秒說明作品'],
        hints: ['先設定參數，再繪圖，最後用[[同一個測試點]]比較各組結果。', '選原組時，[[先排除擋不住的]]，再比消耗量。'] })
    ]),
    '1150801.html': route([
      { title: '清單操作任務', anchors: ['#route-list-missions'],
        taskActions: [
          press('#route-list-missions [data-list-next]'),
          wait('看完示範', '#route-list-missions [data-demo-playing]'),
          press('#route-list-missions .list-demo__controls button'),
          answer('#list-predict-item, #list-predict-length', '#route-list-missions form [type="submit"]'),
          go('把清單改成和目標相同', '#route-list-missions .list-goal h2')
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
          answer('#g8-search-prediction', '#g8-search-step', { label: '先預測比較到第幾項' }),
          answer('#g8-search-reason', '#g8-search-stop', { label: '選擇停止原因', retry: '修改停止原因' }),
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
    ]),
    '1150802.html': route([
      { title: '讀懂清單點播', anchors: ['#melody-index-check', { up: '#route-song-library' }, { up: '#song-title' }],
        parts: [
          { title: '讀懂音符程式', todo: '對照上方的〈小星星〉範例。第 1 題填[[起始位置]]，第 2 題依[[本題播完的音符數]]填下一個位置。',
            nextLabel: '開始播放',
            activity: achieved('#melody-index-check', '在第 1、2 題各填一個項次，再按「檢查兩題答案」。'),
            taskActions: [answer('#melody-index-first, #melody-index-after', '#melody-index-verify')] },
          { title: '播放清單並記錄音符', todo: '選一首曲目，按「依序播放清單」，記下依序亮起的[[前四個音]]。', anchorCount: 2,
            taskActions: [wait('聽完這首曲子', '#btn-stop:not(.hidden)'), press('#btn-play', { when: '#song-title:not([data-lesson-activity])' })] }
        ],
        activity: achieved('#song-title', '按「依序播放清單」，等一首曲目播完。'),
        response: '[[音符清單記了什麼]]？變數「第幾個音」[[開始是多少]]，[[每播完一個音又怎麼變]]？',
        answerFormat: '音符清單記錄＿＿。程式先讀第＿＿項；每播完一個音，讀取位置就＿＿。',
        fill: songFill,
        todo: '播放一首曲目時，對照積木與清單亮起的位置。記下前四個音，再寫出「第幾個音」怎麼變。',
        checks: ['完整播放一首，按順序記下前四個音', '說得出「第幾個音」怎麼決定讀哪一項'],
        hints: ['「[[第幾個音 改變 1]]」讓下一圈讀下一項。'] },
      program({
        todo: '排好積木，按「執行本組」播放短旋律。改掉[[第 3 個音]]再執行一次，比較差異，最後按「比對檢查」。',
        checks: ['短旋律能依序播放', '改動一項後，說得出聽到的差異', '寫好索引對照表（第幾項＝哪個音）'],
        hints: ['第一項的索引是 1。改第 3 個音時，[[記下原本和改後的數值]]。'] }),
      { title: '進階挑戰｜錄音與素材判斷', replaces: '錄音與素材判斷', anchors: ['#curriculum-lab'], challenge: true,
        taskActions: quizActions,
        activity: achieved('#curriculum-lab', '依序完成兩個情境，每題答對後才能繼續。'),
        todo: `每個情境選一個做法，按「${labels.checkJudgment}」。`,
        checks: ['每題都檢查過，並讀完原因'],
        hints: ['分享錄音前想一想：裡面有沒有[[別人的聲音或個資]]？', '現成的旋律或音檔要[[先確認授權]]。'] }
    ]),
    '1150803.html': route([
      { title: '暖身：變數累加', anchors: [{ up: '#route-accumulator-warmup' }],
        focusTarget: '#accumulator-warmup:is([data-task-state="answer"], [data-task-state="verify"]) #warmup-question, #accumulator-warmup:is([data-task-state="run"], [data-task-state="complete"]) #warm-results-heading',
        taskActions: [
          press('#btn-warm-next', { focus: '#warm-results-heading', when: '#accumulator-warmup[data-task-state="run"]' }),
          answer('#accumulator-warmup [id^="q-blank-"]', '#btn-warm-verify')
        ],
        activity: achieved('#btn-warm-next', '把五個空格選對，再按「執行下一圈」完成五圈。', [
          milestone('#accumulator-warmup:is([data-task-state="run"], [data-task-state="complete"])', '五個空格通過驗證', '填好五個空格，再按「驗證邏輯」。'),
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
            '按「測試單筆資料」，再執行到顯示平均。'),
          milestone('#sim-btn-next[data-lesson-cases~="empty"]', '執行空清單並看到無法求平均的提示',
            '按「測試空清單」，再執行一次。')
        ]),
        todo: '按「讀取並加總」一次跑一圈，追蹤「目前項目、累計總和、已處理筆數」；再依序按「測試單筆資料」和「測試空清單」。',
        checks: ['多筆資料追蹤到最後', '測過只有一筆的資料', '測過空清單，知道為什麼不能直接算平均'],
        hints: ['[[總和＝總和＋這一項]]。', '[[空清單有 0 筆]]，除以 0 沒有意義，要先判斷。'] },
      { title: '從計算到程式', anchors: [{ up: '#route-accumulator-loop' }],
        taskActions: [press('#btn-reveal-pattern', { when: '#btn-reveal-pattern:not([data-lesson-activity])' })],
        activity: achieved('#btn-reveal-pattern', '先按「找出重複的步驟」，看到索引的改寫。'),
        response: '要讓程式下一圈讀取下一項，[[「編號」該怎麼變]]？',
        answerFormat: '這一圈讀第＿＿項。編號＿＿後，下一圈就讀第＿＿項。',
        fill: indexFill,
        todo: '按「找出重複的步驟」，看具體的計算怎麼改寫成用「編號」變數的迴圈。',
        checks: ['說得出「第 1 項、第 2 項…」怎麼改寫成「第 編號 項」'],
        hints: ['找出[[每一行哪個數字在變]]，那個數字就適合變成變數。'] },
      program({ title: '總和與平均｜自由組裝',
        todo: '排好積木後，把[[多筆、單筆、空清單]]各選一次，分別按「執行本組」看逐筆累計。三組都有紀錄後，再按「比對檢查」。',
        checks: ['總和與平均正確', '單筆資料結果正確', '空清單時程式不會出錯（有先判斷）'],
        hints: ['算平均前先判斷「[[清單的長度 ＝ 0]]」，成立就說明沒有資料並停止程式。'] })
    ]),
    '1150804.html': route([
      { title: '抽籤模擬器', anchors: [{ up: '#route-draw-simulator' }],
        taskActions: [
          answer('#draw-delete-position', 'form:has(#draw-delete-position) [type="submit"]', { label: '填寫抽中座號的項次', retry: '修改項次' }),
          wait('等清單跑完', '#btn-create-data:disabled'),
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
        checks: ['抽完 4 輪，且每輪都驗證過清單項次', '看得出座號和項次的差別，也核對了兩份清單的人數'],
        hints: ['抽到的人[[如果不刪掉]]，下一次可能又被抽到。'] },
      program({
        todo: draw.practice,
        checks: [drawLesson.successCriteria],
        hints: ['隨機範圍要用「[[1 到 清單的長度]]」，不要寫死 30。'] })
    ]),
    '1150805.html': route([
      { title: '洗牌與排序挑戰', anchors: ['#curriculum-lab'],
        todo: '先判斷洗牌結果，再動手寫洗牌程式，最後練習相鄰比較排序。',
        parts: [
          { title: '洗牌示範：核對每張牌', todo: '看示範如何移走一張牌，再找出保留原牌堆每張牌的結果。',
            taskActions: [answer('#g8-shuffle-choice', '#g8-shuffle-check', { label: '選出保留每張牌的結果' })],
            activity: achieved('#curriculum-lab', '請先選出保留每張牌的洗牌結果。'), nextLabel: '開始洗牌實作',
            reviewNextLabel: '重做洗牌實作' },
          { title: '洗牌實作：自由組裝', anchors: ['#shuffle-block-program'],
            todo: '排好積木，每輪[[抽一張牌]]、[[放進新牌堆]]，再[[從原牌堆刪除]]。執行一組，再按「比對檢查」，最後複製洗牌紀錄。',
            activity: programActivity('#shuffle-block-program'),
            nextLabel: '開始相鄰比較' },
          { title: '排序練習：比較相鄰兩項', anchors: ['#sorting-lab'], resume: true,
            taskActions: [answer('#g8-sort-stop', '#g8-sort-check', { label: '選擇何時停止' }), go('判斷要不要交換', '#g8-sort-question')],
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
    '1150806.html': route([
      { title: '觀察對決的分工', anchors: [{ up: '#route-duel-simulator' }, { up: '#route-duel-program' }],
        parts: [
          { title: '執行一次對決', todo: '完成整備和對決，觀察結算時兩隊各有哪些裝備。',
            taskActions: [
              wait('看清單怎麼變', '#prep-modal-overlay:not(.hidden) #prep-modal-btn:disabled'),
              press('#prep-modal-overlay:not(.hidden) #prep-modal-btn'),
              ...['#btn-sim-battle', '#btn-sim-enemy', '#btn-sim-prep'].map(target => press(target)),
              wait('看完對決', '#arena-status:not([data-lesson-activity])')
            ],
            activity: achieved('#arena-status', '先完成一次對決，看到戰鬥結算。') },
          { title: '讀懂對決的清單分工', todo: '閱讀程式，找出建立、洗牌與分配各自改動了哪份清單。' }
        ],
        activity: achieved('#arena-status', '完成整備、遭遇敵軍與對決，看到戰鬥結算。'),
        response: '[[建立、洗牌與提取]]，這三段[[各對清單做了什麼]]？',
        answerFormat: '建立裝備庫時，＿＿清單會＿＿。洗牌時，＿＿清單會＿＿。分配裝備時，兩隊的清單會＿＿。',
        fill: listFill,
        todo: '執行一次對決。看完後對照程式，找出建立、洗牌與分配各自改動了哪份清單。',
        checks: ['看到一次戰鬥結算', '說得出三段程式各自的工作'],
        hints: ['先找出[[每一段用到哪一個清單]]。'] },
      { title: '進階挑戰｜避免抽到重複裝備', replaces: '避免抽到重複裝備', anchors: [{ up: '#route-unique-equipment' }], challenge: true,
        taskActions: [press('#quiz-start-screen button'), answer('#quiz-questions-container input', '[onclick="checkSecretQuiz()"]')],
        activity: achieved('#secret-content-screen', '三題都選好答案，再按「檢查三題答案」。三題都答對就通過。'),
        todo: '做完練習題，看看程式怎麼避免抽到同一件裝備。',
        checks: ['答對練習題並看過程式範例'],
        hints: ['看完後，用自己的話說說程式[[怎麼避免抽到一樣的裝備]]。'] },
      program({
        todo: '建立 [[4 個自訂積木]]，組裝各自的[[函式定義]]，再用[[主程式]]依分工呼叫。測「足夠有剩」「數量不足」「剛好分完」，再選一組當原組，[[只改一個數字]]重測。',
        checks: ['四個自訂積木能運作，清單流程圖標出各積木的分工', '數量不足就停止；分配成功時，檢查兩隊沒有重複裝備，並記下剩餘數量', '記下修正後的重測結果'],
        hints: ['分配前確認[[庫存至少是每隊需求的兩倍]]。'] })
    ])
  };
  for (const [entry, steps] of Object.entries(routes)) {
    const [response, answerFormat] = exitAnswers[entry];
    Object.assign(steps.at(-1), { response, answerFormat, fill: exitFills[entry], aiReview: entry });
  }

  const next = guide.next ? { href: guide.next, label: '前往下一單元' } : null;
  const teacherFinish = guide.overview ? { href: guide.overview, label: '回到課程總覽' } : null;
  // 不屬於四階段的補充內容。學生路線不顯示，讓每課的起點與流程都相同。
  const teacherOnly = {
    '1150706.html': [{ up: '#defense-briefing-title' }],
    '1150801.html': ['#route-lesson-objectives'],
    '1150802.html': ['#route-lesson-objectives', { up: '#route-audio-comparison' }],
    '1150803.html': ['#route-lesson-objectives', '#route-lesson-key-points'],
    '1150804.html': ['#route-lesson-key-points'],
    '1150805.html': ['#route-lesson-objectives', '#route-lesson-key-points'],
    '1150806.html': ['#route-lesson-objectives', '#route-lesson-key-points', '#curriculum-lab']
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
    steps: routes[page], teacherOnly: teacherOnly[page], program: window.BlockProgramTasks?.[page], freeAssembly: true, extraPrograms, next, teacherFinish
  });
})();

// 受限版 mini Scratch：拖曳與吸附交給 Blockly，執行、比對與紀錄沿用 block-program.js。
(() => {
  'use strict';

  /* ========== 一、每一課的積木 ==========
     標籤語法
       (名稱|預設值|正解)  圓形空格：可打數字，也可放變數積木。正解有多種寫法時用 / 分開；=鍵 代表取自目前的測試資料。
       <名稱|預設值|正解>  六角形空格：放條件。正解與預設值可以是算式，運算符號前後要空一格，□ 代表留給學生填。
       [名稱|正解]         變數選單。
     沒有寫 run、control 或 args 的積木，沿用 block-program-tasks.js 的執行方式。 */
  const listOf = values => values?.join('、') || '空清單';
  const requireState = (value, message) => { if (value === undefined) throw new Error(message); return value; };
  // 和 Scratch 一樣：角色一開始就在舞台上，沒下筆也能移動，只是不會留下線。
  const placeOf = state => state.points?.at(-1) || state.pos || [0, 0];
  const walk = (state, length) => {
    const [x, y] = placeOf(state), heading = state.heading || 0;
    const next = [x + length * Math.cos(heading), y + length * Math.sin(heading)];
    if (state.points) state.points.push(next);
    else state.pos = next;
  };
  const spin = (state, angle) => { state.heading = (state.heading || 0) + angle * Math.PI / 180; };
  const penDown = label => ({ label, run(state) { state.points = [placeOf(state)]; state.heading ??= 0; } });
  const isClosed = points => Boolean(points?.length > 2 && Math.hypot(...points.at(-1)) < 0.001);
  const roundLimit = 200;
  const times = (value) => {
    const count = Math.round(value);
    if (count < 0) throw new Error('重複次數不能是負數。');
    if (count > roundLimit) throw new Error(`重複次數太多了，請用 ${roundLimit} 以內的數。`);
    return count;
  };
  const repeat = (state, count, body) => { for (let index = 0; index < count && !state.stopped; index++) body(index); };
  const finite = value => {
    if (typeof value === 'number' && !(Math.abs(value) <= 1e12)) throw new Error('數字變得太大，算不下去了。檢查有沒有一直乘或一直加。');
    return value;
  };
  const divide = (top, bottom) => {
    if (bottom === 0) throw new Error('不能除以 0。檢查「÷」右邊的值。');
    return top / bottom;
  };

  // 常用積木
  const read = (key, label, name, target = name) => ({
    label: `${label}，存入 [V|${target}]`, ask: { V: '讀到的數[[要存進哪個變數]]？' },
    run(state, io) {
      const value = state.input[key];
      if (!Number.isFinite(value)) throw new Error(`請輸入「${name}」的數值。`);
      io.set('V', value);
      (state.inputReads ??= []).push({ label: name, value });
    }
  });
  const setTo = (name, answer = '0', initial = '0', ask = '還沒開始之前，[[應該是多少]]？') => ({
    label: `變數 [V|${name}] 設為 (VALUE|${initial}|${answer})`, ask: { V: '[[要設定的是哪個變數]]？', VALUE: ask },
    run(state, io) { io.set('V', io.get('VALUE')); }
  });
  const changeBy = (name, answer = '1', ask = '[[每一輪要多多少]]？', prefix = '變數 ') => ({
    label: `${prefix}[V|${name}] 改變 (VALUE|1|${answer})`, ask: { V: '[[每一輪要更新哪個變數]]？', VALUE: ask },
    run(state, io) { io.set('V', io.current('V') + io.get('VALUE')); }
  });
  const loop = (answer, ask, end) => ({
    label: `重複 (COUNT|10|${answer}) 次`, ask: { COUNT: ask },
    control(state, body, io) { repeat(state, times(io.get('COUNT')), body); end?.(state); }
  });
  // 只看形狀不看大小：移動點數改成別的正數，一樣算對。
  const side = () => ({
    label: '移動 (STEP|35|35) 點', ask: { STEP: '每一邊要走多長？[[填大於 0 的數就可以]]，畫大畫小都算對。' }, free: ['STEP'],
    run(state, io) {
      const step = io.get('STEP');
      if (step === 0) throw new Error('移動 0 點畫不出線。換一個大於 0 的數。');
      state.unit = Math.abs(step);
      walk(state, step);
    }
  });
  const turnBy = (answer, ask) => ({
    label: `右轉 ↻ (DEG|15|${answer}) 度`, ask: { DEG: ask }, run(state, io) { spin(state, io.get('DEG')); }
  });
  const turnShare = (answer, ask) => ({
    label: `右轉 ↻ (A|360|360) ÷ (B||${answer}) 度`, ask: { A: '[[轉一整圈是幾度]]？', B: ask },
    run(state, io) { spin(state, divide(io.get('A'), io.get('B'))); }
  });
  const drawnText = state => {
    if (state.points) state.text = `走了 ${state.points.length - 1} 條邊｜圖形${isClosed(state.points) ? '閉合' : '未閉合'}`;
  };
  const sumOf = (name, item, record) => ({
    label: `變數 [V|${name}] 設為 (A||${name}/${item}) ＋ (B||${name}/${item})`,
    ask: { V: '加起來的結果[[要存回哪個變數]]？', A: '每一輪[[要把哪兩個值加起來]]？', B: '每一輪[[要把哪兩個值加起來]]？' },
    pair: ['A', 'B'],
    run(state, io) {
      const before = io.peek('V') ?? 0;
      io.set('V', io.get('A') + io.get('B'));
      (state.adds ??= []).push({ label: String(state.number ?? ''), value: io.peek('V') - before });
      record(state);
    }
  });
  // 上一版把條件和算式寫死在積木裡；舊草稿用 upgrade 轉成現在的算式。
  const joined = (name, sign) => old => ({ [name]: old.A === undefined ? undefined : { op: sign, A: old.A, B: old.B } });
  const resultBranch = (name, limit, key) => ({
    label: `如果 <COND||${name} ≥ ${limit}> 那麼`, ask: { COND: `從「運算」拖六角形積木進來，比較「${name}」和 ${limit}。[[剛好等於 ${limit} 時，算哪一邊]]？`, 'COND+': `比較「${name}」和 ${limit}。[[剛好等於 ${limit} 時，算哪一邊]]？` },
    upgrade: joined('COND', '≥'),
    run(state, io, choices, task) {
      const [then, otherwise] = choices || [];
      if (!then || !otherwise) throw new Error('請在「那麼」和「否則」各放入一塊設定結果的積木。');
      state[key] = task.branch.outcomes[io.test('COND') ? then : otherwise];
    }
  });
  // 隨機抽一項、加到新清單、從舊清單刪除（抽籤與洗牌共用）。
  const slotIndex = { get: state => state.index === undefined ? undefined : state.index + 1, set: (state, value) => { state.index = value - 1; } };
  const itemAt = (items, position, name) => {
    if (!items) throw new Error(`還沒有「${name}」。請先放「建立」的積木。`);
    if (!Number.isInteger(position) || position < 1 || position > items.length) throw new Error(`「${name}」有 ${items.length} 項，沒有第 ${position} 項。檢查隨機取數的範圍。`);
    return items[position - 1];
  };
  const drawing = (from, to, key, target) => ({
    pick: {
      label: `變數 [V|項次] 設為 隨機取數 (A|1|1) 到 (B|10|${from}的長度)`,
      ask: { V: '抽到第幾項，[[要存進哪個變數]]？', A: '[[清單從第幾項開始]]？', B: `「${from}」會愈來愈短，[[最後一項是第幾項]]？` },
      run(state, io) {
        if (!state[key]) throw new Error(`還沒有「${from}」。請先放「建立」的積木。`);
        if (!state[key].length) throw new Error(`「${from}」已經空了。`);
        const [low, high] = [io.get('A'), io.get('B')].map(Math.round);
        if (low !== 1 || high !== state[key].length) state.unfair = true;
        const drawn = Math.min(low, high) + Math.floor(Math.random() * (Math.abs(high - low) + 1));
        io.set('V', drawn);
        state.focus = drawn - 1;
      }
    },
    add: {
      label: `添加 ${from} 的第 (I||項次) 項 到 ${to}`, ask: { I: '剛才抽到第幾項？那個數[[存在哪個變數裡]]？' },
      run(state, io) {
        const position = io.get('I'), item = itemAt(state[key], position, from);
        state[target].push(item);
        state.added = position;
      }
    },
    remove: {
      label: `刪除 ${from} 的第 (I||項次) 項`, ask: { I: '要刪掉剛才抽到的那一項。那個數[[存在哪個變數裡]]？' }
    }
  });
  const fairDraw = state => {
    if (state.unfair) state.text = '隨機取數的範圍不對，有的項目抽不到。範圍要從 1 到清單的長度。';
    else if (state.mismatched) state.text = '刪除的不是剛才放進新牌堆的那一張。兩塊積木要用同一個項次。';
    return !state.unfair && !state.mismatched;
  };
  const length = (key, name) => ({ kind: 'list', read: state => requireState(state[key], `還沒有「${name}」。請先放「建立」的積木。`).length });
  const given = key => ({ kind: 'input', read: state => state.input[key] });
  const parameter = (key, name) => ({ kind: 'custom', read: state => requireState(state.arguments?.[key], `「參數 ${name}」只能用在函式的定義裡。`) });
  const call = (label, ask) => ({ label, ask, args: true });

  const lessons = {
    'seq-block-program': {
      vars: { A: 'a', B: 'b', 平均數: 'mean' },
      blocks: {
        readA: read('a', '讀取第一個數', 'A'), readB: read('b', '讀取第二個數', 'B'),
        calculate: {
          label: '變數 [V|平均數] 設為（ (A||A/B) ＋ (B||A/B) ）÷ (C|2|2)', pair: ['A', 'B'],
          ask: { V: '算出的答案[[要存進哪個變數]]？', A: '[[要把哪兩個數加起來]]？', B: '[[要把哪兩個數加起來]]？', C: '[[一共有幾個數]]？' },
          run(state, io) { io.set('V', divide(io.get('A') + io.get('B'), io.get('C'))); }
        },
        report: { label: '說出 (T||平均數)', ask: { T: '[[要說出哪個變數]]？' }, run(state, io) { state.text = `平均數是 ${io.get('T')}`; } }
      }
    },
    'sel-block-program': {
      cases: [{ name: '59.6 分', values: { hw: 50, test: 60, daily: 78 } }, { name: '90 分', values: { hw: 90, test: 95, daily: 80 } }],
      vars: { 作業: 'hw', 測驗: 'test', 平時: 'daily', 總分: 'score' },
      blocks: {
        readHomework: read('hw', '讀取作業成績', '作業'), readTest: read('test', '讀取測驗成績', '測驗'), readDaily: read('daily', '讀取平時成績', '平時'),
        calculate: {
          label: '變數 [V|總分] 設為 (A||作業/測驗) × 0.4 ＋ (B||作業/測驗) × 0.4 ＋ (C||平時) × 0.2', pair: ['A', 'B'],
          ask: { V: '算出的分數[[要存進哪個變數]]？', A: '[[哪兩項成績各占 0.4]]？', B: '[[哪兩項成績各占 0.4]]？', C: '[[哪一項成績占 0.2]]？' },
          run(state, io) { io.set('V', (io.get('A') * 2 + io.get('B') * 2 + io.get('C')) / 5); }
        },
        choose: resultBranch('總分', 60, 'outcome'),
        report: {
          label: '說出 總分和結果',
          run(state) {
            if (!state.outcome) throw new Error('請先判斷結果，再顯示總分和是否及格。');
            state.text = `總分 ${state.score ?? '？'}｜${state.outcome}`;
          }
        }
      }
    },
    'rep-block-program': {
      vars: { N: 'n', 數字: 'number', 總和: 'total' },
      blocks: {
        readN: read('n', '讀取輸入值', 'N'),
        resetNumber: setTo('數字'), resetTotal: setTo('總和'),
        addNumbers: loop('N', '要從 1 加到輸入的數，每次加一個。輸入的數[[存在哪個變數裡]]？'),
        increment: changeBy('數字', '1', '1、2、3……[[每次多多少]]？'),
        accumulate: sumOf('總和', '數字', state => state.rows.push([state.number ?? '—', state.total ?? '—'])),
        report: {
          label: '說出 (T||總和)', ask: { T: '[[要說出哪個變數]]？' },
          run(state, io) {
            state.text = `1 加到 ${requireState(state.n, '還不知道要加到多少。請先放「讀取輸入值，存入 N」。')} 的總和是 ${io.get('T')}`;
          }
        }
      }
    },
    'shuffle-block-program': {
      vars: { 項次: slotIndex }, reads: { 原牌堆的長度: length('source', '原牌堆') }, pass: fairDraw,
      blocks: {
        setup: { label: '建立 原牌堆，清空 新牌堆' },
        repeatBlock: loop('原牌堆的長度/4', '每張牌都要移一次。[[原牌堆有幾張]]？'),
        ...drawing('原牌堆', '新牌堆', 'source', 'shuffled')
      }
    },
    'polygon-fixed-block-program': {
      blocks: {
        pen: penDown('筆跡全部清除並下筆'),
        draw: {
          label: '重複 (COUNT|10|=edges) 次', ask: { COUNT: '[[這個圖形有幾條邊]]？' },
          control(state, body, io) { repeat(state, times(io.get('COUNT')), body); drawnText(state); }
        },
        side: side(),
        corner: {
          label: '右轉 ↻ (DEG|15|=angle) 度', ask: { DEG: '整個圖形要轉一圈 360 度。[[畫完一條邊要轉幾度]]？' },
          run(state, io) { state.angle = io.get('DEG'); spin(state, state.angle); }
        }
      }
    },
    '1150701.html': {
      view: [-15, -30, 115, 30],
      blocks: {
        flag: { label: '當 ⚑ 被點擊' },
        move: {
          label: '移動 (STEP|10|10) 點', ask: { STEP: '任務要角色[[移動幾點]]？' },
          run(state, io) {
            if (!state.points) throw new Error('程式還不知道什麼時候開始。請先放黃色的「當綠旗被點擊」，再接「移動 10 點」。');
            walk(state, io.get('STEP'));
            state.rows.push([state.points.at(-1)[0]]);
          }
        }
      }
    },
    '1150702.html': {
      cases: [{ name: '從 1 加到 4', values: { n: 4 } }, { name: '從 1 加到 7', values: { n: 7 } }],
      vars: { N: 'n', 數字: 'number', 總和: 'total', 平均: 'mean' },
      blocks: {
        readN: read('n', '讀取輸入值', 'N'),
        reset: {
          label: '變數 [V|數字/總和] 和 [W|數字/總和] 都設為 (VALUE|0|0)', pair: ['V', 'W'], first: { W: '總和' },
          ask: { V: '[[哪兩個變數要從頭開始算]]？', W: '[[哪兩個變數要從頭開始算]]？', VALUE: '還沒開始加之前，[[應該是多少]]？' },
          run(state, io) { const value = io.get('VALUE'); io.set('V', value); io.set('W', value); }
        },
        loop: loop('N', '要從 1 加到輸入的數，每次加一個。輸入的數[[存在哪個變數裡]]？'),
        increment: changeBy('數字', '1', '1、2、3……[[每次多多少]]？'),
        accumulate: sumOf('總和', '數字', state => state.rows.push([state.number ?? '—', state.total ?? '—'])),
        calculate: {
          label: '變數 [V|平均] 設為 (A||總和) ÷ (B||N)', ask: { V: '除出來的答案[[要存進哪個變數]]？', A: '[[平均是什麼除以什麼]]？', B: '[[平均是什麼除以什麼]]？' },
          run(state, io) { io.set('V', divide(io.get('A'), io.get('B'))); }
        },
        branch: resultBranch('平均', 3, 'branch'),
        report: {
          label: '說出 總和、平均與達標結果',
          run(state) {
            if (!state.branch) throw new Error('請先比較平均與門檻，再顯示結果。');
            const say = value => value === undefined ? '？' : value;
            state.text = `1 加到 ${say(state.n)} 的總和 ${say(state.total)}｜平均 ${say(state.mean)}｜${state.branch}`;
          }
        }
      }
    },
    '1150703.html': {
      vars: { 邊數: 'edges', 每次轉角: 'angle' },
      blocks: {
        readEdges: read('edges', '讀取邊數', '邊數'),
        calculateAngle: {
          label: '變數 [V|每次轉角] 設為 (A|360|360) ÷ (B||邊數)', ask: { V: '算出的角度[[要存進哪個變數]]？', A: '[[轉一整圈是幾度]]？', B: '一整圈[[要平均分給幾個角]]？' },
          run(state, io) { io.set('V', divide(io.get('A'), io.get('B'))); }
        },
        pen: penDown('筆跡全部清除並下筆'),
        draw: loop('邊數', '有幾條邊就畫幾次。邊數[[存在哪個變數裡]]？', state => {
          if (!state.points) return;
          const angle = state.angle === undefined ? '尚未算出轉角' : `每次轉角 ${Number(state.angle.toFixed(3))}°`;
          state.text = `走了 ${state.points.length - 1} 條邊｜${angle}｜圖形${isClosed(state.points) ? '閉合' : '未閉合'}`;
        }),
        side: side(),
        corner: turnBy('每次轉角', '每畫完一條邊就轉一次。轉的角度[[存在哪個變數裡]]？')
      }
    },
    '1150704.html': {
      zero: true, // 變數沒有先設定時，和 Scratch 一樣從 0 開始，讓學生可以先放幾塊試試看。
      vars: { 長度: 'length' }, reads: { 初始長度: given('start'), 每次增加: given('growth') },
      blocks: {
        pen: penDown('清除筆跡並下筆'),
        start: setTo('長度', '初始長度', '0', '還沒畫第一段之前，長度[[從哪個輸入值開始]]？'),
        repeatBlock: loop('8', '這個螺旋一共有 8 段，一次畫一段。[[要重複幾次]]？'),
        update: changeBy('長度', '每次增加', '每一段都比前一段長一點。多的長度[[是哪個輸入值]]？'),
        draw: {
          label: '移動 (STEP|10|長度) 點', ask: { STEP: '每一段的長度都不同，不能只打數字。[[該放哪個變數]]？' },
          run(state, io) { const step = io.get('STEP'); walk(state, step); state.rows.push([state.rows.length + 1, step]); }
        },
        corner: turnBy('90', '方形螺旋的[[每個角是幾度]]？')
      }
    },
    '1150705.html': {
      vars: { N: 'edges', X: 'copies' }, reads: { '參數 邊數': parameter('edges', '邊數') },
      blocks: {
        readEdges: read('edges', '讀取邊數', '邊數', 'N'), readCopies: read('copies', '讀取圖形數', '圖形數', 'X'),
        pen: penDown('筆跡全部清除並下筆'),
        draw: loop('X', '要畫幾個圖形就重複幾次。圖形數[[存在哪個變數裡]]？', state => { if (state.points) state.text = `共畫出 ${state.points.length - 1} 段線。`; }),
        single: call('呼叫 畫正多邊形 (edges||N)', { edges: '要把邊數傳進函式。邊數[[存在哪個變數裡]]？' }),
        nextShape: turnShare('X', '一整圈[[要平均分給幾個圖形]]？'),
        polygonRepeat: loop('參數 邊數', '函式要用傳進來的邊數。[[該放哪個參數]]？'),
        polygonSide: side(),
        polygonTurn: turnShare('參數 邊數', '一整圈要平均分給幾個角？[[用傳進來的參數]]。')
      }
    },
    '1150706.html': {
      vars: { 邊數: 'edges', 圖形數: 'copies', 筆跡寬度: 'widthValue' }, // 變數和畫筆真正的粗細（state.width）分開存。
      reads: { '參數 邊數': parameter('edges', '邊數'), '參數 圖形數': parameter('copies', '圖形數'), '參數 筆跡寬度': parameter('width', '筆跡寬度') },
      blocks: {
        readEdges: read('edges', '讀取邊數', '邊數'), readCopies: read('copies', '讀取圖形數', '圖形數'), readWidth: read('width', '讀取筆跡寬度', '筆跡寬度'),
        draw: call('呼叫 畫防禦網 邊數 (edges||邊數) 圖形數 (copies||圖形數) 寬度 (width||筆跡寬度)',
          { edges: '這一格要傳入[[邊數]]。', copies: '這一格要傳入[[圖形數]]。', width: '這一格要傳入[[筆跡寬度]]。' }),
        report: {
          label: '說出 防禦結果與消耗量',
          run(state, io, choices, task, legacy) {
            state.width ??= 1; // 沒有設定時，畫筆寬度是 1。
            const { copies } = state;
            state.copies ??= 0;
            legacy(state);
            if (copies === undefined) { delete state.copies; state.text = state.text.replace(/消耗量 .*/, '消耗量 ？（還沒有圖形數）'); }
          }
        },
        preparePen: penDown('筆跡全部清除並下筆'),
        setPenWidth: { label: '筆跡寬度設為 (W|1|參數 筆跡寬度)', ask: { W: '筆跡要多寬？[[用傳進來的參數]]。' }, run(state, io) { state.width = io.get('W'); } },
        repeatShapes: loop('參數 圖形數', '外層要畫幾個圖形？[[用傳進來的參數]]。'),
        repeatEdges: loop('參數 邊數', '內層要畫幾條邊？[[用傳進來的參數]]。'),
        defenseSide: { label: '移動 (STEP|35|35) 點', ask: { STEP: '本題每一邊[[固定走 35 點]]。' }, run(state, io) { walk(state, io.get('STEP')); } },
        defenseTurn: turnShare('參數 邊數', '畫一個圖形時，一整圈[[要平均分給幾個角]]？'),
        defenseRotate: turnShare('參數 圖形數', '換下一個圖形時，一整圈[[要平均分給幾個圖形]]？')
      }
    },
    '1150801.html': {
      vars: { 位置: 'index' }, reads: { 找到的位置: { kind: 'list', read: state => state.found || 0 }, 清單的長度: { kind: 'list', read: state => state.input.data.length } },
      blocks: {
        start: setTo('位置', '1', '0', '要從清單的[[第幾項開始找]]？'),
        compare: {
          label: '重複直到 <COND||找到的位置 ＞ 0 或 位置 ＞ 清單的長度>',
          ask: { COND: '有兩種情況要停。先從「運算」[[把「或」拖進來]]，它已經寫好「整份比完」。',
            'COND+': '「或」還空一格，放六角形積木寫出[[「已經找到」的條件]]。沒找到時，「找到的位置」是 0。',
            'COND!': '「或」的兩邊各寫一種要停的情況：[[整份比完、已經找到]]。還沒找到時，「找到的位置」是 0。' },
          control(state, body, io) {
            for (let round = 0; !state.stopped && !io.test('COND'); round++) {
              if (round >= 30) throw new Error('條件一直沒有成立，程式停不下來。檢查「重複直到」的條件，還有位置有沒有往後移。');
              body();
            }
          }
        },
        inspect: {
          label: '比對 清單 的第 (I||位置) 項', ask: { I: '現在要看第幾項？那個數[[存在哪個變數裡]]？' },
          run(state, io) {
            const position = io.get('I'), value = state.input.data[position - 1];
            state.rows.push([position, value ?? '超出清單']);
            if (value === state.input.target) state.found = position;
          }
        },
        forward: changeBy('位置', '1', '要看下一項，[[位置該多多少]]？'),
        report: {
          label: '說出 找到的位置或找不到',
          run(state) {
            if (!state.rows.length) throw new Error('先執行逐項比對。');
            const complete = state.input.data.every((_, index) => state.rows.some(([position]) => position === index + 1));
            state.text = state.found ? `找到，位置是第 ${state.found} 項。` : complete ? '全部比完，找不到。' : '還沒有整份比完，目前沒找到。';
          }
        }
      }
    },
    '1150802.html': {
      vars: { 索引: 'index' }, reads: { 音符清單的長度: length('melody', '音符清單') },
      blocks: {
        notes: {
          label: '建立 音符清單，變數 [V|索引] 設為 (VALUE|0|1)', ask: { V: '[[要用哪個變數]]記住唱到第幾個音？', VALUE: '[[第一個音是第幾項]]？' },
          run(state, io) { state.melody = [60, 60, state.input.note, 67]; state.notes = []; io.set('V', io.get('VALUE')); }
        },
        play: {
          label: '重複 (COUNT|10|音符清單的長度/4) 次', ask: { COUNT: '有幾個音就演奏幾次。[[清單有多長]]？' },
          control(state, body, io) { repeat(state, times(io.get('COUNT')), body); state.text = `讀取了 ${state.notes?.length || 0} 個音符。`; }
        },
        sound: {
          label: '演奏 音符清單 的第 (I||索引) 項', ask: { I: '現在要演奏第幾項？那個數[[存在哪個變數裡]]？' },
          run(state, io) {
            const position = io.get('I'), note = state.melody?.[position - 1];
            if (note === undefined) throw new Error(`音符清單沒有第 ${position} 項。清單從第 1 項開始，共 ${state.melody?.length ?? 0} 項。`);
            state.notes.push(note);
            state.rows.push([position, note]);
          }
        },
        nextNote: changeBy('索引', '1', '要換下一個音，[[索引該多多少]]？')
      }
    },
    '1150803.html': {
      cases: [{ name: '只有 0', values: { data: [0] } }, { name: '只有 1', values: { data: [1] } }],
      vars: { 總和: 'total' },
      reads: { 清單的長度: { kind: 'list', read: state => state.input.data.length }, 目前項目: { kind: 'list', read: state => requireState(state.input.data[state.itemIndex], '清單沒有這一項了。檢查重複的次數，還有積木是不是放在迴圈裡。') } },
      blocks: {
        reset: setTo('總和'),
        sum: {
          label: '重複 (COUNT|10|清單的長度) 次', ask: { COUNT: '每一項都要加一次。[[清單有幾項]]？' },
          control(state, body, io) { repeat(state, times(io.get('COUNT')), index => { state.itemIndex = index; body(); }); delete state.itemIndex; }
        },
        addItem: {
          label: '變數 [V|總和] 設為 (VALUE||總和 ＋ 目前項目)', upgrade: joined('VALUE', '＋'),
          ask: { V: '加起來的結果[[要存回哪個變數]]？', VALUE: '從「運算」拖圓形積木進來。[[要把哪兩個值加起來]]？', 'VALUE+': '[[要把哪兩個值加起來]]？中間選「＋」。' },
          run(state, io) {
            io.set('V', io.get('VALUE'));
            state.rows.push([state.itemIndex === undefined ? '—' : state.itemIndex + 1, state.input.data[state.itemIndex] ?? '—', state.total ?? '—']);
          }
        },
        guard: {
          label: '如果 <COND||清單的長度 ＝ 0> 那麼', ask: { COND: '從「運算」拖六角形積木進來，比較清單的長度。[[清單是空的時候，長度是多少]]？', 'COND+': '比較清單的長度和一個數字。[[清單是空的時候，長度是多少]]？' }, upgrade: joined('COND', '＝'),
          control(state, body, io) { if (io.test('COND')) body(); }
        },
        emptyMessage: { label: '說出 沒有資料，無法計算平均' },
        stop: { label: '停止 這個程式' },
        average: {
          label: '說出 總和，以及平均 (VALUE||總和 ÷ 清單的長度)', ask: { VALUE: '從「運算」拖圓形積木進來，中間選「÷」。[[平均是什麼除以什麼]]？', 'VALUE+': '中間選「÷」。[[平均是什麼除以什麼]]？' }, upgrade: joined('VALUE', '÷'),
          run(state, io) {
            state.average = io.get('VALUE');
            state.text = `總和 ${state.total ?? '？'}｜平均 ${Number(state.average.toFixed(2))}`;
          }
        }
      }
    },
    '1150804.html': {
      vars: { 項次: slotIndex }, reads: { 候選清單的長度: length('pool', '候選清單') }, pass: fairDraw,
      blocks: {
        setup: { label: '建立 候選清單，清空 已選清單' },
        repeatBlock: loop('4', '[[一共要抽幾個人]]？'),
        ...drawing('候選清單', '已選清單', 'pool', 'chosen')
      }
    },
    '1150805.html': {
      pass: state => state.rounds === state.values?.length - 1,
      reads: {
        待排序清單的長度: length('values', '待排序清單'),
        左項: { kind: 'list', read: state => state.values?.[state.sortIndex] }, 右項: { kind: 'list', read: state => state.values?.[state.sortIndex + 1] }
      },
      blocks: {
        copy: { label: '將輸入資料逐項添加到 待排序清單' },
        sort: {
          label: '重複 (COUNT|10|待排序清單的長度 － 1) 次', ask: { COUNT: '一輪排好一項，[[最後一項還要排嗎]]？從「運算」拖圓形積木進來，用「－」算出輪數。', 'COUNT+': '中間選「－」。[[清單有幾項，可以少排幾輪]]？' }, upgrade: joined('COUNT', '－'),
          control(state, body, io) {
            const rounds = times(io.get('COUNT'));
            state.rounds = rounds;
            state.unsortedEnd = requireState(state.values, '還沒有「待排序清單」。').length - 1;
            repeat(state, rounds, index => { state.sortRound = index + 1; body(); });
          }
        },
        pairs: { label: '逐對處理 尚未排序的相鄰項' },
        ifSwap: {
          label: '如果 <COND||左項 ＞ 右項> 那麼', ask: { COND: '從「運算」拖六角形積木進來。從小排到大，[[左項和右項怎樣才要交換]]？', 'COND+': '從小排到大，[[左項和右項怎樣才要交換]]？' }, upgrade: joined('COND', '＞'),
          control(state, body, io) {
            requireState(state.sortIndex, '還不知道要比較哪兩項。請放進「逐對處理」裡面。');
            if (io.test('COND')) body();
          }
        },
        swap: { label: '交換 目前的相鄰兩項' },
        shorten: { label: '下一輪少比較 1 對' },
        report: { label: '說出 排序後的清單' }
      }
    },
    '1150806.html': {
      reads: { 待分配清單的長度: length('deck', '待分配清單'), 庫存數: given('stock'), 每隊需求: given('count'), '參數 庫存數': parameter('stock', '庫存數'), '參數 每隊需求': parameter('count', '每隊需求') },
      blocks: {
        inventory: call('呼叫 建立裝備庫 (stock||庫存數)', { stock: '要告訴函式[[一共有幾件裝備]]。是哪個輸入值？' }),
        shuffle: { label: '呼叫 洗牌' },
        deal: call('呼叫 分配裝備 (count||每隊需求)', { count: '要告訴函式[[每一隊要分幾件]]。是哪個輸入值？' }),
        duel: { label: '呼叫 逐項對決' },
        clearInventory: { label: '清空 裝備庫' },
        fillInventory: {
          label: '將 (A|1|1) 到 (B|10|參數 庫存數) 逐一加入 裝備庫', ask: { A: '[[裝備編號從幾號開始]]？', B: '最後一號是幾號？[[用傳進來的參數]]。' },
          run(state, io) {
            const items = requireState(state.inventory, '請先放「清空 裝備庫」。');
            const [low, high] = [io.get('A'), io.get('B')];
            if (high - low > roundLimit) throw new Error('裝備太多了，請用小一點的數。');
            for (let value = low; value <= high; value++) items.push(value);
          }
        },
        copyInventory: { label: '複製 裝備庫 到 待分配清單' },
        mixDeck: { label: '打亂 待分配清單 的順序' },
        checkStock: {
          label: '如果 <COND||待分配清單的長度 ＜ 參數 每隊需求 × 2> 就停止程式', ask: { COND: '從「運算」拖六角形積木進來，比較清單的長度和[[兩隊一共需要的件數]]。不夠就停止。', 'COND+': '清單的長度比需要的少，就停止。用「運算」的圓形積木算出[[兩隊一共需要幾件]]。' },
          upgrade: old => ({ COND: old.A === undefined ? undefined : { op: '＜', A: '待分配清單的長度', B: { op: '×', A: old.A, B: old.B } } }),
          run(state, io) {
            requireState(state.deck, '還沒有「待分配清單」。請先呼叫「洗牌」。');
            if (io.test('COND')) {
              state.text = '裝備不足，停止分配與對決。';
              state.stopped = true;
            }
          }
        },
        assignTeams: {
          label: '兩隊各分到 (A||參數 每隊需求) 件不重複的裝備', ask: { A: '每隊分幾件？[[用傳進來的參數]]。' },
          run(state, io) {
            const count = io.get('A'), deck = requireState(state.deck, '還沒有「待分配清單」。請先呼叫「洗牌」。');
            state.team = deck.slice(0, count);
            state.enemy = deck.slice(count, count * 2);
          }
        },
        compareTeams: { label: '逐項比較 小隊裝備 與 對手裝備' },
        reportTeams: { label: '顯示 兩隊裝備與剩餘數量' }
      }
    }
  };
  // 刪除積木要留下紀錄表，兩題的欄位不同。
  lessons['shuffle-block-program'].blocks.remove.run = (state, io) => {
    if (!state.added) throw new Error('請先把這張牌放進新牌堆，再從原牌堆刪除。');
    const position = io.get('I'), card = itemAt(state.source, position, '原牌堆');
    if (position !== state.added) state.mismatched = true;
    state.source.splice(position - 1, 1);
    state.focus = undefined;
    state.added = false;
    state.rows.push([position, card, listOf(state.source), listOf(state.shuffled)]);
    if (!state.source.length) state.text = `洗牌完成：${listOf(state.shuffled)}`;
  };
  lessons['1150804.html'].blocks.remove.run = (state, io) => {
    const position = io.get('I'), before = state.pool?.length, removed = itemAt(state.pool, position, '候選清單');
    state.pool.splice(position - 1, 1);
    state.focus = undefined;
    state.rows.push([state.rows.length + 1, removed, `${before} → ${state.pool.length}`, state.chosen.length]);
  };

  // 舞台要顯示的清單：[名稱, 內容, 正在處理的項目（從 0 起算）]。沒有列出的課，依需要顯示角色或變數。
  const scenes = {
    'shuffle-block-program': state => [['新牌堆', state.shuffled], ['原牌堆', state.source, [state.focus]]],
    '1150801.html': state => [['清單', state.input.data, [(state.found || state.index) - 1], state.found ? 'found' : '']],
    '1150802.html': state => [['音符清單', state.melody, [state.index - 1]]],
    '1150803.html': state => [['清單', state.input.data, [state.itemIndex]]],
    '1150804.html': state => [['已選清單', state.chosen], ['候選清單', state.pool, [state.focus]]],
    '1150805.html': state => [['待排序清單', state.values, state.sortIndex === undefined ? [] : [state.sortIndex, state.sortIndex + 1]]],
    '1150806.html': state => [['待分配清單', state.deck], ['小隊裝備', state.team], ['對手裝備', state.enemy]]
  };
  for (const [key, scene] of Object.entries(scenes)) lessons[key].scene = scene;
  // 變數課的圖：每根長條是這一輪真的加進去的數，平均與門檻各是一條線。
  Object.assign(lessons['1150702.html'], { picture: state => ({ bars: [...(state.adds || [])], mean: state.mean, limit: 3, unit: '門檻' }) });
  Object.assign(lessons['rep-block-program'], { picture: state => ({ bars: [...(state.adds || [])] }) });
  Object.assign(lessons['seq-block-program'], { picture: state => ({ bars: [{ label: 'A', value: state.a }, { label: 'B', value: state.b }], mean: state.mean }) });
  Object.assign(lessons['sel-block-program'], { picture: state => ({ bars: [{ label: '總分', value: state.score }], limit: 60, max: 100, unit: '及格' }) });
  // 每一步要停留的毫秒數。音樂要等每個音唱完，積木與清單才會同步。
  // 鷹架：工具箱裡的運算積木可以先填好一部分。
  lessons['1150801.html'].kits = { logic: '□ 或 位置 ＞ 清單的長度' };
  lessons['1150706.html'].defineAt = 680;
  lessons['1150802.html'].tempo = { sound: 340, other: 30 };

  /* ========== 二、標籤與空格 ========== */
  // 算式：字串是數字或變數名稱；物件是 { op, A, B }；空字串代表還沒填。
  const operators = [['或', '且'], ['＞', '＜', '＝', '≥', '≤'], ['＋', '－'], ['×', '÷']];
  const kindOf = op => operators[0].includes(op) ? 'logic' : operators[1].includes(op) ? 'cmp' : 'calc';
  const isExpression = value => Boolean(value) && typeof value === 'object';
  function parseExpression(text) {
    const words = text.trim().split(' ');
    for (const level of operators) {
      const at = words.findLastIndex(word => level.includes(word));
      if (at > 0) return { op: words[at], A: parseExpression(words.slice(0, at).join(' ')), B: parseExpression(words.slice(at + 1).join(' ')) };
    }
    return text.trim() === '□' ? '' : text.trim();
  }
  const show = (value, inside = '') => {
    if (!isExpression(value)) return value || '□';
    const text = `${show(value.A, value.op)} ${value.op} ${show(value.B, value.op)}`;
    return inside && kindOf(inside) === kindOf(value.op) ? `（${text}）` : text;
  };
  const hasBlank = value => isExpression(value) ? hasBlank(value.A) || hasBlank(value.B) : value === '' || value === undefined;
  // 意思相同的寫法化成同一種：3 ＜ 平均 等於 平均 ＞ 3，加法與乘法左右可以對調。
  function canonical(value) {
    if (!isExpression(value)) return isNumber(value) ? String(Number(value)) : String(value ?? '');
    let { op } = value, [a, b] = [canonical(value.A), canonical(value.B)];
    if (op === '＞' || op === '≥') [op, a, b] = [op === '＞' ? '＜' : '≤', b, a];
    if (['＋', '×', '＝', '或', '且'].includes(op) && a > b) [a, b] = [b, a];
    return `(${a}${op}${b})`;
  }
  const opposite = { '＞': '≤', '≤': '＞', '＜': '≥', '≥': '＜' };
  const sameMeaning = (left, right) => canonical(left) === canonical(right);

  const tokenPattern = /(\(\w+\|[^()|]*\|[^()]*\)|<\w+\|[^<>|]*\|[^<>]*>|\[\w+\|[^\]]+\])/;
  function parse(label, { first = {} } = {}) {
    return label.split(tokenPattern).filter(part => part !== '').map(part => {
      const slot = part.match(/^[(<](\w+)\|([^|]*)\|(.*)[)>]$/);
      if (slot) return { slot: slot[1], initial: parseExpression(slot[2]), answers: slot[3].split('/').map(parseExpression), ...(part[0] === '<' ? { bool: true } : {}) };
      const menu = part.match(/^\[(\w+)\|(.+)\]$/);
      if (menu) { const answers = menu[2].split('/'); return { menu: menu[1], initial: first[menu[1]] || answers[0], answers }; }
      return { text: part };
    });
  }
  const isNumber = value => typeof value === 'string' && /^-?(\d+\.?\d*|\.\d+)$/.test(value);
  const nameOf = part => part.slot || part.menu;
  const answerOf = (part, input) => part.answers.map(answer => answer[0] === '=' ? String(input?.[answer.slice(1)] ?? '') : answer);
  const fill = (parts, valueFor) => parts.map(part => part.text ?? show(valueFor(part))).join('').replace(/\s+/g, ' ').trim();

  // 挑戰模式的干擾積木也要有一樣的空格與選單，才不會一眼就看穿。
  function decoyLabel(label, known, vars) {
    let count = 0;
    const slot = value => known(value) || isNumber(value) ? `(D${++count}|${value}|${value})` : value;
    return label.replace(/\{([^}]+)\}/g, (_, inner) => inner.split(/( [×÷＋] )/).map(slot).join(''))
      .replace(/隨機取數 (\d+) 到 (\S+?)(?=$|\))/, (_, low, high) => `隨機取數 (D${++count}|${low}|${low}) 到 (D${++count}|${high}|${high})`)
      .replace(/\[([^\]]+)\]/g, (whole, name) => Object.hasOwn(vars, name) ? `[M${++count}|${name}]` : name);
  }

  // 參考圖形每邊 35 點。學生換成別的長度時，畫面照實放大或縮小；判定前先等比例換算，只比形狀。
  const sameSize = state => state.unit && state.unit !== 35
    ? { ...state, points: state.points?.map(point => point.map(value => value * 35 / state.unit)) } : state;

  // 把課程的積木換成「真的會讀空格」的版本。回傳新的 task，原本的 task 不變。
  function prepare(task, lesson) {
    const vars = lesson.vars || {}, reads = lesson.reads || {};
    const known = name => Object.hasOwn(vars, name) || Object.hasOwn(reads, name);
    const lookup = (state, name) => {
      const value = Object.hasOwn(reads, name) ? reads[name].read(state)
        : typeof vars[name] === 'string' ? state[vars[name]] : vars[name]?.get(state);
      if (value === undefined && lesson.zero && Object.hasOwn(vars, name)) {
        (state.tips ??= new Set()).add(`「${name}」還沒有先設定，所以從 0 開始。`);
        return 0;
      }
      if (value === undefined) throw new Error(`「${name}」還沒有值。要先有積木把數存進去，才能拿來用。`);
      return value;
    };
    const blocks = {};
    for (const [id, block] of Object.entries(task.blocks)) {
      const live = lesson.blocks[id];
      const label = live ? live.label : block.decoy ? decoyLabel(block.view[2], known, vars) : block.view[2].replace(/\{([^}]*)\}/g, '（$1）').replace(/[[\]<>]/g, '');
      const parts = parse(label, live);
      const prepared = { ...block, parts, ask: live?.ask || {}, upgrade: live?.upgrade, pair: live?.pair, free: live?.free || [],
        view: [block.view[0], block.view[1], fill(parts, part => answerOf(part, task.cases[0].values)[0])] };
      const current = (state, name) => state.slots?.[id]?.[name];
      const text = state => fill(parts, part => current(state, nameOf(part)));
      const evaluate = (state, value) => {
        if (value === undefined || value === '') throw new Error(`「${text(state)}」還有空格沒填。${live?.label.includes('<') ? '用「運算」裡的積木組出條件。' : '拖一個變數進去，或點一下打數字。'}`);
        if (!isExpression(value)) return isNumber(value) ? Number(value) : lookup(state, value);
        const a = evaluate(state, value.A);
        // 和 Scratch 不同：先成立就不再算另一邊，避免學生看到不相干的錯誤。
        if (value.op === '或' && a) return true;
        if (value.op === '且' && !a) return false;
        const b = evaluate(state, value.B);
        switch (value.op) {
          case '＋': return finite(a + b);
          case '－': return finite(a - b);
          case '×': return finite(a * b);
          case '÷': return finite(divide(a, b));
          case '＞': return a > b;
          case '＜': return a < b;
          case '＝': return a === b;
          case '≥': return a >= b;
          case '≤': return a <= b;
          default: return Boolean(b);
        }
      };
      const io = state => ({
        get: name => evaluate(state, current(state, name)),
        test(name) {
          if (hasBlank(current(state, name))) evaluate(state, '');
          return evaluate(state, current(state, name));
        },
        current: name => lookup(state, current(state, name)),
        // 變數目前的值；還沒設定時是 undefined，不報錯。
        peek(name) { const target = vars[current(state, name)]; return typeof target === 'string' ? state[target] : target?.get(state); },
        set(name, value) {
          finite(value);
          const target = vars[current(state, name)];
          if (typeof target === 'string') state[target] = value;
          else target?.set(state, value);
        }
      });
      if (live?.run) prepared.run = (state, choices) => live.run(state, io(state), choices, task, block.run);
      if (live?.control) prepared.control = (state, body) => live.control(state, body, io(state));
      if (live?.args) prepared.invoke = (state, body) => {
        const before = state.arguments, values = io(state);
        if ((state.depth || 0) >= 10) throw new Error('函式一直呼叫自己，停不下來。把「呼叫」的積木放回主程式。');
        const next = Object.fromEntries(parts.filter(part => part.slot).map(part => [part.slot, values.get(part.slot)]));
        state.arguments = next;
        state.depth = (state.depth || 0) + 1;
        try { body(); } finally { state.arguments = before; state.depth--; }
      };
      blocks[id] = prepared;
    }
    // 監看框要顯示學生選的變數，不是引擎內部的同名欄位。
    const watch = (task.watch || []).map(([name, source]) => [name, typeof vars[name] === 'string' ? vars[name] : source]);
    return { ...task, blocks, lesson, watch, cases: [...task.cases, ...(lesson.cases || [])], scene: lesson.scene, picture: lesson.picture, view: lesson.view, tempo: lesson.tempo, addition: undefined, values: undefined, legacyAddition: task.addition, legacyValues: task.values,
      pass: state => (lesson.pass?.(state) ?? true) && task.pass(sameSize(state)) };
  }

  const solution = (task, input = task.cases[0].values) => Object.fromEntries(Object.entries(task.blocks).map(([id, block]) => {
    const used = {};
    return [id, Object.fromEntries(block.parts.filter(part => !part.text).map(part => {
      const options = answerOf(part, input);
      const value = block.pair?.includes(nameOf(part)) ? options.find(option => !Object.values(used).includes(option)) : options[0];
      if (block.pair?.includes(nameOf(part))) used[nameOf(part)] = value;
      return [nameOf(part), value];
    }))];
  }));
  const initial = block => Object.fromEntries(block.parts.filter(part => !part.text).map(part => [nameOf(part), part.initial]));

  // 舊版草稿的固定格子本來就是對的；只有當時要學生自己填的空格照舊帶過來。
  function upgradeSlots(task, draft) {
    const slots = solution(task);
    const labelIn = (choices, key) => { const choice = choices?.[key]; return typeof choice === 'string' ? choice : choice?.number !== undefined ? String(choice.number) : choice?.label ?? ''; };
    const operands = Array.isArray(draft?.operands) ? draft.operands : [];
    if (task.legacyAddition) {
      const target = slots[task.legacyAddition.id];
      ['A', 'B'].forEach((name, index) => { target[name] = labelIn(task.legacyAddition.choices, operands[index]); });
    }
    task.legacyValues?.slots.forEach(([id], index) => {
      const part = task.blocks[id]?.parts.find(item => item.slot);
      if (part) slots[id][part.slot] = Number.isFinite(operands[index]) ? String(operands[index]) : labelIn(task.legacyValues.choices, operands[index]);
    });
    return slots;
  }
  function readSlots(task, draft) {
    if (!draft?.slots || typeof draft.slots !== 'object') return upgradeSlots(task, draft);
    const names = new Set([...Object.keys(task.lesson.vars || {}), ...Object.keys(task.lesson.reads || {})]);
    const clean = (value, bool, depth = 0) => {
      if (isExpression(value)) {
        if (depth > 6 || !operators.flat().includes(value.op) || (kindOf(value.op) !== 'calc') !== bool) return undefined;
        const inner = kindOf(value.op) === 'logic';
        return { op: value.op, A: clean(value.A, inner, depth + 1) ?? '', B: clean(value.B, inner, depth + 1) ?? '' };
      }
      return value === '' || (!bool && (isNumber(value) || names.has(value))) ? value : undefined;
    };
    const answers = solution(task);
    return Object.fromEntries(Object.entries(task.blocks).map(([id, block]) => {
      const saved = draft.slots[id] || {};
      const upgraded = block.upgrade?.(saved) || {};
      return [id, Object.fromEntries(block.parts.filter(part => !part.text).map(part => {
        const name = nameOf(part);
        if (part.menu) return [name, names.has(saved[name]) ? saved[name] : part.initial];
        const value = clean(saved[name] ?? upgraded[name], Boolean(part.bool));
        // 上一版寫死的條件本來就是對的，已經放上去的積木直接沿用。
        return [name, value ?? (part.bool && saved[name] === undefined && draft.blocks?.includes(id) ? answers[id][name] : part.initial)];
      }))];
    }));
  }
  // 積木的空格換過名稱時，舊畫布不能直接載入，要用轉換後的資料重畫。
  const outdated = (task, draft) => Object.entries(draft?.slots || {}).some(([id, saved]) =>
    task.blocks[id]?.parts.some(part => !part.text && !Object.hasOwn(saved || {}, nameOf(part))));

  // 第一個不合理的空格或選單。沒有問題時回傳 undefined。
  // 算式的外框已經放對種類時，改說剩下要做的事：「+」是還沒寫完或寫錯，「!」是格子都滿了但不對。
  function askFor(block, name, part, value, blank) {
    const started = isExpression(value) && part.answers.some(answer => isExpression(answer) && kindOf(answer.op) === kindOf(value.op));
    return (started && ((!blank && block.ask[`${name}!`]) || block.ask[`${name}+`])) || block.ask[name] || '這裡[[該放哪個變數，或是哪個數字]]？';
  }
  function checkSlots(task, program, slots, input, blankOnly = false) {
    for (const id of program) {
      const block = task.blocks[id];
      if (block.decoy) continue;
      const chosen = [];
      for (const part of block.parts) {
        const name = nameOf(part);
        if (!name) continue;
        const value = slots[id]?.[name] ?? '';
        const paired = block.pair?.includes(name);
        const right = answerOf(part, input).some(answer => sameMeaning(answer, value));
        const free = block.free.includes(name) && isNumber(value) && Number(value) > 0;
        const blank = hasBlank(value);
        if (blank || (!blankOnly && !free && (!right || (paired && chosen.includes(value))))) {
          return { id, name, blank, expression: part.bool || isExpression(part.answers[0]), menu: Boolean(part.menu), question: askFor(block, name, part, value, blank) };
        }
        if (paired) chosen.push(value);
      }
    }
    return undefined;
  }

  // 條件寫成相反的意思時（平均 ＜ 3），「那麼」和「否則」的結果也要對調才算對。
  function branchAnswer(task, slots) {
    const { id, solution: outcomes } = task.branch;
    const part = task.blocks[id].parts.find(item => item.bool);
    const value = slots[id]?.[part?.slot];
    const flipped = part && isExpression(value) && opposite[value.op] && sameMeaning({ ...value, op: opposite[value.op] }, part.answers[0]);
    return { flipped: Boolean(flipped), outcomes: flipped ? [...outcomes].reverse() : outcomes };
  }

  /* ========== 三、Blockly 畫布 ========== */
  const colours = {
    motion: '#4c97ff', looks: '#9966ff', event: '#ffbf00', control: '#ffab19', variable: '#ff8c1a', list: '#ff661a',
    operator: '#59c059', custom: '#ff6680', pen: '#0fbd8c', music: '#cf63cf', input: '#5cb1d6'
  };
  const steering = new WeakMap(); // 畫布 → 提示正要搬的積木
  const headings = { event: '事件', motion: '動作', looks: '外觀', music: '音樂', pen: '畫筆', control: '控制', operator: '運算', variable: '變數', list: '清單', custom: '函式積木' };
  const svgIcon = (body, width = 24) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 24">${body}</svg>`)}`;
  const line = 'fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"';
  const icons = {
    '⚑': svgIcon('<path d="M6 3v18" stroke="#45993d" stroke-width="2.6" stroke-linecap="round"/><path d="M6 4c4-2 7 2 12 0v9c-5 2-8-2-12 0z" fill="#4cbf56" stroke="#45993d" stroke-width="1.5" stroke-linejoin="round"/>'),
    '↻': svgIcon(`<path d="M19 12a7 7 0 1 1-3-5.7" ${line}/><path d="M12.6 7.4 17 7l.4-4.4" ${line}/>`),
    loop: svgIcon(`<path d="M5 18h9a5 5 0 0 0 5-5V6" ${line}/><path d="m15 10 4-4 4 4" ${line}/>`, 25),
    pen: svgIcon(`<path d="m5 19 1.2-4.5L16 4.7l3.3 3.3-9.8 9.8z" ${line}/><path d="M4 22h9" ${line}/>`),
    music: svgIcon('<path d="M9 17V5l10-2v12" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round"/><ellipse cx="6.5" cy="17.5" rx="3.2" ry="2.5" fill="#fff"/><ellipse cx="16.5" cy="15.5" rx="3.2" ry="2.5" fill="#fff"/>')
  };
  const iconField = (name, alt) => ({ type: 'field_image', src: icons[name], width: 22, height: 22, alt });
  const shuffled = items => items.map(item => [Math.random(), item]).sort((a, b) => a[0] - b[0]).map(([, item]) => item);
  let theme;

  function setup() {
    const { Blockly } = window;
    if (theme) return;
    class NumberSlot extends Blockly.FieldTextInput {
      doClassValidation_(value) {
        const text = String(value ?? '').normalize('NFKC').trim();
        return text === '' || (isNumber(text) && Math.abs(Number(text)) <= 1000000) ? text : null;
      }
      widgetCreate_() {
        const input = super.widgetCreate_();
        input.inputMode = 'decimal'; // 手機叫出數字鍵盤。
        return input;
      }
      static fromJson(options) { return new this(options.text ?? ''); }
    }
    Blockly.fieldRegistry.register('field_number_slot', NumberSlot);
    Blockly.defineBlocksWithJsonArray([
      { type: 'studio_start', message0: '當 %1 被點擊', args0: [iconField('⚑', '綠旗')], nextStatement: 'stack', style: 'event_blocks' },
      { type: 'studio_num', message0: '%1', args0: [{ type: 'field_number_slot', name: 'NUM', text: '' }], output: 'num', colour: '#ffffff' },
      ...[['calc', ['＋', '－', '×', '÷'], 'num', 'num'], ['cmp', ['＞', '＜', '＝', '≥', '≤'], 'num', 'Boolean'], ['logic', ['或', '且'], 'Boolean', 'Boolean']].map(([kind, signs, input, output]) => ({
        type: `studio_${kind}`, message0: '%1 %2 %3', inputsInline: true, output, style: 'operator_blocks',
        args0: [{ type: 'input_value', name: 'A', check: input }, { type: 'field_dropdown', name: 'OP', options: signs.map(sign => [sign, sign]) }, { type: 'input_value', name: 'B', check: input }]
      }))
    ]);
    // 拖過縫隙時，下方積木會讓位再彈回。若剛好在這時停手，用彈回後的位置再判斷一次，才不會放開了卻沒接上。
    const strategy = Blockly.dragging?.BlockDragStrategy?.prototype;
    if (strategy?.drag && strategy.endDrag && Blockly.renderManagement?.triggerQueuedRenders) {
      const { drag, endDrag } = strategy;
      strategy.drag = function (...position) {
        const before = this.connectionCandidate;
        this.studioLast = position;
        drag.apply(this, position);
        if (!before || this.connectionCandidate) return;
        Blockly.renderManagement.triggerQueuedRenders();
        drag.apply(this, position);
      };
      strategy.endDrag = function (...rest) {
        if (this.studioLast && !this.connectionCandidate && this.block?.workspace) {
          Blockly.renderManagement.triggerQueuedRenders();
          drag.apply(this, this.studioLast);
        }
        this.studioLast = null;
        return endDrag.apply(this, rest);
      };
    }
    // 拖到還有空格的算式上時，先填空格，不要把整個算式換掉（例如把「＞」放進「或」）。
    if (strategy?.getConnectionCandidate && strategy.currCandidateIsBetter) {
      const { getConnectionCandidate, currCandidateIsBetter } = strategy;
      strategy.currCandidateIsBetter = function (current, delta, next) {
        const inside = next.neighbour.getSourceBlock();
        for (let item = inside; item; item = item.outputConnection ? item.getParent() : null) if (item === current.neighbour.targetBlock()) return false;
        return currCandidateIsBetter.call(this, current, delta, next);
      };
      strategy.getConnectionCandidate = function (delta, ...rest) {
        const found = getConnectionCandidate.call(this, delta, ...rest);
        const holder = found?.local.type === Blockly.ConnectionType.OUTPUT_VALUE ? found.neighbour.targetBlock() : null;
        if (!holder || holder.isInsertionMarker() || !/^studio_(calc|cmp|logic)$/.test(holder.type)) return found;
        const from = Blockly.utils.Coordinate.sum(new Blockly.utils.Coordinate(found.local.x, found.local.y), delta);
        const cells = holder.getDescendants(false).filter(item => !item.isInsertionMarker()).flatMap(item => item.inputList.map(input => input.connection))
          .filter(cell => cell?.type === Blockly.ConnectionType.INPUT_VALUE && (!cell.targetBlock() || cell.targetBlock().isInsertionMarker() || cell.targetBlock().getFieldValue('NUM') === '') &&
            holder.workspace.connectionChecker.canConnect(found.local, cell, false))
          .map(cell => ({ local: found.local, neighbour: cell, distance: Blockly.utils.Coordinate.distance(from, new Blockly.utils.Coordinate(cell.x, cell.y)) }))
          .sort((a, b) => a.distance - b.distance);
        return cells[0]?.distance <= Blockly.config.snapRadius ? cells[0] : found;
      };
    }
    // 觸控時，手指順著工具箱滑是捲動，往畫布方向拉才是拿積木。
    const gesture = Blockly.Gesture?.prototype;
    if (gesture?.updateIsDragging && gesture.updateIsDraggingWorkspace) {
      const { updateIsDragging } = gesture;
      gesture.updateIsDragging = function (event) {
        const delta = this.currentDragDeltaXY;
        if (this.flyout?.isScrollable() && event?.pointerType === 'touch' && delta) {
          const [along, across] = this.flyout.horizontalLayout ? [delta.x, delta.y] : [delta.y, delta.x];
          if (Math.abs(along) > 3 * Math.abs(across)) {
            this.calledUpdateIsDragging = true;
            this.updateIsDraggingWorkspace();
            return;
          }
        }
        updateIsDragging.call(this, event);
      };
    }
    // 提示把畫面縮小後，積木只剩十幾像素高。手指碰到紫框積木或它的邊緣，就當作要搬紫框那一塊。
    if (gesture?.handleBlockStart) {
      const { handleBlockStart } = gesture;
      gesture.handleBlockStart = function (event, block) {
        const wanted = steering.get(block.workspace)?.();
        const near = () => {
          const box = wanted.getSvgRoot().querySelector('.blocklyPath').getBoundingClientRect();
          return event.clientX > box.left - 10 && event.clientX < box.right + 10 && event.clientY > box.top - 10 && event.clientY < box.bottom + 10;
        };
        return handleBlockStart.call(this, event, wanted && event.pointerType === 'touch' && near() ? wanted : block);
      };
    }
    // 算式一層套一層時，內外兩格靠得很近。降低「先碰到的優先」，放進真正最近的那一格。
    Blockly.config.currentConnectionPreference = 2;
    // 觸控裝置預設的捲軸很粗，會擋住畫布。
    Blockly.Scrollbar.scrollbarThickness = 9;
    theme = Blockly.Theme.defineTheme('miniScratch', {
      base: Blockly.Themes.Zelos,
      blockStyles: Object.fromEntries(Object.entries(colours).map(([name, colour]) =>
        [`${name}_blocks`, { colourPrimary: colour, ...(name === 'event' || name === 'custom' ? { hat: 'cap' } : {}) }])),
      fontStyle: { family: '"Noto Sans TC", "Microsoft JhengHei", "PingFang TC", sans-serif', weight: 'bold', size: 12 },
      componentStyles: { workspaceBackgroundColour: '#f9fbfe', flyoutBackgroundColour: '#eef3f9' }
    });
  }

  function create(host, task, { key, model, saved, challenge = false, onChange, onMove, onHistory, onReady }) {
    const { Blockly } = window;
    setup();
    const { vars = {}, reads = {} } = task.lesson;
    const prefix = `${key}:`;
    const typeOf = id => prefix + id;
    const idOf = type => type.slice(prefix.length);
    const reporters = [...Object.keys(vars), ...Object.keys(reads)];
    const reporterType = name => `${prefix}value:${name}`;
    const outcomes = task.branch?.outcomes || {};
    const ownHat = Object.keys(task.blocks).find(id => task.blocks[id].view[1] === 'hat' && !task.blocks[id].define);
    const defineAt = task.lesson.defineAt || 420; // 函式定義放在主程式右側的位置。
    // 電腦排兩欄；手機排一欄，提示才能把兩邊放進同一個畫面。
    const definePlace = index => narrow ? { x: defineAt, y: 30 + index * 165 } : { x: defineAt + (index % 2) * 420, y: 30 + Math.floor(index / 2) * 260 };
    const isHat = type => type === 'studio_start' || (type.startsWith(prefix) && task.blocks[idOf(type)]?.view[1] === 'hat');
    // 左側（手機在下方）是分類鈕，其餘是 Blockly 畫布。
    const nav = document.createElement('div');
    nav.className = 'block-program__categories';
    nav.setAttribute('role', 'group');
    nav.setAttribute('aria-label', '積木分類');
    const board = document.createElement('div');
    board.className = 'block-program__board';
    host.replaceChildren(nav, board);
    let workspace = null;
    let narrow = false;
    let quiet = false;
    let current = { program: [...model.program], parents: { ...model.parents }, branchChoices: [...model.branchChoices], slots: model.slots, loose: [] };

    /* ----- 積木外形 ----- */
    function shape(id, block) {
      const args = [];
      const place = field => { args.push(field); return `%${args.length}`; };
      const lead = icons[block.view[0]] ? place(iconField(block.view[0], headings[block.view[0]])) : '';
      const message0 = [lead, ...block.parts.map(part => {
        if (part.text !== undefined) return part.text.trim().replace(/%/g, '%%').split(/([⚑↻])/).map(text => icons[text] ? place(iconField(text, text === '⚑' ? '綠旗' : '順時針')) : text).join(' ').trim();
        if (part.menu) {
          const order = [part.initial, ...Object.keys(vars).filter(name => name !== part.initial)];
          args.push({ type: 'field_dropdown', name: part.menu, options: order.map(name => [name, name]) });
        } else args.push({ type: 'input_value', name: part.slot, check: part.bool ? 'Boolean' : 'num' });
        return `%${args.length}`;
      })].filter(Boolean).join(' ');
      const hat = block.view[1] === 'hat';
      const json = { type: typeOf(id), message0, args0: args, inputsInline: true, style: `${block.view[0]}_blocks`,
        ...(hat ? {} : { previousStatement: 'stack' }), nextStatement: 'stack',
        tooltip: (task.procedures || []).find(item => item.id === id)?.purpose || '' };
      if (block.control) Object.assign(json, { message1: '%1', args1: [{ type: 'input_statement', name: 'DO', check: 'stack' }],
        ...(/^(重複|逐對)/.test(block.view[2]) ? { message2: '%1', args2: [iconField('loop', '重複')], lastDummyAlign2: 'RIGHT' } : {}) });
      if (id === task.branch?.id) Object.assign(json, { message1: '%1', args1: [{ type: 'input_statement', name: 'THEN', check: 'outcome' }],
        message2: '否則', message3: '%1', args3: [{ type: 'input_statement', name: 'ELSE', check: 'outcome' }] });
      return json;
    }
    const definitions = [
      ...Object.entries(task.blocks).map(([id, block]) => shape(id, block)),
      ...Object.entries(outcomes).map(([id, name]) => ({ type: `${prefix}outcome:${id}`, message0: `變數 結果 設為 ${name}`, style: 'variable_blocks', previousStatement: 'outcome' })),
      ...reporters.map(name => ({ type: reporterType(name), message0: name, output: 'num', style: `${reads[name]?.kind || 'variable'}_blocks` }))
    ];
    for (const { type } of definitions) delete Blockly.Blocks[type];
    Blockly.defineBlocksWithJsonArray(definitions);
    const limits = Object.fromEntries([...Object.keys(task.blocks).map(typeOf), ...Object.keys(outcomes).map(id => `${prefix}outcome:${id}`), 'studio_start'].map(type => [type, 1]));

    const slotJson = (value, bool = false) => {
      const shadow = bool ? {} : { shadow: { type: 'studio_num', fields: { NUM: isNumber(value) ? value : '' } } };
      if (isExpression(value)) return { ...shadow, block: expressionJson(value) };
      return { ...shadow, ...(value && !isNumber(value) && reporters.includes(value) ? { block: { type: reporterType(value) } } : {}) };
    };
    const expressionJson = ({ op, A = '', B = '' }) => {
      const kind = kindOf(op);
      return { type: `studio_${kind}`, fields: { OP: op }, inputs: { A: slotJson(A, kind === 'logic'), B: slotJson(B, kind === 'logic') } };
    };
    const expressionOf = target => {
      if (!target) return '';
      if (target.type === 'studio_num') return target.getFieldValue('NUM');
      if (/^studio_(calc|cmp|logic)$/.test(target.type)) return { op: target.getFieldValue('OP'), A: expressionOf(target.getInputTargetBlock('A')), B: expressionOf(target.getInputTargetBlock('B')) };
      return target.type.slice(`${prefix}value:`.length);
    };
    // 這一課的正解用到哪幾種運算，工具箱就放哪幾種。
    const usedKinds = new Set();
    const collect = value => { if (isExpression(value)) { usedKinds.add(kindOf(value.op)); collect(value.A); collect(value.B); } };
    for (const block of Object.values(task.blocks)) for (const part of block.parts) part.answers?.forEach(collect);
    const blockJson = (id, values = initial(task.blocks[id])) => {
      const { parts } = task.blocks[id];
      return { type: typeOf(id),
        fields: Object.fromEntries(parts.filter(part => part.menu).map(part => [part.menu, values[part.menu] || part.initial])),
        inputs: Object.fromEntries(parts.filter(part => part.slot).map(part => [part.slot, slotJson(values[part.slot] ?? '', part.bool)])) };
    };

    /* ----- 資料 → 畫布 ----- */
    function toState(data) {
      const chain = ids => ids.reduceRight((next, id) => {
        const block = blockJson(id, data.slots[id]);
        const children = chain(data.program.filter(child => data.parents[child] === id));
        if (task.blocks[id].control && children) block.inputs.DO = { block: children };
        if (id === task.branch?.id) ['THEN', 'ELSE'].forEach((name, index) => {
          if (data.branchChoices[index]) block.inputs[name] = { block: { type: `${prefix}outcome:${data.branchChoices[index]}` } };
        });
        return next ? { ...block, next: { block: next } } : block;
      }, null);
      const top = data.program.filter(id => !data.parents[id] && !task.blocks[id].define);
      const main = chain(top);
      const blocks = ownHat ? (main ? [{ ...main, x: 30, y: 30 }] : [])
        : [{ type: 'studio_start', x: 30, y: 30, deletable: false, ...(main ? { next: { block: main } } : {}) }];
      const definitionsOnBoard = data.program.filter(id => task.blocks[id].define);
      definitionsOnBoard.forEach((id, index) => {
        const body = chain(data.program.filter(child => data.parents[child] === id));
        blocks.push({ type: typeOf(id), ...definePlace(index), deletable: false, ...(body ? { next: { block: body } } : {}) });
      });
      return { blocks: { languageVersion: 0, blocks } };
    }

    /* ----- 畫布 → 資料 ----- */
    function readBoard() {
      const program = [], parents = {}, slots = {}, branchChoices = [null, null];
      const visit = (block, parent) => {
        for (; block; block = block.getNextBlock()) {
          const id = idOf(block.type);
          program.push(id);
          if (parent) parents[id] = parent;
          slots[id] = slotsOf(block);
          if (id === task.branch?.id) ['THEN', 'ELSE'].forEach((name, index) => {
            branchChoices[index] = block.getInputTargetBlock(name)?.type.slice(`${prefix}outcome:`.length) ?? null;
          });
          else if (task.blocks[id].control) visit(block.getInputTargetBlock('DO'), id);
        }
      };
      const tops = workspace.getTopBlocks(false);
      const start = tops.find(block => block.type === 'studio_start' || (ownHat && block.type === typeOf(ownHat)));
      if (start) visit(start.type === 'studio_start' ? start.getNextBlock() : start);
      for (const { id } of task.procedures || []) {
        const hat = tops.find(block => block.type === typeOf(id));
        if (!hat) continue;
        program.push(id);
        visit(hat.getNextBlock(), id);
      }
      const loose = tops.filter(block => !isHat(block.type));
      const looseIds = loose.flatMap(top => top.getDescendants(false)).filter(block => block.type.startsWith(prefix) && Object.hasOwn(task.blocks, idOf(block.type))).map(block => idOf(block.type));
      return { program, parents, slots: { ...current.slots, ...slots }, branchChoices, loose: looseIds, looseCount: loose.length };
    }
    function slotsOf(block) {
      const id = idOf(block.type);
      return Object.fromEntries(task.blocks[id].parts.filter(part => !part.text).map(part => {
        if (part.menu) return [part.menu, block.getFieldValue(part.menu)];
        return [part.slot, expressionOf(block.getInputTargetBlock(part.slot))];
      }));
    }

    /* ----- 工具箱 ----- */
    function toolbox() {
      const usable = Object.keys(task.blocks).filter(id => !task.blocks[id].define && (challenge || !task.blocks[id].decoy));
      const label = text => ({ kind: 'label', text });
      const values = kind => reporters.filter(name => (reads[name]?.kind || 'variable') === kind).map(name => ({ kind: 'block', type: reporterType(name) }));
      const contents = Object.keys(headings).flatMap(category => {
        const items = shuffled(usable.filter(id => task.blocks[id].view[0] === category)).map(id => ({ kind: 'block', ...blockJson(id) }));
        const inside = values(category);
        if (category === 'operator') items.push(...['cmp', 'calc', 'logic'].filter(kind => usedKinds.has(kind)).map(kind => ({ kind: 'block', ...expressionJson(parseExpression(task.lesson.kits?.[kind] || { cmp: '□ ＞ □', calc: '□ ＋ □', logic: '□ 或 □' }[kind])) })));
        const results = category === 'variable' ? shuffled(Object.keys(outcomes)).map(id => ({ kind: 'block', type: `${prefix}outcome:${id}` })) : [];
        return items.length + inside.length + results.length ? [label(headings[category]), ...inside, ...items, ...results] : [];
      });
      const given = values('input');
      return { kind: 'flyoutToolbox', contents: given.length ? [...contents, label('輸入值'), ...given] : contents };
    }

    /* ----- 分類鈕：點一下就把工具箱捲到那一類 ----- */
    function scrollToolbox(at) {
      const flyout = workspace.getFlyout().getWorkspace();
      if (narrow) flyout.scroll(-Math.max(0, at.x * flyout.scale - 14), flyout.scrollY);
      else flyout.scroll(flyout.scrollX, -Math.max(0, at.y * flyout.scale - 12));
    }
    function renderCategories() {
      const labels = workspace.getFlyout().getContents().map(item => item.getElement()).filter(item => item.isLabel?.());
      nav.replaceChildren(...labels.map(label => {
        const name = label.getButtonText();
        const kind = Object.keys(headings).find(key => headings[key] === name) || 'input';
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.category = kind;
        shelves[kind] = () => scrollToolbox(label.getPosition());
        button.innerHTML = `<i style="background:${colours[kind]}" aria-hidden="true"></i><span>${kind === 'custom' ? '函式' : name}</span>`;
        button.setAttribute('aria-label', `工具箱：${name}`);
        button.addEventListener('click', () => { workspace.hideChaff(); restoreView(); scrollToolbox(label.getPosition()); });
        return button;
      }));
      nav.hidden = labels.length < 3;
    }

    let settling;
    const shelves = {}; // 分類 → 把工具箱捲到那一區
    /* ----- 建立畫布 ----- */
    function inject(state) {
      workspace?.dispose();
      workspace = Blockly.inject(board, {
        theme, renderer: 'zelos', toolbox: toolbox(), media: '',
        horizontalLayout: narrow, toolboxPosition: narrow ? 'end' : 'start',
        sounds: false, trashcan: false, comments: false, collapse: false, disable: false, modalInputs: false, maxInstances: limits,
        grid: { spacing: 28, length: 2, colour: '#d5dfec', snap: false },
        move: { scrollbars: true, drag: true, wheel: true },
        zoom: { controls: false, wheel: false, pinch: true, startScale: narrow ? .68 : .8, minScale: .34, maxScale: 1.4 }
      });
      // 收起工具箱後不能再算它的高度，否則捲軸會停在畫布中間，擋住積木。
      steering.set(workspace, () => guided?.scale && guided.id && !guided.slot ? onBoard(guided.id) : null);
      const flyout = workspace.getFlyout(), fullHeight = flyout.getHeight.bind(flyout);
      flyout.getHeight = () => flyout.isVisible() ? fullHeight() : 0;
      renderCategories();
      load(state);
      workspace.addChangeListener(event => {
        if (quiet || event.isUiEvent || event.type === Blockly.Events.FINISHED_LOADING) return;
        // 用鍵盤放下積木時，最後一個通知來的時候還算在搬動中；等放好再讀一次畫布。
        clearTimeout(settling);
        if (workspace.isDragging()) {
          const again = () => { if (!workspace) return; if (workspace.isDragging()) settling = setTimeout(again, 120); else { flush(); onHistory?.(); } };
          settling = setTimeout(again, 120);
        }
        flush() || onMove?.();
        onHistory?.();
      });
      // 點一下工具箱的積木，就接到目前選取的位置後面。拖曳不受影響。
      workspace.getFlyout().getWorkspace().addChangeListener(event => {
        if (event.type !== Blockly.Events.CLICK || event.targetType !== 'block' || !event.blockId) return;
        const source = workspace.getFlyout().getWorkspace().getBlockById(event.blockId);
        if (source) addFrom(source.getRootBlock());
      });
      current = readBoard();
      known = JSON.stringify(current);
      onHistory?.();
      onReady?.();
    }
    // 讀一次畫布；排法真的不同才通知外殼。只是搬動位置時，執行結果不用重來。
    let known = '';
    function flush() {
      if (!workspace || workspace.isDragging()) return false;
      const next = readBoard(), text = JSON.stringify(next);
      if (text === known) return false;
      current = next;
      known = text;
      onChange?.();
      return true;
    }
    function load(state) {
      quiet = true;
      try {
        try { Blockly.serialization.workspaces.load(state, workspace, { recordUndo: false }); } catch { Blockly.serialization.workspaces.load(toState(current), workspace); }
        const needed = [...(ownHat ? [] : ['studio_start']), ...current.program.filter(id => task.blocks[id].define).map(typeOf)];
        if (needed.some(type => workspace.getBlocksByType(type).length !== 1)) Blockly.serialization.workspaces.load(toState(current), workspace);
      } finally { quiet = false; }
      workspace.clearUndo();
    }
    const usableState = state => state?.blocks?.blocks?.every?.(block => typeof block?.type === 'string');

    function resize() {
      const { clientWidth, clientHeight } = board;
      if (clientWidth < 40 || clientHeight < 40) return;
      const next = host.clientWidth < 640;
      if (!workspace) {
        narrow = next;
        inject(usableState(saved) ? saved : toState(current));
        saved = null;
      } else if (next !== narrow && !workspace.isDragging()) {
        const state = Blockly.serialization.workspaces.save(workspace);
        narrow = next;
        inject(state);
      } else Blockly.svgResize(workspace);
    }
    const observer = new ResizeObserver(resize);
    observer.observe(board);

    /* ----- 點選加入 ----- */
    const selected = () => { const item = Blockly.getSelected?.(); return item?.workspace === workspace && item.type ? item : null; };
    const stackOf = block => { while (block && (block.outputConnection || block.type.startsWith(`${prefix}outcome:`))) block = block.getParent(); return block; };
    let added = '';
    function addFrom(source) {
      Blockly.Events.setGroup(true);
      try {
        const json = Blockly.serialization.blocks.save(source, { addCoordinates: false });
        const limit = workspace.remainingCapacityOfType(source.type);
        if (limit < 1) return;
        const anchor = stackOf(selected());
        const block = Blockly.serialization.blocks.append(json, workspace, { recordUndo: true });
        let joined = false;
        if (block.outputConnection) {
          // 先填選取積木的空格；學生自己選的積木只有一格時，直接換掉裡面的數字；最後才找其他空格。
          const bool = block.outputConnection.getCheck()?.includes('Boolean');
          const cells = owner => !owner || owner === block ? [] : owner.inputList.map(item => item.connection)
            .filter(item => item?.type === Blockly.ConnectionType.INPUT_VALUE).flatMap(item => {
              const held = item.targetBlock();
              if (held && held.type !== 'studio_num') return cells(held);
              return Boolean(item.getCheck()?.includes('Boolean')) === bool ? [item] : [];
            });
          const isBlank = item => !item.targetBlock() || item.targetBlock().getFieldValue('NUM') === '';
          const own = cells(anchor);
          const cell = own.find(isBlank) || (own.length === 1 && anchor.id !== added ? own[0] : null) ||
            workspace.getAllBlocks(true).filter(item => !item.outputConnection).flatMap(cells).find(isBlank);
          if (cell) { cell.connect(block.outputConnection); joined = true; }
        } else if (block.type.startsWith(`${prefix}outcome:`)) {
          const owner = workspace.getBlocksByType(typeOf(task.branch.id))[0];
          const name = owner && ['THEN', 'ELSE'].find(item => !owner.getInputTargetBlock(item));
          if (name) { owner.getInput(name).connection.connect(block.previousConnection); joined = true; }
        } else if (block.previousConnection) {
          let target = anchor && anchor !== block ? anchor : workspace.getTopBlocks(false).find(item => item.type === 'studio_start' || (ownHat && item.type === typeOf(ownHat)));
          const inner = target?.getInput('DO')?.connection;
          if (inner && !inner.targetBlock()) { inner.connect(block.previousConnection); joined = true; }
          else if (target) {
            if (!anchor) target = target.lastConnectionInStack(false)?.getSourceBlock() || target;
            target.nextConnection.connect(block.previousConnection);
            joined = true;
          }
        } else if (ownHat && block.type === typeOf(ownHat)) {
          block.moveBy(30, 30);
          joined = true;
          const waiting = workspace.getTopBlocks(true).find(item => !isHat(item.type) && item.previousConnection);
          if (waiting) block.nextConnection.connect(waiting.previousConnection);
        }
        if (!joined) {
          const view = workspace.getMetricsManager().getViewMetrics(true);
          block.moveBy(view.left + 40, view.top + view.height / 3);
        }
        if (!block.outputConnection) added = block.id;
        Blockly.common.setSelected(block.outputConnection ? stackOf(block) || block : block);
        reveal(block);
      } finally { Blockly.Events.setGroup(false); }
    }

    /* ----- 標示與捲動 ----- */
    function reveal(block) {
      if (block.isInFlyout) return;
      const box = block.getSvgRoot().querySelector('.blocklyPath').getBoundingClientRect();
      const area = board.getBoundingClientRect();
      const flyout = host.querySelector('.blocklyFlyout')?.getBoundingClientRect();
      const [left, bottom] = narrow ? [area.left, flyout?.top || area.bottom] : [flyout?.right || area.left, area.bottom];
      if (box.top < area.top + 8 || Math.min(box.bottom, box.top + 60) > bottom - 8 || box.left < left || box.left > area.right - 60) workspace.centerOnBlock(block.id, true);
    }
    // 把一串積木的開頭放到畫布左上，下面才看得到內容。
    let lastStop = 'studio_start';
    function show(block) {
      const at = block.getRelativeToSurfaceXY();
      // 捲動的原點就在工具箱右邊，不用再加工具箱的寬度。
      workspace.scroll(24 - at.x * workspace.scale, 24 - at.y * workspace.scale);
    }
    const onBoard = id => workspace?.getBlocksByType(typeOf(id))[0];
    const inToolbox = id => workspace?.getFlyout().getWorkspace().getTopBlocks(false).find(block => block.type === typeOf(id));
    function clearMark(name) { host.querySelectorAll(`.${name}`).forEach(element => element.classList.remove(name)); }
    function mark(name, id, { toolbox: fromToolbox = false } = {}) {
      clearMark(name);
      if (!workspace || id === undefined || id === null) return;
      const block = fromToolbox ? inToolbox(id) : onBoard(id);
      if (!block) return;
      block.getSvgRoot().classList.add(name);
      if (fromToolbox) {
        const { x, y } = block.getRelativeToSurfaceXY();
        scrollToolbox({ x: x - 20, y: y - 40 });
      } else reveal(block);
    }

    /* ----- 提示：同時看到「搬哪一塊」和「放到哪裡」 ----- */
    let guided = null;
    const boardArea = () => {
      const area = board.getBoundingClientRect();
      const box = workspace.getFlyout().isVisible() ? host.querySelector('.blocklyFlyout').getBoundingClientRect() : null;
      const left = !narrow && box ? box.right - area.left : 0, bottom = narrow && box ? box.top - area.top : area.height;
      return { width: area.width - left, height: bottom };
    };
    const headOf = block => {
      const { x, y } = block.getRelativeToSurfaceXY(), box = block.getSvgRoot().querySelector('.blocklyPath').getBBox();
      return { left: x, top: y, right: x + box.width, bottom: y + box.height };
    };
    const hits = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const union = (a, b) => ({ left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) });
    // 積木要放下去的那個接口，連同它所屬積木的開頭。
    const landing = (target, input) => {
      const { x, y } = target.getInput(input)?.connection || target.nextConnection;
      const head = headOf(target);
      return union({ ...head, right: Math.min(head.right, head.left + 150), bottom: Math.min(head.bottom, head.top + 40) }, { left: x, top: y - 8, right: x + 90, bottom: y + 36 });
    };
    function frame(box) {
      const pad = 16;
      const visible = () => {
        const area = boardArea(), s = workspace.scale, x = workspace.scrollX, y = workspace.scrollY;
        return box.left * s + x >= 0 && box.right * s + x <= area.width && box.top * s + y >= 0 && box.bottom * s + y <= area.height;
      };
      if (visible()) return;
      // 工具箱會跟著畫布縮放，所以縮放後要重新量一次。
      for (let turn = 0; turn < 3; turn++) {
        const area = boardArea();
        const fit = Math.min((area.width - pad * 2) / (box.right - box.left), (area.height - pad * 2) / (box.bottom - box.top));
        if (fit >= workspace.scale) break;
        guided.scale ??= workspace.scale;
        workspace.setScale(fit);
      }
      const area = boardArea(), s = workspace.scale;
      const spare = (size, length) => Math.max(pad, (size - length * s) / 2);
      workspace.scroll(spare(area.width, box.right - box.left) - box.left * s, spare(area.height, box.bottom - box.top) - box.top * s);
    }
    function guide(id, { to, input, cell, shelf, browse = false } = {}) {
      unguide();
      resize();
      mark('is-hinted', id);
      if (browse) shelves[shelf]?.(); // 只翻到那一類，不標出是哪一塊。
      // 填空格的提示：連要填的那一格也框起來。
      if (cell && onBoard(id)) {
        const block = onBoard(id), held = block.getInputTargetBlock(cell), at = block.getInput(cell).connection;
        held?.getSvgRoot().classList.add('is-hinted');
        const head = headOf(block), size = held?.getHeightWidth() || { width: 60, height: 40 };
        guided = { id, slot: true };
        frame({ left: head.left, top: head.top, right: Math.max(head.left + 90, at.x + size.width + 12), bottom: Math.max(head.top + 44, at.y + size.height) });
        if (shelf) shelves[shelf]?.(); // 需要運算積木時，工具箱翻到那一區。
        return;
      }
      if (!workspace || to === undefined) return;
      const target = to === null ? workspace.getTopBlocks(false).find(item => item.type === 'studio_start' || (ownHat && item.type === typeOf(ownHat))) : onBoard(to);
      if (!target) return;
      guided = {};
      target.getSvgRoot().classList.add('is-target');
      const block = onBoard(id);
      if (!block) { frame(landing(target, input)); return; }
      guided.id = id;
      // 手機的畫布很矮：搬移畫布上的積木時，先把工具箱收起來。點分類鈕或放好積木就會回來。
      if (narrow) {
        guided.folded = true;
        workspace.getFlyout().setVisible(false);
        workspace.resize();
      }
      const root = block.getRootBlock();
      if (!isHat(root.type) && root !== target.getRootBlock()) {
        // 還沒接上的積木若壓在別的積木上，或離目的地太遠，就挪到目的地旁邊的空位。
        const others = workspace.getTopBlocks(false).filter(item => item !== root).flatMap(item => item.getDescendants(false)).filter(item => !item.outputConnection || !item.getParent()).map(headOf);
        const size = root.getHeightWidth(), at = root.getRelativeToSurfaceXY();
        const place = (x, y) => ({ left: x, top: y, right: x + size.width, bottom: y + size.height });
        const near = landing(target, input), area = boardArea();
        const both = union(near, headOf(block));
        const apart = (both.right - both.left) * workspace.scale > area.width - 32 || (both.bottom - both.top) * workspace.scale > area.height - 32;
        if (apart || others.some(item => hits(item, place(at.x, at.y)))) {
          // 從目的地附近往右找空位，挑離目的地最近的一個。
          const spots = [0, 48, 96, 144, -60].map(shift => {
            const y = near.top + shift;
            let x = near.right + 24;
            for (let turn = 0; turn < 40; turn++) {
              const wall = others.find(item => hits(item, place(x, y)));
              if (!wall) break;
              x = wall.right + 24;
            }
            return { x, y };
          });
          const { x, y } = spots.reduce((best, spot) => spot.x < best.x - 40 ? spot : best);
          Blockly.Events.disable();
          try { root.moveBy(x - at.x, y - at.y); } finally { Blockly.Events.enable(); }
        }
      }
      root.bringToFront();
      frame(union(landing(target, input), headOf(block)));
    }
    function unguide() {
      clearMark('is-hinted');
      clearMark('is-target');
      restoreView();
    }
    // 還原提示前的大小與工具箱；紫框和綠框留到提示結束。
    function restoreView() {
      const before = guided;
      guided = null;
      if (!before || !workspace || workspace.isDragging()) return;
      if (before.folded && !host.hasAttribute('data-watching')) {
        workspace.getFlyout().setVisible(true);
        workspace.resize();
      }
      const block = before.id && onBoard(before.id);
      if (before.scale) workspace.setScale(before.scale);
      if (block && (before.scale || before.folded)) reveal(block);
    }

    return {
      get workspace() { return workspace; },
      get model() { return current; },
      resize, mark, clearMark, guide, unguide, toState,
      text: id => fill(task.blocks[id].parts, part => current.slots[id]?.[nameOf(part)]),
      initialText: id => fill(task.blocks[id].parts, part => part.initial),
      save: () => workspace ? Blockly.serialization.workspaces.save(workspace) : saved,
      // 手機逐步執行時收起工具箱，把空間留給正在跑的積木。
      setWatching(on) {
        if (!workspace) return;
        const hide = on && narrow;
        if (on) unguide();
        host.toggleAttribute('data-watching', hide);
        workspace.getFlyout().setVisible(!hide);
        Blockly.svgResize(workspace);
        workspace.resize();
      },
      // Blockly 的事件會晚一拍。執行前先讀畫布，剛放下積木就按執行也不會跑到舊的排法。
      flush,
      zoom(step) { workspace?.zoomCenter(step); },
      canUndo: () => Boolean(workspace?.getUndoStack().length),
      canRedo: () => Boolean(workspace?.getRedoStack().length),
      undo() { workspace?.undo(false); onHistory?.(); },
      redo() { workspace?.undo(true); onHistory?.(); },
      // 主程式與各個函式輪流置中；只有主程式時就是回到起點。
      center() {
        if (!workspace) return;
        const tops = workspace.getTopBlocks(false).filter(item => isHat(item.type));
        const order = ['studio_start', ...(ownHat ? [typeOf(ownHat)] : []), ...(task.procedures || []).map(item => typeOf(item.id))];
        const stops = tops.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
        const block = stops[(stops.findIndex(item => item.type === lastStop) + 1) % stops.length];
        if (!block) return;
        lastStop = block.type;
        show(block);
      },
      define(id) {
        current.program.push(id);
        saved = null;
        if (!workspace) return;
        quiet = true;
        try {
          const index = current.program.filter(item => task.blocks[item].define).length - 1;
          Blockly.serialization.blocks.append({ type: typeOf(id), ...definePlace(index), deletable: false }, workspace);
        } finally { quiet = false; }
        workspace.clearUndo();
        known = '';
      },
      clear() {
        const definitionsOnBoard = current.program.filter(id => task.blocks[id].define);
        const slots = Object.fromEntries(Object.entries(task.blocks).map(([id, block]) => [id, initial(block)]));
        current = { program: definitionsOnBoard, parents: {}, branchChoices: [null, null], slots, loose: [], looseCount: 0 };
        saved = null;
        if (!workspace) return;
        Blockly.Events.setGroup(true);
        try {
          for (const block of workspace.getTopBlocks(false)) {
            if (isHat(block.type) && !block.isDeletable()) block.getNextBlock()?.dispose(false);
            else block.dispose(false);
          }
        } finally { Blockly.Events.setGroup(false); }
      },
      setChallenge(on) {
        challenge = on;
        if (!workspace) return;
        workspace.updateToolbox(toolbox());
        renderCategories();
      }
    };
  }

  window.BlockStudio = {
    lessons, prepare, solution, initial, readSlots, checkSlots, branchAnswer, outdated, sameMeaning, create,
    ready: () => Boolean(window.Blockly?.inject && typeof ResizeObserver === 'function')
  };
  for (const [key, config] of Object.entries({ ...window.BlockProgramTasks, ...window.BlockProgramPractice })) {
    if (Object.hasOwn(lessons, key)) config.studio = lessons[key];
  }
})();

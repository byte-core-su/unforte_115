(() => {
  'use strict';

  const task = (blocks, cases, pass, columns, fields = []) => ({ blocks, cases, pass, columns, fields });
  const example = (name, values) => ({ name, values });
  const declareFor = (config, dependencies) => {
    for (const [id, names] of Object.entries(dependencies)) config.blocks[id].variables = names;
    config.variables = [...new Set(Object.values(dependencies).flat())];
  };
  const field = (key, label, min, max) => ({ key, label, min, max });
  const readInput = (key, label) => state => {
    const value = state.input[key];
    if (!Number.isFinite(value)) throw new Error(`請輸入「${label}」的數值。`);
    state[key] = value;
    (state.inputReads ??= []).push({ label, value });
  };
  const repeat = (count, action) => { for (let index = 0; index < count; index++) action(index); };
  const shuffle = values => {
    const pool = [...values];
    return values.map(() => pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  };
  const sequence = count => Array.from({ length: count }, (_, index) => index + 1);
  const same = (left, right) => left?.length === right.length && left.every((value, index) => value === right[index]);
  const list = values => values?.join('、') || '空清單';
  const resetNumber = state => { state.number = 0; };
  const resetTotal = state => { state.total = 0; };
  const averageTarget = 3;
  const addition = id => ({ id, choices: { number: '數字', n: 'N', total: '總和' }, solution: ['total', 'number'] });
  function addNumbers(state, _, [left, right]) {
    if (state.n === undefined) throw new Error('請在迴圈前放入「讀取輸入值，存入 N」積木。');
    if (state.number === undefined || state.total === undefined) throw new Error('請先把數字與總和都設為 0。');
    repeat(state.n, () => {
      state.number++;
      state.total = state[left] + state[right];
      state.rows.push([state.number, state.total]);
    });
  }
  const shape = state => {
    state.points = [[0, 0]];
    state.heading = 0;
  };
  const move = (state, length) => {
    const [x, y] = state.points.at(-1);
    state.points.push([x + length * Math.cos(state.heading), y + length * Math.sin(state.heading)]);
  };
  const turn = (state, angle) => { state.heading += angle * Math.PI / 180; };
  const polygon = (state, edges, angle) => repeat(edges, () => { move(state, 35); turn(state, angle); });
  const closed = points => Boolean(points?.length > 2 && Math.hypot(...points.at(-1)) < 0.001);

  function practice(config, title, goal, views) {
    config.title = title;
    config.goal = goal;
    config.shufflePalette = true;
    for (const [id, view] of Object.entries(views)) config.blocks[id] = { run: config.blocks[id], view };
    return config;
  }

  const sequenceAverage = task({
    readA: readInput('a', 'A'),
    readB: readInput('b', 'B'),
    calculate: state => {
      if (state.a === undefined || state.b === undefined) throw new Error('請先讀取 A 和 B，再計算平均數。');
      state.mean = (state.a + state.b) / 2;
    },
    report: state => {
      if (state.mean === undefined) throw new Error('請先計算平均數，再顯示結果。');
      state.text = `平均數是 ${state.mean}`;
    }
  }, [example('整數結果', { a: 14, b: 24 }), example('小數結果', { a: 9, b: 16 })],
  state => state.text === `平均數是 ${(state.input.a + state.input.b) / 2}`, [],
  [field('a', 'A', 0, 100), field('b', 'B', 0, 100)]);
  practice(sequenceAverage, '動手做：計算兩數的平均', ['readA', 'readB', 'calculate', 'report'], {
    readA: ['variable', 'stack', '讀取第一個數，存入 [A]'],
    readB: ['variable', 'stack', '讀取第二個數，存入 [B]'],
    calculate: ['variable', 'stack', '變數 [平均數] 設為 {(A + B) ÷ 2}'],
    report: ['looks', 'stack', '說出 {平均數}']
  });

  const weightedScore = ({ hw, test, daily }) => (hw * 2 + test * 2 + daily) / 5;
  const branchTask = practice(task({
    readHomework: readInput('hw', '作業'),
    readTest: readInput('test', '測驗'),
    readDaily: readInput('daily', '平時'),
    calculate: state => {
      if ([state.hw, state.test, state.daily].includes(undefined)) throw new Error('請先分別讀取作業、測驗和平時成績，再計算總分。');
      state.score = weightedScore(state);
    },
    report: state => {
      if (!state.outcome) throw new Error('請先判斷結果，再顯示總分和是否及格。');
      state.text = `總分 ${state.score}｜${state.outcome}`;
    }
  }, [example('剛好 60 分', { hw: 50, test: 60, daily: 80 }),
    example('低於 60 分', { hw: 50, test: 60, daily: 75 })],
  state => {
    const expected = weightedScore(state.input);
    return state.text === `總分 ${expected}｜${expected >= 60 ? '及格' : '未及格'}`;
  }, [], [field('hw', '作業', 0, 100), field('test', '測驗', 0, 100), field('daily', '平時', 0, 100)]),
  '動手做：判斷成績是否及格', ['readHomework', 'readTest', 'readDaily', 'calculate', 'choose', 'report'], {
    readHomework: ['variable', 'stack', '讀取作業成績，存入 [作業]'],
    readTest: ['variable', 'stack', '讀取測驗成績，存入 [測驗]'],
    readDaily: ['variable', 'stack', '讀取平時成績，存入 [平時]'],
    calculate: ['variable', 'stack', '變數 [總分] 設為 {作業 × 0.4 + 測驗 × 0.4 + 平時 × 0.2}'],
    report: ['looks', 'stack', '說出 {總分和結果}']
  });

  const repeatTask = practice(task({
    readN: readInput('n', 'N'),
    resetNumber, resetTotal, addNumbers,
    report: state => {
      if (!state.rows.length) throw new Error('請先執行累加，再顯示總和。');
      if (state.n === undefined) throw new Error('還不知道要加到多少。請先放「讀取輸入值，存入 N」。');
      state.text = `1 加到 ${state.n} 的總和是 ${state.total}`;
    }
  }, [example('只加一個數', { n: 1 }), example('加五個數', { n: 5 })],
  state => state.rows.length === state.input.n &&
    state.text === `1 加到 ${state.input.n} 的總和是 ${state.input.n * (state.input.n + 1) / 2}`,
  ['目前的數字', '累計總和'], [field('n', 'N', 1, 20)]),
  '動手做：用迴圈從 1 加到 N', ['readN', 'resetNumber', 'resetTotal', 'addNumbers', 'report'], {
    readN: ['variable', 'stack', '讀取輸入值，存入 [N]'],
    resetNumber: ['variable', 'stack', '變數 [數字] 設為 {0}'],
    resetTotal: ['variable', 'stack', '變數 [總和] 設為 {0}'],
    addNumbers: ['control', 'loop', '重複 {N} 次',
      [['variable', '變數 [數字] 改變 {1}'], ['variable', '變數 [總和] 設為 {（□ ＋ □）}']]],
    report: ['looks', 'stack', '說出 {總和}']
  });

  const shuffleTask = practice(task({
    setup: state => { state.source = [...state.input.data]; state.shuffled = []; },
    pick: state => {
      if (!state.source) throw new Error('還沒有牌可以抽。請先放「建立原牌堆，清空新牌堆」。');
      if (!state.source.length) throw new Error('原牌堆已經沒有牌。');
      state.index = Math.floor(Math.random() * state.source.length);
    },
    add: state => {
      if (state.index === undefined) throw new Error('請先隨機選出牌的位置。');
      state.shuffled.push(state.source[state.index]);
      state.added = true;
    },
    remove: state => {
      if (!state.added) throw new Error('請先把這張牌放進新牌堆，再從原牌堆刪除。');
      const [card] = state.source.splice(state.index, 1);
      state.rows.push([state.index + 1, card, list(state.source), list(state.shuffled)]);
      state.index = undefined;
      state.added = false;
      if (!state.source.length) state.text = `洗牌完成：${list(state.shuffled)}`;
    }
  }, [example('兩張 3', { data: [1, 2, 3, 3] }), example('兩對相同的牌', { data: [4, 4, 7, 7] })],
  state => state.source?.length === 0 && same([...state.shuffled].sort(), [...state.input.data].sort()),
  ['抽出的項次', '牌面', '剩餘原牌堆', '新牌堆']),
  '動手做：用積木洗牌', ['setup', 'pick', 'add', 'remove'], {
    setup: ['list', 'stack', '建立 [原牌堆]，清空 [新牌堆]'],
    pick: ['variable', 'stack', '變數 [項次] 設為 {隨機取數 1 到原牌堆長度}'],
    add: ['list', 'stack', '添加 {原牌堆的第 項次 項} 到 [新牌堆]'],
    remove: ['list', 'stack', '刪除 [原牌堆] 的第 {項次} 項']
  });
  shuffleTask.loop = { before: ['setup'], times: shuffleTask.cases[0].values.data.length };

  const tasks = {
    '1150701.html': task({
      flag: shape,
      move: state => {
        if (!state.points) throw new Error('程式還不知道什麼時候開始。請先放黃色的「當綠旗被點擊」，再接「移動 10 點」。');
        move(state, 10);
        state.rows.push([state.points.at(-1)[0]]);
      },
      say: state => { state.text = '出發！'; }
    }, [example('綠旗測試', {})], state => state.rows[0]?.[0] === 10, ['移動後的 x 座標']),

    '1150702.html': task({
      readN: readInput('n', 'N'),
      reset: state => { resetNumber(state); resetTotal(state); },
      loop: addNumbers,
      calculate: state => {
        if (!state.rows.length) throw new Error('請先從 1 累加到 N，再用總和除以 N。');
        if (state.n === undefined) throw new Error('還不知道 N 是多少，算不出平均。請先放「讀取輸入值，存入 N」。');
        state.mean = state.total / state.n;
      },
      report: state => {
        if (!state.branch) throw new Error('請先比較平均與門檻，再顯示結果。');
        state.text = `1 加到 ${state.n} 的總和 ${state.total}｜平均 ${state.mean}｜${state.branch}`;
      }
    }, [example('從 1 加到 3', { n: 3 }), example('從 1 加到 5', { n: 5 })],
    state => {
      const { n } = state.input;
      const total = n * (n + 1) / 2;
      const mean = total / n;
      return state.rows.length === n && state.text === `1 加到 ${n} 的總和 ${total}｜平均 ${mean}｜${mean >= averageTarget ? '達標' : '未達標'}`;
    }, ['目前加到', '累計總和'],
    [field('n', '累加到 N', 1, 20)]),

    '1150703.html': task({
      readEdges: readInput('edges', '邊數'),
      calculateAngle: state => {
        if (!Number.isInteger(state.edges) || state.edges < 3 || state.edges > 12) throw new Error('請先讀入 3 到 12 的整數邊數。');
        state.angle = 360 / state.edges;
      },
      pen: shape,
      draw: state => {
        const { edges, angle } = state;
        if (edges === undefined || angle === undefined) throw new Error('請先讀入邊數，再算出每次轉角。');
        if (!state.points) throw new Error('請先清除筆跡並下筆。');
        polygon(state, edges, angle);
        state.text = `走了 ${edges} 條邊｜圖形${closed(state.points) ? '閉合' : '未閉合'}`;
      },
      drawOnce: state => {
        if (state.angle === undefined) throw new Error('請先把輸入值存入「每次轉角」。');
        if (!state.points) throw new Error('請先清除筆跡並下筆。');
        polygon(state, 1, state.angle);
      }
    }, [example('三角形', { edges: 3 }), example('五邊形', { edges: 5 }), example('七邊形', { edges: 7 })],
    state => closed(state.points) && state.points.length === state.input.edges + 1 && state.angle === 360 / state.input.edges, [],
    [field('edges', '邊數', 3, 12)]),

    '1150704.html': task({
      start: state => { shape(state); state.length = state.input.start; },
      update: state => { state.length += state.input.growth; },
      draw: state => {
        move(state, state.length);
        turn(state, 90);
        state.rows.push([state.rows.length + 1, state.length]);
      }
    }, [example('起始 0、每次加 10', { start: 0, growth: 10 }), example('起始 5、每次加 15', { start: 5, growth: 15 })],
    state => state.rows.length === 8 && state.rows.every(([round, length], index) =>
      length === state.input.start + state.input.growth * (index + (state.rows[0][1] === state.input.start ? 0 : 1))),
    ['輪次', '移動長度'], [field('start', '初始長度', 0, 80), field('growth', '每次增加', 1, 30)]),

    '1150705.html': task({
      readEdges: readInput('edges', 'N'),
      readCopies: readInput('copies', 'X'),
      pen: shape,
      draw: state => {
        const { edges, copies } = state;
        if (edges === undefined || copies === undefined) throw new Error('請先把邊數存入 N、圖形數存入 X。');
        if (!state.points) throw new Error('請先清除筆跡並下筆。');
        repeat(copies, () => {
          polygon(state, edges, 360 / edges);
          turn(state, 360 / copies);
        });
        state.text = `畫了 ${copies} 個正 ${edges} 邊形。`;
      },
      single: state => {
        if (state.edges === undefined) throw new Error('請先把邊數存入 N。');
        if (!state.points) throw new Error('請先清除筆跡並下筆。');
        polygon(state, state.edges, 360 / state.edges);
      }
    }, [example('三角形曼陀羅', { edges: 3, copies: 12 }), example('五邊形曼陀羅', { edges: 5, copies: 10 })],
    state => state.points?.length === state.input.edges * state.input.copies + 1, [],
    [field('edges', '邊數 N', 3, 12), field('copies', '圖形數 X', 2, 24)]),

    '1150706.html': task({
      readEdges: readInput('edges', '邊數'),
      readCopies: readInput('copies', '圖形數'),
      readWidth: readInput('width', '筆跡寬度'),
      draw: state => {
        if ([state.edges, state.copies, state.width].includes(undefined)) {
          throw new Error('請先分別讀取邊數、圖形數和筆跡寬度，再繪圖。');
        }
        shape(state);
        repeat(state.copies, () => {
          polygon(state, state.edges, 360 / state.edges);
          turn(state, 360 / state.copies);
        });
      },
      report: state => {
        if (!state.points) throw new Error('先畫防禦網。');
        const impact = [0, -20];
        const hit = state.points.slice(1).some(([x, y], index) => {
          const [a, b] = state.points[index];
          const dx = x - a, dy = y - b;
          const t = Math.max(0, Math.min(1, ((impact[0] - a) * dx + (impact[1] - b) * dy) / (dx * dx + dy * dy)));
          return Math.hypot(a + t * dx - impact[0], b + t * dy - impact[1]) <= state.width / 2 + 3;
        });
        state.text = `固定測試點：${hit ? '擋住' : '未擋住'}｜消耗量 ${state.copies * state.width}`;
        state.marker = impact;
      }
    }, [example('測試一', { edges: 3, copies: 2, width: 2 }), example('測試二', { edges: 5, copies: 2, width: 10 }),
      example('測試三', { edges: 5, copies: 4, width: 12 })],
    state => Boolean(state.text && state.points?.length === state.input.edges * state.input.copies + 1), [],
    [field('edges', '邊數', 3, 12), field('copies', '圖形數', 1, 24), field('width', '筆跡寬度', 1, 30)]),

    '1150801.html': task({
      start: state => { state.index = 1; },
      compare: state => {
        if (state.index === undefined) throw new Error('先設定搜尋的起點。');
        while (state.index <= state.input.data.length) {
          const value = state.input.data[state.index - 1];
          state.rows.push([state.index, value]);
          if (value === state.input.target) { state.found = state.index; break; }
          state.index++;
        }
      },
      report: state => {
        if (!state.rows.length) throw new Error('先執行逐項比對。');
        state.text = state.found ? `找到，位置是第 ${state.found} 項。` : '全部比完，找不到。';
      }
    }, [example('找到數值 7', { data: [4, 7, 9, 7], target: 7 }), example('找不到數值 8', { data: [4, 7, 9, 7], target: 8 })],
    state => Boolean(state.text) && state.rows.length === (state.found || state.input.data.length), ['索引', '比對的值']),

    '1150802.html': task({
      notes: state => { state.melody = [60, 60, state.input.note, 67]; state.notes = []; state.index = 1; },
      play: state => {
        if (!state.melody || state.index === undefined) throw new Error('先建立音符清單並把索引設為 1。');
        while (state.index <= state.melody.length) {
          const note = state.melody[state.index - 1];
          state.notes.push(note);
          state.rows.push([state.index, note]);
          state.index++;
        }
        state.text = '已依索引順序讀完音符。';
      },
      first: state => { state.notes?.push(state.melody[0]); }
    }, [example('原旋律', { note: 67 }), example('改第 3 個音', { note: 69 })],
    state => same(state.notes, [60, 60, state.input.note, 67]), ['索引', '音符值'], [field('note', '第 3 個音符', 48, 84)]),

    '1150803.html': task({
      reset: resetTotal,
      sum: state => {
        if (state.total === undefined) throw new Error('先把總和設為 0。');
        state.input.data.forEach((value, index) => { state.total += value; state.rows.push([index + 1, value, state.total]); });
      },
      guard: state => {
        if (!state.input.data.length) { state.stopped = true; state.text = '沒有資料，無法計算平均。'; }
      },
      average: state => {
        if (!state.input.data.length) throw new Error('除以 0。請在除法前先判斷空清單。');
        if (state.total === undefined) throw new Error('先算出總和。');
        state.average = state.total / state.input.data.length;
        state.text = `總和 ${state.total}｜平均 ${Number(state.average.toFixed(2))}`;
      }
    }, [example('120、80、150', { data: [120, 80, 150] }), example('只有 80', { data: [80] }), example('空清單', { data: [] })],
    state => state.input.data.length ? state.rows.length === state.input.data.length &&
      state.total === state.input.data.reduce((sum, value) => sum + value, 0) && state.average === state.total / state.input.data.length :
      state.stopped === true, ['項次', '讀到的值', '累計總和']),

    '1150804.html': task({
      setup: state => { state.pool = sequence(30); state.chosen = []; },
      pick: state => {
        if (!state.pool?.length) throw new Error('先建立候選清單。');
        state.index = Math.floor(Math.random() * state.pool.length);
      },
      add: state => {
        if (state.index === undefined) throw new Error('先選一個項次。');
        state.chosen.push(state.pool[state.index]);
      },
      remove: state => {
        if (state.index === undefined) throw new Error('先選一個項次。');
        const before = state.pool.length;
        const [removed] = state.pool.splice(state.index, 1);
        state.rows.push([state.rows.length + 1, removed, `${before} → ${state.pool.length}`, state.chosen.length]);
      }
    }, [example('抽 4 名隊員', {})],
    state => state.pool?.length === 26 && state.chosen?.length === 4 && new Set(state.chosen).size === 4 &&
      state.rows.every((row, index) => row[1] === state.chosen[index] && row[3] === index + 1),
    ['輪次', '抽到的座號', '候選人數', '已選人數']),

    '1150805.html': task({
      copy: state => { state.values = [...state.input.data]; },
      sort: state => {
        if (!state.values) throw new Error('先建立待排序清單。');
        const { values } = state;
        for (let end = values.length - 1; end > 0; end--) {
          for (let index = 0; index < end; index++) {
            const [left, right] = [values[index], values[index + 1]];
            if (left > right) [values[index], values[index + 1]] = [right, left];
            state.rows.push([values.length - end, `${left}、${right}`, left > right ? '交換' : '不交換', list(values)]);
          }
        }
      },
      report: state => { if (state.values) state.text = list(state.values); }
    }, [example('7、3、5、2', { data: [7, 3, 5, 2] }), example('含重複值', { data: [4, 2, 4, 1, 2] })],
    state => Boolean(state.text) && state.text === list(state.values) && same(state.values, [...state.input.data].sort((a, b) => a - b)),
    ['輪次', '比較', '動作', '清單']),

    '1150806.html': task({
      inventory: state => { state.inventory = sequence(state.input.stock); },
      shuffle: state => {
        if (!state.inventory) throw new Error('先建立裝備庫。');
        state.deck = shuffle(state.inventory);
      },
      deal: state => {
        if (!state.deck) throw new Error('先洗牌再分配。');
        if (state.deck.length < state.input.count * 2) {
          state.text = '裝備不足，停止分配與對決。';
          state.stopped = true;
          return;
        }
        state.team = state.deck.slice(0, state.input.count);
        state.enemy = state.deck.slice(state.input.count, state.input.count * 2);
      },
      duel: state => {
        if (!state.team) throw new Error('先分配裝備。');
        state.team.forEach((value, index) => {
          const opponent = state.enemy[index];
          state.rows.push([index + 1, value, opponent, value > opponent ? '小隊得分' : '對手得分']);
        });
        const assigned = [...state.team, ...state.enemy];
        const remaining = state.deck.length - assigned.length;
        const unique = new Set(assigned).size === assigned.length;
        state.text = `小隊：${list(state.team)}｜對手：${list(state.enemy)}｜未分配 ${remaining} 件｜${unique ? '兩隊裝備沒有重複' : '有重複裝備'}`;
      }
    }, [example('足夠有剩', { stock: 24, count: 6 }), example('數量不足', { stock: 8, count: 6 }),
      example('剛好分完', { stock: 12, count: 6 })],
    state => state.input.stock < state.input.count * 2 ? state.stopped === true && !state.rows.length :
      state.rows.length === state.input.count && new Set([...state.team, ...state.enemy]).size === state.input.count * 2,
    ['輪次', '小隊裝備', '對手裝備', '結果'], [field('stock', '庫存數', 1, 24), field('count', '每隊需求', 1, 12)])
  };

  tasks['1150704.html'].loop = { before: ['start'], times: 8 };
  tasks['1150804.html'].loop = { before: ['setup'], times: 4 };

  // Delimiters describe the shapes of fixed values, variable menus, and conditions.
  const views = {
    '1150701.html': {
      goal: ['flag', 'move'],
      flag: ['event', 'hat', '當 ⚑ 被點擊'],
      move: ['motion', 'stack', '移動 {10} 點'],
      say: ['looks', 'stack', '說出 {出發！}']
    },
    '1150702.html': {
      goal: ['readN', 'reset', 'loop', 'calculate', 'branch', 'report'],
      readN: ['variable', 'stack', '讀取輸入值，存入 [N]'],
      reset: ['variable', 'stack', '變數 [數字] 和 [總和] 都設為 {0}'],
      loop: ['control', 'loop', '重複 {N} 次',
        [['variable', '變數 [數字] 改變 {1}'], ['variable', '變數 [總和] 設為 {（□ ＋ □）}']]],
      calculate: ['variable', 'stack', '變數 [平均] 設為 {總和 ÷ N}'],
      report: ['looks', 'stack', '說出 {總和、平均與達標結果}']
    },
    '1150703.html': {
      goal: ['readEdges', 'calculateAngle', 'pen', 'draw'],
      readEdges: ['variable', 'stack', '讀取邊數，存入 [邊數]'],
      calculateAngle: ['variable', 'stack', '變數 [每次轉角] 設為 {360 ÷ 邊數}'],
      pen: ['pen', 'stack', '筆跡全部清除並下筆'],
      draw: ['control', 'loop', '重複 {邊數} 次', [['motion', '移動 {35} 點'], ['motion', '右轉 ↻ {每次轉角} 度']]],
      drawOnce: ['motion', 'stack', '移動 {35} 點，再右轉 ↻ {每次轉角} 度']
    },
    '1150704.html': {
      goal: ['start', 'update', 'draw'],
      start: ['variable', 'stack', '變數 [長度] 設為 {初始長度}，清除筆跡'],
      update: ['variable', 'stack', '變數 [長度] 改變 {每次增加}'],
      draw: ['motion', 'stack', '移動 {長度} 點，再右轉 ↻ {90} 度']
    },
    '1150705.html': {
      goal: ['readEdges', 'readCopies', 'pen', 'draw'],
      readEdges: ['variable', 'stack', '讀取邊數，存入 [N]'],
      readCopies: ['variable', 'stack', '讀取圖形數，存入 [X]'],
      pen: ['pen', 'stack', '筆跡全部清除並下筆'],
      draw: ['control', 'loop', '重複 {X} 次', [['custom', '畫正 {N} 邊形'], ['motion', '右轉 ↻ {360 ÷ X} 度']]],
      single: ['custom', 'stack', '畫正 {N} 邊形']
    },
    '1150706.html': {
      goal: ['readEdges', 'readCopies', 'readWidth', 'draw', 'report'],
      readEdges: ['variable', 'stack', '讀取邊數，存入 [邊數]'],
      readCopies: ['variable', 'stack', '讀取圖形數，存入 [圖形數]'],
      readWidth: ['variable', 'stack', '讀取筆跡寬度，存入 [筆跡寬度]'],
      draw: ['custom', 'stack', '畫幾個圖形 {圖形數}'],
      report: ['looks', 'stack', '說出 {防禦結果與消耗量}']
    },
    '1150801.html': {
      goal: ['start', 'compare', 'report'],
      start: ['variable', 'stack', '變數 [位置] 設為 {1}'],
      compare: ['control', 'loop', '重複直到 <找到目標或比完清單>', [['list', '比對 [清單] 的第 {位置} 項'], ['variable', '若不相同，[位置] 改變 {1}']]],
      report: ['looks', 'stack', '說出 {找到的位置或找不到}']
    },
    '1150802.html': {
      goal: ['notes', 'play'],
      notes: ['list', 'stack', '建立 [音符清單]，變數 [索引] 設為 {1}'],
      play: ['control', 'loop', '重複 {音符清單的長度} 次', [['music', '演奏音符 {目前音符} 持續 {一拍}'], ['variable', '變數 [索引] 改變 {1}']]],
      first: ['music', 'stack', '演奏音符 {清單第 1 項}']
    },
    '1150803.html': {
      goal: ['reset', 'sum', 'guard', 'average'],
      reset: ['variable', 'stack', '變數 [總和] 設為 {0}'],
      sum: ['control', 'loop', '重複 {清單的長度} 次', [['variable', '變數 [總和] 設為 {(總和 + 目前項目)}']]],
      guard: ['control', 'loop', '如果 <清單的長度 = 0> 那麼', [['looks', '說出 {沒有資料，無法計算平均}'], ['control', '停止 [這個程式]']]],
      average: ['looks', 'stack', '說出 {總和} 和 {總和 ÷ 清單的長度}']
    },
    '1150804.html': {
      goal: ['setup', 'pick', 'add', 'remove'],
      setup: ['list', 'stack', '建立 [候選清單]，刪除 [已選] 的所有項目'],
      pick: ['variable', 'stack', '變數 [項次] 設為 {隨機取數 1 到候選長度}'],
      add: ['list', 'stack', '添加 {候選清單的第 項次 項} 到 [已選]'],
      remove: ['list', 'stack', '刪除 [候選清單] 的第 {項次} 項']
    },
    '1150805.html': {
      goal: ['copy', 'sort', 'report'],
      copy: ['list', 'stack', '將輸入資料逐項添加到 [待排序清單]'],
      sort: ['control', 'loop', '重複 {清單長度減 1} 輪', [
        ['list', '從第 1 項開始，逐對比較尚未排好的相鄰項'],
        ['control', '每次比較時，如果 <前項大於後項> 那麼交換兩項'],
        ['list', '這輪排好最後一項，下一輪少比較一對']
      ]],
      report: ['looks', 'stack', '說出 {排序後的清單}']
    },
    '1150806.html': {
      goal: ['inventory', 'shuffle', 'deal', 'duel'],
      inventory: ['custom', 'stack', '建立裝備庫 {庫存數}'],
      shuffle: ['custom', 'stack', '洗牌'],
      deal: ['custom', 'stack', '分配裝備 {每隊需求}'],
      duel: ['custom', 'stack', '逐項對決']
    }
  };
  for (const [page, { goal, ...blocks }] of Object.entries(views)) {
    const task = tasks[page];
    task.goal = goal;
    for (const [id, view] of Object.entries(blocks)) task.blocks[id] = { run: task.blocks[id], view };
  }
  function addBranch(config, id, score, label, resultKey, { threshold = 60, yes = '及格', no = '未及格' } = {}) {
    const outcomes = { unqualified: no, qualified: yes };
    config.branch = { id, outcomes, solution: ['qualified', 'unqualified'] };
    config.blocks[id] = {
      view: ['control', 'stack', `如果 <${label} ≥ ${threshold}> 那麼`],
      run(state, choices) {
        const value = score(state);
        if (value === undefined) throw new Error(`請先算出${label}，再判斷是否${yes}。`);
        const [then, otherwise] = choices || [];
        if (!Object.hasOwn(outcomes, then) || !Object.hasOwn(outcomes, otherwise) || then === otherwise) {
          throw new Error('請在「那麼」和「否則」各放入一塊設定結果的積木。');
        }
        state[resultKey] = outcomes[value >= threshold ? then : otherwise];
      }
    };
  }
  addBranch(branchTask, 'choose', state => state.score, '總分', 'outcome');
  addBranch(tasks['1150702.html'], 'branch', state => state.mean, '平均', 'branch',
    { threshold: averageTarget, yes: '達標', no: '未達標' });
  // Variable dependencies include reads inside loops, conditions and output blocks.
  declareFor(sequenceAverage, { readA: ['A'], readB: ['B'], calculate: ['A', 'B', '平均數'], report: ['平均數'] });
  declareFor(branchTask, {
    readHomework: ['作業'], readTest: ['測驗'], readDaily: ['平時'], calculate: ['作業', '測驗', '平時', '總分'],
    choose: ['總分', '結果'], report: ['總分', '結果']
  });
  declareFor(repeatTask, {
    readN: ['N'], resetNumber: ['數字'], resetTotal: ['總和'], addNumbers: ['N', '數字', '總和'], report: ['總和']
  });
  declareFor(shuffleTask, { pick: ['項次'], add: ['項次'], remove: ['項次'] });
  declareFor(tasks['1150702.html'], {
    readN: ['N'], reset: ['數字', '總和'], loop: ['N', '數字', '總和'], calculate: ['N', '總和', '平均'],
    branch: ['平均', '結果'], report: ['總和', '平均', '結果']
  });
  declareFor(tasks['1150703.html'], {
    readEdges: ['邊數'], calculateAngle: ['邊數', '每次轉角'], draw: ['邊數', '每次轉角'], drawOnce: ['每次轉角']
  });
  declareFor(tasks['1150704.html'], { start: ['長度'], update: ['長度'], draw: ['長度'] });
  declareFor(tasks['1150705.html'], {
    readEdges: ['N'], readCopies: ['X'], draw: ['N', 'X'], single: ['N']
  });
  declareFor(tasks['1150706.html'], {
    readEdges: ['邊數'], readCopies: ['圖形數'], readWidth: ['筆跡寬度'],
    draw: ['邊數', '圖形數', '筆跡寬度'], report: ['圖形數', '筆跡寬度']
  });
  declareFor(tasks['1150801.html'], { start: ['位置'], compare: ['位置'], report: ['位置'] });
  declareFor(tasks['1150802.html'], { notes: ['索引'], play: ['索引'] });
  declareFor(tasks['1150803.html'], { reset: ['總和'], sum: ['總和'], average: ['總和'] });
  declareFor(tasks['1150804.html'], { pick: ['項次'], add: ['項次'], remove: ['項次'] });

  repeatTask.addition = addition('addNumbers');
  tasks['1150702.html'].addition = addition('loop');
  // handIn：比對通過後要複製試跑紀錄；cases：前幾組測試資料都要有紀錄；retest：再加一筆只改一個數字的重測。
  // retestScore：重測的原組要從三組實測裡選，分數最低的那幾組才算；擋不住的沒有分數。
  // 選得對不對，執行以後才說：retestHint 是選之前的提醒，retestMiss 是選了沒分數的組，retestMore 是還有更低分的組。
  tasks['1150702.html'].toolbar = { runTarget: 2, handIn: true };
  tasks['1150702.html'].draftVersion = 1;
  tasks['1150703.html'].toolbar = { requiredRuns: 2, change: '換成另一個圖形的邊數', handIn: true };
  tasks['1150704.html'].toolbar = { runTarget: 2, compareEdits: true, change: '把增加長度的積木換到「移動」的另一側', handIn: true };
  tasks['1150705.html'].toolbar = { runTarget: 2, change: '換一組繪圖參數', handIn: true };
  tasks['1150706.html'].toolbar = { cases: 3, retest: true, handIn: true };
  tasks['1150706.html'].retestScore = ({ copies, width }, { text }) => /：擋住/.test(text) ? copies * width : null;
  tasks['1150706.html'].retestHint = '先找出擋住的組別，再比較消耗量';
  tasks['1150706.html'].retestMiss = '沒有擋住測試點。先排除沒擋住的組別';
  tasks['1150706.html'].retestMore = '擋得住，但還可以更省。再比較擋住的組別';
  tasks['1150801.html'].toolbar = { cases: 2, handIn: true };
  tasks['1150802.html'].toolbar = { requiredRuns: 2, change: '改第 3 個音', handIn: true };
  tasks['1150803.html'].toolbar = { cases: 3, handIn: true };
  tasks['1150804.html'].toolbar = { handIn: true };
  tasks['1150805.html'].toolbar = { cases: 2, handIn: true };
  tasks['1150806.html'].toolbar = { cases: 3, retest: true, handIn: true };
  // 寫進試跑紀錄的核算，老師不用重算就能對照。程式判斷正確才寫。
  tasks['1150806.html'].reportNote = ({ stock, count }) => `核算：兩隊共需 ${count * 2} 件，庫存 ${stock} 件，${stock < count * 2 ? `短缺 ${count * 2 - stock} 件` : `剩 ${stock - count * 2} 件`}。`;
  branchTask.legacyBlocks = { read: ['readHomework', 'readTest', 'readDaily'] };
  tasks['1150706.html'].legacyBlocks = { configure: ['readEdges', 'readCopies', 'readWidth'] };
  shuffleTask.toolbar = { handIn: true };
  tasks['1150806.html'].shufflePalette = true;

  const programFlows = {
    '1150701.html': ['點綠旗啟動程式', '讓角色向前移動 10 點', '確認角色的新位置'],
    '1150702.html': ['讀取輸入值，存入變數 N', '將數字和總和都設為 0',
      { label: '重複 N 次，從 1 累加到 N', loop: ['數字加 1', '總和 = 總和 + 數字'] },
      '用總和 ÷ N 算出平均',
      { label: `平均是否大於或等於 ${averageTarget}？`, branches: ['是 → 達標', '否 → 未達標'] },
      '顯示總和、平均和達標結果'],
    '1150703.html': ['讀取輸入，存入邊數', '將每次轉角設為 360 ÷ 邊數', '清除舊筆跡並下筆',
      { label: '重複指定的邊數', loop: ['畫一條邊', '轉向下一條邊'] }, '確認圖形是否閉合'],
    '1150704.html': ['設定起始長度和每次增加量', '清除筆跡並初始化長度',
      { label: '重複繪圖 8 次', loop: ['更新長度', '前進並右轉 90 度'] }, '觀察每輪移動長度'],
    '1150705.html': ['讀取邊數存入 N、圖形數存入 X', '清除舊筆跡並下筆',
      { label: '重複 X 次', loop: ['呼叫「畫正多邊形」，傳入 N', '右轉 360 ÷ X 度'] }, '觀察完整曼陀羅'],
    '1150706.html': ['讀取邊數', '讀取圖形數', '讀取筆跡寬度', '呼叫「畫防禦網」，傳入三個數值', '檢查固定測試點是否被擋住', '顯示防禦結果與消耗量'],
    '1150801.html': ['從清單第 1 項開始',
      { label: '逐項比對，直到找到或比完', loop: ['比對目前項目', '不同就移到下一項'] }, '回報找到的位置或找不到'],
    '1150802.html': ['建立音符清單，並把索引設為 1',
      { label: '依序讀取清單', loop: ['播放目前的音符', '索引加 1'] }, '讀完清單就停止'],
    '1150803.html': ['把總和設為 0', { label: '逐項讀取清單', loop: ['總和 = 總和 + 目前項目'] },
      { label: '清單的長度是 0 嗎？', branches: ['是 → 提示無法算平均並結束', '否 → 繼續'] },
      '用總和 ÷ 筆數求平均，顯示總和與平均'],
    '1150804.html': ['把座號 1 到 30 放進候選清單，清空已選清單',
      { label: '重複抽 4 次', loop: ['從候選清單隨機選一個項次', '把抽到的人加入已選清單', '從候選清單刪除這一項'] },
      '確認已選清單有 4 人且沒有重複'],
    '1150805.html': ['把原始資料複製到待排序清單',
      { label: '重複「清單長度減 1」輪', loop: ['從第 1 項開始，逐對比較未排好的相鄰項', '每次比較時，左邊較大就交換', '每輪排好最後一項，下一輪少比較一對'] },
      '顯示從小到大的清單'],
    '1150806.html': ['呼叫「建立裝備庫」，傳入庫存數', '呼叫「洗牌」，打亂裝備順序',
      { label: '呼叫「分配裝備」：裝備夠兩隊分配嗎？', branches: ['夠 → 分給兩隊', '不夠 → 顯示裝備不足並結束'] },
      '呼叫「逐項對決」，顯示每輪結果和剩餘裝備']
  };
  for (const [page, flow] of Object.entries(programFlows)) tasks[page].flow = flow;
  shuffleTask.flow = ['建立原牌堆，清空新牌堆',
    { label: `連續移牌 ${shuffleTask.loop.times} 次，直到原牌堆清空`, loop: ['隨機選一張牌', '加入新牌堆', '從原牌堆刪除這張牌'] },
    '核對每種牌的張數'];

  const guidance = {
    '1150701.html': ['讓角色在[[指定事件]]發生後[[移動 10 點]]。', '角色位置改變，[[只有啟動事件之後]]才執行動作。', '觀察角色是否真的移動；檢查[[事件與動作的前後關係]]。'],
    '1150702.html': ['讀入 [[N]]，從 [[1 累加到 N]]，求平均並判斷是否達標。', '每輪有累加值，最後顯示[[總和、平均與判斷結果]]。', '比較累加表的第一個不同位置，再檢查[[初始化、迴圈內更新及判斷分支]]。'],
    '1150703.html': ['讓程式依輸入的[[邊數]]畫出[[閉合正多邊形]]。', '三角形及五邊形等不同設定能各自[[閉合]]。', '若線段數不符，先檢查[[重複次數]]；若線段數正確卻未閉合，檢查[[轉角]]。'],
    '1150704.html': ['每畫一段就依指定[[增加量更新長度]]，完成螺旋。', '[[移動距離逐輪變化]]，形成完整的螺旋路徑。', '查看第一輪與下一輪的距離差，再檢查[[更新長度的位置、移動值及轉角]]。'],
    '1150705.html': ['建立[[畫正多邊形]]的函式，再重複呼叫形成曼陀羅。', '每個小圖形閉合，[[圖形數隨輸入改變]]。', '先檢查[[函式定義]]能否畫好一個圖形，再檢查[[主程式的旋轉與重複次數]]。'],
    '1150706.html': ['建立[[畫防禦網]]函式，再用不同參數測試防禦效果。', '圖形依參數變化，回報[[能否擋住測試點與消耗量]]。', '確認傳入[[3 個參數]]後函式確實使用它們；再比對[[線段數、筆跡寬度與測試點]]。'],
    '1150801.html': ['[[逐項搜尋清單]]，找到目標即停止。', '找到時顯示[[正確項次]]；找不到時[[完成整份搜尋]]。', '檢查[[第一次比對的位置、位置變化及停止條件]]。'],
    '1150802.html': ['走訪[[音符清單]]，依序演奏每個音。', '依清單順序播放完，換音後能聽見[[對應位置的變化]]。', '比對讀取表中的[[索引與音符]]，確認每次迴圈讀的是下一項。'],
    '1150803.html': ['逐項累加清單資料並求平均，處理[[空清單]]。', '有資料時顯示[[總和與平均]]；空清單有提示且不除以零。', '先比對累加過程，再確認[[空清單的判斷位置與停止動作]]。'],
    '1150804.html': ['從候選清單抽出[[4 人且不重複]]。', '[[已選清單增加，候選清單減少]]，抽出的人不重複。', '比較兩份清單的長度，檢查[[添加及刪除的是不是同一項]]。'],
    '1150805.html': ['用[[相鄰比較]]把清單從小到大排序。', '排序後數值順序正確，[[原本的每種數值數量不變]]。', '從第一次不合理的相鄰比較開始，檢查[[交換條件與每輪比較範圍]]。'],
    '1150806.html': ['將裝備對決拆成 [[4 個函式]]，再由主程式依分工呼叫。', '充足時分配且對決，[[裝備不足時不進入對決]]，兩隊沒有重複裝備。', '確認是哪一個函式的結果不符，檢查[[前置資料、參數、清單操作與停止條件]]。']
  };
  const setGuidance = (config, [learningGoal, expectedOutcome, debugHint]) => Object.assign(config, { learningGoal, expectedOutcome, debugHint });
  for (const [page, messages] of Object.entries(guidance)) setGuidance(tasks[page], messages);
  setGuidance(sequenceAverage, ['讀入[[A、B 兩個數值]]，計算平均數。', '輸入不同數字時能得到各自的[[平均數]]。', '檢查是否[[讀入兩個數]]，再算平均並輸出。']);
  setGuidance(branchTask, ['依輸入的成績計算總分並[[判斷及格]]。', '[[及格與不及格]]資料分別輸出對應的結果。', '檢查[[變數、判斷條件與兩個分支]]。']);
  setGuidance(repeatTask, ['從 [[1 累加到 N]]。', '顯示[[每輪累加值及最後總和]]。', '檢查[[初始值、每輪目前數字與累加值]]。']);
  setGuidance(shuffleTask, ['將原牌堆中的牌[[隨機移到新牌堆]]。', '原牌堆清空，新牌堆[[保留每種牌的數量]]。', '檢查[[每輪選擇、添加及刪除的項次]]是否一致。']);

  const command = (category, label, run, variables = []) => ({
    view: [category, 'stack', label], run, variables
  });
  const controlled = (label, control, variables = []) => ({
    view: ['control', 'stack', label], control, variables
  });
  const procedure = (call, name, parameters, purpose, body) => ({ id: `define-${call}`, call, name, parameters, purpose, body });
  const definition = item => ({ view: ['custom', 'hat', `定義 ${item.name}${item.parameters.map(name => ` {${name}}`).join('')}`], define: true });
  const invocation = (item, args, variables = [], label = item.name) => ({
    view: ['custom', 'stack', `呼叫 ${label}`], definition: item.id, variables,
    invoke(state, body) {
      const previous = state.arguments;
      state.arguments = args(state);
      try { body(); } finally { state.arguments = previous; }
    }
  });
  const each = (count, body, state) => {
    for (let index = 0; index < count && !state.stopped; index++) body(index);
  };
  const needs = (value, name) => {
    if (value === undefined) throw new Error(`請先準備「${name}」需要的資料。`);
    return value;
  };

  function assembly(config, replacements = {}, children = {}, options = {}) {
    const procedures = options.procedures || [];
    replacements = { ...replacements, ...Object.fromEntries(procedures.map(item => [item.id, definition(item)])) };
    children = { ...children, ...Object.fromEntries(procedures.map(item => [item.id, item.body])) };
    const goal = [];
    const goalParents = {};
    function addGoal(id, parent) {
      goal.push(id);
      if (parent) goalParents[id] = parent;
      for (const child of children[id] || []) addGoal(child, id);
    }
    [...(options.goal || config.goal), ...procedures.map(item => item.id)].forEach(id => addGoal(id));
    const available = { ...config.blocks, ...replacements };
    const blocks = Object.fromEntries(goal.map(id => [id, available[id]]));
    const workspace = {
      ...config, assembly: undefined, freeAssembly: true, loop: undefined, shufflePalette: true,
      blocks, goal, goalParents, pass: options.pass || config.pass, addition: options.addition || config.addition,
      ...(procedures.length ? { procedures, draftVersion: 'functions-v1' } : {}),
      toolbar: { ...config.toolbar, compareFirst: false }
    };
    config.assembly = (_, draft) => {
      if (!draft || draft.parents || !Array.isArray(draft.blocks)) return { task: workspace, draft };
      const mapped = draft.blocks.flatMap(id => config.legacyBlocks?.[id] || [id]);
      const parents = {};
      const upgraded = [];
      const add = (id, parent) => {
        if (!Object.hasOwn(blocks, id)) return;
        upgraded.push(id);
        if (parent) parents[id] = parent;
        for (const child of children[id] || []) add(child, id);
      };
      if (config.loop) {
        const { before } = config.loop;
        mapped.slice(0, before.length).forEach(id => add(id));
        if (mapped.length > before.length) {
          upgraded.push('repeatBlock');
          mapped.slice(before.length).forEach(id => add(id, 'repeatBlock'));
        }
      } else mapped.forEach(id => add(id));
      return { task: workspace, draft: { ...draft, blocks: upgraded, parents } };
    };
  }

  function makeAccumulator(config, loopId) {
    assembly(config, {
      [loopId]: controlled('重複 {N} 次', (state, body) => each(needs(state.n, 'N'), body, state), ['N']),
      increment: command('variable', '變數 [數字] 改變 {1}', state => {
        state.number = needs(state.number, '數字') + 1;
      }, ['數字']),
      accumulate: command('variable', '用兩個值更新 [總和]', (state, _, [left, right]) => {
        state.total = needs(state[left], '加法左側') + needs(state[right], '加法右側');
        state.rows.push([state.number, state.total]);
      }, ['總和', '數字'])
    }, { [loopId]: ['increment', 'accumulate'] }, { addition: addition('accumulate'),
      pass: state => config.pass(state) && state.rows.every(([number, total], index) =>
        number === index + 1 && total === (index + 1) * (index + 2) / 2) });
  }
  // 新手鷹架：變數多的題目先備好其他變數，學生只需親手建立最關鍵的一個。
  const presetExcept = (config, own) => {
    config.presetVariables = config.variables.filter(name => name !== own);
  };
  presetExcept(tasks['1150702.html'], 'N');
  presetExcept(branchTask, '總分');
  tasks['1150701.html'].coach = { order: ['flag', 'move'], steps: {
    flag: '先放開始的積木。點一下黃色的「[[當綠旗被點擊]]」。',
    move: '再告訴角色要做什麼。點一下藍色的「[[移動 10 點]]」。',
    loose: '兩塊還沒接在一起。把「移動 10 點」拖到「[[當綠旗被點擊]]」下面，靠近就會接上。',
    order: '順序反了。程式從上往下做，請先點「移動 10 點」，再點「當綠旗被點擊」，兩塊就會[[交換位置]]。',
    run: '程式排好了。按「[[執行本組]]」，看看角色會怎樣。',
    compare: '角色動了。最後按「[[比對檢查]]」，確認結果正確。'
  } };
  const plainTalk = {
    '1150701.html': '「當綠旗被點擊」像起跑的槍聲，聽到後才開始做下面的動作。',
    '1150702.html': '變數像貼了名字的盒子，用來放會改變的數。「總和」盒子每一輪都多放進一個數。',
    '1150703.html': '迴圈像繞操場，每一圈都做同樣的動作：走一段，再轉個彎。',
    '1150704.html': '「長度」像愈接愈長的繩子，每走一段就再接長一點。',
    '1150705.html': '函式像蓋印章：先刻好一個圖形，之後要用就蓋一次。',
    '1150706.html': '參數像點飲料時說的甜度和冰塊。做法相同，說的數不同，成品就不同。',
    '1150801.html': '循序搜尋像在一排置物櫃找東西，從第 1 格開始開，找到就停。',
    '1150802.html': '清單像一排編號的座位，索引就是座號。說出座號，就知道輪到哪個音。',
    '1150803.html': '算總和像用一個存錢筒，每看到一筆就投進去，最後再除以筆數。',
    '1150804.html': '像從籤筒抽籤。抽出的籤不放回去，就不會重複抽到。',
    '1150805.html': '像排隊時相鄰兩人比身高，左邊比較高就交換位置。',
    '1150806.html': '像分組做海報，每人負責一件事，再由組長依序請大家完成。'
  };
  for (const [page, text] of Object.entries(plainTalk)) tasks[page].plainTalk = text;
  // 逐步執行時要顯示的資料：[名稱, 狀態欄位或取值函式]。
  const size = key => state => state[key]?.length;
  const position = state => state.index === undefined ? undefined : state.index + 1;
  const watches = [
    [sequenceAverage, [['A', 'a'], ['B', 'b'], ['平均數', 'mean']]],
    [branchTask, [['作業', 'hw'], ['測驗', 'test'], ['平時', 'daily'], ['總分', 'score'], ['結果', 'outcome']]],
    [repeatTask, [['N', 'n'], ['數字', 'number'], ['總和', 'total']]],
    [shuffleTask, [['項次', position], ['原牌堆', 'source'], ['新牌堆', 'shuffled']]],
    [tasks['1150701.html'], [['x 座標', state => state.points?.at(-1)[0]]]],
    [tasks['1150702.html'], [['N', 'n'], ['數字', 'number'], ['總和', 'total'], ['平均', 'mean'], ['結果', 'branch']]],
    [tasks['1150703.html'], [['邊數', 'edges'], ['每次轉角', 'angle']]],
    [tasks['1150704.html'], [['長度', 'length']]],
    [tasks['1150705.html'], [['N', 'edges'], ['X', 'copies']]],
    [tasks['1150706.html'], [['邊數', 'edges'], ['圖形數', 'copies'], ['筆跡寬度', 'width']]],
    [tasks['1150801.html'], [['位置', 'index'], ['找到的位置', 'found']]],
    [tasks['1150802.html'], [['索引', 'index'], ['音符清單', 'melody']]],
    [tasks['1150803.html'], [['總和', 'total'], ['平均', 'average']]],
    [tasks['1150804.html'], [['項次', position], ['候選人數', size('pool')], ['已選清單', 'chosen']]],
    [tasks['1150805.html'], [['待排序清單', 'values']]],
    [tasks['1150806.html'], [['裝備庫件數', size('inventory')], ['待分配清單', 'deck'], ['小隊裝備', 'team'], ['對手裝備', 'enemy']]]
  ];
  for (const [config, watch] of watches) config.watch = watch;

  // 挑戰模式的干擾積木：看起來合理，但本題用不到。預設不出現。
  const decoy = (category, label) => ({ view: [category, 'stack', label], decoy: true });
  const decoys = {
    '1150701.html': [['motion', '右轉 {90} 度'], ['motion', '移動 {-10} 點']],
    '1150702.html': [['variable', '變數 [總和] 設為 {N}'], ['variable', '變數 [平均] 設為 {總和 × N}']],
    '1150703.html': [['variable', '變數 [每次轉角] 設為 {180 ÷ 邊數}'], ['motion', '左轉 {90} 度']],
    '1150704.html': [['variable', '變數 [長度] 設為 {0}'], ['motion', '右轉 {45} 度']],
    '1150705.html': [['motion', '右轉 {360 ÷ N} 度'], ['pen', '停筆']],
    '1150706.html': [['variable', '變數 [圖形數] 設為 {邊數}'], ['pen', '停筆']],
    '1150801.html': [['variable', '變數 [位置] 設為 {0}'], ['list', '刪除 [清單] 的第 {位置} 項']],
    '1150802.html': [['variable', '變數 [索引] 設為 {0}'], ['music', '演奏音符 {清單第 1 項}']],
    '1150803.html': [['variable', '變數 [總和] 設為 {目前項目}'], ['looks', '說出 {清單的長度}']],
    '1150804.html': [['list', '刪除 [已選] 的第 {項次} 項'], ['variable', '變數 [項次] 設為 {隨機取數 1 到 30}']],
    '1150805.html': [['list', '刪除 [待排序清單] 的第 {1} 項'], ['list', '打亂 [待排序清單] 的順序']],
    '1150806.html': [['list', '清空 [待分配清單]'], ['list', '複製 [小隊裝備] 到 [對手裝備]']]
  };
  for (const [page, list] of Object.entries(decoys)) {
    tasks[page].decoys = Object.fromEntries(list.map(([category, label], index) => [`decoy${index + 1}`, decoy(category, label)]));
  }
  makeAccumulator(repeatTask, 'addNumbers');
  makeAccumulator(tasks['1150702.html'], 'loop');

  const advance = (length, read) => state => {
    if (!state.points) throw new Error('請先準備畫筆。');
    move(state, read ? needs(state[length], length === 'length' ? '長度' : length) : length);
  };
  const rotate = (angle, read) => state => {
    if (state.heading === undefined) throw new Error('請先準備畫筆。');
    turn(state, read ? needs(state[angle], '每次轉角') : angle);
  };
  const shapeSame = (state, reference) => state.points?.length === reference.points?.length &&
    state.points.every(([x, y], index) => Math.hypot(x - reference.points[index][0], y - reference.points[index][1]) < .001);

  const regular = tasks['1150703.html'];
  regular.draftVersion = 1;
  assembly(regular, {
    draw: controlled('重複 {邊數} 次', (state, body) => {
      each(needs(state.edges, '邊數'), body, state);
      if (state.points) {
        const angle = state.angle === undefined ? '尚未算出轉角' : `每次轉角 ${Number(state.angle.toFixed(3))}°`;
        state.text = `走了 ${state.points.length - 1} 條邊｜${angle}｜圖形${closed(state.points) ? '閉合' : '未閉合'}`;
      }
    }, ['邊數']),
    side: command('motion', '移動 {35} 點', advance(35)),
    corner: command('motion', '右轉 {每次轉角} 度', rotate('angle', true), ['每次轉角'])
  }, { draw: ['side', 'corner'] }, { pass: state => {
    if (!regular.pass(state)) return false;
    const reference = {};
    shape(reference);
    polygon(reference, state.input.edges, 360 / state.input.edges);
    return shapeSame(state, reference);
  } });
  const assembleRegular = regular.assembly;
  regular.assembly = (config, draft) => {
    if (Array.isArray(draft?.blocks) && draft.blocks.includes('readAngle')) {
      const rename = id => id === 'readAngle' ? 'calculateAngle' : id;
      draft = { ...draft, blocks: draft.blocks.map(rename),
        ...(draft.parents ? { parents: Object.fromEntries(Object.entries(draft.parents).map(([id, parent]) =>
          [rename(id), rename(parent)])) } : {}) };
    }
    return assembleRegular(config, draft);
  };

  const fixedPolygon = task({
    pen: command('pen', '筆跡全部清除並下筆', shape),
    draw: controlled('重複 {□} 次', (state, body, count) => {
      if (!Number.isInteger(count) || count < 3 || count > 12) throw new Error('重複次數請填 3 到 12 的整數。');
      each(count, body, state);
      if (state.points) state.text = `走了 ${state.points.length - 1} 條邊｜圖形${closed(state.points) ? '閉合' : '未閉合'}`;
    }),
    side: command('motion', '移動 {35} 點', advance(35)),
    corner: command('motion', '右轉 {□} 度', (state, _, __, angle) => {
      state.angle = angle;
      rotate(angle)(state);
    })
  }, [example('三角形', { edges: 3, angle: 120 }), example('五邊形', { edges: 5, angle: 72 })], state => {
    if (state.angle !== state.input.angle || !closed(state.points)) return false;
    const reference = {};
    shape(reference);
    polygon(reference, state.input.edges, state.input.angle);
    return shapeSame(state, reference);
  }, []);
  fixedPolygon.title = '用固定數值畫圖';
  fixedPolygon.goal = ['pen', 'draw'];
  fixedPolygon.values = { slots: [['draw', '重複次數'], ['corner', '每次右轉角度']], choices: {}, solution: [3, 120] };
  fixedPolygon.flow = ['清除筆跡並下筆',
    { label: '按圖形的邊數重複固定次數', loop: ['畫一條邊', '右轉固定角度'] }, '觀察圖形是否閉合'];
  fixedPolygon.toolbar = { compare: false, requiredRuns: 2, change: '切換測試圖形，再修改積木裡的固定數字' };
  setGuidance(fixedPolygon, ['用[[固定次數與固定轉角]]畫正三角形及五邊形。', '兩次試畫都能[[回到起點形成閉合圖形]]。', '若邊數正確卻未回到起點，檢查[[每次右轉角度]]；若邊數不符，檢查[[重複次數]]。']);
  assembly(fixedPolygon, {}, { draw: ['side', 'corner'] });

  const spiral = tasks['1150704.html'];
  spiral.draftVersion = 1;
  assembly(spiral, {
    pen: command('pen', '清除筆跡', shape),
    start: command('variable', '變數 [長度] 設為 {□}', (state, _, __, value) => { state.length = value; }, ['長度']),
    repeatBlock: controlled('重複 {□} 次', (state, body, value) => {
      if (!Number.isInteger(value) || value < 0 || value > 120) throw new Error('重複次數請使用 0 到 120 的整數。');
      each(value, body, state);
    }),
    update: command('variable', '變數 [長度] 改變 {□}', (state, _, __, value) => {
      state.length = needs(state.length, '長度') + value;
    }, ['長度']),
    draw: command('motion', '移動 {□} 點', (state, _, __, value) => {
      advance(value)(state);
      state.rows.push([state.rows.length + 1, value]);
    }),
    corner: command('motion', '右轉 {□} 度', (state, _, __, value) => rotate(value)(state))
  }, { repeatBlock: ['update', 'draw', 'corner'] }, { goal: ['pen', 'start', 'repeatBlock'], pass: state => {
    if (!spiral.pass(state) || state.rows[0][1] !== state.input.start + state.input.growth ||
        state.rows.at(-1)[1] !== state.length || Math.abs(state.heading - 4 * Math.PI) > .001) return false;
    const reference = {};
    shape(reference);
    for (const [, length] of state.rows) {
      move(reference, length);
      turn(reference, 90);
    }
    return shapeSame(state, reference);
  } });
  const spiralAssembly = spiral.assembly;
  spiral.assembly = (config, saved) => {
    const { task, draft } = spiralAssembly(config, saved);
    task.values = {
      slots: [['start', '設為的值'], ['repeatBlock', '重複次數'], ['update', '增加的值'], ['draw', '移動點數'], ['corner', '右轉角度']],
      choices: {
        start: { label: '初始長度', read: state => state.input.start },
        growth: { label: '每次增加', read: state => state.input.growth },
        length: { label: '長度', variable: '長度', read: state => state.length },
        zero: { label: '0', number: 0 },
        eight: { label: '8', number: 8 },
        ninety: { label: '90', number: 90 }
      },
      solution: ['start', 'eight', 'growth', 'length', 'ninety']
    };
    if (!Array.isArray(draft?.blocks) || draft.version === task.draftVersion) return { task, draft };
    const blocks = draft.blocks.flatMap(id => id === 'start' ? ['pen', id] : id === 'draw' ? [id, 'corner'] : [id]);
    const parents = { ...draft.parents };
    if (parents.start) parents.pen = parents.start;
    if (parents.draw) parents.corner = parents.draw;
    return { task, draft: { ...draft, blocks, parents } };
  };

  const design = tasks['1150705.html'];
  const polygonFunction = procedure('single', '畫正多邊形', ['邊數'], '每次呼叫只畫一個正多邊形；邊數由呼叫時傳入。', ['polygonRepeat']);
  assembly(design, {
    draw: controlled('重複 {X} 次', (state, body) => {
      each(needs(state.copies, 'X'), body, state);
      if (state.points) state.text = `共畫出 ${state.points.length - 1} 段線。`;
    }, ['X']),
    nextShape: command('motion', '右轉 {360 ÷ X} 度', state => {
      if (state.heading === undefined) throw new Error('請先準備畫筆。');
      turn(state, 360 / needs(state.copies, 'X'));
    }, ['X']),
    single: invocation(polygonFunction, state => ({ edges: needs(state.edges, 'N') }), ['N'], '畫正多邊形 {N}'),
    polygonRepeat: controlled('重複 {參數 邊數} 次', (state, body) => each(needs(state.arguments?.edges, '邊數參數'), body, state)),
    polygonSide: command('motion', '移動 {35} 點', advance(35)),
    polygonTurn: command('motion', '右轉 {360 ÷ 參數 邊數} 度', state => turn(state, 360 / needs(state.arguments?.edges, '邊數參數')))
  }, { draw: ['single', 'nextShape'], polygonRepeat: ['polygonSide', 'polygonTurn'] }, { procedures: [polygonFunction], pass: state => {
    if (!design.pass(state)) return false;
    const reference = {};
    shape(reference);
    repeat(state.input.copies, () => {
      polygon(reference, state.input.edges, 360 / state.input.edges);
      turn(reference, 360 / state.input.copies);
    });
    return shapeSame(state, reference);
  } });

  const defense = tasks['1150706.html'];
  const defenseFunction = procedure('draw', '畫防禦網', ['邊數', '圖形數', '筆跡寬度'], '根據傳入的三個參數畫出一整組防禦網；測試與回報留在主程式。', ['preparePen', 'setPenWidth', 'repeatShapes']);
  assembly(defense, {
    draw: invocation(defenseFunction, state => ({ edges: needs(state.edges, '邊數'), copies: needs(state.copies, '圖形數'), width: needs(state.width, '筆跡寬度') }),
      ['邊數', '圖形數', '筆跡寬度'], '畫防禦網 {邊數} {圖形數} {筆跡寬度}'),
    preparePen: command('pen', '筆跡全部清除並下筆', shape),
    setPenWidth: command('pen', '筆跡寬度設為 {參數 筆跡寬度}', state => { state.width = needs(state.arguments?.width, '筆跡寬度參數'); }),
    repeatShapes: controlled('重複 {參數 圖形數} 次', (state, body) => each(needs(state.arguments?.copies, '圖形數參數'), body, state)),
    repeatEdges: controlled('重複 {參數 邊數} 次', (state, body) => each(needs(state.arguments?.edges, '邊數參數'), body, state)),
    defenseSide: command('motion', '移動 {35} 點', advance(35)),
    defenseTurn: command('motion', '右轉 {360 ÷ 參數 邊數} 度', state => turn(state, 360 / needs(state.arguments?.edges, '邊數參數'))),
    defenseRotate: command('motion', '右轉 {360 ÷ 參數 圖形數} 度', state => turn(state, 360 / needs(state.arguments?.copies, '圖形數參數')))
  }, { repeatShapes: ['repeatEdges', 'defenseRotate'], repeatEdges: ['defenseSide', 'defenseTurn'] }, { procedures: [defenseFunction], pass: state => {
    if (!defense.pass(state) || state.width !== state.input.width) return false;
    const reference = {};
    shape(reference);
    repeat(state.input.copies, () => { polygon(reference, state.input.edges, 360 / state.input.edges); turn(reference, 360 / state.input.copies); });
    return shapeSame(state, reference);
  } });

  const search = tasks['1150801.html'];
  assembly(search, {
    compare: controlled('重複直到 <找到目標或比完清單>', (state, body) => {
      needs(state.index, '位置');
      for (let i = 0; i < state.input.data.length && !state.found && state.index <= state.input.data.length; i++) body(i);
    }, ['位置']),
    inspect: command('list', '比對 [清單] 的第 {位置} 項', state => {
      const index = needs(state.index, '位置');
      const value = state.input.data[index - 1];
      state.rows.push([index, value ?? '超出清單']);
      if (value === state.input.target) state.found = index;
    }, ['位置']),
    forward: command('variable', '找不到時，[位置] 改變 {1}', state => {
      if (!state.found) state.index = needs(state.index, '位置') + 1;
    }, ['位置'])
  }, { compare: ['inspect', 'forward'] }, { pass: state => {
    const match = state.input.data.indexOf(state.input.target) + 1;
    return search.pass(state) && (state.found || 0) === match &&
      state.rows.every(([index, value], i) => index === i + 1 && value === state.input.data[i]);
  } });

  const music = tasks['1150802.html'];
  assembly(music, {
    play: controlled('重複 {音符清單的長度} 次', (state, body) => {
      each(needs(state.melody, '音符清單').length, body, state);
      state.text = `讀取了 ${state.notes.length} 個音符。`;
    }),
    sound: command('music', '演奏音符 {清單第 索引 項}', state => {
      const index = needs(state.index, '索引');
      const note = needs(state.melody?.[index - 1], '目前音符');
      state.notes.push(note);
      state.rows.push([index, note]);
    }, ['索引']),
    nextNote: command('variable', '變數 [索引] 改變 {1}', state => {
      state.index = needs(state.index, '索引') + 1;
    }, ['索引'])
  }, { play: ['sound', 'nextNote'] }, { pass: state => music.pass(state) && state.index === state.melody.length + 1 });

  const statistics = tasks['1150803.html'];
  assembly(statistics, {
    sum: controlled('重複 {清單的長度} 次', (state, body) => each(state.input.data.length, index => {
      state.itemIndex = index;
      body();
    }, state)),
    addItem: command('variable', '[總和] 設為 {總和 ＋ 目前項目}', state => {
      const value = needs(state.input.data[state.itemIndex], '目前項目');
      state.total = needs(state.total, '總和') + value;
      state.rows.push([state.itemIndex + 1, value, state.total]);
    }, ['總和']),
    guard: controlled('如果 <清單的長度 = 0> 那麼', (state, body) => {
      if (!state.input.data.length) body();
    }),
    emptyMessage: command('looks', '說出 {沒有資料，無法計算平均}', state => { state.text = '沒有資料，無法計算平均。'; }),
    stop: command('control', '停止 [這個程式]', state => { state.stopped = true; })
  }, { sum: ['addItem'], guard: ['emptyMessage', 'stop'] }, { pass: state => statistics.pass(state) &&
    (state.input.data.length > 0 || state.text === '沒有資料，無法計算平均。') });

  for (const [config, times] of [[tasks['1150804.html'], 4], [shuffleTask, null]]) {
    assembly(config, {
      repeatBlock: controlled(times ? `重複 {${times}} 次` : '重複 {原牌堆最初的張數} 次',
        (state, body) => each(times ?? state.input.data.length, body, state))
    }, { repeatBlock: config.goal.slice(1) }, { goal: ['setup', 'repeatBlock'] });
  }

  const sorting = tasks['1150805.html'];
  assembly(sorting, {
    sort: controlled('重複 {清單長度減 1} 輪', (state, body) => {
      const { length } = needs(state.values, '待排序清單');
      state.unsortedEnd = length - 1;
      each(length - 1, i => { state.sortRound = i + 1; body(); }, state);
    }),
    pairs: controlled('逐對處理 <尚未排序的相鄰項>', (state, body) => {
      each(needs(state.unsortedEnd, '未排序範圍'), index => {
        state.sortIndex = index;
        const [left, right] = state.values.slice(index, index + 2);
        state.swapDone = false;
        body();
        state.rows.push([state.sortRound, `${left}、${right}`, state.swapDone ? '交換' : '不交換', list(state.values)]);
      }, state);
      delete state.sortIndex;
    }),
    ifSwap: controlled('如果 <左項大於右項> 那麼', (state, body) => {
      const index = needs(state.sortIndex, '目前比較的位置');
      if (state.values[index] > state.values[index + 1]) body();
    }),
    swap: command('list', '交換 {目前的相鄰兩項}', state => {
      const i = needs(state.sortIndex, '目前比較的位置');
      [state.values[i], state.values[i + 1]] = [state.values[i + 1], state.values[i]];
      state.swapDone = true;
    }),
    shorten: command('list', '下輪少比較 {1 對}', state => {
      state.unsortedEnd = needs(state.unsortedEnd, '未排序範圍') - 1;
    })
  }, { sort: ['pairs', 'shorten'], pairs: ['ifSwap'], ifSwap: ['swap'] }, { pass: state =>
    sorting.pass(state) && state.rows.length === state.values.length * (state.values.length - 1) / 2 });

  const duel = tasks['1150806.html'];
  const modules = [
    procedure('inventory', '建立裝備庫', ['庫存數'], '先準備空的裝備庫，再依庫存數建立每件裝備。', ['clearInventory', 'fillInventory']),
    procedure('shuffle', '洗牌', [], '先保留原始裝備庫，再打亂複製清單中的順序。', ['copyInventory', 'mixDeck']),
    procedure('deal', '分配裝備', ['每隊需求'], '先檢查庫存能否供應兩隊，足夠才分配。', ['checkStock', 'assignTeams']),
    procedure('duel', '逐項對決', [], '依序比較兩隊裝備，最後整理對決及剩餘數量。', ['compareTeams', 'reportTeams'])
  ];
  assembly(duel, {
    inventory: invocation(modules[0], state => ({ stock: state.input.stock }), [], '建立裝備庫 {庫存數}'),
    shuffle: invocation(modules[1], () => ({})),
    deal: invocation(modules[2], state => ({ count: state.input.count }), [], '分配裝備 {每隊需求}'),
    duel: invocation(modules[3], () => ({})),
    clearInventory: command('list', '清空 [裝備庫]', state => { state.inventory = []; }),
    fillInventory: command('list', '加入 {1 到 參數 庫存數} 到 [裝備庫]', state => {
      needs(state.inventory, '裝備庫').push(...sequence(needs(state.arguments?.stock, '庫存數參數')));
    }),
    copyInventory: command('list', '複製 [裝備庫] 到 [待分配清單]', state => { state.deck = [...needs(state.inventory, '裝備庫')]; }),
    mixDeck: command('list', '打亂 [待分配清單] 的順序', state => { state.deck = shuffle(needs(state.deck, '待分配清單')); }),
    checkStock: command('control', '若 <庫存不足兩隊> 則停止程式', state => {
      if (needs(state.deck, '待分配清單').length < needs(state.arguments?.count, '每隊需求參數') * 2) {
        state.text = '裝備不足，停止分配與對決。'; state.stopped = true;
      }
    }),
    assignTeams: command('list', '依 {參數 每隊需求} 分配不重複裝備', state => {
      const count = needs(state.arguments?.count, '每隊需求參數'), deck = needs(state.deck, '待分配清單');
      state.team = deck.slice(0, count); state.enemy = deck.slice(count, count * 2);
    }),
    compareTeams: command('list', '逐項比較 [小隊裝備] 與 [對手裝備]', state => {
      needs(state.team, '小隊裝備').forEach((value, index) => {
        const opponent = needs(state.enemy, '對手裝備')[index];
        state.rows.push([index + 1, value, opponent, value > opponent ? '小隊得分' : '對手得分']);
      });
    }),
    reportTeams: command('looks', '顯示 {兩隊裝備與剩餘數量}', state => {
      const assigned = [...needs(state.team, '小隊裝備'), ...needs(state.enemy, '對手裝備')];
      state.text = `小隊：${list(state.team)}｜對手：${list(state.enemy)}｜未分配 ${state.deck.length - assigned.length} 件｜${new Set(assigned).size === assigned.length ? '兩隊裝備沒有重複' : '有重複裝備'}`;
    })
  }, {}, { procedures: modules, pass: state => duel.pass(state) && Boolean(state.text) &&
    ((state.stopped && !state.team && !state.enemy) || (!state.stopped && state.inventory.length === state.input.stock && state.deck.length === state.input.stock &&
      same([...state.deck].sort((a, b) => a - b), sequence(state.input.stock)))) });

  for (const config of [sequenceAverage, branchTask, tasks['1150701.html']]) assembly(config);

  window.BlockProgramTasks = tasks;
  window.BlockProgramPractice = {
    'seq-block-program': sequenceAverage, 'sel-block-program': branchTask,
    'rep-block-program': repeatTask, 'shuffle-block-program': shuffleTask,
    'polygon-fixed-block-program': fixedPolygon
  };
})();

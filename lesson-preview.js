// 用各課模擬器的範例輸出，示範學生會看到的結果。
(() => {
  'use strict';

  const { escapeHtml: escape } = window.CourseScenarios;
  const text = value => escape(String(value));
  const metric = (label, value) => `<div class="lesson-preview__metric"><span>${text(label)}</span><strong>${text(value)}</strong></div>`;
  const tiles = (label, items, active = [], track = false) => {
    const highlighted = Array.isArray(active) ? active : [active];
    const seen = new Map();
    return `<div class="lesson-preview__sequence"><span>${text(label)}</span><ol${track ? ' data-preview-track' : ''}>${items.map((item, index) => {
      seen.set(item, (seen.get(item) || 0) + 1);
      return `<li${track ? ` data-tile="${text(item)}:${seen.get(item)}"` : ''}${highlighted.includes(index) ? ' class="is-active"' : ''}>${text(item)}</li>`;
    }).join('')}</ol></div>`;
  };
  const table = (columns, rows) => `<table class="lesson-preview__table"><thead><tr>${columns.map(column => `<th scope="col">${text(column)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(row => `<tr>${row.map(value => `<td>${text(value)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  const plot = (label, result, from = 1, to = from, { labels, parameters } = {}) =>
    `<div class="lesson-preview__plot" data-draw-from="${from}" data-draw-to="${to}"><span>${text(label)}</span>${window.BlockProgram.graph(result, labels)}
      ${parameters ? `<p class="lesson-preview__parameters">${text(parameters)}</p>` : ''}</div>`;
  const output = value => `<p class="lesson-preview__output">${text(value)}</p>`;
  const frame = (visual, caption, seconds, chapter) => ({ visual, caption, seconds, chapter });

  function structurePreview([run]) {
    const { n } = run;
    const sequenceTask = window.BlockProgramPractice['seq-block-program'];
    const { a, b } = sequenceTask.cases[0].values;
    const { mean } = window.BlockProgram.execute(sequenceTask, sequenceTask.goal, { a, b }, sequenceTask.variables);
    const calculate = [
      ['輸入', `${a}、${b}`], ['相加', `${a} ＋ ${b} ＝ ${a + b}`],
      ['除以 2 並輸出', `平均 ${mean}`]
    ];
    const sequence = (active, caption) => frame(
      `<ol class="lesson-preview__flow">${calculate.map(([label, value], i) =>
        `<li${i === active ? ' aria-current="step"' : ''}>${metric(label, i <= active ? value : '…')}</li>`).join('')}</ol>`,
      caption, 2.4, '循序');
    const selectionTask = window.BlockProgramPractice['sel-block-program'];
    const grades = selectionTask.cases.map(({ values }) => window.BlockProgram.execute(
      selectionTask, selectionTask.goal, values, selectionTask.variables, selectionTask.branch.solution));
    const selection = (input, check, caption) => {
      const { input: { hw, test, daily }, score, outcome } = input;
      return frame(
        metric('作業 40％ ＋ 測驗 40％ ＋ 表現 20％',
          `${hw} × 0.4 ＋ ${test} × 0.4 ＋ ${daily} × 0.2 ＝ ${score}`) +
        `<div class="lesson-preview__decision">
          <strong>學期成績 ≥ 60？</strong><div>
          <span${check && outcome === '及格' ? ' class="is-taken"' : ''}>是 → 及格</span>
          <span${check && outcome === '未及格' ? ' class="is-taken"' : ''}>否 → 未及格</span>
        </div></div>`, caption, 3, '選擇');
    };
    const loop = (count, caption) => frame(
      table(['目前加到', '累計總和'], [[0, 0], ...run.rows.slice(0, count)]) +
      metric(count === n ? '到達 N，離開迴圈' : `還沒到 N ＝ ${n}，繼續`,
        count ? run.rows[count - 1][1] : 0), caption, 2.3, '重複');
    return [
      sequence(0, '循序｜先讀入兩個數。'),
      sequence(1, `循序｜把兩個數加起來，得到 ${a + b}。`),
      sequence(2, `循序｜用剛算出的總和除以 2，輸出平均 ${mean}。`),
      selection(grades[0], false, '選擇｜先用三項比重算出學期成績，再拿成績跟 60 比。'),
      selection(grades[0], true, '選擇｜剛好 60 分也符合條件，走「是」，顯示及格。'),
      selection(grades[1], true, `選擇｜換一組輸入得到 ${grades[1].score} 分，走「否」，顯示未及格。`),
      loop(0, `重複｜把輸入值 ${n} 存入變數 N，總和從 0 開始，準備重複 N 次。`),
      ...run.rows.map(([value, total], i) => loop(i + 1,
        `重複｜用舊總和加上目前數字，${run.rows[i - 1]?.[1] ?? 0} ＋ ${value} ＝ ${total}。${value === n ? '迴圈做完了。單獨的累加練習在此顯示總和；綜合實作接著求平均。' : '還沒到 N，再做一輪。'}`)),
      frame(metric('重複｜累加 1 到 N', `${run.rows.map(([value]) => value).join(' ＋ ')} ＝ ${run.total}`) +
        metric('循序｜累加完才求平均', `${run.total} ÷ ${n} ＝ ${run.mean}`) +
        metric('選擇｜平均達到 3 嗎？', run.branch),
      '綜合實作｜把 1 到 N 的總和除以 N，再比較平均有沒有達到 3。', 3.6, '綜合實作')
    ];
  }

  function edgeLabel(points, edge, value, at, distance) {
    const [a, b] = points.slice(edge, edge + 2);
    const center = [0, 1].map(axis => (Math.min(...points.map(p => p[axis])) + Math.max(...points.map(p => p[axis]))) / 2);
    const [x, y] = a.map((coordinate, axis) => (coordinate + b[axis]) / 2);
    const [nx, ny] = [a[1] - b[1], b[0] - a[0]];
    const length = Math.hypot(nx, ny);
    const outward = (x - center[0]) * nx + (y - center[1]) * ny >= 0 ? distance : -distance;
    return { x: x + nx / length * outward, y: y + ny / length * outward, value, at };
  }

  function polygonPreview(label, run) {
    const { edges, angle } = run;
    const [[x1, y1], [x2, y2]] = run.points;
    const sideLength = Math.round(Math.hypot(x2 - x1, y2 - y1));
    const labels = [edgeLabel(run.points, 0, sideLength, 1 / edges, sideLength * .22)];
    return (from, to) => plot(label, run, from, to, {
      labels, parameters: `每邊 ${sideLength} 點｜${edges} 次 × ${angle}° ＝ ${edges * angle}°`
    });
  }

  function mandalaPreview(label, run) {
    const { edges, copies } = run;
    return (from, to) => plot(label, run, from, to, {
      parameters: `${edges} 邊畫完一個、轉 ${360 / copies}°，共畫 ${copies} 個`
    });
  }

  function melodyPreview([before, after]) {
    const notes = before.notes;
    const noteList = (label, items, position) => `
      <div class="lesson-preview__sequence lesson-preview__indexed">
        <span>${text(label)}</span>
        <ol>${items.map((note, index) => `<li${index + 1 === position ? ' class="is-active" aria-current="step"' : ''}>
          <span>第 ${index + 1} 項</span><strong>${text(note)}</strong>
        </li>`).join('')}</ol>
      </div>`;
    const traversal = (position, action, played = []) => `<div class="lesson-preview__music">
      ${noteList('音符清單', notes, position)}
      ${metric('索引｜現在讀第幾項', position)}
      ${metric('程式現在做什麼', action)}
      ${tiles('依序送出的音符', played.length ? played : ['尚未播放'])}
    </div>`;
    const setup = '看懂清單';
    const walk = '逐項播放';
    const stop = '讀完停止';
    const compare = '替換第 3 項';
    return [
      frame(traversal(1, '把索引設為 1'),
        '格子上方是項次，下方是音符值。索引是「現在讀第幾項」，從第 1 項開始。', 4, setup),
      ...before.rows.flatMap(([position, note]) => {
        const played = notes.slice(0, position);
        return [
          frame(traversal(position, `播放音符 ${note}`, played),
            `索引是 ${position}，取出清單第 ${position} 項的音符值 ${note}，播放一次。${position === 2 ? '前兩項的音符值相同，仍然各播一次。' : ''}`,
            position === 2 ? 3.4 : 2.6, walk),
          frame(traversal(position + 1, `索引加 1｜${position} → ${position + 1}`, played),
            position === notes.length
              ? `播完第 ${notes.length} 項，索引加 1。清單只有 ${notes.length} 項，沒有可讀的下一項，迴圈停止。`
              : `播放完才把索引加 1。下一圈會讀第 ${position + 1} 項。`,
            position === notes.length ? 4 : 1.8, position === notes.length ? stop : walk)
        ];
      }),
      frame(`<div class="lesson-preview__music">
        ${noteList('原本的清單', notes, 3)}
        ${noteList('換音後的清單', after.notes, 3)}
        ${metric('只替換第 3 項', `${notes[2]} → ${after.notes[2]}`)}
        <div class="lesson-preview__listen">
          <button type="button" data-preview-listen="0">聽原本旋律</button>
          <button type="button" data-preview-listen="1">聽換音後</button>
          <span role="status" data-preview-listen-status hidden>此瀏覽器無法播放音符，可比較上方第 3 項的數值。</span>
        </div>
      </div>`, `把第 3 項換成 ${after.notes[2]}。清單長度和讀取順序都一樣，所以第二次播放時只有第 3 個音不同。`, 5, compare)
    ];
  }

  const previews = {
'1150701.html': ([run]) => [
      frame(plot('角色的起點', run, 0) + metric('事件｜何時開始', '當綠旗被點擊'),
        '事件積木決定程式何時開始。這個例子等到點綠旗，才往下執行。', 3.5, '事件與動作'),
      frame(plot('角色移動的路徑', run, 0, 1) + metric('動作｜位置怎麼變', `x：0 → ${run.rows[0][0]}`),
        '動作積木讓角色向右移動。看執行前後的 x 座標，就知道位置改了多少。', 4, '事件與動作'),
      frame(metric('控制｜決定做幾次', '重複 3 次') + metric('外觀｜改變畫面呈現', '說出「出發！」') + metric('變數｜記住數值', '步數設為 10'),
        '做積木診斷時，先問它負責什麼，再想它執行後會改變什麼。', 5, '辨認積木'),
      frame(tiles('使用與分享作品前', ['個人資料', '素材授權', '可疑連結']),
        '本課也會練習資訊使用判斷。遇到這三種情境時，選一個合宜的做法並說明理由。', 4, '資訊使用')
    ],
    '1150702.html': structurePreview,
'1150703.html': ([triangle, pentagon, heptagon]) => {
      const fixed = window.BlockProgramPractice['polygon-fixed-block-program'];
      const { task } = fixed.assembly(fixed);
      const open = window.BlockProgram.execute(task, task.goal, triangle.input, task.variables,
        undefined, [triangle.edges, 90], task.goalParents);
      const drawOpen = polygonPreview('三角形試畫｜未閉合', { ...open, edges: triangle.edges });
      const drawTriangle = polygonPreview('三角形修正｜閉合', triangle);
      const drawPentagon = polygonPreview('五邊形試畫｜閉合', pentagon);
      return [
        frame(drawOpen(0, 1), '先用固定數字試畫。畫三條等長的邊，每次右轉 90°，終點沒有回到起點。', 4, '試畫與修正'),
        frame(drawTriangle(0, 1), '保留三次重複，只修正每次轉角。觀察第三條邊能不能接回起點。', 4, '試畫與修正'),
        frame(drawPentagon(0, 1) + drawTriangle(1),
          '改用五邊形的固定數字。比較兩個閉合圖形，每次轉角不同，全部轉過的角度一樣。', 4.5, '比較總轉角'),
        frame(plot('只換邊數的通用程式｜七邊形', heptagon, 0, 1) +
          metric('每次轉角 ＝ 一圈總轉角 ÷ 邊數', `360° ÷ ${heptagon.edges}`),
          '觀察過兩組固定數字，就能整理出通用規則。輸入新的邊數，程式算出每次轉角，再重複畫邊。', 5, '用邊數算轉角')
      ];
    },
'1150704.html': ([run], task) => {
      const lengths = run.rows.map(row => row[1]);
      const { start, growth } = run.input;
      let distance = 0;
      const total = lengths.reduce((sum, value) => sum + value, 0);
      const labels = lengths.map((length, index) => {
        distance += length;
        const label = edgeLabel(run.points, index, length, distance / total, 9);
        // Keep the first label above the short starting edge and clear of the second edge.
        if (index === 0) label.y = run.points[0][1] - 9;
        return label;
      });
      const drawSpiral = (from, to) => plot('螺旋路徑', run, from, to, {
        labels, parameters: `每段多走 ${growth} 點，每次轉 90°，共 ${lengths.length} 段`
      });
      const alternateOrder = [...task.goal];
      const update = alternateOrder.indexOf('update');
      const move = alternateOrder.indexOf('draw');
      [alternateOrder[update], alternateOrder[move]] = [alternateOrder[move], alternateOrder[update]];
      const alternate = window.BlockProgram.execute(task, alternateOrder, run.input, task.variables);
      return [
        frame(metric('將「長度」設為', `${start} 點`) + drawSpiral(0),
          '變數「長度」記住這一輪要移動幾點。「設為」會把原來的值換成指定的值。', 3.5, '更新長度'),
        frame(metric(`將「長度」增加 ${growth} 點`, `${start} ＋ ${growth} ＝ ${lengths[0]}`) + drawSpiral(0, labels[0].at),
          `「增加」是在目前的值上加 ${growth}。先增加，再用新的長度移動。`, 3.5, '更新長度'),
        frame(drawSpiral(labels[0].at, labels[2].at),
          `前三段走 ${lengths.slice(0, 3).join('、')} 點，觀察相鄰兩段的差值。`, 4, '追蹤前三輪'),
        frame(drawSpiral(labels[2].at, 1), '每次轉角相同，邊長逐輪增加，路徑向外繞成螺旋。', 3, '追蹤前三輪'),
        frame(metric('先更新，再移動', `第一輪走 ${lengths[0]} 點`) +
          metric('先移動，再更新', `第一輪走 ${alternate.rows[0][1]} 點`),
          '同一個初始值和增加量，只換更新積木的位置。比較第一輪用到的是舊長度還是新長度。', 5, '交換更新順序')
      ];
    },
'1150705.html': ([triangle, pentagon], task) => {
      const drawTriangles = mandalaPreview('三角形組合', triangle);
      const drawPentagons = mandalaPreview('五邊形組合', pentagon);
      const morePentagons = window.BlockProgram.execute(task, task.goal,
        { edges: pentagon.edges, copies: triangle.copies }, task.variables);
      const changeEdges = mandalaPreview('只換邊數 N', morePentagons);
      const first = 1 / triangle.input.copies;
      return [
        frame(drawTriangles(0, first) + metric('內層迴圈', '畫完 1 個正 N 邊形'),
          '邊數 N 先決定一個小圖形要畫幾條邊。這裡畫完三條邊，才完成一個三角形。', 4, '內層與外層'),
        frame(drawTriangles(first, 1) + metric('外層迴圈', '畫一個圖形，再轉向下一個'),
          '外層每次呼叫「畫正 N 邊形」，畫完再轉 30°。圖形數 X 是 12，就做 12 輪。', 4, '內層與外層'),
        frame(drawTriangles(1) + changeEdges(0, 1),
          '固定都畫 12 個，只把邊數 N 從 3 改成 5。每個小圖形變成五邊形。', 4.5, '只換一個參數'),
        frame(changeEdges(1) + drawPentagons(0, 1),
          '保持五邊形，只把圖形數 X 從 12 改成 10。小圖形還是五邊形，排列的個數和間隔改變了。', 4.5, '只換一個參數'),
        frame(metric('總線段數 ＝ 一個圖形的邊數 × 圖形數', `${pentagon.edges} × ${pentagon.copies} ＝ ${pentagon.points.length - 1}`),
          '要預測整張曼陀羅的線段總數，用內層的邊數乘上外層的圖形數。', 4, '預測總線段')
      ];
    },
'1150706.html': (runs, task) => {
      const [first] = runs;
      const cost = ({ copies, width }) => copies * width;
      const effective = run => run.text.includes('：擋住');
      const best = runs.filter(effective).sort((a, b) => cost(a.input) - cost(b.input))[0];
      const retest = window.BlockProgram.execute(task, task.goal, { ...best.input, width: 4 }, task.variables);
      const drawNet = (run, from, to, label = '防禦網') => plot(label, run, from, to, {
        parameters: `每個圖形 ${run.input.edges} 邊，畫 ${run.input.copies} 個，筆跡寬 ${run.input.width}`
      });
      const testRow = (run, index) => [index + 1, effective(run) ? '擋住' : '未擋住',
        `${run.input.copies} × ${run.input.width} ＝ ${cost(run.input)}`];
      return [
        frame(drawNet(first, 0), '先設定邊數、圖形數和筆跡寬度。三組都用同一個紅點檢查，結果才可以比較。', 3.5, '固定測試點'),
        ...runs.map((run, i) => frame(drawNet(run, 0, 1) + output(run.text),
          `第 ${i + 1} 組畫完後，記下能不能擋住紅點。消耗量是圖形個數乘以筆跡寬度。`, 3.5, '比較測試結果')),
        frame(table(['第幾組', '紅點', '消耗量'], runs.map(testRow)),
          `先篩出擋得住的組別，再比較消耗量。示範的這三組裡，第 ${runs.indexOf(best) + 1} 組符合。等一下的三組數字不同，要自己判斷。`, 5.5, '比較測試結果'),
        frame(drawNet(best, 1, 1, '調整前') + drawNet(retest, 0, 1, '重測後') +
          metric('有效設定的消耗量｜重測前 → 重測後', `${cost(best.input)} → ${cost(retest.input)}`),
          '保留邊數和圖形數，只減少筆跡寬度。這次重測仍擋得住紅點，消耗量也降低了。', 5, '改一項再測')
      ];
    },
'1150801.html': ([found, missing]) => {
      const { items, registrationExample } = window.CourseScenarios.active.inventory;
      const after = registrationExample.map(key => items[key].label);
      const before = after.slice(0, -1);
      const latest = after.at(-1);
      const operations = [
        ['點數清單', [4, 6, 5], [0], '項次從 1 開始。這裡的第 1 項是 4，清單長度是 3。'],
        ['新增到末端', [4, 6, 5, 7], [3], '把 7 加到最後，原來的三項都留在原位。'],
        ['插入', [4, 6, 9, 5, 7], [2], '把 9 插在第 3 項，原本在第 3 項的 5 往後移。'],
        ['替換', [4, 7, 9, 5, 7], [1], '把第 2 項的 6 換成 7，項目數不變。'],
        ['刪除', found.input.data, [], '拿掉第 4 項的 5，後面的 7 往前補上。']
      ];
      const compare = (run, index, value) => {
        const last = index === run.rows.length;
        const result = last ? run.text : '接著比下一項';
        return frame(tiles('清單', run.input.data, index - 1) +
          metric(`第 ${index} 項的 ${value} ${value === run.input.target ? '＝' : '≠'} ${run.input.target}`, result),
          last ? run.text : `找 ${run.input.target}，第 ${index} 項是 ${value}，繼續往下找。`, 2, '逐項搜尋');
      };
      return [
        frame(metric('變數「最後登記」', before.at(-1)) + tiles('清單「登記紀錄」', before),
          '已登記兩件裝備。變數「最後登記」只記最新一件，清單按順序保留兩筆。', 3.5, '變數與清單'),
        frame(metric('變數「最後登記」', latest) + tiles('清單「登記紀錄」', after, after.length - 1),
          `登記「${items[registrationExample.at(-1)].name}」後，變數換成這件裝備，清單在末端多一筆，前兩筆都還在。`, 4, '變數與清單'),
        ...operations.map(([label, data, active, caption], i) => {
          const previousLength = operations[i - 1]?.[1].length;
          const length = previousLength === undefined ? data.length : `${previousLength} → ${data.length}`;
          return frame(tiles(label, data, active) + metric('清單長度', length), caption, 3, '清單操作');
        }),
        ...[found, missing].flatMap(run => run.rows.map(([index, value]) => compare(run, index, value))),
        frame(tiles('整理後的清單', found.input.data) + metric('找 7', found.text) + metric('找 8', missing.text),
          '找到第一筆符合的資料就停。走到最後仍沒找到，才顯示找不到。', 3.5, '逐項搜尋')
      ];
    },
    '1150802.html': melodyPreview,
'1150803.html': ([run, single, empty]) => [
      frame(tiles('能源清單', run.input.data) + metric('總和從 0 開始', 0),
        '先把總和設為 0。清單有幾筆，就從第一項開始讀幾次。', 3.5, '逐項累加'),
      ...run.rows.map(([index, value, total], offset) => {
        const previous = run.rows[offset - 1]?.[2] ?? 0;
        return frame(tiles('能源清單', run.input.data, offset) +
          metric('舊總和 ＋ 這次讀到的值', `${previous} ＋ ${value} ＝ ${total}`),
          `讀第 ${index} 項。把 ${value} 加進舊總和 ${previous}，新的總和是 ${total}。`, 3.2, '逐項累加');
      }),
      frame(metric('總和 ÷ 資料筆數', `${run.total} ÷ ${run.rows.length}`) + output(run.text),
        '讀完所有資料後，才用總和除以筆數並輸出平均。', 4, '多筆與單筆'),
      frame(tiles('只有一筆資料', single.input.data, 0) + metric('總和 ÷ 資料筆數', `${single.total} ÷ 1 ＝ ${single.average}`),
        '只有一筆時，迴圈仍讀一次。總和就是這筆資料，除以 1 得到的平均也一樣。', 4, '多筆與單筆'),
      frame(metric('資料筆數', 0) + output(empty.text),
        '空清單有 0 筆，不能用總和除以 0。程式先檢查筆數，直接顯示提示並停止。', 4, '空清單')
    ],
'1150804.html': ([run]) => {
      const candidates = [...run.pool, ...run.chosen].sort((a, b) => a - b);
      return [
        frame(metric('候選清單', candidates.length) + metric('已選清單', 0),
          '開始時，每個座號都在候選清單，已選清單是空的。', 3.5, '準備兩份清單'),
        ...run.rows.flatMap(([round, seat, poolCounts, selected]) => {
          const index = candidates.indexOf(seat);
          const start = Math.max(0, index - 1);
          const near = candidates.slice(start, index + 2).map((value, offset) => `第 ${start + offset + 1} 項：${value} 號`);
          candidates.splice(index, 1);
          const next = candidates[index];
          const transfer = frame(tiles('已選清單', run.chosen.slice(0, selected), selected - 1) +
            metric('候選人數', poolCounts) + metric('已選人數', `${selected - 1} → ${selected}`) +
            (next === undefined ? '' : metric(`後面的 ${next} 號往前補`, `第 ${index + 2} 項 → 第 ${index + 1} 項`)),
            `第 ${round} 輪，把 ${seat} 號加到已選清單，再刪除候選清單第 ${index + 1} 項。下一輪只從留下的候選人抽。`,
            3.2, '加入後刪除');
          return round === 1 ? [
            frame(tiles('候選清單的一部分', near, index - start),
              `程式抽的是目前的第 ${index + 1} 項，再讀出那一項的座號 ${seat}。項次在刪除後可能改變。`, 4, '加入後刪除'),
            transfer
          ] : [transfer];
        }),
        frame(tiles('已選清單', run.chosen) + metric('剩餘候選人數', run.pool.length),
          '已選的四個座號互不重複。每抽出一人，就從候選清單移除一人，所以下一輪抽不到同一人。', 4, '檢查有無重複')
      ];
    },
'1150805.html': ([, run]) => {
      const deck = [...run.values];
      const shuffled = [];
      let round = 0;
      let position = 0;
      return [
        frame(tiles('原牌堆', deck) + tiles('洗好區', ['空清單']), '洗牌從原牌堆抽牌。每抽一張，就從原牌堆拿掉那一張。', 2.5, '洗牌'),
        ...run.input.data.map(value => {
          shuffled.push(...deck.splice(deck.indexOf(value), 1));
          return frame(tiles('原牌堆', deck.length ? deck : ['空清單']) + tiles('洗好區', shuffled, shuffled.length - 1),
            `抽到 ${value}，移到洗好區。原牌堆剩 ${deck.length} 張。`, 1.8, '洗牌');
        }),
        frame(tiles('目前順序', run.input.data, [], true), '洗好後，換成從左往右比相鄰的兩張牌。', 2.5, '相鄰比較'),
        ...run.rows.flatMap(([nextRound, pair, action, data], i) => {
          if (nextRound !== round) { round = nextRound; position = 0; }
          const active = [position, ++position];
          const [left, right] = pair.split('、').map(Number);
          const values = data.split('、').map(Number);
          const comparison = frame(tiles(`第 ${round} 輪｜比較後`, values, active, true),
            `比較 ${left} 和 ${right}。${left > right ? '左邊較大，交換。' : `${left === right ? '兩邊相等' : '左邊較小'}，不交換。`}`,
            1.65, '相鄰比較');
          if (round !== 1 || run.rows[i + 1]?.[0] === round) return [comparison];
          return [comparison, frame(tiles('第一輪結束', values, values.length - 1),
            '最大值已移到最右邊。下一輪少比一對，留在最右邊的項目不用再動。', 4, '相鄰比較')];
        }),
        frame(tiles('洗牌前', run.values) + tiles('洗完牌', run.input.data) + tiles('由小到大排列', run.values),
          `每輪固定一個最右邊的項目，比完 ${run.values.length - 1} 輪就停止。洗牌、排序前後，兩個 2 和兩個 4 都有保留。`, 5, '何時停止')
      ];
    },
'1150806.html': ([run, short, exact]) => {
      const need = run.input.count * 2;
      const phases = ['建立裝備庫', '洗牌', '分配', '對決'];
      const teamWins = run.rows.filter(row => row[3] === '小隊得分').length;
      const procedure = (active, visual) =>
        `<div class="lesson-preview__procedures">${tiles('主程式依序呼叫四個自訂積木', phases, active)}<div>${visual}</div></div>`;
      const inventoryCheck = test => metric('庫存與兩隊合計需求', `${test.input.stock} 件 / ${test.input.count * 2} 件`);
      const cases = [[run, '足夠有剩'], [short, '數量不足'], [exact, '剛好分完']];
      return [
        frame(procedure(0, tiles('裝備庫｜前 6 項', run.inventory.slice(0, 6)) + metric('裝備總數', run.inventory.length)),
          '主程式先呼叫「建立裝備庫」，把每件裝備依序登記在清單。', 3.5, '建立與洗牌'),
        frame(procedure(1, tiles('洗牌後｜前 6 項', run.deck.slice(0, 6)) + metric('裝備總數', run.deck.length)),
          '「洗牌」打亂裝備順序。比對洗牌前後，裝備的總數沒有改變。', 3.5, '建立與洗牌'),
        frame(procedure(2, inventoryCheck(run) + tiles('小隊', run.team) + tiles('對手', run.enemy)),
          `「分配」先檢查兩隊共需要 ${need} 件。夠用就從洗好的順序分給兩隊，每件裝備只分給其中一隊。`, 4.5, '分配與對決'),
        ...run.rows.slice(0, 2).map(([round, team, enemy, point], i) => frame(procedure(3,
          tiles('小隊', run.team, i) + tiles('對手', run.enemy, i) + metric(`第 ${round} 回合｜${team} 對 ${enemy}`, point)),
          `「對決」讀取兩隊清單各自的第 ${round} 項來比大小。這一回合${point}。`, 3.2, '分配與對決')),
        frame(procedure(3, metric('對決結果', `小隊 ${teamWins} 分、對手 ${run.rows.length - teamWins} 分`)),
          '依序比完各回合，再顯示兩隊分數。分配與對決各自負責不同的工作。', 3.5, '分配與對決'),
        frame(procedure(2, inventoryCheck(short) + output(short.text)),
          '換成庫存不足的情況。分配積木先停止程式，後面的對決也不會執行。', 4, '核對三組庫存'),
        frame(table(['案例', '庫存／需求', '分配結果'], cases.map(([test, label]) => [label,
          `${test.input.stock}／${test.input.count * 2}`, test.stopped ? '停止' : `剩 ${test.deck.length - test.team.length - test.enemy.length} 件`])),
          '用同一個主程式比對三組資料。庫存足夠才分配，剛好夠用也能完成對決，最後剩 0 件。', 5, '核對三組庫存')
      ];
    }
  };

  const demoInputs = {
    '1150706.html': [{ edges: 6, copies: 4, width: 9 }, { edges: 6, copies: 2, width: 4 }, { edges: 4, copies: 4, width: 6 }]
  };

  function mount(page, host, { required = false, onComplete } = {}) {
    const task = window.BlockProgramTasks?.[page];
    const storyboard = previews[page];
    if (!task || !storyboard || !window.BlockProgram) return null;
    // 示範會說出哪一組符合，所以防禦網用另外三組，不用學生等一下要自己判斷的資料。
    const runs = (demoInputs[page] || task.cases.map(({ values }) => values)).map(values => window.BlockProgram.execute(
      task, task.goal, values, task.variables, task.branch?.solution, task.addition?.solution));
    if (runs.some(run => run.error || !run.passed)) return null;
    const frames = storyboard(runs, task);
    const chapters = [...new Set(frames.map(({ chapter }) => chapter).filter(Boolean))];
    let duration = 0;
    const boundaries = frames.map(({ seconds }) => {
      const start = duration;
      duration += Math.round(seconds * 1000);
      return start;
    });
    const seconds = Math.ceil(duration / 1000);
    const root = document.createElement('section');
    root.className = 'lesson-preview';
    root.setAttribute('aria-labelledby', 'lesson-preview-title');
    root.innerHTML = `
      <header class="lesson-preview__header">
        <h2 id="lesson-preview-title">先看程式怎麼做</h2>
        <div class="lesson-preview__controls">
          <button type="button" data-preview-play>播放範例（${seconds} 秒）</button>
          <button type="button" data-preview-finish disabled>直接看結果</button>
        </div>
      </header>
      ${chapters.length ? `<div class="lesson-preview__chapters" role="group" aria-label="示範段落">${chapters.map(chapter =>
        `<button type="button" data-preview-chapter="${text(chapter)}" aria-label="跳到${text(chapter)}">${text(chapter)}</button>`).join('')}</div>` : ''}
      <div class="lesson-preview__timeline">
        <input type="range" min="0" max="${duration}" step="any" value="0" aria-label="動畫播放進度" data-preview-seek>
        <span data-preview-time aria-hidden="true"></span>
      </div>
      <p class="lesson-preview__watch" role="status" data-preview-watch${required ? '' : ' hidden'}>第一次請看完各段。可以跳轉，稍後再補看跳過的片段。</p>
      <figure>
        <div class="lesson-preview__stage" data-preview-stage>${frames.map(({ visual }) =>
          `<div class="lesson-preview__frame" data-preview-frame aria-hidden="true">${visual}</div>`).join('')}</div>
        <figcaption data-preview-caption>${frames.map(({ caption }) =>
          `<span data-preview-line aria-hidden="true">${text(caption)}</span>`).join('')}</figcaption>
      </figure>`;

    const play = root.querySelector('[data-preview-play]');
    const finishButton = root.querySelector('[data-preview-finish]');
    const chapterButtons = [...root.querySelectorAll('[data-preview-chapter]')];
    const views = [...root.querySelectorAll('[data-preview-frame]')];
    const lines = [...root.querySelectorAll('[data-preview-line]')];
    const timeline = root.querySelector('[data-preview-seek]');
    const clock = root.querySelector('[data-preview-time]');
    const watch = root.querySelector('[data-preview-watch]');
    const listenButtons = [...root.querySelectorAll('[data-preview-listen]')];
    const notePlayer = listenButtons.length ? window.BlockProgram.createNotePlayer() : null;
    const watched = [];
    let request = null;
    let playing = false;
    let completed = !required;
    let active = -1;
    let elapsed = 0;
    let startedAt;
    let startedFrom;
    let reducedMotion;
    let drawings = [];
    let motions = [];

    function drawPath({ line, tip, length, labels }, fraction) {
      const point = line.getPointAtLength(fraction * length);
      line.style.strokeDashoffset = String(1 - fraction);
      tip.setAttribute('cx', point.x);
      tip.setAttribute('cy', point.y);
      labels.forEach(([label, at]) => label.classList.toggle('is-drawn', fraction + 1e-8 >= at));
    }

    function draw(elapsedFraction) {
      for (const path of drawings) drawPath(path, path.from + (path.to - path.from) * elapsedFraction);
    }

    function show(index, playing = false) {
      if (index === active) return;
      notePlayer?.stop();
      motions.forEach(animation => animation.cancel());
      motions = [];
      const previous = views[active];
      const next = views[index];
      const previousTiles = previous?.querySelectorAll('[data-tile]');
      const nextTiles = next.querySelectorAll('[data-tile]');
      const moving = Boolean(playing && !reducedMotion && previousTiles?.length && nextTiles.length);
      const positions = new Map();
      if (moving) previousTiles.forEach(tile => positions.set(tile.dataset.tile, tile.getBoundingClientRect()));
      previous?.toggleAttribute('data-preview-cut', moving);
      next.toggleAttribute('data-preview-cut', moving);
      previous?.setAttribute('aria-hidden', 'true');
      lines[active]?.setAttribute('aria-hidden', 'true');
      next.setAttribute('aria-hidden', 'false');
      lines[index].setAttribute('aria-hidden', 'false');
      active = index;
      chapterButtons.forEach(button => {
        if (frames[index].chapter === button.dataset.previewChapter) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      });

      drawings = [...next.querySelectorAll('[data-draw-from]')].flatMap(plot => {
        const line = plot.querySelector('polyline');
        const tip = line.nextElementSibling;
        const length = line.getTotalLength();
        // Draw the stroke and move the pen in the same SVG units, at every viewport size.
        if (line.hasAttribute('vector-effect')) {
          const { width, height } = line.ownerSVGElement.viewBox.baseVal;
          line.removeAttribute('vector-effect');
          line.setAttribute('stroke-width', Math.max(width, height) / 80);
        }
        const from = Number(plot.dataset.drawFrom);
        const to = Number(plot.dataset.drawTo);
        const labels = [...plot.querySelectorAll('[data-draw-label]')].map(label => [label, Number(label.dataset.drawLabel)]);
        const path = { line, tip, length, from, to, labels };
        line.style.strokeDasharray = '1 1';
        line.style.strokeLinecap = 'round';
        // Flush static paths once. Only paths being drawn enter the per-frame loop.
        if (!reducedMotion && from !== to) return [path];
        drawPath(path, to);
        return [];
      });
      draw(0);
      if (!moving) return;
      nextTiles.forEach(tile => {
        const old = positions.get(tile.dataset.tile);
        if (!old || !tile.animate) return;
        const box = tile.getBoundingClientRect();
        const x = old.left - box.left;
        const y = old.top - box.top;
        if (!x && !y) return;
        motions.push(tile.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'translate(0, 0)' }],
          { duration: 420, easing: 'ease-in-out' }));
      });
    }

    function timeLabel(value) {
      const whole = Math.floor(value);
      return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
    }

    function renderAt(position, animate = false) {
      elapsed = position;
      const index = boundaries.findLastIndex(start => start <= elapsed);
      show(index, animate);
      const fraction = (elapsed - boundaries[index]) / ((boundaries[index + 1] ?? duration) - boundaries[index]);
      draw(Math.min(1, fraction));
      timeline.value = String(elapsed);
      const label = `${timeLabel(elapsed === duration ? seconds : elapsed / 1000)} / ${timeLabel(seconds)}`;
      if (clock.textContent !== label) {
        clock.textContent = label;
        timeline.setAttribute('aria-valuetext', label);
      }
    }

    function recordPlayback(from, to) {
      if (completed || to <= from) return;
      const index = watched.findIndex(([, end]) => end >= from);
      if (index === -1) watched.push([from, to]);
      else {
        let next = index;
        while (next < watched.length && watched[next][0] <= to) {
          from = Math.min(from, watched[next][0]);
          to = Math.max(to, watched[next][1]);
          next++;
        }
        watched.splice(index, next - index, [from, to]);
      }
      if (watched[0][0] === 0 && watched[0][1] === duration) {
        completed = true;
        watch.textContent = '各段都已看完，可以開始課程。';
        finishButton.disabled = false;
        onComplete?.();
      }
    }

    function updatePlayButton() {
      play.textContent = playing ? '暫停' : elapsed === duration
        ? completed ? '重播範例' : '補看未播放處'
        : elapsed ? '繼續播放' : `播放範例（${seconds} 秒）`;
    }

    function stopClock() {
      if (request !== null) cancelAnimationFrame(request);
      request = null;
    }

    function pause() {
      stopClock();
      playing = false;
      root.classList.remove('is-playing');
      motions.forEach(animation => animation.finish());
      updatePlayButton();
    }

    function tick(now) {
      const position = Math.min(duration, Math.max(elapsed, startedFrom + now - startedAt));
      recordPlayback(elapsed, position);
      renderAt(position, true);
      if (position === duration) pause();
      else request = requestAnimationFrame(tick);
    }

    function startClock() {
      startedFrom = elapsed;
      startedAt = performance.now();
      if (!document.hidden) request = requestAnimationFrame(tick);
    }

    function seek(position) {
      stopClock();
      motions.forEach(animation => animation.cancel());
      motions = [];
      if (position === duration) pause();
      renderAt(position);
      if (playing) startClock();
      updatePlayButton();
    }

    play.addEventListener('click', () => {
      if (playing) { pause(); return; }
      notePlayer?.stop();
      if (elapsed === duration) {
        const firstUnwatched = watched[0]?.[0] === 0 ? watched[0][1] : 0;
        seek(completed ? 0 : firstUnwatched);
      }
      playing = true;
      root.classList.add('is-playing');
      updatePlayButton();
      startClock();
    });
    chapterButtons.forEach(button => button.addEventListener('click', () => {
      seek(boundaries[frames.findIndex(frame => frame.chapter === button.dataset.previewChapter)]);
    }));
    timeline.addEventListener('input', () => seek(timeline.valueAsNumber));
    finishButton.addEventListener('click', () => { if (completed) seek(duration); });
    listenButtons.forEach(button => button.addEventListener('click', () => {
      const status = root.querySelector('[data-preview-listen-status]');
      if (status) status.hidden = notePlayer.play(runs[Number(button.dataset.previewListen)].notes);
    }));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) notePlayer?.stop();
      if (!playing) return;
      if (document.hidden) stopClock();
      else if (request === null) startClock();
    });
    reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    finishButton.disabled = !completed;
    host.append(root);
    renderAt(0);
    return {
      setVisible(visible) {
        if (!visible) notePlayer?.stop();
        if (!visible && playing) pause();
        root.hidden = !visible;
      }
    };
  }

  window.LessonPreview = { mount };
})();

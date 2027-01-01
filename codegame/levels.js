/* 關卡地圖與限制：33 關都是自行設計。基礎 8 關、程序 7 關、迴圈 9 關、除錯 4 關、條件 5 關。 */
(function (root) {
    'use strict';
    const first = ['forward', 'light'], turns = ['forward', 'left', 'right', 'light'], jumps = ['forward', 'left', 'right', 'jump', 'light'], withP1 = [...jumps, 'p1'], withP2 = [...withP1, 'p2'];
    const arrows = '→↓←↑';
    // 地圖寫法：數字是高度，* 是藍色目標，箭頭是起點和朝向，. 是空洞。
    function level(id, title, [main, p1, p2], commands, rows) {
        const goals = [], start = {}, board = rows.map((text, row) => text.trim().split(/\s+/).map((cell, col) => {
            if (cell === '.') return null;
            if (cell.includes('*')) goals.push([row, col]);
            if (arrows.includes(cell.at(-1))) Object.assign(start, { row, col, direction: arrows.indexOf(cell.at(-1)) });
            return Number(cell[0]);
        }));
        return { id, group: Number(id[0]), number: Number(id[2]), title, board, goals, start, capacity: { main, p1, p2 }, commands: [...commands] };
    }
    const levels = [
        level('1-1', '第一盞燈', [5, 0, 0], first, [
            '0↓',
            '0',
            '0',
            '0*'
        ]),
        level('1-2', '轉彎前進', [12, 0, 0], turns, [
            '0→  0   0   .',
            '.   .   0   .',
            '.   .   0   0*'
        ]),
        level('1-3', '跳上台階', [12, 0, 0], jumps, [
            '0→  1   2',
            '.   .   3*'
        ]),
        level('1-4', '高高低低', [12, 0, 0], jumps, [
            '1   1   0*',
            '1   .   .',
            '0↑  .   .'
        ]),
        level('1-5', '三盞燈', [14, 0, 0], jumps, [
            '0*→ 0   1*',
            '.   .   1',
            '.   0*  0'
        ]),
        level('1-6', '兩頭的燈', [16, 0, 0], jumps, [
            '3*  2   1',
            '.   .   1',
            '0*  0←  0'
        ]),
        level('1-7', '曲折小路', [14, 0, 0], jumps, [
            '0→  0*  .',
            '.   1*  1*',
            '.   .   0*'
        ]),
        level('1-8', '上山再下山', [14, 0, 0], jumps, [
            '1*  0*  1   2*',
            '.   .   0↑  .'
        ]),
        level('2-1', '第一次用 P1', [6, 8, 0], withP1, [
            '0→  0   0*  0   0*',
            '.   .   .   .   0',
            '.   .   .   .   0*',
            '.   .   .   .   0',
            '.   .   .   .   0*'
        ]),
        level('2-2', '之字山路', [6, 8, 0], withP1, [
            '.   .   .   .   .   .   .   .   4',
            '.   .   .   .   .   .   3   3   3*',
            '.   .   .   .   2   2   2*  .   .',
            '.   .   1   1   1*  .   .   .   .',
            '0→  0   0*  .   .   .   .   .   .'
        ]),
        level('2-3', '三段台階', [10, 8, 0], withP1, [
            '0→  1*  2*  .   .   .   .',
            '.   .   2   .   .   .   .',
            '.   .   1*  .   .   .   .',
            '.   .   0*  0   0   1*  2*'
        ]),
        level('2-4', '加入 P2', [6, 8, 8], withP2, [
            '.   0→  0*  0*  0*  0',
            '.   .   .   .   .   0',
            '.   .   .   .   .   1',
            '.   .   .   .   .   1*',
            '.   .   .   .   .   1*',
            '.   .   .   .   .   1*',
            '2*  2*  2*  2   1   1'
        ]),
        level('2-5', '三座小山', [5, 6, 8], withP2, [
            '0→  1*  2*  1*  0',
            '.   .   .   .   1*',
            '.   .   .   .   2*',
            '.   .   .   .   1*',
            '0   1*  2*  1*  0'
        ]),
        level('2-6', '四座小島', [8, 8, 8], withP2, [
            '1*  1*  .   .   1*→ 1*',
            '1*  .   .   .   .   1*',
            '0   .   .   .   .   0',
            '0   .   .   .   .   0',
            '1*  .   .   .   .   1*',
            '1*  1*  0   0   1*  1*'
        ]),
        level('3-1', '點滿長廊', [1, 4, 0], withP1, [
            '0*',
            '0*',
            '0*',
            '0*',
            '0*',
            '0*',
            '0*',
            '0*↑'
        ]),
        level('3-2', '起伏的小路', [1, 4, 0], withP1, [
            '0→  1*  0   1*  2   3*  2   1*  2   1*'
        ]),
        level('3-3', '環山步道', [1, 10, 0], withP1, [
            '0→  0*  1*  1   0',
            '1   .   .   .   0*',
            '1*  .   .   .   1*',
            '0*  .   .   .   1',
            '0   1   1*  0*  0'
        ]),
        level('3-4', '旋轉高塔', [1, 8, 0], withP1, [
            '4*  0→  1*',
            '3   .   1',
            '3*  2   2*'
        ]),
        level('3-5', '四面燈塔', [1, 8, 8], withP2, [
            '.   .   1*  .   .',
            '.   0→  0   0   .',
            '1*  0   .   0   1*',
            '.   0   0   0   .',
            '.   .   1*  .   .'
        ]),
        level('3-6', '城堡巡邏', [1, 8, 8], withP2, [
            '.   .   .   1*  .',
            '1*  0*→ 0*  0*  .',
            '.   0*  .   0*  .',
            '.   0*  0*  0*  1*',
            '.   1*  .   .   .'
        ])
    ];

    // 自行設計的暖身關：一次只多一個新想法，插在難度跳得比較大的關卡前面。
    const ring = size => Array.from({ length: size }, (_, row) => Array.from({ length: size }, (_, col) => row % (size - 1) && col % (size - 1) ? null : 0));
    const stairs = () => [[0, 0, 1, 1, 2, 2, 3, 3, 4]], stairLights = () => [[0, 2], [0, 4], [0, 6], [0, 8]];
    const bigRing = ring(5), bigLights = bigRing.flatMap((cells, row) => cells.flatMap((height, col) => height === null ? [] : [[row, col]]));
    const moves = ['forward', 'left', 'right', 'jump', 'light', 'p1'];
    const warmups = [
        { before: '3-1', id: '暖身A', number: 'A', group: 2, title: '走上樓梯', tip: '目標：點亮所有藍色格子。主程式只有六格，把重複的動作放進程序。', board: stairs(), goals: stairLights(), capacity: { main: 6, p1: 8, p2: 0 }, commands: moves },
        { before: '3-1', id: '暖身B', number: 'B', group: 3, title: '同一座樓梯', tip: '目標：和上一關同一座樓梯，但是主程式只剩一格。', board: stairs(), goals: stairLights(), capacity: { main: 1, p1: 8, p2: 0 }, commands: moves },
        { before: '3-3', id: '暖身C', number: 'C', group: 3, title: '繞操場', tip: '目標：點亮四個角落。這次重複的動作裡，還要換方向。', board: ring(3), goals: [[0, 0], [0, 2], [2, 0], [2, 2]], capacity: { main: 1, p1: 8, p2: 0 }, commands: moves },
        { before: '3-5', id: '暖身D', number: 'D', group: 3, title: '大操場', tip: '目標：點亮整圈操場。這次有 P1 和 P2 兩個程序可以用。', board: bigRing, goals: bigLights, capacity: { main: 1, p1: 8, p2: 8 }, commands: [...moves, 'p2'] }
    ];
    for (const { before, ...level } of warmups) levels.splice(levels.findIndex(item => item.id === before), 0, { ...level, start: { row: 0, col: 0, direction: 0 } });
    // 除錯關：程式先排好，但藏了錯。fixes.star 是錯的處數，改到 fixes.max 處以內都算過關。
    const program = (main, p1 = [], p2 = []) => ({ main, p1, p2 });
    const turning = ['forward', 'left', 'right', 'jump', 'light'];
    levels.push(
        { id: '4-1', group: 4, number: 1, title: '迷路的機器人', tip: '目標：點亮所有藍色格子。程式已經排好，但有 1 處錯了，找出來改好。', board: [[0, 0, 0], [null, null, 0], [null, null, 0]], goals: [[0, 2], [2, 2]], capacity: { main: 10, p1: 0, p2: 0 }, commands: turning,
            fixes: { star: 1, max: 2 }, broken: program(['forward', 'forward', 'light', 'left', 'forward', 'forward', 'light']) },
        { id: '4-2', group: 4, number: 2, title: '歪掉的樓梯', tip: '目標：點亮所有藍色格子。P1 有 1 處錯了，找出來改好。', board: [[0, 0, null, null], [null, 0, 0, null], [null, null, 0, 0]], goals: [[0, 1], [1, 2], [2, 3]], capacity: { main: 6, p1: 8, p2: 0 }, commands: moves,
            fixes: { star: 1, max: 2 }, broken: program(['p1', 'p1', 'p1'], ['forward', 'light', 'right', 'forward']) },
        { id: '4-3', group: 4, number: 3, title: '不亮的燈', tip: '目標：點亮所有藍色格子。迴圈裡有 1 處錯了，找出來改好。', board: ring(3), goals: [[0, 1], [1, 0], [1, 2], [2, 1]], capacity: { main: 1, p1: 8, p2: 0 }, commands: moves,
            fixes: { star: 1, max: 2 }, broken: program(['p1'], ['forward', 'forward', 'light', 'right', 'p1']) },
        { id: '4-4', group: 4, number: 4, title: '兩個地方故障', tip: '目標：點亮所有藍色格子。這次有 2 處錯了，一次修一處。', board: [[0, 1, 0], [1, null, 1], [0, 1, 0]], goals: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 2], [2, 0], [2, 1], [2, 2]], capacity: { main: 1, p1: 8, p2: 8 }, commands: [...moves, 'p2'],
            fixes: { star: 2, max: 3 }, broken: program(['p1'], ['p2', 'p2', 'left', 'p1'], ['forward', 'light']) }
    );
    for (const level of levels) if (level.group === 4) level.start = { row: 0, col: 0, direction: 0 };

    // 條件關：每一段路長短不同，只靠重複走不完，要看格子的顏色決定做什麼。
    const walk = ['forward', 'left', 'right', 'light', 'p1'];
    const cells = text => text.trim().split('/').map(row => [...row.trim()]);
    // 地圖符號：. 空洞、0～9 高度、* 燈（高度 0）、g 綠色、p 紫色（高度 0）。
    function draw(text) {
        const board = [], goals = [], marks = { green: [], purple: [] };
        cells(text).forEach((row, r) => { board.push(row.map((cell, c) => {
            if (cell === '*') goals.push([r, c]);
            if (cell === 'g') marks.green.push([r, c]);
            if (cell === 'p') marks.purple.push([r, c]);
            return cell === '.' ? null : Number(cell) || 0;
        })); });
        return { board, goals, marks };
    }
    levels.push(
        { id: '5-1', group: 5, number: 1, title: '綠色路口', tip: '目標：點亮所有藍色格子。每段路不一樣長，走到綠色 ◆ 要轉彎，請用「如果」圖卡。', ...draw('0****g / .....* / ..***g'), start: { row: 0, col: 0, direction: 0 }, capacity: { main: 1, p1: 8, p2: 0 }, commands: [...walk, 'ifgreen'] },
        { id: '5-2', group: 5, number: 2, title: '翻過小山', tip: '目標：點亮所有藍色格子。路有高有低，走到紫色 ● 要轉彎，請用「如果」圖卡。', board: [[5, 4, 5, 4], [4, null, null, 3], [3, null, null, 2], [2, null, null, 1], [null, null, null, 0]], goals: [[0, 1], [0, 2], [1, 0], [1, 3], [2, 0], [2, 3], [3, 0], [3, 3]], marks: { green: [], purple: [[0, 0], [0, 3]] }, start: { row: 4, col: 3, direction: 3 }, capacity: { main: 1, p1: 8, p2: 0 }, commands: ['forward', 'left', 'right', 'jump', 'light', 'p1', 'ifpurple'] },
        { id: '5-3', group: 5, number: 3, title: '兩種路口', tip: '目標：點亮所有藍色格子。綠色 ◆ 和紫色 ●，要轉的方向不同，請用「如果」圖卡。', ...draw('0**g. / ...*. / .p*g. / .*... / .p***'), start: { row: 0, col: 0, direction: 0 }, capacity: { main: 1, p1: 8, p2: 0 }, commands: [...walk, 'ifgreen', 'ifpurple'] },
        { id: '5-4', group: 5, number: 4, title: '路邊的燈', tip: '目標：點亮所有藍色格子。綠色 ◆ 旁邊有一盞燈，點完要回到路上，請用「如果」圖卡。', ...draw('...**.*.* / 000gg0g0g / ..0..0.0.'), start: { row: 1, col: 0, direction: 0 }, capacity: { main: 1, p1: 6, p2: 8 }, commands: [...walk, 'p2', 'ifgreen'] },
        { id: '5-5', group: 5, number: 5, title: '巡邏整座公園', tip: '目標：點亮所有藍色格子。綠色 ◆ 旁邊有燈，紫色 ● 要轉彎，請用「如果」圖卡。', ...draw('..*.*.... / .0g0g00p. / ...0...g* / ......00. / .......g* / ...g000p. / ...*.....'), start: { row: 1, col: 1, direction: 0 }, capacity: { main: 1, p1: 8, p2: 8 }, commands: [...walk, 'p2', 'ifgreen', 'ifpurple'] }
    );
    if (typeof module === 'object' && module.exports) module.exports = levels;
    else root.CodeGameLevels = levels;
})(typeof globalThis !== 'undefined' ? globalThis : this);

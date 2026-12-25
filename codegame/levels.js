/* 關卡地圖與限制：原版 20 關（來源與校對資料見 source-levels.json）加上自行設計的 4 個暖身關、4 個除錯關和 5 個條件關。 */
(function (root) {
    'use strict';
    const levels = [
  {
    "id": "1-1",
    "group": 1,
    "number": 1,
    "title": "第一盞燈",
    "sourceName": "DOJOONE",
    "board": [
      [
        null,
        null,
        null
      ],
      [
        0,
        0,
        0
      ],
      [
        null,
        null,
        null
      ]
    ],
    "goals": [
      [
        1,
        2
      ]
    ],
    "start": {
      "row": 1,
      "col": 0,
      "direction": 0
    },
    "capacity": {
      "main": 3,
      "p1": 0,
      "p2": 0
    },
    "commands": [
      "forward",
      "light"
    ]
  },
  {
    "id": "1-2",
    "group": 1,
    "number": 2,
    "title": "轉彎前進",
    "sourceName": "DOJOTURN",
    "board": [
      [
        0,
        0,
        0
      ],
      [
        0,
        null,
        0
      ],
      [
        0,
        null,
        0
      ]
    ],
    "goals": [
      [
        2,
        2
      ]
    ],
    "start": {
      "row": 2,
      "col": 0,
      "direction": 3
    },
    "capacity": {
      "main": 12,
      "p1": 0,
      "p2": 0
    },
    "commands": [
      "forward",
      "left",
      "right",
      "light"
    ]
  },
  {
    "id": "1-3",
    "group": 1,
    "number": 3,
    "title": "跳上階梯",
    "sourceName": "DOJOJUMP",
    "board": [
      [
        1,
        0
      ],
      [
        2,
        3
      ]
    ],
    "goals": [
      [
        1,
        1
      ]
    ],
    "start": {
      "row": 0,
      "col": 1,
      "direction": 2
    },
    "capacity": {
      "main": 12,
      "p1": 0,
      "p2": 0
    },
    "commands": [
      "forward",
      "left",
      "right",
      "jump",
      "light"
    ]
  },
  {
    "id": "1-4",
    "group": 1,
    "number": 4,
    "title": "跨越高低",
    "sourceName": "BASIC_codehour",
    "board": [
      [
        0,
        0,
        0
      ],
      [
        1,
        1,
        1
      ],
      [
        0,
        0,
        0
      ],
      [
        1,
        1,
        1
      ],
      [
        2,
        2,
        2
      ]
    ],
    "goals": [
      [
        4,
        2
      ]
    ],
    "start": {
      "row": 0,
      "col": 0,
      "direction": 0
    },
    "capacity": {
      "main": 12,
      "p1": 0,
      "p2": 0
    },
    "commands": [
      "forward",
      "left",
      "right",
      "jump",
      "light"
    ]
  },
  {
    "id": "1-5",
    "group": 1,
    "number": 5,
    "title": "三個目標",
    "sourceName": "DOJOTHREE",
    "board": [
      [
        0,
        0,
        0
      ],
      [
        1,
        0,
        0
      ],
      [
        1,
        1,
        2
      ]
    ],
    "goals": [
      [
        0,
        2
      ],
      [
        1,
        0
      ],
      [
        2,
        2
      ]
    ],
    "start": {
      "row": 2,
      "col": 2,
      "direction": 2
    },
    "capacity": {
      "main": 12,
      "p1": 0,
      "p2": 0
    },
    "commands": [
      "forward",
      "left",
      "right",
      "jump",
      "light"
    ]
  },
  {
    "id": "1-6",
    "group": 1,
    "number": 6,
    "title": "探索高台",
    "sourceName": "BASICFINAL2",
    "board": [
      [
        0,
        0,
        1
      ],
      [
        0,
        0,
        1
      ],
      [
        2,
        2,
        2
      ],
      [
        3,
        0,
        0
      ],
      [
        3,
        0,
        0
      ]
    ],
    "goals": [
      [
        2,
        2
      ],
      [
        4,
        0
      ]
    ],
    "start": {
      "row": 0,
      "col": 1,
      "direction": 0
    },
    "capacity": {
      "main": 12,
      "p1": 0,
      "p2": 0
    },
    "commands": [
      "forward",
      "left",
      "right",
      "jump",
      "light"
    ]
  },
  {
    "id": "1-7",
    "group": 1,
    "number": 7,
    "title": "點亮四角",
    "sourceName": "BASICFINAL3",
    "board": [
      [
        0,
        1,
        0
      ],
      [
        0,
        2,
        1
      ]
    ],
    "goals": [
      [
        0,
        1
      ],
      [
        0,
        2
      ],
      [
        1,
        1
      ],
      [
        1,
        2
      ]
    ],
    "start": {
      "row": 1,
      "col": 0,
      "direction": 3
    },
    "capacity": {
      "main": 12,
      "p1": 0,
      "p2": 0
    },
    "commands": [
      "forward",
      "left",
      "right",
      "jump",
      "light"
    ]
  },
  {
    "id": "1-8",
    "group": 1,
    "number": 8,
    "title": "階梯巡航",
    "sourceName": "BASICFINAL4",
    "board": [
      [
        0,
        0,
        0
      ],
      [
        0,
        1,
        0
      ],
      [
        0,
        2,
        2
      ],
      [
        2,
        1,
        1
      ]
    ],
    "goals": [
      [
        3,
        0
      ],
      [
        3,
        1
      ],
      [
        3,
        2
      ]
    ],
    "start": {
      "row": 0,
      "col": 1,
      "direction": 1
    },
    "capacity": {
      "main": 12,
      "p1": 0,
      "p2": 0
    },
    "commands": [
      "forward",
      "left",
      "right",
      "jump",
      "light"
    ]
  },
  {
    "id": "2-1",
    "group": 2,
    "number": 1,
    "title": "第一次用 P1",
    "sourceName": "PROC1_codehour",
    "board": [
      [
        1,
        1,
        1,
        1
      ],
      [
        null,
        null,
        null,
        1
      ],
      [
        null,
        null,
        null,
        1
      ],
      [
        1,
        1,
        1,
        1
      ]
    ],
    "goals": [
      [
        0,
        0
      ],
      [
        0,
        3
      ],
      [
        3,
        3
      ]
    ],
    "start": {
      "row": 3,
      "col": 0,
      "direction": 0
    },
    "capacity": {
      "main": 12,
      "p1": 8,
      "p2": 0
    },
    "commands": [
      "forward",
      "left",
      "right",
      "jump",
      "light",
      "p1"
    ]
  },
  {
    "id": "2-2",
    "group": 2,
    "number": 2,
    "title": "長路拆成程序",
    "sourceName": "PROC_JR2",
    "board": [
      [
        0,
        0,
        null,
        null,
        null
      ],
      [
        null,
        0,
        0,
        null,
        null
      ],
      [
        null,
        null,
        0,
        0,
        null
      ],
      [
        null,
        null,
        null,
        0,
        0
      ],
      [
        null,
        null,
        null,
        null,
        0
      ]
    ],
    "goals": [
      [
        4,
        4
      ]
    ],
    "start": {
      "row": 0,
      "col": 0,
      "direction": 0
    },
    "capacity": {
      "main": 12,
      "p1": 8,
      "p2": 0
    },
    "commands": [
      "forward",
      "left",
      "right",
      "jump",
      "light",
      "p1"
    ]
  },
  {
    "id": "2-3",
    "group": 2,
    "number": 3,
    "title": "重複的階梯",
    "sourceName": "PROCPATTERN",
    "board": [
      [
        0,
        0,
        0,
        0
      ],
      [
        1,
        1,
        1,
        1
      ],
      [
        2,
        2,
        2,
        2
      ]
    ],
    "goals": [
      [
        0,
        3
      ],
      [
        1,
        0
      ],
      [
        2,
        3
      ]
    ],
    "start": {
      "row": 0,
      "col": 0,
      "direction": 0
    },
    "capacity": {
      "main": 12,
      "p1": 8,
      "p2": 0
    },
    "commands": [
      "forward",
      "left",
      "right",
      "jump",
      "light",
      "p1"
    ]
  },
  {
    "id": "2-4",
    "group": 2,
    "number": 4,
    "title": "加入 P2",
    "sourceName": "PROC2_codehour",
    "board": [
      [
        2,
        2,
        2,
        2,
        2
      ],
      [
        2,
        null,
        null,
        null,
        null
      ],
      [
        2,
        2,
        2,
        2,
        2
      ],
      [
        null,
        null,
        null,
        null,
        2
      ],
      [
        2,
        2,
        2,
        2,
        2
      ]
    ],
    "goals": [
      [
        0,
        1
      ],
      [
        0,
        2
      ],
      [
        0,
        3
      ],
      [
        0,
        4
      ],
      [
        2,
        0
      ],
      [
        2,
        1
      ],
      [
        2,
        2
      ],
      [
        2,
        3
      ],
      [
        4,
        1
      ],
      [
        4,
        2
      ],
      [
        4,
        3
      ],
      [
        4,
        4
      ]
    ],
    "start": {
      "row": 4,
      "col": 0,
      "direction": 0
    },
    "capacity": {
      "main": 12,
      "p1": 8,
      "p2": 8
    },
    "commands": [
      "forward",
      "left",
      "right",
      "jump",
      "light",
      "p1",
      "p2"
    ]
  },
  {
    "id": "2-5",
    "group": 2,
    "number": 5,
    "title": "三排階梯",
    "sourceName": "PROC3_HOC2016",
    "board": [
      [
        3,
        2,
        1,
        0,
        0,
        0
      ],
      [
        0,
        0,
        0,
        0,
        0,
        0
      ],
      [
        0,
        3,
        2,
        1,
        0,
        0
      ],
      [
        0,
        0,
        0,
        0,
        0,
        0
      ],
      [
        0,
        0,
        3,
        2,
        1,
        0
      ]
    ],
    "goals": [
      [
        0,
        0
      ],
      [
        0,
        1
      ],
      [
        0,
        2
      ],
      [
        0,
        3
      ],
      [
        2,
        1
      ],
      [
        2,
        2
      ],
      [
        2,
        3
      ],
      [
        2,
        4
      ],
      [
        4,
        2
      ],
      [
        4,
        3
      ],
      [
        4,
        4
      ],
      [
        4,
        5
      ]
    ],
    "start": {
      "row": 4,
      "col": 5,
      "direction": 2
    },
    "capacity": {
      "main": 12,
      "p1": 8,
      "p2": 8
    },
    "commands": [
      "forward",
      "left",
      "right",
      "jump",
      "light",
      "p1",
      "p2"
    ]
  },
  {
    "id": "2-6",
    "group": 2,
    "number": 6,
    "title": "四座平台",
    "sourceName": "PROC4_codehour",
    "board": [
      [
        1,
        1,
        0,
        1,
        1
      ],
      [
        1,
        1,
        0,
        1,
        1
      ],
      [
        0,
        0,
        0,
        0,
        0
      ],
      [
        1,
        1,
        0,
        1,
        1
      ],
      [
        1,
        1,
        0,
        1,
        1
      ]
    ],
    "goals": [
      [
        0,
        0
      ],
      [
        0,
        1
      ],
      [
        0,
        3
      ],
      [
        0,
        4
      ],
      [
        1,
        0
      ],
      [
        1,
        1
      ],
      [
        1,
        3
      ],
      [
        1,
        4
      ],
      [
        3,
        0
      ],
      [
        3,
        1
      ],
      [
        3,
        3
      ],
      [
        3,
        4
      ],
      [
        4,
        0
      ],
      [
        4,
        1
      ],
      [
        4,
        3
      ],
      [
        4,
        4
      ]
    ],
    "start": {
      "row": 4,
      "col": 4,
      "direction": 2
    },
    "capacity": {
      "main": 12,
      "p1": 8,
      "p2": 8
    },
    "commands": [
      "forward",
      "left",
      "right",
      "jump",
      "light",
      "p1",
      "p2"
    ]
  },
  {
    "id": "3-1",
    "group": 3,
    "number": 1,
    "title": "前進再呼叫自己",
    "sourceName": "LOOP_JR1",
    "board": [
      [
        0,
        0,
        0,
        0,
        0,
        0,
        0
      ],
      [
        1,
        1,
        1,
        1,
        1,
        1,
        1
      ],
      [
        0,
        0,
        0,
        0,
        0,
        0,
        0
      ]
    ],
    "goals": [
      [
        1,
        1
      ],
      [
        1,
        2
      ],
      [
        1,
        3
      ],
      [
        1,
        4
      ],
      [
        1,
        5
      ],
      [
        1,
        6
      ]
    ],
    "start": {
      "row": 1,
      "col": 0,
      "direction": 0
    },
    "capacity": {
      "main": 1,
      "p1": 3,
      "p2": 0
    },
    "commands": [
      "forward",
      "left",
      "right",
      "jump",
      "light",
      "p1"
    ]
  },
  {
    "id": "3-2",
    "group": 3,
    "number": 2,
    "title": "跳躍再呼叫自己",
    "sourceName": "LOOP_JR2",
    "board": [
      [
        0,
        0,
        0,
        0,
        0,
        0,
        0
      ],
      [
        0,
        1,
        2,
        3,
        2,
        1,
        2
      ],
      [
        0,
        0,
        0,
        0,
        0,
        0,
        0
      ]
    ],
    "goals": [
      [
        1,
        1
      ],
      [
        1,
        2
      ],
      [
        1,
        3
      ],
      [
        1,
        4
      ],
      [
        1,
        5
      ],
      [
        1,
        6
      ]
    ],
    "start": {
      "row": 1,
      "col": 0,
      "direction": 0
    },
    "capacity": {
      "main": 1,
      "p1": 3,
      "p2": 0
    },
    "commands": [
      "forward",
      "left",
      "right",
      "jump",
      "light",
      "p1"
    ]
  },
  {
    "id": "3-3",
    "group": 3,
    "number": 3,
    "title": "環形巡邏",
    "sourceName": "LOOP1_codehour",
    "board": [
      [
        2,
        2,
        1,
        2,
        2
      ],
      [
        2,
        0,
        0,
        0,
        2
      ],
      [
        1,
        0,
        0,
        0,
        1
      ],
      [
        2,
        0,
        0,
        0,
        2
      ],
      [
        2,
        2,
        1,
        2,
        2
      ]
    ],
    "goals": [
      [
        0,
        0
      ],
      [
        0,
        2
      ],
      [
        0,
        4
      ],
      [
        2,
        0
      ],
      [
        2,
        4
      ],
      [
        4,
        0
      ],
      [
        4,
        2
      ],
      [
        4,
        4
      ]
    ],
    "start": {
      "row": 4,
      "col": 1,
      "direction": 2
    },
    "capacity": {
      "main": 1,
      "p1": 8,
      "p2": 0
    },
    "commands": [
      "forward",
      "left",
      "right",
      "jump",
      "light",
      "p1"
    ]
  },
  {
    "id": "3-4",
    "group": 3,
    "number": 4,
    "title": "階梯循環",
    "sourceName": "LOOP2_codehour",
    "board": [
      [
        1,
        1,
        null,
        null,
        null
      ],
      [
        null,
        1,
        1,
        null,
        null
      ],
      [
        null,
        null,
        1,
        1,
        null
      ],
      [
        null,
        null,
        null,
        1,
        1
      ],
      [
        null,
        null,
        null,
        null,
        1
      ]
    ],
    "goals": [
      [
        0,
        0
      ],
      [
        1,
        1
      ],
      [
        2,
        2
      ],
      [
        3,
        3
      ],
      [
        4,
        4
      ]
    ],
    "start": {
      "row": 0,
      "col": 0,
      "direction": 0
    },
    "capacity": {
      "main": 1,
      "p1": 8,
      "p2": 0
    },
    "commands": [
      "forward",
      "left",
      "right",
      "jump",
      "light",
      "p1"
    ]
  },
  {
    "id": "3-5",
    "group": 3,
    "number": 5,
    "title": "周界點燈",
    "sourceName": "LOOP3_codehour",
    "board": [
      [
        2,
        1,
        1,
        1,
        2
      ],
      [
        1,
        0,
        0,
        0,
        1
      ],
      [
        1,
        0,
        0,
        0,
        1
      ],
      [
        1,
        0,
        0,
        0,
        1
      ],
      [
        2,
        1,
        1,
        1,
        2
      ]
    ],
    "goals": [
      [
        0,
        0
      ],
      [
        0,
        1
      ],
      [
        0,
        2
      ],
      [
        0,
        3
      ],
      [
        0,
        4
      ],
      [
        1,
        0
      ],
      [
        1,
        4
      ],
      [
        2,
        0
      ],
      [
        2,
        4
      ],
      [
        3,
        0
      ],
      [
        3,
        4
      ],
      [
        4,
        0
      ],
      [
        4,
        1
      ],
      [
        4,
        2
      ],
      [
        4,
        3
      ],
      [
        4,
        4
      ]
    ],
    "start": {
      "row": 0,
      "col": 0,
      "direction": 0
    },
    "capacity": {
      "main": 1,
      "p1": 8,
      "p2": 8
    },
    "commands": [
      "forward",
      "left",
      "right",
      "jump",
      "light",
      "p1",
      "p2"
    ]
  },
  {
    "id": "3-6",
    "group": 3,
    "number": 6,
    "title": "四角迴圈",
    "sourceName": "LOOP4_codehour",
    "board": [
      [
        0,
        1,
        0,
        1,
        0
      ],
      [
        1,
        1,
        0,
        1,
        1
      ],
      [
        0,
        0,
        1,
        0,
        0
      ],
      [
        1,
        1,
        0,
        1,
        1
      ],
      [
        0,
        1,
        0,
        1,
        0
      ]
    ],
    "goals": [
      [
        0,
        0
      ],
      [
        0,
        4
      ],
      [
        1,
        1
      ],
      [
        1,
        3
      ],
      [
        3,
        1
      ],
      [
        3,
        3
      ],
      [
        4,
        0
      ],
      [
        4,
        4
      ]
    ],
    "start": {
      "row": 0,
      "col": 0,
      "direction": 0
    },
    "capacity": {
      "main": 1,
      "p1": 8,
      "p2": 8
    },
    "commands": [
      "forward",
      "left",
      "right",
      "jump",
      "light",
      "p1",
      "p2"
    ]
  }
];
    // 原版這幾關的格數剛好等於最少步數，新手多走一步就過不了，所以多給兩格；最少張數改成加分星。
    const roomy = { '1-5': 'main', '1-6': 'main', '1-7': 'main', '1-8': 'main', '3-3': 'p1' };
    for (const level of levels) if (roomy[level.id]) level.capacity[roomy[level.id]] += 2;

    // 自行設計的暖身關：一次只多一個新想法，插在難度跳得比較大的關卡前面。原版關卡的編號不變。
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

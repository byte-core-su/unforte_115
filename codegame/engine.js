(function (root) {
    'use strict';
    const DIRECTIONS = [[0, 1], [1, 0], [0, -1], [-1, 0]];
    const key = (row, col) => `${row},${col}`;
    // 條件圖卡：站在這種顏色的格子上，才做後面那一張圖卡。
    const CONDITIONS = { ifgreen: 'green', ifpurple: 'purple' };
    // 兩份程式差幾處：換掉、多放、少放一張，或相鄰兩張對調，都算一處。
    function countChanges(before, after) {
        return ['main', 'p1', 'p2'].reduce((sum, section) => {
            const a = before[section] || [], b = after[section] || [], d = [];
            for (let i = 0; i <= a.length; i++) for (let j = 0; j <= b.length; j++) {
                (d[i] ||= [])[j] = !i ? j : !j ? i : Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
                if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
            }
            return sum + d[a.length][b.length];
        }, 0);
    }
    const copyPrograms = programs => Object.fromEntries(['main', 'p1', 'p2'].map(section => [section, [...(programs[section] || [])]]));

    function validatePrograms(level, programs) {
        if (!programs || typeof programs !== 'object') throw new TypeError('需要主程式與程序資料。');
        for (const section of ['main', 'p1', 'p2']) {
            const commands = programs[section] || [];
            if (!Array.isArray(commands) || commands.length > level.capacity[section]) throw new RangeError(`${section.toUpperCase()} 超過指令格數。`);
            if (commands.some(command => !level.commands.includes(command))) throw new TypeError('包含本關不可使用的指令。');
        }
        return copyPrograms(programs);
    }

    class Machine {
        constructor(level, programs, options = {}) {
            this.level = level;
            this.programs = validatePrograms(level, programs);
            this.robot = { ...level.start };
            this.lit = new Set();
            this.goals = new Set(level.goals.map(([row, col]) => key(row, col)));
            this.stack = [{ section: 'main', index: 0 }];
            this.steps = 0;
            this.usedCondition = false; // 有沒有真的靠「如果」決定過一次
            this.calls = new Map(); // 還沒做完的程序：開始時的狀態 → 當時的堆疊深度
            this.limit = options.limit || 10000;
            this.status = 'ready';
            this.last = null;
        }

        // 同一個程序還沒做完，又在一模一樣的狀態下從頭開始，就會永遠重複下去。
        repeats(section) {
            const { row, col, direction } = this.robot, state = `${section}|${row},${col},${direction}|${[...this.lit].sort().join(' ')}`;
            if (this.calls.has(state)) return true;
            this.calls.set(state, this.stack.length);
            return false;
        }

        height(row, col) { return this.level.board[row]?.[col] ?? null; }

        step() {
            if (['won', 'ended', 'limit'].includes(this.status)) return this.snapshot();
            // Return from completed procedures iteratively; self-calls never use the JS call stack.
            while (this.stack.length) {
                const frame = this.stack[this.stack.length - 1];
                if (frame.index < this.programs[frame.section].length) break;
                this.stack.pop();
                for (const [state, depth] of this.calls) if (depth > this.stack.length) this.calls.delete(state);
            }
            if (!this.stack.length) {
                this.status = 'ended';
                this.last = null;
                return this.snapshot();
            }
            if (this.steps >= this.limit) {
                this.status = 'limit';
                this.last = null;
                return this.snapshot();
            }
            const frame = this.stack[this.stack.length - 1];
            const index = frame.index++;
            const command = this.programs[frame.section][index];
            const last = { section: frame.section, index, command, blocked: false, reason: '' };
            this.steps += 1;
            this.status = 'running';
            const robot = this.robot;
            if (command === 'left') robot.direction = (robot.direction + 3) % 4;
            else if (command === 'right') robot.direction = (robot.direction + 1) % 4;
            else if (command === 'forward' || command === 'jump') {
                const [dr, dc] = DIRECTIONS[robot.direction];
                const row = robot.row + dr;
                const col = robot.col + dc;
                const from = this.height(robot.row, robot.col);
                const to = this.height(row, col);
                // Code Hour: blocked commands leave the robot in place and execution continues.
                const movable = to !== null && (command === 'forward' ? to === from : to < from || to === from + 1);
                if (movable) Object.assign(robot, { row, col });
                else {
                    last.blocked = true;
                    last.reason = to === null ? '前方是邊界或空洞，機器人留在原位。' : command === 'forward' ? '前進需要相同高度，機器人留在原位。' : '跳躍只能向上一步或跳至較低處，機器人留在原位。';
                }
            } else if (command === 'light') {
                const tile = key(robot.row, robot.col);
                if (this.goals.has(tile)) {
                    if (this.lit.has(tile)) this.lit.delete(tile);
                    else this.lit.add(tile);
                } else last.reason = '目前是一般方格，點燈沒有改變目標。';
            } else if (CONDITIONS[command]) {
                const program = this.programs[frame.section];
                last.met = Boolean(this.level.marks?.[CONDITIONS[command]]?.some(([row, col]) => row === robot.row && col === robot.col));
                if (last.met) this.usedCondition = true;
                else {
                    // 連著放兩張「如果」時，後面那張和它管的圖卡要一起跳過。
                    while (CONDITIONS[program[frame.index]]) frame.index++;
                    frame.index = Math.min(frame.index + 1, program.length);
                }
                last.next = frame.index;
            } else if (command === 'p1' || command === 'p2') {
                const current = this.stack[this.stack.length - 1];
                // Tail calls can replace their frame, keeping unbounded loops memory bounded.
                if (current.index >= this.programs[current.section].length) this.stack.pop();
                this.stack.push({ section: command, index: 0 });
                if (!this.programs[command].length) last.reason = `${command.toUpperCase()} 尚未放入指令，會直接返回。`;
            }
            this.last = last;
            if ((command === 'p1' || command === 'p2') && this.repeats(command)) this.status = 'limit';
            // Stop immediately at the final light, even within a recursive loop.
            // 條件關一定要用到「如果」：碰巧繞完也亮燈時停下來，但不算過關。
            if (this.goals.size > 0 && this.lit.size === this.goals.size) {
                this.status = this.level.marks && !this.usedCondition ? 'ended' : 'won';
                last.needsCondition = this.status === 'ended';
            }
            return this.snapshot();
        }

        snapshot() {
            return { robot: { ...this.robot }, lit: [...this.lit], steps: this.steps, status: this.status, last: this.last ? { ...this.last } : null };
        }
    }

    function run(level, programs, options) {
        const machine = new Machine(level, programs, options);
        do { machine.step(); } while (machine.status === 'running' || machine.status === 'ready');
        return machine.snapshot();
    }

    const api = { Machine, run, validatePrograms, copyPrograms, countChanges, CONDITIONS, DIRECTIONS };
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.CodeGameEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

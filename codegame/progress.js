(function (root) {
    'use strict';
    const PREFIX = 'codegame.codehour.v1:';
    // 第 1～3 組的地圖換過一次（maps 2）。舊紀錄保留「已完成」，但舊地圖的程式和張數不再算數。
    const MAPS = 2, redrawn = /^[123]-\d$/;
    const emptyRecord = () => ({ version: 1, maps: MAPS, currentLevel: '1-1', levels: {}, demos: [], opened: [] });
    const clone = value => JSON.parse(JSON.stringify(value));
    const studentKey = student => PREFIX + JSON.stringify([student.className, student.studentId]);

    class ProgressStore {
        constructor(storage, levels) { this.storage = storage; this.levels = levels; this.available = true; }
        load(student) {
            this.available = true;
            try {
                const raw = this.storage?.getItem(studentKey(student));
                if (!this.storage) throw new Error('Storage unavailable');
                if (!raw) return emptyRecord();
                const input = JSON.parse(raw);
                const result = emptyRecord();
                if (input.version !== 1 || !input.levels || typeof input.levels !== 'object') return result;
                if (this.levels.some(level => level.id === input.currentLevel)) result.currentLevel = input.currentLevel;
                // 迴圈示範原本放在 3-1，現在移到暖身B；看過的人不用再看一次。
                if (Array.isArray(input.demos)) result.demos = [...new Set(input.demos.map(id => id === '3-1' ? '暖身B' : id))].filter(id => this.levels.some(level => level.id === id));
                // 加入暖身關以前就開放的關卡要繼續開放，不能把學生鎖回去。
                const already = Array.isArray(input.opened) ? input.opened : Object.entries({ '3-1': '2-6', '3-3': '3-2', '3-5': '3-4' }).filter(([, previous]) => input.levels[previous]?.completed === true).map(([id]) => id);
                result.opened = already.filter(id => this.levels.some(level => level.id === id));
                for (const level of this.levels) {
                    const entry = input.levels[level.id];
                    if (!entry || typeof entry !== 'object') continue;
                    const outdated = input.maps !== MAPS && redrawn.test(level.id);
                    const programs = {};
                    for (const section of ['main', 'p1', 'p2']) {
                        const commands = outdated ? [] : entry.programs?.[section];
                        programs[section] = Array.isArray(commands) ? commands.slice(0, level.capacity[section]).filter(command => level.commands.includes(command)) : [];
                    }
                    const number = value => Number.isSafeInteger(value) && value >= 0 ? Math.min(value, 1e9) : 0;
                    result.levels[level.id] = {
                        programs, attempts: number(entry.attempts), fails: number(entry.fails), elapsedMs: number(entry.elapsedMs), completed: entry.completed === true,
                        bestCommands: !outdated && Number.isSafeInteger(entry.bestCommands) && entry.bestCommands > 0 && entry.bestCommands <= 28 ? entry.bestCommands : null,
                        completedAt: typeof entry.completedAt === 'string' && !Number.isNaN(Date.parse(entry.completedAt)) ? entry.completedAt : null,
                        ...(level.fixes ? { bestChanges: Number.isSafeInteger(entry.bestChanges) && entry.bestChanges > 0 && entry.bestChanges <= level.fixes.max ? entry.bestChanges : null } : {}),
                        bestProgram: outdated ? null : this.validBest(level, entry.bestProgram),
                        lastRun: outdated ? null : this.validRun(entry.lastRun)
                    };
                }
                return result;
            } catch { this.available = false; return emptyRecord(); }
        }
        validBest(level, programs) {
            if (!programs || typeof programs !== 'object') return null;
            const valid = ['main', 'p1', 'p2'].every(section => Array.isArray(programs[section]) && programs[section].length <= level.capacity[section] && programs[section].every(command => level.commands.includes(command)));
            return valid ? clone(programs) : null;
        }
        validRun(run) {
            if (!run || !['won', 'ended', 'limit', 'stopped'].includes(run.status) || !Number.isSafeInteger(run.steps) || run.steps < 0 || run.steps > 10000) return null;
            return { status: run.status, steps: run.steps };
        }
        save(student, record) {
            try {
                if (!this.storage) throw new Error('Storage unavailable');
                this.storage.setItem(studentKey(student), JSON.stringify(record));
                this.available = true;
                return true;
            } catch { this.available = false; return false; }
        }
    }

    const api = { ProgressStore, emptyRecord, studentKey };
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.CodeGameProgress = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

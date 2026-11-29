// Local course records. The PNG digest detects edits, but it is not a digital signature.
(() => {
  'use strict';

  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  const keyword = 'unforte-learning-proof\0';
  const maxPngBytes = 5 * 1024 * 1024;
  const headings = { first: '第一節完成證明', second: '第二節完成證明', course: '整課完成證書' };
  const periods = { first: '完成第一節', second: '完成第二節', course: '完成第一節、第二節' };
  const themes = {
    // Grade 7, units 1–6: blocks, control structures, polygon, spiral, mandala, parameters.
    '0701': { colors: ['#FBE6C6', '#9A5B19', '#543016'], motif: '0,12 26,12 26,3 46,3 46,12 73,12 73,35 0,35 0,12;10,45 36,45 36,52 57,52 57,45 83,45 83,67 10,67 10,45' },
    '0702': { colors: ['#D9EFF1', '#287483', '#103945'], motif: '0,68 0,16 22,16 22,0 44,0 44,16 76,16 76,44 56,44 56,68 0,68;16,78 16,62 69,62 69,78' },
    '0703': { colors: ['#DFECCC', '#526D35', '#2A3D18'], motif: '2,32 25,3 63,3 86,32 63,62 25,62 2,32;18,32 33,15 55,15 70,32 55,50 33,50 18,32' },
    '0704': { colors: ['#DCE7F8', '#4269A4', '#203D69'], motif: '4,68 4,3 84,3 84,57 19,57 19,16 69,16 69,45 35,45 35,26 54,26 54,35' },
    '0705': { colors: ['#F7DEE8', '#9D4C72', '#59273F'], motif: '0,36 44,0 88,36 44,72 0,36;14,10 74,10 74,62 14,62 14,10;20,36 44,14 68,36 44,58 20,36' },
    '0706': { colors: ['#DDE5F0', '#526783', '#283A55'], motif: '8,14 84,14;8,36 84,36;8,58 84,58;27,5 27,23;63,27 63,45;43,49 43,67' },
    // Grade 8, units 1–6: list, music, statistics, draw, sort, custom block.
    '0801': { colors: ['#EDE4F8', '#7454A6', '#342051'], motif: '4,12 8,12;18,12 77,12;4,34 8,34;18,34 69,34;4,56 8,56;18,56 56,56;68,44 81,56 68,68 55,56 68,44' },
    '0802': { colors: ['#DCEBFA', '#306F9A', '#183E59'], motif: '23,56 23,15 70,4 70,44;23,24 70,13;23,47 11,47 6,55 11,62 23,56;70,35 58,35 53,43 58,50 70,44' },
    '0803': { colors: ['#F7E6C3', '#8A651C', '#4C360D'], motif: '3,4 3,66 86,66;17,66 17,43 28,43 28,66;41,66 41,25 52,25 52,66;66,66 66,11 77,11 77,66' },
    '0804': { colors: ['#F8DFD6', '#994D40', '#55271F'], motif: '8,23 47,8 60,53 21,67 8,23;32,14 66,5 80,48 62,55;34,25 36,36;26,32 44,29' },
    '0805': { colors: ['#D9EDE4', '#387650', '#1D422F'], motif: '5,18 64,18;5,36 53,36;5,54 40,54;75,55 75,24;64,35 75,24 86,35' },
    '0806': { colors: ['#E4E4F8', '#5958A0', '#2E2C59'], motif: '6,20 29,20 29,9 49,9 49,20 81,20 81,51 6,51 6,20;21,36 31,36;40,36 50,36;59,36 69,36' }
  };
  const normalizeLearner = value => value.normalize('NFKC').trim().replace(/\s+/g, ' ');
  const normalizeClass = value => normalizeLearner(value).replace(/^(\d+)\s*班$/, '$1');
  const normalizeSeat = value => normalizeLearner(value).replace(/\s*號$/, '').replace(/^0+/, '');
  const invalidImage = '請選擇本站下載的單節完成證明原始 PNG。';

  function today() {
    const parts = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(new Date());
    return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type).value).join('-');
  }

  function validateIdentity({ className, seatNumber, name } = {}) {
    if (typeof className !== 'string' || typeof seatNumber !== 'string' || typeof name !== 'string') throw Error('請填寫班級、座號和姓名。');
    const identity = { className: normalizeClass(className), seatNumber: normalizeSeat(seatNumber), name: normalizeLearner(name) };
    if (!identity.className || identity.className.length > 16) throw Error('請填寫班級，最多 16 個字。');
    if (!/^\d{1,3}$/.test(identity.seatNumber)) throw Error('請填寫有效的座號。');
    if (!identity.name || identity.name.length > 32) throw Error('請填寫姓名，最多 32 個字。');
    return identity;
  }

  function createRecord(lesson, kind, identity) {
    return { version: 2, lesson, kind, identity: validateIdentity(identity), issued: today() };
  }

  function describeLearner(record) {
    if (record.version === 1) return record.learner;
    const { className, seatNumber, name } = record.identity;
    return `班級 ${className}｜座號 ${seatNumber.padStart(2, '0')}｜姓名 ${name}`;
  }

  async function digestRecord(record, ...imageParts) {
    if (!globalThis.crypto?.subtle) throw Error('請用新版瀏覽器開啟課程網站，再試一次。');
    const parts = [...imageParts, new TextEncoder().encode(JSON.stringify(record))];
    const content = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
    let offset = 0;
    for (const part of parts) {
      content.set(part, offset);
      offset += part.length;
    }
    const digest = await globalThis.crypto.subtle.digest('SHA-256', content);
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  }

  function crc32(bytes) {
    let crc = -1;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    return (crc ^ -1) >>> 0;
  }

  function* chunks(bytes) {
    if (bytes.length > maxPngBytes || !signature.every((byte, index) => byte === bytes[index])) throw Error(invalidImage);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (let offset = signature.length; offset + 12 <= bytes.length;) {
      const end = offset + 12 + view.getUint32(offset);
      if (end > bytes.length) break;
      const name = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
      yield { name, offset, end, data: bytes.subarray(offset + 8, end - 4), checksum: view.getUint32(end - 4) };
      if (name === 'IEND') return;
      offset = end;
    }
    throw Error(invalidImage);
  }

  async function attachRecord(bytes, record) {
    let end;
    for (const chunk of chunks(bytes)) if (chunk.name === 'IEND') end = chunk.offset;
    const checkedRecord = record.version === 2 ? { ...record, integrity: await digestRecord(record, bytes) } : record;
    const payload = new TextEncoder().encode(keyword + encodeURIComponent(JSON.stringify(checkedRecord)));
    const chunk = new Uint8Array(payload.length + 12);
    const header = new DataView(chunk.buffer);
    header.setUint32(0, payload.length);
    chunk.set([116, 69, 88, 116], 4); // PNG tEXt chunk type.
    chunk.set(payload, 8);
    header.setUint32(chunk.length - 4, crc32(chunk.subarray(4, -4)));
    return new Blob([bytes.subarray(0, end), chunk, bytes.subarray(end)], { type: 'image/png' });
  }

  async function readRecord(bytes) {
    let record;
    let found;
    try {
      for (const chunk of chunks(bytes)) {
        if (chunk.name !== 'tEXt' || chunk.data.length > 2048) continue;
        const text = new TextDecoder().decode(chunk.data);
        if (!text.startsWith(keyword)) continue;
        if (record || crc32(bytes.subarray(chunk.offset + 4, chunk.offset + 8 + chunk.data.length)) !== chunk.checksum) throw Error(invalidImage);
        const value = JSON.parse(decodeURIComponent(text.slice(keyword.length)));
        if (![1, 2].includes(value?.version) || typeof value.lesson !== 'string' || !/^1150[78]0[1-6]\.html$/.test(value.lesson) ||
          typeof value.kind !== 'string' || !Object.hasOwn(headings, value.kind) ||
          typeof value.issued !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.issued)) throw Error(invalidImage);
        record = value;
        found = chunk;
      }
      if (!record) throw Error(invalidImage);
      if (record.version === 1) {
        if (typeof record.learner !== 'string' || !record.learner.trim() || record.learner.length > 48) throw Error(invalidImage);
        return record;
      }
      validateIdentity(record.identity);
      if (typeof record.integrity !== 'string' || !/^[\da-f]{64}$/.test(record.integrity)) throw Error(invalidImage);
    } catch { throw Error(invalidImage); }
    const { integrity, ...original } = record;
    const digest = await digestRecord(original, bytes.subarray(0, found.offset), bytes.subarray(found.end));
    if (digest !== integrity) throw Error('證明圖片或資料已變更，請改用下載的原始 PNG。');
    return { ...original, identity: validateIdentity(original.identity) };
  }

  function legacyIdentity(learner) {
    const value = normalizeLearner(learner);
    const match = /^(.+?)\s*班\s*(\d+)\s*號[ ,，、|]*(.*)$/.exec(value)
      || /^(\d+)\s+(\d+)(?:[ ,，、|]+(.+))?$/.exec(value);
    if (!match) return null;
    const [, className, seatNumber, name] = match;
    return { className, seatNumber, name };
  }

  function matchesLegacy(learner, identity) {
    const legacy = legacyIdentity(learner);
    if (!legacy) throw Error('這張舊版證明缺少可核對的班級和座號，請重新下載該節的新版證明。');
    const { className, seatNumber, name } = legacy;
    const sameClass = [className, `${className.trim()}班`].some(value => normalizeClass(value) === identity.className);
    return sameClass && normalizeSeat(seatNumber) === identity.seatNumber &&
      (!name || normalizeLearner(name) === identity.name);
  }

  async function combineFiles(files) {
    if (files.length !== 2) throw Error('請同時選擇兩張單節完成證明。');
    if (files.some(file => file.size > maxPngBytes)) throw Error(invalidImage);
    const [one, two] = await Promise.all(files.map(async file => readRecord(new Uint8Array(await file.arrayBuffer()))));
    const kinds = new Set([one.kind, two.kind]);
    if (!kinds.has('first') || !kinds.has('second')) throw Error('請各選一張第一節和第二節的完成證明。');
    if (one.lesson !== two.lesson) throw Error('兩張證明必須屬於同一課。');
    if (one.version === 1 && two.version === 1) {
      if (normalizeLearner(one.learner) !== normalizeLearner(two.learner)) throw Error('兩張舊版證明的學生資料不一致。');
      return { version: 1, lesson: one.lesson, kind: 'course', learner: normalizeLearner(one.learner), issued: today() };
    }
    const [current, other] = one.version === 2 ? [one, two] : [two, one];
    const matches = other.version === 1
      ? matchesLegacy(other.learner, current.identity)
      : Object.keys(current.identity).every(field => current.identity[field] === other.identity[field]);
    if (!matches) throw Error('兩張證明的班級、座號或姓名不一致。');
    return createRecord(current.lesson, 'course', current.identity);
  }

  function strokePath(context, points) {
    context.beginPath();
    context.moveTo(...points[0]);
    for (const point of points.slice(1)) context.lineTo(...point);
    context.stroke();
  }

  function drawEmblem(context, kind, ink) {
    context.save();
    context.translate(1006, 182);
    context.strokeStyle = ink;
    context.fillStyle = ink;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    const circle = (x, y, radius) => {
      context.beginPath();
      context.arc(x, y, radius, 0, 2 * Math.PI);
    };
    context.lineWidth = 2;
    context.globalAlpha = 0.30;
    for (const radius of [82, 68]) {
      circle(0, 0, radius);
      context.stroke();
    }
    context.globalAlpha = 1;
    context.lineWidth = 5;
    if (kind === 'first') {
      strokePath(context, [[-32, 23], [-32, -19], [0, -19], [0, 16], [32, 16], [32, -22]]);
      for (const [x, y] of [[-32, 23], [32, -22]]) {
        circle(x, y, 8);
        context.fill();
      }
    } else if (kind === 'second') {
      strokePath(context, [[-33, 0], [0, -35], [33, 0], [0, 35], [-33, 0]]);
      strokePath(context, [[-14, 0], [-4, 10], [15, -11]]);
    } else {
      strokePath(context, [[-19, 21], [-27, 49], [-10, 40], [0, 49], [10, 40], [27, 49], [19, 21]]);
      const edge = Array.from({ length: 21 }, (_, index) => {
        const angle = (index / 10 - 0.5) * Math.PI;
        const radius = index % 2 ? 28 : 35;
        return [Math.cos(angle) * radius, Math.sin(angle) * radius - 7];
      });
      strokePath(context, edge);
      strokePath(context, [[-12, -7], [-4, 2], [13, -15]]);
    }
    context.restore();
  }

  function drawProof(context, width, height, record, title) {
    const theme = themes[record.lesson.slice(3, 7)];
    const { kind } = record;
    const [light, middle, deep] = theme.colors;
    const banner = { first: light, second: middle, course: deep }[kind];
    const headerInk = kind === 'first' ? deep : '#ffffff';
    const accent = kind === 'course' ? '#e7c98b' : headerInk;
    const muted = '#475569';
    const text = (value, x, y, size, color, weight = 400, maxWidth = 1000) => {
      context.font = `${weight} ${size}px "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif`;
      context.fillStyle = color;
      context.fillText(value, x, y, maxWidth);
    };
    context.fillStyle = '#f4f1eb';
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#fffdf8';
    context.fillRect(28, 28, 1144, 704);
    if (kind === 'course') {
      context.globalAlpha = 0.08;
      context.fillStyle = deep;
      context.fillRect(28, 330, 1144, 402);
      context.globalAlpha = 1;
    }
    context.fillStyle = banner;
    context.fillRect(28, 28, 1144, 302);
    context.strokeStyle = deep;
    context.globalAlpha = 0.45;
    context.strokeRect(28.5, 28.5, 1143, 703);
    context.globalAlpha = 0.25;
    context.strokeRect(46.5, 330.5, 1107, 383);
    context.strokeStyle = headerInk;
    context.strokeRect(46.5, 46.5, 1107, 283);
    context.globalAlpha = 1;
    context.fillStyle = accent;
    context.fillRect(88, 89, 46, 4);
    text('國中資訊科技・學習成果', 150, 101, 31, headerInk, 700);
    text(headings[kind], 83, 218, 78, headerInk, 700, 806);
    text(title, 88, 297, 42, headerInk, 700, 803);
    drawEmblem(context, kind, accent);

    context.save();
    context.translate(958, 500);
    context.scale(1.65, 1.65);
    context.globalAlpha = 0.085;
    context.strokeStyle = deep;
    context.lineWidth = 3;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    for (const path of theme.motif.split(';')) {
      strokePath(context, path.split(' ').map(point => point.split(',').map(Number)));
    }
    context.restore();

    const { className, seatNumber, name } = record.identity ?? legacyIdentity(record.learner) ?? { name: record.learner };
    const columns = [
      { x: 88, label: '班級', value: className, width: 170 },
      { x: 285, label: '座號', value: seatNumber?.padStart(2, '0'), width: 134 },
      { x: 452, label: '姓名', value: name, width: 660 }
    ];
    for (const { x, label, value, width: columnWidth } of columns) {
      text(label, x, 409, 30, muted, 700);
      text(value || '—', x, 486, 55, '#263244', 700, columnWidth);
    }
    context.fillStyle = deep;
    context.globalAlpha = 0.27;
    for (const x of [255, 422]) context.fillRect(x, 391, 2, 104);
    context.fillRect(88, 520, 1024, 2);
    context.globalAlpha = 1;
    const completed = kind === 'course' ? '已完成第一節與第二節' : `已${periods[kind]}`;
    text(completed, 88, 584, 35, deep, 700);
    text(`開立日期  ${record.issued.replaceAll('-', '.')}`, 88, 649, 30, muted);
    text('由課程網站的本機學習紀錄開立', 750, 649, 24, muted, 400, 362);
  }

  async function download(record, title) {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 760;
    const context = canvas.getContext('2d');
    if (!context) throw Error('這個瀏覽器無法製作證明圖片。');
    drawProof(context, canvas.width, canvas.height, record, title);
    const image = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!image) throw Error('這次未能製作圖片，請再試一次。');
    const proof = await attachRecord(new Uint8Array(await image.arrayBuffer()), record);
    const uri = URL.createObjectURL(proof);
    const link = document.createElement('a');
    link.href = uri;
    link.download = `${record.lesson.replace('.html', '')}-${record.kind}.png`;
    document.body.append(link);
    try {
      link.click();
    } finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(uri), 1000);
    }
  }

  const api = { headings, periods, createRecord, describeLearner, attachRecord, readRecord, combineFiles, download };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.LessonProofs = api;
})();

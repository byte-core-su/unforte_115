// Local course records. The PNG digest detects edits, but it is not a digital signature.
(() => {
  'use strict';

  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  const keyword = 'unforte-learning-proof\0';
  const maxPngBytes = 5 * 1024 * 1024;
  const headings = { first: '第一節完成證明', second: '第二節完成證明', course: '整課完成證書' };
  const periods = { first: '完成第一節', second: '完成第二節', course: '完成第一節、第二節' };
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

  function matchesLegacy(learner, identity) {
    const value = normalizeLearner(learner);
    const match = /^(.+?)\s*班\s*(\d+)\s*號[ ,，、|]*(.*)$/.exec(value)
      || /^(\d+)\s+(\d+)(?:[ ,，、|]+(.+))?$/.exec(value);
    if (!match) throw Error('這張舊版證明缺少可核對的班級和座號，請重新下載該節的新版證明。');
    const [, className, seatNumber, name] = match;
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

  async function download(record, title) {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 760;
    const context = canvas.getContext('2d');
    if (!context) throw Error('這個瀏覽器無法製作證明圖片。');
    context.fillStyle = '#f0f5f9';
    context.fillRect(0, 0, 1200, 760);
    context.fillStyle = '#fff';
    context.fillRect(38, 38, 1124, 684);
    context.fillStyle = '#0e6677';
    context.fillRect(38, 38, 1124, 12);
    context.textAlign = 'center';
    const line = (value, y, size, color, weight = 400) => {
      context.font = `${weight} ${size}px "Microsoft JhengHei", "Noto Sans TC", sans-serif`;
      context.fillStyle = color;
      context.fillText(value, 600, y, 980);
    };
    line('國中資訊科技｜學習紀錄', 127, 28, '#0e6677', 700);
    line(headings[record.kind], 232, 66, '#17324a', 700);
    line(title, 322, 42, '#17324a', 700);
    if (record.version === 2) {
      const { className, seatNumber, name } = record.identity;
      line(name, 410, 43, '#17324a', 700);
      line(`班級 ${className}　座號 ${seatNumber.padStart(2, '0')}`, 464, 30, '#475569');
    } else line(record.learner, 420, 43, '#17324a', 700);
    line(periods[record.kind], 538, 33, '#0e6677', 700);
    line(`開立日期 ${record.issued}`, 601, 26, '#475569');
    line('由課程網站的本機學習紀錄開立', 658, 24, '#475569');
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

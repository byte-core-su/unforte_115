// Local course records. PNG metadata supports merging, but it is not a digital signature.
(() => {
  'use strict';

  const signature = [137, 80, 78, 71, 13, 10, 26, 10];
  const keyword = 'unforte-learning-proof\0';
  const maxPngBytes = 5 * 1024 * 1024;
  const headings = { first: '第一節完成證明', second: '第二節完成證明', course: '整課完成證書' };
  const periods = { first: '完成第一節', second: '完成第二節', course: '完成第一節、第二節' };
  const normalizeLearner = value => value.normalize('NFKC').trim().replace(/\s+/g, ' ');
  const invalidImage = '請選擇本站下載的單節完成證明原始 PNG。';

  function today() {
    const parts = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(new Date());
    return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type).value).join('-');
  }

  function createRecord(lesson, kind, name) {
    const learner = normalizeLearner(name);
    if (!learner || learner.length > 48) throw Error('請輸入班級座號或姓名，最多 48 個字。');
    return { version: 1, lesson, kind, learner, issued: today() };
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
      yield { name, offset, data: bytes.subarray(offset + 8, end - 4), checksum: view.getUint32(end - 4) };
      if (name === 'IEND') return;
      offset = end;
    }
    throw Error(invalidImage);
  }

  function attachRecord(bytes, record) {
    let end;
    for (const chunk of chunks(bytes)) if (chunk.name === 'IEND') end = chunk.offset;
    const payload = new TextEncoder().encode(keyword + encodeURIComponent(JSON.stringify(record)));
    const chunk = new Uint8Array(payload.length + 12);
    const header = new DataView(chunk.buffer);
    header.setUint32(0, payload.length);
    chunk.set([116, 69, 88, 116], 4); // PNG tEXt chunk type.
    chunk.set(payload, 8);
    header.setUint32(chunk.length - 4, crc32(chunk.subarray(4, -4)));
    return new Blob([bytes.subarray(0, end), chunk, bytes.subarray(end)], { type: 'image/png' });
  }

  function readRecord(bytes) {
    try {
      let record;
      for (const chunk of chunks(bytes)) {
        if (chunk.name !== 'tEXt' || chunk.data.length > 2048) continue;
        const text = new TextDecoder().decode(chunk.data);
        if (!text.startsWith(keyword)) continue;
        if (record || crc32(bytes.subarray(chunk.offset + 4, chunk.offset + 8 + chunk.data.length)) !== chunk.checksum) throw Error(invalidImage);
        const value = JSON.parse(decodeURIComponent(text.slice(keyword.length)));
        if (value?.version !== 1 || typeof value.lesson !== 'string' || !/^1150[78]0[1-6]\.html$/.test(value.lesson) ||
          typeof value.kind !== 'string' || !Object.hasOwn(headings, value.kind) ||
          typeof value.learner !== 'string' || !value.learner.trim() || value.learner.length > 48 ||
          typeof value.issued !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.issued)) throw Error(invalidImage);
        record = value;
      }
      if (record) return record;
    } catch { /* Handle malformed PNGs and invalid proof records the same way. */ }
    throw Error(invalidImage);
  }

  async function combineFiles(files) {
    if (files.length !== 2) throw Error('請同時選擇兩張單節完成證明。');
    if (files.some(file => file.size > maxPngBytes)) throw Error(invalidImage);
    const [one, two] = await Promise.all(files.map(async file => readRecord(new Uint8Array(await file.arrayBuffer()))));
    const kinds = new Set([one.kind, two.kind]);
    if (!kinds.has('first') || !kinds.has('second')) throw Error('請各選一張第一節和第二節的完成證明。');
    if (one.lesson !== two.lesson) throw Error('兩張證明必須屬於同一課。');
    if (normalizeLearner(one.learner) !== normalizeLearner(two.learner)) throw Error('兩張證明的班級座號或姓名不一致。');
    return createRecord(one.lesson, 'course', one.learner);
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
    line(record.learner, 420, 43, '#17324a', 700);
    line(periods[record.kind], 506, 33, '#0e6677', 700);
    line(`開立日期 ${record.issued}`, 601, 26, '#475569');
    line('由課程網站的本機學習紀錄開立', 658, 24, '#475569');
    const image = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!image) throw Error('這次未能製作圖片，請再試一次。');
    const uri = URL.createObjectURL(attachRecord(new Uint8Array(await image.arrayBuffer()), record));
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

  const api = { headings, periods, createRecord, attachRecord, readRecord, combineFiles, download };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.LessonProofs = api;
})();

/* Finds which worksheet columns hold Mechanism, Operation, Start, Duration, End
   and Remark. Header matching runs in the browser; the AI reads a small sample of
   the sheet when headers alone are not enough. Never changes the worksheet. */
(function (root) {
  'use strict';
  const FIELDS = ['cluster', 'operation', 'start', 'duration', 'end', 'remark'];
  const LABELS = { cluster: 'Cluster / Mechanism', operation: 'Operation', start: 'Start Time', duration: 'Duration', end: 'End Time', remark: 'Remark' };
  const PATTERNS = {
    cluster: /^(mechanism|cluster|equipment|actuator|device|resource|station|unit|cocau|cum|cumcocau|thietbi)$/,
    operation: /^(operation|activity|description|process|step|task|action|motion|hoatdong|congdoan|thaotac|mota|noidung)$/,
    start: /^(start|starttime|starttimes|starts|startsec|startseconds|begin|begintime|thoigianbatdau|batdau|tgbatdau)$/,
    duration: /^(duration|durations|durationtime|durationtimes|durationsec|durationseconds|time|times|cycletime|operationtime|thoigianhoatdong|thoigian|thoiluong)$/,
    end: /^(end|endtime|endtimes|ends|endsec|endseconds|finish|finishtime|thoigianketthuc|ketthuc|tgketthuc)$/,
    remark: /^(remark|remarks|note|notes|comment|ghichu)$/
  };

  const letter = index => { let n = index + 1, out = ''; while (n) { const r = (n - 1) % 26; out = String.fromCharCode(65 + r) + out; n = Math.floor((n - 1) / 26); } return out; };
  const columnIndex = text => String(text).split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
  const filled = v => v !== null && v !== undefined && String(v).trim() !== '';
  // Accents, spaces and units are ignored: "Thời gian bắt đầu (s)" matches "thoigianbatdau".
  const normalize = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/đ/g, 'd').replace(/[([][^)\]]*[)\]]/g, '').replace(/[^a-z0-9]/g, '');

  // A title block may sit above the table, so the header is looked for in the first 30 rows.
  function byHeader(matrix) {
    let best = null;
    matrix.slice(0, 30).forEach((line, row) => {
      const columns = {};
      (line || []).forEach((value, col) => {
        const text = normalize(value);
        const field = text && FIELDS.find(f => columns[f] === undefined && PATTERNS[f].test(text));
        if (field) columns[field] = col;
      });
      const usable = columns.start !== undefined && (columns.duration !== undefined || columns.end !== undefined);
      const score = Object.keys(columns).length + (usable ? 10 : 0);
      if (score && (!best || score > best.score)) best = { score, headerRow: row, columns };
    });
    return best;
  }

  // Ranges run from the first data row to the last row that has a Start value.
  function toRanges(matrix, columns, firstRow, toNumber) {
    let last = firstRow;
    for (let r = firstRow; r < matrix.length; r++) {
      const value = matrix[r]?.[columns.start ?? columns.duration ?? columns.end];
      if (columns.start === undefined ? filled(value) : toNumber(value) !== null) last = r;
    }
    // Two rows of headroom at least, so a fresh sheet still gets a usable range.
    last = Math.max(last, firstRow + 1);
    return Object.fromEntries(FIELDS.map(f => [f, columns[f] === undefined ? '' : letter(columns[f]) + (firstRow + 1) + ':' + letter(columns[f]) + (last + 1)]));
  }

  // What is sent to the AI: the first non-empty rows, short texts only.
  function sample(matrix) {
    const rows = [];
    for (let r = 0; r < matrix.length && rows.length < 40; r++) {
      const cells = {};
      (matrix[r] || []).slice(0, 52).forEach((value, c) => { if (filled(value)) cells[letter(c)] = String(value).slice(0, 60); });
      if (Object.keys(cells).length) rows.push({ row: r + 1, cells });
    }
    return rows;
  }

  // Share of the filled data cells in a time column that really are numbers.
  function numericShare(matrix, col, firstRow, toNumber) {
    const values = matrix.slice(firstRow).map(line => line?.[col]).filter(filled);
    return values.length ? values.filter(v => toNumber(v) !== null).length / values.length : 0;
  }

  async function askAi(client, matrix, toNumber) {
    const rows = sample(matrix);
    if (rows.length < 2) throw new Error('Worksheet chưa có đủ dữ liệu.');
    const { data, error } = await client.functions.invoke('ai-suggest-flow', { body: { task: 'columns', rows } });
    if (error) {
      let detail = error.message;
      try { const body = await error.context.json(); detail = body.message || body.error || detail; } catch (_) { /* keep message */ }
      throw new Error(detail);
    }
    if (!data?.columns) throw new Error('Hàm AI trên máy chủ chưa được cập nhật.');
    const columns = {};
    FIELDS.forEach(f => { if (/^[A-Z]{1,2}$/.test(data.columns[f] || '')) columns[f] = columnIndex(data.columns[f]); });
    const firstRow = Math.max(0, (Number(data.firstDataRow) || 1) - 1);
    const warnings = ['start', 'duration', 'end']
      .filter(f => columns[f] !== undefined && numericShare(matrix, columns[f], firstRow, toNumber) < 0.6)
      .map(f => 'Cột ' + letter(columns[f]) + ' (' + LABELS[f] + ') có nhiều ô không phải số.');
    return { ranges: toRanges(matrix, columns, firstRow, toNumber), warnings, note: String(data.note || '') };
  }

  root.H871ColumnDetect = { FIELDS, LABELS, byHeader, toRanges, sample, numericShare, askAi };
})(typeof window === 'undefined' ? globalThis : window);

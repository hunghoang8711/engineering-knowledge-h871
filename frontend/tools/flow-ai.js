/* AI link suggestions for the Process Flow editor. Proposes only; the page applies
   the links the user ticks, as one undoable step. */
(function (root) {
  'use strict';
  const el = (tag, className, text) => { const n = document.createElement(tag); if (className) n.className = className; if (text !== undefined) n.textContent = text; return n; };

  // hooks: {button, panel, client(), records(), links(), apply(list) -> number added}
  function attach(hooks) {
    const { button, panel } = hooks;
    const message = (text, busy) => { panel.hidden = false; panel.replaceChildren(el('p', busy ? 'h871-busy' : 'tc-logic-help', text)); };
    button.addEventListener('click', async () => {
      const records = hooks.records(), client = hooks.client();
      if (records.length < 2) return message('Hãy dựng Time Chart có ít nhất 2 công đoạn trước.');
      if (!client) return message('Chưa kết nối Supabase hoặc chưa đăng nhập.');
      button.disabled = true;
      message('AI đang phân tích ' + records.length + ' công đoạn…', true);
      try {
        const { data, error } = await client.functions.invoke('ai-suggest-flow', { body: {
          operations: records.map(r => ({ id: r.sourceRow, name: r.operation, equipment: r.mechanism, start: r.start, duration: r.duration })),
          existing: hooks.links().map(l => ({ from: l.from, to: l.to }))
        } });
        if (error) {
          let detail = error.message;
          try { const body = await error.context.json(); detail = body.message || body.error || detail; } catch (_) { /* keep message */ }
          throw new Error(detail);
        }
        show(data.links || [], records);
      } catch (e) {
        message('Không lấy được đề xuất: ' + e.message);
      } finally { button.disabled = false; }
    });

    function show(links, records) {
      if (!links.length) return message('AI không thấy liên kết nào cần bổ sung.');
      const byRow = new Map(records.map(r => [r.sourceRow, r]));
      const name = r => r.mechanism + ' · ' + r.operation;
      panel.hidden = false;
      panel.replaceChildren(el('strong', '', 'AI đề xuất ' + links.length + ' liên kết (hãy kiểm tra trước khi áp dụng)'));
      const rows = links.filter(l => byRow.has(l.from) && byRow.has(l.to)).map(l => {
        const from = byRow.get(l.from), to = byRow.get(l.to);
        // A predecessor that ends after the successor starts would push the schedule.
        const late = from.start + from.duration - to.start;
        const row = el('label', 'tc-ai-row'), box = el('input');
        box.type = 'checkbox'; box.checked = l.confidence === 'high' && late <= 0.001;
        const body = el('span');
        body.append(el('b', '', name(from) + ' → ' + name(to)), el('small', '', l.reason + ' (độ tin cậy: ' + ({ high: 'cao', medium: 'vừa', low: 'thấp' }[l.confidence]) + ')'));
        if (late > 0.001) body.append(el('em', '', '⚠ Sẽ làm công đoạn sau trễ ' + Math.round(late * 100) / 100 + ' s'));
        row.append(box, body); panel.append(row);
        return { box, link: l };
      });
      const apply = el('button', 'uv-btn', 'Áp dụng mục đã chọn'), close = el('button', 'uv-btn', 'Đóng');
      apply.type = close.type = 'button';
      apply.addEventListener('click', () => {
        const added = hooks.apply(rows.filter(r => r.box.checked).map(r => r.link));
        message('Đã thêm ' + added + ' liên kết. Bấm Undo nếu muốn bỏ.');
      });
      close.addEventListener('click', () => { panel.hidden = true; });
      const actions = el('div', 'tc-flow-tools'); actions.append(apply, close); panel.append(actions);
    }
  }
  // hooks: {button, panel, client(), records(), links(), apply(equipmentOrder)}
  function attachArrange(hooks) {
    const { button, panel } = hooks;
    const message = (text, busy) => { panel.hidden = false; panel.replaceChildren(el('p', busy ? 'h871-busy' : 'tc-logic-help', text)); };
    button.addEventListener('click', async () => {
      const records = hooks.records(), client = hooks.client();
      if (records.length < 2) return message('Hãy dựng Time Chart có ít nhất 2 công đoạn trước.');
      if (!client) return message('Chưa kết nối Supabase hoặc chưa đăng nhập.');
      button.disabled = true;
      message('AI đang sắp xếp ' + records.length + ' công đoạn…', true);
      try {
        const { data, error } = await client.functions.invoke('ai-suggest-flow', { body: {
          task: 'arrange',
          operations: records.map(r => ({ id: r.sourceRow, name: r.operation, equipment: r.mechanism, start: r.start, duration: r.duration })),
          existing: hooks.links().map(l => ({ from: l.from, to: l.to }))
        } });
        if (error) {
          let detail = error.message;
          try { const body = await error.context.json(); detail = body.message || body.error || detail; } catch (_) { /* keep message */ }
          throw new Error(detail);
        }
        if (!Array.isArray(data.order)) throw new Error('Hàm AI trên máy chủ chưa được cập nhật.');
        hooks.apply(data.order);
        message('Đã sắp xếp theo thứ tự: ' + data.order.join(' → ') + '. ' + (data.note || '') + ' Bấm Undo để quay lại.');
      } catch (e) {
        message('Không sắp xếp được: ' + e.message);
      } finally { button.disabled = false; }
    });
  }
  root.H871FlowAi = { attach, attachArrange };
})(window);

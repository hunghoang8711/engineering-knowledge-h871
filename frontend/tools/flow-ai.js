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
  // Free-text request: the AI returns a plan, the user reviews it, then applies it.
  // hooks: {button, input, panel, client(), records(), links(), state(), apply(plan)}
  const STEPS = ['Gửi dữ liệu', 'AI phân tích', 'Bạn xem trước', 'Áp dụng'];
  function attachRequest(hooks) {
    const { button, input, panel } = hooks;
    const show = (step, ...content) => {
      const bar = el('ol', 'tc-ai-steps');
      STEPS.forEach((name, i) => bar.append(el('li', i < step ? 'done' : i === step ? 'now' : '', (i + 1) + '. ' + name)));
      panel.hidden = false; panel.replaceChildren(bar, ...content);
    };
    const text = (value, busy) => el('p', busy ? 'h871-busy' : 'tc-logic-help', value);
    button.addEventListener('click', async () => {
      const request = input.value.trim(), records = hooks.records(), client = hooks.client();
      if (!request) return show(0, text('Hãy nhập yêu cầu trước.'));
      if (records.length < 2) return show(0, text('Hãy dựng Time Chart có ít nhất 2 công đoạn trước.'));
      if (!client) return show(0, text('Chưa kết nối Supabase hoặc chưa đăng nhập.'));
      const links = hooks.links(), since = Date.now();
      button.disabled = true;
      show(1, text('Đã gửi yêu cầu, ' + records.length + ' công đoạn và ' + links.length + ' liên kết. Đang chờ Gemini…', true));
      try {
        const { data, error } = await client.functions.invoke('ai-suggest-flow', { body: {
          task: 'adjust', request, ...hooks.state(),
          operations: records.map(r => ({ id: r.sourceRow, name: r.operation, equipment: r.mechanism, start: r.start, duration: r.duration })),
          existing: links.map(l => ({ from: l.from, to: l.to }))
        } });
        if (error) {
          let detail = error.message;
          try { const body = await error.context.json(); detail = body.message || body.error || detail; } catch (_) { /* keep message */ }
          throw new Error(detail);
        }
        if (!data?.plan) throw new Error('Hàm AI trên máy chủ chưa được cập nhật.');
        preview(data, records, ((Date.now() - since) / 1000).toFixed(1));
      } catch (e) {
        show(1, text('Không xử lý được yêu cầu: ' + e.message));
      } finally { button.disabled = false; }
    });

    function preview({ plan, model }, records, seconds) {
      const byRow = new Map(records.map(r => [r.sourceRow, r]));
      const name = row => byRow.has(row) ? byRow.get(row).operation + ' (row ' + row + ')' : 'row ' + row;
      const changes = [
        plan.direction && 'Hướng: ' + (plan.direction === 'TB' ? 'trên xuống' : 'trái sang phải'),
        plan.mainPath.length && 'Đưa lên trục chính: ' + plan.mainPath.map(name).join(' → '),
        ...plan.sides.map(s => s.equipment + ': nhánh ' + (s.side === 'before' ? 'phía trên / trái' : 'phía dưới / phải')),
        ...plan.addLinks.map(l => 'Thêm liên kết: ' + name(l.from) + ' → ' + name(l.to) + (l.delay ? ' (trễ ' + l.delay + ' s)' : '')),
        ...plan.removeLinks.map(l => 'Bỏ liên kết: ' + name(l.from) + ' → ' + name(l.to))
      ].filter(Boolean);
      const list = el('ul'); changes.forEach(c => list.append(el('li', '', c)));
      const content = [text('Mô hình: ' + model + ' · ' + seconds + ' s'), text('AI hiểu yêu cầu: ' + plan.understanding)];
      if (plan.cannot) content.push(text('Không làm được: ' + plan.cannot));
      if (!changes.length) return show(2, ...content, text('Không có thay đổi nào để áp dụng.'));
      const apply = el('button', 'uv-btn primary', 'Áp dụng'), close = el('button', 'uv-btn', 'Bỏ qua');
      apply.type = close.type = 'button';
      apply.addEventListener('click', () => { hooks.apply(plan); show(4, ...content, list, text('Đã áp dụng. Bấm Undo nếu muốn quay lại, Save to project để lưu.')); });
      close.addEventListener('click', () => { panel.hidden = true; });
      const actions = el('div', 'tc-flow-tools'); actions.append(apply, close);
      show(2, ...content, list, actions);
    }
  }
  root.H871FlowAi = { attach, attachRequest };
})(window);

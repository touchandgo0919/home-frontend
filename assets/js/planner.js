(() => {
  const L = (zh, en) => window.HomeI18n?.language === 'en' ? en : zh;
  const node = (tag, text, props = {}) => Object.assign(document.createElement(tag),
    text == null ? {} : { textContent: text }, props);
  const button = (text, onclick) => node('button', text, { type: 'button', onclick });
  const dialog = node('dialog', null, { className: 'data-dialog planner' });
  dialog.setAttribute('aria-labelledby', 'planner-title');
  document.body.append(dialog);
  const today = () => {
    const date = new Date();
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  };

  function open(kind) {
    if (dialog.open) return;
    const title = node('h2', '', { id: 'planner-title' });
    const head = node('div', null, { className: 'data-head' });
    const close = button('×', () => dialog.close());
    close.setAttribute('aria-label', L('关闭', 'Close'));
    head.append(title, close);
    const body = node('div', null, { className: 'data-body' });
    const status = node('div', '', { className: 'data-status', role: 'status' });
    const loading = node('div', L('正在加载…', 'Loading…'), { className: 'data-loading', hidden: true });
    dialog.replaceChildren(head, body, loading, status);
    dialog.showModal();

    let busy = false, active = false, items = [], editing = null;
    const links = new Map(window.homeApp.bookmarks().map(item => [item.id, item]));
    const form = node('form');
    const text = node('textarea', null, { required: true, maxLength: 4000, rows: 3 });
    const bookmark = node('select');
    bookmark.setAttribute('aria-label', L('关联书签', 'Link a bookmark'));
    bookmark.add(new Option(L('不关联书签', 'No bookmark'), ''));
    for (const link of links.values()) bookmark.add(new Option(link.title, String(link.id)));
    const date = node('input', null, { type: 'date' });
    date.setAttribute('aria-label', L('截止日期', 'Due date'));
    const save = node('button', '', { type: 'submit', className: 'planner-save' });
    const cancel = button(L('取消', 'Cancel'), () => edit(null));
    const fields = node('div', null, { className: 'planner-line' });
    fields.append(bookmark, date, cancel, save);
    form.append(text, fields);

    const search = node('input', null, { type: 'search', placeholder: L('搜索内容或书签', 'Search text or bookmarks') });
    const filter = node('select');
    filter.setAttribute('aria-label', L('筛选待办', 'Filter tasks'));
    for (const [key, label] of [['open', L('未完成', 'Open')], ['today', L('今天到期', 'Due today')],
      ['past', L('已逾期', 'Overdue')], ['done', L('已完成', 'Completed')], ['all', L('全部', 'All')]]) {
      filter.add(new Option(label, key));
    }
    const list = node('div', null, { className: 'planner-list' });
    const toolbar = node('div', null, { className: 'planner-line' });
    const download = button(L('导出', 'Export'), () => {
      const data = items.filter(item => item.kind === kind).map(item => ({
        ...item, url: links.get(item.bookmark_id)?.url || null
      }));
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      node('a', null, { href: url, download: 'home-' + kind + 's.json' }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    toolbar.append(search, filter, download);
    search.oninput = filter.onchange = renderList;

    function edit(item, convert = false) {
      editing = item;
      text.value = item?.content || '';
      date.value = item?.due_date || '';
      bookmark.value = links.has(item?.bookmark_id) ? String(item.bookmark_id) : '';
      date.hidden = kind === 'note' && !convert;
      cancel.hidden = !item;
      save.textContent = convert ? L('转为待办', 'Convert to task') : item ? L('保存', 'Save') : L('添加', 'Add');
      if (item) text.focus();
    }

    function renderList() {
      const query = search.value.trim().toLowerCase();
      const now = today();
      const shown = items.filter(item => {
        if (item.kind !== kind) return false;
        if (query && ![item.content, links.get(item.bookmark_id)?.title].join(' ').toLowerCase().includes(query)) return false;
        if (kind === 'note' || filter.value === 'all') return true;
        if (filter.value === 'done') return !!item.done;
        if (item.done) return false;
        if (filter.value === 'today') return item.due_date === now;
        if (filter.value === 'past') return item.due_date && item.due_date < now;
        return true;
      });
      if (kind === 'task') shown.sort((a, b) => a.done - b.done || (a.due_date || 'z').localeCompare(b.due_date || 'z'));
      list.replaceChildren();
      if (!shown.length) list.append(node('p', L('暂无符合条件的记录', 'No matching items')));
      for (const item of shown) {
        const row = node('div', null, { className: 'data-row' });
        if (kind === 'task') {
          const check = node('input', null, { type: 'checkbox', checked: !!item.done, disabled: !active });
          check.setAttribute('aria-label', item.content);
          check.onchange = () => {
            check.checked = !!item.done;
            write('PUT', { ...item, bookmark_id: links.has(item.bookmark_id) ? item.bookmark_id : null, done: 1 - item.done });
          };
          row.append(check);
        }
        const details = node('span');
        details.append(node(item.done ? 's' : 'span', item.content));
        if (item.due_date) {
          const overdue = !item.done && item.due_date < now;
          details.append(node('small', (overdue ? L('逾期 · ', 'Overdue · ') : '') + item.due_date,
            { className: overdue ? 'planner-overdue' : '' }));
        }
        const link = links.get(item.bookmark_id);
        if (link && /^https?:\/\//i.test(link.url)) details.append(node('a', link.title,
          { href: link.url, target: '_blank', rel: 'noopener noreferrer' }));
        row.append(details);
        if (active) {
          if (kind === 'note') row.append(button(L('转待办', 'To task'), () => edit(item, true)));
          row.append(button(L('编辑', 'Edit'), () => edit(item)));
        }
        row.append(button(L('删除', 'Delete'), () => {
          if (confirm(L('确定永久删除这条记录吗？', 'Permanently delete this item?'))) write('DELETE', item);
        }));
        list.append(row);
      }
    }

    function render() {
      const task = kind === 'task';
      title.textContent = task ? L('待办事项', 'Tasks') : L('备忘录', 'Notes');
      filter.hidden = !task;
      text.placeholder = task ? L('记下要做的事…', 'What needs doing?') : L('记下想法、摘录或收藏理由…', 'Capture a thought or a reason to save a page…');
      text.setAttribute('aria-label', title.textContent);
      body.replaceChildren();
      if (active) body.append(form);
      else body.append(node('p', L('Pro 包含工具箱全部功能。内测期间需开通 Pro 才能新增和编辑，已有记录仍可查看、导出或删除。',
        'Pro includes all tools. Preview access is needed to add or edit. You can still view, export or delete your items.')));
      if (active || items.some(item => item.kind === kind)) body.append(toolbar, list);
      renderList();
    }

    async function request(change) {
      if (busy) return;
      busy = true;
      body.inert = true;
      loading.hidden = false;
      status.textContent = '';
      try {
        if (change) await change();
        const data = await window.homeApp.api('pro/items');
        if (!body.isConnected || !dialog.open) return;
        active = data.active;
        items = data.items;
        render();
      } catch (error) {
        status.textContent = window.HomeI18n?.translate(error.message) || error.message;
      } finally {
        busy = false;
        body.inert = false;
        loading.hidden = true;
      }
    }
    function write(method, item, fromForm = false) {
      request(async () => {
        const path = 'pro/items' + (item.id ? '/' + item.id : '');
        await window.homeApp.api(path, { method, body: JSON.stringify(method === 'DELETE' ? { revision: item.revision } : item) });
        if (fromForm) {
          kind = item.kind;
          filter.value = item.done ? 'done' : 'open';
          search.value = '';
        }
        if (fromForm || editing?.id === item.id) edit(null);
        status.textContent = method === 'DELETE' ? L('已删除', 'Deleted') : L('已保存', 'Saved');
      });
    }
    form.onsubmit = event => {
      event.preventDefault();
      if (!text.value.trim()) return text.focus();
      write(editing ? 'PUT' : 'POST', {
        id: editing?.id, revision: editing?.revision, kind: date.hidden ? 'note' : 'task',
        content: text.value.trim(), bookmark_id: Number(bookmark.value) || null,
        due_date: date.hidden ? null : (date.value || null), done: editing?.done || 0
      }, true);
    };
    edit(null);
    render();
    body.replaceChildren();
    request();
  }
  dialog.onclose = () => { if (!dialog.open) dialog.replaceChildren(); };
  window.addEventListener('storage', event => {
    if (!event.key || event.key === 'nav-visible-token') dialog.close();
  });
  window.HomePlanner = { open };
})();

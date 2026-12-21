(() => {
  const root = document.querySelector('#cx-guide');
  const search = root.querySelector('input');
  const tabs = [...root.querySelectorAll('.cx-filter button')];
  const groups = [...root.querySelectorAll('.cx-group')];
  const category = root.querySelector('select');
  groups.forEach(group => {
    const title = group.querySelector('h3').textContent;
    category.add(new Option(title, title));
    group.dataset.title = title;
  });
  const count = root.querySelector('#cx-count');
  const rows = [...root.querySelectorAll('.cx-row')].map(row => {
    const name = row.querySelector('code').textContent;
    const example = row.querySelector('samp')?.textContent;
    const keywords = row.textContent.toLowerCase();
    const copy = document.createElement('button');
    copy.type = 'button';
    const label = example ? '复制示例' : '复制';
    copy.textContent = label;
    copy.setAttribute('aria-label', label + ' ' + name);
    let timer;
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(example || name);
        copy.textContent = '已复制';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(row.querySelector(example ? 'samp' : 'code'));
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        copy.textContent = '请手动复制';
      }
      clearTimeout(timer);
      timer = setTimeout(() => copy.textContent = label, 1800);
    });
    row.append(copy);
    return {row, name, keywords, topic: row.parentElement.dataset.title};
  });
  let active = 0;
  function render() {
    const q = search.value.trim().toLowerCase();
    let total = 0;
    for (const {row, name, keywords, topic} of rows) {
      const where = !active || row.dataset.where.split(' ').includes(tabs[active].textContent);
      row.hidden = (category.value && category.value !== topic) || !where || !(q.startsWith('/') ? name.startsWith(q) : keywords.includes(q));
      if (!row.hidden) total++;
    }
    for (const group of groups) group.hidden = !group.querySelector('.cx-row:not([hidden])');
    tabs.forEach((tab, i) => tab.setAttribute('aria-pressed', String(i === active)));
    count.textContent = total ? '显示 ' + total + ' 个命令名 · 含别名' : '没有匹配项，试试换个关键词或切到「全部」。';
  }
  category.addEventListener('change', render);
  search.addEventListener('input', render);
  tabs.forEach((tab, i) => tab.addEventListener('click', () => { active = i; render(); }));
  root.querySelector('#cx-reset').addEventListener('click', () => {
    active = 0;
    search.value = '';
    category.value = '';
    render();
    search.focus();
  });
  root.querySelector('.cx-bar').hidden = false;
  render();
})();

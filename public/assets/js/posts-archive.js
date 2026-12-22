(() => {
  const search = document.querySelector('#post-search');
  const panel = document.querySelector('#archive-search');
  const trigger = document.querySelector('.search-trigger');
  const close = panel.querySelector('.search-close');
  const filters = [...document.querySelectorAll('[data-filter]')];
  const groups = [...document.querySelectorAll('.year-group')].map(section => ({
    section,
    tally: section.querySelector('.year small'),
    posts: [...section.querySelectorAll('li')],
  }));
  const count = document.querySelector('#result-count');
  const empty = document.querySelector('#empty-state');
  let category = '';

  function update() {
    const query = search.value.trim().toLowerCase();
    let total = 0;
    for (const { section, tally, posts } of groups) {
      let matches = 0;
      for (const post of posts) {
        post.hidden = !post.dataset.search.includes(query) ||
          (category !== '' && !post.dataset.category.split(' ').includes(category));
        if (!post.hidden) matches++;
      }
      section.hidden = matches === 0;
      tally.textContent = matches + ' 篇';
      total += matches;
    }
    count.textContent = '共 ' + total + ' 篇';
    empty.hidden = total !== 0;
  }

  function select(button) {
    category = button.dataset.filter;
    filters.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    update();
  }

  function openSearch() {
    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    search.focus();
  }

  function closeSearch() {
    search.value = '';
    update();
    panel.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    trigger.focus();
  }

  trigger.addEventListener('click', openSearch);
  close.addEventListener('click', closeSearch);
  filters.forEach(button => button.addEventListener('click', () => select(button)));
  search.addEventListener('input', update);
  empty.querySelector('button').addEventListener('click', () => {
    search.value = '';
    select(filters[0]);
    if (panel.hidden) filters[0].focus();
    else search.focus();
  });
  document.addEventListener('keydown', event => {
    if (event.isComposing || document.querySelector('#guestbook-panel.active')) return;
    if (event.key === 'Escape' && !panel.hidden) {
      event.preventDefault();
      closeSearch();
      return;
    }
    if (event.key !== '/' || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.target.closest('input, textarea, select, [contenteditable]')) return;
    event.preventDefault();
    openSearch();
  });
  window.addEventListener('pageshow', () => {
    if (search.value && panel.hidden) openSearch();
    update();
  });
  update();
})();

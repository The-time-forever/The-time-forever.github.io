(() => {
  const panel = document.querySelector('#guestbook-panel');
  const triggers = document.querySelectorAll('[data-open-guestbook]');
  if (!panel || !triggers.length) return;

  const close = panel.querySelector('#guestbook-close');
  const frame = panel.querySelector('#guestbook-discussion');
  const status = panel.querySelector('.guestbook-status');
  const retry = panel.querySelector('.guestbook-retry');
  let opener;
  let timeout;
  let opening = false;
  const guestbookFont = '400 1em "Pinyon Script"';

  function loadGuestbookFont() {
    if (!document.fonts?.load) return Promise.resolve();
    return document.fonts.load(guestbookFont, 'Guestbook').catch(() => []);
  }

  function scheduleGuestbookFont() {
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(() => loadGuestbookFont(), { timeout: 2000 });
    } else {
      setTimeout(() => loadGuestbookFont(), 1200);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scheduleGuestbookFont, { once: true });
  } else {
    scheduleGuestbookFont();
  }

  function loadDiscussion() {
    retry.hidden = true;
    status.hidden = false;
    status.textContent = '正在加载留言…';
    frame.src = frame.dataset.src + '&theme=' + document.documentElement.dataset.theme;
    timeout = setTimeout(showError, 15000);
  }

  function showError() {
    clearTimeout(timeout);
    status.textContent = '暂时无法加载留言，请稍后重试。';
    retry.hidden = false;
  }

  function syncTheme() {
    const widget = frame.contentDocument?.querySelector('.giscus-frame');
    window.siteTheme.syncGiscusFrame(widget);
  }

  frame.addEventListener('guestbook-error', showError);
  frame.addEventListener('guestbook-ready', () => {
    clearTimeout(timeout);
    status.hidden = true;
    retry.hidden = true;
    syncTheme();
  });
  document.addEventListener('site-theme-change', syncTheme);
  retry.addEventListener('click', () => {
    close.focus({ preventScroll: true });
    loadDiscussion();
  });

  async function openPanel(trigger) {
    if (opening) return;
    opening = true;
    try {
      // 空闲预热通常已完成；冷缓存点击时最多等待一小段时间，让题字字体首帧就位。
      await Promise.race([
        loadGuestbookFont(),
        new Promise(resolve => setTimeout(resolve, 150)),
      ]);
      opener = trigger;
      trigger.setAttribute('aria-expanded', 'true');
      panel.inert = false;
      panel.setAttribute('aria-hidden', 'false');
      panel.showModal();
      close.focus({ preventScroll: true });
      if (!frame.hasAttribute('src')) loadDiscussion();
    } finally {
      opening = false;
    }
  }

  triggers.forEach(trigger => {
    trigger.addEventListener('pointerenter', loadGuestbookFont);
    trigger.addEventListener('focusin', loadGuestbookFont);
    trigger.addEventListener('touchstart', loadGuestbookFont, { passive: true });
    trigger.addEventListener('click', event => {
      event.preventDefault();
      openPanel(trigger);
    });
  });

  close.addEventListener('click', () => panel.close());
  panel.addEventListener('click', event => {
    if (event.target === panel && event.clientX < panel.getBoundingClientRect().left) panel.close();
  });
  panel.addEventListener('close', () => {
    panel.inert = true;
    panel.setAttribute('aria-hidden', 'true');
    opener?.setAttribute('aria-expanded', 'false');
    opener?.focus({ preventScroll: true });
  });
})();

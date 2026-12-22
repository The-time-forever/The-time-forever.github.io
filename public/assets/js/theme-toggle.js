// Shared theme controller for the homepage, archive and post layouts.
(function () {
  var STORAGE_KEY = "theme";
  var root = document.documentElement;

  function currentTheme() {
    return root.dataset.theme === "dark" ? "dark" : "light";
  }

  let giscusStyles;

  async function giscusTheme() {
    // A data URL lets the cross-origin widget use the same CSS in local previews
    // and on GitHub Pages. Keep its built-in theme if the stylesheet is unavailable.
    giscusStyles ??= fetch('/assets/css/giscus.css?v=20261222-paper')
      .then(response => response.ok ? response.text() : null)
      .catch(() => null);
    const styles = await giscusStyles;
    const mode = currentTheme();
    let theme = mode === 'dark' ? 'transparent_dark' : 'noborder_light';
    if (styles) {
      const palette = getComputedStyle(root);
      const colors = ['paper', 'ink', 'muted', 'accent'].map(name =>
        '--' + name + ':' + palette.getPropertyValue('--site-' + name) + ';'
      ).join('');
      const css = '@import url("https://giscus.app/themes/' + mode + '.css");' +
        'main{color-scheme:' + mode + ';' + colors + '}' + styles;
      theme = 'data:text/css;charset=utf-8,' + encodeURIComponent(css.trim().replace(/\s+/g, ' '));
    }
    return theme;
  }

  async function syncGiscusFrame(frame) {
    if (!frame?.contentWindow) return;
    const theme = await giscusTheme();
    frame.contentWindow?.postMessage({ giscus: { setConfig: { theme } } }, 'https://giscus.app');
  }

  function syncControls(theme) {
    var dark = theme === "dark";
    document.querySelectorAll(".theme-toggle").forEach(function (button) {
      button.setAttribute("aria-pressed", String(dark));
      var label = button.querySelector(".theme-label");
      if (label) label.textContent = dark ? "浅色模式" : "深色模式";
    });
  }

  function syncGiscus() {
    document.querySelectorAll('iframe.giscus-frame').forEach(syncGiscusFrame);
  }

  function syncDependentModules(theme) {
    if (window.particleField) window.particleField.start();
    if (typeof window.renderMermaidForTheme === "function") {
      window.renderMermaidForTheme(theme);
    }
    syncGiscus();
  }

  function applyTheme(theme, persist) {
    var next = theme === "dark" ? "dark" : "light";
    root.dataset.theme = next;
    syncControls(next);
    syncDependentModules(next);
    if (persist !== false) {
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch (_) {
        // The page remains usable when storage is unavailable.
      }
    }
    document.dispatchEvent(new CustomEvent("site-theme-change", {
      detail: { theme: next }
    }));
  }

  document.addEventListener("DOMContentLoaded", function () {
    syncControls(currentTheme());

    document.querySelectorAll(".theme-toggle").forEach(function (button) {
      button.addEventListener("click", function () {
        applyTheme(currentTheme() === "dark" ? "light" : "dark", true);
      });
    });
  });

  document.addEventListener('load', function (event) {
    if (event.target.matches?.('iframe.giscus-frame')) syncGiscusFrame(event.target);
  }, true);

  window.addEventListener("storage", function (event) {
    if (event.key === STORAGE_KEY &&
        (event.newValue === "light" || event.newValue === "dark")) {
      applyTheme(event.newValue, false);
    }
  });

  window.siteTheme = {
    apply: applyTheme,
    current: currentTheme,
    giscusTheme: giscusTheme,
    syncGiscusFrame: syncGiscusFrame
  };
}());

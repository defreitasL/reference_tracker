(() => {
  'use strict';
  const key = 'coastal-reference-theme';
  const root = document.documentElement;
  const preference = window.matchMedia('(prefers-color-scheme: dark)');
  let saved;
  try { saved = localStorage.getItem(key); } catch { /* browser storage blocked */ }
  let explicit = saved === 'light' || saved === 'dark' ? saved : null;
  let button;
  const apply = () => {
    const theme = explicit || (preference.matches ? 'dark' : 'light');
    root.dataset.theme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = theme === 'dark' ? '#0a1219' : '#f7f8f3';
    if (button) button.setAttribute('aria-pressed', String(theme === 'dark'));
  };
  apply();
  preference.addEventListener('change', apply);
  window.addEventListener('storage', (event) => {
    if (event.key !== key && event.key !== null) return;
    explicit = event.newValue === 'dark' || event.newValue === 'light' ? event.newValue : null;
    apply();
  });
  document.addEventListener('DOMContentLoaded', () => {
    button = document.querySelector('.theme-toggle');
    if (!button) return;
    apply();
    button.hidden = false;
    button.addEventListener('click', () => {
      explicit = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(key, explicit); } catch { /* apply for this page */ }
      apply();
    });
  });
})();

'use strict';
/* Colour theme: 'auto' follows the device, or 'light' / 'dark'. Loaded in <head> so the page never flashes the wrong colours. */
const Theme = (() => {
  const KEY = 'cubestats-theme';
  let choice = 'auto';
  try { choice = localStorage.getItem(KEY) || 'auto'; } catch { /* only a convenience */ }
  const apply = () => {
    if (choice === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', choice);
  };
  apply();
  function set(value) {
    choice = value;
    try { localStorage.setItem(KEY, value); } catch { /* only a convenience */ }
    apply();
    dispatchEvent(new Event('themechange'));
  }
  return { get: () => choice, set };
})();

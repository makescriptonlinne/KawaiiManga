(function () {
  'use strict';
  var KEY = '__kawaiiDesktopKeyHandler';
  if (window[KEY]) document.removeEventListener('keydown', window[KEY], true);

  function isTyping(target) {
    if (!target) return false;
    var tag = (target.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' ||
      target.isContentEditable || !!(target.closest && target.closest('[contenteditable="true"],[contenteditable=""]'));
  }
  function reduceMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function scrollReader(horizontal, amount) {
    var reader = document.querySelector('body.desktop.reading .r-scroll') ||
      document.querySelector('body.desktop.reading .reader');
    if (!reader) return false;
    var paged = document.body.classList.contains('paged') || !!(reader.closest('.paged'));
    if (horizontal && paged) {
      var width = reader.clientWidth || window.innerWidth;
      reader.scrollBy({ left: amount * width, behavior: reduceMotion() ? 'auto' : 'smooth' });
    } else {
      var distance = amount * Math.max(240, reader.clientHeight * 0.8);
      reader.scrollBy({ top: distance, behavior: reduceMotion() ? 'auto' : 'smooth' });
    }
    return true;
  }
  function focusSearch(anime) {
    var route = (window.location.hash || '').toLowerCase();
    var useAnime = anime || /(?:^#\/anime|anime)/.test(route);
    var id = useAnime ? 'animeQuery' : 'q';
    var input = document.getElementById(id);
    if (!input && useAnime) input = document.getElementById('q');
    if (!input && !useAnime) input = document.getElementById('animeQuery');
    if (input) {
      input.focus({ preventScroll: false });
      if (typeof input.select === 'function') input.select();
      return;
    }
    window.location.hash = useAnime ? '#/anime' : '#/catalog';
    window.setTimeout(function () {
      var next = document.getElementById(useAnime ? 'animeQuery' : 'q');
      if (next) { next.focus(); if (typeof next.select === 'function') next.select(); }
    }, 80);
  }
  function handler(event) {
    if (event.altKey || event.metaKey || event.isComposing) return;
    var key = event.key;
    var typing = isTyping(event.target);
    if (key === 'Escape' && !typing) {
      var sheet = document.getElementById('sheetWrap');
      if (sheet && sheet.classList.contains('open')) {
        event.preventDefault();
        var close = sheet.querySelector('[data-sheet-close]');
        if (close) close.click();
        else sheet.classList.remove('open');
      } else if (typeof window.__back === 'function') {
        event.preventDefault(); window.__back();
      }
      return;
    }
    if ((event.ctrlKey || event.key === 'F3') && !event.shiftKey && !typing &&
        (key.toLowerCase() === 'k' || key.toLowerCase() === 'f' || key === 'F3')) {
      event.preventDefault(); focusSearch(false); return;
    }
    if (event.ctrlKey && !event.shiftKey && !typing && /^[1-6]$/.test(key)) {
      var routes = ['#/home', '#/catalog', '#/genres', '#/anime', '#/library', '#/settings'];
      event.preventDefault(); window.location.hash = routes[Number(key) - 1]; return;
    }
    if (typing || !document.body.classList.contains('reading')) return;
    if (key === 'ArrowRight' || key === 'ArrowDown') {
      if (scrollReader(key === 'ArrowRight', 1)) event.preventDefault();
    } else if (key === 'ArrowLeft' || key === 'ArrowUp') {
      if (scrollReader(key === 'ArrowLeft', -1)) event.preventDefault();
    } else if (key === 'PageDown') {
      if (scrollReader(false, 1)) event.preventDefault();
    } else if (key === 'PageUp') {
      if (scrollReader(false, -1)) event.preventDefault();
    }
  }
  window[KEY] = handler;
  document.addEventListener('keydown', handler, true);
})();

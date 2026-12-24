(function () {
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  function init(bar) {
    if (bar._kwStop) bar._kwStop();
    var out = bar.querySelector('[data-search-typed]');
    var sources = Array.prototype.slice.call(bar.querySelectorAll('.site-header__search-word'));
    var words = sources.map(function (w) {
      return w.textContent.trim();
    });
    if (!out || !words.length) return;
    var hold = (parseFloat(bar.dataset.searchRotate) || 1.5) * 1000;
    var wi = 0,
      ci = 0,
      deleting = false,
      timer = null,
      stopped = false;

    function later(fn, ms) {
      clearTimeout(timer);
      timer = setTimeout(fn, ms);
    }
    function tick() {
      if (stopped) return;
      var word = words[wi];
      if (reduce.matches) {
        out.textContent = word;
        wi = (wi + 1) % words.length;
        return later(tick, hold + 1500);
      }
      if (document.hidden) return later(tick, 600);
      if (!deleting) {
        ci += 1;
        out.textContent = word.slice(0, ci);
        bar.classList.add('is-typing');
        if (ci >= word.length) {
          deleting = true;
          bar.classList.remove('is-typing');
          return later(tick, hold);
        }
        return later(tick, 70 + Math.random() * 50);
      }
      ci -= 1;
      out.textContent = word.slice(0, ci);
      bar.classList.add('is-typing');
      if (ci <= 0) {
        deleting = false;
        bar.classList.remove('is-typing');
        wi = (wi + 1) % words.length;
        return later(tick, 380);
      }
      return later(tick, 30);
    }

    bar._kwStop = function () {
      stopped = true;
      clearTimeout(timer);
    };
    bar._kwJump = function (i) {
      if (i < 0) return;
      stopped = false;
      wi = i;
      ci = words[i].length;
      deleting = true;
      out.textContent = words[i];
      bar.classList.remove('is-typing');
      later(tick, hold * 3);
    };
    bar._kwSources = sources;
    if (words.length === 1) {
      out.textContent = words[0];
      return;
    }
    ci = words[0].length;
    deleting = true;
    later(tick, hold);
  }

  function initAll() {
    document.querySelectorAll('[data-search-rotate]').forEach(init);
  }
  initAll();
  document.addEventListener('shopify:section:load', initAll);
  document.addEventListener('shopify:block:select', function (event) {
    var word = event.target.closest && event.target.closest('.site-header__search-word');
    var bar = word && word.closest('[data-search-rotate]');
    if (bar && bar._kwJump) bar._kwJump(bar._kwSources.indexOf(word));
  });

  /* Popular-search chips fill the search box */
  document.addEventListener('click', function (event) {
    var chip = event.target.closest && event.target.closest('[data-search-keyword]');
    if (!chip) return;
    var scope = chip.closest('[data-onida-shop]') || document;
    var input = scope.querySelector('[data-shop-search]');
    if (!input) return;
    input.value = chip.dataset.searchKeyword;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus();
  });

  /* Mobile search sheet: swipe the top bar down to close */
  var startY = null;
  document.addEventListener(
    'touchstart',
    function (event) {
      var head = event.target.closest && event.target.closest('.onida-header-search__head');
      startY = head ? event.touches[0].clientY : null;
    },
    { passive: true },
  );
  document.addEventListener(
    'touchend',
    function (event) {
      if (startY === null) return;
      var delta = event.changedTouches[0].clientY - startY;
      var dialog = event.target.closest && event.target.closest('.onida-header-search-dialog');
      startY = null;
      if (delta > 70 && dialog) {
        var close = dialog.querySelector('[data-header-search-close]');
        if (close) close.click();
      }
    },
    { passive: true },
  );
})();

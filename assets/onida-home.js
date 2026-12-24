(function () {
  'use strict';
  if (window.OnidaHome) {
    window.OnidaHome.refresh(document);
    return;
  }

  function all(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }
  function activatePanel(root, panel) {
    all('[data-trade-panel]', root).forEach(function (item) {
      var active = item === panel;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-expanded', active ? 'true' : 'false');
    });
  }
  function initTrade(root) {
    if (root.dataset.homeBound) return;
    root.dataset.homeBound = 'true';
    var panels = all('[data-trade-panel]', root);
    var trigger = root.dataset.desktopTrigger || 'hover';
    panels.forEach(function (panel, index) {
      panel.addEventListener('click', function (event) {
        if (event.target.closest('a,button')) return;
        activatePanel(root, panel);
      });
      panel.addEventListener('focus', function () {
        activatePanel(root, panel);
      });
      if (trigger === 'hover')
        panel.addEventListener('mouseenter', function () {
          if (window.innerWidth >= 768) activatePanel(root, panel);
        });
      panel.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          activatePanel(root, panel);
        }
        if (
          event.key === 'ArrowRight' ||
          event.key === 'ArrowDown' ||
          event.key === 'ArrowLeft' ||
          event.key === 'ArrowUp'
        ) {
          event.preventDefault();
          var direction = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
          var next = panels[(index + direction + panels.length) % panels.length];
          next.focus();
          activatePanel(root, next);
        }
      });
    });
  }
  function setFaq(item, open) {
    var button = item.querySelector('[data-faq-button]');
    item.classList.toggle('is-open', open);
    button && button.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  function initFaq(root) {
    if (root.dataset.homeBound) return;
    root.dataset.homeBound = 'true';
    var items = all('[data-faq-item]', root);
    items.forEach(function (item) {
      var button = item.querySelector('[data-faq-button]');
      button &&
        button.addEventListener('click', function () {
          var next = !item.classList.contains('is-open');
          if (root.dataset.singleOpen === 'true')
            items.forEach(function (other) {
              setFaq(other, false);
            });
          setFaq(item, next);
        });
    });
  }
  function updateHeaderHeight(root) {
    var header = document.querySelector('.site-header');
    root.style.setProperty(
      '--header-h',
      root.dataset.respectHeader === 'true' && header ? header.getBoundingClientRect().height + 'px' : '0px',
    );
  }
  function initStack(root) {
    updateHeaderHeight(root);
    if (root.dataset.homeBound) return;
    root.dataset.homeBound = 'true';
    var cards = all('[data-stack-card]', root);
    var wrap = root.querySelector('.onida-home-stack__cards');
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    var mobile = window.matchMedia('(max-width: 767px)');
    var MAX_DEPTH = 5,
      SCALE = 0.018,
      ticking = false,
      visible = true;
    // Every card sticks at the same centred spot. Cards that have been covered
    // by later cards are lifted/shrunk a little so the stack stays visible above
    // the card that is currently in focus.
    function layout() {
      ticking = false;
      if (!cards.length || !wrap) return;
      var first = getComputedStyle(cards[0]);
      if (first.position !== 'sticky' || reduce.matches) {
        cards.forEach(function (c) {
          c.style.transform = '';
        });
        return;
      }
      var h = cards[0].offsetHeight;
      var gap = parseFloat(getComputedStyle(wrap).rowGap) || 0;
      var top = parseFloat(first.top) || 0;
      var base = wrap.getBoundingClientRect().top;
      var off =
        parseFloat(
          getComputedStyle(root).getPropertyValue(mobile.matches ? '--stack-offset-m' : '--stack-offset'),
        ) || 12;
      var q = cards.map(function (c, j) {
        var v = 1 - (base + j * (h + gap) - top) / h;
        return v < 0 ? 0 : v > 1 ? 1 : v;
      });
      var depth = 0;
      for (var i = cards.length - 1; i >= 0; i--) {
        var d = depth > MAX_DEPTH ? MAX_DEPTH : depth;
        cards[i].style.transform =
          d > 0.001
            ? 'translate3d(0,' + (-d * off).toFixed(2) + 'px,0) scale(' + (1 - d * SCALE).toFixed(4) + ')'
            : '';
        depth += q[i];
      }
    }
    function request() {
      if (!ticking && visible) {
        ticking = true;
        requestAnimationFrame(layout);
      }
    }
    var onResize = function () {
      updateHeaderHeight(root);
      request();
    };
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('scroll', request, { passive: true });
    var io =
      'IntersectionObserver' in window
        ? new IntersectionObserver(
            function (entries) {
              visible = entries[0].isIntersecting;
              if (visible) request();
            },
            { rootMargin: '200px 0px' },
          )
        : null;
    io && io.observe(root);
    root._onidaCleanup = function () {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', request);
      io && io.disconnect();
    };
    layout();
  }
  function init(root) {
    if (root.matches('[data-home-trade]')) initTrade(root);
    if (root.matches('[data-home-faq]')) initFaq(root);
    if (root.matches('[data-home-stack]')) initStack(root);
  }
  function refresh(scope) {
    all('[data-home-trade],[data-home-faq],[data-home-stack]', scope).forEach(init);
    if (scope.matches && scope.matches('[data-home-trade],[data-home-faq],[data-home-stack]')) init(scope);
    window.OnidaMotion && window.OnidaMotion.refresh(scope);
  }
  document.addEventListener('click', function (event) {
    var search = event.target.closest('[data-onida-open-search]');
    if (search) {
      var headerSearch = document.querySelector('.site-header__actions a[href*="/search"]');
      if (headerSearch && headerSearch !== search) {
        event.preventDefault();
        headerSearch.click();
      }
    }
    var action = event.target.closest('[data-trade-action="open_enquiry"]');
    if (action && window.OnidaEnquiry) {
      event.preventDefault();
      window.OnidaEnquiry.open({ topic: action.dataset.enquiryTopic || '' });
    }
  });
  document.addEventListener('shopify:section:load', function (event) {
    refresh(event.target);
  });
  document.addEventListener('shopify:section:unload', function (event) {
    if (event.target._onidaCleanup) event.target._onidaCleanup();
  });
  document.addEventListener('shopify:block:select', function (event) {
    var panel = event.target.closest('[data-trade-panel]');
    if (panel) activatePanel(panel.closest('[data-home-trade]'), panel);
    var faq = event.target.closest('[data-faq-item]');
    if (faq) setFaq(faq, true);
    var card = event.target.closest('[data-stack-card]');
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  window.OnidaHome = { refresh: refresh };
  refresh(document);
})();

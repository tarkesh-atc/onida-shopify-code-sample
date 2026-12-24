(function () {
  'use strict';
  if (window.OnidaMotion) {
    window.OnidaMotion.refresh(document);
    return;
  }

  var items = { pins: [], parallax: [], scrollX: [], progress: [] };
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  var frame = 0;
  var observer;

  function level() {
    var value = document.body && document.body.dataset.motion;
    return reduced.matches || value === 'off' ? 'off' : value || 'full';
  }
  function clamp(value) {
    return Math.max(0, Math.min(1, value));
  }
  function unique(list) {
    return list.filter(function (node, index) {
      return node && list.indexOf(node) === index && document.documentElement.contains(node);
    });
  }
  function visible(rect) {
    return rect.bottom > -300 && rect.top < window.innerHeight + 300;
  }

  function updatePin(node, rect, vh) {
    if (level() === 'off') {
      node.style.setProperty('--p', 1);
      return;
    }
    var leadValue =
      window.innerWidth < 768 && node.dataset.pinLeadMobile != null
        ? node.dataset.pinLeadMobile
        : node.dataset.pinLead;
    var lead = Number(leadValue || 0) * vh;
    var denominator = Math.max(1, rect.height - vh + lead);
    var p = clamp((lead - rect.top) / denominator);
    node.style.setProperty('--p', p.toFixed(4));
    var steps = node.querySelectorAll('[data-pin-step]');
    var start = Number(node.dataset.pinStart || 0.42);
    var range = Math.max(0.08, 1 - start);
    Array.prototype.forEach.call(steps, function (step, index) {
      var local = ((p - start) / range) * steps.length - index;
      var opacity = index === steps.length - 1 ? clamp(local * 5) : clamp(1 - Math.abs(local - 0.5) * 2.2);
      var translate = local < 0 ? 18 : -18;
      step.style.opacity = opacity.toFixed(3);
      step.style.transform = 'translate3d(0,' + ((1 - opacity) * translate).toFixed(2) + 'px,0)';
    });
    Array.prototype.forEach.call(node.querySelectorAll('[data-pin-dot]'), function (dot, index) {
      var fill = clamp(((p - start) / range) * steps.length - index);
      dot.style.setProperty('--dot-p', fill.toFixed(3));
    });
  }

  function update() {
    frame = 0;
    var vh = window.innerHeight || 1;
    var motion = level();
    items.pins = unique(items.pins);
    items.parallax = unique(items.parallax);
    items.scrollX = unique(items.scrollX);
    items.progress = unique(items.progress);
    items.pins.forEach(function (node) {
      var rect = node.getBoundingClientRect();
      if (visible(rect)) updatePin(node, rect, vh);
    });
    items.parallax.forEach(function (node) {
      var rect = node.getBoundingClientRect();
      if (!visible(rect)) return;
      if (motion !== 'full' || window.innerWidth < 768) {
        node.style.removeProperty('transform');
        return;
      }
      var factor = Number(node.dataset.parallax || 0.15);
      var offset = (rect.top + rect.height / 2 - vh / 2) * -factor;
      node.style.transform = 'translate3d(0,' + offset.toFixed(2) + 'px,0)';
    });
    items.scrollX.forEach(function (node) {
      var rect = node.getBoundingClientRect();
      if (!visible(rect)) return;
      if (motion === 'off') {
        node.style.removeProperty('transform');
        return;
      }
      var factor =
        Number(node.dataset.scrollX || 0.45) * (window.innerWidth < 768 || motion === 'subtle' ? 0.4 : 1);
      node.style.transform =
        'translate3d(' + ((rect.top + rect.height / 2 - vh / 2) * factor).toFixed(2) + 'px,0,0)';
    });
    var max = Math.max(1, document.documentElement.scrollHeight - vh);
    items.progress.forEach(function (node) {
      node.style.setProperty('--progress', clamp(window.scrollY / max).toFixed(4));
    });
  }

  function requestUpdate() {
    if (!frame) frame = requestAnimationFrame(update);
  }
  function reveal(node) {
    node.classList.add('is-revealed');
    observer && observer.unobserve(node);
  }
  function scan(scope) {
    scope = scope || document;
    items.pins = items.pins.concat(Array.prototype.slice.call(scope.querySelectorAll('[data-pin]')));
    items.parallax = items.parallax.concat(
      Array.prototype.slice.call(scope.querySelectorAll('[data-parallax]')),
    );
    items.scrollX = items.scrollX.concat(
      Array.prototype.slice.call(scope.querySelectorAll('[data-scroll-x]')),
    );
    items.progress = items.progress.concat(
      Array.prototype.slice.call(scope.querySelectorAll('[data-progress]')),
    );
    Array.prototype.forEach.call(scope.querySelectorAll('[data-stagger]'), function (parent) {
      var step = Math.max(0, Number(parent.dataset.stagger || 0.06));
      var base = Math.max(0, Number(parent.dataset.staggerDelay || 0));
      Array.prototype.forEach.call(parent.children, function (child, index) {
        if (!child.hasAttribute('data-reveal')) child.dataset.reveal = parent.dataset.staggerType || 'up';
        child.style.setProperty('--reveal-delay', base + Math.min(index, 12) * step + 's');
      });
    });
    Array.prototype.forEach.call(scope.querySelectorAll('[data-reveal]'), function (node) {
      if (level() === 'off' || !observer) reveal(node);
      else observer.observe(node);
    });
    requestUpdate();
    window.setTimeout(function () {
      Array.prototype.forEach.call(
        scope.querySelectorAll('[data-reveal]:not(.is-revealed)'),
        function (node) {
          var rect = node.getBoundingClientRect();
          if (rect.bottom > 0 && rect.top < window.innerHeight) reveal(node);
        },
      );
    }, 1500);
  }

  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) reveal(entry.target);
        });
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.08 },
    );
  }
  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate, { passive: true });
  reduced.addEventListener && reduced.addEventListener('change', requestUpdate);
  document.addEventListener('shopify:section:load', function (event) {
    scan(event.target);
  });
  document.addEventListener('shopify:section:unload', requestUpdate);
  window.OnidaMotion = { refresh: scan, update: requestUpdate };
  scan(document);
})();

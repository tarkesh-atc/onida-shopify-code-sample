(function () {
  var trigger = null;
  function panel() {
    return document.querySelector('[data-catalogue-panel]');
  }
  function available() {
    var d = panel();
    return Boolean(d && d.querySelector('[data-catalogue-item]'));
  }
  function open(from) {
    var d = panel();
    if (!d) return;
    trigger = from || document.activeElement;
    if (!d.open) d.showModal();
    document.body.classList.add('is-scroll-locked');
  }
  function close() {
    var d = panel();
    if (!d || !d.open || d.classList.contains('is-closing')) return;
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    d.classList.add('is-closing');
    setTimeout(
      function () {
        d.classList.remove('is-closing');
        d.close();
        document.body.classList.remove('is-scroll-locked');
        if (trigger && trigger.focus && document.contains(trigger)) trigger.focus();
      },
      reduce ? 0 : 210,
    );
  }
  function driveId(url) {
    var match = String(url || '').match(/drive\.google\.com\/.*(?:\/d\/([\w-]{20,})|[?&]id=([\w-]{20,}))/);
    return match ? match[1] || match[2] : '';
  }
  function fileName(url, name) {
    var ext = '.pdf';
    try {
      var m = new URL(url, location.href).pathname.match(/\.([a-z0-9]{2,5})$/i);
      if (m) ext = '.' + m[1].toLowerCase();
    } catch (error) {
      /* keep .pdf */
    }
    return (
      String(name || 'catalogue')
        .replace(/[\\/:*?"<>|]+/g, '')
        .trim() + ext
    );
  }
  function save(href, name) {
    var link = document.createElement('a');
    link.href = href;
    if (name) link.download = name;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(function () {
      link.remove();
    }, 1500);
  }
  async function download(url, name) {
    var id = driveId(url);
    if (id) {
      window.open('https://drive.google.com/uc?export=download&id=' + id, '_blank', 'noopener');
      return;
    }
    try {
      var response = await fetch(url, { mode: 'cors' });
      if (!response.ok) throw new Error(String(response.status));
      var blob = await response.blob();
      var objectUrl = URL.createObjectURL(blob);
      save(objectUrl, fileName(url, name));
      setTimeout(function () {
        URL.revokeObjectURL(objectUrl);
      }, 15000);
    } catch (error) {
      window.open(url, '_blank', 'noopener');
    }
  }
  function wait(ms) {
    return new Promise(function (resolve) {
      setTimeout(resolve, ms);
    });
  }

  document.addEventListener('click', async function (event) {
    var opener = event.target.closest && event.target.closest('[data-catalogue-panel-open]');
    if (opener) {
      event.preventDefault();
      open(opener);
      return;
    }
    var d = panel();
    if (!d || !d.contains(event.target)) return;
    if (event.target === d || event.target.closest('[data-catalogue-close]')) {
      close();
      return;
    }

    var one = event.target.closest('[data-catalogue-download]');
    if (one) {
      event.preventDefault();
      if (one.getAttribute('aria-busy') === 'true') return;
      one.setAttribute('aria-busy', 'true');
      await download(one.dataset.url, one.dataset.name);
      one.removeAttribute('aria-busy');
      one.classList.add('is-done');
      setTimeout(function () {
        one.classList.remove('is-done');
      }, 2500);
      return;
    }

    var all = event.target.closest('[data-catalogue-download-all]');
    if (all) {
      event.preventDefault();
      if (all.getAttribute('aria-busy') === 'true') return;
      var items = Array.prototype.slice.call(d.querySelectorAll('[data-catalogue-download]'));
      var label = all.querySelector('[data-label]');
      var base = label.textContent;
      all.setAttribute('aria-busy', 'true');
      for (var i = 0; i < items.length; i += 1) {
        label.textContent = (all.dataset.progress || 'Downloading {n} of {total}')
          .replace('{n}', i + 1)
          .replace('{total}', items.length);
        items[i].setAttribute('aria-busy', 'true');
        await download(items[i].dataset.url, items[i].dataset.name);
        items[i].removeAttribute('aria-busy');
        items[i].classList.add('is-done');
        await wait(500);
      }
      label.textContent = all.dataset.done || 'All downloaded';
      all.removeAttribute('aria-busy');
      setTimeout(function () {
        label.textContent = base;
        items.forEach(function (item) {
          item.classList.remove('is-done');
        });
      }, 3000);
    }
  });
  document.addEventListener(
    'cancel',
    function (event) {
      if (event.target === panel()) {
        event.preventDefault();
        close();
      }
    },
    true,
  );

  window.OnidaCatalogues = { open: open, close: close, available: available };
})();

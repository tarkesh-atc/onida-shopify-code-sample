(function () {
  'use strict';
  function api() {
    return window.OnidaEnquiry;
  }
  function items() {
    var e = api();
    return e && e.items ? e.items() : [];
  }
  function parse(text, fallback) {
    try {
      return JSON.parse(text);
    } catch (error) {
      return fallback;
    }
  }
  function rowsOf(table) {
    return Array.prototype.slice.call(table.querySelectorAll('[data-vt-row]'));
  }
  function pdpOf(node) {
    return node.closest('[data-onida-pdp]') || document;
  }
  function selectedOptions(root) {
    return Array.prototype.slice.call(root.querySelectorAll('[data-pdp-option]')).map(function (group) {
      var input = group.querySelector('[data-pdp-option-value]:checked');
      return input ? input.value : '';
    });
  }

  function sync(table) {
    var byId = {};
    items().forEach(function (item) {
      byId[item.id] = item;
    });
    var variants = 0,
      units = 0;
    rowsOf(table).forEach(function (row) {
      var item = byId[row.dataset.itemId];
      var add = row.querySelector('[data-vt-add]');
      var qty = row.querySelector('[data-vt-qty]');
      var input = row.querySelector('[data-vt-input]');
      row.classList.toggle('is-in-list', Boolean(item));
      add.hidden = Boolean(item);
      qty.hidden = !item;
      if (item) {
        variants += 1;
        units += item.qty;
        if (document.activeElement !== input) input.value = item.qty;
      }
    });
    var foot = table.querySelector('[data-vt-foot]');
    var summary = table.querySelector('[data-vt-summary]');
    if (foot && summary) {
      foot.hidden = variants === 0;
      summary.innerHTML = variants
        ? '<strong>' +
          variants +
          (variants === 1 ? ' variant' : ' variants') +
          ' · ' +
          units +
          (units === 1 ? ' unit' : ' units') +
          '</strong> in your enquiry list'
        : '';
    }
    var total = pdpOf(table).querySelector('[data-vt-total]');
    if (total) total.textContent = items().length ? String(items().length) : '';
  }

  function paint(table) {
    var root = pdpOf(table);
    var current = selectedOptions(root);
    var rows = rowsOf(table);
    rows.forEach(function (row) {
      var options = parse(row.dataset.options, []);
      row.classList.toggle(
        'is-current',
        current.length > 0 &&
          options.length === current.length &&
          options.every(function (value, i) {
            return value === current[i];
          }),
      );
    });
    var index = Number(table.dataset.filterIndex);
    var note = table.querySelector('[data-vt-filter]');
    if (index < 0 || !note) return;
    var showAll = table.dataset.showAll === 'true';
    var value = current[index] || '';
    var shown = 0;
    rows.forEach(function (row) {
      var match = showAll || parse(row.dataset.options, [])[index] === value;
      row.hidden = !match;
      if (match) shown += 1;
    });
    var groups = Array.prototype.slice.call(table.querySelectorAll('[data-vt-group]'));
    groups.forEach(function (group) {
      var next = group.nextElementSibling,
        any = false;
      while (next && !next.hasAttribute('data-vt-group')) {
        if (!next.hidden) any = true;
        next = next.nextElementSibling;
      }
      group.hidden = !any;
    });
    note.hidden = false;
    note.querySelector('[data-vt-filter-text]').textContent = showAll
      ? 'Showing all ' + rows.length + ' variants.'
      : 'Showing ' + shown + ' of ' + rows.length + ' in ' + value + '.';
    var button = note.querySelector('[data-vt-showall]');
    button.textContent = showAll ? 'Only ' + value : 'Show all finishes';
    button.setAttribute('aria-pressed', String(showAll));
  }

  function selectRow(row) {
    var root = pdpOf(row);
    var options = parse(row.dataset.options, []);
    var changed = null;
    Array.prototype.slice.call(root.querySelectorAll('[data-pdp-option]')).forEach(function (group, i) {
      var input = Array.prototype.slice
        .call(group.querySelectorAll('[data-pdp-option-value]'))
        .find(function (el) {
          return el.value === options[i];
        });
      if (input && !input.checked) {
        input.checked = true;
        changed = input;
      }
    });
    if (changed) changed.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function all(fn) {
    document.querySelectorAll('[data-pdp-vtable]').forEach(fn);
  }

  document.addEventListener('click', function (event) {
    var table = event.target.closest && event.target.closest('[data-pdp-vtable]');
    if (!table) return;
    var row = event.target.closest('[data-vt-row]');
    var e = api();
    if (event.target.closest('[data-vt-showall]')) {
      table.dataset.showAll = table.dataset.showAll === 'true' ? 'false' : 'true';
      paint(table);
      return;
    }
    if (!row) return;
    var add = event.target.closest('[data-vt-add]');
    if (add && e) {
      e.add(parse(row.dataset.item, {}), { open: false });
      var plus = row.querySelector('[data-vt-step="1"]');
      if (plus) plus.focus();
      return;
    }
    var step = event.target.closest('[data-vt-step]');
    if (step && e) {
      e.increment(row.dataset.itemId, Number(step.dataset.vtStep));
      if (row.querySelector('[data-vt-qty]').hidden) row.querySelector('[data-vt-add]').focus();
      return;
    }
    if (event.target.closest('.onida-vt__act')) return;
    selectRow(row);
  });

  document.addEventListener('change', function (event) {
    var input = event.target;
    if (input.matches && input.matches('[data-vt-input]')) {
      var row = input.closest('[data-vt-row]');
      var e = api();
      if (row && e) e.setQuantity(row.dataset.itemId, Math.max(0, Math.round(Number(input.value) || 0)));
      return;
    }
    if (input.matches && input.matches('[data-pdp-option-value]'))
      setTimeout(function () {
        all(paint);
      }, 0);
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Enter' && event.target.matches && event.target.matches('[data-vt-input]'))
      event.target.blur();
  });

  document.addEventListener('click', function (event) {
    var proxy = event.target.closest && event.target.closest('[data-vt-proxy]');
    if (!proxy) return;
    var row = (proxy.closest('[data-onida-pdp]') || document).querySelector('[data-vt-row]');
    var e = api();
    if (!row || !e) return;
    var add = row.querySelector('[data-vt-add]');
    if (!add.hidden) e.add(parse(row.dataset.item, {}), { open: false });
    else e.increment(row.dataset.itemId, 1);
  });

  addEventListener('onida:enquiry:change', function () {
    all(sync);
  });
  addEventListener('storage', function (event) {
    if (event.key === 'onida_enquiry') all(sync);
  });
  function boot() {
    all(function (table) {
      sync(table);
      paint(table);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  addEventListener('load', function () {
    all(sync);
  });
  document.addEventListener('shopify:section:load', boot);
})();

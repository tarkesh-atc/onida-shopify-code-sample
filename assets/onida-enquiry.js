(function () {
  'use strict';

  var LIST_KEY = 'onida_enquiry';
  var CONTACT_KEY = 'onida_enquiry_contact';
  var hosts = [];
  var lastFocus = null;

  function readJSON(key, fallback) {
    try {
      var value = JSON.parse(localStorage.getItem(key) || 'null');
      return value == null ? fallback : value;
    } catch (error) {
      return fallback;
    }
  }

  function clean(product) {
    product = product || {};
    return {
      id: String(product.id || product.handle || ''),
      variantId: String(product.variantId || ''),
      handle: product.handle || '',
      title: product.title || '',
      sku: product.sku || '',
      image: product.image || '',
      url: product.url || '',
      finish: product.finish || '',
      price: Math.max(0, Number(product.price) || 0),
      currency: product.currency || 'INR',
      qty: Math.max(1, Math.min(9999, Number(product.qty) || 1)),
    };
  }

  function readList() {
    var list = readJSON(LIST_KEY, []);
    return Array.isArray(list) ? list.map(clean) : [];
  }

  function writeList(items) {
    try {
      localStorage.setItem(LIST_KEY, JSON.stringify(items.map(clean)));
    } catch (error) {
      /* Private mode can reject storage. */
    }
    dispatchEvent(new CustomEvent('onida:enquiry:change', { detail: { items: items } }));
  }

  function escapeHTML(value) {
    return String(value || '').replace(/[&<>"']/g, function (character) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[character];
    });
  }

  function slug(value) {
    return String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  function cleanRequest(request) {
    if (!request) return null;
    var label = String(request.label || request.code || 'Request').slice(0, 120);
    var audience = String(request.audience || '').slice(0, 120);
    var code = slug(request.code || label);
    return {
      code: code,
      key: String(request.key || code),
      label: label,
      audience: audience,
      prefix:
        String(request.prefix || slug(audience).slice(0, 3) || 'REQ')
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '') || 'REQ',
      prompt: String(request.prompt || '').slice(0, 160),
    };
  }

  function productFor(element) {
    var scope =
      element.closest('[data-onida-pdp],[data-onida-card],[data-enquiry-product-scope]') || document;
    var script = scope.querySelector('[data-enquiry-product]');
    if (!script) return null;
    try {
      return clean(JSON.parse(script.textContent));
    } catch (error) {
      return null;
    }
  }

  function hydrateList(scope) {
    var items = readList();
    var changed = false;
    (scope || document).querySelectorAll('[data-enquiry-product]').forEach(function (script) {
      var product;
      try {
        product = clean(JSON.parse(script.textContent));
      } catch (error) {
        return;
      }
      var existing = items.find(function (item) {
        return item.id === product.id;
      });
      if (!existing) return;
      if (
        (!existing.price && product.price) ||
        (!existing.image && product.image) ||
        (!existing.url && product.url)
      ) {
        Object.assign(existing, product, { qty: existing.qty || 1 });
        changed = true;
      }
    });
    if (changed) {
      try {
        localStorage.setItem(LIST_KEY, JSON.stringify(items));
      } catch (error) {
        /* Continue without migration. */
      }
    }
  }

  function formatMoney(cents) {
    var amount = Math.max(0, Number(cents) || 0) / 100;
    try {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: amount % 1 ? 2 : 0,
      }).format(amount);
    } catch (error) {
      return '₹' + amount.toFixed(2);
    }
  }

  function toast(message) {
    var existing = document.querySelector('.onida-enquiry-toast');
    if (existing) existing.remove();
    var node = document.createElement('div');
    node.className = 'onida-enquiry-toast';
    node.setAttribute('role', 'status');
    node.innerHTML = escapeHTML(message) + ' <a href="/cart" data-enquiry-open>View list</a>';
    document.body.appendChild(node);
    setTimeout(function () {
      node.remove();
    }, 3200);
  }

  function add(product, options) {
    product = clean(product);
    if (!product.id) return readList();
    var items = readList();
    var index = items.findIndex(function (item) {
      return item.id === product.id;
    });
    if (index < 0) items.push(product);
    else items[index] = Object.assign(items[index], product, { qty: items[index].qty || 1 });
    writeList(items);
    toast('Added to enquiry list (' + items.length + ')');
    if (!options || options.open !== false) open({ topic: 'Enquiry list' });
    return items;
  }

  function remove(id) {
    var items = readList().filter(function (item) {
      return item.id !== String(id);
    });
    writeList(items);
    return items;
  }

  function clear() {
    writeList([]);
  }

  function toggle(product) {
    product = clean(product);
    if (!product.id) return readList();
    var items = readList();
    if (
      items.some(function (item) {
        return item.id === product.id;
      })
    )
      return remove(product.id);
    return add(product);
  }

  function setQuantity(id, quantity) {
    var items = readList();
    var item = items.find(function (entry) {
      return entry.id === String(id);
    });
    if (!item) return items;
    quantity = Math.max(0, Math.min(9999, Number(quantity) || 0));
    if (quantity === 0) return remove(id);
    item.qty = quantity;
    writeList(items);
    return items;
  }

  function increment(id, delta) {
    var item = readList().find(function (entry) {
      return entry.id === String(id);
    });
    return item ? setQuantity(id, item.qty + Number(delta || 0)) : readList();
  }

  function itemsFor(host) {
    if (host._onidaRequest) return [];
    return host._onidaDirect ? host._onidaDirectItems || [] : readList();
  }

  function updateItems(host, items) {
    if (host._onidaDirect) {
      host._onidaDirectItems = items.map(clean);
      renderHost(host);
    } else {
      writeList(items);
    }
  }

  function itemMarkup(product) {
    var subtotal = product.price
      ? '<small class="onida-enquiry-item__price">' + formatMoney(product.price * product.qty) + '</small>'
      : '';
    return (
      '<article class="onida-enquiry-item" data-enquiry-item="' +
      escapeHTML(product.id) +
      '">' +
      (product.image
        ? '<img src="' + escapeHTML(product.image) + '" alt="">'
        : '<span class="onida-enquiry-item__placeholder"></span>') +
      '<span class="onida-enquiry-item__copy"><strong>' +
      escapeHTML(product.title) +
      '</strong>' +
      (product.sku
        ? '<small>Cat. No. ' +
          escapeHTML(product.sku) +
          (product.finish ? ' · ' + escapeHTML(product.finish) : '') +
          '</small>'
        : '') +
      '<span class="onida-enquiry-qty"><span>Quantity</span><span class="onida-enquiry-qty__control"><button type="button" data-enquiry-qty="-1" data-enquiry-id="' +
      escapeHTML(product.id) +
      '" aria-label="Decrease quantity">−</button><input type="number" min="1" max="9999" value="' +
      product.qty +
      '" inputmode="numeric" data-enquiry-qty-input data-enquiry-id="' +
      escapeHTML(product.id) +
      '" aria-label="Quantity for ' +
      escapeHTML(product.title) +
      '"><button type="button" data-enquiry-qty="1" data-enquiry-id="' +
      escapeHTML(product.id) +
      '" aria-label="Increase quantity">+</button></span></span>' +
      subtotal +
      '</span>' +
      '<button class="onida-enquiry-item__remove" type="button" data-enquiry-remove="' +
      escapeHTML(product.id) +
      '" aria-label="Remove ' +
      escapeHTML(product.title) +
      '">×</button></article>'
    );
  }

  function renderGlobal() {
    var items = readList();
    document.querySelectorAll('[data-enquiry-count]').forEach(function (node) {
      node.textContent = items.length ? String(items.length) : '';
      node.setAttribute(
        'aria-label',
        items.length + (items.length === 1 ? ' product' : ' products') + ' in enquiry list',
      );
    });
    document.querySelectorAll('[data-enquiry-label]').forEach(function (node) {
      var product = productFor(node);
      var included =
        product &&
        items.some(function (item) {
          return item.id === product.id;
        });
      node.textContent = included
        ? 'In your enquiry list · ' + items.length + (items.length === 1 ? ' product' : ' products')
        : 'Add to enquiry list';
      var button = node.closest('button');
      if (button) button.classList.toggle('is-added', Boolean(included));
    });
    hosts.forEach(renderHost);
  }

  function renderHost(host) {
    var items = itemsFor(host);
    var productBox = host.querySelector('[data-enquiry-products]');
    var empty = host.querySelector('[data-enquiry-empty]');
    var productsInput = host.querySelector('[data-enquiry-products-input]');
    var estimate = host.querySelector('[data-enquiry-estimate]');
    var totalNode = host.querySelector('[data-enquiry-total]');
    var totalInput = host.querySelector('[data-enquiry-total-input]');
    var unitsNode = host.querySelector('[data-enquiry-units]');
    var submit = host.querySelector('[data-enquiry-submit]');
    var isRequest = Boolean(host._onidaRequest);
    var total = items.reduce(function (sum, item) {
      return sum + item.price * item.qty;
    }, 0);
    var units = items.reduce(function (sum, item) {
      return sum + item.qty;
    }, 0);

    if (productBox) productBox.innerHTML = items.map(itemMarkup).join('');
    if (empty) empty.hidden = items.length > 0;
    if (estimate) estimate.hidden = items.length === 0;
    if (totalNode) totalNode.textContent = total ? formatMoney(total) : 'Price on request';
    if (totalInput)
      totalInput.value = !isRequest && total ? formatMoney(total) : isRequest ? '' : 'Price on request';
    if (unitsNode)
      unitsNode.textContent =
        units +
        (units === 1 ? ' unit across ' : ' units across ') +
        items.length +
        (items.length === 1 ? ' product' : ' products');
    if (productsInput) {
      productsInput.value = items
        .map(function (item) {
          var absoluteURL = item.url;
          try {
            absoluteURL = new URL(item.url, location.origin).href;
          } catch (error) {
            /* Keep original URL. */
          }
          return (
            item.title +
            ' — Cat. No. ' +
            item.sku +
            (item.finish ? ' — ' + item.finish : '') +
            ' — qty ' +
            item.qty +
            (item.price ? ' — estimated ' + formatMoney(item.price * item.qty) : '') +
            ' — ' +
            absoluteURL
          );
        })
        .join('\n');
    }
    if (submit)
      submit.firstChild.nodeValue = isRequest
        ? 'Send request '
        : 'Send enquiry' +
          (items.length ? ' for ' + items.length + (items.length === 1 ? ' product ' : ' products ') : ' ');
  }

  /* Request mode: no products, audience + unique request details are sent instead. */
  function applyMode(host) {
    var request = host._onidaRequest;
    host.dataset.mode = request ? 'request' : 'list';
    var roleBox = host.querySelector('.onida-role');
    if (roleBox) {
      roleBox.style.display = request ? 'none' : '';
      roleBox.querySelectorAll('input').forEach(function (input) {
        input.disabled = Boolean(request);
      });
    }
    var roleInput = host.querySelector('[data-enquiry-role-input]');
    if (roleInput) {
      roleInput.disabled = !request;
      roleInput.value = request ? request.audience : '';
    }
    host.querySelectorAll('[data-enquiry-request-field]').forEach(function (input) {
      input.disabled = !request;
      var field = input.dataset.enquiryRequestField;
      input.value = request
        ? field === 'type'
          ? request.label
          : field === 'key'
            ? request.key
            : field === 'audience'
              ? request.audience
              : ''
        : '';
    });
    var back = host.querySelector('[data-enquiry-back]');
    if (back) back.style.display = request ? 'none' : '';
    var catalogue = host.querySelector('.onida-catalogue-check');
    if (catalogue) {
      catalogue.style.display = request ? 'none' : '';
      var catalogueInput = catalogue.querySelector('input');
      if (catalogueInput) catalogueInput.disabled = Boolean(request);
    }
    var messageLabel = host.querySelector('[data-enquiry-message-label]');
    if (messageLabel) {
      if (!messageLabel.dataset.base) messageLabel.dataset.base = messageLabel.textContent;
      messageLabel.textContent = request && request.prompt ? request.prompt : messageLabel.dataset.base;
    }
    var message = host.querySelector('[name="contact[body]"]');
    if (message) {
      if (!message.dataset.base) message.dataset.base = message.getAttribute('placeholder') || '';
      message.setAttribute('placeholder', request ? 'Optional' : message.dataset.base);
    }
    var again = host.querySelector('[data-enquiry-new]');
    if (again) again.style.display = request ? 'none' : '';
  }

  function setStep(host, name) {
    var request = host._onidaRequest;
    host.querySelectorAll('[data-enquiry-step]').forEach(function (step) {
      step.hidden = step.dataset.enquiryStep !== name;
    });
    var label = host.querySelector('[data-enquiry-step-label]');
    var title = host.querySelector('header h2');
    if (label)
      label.textContent = request
        ? 'Request · ' + (request.audience || 'OnidaIbibo trade')
        : name === 'contact'
          ? 'Step 2 of 2 · Contact and project details'
          : 'Step 1 of 2 · Products and quantities';
    if (title)
      title.textContent = request
        ? request.label
        : name === 'contact'
          ? 'Contact details'
          : host._onidaDirect
            ? 'Enquire about this product'
            : 'Your enquiry list';
    host.dataset.enquiryStep = name;
    requestAnimationFrame(function () {
      var panel = host.querySelector('.onida-enquiry-panel');
      if (panel) panel.scrollTop = 0;
      var body = host.querySelector('[data-enquiry-step="' + name + '"] .onida-enquiry-form__body');
      if (body) body.scrollTop = 0;
    });
  }

  function prefillContact(host) {
    var saved = readJSON(CONTACT_KEY, {});
    Object.keys(saved).forEach(function (name) {
      var input = host.querySelector('[name="' + name + '"]');
      if (input && input.type !== 'radio' && input !== document.activeElement && saved[name])
        input.value = saved[name];
    });
    if (saved['contact[Role]']) {
      var role = Array.from(host.querySelectorAll('[name="contact[Role]"]')).find(function (input) {
        return input.value === saved['contact[Role]'];
      });
      if (role) role.checked = true;
    }
  }

  function saveContact(form, isRequest) {
    var data = new FormData(form);
    var saved = readJSON(CONTACT_KEY, {});
    ['contact[name]', 'contact[Company]', 'contact[phone]', 'contact[email]', 'contact[City]']
      .concat(isRequest ? [] : ['contact[Role]'])
      .forEach(function (name) {
        var value = data.get(name);
        if (value) saved[name] = String(value);
      });
    try {
      localStorage.setItem(CONTACT_KEY, JSON.stringify(saved));
    } catch (error) {
      /* Continue without saved details. */
    }
  }

  function resetSuccess(host) {
    var form = host.querySelector('[data-enquiry-form]');
    var success = host.querySelector('[data-enquiry-success]');
    if (form) form.hidden = false;
    if (success) success.hidden = true;
    setStep(host, host._onidaRequest ? 'contact' : 'list');
  }

  function open(options) {
    var host =
      hosts.find(function (item) {
        return item.dataset.pageMode !== 'true';
      }) || hosts[0];
    if (!host) return;
    options = options || {};
    host._onidaRequest = cleanRequest(options.request);
    host._onidaCatalogue = options.catalogue || null;
    host._onidaDirect = Boolean(options.direct) || Boolean(host._onidaRequest);
    host._onidaDirectItems =
      !host._onidaRequest && host._onidaDirect && options.product ? [clean(options.product)] : [];
    if (!host._onidaDirect && options.product) add(options.product, { open: false });
    var topic = host.querySelector('[data-enquiry-topic-input]');
    if (topic)
      topic.value = host._onidaRequest
        ? host._onidaRequest.label
        : options.topic || (host._onidaDirect ? 'Single product enquiry' : 'Enquiry list');
    var form = host.querySelector('[data-enquiry-form]');
    if (form && host._onidaRequest) form.reset();
    applyMode(host);
    resetSuccess(host);
    prefillContact(host);
    renderHost(host);
    lastFocus = document.activeElement;
    host.classList.add('is-open');
    var panel = host.querySelector('.onida-enquiry-panel');
    if (panel) panel.setAttribute('aria-hidden', 'false');
    Array.prototype.forEach.call(document.body.children, function (element) {
      if (element === host || element.contains(host) || ['SCRIPT', 'STYLE'].indexOf(element.tagName) > -1)
        return;
      element.inert = true;
      element.dataset.enquiryInert = 'true';
    });
    document.documentElement.classList.add('scroll-locked');
    setTimeout(function () {
      var focus = host.querySelector(host._onidaRequest ? '[name="contact[name]"]' : '[data-enquiry-next]');
      if (focus) focus.focus();
    }, 350);
  }

  function close(host) {
    if (!host || host.dataset.pageMode === 'true') return;
    host.classList.remove('is-open');
    var panel = host.querySelector('.onida-enquiry-panel');
    if (panel) panel.setAttribute('aria-hidden', 'true');
    document.querySelectorAll('[data-enquiry-inert="true"]').forEach(function (element) {
      element.inert = false;
      delete element.dataset.enquiryInert;
    });
    document.documentElement.classList.remove('scroll-locked');
    host._onidaDirect = false;
    host._onidaDirectItems = [];
    host._onidaRequest = null;
    host._onidaCatalogue = null;
    applyMode(host);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function reference(prefix) {
    var date = new Date();
    var stamp =
      String(date.getFullYear()).slice(-2) +
      String(date.getMonth() + 1).padStart(2, '0') +
      String(date.getDate()).padStart(2, '0');
    return (prefix || 'ONQ') + '-' + stamp + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
  }

  async function submit(form, host) {
    var button = host.querySelector('[data-enquiry-submit]');
    var errorNode = host.querySelector('[data-enquiry-error]');
    var request = host._onidaRequest;
    var enquiryReference = reference(request ? request.prefix : '');
    var referenceInput = host.querySelector('[data-enquiry-reference]');
    var tagInput = host.querySelector('[data-enquiry-tags]');
    if (referenceInput) referenceInput.value = enquiryReference;
    var initialData = new FormData(form);
    var role = initialData.get('contact[Role]') || '';
    if (tagInput) {
      tagInput.value = request
        ? 'enquiry, request, request:' + request.code + ', audience:' + slug(request.audience)
        : 'enquiry' +
          (host._onidaDirect ? ', direct-product' : ', enquiry-list') +
          (role ? ', role:' + role : '');
    }
    var formData = new FormData(form);
    if (formData.get('contact[website]')) return;
    var catUrl = host._onidaCatalogue,
      catWin = null,
      catPanel = catUrl === 'panel';
    if (catPanel) catUrl = null;
    if (catUrl) {
      try {
        catWin = window.open('', '_blank');
        if (catWin)
          catWin.document.write(
            '<title>OnidaIbibo catalogue</title><p style="font:16px/1.5 Helvetica,Arial,sans-serif;color:#0f2440;padding:48px">Opening the OnidaIbibo catalogue&hellip;</p>',
          );
      } catch (error) {
        catWin = null;
      }
    }
    saveContact(form, Boolean(request));
    button.disabled = true;
    button.setAttribute('aria-busy', 'true');
    errorNode.hidden = true;
    try {
      var response = await fetch(form.action || '/contact', {
        method: 'POST',
        body: formData,
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      if (!response.ok) throw new Error('submit');
      var responseHTML = await response.text();
      if (
        /errors\s*=|class=["'][^"']*errors/i.test(responseHTML) &&
        !/contact_posted=true|posted_successfully\s*[=:]\s*true/i.test(responseHTML)
      )
        throw new Error('validation');
      var webhook = host.dataset.webhook;
      if (webhook)
        fetch(webhook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(Object.fromEntries(formData.entries())),
          keepalive: true,
        }).catch(function () {});

      var success = host.querySelector('[data-enquiry-success]');
      var copy = host.querySelector('[data-enquiry-success-copy]');
      var requestedCatalogue = formData.get('contact[Catalogue]');
      if (!copy.dataset.baseCopy)
        copy.dataset.baseCopy = copy.textContent || "We'll call you within one working day.";
      copy.textContent = copy.dataset.baseCopy + ' Your reference is ' + enquiryReference + '.';
      var catalogue = host.querySelector('[data-enquiry-catalogue]');
      if (catalogue) catalogue.hidden = !requestedCatalogue;
      if (requestedCatalogue) unlockCatalogue();
      var whatsapp = host.querySelector('[data-enquiry-whatsapp]');
      var waText = request
        ? request.label +
          (request.audience ? ' (' + request.audience + ')' : '') +
          (formData.get('contact[body]') ? '\n' + formData.get('contact[body]') : '')
        : formData.get('contact[Products]') || formData.get('contact[body]') || 'General enquiry';
      if (whatsapp)
        whatsapp.href =
          'https://wa.me/' +
          host.dataset.whatsapp +
          '?text=' +
          encodeURIComponent(
            'OnidaIbibo ' + (request ? 'request ' : 'enquiry ') + enquiryReference + '\n' + waText,
          );
      form.hidden = true;
      success.hidden = false;
      var heading = success.querySelector('h3');
      if (heading) {
        if (!heading.dataset.base) heading.dataset.base = heading.textContent;
        heading.textContent = request ? 'Request sent.' : heading.dataset.base;
      }
      var label = host.querySelector('[data-enquiry-step-label]');
      if (label) label.textContent = 'Complete · Reference ' + enquiryReference;
      if (catUrl) {
        unlockCatalogue();
        var opened = false;
        if (catWin && !catWin.closed) {
          try {
            catWin.opener = null;
            catWin.location.replace(catUrl);
            opened = true;
          } catch (error) {
            opened = false;
          }
        }
        if (heading) heading.textContent = 'Catalogue unlocked.';
        copy.textContent =
          (opened ? 'The catalogue has opened in a new tab.' : 'Your catalogue is ready.') +
          ' Your reference is ' +
          enquiryReference +
          '.';
        var catLink = host.querySelector('[data-enquiry-catalogue]');
        if (!catLink) {
          catLink = document.createElement('a');
          catLink.setAttribute('data-enquiry-catalogue', '');
          copy.insertAdjacentElement('afterend', catLink);
        }
        catLink.href = catUrl;
        catLink.target = '_blank';
        catLink.rel = 'noopener';
        catLink.textContent = opened ? 'Open the catalogue again' : 'Open the catalogue';
        catLink.hidden = false;
      }
      if (catPanel) {
        unlockCatalogue();
        if (heading) heading.textContent = 'Catalogue unlocked.';
        copy.textContent = 'Opening the catalogues now. Your reference is ' + enquiryReference + '.';
        setTimeout(function () {
          close(host);
          if (window.OnidaCatalogues) window.OnidaCatalogues.open();
        }, 1100);
      }
      var title = host.querySelector('header h2');
      if (title) title.textContent = 'Thank you';
      if (!host._onidaDirect) clear();
      var newButton = host.querySelector('[data-enquiry-new]');
      var doneButton = host.querySelector('[data-enquiry-done]');
      if (request && doneButton) doneButton.focus();
      else if (newButton) newButton.focus();
    } catch (error) {
      errorNode.hidden = false;
      if (catWin) {
        try {
          catWin.close();
        } catch (closeError) {
          /* already closed */
        }
      }
      errorNode.focus && errorNode.focus();
    } finally {
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  }

  function bindHost(host) {
    if (host.dataset.bound) return;
    host.dataset.bound = 'true';
    hosts.push(host);
    prefillContact(host);
    applyMode(host);
    resetSuccess(host);
    var form = host.querySelector('[data-enquiry-form]');
    if (form)
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        if (form.reportValidity()) submit(form, host);
      });
    host.addEventListener('change', function (event) {
      var quantity = event.target.closest('[data-enquiry-qty-input]');
      if (!quantity) return;
      var items = itemsFor(host);
      var item = items.find(function (entry) {
        return entry.id === quantity.dataset.enquiryId;
      });
      if (item) {
        item.qty = Math.max(1, Math.min(9999, Number(quantity.value) || 1));
        updateItems(host, items);
      }
    });
    host.addEventListener('click', function (event) {
      var quantity = event.target.closest('[data-enquiry-qty]');
      if (quantity) {
        var items = itemsFor(host);
        var item = items.find(function (entry) {
          return entry.id === quantity.dataset.enquiryId;
        });
        if (item) {
          item.qty = Math.max(1, Math.min(9999, item.qty + Number(quantity.dataset.enquiryQty)));
          updateItems(host, items);
        }
        return;
      }
      var removeButton = event.target.closest('[data-enquiry-remove]');
      if (removeButton) {
        if (host._onidaDirect) updateItems(host, []);
        else remove(removeButton.dataset.enquiryRemove);
        return;
      }
      if (event.target.closest('[data-enquiry-next]')) {
        setStep(host, 'contact');
        prefillContact(host);
        var first = host.querySelector('[data-enquiry-step="contact"] input:not([type="hidden"])');
        if (first) first.focus();
        return;
      }
      if (event.target.closest('[data-enquiry-back]')) {
        setStep(host, 'list');
        return;
      }
      if (event.target.closest('[data-enquiry-close]')) {
        close(host);
        return;
      }
      if (event.target.closest('[data-enquiry-new]')) {
        host._onidaDirect = false;
        host._onidaDirectItems = [];
        host._onidaRequest = null;
        host._onidaCatalogue = null;
        form.reset();
        applyMode(host);
        prefillContact(host);
        resetSuccess(host);
        renderHost(host);
        return;
      }
      if (event.target.closest('[data-enquiry-done]')) {
        resetSuccess(host);
        close(host);
      }
    });
  }

  function boot(scope) {
    hydrateList(scope || document);
    (scope || document).querySelectorAll('[data-enquiry-host]').forEach(bindHost);
    renderGlobal();
  }

  document.addEventListener('click', function (event) {
    var requestButton = event.target.closest('[data-enquiry-request]');
    if (requestButton) {
      event.preventDefault();
      event.stopImmediatePropagation();
      open({
        request: {
          code: requestButton.dataset.enquiryRequest,
          key: requestButton.dataset.requestKey,
          label: requestButton.dataset.requestLabel,
          audience: requestButton.dataset.requestAudience,
          prefix: requestButton.dataset.requestPrefix,
          prompt: requestButton.dataset.requestPrompt,
        },
      });
      return;
    }
    var directButton = event.target.closest('[data-enquiry-direct]');
    if (directButton) {
      event.preventDefault();
      var directProduct = productFor(directButton);
      if (directProduct)
        open({ product: directProduct, direct: true, topic: directButton.dataset.enquiryTopic });
      return;
    }
    var addButton = event.target.closest('[data-enquiry-add]');
    if (addButton) {
      event.preventDefault();
      event.stopPropagation();
      var product = productFor(addButton);
      if (addButton.hasAttribute('data-enquiry-open'))
        open({ product: product, topic: addButton.dataset.enquiryTopic });
      else if (product && addButton.hasAttribute('data-enquiry-toggle')) toggle(product);
      else if (product) add(product);
      return;
    }
    var openButton = event.target.closest(
      '[data-enquiry-open], a[href="#enquiry"], a[href$="/#enquiry"], a[href$="#enquiry"]',
    );
    if (openButton) {
      event.preventDefault();
      var drawer = openButton.closest('.mobile-drawer');
      if (drawer && typeof drawer.close === 'function') drawer.close();
      open({ topic: openButton.dataset.enquiryTopic });
    }
  });

  document.addEventListener('keydown', function (event) {
    var active = hosts.find(function (host) {
      return host.classList.contains('is-open');
    });
    if (event.key === 'Escape') {
      if (active) close(active);
      return;
    }
    if (event.key !== 'Tab' || !active) return;
    var focusable = Array.prototype.slice
      .call(
        active.querySelectorAll(
          'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])',
        ),
      )
      .filter(function (element) {
        return element.offsetParent !== null;
      });
    if (!focusable.length) return;
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  addEventListener('onida:enquiry:change', renderGlobal);
  addEventListener('storage', function (event) {
    if (event.key === LIST_KEY) renderGlobal();
  });
  document.addEventListener('shopify:section:load', function (event) {
    boot(event.target);
  });

  /* Shared contact details: saved as the visitor types (debounced), then used to fill every form on the site.
     The newest value always wins, so a change in one form shows up in all the others. */
  var CONTACT_FIELDS = [
    'contact[name]',
    'contact[Company]',
    'contact[phone]',
    'contact[email]',
    'contact[City]',
    'contact[Role]',
  ];
  var CAT_KEY = 'onida_catalogue_access';
  var contactTimer = 0,
    contactPending = {};
  function flushContact() {
    contactTimer = 0;
    var saved = readJSON(CONTACT_KEY, {});
    Object.keys(contactPending).forEach(function (name) {
      if (contactPending[name]) saved[name] = contactPending[name];
      else delete saved[name];
    });
    contactPending = {};
    try {
      localStorage.setItem(CONTACT_KEY, JSON.stringify(saved));
    } catch (error) {
      /* Storage can be unavailable. */
    }
  }
  function trackContact(event) {
    var field = event.target;
    if (!field || !field.name || !field.form || CONTACT_FIELDS.indexOf(field.name) < 0) return;
    if (field.type === 'radio' && !field.checked) return;
    contactPending[field.name] = String(field.value || '')
      .trim()
      .slice(0, 200);
    if (!contactTimer) contactTimer = setTimeout(flushContact, 400);
  }
  document.addEventListener('input', trackContact, true);
  document.addEventListener('change', trackContact, true);
  addEventListener('pagehide', function () {
    if (contactTimer) {
      clearTimeout(contactTimer);
      flushContact();
    }
  });

  function prefillForms(scope) {
    var saved = readJSON(CONTACT_KEY, {});
    if (!Object.keys(saved).length) return;
    (scope || document).querySelectorAll('form').forEach(function (form) {
      if (form.closest('[data-enquiry-host]')) return;
      CONTACT_FIELDS.forEach(function (name) {
        if (!saved[name]) return;
        form.querySelectorAll('[name="' + name + '"]').forEach(function (input) {
          if (input === document.activeElement || input.disabled) return;
          if (input.type === 'radio' || input.type === 'checkbox')
            input.checked = input.value === saved[name];
          else if (input.type !== 'hidden') input.value = saved[name];
        });
      });
    });
  }
  addEventListener('storage', function (event) {
    if (event.key !== CONTACT_KEY) return;
    prefillForms(document);
    hosts.forEach(prefillContact);
  });
  document.addEventListener('shopify:section:load', function (event) {
    prefillForms(event.target);
  });
  prefillForms(document);

  /* Catalogue gate. Every catalogue link or button on the site (header menu, footer, product page,
     downloads list, dealer panel, catalogue requests) opens the "Product catalogue URL" from theme settings.
     The first time, a short contact form asks for details; after that the gate stays unlocked for this visitor. */
  function catalogueUrl(fallback) {
    var host = document.querySelector('[data-enquiry-host][data-catalogue]');
    return (host && host.dataset.catalogue) || fallback || '';
  }
  function catalogueUnlocked() {
    if (readJSON(CAT_KEY, null)) return true;
    return /(?:^|;\s*)onida_cat=1/.test(document.cookie || '');
  }
  function unlockCatalogue() {
    try {
      localStorage.setItem(CAT_KEY, '1');
    } catch (error) {
      /* cookie below still keeps it unlocked */
    }
    document.cookie = 'onida_cat=1; max-age=315360000; path=/; SameSite=Lax';
  }
  function driveId(url) {
    var match = String(url || '').match(/\/d\/([\w-]{20,})|[?&]id=([\w-]{20,})/);
    return match ? match[1] || match[2] : '';
  }
  function sameFile(a, b) {
    if (!a || !b) return false;
    var clean = function (value) {
      return String(value)
        .replace(/^https?:\/\//, '')
        .replace(/[?#].*$/, '')
        .replace(/\/+$/, '');
    };
    if (clean(a) === clean(b)) return true;
    var ida = driveId(a);
    return Boolean(ida) && ida === driveId(b);
  }
  function gateOn() {
    var host = document.querySelector('[data-enquiry-host]');
    return !host || host.dataset.catalogueGate !== 'false';
  }
  function deliverCatalogue(url) {
    var host = document.querySelector('[data-enquiry-host]');
    var mobile =
      window.matchMedia &&
      window.matchMedia('(max-width: 749px), (hover: none) and (pointer: coarse)').matches;
    window.open(url, '_blank', 'noopener');
    if (!mobile || (host && host.dataset.catalogueMobileDownload === 'false')) return;
    var id = driveId(url),
      sameOrigin = false;
    try {
      sameOrigin = new URL(url, location.origin).origin === location.origin;
    } catch (error) {
      sameOrigin = false;
    }
    if (!id && !sameOrigin) return;
    var link = document.createElement('a');
    link.href = id ? 'https://drive.google.com/uc?export=download&id=' + id : url;
    link.setAttribute('download', '');
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    setTimeout(function () {
      link.remove();
    }, 1500);
  }
  function isCatalogueTrigger(element) {
    if (!element || element.closest('[data-enquiry-host]')) return false;
    if (element.closest('[data-catalogue-panel]')) return false;
    if (element.hasAttribute('data-catalogue-gate') || element.hasAttribute('data-onida-catalogue-download'))
      return true;
    /* Any link whose URL ends in #download-catalogue (menus, buttons, rich text) opens the catalogue panel. */
    var hashHref = element.getAttribute('href');
    if (hashHref && hashHref.indexOf('#download-catalogue') > -1) return true;
    if (element.dataset.enquiryTopic && /catalog/i.test(element.dataset.enquiryTopic)) return true;
    var href = element.getAttribute('href');
    if (href && sameFile(href, catalogueUrl())) return true;
    var text = (element.textContent || '').replace(/\s+/g, ' ').trim();
    return (
      /^(?:the\s+)?catalog(?:ue)?$/i.test(text) ||
      /\b(?:download|view|request|get|open)\b[^.]{0,24}\bcatalog(?:ue)?\b/i.test(text)
    );
  }
  document.addEventListener(
    'click',
    function (event) {
      var element = event.target.closest('a, button');
      if (!isCatalogueTrigger(element)) return;
      if (window.OnidaCatalogues && window.OnidaCatalogues.available()) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (!gateOn() || catalogueUnlocked()) {
          window.OnidaCatalogues.open(element);
          return;
        }
        open({
          catalogue: 'panel',
          request: {
            code: 'catalogue-download',
            key: 'catalogue-download',
            label: 'Download catalogue',
            audience: 'Catalogue download',
            prefix: 'CAT',
            prompt: 'Anything you are looking for? (optional)',
          },
        });
        return;
      }
      var url = catalogueUrl(element.getAttribute('href'));
      if (!url || url.charAt(0) === '#') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!gateOn() || catalogueUnlocked()) {
        deliverCatalogue(url);
        return;
      }
      open({
        catalogue: url,
        request: {
          code: 'catalogue-download',
          key: 'catalogue-download',
          label: 'Download catalogue',
          audience: 'Catalogue download',
          prefix: 'CAT',
          prompt: 'Anything you are looking for? (optional)',
        },
      });
    },
    true,
  );

  /* A visit to any page with #download-catalogue in the address (e.g. a link from another page) opens the catalogue panel too. */
  function openFromHash() {
    if (location.hash.toLowerCase() !== '#download-catalogue') return;
    var trigger = document.createElement('a');
    trigger.href = '#download-catalogue';
    trigger.hidden = true;
    document.body.appendChild(trigger);
    trigger.click();
    trigger.remove();
    try {
      history.replaceState(null, '', location.pathname + location.search);
    } catch (error) {
      /* keep the hash */
    }
  }
  if (document.readyState === 'complete') {
    setTimeout(openFromHash, 0);
  } else {
    window.addEventListener('load', openFromHash);
  }
  window.addEventListener('hashchange', openFromHash);

  boot(document);

  window.OnidaEnquiry = {
    add: add,
    remove: remove,
    toggle: toggle,
    clear: clear,
    open: open,
    items: readList,
    setQuantity: setQuantity,
    increment: increment,
  };
})();

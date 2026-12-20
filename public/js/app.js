/* Kelly Industrial Revolution storefront: navigation, enquiry list, shop filters, lead forms */
(function () {
  'use strict';

  var CFG = window.KIR_CFG || {};
  var CAT = window.KIR_CATALOG || {};
  var KEY = 'kir_enquiry_v2';
  var FORM_KEY = 'kir_form_v2';
  var memory = null; // used only if localStorage is blocked

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  // ---------- storage ----------
  function readList() {
    try {
      var raw = memory !== null ? memory : localStorage.getItem(KEY);
      var v = JSON.parse(raw || '[]');
      return Array.isArray(v) ? v.filter(function (x) { return x && CAT[x.s] && x.q > 0; }) : [];
    } catch (e) { return []; }
  }
  function writeList(list) {
    var raw = JSON.stringify(list);
    try { localStorage.setItem(KEY, raw); memory = null; } catch (e) { memory = raw; }
    paintCount();
  }
  function total() { return readList().reduce(function (n, x) { return n + x.q; }, 0); }
  function add(slug, qty) {
    var list = readList();
    var hit = list.filter(function (x) { return x.s === slug; })[0];
    qty = Math.max(1, Math.min(99, parseInt(qty, 10) || 1));
    if (hit) hit.q = Math.min(99, hit.q + qty); else list.push({ s: slug, q: qty });
    writeList(list);
  }
  function setQty(slug, q) {
    writeList(readList().map(function (x) { return x.s === slug ? { s: x.s, q: q } : x; }).filter(function (x) { return x.q > 0; }));
  }

  // ---------- helpers ----------
  function waLink(text) { return 'https://wa.me/' + CFG.wa + '?text=' + encodeURIComponent(text); }
  function track(name) {
    try { if (window.gtag) window.gtag('event', name); } catch (e) {}
    try { if (window.fbq) window.fbq('track', name === 'whatsapp_click' ? 'Contact' : name === 'generate_lead' ? 'Lead' : 'AddToCart'); } catch (e) {}
  }
  function paintCount() {
    var n = total();
    $$('[data-count]').forEach(function (el) { el.textContent = n; el.setAttribute('data-zero', n === 0 ? 'true' : 'false'); });
    var fab = $('.fab-list');
    if (fab) fab.setAttribute('data-show', n > 0 ? 'true' : 'false');
  }
  var toastEl, toastTimer;
  function toast(msg, href, label) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      document.body.appendChild(toastEl);
    }
    toastEl.innerHTML = '<span>' + esc(msg) + '</span>' + (href ? '<a href="' + href + '">' + esc(label) + '</a>' : '');
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('on'); }, 3800);
  }
  function postLead(payload) {
    return fetch('/api/lead', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), keepalive: true
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, body: j }; }); });
  }
  function validPhone(v) { return String(v).replace(/\D/g, '').length >= 7; }

  // ---------- header: menus ----------
  var hdr = $('#hdr');
  function closeMenus(except) {
    $$('.nav-b', hdr).forEach(function (b) {
      if (b === except) return;
      b.setAttribute('aria-expanded', 'false');
      var m = document.getElementById(b.getAttribute('aria-controls'));
      if (m) m.hidden = true;
    });
  }
  function toggleMenu(b, open) {
    var m = document.getElementById(b.getAttribute('aria-controls'));
    var want = open === undefined ? b.getAttribute('aria-expanded') !== 'true' : open;
    if (want) closeMenus(b);
    b.setAttribute('aria-expanded', String(want));
    if (m) m.hidden = !want;
  }
  if (hdr) {
    var desktop = window.matchMedia('(min-width: 1040px)');
    $$('.nav-b', hdr).forEach(function (b) {
      b.addEventListener('click', function () { toggleMenu(b); });
      var item = b.parentNode, timer;
      item.addEventListener('mouseenter', function () { if (desktop.matches) { clearTimeout(timer); toggleMenu(b, true); } });
      item.addEventListener('mouseleave', function () { if (desktop.matches) { timer = setTimeout(function () { toggleMenu(b, false); }, 160); } });
    });
    var burger = $('.burger', hdr);
    burger.addEventListener('click', function () {
      var open = hdr.getAttribute('data-open') !== 'true';
      hdr.setAttribute('data-open', String(open));
      burger.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { closeMenus(); hdr.setAttribute('data-open', 'false'); burger.setAttribute('aria-expanded', 'false'); }
    });
    document.addEventListener('click', function (e) {
      if (!hdr.contains(e.target)) closeMenus();
    });
  }

  // ---------- global clicks ----------
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-add],[data-wa-track],[data-step],[data-print]') : null;
    if (!t) return;
    if (t.hasAttribute('data-print')) { window.print(); return; }
    if (t.hasAttribute('data-add')) {
      e.preventDefault();
      var slug = t.getAttribute('data-add');
      var qtyEl = $('#qty');
      add(slug, t.hasAttribute('data-use-qty') && qtyEl ? qtyEl.value : 1);
      track('add_to_enquiry');
      toast('Added to your enquiry: ' + CAT[slug].n, CFG.listUrl, 'View list');
    } else if (t.hasAttribute('data-step')) {
      var input = $('#qty');
      if (input) input.value = Math.max(1, Math.min(99, (parseInt(input.value, 10) || 1) + parseInt(t.getAttribute('data-step'), 10)));
    } else if (t.hasAttribute('data-wa-track')) {
      track('whatsapp_click');
    }
  });

  // ---------- enquiry page ----------
  var itemsBox = $('#enq-items');
  var form = $('#enq-form');
  function waMessage(list, f) {
    var lines = ['Hello Kelly Industrial Revolution, I would like a quotation for:', ''];
    if (list.length) {
      list.forEach(function (x, i) { lines.push((i + 1) + '. ' + CAT[x.s].n + ' (qty ' + x.q + ')'); lines.push('   ' + CFG.site + CAT[x.s].u); });
    } else lines.push('(see notes)');
    lines.push('');
    if (f.name) lines.push('Name: ' + f.name);
    if (f.company) lines.push('Business: ' + f.company);
    if (f.phone) lines.push('Phone: ' + f.phone);
    if (f.location) lines.push('Delivery location: ' + f.location + (f.country ? ', ' + f.country : ''));
    if (f.businessType) lines.push('Business type: ' + f.businessType);
    if (f.timeframe) lines.push('Needed: ' + f.timeframe);
    if (f.notes) lines.push('Notes: ' + f.notes);
    return lines.join('\n');
  }
  function formValues() {
    if (!form) return {};
    var o = {};
    ['name', 'phone', 'company', 'email', 'location', 'country', 'businessType', 'timeframe', 'notes'].forEach(function (k) { o[k] = (form.elements[k].value || '').trim(); });
    return o;
  }
  function renderItems() {
    var list = readList();
    if (!list.length) {
      itemsBox.innerHTML = '<div class="empty"><h3>Your list is empty</h3><p>Browse the inventory and press Add to enquiry. You can also describe what you need in the notes and send the form without a list.</p><a class="btn" href="/shop/">Browse all equipment</a></div>';
    } else {
      itemsBox.innerHTML = list.map(function (x) {
        var p = CAT[x.s];
        return '<div class="eitem" data-slug="' + x.s + '"><a href="' + p.u + '"><img src="' + p.i + '" alt="" width="76" height="76"></a><div><h3><a href="' + p.u + '">' + esc(p.n) + '</a></h3>' +
          '<div class="ectl"><div class="qty" role="group" aria-label="Quantity for ' + esc(p.n) + '"><button type="button" data-dec aria-label="Decrease quantity">&minus;</button><output>' + x.q + '</output><button type="button" data-inc aria-label="Increase quantity">+</button></div>' +
          '<button type="button" class="linkbtn" data-remove>Remove</button></div></div></div>';
      }).join('') + '<button type="button" class="linkbtn" data-clear>Clear the list</button>';
    }
    updateWa();
  }
  function updateWa() {
    var a = $('#enq-wa');
    if (!a) return;
    var f = formValues();
    try { localStorage.setItem(FORM_KEY, JSON.stringify(f)); } catch (e) {}
    a.href = waLink(waMessage(readList(), f));
  }
  if (itemsBox && form) {
    try {
      var saved = JSON.parse(localStorage.getItem(FORM_KEY) || '{}');
      Object.keys(saved).forEach(function (k) { if (form.elements[k] && saved[k]) form.elements[k].value = saved[k]; });
    } catch (e) {}
    var setup = new URLSearchParams(location.search).get('setup');
    if (setup && !form.elements.notes.value) form.elements.notes.value = 'I would like a full equipment setup quote for ' + setup.replace(/-/g, ' ') + '.';
    renderItems();
    itemsBox.addEventListener('click', function (e) {
      var row = e.target.closest('.eitem'), list = readList();
      if (row) {
        var slug = row.getAttribute('data-slug');
        var cur = (list.filter(function (x) { return x.s === slug; })[0] || { q: 1 }).q;
        if (e.target.closest('[data-inc]')) setQty(slug, Math.min(99, cur + 1));
        else if (e.target.closest('[data-dec]')) setQty(slug, cur - 1);
        else if (e.target.closest('[data-remove]')) setQty(slug, 0);
        else return;
        renderItems();
      } else if (e.target.closest('[data-clear]')) { writeList([]); renderItems(); }
    });
    form.addEventListener('input', updateWa);
    // opening WhatsApp also records the lead (when the basics are filled in)
    $('#enq-wa').addEventListener('click', function () {
      var f = formValues();
      if (f.name && validPhone(f.phone)) {
        postLead(Object.assign({}, f, { source: 'whatsapp', items: leadItems(), page: location.pathname })).catch(function () {});
      }
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var err = $('#enq-err'), f = formValues(), list = readList();
      var msg = !f.name ? 'Please enter your name.' : !validPhone(f.phone) ? 'Please enter a phone or WhatsApp number we can reach you on.' :
        !f.location ? 'Please tell us the delivery city and state.' : !f.country ? 'Please enter the country.' : (!list.length && !f.notes) ? 'Add at least one machine to your list, or describe what you need in the notes.' : '';
      if (msg) { err.textContent = msg; err.hidden = false; return; }
      err.hidden = true;
      var btn = form.querySelector('button[type="submit"]');
      btn.disabled = true; btn.textContent = 'Sending...';
      postLead(Object.assign({}, f, { source: 'enquiry', items: leadItems(), website: form.elements.website.value, page: location.pathname })).then(function (r) {
        if (!r.ok) throw new Error((r.body && r.body.error) || 'failed');
        track('generate_lead');
        var rf = $('#enq-ref'); if (rf) rf.textContent = (r.body && r.body.ref) || '';
        writeList([]);
        form.hidden = true; itemsBox.parentNode.hidden = true;
        $('#enq-done').hidden = false;
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }).catch(function () {
        btn.disabled = false; btn.textContent = 'Send enquiry';
        err.textContent = 'We could not send that just now. Please try again, or use "Send on WhatsApp instead".';
        err.hidden = false;
      });
    });
  }
  function leadItems() { return readList().map(function (x) { return { slug: x.s, name: CAT[x.s].n, qty: x.q }; }); }

  // ---------- contact form ----------
  var cf = $('#contact-form');
  if (cf) {
    cf.addEventListener('submit', function (e) {
      e.preventDefault();
      var err = $('#contact-err'), ok = $('#contact-ok');
      var f = { name: cf.elements.name.value.trim(), phone: cf.elements.phone.value.trim(), email: cf.elements.email.value.trim(), notes: cf.elements.notes.value.trim() };
      var msg = !f.name ? 'Please enter your name.' : !validPhone(f.phone) ? 'Please enter a phone or WhatsApp number.' : !f.notes ? 'Please tell us what you are looking for.' : '';
      if (msg) { err.textContent = msg; err.hidden = false; return; }
      err.hidden = true;
      var btn = cf.querySelector('button[type="submit"]'); btn.disabled = true;
      postLead(Object.assign({}, f, { source: 'contact', website: cf.elements.website.value, page: location.pathname })).then(function (r) {
        if (!r.ok) throw new Error('failed');
        track('generate_lead'); $('#contact-ref').textContent = (r.body && r.body.ref) || ''; ok.hidden = false; cf.reset(); btn.disabled = false;
      }).catch(function () {
        btn.disabled = false; err.textContent = 'We could not send that just now. Please WhatsApp us instead.'; err.hidden = false;
      });
    });
  }

  // ---------- shop filters ----------
  var grid = $('#shop-grid');
  if (grid) {
    var cards = $$('#shop-grid > li');
    var qBox = $('#shop-q'), sortBox = $('#shop-sort');
    var checks = $$('.fck input');
    var countEl = $('#shop-count'), emptyEl = $('#shop-empty');
    var params = new URLSearchParams(location.search);
    qBox.value = params.get('q') || '';
    (params.get('cat') || '').split(',').forEach(function (c) {
      checks.forEach(function (ch) { if (ch.getAttribute('data-cat') === c) ch.checked = true; });
    });
    var mq = window.matchMedia('(min-width: 1040px)');
    var det = $('.fmob');
    if (det) det.open = mq.matches || !!(params.get('q') || params.get('cat'));
    var apply = function () {
      var terms = qBox.value.toLowerCase().split(/\s+/).filter(Boolean);
      var on = checks.filter(function (c) { return c.checked; }).map(function (c) { return c.getAttribute('data-cat'); });
      var shown = 0;
      cards.forEach(function (c) {
        var ok = (!on.length || on.indexOf(c.getAttribute('data-cat')) !== -1) && terms.every(function (t) { return c.getAttribute('data-hay').indexOf(t) !== -1; });
        c.hidden = !ok;
        if (ok) shown++;
      });
      cards.slice().sort(function (a, b) {
        return sortBox.value === 'az' ? a.getAttribute('data-name').localeCompare(b.getAttribute('data-name')) : a.getAttribute('data-order') - b.getAttribute('data-order');
      }).forEach(function (c) { grid.appendChild(c); });
      countEl.textContent = shown === 1 ? '1 machine' : shown + ' machines';
      emptyEl.hidden = shown !== 0;
      var p = new URLSearchParams();
      if (qBox.value) p.set('q', qBox.value);
      if (on.length) p.set('cat', on.join(','));
      try { history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : '')); } catch (e) {}
    };
    qBox.addEventListener('input', apply);
    sortBox.addEventListener('change', apply);
    checks.forEach(function (c) { c.addEventListener('change', apply); });
    $('#shop-reset').addEventListener('click', function () { qBox.value = ''; checks.forEach(function (c) { c.checked = false; }); apply(); });
    if (params.get('focus')) { if (det) det.open = true; qBox.focus(); }
    apply();
  }

  // ---------- category page: filters and sorting ----------
  var cg = $('#cat-grid');
  if (cg) {
    var ccards = $$('#cat-grid > li'), csort = $('#cat-sort'), cfac = $$('[data-facet]'), ccount = $('#cat-count'), cempty = $('#cat-empty'), creset = $('#cat-reset');
    var capply = function () {
      var shown = 0, active = 0;
      cfac.forEach(function (f) { if (f.value) active++; });
      ccards.forEach(function (c) {
        var ok = cfac.every(function (f) { return !f.value || c.getAttribute('data-f-' + f.getAttribute('data-facet')) === f.value; });
        c.hidden = !ok; if (ok) shown++;
      });
      ccards.slice().sort(function (a, b) {
        return csort.value === 'az' ? a.getAttribute('data-name').localeCompare(b.getAttribute('data-name')) : a.getAttribute('data-order') - b.getAttribute('data-order');
      }).forEach(function (c) { cg.appendChild(c); });
      ccount.textContent = shown === 1 ? '1 ' + ccount.getAttribute('data-one') : shown + ' ' + ccount.getAttribute('data-many');
      cempty.hidden = shown !== 0;
      creset.hidden = active === 0;
    };
    csort.addEventListener('change', capply);
    cfac.forEach(function (f) { f.addEventListener('change', capply); });
    creset.addEventListener('click', function () { cfac.forEach(function (f) { f.value = ''; }); capply(); });
  }

  // ---------- product gallery ----------
  $$('[data-thumb]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      $('#main-photo').src = a.getAttribute('href');
      var wrap = $('#main-wrap');
      wrap.className = 'pp-main ' + (a.getAttribute('data-kind') === 'studio' ? 'studio' : 'scene');
      $$('[data-thumb]').forEach(function (b) { b.setAttribute('aria-current', 'false'); });
      a.setAttribute('aria-current', 'true');
    });
  });

  paintCount();
  window.addEventListener('storage', paintCount);
})();

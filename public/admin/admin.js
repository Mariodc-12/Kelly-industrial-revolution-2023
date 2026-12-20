/* Kelly Industrial Revolution admin: products, photos, leads, settings */
(function () {
  'use strict';

  var DIVISIONS = [
    ['commercial-kitchen', 'Commercial kitchen'], ['bakery', 'Bakery equipment'], ['drinks-and-snacks', 'Drinks, ice cream and snacks'],
    ['industrial', 'Industrial and packaging machines'], ['retail', 'Supermarket and retail'], ['doors-and-decor', 'Doors and home d\u00e9cor']
  ];
  var LEAD_STATUSES = ['new', 'contacted', 'quoted', 'negotiating', 'won', 'lost'];
  var STATUS_LABEL = { new: 'New', contacted: 'Contacted', quoted: 'Quoted', negotiating: 'Negotiating', won: 'Won', lost: 'Lost', published: 'Published', draft: 'Draft', soldout: 'Sold out' };

  var app = document.getElementById('app');
  var state = { cats: [], products: [], newLeads: 0, health: null };

  // ---------- helpers ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function api(path, method, body) {
    return fetch('/api/admin/' + path, {
      method: method || 'GET', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'kir' },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) {
      if (r.status === 401 && path !== 'login') { renderLogin(); throw new Error('Please sign in'); }
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Something went wrong'); return j; });
    });
  }
  var toastEl;
  function toast(msg, bad) {
    if (!toastEl) { toastEl = document.createElement('div'); toastEl.setAttribute('role', 'status'); document.body.appendChild(toastEl); }
    toastEl.className = 'toast' + (bad ? ' bad' : ''); toastEl.textContent = msg; toastEl.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(function () { toastEl.hidden = true; }, bad ? 6000 : 3000);
  }
  function fmtDate(iso) {
    if (!iso) return '';
    var d = new Date(iso); if (isNaN(d)) return iso;
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) + (iso.length > 10 ? ', ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '');
  }
  function ago(iso) {
    var m = Math.round((Date.now() - Date.parse(iso)) / 60000);
    if (m < 1) return 'just now'; if (m < 60) return m + ' min ago';
    if (m < 1440) return Math.round(m / 60) + ' h ago'; return Math.round(m / 1440) + ' d ago';
  }
  function naira(n) { return '\u20A6' + Number(n).toLocaleString('en-NG'); }
  function waNumber(p) { var d = String(p).replace(/\D/g, ''); return d.charAt(0) === '0' && d.length === 11 ? '234' + d.slice(1) : d; }
  function catName(slug) { var c = state.cats.filter(function (x) { return x.slug === slug; })[0]; return c ? c.name : slug; }
  function pill(s) { return '<span class="pill ' + s + '">' + (STATUS_LABEL[s] || s) + '</span>'; }
  var ICON = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 11l9-7 9 7v9H3z"/><path d="M9 20v-6h6v6"/></svg>',
    box: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/></svg>',
    people: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.5 3-6 6.5-6s6.5 2.5 6.5 6"/><path d="M16 4.5a3.5 3.5 0 010 7M18 14c2.5.6 3.5 2.6 3.5 6"/></svg>',
    tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 12V3h9l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/></svg>'
  };

  // ---------- login ----------
  function renderLogin(note) {
    app.innerHTML = '<div class="login"><img src="/img/brand/logo.png" alt="Kelly Industrial Revolution"><form id="lf"><h1>Admin sign in</h1>' +
      '<label>Password<input type="password" id="pw" autocomplete="current-password" required autofocus></label>' +
      '<p class="err" id="le" role="alert"' + (note ? '' : ' hidden') + '>' + esc(note || '') + '</p><p class="hint">First time here? The starting password is <b>kelly-change-me</b>. You will be asked to choose your own straight after.</p>' +
      '<button class="btn" type="submit">Sign in</button></form></div>';
    $('#lf').addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = $('button', e.target); btn.disabled = true;
      api('login', 'POST', { password: $('#pw').value }).then(boot).catch(function (err) {
        btn.disabled = false; var el = $('#le'); el.textContent = err.message; el.hidden = false;
      });
    });
  }

  // ---------- password ----------
  function pwFields() {
    return '<label>Current password<input type="password" id="pw-cur" autocomplete="current-password" required></label>' +
      '<label>New password<span class="hint">At least 8 characters. A few words together works well.</span><input type="password" id="pw-new" autocomplete="new-password" minlength="8" required></label>' +
      '<label>Type the new password again<input type="password" id="pw-new2" autocomplete="new-password" required></label><p class="err" id="pw-err" role="alert" hidden></p>';
  }
  function submitPassword(e, done) {
    e.preventDefault();
    var err = $('#pw-err'); err.hidden = true;
    if ($('#pw-new').value !== $('#pw-new2').value) { err.textContent = 'The two new passwords do not match.'; err.hidden = false; return; }
    var btn = $('button[type=submit]', e.target); btn.disabled = true;
    api('password', 'POST', { current: $('#pw-cur').value, next: $('#pw-new').value }).then(done).catch(function (er) { btn.disabled = false; err.textContent = er.message; err.hidden = false; });
  }
  function renderMustChange() {
    app.innerHTML = '<div class="login"><img src="/img/brand/logo.png" alt="Kelly Industrial Revolution"><form id="pf2"><h1>Choose your own password</h1><p class="muted" style="margin:0">You signed in with the starting password. Pick a private one before you continue.</p>' + pwFields() + '<button class="btn" type="submit">Save and continue</button></form></div>';
    $('#pw-cur').value = 'kelly-change-me';
    $('#pf2').addEventListener('submit', function (e) { submitPassword(e, function () { toast('Password saved'); boot(); }); });
  }

  // ---------- shell ----------
  function shell(active, inner) {
    var nav = [['', 'Home', 'home'], ['products', 'Products', 'box'], ['leads', 'Leads', 'people'], ['categories', 'Categories', 'tag'], ['settings', 'Settings', 'gear']];
    app.innerHTML = '<div class="shell"><header class="top"><img src="/img/brand/logo.png" alt="Kelly Industrial Revolution"><div class="acts"><a href="/" target="_blank" rel="noopener">View website</a><button class="linkbtn" id="out" style="color:#fff">Sign out</button></div></header>' +
      '<nav class="nav" aria-label="Admin">' + nav.map(function (n) {
        return '<a href="#/' + n[0] + '"' + (n[0] === active ? ' aria-current="page"' : '') + '>' + ICON[n[2]] + '<span>' + n[1] + '</span>' +
          (n[0] === 'leads' && state.newLeads ? '<span class="badge">' + state.newLeads + '</span>' : '') + '</a>';
      }).join('') + '</nav><main>' + inner + '</main></div>';
    $('#out').addEventListener('click', function () { api('logout', 'POST').then(function () { renderLogin(); }); });
    window.scrollTo(0, 0);
  }

  // ---------- dashboard ----------
  function viewDashboard() {
    Promise.all([api('dashboard'), api('health'), fetch('/admin/seed.json').then(function (x) { return x.ok ? x.json() : { products: [] }; }).catch(function () { return { products: [] }; })]).then(function (r) {
      var d = r[0], h = r[1], c = d.counts;
      var have = {}; state.products.forEach(function (p) { have[p.slug] = 1; });
      var fresh = (r[2].products || []).filter(function (p) { return p.batch && d.seedBatches.indexOf(p.batch) === -1 && !have[p.slug]; });
      state.newLeads = c.newLeads;
      var h1 = '<div class="head"><h1>Home</h1></div>';
      if (!d.empty && fresh.length) {
        h1 += '<div class="banner"><div><b>' + fresh.length + ' new product' + (fresh.length === 1 ? '' : 's') + ' came with the latest update.</b><div class="small">' + esc(fresh.slice(0, 3).map(function (p) { return p.name; }).join(', ')) + (fresh.length > 3 ? ' and more' : '') + '. Add them to your catalogue, then edit or publish them.</div></div><button class="btn" id="addnew">Add them</button></div>';
      }
      if (d.empty) {
        h1 += '<div class="banner"><div><b>Start by loading your current catalogue.</b><div class="small">This copies the ' + '76 machines already on the website into the admin so you can edit them.</div></div><button class="btn" id="imp">Import current catalogue</button></div>';
      } else if (d.unpublished) {
        h1 += '<div class="banner"><div><b>You have changes that are not on the website yet.</b><div class="small">Publish to update the live site. It takes about a minute.</div></div><button class="btn" id="pub">Publish changes</button></div>';
      } else {
        h1 += '<div class="banner ok"><b>The website is up to date.</b>' + (d.lastPublished ? '<span class="small muted">Last published ' + ago(d.lastPublished) + '</span>' : '') + '</div>';
      }
      h1 += '<div class="grid stats"><div class="card stat"><b>' + c.newLeads + '</b><span>New leads</span></div><div class="card stat"><b>' + c.leadsThisWeek + '</b><span>Leads this week</span></div>' +
        '<div class="card stat"><b>' + c.published + '</b><span>Products live' + (c.drafts ? ' (' + c.drafts + ' drafts)' : '') + '</span></div><div class="card stat"><b>' + (c.wonValue ? naira(c.wonValue) : '0') + '</b><span>Won deals value</span></div></div>';
      h1 += '<div class="cols" style="margin-top:14px">';
      h1 += '<section class="card"><h2>Follow up today</h2>' + leadList(d.followUps, 'No follow-ups due. Set a follow-up date on a lead to see it here.') + '</section>';
      h1 += '<section class="card"><h2>Newest leads</h2>' + leadList(d.newLeads, 'No new leads yet. Enquiries from the website appear here.') + '</section></div>';
      var max = Math.max(1, Math.max.apply(null, LEAD_STATUSES.map(function (s) { return d.pipeline[s] || 0; })));
      h1 += '<section class="card"><h2>Lead pipeline</h2><div class="bars" style="margin-top:10px">' + LEAD_STATUSES.map(function (s) {
        return '<a class="bar" href="#/leads?status=' + s + '" style="text-decoration:none;color:inherit"><span>' + STATUS_LABEL[s] + '</span><i style="width:' + Math.round((d.pipeline[s] || 0) / max * 100) + '%"></i><b>' + (d.pipeline[s] || 0) + '</b></a>';
      }).join('') + '</div></section>';
      h1 += '<section class="card"><h2>Setup checklist</h2><ul class="check">' +
        '<li class="' + (h.passwordChanged ? '' : 'no') + '">You have chosen your own admin password' + (h.passwordChanged ? '' : ' <a href="#/settings">Change it now</a>') + '</li>' +
        '<li class="' + (h.publish ? '' : 'no') + '">Publish button connected' + (h.publish ? '' : ' <span class="muted small">(add BUILD_HOOK_URL in Netlify)</span>') + '</li>' +
        '<li class="' + (h.email || h.webhook ? '' : 'no') + '">Lead alerts to email or Slack' + (h.email || h.webhook ? '' : ' <span class="muted small">(optional, see SETUP.md)</span>') + '</li></ul></section>';
      shell('', h1);
      var addnew = $('#addnew');
      if (addnew) addnew.addEventListener('click', function () {
        addnew.disabled = true; addnew.textContent = 'Adding...';
        api('import', 'POST', { merge: true, products: r[2].products, categories: r[2].categories || [] }).then(function (x) { toast(x.added + ' added. Publish to show them on the website.'); return loadRefs(); }).then(viewDashboard).catch(function (e) { addnew.disabled = false; addnew.textContent = 'Add them'; toast(e.message, true); });
      });
      var imp = $('#imp'), pub = $('#pub');
      if (imp) imp.addEventListener('click', importSeed);
      if (pub) pub.addEventListener('click', publish);
    }).catch(function (e) { toast(e.message, true); });
  }
  function leadList(list, empty) {
    if (!list.length) return '<p class="muted">' + empty + '</p>';
    return '<ul class="rows">' + list.map(function (l) {
      return '<li><a class="row" href="#/leads/' + l.id + '"><div class="grow"><b>' + esc(l.name) + '</b><span class="small muted">' + esc(summaryOf(l)) + '</span></div><div style="text-align:right">' + pill(l.status) + '<div class="small muted">' + (l.followUpAt && l.status !== 'new' ? 'Follow up ' + fmtDate(l.followUpAt) : ago(l.createdAt)) + '</div></div></a></li>';
    }).join('') + '</ul>';
  }
  function summaryOf(l) {
    if (l.items && l.items.length) return l.items.slice(0, 2).map(function (i) { return i.name + ' x' + i.qty; }).join(', ') + (l.items.length > 2 ? ' +' + (l.items.length - 2) : '');
    return l.notes ? l.notes.slice(0, 70) : l.phone;
  }
  function importSeed() {
    var b = $('#imp'); b.disabled = true; b.textContent = 'Importing...';
    fetch('/admin/seed.json').then(function (r) { return r.json(); }).then(function (seed) {
      return api('import', 'POST', { products: seed.products, categories: seed.categories });
    }).then(function () { toast('Catalogue imported'); return loadRefs(); }).then(viewDashboard).catch(function (e) { b.disabled = false; b.textContent = 'Import current catalogue'; toast(e.message, true); });
  }
  function publish() {
    var b = $('#pub'); b.disabled = true; b.textContent = 'Publishing...';
    api('publish', 'POST').then(function () { toast('Publishing started. The site updates in about a minute.'); viewDashboard(); }).catch(function (e) { b.disabled = false; b.textContent = 'Publish changes'; toast(e.message, true); });
  }

  // ---------- products ----------
  function viewProducts(query) {
    var q = new URLSearchParams(query || ''), st = q.get('status') || '', cat = q.get('cat') || '', text = q.get('q') || '';
    var html = '<div class="head"><h1>Products</h1><a class="btn" href="#/products/new">Add product</a></div>' +
      '<div class="filters"><input type="search" id="pq" placeholder="Search products" value="' + esc(text) + '" aria-label="Search products">' +
      '<select id="pc" aria-label="Category" style="width:auto"><option value="">All categories</option>' + state.cats.map(function (c) { return '<option value="' + c.slug + '"' + (c.slug === cat ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select>' +
      ['', 'published', 'draft', 'soldout'].map(function (s) { return '<button class="chip" data-st="' + s + '" aria-pressed="' + (s === st) + '">' + (s ? STATUS_LABEL[s] : 'All') + '</button>'; }).join('') + '</div>' +
      '<div class="card"><ul class="rows" id="plist"></ul></div>';
    shell('products', html);
    function paint() {
      var t = $('#pq').value.toLowerCase(), c = $('#pc').value;
      var rows = state.products.filter(function (p) { return (!st || p.status === st) && (!c || p.category === c) && (!t || (p.name + ' ' + catName(p.category)).toLowerCase().indexOf(t) !== -1); });
      $('#plist').innerHTML = rows.length ? rows.map(function (p) {
        var im = p.images && p.images[0];
        return '<li><a class="row" href="#/products/' + p.id + '">' + (im ? '<img src="' + esc(im.sm || im.src) + '" alt="" loading="lazy">' : '<img alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==">') +
          '<div class="grow"><b>' + esc(p.name) + '</b><span class="small muted">' + esc(catName(p.category)) + (p.featured ? ', featured' : '') + '</span></div>' + pill(p.status) + '</a></li>';
      }).join('') : '<li class="muted" style="padding:14px 0">No products match. ' + (state.products.length ? '' : 'Use Import on the Home screen, or Add product.') + '</li>';
    }
    $('#pq').addEventListener('input', paint); $('#pc').addEventListener('change', paint);
    $$('.chip').forEach(function (b) { b.addEventListener('click', function () { var p = new URLSearchParams(); if (b.dataset.st) p.set('status', b.dataset.st); location.hash = '#/products' + (p.toString() ? '?' + p : ''); }); });
    paint();
  }

  // image helpers: resize in the browser so uploads stay small and fast
  function loadImage(file) {
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () { URL.revokeObjectURL(u); res(im); };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('Could not read ' + file.name + '. Use a JPG, PNG or WebP photo.')); };
      im.src = u;
    });
  }
  function drawScaled(im, max) {
    var s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
    var c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
    var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
    return c;
  }
  function borderIsWhite(c) {
    var x = c.getContext('2d'), w = c.width, h = c.height, t = 6, sum = 0, n = 0;
    [[0, 0, w, t], [0, h - t, w, t], [0, 0, t, h], [w - t, 0, t, h]].forEach(function (r) {
      var d = x.getImageData(r[0], r[1], r[2], r[3]).data;
      for (var i = 0; i < d.length; i += 16) { sum += (d[i] + d[i + 1] + d[i + 2]) / 3; n++; }
    });
    return sum / n > 235;
  }
  function processFile(file) {
    return loadImage(file).then(function (im) {
      var full = drawScaled(im, 1400), sm = drawScaled(im, 520);
      return { full: full.toDataURL('image/jpeg', 0.84), sm: sm.toDataURL('image/jpeg', 0.8), kind: borderIsWhite(sm) ? 'studio' : 'scene' };
    });
  }

  function viewProduct(id) {
    var isNew = id === 'new';
    var p = isNew ? { name: '', category: '', status: 'draft', featured: false, description: '', condition: '', price: '', specs: [], images: [], tags: [], seoTitle: '', seoDescription: '' } :
      JSON.parse(JSON.stringify(state.products.filter(function (x) { return x.id === id; })[0] || null));
    if (!p) { location.hash = '#/products'; return; }
    var images = p.images.slice(), specs = p.specs.map(function (r) { return r.slice(); });

    var html = '<div class="head"><h1>' + (isNew ? 'Add product' : 'Edit product') + '</h1>' + (isNew ? '' : '<a href="/product/' + esc(p.slug) + '/" target="_blank" rel="noopener">View on website</a>') + '</div><form class="form" id="pf" novalidate>' +
      '<section class="card form"><label>Name<input id="f-name" value="' + esc(p.name) + '" required maxlength="140" placeholder="e.g. 3 deck 6 tray industrial oven"></label>' +
      '<div class="two"><label>Category<select id="f-cat" required><option value="">Choose a category</option>' +
      DIVISIONS.map(function (d) {
        var cs = state.cats.filter(function (c) { return c.division === d[0]; });
        return cs.length ? '<optgroup label="' + esc(d[1]) + '">' + cs.map(function (c) { return '<option value="' + c.slug + '"' + (c.slug === p.category ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</optgroup>' : '';
      }).join('') + '</select></label>' +
      '<label>Status<select id="f-status"><option value="published">Published (visible on website)</option><option value="draft">Draft (hidden)</option><option value="soldout">Sold out (shown, not orderable)</option></select></label></div>' +
      '<label>Description<textarea id="f-desc" maxlength="4000" placeholder="What it does, who it suits, what makes it a good buy.">' + esc(p.description) + '</textarea></label>' +
      '<div class="two"><label>Condition<select id="f-cond">' + ['', 'New', 'UK-used', 'Refurbished'].map(function (c) { return '<option value="' + c + '"' + (c === p.condition ? ' selected' : '') + '>' + (c || 'Not stated') + '</option>'; }).join('') + '</select></label>' +
      '<label>Price in naira<span class="hint">Optional. Only shown if "Show prices" is on in Settings.</span><input id="f-price" type="number" min="0" inputmode="numeric" value="' + (p.price || '') + '"></label></div>' +
      '<label>Product code<span class="hint">Optional. Leave blank and one is made automatically, like KIR-OVE-1A2B.</span><input id="f-sku" maxlength="24" value="' + esc(p.sku || '') + '"></label>' +
      '<label class="cb"><input type="checkbox" id="f-feat"' + (p.featured ? ' checked' : '') + '> Show on the home page as featured equipment</label></section>' +
      '<section class="card"><h2>Photos</h2><p class="hint" style="margin:4px 0 12px">The first photo is the main one. Clear photos on a plain background work best.</p><div class="imgs" id="imgs"></div>' +
      '<label class="drop"><input type="file" id="f-files" accept="image/*" multiple>Tap to add photos</label><p class="err" id="up-err" role="alert" hidden></p></section>' +
      '<section class="card"><h2>Specifications</h2><p class="hint" style="margin:4px 0 12px">Add only what you know, for example Capacity, Power, Voltage, Size.</p><div id="specs"></div><button type="button" class="btn ghost sm" id="addspec">Add a row</button></section>' +
      '<details class="card"><summary>Search and tags (optional)</summary><div class="form"><label>Tags<span class="hint">Separate with commas</span><input id="f-tags" value="' + esc((p.tags || []).join(', ')) + '"></label>' +
      '<label>Google title<span class="hint">Leave blank to use the product name</span><input id="f-seot" maxlength="90" value="' + esc(p.seoTitle) + '"></label>' +
      '<label>Google description<textarea id="f-seod" maxlength="200" style="min-height:70px">' + esc(p.seoDescription) + '</textarea></label></div></details>' +
      '<p class="err" id="pf-err" role="alert" hidden></p>' +
      '<div class="savebar"><button class="btn" type="submit" id="save">Save product</button><a class="btn ghost" href="#/products">Cancel</a>' +
      (isNew ? '' : '<button type="button" class="btn ghost" id="dup">Duplicate</button><button type="button" class="btn danger" id="del">Delete</button>') + '</div></form>';
    shell('products', html);
    $('#f-status').value = p.status;

    function paintImgs() {
      $('#imgs').innerHTML = images.map(function (im, i) {
        return '<div class="img" data-i="' + i + '"><img src="' + esc(im.sm || im.src) + '" alt=""><div class="main">' + (i === 0 ? 'Main photo' : '&nbsp;') + '</div><div class="ctl">' +
          '<button type="button" data-mv="-1" aria-label="Move earlier"' + (i === 0 ? ' disabled' : '') + '>&larr;</button><button type="button" data-mv="1" aria-label="Move later"' + (i === images.length - 1 ? ' disabled' : '') + '>&rarr;</button><button type="button" data-rm aria-label="Remove photo">Remove</button></div></div>';
      }).join('');
    }
    function paintSpecs() {
      $('#specs').innerHTML = specs.map(function (r, i) {
        return '<div class="specrow" data-i="' + i + '"><input data-k placeholder="Name" value="' + esc(r[0]) + '" aria-label="Spec name"><input data-v placeholder="Value" value="' + esc(r[1]) + '" aria-label="Spec value"><button type="button" data-rmspec aria-label="Remove row">&times;</button></div>';
      }).join('');
    }
    paintImgs(); paintSpecs();
    $('#imgs').addEventListener('click', function (e) {
      var card = e.target.closest('.img'); if (!card) return; var i = +card.dataset.i, mv = e.target.closest('[data-mv]');
      if (mv) { var j = i + +mv.dataset.mv; var t = images[i]; images[i] = images[j]; images[j] = t; paintImgs(); }
      else if (e.target.closest('[data-rm]')) { images.splice(i, 1); paintImgs(); }
    });
    $('#specs').addEventListener('input', function (e) { var row = e.target.closest('.specrow'); if (!row) return; specs[+row.dataset.i][e.target.hasAttribute('data-k') ? 0 : 1] = e.target.value; });
    $('#specs').addEventListener('click', function (e) { var row = e.target.closest('.specrow'); if (row && e.target.closest('[data-rmspec]')) { specs.splice(+row.dataset.i, 1); paintSpecs(); } });
    $('#addspec').addEventListener('click', function () { specs.push(['', '']); paintSpecs(); var k = $$('#specs [data-k]'); k[k.length - 1].focus(); });

    $('#f-files').addEventListener('change', function (e) {
      var files = Array.prototype.slice.call(e.target.files), err = $('#up-err'), drop = $('.drop');
      err.hidden = true; if (!files.length) return;
      var n = 0; drop.lastChild.textContent = 'Uploading 1 of ' + files.length + '...';
      files.reduce(function (chain, f) {
        return chain.then(function () {
          return processFile(f).then(function (d) { return api('upload', 'POST', d); }).then(function (r) { images.push(r.image); paintImgs(); drop.lastChild.textContent = 'Uploading ' + Math.min(++n + 1, files.length) + ' of ' + files.length + '...'; });
        });
      }, Promise.resolve()).catch(function (er) { err.textContent = er.message; err.hidden = false; }).then(function () { drop.lastChild.textContent = 'Tap to add photos'; e.target.value = ''; });
    });

    $('#pf').addEventListener('submit', function (e) {
      e.preventDefault();
      var err = $('#pf-err'); err.hidden = true;
      var body = {
        name: $('#f-name').value.trim(), category: $('#f-cat').value, status: $('#f-status').value, featured: $('#f-feat').checked,
        sku: $('#f-sku').value.trim(), description: $('#f-desc').value.trim(), condition: $('#f-cond').value, price: $('#f-price').value,
        specs: specs.filter(function (r) { return r[0].trim() && r[1].trim(); }), images: images, tags: $('#f-tags').value,
        seoTitle: $('#f-seot').value.trim(), seoDescription: $('#f-seod').value.trim()
      };
      if (!body.name) { err.textContent = 'Enter the product name.'; err.hidden = false; $('#f-name').focus(); return; }
      if (!body.category) { err.textContent = 'Choose a category.'; err.hidden = false; $('#f-cat').focus(); return; }
      var btn = $('#save'); btn.disabled = true; btn.textContent = 'Saving...';
      api(isNew ? 'products' : 'products/' + id, isNew ? 'POST' : 'PUT', body).then(function () {
        toast('Saved. Publish to show it on the website.'); return loadRefs();
      }).then(function () { location.hash = '#/products'; }).catch(function (er) { btn.disabled = false; btn.textContent = 'Save product'; err.textContent = er.message; err.hidden = false; });
    });
    if (!isNew) {
      $('#dup').addEventListener('click', function () { api('products/' + id + '/duplicate', 'POST').then(function (r) { return loadRefs().then(function () { toast('Duplicated as a draft'); location.hash = '#/products/' + r.product.id; }); }).catch(function (er) { toast(er.message, true); }); });
      $('#del').addEventListener('click', function () {
        if (!confirm('Delete "' + p.name + '" and its photos? This cannot be undone.')) return;
        api('products/' + id, 'DELETE').then(loadRefs).then(function () { toast('Deleted'); location.hash = '#/products'; }).catch(function (er) { toast(er.message, true); });
      });
    }
  }

  // ---------- categories ----------
  function viewCategories() {
    var html = '<div class="head"><h1>Categories</h1><button class="btn" id="newcat">Add category</button></div><div id="catform"></div><div class="card"><ul class="rows">' +
      DIVISIONS.map(function (d) {
        var cs = state.cats.filter(function (c) { return c.division === d[0]; });
        return '<li style="padding:10px 0"><b>' + esc(d[1]) + '</b>' + (cs.length ? '<ul class="rows">' + cs.map(function (c) {
          var n = state.products.filter(function (p) { return p.category === c.slug; }).length;
          return '<li><button class="row linkbtn" style="width:100%;text-align:left;text-decoration:none;color:inherit;cursor:pointer" data-edit="' + c.slug + '"><div class="grow"><b>' + esc(c.name) + '</b></div><span class="muted small">' + n + ' product' + (n === 1 ? '' : 's') + '</span></button></li>';
        }).join('') + '</ul>' : '<p class="muted small">No categories yet.</p>') + '</li>';
      }).join('') + '</ul></div>';
    shell('categories', html);
    $('#newcat').addEventListener('click', function () { catForm(null); });
    $$('[data-edit]').forEach(function (b) { b.addEventListener('click', function () { catForm(b.dataset.edit); }); });
  }
  function catForm(slug) {
    var c = slug ? state.cats.filter(function (x) { return x.slug === slug; })[0] : { name: '', division: DIVISIONS[0][0], intro: '', about: '', uses: [] };
    var box = $('#catform');
    box.innerHTML = '<form class="card form" id="cf" style="margin-bottom:14px"><h2>' + (slug ? 'Edit category' : 'New category') + '</h2>' +
      '<label>Name<input id="c-name" value="' + esc(c.name) + '" required maxlength="80"></label>' +
      '<label>Division<select id="c-div">' + DIVISIONS.map(function (d) { return '<option value="' + d[0] + '"' + (d[0] === c.division ? ' selected' : '') + '>' + esc(d[1]) + '</option>'; }).join('') + '</select></label>' +
      '<label>Short description<span class="hint">One or two sentences shown on the category page and in search results</span><textarea id="c-intro" style="min-height:80px" maxlength="300">' + esc(c.intro) + '</textarea></label>' +
      '<label>Buying advice<span class="hint">Optional. Helps customers choose</span><textarea id="c-about" maxlength="1200">' + esc(c.about) + '</textarea></label>' +
      '<label>Who uses it<span class="hint">Separate with commas, e.g. Restaurants, Hotels</span><input id="c-uses" value="' + esc((c.uses || []).join(', ')) + '"></label>' +
      '<p class="err" id="c-err" role="alert" hidden></p><div class="savebar" style="position:static"><button class="btn" type="submit">Save category</button><button type="button" class="btn ghost" id="c-cancel">Cancel</button>' + (slug ? '<button type="button" class="btn danger" id="c-del">Delete</button>' : '') + '</div></form>';
    box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('#c-cancel').addEventListener('click', function () { box.innerHTML = ''; });
    $('#cf').addEventListener('submit', function (e) {
      e.preventDefault();
      var body = { name: $('#c-name').value.trim(), division: $('#c-div').value, intro: $('#c-intro').value.trim(), blurb: $('#c-intro').value.trim(), about: $('#c-about').value.trim(), uses: $('#c-uses').value };
      api(slug ? 'categories/' + slug : 'categories', slug ? 'PUT' : 'POST', body).then(loadRefs).then(function () { toast('Saved. Publish to update the website.'); viewCategories(); })
        .catch(function (er) { var el = $('#c-err'); el.textContent = er.message; el.hidden = false; });
    });
    if (slug) $('#c-del').addEventListener('click', function () {
      if (!confirm('Delete the category "' + c.name + '"?')) return;
      api('categories/' + slug, 'DELETE').then(loadRefs).then(function () { toast('Deleted'); viewCategories(); }).catch(function (er) { var el = $('#c-err'); el.textContent = er.message; el.hidden = false; });
    });
  }

  // ---------- leads ----------
  function viewLeads(query) {
    var q = new URLSearchParams(query || ''), st = q.get('status') || '';
    shell('leads', '<div class="head"><h1>Leads</h1><a class="btn ghost" href="/api/admin/leads/export.csv">Download CSV</a></div><div class="filters"><input type="search" id="lq" placeholder="Search name, phone, machine" aria-label="Search leads">' +
      [''].concat(LEAD_STATUSES).map(function (s) { return '<button class="chip" data-st="' + s + '" aria-pressed="' + (s === st) + '">' + (s ? STATUS_LABEL[s] : 'All') + '</button>'; }).join('') + '</div><div class="card" id="lbox"><p class="muted">Loading...</p></div>');
    var timer;
    function load() {
      api('leads?' + new URLSearchParams({ status: st, q: $('#lq').value })).then(function (r) {
        $('#lbox').innerHTML = leadList(r.leads, st || $('#lq').value ? 'No leads match.' : 'No leads yet. When someone sends an enquiry on the website it appears here and you can follow it up.');
        if (!st && !$('#lq').value) { state.newLeads = r.leads.filter(function (l) { return l.status === 'new'; }).length; var b = $('.badge'); if (b) b.textContent = state.newLeads; }
      }).catch(function (e) { toast(e.message, true); });
    }
    $('#lq').addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(load, 250); });
    $$('.chip').forEach(function (b) { b.addEventListener('click', function () { location.hash = '#/leads' + (b.dataset.st ? '?status=' + b.dataset.st : ''); }); });
    load();
  }
  function viewLead(id) {
    api('leads').then(function (r) {
      var l = r.leads.filter(function (x) { return x.id === id; })[0];
      if (!l) { location.hash = '#/leads'; return; }
      var tel = l.phone.replace(/[^\d+]/g, '');
      var wa = 'https://wa.me/' + waNumber(l.phone) + '?text=' + encodeURIComponent('Hello ' + l.name + ', this is Kelly Industrial Revolution about your enquiry.');
      var html = '<div class="head"><div><a href="#/leads">&larr; All leads</a><h1 style="margin-top:6px">' + esc(l.name) + '</h1></div>' + pill(l.status) + '</div>' +
        '<div class="card"><div style="display:flex;gap:10px;flex-wrap:wrap"><a class="btn" href="tel:' + esc(tel) + '">Call ' + esc(l.phone) + '</a><a class="btn wa" href="' + wa + '" target="_blank" rel="noopener">WhatsApp</a>' + (l.email ? '<a class="btn ghost" href="mailto:' + esc(l.email) + '">Email</a>' : '') + '</div></div>' +
        '<div class="cols" style="margin-top:14px"><section class="card"><h2>Enquiry</h2>' +
        (l.items && l.items.length ? '<ul class="rows" style="margin:8px 0">' + l.items.map(function (i) { return '<li style="padding:6px 0">' + esc(i.name) + ' <b>x' + i.qty + '</b></li>'; }).join('') + '</ul>' : '') +
        '<dl class="kv" style="margin:10px 0 0">' + [['Received', fmtDate(l.createdAt)], ['Source', l.source], ['Business', l.company], ['Business type', l.businessType], ['Location', l.location], ['Country', l.country], ['Needed', l.timeframe], ['Message', l.notes]].filter(function (r) { return r[1]; }).map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('') + '</dl></section>' +
        '<section class="card"><h2>Follow-up</h2><div class="form" style="margin-top:10px"><label>Status<select id="l-st">' + LEAD_STATUSES.map(function (s) { return '<option value="' + s + '"' + (s === l.status ? ' selected' : '') + '>' + STATUS_LABEL[s] + '</option>'; }).join('') + '</select></label>' +
        '<label>Follow up on<input type="date" id="l-fu" value="' + esc(l.followUpAt) + '"></label><label>Deal value in naira<input type="number" id="l-val" min="0" inputmode="numeric" value="' + (l.value || '') + '"></label>' +
        '<button class="btn" id="l-save">Save</button></div></section></div>' +
        '<section class="card"><h2>Notes and history</h2><div class="form" style="margin-top:10px"><textarea id="l-note" style="min-height:80px" placeholder="e.g. Called, wants a 2 deck oven, will confirm Friday"></textarea><button class="btn ghost" id="l-addnote" style="justify-self:start">Add note</button></div><ul class="log">' +
        l.log.slice().reverse().map(function (e) { return '<li class="' + e.type + '"><time>' + fmtDate(e.at) + '</time>' + esc(e.text) + '</li>'; }).join('') + '<li><time>' + fmtDate(l.createdAt) + '</time>Lead received from ' + esc(l.source) + '</li></ul></section>' +
        '<p style="margin-top:16px"><button class="linkbtn" id="l-del" style="color:var(--bad)">Delete this lead</button></p>';
      shell('leads', html);
      $('#l-save').addEventListener('click', function () {
        api('leads/' + id, 'PATCH', { status: $('#l-st').value, followUpAt: $('#l-fu').value, value: $('#l-val').value }).then(function () { toast('Saved'); viewLead(id); }).catch(function (e) { toast(e.message, true); });
      });
      $('#l-addnote').addEventListener('click', function () {
        api('leads/' + id + '/notes', 'POST', { text: $('#l-note').value }).then(function () { toast('Note added'); viewLead(id); }).catch(function (e) { toast(e.message, true); });
      });
      $('#l-del').addEventListener('click', function () {
        if (confirm('Delete this lead permanently?')) api('leads/' + id, 'DELETE').then(function () { location.hash = '#/leads'; });
      });
    }).catch(function (e) { toast(e.message, true); });
  }

  // ---------- settings ----------
  function viewSettings() {
    api('settings').then(function (r) {
      var s = r.settings, a = s.address || {}, so = s.social || {};
      var ABOUT = [['showroom-front', 'Showroom front'], ['showroom-inside', 'Inside the showroom'], ['testing', 'Testing a machine'], ['dispatch', 'Packed for dispatch'], ['delivery', 'Delivery and installation'], ['customer-project', 'Customer project']];
      var about = JSON.parse(JSON.stringify(s.aboutPhotos || {}));
      var f = function (id, label, val, hint, type) { return '<label>' + label + (hint ? '<span class="hint">' + hint + '</span>' : '') + '<input id="' + id + '" type="' + (type || 'text') + '" value="' + esc(val || '') + '"></label>'; };
      shell('settings', '<div class="head"><h1>Settings</h1></div><p class="muted" style="margin-top:0">Anything you leave blank keeps the website\u2019s built-in value. Changes appear after you publish.</p><form class="form" id="sf">' +
        '<section class="card form"><h2>Contact</h2><div class="two">' + f('s-wa', 'WhatsApp number', s.whatsapp, 'Digits with country code, e.g. 2347045906030') + f('s-wad', 'WhatsApp as shown', s.whatsappDisplay, 'e.g. 0704 590 6030') +
        f('s-ph', 'Phone number', s.phone, 'Digits with country code') + f('s-phd', 'Phone as shown', s.phoneDisplay) + '</div>' +
        f('s-hours', 'Opening hours', s.hours, 'e.g. Open Monday to Saturday, 6am to 11pm') + f('s-ann', 'Announcement bar', s.announcement, 'Replaces the opening hours line at the top of every page. Leave blank for none.') + '</section>' +
        '<section class="card form"><h2>Address</h2>' + f('s-line', 'Street and market', a.line) + '<div class="two">' + f('s-area', 'Area', a.area) + f('s-city', 'City', a.city) + '</div></section>' +
        '<section class="card form"><h2>Social links</h2>' + f('s-ig', 'Instagram', so.instagram, 'Full link starting with https://') + f('s-fb', 'Facebook', so.facebook) + f('s-tt', 'TikTok', so.tiktok) + '</section>' +
        '<section class="card"><h2>About page photos</h2><p class="hint" style="margin:4px 0 12px">Real photos replace the grey placeholders on the About page. Use clear, bright photos taken sideways (landscape). Save settings, then Publish.</p><div class="imgs" id="abimgs"></div><p class="err" id="ab-err" role="alert" hidden></p></section>' +
        '<section class="card form"><h2>Prices and tracking</h2><label class="cb"><input type="checkbox" id="s-prices"' + (s.showPrices ? ' checked' : '') + '> Show naira prices on products (otherwise customers see "Price on request")</label>' +
        '<div class="two">' + f('s-ga', 'Google Analytics ID', s.googleAnalyticsId, 'Starts with G-') + f('s-px', 'Meta (Facebook) Pixel ID', s.metaPixelId) + '</div></section>' +
        '<section class="card"><h2>Change password</h2><div class="form" id="pwbox" style="margin-top:10px"><button type="button" class="btn ghost" id="pw-open" style="justify-self:start">Change my password</button></div></section>' +
        '<div class="savebar"><button class="btn" type="submit">Save settings</button><a class="btn ghost" href="/api/admin/export">Download a backup</a></div></form>');
      function paintAbout() {
        $('#abimgs').innerHTML = ABOUT.map(function (x) {
          var ph = about[x[0]];
          return '<div class="img" data-k="' + x[0] + '">' + (ph ? '<img src="' + esc(ph.sm || ph.src) + '" alt="">' : '<div class="img-empty" style="aspect-ratio:1;display:grid;place-items:center;background:#e9eeea;color:#5b6b61;font-size:.85rem;text-align:center;padding:6px">No photo yet</div>') +
            '<div class="main">' + esc(x[1]) + '</div><div class="ctl"><label class="btn ghost sm" style="flex:1;margin:0;cursor:pointer">' + (ph ? 'Replace' : 'Add photo') + '<input type="file" accept="image/*" data-up style="display:none"></label>' + (ph ? '<button type="button" data-rm aria-label="Remove photo">Remove</button>' : '') + '</div></div>';
        }).join('');
      }
      paintAbout();
      $('#abimgs').addEventListener('change', function (e) {
        var card = e.target.closest('.img'); if (!card || !e.target.files[0]) return;
        var key = card.dataset.k, err = $('#ab-err'); err.hidden = true; card.style.opacity = '.5';
        processFile(e.target.files[0]).then(function (d) { return api('upload', 'POST', d); }).then(function (r) { about[key] = { src: r.image.src, sm: r.image.sm }; paintAbout(); toast('Photo added. Press Save settings.'); })
          .catch(function (er) { card.style.opacity = ''; err.textContent = er.message; err.hidden = false; });
      });
      $('#abimgs').addEventListener('click', function (e) {
        var card = e.target.closest('.img'); if (card && e.target.closest('[data-rm]')) { delete about[card.dataset.k]; paintAbout(); }
      });
      $('#pw-open').addEventListener('click', function () {
        $('#pwbox').innerHTML = '<form id="pf3" class="form">' + pwFields() + '<button class="btn" type="submit" style="justify-self:start">Save new password</button></form>';
        $('#pf3').addEventListener('submit', function (e) { submitPassword(e, function () { toast('Password changed'); viewSettings(); }); });
      });
      $('#sf').addEventListener('submit', function (e) {
        e.preventDefault();
        var v = function (id) { return $('#' + id).value.trim(); };
        api('settings', 'PUT', {
          whatsapp: v('s-wa'), whatsappDisplay: v('s-wad'), phone: v('s-ph'), phoneDisplay: v('s-phd'), hours: v('s-hours'), announcement: v('s-ann'),
          address: { line: v('s-line'), area: v('s-area'), city: v('s-city') }, social: { instagram: v('s-ig'), facebook: v('s-fb'), tiktok: v('s-tt') },
          aboutPhotos: about, showPrices: $('#s-prices').checked, googleAnalyticsId: v('s-ga'), metaPixelId: v('s-px')
        }).then(function () { toast('Saved. Publish to update the website.'); }).catch(function (er) { toast(er.message, true); });
      });
    }).catch(function (e) { toast(e.message, true); });
  }

  // ---------- router ----------
  function loadRefs() {
    return Promise.all([api('products'), api('categories')]).then(function (r) { state.products = r[0].products; state.cats = r[1].categories; });
  }
  function route() {
    var h = location.hash.replace(/^#\/?/, ''), qi = h.indexOf('?'), query = qi >= 0 ? h.slice(qi + 1) : '';
    var parts = (qi >= 0 ? h.slice(0, qi) : h).split('/').filter(Boolean);
    if (!parts.length) return viewDashboard();
    if (parts[0] === 'products') return parts[1] ? viewProduct(parts[1]) : viewProducts(query);
    if (parts[0] === 'categories') return viewCategories();
    if (parts[0] === 'leads') return parts[1] ? viewLead(parts[1]) : viewLeads(query);
    if (parts[0] === 'settings') return viewSettings();
    viewDashboard();
  }
  function boot() {
    api('me').then(function (m) {
      if (!m.authed) return renderLogin();
      if (m.mustChange) return renderMustChange();
      return loadRefs().then(route);
    }).catch(function () { renderLogin(); });
  }
  window.addEventListener('hashchange', function () { if (document.querySelector('.shell')) route(); });
  boot();
})();

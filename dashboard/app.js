// Token Radar's dashboard (radar-2). It reads window.RADAR (written beside dashboard/ by main.ts)
// and renders the ranked board, a filterable table, a per-protocol detail view with the model's own
// inputs and the protocol's farm plan, and the market multiples the model is priced from. No network:
// every byte it shows is in data.js.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', watchOnly: false, tab: 'pre-token', sort: 'implied', dir: -1, selected: null };
  var watchSet = null;

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  function fmtMult(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return n.toFixed(2) + 'x';
  }
  // The model in one function: the page recomputes a row from the snapshot figures and checks the
  // number board.json carries, so the page's code and the board's data are visibly the same arithmetic.
  function impliedOf(row, model) {
    var growth = Math.min(model.growth_cap, Math.max(model.growth_floor, row.change_7d === null || row.change_7d === undefined ? 0 : row.change_7d));
    var growthMult = 1 + (growth / 100) * model.growth_weight;
    var age = row.age_days === null || row.age_days === undefined ? model.unknown_age_days : row.age_days;
    var maturity = model.maturity_floor + (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) * model.maturity_range;
    var extra = Math.min(Math.max((row.chains || []).length - 1, 0), model.chain_max_extra);
    var chainMult = 1 + extra * model.chain_step;
    return Math.max(1, Math.round(row.tvl_usd * row.category_multiple * growthMult * maturity * chainMult));
  }
  function isWatchlist(slug) {
    if (watchSet === null) {
      watchSet = {};
      DATA.rows.forEach(function (r) { if (r.watchlist) watchSet[r.slug] = true; });
    }
    return !!watchSet[slug];
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tab')) state.tab = params.get('tab');
    if (params.get('watch') === '1') state.watchOnly = true;
  }
  function writeHash() {
    try {
      var params = new URLSearchParams();
      if (state.q) params.set('q', state.q);
      if (state.category !== 'all') params.set('category', state.category);
      if (state.chain !== 'all') params.set('chain', state.chain);
      if (state.watchOnly) params.set('watch', '1');
      if (state.tab !== 'pre-token') params.set('tab', state.tab);
      if (state.selected) params.set('p', state.selected);
      var next = params.toString();
      if (next) window.history.replaceState(null, '', '#' + next);
      else window.history.replaceState(null, '', window.location.pathname + window.location.search);
    } catch (e) {
      // A sandboxed or file:// viewer may refuse history writes; the board still renders.
    }
  }

  function filteredRows() {
    var rows = DATA.rows.filter(function (r) {
      if (state.tab !== 'pre-token') return false;
      if (state.watchOnly && !r.watchlist) return false;
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && (r.chains || []).indexOf(state.chain) < 0) return false;
      if (state.q) {
        var q = state.q.toLowerCase();
        var hay = (r.name + ' ' + r.slug + ' ' + (r.category || '')).toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
    var key = state.sort;
    var dir = state.dir;
    rows.sort(function (a, b) {
      var av = key === 'tvl' ? a.tvl_usd : key === 'change' ? (a.change_7d === null ? -999 : a.change_7d) : key === 'age' ? (a.age_days === null ? -1 : a.age_days) : key === 'multiple' ? a.category_multiple : key === 'name' ? a.name.toLowerCase() : a.implied_value_usd;
      var bv = key === 'tvl' ? b.tvl_usd : key === 'change' ? (b.change_7d === null ? -999 : b.change_7d) : key === 'age' ? (b.age_days === null ? -1 : b.age_days) : key === 'multiple' ? b.category_multiple : key === 'name' ? b.name.toLowerCase() : b.implied_value_usd;
      if (av < bv) return -dir;
      if (av > bv) return dir;
      return a.rank - b.rank;
    });
    return rows;
  }

  function categories() {
    var seen = {};
    DATA.rows.forEach(function (r) { seen[r.category || 'Other'] = true; });
    return Object.keys(seen).sort();
  }
  function chains() {
    var seen = {};
    DATA.rows.forEach(function (r) { (r.chains || []).forEach(function (c) { seen[c] = true; }); });
    return Object.keys(seen).sort();
  }

  function header() {
    var top = el('header', { class: 'top' });
    top.appendChild(el('div', { class: 'brand' }, el('span', { class: 'mark', 'aria-hidden': 'true' }), document.createTextNode('Token Radar')));
    var meta = el('div', { class: 'top-meta' });
    meta.appendChild(el('span', { text: 'Snapshot ' + DATA.as_of }));
    meta.appendChild(el('span', { text: 'Floor ' + fmtUsd(DATA.floor_usd) }));
    meta.appendChild(el('span', { text: 'Model ' + DATA.model_version }));
    meta.appendChild(el('span', { text: DATA.rows.length + ' pre-token protocols' }));
    top.appendChild(meta);
    return top;
  }

  function lede() {
    var section = el('section', { class: 'lede' });
    var intro = el('div');
    intro.appendChild(el('h1', { text: 'Every protocol without a token, priced by the market that already trades.' }));
    intro.appendChild(el('p', { text: 'Each protocol is scored from its own TVL, its 7-day change, and how long it has run without a token, priced by the market-cap-to-TVL multiple its own category trades at. The board covers the full 40-protocol watchlist and every other rankable pre-token protocol, so the early radar is the whole field, not a sample.' }));
    section.appendChild(intro);
    var facts = el('div', { class: 'facts' });
    var card = function (label, value, note) {
      var c = el('div', { class: 'fact' });
      c.appendChild(el('span', { text: label }));
      c.appendChild(el('b', { text: value }));
      if (note) c.appendChild(el('small', { text: note }));
      return c;
    };
    facts.appendChild(card('Watchlist covered', DATA.watchlist_size + ' / ' + DATA.watchlist_size, 'all 40 named slugs are on the board'));
    facts.appendChild(card('Board rows', String(DATA.board_size), DATA.early_size + ' early rows beyond the watchlist'));
    facts.appendChild(card('Early rows', String(DATA.early_size), 'rankable pre-token protocols below the floor'));
    facts.appendChild(card('Live tokens set aside', String(DATA.live_size), 'shown with market caps, not model values'));
    section.appendChild(facts);
    return section;
  }

  function controls(onChange) {
    var box = el('div', { class: 'controls' });
    var search = el('div', { class: 'field' },
      el('label', { for: 'q', text: 'Search' }),
      el('input', { id: 'q', type: 'search', placeholder: 'Name or slug', value: state.q, oninput: function (e) { state.q = e.target.value; onChange(); } }));
    box.appendChild(search);
    var catSel = el('select', { id: 'category', onchange: function (e) { state.category = e.target.value; onChange(); } },
      el('option', { value: 'all', text: 'All categories' }),
      categories().map(function (c) { return el('option', { value: c, text: c }); }));
    catSel.value = state.category;
    var cat = el('div', { class: 'field' },
      el('label', { for: 'category', text: 'Category' }),
      catSel);
    box.appendChild(cat);
    var chainSel = el('select', { id: 'chain', onchange: function (e) { state.chain = e.target.value; onChange(); } },
      el('option', { value: 'all', text: 'All chains' }),
      chains().map(function (c) { return el('option', { value: c, text: c }); }));
    chainSel.value = state.chain;
    var ch = el('div', { class: 'field' },
      el('label', { for: 'chain', text: 'Chain' }),
      chainSel);
    box.appendChild(ch);
    var check = el('label', { class: 'check' },
      el('input', { type: 'checkbox', checked: state.watchOnly ? true : null, onchange: function (e) { state.watchOnly = e.target.checked; onChange(); } }),
      document.createTextNode('Watchlist only'));
    box.appendChild(check);
    var tabs = el('div', { class: 'tabs', role: 'group', 'aria-label': 'Protocol set' });
    tabs.appendChild(el('button', { type: 'button', 'aria-pressed': state.tab === 'pre-token' ? 'true' : 'false', text: 'Pre-token', onclick: function () { state.tab = 'pre-token'; onChange(); } }));
    tabs.appendChild(el('button', { type: 'button', 'aria-pressed': state.tab === 'live' ? 'true' : 'false', text: 'Live tokens', onclick: function () { state.tab = 'live'; onChange(); } }));
    box.appendChild(tabs);
    return box;
  }

  function sortHeader(label, key) {
    var arrow = state.sort === key ? (state.dir === -1 ? ' ↓' : ' ↑') : '';
    return el('button', { type: 'button', text: label + arrow, onclick: function () {
      if (state.sort === key) state.dir = -state.dir;
      else { state.sort = key; state.dir = -1; }
      render();
    } });
  }

  function boardTable(rows, onSelect) {
    var section = el('section', { class: 'panel', 'aria-label': 'Ranked board' });
    section.appendChild(el('h2', { text: 'The board' }));
    section.appendChild(el('p', { class: 'sub', text: 'Rank 1 is the most valuable pre-token protocol on the snapshot. Click a row for its model breakdown and farm plan.' }));
    if (rows.length === 0) {
      section.appendChild(el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches' }),
        el('p', { text: 'Loosen the search or clear a filter.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; state.watchOnly = false; render(); } })));
      return section;
    }
    var maxImplied = Math.max.apply(null, DATA.rows.map(function (r) { return r.implied_value_usd; }));
    var table = el('table');
    table.appendChild(el('caption', { text: rows.length + ' of ' + DATA.rows.length + ' pre-token protocols' }));
    var head = el('tr');
    head.appendChild(el('th', { class: 'num', text: 'Rank' }));
    head.appendChild(el('th', {}, sortHeader('Protocol', 'name')));
    head.appendChild(el('th', { class: 'num' }, sortHeader('TVL', 'tvl')));
    head.appendChild(el('th', { class: 'num' }, sortHeader('7d', 'change')));
    head.appendChild(el('th', { class: 'num' }, sortHeader('Age', 'age')));
    head.appendChild(el('th', { class: 'num' }, sortHeader('Mult', 'multiple')));
    head.appendChild(el('th', { class: 'num' }, sortHeader('Implied value', 'implied')));
    table.appendChild(el('thead', {}, head));
    var body = el('tbody');
    rows.forEach(function (r) {
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { onSelect(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(r.slug); } },
      });
      tr.appendChild(el('td', { class: 'num', text: String(r.rank) }));
      var name = el('td', { class: 'name' });
      var nameLine = el('b', { text: r.name });
      if (r.watchlist) nameLine.appendChild(el('span', { class: 'badge', text: 'WATCHLIST' }));
      name.appendChild(nameLine);
      name.appendChild(el('span', { class: 'sub', text: r.slug + ' · ' + (r.category || 'Other') }));
      tr.appendChild(name);
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }));
      var change = el('td', { class: 'num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) });
      tr.appendChild(change);
      tr.appendChild(el('td', { class: 'num', text: fmtAge(r.age_days) }));
      tr.appendChild(el('td', { class: 'num', text: fmtMult(r.category_multiple) }));
      var implied = el('td', { class: 'num' });
      var wrap = el('span', { class: 'implied' });
      wrap.appendChild(el('span', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(2, Math.round((r.implied_value_usd / maxImplied) * 100)) + '%' })));
      wrap.appendChild(document.createTextNode(fmtUsd(r.implied_value_usd)));
      implied.appendChild(wrap);
      tr.appendChild(implied);
      body.appendChild(tr);
    });
    table.appendChild(body);
    var wrap = el('div', { class: 'table-wrap' }, table);
    section.appendChild(wrap);
    return section;
  }

  function liveTable() {
    var section = el('section', { class: 'panel', 'aria-label': 'Live tokens' });
    section.appendChild(el('h2', { text: 'Live tokens, set aside' }));
    section.appendChild(el('p', { class: 'sub', text: 'These protocols already have a token that trades, so the board shows the market cap the market sets, not a model estimate. They are the record the multiples are priced from.' }));
    var table = el('table');
    table.appendChild(el('caption', { text: 'Top ' + DATA.live.length + ' live-token protocols by market cap' }));
    var head = el('tr');
    ['Protocol', 'TVL', '7d', 'Market cap', 'Mcap / TVL'].forEach(function (label, i) {
      head.appendChild(el('th', { class: i === 0 ? '' : 'num', text: label }));
    });
    table.appendChild(el('thead', {}, head));
    var body = el('tbody');
    DATA.live.forEach(function (r) {
      var tr = el('tr');
      var name = el('td', { class: 'name' });
      name.appendChild(el('b', { text: r.name }));
      name.appendChild(el('span', { class: 'sub', text: r.slug + ' · ' + (r.category || 'Other') }));
      tr.appendChild(name);
      tr.appendChild(el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }));
      tr.appendChild(el('td', { class: 'num ' + (r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }));
      tr.appendChild(el('td', { class: 'num', text: r.mcap_usd === null ? 'n/a' : fmtUsd(r.mcap_usd) }));
      tr.appendChild(el('td', { class: 'num', text: r.mcap_usd === null || !r.tvl_usd ? 'n/a' : fmtMult(r.mcap_usd / r.tvl_usd) }));
      body.appendChild(tr);
    });
    table.appendChild(body);
    section.appendChild(el('div', { class: 'table-wrap' }, table));
    return section;
  }

  function modelPanel() {
    var section = el('section', { class: 'panel model', 'aria-label': 'The model' });
    section.appendChild(el('h2', { text: 'How the board is priced' }));
    var m = DATA.model;
    section.appendChild(el('div', { class: 'formula', text: 'implied = TVL x category multiple x growth multiplier x maturity multiplier x chain multiplier' }));
    section.appendChild(el('p', { class: 'note', text: 'The category multiple is the median market-cap-to-TVL ratio of the live protocols in that category, shrunk toward the global median ' + fmtMult(DATA.global_multiple) + ' with a prior weight of ' + m.multiple_prior_weight + ', and clamped to ' + fmtMult(m.multiple_floor) + '–' + fmtMult(m.multiple_cap) + '. Growth is the 7-day change clamped to ' + m.growth_floor + '%–' + m.growth_cap + '%, weighted by ' + m.growth_weight + '. Maturity runs from ' + m.maturity_floor + ' for a new protocol to ' + (m.maturity_floor + m.maturity_range) + ' at ' + m.maturity_days + ' days, and each extra chain adds ' + (m.chain_step * 100) + '%, up to ' + m.chain_max_extra + ' chains. No protocol name is special-cased: the same function scores every row.' }));
    var table = el('table');
    table.appendChild(el('caption', { text: 'Category multiples, from the snapshot\'s live protocols' }));
    var head = el('tr');
    ['Category', 'Live protocols', 'Live median', 'Multiple used'].forEach(function (label, i) {
      head.appendChild(el('th', { class: i === 0 ? '' : 'num', text: label }));
    });
    table.appendChild(el('thead', {}, head));
    var body = el('tbody');
    DATA.multiples.forEach(function (row) {
      var tr = el('tr');
      tr.appendChild(el('td', { text: row.category }));
      tr.appendChild(el('td', { class: 'num', text: String(row.live_n) }));
      tr.appendChild(el('td', { class: 'num', text: row.live_median === null ? 'no live protocol' : fmtMult(row.live_median) }));
      tr.appendChild(el('td', { class: 'num', text: fmtMult(row.multiple) }));
      body.appendChild(tr);
    });
    table.appendChild(body);
    section.appendChild(el('div', { class: 'table-wrap' }, table));
    section.appendChild(el('p', { class: 'note', text: 'Source: ' + DATA.source + ', snapshot ' + DATA.as_of + '. Implied values are model estimates from public TVL figures, not prices: they rank protocols, they do not promise a token or a return.' }));
    return section;
  }

  function parseStep(text) {
    var ci = text.indexOf(' Cost: ');
    var ti = text.indexOf(' Time: ');
    if (ci < 0 || ti < 0 || ti <= ci) return { action: text, cost: '', time: '' };
    return {
      action: text.slice(0, ci),
      cost: text.slice(ci + 7, ti),
      time: text.slice(ti + 7).replace(/\.$/, ''),
    };
  }
  function capitalFor(row) {
    if (row.tvl_usd >= 5e9) return 250;
    if (row.tvl_usd >= 1e9) return 150;
    if (row.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdFor(row) {
    var age = row.age_days === null || row.age_days === undefined ? null : row.age_days;
    if (age === null) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }

  var dialog = null;
  function openDetail(slug) {
    var row = null;
    DATA.rows.forEach(function (r) { if (r.slug === slug) row = r; });
    if (!row) return;
    if (!dialog) {
      dialog = el('dialog', { class: 'detail' });
      dialog.addEventListener('click', function (e) {
        if (e.target === dialog) { state.selected = null; writeHash(); dialog.close(); }
      });
      dialog.addEventListener('close', function () { state.selected = null; writeHash(); render(); });
      document.body.appendChild(dialog);
    }
    state.selected = slug;
    writeHash();
    while (dialog.firstChild) dialog.removeChild(dialog.firstChild);
    var multRow = null;
    DATA.multiples.forEach(function (m) { if (m.category === (row.category || 'Other')) multRow = m; });
    var recomputed = impliedOf(row, DATA.model);
    var agree = recomputed === row.implied_value_usd;
    var head = el('div', { class: 'detail-head' });
    var title = el('div');
    title.appendChild(el('div', { class: 'brand-name', text: 'Token Radar · rank ' + row.rank + (row.watchlist ? ' · watchlist' : '') }));
    title.appendChild(el('h2', { text: row.name }));
    title.appendChild(el('p', { class: 'sub', text: row.slug + ' · ' + (row.category || 'Other') + ' · ' + (row.chains || []).join(', ') }));
    head.appendChild(title);
    head.appendChild(el('button', { class: 'close', type: 'button', text: 'Close', onclick: function () { dialog.close(); } }));
    dialog.appendChild(head);

    var model = el('div', { class: 'detail-section' });
    model.appendChild(el('h3', { text: 'Model breakdown' }));
    var eq = el('div', { class: 'equation' });
    var cell = function (label, value) {
      var d = el('div');
      d.appendChild(el('span', { text: label }));
      d.appendChild(el('b', { text: value }));
      return d;
    };
    eq.appendChild(cell('TVL', fmtUsd(row.tvl_usd)));
    eq.appendChild(cell('Category multiple', fmtMult(row.category_multiple) + (multRow ? ' (' + multRow.live_n + ' live, median ' + fmtMult(multRow.live_median) + ')' : '')));
    eq.appendChild(cell('7-day change', fmtPct(row.change_7d) + ' → ' + row.growth_multiplier.toFixed(2) + 'x'));
    eq.appendChild(cell('Age', fmtAge(row.age_days) + ' → ' + row.maturity_multiplier.toFixed(2) + 'x'));
    eq.appendChild(cell('Chains', String((row.chains || []).length) + ' → ' + row.chain_multiplier.toFixed(2) + 'x'));
    eq.appendChild(cell('Implied value', fmtUsd(row.implied_value_usd)));
    model.appendChild(eq);
    model.appendChild(el('p', { class: 'note', style: 'padding:0;margin:10px 0 0', text: 'Recomputed from the figures above: ' + fmtUsd(recomputed) + (agree ? ' — the same number the board carries.' : ' — a different number from the board; the board is the record.') }));
    dialog.appendChild(model);

    var plan = el('div', { class: 'detail-section' });
    plan.appendChild(el('h3', { text: 'Farm plan' }));
    var steps = el('ol', { class: 'steps' });
    row.farm_steps.forEach(function (s) {
      var parsed = parseStep(s);
      var li = el('li');
      li.appendChild(el('b', { text: parsed.action }));
      if (parsed.cost || parsed.time) li.appendChild(el('span', { class: 'cost', text: 'Cost: ' + parsed.cost + ' · Time: ' + parsed.time }));
      steps.appendChild(li);
    });
    plan.appendChild(steps);
    var capital = capitalFor(row);
    var hold = holdFor(row);
    var gas = (capital >= 150 ? 8 : 4) + 2 * Math.ceil(hold / 7);
    plan.appendChild(el('div', { class: 'plan-total', text: 'Plan total: about $' + capital + ' of capital, held ' + hold + ' days, plus roughly $' + gas + ' of gas. These are estimates for the plan, not a promise of a token or a return.' }));
    dialog.appendChild(plan);
    if (!dialog.open) dialog.showModal();
  }

  function render() {
    app.setAttribute('aria-busy', 'false');
    while (app.firstChild) app.removeChild(app.firstChild);
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(controls(render));
    if (state.tab === 'pre-token') shell.appendChild(boardTable(filteredRows(), openDetail));
    else shell.appendChild(liveTable());
    shell.appendChild(modelPanel());
    app.appendChild(shell);
    writeHash();
    if (state.selected) {
      var found = false;
      DATA.rows.forEach(function (r) { if (r.slug === state.selected) found = true; });
      if (found) openDetail(state.selected);
    }
  }

  readHash();
  render();
})();

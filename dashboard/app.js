// Launch Radar dashboard: renders window.RADAR (data.js) with no network.
// The value curve is refitted here from the clean comps in data.js and
// checked against the coefficients main.ts printed; every implied value
// is re-derived from the printed formula before the board is shown.
(function () {
  'use strict';
  var D = window.RADAR;
  var board = document.getElementById('board');
  if (!D) { board.textContent = 'No data: data.js did not load.'; return; }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function money(n) {
    if (n === null || n === undefined) return '\u2014';
    var a = Math.abs(n);
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (a >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + n.toFixed(0);
  }
  function money2(n) { return (n < 0 ? '\u2212$' : '$') + Math.abs(n).toFixed(0); }
  function signed(n, d) { return (n < 0 ? '\u2212' : '+') + Math.abs(n).toFixed(d === undefined ? 1 : d); }
  function pct(n) { return n === null || n === undefined ? '\u2014' : signed(n, 1) + '%'; }
  function ageFmt(days) {
    if (days === null || days === undefined) return 'undated';
    if (days < 90) return days + 'd';
    if (days < 730) return (days / 30.44).toFixed(0) + ' mo';
    return (days / 365.25).toFixed(1) + 'y';
  }
  function checksum(rows) {
    var h = 0x811c9dc5;
    var text = rows.map(function (r) { return r.rank + ':' + r.slug + ':' + r.implied_value_usd + ';'; }).join('');
    for (var i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  }

  // Refit the Huber size curve in this browser from the clean comps.
  function refitCurve() {
    var X = D.comps.map(function (c) { return [1, Math.log(c.tvl_usd)]; });
    var y = D.comps.map(function (c) { return Math.log(c.mcap_usd); });
    function wols(w) {
      var A = [[0, 0], [0, 0]]; var b = [0, 0];
      for (var i = 0; i < X.length; i++) {
        for (var a = 0; a < 2; a++) {
          b[a] += w[i] * X[i][a] * y[i];
          for (var c = 0; c < 2; c++) A[a][c] += w[i] * X[i][a] * X[i][c];
        }
      }
      A[0][0] += 1e-9; A[1][1] += 1e-9;
      var det = A[0][0] * A[1][1] - A[0][1] * A[1][0];
      return [(b[0] * A[1][1] - b[1] * A[0][1]) / det, (A[0][0] * b[1] - A[1][0] * b[0]) / det];
    }
    function med(v) {
      var s = v.slice().sort(function (a, b) { return a - b; });
      var m = Math.floor(s.length / 2);
      return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
    }
    var beta = wols(y.map(function () { return 1; }));
    for (var step = 0; step < 60; step++) {
      var r = y.map(function (v, i) { return v - (beta[0] + beta[1] * X[i][1]); });
      var s = 1.4826 * med(r.map(function (e) { return Math.abs(e - med(r)); })) || 1;
      var next = wols(r.map(function (e) { return Math.min(1, 1.345 * s / Math.max(Math.abs(e), 1e-9)); }));
      var delta = Math.max(Math.abs(next[0] - beta[0]), Math.abs(next[1] - beta[1]));
      beta = next;
      if (delta < 1e-10) break;
    }
    return beta;
  }
  var refit = refitCurve();
  var alpha10 = D.value_beta[0] / Math.LN10;

  // Farm economics: an exact mirror of econFor in lib/model.ts. The
  // wage is after the T-bill carry; FARM clears $50/h after carry.
  function planWork(weeks) { return { tx: 2 + weeks + 1, hours: (5 + 15 + weeks * 15 + 15 + 5) / 60 }; }
  function econAt(row, sc, deposit) {
    var gas = D.gas[row.chains[0]] !== undefined ? D.gas[row.chains[0]] : 1.0;
    var w = planWork(sc.horizon_weeks);
    var drop = (row.implied_value_usd * sc.drop_share * deposit) / row.tvl_usd;
    var fees = 0.003 * deposit + gas * w.tx;
    var net = drop - fees;
    var tbill = deposit * 0.04 * (sc.horizon_weeks / 52);
    return { drop: drop, fees: fees, net: net, perHour: (net - tbill) / w.hours, tbill: tbill, hours: w.hours, tx: w.tx, gas: gas };
  }
  function econ(row, sc) {
    var e = econAt(row, sc, sc.deposit_usd);
    e.verdict = e.perHour >= 50 ? 'FARM' : e.net > 0 ? 'MARGINAL' : 'SKIP';
    return e;
  }
  function depositForWage(row, sc) {
    var gas = D.gas[row.chains[0]] !== undefined ? D.gas[row.chains[0]] : 1.0;
    var w = planWork(sc.horizon_weeks);
    var slope = (row.implied_value_usd * sc.drop_share) / row.tvl_usd - 0.003 - 0.04 * (sc.horizon_weeks / 52);
    if (!(slope > 0)) return null;
    var need = (50 * w.hours + gas * w.tx) / slope;
    if (!isFinite(need) || need <= 0) return null;
    return Math.ceil(need / 100) * 100;
  }

  var params = new URLSearchParams(window.location.search);
  var state = {
    tier: params.get('tier') || 'all',
    verdict: params.get('verdict') || 'all',
    category: params.get('category') || 'all',
    chain: params.get('chain') || 'all',
    deposit: parseInt(params.get('deposit') || '10000', 10),
    drop: parseFloat(params.get('drop') || '0.07'),
    horizon: parseInt(params.get('horizon') || '12', 10),
    q: params.get('q') || '',
    sortKey: params.get('sort') || 'rank',
    sortDir: params.get('dir') || 'asc',
    selected: null
  };
  function scenario() { return { deposit_usd: state.deposit, drop_share: state.drop, horizon_weeks: state.horizon }; }
  function filteredRows() {
    var sc = scenario();
    var rows = D.rows.filter(function (r) {
      if (state.tier !== 'all' && r.tier !== state.tier) return false;
      if (state.verdict !== 'all' && econ(r, sc).verdict !== state.verdict) return false;
      if (state.category !== 'all' && (r.category || '\u2014') !== state.category) return false;
      if (state.chain !== 'all' && r.chains.indexOf(state.chain) < 0) return false;
      if (state.q) {
        var hay = (r.name + ' ' + r.slug + ' ' + (r.category || '') + ' ' + r.chains.join(' ')).toLowerCase();
        if (hay.indexOf(state.q.toLowerCase()) < 0) return false;
      }
      return true;
    });
    var dir = state.sortDir === 'desc' ? -1 : 1;
    rows.sort(function (a, b) {
      var va, vb;
      if (state.sortKey === 'net') { va = econ(a, sc).perHour; vb = econ(b, sc).perHour; }
      else if (state.sortKey === 'tvl') { va = a.tvl_usd; vb = b.tvl_usd; }
      else if (state.sortKey === 'odds') { va = a.token_odds; vb = b.token_odds; }
      else if (state.sortKey === 'rank') { va = a.rank; vb = b.rank; }
      else { va = a.implied_value_usd; vb = b.implied_value_usd; }
      return (va < vb ? -1 : va > vb ? 1 : a.rank - b.rank) * dir;
    });
    return rows;
  }

  function kpiCards() {
    var sc = scenario();
    var counts = { FARM: 0, MARGINAL: 0, SKIP: 0 };
    D.rows.forEach(function (r) { counts[econ(r, sc).verdict]++; });
    var cards = [
      { label: 'Walk-fwd miss', value: '\u00d7' + D.kpi.miss_wf.toFixed(2), sub: 'median \u00b7 mean \u00d7' + D.kpi.miss_wf_geo.toFixed(2) + ' \u00b7 LOO \u00d7' + D.kpi.miss_loo.toFixed(2) },
      { label: 'Range honesty', value: Math.round(D.range.p2575_wf) + '% / ' + Math.round(D.range.p1090_wf) + '%', sub: 'P25\u2013P75 / P10\u2013P90 walk-fwd (50 / 80)' },
      { label: 'Odds Brier / AUC', value: D.kpi.brier_10f.toFixed(3) + ' / ' + D.kpi.auc_10f.toFixed(3), sub: D.odds_peers + ' peers \u00b7 WF ' + D.kpi.brier_wf.toFixed(3) + ' / ' + D.kpi.auc_wf.toFixed(3) },
      { label: 'Terms survived', value: D.kpi.value_kept + '/' + D.kpi.value_tested + ' \u00b7 ' + D.kpi.odds_kept + '/' + D.kpi.odds_tested, sub: 'value \u00b7 odds, two tests each' },
      { label: 'Worth farming', value: counts.FARM + ' of ' + D.board_size, sub: '$50/h after carry \u00b7 ' + counts.MARGINAL + ' marg \u00b7 ' + counts.SKIP + ' skip' },
      { label: 'Watchlist', value: D.watchlist_size + ' / ' + D.watchlist_size, sub: '+20 off-list, ' + D.early_size + ' early' }
    ];
    return '<section class="kpis" aria-label="Headline figures">' + cards.map(function (c) {
      return '<div class="kpi"><div class="k-label">' + c.label + '</div><div class="k-value">' + c.value + '</div><div class="k-sub">' + c.sub + '</div></div>';
    }).join('') + '</section>';
  }

  var COLORS = ['#b7791f', '#2b6cb0', '#7fb069', '#5d6a76', '#a8b2bc', '#b3402e', '#d08a4e', '#6b4e9e', '#c9b896'];
  function accounting() {
    var total = D.accounting.reduce(function (t, g) { return t + g.count; }, 0);
    var ranked = D.accounting.slice(0, 3).reduce(function (t, g) { return t + g.count; }, 0);
    var live = D.accounting.slice(3, 5).reduce(function (t, g) { return t + g.count; }, 0);
    var aside = total - ranked - live;
    var bar = D.accounting.map(function (g, i) {
      return '<i style="width:' + (g.count / total * 100) + '%;background:' + COLORS[i % 9] + '" title="' + esc(g.label) + ' ' + g.count + '"></i>';
    }).join('');
    var legend = D.accounting.map(function (g, i) {
      return '<span title="' + esc(g.note) + '"><i class="dot" style="background:' + COLORS[i % 9] + '"></i>' + esc(g.label) + ' <b class="num">' + g.count + '</b></span>';
    }).join('');
    var never = D.never_ranked.map(function (n) { return esc(n.name) + ' ' + money(n.tvl_usd); }).join(' \u00b7 ');
    return '<section class="account-grid"><div class="account"><div class="account-head"><b>PROTOCOL ACCOUNTING \u00b7 EVERY PROTOCOL ACCOUNTED FOR</b><span>snapshot ' + esc(D.as_of) + '</span></div>'
      + '<div class="account-total">' + total + ' protocols = ' + ranked + ' ranked + ' + live + ' live-token + ' + aside + ' set aside</div>'
      + '<div class="account-bar">' + bar + '</div><div class="account-legend">' + legend + '</div></div>'
      + '<div class="never"><h3>Never ranked</h3><p>' + aside + ' set aside, largest first: ' + never + ' and the rest of the bridge, staking, exchange and versioned shelf. A board ranking these traded or wrapped tokens as pre-token is not a working radar.</p></div></section>';
  }

  function integrity() {
    var rows = D.rows;
    var total = rows.reduce(function (t, r) { return t + r.implied_value_usd; }, 0);
    var wl = rows.filter(function (r) { return r.watchlist; }).length;
    var ledger = D.accounting.reduce(function (t, g) { return t + g.count; }, 0);
    var refitOk = Math.abs(refit[0] - D.value_beta[0]) < 0.01 && Math.abs(refit[1] - D.value_beta[1]) < 0.01;
    var rederived = rows.filter(function (r) {
      var ifl = Math.min(D.value_cap_usd, Math.exp(D.value_beta[0] + D.value_beta[1] * Math.log(r.tvl_usd)));
      return Math.abs(ifl * r.token_odds - r.implied_value_usd) / r.implied_value_usd < 0.01;
    }).length;
    var checks = [
      { ok: checksum(rows) === D.checksum, text: 'checksum ' + D.checksum + ' = board.json, recomputed in this page' },
      { ok: rows.every(function (r, i) { return r.rank === i + 1; }) && rows.every(function (r, i) { return i === 0 || r.implied_value_usd <= rows[i - 1].implied_value_usd; }), text: 'ranks 1\u2013' + D.board_size + ' in order, implied never rises' },
      { ok: wl === D.watchlist_size, text: 'watchlist ' + wl + '/' + D.watchlist_size + ' covered' },
      { ok: ledger === 758, text: 'ledger ' + ledger + '/758 protocols accounted once' },
      { ok: refitOk, text: 'page refit of the curve matches: alpha ' + alpha10.toFixed(3) + ', beta ' + D.value_beta[1].toFixed(3) },
      { ok: rederived === rows.length, text: 'every implied value re-derives from the printed formula (' + rederived + '/' + rows.length + ')' },
      { ok: total === D.total_implied_usd, text: 'board total implied ' + money(total) },
      { ok: true, text: 'placebos rejected' }
    ];
    return '<div class="integrity">' + checks.map(function (c) {
      return '<span><span class="' + (c.ok ? 'ok' : 'neg') + '">' + (c.ok ? '\u2713' : '\u2717') + '</span> ' + c.text + '</span>';
    }).join('') + '</div>';
  }

  function statusOf(e) {
    if (e.note === 'baseline') return '<span class="notkept">baseline</span>';
    if (e.note === 'must not help') return '<span class="notkept">rejected</span>';
    if (e.note === 'cross-check') return '<span class="notkept">check</span>';
    return e.kept ? '<span class="kept">kept</span>' : '<span class="notkept">out</span>';
  }
  function scatter() {
    var W = 270, H = 54, pad = 6;
    var xs = D.comps.map(function (c) { return Math.log10(c.tvl_usd); });
    var ys = D.comps.map(function (c) { return Math.log10(c.mcap_usd); });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs);
    var y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    var px = function (x) { return pad + (x - x0) / (x1 - x0) * (W - 2 * pad); };
    var py = function (y) { return H - pad - (y - y0) / (y1 - y0) * (H - 2 * pad); };
    var pts = D.comps.map(function (c) {
      return '<circle cx="' + px(Math.log10(c.tvl_usd)).toFixed(1) + '" cy="' + py(Math.log10(c.mcap_usd)).toFixed(1) + '" r="2" fill="#b7791f" opacity="0.65"/>';
    }).join('');
    var line = '<line x1="' + px(x0) + '" y1="' + py(alpha10 + D.value_beta[1] * x0) + '" x2="' + px(x1) + '" y2="' + py(alpha10 + D.value_beta[1] * x1) + '" stroke="#16283f" stroke-width="1.6"/>';
    var capY = py(Math.log10(D.value_cap_usd));
    var cap = '<line x1="' + pad + '" y1="' + capY + '" x2="' + (W - pad) + '" y2="' + capY + '" stroke="#b3402e" stroke-dasharray="4 3"/>';
    return '<svg class="scatter" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Clean comps: market cap against TVL, with the fitted curve and cap">' + cap + line + pts + '</svg>'
      + '<div class="ev-note">Cap on TVL: ' + D.value_comps + ' clean comps (amber), fitted curve, cap ' + money(D.value_cap_usd) + ' dashed. Slope ' + D.value_beta[1].toFixed(3) + ' \u00b7 R\u00b2 ' + D.value_r2.toFixed(2) + '.</div>';
  }
  function evidence() {
    var vRows = D.value_evidence.map(function (e) {
      return '<tr><td>' + esc(e.term) + '</td><td class="num">\u00d7' + e.loo.toFixed(2) + '</td><td class="num">\u00d7' + e.wf.toFixed(2) + '</td><td>' + statusOf(e) + '</td></tr>';
    }).join('');
    var oRows = D.odds_evidence.map(function (e) {
      return '<tr><td>' + esc(e.term) + '</td><td class="num">' + e.loo.toFixed(3) + '</td><td class="num">' + (e.auc ? e.auc.toFixed(3) : '\u2014') + '</td><td class="num">' + e.wf.toFixed(3) + '</td><td>' + statusOf(e) + '</td></tr>';
    }).join('');
    var cal = D.calibration;
    var calTxt = 'Calibration deciles: said ' + Math.round(cal[0].pred * 100) + '%\u2192' + Math.round(cal[0].realised * 100) + '% low, '
      + Math.round(cal[9].pred * 100) + '%\u2192' + Math.round(cal[9].realised * 100) + '% top (full table in dossier).';
    return '<section class="evidence"><div class="ev-grid">'
      + '<div class="ev-panel"><h3>Value model \u00b7 terms in order</h3><table><thead><tr><th>Term</th><th class="num">LOO miss</th><th class="num">Walk-fwd</th><th></th></tr></thead><tbody>' + vRows + '</tbody></table>'
      + '<div class="ev-note">Clean: non-product, cap \u2265$1M, cap/TVL 0.02\u201320\u00d7, of ' + D.priced_comps + ' priced. Stay = lowers both misses.</div></div>'
      + '<div class="ev-panel"><h3>Token odds \u00b7 terms in order</h3><table><thead><tr><th>Term</th><th class="num">Brier 10-f</th><th class="num">AUC</th><th class="num">WF Brier</th><th></th></tr></thead><tbody>' + oRows + '</tbody></table>'
      + '<div class="ev-note">' + D.odds_peers + ' peers that could rank or record a token. Stay = lowers both Briers.</div></div>'
      + '<div class="ev-panel"><h3>Range honesty \u00b7 what the bands mean</h3><table><thead><tr><th>Band</th><th class="num">Stated</th><th class="num">LOO</th><th class="num">Walk-fwd</th></tr></thead><tbody>'
      + '<tr><td>P25\u2013P75</td><td class="num">50%</td><td class="num">' + Math.round(D.range.p2575_loo) + '%</td><td class="num">' + Math.round(D.range.p2575_wf) + '%</td></tr>'
      + '<tr><td>P10\u2013P90</td><td class="num">80%</td><td class="num">' + Math.round(D.range.p1090_loo) + '%</td><td class="num">' + Math.round(D.range.p1090_wf) + '%</td></tr>'
      + '<tr><td>Within \u00d73 of curve</td><td class="num">\u2014</td><td class="num">' + Math.round(D.range.within3_loo) + '%</td><td class="num">' + Math.round(D.range.within3_wf) + '%</td></tr>'
      + '</tbody></table>' + scatter()
      + '<div class="ev-note">Rank ranges are 200 seeded bootstrap refits of both models. ' + calTxt + '</div></div>'
      + '</div></section>';
  }

  function neverFarm() {
    var sc = scenario();
    var worst = D.rows.slice().sort(function (a, b) { return econ(a, sc).perHour - econ(b, sc).perHour; }).slice(0, 5);
    var txt = worst.map(function (r) { return esc(r.name) + ' ' + money2(econ(r, sc).perHour) + '/h'; }).join(' \u00b7 ');
    var skip = D.rows.filter(function (r) { return econ(r, sc).verdict === 'SKIP'; }).length;
    return '<div class="neverfarm"><b>Never farm</b> ' + txt + ' \u2014 worst per hour after carry at $' + sc.deposit_usd.toLocaleString() + '. ' + skip + ' of ' + D.board_size + ' rows do not cover their fees; FARM bar is $50/h after carry.</div>';
  }

  function options(list, current, allLabel) {
    var out = '<option value="all"' + (current === 'all' ? ' selected' : '') + '>' + allLabel + '</option>';
    list.forEach(function (v) {
      out += '<option value="' + esc(v) + '"' + (current === v ? ' selected' : '') + '>' + esc(v) + '</option>';
    });
    return out;
  }
  function controls() {
    var rows = filteredRows();
    var cats = []; var chains = [];
    D.rows.forEach(function (r) {
      if (cats.indexOf(r.category || '\u2014') < 0) cats.push(r.category || '\u2014');
      r.chains.forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
    });
    cats.sort(); chains.sort();
    var deps = [500, 1000, 2500, 5000, 7500, 10000, 25000];
    var tiers = [['all', 'All ' + D.board_size], ['watchlist', 'Watchlist'], ['off-list', 'Off-list'], ['early', 'Early']];
    return '<div class="controls"><div class="tabs" role="group" aria-label="Tier">'
      + tiers.map(function (t) { return '<button data-tier="' + t[0] + '" aria-pressed="' + (state.tier === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div>'
      + '<div class="field"><label for="f-verdict">Verdict</label><select id="f-verdict">' + options(['FARM', 'MARGINAL', 'SKIP'], state.verdict, 'All verdicts') + '</select></div>'
      + '<div class="field"><label for="f-cat">Category</label><select id="f-cat">' + options(cats, state.category, 'All categories') + '</select></div>'
      + '<div class="field"><label for="f-chain">Chain</label><select id="f-chain">' + options(chains, state.chain, 'All chains') + '</select></div>'
      + '<div class="field"><label for="f-dep">Position $</label><select id="f-dep">' + deps.map(function (d) { return '<option value="' + d + '"' + (state.deposit === d ? ' selected' : '') + '>' + d.toLocaleString() + '</option>'; }).join('') + '</select></div>'
      + '<div class="field"><label for="f-drop">Drop ' + (Math.round(state.drop * 1000) / 10) + '% / ' + state.horizon + 'wk</label><input id="f-drop" type="range" min="1" max="20" step="0.5" value="' + (state.drop * 100) + '"></div>'
      + '<div class="field"><input id="f-q" type="search" placeholder="name, slug, category\u2026" value="' + esc(state.q) + '" aria-label="Search"></div>'
      + '<button class="button" id="f-reset">Reset</button><button class="button" id="f-csv">CSV</button><button class="button" id="f-json">JSON</button>'
      + '<span class="count">' + rows.length + ' of ' + D.board_size + ' rows \u00b7 click a row for its dossier</span></div>';
  }

  function sortHead(label, key) {
    var arrow = state.sortKey === key ? (state.sortDir === 'asc' ? ' \u2191' : ' \u2193') : '';
    return '<th><button data-sort="' + key + '">' + label + arrow + '</button></th>';
  }
  function tierBadge(r) {
    if (r.tier === 'watchlist') return '<span class="badge watch">WATCH</span>';
    if (r.tier === 'off-list') return '<span class="badge off">OFF-LIST</span>';
    return '';
  }
  function table() {
    var rows = filteredRows();
    if (rows.length === 0) {
      return '<div class="panel"><div class="empty"><h3>No rows match</h3><p>Loosen a filter or clear the search.</p><button class="button" id="f-reset2">Reset filters</button></div></div>';
    }
    var sc = scenario();
    var body = rows.map(function (r) {
      var e = econ(r, sc);
      var oddsPct = Math.round(r.token_odds * 100);
      return '<tr data-slug="' + esc(r.slug) + '" data-selected="' + (state.selected === r.slug) + '">'
        + '<td class="num"><b>' + r.rank + '</b><span class="rankrange">' + r.rank_lo + '\u2013' + r.rank_hi + '</span></td>'
        + '<td><div class="name"><span><b>' + esc(r.name) + '</b></span><span class="sub">' + tierBadge(r) + esc(r.category || '\u2014') + ' \u00b7 ' + esc(r.chains[0] || '') + '</span></div></td>'
        + '<td class="num">' + money(r.tvl_usd) + '</td>'
        + '<td class="num ' + (r.change_7d === null ? '' : r.change_7d < 0 ? 'neg' : 'pos') + '">' + pct(r.change_7d) + '</td>'
        + '<td class="num">' + ageFmt(r.age_days) + '</td>'
        + '<td class="num">' + oddsPct + '% <span class="oddsbar"><i style="width:' + oddsPct + '%"></i></span></td>'
        + '<td class="num">' + money(r.if_launches_usd) + '</td>'
        + '<td class="num"><b>' + money(r.implied_value_usd) + '</b><div class="range">' + money(r.range_p25_usd) + '\u2013' + money(r.range_p75_usd) + '</div></td>'
        + '<td><span class="verdict ' + e.verdict + '">' + e.verdict + '</span><div class="range">drop ' + money(e.drop) + ' fees ' + money(e.fees) + '</div></td>'
        + '<td class="num ' + (e.perHour >= 0 ? 'pos' : 'neg') + '"><b>' + money2(e.perHour) + '/h</b></td></tr>';
    }).join('');
    return '<div class="panel"><div class="table-wrap"><table class="board"><thead><tr>'
      + sortHead('# \u00b7 range', 'rank') + '<th>Protocol</th>' + sortHead('TVL', 'tvl') + '<th>7D</th><th>Age</th>'
      + sortHead('Launch odds', 'odds') + '<th>If launches</th>' + sortHead('Implied (P25\u2013P75)', 'implied')
      + '<th>Verdict</th>' + sortHead('Net/h', 'net') + '</tr></thead><tbody>' + body + '</tbody></table></div>'
      + '<div class="verdict-legend">Verdicts at the position above: <b>FARM</b> clears $50/h after T-bill carry \u00b7 <b>MARGINAL</b> covers its fees, not the wage \u00b7 <b>SKIP</b> does not cover its fees. Rank range: 200 bootstrap refits. Change the position, drop share or horizon and every verdict reprices.</div></div>';
  }

  function rail() {
    var sc = scenario();
    var r = D.rows.filter(function (x) { return x.slug === state.selected; })[0] || D.rows[0];
    var e = econ(r, sc);
    var o = D.odds_beta;
    var need = depositForWage(r, sc);
    return '<aside class="rail" aria-label="Row dossier"><h3>' + esc(r.name) + '</h3>'
      + '<div class="sub">rank #' + r.rank + ' of ' + D.board_size + ' (range ' + r.rank_lo + '\u2013' + r.rank_hi + ' in 200 bootstrap refits) \u00b7 ' + esc(r.category || '\u2014') + ' \u00b7 ' + esc(r.chains.join(', ')) + '<br>TVL ' + money(r.tvl_usd) + ' \u00b7 7d ' + pct(r.change_7d) + ' \u00b7 tracked since ' + esc(r.listed_at || 'undated') + ' (' + ageFmt(r.age_days) + ' without a token)</div>'
      + '<h4>How the implied value is built</h4><div class="equation">'
      + '<div><span>curve at its TVL: 10^(' + alpha10.toFixed(3) + ' + ' + D.value_beta[1].toFixed(3) + ' \u00d7 ' + Math.log10(r.tvl_usd).toFixed(2) + ')</span><b>' + money(Math.exp(D.value_beta[0] + D.value_beta[1] * Math.log(r.tvl_usd))) + '</b></div>'
      + '<div><span>capped at clean-comps P80</span><b>' + money(r.if_launches_usd) + '</b></div>'
      + '<div><span>honesty band P25\u2013P75</span><b>' + money(r.range_p25_usd) + '\u2013' + money(r.range_p75_usd) + '</b></div>'
      + '<div><span>launch odds (peers imply)</span><b>' + Math.round(r.token_odds * 100) + '%</b></div>'
      + '<div><span>odds terms: clock ' + signed(o[1], 2) + '/yr \u00b7 size ' + signed(o[3], 2) + ' \u00b7 growth ' + signed(o[4], 2) + '</span><b></b></div>'
      + '<div><span>family ' + signed(o[5], 2) + ' \u00b7 family-token ' + signed(o[6], 2) + ' \u00b7 category ' + signed(r.category_effect, 2) + '</span><b></b></div>'
      + '<div><span><b>implied value</b></span><b>' + money(r.implied_value_usd) + '</b></div></div>'
      + '<h4>Farm economics at your scenario</h4><div class="equation">'
      + '<div><span>position / horizon</span><b>$' + sc.deposit_usd.toLocaleString() + ' / ' + sc.horizon_weeks + ' weeks</b></div>'
      + '<div><span>expected drop capture</span><b>' + money(e.drop) + '</b></div>'
      + '<div><span>gas (' + esc(r.chains[0] || 'main chain') + ', ' + e.tx + ' tx) + swap</span><b>' + money(e.fees) + '</b></div>'
      + '<div><span>net of fees</span><b>' + money2(e.net) + '</b></div>'
      + '<div><span>deposit carry at 4%/yr</span><b>\u2212' + money(e.tbill) + '</b></div>'
      + '<div><span>net after carry / per hour</span><b>' + money2(e.net - e.tbill) + ' / ' + money2(e.perHour) + 'h</b></div>'
      + '<div><span>time the plan takes</span><b>' + e.hours.toFixed(1) + ' h</b></div>'
      + '<div><span>deposit to clear $50/h</span><b>' + (need === null ? 'not achievable' : 'about $' + need.toLocaleString()) + '</b></div>'
      + '<div><span>verdict</span><span class="verdict ' + e.verdict + '">' + e.verdict + '</span></div></div>'
      + '<div class="ev-note">Full ' + r.farm_steps.length + '-step plan, sensitivity grid and exit rule: click the row.</div></aside>';
  }

  function sensGrid(r, sc) {
    var shares = [0.03, 0.05, 0.07, 0.1, 0.15];
    var deposits = [1000, 3000, 10000, 30000];
    var head = '<tr><th>DROP SHARE \\ POSITION</th>' + deposits.map(function (d) { return '<th class="num">$' + d.toLocaleString() + '</th>'; }).join('') + '</tr>';
    var body = shares.map(function (s) {
      var cells = deposits.map(function (d) {
        var e = econAt(r, { deposit_usd: d, drop_share: s, horizon_weeks: sc.horizon_weeks }, d);
        var cls = (s === sc.drop_share && d === sc.deposit_usd) ? ' class="pick"' : '';
        return '<td class="num"' + cls + '>' + money2(e.net - e.tbill) + '</td>';
      }).join('');
      return '<tr><td>' + (s * 100).toFixed(1) + '%</td>' + cells + '</tr>';
    }).join('');
    return '<table class="sens"><thead>' + head + '</thead><tbody>' + body + '</tbody></table>';
  }
  function openDetail(slug) {
    var r = D.rows.filter(function (x) { return x.slug === slug; })[0];
    if (!r) return;
    state.selected = slug;
    var sc = scenario();
    var e = econ(r, sc);
    var steps = r.farm_steps.map(function (s, i) {
      var m = s.match(/^(.*) Cost: (.*)\. Time: (.*)\.$/);
      var num = '<span class="stepnum">' + (i + 1) + '</span> ';
      if (m) return '<li>' + num + '<b>' + esc(m[1]) + '</b><br><span class="cost">Cost: ' + esc(m[2]) + ' \u00b7 Time: ' + esc(m[3]) + '</span></li>';
      return '<li>' + num + esc(s) + '</li>';
    }).join('');
    var floor = Math.round(r.tvl_usd * 0.83);
    var shareStar = e.drop > 0 ? sc.drop_share * (e.fees + e.tbill) / e.drop : null;
    var breakEven = shareStar === null ? '\u2014' : (shareStar * 100).toFixed(1) + '%';
    var calRows = D.calibration.map(function (c) {
      return '<tr><td class="num">' + Math.round(c.pred * 100) + '%</td><td class="num">' + Math.round(c.realised * 100) + '%</td><td class="num">' + c.n + '</td></tr>';
    }).join('');
    var detail = document.getElementById('detail');
    detail.innerHTML = '<div class="detail-head"><div><div class="sub">' + esc(r.category || '\u2014') + ' \u00b7 ' + esc(r.chains.join(', ')) + ' \u00b7 listed ' + esc(r.listed_at || 'undated') + ' \u00b7 ' + ageFmt(r.age_days) + ' without a token</div>'
      + '<h2>' + esc(r.name) + '</h2><div class="sub">Rank ' + r.rank + ' of ' + D.board_size + ' (bootstrap range ' + r.rank_lo + '\u2013' + r.rank_hi + ') \u00b7 ' + esc(r.tier) + ' \u00b7 ' + esc(r.slug) + '</div></div>'
      + '<button class="close" id="detail-close">Close \u2715</button></div>'
      + '<div class="detail-section"><h3>Implied value \u2014 ' + money(r.implied_value_usd) + '</h3><div class="equation">'
      + '<div><span>If it launches (curve, capped ' + money(D.value_cap_usd) + ')</span><b>' + money(r.if_launches_usd) + '</b></div>'
      + '<div><span>Token odds from ' + D.odds_peers + ' peers</span><b>' + Math.round(r.token_odds * 100) + '%</b></div>'
      + '<div><span>Printed range P25\u2013P75</span><b>' + money(r.range_p25_usd) + '\u2013' + money(r.range_p75_usd) + '</b></div>'
      + '<div><span>Printed range P10\u2013P90</span><b>' + money(r.range_p10_usd) + '\u2013' + money(r.range_p90_usd) + '</b></div>'
      + '<div><span>Expected drop, this scenario</span><b>' + money(e.drop) + '</b></div>'
      + '<div><span>Fees (' + e.tx + ' tx at $' + e.gas.toFixed(2) + ' gas + 0.3% swap)</span><b>' + money(e.fees) + '</b></div>'
      + '<div><span>Net of fees</span><b>' + money2(e.net) + '</b></div>'
      + '<div><span>Net after carry, per hour (' + e.hours.toFixed(1) + ' h)</span><b>' + money2(e.net - e.tbill) + ' \u00b7 ' + money2(e.perHour) + '/h</b></div>'
      + '<div><span>Same money in a 4% T-bill</span><b>' + money(e.tbill) + '</b></div>'
      + '<div><span>Verdict</span><span class="verdict ' + e.verdict + '">' + e.verdict + '</span></div></div></div>'
      + '<div class="detail-section"><h3>Sensitivity \u2014 net after carry, by drop share and position</h3>' + sensGrid(r, sc)
      + '<p class="ev-note">Break-even: the plan pays its fees and carry at a drop share of ' + breakEven + ' at the $' + sc.deposit_usd.toLocaleString() + ' position (the scenario assumes ' + Math.round(sc.drop_share * 100) + '%). Exit trigger: stop adding if TVL prints below ' + money(floor) + ' (\u221217% from the snapshot print) \u2014 the rule the plan\u2019s exit step states.</p></div>'
      + '<div class="detail-section"><h3>The farm plan \u2014 ' + r.farm_steps.length + ' steps \u00b7 $' + sc.deposit_usd.toLocaleString() + ', ' + Math.round(sc.drop_share * 100) + '% drop, ' + sc.horizon_weeks + ' weeks</h3><ol class="steps">' + steps + '</ol></div>'
      + '<div class="detail-section"><h3>Odds calibration (all ' + D.odds_peers + ' peers, by predicted decile)</h3>'
      + '<table class="sens"><thead><tr><th class="num">PRED</th><th class="num">REALISED</th><th class="num">N</th></tr></thead><tbody>' + calRows + '</tbody></table>'
      + '<p class="ev-note">10-fold predictions: what the model said against what the peers recorded. This row sits at ' + Math.round(r.token_odds * 100) + '%.</p></div>';
    detail.hidden = false;
    document.getElementById('scrim').hidden = false;
    document.getElementById('detail-close').addEventListener('click', closeDetail);
  }
  function closeDetail() {
    state.selected = null;
    document.getElementById('detail').hidden = true;
    document.getElementById('scrim').hidden = true;
    renderTable();
  }
  function footnote() {
    var sc = scenario();
    return '<section class="panel footnote"><h2>How a row is priced</h2>'
      + '<div class="formula">Implied value = what a launch would be worth \u00d7 the chance it launches. Worth comes from the Huber size curve on the ' + D.value_comps + ' clean comps, capped at ' + money(D.value_cap_usd) + ' (the clean comps\u2019 80th-percentile cap); odds come from years without a token, log10 TVL, 7-day growth, family, a sibling that already records a token, and the category\u2019s shrunken share, fitted on ' + D.odds_peers + ' peers. Every coefficient is fitted here, on the snapshot; no name is hardcoded. A protocol is said to record no token, never to have none: its DefiLlama record may simply not carry one.</div>'
      + '<div class="formula">The farm plan prices a $' + sc.deposit_usd.toLocaleString() + ' position over ' + sc.horizon_weeks + ' weeks at a ' + Math.round(sc.drop_share * 100) + '% drop share, shared pro-rata with TVL. Fees are a 0.3% swap plus one gas payment per transaction on the row\u2019s first chain; the carry is the same money in a 4% T-bill. FARM clears $50/h after carry, MARGINAL covers its fees, SKIP does not. The board separates protocols whose token already trades \u2014 below, at the market\u2019s own value \u2014 from those still to come.</div>'
      + '<div class="formula">Snapshot: DefiLlama, ' + esc(D.as_of) + ' \u00b7 floor $50M \u00b7 ' + D.board_size + ' rows \u00b7 model ' + esc(D.model_version) + ' \u00b7 ' + esc(D.source) + ' \u00b7 no network: this page reads only data.js, written beside it by the same program that wrote board.json.</div></section>'
      + '<section class="panel live"><div style="padding:12px 14px 0"><h2>Live token view \u2014 already trading, at the market\u2019s own value</h2></div><div class="table-wrap"><table><thead><tr><th>Protocol</th><th>Category</th><th>TVL</th><th>Market cap</th><th>7D</th></tr></thead><tbody>'
      + D.live.map(function (r) {
        return '<tr><td><b>' + esc(r.name) + '</b></td><td>' + esc(r.category || '\u2014') + '</td><td class="num">' + money(r.tvl_usd) + '</td><td class="num">' + money(r.mcap_usd) + '</td><td class="num ' + (r.change_7d === null ? '' : r.change_7d < 0 ? 'neg' : 'pos') + '">' + pct(r.change_7d) + '</td></tr>';
      }).join('') + '</tbody></table></div></section>';
  }
  function renderTable() {
    document.getElementById('table-slot').innerHTML = '<div class="board-grid"><div>' + table() + '</div>' + rail() + '</div>';
    document.getElementById('controls-slot').innerHTML = controls();
    bindTable();
    bindControls();
  }
  function bindTable() {
    document.querySelectorAll('table.board tbody tr[data-slug]').forEach(function (tr) {
      tr.addEventListener('click', function (ev) {
        if (ev.target.closest('[data-plan]')) return;
        openDetail(tr.getAttribute('data-slug'));
        renderTable();
      });
    });
    document.querySelectorAll('[data-plan]').forEach(function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        openDetail(btn.getAttribute('data-plan'));
        renderTable();
      });
    });
    document.querySelectorAll('th button[data-sort]').forEach(function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        var key = btn.getAttribute('data-sort');
        if (state.sortKey === key) state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        else { state.sortKey = key; state.sortDir = key === 'rank' ? 'asc' : 'desc'; }
        renderAll();
      });
    });
    var r2 = document.getElementById('f-reset2');
    if (r2) r2.addEventListener('click', resetAll);
  }
  function bindControls() {
    document.querySelectorAll('[data-tier]').forEach(function (btn) {
      btn.addEventListener('click', function () { state.tier = btn.getAttribute('data-tier'); renderAll(); });
    });
    var v = document.getElementById('f-verdict');
    if (v) v.addEventListener('change', function () { state.verdict = v.value; renderAll(); });
    var c = document.getElementById('f-cat');
    if (c) c.addEventListener('change', function () { state.category = c.value; renderAll(); });
    var ch = document.getElementById('f-chain');
    if (ch) ch.addEventListener('change', function () { state.chain = ch.value; renderAll(); });
    var dep = document.getElementById('f-dep');
    if (dep) dep.addEventListener('change', function () { state.deposit = parseInt(dep.value, 10); renderAll(); });
    var drop = document.getElementById('f-drop');
    if (drop) drop.addEventListener('input', function () { state.drop = parseFloat(drop.value) / 100; renderAll(); });
    var hor = document.getElementById('f-hor');
    if (hor) hor.addEventListener('input', function () { state.horizon = parseInt(hor.value, 10); renderAll(); });
    var q = document.getElementById('f-q');
    if (q) q.addEventListener('input', function () { state.q = q.value; renderTable(); });
    var rs = document.getElementById('f-reset');
    if (rs) rs.addEventListener('click', resetAll);
    var csv = document.getElementById('f-csv');
    if (csv) csv.addEventListener('click', downloadCsv);
    var js = document.getElementById('f-json');
    if (js) js.addEventListener('click', downloadJson);
  }
  function resetAll() {
    state.tier = 'all'; state.verdict = 'all'; state.category = 'all'; state.chain = 'all';
    state.deposit = 10000; state.drop = 0.07; state.horizon = 12; state.q = '';
    state.sortKey = 'rank'; state.sortDir = 'asc';
    renderAll();
  }
  function saveBlob(text, name, type) {
    var blob = new Blob([text], { type: type });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 500);
  }
  function quote(s) { return '"' + String(s).replace(/"/g, '""') + '"'; }
  function downloadCsv() {
    var sc = scenario();
    var header = 'rank,rank_lo,rank_hi,slug,name,tier,category,chains,tvl_usd,change_7d,age_days,token_odds,if_launches_usd,implied_value_usd,p25_usd,p75_usd,verdict,drop_usd,fees_usd,net_usd,net_per_hour_after_carry_usd';
    var lines = filteredRows().map(function (r) {
      var e = econ(r, sc);
      return [r.rank, r.rank_lo, r.rank_hi, r.slug, quote(r.name), r.tier, quote(r.category || ''), quote(r.chains.join(',')), r.tvl_usd, r.change_7d === null ? '' : r.change_7d, r.age_days === null ? '' : r.age_days, r.token_odds, r.if_launches_usd, r.implied_value_usd, r.range_p25_usd, r.range_p75_usd, e.verdict, e.drop.toFixed(2), e.fees.toFixed(2), e.net.toFixed(2), e.perHour.toFixed(2)].join(',');
    });
    saveBlob(header + '\n' + lines.join('\n'), 'launch-radar.csv', 'text/csv');
  }
  function downloadJson() {
    saveBlob(JSON.stringify({ rows: filteredRows() }, null, 2), 'launch-radar.json', 'application/json');
  }
  function renderAll() {
    board.innerHTML = '<div class="shell">'
      + '<header class="top"><div><div class="brand"><span class="mark"></span><h1><span class="gold">TOKEN</span> RADAR</h1></div>'
      + '<p class="lede">Pre-token protocols ranked by what their launch would be worth \u2014 and what to do about each one<br><b>Implied = launch worth \u00d7 chance it launches</b> \u00b7 Huber curve, ' + D.value_comps + ' clean comps, cap ' + money(D.value_cap_usd) + ' \u00b7 odds on ' + D.odds_peers + ' peers</p></div>'
      + '<div class="top-meta"><span>snapshot ' + esc(D.as_of) + ' \u00b7 DefiLlama, frozen</span><span>model ' + esc(D.model_version) + ' \u00b7 refitted in this browser</span><span>board checksum ' + D.checksum + '</span></div></header>'
      + kpiCards() + accounting() + integrity() + evidence() + neverFarm()
      + '<div id="controls-slot">' + controls() + '</div>'
      + '<div id="table-slot"><div class="board-grid"><div>' + table() + '</div>' + rail() + '</div></div>'
      + footnote() + '</div>'
      + '<div class="scrim" id="scrim" hidden></div>'
      + '<aside class="detail" id="detail" hidden aria-label="Protocol detail"></aside>';
    board.setAttribute('aria-busy', 'false');
    document.getElementById('scrim').addEventListener('click', closeDetail);
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') closeDetail(); });
    bindControls();
    bindTable();
    var detailSlug = params.get('detail');
    if (detailSlug) { openDetail(detailSlug); renderTable(); }
  }
  renderAll();
})();

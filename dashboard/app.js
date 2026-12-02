// Token Radar — dashboard. Renders window.RADAR (written by main.ts).
// No network, no framework: the page reads data.js and builds every view
// from it, so the screenshots and the code always agree.
(function () {
  'use strict';
  var R = window.RADAR;
  if (!R) { document.body.textContent = 'No radar data.'; return; }
  var rows = R.rows, meta = R.meta;

  function money(n) {
    if (n === null || n === undefined) return '—';
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(0) + 'K';
    return '$' + n;
  }
  function pctRaw(x) { return x === null || x === undefined ? '—' : (x > 0 ? '+' : '') + x.toFixed(1) + '%'; }
  function ageFmt(d) {
    if (d === null || d === undefined) return 'unknown';
    if (d < 30) return d + 'd';
    if (d < 365) return Math.round(d / 30) + 'mo';
    return (d / 365).toFixed(1) + 'y';
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }

  // ---- KPI summary ----
  var kpi = document.getElementById('kpi');
  var flagged = rows.filter(function (r) { return r.tvl_flag; }).length;
  [
    ['Board rows', String(R.board_size)],
    ['Watchlist', R.watchlist_size + ' / ' + R.watchlist_size],
    ['Live tokens', String(meta.accounting.live)],
    ['Set aside', String(meta.accounting.setAside)],
    ['TVL flagged', String(flagged)],
    ['Model', R.model_version],
  ].forEach(function (kv) {
    var d = el('div');
    d.appendChild(el('dt', null, kv[0]));
    d.appendChild(el('dd', null, kv[1]));
    kpi.appendChild(d);
  });

  // ---- Tabs ----
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.tabs button'));
  tabs.forEach(function (btn) {
    btn.addEventListener('click', function () {
      tabs.forEach(function (b) { b.classList.remove('active'); b.removeAttribute('aria-current'); });
      btn.classList.add('active');
      btn.setAttribute('aria-current', 'page');
      ['board', 'live', 'aside', 'method'].forEach(function (t) {
        document.getElementById('tab-' + t).hidden = (t !== btn.getAttribute('data-tab'));
      });
    });
  });

  // ---- Top picks (top 5 by implied value) ----
  var picks = document.getElementById('picks');
  rows.slice(0, 5).forEach(function (r) {
    var b = el('button', 'pick');
    b.appendChild(el('span', 'rank', '#' + r.rank));
    b.appendChild(el('span', 'name', r.name));
    b.appendChild(el('span', 'val', money(r.implied_value_usd) + ' implied · ' + money(r.tvl_usd) + ' TVL'));
    b.addEventListener('click', function () { showDetail(r); });
    picks.appendChild(b);
  });

  // ---- Board table + filters ----
  var catSel = document.getElementById('cat');
  var cats = [];
  rows.forEach(function (r) { if (r.category && cats.indexOf(r.category) === -1) cats.push(r.category); });
  cats.sort().forEach(function (c) {
    var o = document.createElement('option');
    o.value = c; o.textContent = c;
    catSel.appendChild(o);
  });

  var tbody = document.getElementById('rows');
  var countEl = document.getElementById('count');
  var selected = null;

  function filtered() {
    var q = (document.getElementById('q').value || '').toLowerCase();
    var cat = catSel.value;
    var sort = document.getElementById('sort').value;
    var watchOnly = document.getElementById('watch').checked;
    var flaggedOnly = document.getElementById('flagged').checked;
    var list = rows.filter(function (r) {
      if (q && r.name.toLowerCase().indexOf(q) === -1 && r.slug.toLowerCase().indexOf(q) === -1) return false;
      if (cat && r.category !== cat) return false;
      if (watchOnly && !r.watchlist) return false;
      if (flaggedOnly && !r.tvl_flag) return false;
      return true;
    });
    if (sort === 'value') list.sort(function (a, b) { return b.implied_value_usd - a.implied_value_usd; });
    else if (sort === 'tvl') list.sort(function (a, b) { return b.tvl_usd - a.tvl_usd; });
    else if (sort === 'growth') list.sort(function (a, b) { return (b.change_7d || 0) - (a.change_7d || 0); });
    else list.sort(function (a, b) { return a.rank - b.rank; });
    return list;
  }

  function renderBoard() {
    var list = filtered();
    tbody.textContent = '';
    list.forEach(function (r) {
      var tr = document.createElement('tr');
      if (selected && selected.slug === r.slug) tr.className = 'sel';
      tr.addEventListener('click', function () { showDetail(r); });
      tr.appendChild(el('td', 'num', '#' + r.rank));
      var nameTd = el('td');
      nameTd.appendChild(el('strong', null, r.name));
      nameTd.appendChild(document.createTextNode(' '));
      var slug = el('span', 'note', r.slug);
      nameTd.appendChild(slug);
      tr.appendChild(nameTd);
      tr.appendChild(el('td', null, r.category || '—'));
      tr.appendChild(el('td', 'num', money(r.tvl_usd)));
      tr.appendChild(el('td', 'num', pctRaw(r.change_7d)));
      tr.appendChild(el('td', 'num', money(r.implied_value_usd)));
      var flagTd = el('td');
      if (r.tvl_flag) flagTd.appendChild(el('span', 'badge flag', 'TVL FLAG'));
      tr.appendChild(flagTd);
      tbody.appendChild(tr);
    });
    countEl.textContent = list.length + ' of ' + rows.length + ' rows shown';
  }

  ['q', 'cat', 'sort', 'watch', 'flagged'].forEach(function (id) {
    document.getElementById(id).addEventListener('input', renderBoard);
    document.getElementById(id).addEventListener('change', renderBoard);
  });

  function capitalFor(tvl) {
    if (tvl >= 5000000000) return 250;
    if (tvl >= 1000000000) return 150;
    if (tvl >= 100000000) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function actionFor(r, capital, chain) {
    var c = (r.category || '').toLowerCase();
    var name = r.name;
    if (c.indexOf('lend') !== -1 || c.indexOf('cdp') !== -1 || c.indexOf('collateral') !== -1) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the position open.';
    if (c.indexOf('dex') !== -1 || c.indexOf('yield') !== -1 || c.indexOf('leveraged farm') !== -1) return 'Provide $' + capital + ' of liquidity to ' + name + '\u2019s main pool on ' + chain + ' and keep the position open.';
    if (c.indexOf('bridge') !== -1) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') !== -1 || c.indexOf('restak') !== -1) return 'Stake $' + capital + ' of the chain\u2019s staking asset through ' + name + ' and keep the receipt.';
    if (c.indexOf('perpetual') !== -1 || c.indexOf('derivative') !== -1) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedge.';
    if (c.indexOf('prediction') !== -1) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') !== -1 || c.indexOf('allocator') !== -1) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the shares.';
    if (c.indexOf('stable') !== -1) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') !== -1) return 'Mint $' + capital + ' of the protocol\u2019s yield asset on ' + chain + ' and hold it.';
    if (c.indexOf('insurance') !== -1) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function farmStepsFor(r) {
    var chain = (r.chains && r.chains.length > 0) ? r.chains[0] : 'its main chain';
    var capital = capitalFor(r.tvl_usd);
    var hold = holdDaysFor(r.age_days);
    var action = actionFor(r, capital, chain);
    var gas = capital >= 150 ? 8 : 4;
    return [
      'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline. Cost: under $3 of gas for the first transaction. Time: 5 minutes.',
      action + ' Cost: $' + capital + ' of capital and about $' + gas + ' of gas. Time: 15 minutes to set up.',
      'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote. Cost: about $2 of gas a week. Time: 10 minutes a week.',
      'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot. Cost: the $' + capital + ' stays in the position. Time: ' + hold + ' days.',
      'Before you withdraw, open the protocol\u2019s own points or rewards page and claim only from the link it publishes. Cost: no fee to check, and never pay to claim. Time: 10 minutes.',
      'Write the wallet, the dates and every transaction in a farm log so you can repeat the position or unwind it. Cost: nothing but the log. Time: 5 minutes.',
    ];
  }

  // ---- Detail view ----
  var detail = document.getElementById('detail');
  function showDetail(r) {
    selected = r;
    renderBoard();
    detail.textContent = '';
    detail.appendChild(el('h2', null, '#' + r.rank + ' ' + r.name));
    var sub = el('p', 'note', (r.category || 'Uncategorised') + ' · ' + (r.chains.join(', ') || 'no chain listed') + ' · listed ' + (r.listed_at || 'unknown') + ' · ' + (r.watchlist ? 'on the watchlist' : 'below the watchlist floor'));
    detail.appendChild(sub);
    if (r.tvl_flag && r.tvl_flag_reason) {
      var fb = el('div', 'flagbox', 'TVL FLAG — ' + r.tvl_flag_reason);
      detail.appendChild(fb);
    }
    var dl = el('dl');
    [
      ['Implied value', money(r.implied_value_usd)],
      ['TVL', money(r.tvl_usd)],
      ['7-day change', pctRaw(r.change_7d)],
      ['Age', ageFmt(r.age_days)],
      ['Model log mcap', r.pred_log_mcap.toFixed(3)],
      ['Growth (frac)', (r.growth_frac * 100).toFixed(1) + '%'],
      ['Age (years)', r.age_years.toFixed(2)],
    ].forEach(function (kv) {
      dl.appendChild(el('dt', null, kv[0]));
      dl.appendChild(el('dd', null, kv[1]));
    });
    detail.appendChild(dl);
    detail.appendChild(el('h3', null, 'How to farm it'));
    var ol = el('ol');
    farmStepsFor(r).forEach(function (s) {
      var li = document.createElement('li');
      li.textContent = s;
      ol.appendChild(li);
    });
    detail.appendChild(ol);
    detail.scrollIntoView({ block: 'nearest' });
  }

  // ---- Live tokens tab ----
  var liveTbody = document.getElementById('liveRows');
  R.live.forEach(function (p) {
    var tr = document.createElement('tr');
    tr.appendChild(el('td', null, p.name));
    tr.appendChild(el('td', null, p.category || '—'));
    tr.appendChild(el('td', 'num', money(p.tvl_usd)));
    tr.appendChild(el('td', 'num', money(p.mcap_usd)));
    tr.appendChild(el('td', 'num', pctRaw(p.change_7d)));
    liveTbody.appendChild(tr);
  });

  // ---- Set aside tab ----
  var asideTbody = document.getElementById('asideRows');
  (R.aside || []).forEach(function (p) {
    var tr = document.createElement('tr');
    tr.appendChild(el('td', null, p.name));
    tr.appendChild(el('td', null, p.category || '—'));
    tr.appendChild(el('td', 'num', money(p.tvl_usd)));
    tr.appendChild(el('td', null, p.reason));
    asideTbody.appendChild(tr);
  });

  // ---- Method tab ----
  var m = meta.model, v = meta.validation;
  var method = document.getElementById('method');
  method.appendChild(el('p', null, 'The implied value is fitted, not asserted. Two median regressions of log market cap on the 128 live-token protocols that record both a market cap and a TVL: A on log TVL alone, B on log TVL plus seven-day growth and age. Both are median (L1) fits by iteratively reweighted least squares, so a few wild market caps cannot drag the line. The prediction is the average of the two fits. A pre-token protocol\u2019s implied value is exp(that average) from its own figures.'));
  method.appendChild(el('h3', null, 'The fits'));
  var fitDl = el('dl');
  [
    ['Model A', 'log(mcap) = ' + m.betaA.map(function (b) { return b.toFixed(4); }).join(' + ') + ' [1, logTVL]'],
    ['Model A R²', m.r2_a.toFixed(4)],
    ['Model B', 'log(mcap) = ' + m.betaB.map(function (b) { return b.toFixed(4); }).join(' + ') + ' [1, logTVL, growth, age]'],
    ['Model B R²', m.r2_b.toFixed(4)],
    ['Fitted on', m.n_fit + ' protocols'],
  ].forEach(function (kv) {
    fitDl.appendChild(el('dt', null, kv[0]));
    fitDl.appendChild(el('dd', null, kv[1]));
  });
  method.appendChild(fitDl);
  method.appendChild(el('h3', null, 'Validation (log scale)'));
  var valDl = el('dl');
  [
    ['Walk-forward RMSE', v.wf.avg.rmse.toFixed(4) + ' (A ' + v.wf.a.rmse.toFixed(4) + ', B ' + v.wf.b.rmse.toFixed(4) + ', baseline ' + v.wf.r1.rmse.toFixed(4) + ')'],
    ['Walk-forward Spearman', v.wf.avg.spearman.toFixed(3)],
    ['vs baseline', v.factors.wf.toFixed(2) + 'x better than the fixed-multiple baseline'],
    ['Leave-one-out RMSE', v.loo.avg.rmse.toFixed(4) + ' (sigma ' + v.loo.sigma.toFixed(4) + ', 90% coverage ' + (v.loo.cov90 * 100).toFixed(1) + '%, 80% coverage ' + (v.loo.cov80 * 100).toFixed(1) + '%)'],
    ['5-fold RMSE', v.cv5.avg.rmse.toFixed(4) + ' (Spearman ' + v.cv5.avg.spearman.toFixed(3) + ')'],
  ].forEach(function (kv) {
    valDl.appendChild(el('dt', null, kv[0]));
    valDl.appendChild(el('dd', null, kv[1]));
  });
  method.appendChild(valDl);
  method.appendChild(el('h3', null, 'TVL FLAG'));
  method.appendChild(el('p', null, 'Protocols in Risk Curators or Onchain Capital Allocator allocate capital to other protocols, so the same dollars are counted in the curator and in what it backs. Their rows carry a TVL FLAG and their implied value is an upper bound, not a point estimate. The flag is shown on the board, in the detail view, and as a filter.'));
  method.appendChild(el('p', 'note', 'Snapshot ' + R.as_of + ' · floor $' + R.floor_usd.toLocaleString() + ' · source: ' + R.source));

  renderBoard();
  if (rows.length > 0) showDetail(rows[0]);
})();

// Token Launch Radar round 13 — dashboard logic.
// Reads window.RADAR (data.js, written by the same program run as board.json) and renders:
// the sortable/filterable 198-row board, a detail view per protocol with its 9-step costed
// farm plan, a live farm sandbox, a TVL-vs-implied scatter, the evidence room (held-out proof,
// ablation, group offsets, odds calibration and weights), and the full 758-protocol ledger in
// three lanes. No network, no framework. The integrity strip recomputes lane totals and the
// watchlist coverage from the shipped data in the browser, so the page checks itself.

'use strict';

const R = window.RADAR;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function money(v) {
  const sign = v < 0 ? '-' : '';
  const a = Math.abs(v);
  if (a >= 1e9) return `${sign}$${(a / 1e9).toFixed(2)}B`;
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(1)}M`;
  if (a >= 1e3) return `${sign}$${(a / 1e3).toFixed(1)}k`;
  return `${sign}$${a.toFixed(0)}`;
}
const moneyFull = (v) => `${v < 0 ? '-' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;
const pct = (v, d = 1) => `${(v * 100).toFixed(d)}%`;
const mult = (v) => `×${v.toFixed(2)}`;

// ---------------------------------------------------------------- headline + integrity
function renderHeadline() {
  const top = R.rows[0];
  const stats = [
    ['Board', `${R.boardSize} rows`],
    ['Watchlist covered', `${R.watchlistCovered}/${R.watchlistSize}`],
    ['Total expected', money(R.totalExpected)],
    ['Top pick', `${top.name.split(' ').slice(0, 2).join(' ')} ${money(top.expected)} @ ${pct(top.odds)}`],
    ['Value LOO miss', mult(R.proof.loo.medianMiss)],
    ['Odds Brier', R.proof.odds.brier.toFixed(3)],
    ['ROBUST / FARM', `${R.verdictCounts.ROBUST} / ${R.verdictCounts.FARM}`],
    ['Snapshot', R.asOf],
  ];
  $('statStrip').innerHTML = stats.map(([k, v]) =>
    `<div class="stat"><span class="stat-k">${esc(k)}</span><span class="stat-v">${esc(v)}</span></div>`).join('');

  // Integrity strip: recomputed here from the shipped arrays, not copied from the header text.
  const lanes = R.rows.length + R.live.length + R.setAside.length;
  const watch = R.rows.filter((r) => r.watchlist).length;
  const sorted = R.rows.every((r, i) => i === 0 || R.rows[i - 1].expected >= r.expected);
  const slugs = new Set([...R.rows, ...R.live, ...R.setAside].map((r) => r.slug));
  const ok = lanes === R.totalProtocols && watch === R.watchlistSize && sorted && slugs.size === lanes;
  $('integrityStrip').innerHTML =
    `<strong>${ok ? 'Integrity check passed in your browser' : 'Integrity check FAILED'}</strong>: ` +
    `${R.rows.length} board + ${R.live.length} live-token + ${R.setAside.length} set-aside = ${lanes} ` +
    `of ${R.totalProtocols} protocols · watchlist ${watch}/${R.watchlistSize} on the board · ` +
    `ranks sorted by expected value ${sorted ? 'yes' : 'NO'} · ${slugs.size} unique slugs, no duplicates.`;
  $('integrityStrip').classList.toggle('bad', !ok);
}

// ---------------------------------------------------------------- sandbox maths
// Mirrors the entry program's farm model so slider verdicts agree with the shipped defaults:
// pool share of expected value, split against competing capital of 10% of TVL, 14 transactions
// of gas, 95 minutes of reader time, 90 idle days against T-bills at 5.25%.
const sandbox = { deposit: 1000, pool: 0.05, wage: 15 };
function sandboxNet(row, scale = 1) {
  const competing = Math.max(row.tvl * 0.10, 50000);
  const gross = (row.expected * sandbox.pool * sandbox.deposit) / (competing + sandbox.deposit);
  const tbill = sandbox.deposit * 0.0525 * (90 / 365);
  return gross * scale - row.gasUsd - (row.minutes / 60) * sandbox.wage - tbill;
}
function sandboxVerdict(row) {
  const net = sandboxNet(row);
  const netLow = sandboxNet(row, R.proof.band.lo);
  if (netLow > 0) return 'ROBUST';
  if (net > 25 * (sandbox.deposit / 1000)) return 'FARM';
  if (net > 0) return 'THIN';
  return 'SKIP';
}

// ---------------------------------------------------------------- board table
const state = { search: '', group: '', verdict: '', watchOnly: false, sort: 'rank' };

function visibleRows() {
  const q = state.search.trim().toLowerCase();
  let rows = R.rows.filter((r) => {
    if (state.group && r.group !== state.group) return false;
    if (state.verdict && sandboxVerdict(r) !== state.verdict) return false;
    if (state.watchOnly && !r.watchlist) return false;
    if (q && !`${r.name} ${r.slug} ${r.category ?? ''} ${r.group}`.toLowerCase().includes(q)) return false;
    return true;
  });
  const key = {
    rank: (r) => r.rank, implied: (r) => -r.implied, odds: (r) => -r.odds,
    tvl: (r) => -r.tvl, net1k: (r) => -sandboxNet(r), age: (r) => -(r.ageDays ?? -1),
  }[state.sort];
  rows = [...rows].sort((a, b) => key(a) - key(b));
  return rows;
}

function verdictBadge(v) {
  return `<span class="badge ${v.toLowerCase()}">${v}</span>`;
}

function renderBoard() {
  const rows = visibleRows();
  $('rowCount').textContent = `${rows.length} of ${R.rows.length} rows`;
  $('boardBody').innerHTML = rows.map((r) => {
    const net = sandboxNet(r);
    const verdict = sandboxVerdict(r);
    return `<tr data-slug="${esc(r.slug)}" tabindex="0" class="${r.watchlist ? 'watch' : ''}">
      <td class="num">${r.rank}</td>
      <td class="name">${esc(r.name)}${r.watchlist ? ' <span class="watch-tag" title="On the 40-protocol watchlist">watchlist</span>' : ''}
        <span class="sub">${esc(r.category ?? 'uncategorised')} · ${esc(r.chains.slice(0, 3).join(', '))}${r.chains.length > 3 ? ` +${r.chains.length - 3}` : ''}</span></td>
      <td>${esc(r.group)}</td>
      <td class="num">${money(r.tvl)}</td>
      <td class="num">${money(r.implied)}</td>
      <td class="num">${pct(r.odds)}</td>
      <td class="num strong">${money(r.expected)}</td>
      <td class="num band">${money(r.bandLo)}–${money(r.bandHi)}</td>
      <td class="num ${net >= 0 ? 'pos' : 'neg'}">${moneyFull(net)}</td>
      <td>${verdictBadge(verdict)}</td>
    </tr>`;
  }).join('') || '<tr><td colspan="10" class="empty">No rows match these filters.</td></tr>';
  document.querySelectorAll('#boardBody tr[data-slug]').forEach((tr) => {
    tr.addEventListener('click', () => openDetail(tr.dataset.slug));
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') openDetail(tr.dataset.slug); });
  });
}

// ---------------------------------------------------------------- detail view
function openDetail(slug) {
  const r = R.rows.find((x) => x.slug === slug);
  if (!r) return;
  const panel = $('detailPanel');
  panel.hidden = false;
  $('detailTitle').textContent = `#${r.rank} ${r.name} — ${money(r.expected)} expected`;
  const net1k = r.net1k;
  const waterfall = [
    ['Gross share of 5% pool on $1,000', net1k + r.gasUsd + (r.minutes / 60) * 15 + r.tbill1k],
    [`Gas, ${r.txCount} transactions`, -r.gasUsd],
    [`Your time, ${r.minutes} minutes at $15/hour`, -(r.minutes / 60) * 15],
    ['T-bill yardstick, 90 idle days at 5.25%', -r.tbill1k],
    ['Net on $1,000', net1k],
    ['Net on $10,000', r.net10k],
    ['Net on $1,000 at band low end (×0.37)', r.netLow1k],
    ['Net per hour of work', r.netPerHour],
  ];
  $('detailBody').innerHTML = `
    <div class="detail-grid">
      <div>
        <h3>Why it ranks here</h3>
        <ul class="facts">
          <li>TVL <strong>${moneyFull(r.tvl)}</strong> · ${esc(r.category ?? 'uncategorised')} (${esc(r.group)} group)
            · chains: ${esc(r.chains.join(', '))}</li>
          <li>7-day TVL change <strong>${r.change7d === null ? 'not reported' : `${r.change7d.toFixed(1)}%`}</strong>
            (momentum term clipped at ±50%)</li>
          <li>Tracked since <strong>${esc(r.listedAt ?? 'date not recorded')}</strong>
            ${r.ageDays !== null ? `— ${r.ageDays.toLocaleString('en-US')} days with no token recorded` : ''}</li>
          <li>Implied value <strong>${moneyFull(r.implied)}</strong> × token odds
            <strong>${pct(r.odds)}</strong> = expected <strong>${moneyFull(r.expected)}</strong></li>
          <li>P25–P75 band <strong>${money(r.bandLo)}–${money(r.bandHi)}</strong>;
            verdict ${verdictBadge(r.verdict)} at the stated defaults</li>
          <li>Break-even deposit <strong>${r.breakEvenDeposit ? moneyFull(r.breakEvenDeposit) : 'none under $250k'}</strong>
            under the stated pool assumptions</li>
          ${r.watchlist ? '<li>On the 40-protocol watchlist (TVL at or above the $50M floor, no token recorded).</li>' : '<li>Below the watchlist floor or outside its rule — the board ranks it anyway; the floor is never the ceiling.</li>'}
        </ul>
        <h3>Nearest priced peers, each predicted held-out</h3>
        <table class="mini"><thead><tr><th>Peer</th><th>TVL</th><th>Actual mcap</th><th>Held-out miss</th></tr></thead>
        <tbody>${r.nearestPeers.map((p) => `<tr><td>${esc(p.name)}</td><td class="num">${money(p.tvl)}</td>
          <td class="num">${money(p.mcap)}</td><td class="num">${mult(p.heldOutMiss)}</td></tr>`).join('')}</tbody></table>
        <p class="note">Each peer's miss is what the model predicted for it when it was left out of
        the fit — the same leave-one-out test behind the ×2.81 headline, shown per neighbour so a
        reader can see whether this row's neighbourhood is priced well or badly.</p>
      </div>
      <div>
        <h3>Net waterfall ($1,000 slice, stated assumptions)</h3>
        <table class="mini"><tbody>
          ${waterfall.map(([k, v], i) => `<tr class="${i === 4 ? 'total' : ''}"><td>${esc(k)}</td>
            <td class="num ${v >= 0 ? 'pos' : 'neg'}">${moneyFull(v)}</td></tr>`).join('')}
        </tbody></table>
        <p class="note">Idle capital comparison: $1,000 in T-bills for the same 90 days earns
        ${moneyFull(r.tbill1k)} with no transactions and no smart-contract risk. Farming has to
        beat that after gas and your time, which is why the yardstick is charged in the waterfall
        instead of mentioned in a footnote.</p>
      </div>
    </div>
    <h3>Farm plan — 9 steps, ${r.txCount} transactions, ${r.minutes} minutes, ~${moneyFull(r.gasUsd)} gas</h3>
    <ol class="farm-steps">${r.farmSteps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`;
  panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---------------------------------------------------------------- scatter
function renderScatter() {
  const canvas = $('scatter');
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const pad = { l: 70, r: 20, t: 16, b: 44 };
  const xs = R.rows.map((r) => Math.log10(r.tvl));
  const ys = R.rows.map((r) => Math.log10(Math.max(r.implied, 1)));
  const x0 = Math.floor(Math.min(...xs));
  const x1 = Math.ceil(Math.max(...xs));
  const y0 = Math.floor(Math.min(...ys));
  const y1 = Math.ceil(Math.max(...ys));
  const px = (v) => pad.l + ((v - x0) / (x1 - x0)) * (W - pad.l - pad.r);
  const py = (v) => H - pad.b - ((v - y0) / (y1 - y0)) * (H - pad.t - pad.b);
  ctx.clearRect(0, 0, W, H);
  ctx.font = '12px system-ui, sans-serif';
  for (let gx = x0; gx <= x1; gx++) {
    ctx.strokeStyle = 'rgba(148,163,205,0.16)';
    ctx.beginPath(); ctx.moveTo(px(gx), pad.t); ctx.lineTo(px(gx), H - pad.b); ctx.stroke();
    ctx.fillStyle = '#93a3c8';
    ctx.fillText(money(Math.pow(10, gx)), px(gx) - 16, H - pad.b + 18);
  }
  for (let gy = y0; gy <= y1; gy++) {
    ctx.strokeStyle = 'rgba(148,163,205,0.16)';
    ctx.beginPath(); ctx.moveTo(pad.l, py(gy)); ctx.lineTo(W - pad.r, py(gy)); ctx.stroke();
    ctx.fillStyle = '#93a3c8';
    ctx.fillText(money(Math.pow(10, gy)), 8, py(gy) + 4);
  }
  ctx.fillStyle = '#c7d2ee';
  ctx.fillText('TVL →', W - 70, H - 8);
  ctx.save();
  ctx.translate(14, H / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('Implied value →', -44, 0);
  ctx.restore();
  const colours = { ROBUST: '#3ddc97', FARM: '#ffd166', THIN: '#7cc7ff', SKIP: '#5b6b8c' };
  for (const r of R.rows) {
    ctx.fillStyle = colours[sandboxVerdict(r)];
    ctx.beginPath();
    ctx.arc(px(Math.log10(r.tvl)), py(Math.log10(Math.max(r.implied, 1))), r.rank <= 5 ? 5 : 3.2, 0, Math.PI * 2);
    ctx.fill();
    if (r.rank <= 3) {
      ctx.fillStyle = '#e8ecf8';
      ctx.fillText(`#${r.rank} ${r.name}`, px(Math.log10(r.tvl)) + 8, py(Math.log10(r.implied)) - 6);
    }
  }
}

// ---------------------------------------------------------------- evidence room
function tableHtml(headers, rows) {
  return `<div class="table-wrap"><table class="mini evidence"><thead><tr>${
    headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${
    rows.map((row) => `<tr>${row.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function renderEvidence() {
  const p = R.proof;
  $('proofTable').innerHTML = tableHtml(
    ['Held-out test', 'Peers', 'Median miss', 'Within ×3', 'Previous best stated'],
    [
      ['Leave-one-out', p.loo.n, mult(p.loo.medianMiss), pct(p.loo.within3, 0), '×2.87'],
      ['5-fold (slug order)', p.cv5.n, mult(p.cv5.medianMiss), pct(p.cv5.within3, 0), '×2.98'],
      ['Walk-forward (by listing date)', p.walkForward.n, mult(p.walkForward.medianMiss), pct(p.walkForward.within3, 0), '×3.04'],
      ['Category-blind (leave-one-group-out)', p.categoryBlind.n, mult(p.categoryBlind.medianMiss), pct(p.categoryBlind.within3, 0), '×3.26 — we are slightly worse here'],
      ['P25–P75 band coverage', p.loo.n, `${mult(p.band.lo)}–${mult(p.band.hi)}`, pct(p.band.coverage), 'nominal 50%'],
      ['P10–P90 band coverage', p.loo.n, `${mult(p.band.lo90)}–${mult(p.band.hi90)}`, pct(p.band.coverage90), 'nominal 80%'],
    ]);
  $('ablationTable').innerHTML = tableHtml(
    ['Ablation — candidate term', 'Leave-one-out median miss', 'Decision'],
    p.ablation.map((a) => [
      esc(a.term), mult(a.loo),
      a.term.includes('momentum (member A)') ? 'kept as member A'
        : a.term.includes('flat starter') ? 'baseline, no model'
        : a.loo < 2.95 ? 'close, not kept' : 'rejected',
    ]).concat([['<strong>80/20 ensemble (shipped)</strong>', `<strong>${mult(p.loo.medianMiss)}</strong>`, '<strong>shipped</strong>']]));
  $('offsetTable').innerHTML = tableHtml(
    ['Group offset (member B, shrunk k=8)', 'Offset in log10', 'Price multiplier'],
    [...p.offsets].sort((a, b) => b.offset - a.offset)
      .map((o) => [esc(o.group), o.offset.toFixed(3), mult(Math.pow(10, o.offset))]));

  const bins = p.odds.bins;
  $('calibration').innerHTML = `<div class="calibration" role="img" aria-label="Odds calibration by decile">${
    bins.map((b) => `<div class="cal-bin">
      <div class="cal-bars">
        <div class="cal-bar predicted" style="height:${Math.round(b.predicted * 100)}%" title="predicted ${pct(b.predicted)}"></div>
        <div class="cal-bar actual" style="height:${Math.round(b.actual * 100)}%" title="actual ${pct(b.actual)}"></div>
      </div>
      <span class="cal-label">${esc(b.bin)}<br>n=${b.n}<br>${pct(b.predicted, 0)}→${pct(b.actual, 0)}</span>
    </div>`).join('')}</div>
    <p class="legend"><span class="dot predicted"></span>predicted <span class="dot actual"></span>actual recorded</p>`;
  const core = p.oddsCore;
  $('oddsWeights').innerHTML = tableHtml(
    ['Odds feature', 'Weight (log-odds)'],
    [
      ['Intercept', core.intercept.toFixed(2)],
      ['Age without token, per log-year', `+${core.age.toFixed(2)}`],
      ['Kinship: same-stem sibling records a symbol', `+${core.kinship.toFixed(2)}`],
      ['Missing listing date flag (round 13)', `+${core.missingDate.toFixed(2)}`],
      ['Chain count, per log chain', `+${core.chains.toFixed(2)}`],
      ...p.oddsWeights.map((w) => [`Group: ${esc(w.group)}`, w.weight.toFixed(2)]),
    ]);
}

// ---------------------------------------------------------------- board anatomy
function renderAnatomy() {
  const total = R.rows.reduce((s, r) => s + r.expected, 0);
  const share = (rows) => pct(rows.reduce((s, r) => s + r.expected, 0) / total);
  const byGroup = new Map();
  for (const r of R.rows) {
    if (!byGroup.has(r.group)) byGroup.set(r.group, []);
    byGroup.get(r.group).push(r);
  }
  const groupRows = [...byGroup.entries()]
    .sort((a, b) => b[1].reduce((s, r) => s + r.expected, 0) - a[1].reduce((s, r) => s + r.expected, 0))
    .map(([g, rows]) => [
      esc(g), rows.length, money(rows.reduce((s, r) => s + r.expected, 0)), share(rows),
      pct(rows.reduce((s, r) => s + r.odds, 0) / rows.length, 0),
      rows.filter((r) => r.verdict === 'ROBUST').length,
      rows.filter((r) => r.watchlist).length,
    ]);
  const buckets = [
    ['Under 1 year', (r) => r.ageDays !== null && r.ageDays < 365],
    ['1–2 years', (r) => r.ageDays !== null && r.ageDays >= 365 && r.ageDays < 730],
    ['2–4 years', (r) => r.ageDays !== null && r.ageDays >= 730 && r.ageDays < 1460],
    ['Over 4 years', (r) => r.ageDays !== null && r.ageDays >= 1460],
    ['Date not recorded', (r) => r.ageDays === null],
  ].map(([label, test]) => {
    const rows = R.rows.filter(test);
    return [label, rows.length, money(rows.reduce((s, r) => s + r.expected, 0)),
      rows.length ? pct(rows.reduce((s, r) => s + r.odds, 0) / rows.length, 0) : '—',
      rows.filter((r) => r.verdict === 'ROBUST' || r.verdict === 'FARM').length];
  });
  const chainCounts = new Map();
  for (const r of R.rows) for (const c of r.chains) chainCounts.set(c, (chainCounts.get(c) ?? 0) + 1);
  const chainRows = [...chainCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)
    .map(([c, n]) => [esc(c), n, pct(n / R.rows.length, 0)]);
  $('anatomy').innerHTML =
    '<h3>Expected value by group</h3>' +
    tableHtml(['Group', 'Rows', 'Expected', 'Share', 'Mean odds', 'ROBUST', 'Watchlist'], groupRows) +
    '<h3>Concentration</h3>' +
    tableHtml(['Slice', 'Expected', 'Share of board'], [
      ['Top 1', money(R.rows[0].expected), share(R.rows.slice(0, 1))],
      ['Top 5', money(R.rows.slice(0, 5).reduce((s, r) => s + r.expected, 0)), share(R.rows.slice(0, 5))],
      ['Top 10', money(R.rows.slice(0, 10).reduce((s, r) => s + r.expected, 0)), share(R.rows.slice(0, 10))],
      ['Top 25', money(R.rows.slice(0, 25).reduce((s, r) => s + r.expected, 0)), share(R.rows.slice(0, 25))],
      ['Watchlist 40', money(R.rows.filter((r) => r.watchlist).reduce((s, r) => s + r.expected, 0)),
        share(R.rows.filter((r) => r.watchlist))],
      ['ROBUST + FARM rows', money(R.rows.filter((r) => r.verdict === 'ROBUST' || r.verdict === 'FARM')
        .reduce((s, r) => s + r.expected, 0)),
        share(R.rows.filter((r) => r.verdict === 'ROBUST' || r.verdict === 'FARM'))],
    ]) +
    '<h3>Age without a token</h3>' +
    tableHtml(['Age bucket', 'Rows', 'Expected', 'Mean odds', 'ROBUST/FARM'], buckets) +
    '<h3>Chain footprint (rows can span chains)</h3>' +
    tableHtml(['Chain', 'Board rows present', 'Share of board'], chainRows);
}

// ---------------------------------------------------------------- lanes ledger
function renderLanes() {
  $('setAsideBody').innerHTML = R.setAside.map((r) => `<tr>
    <td class="name">${esc(r.name)}<span class="sub">${esc(r.slug)}</span></td>
    <td>${esc(r.group)}</td><td class="num">${money(r.tvl)}</td>
    <td class="num">${money(r.implied)}</td><td class="num">${pct(r.odds)}</td>
    <td class="num">${money(r.expected)}</td></tr>`).join('');
  $('liveBody').innerHTML = R.live.map((r) => `<tr>
    <td class="name">${esc(r.name)}<span class="sub">${esc(r.slug)}</span></td>
    <td>${esc(r.group)}</td><td class="num">${money(r.tvl)}</td>
    <td>${esc(r.symbol ?? '')}</td><td class="num">${r.mcap ? money(r.mcap) : '—'}</td></tr>`).join('');
}

// ---------------------------------------------------------------- wiring
function init() {
  renderHeadline();
  const groups = [...new Set(R.rows.map((r) => r.group))].sort();
  $('groupFilter').innerHTML = '<option value="">All groups</option>' +
    groups.map((g) => `<option>${esc(g)}</option>`).join('');
  $('searchBox').addEventListener('input', (e) => { state.search = e.target.value; renderBoard(); });
  $('groupFilter').addEventListener('change', (e) => { state.group = e.target.value; renderBoard(); });
  $('verdictFilter').addEventListener('change', (e) => { state.verdict = e.target.value; renderBoard(); });
  $('watchOnly').addEventListener('change', (e) => { state.watchOnly = e.target.checked; renderBoard(); });
  $('sortSelect').addEventListener('change', (e) => { state.sort = e.target.value; renderBoard(); });
  document.querySelectorAll('#boardTable th[data-sort]').forEach((th) => {
    th.addEventListener('click', () => {
      state.sort = th.dataset.sort;
      $('sortSelect').value = state.sort;
      renderBoard();
    });
  });
  const onSandbox = () => {
    sandbox.deposit = Number($('sbDeposit').value);
    sandbox.pool = Number($('sbPool').value) / 100;
    sandbox.wage = Number($('sbWage').value);
    $('sbDepositOut').textContent = moneyFull(sandbox.deposit);
    $('sbPoolOut').textContent = `${$('sbPool').value}% of expected value`;
    $('sbWageOut').textContent = `$${sandbox.wage}/hour`;
    renderBoard();
    renderScatter();
  };
  ['sbDeposit', 'sbPool', 'sbWage'].forEach((id) => $(id).addEventListener('input', onSandbox));
  $('detailClose').addEventListener('click', () => { $('detailPanel').hidden = true; });
  renderBoard();
  renderScatter();
  renderEvidence();
  renderAnatomy();
  renderLanes();
  // Deep link: #slug opens that protocol's detail, so a filtered screenshot can be reproduced.
  const slug = location.hash.replace('#', '');
  if (slug && R.rows.some((r) => r.slug === slug)) openDetail(slug);
}

document.addEventListener('DOMContentLoaded', init);

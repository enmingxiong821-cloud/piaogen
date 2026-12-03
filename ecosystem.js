/* 生态闭环层（R3 增补）：双边视角 / 逐笔核对 / 今日三查 / 闭环看板 / 引用校验 / 出口矩阵。
   全部从当前会话的合成示例派生；不发请求、不写服务器、不代提交。
   设计来源：试衣魔镜的双边与看板、退款逐笔对的分级核对、旅程有数的每日三态、
   有据的回指原文、一人付的接入出口。 */
import {demo, esc, fundCases} from './demo-state.js';

const FIN = {payment: '支付争议', refund: '退款争议', bank: '银行卡争议', renew: '自动续费',
  prepaid: '预付卡', installment: '分期息费', insurance: '保险犹豫期', bill: '生活缴费'};

function eco() {
  if (!demo.eco) demo.eco = {dual: 'mine', recon: '全部', checks: {}, citeAt: ''};
  return demo.eco;
}
function toast(m) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = m;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 2200);
}
async function copy(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg); }
  catch (_) { toast('复制失败，请手动选中文本。'); }
}
function chip(state) {
  const map = {ok: '可办', warn: '需确认', bad: '待补'};
  return `<span class="eco-chip eco-${state}">${map[state] || state}</span>`;
}
const has = v => v !== undefined && v !== null && String(v).trim() !== '';
const money = v => (has(v) && /^\d/.test(String(v)) ? '¥' + Number(v).toFixed(2) : '待核对');

/* ---------- 1. 双边视角：同一案卷，客服会看到什么 ---------- */
function dualFacts() {
  const c = demo.case;
  return [
    ['订单号', has(c.id), c.id || '缺'],
    ['商品/服务', has(c.product), c.product || '缺'],
    ['争议金额', /^\d/.test(String(c.amount || '')), has(c.amount) ? '¥' + c.amount : '缺'],
    ['发生日期', has(c.date), c.date || '缺'],
    ['商家承诺日', !!(c.promise && c.promise.date), (c.promise && c.promise.date) || '缺'],
    ['证据项数', (c.evidence || []).length >= 2, (c.evidence || []).length + ' 项']
  ];
}
export function renderDual() {
  const c = demo.case, e = eco(), facts = dualFacts();
  const missing = facts.filter(x => !x[1]);
  const verdict = missing.length === 0
    ? '<b class="eco-ok">受理要素齐</b><p>六项都有记录；客服仍会核对交易是否成立，票根不代替受理。</p>'
    : `<b class="eco-warn">还差 ${missing.length} 项</b><p>${missing.map(x => x[0]).join('、')} —— 缺项时结论只能停在待核对。</p>`;
  const mine = `<ul class="eco-facts">${facts.map(([n, ok, v]) =>
    `<li>${chip(ok ? 'ok' : 'bad')}<span>${esc(n)}</span><b>${esc(v)}</b></li>`).join('')}</ul>`;
  const agent = `<div class="eco-agent">
    <p class="eco-lead">客服视角 · 只展示你的案卷会呈现什么，不发送给任何人</p>
    <ol class="eco-asks"><li>“请提供订单号或交易流水。” ${has(c.id) ? '已具备' : '缺'}</li>
      <li>“具体是哪件商品、什么问题？” ${has(c.product) ? '已写' : '缺'}</li>
      <li>“你希望怎么处理、依据是什么？” ${(c.evidence || []).length >= 2 ? '证据可支撑' : '证据不足'}</li></ol>
    <p class="eco-note">可能被退回的原因：${missing.length ? missing.map(x => x[0] + '缺失').join('；') : '无（仍以对方受理为准）'}</p>
  </div>`;
  return `<section class="task-surface eco-block" id="eco-dual"><h2>对方视角 · 双边核对</h2>
    <div class="eco-tabs" role="tablist">
      <button role="tab" aria-selected="${e.dual === 'mine'}" data-eco="dual" data-view="mine">我的视角</button>
      <button role="tab" aria-selected="${e.dual === 'agent'}" data-eco="dual" data-view="agent">客服视角</button>
    </div>
    ${verdict}
    ${e.dual === 'agent' ? agent : mine}
    <p class="eco-hint">双边只做同一份事实的两种读法，不生成对方没说过的话。</p></section>`;
}

/* ---------- 2. 逐笔核对：有依据 / 只能作线索 / 待补 ---------- */
function tierOf(row) {
  if (!has(row.amount) || !/^\d/.test(String(row.amount))) return '待补';
  if (has(row.date) && (row.evidence || 0) >= 1) return '有依据';
  if (has(row.date)) return '线索';
  return '待补';
}
export function reconRows() {
  const c = demo.case;
  const rows = [{
    name: c.product || '消费案卷', kind: '消费', amount: c.amount,
    date: c.date, evidence: (c.evidence || []).length, expected: c.actual > 0 ? c.actual : ''
  }];
  fundCases().forEach(f => rows.push({
    name: f.name, kind: FIN[f.type] || '资金售后', amount: f.amount,
    date: f.date, evidence: 0, expected: ''
  }));
  return rows.map(r => ({...r, tier: tierOf(r)}));
}
export function renderReconcile() {
  const e = eco(), rows = reconRows();
  const filtered = e.recon === '全部' ? rows : rows.filter(r => r.tier === e.recon);
  const sum = t => rows.filter(r => r.tier === t && /^\d/.test(String(r.amount || '')))
    .reduce((s, r) => s + Number(r.amount), 0);
  const body = filtered.length ? `<table class="eco-table"><thead><tr>
      <th scope="col">事项</th><th scope="col">应退/争议</th><th scope="col">日期</th>
      <th scope="col">分级</th></tr></thead><tbody>${filtered.map(r =>
      `<tr><td>${esc(r.name)}<small>${esc(r.kind)}</small></td><td>${money(r.amount)}</td>
        <td>${esc(r.date || '待补')}</td><td>${chip(r.tier === '有依据' ? 'ok' : r.tier === '线索' ? 'warn' : 'bad')}<small>${r.tier}</small></td></tr>`).join('')}</tbody></table>`
    : '<p class="eco-note">这一档暂时没有记录。</p>';
  const tabs = ['全部', '有依据', '线索', '待补'].map(t =>
    `<button role="tab" aria-selected="${e.recon === t}" data-eco="recon" data-tier="${t}">${t}</button>`).join('');
  return `<section class="task-surface eco-block" id="eco-recon"><h2>逐笔到账核对</h2>
    <p class="eco-lead">金额凑得上只作线索；只有你确认到账，才计入确认解决。</p>
    <div class="eco-tabs" role="tablist">${tabs}</div>
    ${body}
    <ul class="eco-sums"><li><span>有依据</span><b>${money(sum('有依据'))}</b></li>
      <li><span>仅线索 · 不计入</span><b>${money(sum('线索'))}</b></li>
      <li><span>待补笔数</span><b>${rows.filter(r => r.tier === '待补').length}</b></li></ul>
    <p class="eco-hint">分级看金额、日期、凭证三项是否齐全，不代表平台已认定退款成立。</p></section>`;
}

/* ---------- 3. 今日三查：照常 / 需确认 / 要调整 ---------- */
function daysFrom(dateStr) {
  const d = new Date(String(dateStr) + 'T00:00:00');
  if (isNaN(d)) return null;
  const anchor = new Date('2026-12-03T00:00:00');
  return Math.round((d - anchor) / 864e5);
}
export function renderDailyThree() {
  const c = demo.case, e = eco();
  const pdate = c.promise && c.promise.date;
  const left = pdate ? daysFrom(pdate) : null;
  const items = [
    {k: 'due', title: '期限', state: pdate ? (left < 0 ? 'bad' : left <= 3 ? 'warn' : 'ok') : 'warn',
      text: pdate ? `承诺日 ${pdate}${left === null ? '' : `（还剩 ${left} 天，按你记录的承诺日）`}` : '没有承诺日，不倒计时；先补日期'},
    {k: 'paid', title: '到账', state: c.actual > 0 ? 'ok' : 'warn',
      text: c.actual > 0 ? `已确认到账 ¥${Number(c.actual).toFixed(2)}` : '未确认到账，不计入已解决金额'},
    {k: 'revisit', title: '复查', state: c.revisit && c.revisit.date ? 'ok' : 'warn',
      text: c.revisit && c.revisit.date ? `下次复查 ${c.revisit.date}` : '还没安排复查；等待类事项建议留一个日子'}
  ];
  const done = items.filter(i => e.checks[i.k]).length;
  return `<section class="task-surface eco-block" id="eco-daily"><h2>今日三查 · 期限 / 到账 / 复查</h2>
    <p class="eco-lead">每天只查这三项；今天已查 ${done}/3。</p>
    <ul class="eco-checks">${items.map(i => `<li>${chip(i.state)}
      <div><b>${i.title}</b><p>${esc(i.text)}</p></div>
      <button data-eco="check" data-key="${i.k}" aria-pressed="${!!e.checks[i.k]}">${e.checks[i.k] ? '已核对' : '标为已查'}</button></li>`).join('')}</ul>
    <button class="subtle" data-eco="check-reset">重置今日</button></section>`;
}

/* ---------- 4. 闭环看板：只用已确认的口径 ---------- */
export function renderMetrics() {
  const c = demo.case, funds = fundCases();
  const total = 1 + funds.length;
  const settled = (c.actual > 0 ? 1 : 0) + funds.filter(f => /已到账|已解决/.test(f.status)).length;
  const rate = total ? Math.round(settled / total * 100) : 0;
  const confirmed = Number(c.actual || 0);
  const days = c.date && c.actual > 0 ? (() => {
    const a = new Date(c.date + 'T00:00:00'), b = new Date('2026-12-03T00:00:00');
    const d = Math.round((b - a) / 864e5);
    return d >= 0 ? d : null;
  })() : null;
  const byType = {}; funds.forEach(f => { byType[FIN[f.type] || '资金售后'] = (byType[FIN[f.type] || '资金售后'] || 0) + 1; });
  byType['消费案卷'] = (byType['消费案卷'] || 0) + 1;
  return `<section class="task-surface eco-block" id="eco-metrics"><h2>闭环看板</h2>
    <p class="eco-lead">指标只统计已确认的口径；样本不足时写“—”，不估算。</p>
    <ul class="eco-metrics">
      <li><span>案卷</span><b>${total}</b></li>
      <li><span>已办结</span><b>${settled}</b></li>
      <li><span>办结率</span><b>${rate}%</b></li>
      <li><span>确认解决金额</span><b>¥${confirmed.toFixed(2)}</b></li>
      <li><span>平均回款天数</span><b>${days === null ? '—' : days + ' 天'}</b></li>
      <li><span>待补证据</span><b>${dualFacts().filter(x => !x[1]).length}</b></li>
    </ul>
    <ul class="eco-dist">${Object.entries(byType).map(([k, v]) =>
      `<li><span>${esc(k)}</span><b>${v}</b></li>`).join('')}</ul>
    <p class="eco-hint">争议金额、预计可追回、确认解决三口径分开；积压天数在缺日期时显示“—”。</p></section>`;
}

/* ---------- 5. 引用校验：结论必须回指原文 ---------- */
export function renderCite() {
  const e = eco(), PG = window.PG;
  if (!PG || !PG.REAL) return `<section class="task-surface eco-block" id="eco-cite"><h2>引用校验</h2><p class="eco-note">规则库未加载，无法校验。</p></section>`;
  const item = (PG.REAL.sanbao && PG.REAL.sanbao.items || [])[0];
  const basis = (PG.BASIS && PG.BASIS.sanbao9) || null;
  const checks = [
    ['条目存在', !!item, item ? item.name : '缺'],
    ['年限可计算', !!item && typeof item.wholeYears === 'number', item ? `整机 ${item.wholeYears} 年` : '缺'],
    ['条文可回指', !!basis && !!basis.article, basis ? basis.article : '缺'],
    ['来源可打开', !!(PG.REAL.sanbao && (PG.REAL.sanbao.auditSources || []).length), ((PG.REAL.sanbao && PG.REAL.sanbao.auditSources) || []).length + ' 条'],
    ['核对日在有效期', PG.RULES_META.checkedAt === '2026-12-03', PG.RULES_META.checkedAt]
  ];
  const pass = checks.filter(x => x[1]).length;
  const src = ((PG.REAL.sanbao && PG.REAL.sanbao.auditSources) || [])[0];
  return `<section class="task-surface eco-block" id="eco-cite"><h2>引用校验 · 回指原文</h2>
    <p class="eco-lead">${pass === checks.length ? '<b class="eco-ok">5/5 通过</b>' : `<b class="eco-warn">${pass}/${checks.length} 通过</b>`} · 校验不过就退回原文，不硬下结论。</p>
    <ul class="eco-facts">${checks.map(([n, ok, v]) => `<li>${chip(ok ? 'ok' : 'bad')}<span>${esc(n)}</span><b>${esc(v)}</b></li>`).join('')}</ul>
    <details class="eco-src"><summary>展开原文与来源</summary>
      <p>${esc(item ? item.name : '')}：整机 ${esc(item ? item.wholeYears : '—')} 年，主要部件 ${esc(item ? item.mainYears : '—')} 年${item && item.note ? '（' + esc(item.note) + '）' : ''}</p>
      <p>${esc(basis ? basis.short : '')} —— ${esc(basis ? basis.article : '')}</p>
      ${src ? `<p><a href="${esc(src.url || src)}" target="_blank" rel="noopener">${esc(src.name || '官方来源')}</a></p>` : ''}
    </details>
    <button class="subtle" data-eco="cite">重新校验</button></section>`;
}

/* ---------- 6. 出口矩阵：入口 → 凭证 → 判断 → 行动 → 回执 → 复查 ---------- */
function loopStages() {
  const c = demo.case;
  return [
    ['入口', !!(demo.entry || demo.bill), demo.entry ? '已从支付宝入口带入' : demo.bill ? '已导入账单' : '可用示例链接'],
    ['凭证', (c.evidence || []).length > 0, (c.evidence || []).length + ' 项'],
    ['判断', c.status !== '待补证', c.status || '待补证'],
    ['行动', true, '材料包与话术可用'],
    ['回执', c.actual > 0, c.actual > 0 ? '已确认到账' : '未确认'],
    ['复查', !!(c.revisit && c.revisit.date), (c.revisit && c.revisit.date) || '未安排']
  ];
}
export function renderExits() {
  const stages = loopStages(), done = stages.filter(s => s[1]).length;
  const demoUrl = 'https://enmingxiong821-cloud.github.io/piaogen/?from=alipay&biz=refund&order=DEMO001&amount=428.00&date=2026-12-01';
  const curl = 'curl -s https://<你的域名>/piaogen-mcp -H "content-type: application/json" -d \'{"jsonrpc":"2.0","id":1,"method":"tools/list"}\'';
  return `<section class="task-surface eco-block" id="eco-exits"><h2>生态出口 · 六段闭环</h2>
    <p class="eco-lead">已完成 ${done}/6 段；缺的段落会写明缺什么，不写成“已接入”。</p>
    <ol class="eco-loop">${stages.map(([n, ok, v]) =>
      `<li class="${ok ? 'on' : ''}"><b>${n}</b><small>${esc(v)}</small></li>`).join('')}</ol>
    <ul class="eco-exit-list">
      <li><div><b>支付后 URL</b><p>参数契约 from/biz/order/amount/date，进入即建案。</p></div>
        <button data-eco="copy" data-text="${esc(demoUrl)}" data-msg="示例入口已复制">复制示例</button></li>
      <li><div><b>账单 CSV</b><p>7 类自动分流，本机解析。</p></div>
        <button data-route="import">去导入</button></li>
      <li><div><b>只读 MCP</b><p>7 工具，写操作返回 public_read_only。</p></div>
        <button data-eco="copy" data-text="${esc(curl)}" data-msg="调用示例已复制">复制调用</button></li>
      <li><div><b>家庭分享卡</b><p>只含案卷号、事项、三口径与下一步。</p></div>
        <button data-eco="share">生成并复制</button></li>
    </ul>
    <p class="eco-hint">小程序 web-view 源码就绪、未发布；真实交易查询需主体与凭据。</p></section>`;
}

function shareText() {
  const c = demo.case;
  return ['票根 · 家庭分享卡（合成示例）',
    '案卷：' + (c.id || '—'),
    '事项：' + (c.product || '—') + ' · ' + (c.merchant || '—'),
    '争议金额：' + (has(c.amount) ? '¥' + c.amount : '待核对'),
    '预计可追回：待核对',
    '确认解决：' + (c.actual > 0 ? '¥' + Number(c.actual).toFixed(2) : '¥0.00（未确认到账）'),
    '当前状态：' + (c.status || '—') + ' · ' + (c.outcome || '—'),
    '下一步：' + (c.revisit && c.revisit.date ? '复查日 ' + c.revisit.date : '补齐日期与证据'),
    '说明：示例数据；是否发送、发给谁由你决定。'].join('\n');
}

const BLOCKS = {
  'eco-dual': renderDual, 'eco-recon': renderReconcile, 'eco-daily': renderDailyThree,
  'eco-metrics': renderMetrics, 'eco-cite': renderCite, 'eco-exits': renderExits
};

document.addEventListener('click', e => {
  const b = e.target.closest('[data-eco]');
  if (!b) return;
  const op = b.dataset.eco, s = eco();
  try {
    if (op === 'dual') { s.dual = b.dataset.view || 'mine'; }
    else if (op === 'recon') { s.recon = b.dataset.tier || '全部'; }
    else if (op === 'check') { const k = b.dataset.key; s.checks[k] = !s.checks[k]; }
    else if (op === 'check-reset') { s.checks = {}; }
    else if (op === 'cite') { s.citeAt = new Date().toISOString(); toast('已按当前规则库重新校验。'); }
    else if (op === 'copy') { copy(b.dataset.text || '', b.dataset.msg || '已复制'); return; }
    else if (op === 'share') { copy(shareText(), '分享卡已复制'); return; }
    else return;
    const id = b.closest('.eco-block')?.id || (op === 'check' ? 'eco-daily' : '');
    const root = id && document.getElementById(id);
    if (root && BLOCKS[id]) root.outerHTML = BLOCKS[id]();
  } catch (err) { toast(err.message); }
});
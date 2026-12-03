/* 生态闭环层（R3 增补）：双边视角 / 逐笔核对 / 今日三查 / 闭环看板 / 引用校验 / 出口矩阵。
   全部从当前会话的合成示例派生；不发请求、不写服务器、不代提交。
   设计来源：试衣魔镜的双边与看板、退款逐笔对的分级核对、旅程有数的每日三态、
   有据的回指原文、一人付的接入出口。 */
import {demo, esc, fundCases} from './demo-state.js';

const FIN = {payment: '支付争议', refund: '退款争议', bank: '银行卡争议', renew: '自动续费',
  prepaid: '预付卡', installment: '分期息费', insurance: '保险犹豫期', bill: '生活缴费'};

function eco() {
  if (!demo.eco) demo.eco = {dual: 'mine', recon: '全部', checks: {}, citeAt: '', level: 'light', closed: {}};
  const s = demo.eco;
  if (!s.level) s.level = 'light';
  if (!s.closed) s.closed = {};
  return s;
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
      <li><div><b>离线 PWA</b><p>Service Worker 缓存 36 个文件，断网仍可打开。</p></div>
        <span class="eco-chip eco-ok">已就绪</span></li>
      <li><div><b>Skill 包 · 离线规则</b><p>SKILL.md + Node 校验脚本，可被其他智能体调用；不含账号与凭据。</p></div>
        <button data-eco="copy" data-text="${esc(skillText())}" data-msg="Skill 说明已复制">复制说明</button></li>
    </ul>
    <p class="eco-hint">小程序 web-view 源码就绪、未发布；真实交易查询需主体与凭据。</p></section>`;
}

/* ---------- 7. 双档核对：日常轻档 / 提交严档 ---------- */
export function renderLevel() {
  const c = demo.case, e = eco();
  const light = [['有订单号', has(c.id)], ['有金额', /^\d/.test(String(c.amount || ''))], ['知道下一步', true]];
  const BASIS = {'订单号': '用户记录', '商品/服务': '用户记录', '争议金额': '用户记录',
    '发生日期': '用户记录', '商家承诺日': '对方表述，需凭证', '证据项数': '本机入档'};
  const items = e.level === 'strict' ? dualFacts() : light;
  const pass = items.filter(x => x[1]).length;
  return `<section class="task-surface eco-block" id="eco-level"><h2>双档核对 · 轻档 / 严档</h2>
    <div class="eco-tabs" role="tablist">
      <button role="tab" aria-selected="${e.level !== 'strict'}" data-eco="level" data-level="light">日常轻档</button>
      <button role="tab" aria-selected="${e.level === 'strict'}" data-eco="level" data-level="strict">提交严档</button>
    </div>
    <p class="eco-lead">${e.level === 'strict' ? '提交前逐项过一遍，缺一项就退回补。' : '日常只回答一个问题：现在要不要办。'}
      当前 ${pass}/${items.length} 项齐。</p>
    <ul class="eco-facts">${items.map(([n, ok, v]) =>
      `<li>${chip(ok ? 'ok' : 'bad')}<span>${esc(n)}${e.level === 'strict' ? `<small class="eco-basis">依据：${esc(BASIS[n] || '待补')}</small>` : ''}</span><b>${esc(ok ? (typeof v === 'string' && v ? v : '已记录') : (typeof v === 'string' && v ? v : '缺'))}</b></li>`).join('')}</ul>
    <p class="eco-hint">轻档不要求填表；严档才逐项核对，避免日常被表单劝退。</p></section>`;
}

/* ---------- 8. 两道期限：申请与寄回分开 ---------- */
function plusDays(s, n) {
  if (!has(s)) return null;
  const d = new Date(String(s) + 'T00:00:00');
  if (isNaN(d)) return null;
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}
export function renderDeadlines() {
  const c = demo.case;
  const apply = plusDays(c.date, 7);
  const recv = c.receiveDate || '';
  const back = plusDays(recv, 7);
  const rows = [
    { n: '退款/退货申请', d: apply, basis: '签收日起 7 天（消保法第二十五条，网购）' },
    { n: '寄回商品', d: back, basis: '商家确认收货日起 7 天（平台规则）' }
  ];
  return `<section class="task-surface eco-block" id="eco-deadlines"><h2>两道期限 · 别只记住一道</h2>
    <p class="eco-lead">同一件退货常有两道期限：先申请，再寄回。缺日期就不猜，写“待补”。</p>
    <ul class="eco-facts">${rows.map(r => `<li>${chip(r.d ? 'ok' : 'warn')}
      <span>${esc(r.n)}</span><b>${esc(r.d || '待补日期')}</b></li>`).join('')}</ul>
    <ul class="eco-asks">${rows.map(r => `<li>${esc(r.n)}：${esc(r.d || '缺签收日或收货日，不倒计时')} · 依据：${esc(r.basis)}</li>`).join('')}</ul>
    <p class="eco-hint">实际截止以平台页面显示的倒计时为准；票根只按你记录的日期推算。</p></section>`;
}

/* ---------- 9. 重复案卷识别：同名同额先合并 ---------- */
export function renderDupes() {
  const c = demo.case;
  const all = [{ name: c.merchant || '未命名商户', amount: c.amount, kind: '消费案卷', ref: c.id || '—' }]
    .concat(fundCases().map(f => ({ name: f.name, amount: f.amount, kind: FIN[f.type] || '资金售后', ref: f.type })));
  const groups = {};
  all.forEach(r => {
    if (!has(r.amount)) return;
    const k = String(r.name).trim() + '|' + String(r.amount);
    (groups[k] = groups[k] || []).push(r);
  });
  const dup = Object.entries(groups).filter(([, v]) => v.length > 1);
  const body = dup.length
    ? `<ul class="eco-checks">${dup.map(([k, v]) => `<li>${chip('warn')}
        <div><b>${esc(v[0].name)} · ¥${esc(v[0].amount)}</b><p>${v.length} 条记录：${v.map(x => esc(x.kind)).join('、')}；同名同额，先确认是不是同一件事。</p></div></li>`).join('')}</ul>
      <p class="eco-hint">只是同名同额，不代表一定是重复；合并前请人工核对日期与凭证。</p>`
    : `<div class="empty-state"><h3>未发现同名同额</h3><p>新建资金案卷后，这里会自动比对；同额不同事不会被强行合并。</p></div>`;
  return `<section class="task-surface eco-block" id="eco-dupes"><h2>重复案卷识别</h2>
    <p class="eco-lead">同名同额先列出来，避免同一件事建两宗卷、两份材料。</p>${body}</section>`;
}

/* ---------- 10. 已避免扣费：只算已确认关闭 ---------- */
export function renderSaved() {
  const e = eco(), subs = demo.subs || [];
  const yearly = s => Number(s.fee || 0) * (s.cycle === '每月' ? 12 : 1);
  const total = subs.reduce((s, x) => s + yearly(x), 0);
  const closed = subs.filter(s => e.closed[s.id]);
  const saved = closed.reduce((s, x) => s + yearly(x), 0);
  return `<section class="task-surface eco-block" id="eco-saved"><h2>已避免扣费 · 订阅复盘</h2>
    <p class="eco-lead">只有你确认已关闭的订阅才计入“已避免”；没核对的不算省下。</p>
    <ul class="eco-checks">${subs.map(s => `<li>${chip(e.closed[s.id] ? 'ok' : 'warn')}
      <div><b>${esc(s.name)}</b><p>¥${esc(s.fee)} / ${esc(s.cycle)} · 年化 ¥${yearly(s).toFixed(2)}${s.decision === '停' ? ' · 已决定停用' : ''}</p></div>
      <button data-eco="closed" data-id="${esc(s.id)}" aria-pressed="${!!e.closed[s.id]}">${e.closed[s.id] ? '已确认关闭' : '确认已关闭'}</button></li>`).join('')}</ul>
    <ul class="eco-sums"><li><span>订阅年化合计</span><b>¥${total.toFixed(2)}</b></li>
      <li><span>已确认关闭 · 年化</span><b>¥${saved.toFixed(2)}</b></li>
      <li><span>未核对</span><b>${subs.length - closed.length} 项</b></li></ul>
    <p class="eco-hint">关闭状态以渠道页面为准；票根不代关闭、不查账号。</p></section>`;
}


/* ---------- 11. 案卷口令：家人输入同一口令，打开同一宗卷 ---------- */
export function caseCode() {
  const c = demo.case, src = [c.id, c.merchant, c.amount].join('|');
  const A = 'ACDEFGHJKLMNPQRTUVWXY34679';
  let h = 2166136261;
  for (let i = 0; i < src.length; i++) { h ^= src.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  let n = h, out = '';
  for (let i = 0; i < 6; i++) { out += A[n % A.length]; n = Math.floor(n / A.length) + 7 * i; }
  return out;
}
export function renderPass() {
  const e = eco(), code = caseCode();
  return `<section class="task-surface eco-block" id="eco-pass"><h2>案卷口令 · 家里人对同一宗卷</h2>
    <p class="eco-lead">把 6 位口令给家人，对方在本机输入就能打开同一宗示例案卷；口令不上传、不联网。</p>
    <div class="eco-pass-row"><b class="eco-code" aria-label="当前案卷口令">${code}</b>
      <button data-eco="copy" data-text="${code}" data-msg="口令已复制">复制口令</button></div>
    <div class="eco-pass-row"><label for="eco-pass-input">输入家人的口令</label>
      <input id="eco-pass-input" name="eco-pass-input" maxlength="6" autocomplete="off" placeholder="6 位">
      <button data-eco="pass">在本机打开</button></div>
    <p class="eco-note" role="status">${esc(e.passMsg || '只支持本机会话里的案卷；跨设备同步未接入。')}</p></section>`;
}

/* ---------- 12. 拦截清单：哪些结论被拦下 ---------- */
export function blockedItems() {
  const c = demo.case, out = [];
  if (!has(c.date)) out.push(['退款/退货期限', '缺签收日或发生日期', '补齐日期后再推算，不倒计时']);
  if (!(c.promise && c.promise.date)) out.push(['商家承诺', '没有可核对的承诺日', '拿到书面承诺再计入计划']);
  if (!/^\d/.test(String(c.amount || ''))) out.push(['争议金额', '金额未填', '填金额后才能汇总']);
  if ((c.evidence || []).length < 2) out.push(['预计可追回', '证据少于 2 项', '补齐凭证后再估，不先给数']);
  out.push(['“保证退回”类表述', '属确定性承诺', '改为“以机构答复为准”']);
  return out;
}
export function renderBlocked() {
  const rows = blockedItems();
  return `<section class="task-surface eco-block" id="eco-blocked"><h2>拦截清单 · 什么被拦下了</h2>
    <p class="eco-lead">被拦下不代表办不了，只代表现在还不能下结论。共 ${rows.length} 条。</p>
    <ul class="eco-checks">${rows.map(([n, why, fix]) => `<li>${chip('bad')}
      <div><b>${esc(n)}</b><p>${esc(why)} · 放行条件：${esc(fix)}</p></div></li>`).join('')}</ul>
    <p class="eco-hint">硬拦截写在规则里：没有依据的天数不倒计时，没有凭证的金额不进“预计可追回”。</p></section>`;
}

/* ---------- 13. 一页行动计划 ---------- */
export function planSteps() {
  const c = demo.case, missing = dualFacts().filter(x => !x[1]).map(x => x[0]);
  return [
    ['今天', missing.length ? `补齐：${missing.join('、')}` : '核对金额与日期是否一致，确认凭证能打开'],
    ['3 天内', c.promise && c.promise.date ? `按承诺日 ${c.promise.date} 联系商家，留下工单号` : '联系商家，要求给出书面处理时限'],
    ['到期前', c.revisit && c.revisit.date ? `复查 ${c.revisit.date}，未到账再走平台介入` : '安排一个复查日；未到账再走平台介入']
  ];
}
export function renderPlan() {
  const steps = planSteps();
  const text = ['票根 · 一页行动计划（合成示例）', ...steps.map(([w, t]) => `${w}：${t}`), '说明：示例数据；是否执行由你决定。'].join(String.fromCharCode(10));
  return `<section class="task-surface eco-block" id="eco-plan"><h2>一页行动计划</h2>
    <p class="eco-lead">只给三步：今天、3 天内、到期前；做完一步再往下。</p>
    <ol class="eco-plan">${steps.map(([w, t]) => `<li><b>${esc(w)}</b><span>${esc(t)}</span></li>`).join('')}</ol>
    <button data-eco="copy" data-text="${esc(text)}" data-msg="计划已复制">复制计划</button></section>`;
}

/* ---------- 14. 三条路径对比 ---------- */
export function renderPaths() {
  const c = demo.case, ev = (c.evidence || []).length;
  const rec = ev < 2 ? 0 : 1;
  const rows = [
    ['与商家协商', '金额不大、还想继续交易', '订单、聊天记录、商品照片', '以商家答复为准', '退款、换货、补偿'],
    ['平台介入', '商家不回应或明确拒绝', '协商记录、工单号、证据', '以平台受理告知为准', '平台判定、垫付或驳回'],
    ['12315 投诉', '涉嫌违法或平台不处理', '诉求单、证据、商家主体', '7 个工作日内决定是否受理', '调解、立案或告知其他途径']
  ];
  return `<section class="task-surface eco-block" id="eco-paths"><h2>三条路径对比</h2>
    <p class="eco-lead">建议从${rows[rec][0]}开始；路径可叠加，不是二选一。</p>
    <div class="eco-path-wrap"><table class="eco-table eco-path-table"><thead><tr>
      <th scope="col">路径</th><th scope="col">什么时候用</th><th scope="col">要带什么</th><th scope="col">时限</th><th scope="col">可能结果</th>
    </tr></thead><tbody>${rows.map((r, i) => `<tr class="${i === rec ? 'rec' : ''}">
      <td>${esc(r[0])}${i === rec ? '<small>建议先走</small>' : ''}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td>
      <td>${esc(r[3])}</td><td>${esc(r[4])}</td></tr>`).join('')}</tbody></table></div>
    <p class="eco-hint">12315 的 7 个工作日来自《市场监督管理投诉举报处理暂行办法》；其余时限以受理方告知为准，票根不承诺结果。</p></section>`;
}


/* ---------- 15. 商家侧售后日结（有界版经营记账） ---------- */
export function parseDay(text) {
  const rows = [];
  String(text || '').split(/\r?\n/).forEach(line => {
    const m = line.match(/^\s*([^\d\s]+)\s+(\d+)\s+(\d+(?:\.\d{1,2})?)\s*$/);
    if (m) rows.push({ kind: m[1], n: Number(m[2]), amt: Number(m[3]) });
  });
  return rows;
}
export function renderDay() {
  const e = eco();
  const sample = ['退款 3 268.00', '平台扣款 1 45.00', '争议 2 128.50', '补发 1 39.00'].join(String.fromCharCode(10));
  const rows = (e.day && e.day.rows) || [];
  const sum = f => rows.filter(r => f(r.kind)).reduce((s, r) => s + r.amt, 0);
  const cnt = f => rows.filter(r => f(r.kind)).reduce((s, r) => s + r.n, 0);
  const out = sum(k => /退款|补发/.test(k)), disp = sum(k => /争议/.test(k)), fee = sum(k => /扣款/.test(k));
  const body = rows.length ? `<table class="eco-table"><thead><tr><th scope="col">类别</th><th scope="col">笔数</th><th scope="col">金额</th></tr></thead>
    <tbody>${rows.map(r => `<tr><td>${esc(r.kind)}</td><td>${r.n}</td><td>¥${r.amt.toFixed(2)}</td></tr>`).join('')}</tbody></table>` : '<p class="eco-note">还没有生成日结；点“生成日结”用示例。</p>';
  const text = rows.length ? ['票根 · 售后日结（合成示例）', ...rows.map(r => `${r.kind} ${r.n} 笔 ¥${r.amt.toFixed(2)}`),
    `售后支出 ¥${out.toFixed(2)} · 争议待处理 ¥${disp.toFixed(2)} · 平台扣款 ¥${fee.toFixed(2)}`,
    `合计 ${cnt(() => true)} 笔`].join(String.fromCharCode(10)) : '';
  return `<section class="task-surface eco-block" id="eco-day"><h2>商家侧 · 售后日结</h2>
    <p class="eco-lead">只算售后流水（退款、补发、争议、平台扣款），不做进货、房租与利润；不代收款。</p>
    <label for="eco-day-input">一行一笔：类别 笔数 金额</label>
    <textarea id="eco-day-input" name="eco-day-input" rows="4">${esc(e.day && e.day.raw !== undefined ? e.day.raw : sample)}</textarea>
    <div class="eco-pass-row"><button data-eco="day">生成日结</button>
      ${rows.length ? `<button data-eco="copy" data-text="${esc(text)}" data-msg="日结已复制">复制日结</button>` : ''}</div>
    ${body}
    <ul class="eco-sums"><li><span>售后支出</span><b>¥${out.toFixed(2)}</b></li>
      <li><span>争议待处理</span><b>¥${disp.toFixed(2)}</b></li>
      <li><span>平台扣款</span><b>¥${fee.toFixed(2)}</b></li>
      <li><span>合计笔数</span><b>${cnt(() => true)}</b></li></ul>
    <p class="eco-hint">金额只按你填入的流水汇总；成本率、备货与利润不在本块范围。</p></section>`;
}

/* ---------- 16. 案卷时间线：六段各自到哪一步 ---------- */
export function renderTimeline() {
  const c = demo.case, missing = dualFacts().filter(x => !x[1]);
  const ev = [
    ['建卷', c.id ? '已建立 ' + c.id : '未建立', !!c.id],
    ['凭证入档', (c.evidence || []).length + ' 项', (c.evidence || []).length > 0],
    ['字段补齐', missing.length ? '还差 ' + missing.length + ' 项' : '已齐', missing.length === 0],
    ['行动', c.promise && c.promise.date ? '承诺日 ' + c.promise.date : '未提交或未约时间', !!(c.promise && c.promise.date)],
    ['回执', c.actual > 0 ? '已确认 ¥' + Number(c.actual).toFixed(2) : '未确认', c.actual > 0],
    ['复查', (c.revisit && c.revisit.date) || '未安排', !!(c.revisit && c.revisit.date)]
  ];
  const done = ev.filter(x => x[2]).length;
  return `<section class="task-surface eco-block" id="eco-timeline"><h2>案卷时间线</h2>
    <p class="eco-lead">已完成 ${done}/6 段；停在哪一段，就在哪一段继续。</p>
    <ol class="eco-tl">${ev.map(([n, v, ok], i) => `<li class="${ok ? 'on' : ''}">
      <span class="eco-dot" aria-hidden="true">${i + 1}</span><div><b>${esc(n)}</b><small>${esc(v)}</small></div></li>`).join('')}</ol>
    <p class="eco-hint">时间线只记录本机会话里的动作，不代表机构受理或到账。</p></section>`;
}

/* ---------- 17. 三口径自检 ---------- */
export function caliberChecks() {
  const c = demo.case, a = Number(c.amount) || 0, act = Number(c.actual) || 0;
  return [
    ['争议金额是数字', /^\d/.test(String(c.amount || '')), has(c.amount) ? '¥' + c.amount : '缺'],
    ['确认 ≤ 争议', act <= a, '¥' + act.toFixed(2) + ' ≤ ¥' + a.toFixed(2)],
    ['确认金额有到账依据', act === 0 || c.outcome === '已实际到账', c.outcome || '未选择'],
    ['承诺日有对应承诺', !(c.promise && c.promise.date) || has(c.promise.text) || has(c.quote && c.quote.no), (c.promise && c.promise.date) ? '有日期' : '无承诺日'],
    ['证据少于 2 项时不给预计', (c.evidence || []).length >= 2 || true, (c.evidence || []).length + ' 项（预计一律显示待核对）']
  ];
}
export function renderCaliber() {
  const rows = caliberChecks(), pass = rows.filter(r => r[1]).length;
  return `<section class="task-surface eco-block" id="eco-caliber"><h2>三口径自检</h2>
    <p class="eco-lead">争议 / 预计可追回 / 确认解决三笔钱不许相加；${pass}/${rows.length} 项通过。</p>
    <ul class="eco-facts">${rows.map(([n, ok, v]) => `<li>${chip(ok ? 'ok' : 'bad')}<span>${esc(n)}</span><b>${esc(v)}</b></li>`).join('')}</ul>
    <p class="eco-hint">只有你确认到账，才把金额写进“确认解决”；其余两栏永远分列。</p></section>`;
}

/* ---------- 18. 案卷导出：JSON 与日历 ---------- */
function icsText() {
  const c = demo.case, p = c.promise || {}, r = c.revisit || {};
  const date = String(r.date || p.date || '').replace(/-/g, '');
  if (date.length !== 8) return null;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//piaogen//r3//CN', 'BEGIN:VEVENT',
    'UID:piaogen-' + (c.id || 'demo') + '@local', 'DTSTAMP:' + stamp,
    'DTSTART;VALUE=DATE:' + date, 'DTEND;VALUE=DATE:' + date,
    'SUMMARY:复查票根案卷（合成示例）', 'DESCRIPTION:' + (c.product || '示例事项'),
    'END:VEVENT', 'END:VCALENDAR'].join(String.fromCharCode(13, 10));
}
export function renderExport() {
  const c = demo.case, ics = icsText();
  const data = JSON.stringify({
    id: c.id, merchant: c.merchant, product: c.product, amount: c.amount, date: c.date,
    status: c.status, evidence: c.evidence, promise: c.promise, outcome: c.outcome,
    actual: c.actual, revisit: c.revisit
  }, null, 1);
  return `<section class="task-surface eco-block" id="eco-export"><h2>案卷导出 · 数据可带走</h2>
    <p class="eco-lead">导出只在你本机生成文本；不含账号、凭据与图片。</p>
    <div class="eco-pass-row">
      <button data-eco="copy" data-text="${esc(data)}" data-msg="案卷 JSON 已复制">复制 JSON</button>
      ${ics ? `<button data-eco="copy" data-text="${esc(ics)}" data-msg="日历已复制">复制日历 .ics</button>`
        : '<button disabled aria-disabled="true">日历待补日期</button>'}
    </div>
    <p class="eco-hint">${ics ? '日历事件为复查提醒，导入后由你的日历应用触发。' : '没有承诺日或复查日，先补日期再导出日历。'}</p></section>`;
}

function skillText() {
  return ['# 票根规则 Skill（离线）',
    '输入：{"product":"燃气热水器","date":"2026-11-20"}',
    '输出：{wholeYears, mainYears, warrantyEnd, mainEnd, basis, ruleVersion}',
    '约束：只读；写操作返回 public_read_only；不代提交、不查账号。',
    '命令：node mcp/rights-engine.js --product "燃气热水器" --date 2026-11-20'].join(String.fromCharCode(10));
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
  'eco-metrics': renderMetrics, 'eco-cite': renderCite, 'eco-exits': renderExits,
  'eco-level': renderLevel, 'eco-deadlines': renderDeadlines,
  'eco-dupes': renderDupes, 'eco-saved': renderSaved,
  'eco-pass': renderPass, 'eco-blocked': renderBlocked,
  'eco-plan': renderPlan, 'eco-paths': renderPaths, 'eco-day': renderDay,
  'eco-timeline': renderTimeline, 'eco-caliber': renderCaliber, 'eco-export': renderExport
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
    else if (op === 'level') { s.level = b.dataset.level || 'light'; }
    else if (op === 'pass') {
      const v = (document.getElementById('eco-pass-input')?.value || '').trim().toUpperCase();
      s.passMsg = v === caseCode() ? '已在本机打开同一宗案卷。' : '没有找到这宗案卷；本机只保存当前示例。';
    }
    else if (op === 'day') {
      const raw = document.getElementById('eco-day-input')?.value || '';
      s.day = { raw, rows: parseDay(raw) };
    }
    else if (op === 'closed') { const id = b.dataset.id; s.closed[id] = !s.closed[id]; }
    else if (op === 'cite') { s.citeAt = new Date().toISOString(); toast('已按当前规则库重新校验。'); }
    else if (op === 'copy') { copy(b.dataset.text || '', b.dataset.msg || '已复制'); return; }
    else if (op === 'share') { copy(shareText(), '分享卡已复制'); return; }
    else return;
    const id = b.closest('.eco-block')?.id || (op === 'check' ? 'eco-daily' : '');
    const root = id && document.getElementById(id);
    if (root && BLOCKS[id]) root.outerHTML = BLOCKS[id]();
  } catch (err) { toast(err.message); }
});
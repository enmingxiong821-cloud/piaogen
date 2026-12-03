/* 扩展工具与案卷共享会话，所有业务样例刷新重置。 */
import { demo, esc, go } from './demo-state.js';
import { auditRows, BILL_HEADER, assessRisk, calendarText, cents, dateOnly, evaluateReply, quantity, quote, required, yuan } from './case-checks.js';

const AS_OF = '2026-12-01';
const BILL_SAMPLE = `${BILL_HEADER}
2026-10-02,示例云盘,0.99,订阅,支付宝,DEMO-1
2026-11-02,示例云盘,25,订阅,支付宝,DEMO-2
2026-11-02,示例云盘,25,订阅,银行卡,DEMO-2
2026-12-02,示例云盘,25,订阅,支付宝,DEMO-3
2026-12-01,示例还款,100,还款,支付宝,DEMO-4
2026-12-02,示例商店,8,退款,支付宝,DEMO-5`;
const deadlineSamples = [
  {id:'demo-return', title:'示例耳机退货', date:'2026-12-02', source:'合成订单页明示截止日 2026-12-02', kind:'退货'},
  {id:'demo-price', title:'示例电饭煲价保', date:'2026-12-04', source:'合成价保条款明示截止日 2026-12-04', kind:'价保'},
  {id:'demo-renewal', title:'示例云盘下次扣款', date:'2026-12-05', source:'合成扣款协议显示下次扣款日 2026-12-05', kind:'续费'},
  {id:'demo-insurance', title:'家人保单', date:null, source:'缺实际签收日期与合同条款', kind:'保单'}
];
const fields = {
  reply: [['reply','商家回复原话','area','示例商家：我们会在 12 月 3 日前核对退款。'],['promised','你核对的承诺日','date','2026-12-03'],['asOf','本次复查日','date','2026-12-04'],['amount','候选流水入账金额','money','100.00']],
  ledger: [['rows','合成账单 CSV','area',BILL_SAMPLE],['merchant','复查服务','text','示例云盘'],['closed','已核对的关闭日','date','2026-11-20'],['usage','这项订阅还用吗','select','待确认','待确认','经常用','偶尔用','不用了']],
  household: [['item','用品名称','text','示例牛奶'],['stock','现有数量','number','3'],['daily','每天用量（整数）','number','2'],['target','希望够用天数','number','7'],['pack','每包装数量','number','6'],['budget','这次预算（元）','money','60'],['price','你核对的每包价格（元）','money','18']],
  risk: [['text','通知或话术（只填合成描述）','area','示例：有人让我共享屏幕并报出验证码来关闭免密支付。']],
  contract: [['excerpt','条款摘录','area','示例：年卡开通后不得转让，提前终止按门店通知执行。'],['paid','预付金额（元）','money','600'],['used','你核对的已用金额（元）','money','120'],['party','合同主体（可留空）','text','']],
  quote: [['items','项目,数量,单价（每行一项）','area','示例上门诊断,1,50\n示例配件,2,35']],
  policy: [['name','保单代称','text','示例家人保单'],['received','签收日','date',''],['source','条款或签收凭证','text',''],['deadline','合同明示截止日','date',''],['renewal','记载的缴费日','date','2026-12-10']],
  evidence: [['merchant','已核实主体（可留空）','text','示例商户'],['request','本次诉求','text','请核对交易并告知尚缺的凭证'],['fact','原文证据片段','area','示例商家：请补充订单付款凭证。'],['source','出处','text','合成客服对话'],['checked','事实已经核对','select','待核对','待核对','已核对'],['context','办理场景','select','商家售后','商家售后','支付退款','自动续费','预付卡','保险保单']]
};
export const WORKBENCH = Object.freeze({
  deadlines:['到期清单','退货、价保、续费按明示日期排列'],
  ledger:['扣费证据核对','追到每笔原始行，复查关闭后扣费'],
  reply:['商家回复与到账复查','留原话、核对承诺日与候选入账'],
  evidence:['事实与渠道核对','核实主体、区分事实状态、带材料找对应渠道'],
  policy:['家庭保单台账','分别核对签收、缴费和合同明示期'],
  household:['家庭补货清单','按库存、使用量和预算准备购买清单'],
  risk:['防诈核验卡','大字给出当下行动，默认最少信息分享'],
  contract:['签约前核对','检查主体、费用、终止与书面约定'],
  quote:['报价与版本回执','核对分项，确认版本后查看改价差异']
});
const entries = Object.entries(WORKBENCH);
const progress = { results: {}, drafts: {}, checked: {}, receipts: new Set(), receipt: null, quotation: null, confirmedQuote: null, quoteHistory: [], quoteVersion: 0, householdConfirmed: null };
const control = (id, text, cls = '') => `<button type="button" class="${cls}" data-check-open="${id}">${text}</button>`;
const action = (id, text, cls = '') => `<button type="button" class="${cls}" data-check-action="${id}">${text}</button>`;
const textList = items => `<ul class="check-points">${items.map(item => `<li>${esc(item)}</li>`).join('')}</ul>`;
const kv = pairs => `<dl class="check-facts">${pairs.map(([name, value]) => `<div><dt>${esc(name)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;

export function renderCheckDirectory() {
  return `<section class="task-surface check-directory" aria-labelledby="check-directory-title"><h2 id="check-directory-title">继续核对</h2><ul class="detail-list">${entries.map(([id,[name, description]]) => `<li><div><b>${name}</b><p>${description}</p></div>${control(id, '打开<span class="visually-hidden">'+name+'</span>')}</li>`).join('')}</ul></section>`;
}

export function renderTodayChecks() {
  return `<section class="task-surface check-today" aria-label="快速核对"><h2>有一份凭证，先看下一步</h2><div class="actions">${control('deadlines','看示例到期清单')}${control('ledger','核对一笔扣费')}${control('risk','核验可疑通知')}</div></section>`;
}

export function renderCaseChecks() {
  const receipt = progress.receipt;
  return `<section class="task-surface check-context"><h2>接着核对回复</h2><p>${receipt ? `上次复查 ${esc(receipt.asOf)} · ${esc(receipt.payment)}` : '保留商家原话和核对日期，方便下次回来检查。'}</p>${receipt?`<details><summary>查看上次复查原话</summary>${kv([['商家原话',receipt.reply],['承诺日',receipt.promised||'待核对'],['候选入账',yuan(receipt.observation)]])}</details>`:''}<div class="actions">${control('reply','核对商家回复')}${control('evidence','核对事实和渠道')}</div></section>`;
}

function field([name, label, type, initial, ...options], values) {
  const value = esc(values[name] ?? initial);
  const attrs = `id="check-${name}" name="${name}"`;
  const controlHtml = type === 'area' ? `<textarea ${attrs} rows="5" maxlength="24000">${value}</textarea>` :
    type === 'select' ? `<select ${attrs}>${options.map(option=>`<option${value===option?' selected':''}>${option}</option>`).join('')}</select>` :
    `<input ${attrs} type="${type === 'date' ? 'date' : 'text'}" ${['money','number'].includes(type)?`inputmode="${type==='money'?'decimal':'numeric'}"`:''} value="${value}" maxlength="600">`;
  return `<div class="field"><label for="check-${name}">${label}</label>${controlHtml}</div>`;
}

function deadlines() {
  return `<p class="check-subtle">演练日期 ${AS_OF}。按例示凭证明示日期排序。</p><ol class="check-list">${deadlineSamples.map(item=>`<li><div class="check-row"><div><small>${item.kind} · 合成示例</small><h2>${item.title}</h2><p>${item.date || '日期待核对'}</p></div>${item.date?action('ics:'+item.id,'导出日历'):go('核对保单','financeCase')}</div><details><summary>查看日期依据</summary><p>${item.source}</p></details></li>`).join('')}</ol><div class="actions"><button type="button" data-tool="return">核对另一笔退货</button><button type="button" data-tool="compare">核对自己的价差</button></div>`;
}

export function renderWorkbench(id) {
  const [name, description] = WORKBENCH[id];
  return `<section class="check-workbench" data-check-screen="${id}"><header class="route-lead"><div><span class="page-kicker">办事台 · 合成示例</span><h1 tabindex="-1">${name}</h1><p>${description}</p></div><button type="button" data-check-close>返回上一步</button></header><div class="task-surface check-content">${id==='deadlines'?deadlines():`<form id="check-form" data-check-form="${id}" novalidate><div class="field-grid">${fields[id].map(f=>field(f,progress.drafts[id]||{})).join('')}</div><p id="check-error" class="error" role="alert" hidden></p><button type="submit" class="primary">${id==='quote'?'生成报价版本':'查看核对结果'}</button></form><div id="check-result" aria-live="polite">${progress.results[id]||''}</div>`}</div></section>`;
}

function ledgerResult(values) {
  const bill = auditRows(values.rows, values);
  return `<h2>扣费核对结果</h2>${kv([['纳入消费支出',yuan(bill.gross)],['本次识别服务',`${bill.services} 项`],['关闭后扣款候选',`${bill.matched.length} 笔`],['使用频率',values.usage]])}${bill.services===0?'<p>本次没有标记为订阅的条目。检查账期、退款行和数据来源。</p>':''}<ol class="check-list">${bill.rows.map(row=>`<li><details><summary>第 ${row.line} 行 · ${esc(row.merchant)} · ${yuan(row.amount)}</summary><p>${esc(row.date)} · ${esc(row.channel)} · ${esc(row.kind)}</p>${textList(row.reasons)}</details></li>`).join('')}</ol><div class="actions">${action('renew','填入续费案卷')}<button type="button" data-tool="renew">查看停、降、留选项</button></div>`;
}

function replyResult(values) {
  const result = evaluateReply(values.reply,values.promised,values.asOf,values.amount,demo.case.amount);
  return `<h2>复查准备用</h2>${kv([['商家原话',result.reply],['承诺日',result.promised || '待核对'],['进度',result.overdue?'已过承诺日，建议核对原回执':result.promised?'承诺日尚未经过':'承诺日待核对'],['入账候选',`${yuan(result.observation)} · ${result.payment}`],['案卷已确认金额',yuan(cents(String(demo.case.actual))) ]])}<div class="actions">${action('reply','把本次复查挂到示例案卷')}${go('前往回执确认','done')}</div>`;
}

function householdResult(values) {
  const item = required(values.item,'用品');
  const stock = quantity(values.stock,'库存'), daily = quantity(values.daily,'日用量',1), target = quantity(values.target,'目标天数',1), pack = quantity(values.pack,'每包装数量',1);
  const budget = cents(values.budget,'预算'), price = cents(values.price,'每包价格');
  const packages = Math.ceil(Math.max(0,daily*target-stock)/pack);
  const total = packages*price;
  if (!Number.isSafeInteger(total)) throw new Error('数量与金额组合过大，请缩小范围。');
  return `<h2>补货清单</h2>${kv([['用品',item],['预计可用',`${Math.floor(stock/daily)} 天`],['建议采购',`${packages} 包`],['价格参考',yuan(total)],['预算核对',total>budget?'超出预算，请调整数量或报价':'在已填预算内']])}<p>数量和价格来自手动输入。家人可核对计划，采购由本人处理。</p>${progress.householdConfirmed===JSON.stringify(values)?'<p role="status">已确认这份清单 · 仅本次会话</p>':total<=budget?action('household','确认这份合成清单'):''}`;
}

function riskResult(values) {
  const rules = assessRisk(values.text);
  return `<h2 class="check-risk-title">${rules.length?'先停下操作':'先核对来源'}</h2><p>${rules.length?'使用自己打开的官方应用核对。':'仅根据填写描述检查了常见信号，仍要自行核对来源。'}</p>${textList(rules.length?rules:['暂未匹配所列规则'])}<div class="actions">${action('risk-speak','朗读核验建议')}${action('risk-copy','复制给家人')}${go('打开资金问题核对','financeCase')}</div>`;
}

function contractResult(values) {
  const paid=cents(values.paid,'预付金额'), used=cents(values.used,'已用金额');
  if (used>paid) throw new Error('已用金额大于预付金额，请核对凭证。');
  const excerpt = required(values.excerpt,'条款摘录',1000);
  return `<h2>签约前向商家确认</h2>${kv([['主体',values.party.trim()||'待商家书面确认'],['原句',excerpt],['未使用部分算术参考',`${yuan(paid-used)}，以合同及实际履行为准`]])}${textList(['确认收款主体和签约主体是否一致。','把费用、提前终止、已使用部分计算方式写入书面约定。','留存原条款与商家确认的补充约定。'])}<button type="button" data-tool="prepaid">转到储值卡核对</button>`;
}

function quoteResult() {
  const current=progress.quotation;
  const previous=progress.confirmedQuote;
  return `<h2>报价 v${current.version}</h2>${kv(current.items.map(row=>[row.item,`${row.units} × ${yuan(row.priceCents)} = ${yuan(row.sum)}`]))}${kv([['合计',yuan(current.total)],['确认状态',previous?.version===current.version?'当前示例版本已确认':previous?`已有确认版本 v${previous.version}，总额变化 ${current.total-previous.total<0?'−':'+'}${yuan(Math.abs(current.total-previous.total))}`:'待确认合成版本']])}<div class="actions">${action('quote','确认并保留此版本')}${action('quote-download','下载分项回执')}</div>${progress.quoteHistory.length?`<details><summary>已确认版本记录（${progress.quoteHistory.length}）</summary><ol data-quote-history>${progress.quoteHistory.map(q=>`<li>v${q.version} · ${yuan(q.total)}${textList(q.items.map(row=>`${row.item} · ${row.units} × ${yuan(row.priceCents)}`))}</li>`).join('')}</ol></details>`:''}`;
}

function policyResult(v){
  const name = required(v.name,'保单代称');
  for (const field of ['received','deadline','renewal']) if(v[field]&&!dateOnly(v[field])) throw new Error('保单日期格式无效，请核对。');
  const valid = Boolean(v.received && v.source.trim() && v.deadline);
  if (valid && v.deadline < v.received) throw new Error('明示截止日在签收前，请核对原凭证。');
  return `<h2>保单核对记录</h2>${kv([['保单',name],['签收',v.received||'待核对'],['合同明示截止',valid?v.deadline:'待核对，补齐签收和条款'],['缴费',v.renewal||'待核对'],['依据',v.source||'待补凭证']])}<p>退保状态和扣费状态分别由本人向机构核实。</p>${action('policy','填入保险案卷')}`;
}

const CHANNEL = {'商家售后':'订单商家 → 平台售后 → 核对 12315 适用范围','支付退款':'交易详情 → 支付机构公开客服','自动续费':'订购页 → 官方扣款协议管理','预付卡':'合同主体 → 商家客服 → 核对当地主管渠道','保险保单':'承保机构或保单服务页'};
function evidenceResult(v){
  const request=required(v.request,'诉求',240), fact=required(v.fact,'原文片段',600), source=v.source.trim();
  const phase=!source?'待补出处':v.checked==='已核对'?'证据支持':'待本人核对';
  return `<h2>材料与渠道核对</h2>${kv([['办理主体',v.merchant.trim()||'待补主体'],['原文片段',fact],['证据状态',phase],['出处',source||'待补'],['诉求',request],['参考路径',CHANNEL[v.context]||'先核实问题所属机构']])}<div class="actions">${action('evidence-material','带入沟通材料')}<button type="button" data-tool="channel">展开渠道清单</button></div>`;
}

const calculators = { ledger:ledgerResult, reply:replyResult, household:householdResult, risk:riskResult, contract:contractResult, policy:policyResult, evidence:evidenceResult,
  quote(values){const estimate=quote(values.items); const prior=progress.quotation; if(!prior||JSON.stringify(prior.items)!==JSON.stringify(estimate.items)) progress.quotation={...estimate,version:++progress.quoteVersion}; return quoteResult();} };

function download(name, text, mime='text/plain') {
  const url=URL.createObjectURL(new Blob([text],{type:mime}));
  const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
}

function paintResult(id) { document.querySelector('#check-result').innerHTML = progress.results[id]; }
const riskAdvice='先暂停付款与屏幕共享，再从自己打开的官方应用核对。';

export function mountWorkbench({open, close, finance, material, notice, confirm, pose}) {
  document.addEventListener('click', async event=>{
    const entry=event.target.closest('[data-check-open]');
    if(entry&&Object.hasOwn(WORKBENCH,entry.dataset.checkOpen)){open(entry.dataset.checkOpen);return;}
    if(event.target.closest('[data-check-close]')){close();return;}
    const button=event.target.closest('[data-check-action]');if(!button)return;
    const id=button.dataset.checkAction;
    try{
      if(id.startsWith('ics:')){const item=deadlineSamples.find(row=>row.id===id.slice(4));if(item)download(`${item.id}.ics`,calendarText(item),'text/calendar;charset=utf-8');return;}
      if(id==='reply'){
        const current=progress.checked.reply;
        const receipt=evaluateReply(current.reply,current.promised,current.asOf,current.amount,demo.case.amount);
        const signature=JSON.stringify(receipt);
        if(!progress.receipts.has(signature)){
          progress.receipts.add(signature);
          progress.receipt=receipt;
          demo.case.records.push(`例示复查 ${receipt.asOf} · ${receipt.payment} · ${receipt.promised ? '承诺日 '+receipt.promised : '承诺日待核对'}`);
        }
        notice('已挂接示例复查。确认金额维持原记录。');return;
      }
      if(id==='renew'){
        const values=progress.checked.ledger;
        const bill=auditRows(values.rows,values);
        const row=bill.matched.slice().sort((a,b)=>b.date.localeCompare(a.date)||b.line-a.line)[0];
        finance('renew',{serviceName:values.merchant.trim(),...(row?{disputeAmount:(row.amount/100).toFixed(2),afterCharge:(row.amount/100).toFixed(2)}:{}),...(values.closed?{closedStatus:'已自行关闭'}:{})});
        return;
      }
      if(id==='policy'){
        const values=progress.checked.policy;
        finance('insurance',{policyKind:values.name,signedDate:values.received,termSource:values.source,manualDeadline:values.received&&values.source.trim()?values.deadline:''});
        return;
      }
      if(id==='risk-speak'){if(!window.speechSynthesis)throw new Error('当前浏览器无法朗读。可以复制建议。');window.speechSynthesis.cancel();const message=new SpeechSynthesisUtterance(riskAdvice);message.lang='zh-CN';window.speechSynthesis.speak(message);return;}
      if(id==='risk-copy'){await navigator.clipboard.writeText(riskAdvice);notice('已复制核验建议。');return;}
      if(id==='evidence-material'){
        const v=progress.checked.evidence;
        material(`${v.request}\n\n主体：${v.merchant.trim()||'待核对'}\n原话：${v.fact}\n出处：${v.source.trim()||'待补'}\n事实状态：${v.source.trim()?v.checked:'待补出处'}\n参考路径：${CHANNEL[v.context]}`);
        return;
      }
      if(id==='household'){
        progress.householdConfirmed=JSON.stringify(progress.checked.household);
        progress.results.household=householdResult(progress.checked.household);
        paintResult('household');notice('已确认合成补货清单。');return;
      }
      if(id==='quote'){
        const snapshot=structuredClone(progress.quotation);
        confirm('确认合成报价',`<p>版本 v${snapshot.version} · ${yuan(snapshot.total)}</p>`,'确认版本',()=>{progress.confirmedQuote=snapshot;if(!progress.quoteHistory.some(q=>q.version===snapshot.version))progress.quoteHistory.push(snapshot);progress.results.quote=quoteResult();paintResult('quote');return true;});return;
      }
      if(id==='quote-download'){
        const q=progress.quotation;
        download(`piaogen-demo-quote-v${q.version}.txt`,['票根 · 合成报价回执',`版本 v${q.version}`,progress.confirmedQuote?.version===q.version?'示例已确认':'待确认',...q.items.map(row=>`${row.item} ${row.units} × ${yuan(row.priceCents)} = ${yuan(row.sum)}`),`合计 ${yuan(q.total)}`].join('\r\n'));
      }
    }catch(error){notice(error.message);}
  });
  document.addEventListener('input',event=>{
    const form=event.target.closest('#check-form');
    if(!form)return;
    const id=form.dataset.checkForm;
    progress.drafts[id]=Object.fromEntries(new FormData(form));
    if(progress.results[id]){
      delete progress.results[id];
      delete progress.checked[id];
      document.querySelector('#check-result').textContent='输入已改动，重新核对后可使用结果。';
    }
  });
  document.addEventListener('submit',event=>{
    const form=event.target.closest('#check-form');if(!form)return;
    event.preventDefault();
    const id=form.dataset.checkForm;
    const error=form.querySelector('#check-error');
    try{
      const values=Object.fromEntries(new FormData(form));
      const html=calculators[id](values);
      progress.results[id]=html;
      progress.drafts[id]=values;
      progress.checked[id]=values;
      paintResult(id);error.hidden=true;error.textContent='';
      pose('success','我把本次核对结果放在表单下方。');
    }catch(exception){error.textContent=exception.message;error.hidden=false;document.querySelector('#check-result').replaceChildren();}
  });
}

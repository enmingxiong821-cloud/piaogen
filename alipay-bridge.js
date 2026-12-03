/* 支付宝入口参数桥：只解析来源线索，不验真、不登录、不代下单、不预填未经确认的金额。 */
const FIELDS={from:'来源页',biz:'业务类型',order:'订单号',amount:'金额',date:'日期'};
const CONSUME=['refund','price','consume','hubei','order','goods'];
const FINANCE=['renew','credit','insurance','loan','installment','bill'];
const ORDER_RE=/^[A-Za-z0-9_-]{4,64}$/;
const AMOUNT_RE=/^\d{1,7}(\.\d{1,2})?$/;
const DATE_RE=/^20\d{2}-\d{2}-\d{2}$/;

function clean(v,max=64){return String(v??'').trim().slice(0,max);}

/* 解析 ?from=&biz=&order=&amount=&date=；任何一项不合法就丢弃该项并记录原因。 */
export function parseEntry(search){
  let q;
  try{q=new URLSearchParams(search||'');}catch{return null;}
  const raw={},dropped=[];
  for(const k of Object.keys(FIELDS)){
    const v=clean(q.get(k));
    if(!v)continue;
    if(k==='order'&&!ORDER_RE.test(v)){dropped.push('订单号格式不符');continue;}
    if(k==='amount'&&(!AMOUNT_RE.test(v)||Number(v)<=0||Number(v)>1000000)){dropped.push('金额格式不符');continue;}
    if(k==='date'&&!DATE_RE.test(v)){dropped.push('日期格式不符');continue;}
    raw[k]=v;
  }
  if(!Object.keys(raw).length&&!dropped.length)return null;
  return {raw,dropped,verified:false};
}

/* 决定落到哪一宗案卷：只按业务类型分流，不按金额猜。 */
export function targetOf(entry){
  const biz=String(entry?.raw?.biz||'').toLowerCase();
  if(FINANCE.includes(biz))return 'financeCase';
  if(CONSUME.includes(biz))return 'case';
  return 'case';
}

/* 资金类 biz → 六类资金案卷；入口只做预填线索，不落消费案卷、不建案、不提交。 */
const BIZ_FINANCE={renew:'renew',credit:'card',insurance:'insurance',loan:'installment',installment:'installment',bill:'payment'};

/* 写进会话示例，标明日志；verified 恒为 false，金额与日期只在合法时采用。 */
export function applyEntry(entry,demo){
  if(!entry)return false;
  const r=entry.raw;
  const biz=String(r.biz||'').toLowerCase();
  const financeType=BIZ_FINANCE[biz]||null;
  demo.entry={...entry,target:financeType?'financeCase':targetOf(entry),financeType};
  if(financeType){
    demo.financeType=financeType;
    const draft={};
    if(financeType==='insurance'){if(r.amount)draft.premium=r.amount;if(r.date)draft.signedDate=r.date;}
    if(financeType==='installment'){if(r.amount)draft.principal=r.amount;}
    if(financeType==='card'){if(r.date)draft.postedDate=r.date;draft.reason='来自支付宝入口（待本人核对）';}
    if(financeType==='renew'){if(r.amount)draft.reminderAmount=r.amount;if(r.date)draft.discoveredDate=r.date;}
    if(financeType==='payment'){draft.reason='来自支付宝入口（待本人核对）';}
    demo.drafts['finance:'+financeType]={...(demo.drafts['finance:'+financeType]||{}),...draft};
    demo.financeEntry={from:r.from||'',biz:r.biz||'',order:r.order||'',amount:r.amount||'',date:r.date||'',dropped:entry.dropped||[]};
    return true;
  }
  if(r.amount)demo.case.amount=r.amount;
  if(r.date)demo.case.date=r.date;
  if(r.order)demo.case.order=r.order;
  const bits=[r.from&&'来源页 '+r.from,r.biz&&'业务类型 '+r.biz,r.order&&'订单号 '+r.order,r.amount&&'金额 ¥'+r.amount,r.date&&'日期 '+r.date].filter(Boolean).join('；');
  demo.case.records.unshift('来自支付宝入口参数（待本人核对，不是验真）：'+(bits||'仅来源页'));
  demo.case.evidenceMeta['入口参数']={source:'支付宝入口参数 · 未验真',status:'待本人核对',purpose:'确认这宗案卷来自哪次入口，不证明交易成立'};
  if(!demo.case.evidence.includes('入口参数'))demo.case.evidence.push('入口参数');
  demo.case.factsRevision++;
  demo.case.reviewedRevision=null;
  return true;
}

/* 页面上的来源条：恒定显示“不是验真”。 */
export function entryText(entry){
  if(!entry)return '';
  const r=entry.raw,parts=[];
  if(r.from)parts.push('来源页 '+r.from);
  if(r.biz)parts.push('业务类型 '+r.biz);
  if(r.order)parts.push('订单 '+r.order);
  if(r.amount)parts.push('金额 ¥'+r.amount);
  if(r.date)parts.push('日期 '+r.date);
  if(entry.dropped.length)parts.push('已丢弃：'+entry.dropped.join('、'));
  return parts.join(' · ')||'仅来源页';
}

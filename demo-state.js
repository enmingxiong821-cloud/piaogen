/* 仅合成示例的会话状态；刷新重置，不接触生产或长期记忆。 */
export const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const demo={
 drafts:{},history:[],financeCases:{},financeType:'payment',tool:null,publicPage:null,
 query:'',filter:'全部',asset:'资产',month:'2026-12',member:'全部成员',rightsQuery:'',rightsCategory:'全部',testStep:0,
 case:{id:'PG-DEMO-001',merchant:'示例商户',product:'护眼台灯',amount:'428.00',date:'',status:'待补证',actual:0,outcome:'等待回复',evidence:['订单摘要'],evidenceMeta:{'订单摘要':{source:'样板预置 · 合成示例',status:'待本人核对',purpose:'确认商品、商户与订单信息',capturedAt:'2026-12-03 09:00',hash:'预置'}},handler:'未认领',reviewedRevision:null,factsRevision:0,revisit:null,records:['建立合成示例案卷；未联系商家。'],audience:'商家客服',promise:{text:'商家客服承诺 7 日内退款到原支付方式',date:'2026-12-10',status:'等待到期',checkedAt:null},quote:{no:'PG-DEMO-001-W01',items:[{name:'台灯',amount:'399.00'},{name:'运费',amount:'29.00'}],locked:false,lockedAt:null,lockedTotal:null},refunds:{orders:[{id:'r1',short:'A · 围巾',name:'售后单 A · 围巾',expected:'39.00'},{id:'r2',short:'B · 手套',name:'售后单 B · 手套',expected:'39.00'}],flows:[{id:'f1',amount:'39.00',date:'2026-11-28',orderId:null}]}},
 selected:['lamp'],removed:false,undoEvidence:null,undoEvidenceMeta:null,todayDone:false,
 bill:null,intake:null,elder:localStorage.getItem('pg-elder')==='1',masked:null,
 subs:[{id:'s1',name:'视频会员',fee:'25.00',cycle:'每月',lastUsed:'2026-10-02',auto:true,decision:'未定'},{id:'s2',name:'云存储',fee:'12.00',cycle:'每月',lastUsed:'2026-11-28',auto:true,decision:'未定'},{id:'s3',name:'健身卡',fee:'199.00',cycle:'每年',lastUsed:'2026-06-01',auto:true,decision:'未定'}],
 preSign:{},entry:null,uv:{id:'',start:null,tasks:{}}
};
export function readFields(root){return Object.fromEntries([...root.querySelectorAll('input[name],textarea[name],select[name]')].map(e=>[e.name,e.type==='checkbox'?e.checked:e.value]));}
export function capture(root,key){if(root)demo.drafts[key]=readFields(root);}
export function draft(key){return demo.drafts[key]||{};}
export function recordOutcome(outcome,amount){const actual=outcome==='已实际到账'?Number(amount):0;if(outcome==='已实际到账'&&(!/^\d+(\.\d{1,2})?$/.test(String(amount))||actual<=0))throw new Error('请填大于0、最多两位小数的实际到账金额。');const signature=outcome+'|'+actual;if(demo.case.signature===signature)return false;demo.case.signature=signature;demo.case.factsRevision++;demo.case.reviewedRevision=null;demo.case.actual=actual;demo.case.outcome=outcome;demo.case.status=outcome==='已实际到账'||outcome==='已解决但无到账'?'示例已记录':outcome;demo.case.records.push('示例记录：'+outcome+(actual?' · ¥'+actual.toFixed(2):''));return true;}
/* 本机内容指纹：优先 WebCrypto SHA-256 取前 8 位；不可用时回退 FNV-1a。
   只用于证明“这份证据入档时是什么内容”，不传服务器，不做验真。 */
export async function hash8(text){
  const s=String(text??'');
  try{
    if(globalThis.crypto?.subtle){
      const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
      return [...new Uint8Array(buf)].slice(0,4).map(b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
    }
  }catch(e){}
  let h=0x811c9dc5;
  for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}
  return h.toString(16).toUpperCase().padStart(8,'0');
}
export function stampNow(){const d=new Date();const p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;}
/* 证据入档：按名称去重，写入取证时间与内容指纹。同名证据不重复入档。 */
export async function addEvidence(name,{source,status='待本人核对',purpose,content}={}){
  if(demo.case.evidence.includes(name))return {ok:false,reason:'duplicate',name};
  const seed=content||[name,demo.case.id,demo.case.merchant,demo.case.amount,demo.case.date].join('|');
  demo.case.evidence.push(name);
  demo.case.evidenceMeta[name]={source:source||'手动添加的固定合成样例 · 未读取文件',status,purpose:purpose||'待补充用途',capturedAt:stampNow(),hash:await hash8(seed)};
  demo.case.factsRevision++;
  demo.case.reviewedRevision=null;
  return {ok:true,name};
}
/* 会话内已记录的资金案卷：列表、搜索、报告共用同一份；不含真实机构数据。 */
export function fundCases(){
  return Object.entries(demo.financeCases||{}).map(([type,v])=>({
    type,
    name:String(v.institution||v.serviceName||v.merchant||v.companyName||'未命名机构'),
    amount:String(v.disputeAmount||v.reminderAmount||v.premium||v.principal||v.refundAmount||''),
    date:String(v.transactionDate||v.discoveredDate||v.signedDate||''),
    status:String(v.status||'待核对'),
    channel:String(v.channel||''),
    summary:String(v.summary||'')
  }));
}
export const owners={today:'today',audit:'today',import:'today',parsing:'today',triage:'today',result:'today',case:'cases',cases:'cases',toolbox:'today',assets:'assets',financeCase:'assets',action:'cases',done:'cases',settings:'settings',annual:'assets',testkit:'settings',rights:'today',ai:'ai'};
export const money=()=>{const c=demo.case,checks=[c.evidence.includes('付款凭证'),!!c.date,!!(c.promise&&c.promise.date),!!(c.quote&&c.quote.no)],n=checks.filter(Boolean).length,level=n>=4?'高':n>=2?'中':'低',tone=n>=4?'ok':n>=2?'warn':'danger';return `<div class="money-block"><div class="money" aria-label="金额口径分别列示"><div><span>争议金额 · 示例</span><b>¥${esc(c.amount)}</b></div><div><span>预计可追回 · 待核对</span><b>—</b></div><div><span>确认解决 · 示例记录</span><b>¥${c.actual.toFixed(2)}</b></div></div><details class="money-math"><summary>这笔怎么算的</summary><ul><li><span>订单金额</span><b>¥${esc(c.amount)}</b></li><li><span>已确认退款</span><b>¥${c.actual.toFixed(2)}</b></li><li><span>待核对差额</span><b>${c.actual>=Number(c.amount)?'¥0.00':'待核对'}</b></li></ul><small>待核对差额 = 订单金额 − 已确认退款；商家承诺只进时间线，不提前算成到账。</small></details><p class="money-confidence"><span class="status-pill ${tone}">依据置信度 ${level}</span> 已齐 ${n}/4 项：付款凭证 / 交易日期 / 承诺日 / 工单号。依据越少，预计越只能停在待核对。</p><small class="money-rule">整笔类与差额类不叠加：同一笔只按较大者计一次；争议、预计、确认三口径不相加。</small></div>`;};
export function field(name,label,value='',help='',type='text'){return `<div class="field"><label for="${name}">${label}</label><input id="${name}" name="${name}" type="${type}" value="${esc(value)}" aria-describedby="${name}-help"><small id="${name}-help">${help}</small></div>`;}
export const go=(text,route,primary=false)=>`<button ${primary?'class="primary" ':''}data-route="${route}">${text}</button>`;
export const note=text=>`<div class="notice">${text}</div>`;
export function row(title,desc,button=''){return `<li><div><strong>${title}</strong><p>${desc}</p></div>${button}</li>`;}

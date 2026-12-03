/* 任务驱动的本地伙伴：只接收可观察UI事件，不读私密字段、不联网、不改变案卷。 */
const TASKS={
 import:['inspect','先选一份凭证，我陪你核对。','[data-source]'],
 parsing:['inspect','日期没写清也没关系，先留待核对。','#draft-date'],
 triage:['inspect','重复记录已经分开，选你要整理的那一条。','#import-row'],
 result:['guide','条件还没齐，先去补付款凭证。','[data-route="import"]'],
 case:['guide','先看看证据夹，缺什么就补什么。','[data-do="add-evidence"]'],
 financeCase:['inspect','先选问题类型，再核对机构与金额。','#finance-types'],
 action:['inspect','发出去之前，再看一遍材料。','#package-form'],
 done:['listen','实际结果是什么？等你确认后再记录。','#outcome'],
 audit:['guide','这次想照顾谁？你选范围，我帮你梳理。','#audit-member']
};
export function initTaskBehavior({viewer,canAct=()=>true,onState=()=>{}}){
 let current='idle',lastRoute='',typingTimer=null,returnTimer=null,tipTimer=null,target=null,highlight=null;
 let generation=0,lastKey='',lastTime=0;
 const events=new AbortController(),signal=events.signal;
 const speech=document.querySelector('#speech'),stage=document.querySelector('#companion');
 const tip=document.createElement('div');tip.className='task-companion-tip';tip.hidden=true;
 tip.innerHTML='<p role="status"></p><div><button type="button" data-task-follow>带我去</button><button type="button" data-task-dismiss aria-label="收起伙伴提示">收起</button></div>';
 document.querySelector('.cw-root').append(tip);
 function setPose(kind){try{viewer.setState(kind);}catch(error){const box=document.querySelector('#model-error');box.hidden=false;box.textContent='角色渲染暂不可用，任务与文字操作仍可继续。';}}
 function clear(){clearTimeout(typingTimer);clearTimeout(returnTimer);clearTimeout(tipTimer);highlight?.classList.remove('task-attention');highlight=null;tip.hidden=true;}
 function emit(kind,text,{key=kind,targetSelector=null,hold=false,proactive=false}={}){
  if(!canAct()||document.hidden)return false;
  const now=Date.now();if(key===lastKey&&now-lastTime<4500)return false;
  clear();generation++;lastKey=key;lastTime=now;current=kind;target=targetSelector;
  viewer.faceUser?.();setPose(kind);stage.dataset.taskState=kind;onState(kind);
  if(text)speech.textContent=text;
  // 跨页气泡只有任务状态变化才出现；不打断输入，不循环催办。
  if(proactive&&lastRoute!=='ai'&&!document.activeElement?.matches('input,textarea,select')){
   tip.querySelector('p').textContent=text;tip.querySelector('[data-task-follow]').hidden=!targetSelector;tip.hidden=false;
   tipTimer=setTimeout(()=>{tip.hidden=true;},10000);
  }
  if(!hold){const token=generation;returnTimer=setTimeout(()=>{if(token===generation&&canAct()&&!document.hidden){current='idle';setPose('idle');stage.dataset.taskState='idle';onState('idle');}},kind==='success'?1900:3200);}
  return true;
 }
 function route(name){lastRoute=name;if(!TASKS[name]){clear();current='idle';if(canAct())setPose('idle');return;}const [kind,text,targetSelector]=TASKS[name];emit(kind,text,{key:'route:'+name,targetSelector,proactive:!['case','result'].includes(name)});}
 function pause(){generation++;clear();current='idle';}
 function input(){if(!canAct())return;clearTimeout(typingTimer);if(current!=='listen')emit('listen','我在听，写完再一起核对。',{key:'typing',hold:true});typingTimer=setTimeout(()=>{if(canAct()){current='idle';setPose('idle');onState('idle');}},2400);}
 tip.querySelector('[data-task-dismiss]').addEventListener('click',()=>{tip.hidden=true;},{signal});
 tip.querySelector('[data-task-follow]').addEventListener('click',()=>{const el=target&&document.querySelector(target);tip.hidden=true;if(!el)return;el.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});el.focus?.({preventScroll:true});highlight=el;el.classList.add('task-attention');setTimeout(()=>el.classList.remove('task-attention'),2200);},{signal});
 document.addEventListener('input',e=>{if(e.target.matches('#question,#route-view input,#route-view textarea'))input();},{signal});
 document.addEventListener('change',e=>{if(e.target.matches('#import-row'))emit('inspect',e.target.checked?'这条记录选好了，可以继续整理。':'已取消选择，暂时不会加入整理。',{key:'selection:'+e.target.checked});},{signal});
 document.addEventListener('click',e=>{if(e.target.closest('[data-do="add-evidence"]'))emit('success','凭证已加入示例案卷，接着核对售后条件。',{key:'evidence-added'});},{signal});
 document.addEventListener('submit',e=>{if(!e.target.matches('#route-view form,#chat-form'))return;queueMicrotask(()=>{const error=e.target.querySelector('.error:not([hidden])');if(error?.textContent.trim())emit('confused','这里还有一项需要确认，我帮你标出来。',{key:'validation:'+error.textContent,targetSelector:'#'+error.id,proactive:true});else if(e.target.id!=='chat-form')emit('inspect','正在按你填写的内容核对。',{key:'form:'+e.target.id});});},{signal});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();},{signal});
 return {emit,route,pause,getState:()=>({state:current,route:lastRoute,tipVisible:!tip.hidden}),dispose(){pause();events.abort();tip.remove();}};
}

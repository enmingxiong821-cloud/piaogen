/* 参考视频的连续交互：状态先变，动画可取消；不改变业务、授权或数据内容。 */
export function initInteractionSystem(){
 const reduced=matchMedia('(prefers-reduced-motion:reduce)'),events=new AbortController(),signal=events.signal;
 const live=new Set(),navState=new WeakMap();let segment=null,routeAnimation=null,scrollFrame=0;
 const token=(name,fallback)=>getComputedStyle(document.documentElement).getPropertyValue(name).trim()||fallback;
 const duration=name=>parseFloat(token(name,'240ms'));
 function animate(el,frames,options={}){if(!el||reduced.matches)return null;const a=el.animate(frames,{duration:duration('--motion-navigation'),easing:token('--motion-ease','ease-out'),...options});live.add(a);a.finished.catch(()=>{}).finally(()=>live.delete(a));return a;}
 // 导航DOM重绘前保留动画中间位置，快速连点从可见位置续接。
 function beforeRender(){for(const id of ['#main-nav','#mobile-nav']){const nav=document.querySelector(id),state=navState.get(nav);if(!state?.node.isConnected||!nav.getClientRects().length)continue;const b=state.node.getBoundingClientRect(),n=nav.getBoundingClientRect();state.visible={x:b.left-n.left,y:b.top-n.top,w:b.width,h:b.height};}}
 function indicator(nav){
  if(!nav||!nav.getClientRects().length)return;
  const selected=nav.querySelector('[aria-current=page]');if(!selected)return;
  let state=navState.get(nav);if(!state){state={node:document.createElement('span'),box:null,animation:null};state.node.className='nav-indicator';state.node.setAttribute('aria-hidden','true');navState.set(nav,state);}
  if(!state.node.isConnected)nav.prepend(state.node);
  const b=selected.getBoundingClientRect(),n=nav.getBoundingClientRect(),next={x:b.left-n.left,y:b.top-n.top,w:b.width,h:b.height};
  state.animation?.cancel();state.node.style.width=next.w+'px';state.node.style.height=next.h+'px';state.node.style.transform=`translate(${next.x}px,${next.y}px)`;
  const old=state.visible||state.box;state.visible=null;
  if(old&&(old.x!==next.x||old.y!==next.y)){
   state.animation=animate(state.node,[{transform:`translate(${old.x}px,${old.y}px) scale(${old.w/next.w},${old.h/next.h})`},{transform:`translate(${(old.x+next.x)/2}px,${(old.y+next.y)/2}px) scale(1.12,1)`},{transform:`translate(${next.x}px,${next.y}px) scale(1,1)`}],{duration:duration('--motion-panel')});
   animate(selected.querySelector('svg'),[{transform:'translateY(0)'},{transform:'translateY(-3px)'},{transform:'translateY(0)'}],{duration:300});
  }state.box=next;
 }
 function syncSegment(){
  const host=document.querySelector('.segmented'),selected=host?.querySelector('[aria-pressed=true]');if(!selected)return;
  if(!segment||segment.host!==host){segment={host,node:document.createElement('span'),x:null,animation:null};segment.node.className='segment-indicator';segment.node.setAttribute('aria-hidden','true');host.append(segment.node);}
  const h=host.getBoundingClientRect(),s=selected.getBoundingClientRect(),x=s.left-h.left,w=s.width;
  segment.animation?.cancel();segment.node.style.width=w+'px';segment.node.style.transform=`translateX(${x}px)`;
  if(segment.x!==null&&segment.x!==x)segment.animation=animate(segment.node,[{transform:`translateX(${segment.x}px) scaleX(1)`},{transform:`translateX(${(segment.x+x)/2}px) scaleX(1.3)`},{transform:`translateX(${x}px) scaleX(1)`}]);segment.x=x;
 }
 function sync(){indicator(document.querySelector('#main-nav'));indicator(document.querySelector('#mobile-nav'));syncSegment();updateTitle();}
 const title=document.createElement('div');title.className='compact-task-title';title.hidden=true;title.innerHTML='<span>票根</span><strong></strong>';document.body.append(title);
 function updateTitle(){scrollFrame=0;const h=document.querySelector('#route-view h1'),visible=h&&h.getClientRects().length&&h.getBoundingClientRect().bottom<0;title.hidden=!visible;if(visible)title.querySelector('strong').textContent=h.textContent;}
 document.addEventListener('scroll',()=>{if(!scrollFrame)scrollFrame=requestAnimationFrame(updateTitle);},{signal,passive:true});
 window.addEventListener('resize',sync,{signal});
 reduced.addEventListener('change',()=>{if(reduced.matches)for(const a of live)a.cancel();sync();},{signal});
 function routeChanged(back=false){sync();routeAnimation?.cancel();const el=document.querySelector('#route-view:not(:empty)')||document.querySelector('#companion');routeAnimation=animate(el,[{opacity:.35,transform:`translateY(${back?-10:12}px)`},{opacity:1,transform:'translateY(0)'}]);}
 function segmentChanged(){syncSegment();animate(document.querySelector('#asset-content'),[{opacity:.35,transform:'translateX(12px)'},{opacity:1,transform:'translateX(0)'}]);}
 // 明确的水平手势才接管；取消、竖向滚动、表单和按钮均保留原行为。
 let drag=null;
 document.addEventListener('pointerdown',e=>{const host=e.target.closest('#asset-content');if(!host||e.button!==0||e.target.closest('button,a,input,select,textarea'))return;drag={host,id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,locked:false};},{signal});
 document.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!drag.locked){if(Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){drag=null;return;}if(Math.abs(dx)<12||Math.abs(dx)<Math.abs(dy)*1.4)return;drag.locked=true;drag.host.setPointerCapture(e.pointerId);}drag.dx=dx;drag.host.style.transform=`translateX(${Math.max(-70,Math.min(70,dx*.35))}px)`;if(segment){segment.animation?.cancel();segment.node.style.transform=`translateX(${segment.x-dx*.12}px) scaleX(${1+Math.min(Math.abs(dx)/300,.25)})`;}},{signal});
 const finish=e=>{if(!drag||e.pointerId!==drag.id)return;const d=drag;drag=null;d.host.style.transform='';if(d.host.hasPointerCapture(e.pointerId))d.host.releasePointerCapture(e.pointerId);const buttons=[...document.querySelectorAll('[data-asset]')],i=buttons.findIndex(b=>b.getAttribute('aria-pressed')==='true');if(e.type!=='pointercancel'&&d.locked&&Math.abs(d.dx)>55){buttons[Math.max(0,Math.min(buttons.length-1,i+(d.dx<0?1:-1)))]?.click();}else{syncSegment();animate(d.host,[{transform:`translateX(${Math.max(-70,Math.min(70,d.dx*.35))}px)`},{transform:'translateX(0)'}]);}};
 document.addEventListener('pointerup',finish,{signal});document.addEventListener('pointercancel',finish,{signal});
 const sheets=new WeakMap();
 function registerSheet(dialog,onDismiss=()=>dialog.close()){
  if(sheets.has(dialog))return;
  const grip=document.createElement('button');grip.type='button';grip.className='sheet-drag';grip.setAttribute('aria-label','拖动关闭面板，或按Escape返回');dialog.prepend(grip);dialog.classList.add('motion-sheet');let pan=null,a=null;
  const opened=()=>{document.body.classList.toggle('sheet-open',!!document.querySelector('dialog[open]'));if(dialog.open){a?.cancel();a=animate(dialog,[{opacity:.5,transform:'translateY(44px)'},{opacity:1,transform:'translateY(0)'}],{duration:duration('--motion-panel')});dialog.dataset.motionState='open';}};
  const ob=new MutationObserver(opened);ob.observe(dialog,{attributes:true,attributeFilter:['open']});sheets.set(dialog,{ob});
  grip.addEventListener('pointerdown',e=>{if(e.button!==0)return;a?.cancel();pan={id:e.pointerId,y:e.clientY,dy:0,start:performance.now()};grip.setPointerCapture(e.pointerId);},{signal});
  grip.addEventListener('pointermove',e=>{if(!pan||e.pointerId!==pan.id)return;pan.dy=Math.max(0,e.clientY-pan.y);dialog.style.transform=`translateY(${pan.dy}px)`;dialog.dataset.motionState='dragging';},{signal});
  const end=e=>{if(!pan||pan.id!==e.pointerId)return;const d=pan;pan=null;dialog.style.transform='';if(grip.hasPointerCapture(e.pointerId))grip.releasePointerCapture(e.pointerId);if(e.type!=='pointercancel'&&(d.dy>110||(d.dy>45&&d.dy/(performance.now()-d.start)>.65))){onDismiss();}else{a=animate(dialog,[{transform:`translateY(${d.dy}px)`},{transform:'translateY(0)'}],{duration:duration('--motion-panel')});dialog.dataset.motionState='open';}};
  grip.addEventListener('pointerup',end,{signal});grip.addEventListener('pointercancel',end,{signal});grip.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();onDismiss();}},{signal});
  dialog.addEventListener('close',()=>{a?.cancel();dialog.style.transform='';document.body.classList.toggle('sheet-open',!!document.querySelector('dialog[open]'));},{signal});
 }
 const settings=document.querySelector('#settings-panel'),marker=document.createComment('settings-inline');settings.before(marker);
 const sheet=document.createElement('dialog');sheet.className='settings-sheet';sheet.id='settings-sheet';sheet.setAttribute('aria-labelledby','panel-title');document.body.append(sheet);let origin=null,returnParent=null,returnNext=null;
 registerSheet(sheet,()=>sheet.close());
 sheet.addEventListener('close',()=>{settings.hidden=true;if(returnParent?.isConnected){if(returnNext?.parentNode===returnParent)returnParent.insertBefore(settings,returnNext);else returnParent.append(settings);}else marker.after(settings);if(origin?.isConnected)origin.focus({preventScroll:true});},{signal});
 function settingsOpened(){origin=document.activeElement;if(!sheet.open){returnParent=settings.parentNode;returnNext=settings.nextSibling;}sheet.append(settings);settings.hidden=false;if(!sheet.open)sheet.showModal();sheet.scrollTop=0;document.querySelector('#close-panel').focus({preventScroll:true});}
 function settingsClosed(){if(sheet.open)sheet.close();}
 registerSheet(document.querySelector('#dialog'),()=>document.querySelector('#dialog-cancel').click());
 // 形象工坊会整体重绘内容，保持它自己的焦点与关闭生命周期。
 const state=document.createElement('div');state.className='request-state';state.hidden=true;state.setAttribute('role','status');state.innerHTML='<span aria-hidden="true"></span><span></span>';document.querySelector('#chat-form').append(state);
 function requestState(phase){const labels={waiting:'正在等待你授权的模型返回，可随时停止',streaming:'正在接收回复',success:'本次回复已完成，请核对事实',error:'本次请求未完成，问题仍然保留',stopped:'已停止，保留已返回的内容',saved:'配置已保存；尚未连接或发送请求'};state.hidden=!labels[phase];state.dataset.phase=phase;state.lastElementChild.textContent=labels[phase]||'';if(phase==='success')animate(state,[{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}]);}
 function messageAdded(node){animate(node,[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'translateY(0)'}],{duration:240});}
 sync();return {beforeRender,routeChanged,segmentChanged,settingsOpened,settingsClosed,requestState,messageAdded,registerSheet,sync,dispose(){events.abort();for(const a of live)a.cancel();title.remove();}};
}

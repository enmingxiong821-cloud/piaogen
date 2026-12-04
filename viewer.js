/* Original meshes, no runtime dependency. JSON and GLB share geometry/materials. */
// 材质分组：次表面近似只给皮肤，哑光绒毛只给布料；头发保持高粗糙度哑光。
const SKIN_MESH=/(^|_)(head|neck|cheek|ear|nose|smile|hand|thumb|forearm|finger)/;
const HAIR_MESH=/hair|bang|ahoge|lash|eyebrow/;
const CLOTH_MESH=/body|hood|hoodie|collar|cuff|drawcord|cord_end|pocket|skirt|shoe|sole|strap|badge|ticket/;
const STOCKING_MESH=/stocking/;
// JSON 不带法线：用与构建脚本相同的面积加权累加 + 归一化重算，结果与 GLB 一致（±1e-4）。
function computeNormals(verts, indices){
 const n=new Float32Array(verts.length);
 for(let t=0;t<indices.length;t+=3){
  const a=indices[t]*3,b=indices[t+1]*3,c=indices[t+2]*3;
  const ux=verts[b]-verts[a],uy=verts[b+1]-verts[a+1],uz=verts[b+2]-verts[a+2];
  const vx=verts[c]-verts[a],vy=verts[c+1]-verts[a+1],vz=verts[c+2]-verts[a+2];
  const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
  for(const i of [a,b,c]){n[i]+=nx;n[i+1]+=ny;n[i+2]+=nz;}
 }
 for(let i=0;i<n.length;i+=3){const l=Math.hypot(n[i],n[i+1],n[i+2])||1;n[i]/=l;n[i+1]/=l;n[i+2]/=l;}
 return n;
}
const I=()=>new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
function mul(a,b){const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o;}
function translate(x,y,z){const m=I();m[12]=x;m[13]=y;m[14]=z;return m;}
function scale(x,y,z){const m=I();m[0]=x;m[5]=y;m[10]=z;return m;}
function ry(a){const m=I(),c=Math.cos(a),s=Math.sin(a);m[0]=c;m[2]=-s;m[8]=s;m[10]=c;return m;}
function rx(a){const m=I(),c=Math.cos(a),s=Math.sin(a);m[5]=c;m[6]=s;m[9]=-s;m[10]=c;return m;}
function rz(a){const m=I(),c=Math.cos(a),s=Math.sin(a);m[0]=c;m[1]=s;m[4]=-s;m[5]=c;return m;}
function around(p,transform){return mul(translate(...p),mul(transform,translate(...p.map(v=>-v))));}
function normalMatrix(m){
 // Inverse transpose, including expressive nonuniform eye/mouth scaling.
 const a=[m[0],m[1],m[2]],b=[m[4],m[5],m[6]],c=[m[8],m[9],m[10]];
 const cross=(u,v)=>[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
 const x=cross(b,c),y=cross(c,a),z=cross(a,b),d=a.reduce((s,v,i)=>s+v*x[i],0);
 return new Float32Array([...x,...y,...z].map(v=>v/d));
}
function perspective(aspect){const f=1/Math.tan(36*Math.PI/360),n=.1,far=50;return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+n)/(n-far),-1,0,0,2*far*n/(n-far),0]);}
const REST={lean:0,nod:0,lift:0,forward:0,leftArm:0,rightArm:0,leftReach:0,rightReach:0,leftEye:1,rightEye:1,mouthW:1,mouthH:1,leftFoot:0,rightFoot:0};
const POSES={
 idle:{},quiet:{mouthW:.82,mouthH:.4},
 greet:{rightArm:1.95,lift:.025},
 inspect:{nod:.11,forward:.045,leftArm:-.32,rightArm:.40,leftReach:-.45,rightReach:-.55,leftEye:.90,rightEye:.90,mouthW:.7,mouthH:.65},
 guide:{lean:-.045,rightArm:1.20,rightReach:-.25,leftArm:-.12},
 thinking:{lean:-.055,rightArm:.72,rightReach:-.8,leftArm:-.12,leftEye:.84,rightEye:.84,mouthW:.55,mouthH:.40},
 listen:{lean:.055,nod:-.04,leftArm:-.20,rightArm:.20,leftEye:1.08,rightEye:1.08,mouthW:.90,mouthH:.8},
 success:{lift:.035,leftArm:-1.05,rightArm:1.05,leftEye:.22,rightEye:.22,mouthW:1.14,mouthH:1.25,leftFoot:-.06,rightFoot:.06},
 confused:{lean:-.09,leftArm:-.7,rightArm:.55,leftReach:-.3,rightReach:-.3,leftEye:1.04,rightEye:.70,mouthW:.7,mouthH:.55},
 error:{lean:-.075,leftArm:-.3,rightArm:.3,leftEye:.85,rightEye:.85,mouthW:.82,mouthH:.40},
 stretch:{leftArm:-1.35,rightArm:1.35,lift:.025}
};
const ease=t=>t*t*(3-2*t);
export class MascotViewer{
 constructor(canvas,onState=()=>{}){this.canvas=canvas;this.onState=onState;this.state='idle';this.yaw=0;this.pitch=0;this.quiet=false;this.reduced=matchMedia('(prefers-reduced-motion: reduce)');this.frames=0;this.ready=false;this.hidden=false;this.frame=null;this.disposed=false;this.events=new AbortController();this.poseFrom={...REST};this.poseTo={...REST};this.poseStart=0;this.poseDuration=300;this.manualUntil=0;this.dragging=false;this.returnTimer=null;this.facing=null;}
 async start(){
  const gl=this.canvas.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:true});
  if(!gl)throw new Error('浏览器没有可用WebGL；可下载模型或使用文字交互。');
  this.gl=gl;
  try{
   const vs=`attribute vec3 p;attribute vec3 n;uniform mat4 world;uniform mat4 vp;uniform mat3 normalWorld;varying vec3 normal;varying vec3 pos;varying vec3 localPos;void main(){vec4 w=world*vec4(p,1.);normal=normalize(normalWorld*n);pos=w.xyz;localPos=p;gl_Position=vp*w;}`;
   // 三点棚光 + 次表面近似：主光左上、冷辅光右侧、后上轮廓光。
   // sss 柔化明暗交界（皮肤透光感），sheen 给布料边缘一层哑光绒毛感；两者都由网格名在 JS 侧赋值。
   const fs=`precision mediump float;
    uniform vec3 color;uniform float roughness;uniform float specular;uniform float opacity;uniform float ground;uniform float sss;uniform float sheen;
    varying vec3 normal;varying vec3 pos;varying vec3 localPos;
    void main(){
     if(ground>.5){float r=length(localPos.xz/vec2(.92,.56));float a=(1.-smoothstep(.1,1.,r));gl_FragColor=vec4(color,opacity*a*a);return;}
     vec3 N=normalize(normal),V=normalize(vec3(0.,0.,4.4)-pos);
     vec3 KEY=normalize(vec3(-2.4,3.6,4.6)),FILL=normalize(vec3(3.2,1.4,3.4)),BACK=normalize(vec3(-1.4,2.2,-4.2));
     float wrap=sss*.55;
     float key=max((dot(N,KEY)+wrap)/(1.+wrap),0.);key=key*key*(3.-2.*key);
     float fill=max(dot(N,FILL),0.);
     float hemi=.5+.5*N.y;
     float power=mix(140.,12.,roughness);
     float shine=pow(max(dot(N,normalize(KEY+V)),0.),power)*specular*(1.-roughness*.7);
     float edge=1.-max(dot(N,V),0.);
     float rim=pow(edge,3.5)*(.25+.75*max(dot(N,BACK),0.));
     float fuzz=pow(edge,2.)*sheen;
     vec3 light=vec3(.62,.655,.70)+vec3(.30,.285,.255)*key+vec3(.07,.085,.105)*fill+vec3(.03,.035,.05)*hemi;
     vec3 c=color*light+vec3(shine)+vec3(.075,.085,.11)*rim+fuzz*vec3(.32,.33,.35);
     gl_FragColor=vec4(min(c,vec3(1.)),opacity);
    }`;
   const compile=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){gl.deleteShader(s);throw new Error('角色着色器初始化失败');}return s;};
   this.program=gl.createProgram();const shaders=[];
   try{shaders.push(compile(gl.VERTEX_SHADER,vs));shaders.push(compile(gl.FRAGMENT_SHADER,fs));for(const shader of shaders)gl.attachShader(this.program,shader);gl.linkProgram(this.program);if(!gl.getProgramParameter(this.program,gl.LINK_STATUS))throw new Error('角色渲染程序初始化失败');}finally{for(const shader of shaders)gl.deleteShader(shader);}
   this.loc={p:gl.getAttribLocation(this.program,'p'),n:gl.getAttribLocation(this.program,'n')};
   for(const name of ['world','vp','normalWorld','color','roughness','specular','opacity','ground','sss','sheen'])this.loc[name]=gl.getUniformLocation(this.program,name);
   this.loading=new AbortController();const timer=setTimeout(()=>this.loading.abort(),10000);let scene;
   try{const r=await fetch('./model/scene.json',{signal:this.loading.signal});if(!r.ok)throw new Error('模型文件未载入');scene=await r.json();}finally{clearTimeout(timer);}
   if(this.disposed)throw new Error('角色查看器已释放');
   this.meshes=[];
   for(const m of scene.meshes){
    const vertices=m.positions.length/3;
    const verts=new Float32Array(m.positions);
    const normals=m.normals?Float32Array.from(m.normals):computeNormals(verts,m.indices);
    if(!Number.isInteger(vertices)||vertices>65535||normals.length!==m.positions.length||!m.indices.length||m.indices.length%3||m.indices.some(i=>!Number.isInteger(i)||i<0||i>=vertices)||[...m.positions,...normals,...m.center].some(v=>!Number.isFinite(v)))throw new Error('角色几何数据无效');
    const mesh={...m};this.meshes.push(mesh);
    for(const [key,data]of [['position',verts],['normal',normals],['index',new Uint16Array(m.indices)]]){const b=gl.createBuffer();if(!b)throw new Error('角色显存分配失败');mesh[key]=b;gl.bindBuffer(key==='index'?gl.ELEMENT_ARRAY_BUFFER:gl.ARRAY_BUFFER,b);gl.bufferData(key==='index'?gl.ELEMENT_ARRAY_BUFFER:gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);}
    mesh.count=m.indices.length;
   }
   gl.enable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.clearColor(0,0,0,0);
   this.bind();this.ready=true;this.canvas.dataset.renderer='webgl-mesh';this.canvas.dataset.nodes=String(this.meshes.length);this.draw(performance.now());this.schedule();return this;
  }catch(error){this.dispose();throw error;}
 }
 bind(){
  let drag=null;const options={signal:this.events.signal};
  this.canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;this.updateFacing(performance.now());this.facing=null;this.dragging=true;clearTimeout(this.returnTimer);drag={x:e.clientX,y:e.clientY,yaw:this.yaw,pitch:this.pitch};this.canvas.setPointerCapture(e.pointerId);},options);
  this.canvas.addEventListener('pointermove',e=>{if(!drag)return;this.yaw=drag.yaw+(e.clientX-drag.x)*.012;this.pitch=Math.max(-.5,Math.min(.5,drag.pitch+(e.clientY-drag.y)*.006));this.draw(performance.now());},options);
  const end=()=>{if(!drag)return;drag=null;this.dragging=false;this.deferFacing();};for(const event of ['pointerup','pointercancel','lostpointercapture'])this.canvas.addEventListener(event,end,options);
  this.canvas.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key)){e.preventDefault();this.updateFacing(performance.now());this.facing=null;if(e.key==='Home'){clearTimeout(this.returnTimer);this.manualUntil=0;this.yaw=0;this.pitch=0;}if(e.key==='ArrowLeft')this.yaw-=.15;if(e.key==='ArrowRight')this.yaw+=.15;if(e.key==='ArrowUp')this.pitch=Math.max(-.5,this.pitch-.08);if(e.key==='ArrowDown')this.pitch=Math.min(.5,this.pitch+.08);if(e.key!=='Home')this.deferFacing();this.draw(performance.now());}},options);
  this.observer=new ResizeObserver(()=>this.draw(performance.now()));this.observer.observe(this.canvas);
  document.addEventListener('visibilitychange',()=>{this.hidden=document.hidden;if(this.hidden)this.stopFrames();else{this.draw(performance.now());this.schedule();}},options);
  this.reduced.addEventListener('change',()=>{this.stopFrames();this.draw(performance.now());this.schedule();},options);
  this.canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.stopFrames();this.ready=false;this.canvas.dataset.renderer='context-lost';this.onState('contextlost');},options);
 }
 stopFrames(){if(this.frame!==null)cancelAnimationFrame(this.frame);this.frame=null;}
 dispose(){this.stopFrames();clearTimeout(this.returnTimer);this.facing=null;this.ready=false;this.disposed=true;this.loading?.abort();this.events.abort();this.observer?.disconnect();if(this.gl){for(const m of this.meshes||[])for(const k of ['position','normal','index'])if(m[k])this.gl.deleteBuffer(m[k]);if(this.program)this.gl.deleteProgram(this.program);}}
 setAppearance(config={}){this.appearance={width:1,eyes:1,motion:1,body:'#f9fbff',accent:'#6b86a1',...config};for(const [key,min,max]of [['width',.65,1.35],['eyes',.6,1.5],['motion',0,1.5]])this.appearance[key]=Math.max(min,Math.min(max,Number(this.appearance[key])|| (key==='motion'?0:1)));this.draw(performance.now());this.schedule();}
 poseAt(now){if(this.quiet||this.reduced.matches||this.state==='quiet')return {...this.poseTo};const amount=ease(Math.min(1,Math.max(0,(now-this.poseStart)/this.poseDuration)));return Object.fromEntries(Object.keys(REST).map(key=>[key,this.poseFrom[key]+(this.poseTo[key]-this.poseFrom[key])*amount]));}
 setState(state){
  if(!Object.hasOwn(POSES,state))state='idle';
  const now=performance.now(),previous=this.poseAt(now);
  this.state=state;this.since=now;this.poseFrom=previous;this.poseTo={...REST,...POSES[state]};this.poseStart=now;
  this.canvas.dataset.mood=state;this.onState(state);
  // Idle is also the explicit turntable inspection state; tasks request the front.
  if(!['idle','quiet'].includes(state))this.faceUser();
  if(state==='quiet')this.stopFrames();
  this.draw(now);this.schedule();
 }
 setQuiet(value){this.quiet=!!value;this.stopFrames();this.setState(value?'quiet':'idle');}
 deferFacing(){this.manualUntil=performance.now()+3000;clearTimeout(this.returnTimer);this.returnTimer=setTimeout(()=>{this.returnTimer=null;this.faceUser();},3000);}
 faceUser(){
  if(this.disposed||this.dragging||performance.now()+2<this.manualUntil)return false;
  if(this.facing)return true;
  const now=performance.now();this.yaw=Math.atan2(Math.sin(this.yaw),Math.cos(this.yaw));
  if(this.quiet||this.reduced.matches||this.state==='quiet'){this.yaw=0;this.pitch=0;this.facing=null;this.draw(now);return true;}
  if(Math.abs(this.yaw)+Math.abs(this.pitch)<.0001)return true;
  this.facing={yaw:this.yaw,pitch:this.pitch,start:now};this.schedule();return true;
 }
 updateFacing(now){if(!this.facing)return;const amount=this.quiet||this.reduced.matches?1:ease(Math.max(0,Math.min(1,(now-this.facing.start)/360)));this.yaw=this.facing.yaw*(1-amount);this.pitch=this.facing.pitch*(1-amount);if(amount===1)this.facing=null;}
 needsFrames(now){if(!this.ready||this.hidden||document.hidden||this.quiet||this.reduced.matches||this.state==='quiet'||this.externalImage)return false;return !!this.facing||now-this.poseStart<this.poseDuration||(this.appearance?.motion??1)>0;}
 schedule(){if(this.frame!==null||!this.needsFrames(performance.now()))return;const tick=t=>{this.frame=null;if(!this.ready||this.hidden||document.hidden||this.quiet||this.reduced.matches||this.state==='quiet'||this.externalImage)return;this.draw(t);if(this.needsFrames(t))this.frame=requestAnimationFrame(tick);};this.frame=requestAnimationFrame(tick);}
 draw(now){
  if(!this.ready)return;
  const gl=this.gl,c=this.canvas,dpr=Math.min(devicePixelRatio||1,1.5),w=c.clientWidth?Math.round(c.clientWidth*dpr):(c.width||150),h=c.clientHeight?Math.round(c.clientHeight*dpr):(c.height||160);
  if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
  gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.useProgram(this.program);
  // Fit the full human silhouette, including raised hands, in tall launchers.
  const cameraDistance=Math.max(4.85,3.25*(this.appearance?.width??1)/(w/h));
  gl.uniformMatrix4fv(this.loc.vp,false,mul(perspective(w/h),translate(0,.025,-cameraDistance)));
  this.updateFacing(now);
  const moving=!this.quiet&&!this.reduced.matches&&this.state!=='quiet',t=now/1000,age=Math.max(0,(now-(this.since??now))/1000);
  const look=this.appearance||{width:1,eyes:1,motion:1},energy=moving?(look.motion??1):0;
  const p=this.poseAt(now),settled=ease(Math.min(1,age/.3));
  // A subtle breath belongs to every pose: changing tasks cannot reset its phase.
  p.lift+=.009*energy*Math.sin(t*2.1);
  if(this.state==='greet'){p.rightArm+=.12*energy*settled*Math.sin(age*10)*Math.max(0,1-age/1.6);}
  if(this.state==='thinking')p.lean+=.018*energy*settled*Math.sin(age*1.7);
  if(this.state==='inspect')p.nod+=.025*energy*settled*Math.sin(age*2.2);
  if(this.state==='listen')p.nod+=.018*energy*settled*Math.sin(age*2.4);
  if(this.state==='guide')p.rightArm+=.035*energy*settled*Math.sin(age*2.0);
  if(this.state==='success')p.lift+=.045*energy*settled*Math.max(0,1-age/1.2)*Math.abs(Math.sin(age*6));
  let pose=mul(mul(ry(this.yaw),rx(this.pitch)),mul(translate(0,p.lift,p.forward),mul(rz(p.lean),mul(rx(p.nod),scale(look.width,1,1)))));
  const blinkPhase=t%6,blink=energy>0&&blinkPhase>5.76?1-.90*Math.sin((blinkPhase-5.76)/.24*Math.PI):1;
  for(const m of this.meshes){
   const isGround=m.name==='ground';let local=translate(...m.center);
   if(m.group?.endsWith('_arm')){const side=m.group.startsWith('left')?'left':'right';local=mul(around(m.pivot,mul(rz(p[side+'Arm']),rx(p[side+'Reach']))),local);}
   if(m.group?.endsWith('_foot')){const side=m.group.startsWith('left')?'left':'right';local=mul(around(m.pivot,rz(p[side+'Foot'])),local);}
   // The entire dark eye and both glints share the exact exported pivot.
   if(m.group?.endsWith('_eye')){
    const eyeScale=p[m.group.startsWith('left')?'leftEye':'rightEye']*blink;
    local=mul(around(m.pivot,scale(look.eyes,Math.max(.10,eyeScale)*look.eyes,1)),local);
   }
   if(m.name==='smile')local=mul(around(m.pivot,scale(p.mouthW,p.mouthH,1)),local);
   const world=isGround?translate(...m.center):mul(pose,local);
   gl.uniformMatrix4fv(this.loc.world,false,world);gl.uniformMatrix3fv(this.loc.normalWorld,false,normalMatrix(world));
   const hex=m.tint?look[m.tint]:null;
   // Accent retains the garment's relative value; face, hair and skin are immutable.
   const tint=hex&&/^#[0-9a-f]{6}$/i.test(hex)?hex.slice(1).match(/../g).map((v,i)=>parseInt(v,16)/255*(m.tint==='accent'?(.68+.32*m.color[i]):1)):m.color;
   gl.uniform3fv(this.loc.color,tint);gl.uniform1f(this.loc.roughness,m.roughness??.8);gl.uniform1f(this.loc.specular,m.specular??.1);gl.uniform1f(this.loc.opacity,m.opacity??1);gl.uniform1f(this.loc.ground,isGround?1:0);
   const hair=HAIR_MESH.test(m.name),skin=!hair&&SKIN_MESH.test(m.name),cloth=!hair&&CLOTH_MESH.test(m.name);
   gl.uniform1f(this.loc.sss,isGround?0:(skin?.85:hair?.12:.05));
   gl.uniform1f(this.loc.sheen,isGround?0:(cloth?.45:(STOCKING_MESH.test(m.name)?.28:0)));
   gl.depthMask(!isGround);
   gl.bindBuffer(gl.ARRAY_BUFFER,m.position);gl.enableVertexAttribArray(this.loc.p);gl.vertexAttribPointer(this.loc.p,3,gl.FLOAT,false,0,0);
   gl.bindBuffer(gl.ARRAY_BUFFER,m.normal);gl.enableVertexAttribArray(this.loc.n);gl.vertexAttribPointer(this.loc.n,3,gl.FLOAT,false,0,0);
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,m.index);gl.drawElements(gl.TRIANGLES,m.count,gl.UNSIGNED_SHORT,0);
  }
  gl.depthMask(true);this.frames++;this.canvas.dataset.frames=String(this.frames);this.onFrame?.(c);
 }
}

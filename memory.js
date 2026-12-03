/* 与生产数据分离的可管理记忆。调用方须在用户确认后add。 */
const DB='piaogen-r3-companion',STORE='memories';
export class MemoryStore{
 async open(){if(this.db)return this;this.db=await new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(STORE,{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(new Error('无法打开本机记忆；仍可使用会话模式'));r.onblocked=()=>reject(new Error('其他页面正在使用记忆库，请关闭后重试'));});return this;}
 async run(mode,fn){await this.open();return new Promise((resolve,reject)=>{const tx=this.db.transaction(STORE,mode),r=fn(tx.objectStore(STORE));let value;r.onsuccess=()=>{value=r.result;};tx.oncomplete=()=>resolve(value);tx.onerror=()=>reject(new Error('记忆操作未完成，原内容未自动清空'));tx.onabort=()=>reject(new Error('记忆操作已取消'));});}
 async list(){const all=await this.run('readonly',s=>s.getAll());const now=Date.now();const expired=all.filter(x=>x.expiresAt<=now);for(const x of expired)await this.remove(x.id);return all.filter(x=>x.expiresAt>now).sort((a,b)=>b.updatedAt-a.updatedAt);}
 async add(text,kind='偏好',days=30){text=String(text).trim();if(!text||text.length>240)throw new Error('记忆需为1–240字');if(/(?:sk-[a-zA-Z0-9]{12,}|Bearer\s+\S+|(?:验证码|密码|CVV|API.?Key)\s*[:：=]\s*\S+)/i.test(text))throw new Error('这段可能包含凭据，请移除后再记忆');const now=Date.now(),item={id:crypto.randomUUID(),text,kind,source:'用户主动填写并确认',createdAt:now,updatedAt:now,expiresAt:now+Math.max(1,Math.min(90,Number(days)||30))*86400000,enabled:true};await this.run('readwrite',s=>s.put(item));return item;}
 async update(id,patch){const old=await this.run('readonly',s=>s.get(id));if(!old)throw new Error('这条记忆已不存在');const text=patch.text===undefined?old.text:String(patch.text).trim();if(!text||text.length>240)throw new Error('记忆需为1–240字');if(/(?:sk-[a-zA-Z0-9]{12,}|Bearer\s+\S+|(?:验证码|密码|CVV|API.?Key)\s*[:：=]\s*\S+)/i.test(text))throw new Error('这段可能包含凭据，请移除后再记忆');const item={...old,text,enabled:patch.enabled===undefined?old.enabled:!!patch.enabled,updatedAt:Date.now()};await this.run('readwrite',s=>s.put(item));return item;}
 remove(id){return this.run('readwrite',s=>s.delete(id));}
 clear(){return this.run('readwrite',s=>s.clear());}
}

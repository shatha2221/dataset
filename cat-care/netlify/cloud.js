// Stands in for Claude's storage on Netlify: both sisters' phones share one copy through /api/data.
(()=>{
const M=new Map(),L=new Set(),cp=o=>JSON.parse(JSON.stringify(o)),KEY=/^[a-f0-9]{32}$/,Q=new URLSearchParams(location.search);
const ls={get:k=>{try{return localStorage.getItem('qitati.'+k)}catch{return null}},set:(k,v)=>{try{v==null?localStorage.removeItem('qitati.'+k):localStorage.setItem('qitati.'+k,v)}catch{}}};
let K=Q.get('k')||'',mine=!KEY.test(K),rev=0,live=false,lost=false;if(mine)K=ls.get('k')||'';
if(Q.has('s'))document.documentElement.classList.add('guest');
const adopt=k=>{K=k;ls.set('k',k);const u=new URL(location);u.searchParams.set('k',k);try{history.replaceState(null,'',u)}catch{}};if(KEY.test(K))adopt(K);
const api=async(path,o={})=>{let r;try{r=await fetch(path,{...o,headers:{...o.headers,...(K?{'x-key':K}:{})},cache:'no-store'})}catch{throw{code:'unavailable'}}const j=await r.json().catch(()=>null);if(!r.ok||!j)throw{code:j?.code==='claimed'?'invalid_argument':j?.code||'unavailable',why:j?.code};return j};
const snap=p=>({id:p.split('/').pop(),exists:M.has(p),data:()=>M.get(p),metadata:{fromCache:!live}}),fire=p=>L.forEach(f=>f(p));
const keep=()=>ls.set('cache',JSON.stringify({k:K,rev,docs:Object.fromEntries(M)}));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function take(s){if(s.rev<rev)return;const first=!live;live=true;rev=s.rev;if(!s.docs){if(first)fire();return}
  const ch=[];for(const k of M.keys())if(!(k in s.docs)){M.delete(k);ch.push(k)}for(const[k,v]of Object.entries(s.docs))if(!M.has(k)||!same(M.get(k),v)){M.set(k,v);ch.push(k)}keep();first?fire():ch.forEach(fire)}
let run=null;const sync=()=>run??=(async()=>{try{take(await api('/api/data?rev='+(live?rev:0)));return true}catch(e){if(e.why==='free'){adopt([...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,'0')).join(''));live=true;fire();return true}
  if(e.why==='claimed'){lost=true;document.documentElement.classList.add('lost');M.clear();ls.set('cache',null);live=true;fire();return true}return false}finally{run=null}})();
try{const c=JSON.parse(ls.get('cache'));if(c&&c.k===K&&K){for(const[k,v]of Object.entries(c.docs))M.set(k,v)}}catch{}
const ready=(async()=>{const go=(async()=>{while(!await sync())await new Promise(r=>setTimeout(r,3000))})();if(!M.size)await go})();
setInterval(()=>document.hidden||!live||lost||sync(),15000);document.addEventListener('visibilitychange',()=>document.hidden||lost||sync());addEventListener('online',()=>sync());
let line=Promise.resolve();const send=b=>{const r=line.then(()=>api('/api/data',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(b)}));line=r.catch(()=>{});return r};
const done=(r,p,f)=>{f();if(r.rev===rev+1)rev=r.rev;else if(r.rev>rev)setTimeout(sync);keep();fire(p)};
const doc=p=>({get:async()=>snap(p),set:async v=>{v=cp(v);done(await send({ops:[{op:'set',p,v}]}),p,()=>M.set(p,v))},update:async v=>{v=cp(v);done(await send({ops:[{op:'merge',p,v}]}),p,()=>M.set(p,{...M.get(p),...v}))},delete:async()=>done(await send({ops:[{op:'delete',p}]}),p,()=>M.delete(p)),
  onSnapshot:f=>listen(x=>x===p,()=>f(snap(p)))});
const listen=(hit,go)=>{const g=p=>(p==null||hit(p))&&go();L.add(g);setTimeout(go);return()=>L.delete(g)};
const collection=c=>{const inside=k=>k.startsWith(c+'/')&&!k.slice(c.length+1).includes('/');return{onSnapshot:f=>listen(inside,()=>f({docs:[...M.keys()].filter(inside).sort().map(snap),metadata:{fromCache:!live}}))}};
const pu=id=>'/api/photo?id='+encodeURIComponent(id)+'&k='+K,putPhoto=(id,b)=>api('/api/photo?id='+id,{method:'PUT',headers:{'content-type':b.type},body:b});
const assets={upload:async b=>{const id=[...crypto.getRandomValues(new Uint8Array(8))].map(x=>x.toString(16).padStart(2,'0')).join('');await putPhoto(id,b);return{id}},delete:async id=>{await api('/api/photo?id='+encodeURIComponent(id),{method:'DELETE'})}};
const save=({filename,data})=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:/\.ics$/.test(filename)?'text/calendar':'application/json'}));a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)};
const PIC=/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/;
async function restore(file){let o;try{o=JSON.parse(await file.text())}catch{}const D=Object.entries(o?.docs||{}),F=Object.entries(o?.photos||{});
  if(o?.app!=='qitati'||!D.length||F.some(([k,v])=>!/^\w{8,64}$/.test(k)||!PIC.test(v)))return alert('هذا مو ملف بيانات أكل قططي');
  if([...M.keys()].some(k=>k.startsWith('cats/'))&&!confirm('البيانات الموجودة عندك وعند أختك راح تنمسح وينحط مكانها اللي في الملف. نكمل؟'))return;
  try{for(const[id,v]of F){const[,t,b]=PIC.exec(v);await putPhoto(id,new Blob([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],{type:t}))}await send({replace:true,ops:D.map(([p,v])=>({op:'set',p,v}))});await sync();alert('تم، بياناتك انحفظت')}catch{alert('ما انحفظت البيانات. تأكدي من النت وجربي مرة ثانية')}}
async function backup(){const photos={};try{for(const[k,v]of M)if(v.photo&&!photos[v.photo]){const r=await fetch(pu(v.photo));if(r.ok){const b=await r.blob();photos[v.photo]=await new Promise((ok,no)=>{const f=new FileReader();f.onload=()=>ok(f.result);f.onerror=no;f.readAsDataURL(b)})}}}catch{return alert('ما اكتملت النسخة. تأكدي من النت')}
  const d=new Date();save({filename:`qitati-${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}.json`,data:JSON.stringify({app:'qitati',v:1,docs:Object.fromEntries(M),photos})})}
const invite=()=>location.origin+'/?k='+K+'&s=1';
document.addEventListener('click',async e=>{const k=e.target.closest?.('[data-local]')?.dataset.local;
  if(k==='in'){const i=document.createElement('input');i.type='file';i.accept='.json,application/json';i.hidden=true;i.onchange=()=>{if(i.files[0])restore(i.files[0]);i.remove()};document.body.append(i);i.click()}
  if(k==='out')backup();
  if(k==='key'){const t=prompt('ألصقي رابطكم الخاص')||'',m=/[?&]k=([a-f0-9]{32})/.exec(t);if(m)location.href='/?k='+m[1]+(/[?&]s=1/.test(t)?'&s=1':'');else if(t)alert('هذا مو الرابط الصحيح')}
  if(k==='share')location.href='https://wa.me/'+String(M.get('settings/tell')?.phone||'').replace(/\D/g,'')+'?text='+encodeURIComponent('هذا برنامج قططنا، افتحيه وتشوفين متى أكلوا 🐾\n'+invite())});
const row=b=>`<div class="row" style="justify-content:center;padding-top:12px">${b}</div>`;
const local={photo:pu,get first(){return row(lost?'<p>هذا البرنامج له أصحابه. افتحي الرابط الخاص اللي وصلك.</p><button data-local="key">عندي الرابط الخاص</button>':'<button data-local="in">عندي ملف بيانات</button>')},
  get box(){return'<section class="box share"><h3>أختي تشوف معي</h3><p>اللي يفتح رابطكم الخاص يشوف نفس البيانات ويقدر يسجّل. لا ترسلينه لغير أختك.</p><div class="row"><button class="go" data-local="share">إرسال الرابط لأختي</button></div></section><section class="box"><h3>نسخة احتياطية</h3><p>ملف فيه كل البيانات والصور، احتفظي به عندك.</p><div class="row"><button data-local="out">حفظ نسخة</button><button data-local="in">استرجاع نسخة</button></div></section>'}};
window.claude={local,use:async n=>{if(n==='downloads')return{save:async r=>save(r)};if(n!=='db'&&n!=='assets')return null;await ready;return n==='db'?{doc,collection}:assets}};
})();

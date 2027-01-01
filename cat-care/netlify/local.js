// Stands in for Claude's storage when the page is hosted elsewhere: everything stays in this browser (IndexedDB).
(()=>{
const M=new Map(),P=new Map(),L=new Set(),cp=o=>JSON.parse(JSON.stringify(o));
const wait=q=>new Promise((ok,no)=>{q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)});
const ready=(async()=>{const q=indexedDB.open('qitati',1);q.onupgradeneeded=()=>{q.result.createObjectStore('docs');q.result.createObjectStore('photos')};const d=await wait(q);
  for(const[n,m]of[['docs',M],['photos',P]]){const s=d.transaction(n).objectStore(n),[k,v]=await Promise.all([wait(s.getAllKeys()),wait(s.getAll())]);k.forEach((x,i)=>m.set(x,v[i]))}
  navigator.storage?.persist?.().catch(()=>{});return d})();
// one transaction for a whole change: it is stored completely or not at all
const commit=async f=>{const d=await ready;await new Promise((ok,no)=>{const t=d.transaction(['docs','photos'],'readwrite');t.oncomplete=ok;t.onabort=t.onerror=()=>no({code:t.error?.name==='QuotaExceededError'?'quota_exceeded':'internal'});f(t.objectStore('docs'),t.objectStore('photos'))})};
const meta={fromCache:false},snap=p=>({id:p.split('/').pop(),exists:M.has(p),data:()=>M.get(p),metadata:meta}),fire=p=>L.forEach(f=>f(p));
const listen=(hit,send)=>{const g=p=>(p==null||hit(p))&&send();L.add(g);setTimeout(send);return()=>L.delete(g)};
const put=async(p,v)=>{await commit(s=>s.put(v,p));M.set(p,v);fire(p)};
const doc=p=>({get:async()=>snap(p),set:async v=>put(p,cp(v)),update:async v=>{if(!M.has(p))throw{code:'not_found'};await put(p,{...M.get(p),...cp(v)})},delete:async()=>{await commit(s=>s.delete(p));M.delete(p);fire(p)},onSnapshot:f=>listen(x=>x===p,()=>f(snap(p)))});
const collection=c=>{const inside=k=>k.startsWith(c+'/')&&!k.slice(c.length+1).includes('/');return{onSnapshot:f=>listen(inside,()=>f({docs:[...M.keys()].filter(inside).sort().map(snap),metadata:meta}))}};
const b64=b=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(b)});
const assets={upload:async b=>{const id=[...crypto.getRandomValues(new Uint8Array(8))].map(x=>x.toString(16).padStart(2,'0')).join(''),v=await b64(b);await commit((_,s)=>s.put(v,id));P.set(id,v);return{id}},delete:async id=>{await commit((_,s)=>s.delete(id));P.delete(id)}};
const save=({filename,data})=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:/\.ics$/.test(filename)?'text/calendar':'application/json'}));a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)};
const PATH=/^(cats|meals|health|weights|board|settings)\/[\w-]{1,64}$|^log\/\d{4}-\d\d\/e\/[\w-]{1,80}$/,PIC=/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
async function restore(file){let o;try{o=JSON.parse(await file.text())}catch{}
  const D=Object.entries(o?.docs||{}),F=Object.entries(o?.photos||{});
  if(o?.app!=='qitati'||!D.length||D.some(([k,v])=>!PATH.test(k)||!v||typeof v!=='object')||F.some(([k,v])=>!/^\w{1,64}$/.test(k)||!PIC.test(v)))return alert('هذا مو ملف بيانات أكل قططي');
  if([...M.keys()].some(k=>k.startsWith('cats/'))&&!confirm('البيانات الموجودة هنا راح تنمسح وينحط مكانها اللي في الملف. نكمل؟'))return;
  try{await commit((a,b)=>{a.clear();b.clear();D.forEach(([k,v])=>a.put(v,k));F.forEach(([k,v])=>b.put(v,k))})}catch{return alert('ما انحفظت البيانات. يمكن المساحة ممتلئة')}
  M.clear();P.clear();D.forEach(([k,v])=>M.set(k,v));F.forEach(([k,v])=>P.set(k,v));fire()}
document.addEventListener('click',async e=>{const k=e.target.closest?.('[data-local]')?.dataset.local;
  if(k==='in'){const i=document.createElement('input');i.type='file';i.accept='.json,application/json';i.hidden=true;i.onchange=()=>{if(i.files[0])restore(i.files[0]);i.remove()};document.body.append(i);i.click()}
  if(k==='out'){const d=new Date();save({filename:`qitati-${d.getFullYear()}-${d.getMonth()+1}-${d.getDate()}.json`,data:JSON.stringify({app:'qitati',v:1,docs:Object.fromEntries(M),photos:Object.fromEntries(P)})})}});
const local={photo:id=>P.get(id)??'',first:'<div class="row" style="justify-content:center;padding-top:12px"><button data-local="in">عندي ملف بيانات</button></div>',
  box:'<section class="box"><h3>نسخة احتياطية</h3><p>بياناتك محفوظة في هذا المتصفح بس. خذي نسخة كل فترة عشان ما تضيع.</p><div class="row"><button class="go" data-local="out">حفظ نسخة</button><button data-local="in">استرجاع نسخة</button></div></section>'};
window.claude={local,use:async n=>{if(n==='downloads')return{save:async r=>save(r)};if(n!=='db'&&n!=='assets')return null;await ready;return n==='db'?{doc,collection}:assets}};
})();

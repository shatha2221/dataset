// Shared storage for one household. Whoever holds the private key (it is part of their link) reads and writes;
// the first key that saves something owns the site, and every other key is refused.
import {getStore} from '@netlify/blobs';
import {createHash} from 'node:crypto';
export const config={path:['/api/data','/api/photo']};
const PATH=/^(cats|meals|health|weights|board|settings)\/[\w-]{1,64}$|^log\/\d{4}-\d\d\/e\/[\w-]{1,80}$/,ID=/^\w{8,64}$/,KEY=/^[a-f0-9]{32}$/;
const json=(o,status=200)=>new Response(JSON.stringify(o),{status,headers:{'content-type':'application/json','cache-control':'no-store'}}),no=(code,status)=>json({code},status);
const isObj=v=>v&&typeof v==='object'&&!Array.isArray(v),own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
async function change(store,f){for(let i=0;i<8;i++){const c=await store.getWithMetadata('state',{type:'json'}),s=c?.data||{rev:0,docs:{}},e=f(s);if(e)return e;
  s.rev++;const t=JSON.stringify(s);if(t.length>4e6)return no('quota_exceeded',413);
  const r=await store.set('state',t,c?{onlyIfMatch:c.etag}:{onlyIfNew:true});if(r.modified)return json({rev:s.rev});await new Promise(r=>setTimeout(r,40+Math.random()*120*(i+1)))}return no('busy',503)}
export default async req=>{
  const u=new URL(req.url),key=req.headers.get('x-key')||u.searchParams.get('k')||'',store=getStore({name:'qitati',consistency:'strong'}),owner=await store.get('owner');
  if(!KEY.test(key))return no(owner?'claimed':'free',403);
  const me=createHash('sha256').update(key).digest('hex');if(owner&&owner!==me)return no('claimed',403);
  const claim=async()=>{if(owner)return true;const r=await store.set('owner',me,{onlyIfNew:true});return r.modified||await store.get('owner')===me};
  if(u.pathname==='/api/photo'){const id=u.searchParams.get('id')||'';if(!ID.test(id))return no('bad',400);
    if(req.method==='GET'){if(!owner)return no('none',404);const p=await store.getWithMetadata('photo/'+id,{type:'arrayBuffer'});return p?new Response(p.data,{headers:{'content-type':p.metadata.type,'cache-control':'private, max-age=31536000, immutable'}}):no('none',404)}
    if(req.method==='PUT'){const type=req.headers.get('content-type')||'';if(!/^image\/(jpeg|png|webp)$/.test(type))return no('bad',400);const b=await req.arrayBuffer();if(!b.byteLength||b.byteLength>4e6)return no('quota_exceeded',413);if(!await claim())return no('claimed',403);await store.set('photo/'+id,b,{metadata:{type}});return json({id})}
    if(req.method==='DELETE'){if(owner)await store.delete('photo/'+id);return json({id})}
    return no('bad',405)}
  if(req.method==='GET'){const s=owner&&await store.get('state',{type:'json'})||{rev:0,docs:{}};return+u.searchParams.get('rev')===s.rev&&s.rev?json({rev:s.rev}):json(s)}
  if(req.method!=='POST')return no('bad',405);
  let b;try{b=await req.json()}catch{}const ops=b?.ops;
  if(!Array.isArray(ops)||!ops.length||ops.length>5000||ops.some(o=>!isObj(o)||!PATH.test(o.p)||!['set','merge','delete'].includes(o.op)||o.op!=='delete'&&(!isObj(o.v)||JSON.stringify(o.v).length>3e4)))return no('bad',400);
  if(!await claim())return no('claimed',403);
  return change(store,s=>{if(b.replace)s.docs={};for(const{op,p,v}of ops){if(op==='delete')delete s.docs[p];else if(op==='set')s.docs[p]=v;else{if(!own(s.docs,p))return no('not_found',404);s.docs[p]={...s.docs[p],...v}}}})
};

// Development only: stands in for window.claude and fills it with a fixture. Never published.
(()=>{
const M=new Map(),L=new Set();
const snap=p=>({id:p.split('/').pop(),exists:M.has(p),data:()=>M.get(p),metadata:{fromCache:false}}),fire=()=>L.forEach(f=>f()),cp=o=>JSON.parse(JSON.stringify(o));
const doc=p=>{if(p.split('/').length%2)throw TypeError(p);return{get:async()=>snap(p),set:async d=>{M.set(p,cp(d));fire()},update:async d=>{if(!M.has(p))throw{code:'invalid_argument'};M.set(p,{...M.get(p),...cp(d)});fire()},delete:async()=>{M.delete(p);fire()},onSnapshot:f=>{const g=()=>f(snap(p));L.add(g);setTimeout(g)}}};
const collection=c=>{if(c.split('/').length%2==0)throw TypeError(c);return{onSnapshot:f=>{const g=()=>f({docs:[...M.keys()].filter(k=>k.startsWith(c+'/')&&k.split('/').length===c.split('/').length+1).map(snap),metadata:{fromCache:false}});L.add(g);setTimeout(g)}}};
const p2=n=>String(n).padStart(2,'0'),day=n=>{const d=new Date();d.setDate(d.getDate()+n);return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate())},at=(d,t)=>+new Date(d+'T'+t+':00');
const feed=(id,m,n,t,o={})=>{const d=day(n);M.set(`log/${d.slice(0,7)}/e/${m?d+'_'+m:id}`,{type:'feed',...(m?{meal:m}:{}),day:d,at:at(d,t),name:'وجبة',g:60,dry:true,cats:[],note:'',...o})};
const cat=(id,name,coat,o={})=>M.set('cats/'+id,{name,coat,made:M.size,sex:'',birth:'',breed:'',neutered:'',allergy:'',chip:'',vet:'',vetPhone:'',note:'',...o});
const meal=(id,name,time,o={})=>M.set('meals/'+id,{name,time,g:60,dry:true,food:'',cats:[],on:true,since:day(-60),...o});
const F={
demo(){cat('a','مشمش','orange',{sex:'m',birth:day(-900)});cat('b','لولو','calico',{sex:'f',birth:day(-500)});meal('m1','الفطور','07:00');meal('m2','العشاء','19:00');for(let i=1;i<8;i++){feed(0,'m1',-i,'07:05',{name:'الفطور'});feed(0,'m2',-i,'19:10',{name:'العشاء'})}M.set('weights/w1',{cat:'a',kg:4.2,date:day(-30)});M.set('weights/w2',{cat:'a',kg:4.3,date:day(-2)});M.set('health/h1',{cat:'a',kind:'worm',title:'دواء الديدان',last:day(-85),every:90,next:day(5),note:'',hist:[day(-85)]})},
worst(){
 cat('a','الأميرة لؤلؤة بنت مشمش الشيرازية','calico',{sex:'f',birth:day(-7700),breed:'شيرازي مخلوط مع سكوتش فولد طويل الشعر',neutered:'y',allergy:'حساسية من الدجاج والقمح، وقصور مزمن في الكلى يحتاج أكل علاجي رينال فقط',chip:'682009100123456',vet:'مستشفى ومركز الرعاية البيطرية المتكاملة للحيوانات الأليفة',vetPhone:'+966 11 555 0123 ext. 4471',note:'تخاف من المكنسة.\nما تحب أحد يشيلها.\nhttps://example.com/reports/2026/blood-test-results-final-v12-princess-loaloa.pdf'});
 cat('b','لو','black');cat('c','Bartholomew-Fitzgerald','grey',{photo:'missing-asset',sex:'m',birth:day(-3)});cat('d','ميمي 👑🐾','siam');cat('e','<b>فلفل</b>','not-a-coat');cat('f','سمسم','white');cat('g','كراميل','brown');cat('h','بندق','orange');cat('i','زيتون','tux');cat('j','فستق','grey');
 meal('m0','وجبة نص الليل','00:00',{cats:['b','j']});meal('m1','الفطور العلاجي مع دواء الكلى والفيتامينات','10:10',{g:1250,dry:false,food:'رويال كانين رينال رطب مخلوط بماء دافئ ونص كبسولة أوميغا',cats:['a','c','d','e','f','g']});meal('m2','غداء','12:30',{g:0});meal('m3','غداء ثاني','12:30',{cats:['deleted']});meal('m4','عشاء','22:45');meal('m5','سحور','04:00',{on:false});
 for(let i=1;i<60;i++){feed(0,'m2',-i,'12:31',{name:'غداء'});if(i%3)feed(0,'m4',-i,'23:59',{name:'عشاء'});feed('x'+i,0,-i,'15:00',{name:'سناك',note:i===1?'ما كمّل أكله، ترك تقريبًا النصف وبعدها استفرغ شعر. <img src=x onerror=alert(1)>':''})}
 M.set('log/'+day(-5).slice(0,7)+'/e/c1',{type:'care',k:'litter',day:day(-5),at:at(day(-5),'09:00'),name:'تنظيف الرمل',note:''});
 const h=(id,o)=>M.set('health/'+id,{cat:'',kind:'other',title:'دواء',last:'',every:0,next:'',note:'',hist:[],...o});
 h('h1',{cat:'a',title:'حقنة السوائل تحت الجلد مع فحص وظائف الكلى وضغط الدم',next:day(-412),every:1,hist:Array.from({length:30},(_,i)=>day(-412-i)),note:'150 مل رينجر لاكتيت'});h('h2',{next:day(-1),title:'قص الأظافر'});h('h3',{next:day(0),cat:'deleted'});h('h4',{next:day(1)});h('h5',{next:day(2),cat:'e'});h('h6',{next:day(11),cat:'c'});
 for(let i=0;i<14;i++)M.set('weights/a'+i,{cat:'a',kg:+(12.35-i*.15).toFixed(2),date:day(-170+i*12)});M.set('weights/b1',{cat:'c',kg:.09,date:day(-1)});M.set('weights/d1',{cat:'d',kg:4,date:day(-9)});M.set('weights/d2',{cat:'d',kg:4,date:day(-1)});
 M.set('settings/food',{g:400,opened:day(-20),at:at(day(-20),'08:00')})},
empty(){},
one(){cat('a','لو','white');meal('m1','الفطور','07:00',{g:1});feed(0,'m1',-1,'07:00',{name:'الفطور',g:1});M.set('weights/w',{cat:'a',kg:1,date:day(-1)});M.set('health/h',{cat:'a',kind:'med',title:'دواء',last:day(-1),every:1,next:day(1),note:'',hist:[day(-1)]});M.set('settings/food',{g:3,opened:day(-2),at:at(day(-2),'08:00')})},
huge(){F.demo();for(let i=0;i<60;i++)for(let j=0;j<20;j++)feed('z'+i+'_'+j,0,-i,p2(j)+':15',{name:'سناك'});for(let i=0;i<40;i++)cat('k'+i,'قط '+(i+1),['orange','grey','black','tux'][i%4])}};
(F[window.__data]||F.demo)();
window.M=M;window.claude={use:async n=>n==='db'?{doc,collection}:n==='downloads'?{save:async r=>{window.saved=r.data}}:n==='assets'?{upload:async()=>({id:'x'}),delete:async()=>{}}:null};
})();

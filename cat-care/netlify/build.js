// Builds the self-hosted copy: node netlify/build.js OUT_DIR
const fs=require('fs'),path=require('path'),{chromium}=require('playwright');
(async()=>{const out=process.argv[2],H=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),L=fs.readFileSync(path.join(__dirname,'local.js'),'utf8');fs.mkdirSync(out,{recursive:true});
const head='<meta name="robots" content="noindex">\n<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="icon-192.png">\n<link rel="apple-touch-icon" href="icon-180.png">\n<meta name="apple-mobile-web-app-title" content="أكل قططي">\n<meta name="theme-color" content="#fff5ec">\n';
let s=H.replace(/<meta name="claude:search"[^>]*>\n?/,'').replace('<style>',()=>head+'<style>');const i=s.indexOf('<script>');if(i<0)throw Error('no script');s=s.slice(0,i)+'<script>\n'+L+'</script>\n'+s.slice(i);fs.writeFileSync(path.join(out,'index.html'),s);
fs.writeFileSync(path.join(out,'manifest.webmanifest'),JSON.stringify({name:'أكل قططي',short_name:'أكل قططي',lang:'ar',dir:'rtl',start_url:'./',display:'standalone',background_color:'#fff5ec',theme_color:'#fff5ec',icons:[192,512].map(n=>({src:`icon-${n}.png`,sizes:`${n}x${n}`,type:'image/png'}))}));
const b=await chromium.launch(),p=await b.newPage();await p.goto('file://'+path.resolve(out,'index.html'));await p.waitForSelector('.masc svg');const svg=await p.$eval('.masc svg',e=>e.outerHTML);
for(const n of[180,192,512]){await p.setViewportSize({width:n,height:n});await p.setContent(`<body style="margin:0;height:100vh;background:linear-gradient(#ffd0dd,#ffcfae);display:grid;place-items:end center;overflow:hidden">${svg.replace('<svg',`<svg style="width:84%;margin-bottom:-16%;overflow:visible"`)}`);await p.screenshot({path:path.join(out,`icon-${n}.png`)})}
await b.close()})()

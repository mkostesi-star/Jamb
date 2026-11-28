// Makes icons/v10/og2-1200x630.jpg from tools/og/og.html (a headless browser, then scaled with sharp-free canvas).
//   cd tests && node ../tools/og/make.js
let pw;try{pw=require('playwright');}catch(e){pw=require('/opt/npm-tools/node_modules/playwright');}
const path=require('path');
(async()=>{
  const b=await pw.chromium.launch();const pg=await b.newPage({viewport:{width:1376,height:722},deviceScaleFactor:1200/1376});
  await pg.goto('file://'+path.join(__dirname,'og.html'));await pg.waitForFunction(()=>document.body.dataset.ready==='1');await pg.waitForTimeout(300);
  await pg.screenshot({path:path.join(__dirname,'og.png')});
  await b.close();console.log('tools/og/og.png written; convert it to icons/v10/og2-1200x630.jpg');
})();

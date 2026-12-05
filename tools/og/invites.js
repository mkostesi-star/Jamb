// Makes the link-preview pictures of the invite links (v12.7): icons/v10/og-<kind>.jpg, the café front with a card.
//   cd tests && node ../tools/og/invites.js
let pw;try{pw=require('playwright');}catch(e){pw=require('/opt/npm-tools/node_modules/playwright');}
const path=require('path'),K=require('./invites.json');
(async()=>{
  const b=await pw.chromium.launch();const pg=await b.newPage({viewport:{width:1376,height:722},deviceScaleFactor:1200/1376});
  for(const [k,v] of Object.entries(K)){
    await pg.goto('file://'+path.join(__dirname,'og.html')+'?c='+encodeURIComponent(v.cap)+'&s='+encodeURIComponent(v.small));
    await pg.waitForFunction(()=>document.body.dataset.ready==='1');await pg.waitForTimeout(300);
    await pg.screenshot({path:path.join(__dirname,'../../icons/v10/og-'+k+'.jpg'),type:'jpeg',quality:84});
  }
  await b.close();console.log('written: '+Object.keys(K).map(k=>'og-'+k+'.jpg').join(', '));
})();

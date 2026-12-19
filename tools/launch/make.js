// Launch pictures from tools/launch/post.html. Needs `python3 -m http.server 8090` in the repo root and
// phone screenshots (1080x1920) in /tmp/lk. Writes into the folder given as the first argument.
const {chromium}=require('playwright');const out=process.argv[2]||'/tmp/launch';require('fs').mkdirSync(out,{recursive:true});
const J=[
 ['square-hr','square','Jamb kao za stolom u kafiću.','Besplatno, na mobitelu i računalu.'],
 ['square-en','square','Yamb, like at a café table.','Free, on your phone and computer.'],
 ['story-hr-home','story','Jamb kao za stolom u kafiću.','','home-day.png'],
 ['story-hr-game','story','Kocke u šalicama, listić na mramoru.','','game.png'],
 ['story-hr-stamps','story','Skupljaj pečate za sve što odigraš.','','stamps.png'],
 ['story-hr-stories','story','Priče iz kafića: odigraj Eminu zadaću.','','ema.png'],
 ['story-en-home','story','Yamb, like at a café table.','','home-day.png']];
(async()=>{const b=await chromium.launch();
for(const [n,k,t,s,p] of J){const W=1080,H=k==='story'?1920:1080;const pg=await b.newPage({viewport:{width:W,height:H}});
  const u=new URL('http://localhost:8090/tools/launch/post.html');u.searchParams.set('k',k);u.searchParams.set('t',t);if(s)u.searchParams.set('s',s);if(p)u.searchParams.set('p','/lk/'+p);
  await pg.goto(u.href);await pg.waitForTimeout(700);await pg.screenshot({path:`${out}/${n}.jpg`,type:'jpeg',quality:90});await pg.close();}
await b.close();})();

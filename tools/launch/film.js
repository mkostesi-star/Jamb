/* Films the real game for the launch video: one Daily turn (three rolls and a Jamb), 30 pictures a second.
   Usage: python3 -m http.server 8090 in the repo root, then node tools/launch/film.js <outdir> <hr|en>
   The dice come from a made-up seed, never from a real day. */
const {chromium}=require('playwright'),fs=require('fs');
(async()=>{
  const [out,L]=[process.argv[2],process.argv[3]||'hr'],DAY=L==='hr'?'2027-01-11':'2027-01-26',SEED='daily:'+DAY+(L==='hr'?':v158':':v37221');
  fs.mkdirSync(out,{recursive:true});
  const b=await chromium.launch(),x=await b.newContext({viewport:{width:412,height:800},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:L==='hr'?'hr-HR':'en-GB',serviceWorkers:'block'});
  await x.addInitScript(([d,s])=>{window.JAMB_CLOUD={url:''};window.JAMB_RELAY={url:'',key:''};localStorage.setItem('jamb4-dseed',JSON.stringify({[d]:s}));},[DAY,SEED]);
  const p=await x.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>console.log('page error',e.message));
  await p.clock.install({time:new Date(DAY+'T19:00:00')});
  await p.goto('http://localhost:8090/'+(L==='hr'?'hr/':''));
  await p.waitForFunction(()=>window.__jamb);await p.clock.runFor(1500);
  await p.clock.pauseAt(new Date(DAY+'T19:01:00'));
  /* CSS animations follow the same stepped clock */
  await p.evaluate(()=>{window.__an=new Map();window.__step=ms=>{for(const a of document.getAnimations()){if(!window.__an.has(a)){a.pause();window.__an.set(a,+a.currentTime||0);}const t=window.__an.get(a)+ms;window.__an.set(a,t);const e=a.effect.getComputedTiming().endTime;if(t>=e&&isFinite(e))a.finish();else a.currentTime=t;}};});
  let n=0;const ev=[];
  const run=async s=>{for(let i=0;i<Math.round(s*30);i++){await p.clock.runFor(n%3?33:34);await p.evaluate(()=>window.__step(33.3));await p.screenshot({path:`${out}/${String(n).padStart(4,'0')}.jpg`,type:'jpeg',quality:92});n++;}};
  const tap=async(sel,name)=>{const bb=await p.locator(sel).first().boundingBox();ev.push({n,name,x:bb.x+bb.width/2,y:bb.y+bb.height/2});await p.evaluate(s=>document.querySelector(s).click(),sel);};
  const roll='.glass[data-act=roll]';
  await run(.5);await tap('[data-act=dailypage]','open');await run(1.9);
  await tap('#panel [data-act=daily]','play');await run(1.1);
  await tap(roll,'roll');await run(1.5);
  for(const i of [0,2]){await tap(`.die[data-i="${i}"]`,'keep');await run(.38);}
  await run(.2);await tap(roll,'roll');await run(1.4);
  for(const i of [1,3]){await tap(`.die[data-i="${i}"]`,'keep');await run(.36);}
  await run(.35);await tap(roll,'roll');await run(1.5);
  await tap('.cell[data-act=cell][data-r="jamb"]','cell');await run(.6);
  if(await p.$('[data-act=write]')){await tap('[data-act=write]','write');}
  await run(2.2);
  fs.writeFileSync(out+'/events.json',JSON.stringify(ev));console.log(n,JSON.stringify(ev));await b.close();
})();

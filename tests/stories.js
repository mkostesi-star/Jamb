// The stories (v15.23): one opens after the other, a chapter won moves the story on, the end opens the five new
// opponents and gives the stamps, each story has its own tune, and the words are there in all six languages.
//   node stories.js        (under a minute; SHOTS=<folder> also saves pictures)
const L=require('./lib.js');
let bad=0;const ok=(c,m,seen)=>{if(c)console.log('  ok    '+m);else{bad++;console.log('  FAIL  '+m+(seen!=null?'  seen: '+JSON.stringify(seen):''));}};
(async()=>{
  const srv=await L.servers(),browser=await L.chromium.launch(),T=new L.Table(browser);
  const shot=(pg,n)=>process.env.SHOTS?pg.screenshot({path:process.env.SHOTS+'/'+n+'.png'}):null;
  const setup=(pg,o)=>pg.evaluate(o=>{const j=window.__jamb;Object.assign(j.prefs,{lang:o.lang||'en',botFast:true,name:'Iva'});Object.assign(j.stats,{played:3},o.stats);j.closeForTest();},o);
  const shelf=async pg=>{await pg.evaluate(()=>window.__jamb.closeForTest());await pg.click('[data-act=open][data-k=stories]');await pg.waitForSelector('.shelf');};
  // the open chapter, played to its last box and won or lost: every sheet is filled but one box of yours
  const chapter=async(pg,win)=>{
    await pg.click('.chap.now [data-act=campplay]');
    await pg.waitForFunction(()=>window.__jamb.G&&window.__jamb.G.camp&&!window.__jamb.G.over);
    const who=await pg.evaluate(win=>{const j=window.__jamb,g=j.G;
      g.players.forEach((p,i)=>{for(const c in p.sheet)for(const r in p.sheet[c])p.sheet[c][r]=(i===0)===win?(r==='jamb'?80:r==='min'?5:r==='max'?30:3):0;});
      const c=g.rules.cols[0],r=c==='up'?'1':'jamb';g.players[0].sheet[c][r]=null;return g.players[1].char;},win);
    if(!await pg.evaluate(()=>window.__jamb.G.current===0))throw new Error('not your turn');
    await L.roll(pg);await L.write(pg);
    await pg.waitForFunction(()=>window.__jamb.G.over,null,{timeout:15000});await pg.waitForSelector('.slip.camp',{timeout:15000});
    return who;
  };
  try{
    // 1. order: The Offer waits for Ema's homework
    const a=await T.phone('new');await setup(a,{stats:{}});await shelf(a);
    ok(await a.locator('.cover.next').count()===1&&await a.locator('[data-k=camp][data-id=gigant]').count()===0,'The Offer is wrapped until Ema\'s homework is finished');
    ok(/Emma's homework/.test(await a.locator('.cover.next .ribbon').innerText()),'the wrapped book says which story comes first');
    await shot(a,'1-shelf-locked');
    await a.evaluate(()=>window.__jamb.closeForTest());await a.click('[data-act=open][data-k=cpu]');
    await a.click('.charpick [data-ch=leo]');
    let s=await a.evaluate(()=>({chars:(window.__jamb.ui.modal.chars||[]).slice(),card:document.querySelector('.charcard').textContent}));
    ok(!s.chars.includes('leo')&&/The Offer/.test(s.card),'a new opponent cannot be picked before the story, and says where to meet',s);
    await shot(a,'2-picker-locked');
    // 2. the whole story, with one loss on the way
    const b=await T.phone('story');await setup(b,{stats:{camp:{ema:{ch:4,w:0,done:'2026-12-20'}}}});await shelf(b);await shot(b,'3-shelf-open');
    await b.click('[data-k=camp][data-id=gigant]');await b.waitForSelector('.story.contract');await shot(b,'4-story');
    // what is heard at the end of a game, and when
    await b.evaluate(()=>{const A=window.JambAudio;window.HEARD=[];for(const k of ['chapter','win','stamp','lose']){const f=A[k];A[k]=(...a)=>{window.HEARD.push([k,Date.now()]);return f(...a);};}});
    const met=[],want=['leo','nika','boris','boris','vesna','vesna','viktor','viktor'];
    await chapter(b,false);
    ok(await b.evaluate(()=>window.__jamb.stats.camp.gigant.ch===0),'a lost game does not move the story on');
    for(let i=0;i<want.length;i++){
      await b.click('.slip.camp button');await b.waitForSelector('.story.contract');
      met.push(await chapter(b,true));
      if(i===0){
        await shot(b,'5-chapter-won');await b.waitForFunction(()=>window.HEARD.some(x=>x[0]==='win'),null,{timeout:8000});
        const h=(await b.evaluate(()=>window.HEARD)).filter(x=>x[0]!=='lose'),c=h.find(x=>x[0]==='chapter'),w=h.find(x=>x[0]==='win');
        ok(h[0]===c&&w[1]-c[1]>=1200,'the story\'s own sound is over before the applause starts',h);
      }
    }
    ok(met.join()===want.join(),'the five come in order, with the wins each one takes',met);
    s=await b.evaluate(()=>{const j=window.__jamb;return{done:!!j.stats.camp.gigant.done,st:Object.keys(j.stats.stamps||{}),beat:Object.keys(j.stats.beat||{}),btn:document.querySelector('.slip.camp button').dataset.k};});
    ok(s.done&&s.st.includes('gigant')&&!s.st.includes('campclean')&&!s.st.includes('gigant5'),'the end gives the stamp, and no clean-run stamp after a loss',s);
    ok(!s.beat.length&&s.btn==='stories','story wins are not first wins in ordinary games, and the end leads back to the shelf',s);
    await shot(b,'6-story-end');
    // 3. the five as ordinary opponents
    await b.evaluate(()=>{window.__jamb.closeForTest();});await b.evaluate(()=>{const x=document.querySelector('[data-act=exit]');if(x)x.click();});
    await b.waitForSelector('[data-act=open][data-k=cpu]');await b.click('[data-act=open][data-k=cpu]');
    for(const k of ['leo','nika','boris','vesna'])await b.click(`.charpick [data-ch=${k}]`);
    const first=await b.evaluate(()=>window.__jamb.ui.modal.chars[0]);await b.click(`.charpick [data-ch=${first}]`);await b.click('.charpick [data-ch=viktor]');await shot(b,'7-picker-open');
    await b.click('.panel [data-act=startcpu]');await b.waitForFunction(()=>window.__jamb.G&&!window.__jamb.G.camp&&window.__jamb.G.players.length===6);
    await b.evaluate(()=>{const g=window.__jamb.G;g.players.forEach((p,i)=>{for(const c in p.sheet)for(const r in p.sheet[c])p.sheet[c][r]=i?0:(r==='min'?5:20);});g.players[0].sheet.free.jamb=null;});
    await L.roll(b);await L.write(b);await b.waitForFunction(()=>window.__jamb.G.over,null,{timeout:15000});
    s=await b.evaluate(()=>Object.keys(window.__jamb.stats.stamps));ok(s.includes('gigant5'),'beating all five in ordinary games gives the second stamp',s);
    // 4. the words, in every language, on every chapter and card
    const c=await T.phone('words');
    for(const l of ['hr','en','sr','bs','sl','de']){
      await setup(c,{lang:l,stats:{camp:{ema:{ch:4,w:0,done:'2026-12-20'},gigant:{ch:4,w:1,done:'2027-01-10'}}}});await shelf(c);
      await c.click('[data-k=camp][data-id=gigant]');await c.waitForSelector('.story.contract');
      const t=await c.locator('.panel').innerText();
      const miss=await c.evaluate(l=>{const D=window.JambI18n._D[l],o=[];for(const n of ['leo','nika','boris','vesna','viktor'])for(const k of ['name','mono','bio','habit','quote','greet','myJamb','yourJamb','myZero','yourZero','yourBig','win','lose'])if(!D['ch.'+n+'.'+k])o.push(n+'.'+k);
        for(const k in D)if(false)o.push(k);for(const k of ['st.gigant','st.gigant.how','st.gigant5','st.gigant5.how','storyAfter','charAfter'])if(!D[k])o.push(k);return o;},l);
      ok(!/\bof(\d|T|I|E)|undefined|\{/.test(t)&&!miss.length,l+': all the words are there',miss);
      if(l==='hr'||l==='de')await shot(c,'8-words-'+l);
      const wide=await c.evaluate(()=>document.documentElement.scrollWidth-innerWidth);ok(wide<=0,l+': nothing sticks out',wide);
    }
    ok(!T.errs.length,'no errors on the pages',T.errs);
    // 5. the music follows the story (the player itself is a stand-in)
    const m=await T.phone('music');
    s=await m.evaluate(async()=>{
      const real=window.Audio,log=[];
      window.Audio=function(){return{volume:1,preload:'',currentTime:0,duration:100,set src(v){log.push(v.split('/').pop());},play(){return Promise.resolve();},pause(){},addEventListener(){},removeEventListener(){}};};
      const M=window.JambMusic,ac=new AudioContext(),w=ms=>new Promise(r=>setTimeout(r,ms));
      M.setMood('main');M.start(ac,ac.destination,ac.destination);await w(100);
      M.setMood('story-gigant');await w(1500);const inS=M.track;M.setMood('story-ema');await w(1500);const other=M.track;M.setMood('daily');await w(1500);const day=M.track;M.setMood('story-ema');await w(1500);M.setMood('main');await w(1500);const out=M.track;
      M.stop();window.Audio=real;return{inS,other,day,out,log};});
    ok(s.inS==='story-gigant'&&s.other==='story-ema'&&s.day==='morning-cafe'&&s.out&&!/^story/.test(s.out)&&s.out!=='morning-cafe','each story brings its own tune and the café mix returns after it',s);
  }catch(e){bad++;console.log('  FAIL  '+(e.stack||e.message));}
  await T.close();await browser.close();srv.close();
  console.log(bad?`\n${bad} failed`:'\nall good');process.exit(bad?1:0);
})();

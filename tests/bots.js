// Games against the computer (v15.20): Undo until your next roll with the computer's throws repeated, the line that says
// what the computer wrote, your own sheet kept on screen, fast computer players, the bonus threshold in steps of one.
//   node bots.js        (under a minute)
const L=require('./lib.js');
let bad=0;const ok=(c,m,seen)=>{if(c)console.log('  ok    '+m);else{bad++;console.log('  FAIL  '+m+(seen!=null?'  seen: '+JSON.stringify(seen):''));}};
(async()=>{
  const srv=await L.servers(),browser=await L.chromium.launch(),T=new L.Table(browser);
  const G=pg=>pg.evaluate(()=>{const j=window.__jamb,g=j.G;return{cur:g.current,roll:g.turn.roll,rolling:!!j.ui.rolling,filled:g.players.map(p=>Object.values(p.sheet).reduce((a,c)=>a+Object.values(c).filter(v=>v!==null).length,0)),
    label:document.querySelector('#game .paper').getAttribute('aria-label'),hint:document.querySelector('#tray .hint').textContent,undo:!!document.querySelector('[data-act=undo]')};});
  const myRoll0=pg=>pg.waitForFunction(()=>{const g=window.__jamb.G;return g.current===0&&g.turn.roll===0;},null,{timeout:20000});
  const start=async(pg,o)=>{await pg.evaluate(o=>Object.assign(window.__jamb.prefs,o),o||{});await pg.click('[data-act=open][data-k=cpu]');await pg.click('.panel [data-act=startcpu]');await pg.waitForFunction(()=>window.__jamb.G&&window.__jamb.G.mode==='cpu');};
  // the throws of the computer, seen as each roll lands
  const watch=pg=>pg.evaluate(()=>{window.SEEN=[];let k='';setInterval(()=>{const g=window.__jamb.G;if(!g||g.current!==1||!g.turn.roll)return;const x=g.players[1].char+g.turn.roll+':'+g.turn.dice.join('');if(x!==k){k=x;window.SEEN.push(x);}},15);});
  try{
    const run=async(tag,view)=>{
      const pg=await T.phone(tag,{viewport:view});
      await start(pg,{botFast:true,char:'profesor'});await watch(pg);
      await L.turn(pg,1);await pg.waitForFunction(()=>window.__jamb.G.current===1&&window.__jamb.G.turn.roll===2,null,{timeout:15000});
      let s=await G(pg);ok(s.undo,tag+': Undo is there while the computer plays',s);
      const seen=await pg.evaluate(()=>window.SEEN.slice());
      await pg.click('[data-act=undo]');s=await G(pg);
      ok(s.cur===0&&s.roll===1&&s.filled.join()==='0,0'&&!s.rolling,tag+': Undo in the middle of the computer\'s turn gives your turn back',s);
      await pg.waitForTimeout(1500);s=await G(pg);ok(s.cur===0&&s.roll===1&&s.filled.join()==='0,0',tag+': the stopped computer does not carry on',s);
      await pg.evaluate(()=>{window.SEEN.length=0;});
      await L.write(pg);await myRoll0(pg);
      const again=await pg.evaluate(()=>window.SEEN.slice());
      ok(again[0]===seen[0]&&again[1]===seen[1],tag+': after an undo the computer gets the same throws',{seen,again});
      s=await G(pg);const w=await pg.evaluate(()=>{const g=window.__jamb.G,p=g.players[1].sheet;for(const c in p)for(const r in p[c])if(p[c][r]!==null)return p[c][r];});
      ok(s.undo&&s.hint.includes('wrote '+w+': '),tag+': the line says what the computer wrote',s);
      await pg.waitForTimeout(2500);s=await G(pg);ok(s.hint.includes('wrote ')&&s.undo,tag+': it and Undo stay until you roll',s);
      if(process.env.SHOTS)await pg.screenshot({path:process.env.SHOTS+'/'+tag+'.png'});
      await pg.click('[data-act=undo]');s=await G(pg);ok(s.cur===0&&s.roll===1&&s.filled.join()==='0,0',tag+': Undo after the computer\'s whole turn takes both back',s);
      await L.write(pg);await myRoll0(pg);await L.roll(pg);s=await G(pg);
      ok(!s.undo&&!s.hint.includes('wrote '),tag+': your own roll ends both',s);
      return pg;
    };
    await run('desktop',{width:1366,height:768});await run('phone',{width:393,height:735});
    // your own sheet stays up; a tapped seat still shows the other one
    const o=await T.phone('own',{viewport:{width:393,height:735}});await start(o,{botFast:false,ownSheet:true});
    const t0=Date.now();const first=(await G(o)).label;await L.turn(o,1);
    const labels=await o.evaluate(()=>new Promise(res=>{const s=new Set(),h=setInterval(()=>{const g=window.__jamb.G;s.add(document.querySelector('#game .paper').getAttribute('aria-label'));if(g.current===0){clearInterval(h);res([...s]);}},25);}));
    const slow=Date.now()-t0;ok(labels.length===1&&labels[0]===first,'own sheet: it never leaves the screen during the computer\'s turn',labels);
    await o.click('.chip[data-p="1"]');ok((await G(o)).label!==first&&!!(await o.$('.peekbar')),'own sheet: a tapped name shows that sheet');
    await o.click('[data-act=peekoff]');ok((await G(o)).label===first&&!(await o.$('.peekbar')),'own sheet: and back');
    // v15.21: the tab with Undo ends above the cups, and what the computer says pops up once and then stays
    for(const [w,h] of [[320,568],[393,735],[430,850]]){
      const q=await T.phone('tab'+w,{viewport:{width:w,height:h}});await start(q,{botFast:false});await q.waitForTimeout(700);await L.turn(q,1);
      const m=await q.evaluate(()=>new Promise(res=>{
        let pops=0,over=-99,gaps=0,seen=false,n=0;document.addEventListener('animationstart',e=>{if(e.animationName==='pop'&&e.target.classList.contains('bubble')&&e.elapsedTime<.2)pops++;},true);
        window.__jamb.ui.bubble=null;const say=window.__jamb.sayForTest,t0=performance.now();say(1,'Still here, one long line',2600);
        const h=setInterval(()=>{const j=window.__jamb,b=document.querySelector('#bubbleRow .bubble'),s=document.querySelector('.trayIn>.status'),kept=[...document.querySelectorAll('.drow.back .die')],t=performance.now()-t0;
          if(t<2300&&t>350){n++;if(!b||+getComputedStyle(b).opacity<1)gaps++;}
          if(s&&kept.length&&j.G.current===1){seen=true;over=Math.max(over,s.getBoundingClientRect().bottom-Math.min(...kept.map(k=>k.getBoundingClientRect().top)));}
          if(j.G.current===0||t>15000){clearInterval(h);res({pops,over:Math.round(over),gaps,seen,n});}},15);}));
      ok(m.pops<=1&&m.gaps===0&&m.n>20,w+' wide: the bubble pops up once and stays',m);
      ok(!m.seen||m.over<=1,w+' wide: the tab does not cover the kept cups',m);
      if(process.env.SHOTS)await q.screenshot({path:process.env.SHOTS+'/tab'+w+'.png'});
    }
    // settings and the bonus
    await o.click('.gtop [data-k=settings]');await o.waitForSelector('[data-act=pref][data-k=botFast]');
    await o.click('[data-act=pref][data-k=botFast]');await o.click('[data-act=pref][data-k=ownSheet]');
    ok(await o.evaluate(()=>window.__jamb.prefs.botFast===true&&window.__jamb.prefs.ownSheet===false),'both settings switch');
    if(process.env.SHOTS)await o.screenshot({path:process.env.SHOTS+'/settings.png'});
    const r=await T.phone('rules');await r.click('[data-act=open][data-k=cpu]');await r.click('.panel [data-act=editrules]');await r.waitForSelector('.presets');
    if(!await r.$('[data-act=step][data-k=bonusAt]'))await r.click('[data-act=rulesown]');
    for(let k=0;k<3;k++)await r.click('[data-act=step][data-k=bonusAt][data-d="1"]');
    await r.click('[data-act=saverules]');await r.waitForTimeout(400);ok(await r.evaluate(()=>window.__jamb.prefs.rules.bonusAt===63),'the bonus can start at 63');
    // the weekly maintenance strip: Sunday 6:00 to 6:30 in Zagreb, announced from 5:30, in winter and summer time
    const mt=await r.evaluate(()=>['2027-01-02T17:00Z','2027-01-03T04:29Z','2027-01-03T04:30Z','2027-01-03T04:59Z','2027-01-03T05:00Z','2027-01-03T05:29Z','2027-01-03T05:30Z','2027-03-28T04:00Z','2027-03-28T04:30Z','2027-07-04T03:29Z','2027-07-04T03:59Z','2027-07-04T04:10Z','2027-10-31T05:10Z','2027-01-06T05:10Z'].map(s=>{const w=window.__jamb.maintForTest(Date.parse(s));return w?w.on?'on':'soon':'-';}).join(' '));
    ok(mt==='- - soon soon on on - on - - soon on on -','the maintenance strip shows on Sundays from 5:30 to 6:30',mt);
    // v15.22: lower rows a house plays without: in the rules, on the sheet, for the computer and in the result
    await r.click('.panel [data-act=editrules]').catch(()=>{});await r.waitForSelector('.presets');
    if(!await r.$('[data-act=togrow]'))await r.click('[data-act=rulesown]');
    for(const k of ['kenta','triling','ful','poker','jamb'])await r.click('[data-act=togrow][data-v='+k+']');
    ok(await r.evaluate(()=>window.__jamb.ui.draft.off.join()==='kenta,triling,ful,poker'),'one lower row always stays',await r.evaluate(()=>window.__jamb.ui.draft.off));
    for(const k of ['kenta','ful','poker'])await r.click('[data-act=togrow][data-v='+k+']');
    if(process.env.SHOTS){await r.waitForTimeout(3500);await r.$eval('.rowgrid',e=>e.scrollIntoView({block:'center'}));await r.waitForTimeout(200);await r.screenshot({path:process.env.SHOTS+'/rows-rules.png'});}
    await r.click('[data-act=saverules]');await r.waitForTimeout(400);
    ok(/without: /.test(await r.$eval('#panel',e=>e.innerText)),'the rules line says what is left out');
    await r.evaluate(()=>{window.__jamb.prefs.botFast=true;});await r.click('.panel [data-act=startcpu]');await r.waitForFunction(()=>window.__jamb.G&&window.__jamb.G.mode==='cpu');
    const rs=await r.evaluate(()=>{const g=window.__jamb.G;return{keys:g.players.map(p=>Object.values(p.sheet).every(c=>!('triling' in c)&&Object.keys(c).length===12)),html:document.querySelector('#game .paper').innerText,trs:document.querySelectorAll('#game .paper tbody tr').length};});
    ok(rs.keys.every(x=>x)&&!/NaN|undefined/.test(rs.html)&&rs.trs===16,'the row is not on the sheet',rs);
    await L.turn(r,1);await myRoll0(r);
    if(process.env.SHOTS)await r.screenshot({path:process.env.SHOTS+'/rows-sheet.png'});
    // all but the last box filled, then the last turns of both and the result
    await r.evaluate(()=>{const j=window.__jamb,g=j.G;g.players.forEach(p=>{const cs=Object.keys(p.sheet);cs.forEach(c=>Object.keys(p.sheet[c]).forEach(k=>{if(p.sheet[c][k]===null)p.sheet[c][k]=k==='max'?25:5;}));p.sheet.free['1']=null;});});
    await L.turn(r,1);await r.waitForFunction(()=>window.__jamb.G.over,null,{timeout:20000});await r.waitForTimeout(1200);
    ok(!/NaN|undefined/.test(await r.evaluate(()=>document.body.innerText)),'the game ends after twelve boxes a column, with a proper result');
    ok(T.errs.length===0,'no errors on the pages',T.errs);
  }catch(e){bad++;console.log('  FAIL  '+(e.stack||e));}
  await T.close();await browser.close();srv.close();console.log(bad?bad+' failed':'all passed');process.exit(bad?1:0);
})();

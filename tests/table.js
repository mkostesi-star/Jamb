// The table (v12): rules in one tap, the waiting room card, the timer line, looking at another sheet, portraits at the seats.
//   cd tests && node table.js
const L=require('./lib.js');
let bad=0;const ok=(c,m)=>{console.log((c?'  ok    ':'  FAIL  ')+m);if(!c)bad++;};
(async()=>{
  const t0=Date.now();const srv=await L.servers();const b=await L.chromium.launch();const T=new L.Table(b);
  try{
    const h=await T.phone('Ivan');
    await h.evaluate(()=>{const j=window.__jamb;j.prefs.avatar='r04';j.savePrefs&&j.savePrefs();localStorage.setItem('jamb4-prefs',JSON.stringify(j.prefs));});
    await h.click('[data-act=open][data-k=friends]');await h.click('.panel [data-act=open][data-k=online]');await h.waitForSelector('#fName');
    await h.fill('#fName','Ivan');await h.click('[data-act=tsecon][data-v="60"]');
    // 1. a preset counts with one tap and goes back
    await h.click('[data-act=editrules]');await h.click('[data-act=preset][data-v=quick]');await h.waitForTimeout(300);
    const st=await h.evaluate(()=>({kind:window.__jamb.ui.modal&&window.__jamb.ui.modal.kind,cols:window.__jamb.prefs.rules.cols.join(',')}));
    ok(st.kind==='online'&&st.cols==='free','one tap on Quick sets it and goes back to the setup ('+st.kind+', '+st.cols+')');
    ok(/Quick · 1 column/.test(await h.$eval('#panel',e=>e.innerText))&&/about 5 min per player/.test(await h.$eval('#panel',e=>e.innerText)),'the setup shows Quick and how long it takes');
    // own rules are folded, and their button is right below them
    await h.click('[data-act=editrules]');
    ok(await h.$('[data-act=togcol]')===null,'own rules start folded when a ready-made set is in use');
    await h.click('[data-act=rulesown]');await h.click('[data-act=togcol][data-v=down]');
    ok(await h.$('.savebar.on [data-act=saverules]:not([disabled])')!==null,'changing an own rule shows the use button at hand');
    await h.click('[data-act=saverules]');await h.waitForTimeout(300);
    ok(await h.evaluate(()=>window.__jamb.prefs.rules.cols.join(','))==='down,free','own rules are used after the button');
    await h.click('[data-act=editrules]');await h.click('[data-act=preset][data-v=quick]');await h.waitForTimeout(300);
    // 2. the waiting room
    await h.click('[data-act=host]');await h.waitForFunction(()=>window.__jamb.net.state==='waiting',null,{timeout:20000});
    await h.click('[data-act=onaddbot]');await h.waitForTimeout(200);
    const code=await h.evaluate(()=>window.__jamb.online.code);
    ok(await h.$('.lobbycard [data-act=editrules]')!==null&&await h.$('.lobbycard [data-act=tseclobby]')!==null,'the host\'s waiting room shows the rules and the timer, with ways to change them');
    const g=await T.phone('Ana');
    await g.evaluate(()=>{const p=JSON.parse(localStorage.getItem('jamb4-prefs')||'{}');p.avatar='r09';localStorage.setItem('jamb4-prefs',JSON.stringify(p));});
    await L.join(g,code,'Ana');await h.waitForFunction(()=>window.__jamb.G.players.length===3);await g.waitForTimeout(500);
    ok(/Ana is at the table\. You can start\./.test(await h.$eval('#toast',e=>e.hidden?'':e.textContent)),'the host is told when Ana joins ('+await h.$eval('#toast',e=>e.textContent)+')');
    ok(await g.$('.lobbycard')!==null&&await g.$('.lobbycard [data-act=editrules]')===null&&/Ivan picks the rules/.test(await g.$eval('.lobbycard',e=>e.innerText)),'a guest sees the rules but cannot change them');
    await h.click('.lobbycard [data-act=editrules]');await h.click('[data-act=preset][data-v=family]');await h.waitForTimeout(300);
    await h.click('[data-act=tseclobby][data-v="30"]');
    let got=true;await g.waitForFunction(()=>window.__jamb.G.rules.cols.length===3&&window.__jamb.G.timer&&window.__jamb.G.timer.sec===30,null,{timeout:8000}).catch(()=>{got=false;});
    ok(got,'the host changes the rules and the timer in the waiting room; the guest sees both');
    ok(/Family/.test(await g.$eval('.lobbycard',e=>e.innerText)),'the guest\'s card says Family');
    ok(await h.evaluate(()=>window.__jamb.G.players[2].pic)==='r09'&&await g.evaluate(()=>window.__jamb.G.players[0].pic)==='r04','each player\'s portrait reaches the others');
    ok(await g.$('.chip.seat[data-p="0"] .sface img')!==null,'and shows at their seat');
    await h.click('.bigbtn[data-act=startonline]');await g.waitForFunction(()=>window.__jamb.G.status==='playing');
    ok(await h.$('.lobbycard')===null&&await h.$('.paper')!==null,'the game starts with the sheet');
    ok(await h.evaluate(()=>window.__jamb.G.players.every(p=>Object.keys(p.sheet).length===3)),'with the sheets of the new rules');
    // 3. the timer line keeps its length when the tray is drawn again
    await L.roll(h);await h.waitForTimeout(1200);
    await h.click('.die[data-i="1"]');
    const tr=await h.$eval('#clockbar',e=>e.style.transform);const sc=+((tr.match(/scaleX\(([\d.]+)\)/)||[])[1]||1);
    ok(sc<1&&sc>0.5,'after a tap the timer line is drawn at its real length ('+tr+')');
    await L.write(h);
    // 4. Ana looks at Ivan's sheet while the computer plays; it stays until her own turn
    await g.waitForFunction(()=>window.__jamb.G.current===1,null,{timeout:8000});
    await g.click('.chip.seat[data-p="0"]');await g.waitForTimeout(200);
    ok(await g.$('.peekbar')!==null&&await g.evaluate(()=>window.__jamb.ui.peek)===0,'tapping a seat shows that sheet with a "Follow the game" bar');
    await g.waitForFunction(()=>window.__jamb.G.turn.roll>0,null,{timeout:8000});await g.waitForTimeout(400);
    ok(await g.evaluate(()=>window.__jamb.ui.peek)===0,'the computer\'s rolls do not take the look away');
    await g.waitForFunction(()=>window.__jamb.G.current===2,null,{timeout:20000});await g.waitForTimeout(300);
    ok(await g.evaluate(()=>window.__jamb.ui.peek)===null&&await g.$('.peekbar')===null,'when Ana\'s own turn starts, the sheet follows the game again');
    await g.waitForTimeout(1500);
    const own=await g.evaluate(()=>({view:window.__jamb.ui.view,roll:window.__jamb.G.turn.roll,lab:document.querySelector('.paper').getAttribute('aria-label')}));
    ok(own.view===2&&own.roll===0&&/Ana/.test(own.lab),'before her first roll Ana already sees her own sheet ('+own.lab+')');
    await g.click('.chip.seat[data-p="1"]');await g.click('[data-act=peekoff]');
    ok(await g.evaluate(()=>window.__jamb.ui.peek)===null,'"Follow the game" ends the look');
    ok(await h.$('.tagcard')===null,'while connected and playing, the connection line is out of the way');
    await h.screenshot({path:'/tmp/host_before_settings.png'});await h.click('.gtop [data-act=open][data-k=settings]',{timeout:8000});await h.waitForTimeout(300);
    ok(await h.$('#panel [data-act=open][data-k=online]')!==null,'the game\'s code and its end are under Settings');
    ok(T.errs.length===0,'no errors'+(T.errs.length?': '+T.errs.slice(0,3).join(' | '):''));
  }catch(e){console.error('ERR',e.message);bad++;}
  finally{await T.close();await b.close();srv.close();console.log(bad?`\n${bad} problem(s)`:`\nall good (${Math.round((Date.now()-t0)/1000)} s)`);process.exit(bad?1:0);}
})();

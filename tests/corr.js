// Correspondence Jamb (v15, dopisni jamb), end to end: two signed-in phones play a game one turn at a time through the
// stand-in project (cloud-server.js running server/schema.sql). Neither has to be there when the other plays.
//   node corr.js                    (about two minutes)
//   SHOTS=/some/folder node corr.js also saves a picture of each page
const L=require('./lib.js');
const cloudServer=require('./cloud-server.js');
const CPORT=+process.env.CLOUD_PORT||9023,SHOTS=process.env.SHOTS||'';
let bad=0;const ok=(c,m,seen)=>{if(c)console.log('  ok    '+m);else{bad++;console.log('  FAIL  '+m+(seen!=null?'\n        seen: '+String(seen).replace(/\s+/g,' ').slice(0,420):''));}};
const post=(url,body)=>fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}).then(r=>r.json());
(async()=>{
  const t0=Date.now();
  const srv=await L.servers(),cs=await cloudServer.start(CPORT);
  const browser=await L.chromium.launch(),T=new L.Table(browser);
  const CLOUD={url:cs.url,key:'sb_publishable_test'};
  const device=(tag,locale)=>T.phone(tag,{cloud:CLOUD,locale:locale||'hr-HR'});
  const sql=(q,p)=>cs.S.admin(q,p).then(r=>r.rows);
  const shot=async(pg,n)=>{if(!SHOTS)return;await pg.waitForTimeout(600);await pg.screenshot({path:`${SHOTS}/${n}.png`});};
  const waitKind=(pg,k)=>pg.waitForFunction(k=>{const m=window.__jamb.ui.modal;return m&&m.kind===k&&!document.getElementById('modal').classList.contains('closing');},k,{timeout:15000});
  const panel=pg=>pg.$eval('#panel',e=>e.innerText);
  const fast=pg=>pg.evaluate(()=>{window.JAMB_CORR_MS=700;window.JAMB_FR_MS=900;});
  async function signIn(pg,email,name){
    await post(cs.url+'/__test/next',{email,name});
    await Promise.all([pg.waitForNavigation({waitUntil:'load',timeout:20000}).catch(()=>{}),pg.click('.gbtn[data-act=signin]')]);
    await pg.waitForFunction(()=>!!window.__jamb,null,{timeout:20000});
    await pg.waitForFunction(()=>{const c=window.__jamb.cloud;return c.uid&&c.state&&!c.snap;},null,{timeout:20000});
  }
  async function home(pg,q){await pg.goto(L.URL0+(q||''));await pg.waitForFunction(()=>!!window.__jamb);await fast(pg);}
  const toCorr=async pg=>{await pg.click('#home [data-act=open][data-k=friends]');await waitKind(pg,'friends');await pg.click('#panel [data-act=open][data-k=corr]');await waitKind(pg,'corr');};
  const G=pg=>pg.evaluate(()=>{const g=window.__jamb.G;return g&&g.corr?{n:g.corr.n,me:g.corr.me,cur:g.current,over:!!g.over,status:g.corr.status,pend:!!g.corr.pend,roll:g.turn.roll,dice:g.turn.dice.join(''),fresh:g.corr.fresh.length}:null;});
  const myTurn=pg=>pg.evaluate(()=>{const g=window.__jamb.G;return !!g&&g.mode==='corr'&&!g.over&&!g.corr.pend&&g.corr.status==='play'&&g.current===g.corr.me&&!document.getElementById('game').hidden;});
  async function turn(pg){await L.roll(pg);await L.write(pg);await pg.waitForFunction(()=>{const g=window.__jamb.G;return g&&!g.corr.pend;},null,{timeout:15000});}
  try{
    // ---- 1. Ana and Ivo sign in; they are friends
    const a=await device('ana'),i=await device('ivo');
    await home(a);await toCorr(a);
    ok(await a.$('.gbtn[data-act=signin]')!==null,'signed out, Yamb by post asks for sign-in',await panel(a));
    await shot(a,'c01_signedout');
    await signIn(a,'ana@example.com','Ana');await waitKind(a,'corr');
    await home(i);await i.click('[data-act=open][data-k=account]');await waitKind(i,'account');await signIn(i,'ivo@example.com','Ivo');
    await sql(`select yamb.make_friends((select id from auth.users where email='ana@example.com'),(select id from auth.users where email='ivo@example.com'))`);
    await sql(`update public.profiles set name = 'Ana', avatar = 'p04' where id = (select id from auth.users where email='ana@example.com')`);
    await sql(`update public.profiles set name = 'Ivo', avatar = 'p07' where id = (select id from auth.users where email='ivo@example.com')`);
    await home(a);await fast(a);await a.evaluate(()=>window.__jamb.frNow());await toCorr(a);
    await a.waitForSelector('.corrsel[data-act=corrpick]',{timeout:15000});
    ok(/Još nema partija/.test(await panel(a))&&/Ivo/.test(await a.$eval('.corrpick',e=>e.innerText)),'Ana\'s page: no games yet, Ivo to pick',await panel(a));
    ok(await a.$eval('[data-act=corrstart]',e=>e.disabled),'the start button waits for a friend to be picked');
    await a.click('.corrsel[data-act=corrpick]');
    ok(/Brzi/.test(await panel(a))&&!await a.$eval('[data-act=corrstart]',e=>e.disabled),'Ivo picked; the rules are Quick, the default with other people');
    await shot(a,'c02_new');

    // ---- 2. Ana starts and plays her first turn; then waits
    await a.click('[data-act=corrstart]');
    await a.waitForFunction(()=>{const g=window.__jamb.G;return g&&g.mode==='corr'&&!document.getElementById('game').hidden;},null,{timeout:15000});
    let s=await G(a);ok(s&&s.me===0&&s.cur===0&&s.n===0,'the game opens on Ana\'s turn',JSON.stringify(s));
    await L.roll(a);const dice1=(await G(a)).dice;
    // closing the game mid-turn keeps the dice
    await home(a);await a.waitForFunction(()=>{const g=window.__jamb.G;return g&&g.mode==='corr'&&!document.getElementById('game').hidden;},null,{timeout:15000}).catch(async e=>{console.log('DEBUG',JSON.stringify(await a.evaluate(()=>{const j=window.__jamb;return {p:[j.prefs.screen,j.prefs.mode,j.prefs.corrId],uid:j.cloud.uid,modal:j.ui.modal&&j.ui.modal.kind,toast:document.getElementById('toast').textContent};})));throw e;});
    s=await G(a);ok(s.roll===1&&s.dice===dice1,'opened again mid-turn, the same dice are on the tray ('+s.dice+')');
    await L.write(a);

    await a.waitForFunction(()=>{const g=window.__jamb.G;return g&&!g.corr.pend&&g.corr.n===1;},null,{timeout:15000}).catch(async e=>{console.log('DEBUG2',JSON.stringify(await G(a)),await a.$eval('#toast',e=>e.textContent),JSON.stringify(cs.calls&&cs.calls.slice?cs.calls.slice(-5):''));throw e;});
    s=await G(a);ok(s.cur===1&&!s.over,'the move is sent and the turn goes to Ivo');
    const trayTxt=await a.$eval('#tray',e=>e.innerText);
    ok(/Ivo/.test(trayTxt)&&/obavijest/.test(trayTxt),'Ana\'s tray: Ivo plays next, she gets a notification',trayTxt);
    await shot(a,'c03_waiting');
    let r=await sql(`select jsonb_array_length(moves) as n, turn from yamb.corr_games`);
    ok(r.length===1&&r[0].n===1&&r[0].turn===1,'the database has the move and Ivo\'s turn');

    // ---- 3. Ivo: the home menu says it's his turn; the list; Ana's box is marked
    await home(i);await i.evaluate(()=>window.__jamb.frNow());
    await i.waitForFunction(()=>{const m=document.querySelector('#home .mline[data-k=friends]');return m&&m.classList.contains('corrdue');},null,{timeout:15000});
    ok(/Dopisni jamb: na redu si \(1\)/.test(await i.$eval('#home .mline[data-k=friends]',e=>e.innerText)),'Ivo\'s menu: Dopisni jamb, his turn (1)');
    await i.evaluate(()=>document.querySelector('#home .mline[data-k=friends]').scrollIntoView({block:'center'}));await shot(i,'c04_home');
    await toCorr(i);await i.waitForSelector('.corrrow.mine',{timeout:15000});
    ok(/Ti si na redu/.test(await i.$eval('.corrrow',e=>e.innerText)),'his list: the game with Ana, his turn');
    await shot(i,'c05_list');
    await i.click('.corrrow [data-act=corropen]');
    await i.waitForFunction(()=>{const g=window.__jamb.G;return g&&g.mode==='corr'&&!document.getElementById('game').hidden;},null,{timeout:15000});
    s=await G(i);ok(s.me===1&&s.cur===1&&s.fresh===1,'Ivo\'s game: his turn, Ana\'s box marked as new');
    await i.click('.chip.seat[data-p="0"]');
    ok(await i.$('.paper .w.fresh')!==null,'Ana\'s new box shows marked on her sheet');
    await shot(i,'c06_fresh');
    await i.click('.chip.seat[data-p="0"]');

    // ---- 4. a move without a connection waits, then goes
    await L.roll(i);await i.context().setOffline(true);await L.write(i);
    await i.waitForFunction(()=>{const g=window.__jamb.G;return g.corr.pend&&g.corr.err;},null,{timeout:20000});
    ok(/Još nije poslano/.test(await i.$eval('#tray',e=>e.innerText)),'offline: "not sent yet", the move is kept');
    await shot(i,'c07_offline');
    await i.context().setOffline(false);
    await i.waitForFunction(()=>{const g=window.__jamb.G;return !g.corr.pend&&g.corr.n===2;},null,{timeout:25000});
    ok(true,'back online, the move goes by itself');

    // ---- 5. Ana's open game hears of it; they play to the end, each on their own phone
    await a.waitForFunction(()=>{const g=window.__jamb.G;return g&&g.corr.n===2&&g.current===g.corr.me;},null,{timeout:15000});
    ok(true,'Ana\'s open game sees Ivo\'s move and that it\'s her turn');
    for(let k=0;k<300;k++){
      const [ga,gi]=[await G(a),await G(i)];if(ga.over&&gi.over)break;
      if(await myTurn(a))await turn(a);else if(await myTurn(i))await turn(i);else await L.sleep(300);
    }
    s=await G(a);const si=await G(i);
    ok(s.over&&si.over&&s.status==='done'&&s.n===26,'26 moves later the game is over on both phones',JSON.stringify([s,si]));
    await a.waitForFunction(()=>{const m=window.__jamb.ui.modal;return m&&m.kind==='result';},null,{timeout:15000});
    await i.waitForFunction(()=>{const m=window.__jamb.ui.modal;return m&&m.kind==='result';},null,{timeout:15000});
    ok(true,'both get the bill');
    await shot(a,'c08_bill');
    const st=await a.evaluate(()=>{const j=window.__jamb;return {rec:Object.keys(j.stats.records||{}).filter(k=>k.startsWith('corr|')).length,stamp:!!(j.stats.stamps||{}).corr,played:j.stats.played};});
    ok(st.rec===1&&st.stamp,'Ana\'s records have the game by post, and the stamp "Dopisnik"',JSON.stringify(st));
    await home(a);await a.click('[data-act=open][data-k=records]');await waitKind(a,'records');
    await a.click('.rsec[data-sec=friends] summary');
    ok(/dopisni jamb/i.test(await panel(a)),'Records, with friends: Dopisni jamb');
    await shot(a,'c09_records');
    const played=st.played;
    await home(a);await toCorr(a);await a.waitForSelector('.corrrow',{timeout:15000});
    ok(/Ana|ti \d+/.test(await a.$eval('.corrrow',e=>e.innerText)),'the finished game stays on the list with the scores',await a.$eval('.corrrow',e=>e.innerText));
    await a.click('.corrrow [data-act=corropen]');
    await a.waitForFunction(()=>{const g=window.__jamb.G;return g&&g.mode==='corr'&&g.over&&!document.getElementById('game').hidden;},null,{timeout:15000});
    ok(await a.evaluate(()=>window.__jamb.stats.played)===played,'opening the finished game again does not count it twice');

    // ---- 6. a new game, and leaving it
    await home(a);await a.waitForTimeout(1500);await toCorr(a);await a.waitForSelector('.corrsel',{timeout:15000});await a.click('.corrsel[data-act=corrpick]');await a.click('[data-act=corrstart]');
    await a.waitForFunction(()=>{const g=window.__jamb.G;return g&&g.mode==='corr'&&g.corr.n===0&&!g.over;},null,{timeout:15000});
    // a reload goes back to the open game; the menu is one tap away
    await home(a);await a.waitForFunction(()=>{const g=window.__jamb.G;return g&&g.mode==='corr'&&!document.getElementById('game').hidden;},null,{timeout:15000});
    ok(true,'reloaded in the middle of an open game, the game comes back');
    await a.click('.gtop [data-act=exit]');await a.waitForFunction(()=>!document.getElementById('home').hidden);await a.waitForTimeout(500);
    await toCorr(a);await a.waitForSelector('.corrrow.mine [data-act=corrleave]',{timeout:15000});
    await a.click('.corrrow.mine [data-act=corrleave]');
    ok(/Napustiti partiju/.test(await panel(a)),'leaving asks first');
    await shot(a,'c10_leave');
    await a.click('[data-act=corrleaveyes]');
    await a.waitForFunction(()=>!document.querySelector('.corrrow.mine'),null,{timeout:15000});
    r=await sql(`select status from yamb.corr_games order by created_at desc limit 1`);
    ok(r[0].status==='left','Ana leaves: with Ivo alone the game ends ('+r[0].status+')');
    ok(T.errs.length===0,'no errors on the pages',T.errs.join('\n'));
  }catch(e){bad++;console.log('  FAIL  '+(e&&e.stack||e));}
  await T.close();await browser.close();srv.close();cs.close();
  console.log(bad?`\n${bad} problem(s)`:`\nall good (${Math.round((Date.now()-t0)/1000)} s)`);process.exit(bad?1:0);
})();

// Friends' tables (Stol prijatelja), the Šef sale badge and gift links, end to end: real game pages in headless
// browsers, the real Supabase library, and the stand-in project (cloud-server.js) running server/schema.sql.
//   node friends.js                 (about a minute)
//   SHOTS=/some/folder node friends.js    also saves a picture of each page
const L=require('./lib.js');
const cloudServer=require('./cloud-server.js');
const CPORT=+process.env.CLOUD_PORT||9022,SHOTS=process.env.SHOTS||'';
let bad=0;const ok=(c,m,seen)=>{if(c)console.log('  ok    '+m);else{bad++;console.log('  FAIL  '+m+(seen!=null?'\n        seen: '+String(seen).replace(/\s+/g,' ').slice(0,420):''));}};
const post=(url,body)=>fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}).then(r=>r.json());
(async()=>{
  const t0=Date.now();
  const srv=await L.servers(),cs=await cloudServer.start(CPORT);
  const browser=await L.chromium.launch(),T=new L.Table(browser);
  const CLOUD={url:cs.url,key:'sb_publishable_test'};
  const device=(tag,locale)=>T.phone(tag,{cloud:CLOUD,locale:locale||'hr-HR'});
  const sql=(q,p)=>cs.S.admin(q,p).then(r=>r.rows);
  const shot=async(pg,n)=>{if(!SHOTS)return;await pg.waitForTimeout(500);await pg.screenshot({path:`${SHOTS}/${n}.png`});};
  const kind=pg=>pg.evaluate(()=>window.__jamb.ui.modal&&window.__jamb.ui.modal.kind);
  // v14.2.1: Stol prijatelja lives on the Daily's own page, not on the menu
  const toTables=async pg=>{ok(await pg.$('#home [data-k=stoli]')===null,'Stol prijatelja is not on the menu');/* v14.3.4: the Daily's page opens from its tile after today's game, before it from the bar at the top of the Daily */
    /* v15.2: the Daily tile always opens the Daily's own page, where the tables are */
    await pg.click('#home .tile.tdaily[data-act=dailypage]');await waitKind(pg,'daily');await pg.click('#panel [data-act=open][data-k=stoli]');};
  const waitKind=(pg,k)=>pg.waitForFunction(k=>{const m=window.__jamb.ui.modal;return m&&m.kind===k&&!document.getElementById('modal').classList.contains('closing');},k,{timeout:15000});
  const panel=pg=>pg.$eval('#panel',e=>e.innerText);
  async function signIn(pg,email,name){
    await post(cs.url+'/__test/next',{email,name});
    await Promise.all([pg.waitForNavigation({waitUntil:'load',timeout:20000}).catch(()=>{}),pg.click('.gbtn[data-act=signin]')]);
    await pg.waitForFunction(()=>!!window.__jamb,null,{timeout:20000});
    await pg.waitForFunction(()=>{const c=window.__jamb.cloud;return c.uid&&c.state&&!c.snap;},null,{timeout:20000});
  }
  async function home(pg,q){await pg.goto(L.URL0+(q||''));await pg.waitForFunction(()=>!!window.__jamb);}
  /* v15.2: the Daily tile opens the Daily's page; its Play button starts the game */
  const tapDaily=async pg=>{if(!await pg.$('#panel [data-act=daily]')){await pg.click('#home [data-act=dailypage]');await pg.waitForSelector('#panel [data-act=daily]',{timeout:10000});}await pg.click('#panel [data-act=daily]');};
  async function playDaily(pg){
    if(!await pg.evaluate(()=>{const g=window.__jamb.G;return !!g&&g.mode==='daily'&&!g.over&&!document.getElementById('game').hidden;}))await tapDaily(pg);
    await pg.waitForFunction(()=>window.__jamb.G&&window.__jamb.G.mode==='daily'&&!window.__jamb.G.over);
    for(let t=0;t<13;t++){
      await L.roll(pg);
      if(t%3===0){await L.hold(pg,0);await L.hold(pg,3);await L.roll(pg);}
      await L.write(pg);
    }
    await pg.waitForFunction(()=>window.__jamb.G.over,null,{timeout:10000});
    await pg.waitForFunction(()=>{const j=window.__jamb,r=j.stats.daily.results[j.G.daily.day];return r&&r.sent;},null,{timeout:15000});
  }
  try{
    // ---- 1. Ana signs in, opens the friends' tables from the menu and sets a table
    const a=await device('ana');
    await home(a,'?plus=test');await home(a);
    await toTables(a);await waitKind(a,'stoli');
    ok(/prijava/i.test(await panel(a))&&await a.$('.gbtn[data-act=signin]')!==null,'signed out, the friends\' tables ask for sign-in');
    await shot(a,'f01_signedout');
    await signIn(a,'ana@example.com','Ana');
    await waitKind(a,'stoli');await a.waitForSelector('#ftName',{timeout:15000});
    ok(true,'after sign-in Ana is back on the friends\' tables');
    await shot(a,'f02_empty');
    await a.fill('#ftName','Kava kod Ane');await a.click('[data-act=ftmake]');
    await waitKind(a,'stol');await a.waitForSelector('.ftboard tr',{timeout:15000});
    const code=await a.$eval('.ftcode b',e=>e.textContent);
    ok(/^[A-HJ-NP-Z2-9]{6}$/.test(code)&&(await a.$$('.ftboard tr')).length===1,'the new table opens with Ana alone at it and her code: '+code);
    await shot(a,'f03_table');
    await a.click('#panel .x');await waitKind(a,'stoli');
    ok((await panel(a)).includes('Kava kod Ane'),'back on the list, her table is there');

    // ---- 2. Ivo opens Ana's invite link, signs in and sits down
    const i=await device('ivo');
    await home(i,'?stol='+code);await waitKind(i,'stolIn');await i.waitForSelector('.ftname',{timeout:15000}).catch(async e=>{console.log('DEBUG',JSON.stringify(await i.evaluate(()=>window.__jamb.ui.modal)),await panel(i));throw e;});
    let txt=await panel(i);
    ok(txt.includes('Kava kod Ane')&&/Ana/.test(txt)&&await i.$('.gbtn[data-act=signin]')!==null,'the invite shows the table, who invites, and sign-in',txt);
    await shot(i,'f04_invite');
    await signIn(i,'ivo@example.com','Ivo');
    await waitKind(i,'stol');await i.waitForFunction(()=>document.querySelectorAll('.ftboard tr').length===2,null,{timeout:15000});
    ok(true,'after sign-in Ivo sits down by himself and sees both at the table');
    const inv=await sql(`select (select email from auth.users where id=i.user_id) as who, (select email from auth.users where id=i.invited_by) as by from yamb.invites i`);
    ok(inv.length===1&&inv[0].who==='ivo@example.com'&&inv[0].by==='ana@example.com','the database remembers that Ana brought Ivo');
    await shot(i,'f05_ivo_table');

    // ---- 3. Ana's progress towards Šef sale, then her Daily on the table and in the newspaper
    await a.evaluate(()=>{delete window.__jamb.boards.ft;});
    await a.click('#panel .x');await waitKind(a,'stoli').catch(()=>{});
    await home(a);await toTables(a);await waitKind(a,'stoli');await a.waitForSelector('.hostcard .hostfr li',{timeout:15000});
    ok(/Ivo/.test(await a.$eval('.hostcard',e=>e.innerText)),'Ana\'s card shows Ivo on her way to Šef sale');
    await shot(a,'f06_list_progress');
    await home(a);await playDaily(a);
    await a.waitForSelector('#panel .nfriends .nft[data-act=ftopen]',{timeout:15000});
    ok((await a.$eval('#panel .nfriends',e=>e.innerText)).includes('Kava kod Ane'),'the Daily\'s bill lists Ana\'s table');
    await a.click('#panel .nfriends .nft[data-act=ftopen]');await waitKind(a,'stol');
    await a.waitForFunction(()=>{const r=document.querySelector('.ftboard tr.me td.n');return r&&/\d/.test(r.textContent);},null,{timeout:15000});
    ok(true,'her table shows her Daily score');
    await shot(a,'f07_table_score');
    await i.evaluate(()=>{Object.keys(window.__jamb.boards).forEach(k=>delete window.__jamb.boards[k]);});
    await home(i);await toTables(i);await waitKind(i,'stoli');await i.waitForSelector('.ftlist .mline',{timeout:15000});
    await i.click('.ftlist .mline');await waitKind(i,'stol');
    await i.waitForFunction(()=>[...document.querySelectorAll('.ftboard td.n')].some(e=>/\d/.test(e.textContent)),null,{timeout:15000});
    ok(true,'Ivo sees Ana\'s score at their table');

    // ---- 4. the badges: Šef sale, Plus with the thank-you pin, shown on the profile, the records and at the table
    await sql(`insert into yamb.badges (user_id, badge) select id, 'host' from auth.users where email='ana@example.com'`);
    await sql(`insert into yamb.orders (id, user_id, env, status, net, tax, total) select 'ord_ana', id, 'live', 'paid', 559, 140, 699 from auth.users where email='ana@example.com'`);
    await sql(`update public.profiles set wall = true, avatar = 'p04' where id = (select id from auth.users where email='ana@example.com')`);
    await home(a);await a.waitForFunction(()=>{const s=window.__jamb.cloud.state;return s&&s.d&&s.d.host&&s.d.plus&&s.d.plus.pin;},null,{timeout:20000}).catch(()=>{});
    await a.evaluate(()=>window.__jamb.cloud.state&&0);
    await a.click('[data-act=open][data-k=account]');await waitKind(a,'account');
    ok(await a.$('.proftop .plaque')!==null&&await a.$('.proftop .ppin.onprint')===null&&await a.$('.proftop .pmark')===null,'Ana\'s profile: the Šef sale plaque under her print; no Plus and no heart in the free game');
    await shot(a,'f08_profile');
    await home(a);await a.waitForSelector('.mline.temp',{timeout:15000}).catch(()=>{});
    ok(await a.$('.icons .ptr.hdr')!==null&&await a.$('.mline.plusline')===null&&await a.$('[data-k=plus]')===null&&await a.$('.mline.temp')===null,'Ana\'s home: her portrait in the circle, no Plus on the menu, no testers\' line (v14.2)');
    await a.evaluate(()=>window.scrollTo(0,0));await shot(a,'f08c_top');
    await a.evaluate(()=>document.querySelector('.sides').scrollIntoView({block:'center'}));await shot(a,'f08b_menu');
    await home(a);await a.click('[data-act=open][data-k=records]');await waitKind(a,'records');await shot(a,'f09_records');
    await home(a);await a.click('[data-act=dailypage]');await waitKind(a,'daily');
    await a.evaluate(()=>{Object.keys(window.__jamb.boards).forEach(k=>delete window.__jamb.boards[k]);});await a.click('[data-act=boardtab][data-v=w]').catch(()=>{});await a.click('[data-act=boardtab][data-v=d]').catch(()=>{});
    await a.waitForSelector('.nboard .who',{timeout:15000}).catch(()=>{});
    ok(await a.$('.nboard .who')!==null&&await a.$('.nboard .pmark')===null&&await a.$('.nboard .pdot')===null,'the Daily\'s high scores: no Plus and no heart beside Ana');
    await shot(a,'f09b_news');
    await i.evaluate(()=>{Object.keys(window.__jamb.boards).forEach(k=>delete window.__jamb.boards[k]);window.__jamb.ui.modal&&0;});
    await i.click('[data-act=fttab][data-v=d]').catch(()=>{});
    await i.waitForSelector('.ftboard .plaque',{timeout:15000});
    ok(await i.$('.ftboard .pdot')===null&&await i.$('.ftboard .pmark')===null,'at the table Ivo sees Ana\'s plaque, and no Plus or heart');
    await shot(i,'f10_table_badges');
    await i.click('.ftboard button.who[data-f*=s]');await waitKind(i,'who');
    ok(await i.$('.whocard .pmark')===null&&await i.$('.whocard .ppin')===null&&await i.$('.whocard .plaque')!==null&&!/Plus/.test(await panel(i)),'tapping Ana opens her card: Šef sale under her portrait, no Plus and no heart');
    await i.waitForSelector('.whocard~.pcard .pcnums',{timeout:15000}).catch(()=>{});
    {const rel=(await sql(`select exists(select 1 from yamb.friends f join auth.users x on x.id=f.a join auth.users y on y.id=f.b where x.email='ivo@example.com' and y.email='ana@example.com') as f`))[0].f;
     const tx=await panel(i);
     ok(await i.$('.pcard .pcnums')!==null&&/Dnevni|Daily/i.test(tx)&&(rel?await i.$('.pcard .pcpriv')===null&&/Igre/.test(tx):true),'v15.13: Ana\'s card shows her Daily numbers and stamps'+(rel?', and her games to Ivo, a friend':''));}
    await shot(i,'f10b_card');
    // v15.13: Ana keeps her games to herself; Ivo then sees only the Daily and stamps
    await home(a);await a.click('[data-act=open][data-k=account]');await waitKind(a,'account');
    await a.click('[data-act=statsvis][data-v=me]');
    await a.waitForFunction(()=>{const s=window.__jamb.cloud.state;return s&&s.d.profile&&s.d.profile.stats_vis==='me';},null,{timeout:15000}).then(()=>ok(true,'Ana picks "Samo ja" for who sees her games'),()=>ok(false,'Ana picks "Samo ja"'));
    ok((await sql(`select p.stats_vis from public.profiles p join auth.users u on u.id=p.id where u.email='ana@example.com'`))[0].stats_vis==='me','the database keeps Ana\'s choice');
    await shot(a,'f10b2_privacy');
    await i.click('#panel .x');await waitKind(i,'stol');
    await i.evaluate(()=>{Object.keys(window.__jamb.boards).filter(k=>k.startsWith('card:')).forEach(k=>delete window.__jamb.boards[k]);});
    await i.click('.ftboard button.who[data-f*=s]');await waitKind(i,'who');
    await i.waitForSelector('.pcard .pcpriv',{timeout:15000}).then(()=>ok(true,'Ivo opens Ana\'s card again: her games are private now, the Daily still shows'),()=>ok(false,'Ana\'s games are private on her card'));
    await shot(i,'f10b3_card_private');
    await i.click('#panel .x');await waitKind(i,'stol');
    // the regulars' wall is free: Ana (pinned up) takes herself off, Ivo (no Plus) pins himself up, right on the wall
    await home(a);await a.click('[data-act=open][data-k=records]');await waitKind(a,'records');await a.click('[data-act=open][data-k=wall]');await waitKind(a,'wall');
    await a.waitForSelector('.wallgrid figure',{timeout:15000});await a.waitForSelector('[data-act=wallpin]',{timeout:15000});
    ok(/Skini me/.test(await panel(a)),'Ana is on the wall and can take herself off');
    await shot(a,'f10c_wall');
    await a.click('[data-act=wallpin]');await a.waitForFunction(()=>{const s=window.__jamb.cloud.state;return s&&s.d.profile&&s.d.profile.wall===false;},null,{timeout:15000});
    ok(true,'Ana takes herself off the wall');
    await home(i);await i.waitForSelector('[data-act=open][data-k=records]',{state:'attached',timeout:15000});await i.evaluate(()=>{const m=window.__jamb.ui.modal;document.querySelector('[data-act=open][data-k=records]').click();});await waitKind(i,'records');await i.click('[data-act=open][data-k=wall]');await waitKind(i,'wall');
    await i.waitForSelector('[data-act=wallpin]',{timeout:15000});await i.click('[data-act=wallpin]');
    await i.waitForFunction(()=>{const s=window.__jamb.cloud.state;return s&&s.d.profile&&s.d.profile.wall===true;},null,{timeout:15000}).then(()=>ok(true,'Ivo, without Plus, pins himself on the wall'),()=>ok(false,'Ivo pins himself on the wall'));
    const wl=await sql(`select public.regulars_wall() as w`);ok(wl[0].w.length===1&&wl[0].w[0].name==='Ivo','the wall now shows Ivo');
    await i.click('[data-act=wallpin]');await i.waitForFunction(()=>{const s=window.__jamb.cloud.state;return s&&s.d.profile&&s.d.profile.wall===false;},null,{timeout:15000}).catch(()=>{});
    // every portrait is open: none locked in the picker, and a former Plus one can be picked
    await home(i);await i.waitForSelector('[data-act=open][data-k=account]',{state:'attached',timeout:15000});await i.evaluate(()=>document.querySelector('[data-act=open][data-k=account]').click());await waitKind(i,'account');
    ok((await i.$$('.ppick button[data-act=pickava]')).length>=24&&(await i.$$('.ppick button.locked')).length===0&&await i.$('.ppick .pmark')===null,'all portraits are open in the picker, none marked Plus');
    await i.click('.ppick [data-v=p05]');await i.waitForFunction(()=>{const s=window.__jamb.cloud.state;return s&&s.d.profile&&s.d.profile.avatar==='p05';},null,{timeout:15000}).then(()=>ok(true,'Ivo picks a former Plus portrait and the server keeps it'),()=>ok(false,'Ivo picks a former Plus portrait'));
    await home(a);await toTables(a);await waitKind(a,'stoli');await a.waitForSelector('.hostcard',{timeout:15000});
    await a.waitForFunction(()=>!document.querySelector('.hostcard .hostfr'),null,{timeout:15000}).catch(()=>{});
    await shot(a,'f11_list_badge');

    // ---- 5. a gift link: Mia signs in and gets Plus
    await sql(`insert into yamb.gift_codes (code, why, uses_left, until) values ('TEST-DAR-2026', 'tester', 3, current_date + 30)`);
    const m=await device('mia');
    await home(m,'?dar=test-dar-2026');await waitKind(m,'dar');
    ok(!/Plus/.test(await panel(m))&&/testira/.test(await panel(m))&&await m.$('.gbtn[data-act=signin]')!==null,'the tester link thanks for testing, says nothing of Plus, and asks for sign-in');
    await shot(m,'f12_gift');
    await signIn(m,'mia@example.com','Mia');
    await waitKind(m,'dar');await m.waitForFunction(()=>window.__jamb.ui.modal&&window.__jamb.ui.modal.done,null,{timeout:15000});
    const mp=await sql(`select yamb.has_plus(id) as p from auth.users where email='mia@example.com'`);
    ok(mp[0].p===true,'Mia is on the testers\' list (kept as Plus in the database)');
    ok(/Na popisu testera/.test(await panel(m))&&await m.$('#panel [data-k=testeri]')!==null&&await m.$('#panel [data-k=plus]')===null,'the game says she is a tester, with the testers\' guide one tap away');
    await shot(m,'f13_gift_done');
    await home(m,'?dar=NO-SUCH-GIFT');await waitKind(m,'dar');await m.waitForFunction(()=>window.__jamb.ui.modal&&(window.__jamb.ui.modal.bad||window.__jamb.ui.modal.done),null,{timeout:15000});
    ok(await m.evaluate(()=>!!window.__jamb.ui.modal.done),'a second tester link on a tester\'s account changes nothing');

    // ---- 6. a wrong code, then Ivo gets up from the table
    await home(m,'?stol=ZZZZZZ');await waitKind(m,'stolIn');await m.waitForFunction(()=>{const p=window.__jamb.ui.modal.peek;return p&&p.none;},null,{timeout:15000});
    ok(true,'a link with a wrong code says so');
    await home(i);await toTables(i);await waitKind(i,'stoli');await i.waitForSelector('.ftlist .mline',{timeout:15000});
    await i.click('.ftlist .mline');await waitKind(i,'stol');await i.waitForSelector('.ftboard tr');
    await i.click('[data-act=ftleave]');await i.click('[data-act=ftleaveyes]');await waitKind(i,'stoli');
    await i.waitForSelector('.ftnone',{timeout:15000});
    const seats=await sql(`select count(*)::int as n from yamb.friend_seats`);
    ok(seats[0].n===1,'Ivo gets up and is back on his empty list; Ana keeps the table');
    await shot(i,'f14_after_leave');
    // ---- 7. feedback from the game, and the testers' guide
    await home(a);await a.click('[data-act=open][data-k=dojam]');await waitKind(a,'dojam');
    await a.click('[data-act=fbkind][data-v=bug]');await a.fill('#fbText','Kocke su zapele na drugom bacanju');await a.click('[data-act=fbstar][data-v="4"]');
    await shot(a,'f15_feedback');
    await a.click('[data-act=fbsend]');await a.waitForFunction(()=>window.__jamb.ui.modal&&window.__jamb.ui.modal.sent,null,{timeout:15000});
    const fb=await sql(`select f.kind, f.stars, f.body, f.version, f.device, (select email from auth.users where id=f.user_id) as who from yamb.feedback f`);
    ok(fb.length===1&&fb[0].kind==='bug'&&fb[0].stars===4&&fb[0].body==='Kocke su zapele na drugom bacanju'&&/^v\d/.test(fb[0].version)&&fb[0].device&&fb[0].who==='ana@example.com','Ana sends feedback: kind, stars, text, version and device reach the database');
    await shot(a,'f16_feedback_sent');
    await home(a);
    ok(await a.$('#home [data-act=open][data-k=testeri]')===null,'v14.2: the testers\' guide is no longer on the menu (testers play freely in the last week)');
    await a.evaluate(()=>{const b=document.createElement('button');b.dataset.act='open';b.dataset.k='testeri';document.body.appendChild(b);b.click();b.remove();});await waitKind(a,'testeri');
    ok((await a.$$('.tsweek')).length===3&&(await a.$$('.tsweek[open]')).length===1,'three weeks (shortened on 13 Dec), one open');
    ok(await a.$eval('.tsweek:last-of-type ul',e=>e.children.length>=4),'the last week also asks for the last word');
    await shot(a,'f17_testers');
    await home(i);ok(await i.$('[data-act=open][data-k=testeri]')===null&&await i.$('[data-act=open][data-k=dojam]')!==null,'Ivo, without Plus, sees feedback but not the testers\' guide');
    // ---- 8. the free game: no Plus anywhere; a tester whose (old) Plus date is later
    await home(i);
    ok(await i.$('.mline.plusline')===null&&await i.$('[data-k=plus]')===null&&!/Plus|Uskoro/.test(await i.$eval('#home',e=>e.innerText)),'a free player sees no Plus and no Uskoro on the home screen');
    await home(i,'?plus=back');await i.waitForTimeout(600);
    ok(await i.evaluate(()=>!(window.__jamb.ui.modal&&window.__jamb.ui.modal.kind==='plus')),'an old Plus link opens the game, not a Plus page');
    await shot(i,'f18_free_home');
    await sql(`insert into yamb.gift_codes (code, why, uses_left, until, starts) values ('LATER-TEST', 'tester', 5, current_date + 60, current_date + 14)`);
    const z=await device('zoe');
    await home(z,'?dar=LATER-TEST');await waitKind(z,'dar');await signIn(z,'zoe@example.com','Zoe');
    await waitKind(z,'dar');await z.waitForFunction(()=>window.__jamb.ui.modal&&window.__jamb.ui.modal.done,null,{timeout:15000});
    ok(/Na popisu testera/.test(await panel(z))&&!/Plus/.test(await panel(z)),'a tester whose old gift date is later is simply welcomed as a tester',await panel(z));
    await shot(z,'f19_gift_later');
    const zp=await sql(`select yamb.has_plus(id) as p from auth.users where email='zoe@example.com'`);ok(zp[0].p===false,'no Plus yet in the database');
    await home(z);
    ok(await z.$('#home [data-act=open][data-k=testeri]')===null,'and no testers\' guide on the menu (v14.2)');
    ok(await z.$('.mline.plusline')===null,'and no Plus on her menu');

    // ---- 9. a duel kept for the challenger: Ana sends it, a signed-out friend plays it, Ana sees the result
    const playDuel=async pg=>{for(let k=0;k<40;k++){if(await pg.evaluate(()=>window.__jamb.G.over))break;await L.roll(pg);await L.write(pg);}await pg.waitForFunction(()=>window.__jamb.G.over,null,{timeout:10000});};
    await home(a);await a.click('[data-act=open][data-k=friends]');await waitKind(a,'friends');
    await a.click('[data-act=open][data-k=duel]');await waitKind(a,'duel');
    ok(await a.$('[data-act=open][data-k=dvoboji]')!==null,'a signed-in player has "Tvoji dvoboji" on the duel page');
    await a.click('[data-act=startduel]');await a.waitForFunction(()=>window.__jamb.G&&window.__jamb.G.mode==='duel');
    await playDuel(a);
    await a.waitForFunction(()=>{const j=window.__jamb;return j.stats.duels[j.G.duel.id]&&j.stats.duels[j.G.duel.id].kept;},null,{timeout:15000});
    const dk=await sql('select id, score from yamb.duels');ok(dk.length===1,'Ana\'s finished duel is kept in the database');
    await waitKind(a,'result');await a.waitForSelector('[data-act=ntduelask]',{timeout:8000});
    ok(/rezultat stiže ovdje/.test(await panel(a)),'her bill says the result will come back by itself');
    await shot(a,'f21_duel_sent');
    const link=await a.evaluate(()=>window.__jamb.duelLinkForTest());
    ok(/[?&]duel=[A-Za-z0-9]{12}\.[A-Za-z0-9_-]+\.\d+\.c\.[A-Za-z0-9_-]+$/.test(link)&&link.length<90,'the duel link is short, without one long block of letters ('+link+')');
    const rd=await a.evaluate(()=>{const j=window.__jamb;const v=j.readDuelForTest('abcdefghjkmn.e30.231.0.'+btoa('Ivan')+'.'+btoa(unescape(encodeURIComponent('Šime'))).replace(/=+$/,'')+'.245');
      const old=j.readDuelForTest('eyJpIjoiYWJjZGVmZ2hqa21uIiwiciI6ImUzMCIsIm4iOiJJdmFuIiwicyI6MjMxLCJ2cyI6eyJuIjoiQW5hIiwicyI6MjQ1fX0');return {v,old,bad:j.readDuelForTest('a.b')};});
    ok(rd.v.i==='abcdefghjkmn'&&rd.v.r==='e30'&&rd.v.s===231&&!rd.v.c&&rd.v.n==='Ivan'&&rd.v.vs.n==='Šime'&&rd.v.vs.s===245,'a duel answered back reads right, names with č, š and ž too');
    ok(rd.old&&rd.old.i==='abcdefghjkmn'&&rd.old.vs.n==='Ana'&&rd.bad===null,'links of the old kind still open; a broken one does not');
    ok(/\?duel=[a-z0-9]{12}\.quick\./.test(link),'a ready-made set goes in the link by its name');
    const rc=await a.evaluate(()=>{const j=window.__jamb,E=window.JambEngine;return [j.rulesCodeForTest(E.presetRules('family')),j.rulesCodeForTest(E.normRules({cols:['down','hand']}))];});
    ok(rc[0]==='family'&&/^[A-Za-z0-9_-]+$/.test(rc[1])&&rc[1]!=='family','house rules: a ready-made set by name, own rules as before ('+rc.join(', ')+')');
    await home(a,'?rules=family');await waitKind(a,'rulesIn');ok(/Family|Obitelj|obitelj/i.test(await panel(a)),'a rules link by name opens the rules ('+(await panel(a)).slice(0,60).replace(/\n/g,' ')+')');
    const fz=await device('fran');
    await home(fz,link.replace(/^.*\?/,'?'));await waitKind(fz,'duelIn');
    ok(/vidi tvoj rezultat čim završiš/.test(await panel(fz)),'the friend is told Ana will see the score',await panel(fz));
    await fz.fill('#fName','Fran');
    await shot(fz,'f22_duel_in');
    await fz.click('[data-act=acceptduel]');await fz.waitForFunction(()=>window.__jamb.G&&window.__jamb.G.mode==='duel');
    await playDuel(fz);
    await fz.waitForFunction(()=>{const j=window.__jamb;return j.stats.duels[j.G.duel.id]&&j.stats.duels[j.G.duel.id].told;},null,{timeout:15000});
    const ans=await sql('select name, score, user_id from yamb.duel_answers');
    ok(ans.length===1&&ans[0].user_id===null&&ans[0].name==='Fran','the signed-out friend\'s name and score reach the database ('+(ans[0]&&ans[0].name)+' '+(ans[0]&&ans[0].score)+')');
    await waitKind(fz,'result');ok(/vidi tvoj rezultat u igri/.test(await panel(fz)),'and the friend\'s bill says so');
    await home(a);await a.waitForSelector('.tagcard.duelnews',{timeout:15000});
    ok(/Rezultat dvoboja/i.test(await a.$eval('.tagcard.duelnews',e=>e.innerText)),'Ana\'s home screen shows the result');
    await shot(a,'f23_home_duel');
    await a.click('.tagcard.duelnews [data-act=open]');await waitKind(a,'dvoboji');await a.waitForSelector('.dcans li.new',{timeout:15000});
    ok((await a.$$('.dcans li')).length===1,'"Tvoji dvoboji" lists the answer, marked new');
    await shot(a,'f24_my_duels');
    await a.waitForTimeout(1200);
    const seen=await sql('select seen from yamb.duel_answers');ok(seen[0].seen===true,'once looked at, it is marked seen');
    await home(a);await a.waitForTimeout(600);ok(await a.$('.tagcard.duelnews')===null,'and leaves the home screen');
    await home(a,'?d=duels');await waitKind(a,'dvoboji');ok(true,'a notification\'s link opens "Tvoji dvoboji"');

    // ---- 10. notifications: switched on, changed, tested, off (the browser's push part is a stand-in)
    const ua=require('crypto').createECDH('prime256v1');ua.generateKeys();
    const pk=ua.getPublicKey().toString('base64url'),au=require('crypto').randomBytes(16).toString('base64url');
    await a.addInitScript(({pk,au})=>{
      const st={sub:localStorage.getItem('__sub')?1:0};
      const sub={endpoint:'https://push.example.test/send/ana',options:{applicationServerKey:null},toJSON(){return{endpoint:this.endpoint,keys:{p256dh:pk,auth:au}};},
        unsubscribe:async()=>{localStorage.removeItem('__sub');st.sub=0;window.__unsub=(window.__unsub||0)+1;return true;}};
      const pm={getSubscription:async()=>st.sub?sub:null,subscribe:async o=>{window.__subKey=Array.from(o.applicationServerKey);sub.options={applicationServerKey:o.applicationServerKey.buffer};st.sub=1;localStorage.setItem('__sub','1');return sub;}};
      const reg={active:{},pushManager:pm};
      Object.defineProperty(navigator,'serviceWorker',{configurable:true,value:{getRegistration:async()=>reg,register:async()=>reg,ready:Promise.resolve(reg),addEventListener:(t,f)=>{if(t==='message')window.__swmsg=f;}}});
      window.PushManager=window.PushManager||function(){};
      window.Notification=function(){};window.Notification.requestPermission=async()=>{localStorage.setItem('__perm','granted');return 'granted';};
      Object.defineProperty(window.Notification,'permission',{get:()=>localStorage.getItem('__perm')||'default'});
    },{pk,au});
    await home(a);await a.click('[data-act=open][data-k=settings]');await waitKind(a,'settings');
    ok(/Obavijesti/.test(await panel(a))&&/Isključene/.test(await panel(a)),'settings show notifications, off');
    await a.click('[data-act=open][data-k=obavijesti]');await waitKind(a,'obavijesti');
    await shot(a,'f25_notif_off');
    await a.click('[data-act=ntdaily]');await a.waitForFunction(()=>window.__jamb.prefs.notif&&window.__jamb.prefs.notif.daily_at===20,null,{timeout:15000});
    let ps=await sql(`select daily_at, duels, lang, tz, p256dh, auth from yamb.push_subs where endpoint = 'https://push.example.test/send/ana'`);
    ok(ps.length===1&&ps[0].daily_at===20&&ps[0].duels===false&&ps[0].lang==='hr'&&ps[0].p256dh===pk&&ps[0].auth===au&&ps[0].tz,'the Daily reminder: switched on at 20:00, with the browser\'s keys, language and time zone ('+(ps[0]&&ps[0].tz)+')');
    ok(await a.evaluate(()=>Array.isArray(window.__subKey)&&window.__subKey.length===65),'the browser got the game\'s public key from the push function');
    await a.click('[data-act=nthour][data-v="8"]');await a.waitForFunction(()=>window.__jamb.prefs.notif.daily_at===8,null,{timeout:15000});
    await a.click('[data-act=ntduels]');await a.waitForFunction(()=>window.__jamb.prefs.notif.duels===true,null,{timeout:15000});
    ps=await sql(`select daily_at, duels from yamb.push_subs where endpoint = 'https://push.example.test/send/ana'`);
    ok(ps[0].daily_at===8&&ps[0].duels===true,'another hour, and duel results too');
    await shot(a,'f26_notif_on');
    const before=(await fetch(cs.url+'/__test/calls').then(r=>r.json())).filter(x=>x==='push-kick').length;
    await a.click('[data-act=nttest]');await a.waitForTimeout(1200);
    ps=await sql(`select test from yamb.push_subs where endpoint = 'https://push.example.test/send/ana'`);
    const after=(await fetch(cs.url+'/__test/calls').then(r=>r.json())).filter(x=>x==='push-kick').length;
    ok(ps[0].test===true&&after===before+1,'a test message is asked for, and the push function nudged to send it now');
    await a.evaluate(()=>{window.__jamb.ui.modal&&0;window.__swmsg&&window.__swmsg({data:{yamb:'open',d:'duels'}});});
    await waitKind(a,'dvoboji');ok(true,'a tap on a notification with the game open goes to "Tvoji dvoboji"');
    await a.click('#panel .x');await waitKind(a,'obavijesti');
    await a.click('[data-act=ntdaily]');await a.waitForFunction(()=>window.__jamb.prefs.notif&&window.__jamb.prefs.notif.daily_at==null,null,{timeout:15000});
    await a.click('[data-act=ntduels]');await a.waitForFunction(()=>!window.__jamb.prefs.notif,null,{timeout:15000});
    ps=await sql(`select count(*)::int as n from yamb.push_subs where user_id = (select id from auth.users where email='ana@example.com')`);
    ok(ps[0].n===0&&await a.evaluate(()=>window.__unsub===1),'both off: the browser unsubscribed and the database forgot the device');
    // ---- 12. friends: a friend link, who is in the café now, and an invite to a game with fixed answers
    {
    const le=await device('lea'),mx=await device('max');
    await home(le);await le.click('#frfab');await waitKind(le,'frpanel');
    ok(/prijava/i.test(await panel(le))&&await le.$('.gbtn[data-act=signin]')!==null,'signed out, the friends bubble is there and asks for sign-in');
    await signIn(le,'lea@example.com','Lea');
    await waitKind(le,'frpanel');await le.waitForSelector('#panel [data-act=open][data-k=prijatelji]',{timeout:15000});
    ok(/Tvoje društvo za kavu/.test(await panel(le))&&/Još nemaš prijatelja/.test(await panel(le)),'after sign-in Lea is back on the friends panel: Tvoje društvo za kavu, no friends yet');
    await le.click('#panel [data-act=open][data-k=prijatelji]');await waitKind(le,'prijatelji');await le.waitForSelector('#panel .ftcode b',{timeout:15000});
    const fcode=await le.$eval('#panel .ftcode b',e=>e.textContent);
    ok(/^[A-HJ-NP-Z2-9]{6}$/.test(fcode)&&/Još nemaš prijatelja/.test(await panel(le)),'"Dodaj prijatelje" shows her link and her code '+fcode);
    await shot(le,'fr1_empty');
    await home(mx,'p/?pr='+fcode);await waitKind(mx,'prIn');await mx.waitForSelector('#panel .ftname',{timeout:15000});
    let txt=await panel(mx);
    ok(/Lea/.test(txt)&&await mx.$('.gbtn[data-act=signin]')!==null,'Max opens Lea\'s friend link: her name, and sign-in',txt);
    await shot(mx,'fr2_link');
    await signIn(mx,'max@example.com','Max');
    await waitKind(mx,'prijatelji');await mx.waitForFunction(()=>/Lea/.test(document.querySelector('#panel .frlist')?.innerText||''),null,{timeout:15000});
    ok(true,'after sign-in Max says yes by himself and lands on Prijatelji with Lea');
    await le.evaluate(()=>window.__jamb.frNow());
    await le.waitForFunction(()=>{const li=document.querySelector('#panel .frlist li.here');return li&&/Max/.test(li.innerText);},null,{timeout:15000});
    ok(/u kafiću/.test(await le.$eval('#panel .frlist li.here',e=>e.innerText)),'Lea sees Max, in the café now');
    await shot(le,'fr3_here');
    await home(le);await le.waitForFunction(()=>(document.querySelector('#frfab .fabhere')?.innerText||'').trim()==='1',null,{timeout:15000})
      .then(()=>ok(true,'the home screen shows a friend in the café'),()=>ok(false,'the home screen shows a friend in the café'));
    // Lea hosts a game and calls Max from the waiting room
    await le.click('[data-act=open][data-k=friends]');await le.click('.panel [data-act=open][data-k=online]');await le.waitForSelector('[data-act=host]');
    await le.click('[data-act=tsecon][data-v="0"]');await le.click('[data-act=host]');
    await le.waitForFunction(()=>window.__jamb.net.state==='waiting',null,{timeout:20000});
    const gcode=await le.evaluate(()=>window.__jamb.online.code);
    await le.waitForSelector('.lobbycard .frcallbtn',{timeout:15000});await le.click('.lobbycard .frcallbtn');await waitKind(le,'online');
    await le.waitForSelector('#panel [data-act=frcall]',{timeout:15000});
    await shot(le,'fr4_call');
    await le.click('#panel [data-act=frcall]');
    await le.waitForFunction(()=>/poziv poslan/.test(document.querySelector('#panel .frlist')?.innerText||''),null,{timeout:15000});
    let iv=await sql(`select code, rules from yamb.game_invites`);
    ok(iv.length===1&&iv[0].code===gcode&&iv[0].rules,'Lea calls Max to game '+gcode+' ('+(iv[0]&&iv[0].rules)+')');
    await mx.evaluate(()=>window.__jamb.frNow());
    await mx.waitForSelector('#invcard .invbtns',{timeout:15000});
    txt=await mx.$eval('#invcard',e=>e.innerText);
    ok(/Lea te zove na partiju/.test(txt)&&txt.includes(gcode)&&/Dolazim/.test(txt)&&/Za 10 min/.test(txt)&&/Ne mogu sad/.test(txt),'Max gets the card: who calls, the game, three answers',txt);
    await shot(mx,'fr5_invite_card');
    await mx.click('#invcard [data-v=yes]');
    await mx.waitForFunction(c=>{const j=window.__jamb;return j.G&&j.G.mode==='online'&&j.online&&j.online.code===c&&j.G.players.some(p=>p.cid===j.prefs.cid);},gcode,{timeout:25000});
    ok(await mx.$('#invcard')===null,'"Dolazim" sits Max at Lea\'s table');
    await le.evaluate(()=>window.__jamb.frNow());
    await le.waitForFunction(()=>/Max dolazi/.test(document.getElementById('toast').textContent)||/dolazi/.test(document.querySelector('#panel .frlist')?.innerText||''),null,{timeout:15000});
    ok(/dolazi/.test(await le.$eval('#panel .frlist',e=>e.innerText)),'Lea hears that Max is coming');
    const ans=await sql(`select answer from yamb.game_invites`);ok(ans[0].answer==='yes','the answer is in the database');
    await le.waitForFunction(()=>window.__jamb.G.players.length===2,null,{timeout:15000});ok(true,'and Max is in her waiting room');
    // v12.6: the friends button in the corner, the panel, and invites to today's Daily and to a duel
    await mx.click('.tagcard [data-act=open][data-k=online]');await waitKind(mx,'online');await mx.click('#panel [data-act=endsaved]');
    if(await kind(le)!=='online'){await le.click('.tagcard [data-act=open][data-k=online]');await waitKind(le,'online');}await le.click('#panel [data-act=endsaved]');
    await le.evaluate(()=>window.__jamb.frNow());
    await le.waitForFunction(()=>{const f=document.getElementById('frfab');return f&&!f.hidden&&(f.querySelector('.fabhere')?.innerText||'').trim()==='1'&&/u kafiću/.test(f.getAttribute('aria-label'));},null,{timeout:15000});
    ok(true,'Lea\'s home screen has the friends button in the corner: 1 in the café');
    await shot(le,'fr6_fab');
    await le.click('#frfab');await waitKind(le,'frpanel');await le.waitForSelector('#panel [data-act=frpick]',{timeout:15000});
    ok(await le.evaluate(()=>document.getElementById('frfab').hidden),'the panel slides up and the button steps aside');
    await le.click('#panel [data-act=frpick]');await le.waitForSelector('#panel .frpk[data-k=daily]');
    ok((await le.$$('#panel .frpk')).length>=3,'Pozovi opens the invites: a game now, a duel, today\'s Daily');
    await shot(le,'fr7_panel_pick');
    await le.click('#panel .frgrip');ok(await le.evaluate(()=>document.getElementById('panel').classList.contains('tall')),'the handle makes the panel taller');
    await le.click('#panel .frpk[data-k=daily]');
    await le.waitForFunction(()=>window.__jamb.G&&window.__jamb.G.mode==='daily'&&!window.__jamb.G.over);
    ok(await le.evaluate(()=>!!window.__jamb.prefs.frDaily),'not played yet: Lea plays today\'s Daily first');
    for(let t=0;t<13;t++){await L.roll(le);await L.write(le);}
    await le.waitForFunction(()=>{const j=window.__jamb,r=j.stats.daily.results[j.G.daily.day];return r&&r.sent;},null,{timeout:15000});
    await le.waitForFunction(()=>!window.__jamb.prefs.frDaily,null,{timeout:15000});
    let di=await sql(`select kind, rules from yamb.game_invites where kind='daily'`);
    const lsc=await le.evaluate(()=>{const j=window.__jamb;return j.stats.daily.results[j.G.daily.day].score;});
    ok(di.length===1&&di[0].rules===String(lsc),'and Max gets her score as soon as it is checked: '+lsc);
    await mx.addInitScript(()=>{window.RINGS=0;window.JAMB_FR_RING=1500;let A;Object.defineProperty(window,'JambAudio',{configurable:true,get:()=>A,set:v=>{A=v;const f=v.invite;v.invite=()=>{window.RINGS++;f();};}});});
    await home(mx);await mx.evaluate(()=>window.__jamb.frNow());
    await mx.waitForSelector('#invcard .invbtns',{timeout:15000});
    ok(await mx.evaluate(()=>document.getElementById('invcard').getBoundingClientRect().bottom<innerHeight/3),'the invitation comes at the top of the screen');
    await mx.waitForTimeout(3600);ok(await mx.evaluate(()=>window.RINGS)===2,'the bell rings, and once more while nobody answers',await mx.evaluate(()=>window.RINGS));
    txt=await mx.$eval('#invcard',e=>e.innerText);
    ok(/Današnji Dnevni Jamb: Lea ima/.test(txt)&&/Igraj/.test(txt)&&/Kasnije/.test(txt),'Max\'s card: Lea\'s score, Igraj, Kasnije',txt);
    await shot(mx,'fr8_daily_card');
    await mx.click('#invcard [data-v=later]');
    await mx.waitForFunction(()=>{const f=document.getElementById('frfab');return f&&/1/.test(f.querySelector('.fabbadge')?.textContent||'');},null,{timeout:15000});
    ok(true,'"Kasnije" keeps it on the friends button');
    ok(await mx.evaluate(()=>{const w=document.getElementById('homeInv'),r=w.getBoundingClientRect();return !w.hidden&&/Lea ima/.test(w.innerText)&&!!w.querySelector('[data-act=invgo][data-v=yes]')&&r.top<document.querySelector('#home .menu').getBoundingClientRect().top;}),'and first on the home menu');
    await shot(mx,'fr8b_waiting');
    await mx.click('#frfab');await waitKind(mx,'frpanel');await mx.waitForSelector('#panel .frin [data-act=invgo][data-v=yes]',{timeout:15000});
    await shot(mx,'fr9_for_you');
    await mx.click('#panel .frin [data-act=invgo][data-v=yes]');
    await mx.waitForFunction(()=>window.__jamb.G&&window.__jamb.G.mode==='daily',null,{timeout:15000});
    ok(true,'and from the panel, Igraj opens today\'s Daily');
    // a duel: Lea plays one quick column, then Max gets it
    await home(le);await le.evaluate(()=>{window.__jamb.prefs.rules={cols:['free'],dice:5};});
    await le.click('#frfab');await waitKind(le,'frpanel');await le.waitForSelector('#panel [data-act=frpick]',{timeout:15000});
    await le.click('#panel [data-act=frpick]');await le.click('#panel .frpk[data-k=duel]');
    await le.waitForFunction(()=>window.__jamb.G&&window.__jamb.G.mode==='duel'&&!window.__jamb.G.over);
    for(let t=0;t<13;t++){await L.roll(le);await L.write(le);}
    await le.waitForFunction(()=>window.__jamb.G.over,null,{timeout:10000});
    await le.waitForFunction(()=>window.__jamb.G.duel.for&&window.__jamb.G.duel.for.length===0,null,{timeout:15000});
    di=await sql(`select extra, rules from yamb.game_invites where kind='duel'`);
    ok(di.length===1&&/\.c\./.test(di[0].extra),'Lea finishes her duel and it goes to Max, as a duel that reports back ('+(di[0]&&di[0].rules)+')');
    await mx.evaluate(()=>window.__jamb.frNow());await mx.waitForTimeout(1500);
    ok(await mx.$('#invcard')===null,'while Max plays his Daily, the duel waits');
    await mx.click('.ibtn[data-act=exit]');
    await mx.waitForSelector('#invcard .invbtns',{timeout:15000});
    ok(/izaziva na dvoboj/.test(await mx.$eval('#invcard',e=>e.innerText)),'Max gets the duel card');
    await mx.click('#invcard [data-v=yes]');
    await mx.waitForFunction(()=>{const G=window.__jamb.G;return G&&G.mode==='duel'&&G.duel.from&&G.duel.from.c;},null,{timeout:15000});
    ok(true,'Igraj starts Lea\'s duel on Max\'s phone');
    await mx.click('.ibtn[data-act=exit]');
    // Max removes Lea
    await mx.waitForSelector('#frfab:not([hidden])',{timeout:15000});await mx.click('#frfab');await waitKind(mx,'frpanel');await mx.click('#panel [data-act=open][data-k=prijatelji]');await waitKind(mx,'prijatelji');await mx.waitForSelector('#panel .frrm',{timeout:15000});
    await mx.click('#panel .frrm');await mx.click('#panel [data-act=frrmyes]');
    await mx.waitForFunction(()=>!document.querySelector('#panel .frlist li'),null,{timeout:15000});
    const fr=await sql(`select count(*)::int as n from yamb.friends`);ok(fr[0].n===0,'Max removes Lea: gone on both sides');
    }
    // ---- 11. errors on a phone reach the Numbers page
    await a.evaluate(()=>{window.dispatchEvent(new ErrorEvent('error',{message:'boom in the test',filename:location.origin+'/app.js?v=1',lineno:12,colno:3}));
      window.dispatchEvent(new ErrorEvent('error',{message:'from an extension',filename:'chrome-extension://abc/x.js',lineno:1}));});
    await a.waitForTimeout(1500);
    const er=await sql(`select msg, src, ver, dev from yamb.errors order by id`);
    ok(er.some(x=>x.msg==='boom in the test'&&/app\.js/.test(x.src)&&/^v/.test(x.ver)),'an error on a phone is recorded with where, the version and the phone type');
    ok(!er.some(x=>/extension/.test(x.msg)),'errors from browser extensions are left out');
    ok(T.errs.length===0,'no errors on any device'+(T.errs.length?': '+T.errs.slice(0,4).join(' | '):''));
  }catch(e){bad++;console.log('  FAIL  stopped: '+(e&&e.message||e).split('\n')[0]+' '+(((e&&e.stack)||'').match(/friends\.js:\d+/)||[''])[0]);for(const x of T.errs.slice(0,6))console.log('        '+x);}
  await T.close();await browser.close();cs.close();srv.close();
  console.log(bad?`\n${bad} problem(s)`:`\nall good (${Math.round((Date.now()-t0)/1000)} s)`);process.exit(bad?1:0);
})().catch(e=>{console.error(e);process.exit(1);});

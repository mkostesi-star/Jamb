// Checks server/schema.sql: the Daily replay in the database gives the same score as the game's own rules engine,
// the tables are locked, and the functions the game calls behave. Runs on a local Postgres (PGlite), no network.
//   node sql.js            (about half a minute)
//   node sql.js --games 5000
const path=require('path');
const E=require(path.join(__dirname,'..','engine.js'));
const AI=require(path.join(__dirname,'..','ai.js'));
const {open}=require('./pgdb.js');
const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i<0?d:+process.argv[i+1];};
let bad=0;const ok=(c,m)=>{if(c)console.log('  ok    '+m);else{bad++;console.log('  FAIL  '+m);}};
function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
const RULES=E.normRules(E.DAILY_RULES);
const dayStr=d=>d.toISOString().slice(0,10);
function randomMoves(rnd){
  const rows=[...Array(13).keys()];for(let i=12;i>0;i--){const j=Math.floor(rnd()*(i+1));[rows[i],rows[j]]=[rows[j],rows[i]];}
  return rows.map(r=>{const m=[r],n=Math.floor(rnd()*3);for(let k=0;k<n;k++)m.push(Math.floor(rnd()*32));return m;});
}
// the Professor plays the day; his choices become a move list, the way the game records a player's
function professorMoves(seed){
  const sheet=E.newSheet(RULES),moves=[];
  for(let tn=0;tn<13;tn++){
    let turn=E.rollDice(E.freshTurn(5),seed,tn);const m=[];
    for(;;){
      const a=AI.decide({rules:RULES,sheet,turn},'profesor',Math.random);
      if(a.type==='write'){sheet[a.c][a.r]=E.score(RULES,a.r,turn.dice,turn.roll);m.unshift(E.ROWS.indexOf(a.r));break;}
      m.push(a.held.reduce((s,h,i)=>s|(h?1<<i:0),0));turn.held=a.held.slice();turn=E.rollDice(turn,seed,tn);
    }
    moves.push(m);
  }
  return{moves,total:E.total(RULES,sheet)};
}
(async()=>{
  const t0=Date.now();
  const S=await open();
  console.log('Database script applied twice without errors');

  // ---- 1. the same score as the game, for random play and for good play
  const N=arg('games',1500),rnd=mulberry(20261114);let diff=0,first=null;
  for(let g=0;g<N;g++){
    const day=dayStr(new Date(Date.UTC(2026,10,1)+Math.floor(rnd()*900)*864e5)),moves=randomMoves(rnd);
    const r=await S.admin('select yamb.daily_replay($1::date, $2::jsonb) as s, yamb.daily_seed($1::date) as seed',[day,JSON.stringify(moves)]);
    const js=E.replayMoves(RULES,r.rows[0].seed,moves).total;
    if(r.rows[0].s!==js){diff++;first=first||{day,moves,js,sql:r.rows[0].s};}
  }
  ok(diff===0,`${N} random games: the database counts the same score as the game`+(first?' — first difference '+JSON.stringify(first):''));
  let pd=0,psum=0;const PN=60;
  for(let g=0;g<PN;g++){
    const day=dayStr(new Date(Date.UTC(2026,10,14)+g*864e5)),seed=(await S.admin('select yamb.daily_seed($1::date) as s',[day])).rows[0].s,p=professorMoves(seed);
    const viaList=E.replayMoves(RULES,seed,p.moves).total;
    const r=await S.admin('select yamb.daily_replay($1::date, $2::jsonb) as s',[day,JSON.stringify(p.moves)]);
    if(r.rows[0].s!==p.total||viaList!==p.total)pd++;psum+=p.total;
  }
  ok(pd===0,`${PN} days played by the Professor (average ${Math.round(psum/PN)}): same score in the game, from the move list, and in the database`);

  // ---- 2. made-up or broken move lists are refused
  const good=professorMoves('daily:2026-11-14').moves;
  const refuse=async(label,moves)=>{let err=null;try{await S.admin('select yamb.daily_replay($1::date, $2::jsonb)',['2026-11-14',JSON.stringify(moves)]);}catch(e){err=e.message;}ok(err&&/YC_MOVES/.test(err),'refused: '+label);};
  await refuse('twelve turns',good.slice(0,12));
  await refuse('the same box twice',good.map((m,i)=>i===5?[good[4][0]]:m));
  await refuse('a row that does not exist',good.map((m,i)=>i===0?[13]:m));
  await refuse('four rolls in a turn',good.map((m,i)=>i===0?[m[0],0,0,0]:m));
  await refuse('a kept-dice number that is too big',good.map((m,i)=>i===0?[m[0],32]:m));
  await refuse('a fraction',good.map((m,i)=>i===0?[m[0],1.5]:m));
  await refuse('text in place of a number',good.map((m,i)=>i===0?['1']:m));
  await refuse('not a list',{a:1});

  // ---- 3. the tables are closed; the functions need a signed-in player
  const ana=await S.addUser('ana@example.com','Ana'),ivo=await S.addUser('ivo@example.com','Ivo'),mia=await S.addUser('mia@example.com','Mia');
  const denied=async(label,uid,sql)=>{let err=null;try{await S.as(uid,sql);}catch(e){err=e.message;}ok(err&&/permission denied/.test(err),'closed: '+label);};
  for(const tb of ['profiles','carried','results','daily_scores']){
    await denied(`a signed-in player cannot read ${tb} directly`,ana,`select * from public.${tb}`);
    await denied(`a visitor cannot read ${tb} directly`,null,`select * from public.${tb}`);
  }
  await denied('a signed-in player cannot write a score directly',ana,`insert into public.daily_scores (day, user_id, score, moves) values (current_date, '${ana}', 999, '[]')`);
  await denied('a visitor cannot call sync_up',null,`select public.sync_up('d', '{}'::jsonb, '[]'::jsonb)`);
  await denied('a visitor cannot call submit_daily',null,`select public.submit_daily(current_date, '[]'::jsonb)`);
  await denied('a visitor cannot call my_state',null,`select public.my_state()`);
  await denied('a visitor cannot call delete_my_account',null,`select public.delete_my_account()`);
  await denied('nobody outside can call the replay itself',ana,`select yamb.daily_replay(current_date, '[]'::jsonb)`);

  // ---- 4. Daily: the first result stands, ranks, ties, the day window
  const today=dayStr(new Date()),seed='daily:'+today;
  const pA=professorMoves(seed);
  const weak=[...Array(13).keys()].map(r=>[r]);                       // writes the first roll every turn
  const weakTotal=E.replayMoves(RULES,seed,weak).total;
  let r=await S.as(ana,'select public.submit_daily($1::date, $2::jsonb) as b',[today,JSON.stringify(pA.moves)]);
  ok(r.rows[0].b.count===1&&r.rows[0].b.me.score===pA.total&&r.rows[0].b.me.rank===1&&r.rows[0].b.had===false,'Ana\'s Daily goes on the table with the score the database counted ('+pA.total+')');
  r=await S.as(ana,'select public.submit_daily($1::date, $2::jsonb) as b',[today,JSON.stringify(weak)]);
  ok(r.rows[0].b.me.score===pA.total&&r.rows[0].b.had===true&&r.rows[0].b.count===1,'a second result on the same day changes nothing');
  r=await S.as(ivo,'select public.submit_daily($1::date, $2::jsonb) as b',[today,JSON.stringify(weak)]);
  ok(r.rows[0].b.me.rank===(weakTotal<pA.total?2:1)&&r.rows[0].b.count===2,'Ivo is placed by score ('+weakTotal+')');
  r=await S.as(mia,'select public.submit_daily($1::date, $2::jsonb) as b',[today,JSON.stringify(weak)]);
  ok(r.rows[0].b.me.rank===r.rows[0].b.top.find(x=>x.score===weakTotal).rank&&r.rows[0].b.top.filter(x=>x.me).length===1,'equal scores share a place, and only your own row is marked as yours');
  r=await S.as(null,'select public.daily_board($1::date) as b',[today]);
  ok(r.rows[0].b.count===3&&r.rows[0].b.me===null&&r.rows[0].b.top.length===3&&!r.rows[0].b.top.some(x=>x.me)&&!('user_id' in r.rows[0].b.top[0]),'a visitor sees the table, with names and scores only');
  const old=dayStr(new Date(Date.now()-3*864e5)),ahead=dayStr(new Date(Date.now()+3*864e5));
  for(const [lab,d] of [['three days ago',old],['three days ahead',ahead]]){let err=null;try{await S.as(ana,'select public.submit_daily($1::date, $2::jsonb)',[d,JSON.stringify(professorMoves('daily:'+d).moves)]);}catch(e){err=e.message;}ok(err&&/YC_DAY/.test(err),'refused: a Daily from '+lab);}
  const yest=dayStr(new Date(Date.now()-864e5));
  r=await S.as(ana,'select public.submit_daily($1::date, $2::jsonb) as b',[yest,JSON.stringify(professorMoves('daily:'+yest).moves)]);
  ok(r.rows[0].b.me.rank===1,'yesterday\'s Daily is still accepted (time zones)');
  let err=null;try{await S.as(ana,'select public.submit_daily($1::date, $2::jsonb)',[dayStr(new Date(Date.now()+864e5)),JSON.stringify({v:2,moves:weak.slice(1)})]);}catch(e){err=e.message;}
  ok(err&&/YC_MOVES/.test(err),'refused through the front door too: a broken move list');
  r=await S.as(ana,'select public.week_board($1::date) as b',[today]);
  const wk=r.rows[0].b;ok(wk.count===3&&wk.me&&wk.me.rank===1&&wk.me.days>=1&&wk.top[0].me===true,'the week\'s table adds up each player\'s days');
  r=await S.as(ana,'select public.alltime_board() as b');
  const at=r.rows[0].b,anaBest=Math.max(pA.total,professorMoves('daily:'+yest).total);
  ok(at.count===3&&at.top.length===3&&at.top.filter(x=>x.me).length===1&&at.top.find(x=>x.me).score===anaBest&&at.me&&at.me.score===anaBest&&at.top.find(x=>x.me).day,'the all-time table shows each player once, with their best Daily and its day ('+anaBest+')');
  r=await S.as(null,'select public.alltime_board() as b');
  ok(r.rows[0].b.me===null&&r.rows[0].b.top.length===3&&!('user_id' in r.rows[0].b.top[0]),'a visitor sees the all-time table too');

  // ---- 5. records: old device totals once, finished games once, bad rows left out
  const carried={played:7,wins:3,best:812,records:{'cpu|e30':{mode:'cpu',games:7,wins:3,sum:4900,best:{s:812,name:'Ana',day:'2026-11-01'}}}};
  const games=[{id:'g-aaaa-1',mode:'cpu',rules:'e30',score:900,won:true,mine:true,players:2,name:'Ana',at:Date.now(),day:today},
               {id:'g-aaaa-2',mode:'cpu',rules:'e30',score:700,won:false,mine:true,players:2,name:'Ana',at:Date.now(),day:today},
               {id:'g-aaaa-3',mode:'hack',rules:'e30',score:1,at:Date.now(),day:today},
               {id:'g-aaaa-4',mode:'cpu',rules:'e30',score:99999999,at:Date.now(),day:today},
               {id:'g-aaaa-5',mode:'pp',rules:'e30',score:650,won:false,mine:false,players:3,name:'  Tata\n<b>  ',at:Date.now(),day:today}];
  r=await S.as(ana,'select public.sync_up($1, $2::jsonb, $3::jsonb) as s',['device-1',JSON.stringify(carried),JSON.stringify(games)]);
  let st=r.rows[0].s;
  ok(st.carried.length===1&&st.carried[0].played===7,'the device\'s old records are kept as they were');
  ok(st.totals.games===3&&st.totals.wins===1&&st.totals.best===900,'three good games counted, two bad rows left out');
  const cpu=st.records.find(x=>x.mode==='cpu'),pp=st.records.find(x=>x.mode==='pp');
  ok(cpu&&cpu.games===2&&cpu.wins===1&&Number(cpu.sum)===1600&&cpu.best===900&&cpu.best_name==='Ana'&&cpu.best_day===today&&pp&&pp.best_name==='Tata b','records per mode and rules, with the cleaned name of who scored best'+(cpu&&pp?'':' '+JSON.stringify(st.records)));
  r=await S.as(ana,'select public.sync_up($1, $2::jsonb, $3::jsonb) as s',['device-1',JSON.stringify({played:999}),JSON.stringify(games)]);
  st=r.rows[0].s;ok(st.totals.games===3&&st.carried.length===1&&st.carried[0].played===7,'sending the same things again changes nothing');
  r=await S.as(ana,'select public.sync_up($1, $2::jsonb, $3::jsonb) as s',['device-2',JSON.stringify({played:2,wins:0,best:300}),'[]']);
  ok(r.rows[0].s.carried.length===2,'a second device adds its own old records');
  ok(r.rows[0].s.dailies.length===2&&r.rows[0].s.dailies.some(d=>d.day===today&&d.score===pA.total&&Array.isArray(d.moves)),'the player\'s own Daily results come back with their moves');
  r=await S.as(ivo,'select public.my_state() as s');
  ok(r.rows[0].s.totals.games===0&&r.rows[0].s.carried.length===0&&r.rows[0].s.dailies.length===1,'another player sees only their own records');

  // ---- 5b. v14.1: stamps and stories follow the account
  await denied('a visitor cannot save extras',null,`select public.save_extras('{}'::jsonb)`);
  await S.as(ana,'select public.save_extras($1::jsonb)',[JSON.stringify({st:{jamb:'2026-12-01'},cp:{ema:{ch:2,w:1,done:null}}})]);
  r=await S.as(ana,'select public.my_state() as s');ok(r.rows[0].s.extras&&r.rows[0].s.extras.st.jamb==='2026-12-01'&&r.rows[0].s.extras.cp.ema.ch===2,'stamps and story progress come back with the account');
  await S.as(ana,'select public.save_extras($1::jsonb)',[JSON.stringify({big:'x'.repeat(9000)})]);
  r=await S.as(ana,'select public.my_state() as s');ok(r.rows[0].s.extras.st.jamb==='2026-12-01','an oversized save is ignored');
  r=await S.as(ivo,'select public.my_state() as s');ok(!r.rows[0].s.extras,'another player does not see them');

  // ---- 6. profile and deleting
  r=await S.as(ana,'select public.save_profile($1, $2) as p',['  Ana   <script>\n Banana of the long name  ','r03']);
  ok(r.rows[0].p.name==='Ana script Banan'&&r.rows[0].p.avatar==='r03','a name is trimmed, cleaned and cut to 16 letters: "'+r.rows[0].p.name+'"');
  r=await S.as(ana,'select public.save_profile($1, $2) as p',['Ana','../../etc']);ok(r.rows[0].p.avatar===null,'a strange picture name is dropped');
  {
    await S.as(ivo,'select public.save_profile($1, $2)',['Ivo','r01']);
    let e=null;try{await S.as(ivo,'select public.save_profile($1, $2)',[' a NA ','r01']);}catch(x){e=x.message;}
    ok(e&&/YC_NAME_TAKEN:a NA 2/.test(e),'a name another player has is refused, capitals and spaces aside, with a free one suggested: '+e);
    r=await S.as(ivo,'select public.save_profile($1, $2) as p',['IVO','r02']);ok(r.rows[0].p.name==='IVO'&&r.rows[0].p.avatar==='r02','your own name can change its capitals, and the portrait');
    await S.admin(`update public.profiles set name='' where id=$1`,[mia]);
    r=await S.as(mia,'select public.save_profile($1, $2) as p',['Ana','r03']);ok(r.rows[0].p.name==='Ana 2','on a first sign-in a taken name becomes a free one: '+r.rows[0].p.name);
    await S.admin(`update public.profiles set name='Ivo' where id=$1`,[mia]);
    r=await S.as(mia,'select public.save_profile($1, $2) as p',['Ivo','r04']);ok(r.rows[0].p.name==='Ivo','a name two players already shared before stays');
  }
  r=await S.as(null,'select public.daily_board($1::date) as b',[today]);ok(r.rows[0].b.top[0].name==='Ana','the table shows the chosen name');
  r=await S.as(ana,'select public.delete_my_account() as d');
  const left=await S.admin(`select (select count(*) from public.results where user_id=$1)+(select count(*) from public.carried where user_id=$1)+(select count(*) from public.daily_scores where user_id=$1)+(select count(*) from public.profiles where id=$1)+(select count(*) from auth.users where id=$1) as n`,[ana]);
  ok(r.rows[0].d.data===true&&r.rows[0].d.login===true&&Number(left.rows[0].n)===0,'deleting an account removes the profile, games, scores and the sign-in');
  r=await S.as(null,'select public.daily_board($1::date) as b',[today]);ok(r.rows[0].b.count===2,'and the table no longer shows that player');

  // ---- 7. visitor numbers: no device storage, one-way daily codes, totals only for the admin
  const hdr=async(ip,ua)=>S.admin(`select set_config('request.headers', $1, false)`,[JSON.stringify({'x-forwarded-for':ip+', 10.0.0.1','user-agent':ua})]);
  await hdr('1.1.1.1','Phone A');
  await S.as(null,'select public.count_visit($1, $2, $3, $4)',['game','google.com','hr',false]);
  await S.as(null,'select public.count_visit($1, $2, $3, $4)',['game','google.com','hr',false]);
  await hdr('2.2.2.2','Phone B');
  await S.as(null,'select public.count_visit($1, $2, $3, $4)',['game','link:duel','en',true]);
  await S.as(null,'select public.count_visit($1, $2, $3, $4)',['rules/de','<script>','german',null]);
  let v=await S.admin(`select page, src, lang, app, views, people from yamb.visits order by page, src`);
  const row=(pg,sr)=>v.rows.find(x=>x.page===pg&&x.src===sr);
  ok(row('game','google.com')&&row('game','google.com').views===2&&row('game','google.com').people===1,'the same visitor twice in a day: two views, one person');
  ok(row('game','link:duel')&&row('game','link:duel').people===1&&row('game','link:duel').app===true,'another visitor is another person, and the installed app is told apart');
  ok(row('rules/de','other')&&row('rules/de','other').lang==='xx'&&row('rules/de','other').people===0,'strange values are stored as "other", and a person counts once a day across pages');
  const seen=await S.admin(`select count(*)::int as n, bool_and(h ~ '^[0-9a-f]{64}$') as hex, bool_and(position('2.2.2.2' in h) = 0) as noip from yamb.seen`);
  ok(seen.rows[0].n===2&&seen.rows[0].hex&&seen.rows[0].noip,'only one-way codes are kept, never the address');
  await S.as(null,'select public.count_event($1, $2)',['start','cpu']);await S.as(null,'select public.count_event($1, $2)',['start','cpu']);
  await S.as(null,'select public.count_event($1, $2)',['finish','nonsense']);await S.as(null,'select public.count_event($1, $2)',['drop table','cpu']);
  let e=await S.admin(`select ev, mode, n, people from yamb.events order by ev, mode`);
  await S.as(null,'select public.count_event($1, $2)',['start','pp']);
  e=await S.admin(`select ev, mode, n, people from yamb.events order by ev, mode`);
  const evr=(ev,m)=>e.rows.find(x=>x.ev===ev&&x.mode===m);
  ok(e.rows.length===5&&evr('start','cpu').n===2&&evr('start','cpu').people===1&&evr('finish','-')&&evr('start','pp').people===1,'events are counted per mode, unknown events are ignored');
  ok(evr('start','all').n===3&&evr('start','all').people===1,'and once more as "all", one player across modes');
  await S.as(null,'select public.count_event($1, $2)',['start','puzzle']);await S.as(null,'select public.count_event($1, $2)',['start','story']);
  e=await S.admin(`select ev, mode, n, people from yamb.events order by ev, mode`);
  ok(evr('start','puzzle').n===1&&evr('start','story').n===1&&evr('start','all').n===4,'stories and the puzzle count on their own; the puzzle stays out of "all"');
  await S.admin(`select set_config('request.headers', $1, false)`,[JSON.stringify({'x-forwarded-for':'3.3.3.3','user-agent':'Tab C','cf-ipcountry':'HR'})]);
  await S.as(null,'select public.count_visit($1, $2, $3, $4, $5, $6)',['game','direct','hr',false,'tablet',21]);
  await S.as(null,'select public.count_visit($1, $2, $3, $4, $5, $6)',['game','direct','hr',false,'tablet',22]);
  await S.as(null,'select public.count_stats($1::jsonb)',[JSON.stringify([['opp','mira',1],['opp','mira',1],['rules','classic',1],['players','3',1],['len','cpu',25],['len','cpu',99999],['tap','stories',1],['hack','x',1],['opp','<b>',1],'junk'])]);
  const stt=await S.admin(`select k, v, n, sum::int as sum from yamb.stats`);const sv=(k,v)=>stt.rows.find(x=>x.k===k&&x.v===v);
  ok(sv('country','hr').n===1&&sv('device','tablet').n===1&&sv('hour','21').n===1&&!sv('hour','22')&&sv('country','xx').n===2,'country, device and hour are counted once a day for each visitor');
  ok(sv('opp','mira').n===2&&sv('players','3').n===1&&sv('len','cpu').n===2&&sv('len','cpu').sum===625&&!sv('hack','x')&&sv('tap','stories').n===1&&stt.rows.every(x=>!/[<>]/.test(x.v)),'game choices are counted, unknown or strange ones are dropped, lengths are capped');
  await denied('visitors cannot read these either',null,'select * from yamb.stats');
  await denied('visitors cannot read the counts',null,'select * from yamb.visits');
  await denied('players cannot read the counts',ivo,'select * from yamb.events');
  await denied('visitors cannot open the Numbers page',null,`select public.numbers(current_date - 7, current_date)`);
  let err7=null;try{await S.as(ivo,`select public.numbers(current_date - 7, current_date)`);}catch(x){err7=x.message;}
  ok(err7&&/YC_ADMIN/.test(err7),'a player who is not the admin cannot open the Numbers page');
  await S.admin(`insert into yamb.admins (user_id) values ($1)`,[ivo]);
  const wkAgo=(n)=>new Date(Date.now()-n*7*864e5).toISOString();
  const zoe=await S.addUser('zoe@example.com','Zoe');
  await S.admin(`insert into public.results (user_id, game_id, mode, rules, score, finished_at) values
    ($1,'wk-001','cpu','e30',500,$3),($1,'wk-002','cpu','e30',500,$4),($2,'wk-003','cpu','e30',500,$3),
    ($5,'wk-004','cpu','e30',500,$3),($5,'wk-005','cpu','e30',500,$4)`,[zoe,mia,wkAgo(2),wkAgo(1),ivo]);   // ivo is the admin: his own games stay out
  r=await S.as(ivo,`select public.numbers(current_date - 30, current_date) as n`);
  const NB=r.rows[0].n,d0=NB.days[NB.days.length-1];
  ok(d0&&d0.people===3&&d0.views===6&&d0.app===1,'the Numbers page shows a day: '+JSON.stringify(d0));
  ok(NB.sources.length===4&&NB.events.length===7&&NB.langs.hr===2&&NB.stats.some(x=>x.k==='opp'&&x.v==='mira'&&x.n===2),'and its sources, events and languages');
  const back=NB.weeks.find(w=>w.players===2);
  ok(back&&back.back===1,'signed-in players who came back the next week: '+JSON.stringify(NB.weeks));
  await S.admin(`update yamb.day_key set day = day - 1`);await S.admin(`update yamb.seen set day = day - 1`);
  await hdr('1.1.1.1','Phone A');await S.as(null,'select public.count_visit($1, $2, $3, $4)',['game','google.com','hr',false]);
  const after=await S.admin(`select (select count(*) from yamb.day_key)::int as keys, (select count(*) from yamb.seen where day < current_date)::int as old,
                                    (select people from yamb.visits where day = (now() at time zone 'utc')::date and page='game' and src='google.com')::int as p`);
  ok(after.rows[0].keys===1&&after.rows[0].old===0&&after.rows[0].p===2,'a new day: yesterday\'s key and codes are gone, and the same visitor counts again');
  // v13.1: coming back once a week, and a new device's first steps
  await hdr('4.4.4.4','Phone D');
  for(const m of ['new','back','gap','nonsense'])await S.as(null,'select public.count_event($1, $2)',['week',m]);
  await S.as(null,'select public.count_stats($1::jsonb)',[JSON.stringify([['first','visit',1],['first','start',1],['quit','cpu-q2',1],['age','1',1],['age','<x>',1]])]);
  const wkr=await S.admin(`select mode, n from yamb.events where ev = 'week' order by mode`);
  ok(wkr.rows.map(x=>x.mode+x.n).join()==="back1,gap1,new1","week counts take new, back and gap, nothing else: "+JSON.stringify(wkr.rows));
  const fsr=await S.admin(`select k, v, n from yamb.stats where k in ('first','quit','age') order by k, v`);
  ok(fsr.rows.map(x=>x.k+':'+x.v).join()==='age:1,first:start,first:visit,quit:cpu-q2','first steps, games left and weeks played are counted, strange values dropped');
  // robots are not counted; the admin's device learns it is the admin's
  const before=await S.admin(`select (select coalesce(sum(views),0) from yamb.visits)::int as v, (select coalesce(sum(n),0) from yamb.events)::int as e, (select coalesce(sum(n),0) from yamb.stats)::int as s`);
  for(const ua of ['Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)','Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36 (compatible; Googlebot/2.1)',
                   'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)','Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/120.0 Safari/537.36','Mozilla/5.0 (compatible; AhrefsBot/7.0)']){
    await hdr('9.9.9.9',ua);
    await S.as(null,'select public.count_visit($1, $2, $3, $4)',['game','direct','en',false]);
    await S.as(null,'select public.count_event($1, $2)',['start','cpu']);
    await S.as(null,'select public.count_stats($1::jsonb)',[JSON.stringify([['players','2',1]])]);
  }
  let aft=await S.admin(`select (select coalesce(sum(views),0) from yamb.visits)::int as v, (select coalesce(sum(n),0) from yamb.events)::int as e, (select coalesce(sum(n),0) from yamb.stats)::int as s`);
  ok(JSON.stringify(aft.rows[0])===JSON.stringify(before.rows[0]),'search engines and headless browsers are not counted');
  await hdr('9.9.9.9','Mozilla/5.0 (Linux; Android 14; CUBOT X30) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36');
  await S.as(null,'select public.count_visit($1, $2, $3, $4)',['game','direct','en',false]);
  aft=await S.admin(`select (select coalesce(sum(views),0) from yamb.visits)::int as v`);
  ok(aft.rows[0].v===before.rows[0].v+1,'a real phone is counted, even one whose name has "bot" in it');
  r=await S.as(ivo,'select public.am_admin() as a');ok(r.rows[0].a===true,'the admin\'s game learns it is the admin\'s');
  r=await S.as(mia,'select public.am_admin() as a');ok(r.rows[0].a===false,'another player is not');
  await denied('a visitor cannot ask',null,'select public.am_admin()');
  await S.admin(`select set_config('request.headers', '', false)`);

  // ---- 8. Plus: only the payment function (secret key) records orders; refunds take it away; gifts for testers
  const svc=async(sql,params)=>S.admin(`set role service_role`).then(async()=>{try{return await S.admin(sql,params);}finally{await S.admin('reset role');}});
  const lea=await S.addUser('lea@example.com','Lea'),tom=await S.addUser('tom@example.com','Tom');
  const order=(o)=>JSON.stringify(Object.assign({id:'ord_'+Math.random().toString(36).slice(2,10),status:'paid',net_amount:399,tax_amount:100,total_amount:499,refunded_amount:0,currency:'eur',created_at:new Date().toISOString(),customer:{external_id:lea},metadata:{}},o));
  r=await S.as(lea,'select public.my_plus() as p');ok(r.rows[0].p.plus===false,'no Plus before paying');
  await denied('a player cannot record an order',lea,`select public.yamb_order('{"id":"ord_x1"}'::jsonb, 'live')`);
  await denied('a visitor cannot record an order',null,`select public.yamb_order('{"id":"ord_x1"}'::jsonb, 'live')`);
  await denied('players cannot read orders',lea,'select * from yamb.orders');
  const o1=order({});r=await svc('select public.yamb_order($1::jsonb, $2) as x',[o1,'sandbox']);
  ok(r.rows[0].x.ok&&r.rows[0].x.plus===false,'a purchase in the test shop gives no Plus to a player');
  r=await S.admin('select yamb.has_plus($1) as p',[lea]);ok(r.rows[0].p===false,'not on the high scores either');
  await S.admin('insert into yamb.admins (user_id) values ($1)',[lea]);
  r=await S.admin('select yamb.plus_of($1) as p',[lea]);ok(r.rows[0].p.plus===true&&r.rows[0].p.pin===false,'but an admin trying the checkout gets it (a €4.99 payment, VAT inside: Plus without the pin)');
  await S.admin('delete from yamb.admins where user_id=$1',[lea]);
  await S.admin("update yamb.orders set env='live' where id=$1",[JSON.parse(o1).id]);
  r=await S.as(lea,'select public.my_plus() as p');ok(r.rows[0].p.plus===true&&r.rows[0].p.since,'the player sees Plus');
  r=await S.as(lea,'select public.my_state() as s');ok(r.rows[0].s.plus&&r.rows[0].s.plus.plus===true,'and so does the account state');
  await svc('select public.yamb_order($1::jsonb, $2)',[o1,'live']);
  r=await S.admin('select count(*)::int as n from yamb.orders where user_id=$1',[lea]);ok(r.rows[0].n===1,'the same order reported twice is kept once');
  const o2=order({id:'ord_pin1',net_amount:559,tax_amount:140,total_amount:699,customer:{external_id:tom}});
  r=await svc('select public.yamb_order($1::jsonb, $2) as x',[o2,'live']);ok(r.rows[0].x.pin===true,'€6.99 in Croatia (net €5.59) gives the pin');
  const o3=order({id:'ord_us1',net_amount:499,tax_amount:40,total_amount:539,customer:{external_id:tom}});
  r=await svc('select public.yamb_order($1::jsonb, $2) as x',[o3,'live']);r=await S.admin(`select yamb.plus_of($1) as p`,[tom]);ok(r.rows[0].p.pin===true,'a second order keeps the pin');
  r=await svc('select public.yamb_order($1::jsonb, $2) as x',[JSON.stringify(Object.assign(JSON.parse(o1),{status:'refunded',refunded_amount:399})),'live']);
  ok(r.rows[0].x.plus===false,'a full refund takes Plus away');
  r=await svc('select public.yamb_order($1::jsonb, $2) as x',[order({id:'ord_nouser',customer:{external_id:'00000000-0000-4000-8000-000000000000'}}),'live']);
  ok(r.rows[0].x.ok===false,'an order for an unknown player is ignored');
  r=await svc('select public.yamb_order($1::jsonb, $2) as x',[order({id:'ord_meta',customer:{external_id:null},metadata:{user_id:lea}}),'live']);
  ok(r.rows[0].x.plus===true,'the player is found from the order metadata too');
  const pia=await S.addUser('pia@example.com','Pia');
  await S.admin(`insert into yamb.plus_gifts (user_id, why) values ($1, 'tester')`,[pia]);
  r=await S.as(pia,'select public.my_plus() as p');ok(r.rows[0].p.plus===true&&r.rows[0].p.gift===true,'a tester given Plus has it');
  let e8=null;try{await S.as(null,'select public.my_plus()');}catch(x){e8=x.message;}ok(e8&&/permission denied|YC_SIGNIN/.test(e8),'a visitor cannot ask about Plus');

  // the Numbers page counts real Plus buyers only: the live shop, no refunds, not the admin's own test purchase
  await svc('select public.yamb_order($1::jsonb, $2)',[order({customer:{external_id:tom}}),'live']);
  await svc('select public.yamb_order($1::jsonb, $2)',[order({customer:{external_id:ivo}}),'live']);
  await svc('select public.yamb_order($1::jsonb, $2)',[order({status:'refunded',refunded_amount:399}),'live']);
  r=await S.as(ivo,`select public.numbers(current_date - 30, current_date) as n`);
  const pl=(r.rows[0].n.plus||[]).reduce((q,x)=>q+x.n,0);
  ok(pl===2,'Plus buyers on the Numbers page: Tom and Lea, each once; no refunds, no sandbox, not the admin ('+pl+')');
  // ---- 9. Plus parts: Plus portraits, the wall and the mark on the high scores, only for owners who choose it
  //      (v13: Plus is switched off and all of it is free; these first checks switch it on, as it would be after a return)
  await S.admin(`create or replace function yamb.plus_on() returns boolean language sql immutable set search_path = '' as $$ select true $$`);
  r=await S.as(tom,'select public.save_profile($1, $2) as p',['Tom','p04']);ok(r.rows[0].p.avatar==='p04','a Plus owner may take a Plus portrait');
  const noa=await S.addUser('noa@example.com','Noa');
  r=await S.as(noa,'select public.save_profile($1, $2) as p',['Noa','p04']);ok(r.rows[0].p.avatar===null,'a player without Plus may not');
  let e9=null;try{await S.as(noa,'select public.set_wall(true)');}catch(x){e9=x.message;}ok(e9&&/YC_PLUS/.test(e9),'only a Plus owner can go on the wall');
  r=await S.as(null,'select public.regulars_wall() as w');ok(r.rows[0].w.length===0,'the wall is empty until someone chooses it');
  await S.as(tom,'select public.set_wall(true)');
  r=await S.as(null,'select public.regulars_wall() as w');ok(r.rows[0].w.length===1&&r.rows[0].w[0].name==='Tom'&&r.rows[0].w[0].avatar==='p04'&&!('id' in r.rows[0].w[0]),'Tom is on the wall, with name and portrait only');
  const td=new Date().toISOString().slice(0,10);
  await S.admin(`insert into public.daily_scores (day, user_id, score, moves) values ($1,$2,250,'[]'),($1,$3,240,'[]')`,[td,tom,lea]);
  r=await S.as(null,'select public.daily_board($1::date) as b',[td]);
  const tb=r.rows[0].b.top,tr=tb.find(x=>x.name==='Tom'),lr=tb.find(x=>x.score===240);
  ok(tr&&tr.plus===true&&tr.pin===true&&'host' in tr&&lr&&!('user_id' in lr),'the high scores carry Plus and the heart for the portrait card (shown unless hidden)');
  await S.as(tom,'select public.set_show_plus(false)');
  r=await S.as(null,'select public.daily_board($1::date) as b',[td]);{const x=r.rows[0].b.top.find(y=>y.name==='Tom');ok(x.plus===false&&x.pin===false,'a player can hide Plus and the heart');}
  r=await S.as(tom,'select public.my_state() as s');ok(r.rows[0].s.profile.show_plus===false,'and sees that choice');
  await S.as(tom,'select public.set_show_plus(true)');
  r=await S.as(tom,'select public.my_state() as s');ok(r.rows[0].s.profile.wall===true,'the player sees their own choice');
  await S.as(tom,'select public.set_wall(false)');r=await S.as(null,'select public.regulars_wall() as w');ok(r.rows[0].w.length===0,'and can take it back');
  // v13: with Plus switched off (as the schema ships), the Plus portraits and the wall are everyone's
  await S.admin(`create or replace function yamb.plus_on() returns boolean language sql immutable set search_path = '' as $$ select false $$`);
  r=await S.as(noa,'select public.save_profile($1, $2) as p',['Noa','p07']);ok(r.rows[0].p.avatar==='p07','free game: any player may take a former Plus portrait');
  await S.as(noa,'select public.set_wall(true)');
  r=await S.as(null,'select public.regulars_wall() as w');ok(r.rows[0].w.length===1&&r.rows[0].w[0].name==='Noa'&&r.rows[0].w[0].pin===false,'free game: any signed-in player can go on the wall, with no heart');
  await S.as(noa,'select public.set_wall(false)');r=await S.as(null,'select public.regulars_wall() as w');ok(r.rows[0].w.length===0,'and come off it again');
  r=await S.admin('select yamb.plus_on() as x');ok(r.rows[0].x===false,'the schema ships with Plus switched off');
  await S.as(null,'select public.count_event($1, $2)',['start','dailyp']);
  r=await S.admin(`select count(*)::int as n from yamb.events where ev='start' and mode='dailyp'`);ok(r.rows[0].n===1,'a practice game of the Daily is counted as its own kind');

  // ---- 10. friends' tables: private Daily leagues, invite codes, the Šef sale badge; gift links for testers
  {
  const ana=await S.addUser('ana2@example.com','Ana'),ivo=await S.addUser('ivo2@example.com','Ivo'),mia=await S.addUser('mia2@example.com','Mia');
  await S.as(ana,'select public.save_profile($1, $2)',['Ana','r02']);
  await S.admin(`insert into public.daily_scores (day, user_id, score, moves) values ($1,$2,260,'[]'),($1,$3,230,'[]')`,[td,ivo,mia]);
  const fail=async(uid,sql,params,re)=>{let e=null;try{await S.as(uid,sql,params);}catch(x){e=x.message;}return !!(e&&re.test(e));};
  r=await S.as(ana,'select public.make_friend_table($1, $2::date) as t',['  Kava   kod <Ane>  ',td]);
  const ft=r.rows[0].t,T1=ft.tables[0];
  ok(ft.tables.length===1&&T1.name==='Kava kod Ane'&&/^[A-HJ-NP-Z2-9]{6}$/.test(T1.ref)&&T1.owner===true&&Number(T1.seats)===1&&ft.made===T1.id,'Ana sets a table: a clean name, her own invite code, one seat');
  r=await S.as(null,'select public.peek_friend_table($1) as p',[T1.ref.toLowerCase()]);
  ok(r.rows[0].p&&r.rows[0].p.name==='Kava kod Ane'&&Number(r.rows[0].p.seats)===1&&!('id' in r.rows[0].p),'an invite link shows the table to anyone, by name only (the code is not case-sensitive)');
  r=await S.as(null,'select public.peek_friend_table($1) as p',['ZZZZZZ']);ok(r.rows[0].p===null,'a wrong code shows nothing');
  ok(await fail(null,'select public.join_friend_table($1, $2::date)',[T1.ref,td],/permission denied|YC_SIGNIN/),'a visitor cannot sit down');
  ok(await fail(ivo,'select public.join_friend_table($1, $2::date)',['ABCDEF',td],/YC_NOTABLE/),'a code that opens no table is refused');
  r=await S.as(ivo,'select public.join_friend_table($1, $2::date) as t',[T1.ref,td]);const ivoSeat=r.rows[0].t.tables[0];
  ok(r.rows[0].t.joined===T1.id&&Number(ivoSeat.seats)===2&&ivoSeat.ref!==T1.ref&&ivoSeat.owner===false,'Ivo sits down with Ana\'s code and gets a code of his own');
  await S.as(ivo,'select public.join_friend_table($1, $2::date)',[T1.ref,td]);
  r=await S.as(ivo,'select public.my_friend_tables($1::date) as t',[td]);ok(r.rows[0].t.tables.length===1&&Number(r.rows[0].t.tables[0].seats)===2,'sitting down twice changes nothing');
  await S.as(mia,'select public.join_friend_table($1, $2::date)',[ivoSeat.ref,td]);
  r=await S.admin('select user_id, invited_by from yamb.invites order by at');
  ok(r.rows.length===2&&r.rows.find(x=>x.user_id===ivo).invited_by===ana&&r.rows.find(x=>x.user_id===mia).invited_by===ivo,'whoever\'s code brought a player is remembered: Ivo came through Ana, Mia through Ivo');
  r=await S.as(ana,'select public.friend_table_board($1::uuid, $2::date) as b',[T1.id,td]);const B=r.rows[0].b;
  ok(B.seats.length===3&&B.ref===T1.ref&&B.seats.filter(x=>x.me).length===1&&!('user_id' in B.seats[0]),'the table shows its three players, names and scores only');
  const sc=B.seats.map(x=>x.today==null?-1:x.today);ok(sc.every((v,i)=>i===0||sc[i-1]>=v),'ordered by today\'s Daily');
  ok(await fail(noa,'select public.friend_table_board($1::uuid, $2::date)',[T1.id,td],/YC_NOTABLE/),'someone not at the table cannot see it');
  ok(await fail(null,'select public.friend_table_board($1::uuid, $2::date)',[T1.id,td],/permission denied|YC_SIGNIN/),'nor can a visitor');
  await denied('the seats cannot be read directly',ana,'select * from yamb.friend_seats');
  r=await S.as(ana,'select public.my_friend_tables($1::date) as t',[td]);
  ok(r.rows[0].t.host.badge===false&&r.rows[0].t.host.friends.length===1&&r.rows[0].t.host.friends[0].weeks===0,'Ana is on her way to Šef sale: one friend brought, no weeks yet');
  // three friends who keep playing three weeks in a row
  const fr=[];for(const n of ['f1','f2','f3','f4'])fr.push(await S.addUser(n+'@example.com',n));
  for(const f of fr)await S.as(f,'select public.join_friend_table($1, $2::date)',[T1.ref,td]);
  await S.admin(`update yamb.invites set at = now() - interval '35 days' where invited_by = $1`,[ana]);
  const addGames=async(uid,daysAgo,n)=>{for(let k=0;k<n;k++)await S.admin(`insert into public.results (user_id, game_id, mode, rules, score, finished_at) values ($1, $2, 'cpu', '', 200, now() - make_interval(days => $3))`,[uid,'g'+Math.random().toString(36).slice(2,10),daysAgo]);};
  for(const f of fr.slice(0,2))for(const d of [28,21,14])await addGames(f,d,3);
  await addGames(fr[3],28,3);await addGames(fr[3],21,2);await addGames(fr[3],14,3);
  r=await S.admin(`select yamb.kept_weeks($1, now() - interval '35 days') as a, yamb.kept_weeks($2, now() - interval '35 days') as b`,[fr[0],fr[3]]);
  ok(r.rows[0].a===3&&r.rows[0].b===1,'weeks in a row are counted only with three games each: '+r.rows[0].a+' and '+r.rows[0].b);
  await S.as(fr[1],'select public.sync_up(null, null, $1::jsonb)',['[]']);
  r=await S.as(ana,'select public.my_state() as s');ok(r.rows[0].s.host===false,'two friends who kept playing are not yet enough');
  for(const d of [28,21,14])await addGames(fr[2],d,3);
  await S.as(fr[2],'select public.sync_up(null, null, $1::jsonb)',['[]']);
  r=await S.as(ana,'select public.my_state() as s');ok(r.rows[0].s.host===true,'the third friend\'s games make Ana Šef sale');
  r=await S.as(ivo,'select public.friend_table_board($1::uuid, $2::date) as b',[T1.id,td]);
  ok(r.rows[0].b.seats.filter(x=>x.host).length===1,'the table shows her badge to the others');
  r=await S.as(ivo,'select public.my_state() as s');ok(r.rows[0].s.host===false,'Ivo has not earned it');
  // getting up, handing over, clearing away; at most five tables each
  r=await S.as(ana,'select public.leave_friend_table($1::uuid, $2::date) as t',[T1.id,td]);ok(r.rows[0].t.tables.length===0,'Ana gets up from her table');
  r=await S.admin('select owner from yamb.friend_tables where id = $1',[T1.id]);ok(r.rows[0].owner===ivo,'the oldest player left, Ivo, takes the table over');
  r=await S.as(ana,'select public.my_state() as s');ok(r.rows[0].s.host===true,'the badge stays once earned');
  for(let k=0;k<5;k++)await S.as(lea,'select public.make_friend_table($1, $2::date)',['Stol '+k,td]);
  ok(await fail(lea,'select public.make_friend_table($1, $2::date)',['Stol 6',td],/YC_TOOMANY/),'a sixth table is one too many');
  ok(await fail(lea,'select public.make_friend_table($1, $2::date)',['   ',td],/YC_NAME|YC_TOOMANY/),'a table needs a name');
  r=await S.as(lea,'select public.my_friend_tables($1::date) as t',[td]);
  for(const x of r.rows[0].t.tables)await S.as(lea,'select public.leave_friend_table($1::uuid, $2::date)',[x.id,td]);
  r=await S.admin(`select count(*)::int as n from yamb.friend_tables where name like 'Stol %'`);ok(r.rows[0].n===0,'an empty table is cleared away');
  // a player who deletes the account leaves every table and the invite trail
  await S.as(mia,'select public.delete_my_account()');
  r=await S.admin('select (select count(*) from yamb.friend_seats where user_id=$1)::int as s, (select count(*) from yamb.invites where user_id=$1 or invited_by=$1)::int as i',[mia]);
  ok(r.rows[0].s===0&&r.rows[0].i===0,'deleting the account takes the seats and invites with it');
  // gift links
  await S.admin(`insert into yamb.gift_codes (code, why, uses_left, until) values ('TEST-GIFT-1', 'tester', 2, current_date + 30), ('OLD-GIFT-1', 'tester', 5, current_date - 1)`);
  const g1=await S.addUser('g1@example.com','G1'),g2=await S.addUser('g2@example.com','G2'),g3=await S.addUser('g3@example.com','G3');
  ok(await fail(null,'select public.redeem_gift($1)',['TEST-GIFT-1'],/permission denied|YC_SIGNIN/),'a visitor cannot take a gift');
  r=await S.as(g1,'select public.redeem_gift($1) as p',[' test-gift-1 ']);ok(r.rows[0].p.plus===true&&r.rows[0].p.gift===true,'a gift link gives Plus');
  r=await S.as(g1,'select public.redeem_gift($1) as p',['TEST-GIFT-1']);ok(r.rows[0].p.had===true,'opening it again uses nothing up');
  await S.as(g2,'select public.redeem_gift($1)',['TEST-GIFT-1']);
  ok(await fail(g3,'select public.redeem_gift($1)',['TEST-GIFT-1'],/YC_GIFT/),'a code runs out after its uses');
  ok(await fail(g3,'select public.redeem_gift($1)',['OLD-GIFT-1'],/YC_GIFT/),'an expired code gives nothing');
  ok(await fail(g3,'select public.redeem_gift($1)',['NO-SUCH-CODE'],/YC_GIFT/),'nor does a made-up one');
  await denied('gift codes cannot be read',g3,'select * from yamb.gift_codes');
  // a gift that starts later (testers: the free game first, Plus from the third week)
  await S.admin(`insert into yamb.gift_codes (code, why, uses_left, until, starts) values ('LATER-GIFT', 'tester', 5, current_date + 60, current_date + 14)`);
  r=await S.as(g3,'select public.redeem_gift($1) as p',['LATER-GIFT']);
  ok(r.rows[0].p.plus===false&&r.rows[0].p.gift===true&&!!r.rows[0].p.from,'a later gift: a tester now, Plus not yet');
  r=await S.admin('select yamb.has_plus($1) as h',[g3]);ok(r.rows[0].h===false,'the Professor stays locked until then');
  r=await S.as(g3,'select public.redeem_gift($1) as p',['LATER-GIFT']);ok(r.rows[0].p.had===true,'opening it again uses nothing up');
  r=await S.admin(`select uses_left from yamb.gift_codes where code = 'LATER-GIFT'`);ok(r.rows[0].uses_left===4,'one use taken');
  await S.admin(`update yamb.plus_gifts set starts = current_date where user_id = $1`,[g3]);
  r=await S.as(g3,'select public.my_plus() as p');ok(r.rows[0].p.plus===true&&r.rows[0].p.gift===true,'on its day the Plus switches on');
  }
  // ---- 12. duels kept here, so the challenger hears the result
  {
  const fail=async(uid,sql,params,re)=>{let e=null;try{await S.as(uid,sql,params);}catch(x){e=x.message;}return !!(e&&re.test(e));};
  const cha=await S.addUser('cha@example.com','Cha'),fr=await S.addUser('fr@example.com','Fr');
  ok(await fail(null,'select public.duel_post($1,$2,$3)',['abcdefgh2345',200,'x'],/permission denied|YC_SIGNIN/),'a visitor cannot keep a duel');
  ok(await fail(cha,'select public.duel_post($1,$2,$3)',['bad id!',200,'x'],/YC_DUEL/),'a duel id is checked');
  r=await S.as(cha,'select public.duel_post($1,$2,$3) as r',['abcdefgh2345',231,'f']);ok(r.rows[0].r.kept===true,'the challenger keeps a duel');
  r=await S.as(fr,'select public.duel_post($1,$2,$3) as r',['abcdefgh2345',999,'f']);ok(r.rows[0].r.kept===false,'nobody else can take it over');
  r=await S.as(null,'select public.duel_answer($1,$2,$3,$4) as r',['abcdefgh2345','devicecode77','Ana <b>',245]);ok(r.rows[0].r.kept===true,'a signed-out friend answers');
  r=await S.as(null,'select public.duel_answer($1,$2,$3,$4) as r',['abcdefgh2345','devicecode77','Ana',300]);ok(r.rows[0].r.had===true,'the same device counts once');
  r=await S.as(fr,'select public.duel_answer($1,$2,$3,$4) as r',['abcdefgh2345',null,'Fran',210]);ok(r.rows[0].r.kept===true,'a signed-in friend answers');
  r=await S.as(cha,'select public.duel_answer($1,$2,$3,$4) as r',['abcdefgh2345','x','Me',500]);ok(r.rows[0].r.own===true,'the challenger cannot answer their own duel');
  r=await S.as(null,'select public.duel_answer($1,$2,$3,$4) as r',['zzzzzzzzzzzz','devicecode77','Ana',1]);ok(r.rows[0].r.kept===false,'an unknown duel keeps nothing');
  ok(await fail(null,'select public.duel_answer($1,$2,$3,$4)',['abcdefgh2345','no',null,1],/YC_DUEL/),'a signed-out answer needs a device code');
  r=await S.as(cha,'select public.my_duels() as d');const dd=r.rows[0].d;
  ok(dd.length===1&&dd[0].score===231&&dd[0].answers.length===2&&dd[0].answers[0].name==='Ana b'&&dd[0].answers[0].score===245&&dd[0].answers[0].seen===false,'the challenger sees who played it');
  r=await S.as(fr,'select public.my_duels() as d');ok(r.rows[0].d.length===0,'a friend does not see it among their own');
  r=await S.as(cha,'select public.duels_seen(null) as s');ok(r.rows[0].s.seen===2,'looked at');
  r=await S.as(cha,'select public.my_duels() as d');ok(r.rows[0].d[0].answers.every(a=>a.seen),'and marked so');
  await denied('duels cannot be read directly',fr,'select * from yamb.duels');
  await denied('nor their answers',null,'select * from yamb.duel_answers');
  for(let k=0;k<29;k++)await S.as(null,'select public.duel_answer($1,$2,$3,$4)',['abcdefgh2345','devicecode'+String(k).padStart(3,'0'),'P'+k,k]);
  r=await S.as(null,'select public.duel_answer($1,$2,$3,$4) as r',['abcdefgh2345','devicecode999','Late',1]);ok(r.rows[0].r.full===true,'a duel takes up to 30 answers');
  // ---- 13. notifications
  const sub=(e,x)=>JSON.stringify(Object.assign({endpoint:'https://push.example.com/send/'+e,p256dh:'B'+'a'.repeat(86),auth:'q'.repeat(22),lang:'hr',tz:'Europe/Zagreb',daily_at:null,duels:true},x||{}));
  ok(await fail(null,'select public.push_save($1::jsonb)',[sub('v1')],/permission denied|YC_SIGNIN/),'a visitor cannot switch notifications on');
  ok(await fail(cha,'select public.push_save($1::jsonb)',[JSON.stringify({endpoint:'http://evil',p256dh:'x',auth:'y'})],/check|violat/i),'a bad subscription is refused');
  r=await S.admin(`select extract(hour from now() at time zone 'Europe/Zagreb')::int as h`);const hr=r.rows[0].h;
  r=await S.as(cha,'select public.push_save($1::jsonb) as r',[sub('cha1',{daily_at:(hr+1)%24,tz:'Not/AZone'})]);ok(r.rows[0].r.ok===true,'the challenger switches on, reminder in an hour');
  r=await S.admin(`select tz from yamb.push_subs where endpoint like '%cha1'`);ok(r.rows[0].tz==='UTC','an unknown time zone becomes UTC');
  await S.as(cha,'select public.push_save($1::jsonb)',[sub('cha1',{daily_at:(hr+1)%24})]);
  const ag=await S.addUser('ag@example.com','Ag'),pl=await S.addUser('pl@example.com','Pl'),st=await S.addUser('st@example.com','St');
  await S.as(ag,'select public.push_save($1::jsonb)',[sub('ag1',{daily_at:hr,duels:false,lang:'en'})]);
  // a reminder hour that already passed today waits for tomorrow; switching it to this very hour does not send today either
  r=await S.admin(`select last_daily from yamb.push_subs where endpoint like '%ag1'`);ok(r.rows[0].last_daily!==null,'a reminder hour already reached today starts tomorrow');
  await S.admin(`update yamb.push_subs set last_daily = null where endpoint like '%ag1'`);
  await S.as(pl,'select public.push_save($1::jsonb)',[sub('pl1',{daily_at:hr})]);await S.admin(`update yamb.push_subs set last_daily = null where endpoint like '%pl1'`);
  const today=(await S.admin(`select (now() at time zone 'Europe/Zagreb')::date::text as d`)).rows[0].d;
  await S.admin(`insert into public.daily_scores (day, user_id, score, moves) values ($1::date, $2, 200, '[]')`,[today,pl]);
  await S.as(st,'select public.push_save($1::jsonb)',[sub('st1',{daily_at:hr})]);await S.admin(`update yamb.push_subs set last_daily = null where endpoint like '%st1'`);
  for(const k of [1,2,3])await S.admin(`insert into public.daily_scores (day, user_id, score, moves) values ($1::date - $2::int, $3, 200, '[]')`,[today,k,st]);
  await S.as(fr,'select public.duel_answer($1,$2,$3,$4)',['abcdefgh2345',null,'Fran',210]);
  await S.as(null,'select public.duel_post($1,$2,$3)',['abcdefgh2345',1,'f']).catch(()=>{});
  await S.as(cha,'select public.duel_post($1,$2,$3)',['qqqqqqqq2345',150,'f']);
  await S.as(null,'select public.duel_answer($1,$2,$3,$4)',['qqqqqqqq2345','devicecode77','Ana',245]);
  await denied('players cannot list what is due',cha,'select public.push_due()');
  r=await S.admin('select yamb.push_has_work() as w');ok(r.rows[0].w===true,'the minute check sees work');
  await S.admin('set role service_role');r=await S.admin('select public.push_due() as d');await S.admin('reset role');
  const due=r.rows[0].d,kinds=due.map(x=>x.kind+':'+x.endpoint.split('/').pop()).sort();
  ok(JSON.stringify(kinds)===JSON.stringify(['daily:ag1','daily:st1','duel:cha1']),'due now: the reminders whose hour it is (not who already played) and the new duel ('+kinds.join(', ')+')');
  ok(due.find(x=>x.kind==='daily'&&x.endpoint.endsWith('st1')).streak===3,'the reminder knows the streak');
  const dl=due.find(x=>x.kind==='duel');ok(dl.name==='Ana'&&dl.score===245&&dl.mine===150&&dl.lang==='hr'&&dl.n===31,'one duel message: the newest answer, and how many came ('+dl.n+')');
  r=await S.admin('select yamb.push_has_work() as w');ok(r.rows[0].w===false,'handed over once: nothing left');
  await S.admin('set role service_role');r=await S.admin('select public.push_due() as d');await S.admin('reset role');ok(r.rows[0].d.length===0,'and nothing goes twice');
  // a test message, a dead address, switching off
  await S.as(cha,'select public.push_save($1::jsonb)',[sub('cha1',{daily_at:(hr+1)%24,test:true})]);
  await S.admin('set role service_role');r=await S.admin('select public.push_due() as d');
  ok(r.rows[0].d.length===1&&r.rows[0].d[0].kind==='test','a test message goes on request');
  r=await S.admin(`select public.push_result($1::jsonb) as r`,[JSON.stringify({gone:['https://push.example.com/send/ag1'],failed:['https://push.example.com/send/st1']})]);await S.admin('reset role');
  ok(r.rows[0].r.dropped===1,'an address that is gone is dropped');
  r=await S.as(ag,'select public.push_mine($1) as m',['https://push.example.com/send/ag1']);ok(r.rows[0].m===null,'so that device shows notifications as off');
  r=await S.as(cha,'select public.push_mine($1) as m',['https://push.example.com/send/cha1']);ok(r.rows[0].m.daily_at===(hr+1)%24&&r.rows[0].m.duels===true,'a device reads its own settings');
  r=await S.as(fr,'select public.push_mine($1) as m',['https://push.example.com/send/cha1']);ok(r.rows[0].m===null,'but not another account\'s');
  // a player joins a game on several phones while the host's phone is away (v12.3)
  ok(await fail(null,'select public.online_wait($1)',['ABCDE'],/permission denied|YC_SIGNIN/),'a signed-out host notes no game');
  r=await S.as(cha,'select public.online_wait($1) as r',['abcde']);ok(r.rows[0].r.ok===true,'the host notes the game it waits in');
  r=await S.as(null,'select public.online_joined($1,$2) as r',['ZZZZZ','Ana']);ok(r.rows[0].r.kick===false,'an unknown code sends nothing');
  r=await S.as(null,'select public.online_joined($1,$2) as r',['ABCDE','  Ana Marija Horvat-Kovačević ']);ok(r.rows[0].r.kick===true,'a signed-out phone joins: there is a message to send');
  r=await S.as(null,'select public.online_joined($1,$2) as r',['ABCDE','Ivo']);ok(r.rows[0].r.kick===false,'only the first one counts');
  r=await S.admin('select yamb.push_has_work() as w');ok(r.rows[0].w===true,'the minute check sees it');
  await S.admin('set role service_role');r=await S.admin('select public.push_due() as d');await S.admin('reset role');
  const jn=r.rows[0].d.filter(x=>x.kind==='join');
  ok(jn.length===1&&jn[0].code==='ABCDE'&&jn[0].name==='Ana Marija Horva'&&jn[0].endpoint.endsWith('cha1'),'one message to the host\'s device, with the code and the name ('+JSON.stringify(jn.map(x=>[x.code,x.name]))+')');
  await S.admin('set role service_role');r=await S.admin('select public.push_due() as d');await S.admin('reset role');ok(!r.rows[0].d.some(x=>x.kind==='join'),'and only once');
  r=await S.as(fr,'select public.online_wait($1) as r',['ABCDE']);
  r=await S.admin(`select owner from yamb.waiting_games where code='ABCDE'`);ok(r.rows[0].owner===cha,'another account cannot take over a fresh game\'s code');
  await S.as(cha,'select public.online_wait($1)',['QWERT']);await S.admin(`update yamb.waiting_games set created_at = now() - interval '4 hours' where code='QWERT'`);
  r=await S.as(null,'select public.online_joined($1,$2) as r',['QWERT','Late']);ok(r.rows[0].r.kick===false,'a game noted hours ago sends nothing');
  await denied('waiting games cannot be read directly',null,'select * from yamb.waiting_games');
  for(let k=2;k<=7;k++)await S.as(cha,'select public.push_save($1::jsonb)',[sub('cha'+k)]);
  r=await S.admin('select count(*)::int as n from yamb.push_subs where user_id = $1',[cha]);ok(r.rows[0].n===5,'five devices an account at most');
  await S.as(cha,'select public.push_drop($1)',['https://push.example.com/send/cha7']);
  r=await S.admin('select count(*)::int as n from yamb.push_subs where user_id = $1',[cha]);ok(r.rows[0].n===4,'switching off on a device');
  await denied('subscriptions cannot be read directly',cha,'select * from yamb.push_subs');
  await S.as(cha,'select public.delete_my_account()');
  r=await S.admin('select (select count(*) from yamb.push_subs where user_id=$1)::int as p, (select count(*) from yamb.duels where owner=$1)::int as d',[cha]);
  ok(r.rows[0].p===0&&r.rows[0].d===0,'deleting the account takes duels and notifications with it');
  }
  // ---- 14. errors from players' phones
  {
  await S.as(null,'select public.log_error($1::jsonb)',[JSON.stringify({kind:'error',msg:'x is undefined',src:'/app.js:10:5',ver:'v12.0',dev:'Android · Chrome',device:'devA'})]);
  await S.as(null,'select public.log_error($1::jsonb)',[JSON.stringify({kind:'error',msg:'x is undefined',src:'/app.js:10:5',ver:'v12.0',dev:'iPhone · Safari',device:'devB'})]);
  await S.as(null,'select public.log_error($1::jsonb)',[JSON.stringify({kind:'net',msg:'guest could not reach the host in 12 s',device:'devA'})]);
  await S.as(null,'select public.log_error($1::jsonb)',[JSON.stringify({kind:'evil',msg:'y'.repeat(900),device:'devC'})]);
  let r=await S.admin(`select kind, char_length(msg) as n from yamb.errors where device = 'devC'`);
  ok(r.rows[0].kind==='error'&&r.rows[0].n===300,'an unknown kind becomes error, a long message is trimmed');
  for(let k=0;k<60;k++)await S.as(null,'select public.log_error($1::jsonb)',[JSON.stringify({msg:'spam '+k,device:'devS'})]);
  r=await S.admin(`select count(*)::int as n from yamb.errors where device = 'devS'`);ok(r.rows[0].n===50,'one phone sends at most 50 a day');
  await denied('players cannot read the errors',null,'select * from yamb.errors');
  const adm=await S.addUser('erradm@example.com','Adm');
  let failed=false;try{await S.as(adm,'select public.errors_list(50)');}catch(e){failed=/YC_ADMIN/.test(e.message);}ok(failed,'the list is for the owner only');
  await S.admin('insert into yamb.admins (user_id) values ($1)',[adm]);
  r=await S.as(adm,'select public.errors_list(100) as l');const l=r.rows[0].l,u=l.find(x=>x.msg==='x is undefined');
  ok(u&&u.n===2&&u.phones===2&&u.ver==='v12.0','the same error from two phones is one line ('+(u&&u.n)+' times, '+(u&&u.phones)+' phones)');
  ok(l.some(x=>x.kind==='net'),'connection failures are listed too');
  // v15.22: the same loss in the background and on screen are two entries, each with its own mark
  for(const [src,dev] of [['host opening','devG'],['host opening bg','devH'],['guest connected bg','devI']])await S.as(null,'select public.log_error($1::jsonb)',[JSON.stringify({kind:'net',msg:'relay channel_error: transport failure',src,device:dev})]);
  await S.as(null,'select public.log_error($1::jsonb)',[JSON.stringify({kind:'net',msg:'relay still down after 30 s',src:'host opening bg',device:'devG'})]);
  {const L=async()=>(await S.as(adm,'select public.errors_list(100) as l')).rows[0].l.filter(x=>/^relay/.test(x.msg));
    let l=await L();const on=l.find(x=>/transport/.test(x.msg)&&!x.bg),bg=l.find(x=>x.bg);
    ok(l.length===3&&on.n===1&&on.src==='host opening'&&bg.n===2&&bg.phones===2&&on.key!==bg.key&&!l.find(x=>/still down/.test(x.msg)).bg,'a loss in the background is listed apart from the same one on screen');
    await S.as(adm,'select public.numbers_done($1,true)',[bg.key]);l=await L();ok(l.find(x=>x.key===bg.key).done&&!l.find(x=>x.key===on.key).done,'marking one does not mark the other');}
  const isDone=async()=>(await S.as(adm,'select public.errors_list(100) as l')).rows[0].l.find(x=>x.msg==='x is undefined').done;
  ok(u.done===false&&/^e:[0-9a-f]{32}$/.test(u.key),'an error starts open');
  await S.as(adm,'select public.numbers_done($1,true)',[u.key]);ok(await isDone()===true,'marked done, it goes to the archive');
  await S.admin(`insert into yamb.errors (kind,msg,at) values ('error','x is undefined',now()+interval '1 minute')`);ok(await isDone()===false,'the same error again opens it again');
  const other=await S.addUser('nodone@example.com','No');let no=false;try{await S.as(other,'select public.numbers_done($1,true)',[u.key]);}catch(e){no=/YC_ADMIN/.test(e.message);}ok(no,'only the owner marks things done');
  no=false;try{await S.as(adm,'select public.numbers_done($1,true)',['nonsense']);}catch(e){no=/YC_BAD/.test(e.message);}ok(no,'an odd key is refused');
  }
  // ---- 11. feedback from players, read only on the Numbers page
  {
  const fail=async(uid,sql,params,re)=>{let e=null;try{await S.as(uid,sql,params);}catch(x){e=x.message;}return !!(e&&re.test(e));};
  const u=await S.addUser('fb@example.com','Fb');await S.as(u,'select public.save_profile($1, $2)',['Fran','r01']);
  r=await S.as(u,'select public.send_feedback($1::jsonb) as r',[JSON.stringify({kind:'bug',stars:4,body:'  The dice froze on my phone  ',version:'v11.6',lang:'hr',device:'iPhone · Safari',screen:'390x844'})]);
  ok(r.rows[0].r.ok===true,'a signed-in player sends feedback');
  await S.as(null,'select public.send_feedback($1::jsonb)',[JSON.stringify({kind:'nonsense',stars:9,body:'Lovely game'})]);
  ok(await fail(null,'select public.send_feedback($1::jsonb)',[JSON.stringify({body:'   '})],/YC_EMPTY/),'an empty message is refused');
  r=await S.admin('select kind, stars, body, user_id from yamb.feedback order by id');
  ok(r.rows.length===2&&r.rows[0].body==='The dice froze on my phone'&&r.rows[0].stars===4&&r.rows[1].kind==='other'&&r.rows[1].stars===null&&r.rows[1].user_id===null,'kinds and stars are checked; signed-out feedback has no account');
  await denied('players cannot read feedback',u,'select * from yamb.feedback');
  ok(await fail(u,'select public.feedback_list(50)',[],/YC_ADMIN/),'only admins can list it');
  await S.admin('insert into yamb.admins (user_id) values ($1) on conflict do nothing',[u]);
  r=await S.as(u,'select public.feedback_list(50) as l');
  ok(r.rows[0].l.length===2&&r.rows[0].l[0].body==='Lovely game'&&r.rows[0].l[1].name==='Fran'&&!('user_id' in r.rows[0].l[0]),'an admin reads it newest first, with names but no account ids');
  {const f=r.rows[0].l[1],get=async()=>(await S.as(u,'select public.feedback_list(50) as l')).rows[0].l[1].done;
    await S.as(u,'select public.numbers_done($1,true)',[f.key]);const a=await get();await S.as(u,'select public.numbers_done($1,false)',[f.key]);ok(f.done===false&&a===true&&await get()===false,'a message is marked done and put back');}
  for(let k=0;k<19;k++)await S.as(u,'select public.send_feedback($1::jsonb)',[JSON.stringify({body:'again '+k})]);
  ok(await fail(u,'select public.send_feedback($1::jsonb)',[JSON.stringify({body:'one too many'})],/YC_LIMIT/),'twenty a day from one account is the limit');
  await S.admin('delete from yamb.admins where user_id = $1',[u]);
  }

  // ---- 15. friends, who is in the café now, invites to a game (v12.5)
  {
  const fail=async(uid,sql,params,re)=>{let e=null;try{await S.as(uid,sql,params);}catch(x){e=x.message;}return !!(e&&re.test(e));};
  const st=async u=>(await S.as(u,'select public.friends_state(true) as s')).rows[0].s;
  const lu=await S.addUser('lu@example.com','Lu'),ma=await S.addUser('ma@example.com','Ma'),ze=await S.addUser('ze@example.com','Ze'),ko=await S.addUser('ko@example.com','Ko');
  for(const [u,n] of [[lu,'Luka'],[ma,'Marta'],[ze,'Zeko'],[ko,'Kosta']])await S.as(u,'select public.save_profile($1, $2)',[n,'r03']);
  ok(await fail(null,'select public.friends_state(true)',[],/permission denied|YC_SIGNIN/),'a visitor has no friends page');
  let s=await st(lu);const LU=s.ref;
  ok(/^[A-HJ-NP-Z2-9]{6}$/.test(LU)&&s.friends.length===0&&s.asks.length===0,'Luka gets a friend code of his own and no friends yet');
  ok((await st(lu)).ref===LU,'and keeps the same code');
  let r=await S.as(null,'select public.friend_peek($1) as p',[LU.toLowerCase()]);
  ok(r.rows[0].p&&r.rows[0].p.name==='Luka'&&!('id' in r.rows[0].p)&&!('user_id' in r.rows[0].p),'his link shows his name to anyone, no account id');
  r=await S.as(null,'select public.friend_peek($1) as p',['ZZZZZZ']);ok(r.rows[0].p===null,'a wrong code shows nothing');
  ok(await fail(null,'select public.friend_add($1)',[LU],/permission denied|YC_SIGNIN/),'a visitor cannot add');
  ok(await fail(lu,'select public.friend_add($1)',[LU],/YC_SELF/),'nor can you add yourself');
  r=await S.as(ma,'select public.friend_add($1) as s',[LU]);
  ok(r.rows[0].s.friends.length===1&&r.rows[0].s.friends[0].name==='Luka'&&r.rows[0].s.added===LU,'Marta opens Luka\'s link and says yes: friends at once');
  s=await st(lu);ok(s.friends.length===1&&s.friends[0].name==='Marta'&&s.friends[0].here===true,'Luka sees Marta, in the café now');
  ok(!JSON.stringify(s).includes(ma),'no account ids anywhere on the friends page');
  await S.admin(`update yamb.here set at = now() - interval '10 minutes' where user_id = $1`,[ma]);
  s=(await S.as(lu,'select public.friends_state(false) as s')).rows[0].s;ok(s.friends[0].here===false&&s.friends[0].seen,'ten minutes later she is not here, with the time she was');
  await S.as(ma,'select public.friend_add($1)',[LU]);r=await S.admin('select count(*)::int as n from yamb.friends');ok(r.rows[0].n===2,'adding twice changes nothing');
  // suggestions from a friends' table; asking and answering
  const td2='2026-12-04';
  const t=(await S.as(lu,'select public.make_friend_table($1, $2::date) as t',['Stol',td2])).rows[0].t.tables[0];
  await S.as(ze,'select public.join_friend_table($1, $2::date)',[t.ref,td2]);await S.as(ma,'select public.join_friend_table($1, $2::date)',[t.ref,td2]);
  s=await st(lu);ok(s.suggest.length===1&&s.suggest[0].name==='Zeko','Zeko from Luka\'s table is suggested; Marta is already a friend');
  const ZE=s.suggest[0].ref;
  ok(await fail(ko,'select public.friend_ask($1)',[LU],/YC_NOFRIEND/),'Kosta, at no table with Luka, cannot ask him');
  await S.as(lu,'select public.friend_ask($1)',[ZE]);
  s=await st(lu);ok(s.asked.includes(ZE)&&s.suggest.length===0,'Luka asks Zeko: shown as asked, no longer suggested');
  s=await st(ze);ok(s.asks.length===1&&s.asks[0].ref===LU,'Zeko sees the question');
  await S.as(ze,'select public.friend_answer($1, false)',[LU]);s=await st(ze);ok(s.asks.length===0&&s.friends.length===0,'a no clears it');
  await S.as(lu,'select public.friend_ask($1)',[ZE]);await S.as(ze,'select public.friend_answer($1, true)',[LU]);
  s=await st(ze);ok(s.friends.length===1&&s.friends[0].ref===LU,'asked again, a yes makes them friends');
  // invites to a game
  ok(await fail(lu,'select public.game_invite($1,$2,$3)',[(await st(ko)).ref,'ABCDE','Brzi'],/YC_NOFRIEND/),'only friends can be invited');
  const MA=(await st(ma)).ref;
  r=await S.as(lu,'select public.game_invite($1,$2,$3) as r',[MA,'abcde','Brzi · 1 stupac']);ok(r.rows[0].r.ok===true,'Luka invites Marta to his waiting game');
  r=await S.as(lu,'select public.game_invite($1,$2,$3) as r',[MA,'ABCDE','Brzi']);ok(r.rows[0].r.again===true,'once a game per friend');
  s=await st(ma);ok(s.invites.length===1&&s.invites[0].code==='ABCDE'&&s.invites[0].name==='Luka'&&s.invites[0].rules==='Brzi · 1 stupac','Marta\'s open game shows the invite, with the rules');
  const sub=e=>JSON.stringify({endpoint:'https://push.example.com/send/'+e,p256dh:'B'+'a'.repeat(86),auth:'q'.repeat(22),lang:'hr',tz:'Europe/Zagreb',daily_at:null,duels:true});
  await S.as(ma,'select public.push_save($1::jsonb)',[sub('ma1')]);
  r=await S.admin('select yamb.push_has_work() as w');ok(r.rows[0].w===true,'the minute check sees the invite');
  await S.admin('set role service_role');r=await S.admin('select public.push_due() as d');await S.admin('reset role');
  const iv=r.rows[0].d.filter(x=>x.kind==='invite');
  ok(iv.length===1&&iv[0].code==='ABCDE'&&iv[0].name==='Luka'&&iv[0].endpoint.endsWith('ma1'),'one notification to Marta\'s device, with who calls and the code');
  await S.admin('set role service_role');r=await S.admin('select public.push_due() as d');await S.admin('reset role');ok(!r.rows[0].d.some(x=>x.kind==='invite'),'and only once');
  ok(await fail(ze,'select public.invite_answer($1,$2)',[s.invites[0].id,'maybe'],/YC_ANSWER/),'only the three fixed answers');
  await S.as(ze,'select public.invite_answer($1,$2)',[s.invites[0].id,'yes']);
  r=await S.admin('select answer from yamb.game_invites where id = $1',[s.invites[0].id]);ok(r.rows[0].answer===null,'nobody else can answer Marta\'s invite');
  await S.as(ma,'select public.invite_answer($1,$2)',[s.invites[0].id,'later']);
  s=await st(lu);ok(s.answers.length===1&&s.answers[0].answer==='later'&&s.answers[0].name==='Marta'&&s.answers[0].code==='ABCDE','Luka\'s game hears "in ten minutes" from Marta');
  s=await st(lu);ok(s.answers.length===0,'once');
  s=await st(ma);ok(s.invites.length===0,'the answered invite is gone from Marta\'s game');
  await S.as(lu,'select public.game_invite($1,$2,$3)',[MA,'QQQQQ','']);await S.admin(`update yamb.game_invites set at = now() - interval '20 minutes' where code = 'QQQQQ'`);
  s=await st(ma);ok(s.invites.length===0,'an invite older than 15 minutes is not shown');
  await S.admin('set role service_role');r=await S.admin('select public.push_due() as d');await S.admin('reset role');ok(!r.rows[0].d.some(x=>x.kind==='invite'),'nor sent');
  // v12.6 invites to a duel, to today's Daily, to a friends' table
  const inv=(u,k,c,x,l)=>S.as(u,'select public.friend_invite($1,$2,$3,$4,$5) as r',[MA,k,c,x,l]).then(r=>r.rows[0].r);
  ok((await inv(lu,'duel','','abcdefghjkmn.quick.231.c.THVrYQ','231')).ok,'Luka sends Marta his duel');
  ok((await inv(lu,'duel','','abcdefghjkmn.quick.231.c.THVrYQ','231')).again,'once');
  ok(await fail(lu,'select public.friend_invite($1,$2,$3,$4,$5)',[MA,'duel','','<script>','1'],/YC_CODE/),'a duel code is only letters, digits and dots');
  ok(await fail(lu,'select public.friend_invite($1,$2,$3,$4,$5)',[MA,'daily','','2026-12-03',''],/YC_NODAILY/),'no Daily invite without a checked score that day');
  await S.admin(`insert into public.daily_scores (day, user_id, score, moves) values ('2026-12-03',$1,247,'[]')`,[lu]);
  await inv(lu,'daily','','2026-12-03','999');
  r=await S.admin(`select rules from yamb.game_invites where kind='daily'`);ok(r.rows[0].rules==='247','the Daily invite carries his real score, not what the phone said');
  ok(await fail(lu,'select public.friend_invite($1,$2,$3,$4,$5)',[MA,'table','',t.id,''],/YC_SEATED/),'Marta is already at that table');
  ok(await fail(ko,'select public.friend_invite($1,$2,$3,$4,$5)',[LU,'table','',t.id,''],/YC_NOFRIEND/),'only friends');
  const t3=(await S.as(lu,'select public.make_friend_table($1, $2::date) as t',['Drugi',td2])).rows[0].t;const t3id=t3.made;
  await inv(lu,'table','',t3id,'x');
  r=await S.admin(`select extra, rules from yamb.game_invites where kind='table'`);
  const myref=(await S.admin('select ref from yamb.friend_seats where table_id=$1 and user_id=$2',[t3id,lu])).rows[0].ref;
  ok(r.rows[0].extra===myref&&r.rows[0].rules==='Drugi','the table invite carries Luka\'s code for it and its name');
  s=await st(ma);const kinds=s.invites.map(x=>x.kind).sort().join(',');
  ok(kinds==='daily,duel,table','Marta sees all three ('+kinds+')');
  await S.admin(`update yamb.game_invites set at = now() - interval '5 hours' where kind <> 'game'`);
  s=await st(ma);ok(s.invites.length===3,'still there five hours later');
  await S.admin('set role service_role');r=await S.admin('select public.push_due() as d');await S.admin('reset role');
  ok(!r.rows[0].d.some(x=>x.kind==='invite'),'but too old for a notification by then');
  await S.admin(`update yamb.game_invites set at = now(), pushed = false where kind <> 'game'`);
  await S.admin('set role service_role');r=await S.admin('select public.push_due() as d');await S.admin('reset role');
  const ik=r.rows[0].d.filter(x=>x.kind==='invite').map(x=>x.ikind+':'+(x.extra?'x':'')+':'+x.rules).sort().join(',');
  ok(ik==='daily:x:247,duel:x:231,table:x:Drugi','a fresh one goes out as a notification, each with what it needs ('+ik+')');
  const did=s.invites.find(x=>x.kind==='duel').id;await S.as(ma,'select public.invite_answer($1,$2)',[did,'yes']);
  s=await st(lu);ok(s.answers.length===0,'Luka gets no "coming" line for a duel');
  r=await S.as(lu,'select public.game_invite($1,$2,$3) as r',[MA,'WWWWW','Klasika']);ok(r.rows[0].r.ok,'phones on v12.5 still call friends to a game');
  // removing, closed tables, deleting the account
  await S.as(ma,'select public.friend_remove($1)',[LU]);
  s=await st(lu);ok(s.friends.every(f=>f.ref!==MA),'Marta removes Luka: gone on both sides');
  ok(await fail(lu,'select public.game_invite($1,$2,$3)',[MA,'ZZZZZ',''],/YC_NOFRIEND/),'and he can no longer invite her');
  for(const tb of ['friend_refs','friends','friend_asks','here','game_invites'])await denied(tb+' cannot be read directly',lu,'select * from yamb.'+tb);
  await S.as(ze,'select public.delete_my_account()');
  s=await st(lu);ok(s.friends.length===0,'a deleted account leaves no friend behind');
  }
  // ---- 4b. v12.8: the Daily's secret seed
  const sev=await S.addUser('sev@example.com','Sev');
  const tmrw=dayStr(new Date(Date.now()+864e5)),far=dayStr(new Date(Date.now()+3*864e5));
  r=await S.as(null,'select public.daily_seed($1::date) as s',[today]);
  ok(r.rows[0].s==='daily:'+today,'until the day after the paste, a day keeps its old dice (games already started still count)');
  r=await S.as(null,'select public.daily_seed($1::date) as s',[tmrw]).catch(e=>({err:e.message}));
  const tz14=(await S.admin("select (now() at time zone 'Pacific/Kiritimati')::date::text as d")).rows[0].d;
  ok(tz14>=tmrw?(r.rows&&/^daily:\d{4}-\d\d-\d\d:[0-9a-f]{16}$/.test(r.rows[0].s)):/YC_DAY/.test(r.err||''),'from then on a day has a secret seed ('+(r.rows?r.rows[0].s.slice(0,17)+'…':'not begun anywhere yet')+')');
  err=null;try{await S.as(sev,'select public.daily_seed($1::date)',[far]);}catch(e){err=e.message;}
  ok(err&&/YC_DAY/.test(err),'a day that has not begun anywhere in the world is not handed out');
  await denied('nobody can read the secret',sev,'select * from yamb.daily_secret');
  await denied('a visitor cannot read the secret',null,'select * from yamb.daily_secret');
  // move the switch to today, as it will be a day after the paste
  await S.admin("update yamb.daily_secret set since = (now() at time zone 'utc')::date");
  const sec=(await S.as(null,'select public.daily_seed($1::date) as s',[today])).rows[0].s;
  ok(sec!=='daily:'+today&&sec.startsWith('daily:'+today+':'),'today now has the secret seed');
  const leg=(await S.as(null,'select public.daily_seed($1::date) as s',[yest])).rows[0].s;
  ok(leg==='daily:'+yest,'the days before keep the old one');
  const pS=professorMoves(sec);
  await S.admin('delete from public.daily_scores where day = $1::date',[today]);
  r=await S.as(sev,'select public.submit_daily($1::date, $2::jsonb) as b',[today,JSON.stringify({v:2,moves:pS.moves})]);
  ok(r.rows[0].b.me.score===pS.total,'a game on the secret dice counts with the database\'s own replay ('+pS.total+')');
  const st4=(await S.as(sev,'select public.my_state() as s')).rows[0].s;
  const mine=st4.dailies.find(x=>x.day===today);
  ok(mine&&mine.seed===sec&&Array.isArray(mine.moves),'Sev\'s other phones get the seed with her moves, to show the same game');
  err=null;try{await S.as(ivo,'select public.submit_daily($1::date, $2::jsonb)',[today,JSON.stringify(professorMoves('daily:'+today).moves)]);}catch(e){err=e.message;}
  ok(err&&/YC_DAY/.test(err),'an older version (dice from the date alone) is refused for a secret day, not scored on other dice');
  r=await S.as(mia,'select public.submit_daily($1::date, $2::jsonb) as b',[yest,JSON.stringify(weak)]);
  ok(r.rows[0].b.me,'and still accepted for a day before the switch');
  await S.admin("update yamb.daily_secret set since = (now() at time zone 'utc')::date + 1");

  // ---- correspondence Jamb (v15): games with friends, one turn at a time
  {
  const fail=async(uid,sql,params,re)=>{let e=null;try{await S.as(uid,sql,params);}catch(x){e=x.message;}return !!(e&&re.test(e));};
  const ca=await S.addUser('ca@example.com','Ca'),cb=await S.addUser('cb@example.com','Cb'),cc=await S.addUser('cc@example.com','Cc'),cx=await S.addUser('cx@example.com','Cx');
  for(const [u,nm] of [[ca,'Ca'],[cb,'Cb'],[cc,'Cc']])await S.as(u,'select public.save_profile($1, $2)',[nm,null]);
  await S.admin('select yamb.make_friends($1,$2), yamb.make_friends($1,$3)',[ca,cb,cc]);
  const ref=async u=>(await S.admin('select yamb.friend_ref($1) as r',[u])).rows[0].r;
  const RB=await ref(cb),RC=await ref(cc),RX=await ref(cx);
  const quick=JSON.stringify(E.presetRules('quick'));
  ok(await fail(cx,'select public.corr_new($1,$2::jsonb)',[[RB],quick],/YC_NOFRIEND/),'a game only with friends');
  ok(await fail(ca,'select public.corr_new($1,$2::jsonb)',[[RB,RX],quick],/YC_NOFRIEND/),'not with a stranger among them');
  ok(await fail(ca,'select public.corr_new($1,$2::jsonb)',[[RB],JSON.stringify({cols:['free','nope']})],/YC_CORR/),'made-up columns are refused');
  ok(await fail(null,'select public.corr_new($1,$2::jsonb)',[[RB],quick],/permission denied|YC_SIGNIN/),'a visitor cannot start one');
  let r=await S.as(ca,'select public.corr_new($1,$2::jsonb) as g',[[RB,RC],quick]);
  let g=r.rows[0].g;const gid=g.id;
  ok(/^[a-z0-9]{10}$/.test(gid)&&g.me===0&&g.turn===0&&g.boxes===13&&g.players.length===3&&g.players[1].name==='Cb'&&g.status==='play','Ca starts a game with Cb and Cc and plays first');
  ok(await fail(cb,'select public.corr_move($1,$2,$3,$4,$5)',[gid,0,'free','jamb',50],/YC_CORRTURN/),'Cb cannot play on Ca\'s turn');
  ok(await fail(cx,'select public.corr_get($1)',[gid],/YC_NOGAME/),'someone else cannot look at it');
  ok(await fail(ca,'select public.corr_move($1,$2,$3,$4,$5)',[gid,0,'down','jamb',50],/YC_MOVES/),'a column the rules do not have is refused');
  r=await S.as(ca,'select public.corr_move($1,$2,$3,$4,$5) as g',[gid,0,'free','jamb',80]);g=r.rows[0].g;
  ok(g.n===1&&g.turn===1&&g.moves[0].v===80&&g.moves[0].s===0,'Ca writes 80 in Jamb and the turn goes to Cb');
  ok(await fail(cb,'select public.corr_move($1,$2,$3,$4,$5)',[gid,0,'free','1',3],/YC_CORRTURN/),'a phone that missed a move is refused');
  r=await S.as(cb,'select public.friends_state(false) as s');
  ok(r.rows[0].s.corr&&r.rows[0].s.corr.mine.includes(gid)&&r.rows[0].s.corr.news===1,'Cb\'s friends\' state says it\'s his turn, with one new move');
  await S.as(cb,'select public.corr_move($1,$2,$3,$4,$5)',[gid,1,'free','jamb',0]);
  r=await S.as(cc,'select public.corr_list() as l');
  ok(r.rows[0].l.length===1&&r.rows[0].l[0].turn===2&&r.rows[0].l[0].moves.length===2,'Cc sees the game in her list, her turn');
  // push: the new game for those invited, then the turn
  const sub=(id)=>JSON.stringify({endpoint:'https://push.example.com/send/'+id,p256dh:'B'+'A'.repeat(86),auth:'A'.repeat(22),lang:'en',tz:'Europe/Zagreb'});
  for(const [u,id] of [[ca,'ca1'],[cb,'cb1'],[cc,'cc1']])await S.as(u,'select public.push_save($1::jsonb)',[sub(id)]);
  await S.admin('set role service_role');r=await S.admin('select public.push_due() as d');await S.admin('reset role');
  let cd=r.rows[0].d.filter(x=>x.kind==='corr').map(x=>x.ck+':'+x.endpoint.split('/').pop()+':'+x.name).sort();
  ok(JSON.stringify(cd)===JSON.stringify(['new:cb1:Ca','turn:cc1:Cb']),'Cb hears of the new game, Cc that it\'s her turn after Cb\'s move ('+cd.join(', ')+')');
  await S.admin('set role service_role');r=await S.admin('select public.push_due() as d');await S.admin('reset role');
  ok(!r.rows[0].d.some(x=>x.kind==='corr'),'each message goes once');
  r=await S.as(cb,'select public.corr_new($1,$2::jsonb) as g',[[(await ref(ca))],quick]);const g3=r.rows[0].g.id;
  await S.admin('set role service_role');r=await S.admin('select public.push_due() as d');await S.admin('reset role');
  cd=r.rows[0].d.filter(x=>x.kind==='corr').map(x=>x.ck+':'+x.endpoint.split('/').pop()+':'+x.name).sort();
  ok(JSON.stringify(cd)===JSON.stringify(['new:ca1:Cb']),'a new game is told to those invited, from the one who started it ('+cd.join(', ')+')');
  await S.as(cb,'select public.corr_leave($1)',[g3]);
  // a reminder after a day without a move, once
  await S.admin(`update yamb.corr_games set moved_at = now() - interval '25 hours' where id = $1`,[gid]);
  await S.admin('set role service_role');r=await S.admin('select public.push_due() as d');await S.admin('reset role');
  cd=r.rows[0].d.filter(x=>x.kind==='corr').map(x=>x.ck+':'+x.endpoint.split('/').pop()+':'+x.status).sort();
  ok(JSON.stringify(cd)===JSON.stringify(['done:ca1:left','remind:cc1:play']),'after a day, a reminder to the one whose turn it is; Ca hears that Cb left the game Cb started ('+cd.join(', ')+')');
  await S.admin('set role service_role');r=await S.admin('select public.push_due() as d');await S.admin('reset role');
  ok(!r.rows[0].d.some(x=>x.kind==='corr'),'and only one');
  // Cc leaves on her turn: Ca is next; then Cb leaves too and the game ends
  await S.as(cc,'select public.corr_leave($1)',[gid]);
  r=await S.as(ca,'select public.corr_get($1) as g',[gid]);ok(r.rows[0].g.turn===0&&r.rows[0].g.status==='play'&&r.rows[0].g.players[2].left,'Cc gets up on her turn: Ca plays next');
  await S.as(cb,'select public.corr_leave($1)',[gid]);
  r=await S.as(ca,'select public.corr_get($1) as g',[gid]);ok(r.rows[0].g.status==='left','with Ca alone at the table, the game ends');
  // a whole game of two, to the end
  r=await S.as(ca,'select public.corr_new($1,$2::jsonb) as g',[[RB],quick]);const g2=r.rows[0].g.id;
  const rows=E.ROWS;let n=0;
  for(let k=0;k<13;k++)for(const u of [ca,cb]){r=await S.as(u,'select public.corr_move($1,$2,$3,$4,$5) as g',[g2,n,'free',rows[k],k]);n++;}
  g=r.rows[0].g;ok(g.status==='done'&&g.n===26,'26 moves later the game is finished');
  ok(await fail(ca,'select public.corr_move($1,$2,$3,$4,$5)',[g2,26,'free','1',1],/YC_CORRTURN/),'and takes no more moves');
  // v15.22: a game without some lower rows: fewer boxes, and the left-out row is refused
  const less=off=>JSON.stringify({...E.presetRules('quick'),off});
  ok(await fail(ca,'select public.corr_new($1,$2::jsonb)',[[RB],less(['kenta','triling','ful','poker','jamb'])],/YC_CORR/)&&await fail(ca,'select public.corr_new($1,$2::jsonb)',[[RB],less(['ful','ful'])],/YC_CORR/)&&await fail(ca,'select public.corr_new($1,$2::jsonb)',[[RB],less(['max'])],/YC_CORR/)&&await fail(ca,'select public.corr_new($1,$2::jsonb)',[[RB],less('ful')],/YC_CORR/),'all five rows out, one twice, an upper row or no list: refused');
  r=await S.as(ca,'select public.corr_new($1,$2::jsonb) as g',[[RB],less(['triling','poker'])]);const g4=r.rows[0].g;
  ok(g4.boxes===11&&await fail(ca,'select public.corr_move($1,$2,$3,$4,$5)',[g4.id,0,'free','triling',19],/YC_MOVES/),'two rows out: eleven boxes, and nothing goes in a left-out row');
  n=0;for(const k of E.rowsOf({off:['triling','poker']}))for(const u of [ca,cb]){r=await S.as(u,'select public.corr_move($1,$2,$3,$4,$5) as g',[g4.id,n,'free',k,5]);n++;}
  ok(r.rows[0].g.status==='done'&&n===22,'and it ends after eleven boxes each');
  await S.admin('delete from yamb.corr_seats where game_id=$1',[g4.id]);await S.admin('delete from yamb.corr_games where id=$1',[g4.id]);
  await S.admin(`update yamb.stats set n = n - 1, sum = sum - 2 where k = 'corr' and v = 'new'`);
  await S.admin(`update yamb.stats set n = n - 1 where k = 'corr' and v = 'done'`);
  // ten open games at most, a week without a move closes a game
  for(let k=0;k<10;k++)await S.as(ca,'select public.corr_new($1,$2::jsonb)',[[RC],quick]);
  ok(await fail(ca,'select public.corr_new($1,$2::jsonb)',[[RC],quick],/YC_CORRMAX/),'ten open games at most');
  ok(await fail(cb,'select public.corr_new($1,$2::jsonb)',[[(await ref(ca))],quick],/YC_CORRFULL/),'nor can a friend with ten games be asked to an eleventh');
  await S.admin(`update yamb.corr_games set moved_at = now() - interval '8 days' where status = 'play'`);
  r=await S.as(ca,'select public.corr_list() as l');
  ok(r.rows[0].l.every(x=>x.status!=='play'),'a week without a move: the games are closed');
  r=await S.admin(`select v, sum(n)::int as n, sum(sum)::int as sum from yamb.stats where k = 'corr' group by v`);
  const cv=v=>r.rows.find(x=>x.v===v)||{n:0,sum:0};
  ok(cv('new').n===13&&cv('new').sum===27&&cv('done').n===1&&cv('left').n===2&&cv('stale').n===10&&cv('stale').sum>=8,'the Numbers page counts games by post: started (with players), finished, left, closed (with days)');
  await denied('correspondence games cannot be read directly',ca,'select * from yamb.corr_games');
  await denied('nor their seats',ca,'select * from yamb.corr_seats');
  }
  // ---- v15.13: player cards, by relationship and the player's choice
  {
  const fail=async(uid,sql,params,re)=>{let e=null;try{await S.as(uid,sql,params);}catch(x){e=x.message;}return !!(e&&re.test(e));};
  const pa=await S.addUser('pa@example.com','Pa'),pb=await S.addUser('pb@example.com','Pb'),pc=await S.addUser('pc@example.com','Pc');
  for(const [u,n] of [[pa,'Pavo'],[pb,'Bruna'],[pc,'Cvita']])await S.as(u,'select public.save_profile($1, $2)',[n,'r02']);
  await S.admin(`insert into yamb.friends (a,b) values ($1,$2),($2,$1)`,[pa,pb]);
  const td=dayStr(new Date()),yd=dayStr(new Date(Date.now()-864e5));
  await S.admin(`insert into public.daily_scores (day,user_id,score,moves) values ($2::date,$1,210,'[]'),($3::date,$1,250,'[]')`,[pb,td,yd]);
  const at=new Date().toISOString();
  await S.admin(`insert into public.results (user_id,game_id,mode,rules,score,won,mine,players,finished_at) values
    ($1,'g-shared-1','online','quick',300,true,true,2,$3),($2,'g-shared-1','online','quick',250,false,true,2,$3),
    ($2,'g-own-1','cpu','classic',800,true,true,2,$3)`,[pa,pb,at]);
  await S.admin(`update public.profiles set extras='{"st":{"first":"2026-12-01","jamb":"2026-12-05","night":"2026-12-03","g10":"2026-12-02"}}' where id=$1`,[pb]);
  const key=(await S.admin('select yamb.card_key($1) as k',[pb])).rows[0].k;
  r=await S.as(null,'select public.daily_board($1::date) as b',[td]);
  ok(r.rows[0].b.top.some(x=>x.card===key),'the high scores carry a card key, not the account id');
  r=await S.as(pc,'select public.player_card($1) as c',[key]);let c=r.rows[0].c;
  ok(c.name==='Bruna'&&c.rel==='other'&&c.open===false&&c.stamps===4&&c.newest[0]==='jamb'&&c.daily.best===250&&c.daily.days===2&&c.daily.streak===2&&!('games' in c)&&!('together' in c),'a stranger sees the portrait, stamps and the Daily, not the games (default: friends)');
  r=await S.as(pa,'select public.player_card($1) as c',[key]);c=r.rows[0].c;
  ok(c.rel==='friend'&&c.open&&c.games===2&&c.wins===1&&c.rules.length===2&&c.recent.length===2&&c.together.games===1&&c.together.mine===1&&c.together.theirs===0,'a friend sees the games and the ones played together: '+JSON.stringify(c.together));
  await S.as(pb,'select public.set_stats_vis($1)',['all']);
  r=await S.as(null,'select public.player_card($1) as c',[key]);ok(r.rows[0].c.open&&r.rows[0].c.games===2,'shown to everyone when the player chooses so, signed out too');
  await S.as(pb,'select public.set_stats_vis($1)',['me']);
  r=await S.as(pa,'select public.player_card($1) as c',[key]);ok(!r.rows[0].c.open&&!('games' in r.rows[0].c)&&r.rows[0].c.together,'"only me" hides the games from friends too, the games together stay');
  r=await S.as(pb,'select public.player_card($1) as c',[key]);ok(r.rows[0].c.rel==='me'&&r.rows[0].c.open,'your own card shows everything');
  ok(await fail(pb,'select public.set_stats_vis($1)',['nobody'],/YC_BAD/),'only the three choices');
  ok(await fail(pa,'select public.player_card($1)',['nope'],/YC_NOCARD/),'an unknown card');
  }
  console.log(bad?`\n${bad} problem(s)`:`\nall good (${Math.round((Date.now()-t0)/1000)} s)`);process.exit(bad?1:0);
})().catch(e=>{console.error(e);process.exit(1);});

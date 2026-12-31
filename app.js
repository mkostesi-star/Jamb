/* Jamb app: screens, game flow, computer players, coach, daily dice, duels, real-dice table, two phones. */
(function(){
'use strict';
const E=window.JambEngine,AI=window.JambAI,A=window.JambAudio,SC=window.JambScan,I=window.JambI18n;
const FX=window.JambFX,LAND_STEP=55;
const ROWS=E.ROWS,UPPER=E.UPPER,LOWER=E.LOWER;
const VERSION='v15.23';
/* What players see. VERSION is the internal number: it goes up with every release and phones, the lobby, feedback and
   the error log use it. PUBLIC_VERSION is the number shown to people: v15.21 becomes 1.0 on 1 January 2027 (Zagreb
   time), and later releases count up from there (1.1, 1.2...). The plan doc's Log says which is which. */
const PUBLIC_VERSION='1.2',PUBLIC_FROM=Date.UTC(2026,11,31,23);
const shownVersion=()=>Date.now()>=PUBLIC_FROM?PUBLIC_VERSION:VERSION;
const FACE={1:[4],2:[2,6],3:[2,4,6],4:[0,2,6,8],5:[0,2,4,6,8],6:[0,2,3,5,6,8]};
const PCOL=['#A8505A','#4E7A55','#A07A1E','#75466F','#3F6E72','#A5532E'];
const PCOL_LITE=['#EDA9AE','#A9D3A4','#EAC870','#D2A9CD','#98C7C9','#EDA683'];
/* the café look (marble, paper pad, cups from above) is the only look; the old look's code goes after launch */
const LOOK16=true;try{localStorage.removeItem('jamb-look');}catch(e){}
document.documentElement.classList.toggle('v16',LOOK16);
const tk=k=>LOOK16?k+'P':k;   /* the tips that talk about the old yellow boxes */
const CHAR_ORDER=['ema','nono','mira','joza','profesor'];
/* the people from Café Gigant (story The Offer): opponents in ordinary games once that story is finished */
const GIGANT=['leo','nika','boris','vesna','viktor'],ALL_CHARS=CHAR_ORDER.concat(GIGANT);
const CHARS={ema:{ring:'#5E8A5A'},nono:{ring:'#4A6E86'},mira:{ring:'#A8505A'},joza:{ring:'#A5532E'},profesor:{ring:'#4A3A2E'},
  leo:{ring:'#8A62B8'},nika:{ring:'#A8548C'},boris:{ring:'#8C7748'},vesna:{ring:'#34507E'},viktor:{ring:'#3B3442'}};
/* Character names and initials follow the interface language. */
/* A character's painted portrait inside its coloured ring; the initials show if the picture can't load. */
const avatar=k=>`<span class="mono">${esc(CHARS[k].mono)}</span><img class="face" src="art/cast/${k}.webp" alt="" decoding="async" onerror="this.remove()">`;
for(const k in CHARS)Object.defineProperties(CHARS[k],{name:{get(){return t('ch.'+k+'.name');}},mono:{get(){return t('ch.'+k+'.mono');}}});
const PKEY='jamb4-prefs',SKEY='jamb4-stats',OKEY='jamb4-online',SLOT='jamb4-slot-';
const LOG_MODES=['cpu','pp','daily','duel'];
const reduce=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
const $=id=>document.getElementById(id);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=o=>JSON.parse(JSON.stringify(o));
const uid=()=>{const a=new Uint8Array(6);try{crypto.getRandomValues(a);}catch(e){for(let i=0;i<6;i++)a[i]=Math.random()*256;}return Array.from(a,x=>'abcdefghjkmnpqrstuvwxyz23456789'[x%31]).join('');};
const store={get(k){try{return localStorage.getItem(k);}catch(e){return null;}},set(k,v){try{localStorage.setItem(k,v);}catch(e){}},del(k){try{localStorage.removeItem(k);}catch(e){}}};
const jget=(k,d)=>{try{const v=JSON.parse(store.get(k)||'null');return v==null?d:v;}catch(e){return d;}};

function detectLang(){
  /* a home page per language (/hr/, /de/ ...) opens in its language on a first visit (13 Dec) */
  try{const w=String(window.JAMB_LANG||'');if(['en','hr','sr','bs','sl','de'].includes(w))return w;}catch(e){}
  let list=[];try{list=(navigator.languages&&navigator.languages.length)?navigator.languages:[navigator.language||'en'];}catch(e){}
  for(const raw of list){
    const l=String(raw||'').toLowerCase();
    const b=l.split('-')[0];
    if(b==='mk')return 'sr';
    if(['en','hr','sr','bs','sl','de'].includes(b))return b;
  }
  return 'en';
}
let prefs=Object.assign({lang:detectLang(),sound:true,music:true,emotes:true,ambience:false,haptics:true,shake:true,hints:true,name:null,rules:E.normRules({}),sets:[],char:'mira',screen:'home',mode:null},jget(PKEY,{}));
prefs.rules=E.normRules(prefs.rules);
/* Two sets of house rules (13 Dec): one for the computer and real dice (Classic by default), one for games with other
   people on phones, one phone or several (Quick by default). prefs.rules is the set in use; the slot follows the setup that is open. */
prefs.rulesCpu=E.normRules(prefs.rulesCpu||prefs.rules);
prefs.rulesF=E.normRules(prefs.rulesF||E.presetRules('quick'));
let rulesSlot=null;
function useRules(k){rulesSlot=k;prefs.rules=E.normRules(prefs[k]);}
if(prefs.lang==='sr-Cyrl'||prefs.lang==='mk')prefs.lang='sr';
if(!I.has(prefs.lang))prefs.lang='en';
/* v6.5: the sheet fits the screen by default; the bigger sizes are now Large and Huge */
if(prefs.zoomV!==2){prefs.zoom='fit';prefs.zoomV=2;store.set(PKEY,JSON.stringify(prefs));}
/* a device seen for the first time (no id yet): from v13.1 its first steps are counted for the numbers (see firstStep) */
const FIRST_VISIT=!prefs.cid;
if(!prefs.cid){prefs.cid=uid()+uid();store.set(PKEY,JSON.stringify(prefs));}
let stats=Object.assign({daily:{results:{},streak:0,last:null},duels:{},played:0,wins:0,best:0},jget(SKEY,{}));
if(!stats.daily||!stats.daily.results)stats.daily={results:{},streak:0,last:null};
if(FIRST_VISIT&&!stats.nv&&!stats.played){stats.nv=1;store.set(SKEY,JSON.stringify(stats));}
let G=null,screen='home';
const ui={sel:null,rolling:false,just:null,botPick:null,tip:null,tipText:'',bubble:null,bubbleT:0,modal:null,back:null,draft:null,setup:{},pick:-1,shaking:false,skipClick:false,msgT:0,endAsk:null,review:{},motionAsked:false,lastFocus:null};

const t=(k,v)=>I.t(prefs.lang,k,v);
/* first two finished games: show the how-to lines; afterwards the tray stays quiet. Touch screens get the shake/hold line. */
const newPlayer=()=>(stats&&stats.played||0)<2;
const COARSE=!!(window.matchMedia&&matchMedia('(pointer:coarse)').matches);
const tl=(k)=>I.arr(prefs.lang,k);
const fmt=n=>{try{return Number(n).toLocaleString(I.locale(prefs.lang));}catch(e){return String(n);}};
const rowName=r=>t('row.'+r);
const colName=c=>t('col.'+c);
function savePrefs(){if(rulesSlot)prefs[rulesSlot]=E.normRules(prefs.rules);store.set(PKEY,JSON.stringify(prefs));}
function saveStats(){store.set(SKEY,JSON.stringify(stats));}
/* 13 Dec: the music comes in with the first game (the menus stay light on a first visit); after that it stays */
function applyAudio(){if(screen==='game')ui.musicOn=true;A.set({sound:prefs.sound,ambience:prefs.ambience&&screen==='game',haptics:prefs.haptics,music:prefs.music!==false&&(screen==='game'||!!ui.musicOn),musicLevel:screen==='game'?0.085:0.17,musicMood:screen==='game'&&G&&(G.mode==='daily'||G.mode==='dailyp')?'daily':screen==='game'&&G&&G.camp&&CAMPS[G.camp.id]?'story-'+G.camp.id:'main'});}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')A.sleep();else applyAudio();});

/* ---------- games ---------- */
function validG(g){return !!(g&&g.v===4&&g.rules&&Array.isArray(g.players)&&g.players.length>0&&g.turn&&Array.isArray(g.turn.dice)&&g.players.every(p=>p&&p.sheet&&g.rules.cols.every(c=>p.sheet[c])));}
function loadSlot(m){const g=jget(SLOT+m,null);return validG(g)?g:null;}
function clearSlot(m){store.del(SLOT+m);}
function freshTurn(g){
  const t=E.freshTurn(g.rules.dice);
  if(g.mode==='table'){t.roll=1;t.dice=Array(g.rules.dice).fill(0);}
  return t;
}
function makeGame(mode,rules,plist,extra){
  rules=E.normRules(rules);
  const g={v:4,id:uid(),mode,rules,players:plist.map(p=>Object.assign({name:p.name||null,kind:p.kind||'human',char:p.char||null,cid:p.cid||null,sheet:E.newSheet(rules)},p.pic?{pic:p.pic}:{})),
    current:0,starter:0,view:0,turn:null,over:false,undo:null,log:[],review:{},created:Date.now(),updated:Date.now()};
  Object.assign(g,extra||{});
  g.turn=freshTurn(g);
  return g;
}
/* Games on several phones: every move gives the game a new position id that remembers the ids before it (pos.anc).
   That is how the host tells "this phone is a few moves ahead of me" from "this phone is on another track".
   Changes that are not moves (pause, ready, a name, a seat) keep the position: saveGame(true). */
function stampPos(g){const p=g.pos;g.pos={id:uid(),anc:p&&p.id?[p.id].concat(p.anc||[]).slice(0,60):[]};}
function saveGame(meta){
  if(!G)return;
  G.updated=Date.now();
  if(G.mode==='online'){if(onlineReady()){if(!meta||!G.pos)stampPos(G);G.rev=(G.rev||0)+1;saveOnline();sendState();}}
  else if(G.mode==='corr')corrKeep(G);
  else store.set(SLOT+(G.slot||G.mode),JSON.stringify(G));
}
const cur=()=>G.players[G.current];
const isBot=i=>G.players[i]&&G.players[i].kind==='cpu';
function pname(g,i){const p=g.players[i];if(!p)return '';if(p.kind==='cpu')return (CHARS[p.char]||CHARS.profesor).name;if(p.name)return p.name;return isYou(g,i)?t('youName'):t('player',{n:i+1});}
/* the only person on this phone, with no name typed in, is simply "You" */
function isYou(g,i){const p=g.players[i];return !!p&&p.kind!=='cpu'&&!p.name&&g.mode!=='online'&&g.players.filter(q=>q.kind!=='cpu').length===1;}
const name=i=>pname(G,i);
function mySeat(){if(!G)return -1;if(G.mode==='corr')return G.corr?G.corr.me:-1;if(G.mode==='online')return G.players.findIndex(p=>p.cid&&p.cid===prefs.cid);if(G.mode==='cpu')return G.players.findIndex(p=>p.kind==='human');if(G.mode==='daily'||G.mode==='dailyp'||G.mode==='duel'||G.mode==='puzzle')return 0;return -1;}
function mayAct(){
  if(!G||G.over||G.paused||G.pzDone)return false;
  if(G.mode==='online')return onlineReady()&&G.status==='playing'&&G.current===mySeat();
  if(G.mode==='corr')return !!G.corr&&G.corr.status==='play'&&!G.corr.pend&&G.current===G.corr.me;
  return !isBot(G.current);
}
function othersTurn(){
  if(!G||G.over)return false;
  if(G.mode==='online')return onlineReady()&&G.status==='playing'&&G.current!==mySeat();
  if(G.mode==='corr')return !!G.corr&&!G.corr.pend&&G.current!==G.corr.me;
  return isBot(G.current);
}
const legal=(c,r)=>E.canWrite(G.rules,cur().sheet,G.turn,c,r);
const diceSet=()=>G.turn.dice.every(v=>v>0);
function canWriteUI(p,c,r){return mayAct()&&p===G.current&&!ui.rolling&&(G.mode!=='table'||diceSet())&&legal(c,r);}
function canRoll(){return mayAct()&&!ui.rolling&&G.mode!=='table'&&E.canRollAgain(G.rules,cur().sheet,G.turn);}
const turnNo=i=>E.filled(G.rules,G.players[i].sheet);
const allFull=()=>G.players.every(p=>E.full(G.rules,p.sheet));
function followView(){return G.mode==='online'?(ui.view==null?G.current:ui.view):G.view;}
/* a look at someone's sheet (a tapped seat) stays until "Follow the game" or your own turn starts; otherwise the sheet follows the play */
function getView(){return ui.peek!=null&&G.players[ui.peek]?ui.peek:ownView()?mySeat():followView();}
/* v15.20 setting: your own sheet stays up while the others play (a tapped seat still shows theirs) */
function ownView(){return !!prefs.ownSheet&&(G.mode==='cpu'||G.mode==='online'||G.mode==='corr')&&mySeat()>=0;}
function peekEnds(){if(G&&(G.mode==='pp'||G.current===mySeat()))ui.peek=null;}
function setView(p){if(G.mode==='online')ui.view=p;else G.view=p;}
const soloHuman=g=>g.players.filter(p=>p.kind!=='cpu').length===1;
/* The coach only helps when no other real person is playing. */
const coachGame=g=>!!g&&(g.mode==='cpu'||((g.mode==='pp'||g.mode==='table')&&soloHuman(g)));
function shouldLog(){return LOG_MODES.includes(G.mode)&&G.players[G.current].kind==='human'&&(G.mode!=='pp'||soloHuman(G));}
function logEvent(ev){ev.p=G.current;ev.sheet=clone(cur().sheet);G.log.push(ev);}
function untouched(){
  if(G.mode==='table')return G.turn.roll===1&&!G.turn.announced&&G.turn.dice.every(v=>v===0);
  return G.turn.roll===0;
}
/* v15.20: against the computer your last write can be taken back until your own next roll, also while the computer
   plays; its turn is then taken back with yours, and it gets the same throws again (G.redo), so undo never buys new luck. */
const longUndo=()=>!!(G&&G.mode==='cpu'&&G.undo&&!isBot(G.undo.current));
function mayUndo(){
  if(longUndo())return !G.over&&!G.paused&&(isBot(G.current)||untouched());
  if(!G||!G.undo||!untouched())return false;
  if(G.mode==='daily'||G.mode==='duel'||G.mode==='corr')return false;
  if(G.mode==='online')return onlineReady()&&G.undo.current===mySeat()&&(!isBot(G.current)||online.host);
  if(G.mode==='cpu'||G.mode==='pp')return !isBot(G.undo.current);
  return true;
}

/* ---------- game stats: kept for every player in every mode, shown when the game ends ---------- */
function pst(p,g){
  g=g||G;if(!g.stats)g.stats=[];
  let x=g.stats[p];
  if(!x||typeof x!=='object'){x=g.stats[p]={rolls:0,turns:0,faces:[0,0,0,0,0,0],first:0,jambs:0,zeros:0,calls:0,best:null,jambRoll:0,timeouts:0};}
  return x;
}
function countRoll(p,dice,idx){
  const x=pst(p);x.rolls++;
  idx.forEach(i=>{const v=dice[i];if(v>=1&&v<=6)x.faces[v-1]++;});
}
function countWrite(p,c,r,s,turn){
  const x=pst(p);x.turns++;
  if(G.mode==='table'){x.rolls+=Math.max(1,turn.roll||1);turn.dice.forEach(v=>{if(v>=1&&v<=6)x.faces[v-1]++;});}
  if(turn.roll===1)x.first++;
  if(turn.announced)x.calls++;
  if(s===0)x.zeros++;
  if(r==='jamb'&&s>0){x.jambs++;if(!x.jambRoll||turn.roll<x.jambRoll)x.jambRoll=turn.roll||1;}
  if(!x.best||s>x.best.s)x.best={s,r,c};
}

/* ---------- reactions: a fixed set of quick signals between phones in online games. No free text.
   Spam guard on every phone: one reaction per 3 seconds, at most 6 per 30 seconds per player;
   the host drops anything faster before relaying it, and anyone can mute reactions. ---------- */
/* Six café gestures painted in gouache on cream paper: a raised cup, a sugar splash, clapping, a tipped cap,
   a pocket watch, a spilt cup (art/react, cut from one sheet). */
const EMOTES=['hi','wow','nice','gg','wait','ohno'];
const emoSrc=k=>`art/react/${k}.webp`;
let emoLoaded=false;
function emoPreload(){if(emoLoaded)return;emoLoaded=true;EMOTES.forEach(k=>{const i=new Image();i.decoding='async';i.src=emoSrc(k);});}
const EMO_GAP=3000,EMO_WIN=30000,EMO_MAX=6,emoLog={};
function emoAllowed(cid,now){
  const a=(emoLog[cid]=(emoLog[cid]||[]).filter(x=>now-x<EMO_WIN));
  if((a.length&&now-a[a.length-1]<EMO_GAP-200)||a.length>=EMO_MAX)return false;
  a.push(now);return true;
}
const emoOn=()=>!!G&&G.mode==='online'&&onlineReady()&&G.status!=='over'&&!G.over&&mySeat()>=0;
function emoHTML(){
  if(!emoOn())return '';
  emoPreload();
  const cool=Date.now()<(ui.emoCool||0);
  let h=`<button type="button" class="emobtn${cool?' cool':''}${ui.emoOpen?' open':''}" data-act="emo" aria-label="${esc(t('emoBtn'))}" aria-expanded="${!!ui.emoOpen}">${ICON.smile}</button>`;
  if(ui.emoOpen){
    const muted=ui.emoMute||prefs.emotes===false;
    h+=`<div class="emopop" role="menu">${EMOTES.map(k=>`<button type="button" role="menuitem" data-act="emosend" data-e="${k}"${cool?' disabled':''}><img class="es" src="${emoSrc(k)}" alt="" width="64" height="64" draggable="false"><span class="el">${esc(t('emo_'+k))}</span></button>`).join('')}
      <button type="button" class="emomute" data-act="emomute">${esc(muted?t('emoUnmute'):t('emoMute'))}</button></div>`;
  }
  return h;
}
function showEmote(seat,id){
  if(!EMOTES.includes(id)||!G||!G.players[seat])return;
  if(seat!==mySeat()&&(ui.emoMute||prefs.emotes===false))return;
  const chip=document.querySelector(`.chip[data-p="${seat}"]`),r=chip?chip.getBoundingClientRect():{left:innerWidth/2-40,width:80,bottom:70};
  document.querySelectorAll(`.emo[data-p="${seat}"]`).forEach(o=>o.remove());
  const b=document.createElement('div');b.className='emo';b.dataset.p=seat;b.setAttribute('role','status');
  b.innerHTML=`<img class="es" src="${emoSrc(id)}" alt="" width="88" height="88" draggable="false"><span class="el">${esc(name(seat))}: ${esc(t('emo_'+id))}</span>`;
  b.style.setProperty('--pc',PCOL_LITE[seat%6]);
  b.style.setProperty('--rot',(Math.random()*10-5).toFixed(1)+'deg');
  document.body.appendChild(b);
  const w=b.offsetWidth,x=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2));
  /* under the player's name when it is on screen; when the sheet is scrolled or enlarged, at the top of what is visible */
  const top=Math.max(54,Math.min(innerHeight-b.offsetHeight-140,r.bottom+8));
  b.style.left=x+'px';b.style.top=top+'px';
  setTimeout(()=>{b.classList.add('out');setTimeout(()=>b.remove(),400);},2600);
  A.pop();if(seat!==mySeat())A.haptic(10);
}
function sendEmote(id){
  if(!emoOn()||!EMOTES.includes(id))return;
  const now=Date.now();
  if(!emoAllowed(prefs.cid,now)){toast(t('emoSlow'));return;}
  ui.emoOpen=false;ui.emoCool=now+EMO_GAP;
  showEmote(mySeat(),id);
  const m={t:'emote',cid:prefs.cid,e:id};
  if(online.host)sendAll(m);else sendTo(net.conn,m);
  renderTray();setTimeout(()=>{if(screen==='game')renderTray();},EMO_GAP+50);
}
function onEmote(d,fromConn){
  if(!G||G.mode!=='online'||typeof d.cid!=='string'||!EMOTES.includes(d.e)||d.cid===prefs.cid)return;
  const seat=G.players.findIndex(p=>p.cid===d.cid);if(seat<0)return;
  if(!emoAllowed(d.cid,Date.now()))return;
  if(online&&online.host)sendAll({t:'emote',cid:d.cid,e:d.e},fromConn);
  showEmote(seat,d.e);
}

/* ---------- turn timer and pause, for games with other people ---------- */
const timerSec=g=>g&&g.timer&&+g.timer.sec||0;
function startClock(g){
  if(!g)return;
  if(!timerSec(g)||g.over){g.deadline=null;g.left=null;return;}
  if(g.paused){g.left=timerSec(g)*1000;g.deadline=null;return;}
  g.deadline=Date.now()+timerSec(g)*1000;g.left=null;
}
function clockLeft(){
  if(!G||!timerSec(G)||G.over)return null;
  if(G.paused)return G.left!=null?G.left:timerSec(G)*1000;
  return G.deadline?G.deadline-Date.now():null;
}
const humanSeats=g=>g.players.map((p,i)=>i).filter(i=>g.players[i].kind!=='cpu');
const clockGame=()=>!!G&&timerSec(G)>0&&!G.over&&(G.mode==='pp'||(G.mode==='online'&&G.status==='playing'));
/* state changes for pause and ready: the host decides for online games, the phone itself for pass and play */
function pauseApply(seat){
  if(!G||G.paused||G.over)return false;
  const left=G.deadline?Math.max(0,G.deadline-Date.now()):timerSec(G)*1000;
  G.paused={by:seat,ready:[]};G.left=left;G.deadline=null;cancelBot();return true;
}
function readyApply(seat,force){
  if(!G||!G.paused)return false;
  const r=G.paused.ready||(G.paused.ready=[]);
  if(seat!=null){const i=r.indexOf(seat);if(i>=0)r.splice(i,1);else r.push(seat);}
  const need=humanSeats(G);
  if(force||need.every(i=>r.includes(i))){G.deadline=Date.now()+(G.left!=null?G.left:timerSec(G)*1000);G.left=null;G.paused=null;}
  return true;
}
function doPause(){
  if(!clockGame()||G.paused)return;
  if(G.mode==='online'&&!online.host){sendTo(net.conn,{t:'pause',cid:prefs.cid});return;}
  const seat=G.mode==='online'?mySeat():G.current;
  if(pauseApply(seat)){A.tap();saveGame(true);render();}
}
function doReady(seat,force){
  if(!G||!G.paused)return;
  if(G.mode==='online'&&!online.host){sendTo(net.conn,{t:'ready',cid:prefs.cid});return;}
  if(readyApply(seat,force)){A.tap();saveGame(true);render();if(!G.paused){A.turn();maybeBot();}}
}
/* Out of time: the dice go into the first free box from the top, leftmost column first, exactly as they lie.
   If there was no roll yet, the game rolls once first. Never better than playing the turn yourself. */
function forceTimeout(away){
  if(ui.forcing||!G||G.over)return;
  ui.forcing=true;const p=G.current,g=G,id=G.id;
  const finish=()=>{
    ui.forcing=false;
    if(G!==g||G.id!==id||G.over||G.current!==p||G.turn.roll<1)return;
    const mv=E.legalList(G.rules,G.players[p].sheet,G.turn)[0];
    if(!mv)return;
    pst(p).timeouts++;
    toast(t(away?'awayDone':'tTimeout',{name:name(p),row:rowName(mv.r)+' '+E.COLS[mv.c].sym}));
    ui.sel=null;writeCore(mv.c,mv.r);
  };
  if(G.turn.roll===0)rollCore(finish);else finish();
}
/* The host can move on for a player whose phone has been gone for a while (any game, with or without a timer). */
const AWAY_MS=8000;
function awaySeat(){
  if(!G||G.mode!=='online'||!online||!online.host||!onlineReady()||G.status!=='playing'||G.over||G.paused)return -1;
  const s=G.current,p=G.players[s];
  if(!p||p.kind==='cpu'||s===mySeat()||openConns().some(c=>c._cid===p.cid))return -1;
  return s;
}
function awayNow(){const s=awaySeat();return s>=0&&net.away&&net.away.seat===s&&Date.now()-net.away.t>=AWAY_MS;}
setInterval(()=>{
  const s=awaySeat();
  if(s<0)net.away=null;else if(!net.away||net.away.seat!==s)net.away={seat:s,t:Date.now()};
  /* once the host has moved on for a phone, its later turns pass by themselves until that phone is back */
  if(s>=0&&net.skip.has(G.players[s].cid)&&Date.now()-net.away.t>=3000&&!ui.rolling&&!ui.forcing){forceTimeout(true);return;}
  const show=awayNow();
  if(show!==!!ui.awayShown){ui.awayShown=show;if(screen==='game'&&G&&G.mode==='online'&&!ui.rolling)renderTray();}
},1000);
/* the timer line's length now: drawn at it, so redrawing the tray never flashes it back to full */
function clockFrac(){if(!G||!timerSec(G))return '1';const left=G.paused?(G.left!=null?G.left:timerSec(G)*1000):clockLeft();return left==null?'1':Math.max(0,Math.min(1,left/(timerSec(G)*1000))).toFixed(3);}
let lastTick=-1;
setInterval(()=>{
  if(screen!=='game'||!clockGame())return;
  const left=clockLeft();if(left==null)return;
  const el=$('clock');
  if(el){const sec=Math.max(0,Math.ceil(left/1000));el.textContent=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');el.classList.toggle('low',sec<=10&&!G.paused);}
  const bar=$('clockbar');if(bar)bar.style.transform='scaleX('+Math.max(0,Math.min(1,left/(timerSec(G)*1000))).toFixed(3)+')';
  if(G.paused||isBot(G.current))return;
  const mine=G.mode==='pp'||G.current===mySeat();
  const sec=Math.ceil(left/1000);
  if(mine&&sec<=10&&sec>0&&sec!==lastTick){lastTick=sec;A.tick();}
  if(left>0||ui.rolling)return;
  /* the player's own phone acts; the host covers for a phone that has dropped out */
  const cover=G.mode==='online'&&online&&online.host&&G.current!==mySeat()&&left<-5000&&!openConns().some(c=>c._cid===G.players[G.current].cid);
  if(mine||cover)forceTimeout();
},250);

/* ---------- turn actions ---------- */
function doRoll(){if(canRoll())rollCore();}
/* a computer's throws are noted while its turn can still be taken back, and played again after an undo */
function sameThrows(p,before,next){
  const q=G.redo&&G.redo[p],u=longUndo()?G.undo:null;
  next.dice.forEach((v,i)=>{
    if(before.roll>0&&before.held[i])return;
    if(q&&q.length)next.dice[i]=q.shift();
    if(u){u.thrown=u.thrown||{};(u.thrown[p]=u.thrown[p]||[]).push(next.dice[i]);}
  });
}
function rollCore(after){
  const g=G,p=G.current,before=clone(G.turn);
  const next=E.rollDice(G.turn,G.seed||null,turnNo(p)),botGo=G.mode==='cpu'&&isBot(p);
  if(botGo&&!G.seed)sameThrows(p,before,next);
  if(shouldLog())logEvent({k:'roll',turn:before,out:next.dice.slice()});
  if(!(botGo&&longUndo()))G.undo=null;
  if(!isBot(p)&&before.roll===0)G.redo=null;   /* a new turn of your own: nothing to repeat any more */
  if(!isBot(p))ui.wrote=null;
  ui.sel=null;ui.tip=null;ui.tipText='';setView(p);if(G.mode==='pp'||p===mySeat())ui.peek=null;
  const held=before.roll===0?before.held.map(()=>false):before.held.slice();
  const idx=held.map((h,i)=>h?-1:i).filter(i=>i>=0);
  countRoll(p,next.dice,idx);
  /* The result is saved (and sent to the other phones) straight away, so everyone watches the same roll at the same time. */
  G.turn=next;saveGame();
  rollFx(idx,()=>{
    if(G!==g)return;
    if(after)after();
  });
}
/* A roll from another phone that arrived while dice were still tumbling plays as soon as they land. */
function rollChain(){
  if(ui.rolling)return;
  if(!ui.rollNext){if(ui.holdTurn){ui.holdTurn=null;render();}if(!bot.live)maybeBot();return;}
  const idx=ui.rollNext;ui.rollNext=null;ui.holdTurn=null;rollFx(idx);
}
/* ---------- shaking the tray ----------
   The dice to be thrown rattle on the silver tray while it shakes. Holding Roll or shaking the phone keeps it
   shaking until you let go; a tap, the computer and other phones get a short shake. Then the cups spin and settle. */
const CUP_MIN=340,SPIN_TICKS=7;
/* the dice the next roll will throw: all of them on the first roll, otherwise the ones not kept */
function freeIdx(){const t=G&&G.turn;if(!t)return [];const h=t.roll===0?t.held.map(()=>false):t.held;return h.map((x,i)=>x?-1:i).filter(i=>i>=0);}
function cupStart(idx){
  if(reduce||!idx||!idx.length||screen!=='game'||ui.cup)return !!ui.cup;
  const el=$('dice');if(!el)return false;
  ui.cup={idx:idx.slice(),t0:performance.now()};ui.spin0=document.timeline?document.timeline.currentTime:null;
  el.classList.add('shaking');
  el.querySelectorAll('.die').forEach(d=>{const i=+d.dataset.i;if(idx.includes(i)){d.classList.add('incup');if(!d.querySelector('.spin'))d.innerHTML=spinHTML(i);}});
  cupSync();
  return true;
}
/* v12.9.3: the tray is drawn again while the cups shake and spin (letting go of Roll, a tap, a message from another
   phone). The new cups and the tray carry on from where the shake was, instead of starting it over (the hiccup). */
const CUP_ANIMS=['trayshake','cupwobble','cupframes'];
function cupSync(){
  const s=ui.spin0,el=$('dice');
  if(s==null||!(ui.cup||ui.rolling)||!el||!el.getAnimations)return;
  try{el.getAnimations({subtree:true}).forEach(a=>{if(CUP_ANIMS.includes(a.animationName)&&a.startTime!==s)a.startTime=s;});}catch(e){}
}
function cupStop(){
  ui.cup=null;
  const el=$('dice');if(el)el.classList.remove('shaking');
  document.querySelectorAll('#dice .die.incup').forEach(d=>d.classList.remove('incup'));
}
/* the shake is over: the cups are let go */
function cupPour(){cupStop();}
/* a hold that ended without a roll, or the game changed underneath */
function cupCancel(){if(ui.cup){cupStop();if(screen==='game'&&G&&!ui.rolling)renderTray();}}
/* Dice that were thrown rattle on the shaking tray, spin with their faces changing, then settle one by one. Phones set to reduce motion get a quick face flip instead. */
function rollFx(idx,done){
  clearInterval(ui.rollT);clearTimeout(ui.cupT);ui.land=null;
  const g=G;
  if(reduce||!idx.length){
    cupCancel();
    ui.rolling=false;ui.rollIdx=null;A.land(idx.length||1,LAND_STEP);render();
    document.querySelectorAll('#dice .die').forEach(d=>{const i=+d.dataset.i;if(!idx.includes(i))return;d.classList.remove('flip');void d.offsetWidth;d.classList.add('flip');setTimeout(()=>d.classList.remove('flip'),360);});
    if(done)done();rollChain();return;
  }
  /* already shaking from a held Roll or a shaken phone? Then it only needs to finish its minimum shake */
  const was=!!ui.cup;
  if(!was)cupStart(idx);
  const wait=ui.cup?Math.max(0,CUP_MIN-(performance.now()-ui.cup.t0)):0;
  /* the spin is timed to settle as the cups land */
  if(!was||wait>80)A.shake(wait+SPIN_TICKS*62);else A.spin(wait+SPIN_TICKS*62);
  ui.rolling=true;ui.rollIdx=idx;render();
  ui.cupT=setTimeout(()=>{
  if(G!==g){cupCancel();ui.rolling=false;ui.rollIdx=null;return;}
  cupPour();
  let n=0;
  ui.rollT=setInterval(()=>{
    if(G!==g){clearInterval(ui.rollT);ui.rolling=false;ui.rollIdx=null;return;}
    tickDice(++n);
    if(n>=SPIN_TICKS){
      clearInterval(ui.rollT);ui.rolling=false;ui.rollIdx=null;
      A.land(idx.length,LAND_STEP);render();landFx(idx);
      const st=document.querySelector('#tray .status .st');if(st)FX.pulse(st,'bump',460);
      if(done)done();
      rollChain();
    }
  },62);
  },wait);
}
function toggleHold(i){
  const t=G.turn;
  if(!mayAct()||ui.rolling||G.mode==='table'||G.over||t.roll<1)return;   /* v15.11: after the last roll the cups still move on and off the saucers, only to sort them (the result is written either way) */
  t.held[i]=!t.held[i];if(!G.guided){ui.tip=null;ui.tipText='';}ui.popDie=t.held[i]?i:-1;ui.dropDie=t.held[i]?-1:i;A.hold(t.held[i]);saveGame();render();ui.popDie=-1;ui.dropDie=-1;
}
function onCell(c,r){
  if(!canWriteUI(G.current,c,r))return;
  const s=ui.sel;
  if(s&&s.c===c&&s.r===r){
    if(c==='ann'&&!G.turn.announced)return;
    writeCore(c,r);return;
  }
  ui.sel={c,r};A.tap();render();
}
function doAnnounce(r){
  if(!mayAct()||!E.canAnnounce(G.rules,cur().sheet,G.turn,r))return;
  if(shouldLog())logEvent({k:'ann',turn:clone(G.turn),r});
  G.turn.announced=r;ui.sel=null;ui.tip=null;ui.tipText='';A.write();saveGame();render();
}
/* Each moved die settles with a small squash, one after another, in time with the landing sounds. */
function landFx(idx){
  if(FX.reduce)return;
  ui.land={t0:performance.now(),idx:idx.slice()};
  idx.forEach((i,k)=>{const d=document.querySelector(`#dice .die[data-i="${i}"]`);if(!d)return;d.style.animationDelay=(k*LAND_STEP)+'ms';FX.pulse(d,'landed',380+k*LAND_STEP);});
}
/* v12.9: keeping a cup while the others are still landing draws the tray again. The cups still landing pick up their
   landing where it was, instead of snapping still (the glitch when the first cups were picked right after a roll). */
const LAND_MS=460;
function landKeep(){
  const l=ui.land;if(!l||FX.reduce)return;
  const el=performance.now()-l.t0;if(el>(l.idx.length-1)*LAND_STEP+LAND_MS){ui.land=null;return;}
  l.idx.forEach((i,k)=>{
    const d=document.querySelector(`#dice .drow.front .die[data-i="${i}"]`);if(!d)return;
    const left=k*LAND_STEP+LAND_MS-el;if(left<=0)return;
    d.style.animationDelay=(k*LAND_STEP-el)+'ms';const im=d.querySelector('img.dface');if(im)im.style.animationDelay=(-el)+'ms';
    FX.pulse(d,'landed',left);
  });
}
/* The written score floats up from the sheet; a Jamb throws confetti and nudges the table. */
function writeFx(p,r,s){
  const w=document.querySelector('.paper .w.just');
  if(w)FX.floatText(w,s>0?'+'+fmt(s):'0',s>0?'':'zero',s>0?(LOOK16?PCOL:PCOL_LITE)[p%6]:'');
  if(r==='jamb'&&s>0){FX.confetti(false);FX.pulse($('game'),'fxshake',450);}
}
/* what the others wrote since your last turn: it stays in the line under the cups until you roll (v15.20) */
function noteWrote(p,c,r,s){
  const me=mySeat();
  if(me<0||p===me||!(G.mode==='cpu'||G.mode==='online')){ui.wrote=null;return;}
  const w=ui.wrote&&ui.wrote.id===G.id?ui.wrote:{id:G.id,l:[]};
  w.l=w.l.filter(x=>x.p!==p).concat({p,c,r,s}).slice(-2);ui.wrote=w;
}
function wroteLine(){
  const w=ui.wrote;if(!w||w.id!==G.id)return '';
  return w.l.filter(x=>G.players[x.p]&&G.players[x.p].sheet[x.c]&&G.players[x.p].sheet[x.c][x.r]===x.s)
    .map(x=>t('wrote',{name:name(x.p),s:x.s,row:rowName(x.r)+(G.rules.cols.length>1?' '+E.COLS[x.c].sym:'')})).join(' · ');
}
function writeCore(c,r){
  if(G.mode==='puzzle'){puzzleAnswer(c,r);return;}
  if(!legal(c,r))return;
  const gj=guidedJudge(c,r);
  const p=G.current,sheet=cur().sheet,before=clone(G.turn);
  const s=E.score(G.rules,r,G.turn.dice,G.turn.roll);
  const logLen=G.log.length;
  if(shouldLog())logEvent({k:'write',turn:before,c,r});
  const hadBonus=E.colTotals(G.rules,sheet[c]).bonus>0;
  const statsBefore=clone(G.stats||[]);countWrite(p,c,r,s,G.turn);
  if(!(isBot(p)&&longUndo()))G.undo={players:clone(G.players),current:G.current,turn:clone(G.turn),over:G.over,view:G.view,logLen,stats:statsBefore};
  sheet[c][r]=s;
  ui.sel=null;ui.botPick=null;ui.tip=null;ui.tipText='';ui.just={p,c,r};ui.pick=-1;
  noteWrote(p,c,r,s);
  if(s===0)A.zero();else if(r==='jamb')A.jamb();else A.write();
  if(!hadBonus&&E.colTotals(G.rules,sheet[c]).bonus>0)setTimeout(()=>{A.bonus();FX.burstAt(document.querySelector(`.chip[data-p="${p}"]`));},320);
  if(G.guided&&!isBot(p))guidedFeedback(gj,before.dice,before.roll);else react(p,r,s);
  setView(p);
  if(G.mode==='corr'){G.undo=null;corrPend(G,{n:G.corr.n,c,r,v:s},true);}
  else if(allFull())G.over=true;
  else{G.current=(G.current+1)%G.players.length;G.turn=freshTurn(G);peekEnds();}
  startClock(G);
  if(G.mode==='online')G.status=G.over?'over':'playing';
  saveGame();render();writeFx(p,r,s);
  setTimeout(()=>{ui.just=null;},700);
  if(G.mode==='corr')corrSend();
  if(G.over)finishGame();else{maybeBot();sheetSoon();}
}
/* When the turn passes to a player on this phone, their own sheet comes up a moment after the last write has shown,
   so they can plan before the first roll (the turn clock is already running). */
function sheetSoon(){
  const g=G,id=g&&g.id,p=g&&g.current;if(!g||g.over)return;
  setTimeout(()=>{
    if(G!==g||G.id!==id||G.over||G.current!==p||ui.rolling||isBot(p))return;
    if((G.mode==='online'||G.mode==='cpu'||G.mode==='corr')&&p!==mySeat())return;
    if(getView()===p)return;
    setView(p);render();
  },1100);
}
function doUndo(){
  if(!mayUndo())return;
  cancelBot();
  /* the computer may be in the middle of a throw: stop it */
  clearInterval(ui.rollT);clearTimeout(ui.cupT);if(ui.cup)cupStop();ui.rolling=false;ui.rollIdx=null;ui.wrote=null;
  const u=G.undo,now=G.players;
  if(G.mode==='cpu'){const a=u.thrown||{},b=G.redo||{},redo={};G.players.forEach((p,i)=>{const l=(a[i]||[]).concat(b[i]||[]);if(l.length)redo[i]=l;});G.redo=redo;}
  u.players.forEach((p,i)=>{if(now[i]){p.cid=now[i].cid;p.name=now[i].name;}});
  G.players=u.players;G.current=u.current;G.turn=u.turn;G.over=u.over;G.view=u.view;if(u.stats)G.stats=u.stats;
  if(Array.isArray(G.log))G.log.length=Math.min(G.log.length,u.logLen||0);
  if(G.mode==='online'){G.status='playing';ui.view=G.current;}
  startClock(G);
  G.undo=null;ui.sel=null;ui.just=null;saveGame();render();
}
function hintsAllowed(){
  if(!prefs.hints||!coachGame(G)||!mayAct()||ui.rolling)return false;
  return G.mode==='table'?diceSet():G.turn.roll>=1;
}
function describe(a,dice){
  if(!a)return '';
  if(a.type==='write')return t('aWrite',{s:E.score(G?G.rules:prefs.rules,a.r,dice,a.roll||1),row:rowName(a.r),col:E.COLS[a.c].sym});
  const kept=dice.filter((v,i)=>a.held[i]).sort((x,y)=>x-y).join(' ');
  if(a.type==='announce')return t('aAnn',{row:rowName(a.r),dice:kept||'–'});
  return kept?t('aKeep',{dice:kept}):t('aRerollAll');
}
function showHint(){
  if(!hintsAllowed())return;
  let b=null;try{b=AI.best({rules:G.rules,sheet:cur().sheet,turn:G.turn});}catch(e){b=null;}
  if(!b)return;
  tally('hint');
  const a=b.action;a.roll=G.turn.roll;
  ui.tip=a;ui.tipText=describe(a,G.turn.dice);A.stir();render();
}

/* ---------- characters ---------- */
function say(i,ev,vars,fromNet){
  const p=G&&G.players[i];if(!p||p.kind!=='cpu')return;
  /* in a game on several phones the computers live on the host's phone; it tells the others what they say,
     and each phone picks the words in its own language */
  if(G.mode==='online'&&!fromNet){if(!(online&&online.host))return;const m={t:'say',i,ev,vars:vars||null};sendAll(m);}
  const lines=tl('ch.'+p.char+'.'+ev);if(!lines.length)return;
  let s=lines[Math.floor(Math.random()*lines.length)];
  for(const k in (vars||{}))s=s.split('{'+k+'}').join(k==='row'?rowName(vars[k]):vars[k]);
  sayText(i,s);
}
function sayText(i,s,ms){
  if(!G||!isBot(i))return;
  ui.bubble={i,text:s,at:Date.now()};clearTimeout(ui.bubbleT);
  ui.bubbleT=setTimeout(()=>{ui.bubble=null;if(screen==='game')renderBubble();},ms||4200);
  if(screen==='game')renderBubble();
}
const botSeats=()=>G?G.players.map((p,i)=>i).filter(i=>G.players[i].kind==='cpu'):[];
function someBot(except){const b=botSeats().filter(i=>i!==except);return b.length?b[Math.floor(Math.random()*b.length)]:-1;}
function react(p,r,s){
  if(!G||!botSeats().length)return;
  if(isBot(p)){if(r==='jamb'&&s>0)say(p,'myJamb');else if(s===0&&LOWER.includes(r))say(p,'myZero');return;}
  const b=someBot(-1);if(b<0)return;
  if(r==='jamb'&&s>0)say(b,'yourJamb');else if(s===0&&LOWER.includes(r))say(b,'yourZero');else if(s>=50)say(b,'yourBig');
}

/* ---------- computer turns ---------- */
const bot={tk:0,timer:0,live:false};
function cancelBot(){bot.tk++;clearTimeout(bot.timer);bot.live=false;ui.botPick=null;}
function botTurn(){return screen==='game'&&G&&!G.over&&!G.paused&&(G.mode==='cpu'||G.mode==='pp'||(G.mode==='online'&&!!online&&online.host&&onlineReady()&&G.status==='playing'))&&isBot(G.current);}
function botLater(ms,fn){if(prefs.botFast&&G&&G.mode==='cpu')ms*=0.35;/* v15.20 setting: fast computer players */const tk=bot.tk;clearTimeout(bot.timer);bot.live=true;bot.timer=setTimeout(()=>{if(tk!==bot.tk)return;bot.live=false;if(botTurn())fn();},ms);}
setInterval(()=>{if(!bot.live&&!ui.rolling&&botTurn())maybeBot();},1500);
function maybeBot(){if(botTurn()&&!ui.rolling)botLater(G.turn.roll===0?1400:900,botStep);}
function botStep(){
  const tn=G.turn;
  if(tn.roll===0){botRoll();return;}
  let a=null;
  try{a=AI.decide({rules:G.rules,sheet:cur().sheet,turn:tn},G.guided?'ema':cur().char);}catch(e){a=null;}
  if(a&&a.type==='write'&&legal(a.c,a.r)){ui.botPick={c:a.c,r:a.r};setView(G.current);render();botLater(950,()=>writeCore(a.c,a.r));return;}
  if(a&&a.type==='announce'&&E.canAnnounce(G.rules,cur().sheet,tn,a.r)){tn.announced=a.r;say(G.current,'calls',{row:a.r});saveGame();render();botLater(900,()=>botHold(a.held));return;}
  if(a&&a.type==='hold'&&E.canRollAgain(G.rules,cur().sheet,tn)){botHold(a.held);return;}
  const l=E.legalList(G.rules,cur().sheet,tn);if(l.length)writeCore(l[0].c,l[0].r);
}
function botHold(h){G.turn.held=(h||[]).slice(0,G.rules.dice).map(Boolean);saveGame();render();botLater(750,botRoll);}
function botRoll(){if(!ui.rolling&&E.canRollAgain(G.rules,cur().sheet,G.turn))rollCore(()=>botLater(1000,botStep));}

/* ---------- game end, review, daily, duel ---------- */
function standings(g){return g.players.map((p,i)=>({i,score:E.total(g.rules,p.sheet)})).sort((a,b)=>b.score-a.score);}
function finishGame(){
  cancelBot();
  if((G.mode==='online'||G.mode==='corr')&&(stats.recIds||[]).includes(G.id))return;   /* already counted on this phone */
  if(G.mode==='corr'&&G.corr.status!=='done'&&!G.corr.pend)return;   /* closed before the end: not a finished game */
  const st=standings(G),me=mySeat();
  if(C&&(G.mode!=='online'||(online&&online.host))){C.event('finish',evMode(G));finishStats(G);}   /* several phones: counted once, by the host */
  firstStep('finish');
  stats.played=(stats.played||0)+1;
  if(G.mode==='cpu'&&!prefs.guideDone){prefs.guideDone=true;savePrefs();ui.guideEnd=!G.guided;}
  if(me>=0){const ms=E.total(G.rules,G.players[me].sheet);if(ms>(stats.best||0))stats.best=ms;if(st[0].i===me&&G.players.length>1&&st[0].score>st[1].score)stats.wins=(stats.wins||0)+1;}
  if(botSeats().length){const w=st[0].i,b=isBot(w)?w:someBot(-1);if(b>=0)setTimeout(()=>say(b,b===w?'win':'lose'),900);}
  const many=G.players.length>1;
  if(G.mode==='daily')finishDaily();
  if(G.mode==='dailyp')finishPractice();
  /* Plus is offered once, on the bill after the 10th finished game, and never again (only while Plus is switched on) */
  if(plusLocked()&&plusBuy()&&!prefs.plusAsked&&stats.played>=10){prefs.plusAsked=true;savePrefs();ui.plusAsk=G.id;}
  recordGame(G);
  stampsAfter(G,me);
  if(G.mode==='duel'){stats.duels[G.duel.id]={score:E.total(G.rules,G.players[0].sheet),at:Date.now(),from:G.duel.from||null};}
  saveStats();
  if(G.mode==='duel'){if(G.duel.from)duelAnswer(G);else{const dg=G;duelPost(G).then(()=>frAfterDuel(dg));}}
  const g=G,gid=G.id;
  setTimeout(()=>{if(G===g&&G.id===gid&&G.over&&screen==='game')openModal('result');},1300);
  /* a chapter won: the story's own sound comes first and alone (school bell, contract torn), then the applause */
  const adv=!!(g.campRes&&g.campRes.adv),clap=adv?900+A.chapterMs(g.camp.id):700;
  if(adv)setTimeout(()=>{if(G===g&&screen==='game')A.chapter(g.camp.id);},800);
  if(me>=0&&st[0].i===me){setTimeout(()=>{if(!adv||(G===g&&screen==='game'))A.win();},clap);if(many)setTimeout(()=>{if(screen==='game')FX.confetti(true);},700);}
  else if(me>=0&&many)setTimeout(()=>A.lose(),700);
  if((g.newStamps||[]).length)setTimeout(()=>{if(ui.modal&&ui.modal.kind==='result')A.stamp();},clap+1200);
  startReview(g);
}
function grade(loss){return loss<0.5?'best':loss<3?'good':loss<8?'inacc':loss<20?'mistake':'blunder';}
const GRADE_COL={best:'#4E7A55',good:'#6E8F4A',inacc:'#A07A1E',mistake:'#A5532E',blunder:'#8E2A22'};
function startReview(g){
  const seats=g.players.map((p,i)=>i).filter(i=>g.players[i].kind==='human'&&g.log.some(ev=>ev.p===i));
  g.review=g.review||{};
  seats.forEach(p=>{if(!g.review[p])runReview(g,p);});
}
function runReview(g,p){
  const evs=g.log.filter(ev=>ev.p===p);
  const out={done:false,acc:0,lost:0,luck:0,moves:[],n:0,progress:0};
  g.review[p]=out;
  let i=0,turn=0,accSum=0;
  const step=()=>{
    if(G!==g&&screen==='game'){/* game was left: keep going quietly */}
    const t0=Date.now();
    while(i<evs.length&&Date.now()-t0<30){
      const ev=evs[i++],st={rules:g.rules,sheet:ev.sheet,turn:ev.turn};
      try{
        if(ev.k==='roll'){
          out.luck+=AI.luck(st,ev.out);
          if(ev.turn.roll>=1){const j=AI.judge(st,{type:'hold',held:ev.turn.held});rec(j,{type:'hold',held:ev.turn.held},ev);}
        }else if(ev.k==='write'){turn++;const j=AI.judge(st,{type:'write',c:ev.c,r:ev.r});rec(j,{type:'write',c:ev.c,r:ev.r,roll:ev.turn.roll},ev);}
        else if(ev.k==='ann'){const j=AI.judge(st,{type:'announce',r:ev.r});rec(j,{type:'announce',r:ev.r,held:ev.turn.dice.map(()=>false)},ev);}
      }catch(e){}
    }
    out.progress=evs.length?i/evs.length:1;
    if(i<evs.length){setTimeout(step,0);return;}
    out.acc=out.n?Math.round(accSum/out.n):100;out.done=true;
    out.moves.sort((a,b)=>b.loss-a.loss);out.moves=out.moves.filter(m=>m.loss>=3).slice(0,5);
    if(g.mode!=='online'&&G===g)saveGame();
    if(ui.modal&&ui.modal.kind==='result')renderModal();
  };
  function rec(j,act,ev){
    if(!j)return;
    out.n++;accSum+=Math.max(0,100-4*j.loss);out.lost+=j.loss;
    if(j.loss>=3){const b=j.best;b.roll=ev.turn.roll;out.moves.push({turn:turn+(ev.k==='write'?0:1),loss:j.loss,grade:grade(j.loss),did:describe(act,ev.turn.dice),better:describe(b,ev.turn.dice)});}
  }
  setTimeout(step,50);
}
function dailyToday(){const day=E.localDay();return{day,n:E.dailyNumber(day)};}
/* v12.8: a day's dice come from the date and a secret only the server knows, handed out once that day has begun
   somewhere in the world. The seed is kept on the phone, so a Daily started (or just seen on the home screen) plays
   on without a connection. A server that doesn't know the secret yet answers "no such function": the old seed then. */
const SEEDKEY='jamb4-dseed';
let dSeeds=jget(SEEDKEY,{});if(!dSeeds||typeof dSeeds!=='object'||Array.isArray(dSeeds))dSeeds={};
const seedWait={},seedFail={};
const seedOf=day=>typeof dSeeds[day]==='string'?dSeeds[day]:null;
function keepSeed(day,s){
  if(typeof s!=='string'||!s.startsWith('daily:'+day))return null;
  if(dSeeds[day]!==s){dSeeds[day]=s;const ks=Object.keys(dSeeds).sort();while(ks.length>70)delete dSeeds[ks.shift()];store.set(SEEDKEY,JSON.stringify(dSeeds));}
  return s;
}
function fetchSeed(day,now){
  if(seedOf(day))return Promise.resolve(seedOf(day));
  if(seedWait[day])return seedWait[day];
  if(!C||!C.available()||(!now&&seedFail[day]&&Date.now()-seedFail[day]<30000))return Promise.resolve(null);   /* a tap asks again at once */
  return seedWait[day]=C.rpc('daily_seed',{p_day:day}).then(s=>keepSeed(day,s),e=>{
    const m=String(e&&e.message||'');
    if(e&&(e.code==='PGRST202'||(/daily_seed/.test(m)&&/(find|exist)/i.test(m))))return keepSeed(day,'daily:'+day);
    seedFail[day]=Date.now();return null;
  }).finally(()=>{delete seedWait[day];});
}
/* the home screen and the newspaper show the day's first roll: as soon as the seed is here */
function firstRoll(day){
  const s=seedOf(day);
  if(s)return E.rollDice(E.freshTurn(dailyRules().dice),s,0).dice;
  fetchSeed(day).then(x=>{if(!x)return;if(ui.modal&&ui.modal.kind==='daily')renderModal();else if(screen==='home'&&!ui.modal)renderHome();});
  return null;
}
/* start a Daily (or a practice day) once its seed is here; without a connection, say so */
function withSeed(day,go){
  const s=seedOf(day);if(s){go(s);return;}
  if(ui.seedBusy)return;ui.seedBusy=true;
  fetchSeed(day,true).then(x=>{ui.seedBusy=false;if(!x){toast(t('dailyNet'),true);return;}if(screen!=='game'||!G||G.mode!=='online')go(x);});
}
function dailyRules(){return E.normRules(E.DAILY_RULES);}
function startDaily(){
  const d=dailyToday(),res=stats.daily.results[d.day];
  if(res&&res.done){openModal('daily',{day:d.day});return;}
  const g=loadSlot('daily');
  if(g&&g.daily&&g.daily.day===d.day&&!g.over){openGame(g);return;}
  withSeed(d.day,seed=>{const g2=loadSlot('daily');if(g2&&g2.daily&&g2.daily.day===d.day&&!g2.over){openGame(g2);return;}
    openGame(makeGame('daily',dailyRules(),[{name:myName()||null,kind:'human'}],{seed,daily:d}));});
}
function qualityGrid(rules,sheet){
  const par=AI.parsFor(rules).S,out=[];
  for(const c of rules.cols)ROWS.forEach((r,ri)=>{
    const v=sheet[c][r];if(v==null){out.push(0);return;}
    if(ri===7){out.push(v<=par[7]?2:1);return;}
    out.push(v===0?0:(v>=par[ri]*1.25?2:1));
  });
  return out;
}
/* the Daily again for practice (free for everyone since v13), today's after playing it, or a missed day of the last 30. Never sent, never ranked. */
/* k calendar days back (by date, not by 24-hour steps, which slip a day near midnight across a clock change) */
const daysAgo=k=>{const n=new Date();return E.localDay(new Date(n.getFullYear(),n.getMonth(),n.getDate()-k,12));};
function practiceDays(){
  const out=[],today=E.localDay();
  for(let k=1;k<=30;k++){const day=daysAgo(k),r=stats.daily.results[day];if(!(r&&r.done))out.push(day);}
  return out.filter(d=>d<today);
}
function startPractice(day){
  if(plusLocked()){pushBack();openModal('plus');return;}
  const today=E.localDay(),ok=day===today?!!(stats.daily.results[today]&&stats.daily.results[today].done):practiceDays().includes(day);
  if(!ok)return;
  const g=loadSlot('dailyp');
  if(g&&g.daily&&g.daily.day===day&&!g.over){openGame(g);return;}
  withSeed(day,seed=>openGame(makeGame('dailyp',dailyRules(),[{name:myName()||null,kind:'human'}],{seed,daily:{day,n:E.dailyNumber(day),practice:true}})));
}
function finishPractice(){
  const day=G.daily.day,score=E.total(G.rules,G.players[0].sheet);
  const P=stats.daily.practice=stats.daily.practice||{},p=P[day]||(P[day]={best:0,n:0,prof:null});
  p.best=Math.max(p.best||0,score);p.n=(p.n||0)+1;p.last=score;
  const keys=Object.keys(P).sort();while(keys.length>40)delete P[keys.shift()];
  saveStats();
  if(p.prof==null)profPlay(G.seed,G.rules,sc=>{const q=(stats.daily.practice||{})[day];if(q){q.prof=sc;saveStats();}if(ui.modal&&ui.modal.kind==='result')renderModal();});
}
function practiceHTML(day){
  const today=E.localDay(),r=stats.daily.results[day],P=stats.daily.practice||{},lock=plusLocked()?'<i class="pmark xs" aria-hidden="true">Plus</i>':'';
  let h='';
  if(day===today&&r&&r.done)h+=`<button type="button" class="btnInk plusbtn" data-act="dailyp" data-day="${day}">${esc(t('plusDaily'))}${lock}</button>${P[day]?`<p class="fine" style="text-align:center">${esc(t('practiceBest',{s:fmt(P[day].best)}))}</p>`:''}`;
  if(day===today){
    const miss=practiceDays();
    if(miss.length)h+=`<h3>${esc(t('missedDays'))}${lock}</h3><p class="fine">${esc(t('missedNote'))}</p><div class="missed">${miss.map(d=>{const dt=new Date(d+'T12:00:00');return `<button type="button" data-act="dailyp" data-day="${d}"><b>${dt.getDate()}.${dt.getMonth()+1}.</b><small>${P[d]?fmt(P[d].best):'·'}</small></button>`;}).join('')}</div>`;
  }
  return h?`<div class="practice">${h}</div>`:'';
}
function finishDaily(){
  const d=G.daily,score=E.total(G.rules,G.players[0].sheet);
  const prev=stats.daily.last;
  const yest=daysAgo(1);
  stats.daily.streak=prev===yest?(stats.daily.streak||0)+1:(prev===d.day?stats.daily.streak||1:1);
  stats.daily.last=d.day;stats.daily.maxStreak=Math.max(stats.daily.maxStreak||0,stats.daily.streak||0);
  /* the moves are kept with the result, checked here first: played again from the list they must give the same score */
  const moves=dailyMoves(G),again=E.replayMoves(G.rules,G.seed,moves);
  stats.daily.results[d.day]={done:true,score,n:d.n,grid:qualityGrid(G.rules,G.players[0].sheet),prof:null,moves:again&&again.total===score?moves:null,at:Date.now(),seed:G.seed};
  const keys=Object.keys(stats.daily.results).sort();while(keys.length>60)delete stats.daily.results[keys.shift()];
  saveStats();clearSlot('daily');
  delete boards['d'+d.day];delete boards['w'+d.day];delete boards['a'+d.day];sendDailies().then(acctUI);
  profPlay(G.seed,G.rules,s=>{const r=stats.daily.results[d.day];if(r){r.prof=s;if(r.score>s)giveStamp('dailyprof',G&&G.daily&&G.daily.day===d.day?G:null);saveStats();}if(ui.modal&&(ui.modal.kind==='result'||ui.modal.kind==='daily'))renderModal();if(screen==='home')renderHome();});
}
function profPlay(seed,rules,cb){
  const sheet=E.newSheet(rules);let tn=0;
  const step=()=>{
    if(E.full(rules,sheet)){cb(E.total(rules,sheet));return;}
    let turn=E.rollDice(E.freshTurn(rules.dice),seed,tn);
    for(let guard=0;guard<6;guard++){
      const a=AI.decide({rules,sheet,turn},'profesor');if(!a)break;
      if(a.type==='write'){sheet[a.c][a.r]=E.score(rules,a.r,turn.dice,turn.roll);break;}
      if(a.type==='announce')turn.announced=a.r;
      turn.held=a.held;turn=E.rollDice(turn,seed,tn);
    }
    tn++;setTimeout(step,0);
  };
  setTimeout(step,30);
}
const baseUrl=()=>location.origin+location.pathname;
function dailyShareText(day){
  const r=stats.daily.results[day];if(!r)return '';
  const sq=r.grid.map(q=>q===2?'🟨':q===1?'🟦':'⬜').join('');
  return `${t('daily')} · ${dateLabel(day)} · ${r.score}\n${sq}${r.prof!=null?'\n'+t('profScore',{s:r.prof}):''}${day===E.localDay()?'\n'+t('dailyAsk'):''}\n${baseUrl()}?daily=1`;
}
/* (loadPic: by address; loadImg further down reads a photo file. Both were once called loadImg, so the share picture lost its scene.) */
/* the Daily result as a picture: the front of the café (the name on its board, the cup on its hanging sign), the slip
   with the score, and the squares */
function loadPic(src){return new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=rej;i.src=src;});}
/* the name in raised letters, laid onto a board given as four corners (top-left, top-right, bottom-right, bottom-left):
   drawn flat once, then copied across in thin strips, each stretched to the board's height at that point */
function drawSign(x,q,fam){
  const off=document.createElement('canvas');off.width=1000;off.height=200;const o=off.getContext('2d');
  o.font=`800 138px ${fam}`;o.textAlign='center';o.textBaseline='middle';o.letterSpacing='1.6px';
  const em=138,txt='Yamb Café',cx=500,cy=97;
  o.save();o.shadowColor='rgba(10,20,22,.55)';o.shadowBlur=em*.12;o.shadowOffsetY=em*.1;o.fillStyle='#7A5D23';o.fillText(txt,cx,cy+em*.06);o.restore();
  [['#7A5D23',.06],['#97742C',.048],['#B38A36',.036],['#C9A24B',.024],['#E2C574',.012]].forEach(([c,d])=>{o.fillStyle=c;o.fillText(txt,cx,cy+em*d);});
  o.fillStyle='#F4E7C6';o.fillText(txt,cx,cy);
  const [p0,p1,p2,p3]=q,lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],S=2;
  for(let u=0;u<1000;u+=S){
    const t=u/1000,top=lerp(p0,p1,t),bot=lerp(p3,p2,t),t2=(u+S)/1000,top2=lerp(p0,p1,t2);
    x.drawImage(off,u,0,S,200,top[0],top[1],top2[0]-top[0]+.6,bot[1]-top[1]);
  }
}
async function dailyImage(day){
  const r=stats.daily.results[day];if(!r)return null;
  const W=1080,H=1350,cv=document.createElement('canvas');cv.width=W;cv.height=H;const x=cv.getContext('2d');
  const css=getComputedStyle(document.documentElement),fam=v=>(css.getPropertyValue(v)||'').trim();
  const fUI=fam('--f-ui')||'sans-serif',fR=fam('--f-receipt')||'monospace',fS=fam('--f-serif')||'serif';
  try{await Promise.all([`600 30px ${fUI}`,`400 30px ${fR}`,`700 64px ${fS}`,`800 138px ${fS}`].map(f=>document.fonts.load(f,'Yamb Café 0123')));}catch(e){}
  x.fillStyle='#F4EFE6';x.fillRect(0,0,W,H);
  const sc=W/768,top=150,hh=700;
  try{
    const img=await loadPic('art/shop/phone-768.webp');
    x.drawImage(img,0,top,768,hh/sc,0,0,W,hh);
    const gr=x.createLinearGradient(0,hh-220,0,hh);gr.addColorStop(0,'rgba(244,239,230,0)');gr.addColorStop(1,'#F4EFE6');x.fillStyle=gr;x.fillRect(0,hh-220,W,220);
    drawSign(x,SIGNQ.phone.map(([u,v])=>[u*W,(v*1376-top)*sc]),fS);
    const cup=await loadPic('art/cup/1.webp'),cw=.12*W,chh=cw*cup.height/cup.width;
    x.save();x.shadowColor='rgba(0,0,0,.35)';x.shadowBlur=12;x.shadowOffsetY=6;x.drawImage(cup,.7878*W-.383*cw,(.3445*1376-top)*sc-.5*chh,cw,chh);x.restore();
  }catch(e){console.warn('share picture: scene',e);}
  const cx=110,cy=520,cw=860,ch=740,mid=cx+cw/2;
  x.save();x.shadowColor='rgba(70,50,30,.32)';x.shadowBlur=44;x.shadowOffsetY=18;x.fillStyle='#FFFCF6';
  x.beginPath();x.roundRect?x.roundRect(cx,cy,cw,ch,28):x.rect(cx,cy,cw,ch);x.fill();x.restore();
  const line=y=>{x.strokeStyle='#D8CFC2';x.setLineDash([10,8]);x.lineWidth=3;x.beginPath();x.moveTo(cx+56,y);x.lineTo(cx+cw-56,y);x.stroke();x.setLineDash([]);};
  x.textAlign='center';x.fillStyle='#C25A3C';x.font=`600 30px ${fUI}`;x.fillText(t('daily').toUpperCase().split('').join(String.fromCharCode(8202,8202)),mid,cy+82);
  x.fillStyle='#2A1A12';x.font=`700 64px ${fS}`;x.fillText(t('dailyTitle'),mid,cy+158);
  x.fillStyle='#6E5D4E';x.font=`400 30px ${fR}`;x.fillText(dateLabel(day),mid,cy+208);
  line(cy+248);
  const q=['#D8CFC2','#2F5A5E','#E0A800'],n=r.grid.length,sz=Math.min(46,Math.floor((cw-112-(n-1)*8)/n)),gw=n*sz+(n-1)*8;
  r.grid.forEach((v,i)=>{x.fillStyle=q[v]||q[0];x.fillRect(mid-gw/2+i*(sz+8),cy+284,sz,sz);});
  line(cy+372);
  const row=(label,val,y,big)=>{x.textAlign='left';x.fillStyle='#2A1A12';x.font=`${big?700:400} ${big?44:34}px ${fR}`;x.fillText(label,cx+64,y);x.textAlign='right';x.font=`700 ${big?72:38}px ${fR}`;x.fillText(String(val),cx+cw-64,y+(big?10:0));};
  row(t('total').toUpperCase(),r.score,cy+462,true);
  if(r.prof!=null)row(CHARS.profesor.name,r.prof,cy+542);
  row(t('streakShort'),stats.daily.streak||1,cy+602);
  line(cy+650);
  x.textAlign='center';x.fillStyle='#6E5D4E';x.font=`400 28px ${fR}`;x.fillText(t('dailySame'),mid,cy+704);
  x.fillStyle='#2A1A12';x.font=`700 38px ${fS}`;x.fillText('Yamb Café',mid,cy+ch+64);
  return new Promise(res=>cv.toBlob(b=>res(b),'image/png'));
}
async function shareDaily(day){
  const text=dailyShareText(day);
  try{
    const blob=await dailyImage(day);
    if(blob){
      const file=new File([blob],'jamb-daily-'+day+'.png',{type:'image/png'});
      if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],text});return;}
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file.name;document.body.appendChild(a);a.click();
      setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},3000);
      try{await navigator.clipboard.writeText(text);}catch(e){}
      toast(t('savedPic'));return;
    }
  }catch(e){if(e&&e.name==='AbortError')return;}
  shareText(text,'');
}
function startDuel(quick){
  const id=uid()+uid();
  const rules=quick?E.normRules({cols:['free']}):prefs.rules;
  openGame(makeGame('duel',rules,[{name:myName()||null,kind:'human'}],{seed:'duel:'+id,duel:{id,quick:!!quick,from:null}}));
}
function duelLink(){
  const me=E.total(G.rules,G.players[0].sheet),o={i:G.duel.id,r:E.encodeRules(G.rules),n:myName()||t('player',{n:1}),s:me};
  if(G.duel.from)o.vs={n:G.duel.from.n||G.duel.from.name,s:G.duel.from.s!=null?G.duel.from.s:G.duel.from.score};
  else if(stats.duels[G.duel.id]&&stats.duels[G.duel.id].kept)o.c=1;   /* the result will come back by itself */
  return location.origin+'/d/?duel='+duelCode(o);
}
/* A duel link is kept short (v12.3): id.rules.score.flag (c or 0).name[.their name.their score], the names in base64url.
   A long run of letters (the whole challenge as one block, as before) made some messengers drop the link preview.
   Links of the old kind still open. */
const b64n=s=>btoa(unescape(encodeURIComponent(s))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
function unb64n(s){try{s=String(s||'').replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';return decodeURIComponent(escape(atob(s)));}catch(e){return '';}}
function duelCode(o){
  const a=[o.i,rulesCode(E.decodeRules(o.r)||E.normRules({})),o.s,o.c?'c':'0',b64n(String(o.n||''))];
  if(o.vs)a.push(b64n(String(o.vs.n||'')),o.vs.s);
  return a.join('.');
}
/* rules in a link: a ready-made set by its name (quick, family…), anything else as before */
function rulesCode(r){const k=Object.keys(E.PRESETS).find(k=>E.sameRules(E.presetRules(k),r));return k||E.encodeRules(r);}
function readRules(s){s=String(s||'');return /^[a-z]+$/.test(s)&&E.PRESETS[s]?E.presetRules(s):E.decodeRules(s);}
function readDuel(code){
  const v=String(code||'').trim();
  if(!v.includes('.'))return E.decodeObj(v);
  const a=v.split('.');if(a.length<5||!/^[A-Za-z0-9]{6,40}$/.test(a[0])||!/^[A-Za-z0-9_-]*$/.test(a[1]))return null;
  const rr=readRules(a[1]);if(!rr)return null;
  const o={i:a[0],r:E.encodeRules(rr),s:parseInt(a[2],10)||0,n:unb64n(a[4])};
  if(a[3]==='c')o.c=1;
  if(a.length>=7)o.vs={n:unb64n(a[5]),s:parseInt(a[6],10)||0};
  return o;
}
function acceptDuel(o){
  const rules=E.decodeRules(o.r)||prefs.rules;
  openGame(makeGame('duel',rules,[{name:myName()||null,kind:'human'}],{seed:'duel:'+o.i,duel:{id:o.i,quick:rules.cols.length===1,from:{n:o.n,s:o.s,c:!!o.c}}}));
}
/* A signed-in challenger's duel is kept in the database (duel_post), and its link says so (c:1). Whoever plays it from
   the link leaves a name and a score there (duel_answer, signed in or not), which the challenger sees on the home screen,
   in "Your duels" and, with notifications on, as a message. Links keep working as before for everyone else. */
const DUEL_DAYS=30*864e5;
async function duelPost(g){
  if(!C||!C.available()||!acctOn()||!g||!g.duel||g.duel.from)return false;
  const id=g.duel.id;if(stats.duels[id]&&stats.duels[id].kept)return true;
  try{
    const x=await C.rpc('duel_post',{p_id:id,p_score:E.total(g.rules,g.players[0].sheet),p_rules:E.encodeRules(g.rules)});
    if(x&&x.kept){if(stats.duels[id]){stats.duels[id].kept=true;saveStats();}prefs.duelOut=Date.now();savePrefs();if(ui.modal&&ui.modal.kind==='result')renderModal();return true;}
  }catch(e){}
  return false;
}
async function duelAnswer(g){
  if(!C||!C.available()||!g||!g.duel||!g.duel.from||!g.duel.from.c)return false;
  const id=g.duel.id;if(stats.duels[id]&&stats.duels[id].told)return true;
  try{
    const x=await C.rpc('duel_answer',{p_id:id,p_device:prefs.cid,p_name:myName()||'',p_score:E.total(g.rules,g.players[0].sheet)});
    if(x&&x.kept){if(stats.duels[id]){stats.duels[id].told=true;saveStats();}return true;}
  }catch(e){}
  return false;
}
/* the challenger's duels with their answers; asked on the home screen (each minute at most while duels are out) */
async function loadDuels(force){
  if(!C||!C.available()||!acctOn())return;
  const b=boards.duels,out=prefs.duelOut&&Date.now()-prefs.duelOut<DUEL_DAYS;
  if(b&&b.loading)return;
  if(b&&!force&&Date.now()-b.at<(out?60000:600000))return;
  const before=duelNews().length;
  boards.duels={at:b?b.at:0,data:b?b.data:null,loading:true};
  try{boards.duels={at:Date.now(),data:await C.rpc('my_duels',{})};}catch(e){boards.duels={at:Date.now(),data:b?b.data:null,err:true};}
  if(ui.modal&&['dvoboji','duel'].includes(ui.modal.kind))renderModal();
  if(screen==='home'&&duelNews().length!==before)renderHome();
}
function duelNews(){
  const d=boards.duels&&boards.duels.data,out=[];if(!d||!acctOn())return out;
  for(const x of d)for(const a of x.answers||[])if(!a.seen)out.push({id:x.id,mine:x.score,name:a.name,score:a.score,at:a.at});
  return out.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
}
function duelNewsHTML(){
  const n=duelNews();if(!n.length)return '';
  const a=n[0],more=n.length>1?' '+t('duelMore',{n:n.length-1}):'';
  return `<div class="tagcard duelnews"><span class="tt"><span class="tl">${esc(t('duelNewT'))}</span><span class="tm">${esc(a.name||t('duelFriend'))} ${fmt(a.score)} · ${esc(t('dnYou'))} ${fmt(a.mine)}${esc(more)}</span></span>
    <span class="tb"><button type="button" class="sbtn" data-act="open" data-k="dvoboji">${esc(t('duelSee'))}</button><button type="button" class="sbtn ghost" data-act="duelsok" aria-label="${esc(t('close'))}">×</button></span></div>`;
}
async function duelsSeen(){
  const d=boards.duels&&boards.duels.data;if(d)for(const x of d)for(const a of x.answers||[])a.seen=true;
  try{await C.rpc('duels_seen',{p_id:null});}catch(e){}
}
function duelsHTML(m){
  let h=head(t('duelMine'));
  if(!acctOn())return h+`<p class="fine">${esc(t('duelMineSignIn'))}</p>`+gbtn();
  if(!m.asked){m.asked=true;loadDuels(true);}
  const d=boards.duels&&boards.duels.data;
  if(!d)return h+`<p class="fine">${esc(boards.duels&&boards.duels.err?t('boardOff'):t('boardWait'))}</p>`;
  if(!m.fresh){m.fresh=new Set(duelNews().map(a=>a.id+'|'+a.at));if(m.fresh.size)setTimeout(()=>{duelsSeen();if(screen==='home')renderHome();},400);}
  if(!d.length)return h+`<p class="fine">${esc(t('duelMineNone'))}</p><button type="button" class="btnRed" data-act="open" data-k="duel">${esc(t('startDuel'))}</button>`;
  h+=`<p class="fine">${esc(t('duelDays'))}</p>`+d.map(x=>{
    const r=E.decodeRules(x.rules),ans=x.answers||[];
    return `<div class="slip duelcard"><div class="dch"><b>${esc(dateLabel(E.localDay(new Date(x.at))))}</b>${r?`<small>${esc(rulesBrief(r))}</small>`:''}<span class="dcme">${esc(t('dcMine'))} <b>${fmt(x.score)}</b></span></div>`+
      (ans.length?`<ul class="dcans">${ans.map(a=>{const w=x.score>a.score?'won':x.score<a.score?'lost':'draw';
        return `<li class="${w}${m.fresh.has(x.id+'|'+a.at)?' new':''}"><span>${esc(a.name||t('duelFriend'))}</span><b>${fmt(a.score)}</b><i>${esc(t('dn_'+w))}</i></li>`;}).join('')}</ul>`
        :`<p class="fine">${esc(t('duelNobody'))}</p>`)+`</div>`;
  }).join('');
  return h;
}

/* ---------- screens ---------- */
function showScreen(s){
  if(s==='home'&&ui.fresh&&screen==='game'){ui.fresh=false;prefs.screen='home';savePrefs();location.reload();return;}   /* a newer version arrived during the game */
  if(s!=='game')cupCancel();
  screen=s;prefs.screen=s;prefs.mode=G?G.mode:null;savePrefs();setTimeout(frFab,0);
  if(s!=='game'&&acctOn()&&frData())setTimeout(()=>{const d=frData();if(d&&screen!=='game')frTake(Object.assign({},d,{answers:[]}));},400);   /* an invite that waited for the game to end */
  $('home').hidden=s!=='home';$('game').hidden=s!=='game';$('tray').hidden=s!=='game';
  document.body.classList.toggle('atTable',s==='game');   /* the game is played on the dark table; everything else is daylight */
  const tc=document.querySelector('meta[name=theme-color]');if(tc)tc.content=s==='game'?'#182729':'#F4EFE6';
  document.documentElement.lang=I.locale(prefs.lang);
  applyAudio();
  if(s==='home'){A.motion.stop();renderHome();FX.enter($('home'));}else{render();setupMotion();FX.enter($('game'));FX.enter($('tray'),'trayin');}
  try{window.scrollTo(0,0);}catch(e){}
}
/* visitor numbers, coming back (v13.1). The game keeps with its own stats the Monday of the week it was last played
   (stats.wk) and of the week it was first played (stats.wk0). The first time it is played in a week it sends one count:
   new (never played before), back (played last week too) or gap (played before, not last week), and how many weeks
   ago it was first played. Nothing that tells one device from another is sent. */
function monday(d){const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()-((x.getDay()+6)%7));return E.localDay(x);}
function weeksApart(a,b){return Math.round((Date.parse(b)-Date.parse(a))/(7*864e5));}
function weekMark(){
  const now=new Date(),wk=monday(now);
  if(stats.wk===wk)return;
  const prev=monday(new Date(now.getFullYear(),now.getMonth(),now.getDate()-7));
  const mode=!stats.wk?(stats.nv&&!stats.played?'new':'gap'):stats.wk===prev?'back':'gap';
  if(!stats.wk0)stats.wk0=stats.nv&&!stats.played?wk:'pre';
  const n=stats.wk0==='pre'?-1:weeksApart(stats.wk0,wk);
  stats.wk=wk;saveStats();
  if(C){C.event('week',mode);C.stats([['age',n<0?'pre':n>=8?'8plus':n>=4?'4to7':String(n),1]]);}
  if(mode==='back'&&n===1)firstStep('week2');
}
/* a new device's first steps, each counted once: first visit, first game, first game finished, another game, another day,
   the week after the first. Only for devices first seen from v13.1 (stats.nv), so older ones never look new. */
function firstStep(k){
  if(!stats.nv)return;
  stats.fsteps=stats.fsteps||{};
  if(stats.fsteps[k])return;
  stats.fsteps[k]=1;saveStats();
  if(C)C.stats([['first',k,1]]);
}
/* a game is being played on this device (any mode, also a guest at a game on several phones) */
function played(g){
  if(!g||g.over)return;
  weekMark();
  if(!stats.nv)return;
  const fs=stats.fsteps||{},day=E.localDay();
  if(fs.start&&fs.finish&&g.id!==stats.g1)firstStep('again');
  if(!fs.start){stats.g1=g.id;firstStep('start');}
  if(!stats.d0){stats.d0=day;saveStats();}else if(stats.d0!==day)firstStep('day2');
}
/* a game left before its end: how far it got (the player's own sheet, or the first one's), by quarter */
/* the kind of game in the visitor numbers: a story chapter is its own kind, not a plain game against the computer */
const evMode=g=>g.slot==='camp'?'story':g.mode;
function countQuit(g){
  if(!C||!g||g.over||g.mode==='online')return;
  const me=g.mode==='cpu'?g.players.findIndex(p=>p.kind==='human'):0,p=g.players[me>=0?me:0];if(!p)return;
  const f=E.filled(g.rules,p.sheet),all=E.boxes(g.rules),q=f===0?'none':'q'+Math.min(4,1+Math.floor(4*f/all));
  C.stats([['quit',evMode(g)+'-'+q,1]]);
}
/* visitor numbers: what was chosen for this game (once per game, by the device that runs it) and what was used in it */
function rulesTag(g){if(g.mode==='daily'||g.mode==='dailyp')return 'daily';for(const p of ['classic','quick','family','six','full'])if(E.sameRules(g.rules,E.presetRules(p)))return p;return 'custom';}
/* A start counts once for each game, even if it is opened again later without a move made (kept on the device).
   A game on several phones counts once, on the host's phone, when it really starts with everyone at the table:
   not a waiting room nobody came to, not each phone that joins, not a phone that comes back to it. */
function countStart(g){
  if(!g||!g.id)return;
  played(g);
  stats.startIds=stats.startIds||[];
  if(stats.startIds.includes(g.id))return;
  stats.startIds.push(g.id);while(stats.startIds.length>40)stats.startIds.shift();saveStats();
  if(C){C.event('start',evMode(g));startStats(g);}
}
function startStats(g){
  const it=[['rules',rulesTag(g),1],['players',String(g.players.length),1]];
  g.players.forEach(p=>{if(p.kind==='cpu'&&p.char)it.push(['opp',p.char,1]);});
  C.stats(it);
}
function tally(k){if(!G)return;if(!ui.tally||ui.tally.id!==G.id)ui.tally={id:G.id,hint:0,emo:0};ui.tally[k]++;}
function finishStats(g){
  const it=[],min=Math.round((Date.now()-(g.created||Date.now()))/60000),tl=ui.tally&&ui.tally.id===g.id?ui.tally:null;
  if(min>=1&&min<=180)it.push(['len',evMode(g),min]);          /* a game left open for days says nothing about its length */
  if(tl&&tl.hint)it.push(['hint',evMode(g),tl.hint]);
  if(tl&&tl.emo)it.push(['emo',evMode(g),tl.emo]);
  C.stats(it);
}
function openGame(g){
  cancelBot();
  if(g.mode!=='online'&&g.mode!=='puzzle'&&!g.over&&!(g.log&&g.log.length)){const old=loadSlot(g.slot||g.mode);if(old&&old.id!==g.id&&!old.over&&progress(old)>0)countQuit(old);}
  if(g.mode==='puzzle')weekMark();else played(g);
  if(G&&G.mode==='online'&&g.mode!=='online'){destroyPeer();online=null;}
  if(g.mode!=='online'&&g.mode!=='puzzle'&&!g.over&&!(g.log&&g.log.length)){countStart(g);A.start();}
  G=g;ui.gKey=null;ui.sel=null;ui.tip=null;ui.tipText='';ui.botPick=null;ui.just=null;ui.view=null;ui.peek=null;ui.pick=-1;ui.bubble=null;
  ui.rollNext=null;ui.holdTurn=null;ui.forcing=false;ui.awayShown=false;net.away=null;if(g.mode!=='online')net.skip.clear();
  if(G.mode==='pp'&&timerSec(G)&&!G.paused&&!G.over)startClock(G);
  closeModal();showScreen('game');
  if(G.mode!=='online')saveGame();
  if(progress(G)===0&&G.mode!=='online'){const b=someBot(-1),gg=G;if(b>=0)setTimeout(()=>{if(G!==gg)return;if(gg.guided)sayText(b,t('gHello'),9000);else say(b,'greet');},500);}
  maybeBot();
}
function progress(g){return g.players.reduce((a,p)=>a+E.filled(g.rules,p.sheet),0);}
function goHome(){
  cancelBot();A.rattleStop();
  if(G){
    if(G.mode==='online'){if(G.over)clearOnline();else saveOnline();destroyPeer();online=null;net.state='idle';}
    else if(G.over)clearSlot(G.slot||G.mode);else saveGame();
  }
  closeModal();showScreen('home');
}
function endSaved(m){
  if(m!=='online')countQuit(loadSlot(m));
  if(m==='online'){clearOnline();if(G&&G.mode==='online'){destroyPeer();online=null;}}
  else clearSlot(m);
  ui.endAsk=null;
  if(screen==='game'&&G&&(G.slot||G.mode)===m){G=null;closeModal();showScreen('home');}else renderHome();
}
function resumeSaved(m){
  if(m==='online'){const s=loadOnline();if(s)resumeOnline(s);return;}
  const g=loadSlot(m);if(g)openGame(g);
}
function rematch(){
  if(!G)return;
  if(G.mode==='corr'){const refs=G.players.filter((p,i)=>i!==G.corr.me&&!p.left&&p.cid).map(p=>p.cid);if(refs.length)corrNew(refs,G.rules);else{goHome();openModal('corr');}return;}
  const plist=G.players.map(p=>({name:p.name,kind:p.kind,char:p.char,cid:p.cid}));
  const st=((G.starter||0)+1)%plist.length;
  if(G.mode==='online'){
    if(!G.over)return;
    const g=makeGame('online',G.rules,plist,{code:G.code,status:'playing',rev:G.rev||0,pos:G.pos,timer:G.timer||null});g.starter=st;g.current=st;startClock(g);if(G.ref)g.ref=G.ref;
    cancelBot();for(const k of Object.keys(G))delete G[k];Object.assign(G,g);   /* same game object, so the other phones' moves keep landing in it */
    ui.view=st;ui.sel=null;ui.just=null;saveGame();closeModal();render();if(online&&online.host)countStart(G);maybeBot();return;
  }
  const g=makeGame(G.mode,G.rules,plist,Object.assign({timer:G.timer||null},G.camp?{camp:G.camp,slot:G.slot}:{}));g.starter=st;g.current=st;g.view=st;startClock(g);
  openGame(g);
}

/* ---------- rendering helpers ---------- */
/* every die in the game is one of the six porcelain cup-dice (art/cup), loaded up front so rolls never flash.
   The score sheet's row labels keep the small painted die faces (art/dice): at that size they read better. */
/* v15.10: testers found the first dotted cups easier to read, so they are the dice again (big pips, seen from the side);
   the cream cups from above (art/cup2) are kept for later. */
const OLDCUPS=true;
const DICE=[0,1,2,3,4,5,6].map(v=>v?`art/${LOOK16&&!OLDCUPS?'cup2':'cup'}/${v}.webp`:'');
const FACES=[0,1,2,3,4,5,6].map(v=>v?`art/dice/${v}.webp`:'');
/* v12.9.1: the loaded pictures are kept (a picture nobody holds can be dropped from memory by the phone, and the next
   roll then showed an empty spot until it was decoded again) and decoded before the first roll */
const KEEP=[];
DICE.concat(LOOK16?[OLDCUPS?'art/cup/spin.webp':'art/cup2/spin.webp','art/saucer2.webp','art/marble.webp','art/pad.webp','art/mat.webp']:['art/tray.webp','art/saucer.webp','art/cup/spin.webp']).forEach(s=>{if(!s)return;const im=new Image();im.src=s;KEEP.push(im);if(im.decode)im.decode().catch(()=>{});});
/* the column arrows, drawn: phones draw ↕ in their own font or as an emoji (iPhone), and the game's fonts draw them unevenly */
const ARW=(x,down,w)=>down?`<path d="M${x} 4v16M${x-w} ${20-w}l${w} ${w} ${w} -${w}"/>`:`<path d="M${x} 20V4M${x-w} ${4+w}l${w} -${w} ${w} ${w}"/>`;
const COLSVG={down:ARW(12,1,5),up:ARW(12,0,5),free:'<path d="M12 3v18M7 8l5-5 5 5M7 16l5 5 5-5"/>',
  mid:ARW(7.5,0,3.6)+ARW(16.5,1,3.6),tomid:ARW(7.5,1,3.6)+ARW(16.5,0,3.6)};
function colIcon(c){
  const d=COLSVG[c];if(!d)return esc(E.COLS[c]&&E.COLS[c].sym||'');
  return `<svg class="csvg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
}
function pipsHTML(v){
  if(!v)return '';
  return `<img class="dface" src="${DICE[v]}" alt="" width="192" height="169" decoding="sync" draggable="false">`;
}
const mdie=v=>`<span class="mdie" aria-hidden="true">${pipsHTML(v)}</span>`;
/* the sheet's upper rows are labelled with the same painted dice */
function miniFace(v){return `<img class="mini" src="${FACES[v]}" alt="" aria-hidden="true" width="48" height="48" draggable="false">`;}
/* painted café objects for the home buttons (rebrand step 4): a cap on a hook = profile, a menu stand = language, a coffee grinder = settings */
const PICON={cap:'<span class="pico"><img src="art/ic-cap.webp" alt=""></span>',grinder:'<span class="pico"><img src="art/ic-grinder.webp" alt=""></span>'};
const ICON={
  pen:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.2-4.6L15.8 4.8a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.6 18.8z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M14 6.6l3.4 3.4" stroke="currentColor" stroke-width="2"/></svg>',
  /* v15.11: the round Roll button on phones: two cups' dice tumbling out, with motion lines */
  toss:'<svg viewBox="0 0 40 40" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M3.5 15h7M2 21h6.5M4 27h5" opacity=".75"/></g><g transform="rotate(-16 26 24)"><rect x="15.5" y="13.5" width="19" height="19" rx="4.2" fill="currentColor"/><g fill="var(--tossInk,#B5523B)"><circle cx="20.3" cy="18.3" r="1.9"/><circle cx="25" cy="23" r="1.9"/><circle cx="29.7" cy="27.7" r="1.9"/></g></g><g transform="rotate(22 17 9)"><rect x="11.2" y="3.2" width="11.6" height="11.6" rx="2.8" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="17" cy="9" r="1.6" fill="currentColor"/></g></svg>',
  spark:'<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5c.5 4.6 2.4 6.6 7 7.1v.8c-4.6.5-6.5 2.5-7 7.1h-.8c-.5-4.6-2.4-6.6-7-7.1v-.8c4.6-.5 6.5-2.5 7-7.1z"/><path d="M19 15.5c.2 1.8 1 2.6 2.8 2.8v.4c-1.8.2-2.6 1-2.8 2.8h-.4c-.2-1.8-1-2.6-2.8-2.8v-.4c1.8-.2 2.6-1 2.8-2.8z"/></svg>',
  friends:'<svg class="fabico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="8" r="3.4"/><path d="M2.8 19.5c.6-3.4 3.2-5.4 6.2-5.4s5.6 2 6.2 5.4"/><circle cx="17" cy="9.2" r="2.7"/><path d="M16.4 14.2c2.6.1 4.4 1.8 4.9 4.6"/></svg>',
  gear:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="M9.9 4.6 L10.2 1.7 L13.8 1.7 L14.1 4.6 L15.8 5.3 L18.0 3.5 L20.5 6.0 L18.7 8.2 L19.4 9.9 L22.3 10.2 L22.3 13.8 L19.4 14.1 L18.7 15.8 L20.5 18.0 L18.0 20.5 L15.8 18.7 L14.1 19.4 L13.8 22.3 L10.2 22.3 L9.9 19.4 L8.2 18.7 L6.0 20.5 L3.5 18.0 L5.3 15.8 L4.6 14.1 L1.7 13.8 L1.7 10.2 L4.6 9.9 L5.3 8.2 L3.5 6.0 L6.0 3.5 L8.2 5.3Z"></path><circle cx="12" cy="12" r="3.2"></circle></svg>',
  back:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M10 3L5 8l5 5"></path></svg>',
  chev:'<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M6 3l5 5-5 5"></path></svg>',
  zoom:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"></circle><path d="M15.5 15.5 21 21M8 10.5h5M10.5 8v5"></path></svg>',
  smile:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M8 14.5c1 1.4 2.4 2.1 4 2.1s3-.7 4-2.1"></path><circle cx="9" cy="10" r="1.1" fill="currentColor" stroke="none"></circle><circle cx="15" cy="10" r="1.1" fill="currentColor" stroke="none"></circle></svg>',
  pause:'<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"></rect><rect x="14" y="5" width="4" height="14" rx="1"></rect></svg>',
  bulb:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1.3 1.7 1.5 2.5h5c.2-.8.7-1.7 1.5-2.5A6 6 0 0 0 12 3z"></path></svg>',
  cam:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"></path><circle cx="12" cy="13" r="3.5"></circle></svg>',
  user:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"></circle><path d="M4 20.5c1.1-3.7 4.2-5.7 8-5.7s6.9 2 8 5.7"></path></svg>',
  trophy:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z"></path><path d="M17 6h3v1a3 3 0 0 1-3 3M7 6H4v1a3 3 0 0 0 3 3"></path></svg>',
  ask:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M9.6 9.2a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .9-1 1.6v.4"></path><path d="M12 17h.01"></path></svg>',
  arrow:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"></path></svg>',
  book:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"></path><path d="M4 19V5"></path></svg>'
};
function dots(level){let s='<span class="dots" aria-hidden="true">';for(let i=0;i<5;i++)s+=`<i class="${i<=level?'on':''}"></i>`;return s+'</span>';}
const offLine=r=>t('rowsNo',{l:r.off.map(rowName).join(', ')});
function rulesSummary(r){
  r=E.normRules(r);
  const parts=[r.cols.map(c=>E.COLS[c].sym).join(' '),t('nDice',{n:r.dice})];
  if(!r.off.includes('kenta'))parts.push(r.kenta==='roll'?`${rowName('kenta')} ${r.k1}/${r.k2}/${r.k3}`:`${rowName('kenta')} ${r.ks}/${r.kb}`);
  if(r.bonus)parts.push(t('bonusShort',{a:r.bonusAt,b:r.bonus}));
  if(r.off.length)parts.push(offLine(r));
  return parts.join(' · ');
}
/* rules by name: the preset's name, or "Your rules", with the column and dice count. The full detail lives in House rules. */
function rulesBrief(r){
  r=E.normRules(r);let name=t('rulesCustom');
  for(const k of Object.keys(E.PRESETS))if(E.sameRules(r,E.presetRules(k))){name=t('p_'+k);break;}
  return [name,t('nCols',{n:r.cols.length}),t('nDice',{n:r.dice})].concat(r.off.length?[offLine(r)]:[]).join(' · ');
}
function modeLabel(g,code){
  if(!g)return t('mOnline',{code:code||''});
  if(g.camp&&CAMPS[g.camp.id])return t(CAMPS[g.camp.id].title)+' · '+t('cpChapter',{n:g.camp.ch+1});
  if(g.mode==='cpu'){return t('mCpu',{name:g.players.filter(p=>p.kind==='cpu').map(p=>(CHARS[p.char]||CHARS.profesor).name).join(', ')});}
  if(g.mode==='online')return t('mOnline',{code:g.code||code||''});
  if(g.mode==='dailyp')return t('practiceTag')+' · '+dateLabel(g.daily.day);
  if(g.mode==='puzzle')return t('pzTitle');
  return t('m_'+g.mode);
}
function dateLabel(day){
  try{const [y,m,d]=day.split('-').map(Number);return new Intl.DateTimeFormat(I.locale(prefs.lang),{weekday:'short',day:'numeric',month:'short'}).format(new Date(y,m-1,d));}catch(e){return day;}
}

/* ---------- v14: the café's extras. Stamps for things done, the stories (Ema's homework), the first game
   with the Professor (he shows each move) and the puzzle of the week. All kept with the player's own stats on the phone. ---------- */
/* v14.4: the stamp card in six groups, one for each section of Records. Stamps from before v14.4 keep their ids. */
const STAMP_GROUPS=[
  ['games',['opening','first','g10','regular','g100','g250','night','morning']],
  ['sheet',['jamb','jamb1','jamb2','bonus','bonusall','clean','k1000']],
  ['cpu',['b-ema','b-nono','b-mira','b-joza','prof','prof5']],
  ['friends',['friends','duelwin','online','table','corr','corr5']],
  ['daily',['daily','streak7','daily20','streak30','dailyprof']],
  ['stories',['student','puzzle','puzzle4','campaign','gigant','gigant5','campclean']]];
const STAMPS=STAMP_GROUPS.flatMap(g=>g[1]);
/* the "here from the start" stamp, for a game finished in January 2027. It is on the card during that month, and
   afterwards only for those who earned it. */
const OPENING=['2027-01-01','2027-01-31'];
const inOpening=()=>{const d=E.localDay();return d>=OPENING[0]&&d<=OPENING[1];};
const stampsShown=ids=>(ids||STAMPS).filter(id=>id!=='opening'||inOpening()||stampOf(id));
/* v15.9: each stamp is a carved rubber-stamp picture (art/stamp/<id>.webp, an ink mask printed in the stamp's colour);
   the four "beat" stamps show the face of the one beaten. STAMP_MARK stays as a text fallback. */
const STAMP_MARK={opening:'❀',first:'1',g10:'10',regular:'50',g100:'100',g250:'250',night:'☾',morning:'☕',
  jamb:'J',jamb1:'J¹',jamb2:'JJ',bonus:'+30',bonusall:'+30⁴',clean:'0̸',k1000:'1000',
  prof:'Pr',prof5:'Pr⁵',friends:'2+',duelwin:'⚔',online:'⇄',table:'⚂',corr:'✉',corr5:'✉⁵',
  daily:'D',streak7:'7',daily20:'20',streak30:'30',dailyprof:'D>Pr',
  student:'P',puzzle:'?',puzzle4:'4?',campaign:'A',gigant:'G',gigant5:'G5',campclean:'A✓'};
const stampChar=id=>id.startsWith('b-')&&CHARS[id.slice(2)]?id.slice(2):null;
const stampOf=id=>!!(stats.stamps&&stats.stamps[id]);
function giveStamp(id,g,day,quiet){
  stats.stamps=stats.stamps||{};if(stats.stamps[id])return;
  stats.stamps[id]=day||E.localDay();
  if(g)g.newStamps=(g.newStamps||[]).concat(id);
  if(!quiet&&C)C.stats([['feat','st-'+id,1]]);
}
const stampCount=(ids)=>(ids||STAMPS).filter(stampOf).length;
/* someone else's stamp on their card: always the earned look, just the seal and its name */
function stampSeal(id,ch){
  const rot=((id.charCodeAt(0)*7+id.length*5)%9)-4;
  if(!ch&&!STAMPS.includes(id))return '';
  const mark=ch?`<span class="smark face" style="--ring:${CHARS[ch].ring}" aria-hidden="true">${avatar(ch)}</span>`:`<span class="smark pic" aria-hidden="true"><i style="--st:url(art/stamp/${id}.webp)"><b></b></i></span>`;
  return `<div class="stamp got" style="--rot:${rot}deg">${mark}<b>${esc(ch?t('st.beat',{name:CHARS[ch].name}):t('st.'+id))}</b></div>`;
}
function stampHTML(id){
  const d=stats.stamps&&stats.stamps[id],rot=((id.charCodeAt(0)*7+id.length*5)%9)-4,ch=stampChar(id);
  const mark=ch?`<span class="smark face" style="--ring:${CHARS[ch].ring}" aria-hidden="true">${avatar(ch)}</span>`:`<span class="smark pic" aria-hidden="true"><i style="--st:url(art/stamp/${id}.webp)"><b></b></i></span>`;
  const name=ch?t('st.beat',{name:CHARS[ch].name}):t('st.'+id),how=ch?t('st.beat.how',{name:CHARS[ch].name}):t('st.'+id+'.how');
  return `<div class="stamp${d?' got':''}" style="--rot:${rot}deg">${mark}<b>${esc(name)}</b><small>${esc(d?dateLabel(d):how)}</small></div>`;
}
/* stamps the phone can already tell from what it keeps: games played, who was beaten, the Daily, the puzzles.
   Runs at start and after the account's extras come in; these stamps carry the day they were earned when it is known. */
function backfillStamps(){
  const n=stats.played||0,dl=stats.daily||{},res=dl.results||{};
  if(n>=10)giveStamp('g10',0,0,1);if(n>=50)giveStamp('regular',0,0,1);if(n>=100)giveStamp('g100',0,0,1);if(n>=250)giveStamp('g250',0,0,1);
  const bt=stats.beat||{};
  for(const k of ['ema','nono','mira','joza'])if(bt[k])giveStamp('b-'+k,0,bt[k],1);
  if(bt.profesor)giveStamp('prof',0,bt.profesor,1);
  if(GIGANT.every(k=>bt[k]))giveStamp('gigant5',0,GIGANT.map(k=>bt[k]).sort().pop(),1);
  if(bt.profesor&&!(stats.profW>=1))stats.profW=1;
  if(Math.max(dl.maxStreak||0,dl.streak||0)>=30)giveStamp('streak30',0,0,1);
  if(Math.max(dl.maxStreak||0,dl.streak||0)>=7)giveStamp('streak7',0,0,1);
  const days=Object.keys(res).filter(d=>res[d]&&res[d].done);
  const dRec=Object.values(stats.records||{}).filter(r=>r&&r.mode==='daily').reduce((a,r)=>a+(r.games||0),0);
  stats.dailyN=Math.max(stats.dailyN||0,days.length,dRec);
  if(stats.dailyN>=20)giveStamp('daily20',0,0,1);
  for(const d of days.sort()){const r=res[d];if(r.prof!=null&&r.score>r.prof){giveStamp('dailyprof',0,d,1);break;}}
  const pz=stats.puzzle||{},pw=stats.pzWins=stats.pzWins||[];
  for(const w in pz)if(pz[w]&&!pz[w].loss&&!pw.includes(w))pw.push(w);
  if(pw.length>=4)giveStamp('puzzle4',0,0,1);
}
backfillStamps();
function stampsAfter(g,me){
  if(me<0||g.mode==='puzzle')return;
  const rules=g.rules,sh=g.players[me].sheet,my=E.total(rules,sh),x=(g.stats||[])[me]||{};
  if(inOpening())giveStamp('opening',g);
  giveStamp('first',g);
  const n=stats.played||0;
  if(n>=10)giveStamp('g10',g);if(n>=50)giveStamp('regular',g);if(n>=100)giveStamp('g100',g);if(n>=250)giveStamp('g250',g);
  const hr=new Date().getHours();
  if(hr<4)giveStamp('night',g);
  else if(hr>=5&&hr<8)giveStamp('morning',g);
  if(rules.cols.some(c=>sh[c].jamb>0))giveStamp('jamb',g);
  if(x.jambRoll===1&&g.mode!=='table')giveStamp('jamb1',g);
  if(rules.cols.filter(c=>sh[c].jamb>0).length>=2)giveStamp('jamb2',g);
  if(rules.cols.some(c=>E.colTotals(rules,sh[c]).bonus>0))giveStamp('bonus',g);
  if(rules.cols.length>=4&&rules.cols.every(c=>E.colTotals(rules,sh[c]).bonus>0))giveStamp('bonusall',g);
  if(!(rules.off||[]).length&&rules.cols.every(c=>E.ROWS.every(r=>sh[c][r]!==0)))giveStamp('clean',g);
  if(my>=1000&&E.sameRules(rules,E.presetRules('classic')))giveStamp('k1000',g);
  if(g.mode==='daily'){
    giveStamp('daily',g);
    stats.dailyN=(stats.dailyN||0)+1;
    if(stats.dailyN>=20)giveStamp('daily20',g);
  }
  if((stats.daily.streak||0)>=7)giveStamp('streak7',g);
  if((stats.daily.streak||0)>=30)giveStamp('streak30',g);
  if(g.mode==='duel'||g.players.filter(p=>p.kind!=='cpu').length>1)giveStamp('friends',g);
  if(g.mode==='duel'&&g.duel&&g.duel.from&&g.duel.from.s!=null&&my>g.duel.from.s)giveStamp('duelwin',g);
  if(g.mode==='online')giveStamp('online',g);
  if(g.mode==='table')giveStamp('table',g);
  if(g.mode==='corr'){
    giveStamp('corr',g);
    const cs=standings(g);if(cs[0].i===me&&cs.length>1&&cs[0].score>cs[1].score)stats.corrW=(stats.corrW||0)+1;
    if((stats.corrW||0)>=5)giveStamp('corr5',g);
  }
  if(g.guided)giveStamp('student',g);
  if(g.mode==='cpu'&&!g.guided){
    stats.beat=stats.beat||{};
    g.players.forEach(p=>{
      if(p.kind!=='cpu'||!CHARS[p.char]||my<=E.total(rules,p.sheet))return;
      if(p.char==='profesor')stats.profW=(stats.profW||0)+1;
      /* the five from Café Gigant count as beaten in ordinary games only, after their story */
      if(stats.beat[p.char]||(g.camp&&GIGANT.includes(p.char)))return;
      stats.beat[p.char]=E.localDay();
      if(C)C.stats([['feat','beat-'+p.char,1]]);
    });
    for(const k of ['ema','nono','mira','joza'])if(stats.beat[k])giveStamp('b-'+k,g);
    if(stats.beat.profesor)giveStamp('prof',g);
    if((stats.profW||0)>=5)giveStamp('prof5',g);
    campAfter(g,my);
    if(campDone('ema'))giveStamp('campaign',g);
    if(campDone('gigant'))giveStamp('gigant',g);
    if(GIGANT.every(k=>stats.beat[k]))giveStamp('gigant5',g);
    if(g.campRes&&g.campRes.end&&!campState(g.camp.id).lost)giveStamp('campclean',g);
  }
}
/* Stories (v14): a light story told in five games, one chapter at a time, each against one of five people, with
   its own rules and the wins it takes. The first story is Ema's homework, ending with the Professor's exam. Later stories
   can bring new people at the same five levels. Progress lives with the player's stats: stats.camp[id]={ch,w,done}. */
/* k: where the story's own words are in i18n.js (kTitle, kIntro, k1t, k1 ... kEnd). A story opens when the one before it is
   finished (v15.23). */
const CAMPS={ema:{k:'cp',title:'cpTitle',theme:'notebook',cover:'art/book-ema.webp',ch:[
  {who:'ema',wins:1,rules:{cols:['free']}},
  {who:'nono',wins:2,rules:{cols:['down','free']}},
  {who:'mira',wins:2,rules:{cols:['free']}},
  {who:'joza',wins:1,rules:{cols:['free','ann']}},
  {who:'profesor',wins:1,rules:{}}]},
gigant:{k:'of',title:'ofTitle',theme:'contract',cover:'art/book-gigant.webp',ch:[
  {who:'leo',wins:1,rules:{cols:['free']}},
  {who:'nika',wins:1,rules:{cols:['up','free']}},
  {who:'boris',wins:2,rules:{cols:['down','up']}},
  {who:'vesna',wins:2,rules:{cols:['free','ann']}},
  {who:'viktor',wins:2,rules:{}}]}};
const campDone=id=>!!(stats.camp&&stats.camp[id]&&stats.camp[id].done);
/* the story that has to be finished first, or null when this one is open */
function campBefore(id){const ids=Object.keys(CAMPS),i=ids.indexOf(id);return i>0&&!campDone(ids[i-1])&&!campDone(id)?ids[i-1]:null;}
const campT=(id,s,v)=>t(CAMPS[id].k+s,v);
/* the story to show on the menu: the one being played, or the next one waiting */
const campNow=()=>Object.keys(CAMPS).find(id=>!campDone(id))||Object.keys(CAMPS).pop();
function campState(id){stats.camp=stats.camp||{};return stats.camp[id]||(stats.camp[id]={ch:0,w:0,done:null});}
function startCamp(id,ci){
  const c=CAMPS[id];if(!c||campBefore(id))return;const st=campState(id);
  ci=Math.min(ci==null?st.ch:ci,st.done?c.ch.length-1:st.ch);
  const ch=c.ch[ci];
  const g=makeGame('cpu',ch.rules,[{name:myName()||null,kind:'human'},{kind:'cpu',char:ch.who}],{camp:{id,ch:ci},slot:'camp'});
  if(C)C.stats([['feat','camp-'+id+(ci+1),1]]);
  openGame(g);
}
/* a finished story game: a win counts toward its chapter, when it is the chapter the player is on */
function campAfter(g,my){
  const k=g.camp;if(!k||!CAMPS[k.id])return;
  const c=CAMPS[k.id],st=campState(k.id),ch=c.ch[k.ch],bot=g.players.find(p=>p.kind==='cpu');
  const won=!!bot&&my>E.total(g.rules,bot.sheet);
  g.campRes={won,adv:false,end:false};
  if(st.done||k.ch!==st.ch)return;
  if(!won){st.lost=1;return;}
  st.w++;
  if(st.w>=ch.wins){
    st.ch++;st.w=0;g.campRes.adv=true;
    if(st.ch>=c.ch.length){st.ch=c.ch.length-1;st.done=E.localDay();g.campRes.end=true;if(C)C.stats([['feat','camp-'+k.id+'-end',1]]);}
  }
}
/* the pictures on the Today's special tiles: a corner of the score sheet with one box asked about, and a story book
   with the face of the one waiting in the next chapter */
const PZPIC=`<svg class="pzpic" viewBox="0 0 60 44" aria-hidden="true"><rect x="2" y="0" width="56" height="44" rx="1" fill="#EEEADF"/><rect x="2" y="0" width="56" height="3" fill="#B76859"/><g fill="#F7F4EC" stroke="rgba(43,54,70,.28)" stroke-width="1">${[0,1,2,3].map(r=>[0,1,2].map(c=>`<rect x="${4+c*18}" y="${3+r*10}" width="16" height="8" rx="1.5"/>`).join('')).join('')}</g><g fill="#173A4A" font-size="8" font-family="Caveat,cursive" font-weight="700" text-anchor="middle"><text x="12" y="9.6">3</text><text x="30" y="9.6">8</text><text x="12" y="19.6">12</text><text x="48" y="19.6">5</text><text x="30" y="29.6">24</text></g><rect x="40" y="23" width="16" height="8" rx="1.5" fill="#F7F4EC" stroke="#B76859" stroke-width="1.6" stroke-dasharray="2 1.5"/><text x="48" y="29.8" fill="#B76859" font-size="9" font-weight="700" font-family="Caveat,cursive" text-anchor="middle">?</text></svg>`;
function storyPic(){
  const id=campNow(),c=CAMPS[id],st=campState(id),who=c.ch[Math.min(st.ch,c.ch.length-1)].who;
  return `<span class="book" aria-hidden="true" style="background-image:url(${c.cover})"><span class="cmini" style="--ring:${CHARS[who].ring}">${avatar(who)}</span></span>`;
}
/* the story shelf: each story is a book on the shelf; the next one waits face down until it comes */
function storiesHTML(){
  let h=head(t('storyT'))+`<p class="cpintro">${esc(t('storyIntro'))}</p>`,books=[];
  for(const id in CAMPS){
    const before=campBefore(id);
    if(before){books.push(`<div class="cover soon next" aria-disabled="true"><span class="ctitle">${esc(t(CAMPS[id].title))}</span><span class="ribbon">${esc(t('storyAfter',{title:t(CAMPS[before].title)}))}</span></div>`);continue;}
    const c=CAMPS[id],st=campState(id),n=st.done?c.ch.length:st.ch;
    books.push(`<button type="button" class="cover" data-act="open" data-k="camp" data-id="${id}" style="--cv:url(${c.cover})"><span class="ctitle">${esc(t(c.title))}</span>
      <span class="faces">${c.ch.map((x,i)=>`<span class="cmini${i<n?' on':''}" style="--ring:${CHARS[x.who].ring}">${avatar(x.who)}</span>`).join('')}</span>
      <span class="ribbon">${esc(st.done?t('tStDone'):(!st.ch&&!st.w)?t('tStNew'):t('tStCh',{n:st.ch+1}))}</span>
      <span class="pages">${c.ch.map((x,i)=>`<i class="${i<n?'on':''}"></i>`).join('')}</span></button>`);
  }
  books.push(`<div class="cover soon" aria-disabled="true"><span class="ctitle">${esc(t('storySoon'))}</span><span class="faces">${'<span class="cmini q">?</span>'.repeat(5)}</span><span class="ribbon">${esc(t('storySoonD'))}</span></div>`);
  /* two books on a shelf */
  for(let i=0;i<books.length;i+=2)h+=`<div class="shelf">${books.slice(i,i+2).join('')}</div>`;
  return h;
}
function campPageHTML(id){
  const c=CAMPS[id],st=campState(id);
  let h=head(t(c.title))+`<div class="story ${c.theme||''}"><p class="cpintro">${esc(campT(id,'Intro'))}</p><ol class="chapters">`;
  c.ch.forEach((ch,i)=>{
    const done=!!st.done||i<st.ch,now=!st.done&&i===st.ch,cls=done?'done':now?'now':'later';
    h+=`<li class="chap ${cls}"><span class="cmini" style="--ring:${CHARS[ch.who].ring}" aria-hidden="true">${avatar(ch.who)}</span><div class="ctext">
      <span class="cnum">${esc(t('cpChapter',{n:i+1}))}${done?` · ${esc(t('cpDone'))} ✓`:''}</span><b>${esc(campT(id,(i+1)+'t'))}</b>
      ${done||now?`<p>${esc(campT(id,i+1))}</p><p class="fine">${esc(t('cpGoal',{n:ch.wins}))} · ${esc(rulesBrief(ch.rules))}${now&&ch.wins>1?` · ${esc(t('cpWins',{a:st.w,b:ch.wins}))}`:''}</p>`:`<p class="fine">${esc(t('cpLocked'))}</p>`}
      ${now?`<button type="button" class="btnRed" data-act="campplay" data-id="${id}" data-ch="${i}">${esc(t('cpPlay'))}</button>`:done?`<button type="button" class="btnInk" data-act="campplay" data-id="${id}" data-ch="${i}">${esc(t('playAgain'))}</button>`:''}</div></li>`;
  });
  h+='</ol>';
  if(st.done)h+=`<div class="slip cpend"><h3>${esc(t('cpEndT'))}</h3><p>${esc(campT(id,'End'))}</p></div>`;
  return h+'</div>';
}
function campSlip(g){
  const k=g.camp,r=g.campRes;if(!k||!r)return '';
  const c=CAMPS[k.id],st=campState(k.id),ch=c.ch[k.ch];
  let p;
  if(r.end)p=`<b>${esc(t('cpAdv'))}</b></p><p>${esc(campT(k.id,'End'))}`;
  else if(r.adv)p=`<b>${esc(t('cpAdv'))}</b></p><p>${esc(t('cpChapter',{n:st.ch+1}))}: ${esc(campT(k.id,(st.ch+1)+'t'))}`;
  else if(r.won&&!st.done&&k.ch===st.ch)p=esc(t('cpOneMore'));
  else if(!r.won)p=esc(t('cpAgain',{name:CHARS[ch.who].name}));
  else p=esc(t('cpWins',{a:ch.wins,b:ch.wins}));
  return `<div class="slip camp"><span class="cnum">${esc(t(c.title))} · ${esc(t('cpChapter',{n:k.ch+1}))}</span><p>${p}</p><button type="button" class="btnRed" data-act="open" ${r.end?`data-k="stories">${esc(t('storyT'))}`:`data-k="camp" data-id="${k.id}">${esc(t('cpNext'))}`}</button></div>`;
}
function stampsSlip(g){
  const n=g.newStamps||[];if(!n.length)return '';
  return `<div class="slip newst"><h3>${esc(t('stNew'))}</h3><div class="stamps">${n.map(stampHTML).join('')}</div><button type="button" class="btnInk" data-act="open" data-k="records">${esc(t('stSee'))}</button></div>`;
}

/* the first game with the Professor: Quick rules, one column. He plays gently (as Ema would), and after each of the
   player's rolls he says what he would do and his box lights up; after a write he says if he would have done otherwise. */
function startGuided(){
  const g=makeGame('cpu',E.presetRules('quick'),[{name:myName()||null,kind:'human'},{kind:'cpu',char:'profesor'}],{guided:true});
  if(C)C.stats([['feat','guided',1]]);
  openGame(g);
}
const profSeat=()=>G?G.players.findIndex(p=>p.kind==='cpu'):-1;
function guidedAdvice(){
  const g=G;if(!g||!g.guided||g.over||ui.rolling||ui.sel||!mayAct()||g.turn.roll<1)return;
  const key=g.id+':'+turnNo(g.current)+':'+g.turn.roll;if(ui.gKey===key)return;ui.gKey=key;
  let b=null;try{b=AI.best({rules:g.rules,sheet:cur().sheet,turn:g.turn});}catch(e){b=null;}
  if(!b)return;
  const a=b.action;a.roll=g.turn.roll;
  ui.tip=a;ui.tipText=describe(a,g.turn.dice);
  sayText(profSeat(),t('gSay',{what:ui.tipText}),9000);
}
function guidedJudge(c,r){
  if(!G||!G.guided||isBot(G.current))return null;
  try{return AI.judge({rules:G.rules,sheet:clone(cur().sheet),turn:clone(G.turn)},{type:'write',c,r});}catch(e){return null;}
}
function guidedFeedback(j,dice,roll){
  if(!j)return;
  const p=profSeat();
  if(j.loss>=3&&j.best){const a=Object.assign({},j.best,{roll});setTimeout(()=>sayText(p,t('gfBetter',{what:describe(a,dice)}),8000),350);}
  else if(Math.random()<0.4){const l=tl('gfGood');if(l.length)setTimeout(()=>sayText(p,l[Math.floor(Math.random()*l.length)],3500),350);}
}

/* the puzzle of the week: a position from the middle of a Classic game, at the last roll, made from the week's Monday
   alone, so every phone gets the same one. Chosen so that the Professor's box is clearly the best (at least 2 points
   ahead of the next one over the rest of the game) and scores something. */
function mondayOf(d){d=d||new Date();const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());x.setDate(x.getDate()-((x.getDay()+6)%7));return E.localDay(x);}
/* v14.3, from the week of 21 Dec 2026: harder puzzles. Later in the game (45-75% of the sheet), and always a trap: the
   box that pays the most points right now is not the Professor's choice, and costs at least 2 points over the game. */
const PZ2='2026-12-21';
function tryPuzzle(week,k){
  const rules=E.normRules(E.presetRules('classic')),hard=week>=PZ2;
  {
    const seed='puzzle:'+week+':'+k;
    let a=E.hashStr(seed)>>>0;
    const rnd=()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
    const sheet=E.newSheet(rules),boxes=E.boxes(rules),target=Math.floor(hard?boxes*0.45+rnd()*boxes*0.3:boxes*0.3+rnd()*boxes*0.4);
    let tn=0;
    for(;tn<target;tn++){
      /* a quick, plausible hand: keep the most common face, three rolls, then a good-looking box (not the Professor's
         way; it only has to look like a real game) */
      let turn=E.rollDice(E.freshTurn(rules.dice),seed,tn);
      while(turn.roll<3){
        const n=[0,0,0,0,0,0,0];turn.dice.forEach(v=>n[v]++);let f=6;for(let v=6;v>=1;v--)if(n[v]>n[f])f=v;
        turn.held=turn.dice.map(v=>v===f);turn=E.rollDice(turn,seed,tn);
      }
      const l=E.legalList(rules,sheet,turn).filter(w=>w.c!=='ann');
      /* the called column fills too, now and then, as if the row had been called */
      const annFree=rules.cols.includes('ann')?E.ROWS.filter(r=>sheet.ann[r]===null):[];
      if(annFree.length&&rnd()<0.25)l.push({c:'ann',r:annFree[Math.floor(rnd()*annFree.length)]});
      if(!l.length)break;
      let w=l[0],bv=-1;
      for(const x of l){const s=E.score(rules,x.r,turn.dice,turn.roll),top=E.score(rules,x.r,[6,6,6,6,6].slice(0,rules.dice),1)||1,v=s/top+rnd()*0.8+(x.c==='free'?0:0.35);if(v>bv){bv=v;w=x;}}
      sheet[w.c][w.r]=E.score(rules,w.r,turn.dice,turn.roll);
    }
    let turn=E.rollDice(E.freshTurn(rules.dice),seed,tn);
    while(turn.roll<3){
      const d=AI.decide({rules,sheet,turn},'profesor');
      turn.held=d&&d.held?d.held:turn.held.map(()=>false);
      turn=E.rollDice(turn,seed,tn);
    }
    if(E.legalList(rules,sheet,turn).length<(hard?4:6))return null;
    const b=AI.best({rules,sheet,turn});
    if(!b||b.action.type!=='write'||b.margin<2||b.margin>25||!E.score(rules,b.action.r,turn.dice,turn.roll))return null;
    if(hard){
      const x=AI.explain({rules,sheet,turn},3),gr=x&&x.greedy;
      const bs=E.score(rules,b.action.r,turn.dice,turn.roll);
      if(!gr||(gr.c===b.action.c&&gr.r===b.action.r)||gr.s<=bs||x.bestV-gr.v<2)return null;
    }
    return {week,k,rules,sheet,turn};
  }
}
/* tried one seed at a time, so the phone stays responsive; the week's good seed is kept on the phone */
function makePuzzle(week,cb){
  const c=stats.pzk&&stats.pzk.week===week&&(week<PZ2||stats.pzk.v===2)?stats.pzk.k:null;
  if(c!=null){const p=tryPuzzle(week,c);if(p){cb(p);return;}}
  let k=0;
  const step=()=>{
    const p=tryPuzzle(week,k);
    if(p){stats.pzk={week,k,v:2};saveStats();cb(p);return;}
    if(++k>=(week>=PZ2?200:60)){cb(null);return;}
    setTimeout(step,0);
  };
  setTimeout(step,0);
}
function startPuzzle(){
  const wk=mondayOf();ui.pzBusy=true;
  makePuzzle(wk,pz=>{
    ui.pzBusy=false;
    if(!pz){const tl=document.querySelector('#home .tile.tpuzzle');if(tl)tl.classList.remove('busy');return;}
    const g=makeGame('puzzle',pz.rules,[{name:myName()||null,kind:'human'}],{puzzle:{week:wk,k:pz.k}});
    g.players[0].sheet=pz.sheet;g.turn=pz.turn;
    const done=(stats.puzzle||{})[wk];
    if(done)g.pzDone=done;else if(C){C.stats([['feat','puzzle',1]]);C.event('start','puzzle');}
    openGame(g);
    if(done)openModal('puzzle',{res:done});
  });
}
function puzzleAnswer(c,r){
  const g=G;if(!g||g.pzDone||!legal(c,r))return;
  let j=null;try{j=AI.judge({rules:g.rules,sheet:g.players[0].sheet,turn:g.turn},{type:'write',c,r});}catch(e){j=null;}
  if(!j||!j.best)return;
  const sc=rr=>E.score(g.rules,rr,g.turn.dice,g.turn.roll);
  const res={c,r,s:sc(r),bc:j.best.c,br:j.best.r,bs:sc(j.best.r),loss:Math.round(j.loss*10)/10};
  if(res.loss<0.5){res.loss=0;res.bc=c;res.br=r;res.bs=res.s;}
  stats.puzzle=stats.puzzle||{};stats.puzzle[g.puzzle.week]=res;
  const ks=Object.keys(stats.puzzle).sort();while(ks.length>8)delete stats.puzzle[ks.shift()];
  if(!res.loss){giveStamp('puzzle',g);const pw=stats.pzWins=stats.pzWins||[];if(!pw.includes(g.puzzle.week))pw.push(g.puzzle.week);if(pw.length>=4)giveStamp('puzzle4',g);}
  if(C){C.stats([['feat',res.loss?'puzzle-off':'puzzle-best',1]]);C.event('finish','puzzle');}
  saveStats();if(acctOn())syncCloud();
  g.pzDone=res;ui.sel=null;
  if(res.loss)A.write();else A.jamb();
  saveGame();render();
  setTimeout(()=>{if(G===g&&screen==='game')openModal('puzzle',{res});},500);
}
/* v14.3: the answer explained. The Professor's move, the player's, and the tempting one (most points right now), each
   as points against what that box usually brings over a game, split into the reasons: the points, the bonus above the
   line, the Ones' multiplier for (Max − Min), and keeping an ordered column moving. */
function pzWhyHTML(g,res){
  let x=g.pzWhy;
  if(!x){try{x=AI.explain({rules:g.rules,sheet:g.players[0].sheet,turn:g.turn},3);}catch(e){x=null;}g.pzWhy=x;}
  if(!x)return '';
  const find=(c,r)=>{const o=x.all.find(o=>o.c===c&&o.r===r);return o?x.one(o):null;};
  const rows=[];const add=(o,tag)=>{if(o&&!rows.some(z=>z.o.c===o.c&&z.o.r===o.r))rows.push({o,tag});else if(o){const z=rows.find(z=>z.o.c===o.c&&z.o.r===o.r);z.tag+=' · '+tag;}};
  add(x.top[0],t('pzTagProf'));add(find(res.c,res.r),t('pzTagYou'));
  if(x.greedy&&!(x.greedy.c===x.top[0].c&&x.greedy.r===x.top[0].r))add(x.greedy,t('pzTagTrap'));
  if(rows.length<3&&x.top[1])add(x.top[1],t('pzTagNext'));
  const n1=v=>(v>=0?'+':'−')+fmt1(Math.abs(v));
  const why=o=>{
    const ri=E.ROWS.indexOf(o.r),l=[];
    l.push([o.base,ri===7?t('pzWMin',{s:o.s,p:fmt1(o.par)}):t('pzWBase',{s:o.s,p:fmt1(o.par)})]);
    if(Math.abs(o.bonus)>=0.5)l.push([o.bonus,t(o.bonus>0?'pzWBonusUp':'pzWBonusDown',{b:g.rules.bonus})]);
    if(Math.abs(o.mid)>=0.5)l.push([o.mid,t(ri===0?'pzWOnes':'pzWMid',{e:fmt1(o.e)})]);
    if(Math.abs(o.order)>=0.5)l.push([o.order,t('pzWOrder')]);
    return l.map(([v,s])=>`<li><b class="${v>=0?'up':'dn'}">${esc(n1(v))}</b> ${esc(s)}</li>`).join('');
  };
  let h=`<div class="slip pzwhy"><h3>${esc(t('pzWhyT'))}</h3><p class="fine">${esc(t('pzWhyD'))}</p>`;
  for(const {o,tag} of rows){
    const best=o.c===x.top[0].c&&o.r===x.top[0].r;
    h+=`<div class="pzopt${best?' best':''}"><div class="pzh"><span class="pzt">${esc(tag)}</span><span class="pzm">${esc(t('pzMove',{s:o.s,row:rowName(o.r),col:colName(o.c)}))}</span><span class="pzv ${o.v>=0?'up':'dn'}">${esc(n1(o.v))}</span></div><ul>${why(o)}</ul></div>`;
  }
  if(x.greedy&&!(x.greedy.c===x.top[0].c&&x.greedy.r===x.top[0].r))h+=`<p class="pztrap">${esc(t('pzTrap',{s:x.greedy.s,row:rowName(x.greedy.r),n:fmt1(x.top[0].v-x.greedy.v)}))}</p>`;
  return h+'</div>';
}
function puzzleHTML(res){
  const g=G&&G.mode==='puzzle'?G:null;
  let h=head(t('pzTitle'));
  if(!res)return h;
  if(g&&g.turn)h+=`<div class="pzroll" role="img" aria-label="${esc(g.turn.dice.join(' '))}"><div class="minidice">${g.turn.dice.map(mdie).join('')}</div><span class="fine">${esc(t('pzRoll'))}</span></div>`;
  h+=`<div class="slip pzres"><p>${esc(t('pzYou',{s:res.s,row:rowName(res.r),col:colName(res.c)}))}</p>`;
  if(!res.loss)h+=`<p class="big">${esc(t('pzBest'))}</p>`;
  else h+=`<p><b>${esc(t('pzProf',{s:res.bs,row:rowName(res.br),col:colName(res.bc)}))}</b></p><p>${esc(t('pzLoss',{n:fmt1(res.loss)}))}</p>`;
  h+=`<p class="fine">${esc(t('pzNext'))}</p></div>`;
  if(g&&g.puzzle)h+=pzWhyHTML(g,res);
  if(res.loss&&!stampOf('puzzle'))h+=`<div class="stamps one">${stampHTML('puzzle')}</div>`;
  else if(g&&(g.newStamps||[]).includes('puzzle'))h+=`<div class="stamps one">${stampHTML('puzzle')}</div>`;
  if(g)h+=`<button type="button" class="btnInk pzsheet" data-act="pzsheet">${esc(t('pzSheet'))}</button>`;
  return h;
}
const fmt1=n=>(Math.round(n*10)/10).toLocaleString(I.locale(prefs.lang),{maximumFractionDigits:1});
/* "What's new": a small button in the corner of the menu that opens the list (strings newPill, newT, newD). Shown to
   players who were here before NEWS_ID, until NEWS_UNTIL; the dot stays until they open it. For the next update change
   NEWS_ID and NEWS_UNTIL here and the newD lines in i18n.js. */
const NEWS_ID='v15.23',NEWS_UNTIL='2027-02-07';
/* a new player finds everything in its place: no "New" tags, and no list for the update they arrived with */
function newsFirstVisit(){if(!(stats.played>0)&&prefs.news0!==NEWS_ID&&!prefs.newsSeen){prefs.newcomer=true;prefs.news0=NEWS_ID;savePrefs();}}
const newsOn=()=>(stats.played||0)>0&&prefs.news0!==NEWS_ID&&E.localDay()<=NEWS_UNTIL;
const newsUnseen=()=>newsOn()&&prefs.newsSeen!==NEWS_ID;
function newsBtnHTML(){
  if(!newsOn())return '';
  return `<button type="button" class="ibtn newsbtn${newsUnseen()?' unseen':''}" data-act="open" data-k="whatsnew" aria-label="${esc(t('newPill'))}">${ICON.spark}<span class="nl">${esc(t('newPill'))}</span>${newsUnseen()?'<i class="ndot" aria-hidden="true"></i>':''}</button>`;
}
function whatsNewHTML(){
  if(prefs.newsSeen!==NEWS_ID){prefs.newsSeen=NEWS_ID;savePrefs();if(screen==='home')setTimeout(renderHome,0);}
  return head(t('newT'))+`<ul class="newslist">${t('newD').split('|').map(x=>`<li>${esc(x)}</li>`).join('')}</ul><button type="button" class="btnRed" data-act="close">${esc(t('gotIt'))}</button>`;
}
/* ---------- weekly maintenance (v15.22) ----------
   New versions go out on Sundays between 6:00 and 6:30 Zagreb time, when the fewest people play. A slim strip of tape at
   the top of the home screen says so from half an hour before until it is over, in the player's own time. To move the
   window change MAINT; nothing else has to be done each week. */
const MAINT={day:0,hour:6,mins:30,before:30};   /* Sunday, 6:00 in Zagreb, for 30 minutes, announced 30 minutes ahead (Ivan, 31 Dec) */
function maintWindow(now){
  const zg=t=>{try{return +new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Zagreb',hour:'2-digit',hourCycle:'h23'}).format(t);}catch(e){return (new Date(t).getUTCHours()+1)%24;}};
  const d=new Date(now);
  for(let k=-1;k<=2;k++){
    const base=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()+k);
    if(new Date(base).getUTCDay()!==MAINT.day)continue;
    for(const off of [1,2]){   /* winter and summer time */
      const from=base+(MAINT.hour-off)*36e5,to=from+MAINT.mins*6e4;
      if(zg(from)===MAINT.hour&&now>=from-MAINT.before*6e4&&now<to)return {from,to,on:now>=from};
    }
  }
  return null;
}
function maintLine(now){
  const w=maintWindow(now);if(!w)return '';
  const wd={sr:'sr-Latn',bs:'hr'}[prefs.lang]||prefs.lang,loc=prefs.lang==='en'?undefined:wd,tm=x=>new Date(x).toLocaleTimeString(loc,{hour:'numeric',minute:'2-digit'});
  return w.on?t('mtNow',{b:tm(w.to)}):t('mtSoon',{d:new Date(w.from).toLocaleDateString(wd,{weekday:'short'}).replace(/\.$/,''),a:tm(w.from),b:tm(w.to)});
}
function tapeHTML(){const s=ui.tape=maintLine(Date.now());return s?`<button type="button" class="mtape" data-act="maint"><span>${esc(s)}</span></button>`:'';}
setInterval(()=>{if(screen==='home'&&!ui.modal&&maintLine(Date.now())!==(ui.tape||''))renderHome();},30000);
/* ---------- home ---------- */
/* after the second finished game, one gentle suggestion to keep Jamb on the home screen (Install also lives in Settings) */
function nudgeHTML(){
  if(isStandalone()||prefs.nudged||(stats.played||0)<2)return '';
  return `<div class="nudge" role="note"><b>${esc(t('nudgeT'))}</b><span>${esc(t('nudgeD'))}</span><div class="row2"><button type="button" class="sbtn" data-act="nudgeyes">${esc(t('installShort'))}</button><button type="button" class="sbtn ghost" data-act="nudgeno">${esc(t('notNow'))}</button></div></div>`;
}
/* one line of the menu: the name, a dotted leader, and the player's best score where the price would be */
function mline(k,name,desc,best,extra,cls){
  return `<button type="button" class="mline${cls?' '+cls:''}" data-act="open" data-k="${k}"><span class="ml1"><span class="mt">${esc(name)}</span><span class="dots" aria-hidden="true"></span><span class="pr">${ICON.chev}</span></span><span class="md">${esc(desc)}</span>${extra||''}</button>`;
}
/* the best score in these modes (all modes when null), from the account when signed in */
function bestOf(modes){
  const av=acctView(),recs=av?av.recs:Object.values(stats.records||{});
  return recs.reduce((m,r)=>(!modes||modes.includes(r.mode))&&r.best&&r.best.s>m?r.best.s:m,0);
}
function pzDesc(){const r=(stats.puzzle||{})[mondayOf()];return r?(r.loss?t('pzDoneOff',{n:fmt1(r.loss)}):t('pzDoneBest')):t('pzLine');}
/* a small "New" on a line until it is first opened, only for players who were here before it came */
function newTag(k){return (stats.played||0)>0&&!(prefs.seenNew&&prefs.seenNew[k])&&!prefs.newcomer?`<span class="newtag">${esc(t('newWord'))}</span>`:'';}
/* the shopfront follows the player's clock: lamps lit in the evening, snow in winter (Dec-Feb), both together on winter evenings. A variant is used only once its pictures are in SHOP_VARIANTS. */
const SHOP_VARIANTS=['-eve','-win','-wineve'];
function shopVariant(d){
  d=d||new Date();const h=d.getHours(),m=d.getMonth(),eve=h>=17||h<7,win=m===11||m<=1;
  const v=win?(eve?'-wineve':'-win'):(eve?'-eve':'');
  return SHOP_VARIANTS.includes(v)?v:'';
}
function renderHome(){
  setTimeout(frFab,0);newsFirstVisit();
  const d=dailyToday(),res=stats.daily.results[d.day];
  const items=[];
  for(const m of ['cpu','camp','pp','duel','table','daily','dailyp']){
    const g=loadSlot(m);if(!g||g.over||progress(g)===0)continue;
    if(m==='dailyp'&&plusLocked())continue;
    if(m==='daily'&&(!g.daily||g.daily.day!==d.day))continue;
    items.push({m,g,at:g.updated||0});
  }
  const os=loadOnline();if(os){const g=validG(os.G)?os.G:null;if(!(g&&g.over))items.push({m:'online',g,code:os.code,at:(g&&g.updated)||Date.now()});}
  items.sort((a,b)=>b.at-a.at);
  const resumes=items.map(it=>{
    const g=it.g;let score='',meta='';
    if(g){const s=g.players.map((p,i)=>E.total(g.rules,p.sheet));score=s.join(' : ');meta=t('turnOf',{a:Math.min(progress(g)+1,E.boxes(g.rules)*g.players.length),b:E.boxes(g.rules)*g.players.length});}
    else meta=t('waitingPhone');
    const btns=ui.endAsk===it.m
      ?`<button type="button" class="sbtn red" data-act="endsaved" data-m="${it.m}">${esc(t('endYes'))}</button><button type="button" class="sbtn ghost" data-act="endno">${esc(t('keep'))}</button>`
      :`<button type="button" class="sbtn" data-act="resume" data-m="${it.m}">${esc(t('continue'))}</button><button type="button" class="sbtn ghost" data-act="endask" data-m="${it.m}" aria-label="${esc(t('end'))}">×</button>`;
    return `<div class="tagcard"><span class="tt"><span class="tl">${esc(modeLabel(g,it.code))}</span><span class="tm">${esc(ui.endAsk===it.m?t('endQ'):meta)}</span></span>${score&&ui.endAsk!==it.m?`<span class="ts">${esc(score)}</span>`:''}<span class="tb">${btns}</span></div>`;
  }).join('');
  loadBoard('d',d.day);   /* fetched now so the newspaper opens with today's high scores */
  /* v14.3: Today's special is three equal tiles, the Daily, the puzzle of the week and the stories; a tap plays.
     The Daily's high scores and Friends' table open from its tile once today's game is played (v14.3.3, Ivan: they
     belong to the Daily, not to all three); the sign-in nudge stays as a quiet link under the row. */
  const inprog=items.find(x=>x.m==='daily'),first=firstRoll(d.day);
  const dStat=res&&res.done?t('tDone',{s:fmt(res.score)}):inprog?t('continue'):dateLabel(d.day);
  const dPic=`<span class="minidice${first?'':' wait'}" aria-hidden="true">${(first?first.map(mdie):Array(5).fill('<span class="mdie q">?</span>')).map((d,i)=>(i===0?'<span class="dr">':i===2?'</span><span class="dr">':'')+d).join('')+'</span>'}</span>`;
  const pr=(stats.puzzle||{})[mondayOf()];
  const pStat=pr?(pr.loss?t('tPzOff',{n:fmt1(pr.loss)}):t('tPzBest')):t('tPzNew');
  const ids=Object.keys(CAMPS),nDone=ids.filter(id=>campState(id).done).length,cStat=nDone+'/'+ids.length;
  const tile=(cls,act,k,pic,name,stat,done,tag)=>`<button type="button" class="tile ${cls}${done?' done':''}" data-act="${act}"${k?` data-k="${k}"`:''}><span class="tpic">${pic}</span><span class="tn">${esc(name)}</span><span class="tst">${esc(stat)}</span>${tag||''}</button>`;
  const daily=`<h2 class="sec">${esc(t('menuSpecial'))}</h2><div class="trio">
      ${tile('tdaily','dailypage','',dPic,t('daily'),dStat,res&&res.done)}
      ${tile('tpuzzle','open','puzzle',PZPIC,t('pzTitle'),pStat,!!pr,newTag('puzzle'))}
      ${tile('tstory','open','stories',storyPic(),t('storyT'),cStat,nDone===ids.length,newTag('camp2'))}
    </div><div class="tlinks">${!acctOn()&&C&&C.available()?`<button type="button" class="lnk dsign" data-act="open" data-k="account">${esc(t('homeSignIn'))}</button>`:''}</div>`;
  const faces=CHAR_ORDER.map(k=>`<span class="cmini" style="--ring:${CHARS[k].ring}">${avatar(k)}</span>`).join('');
  loadDuels();const news=duelNewsHTML(),sv=shopVariant();
  $('home').innerHTML=`
    <div class="hero">${tapeHTML()}
      <div class="shop" aria-hidden="true"><picture><source media="(min-width:600px)" srcset="art/shop/wide-900${sv}.webp 900w, art/shop/wide-1376${sv}.webp 1376w" sizes="100vw"><img class="pic" src="art/shop/phone-768${sv}.webp" srcset="art/shop/phone-480${sv}.webp 480w, art/shop/phone-768${sv}.webp 768w" sizes="100vw" alt="" decoding="async"></picture><span class="sign">Yamb Café</span><img class="cupSign" src="art/cup/1.webp" alt="" width="192" height="169" decoding="async"></div>
      <div class="wrap"><header class="top">
        <h1 class="sr">Yamb Café</h1>
        <div class="icons">${newsBtnHTML()}<button type="button" class="ibtn${acctOn()?' on':''}${!acctOn()&&C&&C.available()?' signin':''}" data-act="open" data-k="account" aria-label="${esc(acctOn()?t('acSignedAs',{name:acctName()}):t('profile'))}">${acctOn()&&myPortrait()?portraitHTML(myPortrait(),'','hdr'):PICON.cap}${!acctOn()&&C&&C.available()?`<span class="si">${esc(t('acSignShort'))}</span>`:''}</button><button type="button" class="ibtn" data-act="open" data-k="lang" aria-label="${esc(t('language'))}"><span class="pico lmenu"><img src="art/ic-menu.webp" alt=""><b>${esc(I.short(prefs.lang))}</b></span></button><button type="button" class="ibtn" data-act="open" data-k="settings" aria-label="${esc(t('settings'))}">${PICON.grinder}</button></div>
      </header></div>
    </div>
    <div class="wrap"><main class="homeIn">
      <div class="modes" id="homeInv" hidden></div>
      ${resumes||news?`<div class="modes">${news}${resumes}</div>`:''}
      <section class="menu"><div class="menuIn">
        <div class="special">${daily}
        </div>
        <h2 class="sec next">${esc(t('atTable'))}</h2>
        ${(stats.played||0)<3&&!stampOf('student')?mline('guided',t('gTitle'),t('gLine'),0,'','newp'):''}
        ${mline('cpu',t('playChar'),t('cpuD'),bestOf(['cpu']),`<span class="faces" aria-hidden="true">${faces}</span>`)}
        ${mline('match',t('mmTitle'),t('mmLine'))}
        ${mline('friends',t('friends'),corrMineN()?t('corrYourN',{n:corrMineN()}):t('friendsD'),bestOf(['pp','online','duel','table','corr']),'',corrMineN()?'corrdue':'')}
        <h2 class="sec next">${esc(t('menuSides'))}</h2>
        <div class="sides">
        ${mline('records',t('records'),stampCount()?t('menuRecordsD')+' · '+t('stCount',{n:stampCount(),m:stampsShown().length}):t('menuRecordsD'),bestOf(null))}
        ${mline('howto',t('howTo'),t('menuHowD'),0)}
        ${mline('dojam',t('fbTitle'),t('fbLine'),0)}
        ${plusOpen()?mline('plus','Yamb Café Plus',hasPlus()?t('plusHave'):t('plusLine'),0,'','plusline'):''}
        </div>
      </div></section>${nudgeHTML()}
      <p class="homeabout">${esc(t('homeAbout'))}</p>
      <p class="homefoot">Yamb Café · ${siteLinks()}</p>
    </main></div>`;
  frFab();
  fitSign();
}

/* The name on the shop's sign board: letters laid in code onto the painted board, in its perspective. Each picture's
   board is a quadrilateral (its brass inner frame, as fractions of the picture); the 1000x200 sign box is mapped onto
   it with a matrix3d, then nudged sideways so the letters sit midway between the brass sides by eye. */
const SIGNQ={phone:[[0.07422,0.19978],[0.82695,0.15480],[0.82865,0.24782],[0.07422,0.28060]],
             wide:[[0.08648,0.16732],[0.37718,0.11849],[0.37791,0.22786],[0.08721,0.26367]]};
const WIDE=matchMedia('(min-width:600px)');
function fitSign(){
  const shop=document.querySelector('#home .shop'),sg=shop&&shop.querySelector('.sign');if(!sg)return;
  const W=shop.clientWidth,H=shop.clientHeight;if(!W||!H)return;
  const [x0,y0,x1,y1,x2,y2,x3,y3]=SIGNQ[WIDE.matches?'wide':'phone'].flat().map((v,i)=>v*(i%2?H:W));
  const dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3,den=dx1*dy2-dx2*dy1;
  const g=(dx3*dy2-dx2*dy3)/den,h=(dx1*dy3-dx3*dy1)/den,a=x1-x0+g*x1,b=x3-x0+h*x3,d=y1-y0+g*y1,e=y3-y0+h*y3;
  sg.style.paddingLeft=sg.style.paddingRight='0px';
  sg.style.transform=`matrix3d(${a/1000},${d/1000},0,${g/1000},${b/200},${e/200},0,${h/200},0,0,1,0,${x0},${y0},0,1)`;
  const r=document.createRange();r.selectNodeContents(sg);const t=r.getBoundingClientRect(),o=shop.getBoundingClientRect();
  if(!t.width)return;
  const ym=(t.top+t.bottom)/2-o.top,xl=x0+(x3-x0)*((ym-y0)/(y3-y0)),xr=x1+(x2-x1)*((ym-y1)/(y2-y1));
  const off=(xl+xr)/2-((t.left+t.right)/2-o.left),k=1000/(xr-xl);
  if(off>0)sg.style.paddingLeft=2*off*k+'px';else sg.style.paddingRight=-2*off*k+'px';
}
addEventListener('resize',()=>{if(!$('home').hidden)fitSign();});
if(document.fonts)document.fonts.ready.then(()=>{if(!$('home').hidden)fitSign();});

/* ---------- game screen ---------- */
function cellHTML(p,c,r){
  const v=G.players[p].sheet[c][r],tn=G.turn;if(v===undefined)return '';
  if(v!==null){
    const j=ui.just,just=j&&j.p===p&&j.c===c&&j.r===r;
    const rot=((c.charCodeAt(0)*7+r.charCodeAt(0)*3+r.length*11)%7)-3;
    const fr=G.mode==='corr'&&G.corr&&G.corr.fresh&&G.corr.fresh.includes(p+'|'+c+'|'+r);
    return `<span class="w${just?' just':''}${v===0?' z':''}${fr?' fresh':''}" style="--rot:${rot}deg">${v}</span>`;
  }
  const pd=G.mode==='puzzle'&&G.pzDone;
  if(pd&&pd.bc===c&&pd.br===r)return `<span class="cell static pzbest">${pd.bs}</span>`;
  if(pd&&pd.c===c&&pd.r===r)return `<span class="cell static pzyou">${pd.s}</span>`;
  const bp=ui.botPick;
  if(bp&&p===G.current&&bp.c===c&&bp.r===r&&!ui.rolling)return `<span class="cell sel static">${E.score(G.rules,r,tn.dice,tn.roll)}</span>`;
  if(canWriteUI(p,c,r)){
    const s=E.score(G.rules,r,tn.dice,tn.roll),sel=ui.sel&&ui.sel.c===c&&ui.sel.r===r;
    const call=c==='ann'&&!tn.announced,ann=c==='ann'&&tn.announced===r;
    const tip=ui.tip&&ui.tip.type==='write'&&ui.tip.c===c&&ui.tip.r===r;
    const cls='cell'+(sel?' sel':'')+(call?' call':'')+(ann?' ann':'')+(s===0&&!call?' zero':'')+(tip?' tip':'');
    return `<button type="button" class="${cls}" data-act="cell" data-c="${c}" data-r="${r}" aria-label="${esc(rowName(r)+', '+colName(c)+': '+s)}">${s}</button>`;
  }
  return '';
}
function sheetHTML(p){
  const g=G,pl=g.players[p],cols=g.rules.cols,calc={};
  cols.forEach(c=>{calc[c]=E.colTotals(g.rules,pl.sheet[c]);});
  const row=r=>`<tr><th scope="row" class="lab">${UPPER.includes(r)?miniFace(+r)+`<span class="sr">${esc(rowName(r))}</span>`:esc(rowName(r))}</th>${cols.map(c=>`<td>${cellHTML(p,c,r)}</td>`).join('')}</tr>`;
  const sum=(cls,label,fn)=>`<tr class="${cls}"><th scope="row" class="lab">${label}</th>${cols.map(c=>`<td>${fn(calc[c])}</td>`).join('')}</tr>`;
  const zl={fit:t('zFit'),large:t('zLarge'),huge:t('zHuge')}[zoomMode()];
  let h=`<thead><tr><th class="lab" scope="col"><span class="sr">${esc(name(p))}</span><button type="button" class="zbtn" data-act="zoom" aria-label="${esc(t('zLabel')+': '+zl)}">${ICON.zoom}<span>${esc(zl)}</span></button></th>${cols.map(c=>`<th scope="col"><button type="button" class="colh" data-act="colinfo" data-v="${c}" title="${esc(colName(c))}" aria-label="${esc(colName(c)+': '+t('colD.'+c))}"><span class="sym">${colIcon(c)}</span><span class="cnm">${esc(t('cols.'+c))}</span></button></th>`).join('')}</tr></thead><tbody>`;
  UPPER.forEach(r=>{h+=row(r);});
  h+=sum('sum',`Σ<span class="sr"> ${esc(t('sumUp'))}</span>`,k=>k.upAny?`${k.up}${k.bonus?`<sup>+${k.bonus}</sup>`:''}`:'');
  h+=row('max')+row('min');
  h+=sum('sum',`<span class="midl">${esc(g.rules.mid==='plain'?'Max − Min':t('midOnes'))}</span>`,k=>k.mid===null?'':k.mid);
  LOWER.filter(r=>E.rowsOf(g.rules).includes(r)).forEach(r=>{h+=row(r);});
  h+=sum('sum',`Σ<span class="sr"> ${esc(t('sumLow'))}</span>`,k=>k.lowAny?k.low:'');
  h+=sum('tot',esc(t('total')),k=>k.any?k.total:'');
  const labw=cols.length>=6?'17%':cols.length===5?'19%':'22%';
  return `<table class="c${cols.length}" style="--labw:${labw};--pc:${(LOOK16?PCOL:PCOL_LITE)[p%6]}">${h}</tbody></table>`;
}
function renderGame(){
  const g=G,view=getView(),st=standings(g),winner=g.over&&st.length>1&&st[0].score>st[1].score?st[0].i:-1;
  const n=g.players.length,mid=(n-1)/2;
  const chips=g.players.map((p,i)=>{
    const sc=E.total(g.rules,p.sheet),cur=!g.over&&i===g.current&&g.status!=='waiting';
    const dy=n>2?Math.round(Math.pow(Math.abs(i-mid)/mid,2)*7):0;
    const lab=[name(i),fmt(sc),cur?t('toPlay'):'',i===winner?t('winner'):''].filter(Boolean).join(', ');
    return `<button type="button" class="chip seat${view===i?' view':''}${i===winner?' win':''}${cur?' cur':''}${p.left?' gone':''}" data-act="view" data-p="${i}" style="--pc:${PCOL_LITE[i%6]};--dy:${dy}px" aria-pressed="${view===i}" aria-label="${esc(lab)}">
      <span class="sring">${seatFace(i)}</span><span class="cn">${esc(name(i))}</span><span class="cs">${fmt(sc)}</span></button>`;
  }).join('');
  const waiting=g.mode==='online'&&g.status==='waiting';
  const ow=$('game').querySelector('.sheetWrap.tight'),keepTop=ow?ow.scrollTop:0;   /* a sheet in its own box keeps where it was scrolled to */
  $('game').innerHTML=`<div class="wrap">
    <header class="gtop"><button type="button" class="ibtn" data-act="exit" aria-label="${esc(t('exit'))}">${ICON.back}</button><div class="chips table n${Math.min(n,6)}">${chips}</div>
      <button type="button" class="ibtn" data-act="open" data-k="settings" aria-label="${esc(t('settings'))}">${PICON.grinder}</button></header>
    ${onlineBanner()}${g.mode==='puzzle'&&!g.pzDone?`<div class="peekbar pzbar" role="status"><span>${esc(t('pzBanner'))}</span></div>`:''}
    ${waiting?lobbyCardHTML(g):`${peekBarHTML()}<div class="sheetWrap"><div class="paper" aria-label="${esc(t('sheetOf',{name:name(view)}))}">${sheetHTML(view)}</div></div>`}
  </div>`;
  if(keepTop){const w=$('game').querySelector('.sheetWrap');if(w){w.classList.add('tight');w.style.setProperty('--sheet-h',ow.style.getPropertyValue('--sheet-h'));w.scrollTop=keepTop;}}
}
/* a seat's portrait: the character for a computer, your own portrait on your phone, the painted portrait another
   player chose (online), else their initial in their colour */
function seatFace(i){
  const p=G.players[i];
  if(isBot(i)&&CHARS[p.char])return `<span class="sface bot" aria-hidden="true">${avatar(p.char)}</span>`;
  const mine=G.mode!=='pp'&&mySeat()===i,id=mine?myPortrait():(p.pic&&(ALL_PORTRAITS.includes(p.pic)||p.pic===GUEST)?p.pic:'');
  return portraitHTML(id,name(i),'sface');
}
function peekBarHTML(){
  if(!G||ui.peek==null||!G.players[ui.peek])return '';
  const mine=ui.peek===mySeat()&&G.mode!=='pp';if(mine&&ownView())return '';
  return `<div class="peekbar" role="status"><span>${esc(mine?t('peekMine'):t('peekLook',{name:name(ui.peek)}))}</span><button type="button" class="sbtn" data-act="peekoff">${esc(t(ownView()?'peekOwn':'peekBack'))}</button></div>`;
}
/* the waiting room: the rules and the timer for everyone to see; the host can change them until the start */
function lobbyCardHTML(g){
  const host=!!(online&&online.host),sec=timerSec(g)||0;
  return `<div class="lobbycard"><h3>${esc(t('rulesLabel'))}</h3>
    <div class="toggle"><span>${esc(rulesBrief(g.rules))}<small>${esc(lenLine(g.rules))}</small></span>${host?`<button type="button" class="sbtn ink" data-act="editrules">${esc(t('change'))}</button>`:''}</div>
    <h3>${esc(t('tTimer'))}</h3>
    ${host?seg('tseclobby',[[0,t('tOff')],[30,'30 s'],[60,'60 s'],[90,'90 s']],sec):`<p class="lval">${esc(sec?sec+' s':t('tOff'))}</p>`}
    <p class="fine">${esc(host?t('lobbyEdit'):t('lobbyHostSets',{name:name(0)}))}</p>${host&&acctOn()&&C&&C.available()?`<button type="button" class="btnInk frcallbtn" data-act="open" data-k="online">${esc(t('frCall'))}</button>`:''}</div>`;
}
function lobbyRules(){
  if(!G||G.mode!=='online'||!online||!online.host||G.status!=='waiting'||!onlineReady()||E.sameRules(G.rules,prefs.rules))return;
  G.rules=E.normRules(prefs.rules);G.players.forEach(p=>{p.sheet=E.newSheet(G.rules);});G.turn=freshTurn(G);saveGame(true);render();
}
function hasBots(){return !!(G&&G.players.some((p,i)=>isBot(i)));}
/* The tray is drawn again at every step of a computer's turn. The bubble must not pop up again each time: its little
   entrance carries on from where it was (a negative delay; long past, it simply stands there). */
const bubbleAge=()=>`style="animation-delay:-${Math.max(0,Date.now()-ui.bubble.at)}ms"`;
function bubbleHTML(){
  if(!G||!hasBots())return '';
  /* the computer player who is talking or playing; between turns the last one stays at the table */
  let botI=ui.bubble&&isBot(ui.bubble.i)?ui.bubble.i:(isBot(G.current)&&!G.over?G.current:-1);
  if(botI<0)botI=ui.lastBot!=null&&isBot(ui.lastBot)?ui.lastBot:G.players.findIndex((p,i)=>isBot(i));
  ui.lastBot=botI;
  const ck=CHARS[G.players[botI].char]?G.players[botI].char:'profesor',c=CHARS[ck],b=ui.bubble&&ui.bubble.i===botI?ui.bubble.text:'';
  return `<span class="cmini big" style="--ring:${c.ring}" aria-hidden="true">${avatar(ck)}</span>${b?`<span class="bubble" role="status" ${bubbleAge()}>${esc(b)}</span>`:''}`;
}
function bubbleTop(){
  const b=ui.bubble;if(!G||!b||!b.text||!isBot(b.i))return '';
  const ck=CHARS[G.players[b.i].char]?G.players[b.i].char:'profesor';
  return `<span class="bubble" role="status" data-p="${b.i}" ${bubbleAge()}><span class="cmini bface" style="--ring:${CHARS[ck].ring}" aria-hidden="true">${avatar(ck)}</span>${esc(b.text)}</span>`;
}
/* under the seat of the one speaking, kept on screen */
function placeBubble(){
  const el=$('bubbleRow'),b=el&&el.querySelector('.bubble');if(!b)return;
  const seat=document.querySelector(`.chip[data-p="${b.dataset.p}"] .sring`),box=el.getBoundingClientRect();if(!seat)return;
  const r=seat.getBoundingClientRect(),w=b.offsetWidth,x=Math.max(0,Math.min(box.width-w,r.left+r.width/2-box.left-w/2));
  b.style.left=x+'px';b.style.setProperty('--tail',Math.max(14,Math.min(w-14,r.left+r.width/2-box.left-x))+'px');
}
function renderBubble(){
  const el=$('bubbleRow');if(!el||!G)return;el.said=ui.bubble;
  if(el.classList.contains('over')){el.innerHTML=bubbleTop();fitBubble();placeBubble();return;}
  el.innerHTML=bubbleHTML();fitBubble();
}
/* a long line gets a smaller hand instead of being cut off */
function fitBubble(){
  const b=document.querySelector('#bubbleRow .bubble');if(!b)return;
  b.classList.remove('s1','s2');
  if(b.scrollHeight>b.clientHeight+1){b.classList.add('s1');if(b.scrollHeight>b.clientHeight+1){b.classList.remove('s1');b.classList.add('s2');}}
}
/* A spinning cup: a strip of painted frames (art/cup/spin.webp) of the cup turning on its own axis; in the v16 look the cup,
   seen from above, turns on the felt so fast its pips are a blur.
   Each cup gets its own face, speed, start and direction so the five never turn in step. */
function spinHTML(i){
  const roll=G&&G.turn?G.turn.roll:0,k=(i*7919+roll*104729)%1000/1000;
  if(!LOOK16||OLDCUPS)return `<span class="spin" style="--sp:${(0.24+k*0.1).toFixed(3)}s;--sdel:-${(k*0.3).toFixed(3)}s;--sdir:${(i+roll)%2?'reverse':'normal'}"></span>`;
  return `<span class="spin cupspin" style="--sp:${(0.24+k*0.1).toFixed(3)}s;--sdel:-${(k*0.3).toFixed(3)}s;--sdir:${(i+roll)%2?'reverse':'normal'}"></span>`;
}
/* The tray, seen from in front: cups still in play stand big on the table in front of it; a kept cup is put down on a
   saucer in the middle of the tray, further away and so smaller. Both rows stay centred. */
function trayRows(back,front){
  return `<div class="drow back">${back.join('')}</div><div class="drow front">${front.join('')}</div>`;
}
/* After the tray is drawn again, every cup that changed place glides there from where it was (FLIP) */
function trayPlaces(){const m={};document.querySelectorAll('#dice .dslot').forEach(s=>{const d=s.querySelector('.die');if(d)m[d.dataset.i]=s.getBoundingClientRect();});return m;}
function trayGlide(before){
  if(reduce||!before)return;
  document.querySelectorAll('#dice .dslot').forEach(s=>{
    const d=s.querySelector('.die'),a=d&&before[d.dataset.i];if(!a||!s.animate)return;
    const b=s.getBoundingClientRect();if(!b.width)return;
    const dx=a.left+a.width/2-(b.left+b.width/2),dy=a.bottom-b.bottom,k=a.width/b.width;
    if(Math.abs(dx)<1&&Math.abs(dy)<1&&Math.abs(k-1)<.02)return;
    s.animate([{transform:`translate(${dx}px,${dy}px) scale(${k})`,transformOrigin:'50% 100%'},{transform:'none',transformOrigin:'50% 100%'}],
      {duration:dy<0||k>1.02?340:300,easing:'cubic-bezier(.3,1.25,.5,1)'});
  });
}
/* o.adv: the Professor or a hint says to keep this cup. It gets a gold rim and its number on a gold tag (v15.19). */
function dieHTML(v,i,o){
  const r=((i*37+v*11)%9)-4;
  if(o.unset)return `<button type="button" class="die unset${o.picked?' ghost':''}" data-act="tdie" data-i="${i}" aria-label="${esc(t('setDie',{n:i+1}))}">?</button>`;
  const cupping=!!(ui.cup&&ui.cup.idx.includes(i)),spinning=!o.idle&&(o.tumble||cupping);
  return `<span class="dslot${o.held?' kept':''}${!o.held&&ui.dropDie===i?' unkept':''}${o.adv?' adv':''}"><button type="button" class="die${o.held?' held':''}${o.held&&ui.popDie===i?' popin':''}${!o.held&&ui.dropDie===i?' popout':''}${o.idle?' idle':''}${o.tumble?' tumble':''}${o.ghost?' ghost':''}${cupping?' incup':''}" style="--r:${r}deg" data-act="${o.table?'tdie':'hold'}" data-i="${i}" aria-pressed="${!!o.held}" aria-label="${esc(o.idle?t('dieIdle'):t('die',{v})+(o.held?', '+t('kept'):''))}"${o.can?'':' disabled'}>${spinning?spinHTML(i):pipsHTML(o.idle?0:v)}</button>${o.adv?`<i class="advn" aria-hidden="true">${v}</i>`:''}</span>`;
}
/* first-game guide: short tips in the first game against the computer, each shown once */
function guideTip(){
  const g=G;if(!g||g.mode!=='cpu'||g.guided||g.over||prefs.guideDone||ui.rolling||ui.modal||ui.sel||!mayAct())return null;
  const me=mySeat();if(me<0||g.current!==me)return null;
  const seen=prefs.guideSeen||{},tn=g.turn,sh=g.players[me].sheet;
  let filled=0;for(const c in sh)for(const r in sh[c])if(sh[c][r]!=null)filled++;
  if(tn.roll>=1&&!seen.g1keep)return 'g1keep';
  if(tn.roll>=1&&!seen.g2yellow)return 'g2yellow';
  if(filled>=1&&tn.roll>=1&&!seen.g3cols)return 'g3cols';   /* after the roll: before it, the line there says what the computer wrote */
  if(filled>=1&&g.rules.cols.includes('ann')&&tn.roll===1&&!tn.announced&&!seen.g4call)return 'g4call';
  if(filled>=2&&tn.roll>=1&&!seen.g5maxmin)return 'g5maxmin';
  return null;
}
function guideText(k){
  return t(k==='g2yellow'?tk(k):k,{down:colName('down'),up:colName('up'),free:colName('free'),ann:colName('ann'),max:rowName('max'),min:rowName('min')});
}
function tipHTML(){
  const k=guideTip();if(!k)return '';
  return `<div class="tipcard" role="note"><p>${esc(guideText(k))}</p><button type="button" class="sbtn" data-act="tipok" data-k="${k}">${esc(t('gotIt'))}</button></div>`;
}
/* what a computer player is doing right now, so its turn can be followed: rolls, keeps these, writes there */
function botLine(tn,c){
  const nm=name(c),bp=ui.botPick;
  if(ui.rolling)return t('botRolls',{name:nm,n:tn.roll});
  if(!tn.roll)return t('thinking',{name:nm});
  if(bp)return t('botWrites',{name:nm,s:E.score(G.rules,bp.r,tn.dice,tn.roll),row:rowName(bp.r)});
  if(tn.announced&&tn.roll===1)return t('calls',{name:nm,row:rowName(tn.announced)});
  const kept=tn.dice.filter((v,i)=>tn.held[i]).sort((x,y)=>x-y).join(' ');
  return kept?t('botKeeps',{name:nm,dice:kept}):t('botRolled',{name:nm,n:tn.roll});
}
function renderTray(){
  const g=G,tn=g.turn,c=g.current,me=mayAct();
  document.documentElement.style.setProperty('--pcl',PCOL_LITE[c%6]);
  let st='',hint='',acts='',dice='';
  const undo=mayUndo()?`<button type="button" class="lnk" data-act="undo">${esc(t('undo'))}</button>`:'';
  const annPill=tn.announced?`<span class="pill">N · ${esc(rowName(tn.announced))}</span>`:'';
  const clockOn=clockGame();
  const clockHTML=clockOn?`<span class="clockgrp"><span class="clock" id="clock" aria-label="${esc(t('tTimer'))}">–</span>${G.paused?'':`<button type="button" class="pzbtn" data-act="pause" aria-label="${esc(t('tPause'))}">${ICON.pause}</button>`}</span>`:'';
  const who=`<span class="st"><b class="who">${esc(name(c))}</b><span class="rpill">${esc(g.mode==='table'?t('tableTurn'):tn.roll?t('rollOf',{n:tn.roll}):t('toPlay'))}</span></span>`;
  const idle=label=>`<button type="button" class="glass" disabled><b>${esc(label)}</b></button>`;
  const tipOn=ui.tip&&(ui.tip.type==='hold'||ui.tip.type==='announce');
  /* v15.11 phones: Roll is a round button beside the cups and the bell sits at the end of the hint line, so the mat loses the Roll row */
  const rr=LOOK16&&!sideLayout()&&g.mode!=='table'&&g.mode!=='puzzle';let knob='',bell='',rail='';
  if(g.mode==='table'&&!g.over){
    const can=me&&!ui.rolling;
    dice=trayRows([],tn.dice.map((v,i)=>v?dieHTML(v,i,{table:true,can,ghost:ui.pick===i,adv:tipOn&&ui.tip.held&&ui.tip.held[i]}):dieHTML(0,i,{unset:true,picked:ui.pick===i})));
  }else{
    const dt=ui.holdTurn&&ui.holdTurn.dice.length===tn.dice.length?ui.holdTurn:tn;   /* a newer roll is waiting its turn to be shown */
    const showIdle=dt.roll===0&&!ui.rolling;
    const can=me&&!g.over&&!ui.rolling&&tn.roll>=1;
    const rolling=i=>ui.rolling&&ui.rollIdx&&ui.rollIdx.includes(i);
    const kept=i=>dt.held[i]&&!showIdle&&!rolling(i),one=(v,i)=>dieHTML(v,i,{held:kept(i),idle:showIdle,can,tumble:rolling(i),adv:tipOn&&ui.tip.held&&ui.tip.held[i]&&!ui.rolling});
    dice=trayRows(dt.dice.map((v,i)=>kept(i)?one(v,i):''),dt.dice.map((v,i)=>kept(i)?'':one(v,i)));
  }
  if(g.mode==='online'&&!onlineReady()){st=`<span class="st">${esc(statusText())}</span>`;hint='&nbsp;';if(rr)rail=`<button type="button" class="glass round" disabled aria-label="${esc(t('roll'))}">${ICON.toss}</button><span class="rgap"></span>`;else acts=idle(t('roll'));}
  else if(g.mode==='puzzle'&&g.pzDone){
    st=`<span class="st"><b class="who">${esc(t('pzTitle'))}</b></span>`;
    hint=esc(g.pzDone.loss?t('pzDoneOff',{n:fmt1(g.pzDone.loss)}):t('pzDoneBest'));
    acts=`<button type="button" class="bigbtn go" data-act="pzshow">${esc(t('pzSee'))}</button><button type="button" class="bigbtn ghost" data-act="exit">${esc(t('menu'))}</button>`;
  }
  else if(g.over&&g.mode==='corr'&&g.corr.status!=='done'&&!g.corr.pend){
    st=`<span class="st">${esc(t('over'))}</span>`;hint=esc(t('corrClosed'));
    acts=`<button type="button" class="bigbtn go" data-act="corrlist">${esc(t('corrGames'))}</button><button type="button" class="bigbtn ghost" data-act="exit">${esc(t('menu'))}</button>`;
  }
  else if(g.mode==='corr'&&!g.over&&!mayAct()){
    const pend=g.corr.pend;
    st=pend?`<span class="st"><b class="who">${esc(t(g.corr.err?'corrNotSent':'corrSending'))}</b></span>`:`<span class="st"><b class="who">${esc(name(c))}</b><span class="rpill">${esc(t('toPlay'))}</span></span>`;
    hint=esc(pend?(g.corr.err?t('corrNotSentD'):'\u00a0'):t('corrWaitD',{name:name(c)}));
    acts=`<button type="button" class="bigbtn cream" data-act="corrlist">${esc(t('corrGames'))}</button><button type="button" class="bigbtn ghost" data-act="exit">${esc(t('menu'))}</button>`;
  }
  else if(g.over){
    const s=standings(g),win=s.length>1&&s[0].score>s[1].score?s[0].i:-1;
    st=`<span class="st">${esc(t('over'))}</span>${undo}`;
    hint=esc(g.players.length===1?t('finalScore',{s:fmt(s[0].score)}):win<0?t('draw'):(win===mySeat()?t('youWin'):t('wins',{name:name(win)})));
    acts=`<button type="button" class="bigbtn go" data-act="results">${esc(t('results'))}</button><button type="button" class="bigbtn ghost" data-act="exit">${esc(t('menu'))}</button>`;
  }else if(g.mode==='online'&&g.status==='waiting'){
    st=`<span class="st">${esc(t('playersN',{n:g.players.length}))}</span>`;
    if(online.host)st+=(g.players.length<MAX_PLAYERS?`<button type="button" class="lnk" data-act="onaddbot">+ ${esc(t('addComputer'))}</button>`:'')+(botSeats().length?`<button type="button" class="lnk minus" data-act="onrmbot" aria-label="${esc(t('rmComputer'))}" title="${esc(t('rmComputer'))}">−</button>`:'');
    const mmh=g.mm?(g.mm.go?t('mmStartIn',{s:'\u0000'}):t('mmWaitMore')):'';
    if(g.mm){hint=esc(mmLine(g.mm.r,g.mm.max,g.mm.t))+'<br>'+esc(mmh).replace('\u0000',`<b class="mmcd">${Math.max(0,Math.ceil((g.mm.go-Date.now())/1000))}</b>`);acts=online.host?`<button type="button" class="bigbtn go" data-act="startonline"${g.players.length<2?' disabled':''}>${esc(t('startNow'))}</button><button type="button" class="bigbtn ghost" data-act="exit">${esc(t('lbCancel'))}</button>`:`<button type="button" class="bigbtn ghost" data-act="exit">${esc(t('lbCancel'))}</button>`;}
    else if(online.host){hint=esc(t('lobbyHost'));acts=`<button type="button" class="bigbtn cream" data-act="share">${esc(t('shareLink'))}</button><button type="button" class="bigbtn go" data-act="startonline"${g.players.length<2?' disabled':''}>${esc(t('startNow'))}</button>`;}
    else if(!g.mm){hint=esc(t('lobbyGuest',{name:name(0)}));acts=idle(t('waitStart'));}
  }else if(othersTurn()){
    st=who+(annPill||undo);
    hint=isBot(c)?esc(botLine(tn,c)):ui.rolling?'&nbsp;':esc(t('hWaitTurn',{name:name(c)}));
    acts=idle(t('waitTurn',{name:name(c)}));
    if(awayNow()&&!ui.rolling){hint=esc(t('awayHint',{name:name(c)}));acts=`<button type="button" class="bigbtn cream" data-act="skipaway">${esc(t('awaySkip'))}</button>`;}
  }else{
    st=who+(annPill||undo);
    const sel=ui.sel,selCall=sel&&sel.c==='ann'&&!tn.announced;
    if(ui.tipText&&!sel)hint=`<span class="tipT">${esc(ui.tipText)}</span>`;
    else if(g.mode==='table')hint=esc(!diceSet()?t('tEnter'):sel?(selCall?t('hCall'):t('hSel')):t(tk('tPick')));
    else if(ui.rolling)hint='&nbsp;';
    else if(tn.roll===0&&wroteLine())hint=esc(wroteLine());
    else if(tn.roll===0)hint=esc(g.mode==='pp'||g.mode==='table'?t('hStartPass'):t('hStart'));
    else if(selCall)hint=esc(t('hCall'));
    else if(sel)hint=esc(t('hSel'));
    else if(tn.announced)hint=esc(t('hAnn',{row:rowName(tn.announced)}));
    else if(g.mode==='puzzle')hint=esc(t('pzHint'));
    else if(tn.roll>=3)hint=esc(t('hLast'));
    else if(!E.hasLater(g.rules,cur().sheet))hint=esc(t('hMust'));
    else hint=newPlayer()?esc(tn.held.some(Boolean)?t(tk('hKept')):t(tk('hHold'))):'&nbsp;';/* instructions only in the first two games */
    const hintBtn=hintsAllowed()&&!sel?`<button type="button" class="hintbtn" data-act="hint" aria-label="${esc(t('hint'))}" title="${esc(t('hint'))}"><img class="bell" src="art/page/bell.webp" alt="" draggable="false"></button>`:'';
    if(sel&&!ui.rolling&&rr){
      /* v15.14 phones: the same two places on the right rail: Write where Baci was, × where the bell was */
      const s=E.score(g.rules,sel.r,tn.dice,tn.roll),lab=rowName(sel.r),sym=E.COLS[sel.c].sym;
      const wr=`<button type="button" class="bigbtn ${selCall?'cream':s?'go':'red'} rbtn rnum" data-act="write" aria-label="${esc(s?t('write',{s,row:lab,col:sym}):t('scratch',{row:lab,col:sym}))}"><b>${s}</b>${ICON.pen}</button>`;
      rail=(selCall?`<button type="button" class="bigbtn go rbtn rcall" data-act="announce" aria-label="${esc(t('announce',{row:lab}))}"><b>N</b></button>`:'')+wr+
        `<button type="button" class="bigbtn ghost rbtn x" data-act="cancel" aria-label="${esc(t('cancel'))}">×</button>`;
      hint=esc(selCall?t('announce',{row:lab})+' · '+t('writeNow',{s}):s?t('write',{s,row:lab,col:sym}):t('scratch',{row:lab,col:sym}));
    }else if(sel&&!ui.rolling){
      const s=E.score(g.rules,sel.r,tn.dice,tn.roll),lab=rowName(sel.r),sym=E.COLS[sel.c].sym;
      if(selCall)acts=`<button type="button" class="bigbtn go" data-act="announce">${esc(t('announce',{row:lab}))}</button><button type="button" class="bigbtn cream" data-act="write">${esc(t('writeNow',{s}))}</button>`;
      else acts=`<button type="button" class="bigbtn ${s?'go':'red'}" data-act="write">${esc(s?t('write',{s,row:lab,col:sym}):t('scratch',{row:lab,col:sym}))}</button>`;
      acts+=`<button type="button" class="bigbtn ghost x" data-act="cancel" aria-label="${esc(t('cancel'))}">×</button>`;
    }else if(g.mode==='table'){
      const segs=[1,2,3].map(n=>`<button type="button" data-act="troll" data-n="${n}" aria-pressed="${tn.roll===n}">${esc(t('tRoll'+n))}</button>`).join('');
      const picker=ui.pick>=0?`<div class="picker">${[1,2,3,4,5,6].map(v=>`<button type="button" data-act="tval" data-v="${v}" aria-label="${v}">${v}</button>`).join('')}</div>`:'';
      acts=`<div style="flex:1;display:grid;gap:8px">${picker}<div class="acts"><div class="rollseg" style="flex:1">${segs}</div>${SC.supported()?`<button type="button" class="hintbtn" data-act="open" data-k="scan" aria-label="${esc(t('tScan'))}" title="${esc(t('tScan'))}" style="color:var(--cream)">${ICON.cam}</button>`:''}${hintBtn}</div></div>`;
    }else if(g.mode==='puzzle'){
      acts='';
    }else{
      const pips=[0,1,2].map(k=>`<i style="display:inline-block;width:9px;height:9px;border-radius:50%;margin:0 2px;${k<tn.roll?'border:1.5px solid var(--cream);box-sizing:border-box':'background:var(--cream)'}"></i>`).join('');
      const dis=!canRoll()&&!ui.rolling;
      if(rr){
        const left=[0,1,2].map(k=>`<i${k<tn.roll?' class="used"':''}></i>`).join('');
        knob=`<button type="button" class="glass round" data-act="roll"${dis?' disabled':''} aria-label="${esc(tn.roll?t('rollAgain'):t('roll'))}">${ICON.toss}<span class="rleft" aria-hidden="true">${left}</span></button>`;
        rail=knob+(hintBtn||'<span class="rgap"></span>');acts='';
      }else acts=`<button type="button" class="glass" data-act="roll"${dis?' disabled':''}><b>${esc(tn.roll?t('rollAgain'):t('roll'))} <span aria-hidden="true">${pips}</span></b>${newPlayer()&&COARSE?`<small>${esc(prefs.shake&&A.motion.supported()?t('shakeHint'):t('holdHint'))}</small>`:''}</button>${hintBtn}`;
    }
  }
  if(guideTip()&&!(tn.roll===0&&wroteLine()))hint='&nbsp;';/* the tip card says it; the tray line stays quiet */
  if(ui.msg)hint=`<span class="err">${esc(ui.msg)}</span>`;
  if(clockOn&&g.paused){
    const r=g.paused.ready||[],seats=humanSeats(g),me2=mySeat();
    const by=g.paused.by!=null&&g.players[g.paused.by]?name(g.paused.by):'';
    const btns=seats.map(i=>{const on=r.includes(i),can=g.mode==='pp'||i===me2;
      return `<button type="button" class="rdy${on?' on':''}" style="--pc:${PCOL[i%6]}" data-act="ready" data-i="${i}"${can?'':' disabled'}>${on?'✓ ':''}${esc(name(i))}</button>`;}).join('');
    $('tray').innerHTML=`<div class="trayIn"><div class="clockline"><i id="clockbar" style="transform:scaleX(${clockFrac()})"></i></div><div class="status"><span class="st"><b class="who">${esc(t('tPaused',{name:by}))}</b></span><span class="sright">${clockHTML}${emoHTML()}</span></div>
      <div class="pzboard"><img src="art/page/board.webp" alt="" draggable="false"><span>${esc(t('backSoon'))}</span></div>
      <p class="hint">${esc(t(g.mode==='pp'?'tTapReady':'tWaitReady'))}</p><div class="rdyrow">${btns}</div>
      ${g.mode==='online'&&online&&online.host?`<button type="button" class="lnk" style="justify-self:center" data-act="resumenow">${esc(t('tResumeNow'))}</button>`:''}</div>`;
    stabTray();return;
  }
  /* The name and the roll number are already in the name chip on top and on the Roll button, so when the status line
     has nothing else to show (no clock, reactions, undo or call) it is left out and the chalkboard gets the room. */
  const emo=emoHTML(),bare=!clockOn&&!emo&&st===who&&g.mode!=='table';
  /* desktop: the computer player sits across the table, at the top of the tray panel */
  /* phones (13 Dec): the computer speaks from the top of the tray, so the bubble no longer covers the column names */
  const side=sideLayout()?(hasBots()?`<div class="bubbleRow fixed side" id="bubbleRow">${bubbleHTML()}</div>`:''):`<div class="bubbleRow over intray" id="bubbleRow">${bubbleTop()}</div>`;
  const before=trayPlaces(),oldRow=$('bubbleRow');
  $('tray').innerHTML=side+`<div class="trayIn${bare?' bare':''}${rr?' rr':''}${rr&&!acts?' noacts':''}${rail?' hasrail':''}">${clockOn?`<div class="clockline"><i id="clockbar" style="transform:scaleX(${clockFrac()})"></i></div>`:''}${bare?'':`<div class="status">${st}<span class="sright">${clockHTML}${emo}</span></div>`}${g.mode==='online'&&g.status==='waiting'?seatsHTML(g):`<div class="dice${g.rules.dice===6?' six':''}${ui.cup?' shaking':''}" id="dice">${dice}</div>`}${rail?`<div class="rrail${rail.split('rbtn').length>3?' r3':''}">${rail}</div>`:''}<p class="hint" aria-live="polite">${hint}</p><div class="acts">${acts}</div>${keysHTML(g)}</div>${tipHTML()}`;
  /* the same words are still being said: keep the bubble that is already on screen, so its portrait can't blink either */
  const row=$('bubbleRow');
  if(row&&ui.bubble){if(oldRow&&oldRow.said===ui.bubble&&oldRow.className===row.className){const b=oldRow.querySelector('.bubble');if(b){b.style.animationDelay=`-${Date.now()-ui.bubble.at}ms`;row.replaceWith(oldRow);}}$('bubbleRow').said=ui.bubble;}
  landKeep();cupSync();
  if(!side.includes('fixed side')&&$('bubbleRow')&&$('bubbleRow').firstChild){fitBubble();placeBubble();}
  stabTray();
  trayGlide(before);   /* after the tray has its kept height: the desktop panel centres its content, so measuring earlier saw a jump that isn't there */
}
/* the lobby: who has sat down, and empty chairs for the seats still free (up to four shown) */
function seatsHTML(g){
  const free=Math.max(0,Math.min(g.maxp||MAX_PLAYERS,Math.max(4,g.players.length+1))-g.players.length);
  const taken=g.players.map((p,i)=>{
    const ck=isBot(i)&&CHARS[p.char]?p.char:null;
    return `<span class="seat"><span class="cmini" style="--ring:${ck?CHARS[ck].ring:PCOL[i%6]}">${ck?avatar(ck):`<b>${esc(String(name(i)).slice(0,1).toUpperCase())}</b>`}</span><span class="sn">${esc(name(i))}</span></span>`;
  }).join('');
  const chairs=Array.from({length:free},()=>`<span class="seat free"><img src="art/page/chair.webp" alt="" draggable="false"><span class="sn">${esc(t('freeSeat'))}</span></span>`).join('');
  return `<div class="seats" id="dice">${taken}${chairs}</div>`;
}
/* keyboard keys, shown in the desktop layout during the first games */
function keysHTML(g){
  if(!newPlayer()||g.mode==='table')return '';
  return `<p class="keys" aria-hidden="true"${mayAct()?'':' style="visibility:hidden"'}><kbd>${esc(t('kSpace'))}</kbd> ${esc(t('kRoll'))} · <kbd>1</kbd>–<kbd>${g.rules.dice}</kbd> ${esc(t('kKeep'))} · <kbd>Enter</kbd> ${esc(t('kWrite'))}</p>`;
}
/* the spin slows down for its last few frames, then the cups stop and show their faces */
function tickDice(n){
  const el=$('dice');if(!el||!ui.rollIdx)return;
  if(n===SPIN_TICKS-3)el.querySelectorAll('.die.tumble').forEach(d=>d.classList.add('slow'));
}
function render(){
  if(screen!=='game'||!G)return;
  guidedAdvice();
  const a=document.activeElement,key=a&&a.dataset&&a.dataset.act?[a.dataset.act,a.dataset.i||'',a.dataset.c||'',a.dataset.r||'',a.dataset.p||''].join('|'):null;
  renderGame();renderTray();
  if(key){const el=[...document.querySelectorAll('[data-act]')].find(e=>[e.dataset.act,e.dataset.i||'',e.dataset.c||'',e.dataset.r||'',e.dataset.p||''].join('|')===key);if(el&&!el.disabled){try{el.focus({preventScroll:true});}catch(e){}}}
  const tr=$('tray');if(tr)document.documentElement.style.setProperty('--tray-h',tr.offsetHeight+'px');
  applyZoom();sidePanel();fitBubble();chipFx();turnFx();
}
/* Sheet size: Fit (the default) shrinks every row so the whole board shows above the tray.
   Large and Huge are steps up from Fit and scroll. */
const ZOOMS=['fit','large','huge'];
/* The tray never shrinks during a game: lines that come and go (the status line, a two-line hint, the shake hint)
   would otherwise move the dice and resize the score sheet on every turn. Its tallest height is kept, and the room
   for the status line is kept even while it is left out. Desktop: the panel sits beside the sheet, top to bottom. */
function stabTray(){
  const tr=$('tray'),ti=tr&&tr.querySelector('.trayIn');if(!ti)return;
  const key=(G&&G.id)+'|'+window.innerWidth+'x'+window.innerHeight;
  if(ui.trayKey!==key){ui.trayKey=key;ui.trayMax=0;}
  let h=ti.offsetHeight;
  /* alone at the table (the Daily, practice) the status line only comes back at the end, so no room is kept for it */
  /* v15.10.1: on phones the status line is a tab on the mat's edge and needs no row */
  const tab=LOOK16&&!matchMedia('(min-width:1000px) and (min-aspect-ratio:4/3)').matches;
  if(!tab&&ti.classList.contains('bare')&&!(G&&G.players.length===1))h+=30+(parseFloat(getComputedStyle(ti).rowGap)||8);
  if(h>ui.trayMax)ui.trayMax=h;
  ti.style.minHeight=ui.trayMax+'px';
  /* the reactions panel opens upward; with no room above its button (the waiting room on a computer) it opens downward */
  const ep=tr.querySelector('.emopop');if(ep&&ep.getBoundingClientRect().top<8)ep.classList.add('down');
}
function sidePanel(){
  const root=document.documentElement;
  if(!sideLayout()){['--side-top','--side-h','--colL'].forEach(k=>root.style.removeProperty(k));return;}
  const pp=document.querySelector('#game .paper');if(!pp)return;
  /* the sheet's column grows with its rows, so a big screen gets a bigger board rather than empty wood */
  const z=parseFloat(pp.style.getPropertyValue('--z'))||1,stage=Math.min(1700,window.innerWidth-64);
  const col=Math.round(Math.max(560,Math.min(450*z,stage*0.6)));
  if(root.style.getPropertyValue('--colL')!==col+'px')root.style.setProperty('--colL',col+'px');
  const r=pp.getBoundingClientRect(),top=Math.round(r.top+window.scrollY);
  root.style.setProperty('--side-top',top+'px');
  /* a board taller than the screen scrolls; the tray panel stays put and on screen */
  root.style.setProperty('--side-h',Math.round(Math.min(r.height,window.innerHeight-top-16))+'px');
}
const sideLayout=()=>!!(window.matchMedia&&matchMedia('(min-width:1000px) and (min-aspect-ratio:4/3)').matches);
function zoomMode(){return ZOOMS.includes(prefs.zoom)?prefs.zoom:'fit';}
function applyZoom(){
  const paper=document.querySelector('#game .paper');if(!paper)return;
  paper.style.setProperty('--z','1');
  const tb=paper.querySelector('table'),tr=$('tray');if(!tb)return;
  const sw=paper.closest('.sheetWrap'),swPad=sw?parseFloat(getComputedStyle(sw).paddingTop)||0:0;
  /* measured from the sheet's box, not the sheet, which moves up when the box is scrolled */
  const top=(sw?sw.getBoundingClientRect().top+swPad:paper.getBoundingClientRect().top)+window.scrollY,trayH=tr&&!tr.hidden&&!sideLayout()?tr.offsetHeight+Math.max(0,window.innerHeight-tr.getBoundingClientRect().bottom):0;
  const padY=Math.max(0,paper.offsetHeight-tb.offsetHeight);   /* v16: the pad's paper edges (the glued strip on top) */
  const avail=window.innerHeight-top-trayH-22-padY,h=tb.offsetHeight||1;
  const side=sideLayout(),fit=Math.max(.6,Math.min(side?1.9:1.25,avail/h)),z=zoomMode();/* below 0.6 the text gets too small to read; the sheet scrolls instead */
  /* phone: Fit shows the whole board, the other two make it bigger and it scrolls. Desktop: Fit already fills the
     screen's height, so Larger and Largest grow from there and the page scrolls, with the tray staying in view. */
  const v=side?(z==='huge'?Math.min(3,fit*1.5):z==='large'?Math.min(2.5,fit*1.22):fit)
    :z==='huge'?Math.min(2,Math.max(1.3,fit*1.6)):z==='large'?Math.min(1.6,Math.max(1,fit*1.25)):fit;
  paper.style.setProperty('--z',v.toFixed(3));
  /* A short phone (an iPhone mini or SE, a browser with its bars showing) can't fit a big sheet even at the smallest
     readable size. Then the sheet scrolls in its own box between the seats and the tray, so no row is ever hidden
     behind the tray and the seats stay on screen; the page itself doesn't move. */
  const wrap=sw;
  if(wrap){
    const tight=!side&&z==='fit'&&top+tb.offsetHeight+padY>window.innerHeight-trayH-4;   /* measured: the rows don't shrink exactly with --z */
    wrap.classList.toggle('tight',tight);
    if(tight){   /* with others at the table, the tab on the mat's edge gets room below the Total row */
      const wt=wrap.getBoundingClientRect().top+window.scrollY;
      wrap.style.setProperty('--sheet-h',Math.max(140,Math.floor(window.innerHeight-wt-trayH-(G&&G.players.length>1?20:6)))+'px');
      if(window.scrollY)window.scrollTo(0,0);
    }else wrap.style.removeProperty('--sheet-h');
  }
}
window.addEventListener('resize',()=>{if(screen!=='game')return;if(ui.side!==sideLayout()){ui.side=sideLayout();render();return;}applyZoom();sidePanel();});
/* Totals count up and the chip bumps when a player scores. */
function chipFx(){
  if(!G)return;
  const tot=G.players.map(p=>E.total(G.rules,p.sheet));
  if(ui.totKey!==G.id||!ui.tot||ui.tot.length!==tot.length){ui.totKey=G.id;ui.tot=tot;return;}
  tot.forEach((v,i)=>{
    const o=ui.tot[i];
    if(v>o){const chip=document.querySelector(`.chip[data-p="${i}"]`),cs=chip&&chip.querySelector('.cs');if(cs){FX.countUp(cs,o,v,550,fmt);FX.pulse(chip,'bump',460);}}
  });
  ui.tot=tot;
}
/* When the turn passes to someone playing on this phone, their name drops in with a soft chime. */
function turnFx(){
  if(!G||G.over||G.players.length<2)return;
  const k=G.id+':'+G.current+':'+progress(G);
  if(ui.turnKey===k)return;
  const fresh=!ui.turnKey||ui.turnKey.split(':')[0]!==G.id;
  ui.turnKey=k;
  if(fresh||G.turn.roll!==0)return;
  const c=G.current;
  if(isBot(c)||(G.mode==='online'&&c!==mySeat())||(G.mode==='online'&&G.status!=='playing'))return;
  setTimeout(()=>{if(G&&!G.over&&ui.turnKey===k&&screen==='game'&&!ui.modal){FX.banner(name(c),t('toPlay'),PCOL[c%6]);A.turn();}},480);
}

/* ---------- pages and sheets ----------
   Everything but a few small sheets opens as a full page with a back arrow; the phone's own back gesture closes it. */
const SHEETS=['install','scan','rulesIn','frpanel','whatsnew'];
const MENUCARD=['friends','settings','howto','lang','rules','cpu','pp','table','duel','duelIn','online','account','plus','stoli','stol','stolIn','dar','who','dojam','testeri','dvoboji','obavijesti','prijatelji','prIn','corr'];   /* 'wall' is a cork board of its own */
const isPage=k=>!!k&&!SHEETS.includes(k);
window.addEventListener('popstate',()=>{if(ui.modal&&isPage(ui.modal.kind)){if(ui.backs.length)back();else if(pzLeave())goHome();else closeModal();}});
/* v14.3.2: the puzzle's answer is the end of the puzzle: back from it goes to the menu, not to the sheet */
const pzLeave=()=>ui.modal&&ui.modal.kind==='puzzle'&&G&&G.mode==='puzzle'&&screen==='game';
ui.backs=[];
/* opening a page from another page remembers the one underneath, so back returns there, one step at a time */
function pushBack(){const m=ui.modal;if(!m||!isPage(m.kind))return;if(m.kind==='pp'||m.kind==='table')syncPlayers(m);ui.backs.push(Object.assign({},m));}
function openModal(kind,o){
  if(kind==='pp'||kind==='online'||kind==='corr')useRules('rulesF');else if(kind==='cpu'||kind==='table'||kind==='duel')useRules('rulesCpu');
  const M=$('modal'),wasOpen=!M.hidden&&!M.classList.contains('closing');
  clearTimeout(ui.closeT);M.classList.remove('closing');
  if(!wasOpen)A.swish();
  if(!ui.modal)ui.lastFocus=document.activeElement;
  ui.modal=Object.assign({kind},o||{});
  if(kind==='rules')ui.draft=clone(o&&o.rules?o.rules:prefs.rules);
  const fresh=!$('panel').classList.contains('k-'+kind)||!wasOpen;
  {const pg=isPage(kind),P=$('panel');M.classList.toggle('page',pg);P.className='panel k-'+kind;
   if(pg&&!(history.state&&history.state.yc)){try{history.pushState({yc:1},'');}catch(e){}}}
  $('modal').hidden=false;renderModal();
  if(fresh)$('panel').scrollTop=0;
  const f=$('panel').querySelector('[data-autofocus]')||$('panel').querySelector('.x');if(f){try{f.focus();}catch(e){}}
}
function closeModal(){
  if(ui.modal&&ui.modal.kind==='scan')SC.close();
  ui.backs=[];
  const M=$('modal'),was=!!ui.modal&&!M.hidden;
  ui.modal=null;
  clearTimeout(ui.closeT);
  if(!was||FX.reduce){M.hidden=true;M.classList.remove('closing');$('panel').innerHTML='';}
  else{
    A.swish(true);M.classList.add('closing');
    ui.closeT=setTimeout(()=>{M.classList.remove('closing');if(!ui.modal){M.hidden=true;$('panel').innerHTML='';}},200);
  }
  if(ui.lastFocus&&ui.lastFocus.isConnected){try{ui.lastFocus.focus();}catch(e){}}
  frFab();
}
function back(){const b=ui.backs.pop();if(b){if(ui.modal&&ui.modal.kind==='scan')SC.close();ui.modal=null;openModal(b.kind,b);}else closeModal();}
const head=title=>ui.modal&&isPage(ui.modal.kind)
  ?`<div class="phead pg"><button type="button" class="x back" data-act="close" aria-label="${esc(t('close'))}">${ICON.back}</button><h2>${esc(title)}</h2></div>`
  :`<div class="phead"><h2>${esc(title)}</h2><button type="button" class="x" data-act="close" aria-label="${esc(t('close'))}">×</button></div>`;
const seg=(act,items,cur,n)=>`<div class="seg" style="--n:${n||items.length}">${items.map(([v,l])=>`<button type="button" data-act="${act}" data-v="${v}" aria-pressed="${String(v)===String(cur)}">${esc(l)}</button>`).join('')}</div>`;
const sw=(k,label,sub)=>`<div class="toggle"><span>${esc(label)}${sub?`<small>${esc(sub)}</small>`:''}</span><button type="button" class="sw" role="switch" data-act="pref" data-k="${k}" aria-checked="${!!prefs[k]}" aria-label="${esc(label)}"></button></div>`;
/* about how long a game takes for one player: 13 boxes a column (fewer when rows are left out), some 22 seconds a turn, rounded to 5 minutes */
const gameMin=r=>{r=E.normRules(r);return Math.max(5,Math.round(E.boxes(r)*22/60/5)*5);};
const lenLine=r=>t('lenPer',{n:gameMin(r)});
function rulesRow(){return `<h3>${esc(t('rulesLabel'))}</h3><div class="toggle"><span>${esc(rulesBrief(prefs.rules))}<small>${esc(lenLine(prefs.rules))}</small></span><button type="button" class="sbtn ink" data-act="editrules">${esc(t('change'))}</button></div>`;}
function renderModal(){
  const m=ui.modal;if(!m)return;
  const P=$('panel');let h='';
  /* keep whatever was typed when the sheet redraws (picking a character, a timer, a preset) */
  {const a=$('acName');if(a&&P.contains(a))m.acName=a.value;}
  {const a=$('ftName'),b=$('ftCode');if(a&&P.contains(a))m.ftName=a.value;if(b&&P.contains(b))m.ftCode=b.value;}
  {const a=$('fbText');if(a&&P.contains(a)&&m.kind==='dojam')m.text=a.value;}
  {const f=$('fName');if(f&&P.contains(f))m.fName=f.value;if((m.kind==='pp'||m.kind==='table')&&m.players&&P.querySelector('#pl0'))syncPlayers(m);}
  const nameVal=esc(m.fName!=null?m.fName:(prefs.name||''));
  switch(m.kind){
    case 'cpu':{
      m.chars=(m.chars||(Array.isArray(prefs.chars)&&prefs.chars.length?prefs.chars.filter(k=>CHARS[k]).slice(0,5):[m.ch||prefs.char])).filter(k=>!charLocked(k));
      if(!m.chars.length)m.chars=['ema'];
      const ch=m.focus||m.chars[m.chars.length-1],c=CHARS[ch];
      h=head(t('playChar'))+`<p class="fine">${esc(t('pickOpp'))}</p>${[CHAR_ORDER,GIGANT].map(row=>`<div class="charpick">${row.map(k=>`<button type="button" data-act="setchar" data-ch="${k}" style="--ring:${CHARS[k].ring}" aria-pressed="${m.chars.includes(k)}"${charLocked(k)?` class="locked${storyLocked(k)?' story':''}"`:''} aria-label="${esc(CHARS[k].name)}${storyLocked(k)?' · '+esc(t('charAfter',{title:t('ofTitle')})):charLocked(k)?' · Plus':''}">${avatar(k)}${charLocked(k)&&!storyLocked(k)?'<i class="pmark xs" aria-hidden="true">Plus</i>':''}</button>`).join('')}</div>`).join('')}
        <p class="fine" style="margin:2px 0 8px">${esc(t('oppCount',{n:m.chars.length,names:m.chars.map(k=>CHARS[k].name).join(', ')}))}</p>
        <div class="charcard" style="--ring:${c.ring}"><span class="cdisc">${avatar(ch)}</span><span><b>${esc(c.name)}</b><span class="cbio">${esc(storyLocked(ch)?t('charAfter',{title:t('ofTitle')}):t('ch.'+ch+'.bio'))}</span>${storyLocked(ch)?'':`<q>${esc(t('ch.'+ch+'.quote'))}</q>`}<span style="display:block;margin-top:4px">${dots(AI.CHARACTERS[ch].level).replace(/rgba\(246,238,220,.25\)/g,'')}</span></span></div>
        ${nameField(nameVal)}
        ${rulesRow()}
        ${loadSlot('cpu')&&!loadSlot('cpu').over?`<p class="fine" style="margin-top:12px">${esc(t('replaces'))}</p>`:''}
        <button type="button" class="btnRed" data-act="startcpu" data-autofocus>${esc(t('startGame'))}</button>`;
      break;}
    case 'pp':case 'table':{
      const list=m.players;
      const max=6,min=m.kind==='table'?1:2,humans=list.filter(p=>p.kind!=='cpu').length;
      h=head(m.kind==='pp'?t('modePP'):t('modeTable'))+(m.kind==='table'?`<p>${esc(t('tableIntro'))}</p>`:'')+
        `<h3>${esc(t('players'))} · ${list.length}</h3>`+list.map((p,i)=>{
          const rm=list.length>min&&!(p.kind!=='cpu'&&humans<=1)?`<button type="button" data-act="plrm" data-i="${i}" aria-label="${esc(t('remove'))}">−</button>`:'';
          if(p.kind==='cpu'){const c=CHARS[p.char];return `<div class="pl" style="--pc:${PCOL[i]}"><span class="dot"></span><span class="cmini" style="--ring:${c.ring};width:40px;height:40px;font-size:12px" aria-hidden="true">${avatar(p.char)}</span><span style="flex:1;font:600 17px var(--f-ui)">${esc(c.name)} <span class="fine">· ${esc(t('ch.'+p.char+'.habit'))}</span></span><button type="button" data-act="plchar" data-i="${i}" aria-label="${esc(t('change'))}">↻</button>${rm}</div>`;}
          return `<div class="pl" style="--pc:${PCOL[i]}"><span class="dot"></span><input id="pl${i}" maxlength="16" autocomplete="off" placeholder="${esc(t('player',{n:i+1}))}" value="${esc(p.name||'')}" aria-label="${esc(t('player',{n:i+1}))}">${rm}</div>`;
        }).join('')+
        (list.length<max?`<div class="btnRow" style="margin-top:10px"><button type="button" class="btnInk" style="margin-top:0" data-act="pladd">+ ${esc(t('addPlayer'))}</button>${m.kind==='pp'?`<button type="button" class="btnInk" style="margin-top:0" data-act="pladdbot">+ ${esc(t('addComputer'))}</button>`:''}</div>`:'')+
        (m.kind==='pp'?`<h3>${esc(t('tTimer'))}</h3>`+seg('tsecpp',[[0,t('tOff')],[30,'30 s'],[60,'60 s'],[90,'90 s']],prefs.ppTimer||0):'')+
        rulesRow()+`<button type="button" class="btnRed" data-act="start${m.kind}">${esc(t('startGame'))}</button>`;
      break;}
    case 'duel':
      h=head(t('modeDuel'))+`<p>${esc(t('duelIntro'))}</p>`+seg('duelfmt',[['quick',t('quick')],['full',t('duelHouse')]],m.fmt||'quick')+
        ((m.fmt||'quick')==='quick'?`<p class="fine" style="margin-top:8px">${esc(t('quickD'))}</p>`:rulesRow())+`
        ${nameField(nameVal)}
        <button type="button" class="btnRed" data-act="startduel">${esc(t('startDuel'))}</button>
        ${acctOn()?`<button type="button" class="btnInk" data-act="open" data-k="dvoboji">${esc(t('duelMine'))}${duelNews().length?` · ${duelNews().length}`:''}</button>`:''}
        <h3>${esc(t('duelPaste'))}</h3><div class="pl"><input id="duelCode" class="linkbox" placeholder="${esc(t('duelPasteHint'))}" autocomplete="off"><button type="button" class="sbtn ink" data-act="pasteduel">${esc(t('open'))}</button></div>`;
      break;
    case 'duelIn':{
      const o=m.o,rules=E.decodeRules(o.r)||prefs.rules;
      if(o.vs){
        const mine=stats.duels[o.i];
        h=head(t('modeDuel'))+`<div class="result"><span class="big">${esc(t('duelBack',{name:o.n}))}</span><p>${esc(o.n)}: <b>${fmt(o.s)}</b> · ${esc(o.vs.n)}: <b>${fmt(o.vs.s)}</b></p><p class="fine">${esc(rulesBrief(rules))}</p></div>
          <button type="button" class="btnInk" data-act="close">${esc(t('close'))}</button>`;
      }else{
        const played=stats.duels[o.i];
        h=head(t('duelFrom',{name:o.n}))+`<p>${esc(t('duelSame'))}</p><p class="fine">${esc(rulesBrief(rules))} · ${esc(t('duelHidden'))}</p>`+(o.c&&!played?`<p class="fine">${esc(t('duelAutoIn',{name:o.n}))}</p>`:'')+
          (played?`<p><b>${esc(t('duelAlready',{s:fmt(played.score)}))}</b></p><button type="button" class="btnInk" data-act="close">${esc(t('close'))}</button>`:
          `${nameField(nameVal)}<button type="button" class="btnRed" data-act="acceptduel" data-autofocus>${esc(t('startDuel'))}</button>`);
      }
      break;}
    case 'online':h=onlineModalHTML(m);break;
    case 'match':h=matchHTML(m);break;
    case 'friends':
      h=head(t('friends'))+`<nav class="mlines" aria-label="${esc(t('friends'))}">${[['pp','modePP','modePPD'],['online','modeOnline','modeOnlineD'],['corr','corrT','corrD'],['duel','modeDuel','modeDuelD'],['table','modeTable','modeTableD']]
        .map(([k,a,b])=>k==='corr'&&corrMineN()?mline(k,t(a),t('corrYourN',{n:corrMineN()}),0,'','corrdue'):mline(k,t(a),t(b),0)).join('')}</nav>`;
      break;
    case 'rules':h=rulesModalHTML();break;
    case 'rulesIn':
      h=head(t('rulesFromLink'))+`<p>${esc(rulesBrief(m.rules))}</p><p class="fine">${esc(rulesSummary(m.rules))}</p><button type="button" class="btnRed" data-act="userules">${esc(t('useRules'))}</button><button type="button" class="btnInk" data-act="close">${esc(t('close'))}</button>`;
      break;
    case 'settings':
      {const av=acctView()||stats;m.line=t('statsLine',{p:av.played||0,w:av.wins||0,b:fmt(av.best||0)});}
      h=head(t('settings'))+(screen==='game'&&G&&G.mode==='online'&&online?`<div class="toggle"><span>${esc(t('modeOnline'))}<small>${esc(statusText())} · ${esc(online.code)}</small></span><button type="button" class="sbtn ink" data-act="open" data-k="online">${esc(t('gameBtn'))}</button></div>`:'')+`<div class="toggle"><span>${esc(t('account'))}<small>${esc(acctOn()?t('acSignedAs',{name:acctName()||(cloud.me&&cloud.me.email)||''}):t('acSignedOut'))}</small></span><button type="button" class="sbtn ink" data-act="open" data-k="account">${esc(acctOn()?t('change'):t('signIn'))}</button></div>`+
        `<div class="toggle"><span>${esc(t('language'))}</span><button type="button" class="sbtn ink" data-act="open" data-k="lang">${esc(I.name(prefs.lang))}</button></div>`+
        `<div class="toggle"><span>${esc(t('ntTitle'))}<small>${esc(prefs.notif?t('ntOnShort'):t('ntOffShort'))}</small></span><button type="button" class="sbtn ink" data-act="open" data-k="obavijesti">${esc(t('change'))}</button></div>`+
        `<h3>${esc(t('sSoundG'))}</h3>`+sw('sound',t('sSound'))+sw('music',t('sMusic'),t('sMusicD'))+sw('ambience',t('sAmb'),t('sAmbD'))+
        `<h3>${esc(t('sPlayG'))}</h3>`+sw('haptics',t('sHap'))+sw('shake',t('sShake'),t('sShakeD'))+sw('hints',t('sHints'),t('sHintsD'))+sw('botFast',t('sBotFast'))+sw('ownSheet',t('sOwn'),t('sOwnD'))+sw('emotes',t('sEmotes'),t('sEmotesD'))+
        (isStandalone()?'':`<button type="button" class="btnInk" data-act="install">${esc(t('installT'))}</button>`)+
        `<button type="button" class="btnInk" data-act="open" data-k="howto">${esc(t('howTo'))}</button><button type="button" class="btnInk" data-act="open" data-k="dojam">${esc(t('fbTitle'))}</button><p class="fine" style="margin-top:14px">Yamb Café ${shownVersion()}<br>${siteLinks()}</p>`;
      break;
    case 'lang':
      h=head(t('language'))+`<div class="langlist">${I.list().map(l=>`<button type="button" data-act="setlang" data-v="${l.code}" aria-pressed="${l.code===prefs.lang}"><span>${esc(l.name)}</span><span>${esc(l.short)}</span></button>`).join('')}</div>`;
      break;
    case 'howto':h=head(t('howTo'))+`<div class="slip guidedin"><b>${esc(t('gTitle'))}</b><p>${esc(t('gLine'))}</p><button type="button" class="btnRed" data-act="open" data-k="guided">${esc(t('gPlay'))}</button></div>`+howtoHTML(G&&screen==='game'?G.rules:prefs.rules)+`<button type="button" class="btnInk" data-act="guideagain">${esc(t('guideAgain'))}</button>`;break;
    case 'install':
      h=head(t('installT'))+(isIOS()?t('instIOS'):/Android/i.test(navigator.userAgent)?t('instAndroid'):t('instDesktop'));
      break;
    case 'result':h=resultHTML();break;
    case 'records':h=recordsHTML();break;
    case 'puzzle':h=puzzleHTML(m.res||(G&&G.pzDone));break;
    case 'camp':h=campPageHTML(m.id||'ema');break;
    case 'stories':h=storiesHTML();break;
    case 'account':h=accountHTML(m);break;
    case 'plus':h=plusHTML(m);break;
    case 'wall':h=wallHTML();break;
    case 'stoli':h=ftListHTML(m);break;
    case 'stol':h=ftTableHTML(m);break;
    case 'stolIn':h=ftInHTML(m);break;
    case 'prijatelji':h=frHTML(m);break;
    case 'prIn':h=prInHTML(m);break;
    case 'frpanel':h=frPanelHTML(m);break;
    case 'dar':h=giftHTML(m);break;
    case 'who':h=whoHTML(m);break;
    case 'whatsnew':h=whatsNewHTML();break;
    case 'dojam':h=feedbackHTML(m);break;
    case 'testeri':h=testersHTML();break;
    case 'dvoboji':h=duelsHTML(m);break;
    case 'corr':h=corrHTML(m);break;
    case 'obavijesti':h=notifHTML(m);break;
    case 'daily':h=dailyModalHTML(m.day);break;
    case 'scan':
      h=head(t('scanTitle')+' ('+t('beta')+')')+`<p class="fine">${esc(t('scanHint'))}</p><div class="scanbox"><video id="scanV" playsinline muted></video><canvas id="scanC" hidden></canvas></div>
        <div class="found" id="scanFound">${(m.found||[]).map(mdie).join('')}</div><p class="fine" id="scanMsg" style="text-align:center">${esc(m.msg||'')}</p>
        <div class="btnRow"><button type="button" class="btnRed" data-act="scannow">${esc(t('scanBtn'))}</button>${m.found&&m.found.length?`<button type="button" class="btnRed" style="background:var(--ink);box-shadow:none" data-act="scanuse">${esc(t('scanUse'))}</button>`:''}</div>`;
      break;
  }
  /* most pages are a menu card on the café table: the back arrow stays on the wood, the rest is on the card */
  if(MENUCARD.includes(m.kind)&&h.startsWith('<div class="phead pg">')){const k=h.indexOf('</div>')+6;h=h.slice(0,k)+`<div class="menu mcard"><div class="menuIn">`+h.slice(k)+`</div></div>`;}
  P.innerHTML=h;P.classList.toggle('tall',m.kind==='frpanel'&&!!m.tall);frFab();
  if(m.kind==='scan'&&!m.started){m.started=true;const v=$('scanV');SC.open(v).catch(()=>{m.msg=t('scanNoCam');const el=$('scanMsg');if(el)el.textContent=m.msg;});}
  else if(m.kind==='scan'&&SC){const v=$('scanV');if(v&&m.started){SC.open(v).catch(()=>{});}}
}
/* House rules: a ready-made set counts with one tap and goes back to where it was opened from; your own rules fold
   out underneath, with their button right below them (and kept in view while they differ from the rules in use) */
function rulesModalHTML(){
  const d=ui.draft=E.normRules(ui.draft),cur=E.normRules(prefs.rules);
  const named=Object.keys(E.PRESETS).find(k=>E.sameRules(cur,E.presetRules(k)));
  const own=ui.rulesOwn||!named;
  const presets=['quick','family','classic','six','full'].map(p=>{const r=E.presetRules(p),on=E.sameRules(cur,r);
    return `<button type="button" class="preset" data-act="preset" data-v="${p}" aria-pressed="${on}"><b>${esc(t('p_'+p))}</b><span>${esc(t('nCols',{n:r.cols.length}))} · ${esc(t('nDice',{n:r.dice}))}</span><i>${esc(lenLine(r))}</i></button>`;}).join('');
  const cols=E.COL_ORDER.map(c=>`<button type="button" class="colbtn" data-act="togcol" data-v="${c}" aria-pressed="${d.cols.includes(c)}"><b>${colIcon(c)}</b><span>${esc(colName(c))}</span></button>`).join('');
  const step=(k,label,dl)=>`<div class="stepper"><span>${esc(label)}</span><span class="sv"><button type="button" data-act="step" data-k="${k}" data-d="${-dl}" aria-label="−">−</button><output>${d[k]}</output><button type="button" data-act="step" data-k="${k}" data-d="${dl}" aria-label="+">+</button></span></div>`;
  const sets=(prefs.sets||[]).map((s,i)=>`<div class="toggle"><span>${esc(s.name)}<small>${esc(rulesBrief(s.rules))}</small></span><span style="display:flex;gap:6px"><button type="button" class="sbtn ink" data-act="loadset" data-i="${i}">${esc(t('load'))}</button><button type="button" class="sbtn ghost" style="color:var(--text);box-shadow:inset 0 0 0 1.5px var(--line-strong)" data-act="delset" data-i="${i}" aria-label="${esc(t('remove'))}">×</button></span></div>`).join('');
  const changed=!E.sameRules(d,cur),on=r=>!d.off.includes(r);
  const combos=[['tri','triling'],['ful','ful'],['poker','poker'],['jamb','jamb']].filter(x=>on(x[1])).map(([k,r])=>step(k,rowName(r)+' +',5)).join('');
  let h=head(t('modeRules'))+`<p class="fine">${esc(t('rulesNow'))} <b>${esc(rulesBrief(cur))}</b> · ${esc(lenLine(cur))}</p>
    <h3>${esc(t('presets'))}</h3><div class="presets">${presets}</div>
    <button type="button" class="ownhead" data-act="rulesown" aria-expanded="${own}">${esc(t('ownRules'))}<span aria-hidden="true">${own?'−':'+'}</span></button>`;
  if(!own)return h;
  return h+`<div class="ownrules"><p class="fine">${esc(rulesSummary(d))}</p>
    <h3>${esc(t('columns'))}</h3><div class="colgrid">${cols}</div>
    <h3>${esc(t('dice'))}</h3>${seg('rdice',[[5,t('nDice',{n:5})],[6,t('nDice',{n:6})]],d.dice)}
    <h3>${esc(t('rowsTitle'))}</h3><p class="fine">${esc(t('rowsD'))}</p><div class="rowgrid">${LOWER.map(r=>`<button type="button" class="colbtn" data-act="togrow" data-v="${r}" aria-pressed="${on(r)}"><span>${esc(rowName(r))}</span></button>`).join('')}</div>
    ${on('kenta')?`<h3>${esc(rowName('kenta'))}</h3>${seg('rkenta',[['roll',t('kRoll')],['flat',t('kFlat')]],d.kenta)}
    <div class="steps" style="margin-top:6px">${d.kenta==='roll'?step('k1',t('tRoll1'),2)+step('k2',t('tRoll2'),2)+step('k3',t('tRoll3'),2):step('ks','1–5',5)+step('kb','2–6',5)}</div>`:''}
    ${combos?`<h3>${esc(t('combos'))}</h3><div class="steps">${combos}</div>`:''}
    <h3>${esc(t('bonusTitle'))}</h3><div class="steps">${step('bonusAt',t('bonusAt'),1)+step('bonus',t('bonusAmt'),5)}</div>
    <h3>${esc(t('midTitle'))}</h3>${seg('rmid',[['ones',t('midOnes')],['plain','Max − Min']],d.mid)}
    <div class="savebar${changed?' on':''}"><button type="button" class="btnRed" data-act="saverules"${changed?'':' disabled'}>${esc(t('useRules'))}</button></div>
    <button type="button" class="btnInk" data-act="sharerules">${esc(t('shareRules'))}</button>
    <h3>${esc(t('savedSets'))}</h3>${sets||`<p class="fine">${esc(t('noSets'))}</p>`}
    <div class="pl"><input id="setName" class="linkbox" maxlength="24" placeholder="${esc(t('setName'))}" autocomplete="off"><button type="button" class="sbtn ink" data-act="saveset">${esc(t('save'))}</button></div></div>`;
}
/* the site's own pages, in the game's language where they exist */
function siteLinks(){
  const l=prefs.lang,a=(href,txt)=>`<a href="${href}" target="_blank" rel="noopener" style="color:inherit">${esc(txt)}</a>`;
  const ln=l==='en'||!['hr','sr','bs','sl','de'].includes(l)?'':l+'/';   /* every page is in all six languages since v12.9 */
  return a('privacy/'+ln,t('privacy'))+' · '+a('terms/'+ln,t('termsLink'))+' · '+a('rules/'+ln,t('rulesLink'));
}
function howtoHTML(r){
  r=E.normRules(r);
  const cols=r.cols.map(c=>`<dt>${colIcon(c)}</dt><dd><b>${esc(colName(c))}.</b> ${esc(t('colD.'+c))}</dd>`).join('');
  const kenta=r.kenta==='roll'?t('kentaRoll',{a:r.k1,b:r.k2,c:r.k3}):t('kentaFlat',{a:r.ks,b:r.kb});
  const rows=[['1 – 6',t('sc.upper')],[t('bonusTitle'),r.bonus?t('sc.bonus',{a:r.bonusAt,b:r.bonus}):'–'],['Max, Min',t('sc.maxmin',{n:r.dice===6?t('sc.best5'):''})],[r.mid==='plain'?'Max − Min':t('midOnes'),r.mid==='plain'?t('sc.midPlain'):t('sc.midOnes')],
    [rowName('kenta'),kenta,'kenta'],[rowName('triling'),t('sc.tri',{b:r.tri}),'triling'],[rowName('ful'),t('sc.ful',{b:r.ful}),'ful'],[rowName('poker'),t('sc.poker',{b:r.poker}),'poker'],[rowName('jamb'),t('sc.jamb',{b:r.jamb}),'jamb']].filter(x=>!r.off.includes(x[2]));
  return `<div class="howto"><p>${esc(t('howIntro',{n:r.dice}))}</p><h3>${esc(t('columns'))}</h3><dl>${cols}</dl><h3>${esc(t('scoring'))}</h3><table>${rows.map(([a,b])=>`<tr><th>${esc(a)}</th><td>${esc(b)}</td></tr>`).join('')}</table><p class="fine" style="margin-top:12px">${esc(t('howNote'))}</p></div>`;
}
function reviewHTML(p){
  const rv=G.review&&G.review[p];
  if(!rv||!rv.done)return `<h3>${esc(t('review'))}${G.players.length>1?' · '+esc(name(p)):''}</h3><p class="fine">${esc(t('analyzing'))} ${rv?Math.round(rv.progress*100)+'%':''}</p>`;
  const lk=Math.round(rv.luck),lkl=lk>15?t('lucky'):lk<-15?t('unlucky'):t('avgLuck');
  const ms=rv.moves.length?rv.moves.map(mv=>`<div class="mrow"><span class="g" style="--gc:${GRADE_COL[mv.grade]}">${esc(t('g_'+mv.grade))}</span><span>${esc(t('turnN',{n:mv.turn}))}: ${esc(mv.did)}</span><span class="lossv">−${mv.loss.toFixed(1)}</span><span class="sub">${esc(t('better',{b:mv.better}))}</span></div>`).join(''):`<p class="fine">${esc(t('noMistakes'))}</p>`;
  return `<h3>${esc(t('review'))}${G.players.length>1?' · '+esc(name(p)):''}</h3><div class="stat3"><div class="stat"><b>${rv.acc}%</b><span>${esc(t('accuracy'))}</span></div><div class="stat"><b>${Math.round(rv.lost)}</b><span>${esc(t('lost'))}</span></div><div class="stat"><b>${lk>0?'+':''}${lk}</b><span>${esc(t('luck'))} · ${esc(lkl)}</span></div></div>
    <h3>${esc(t('mistakes'))}</h3><div class="mist">${ms}</div>`;
}
function receiptHTML(day){
  const r=stats.daily.results[day];if(!r)return '';
  const rules=dailyRules(),q=['#C9C2B5','#1F3FA6','#E0A800'];
  return `<div class="receipt"><div class="c b">${esc(t('daily').toUpperCase())}</div><div class="c" style="font-size:12px;color:#6B655C">${esc(dateLabel(day))} · ${esc(t('dailySame'))}</div><div class="hr"></div>
    <div class="grid">${r.grid.map(x=>`<i style="--q:${q[x]}"></i>`).join('')}</div><div class="hr"></div>
    <div class="ln tot"><span>${esc(t('total').toUpperCase())}</span><span>${r.score}</span></div>
    <div class="ln"><span>${esc(CHARS.profesor.name)}</span><span>${r.prof!=null?r.prof:'…'}</span></div>
    <div class="ln"><span>${esc(t('streakShort'))}</span><span>${stats.daily.streak||1}</span></div><div class="hr"></div><div class="c" style="font-size:12px">${esc(t('dailyNext'))}</div></div>`;
}
/* Daily Yamb is the café's newspaper on its wooden holder: the date, today's dice or your score, the high scores
   as the headline table, and the streak as a stamp card. */
const STAMP_AT=[[30.7,19.5],[60,18.1],[32.6,35.2],[62.1,33.8],[34.9,50.6],[64.3,49.1],[36.9,66.3],[66.4,64.8],[39.2,81.7],[68.5,80.2]];
function stampCardHTML(n){
  const k=n>0?((n-1)%10)+1:0;
  return `<span class="stampcard" role="img" aria-label="${esc(t('streak',{n}))}">${STAMP_AT.slice(0,k).map(([x,y],i)=>`<i style="left:${x}%;top:${y}%;--sr:${((i*53)%21)-10}deg"></i>`).join('')}</span>`;
}
function newsHTML(day,split){
  const r=stats.daily.results[day],done=!!(r&&r.done),streak=stats.daily.streak||0;
  const first=firstRoll(day)||[0,0,0,0,0];
  const q=['#C9C2B5','#2A1A12','#B5851D'];
  let h=`<div class="newsWrap"><article class="news">
    <header class="nmast"><span class="nbrand">Yamb Café</span><h1>${esc(t('daily'))}</h1><p class="ndate"><span>${esc(dateLabel(day))}</span></p></header>`;
  if(done){
    const bd=boards['d'+day]&&boards['d'+day].data,me=bd&&bd.me;
    h+=`<section class="nlead"><div class="nscore"><span class="nk">${esc(t('total'))}</span><b>${fmt(r.score)}</b>${r.prof!=null?`<span class="nsub">${esc(t('profScore',{s:fmt(r.prof)}))}</span>`:''}${me&&me.rank?`<span class="nplace">${esc(t('dpPlace',{r:me.rank,n:bd.count}))}</span>`:''}</div>
      <div class="ngrid">${(r.grid||[]).map(x=>`<i style="--q:${q[x]}"></i>`).join('')}</div>${shareDailyBtn(day)}</section>`;
  }else{
    const inprog=loadSlot('daily');
    h+=`<section class="nlead play"><div class="minidice" role="img" aria-label="${esc(first.join(' '))}">${first.map(mdie).join('')}</div>
      <button type="button" class="btnRed" data-act="daily">${esc(inprog&&!inprog.over&&inprog.daily&&inprog.daily.day===day?t('dailyResume'):t('dailyPlay'))}</button><p class="nsub">${esc(t('dailyHow'))}</p></section>`;
  }
  h+=`<section class="nstreak">${stampCardHTML(streak)}<div><b>${esc(streak>=1?t('streak',{n:streak}):t('streakShort'))}</b><p>${esc(streakGoal(streak))}</p></div></section>`;
  h+=ftNewsHTML();
  if(!split)h+=`<section class="nboard">${boardHTML(day)}</section>`;
  h+=`</article></div>`;
  return h+(split?'':dailyStampsHTML()+practiceHTML(day));
}
/* v15.2: what the streak is heading for: the next streak stamp still missing, else new dice tomorrow */
function streakGoal(n){
  for(const [id,at] of [['streak7',7],['streak30',30]])if(!stampOf(id)&&n<at)return t('dpNextStamp',{n:at-n,st:t('st.'+id)});
  return t('dailyNext');
}
/* v15.2: the five Daily stamps on the Daily's own page, so it is clear what there is to earn */
function dailyStampsHTML(){
  const ids=STAMP_GROUPS.find(g=>g[0]==='daily')[1];
  return `<div class="slip dstamps"><h3>${esc(t('dpStampsT'))} <small>${esc(t('recStampsSum',{n:stampCount(ids),m:ids.length}))}</small></h3><div class="stamps">${ids.map(stampHTML).join('')}</div>${stampOf('daily20')?'':`<p class="fine">${esc(t('recDailyN'))}: ${Math.min(stats.dailyN||0,20)} / 20</p>`}</div>`;
}
/* v12.9 desktop: the newspaper on the left, the high scores, friends' tables and practice on the right, like the
   results page, so the wide screen is used instead of one long column to scroll */
const DESK=matchMedia('(min-width:1000px)');
const shareDailyBtn=day=>`<button type="button" class="btnRed onwood" data-act="sharedaily" data-day="${day}">${esc(t('shareResult'))}</button>`;
function dailyModalHTML(day){
  if(!DESK.matches)return head(t('daily'))+newsHTML(day);
  return head(t('daily'))+`<div class="resgrid dgrid"><div class="resA">${newsHTML(day,true)}</div><div class="resB"><div class="slip dboard">${boardHTML(day)}</div>${dailyStampsHTML()}${practiceHTML(day)}</div></div>`;
}
try{DESK.addEventListener('change',()=>{if(ui.modal&&ui.modal.kind==='daily')renderModal();});}catch(e){}
function resultHTML(){
  if(!G)return head(t('results'));
  const st=standings(G),me=mySeat(),win=st.length>1&&st[0].score>st[1].score?st[0].i:-1;
  const title=G.players.length===1?t('finalScore',{s:fmt(st[0].score)}):win<0?t('draw'):win===me?t('youWin'):t('wins',{name:name(win)});
  const endTip=ui.guideEnd?`<div class="tipcard inline" role="note"><p>${esc(t('g6end'))}</p></div>`:'';ui.guideEnd=false;
  let a=`<div class="billTitle"><span class="big">${esc(title)}</span></div>`+billHTML(G,st,win),h='';
  if(G.mode==='daily'){a+=`<button type="button" class="btnRed onwood" data-act="sharedaily" data-day="${G.daily.day}">${esc(t('shareResult'))}</button>`;h+=`<div class="slip">${boardHTML(G.daily.day)}${ftNewsHTML()}</div>`+ntAskDailyHTML();}
  if(G.mode==='duel'){
    const mine=st[0].score;
    if(G.duel.from){const th=G.duel.from.s;h+=`<div class="result slip"><p style="font-size:20px">${esc(t('duelResult',{a:fmt(mine),b:fmt(th),name:G.duel.from.n}))}</p><p>${esc(mine>th?t('duelWon'):mine<th?t('duelLost',{name:G.duel.from.n}):t('draw'))}</p>${G.duel.from.c?`<p class="fine">${esc(t('duelTold',{name:G.duel.from.n}))}</p>`:''}</div><button type="button" class="btnRed" data-act="shareduel">${esc(t('duelSendBack'))}</button>`;}
    else{
      a+=`<p class="onwoodp">${esc(t('duelSendD'))}</p><button type="button" class="btnRed onwood" data-act="shareduel">${esc(t('duelSend'))}</button>`;
      if(acctOn())a+=`<p class="onwoodp">${esc(t('duelAuto'))}</p>`+(prefs.notif&&prefs.notif.duels?'':`<button type="button" class="lnk onwood ntask" data-act="ntduelask">${esc(t('ntAskDuel'))}</button>`);
    }
  }
  if(G.guided)h+=`<div class="slip guided"><h3>${esc(t('gDoneT'))}</h3><p>${esc(t('gDoneD'))}</p><div class="btnRow"><button type="button" class="btnRed" style="margin-top:0" data-act="daily">${esc(t('daily'))}</button><button type="button" class="btnInk" style="margin-top:0" data-act="open" data-k="camp">${esc(t('cpTitle'))}</button></div></div>`;
  h+=campSlip(G)+stampsSlip(G);
  let more=gameStatsHTML(G);
  G.players.forEach((p,i)=>{if(p.kind==='human'&&G.log.some(ev=>ev.p===i))more+=reviewHTML(i);});
  if(more)h+=`<div class="slip">${more}</div>`;
  if(ui.plusAsk===G.id&&plusLocked())h+=`<div class="slip plusask"><i class="pmark sm">Plus</i><b>${esc(t('plusAskT'))}</b><p>${esc(t('plusAskD',{price:eur(PLUS_AMTS[0])}))}</p><button type="button" class="btnInk" data-act="open" data-k="plus">${esc(t('plusAskB'))}</button></div>`;
  if(G.mode==='dailyp'){
    const day=G.daily.day,r=stats.daily.results[day],p=(stats.daily.practice||{})[day];
    h=`<div class="slip"><h3>${esc(t('practiceTag'))} · ${esc(dateLabel(day))}</h3><p>${r&&r.done?esc(t('practiceFirst',{s:fmt(r.score)})):''}</p>${p&&p.prof!=null?`<p>${esc(t('profScore',{s:fmt(p.prof)}))}</p>`:''}${p?`<p class="fine">${esc(t('practiceBest',{s:fmt(p.best)}))}</p>`:''}</div>`+h;
    a+=`<button type="button" class="btnRed onwood" data-act="dailyp" data-day="${day}">${esc(t('playAgain'))}</button>`;
  }
  const canRematch=!['daily','dailyp','duel'].includes(G.mode)&&!G.guided;
  a+=`<div class="btnRow" style="margin-top:16px">${canRematch?`<button type="button" class="btnRed" data-act="rematch">${esc(t('rematch'))}</button>`:''}<button type="button" class="btnInk" style="margin-top:0" data-act="exit">${esc(t('menu'))}</button></div>`;
  return head(t('results'))+endTip+`<div class="resgrid"><div class="resA">${a}</div><div class="resB">${h}</div></div>`;
}

/* The result is the café bill on a small silver tray, written by hand: everyone's score, or for one player the
   parts of the sheet, and the total. */
const lowLabel=r=>{const l=LOWER.filter(x=>E.rowsOf(r).includes(x));return l.length>2?rowName(l[0])+'\u2013'+rowName(l[l.length-1]):l.map(rowName).join(', ');};
function billHTML(g,st,win){
  let items=[],total=null;
  if(g.players.length>1)items=st.map(s=>({l:name(s.i),v:s.score,star:s.i===win}));
  else{
    const sh=g.players[0].sheet;
    if(g.rules.cols.length===1){
      const k=E.colTotals(g.rules,sh[g.rules.cols[0]]);
      items=[{l:'1\u20136'+(k.bonus?` (+${k.bonus})`:''),v:k.up+k.bonus},{l:'Max\u2212Min',v:k.mid||0},{l:lowLabel(g.rules),v:k.low}];
    }else items=g.rules.cols.map(c=>({l:colName(c),v:E.colTotals(g.rules,sh[c]).total}));
    total=st[0].score;
  }
  const now=new Date(),tm=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');
  return `<div class="billWrap"><div class="bill" role="img" aria-label="${esc(items.map(x=>x.l+' '+x.v).join(', ')+(total!=null?', '+t('total')+' '+total:''))}">
    <div class="bpaper" aria-hidden="true"><p class="bhead">Yamb Café</p><p class="bsub">${esc(dateLabel(E.localDay()))} · ${tm}</p>
      ${items.map(x=>`<p class="bline${x.star?' win':''}"><span>${esc(x.l)}</span><i></i><b>${fmt(x.v)}</b></p>`).join('')}
      ${total!=null?`<p class="bline tot"><span>${esc(t('total'))}</span><i></i><b>${fmt(total)}</b></p>`:''}
      <p class="bthanks">${esc(t('billThanks'))}</p></div></div></div>`;
}
/* ---------- end-of-game stats and one fun fact ---------- */
function statLine(g,i){
  const x=pst(i,g),pl=g.players[i];
  const bonus=g.rules.cols.filter(c=>E.colTotals(g.rules,pl.sheet[c]).bonus>0).length;
  const rpt=x.turns?(x.rolls/x.turns):0;
  return {i,x,bonus,rpt,total:E.total(g.rules,pl.sheet)};
}
function funFact(g,lines){
  const nm=i=>pname(g,i),c=[],LD=I._D[prefs.lang]||{};
  const ft=(k,i,v)=>{v=Object.assign({name:nm(i)},v||{});return isYou(g,i)&&LD[k+'You']!=null?t(k+'You',v):t(k,v);};
  const rows=lines.filter(l=>l.x.turns>0);if(!rows.length)return '';
  rows.forEach(l=>{
    if(l.x.jambRoll===1)c.push([90,ft('f_firstJamb',l.i)]);
    if(l.x.jambs>=2)c.push([70+l.x.jambs,ft('f_jambs',l.i,{n:l.x.jambs})]);
    const mx=Math.max(...l.x.faces),face=l.x.faces.indexOf(mx)+1,avg=l.x.faces.reduce((a,b)=>a+b,0)/6;
    if(mx>=8&&mx>=avg*1.35){const fw=String(I.arr(prefs.lang,'faceN')[face-1]||face);c.push([60+mx-avg,ft('f_face',l.i,{face,faceW:fw,faceWc:fw.charAt(0).toUpperCase()+fw.slice(1),n:mx})]);}
    if(l.x.zeros>=3)c.push([50+l.x.zeros,ft('f_zeros',l.i,{n:l.x.zeros})]);
    if(l.x.zeros===0&&l.x.turns>=8)c.push([58,ft('f_noZero',l.i)]);
    if(l.x.first>=Math.max(5,l.x.turns*0.35))c.push([45+l.x.first,ft('f_first',l.i,{n:l.x.first})]);
    if(l.x.best&&l.x.best.s>=45)c.push([40+l.x.best.s/10,ft('f_best',l.i,{s:l.x.best.s,row:rowName(l.x.best.r)})]);
  });
  if(rows.length>1){const lo=rows.slice().sort((a,b)=>a.rpt-b.rpt)[0];if(lo.rpt>0)c.push([44,ft('f_rolls',lo.i,{x:lo.rpt.toLocaleString(I.locale(prefs.lang),{minimumFractionDigits:1,maximumFractionDigits:1})})]);}
  const throws=rows.reduce((a,l)=>a+l.x.faces.reduce((p,q)=>p+q,0),0);
  if(throws)c.push([30,t('f_throws',{n:fmt(throws)})]);
  if(!c.length)return '';
  c.sort((a,b)=>b[0]-a[0]);
  /* pick among the three most interesting, the same one every time this game's results are opened */
  let hsh=0;for(const ch of String(g.id||''))hsh=(hsh*31+ch.charCodeAt(0))>>>0;
  return c[hsh%Math.min(3,c.length)][1];
}
function gameStatsHTML(g){
  const order=standings(g).map(s=>s.i);let lines=order.map(i=>statLine(g,i));
  if(g.mode==='corr'&&g.corr)lines=lines.filter(l=>l.i===g.corr.me);   /* the others' rolls were on their own phones */
  if(!lines.some(l=>l.x.turns>0))return '';
  let h=`<h3>${esc(t('stTitle'))}</h3>`;
  const best=l=>l.x.best?`${l.x.best.s} <small>${esc(rowName(l.x.best.r))}</small>`:'–';
  if(lines.length===1){
    const l=lines[0];
    h+=`<div class="stat3 stat4">${[[l.x.jambs,t('stJambs')],[l.bonus,t('stBonus')],[l.x.zeros,t('stZeros')],[l.rpt.toFixed(1),t('stRolls')]].map(([v,k])=>`<div class="stat"><b>${esc(String(v))}</b><span>${esc(k)}</span></div>`).join('')}</div>`;
  }else{
    h+=`<table class="gstats"><thead><tr><th></th><th>${esc(t('stJambs'))}</th><th>${esc(t('stBonus'))}</th><th>${esc(t('stZeros'))}</th><th>${esc(t('stRolls'))}</th><th>${esc(t('stBest'))}</th></tr></thead><tbody>${lines.map(l=>`<tr style="--pc:${PCOL[l.i%6]}"><td class="nm">${esc(pname(g,l.i))}</td><td>${l.x.jambs}</td><td>${l.bonus}</td><td>${l.x.zeros}</td><td>${l.rpt.toFixed(1)}</td><td>${best(l)}</td></tr>`).join('')}</tbody></table>`;
  }
  const f=funFact(g,lines);
  if(f)h+=`<div class="fact"><span class="fk">${esc(t('factTitle'))}</span><p>${esc(f)}</p></div>`;
  return h;
}

/* ---------- records: best scores per mode and rule set, kept on this phone ---------- */
function rulesKey(r){return E.encodeRules(r)||'classic';}
function rulesLabel(r){
  for(const k of Object.keys(E.PRESETS))if(E.sameRules(r,E.presetRules(k)))return t('p_'+k);
  return rulesBrief(r);
}
function recordGame(g){
  if(g.mode==='dailyp')return;     /* practice of the Daily: not a record */
  stats.recIds=stats.recIds||[];
  if(!g.id||stats.recIds.includes(g.id))return;
  stats.recIds.push(g.id);while(stats.recIds.length>60)stats.recIds.shift();
  const me=mySeat(),humans=g.players.map((p,i)=>i).filter(i=>g.players[i].kind!=='cpu');
  let seat=me>=0?me:-1;
  if(g.mode==='pp'||g.mode==='table'){seat=humans.slice().sort((a,b)=>E.total(g.rules,g.players[b].sheet)-E.total(g.rules,g.players[a].sheet))[0];}
  if(seat==null||seat<0)return;
  const score=E.total(g.rules,g.players[seat].sheet),st=standings(g);
  const won=g.players.length>1&&st[0].i===seat&&st[0].score>(st[1]?st[1].score:-1);
  stats.records=stats.records||{};
  const key=g.mode+'|'+rulesKey(g.rules);
  const r=stats.records[key]||(stats.records[key]={mode:g.mode,rules:g.rules,games:0,wins:0,sum:0,best:null});
  r.games++;r.sum+=score;if(won)r.wins++;
  if(!r.best||score>r.best.s)r.best={s:score,name:pname(g,seat),day:E.localDay(new Date())};
  saveStats();
  queueResult(g,seat,score,won,humans);
}
/* v14.4: Records as café sections that open and close (the stamps open at first; the page remembers the rest), under a
   short header: the portrait and three numbers. Each closed section says in one line what is inside. */
function recSec(id,title,sum,body){
  const open=(prefs.recOpen||{st:1})[id];
  return `<details class="rsec" data-sec="${id}"${open?' open':''}><summary><span class="rt">${esc(title)}</span><span class="rs">${esc(sum)}</span></summary><div class="rbody">${body}</div></details>`;
}
function recNotes(list,m){
  return `<div class="pnotes">${list.map(r=>{
    const many=m!=='daily'&&m!=='duel'&&m!=='table';
    return `<div class="pnote"><span class="pr">${esc(rulesLabel(r.rules))}</span><b>${r.best?fmt(r.best.s):'–'}</b><span class="pb">${r.best?esc(t('recBy',{name:r.best.name||'',date:dateLabel(r.best.day)})):''}</span>
      <span class="pf">${esc(t('recGames'))}: ${r.games} · ${esc(t('recAvg'))}: ${fmt(Math.round(r.sum/Math.max(1,r.games)))}${many&&m!=='pp'?` · ${esc(t('recWins'))}: ${r.wins}`:''}</span></div>`;}).join('')}</div>`;
}
const recFact=(k,v)=>`<div class="pnote fact"><span class="pr">${esc(k)}</span><b>${esc(String(v))}</b></div>`;
function recSum(list){
  const n=list.reduce((a,r)=>a+(r.games||0),0),s=list.reduce((m,r)=>r.best&&r.best.s>m?r.best.s:m,0);
  return n?t('recSum',{s:fmt(s),n}):'–';
}
function recordsHTML(){
  const av=acctView(),recs=av?av.recs:Object.values(stats.records||{});
  const where=(av?'':`<p class="fine">${esc(t('recPhone'))}</p>`)+(acctOn()||!C||!C.available()?'':`<button type="button" class="btnInk" data-act="open" data-k="account">${esc(t('recSignIn'))}</button>`);
  const me=acctName()||myName()||t('youName'),games=recs.reduce((a,r)=>a+(r.games||0),0),best=recs.reduce((m,r)=>r.best&&r.best.s>m?r.best.s:m,0);
  const num=(v,k)=>`<span><b>${esc(String(v))}</b><small>${esc(k)}</small></span>`;
  let h=head(t('records'))+`<div class="cork rec2"><div class="rhead"><button type="button" class="print" data-act="open" data-k="account" aria-label="${esc(t('profile'))}">${portraitHTML(myPortrait(),me,'full')}${pinOnPrint(myPin())}</button>
    <div class="pinlabel"><b>${esc(me)}</b><div class="rnums">${num(games,t('recGames'))}${num(best?fmt(best):'–',t('recBestT'))}${num(stampCount()+'/'+stampsShown().length,t('stmTitle'))}</div></div></div>`;
  const empty=`<p class="fine rnone">${esc(t('recEmpty'))}</p>`;
  /* stamps, in the six groups */
  h+=recSec('st',t('stmTitle'),t('recStampsSum',{n:stampCount(),m:stampsShown().length}),STAMP_GROUPS.map(([g,all])=>[g,stampsShown(all)]).map(([g,ids])=>
    `<h4 class="stg">${esc(g==='daily'?t('daily'):t('stg.'+g))} <small>${stampCount(ids)}/${ids.length}</small></h4><div class="stamps card">${ids.map(stampHTML).join('')}</div>`).join(''));
  /* against the computer */
  const byBest=m=>recs.filter(r=>r.mode===m).sort((a,b)=>(b.best?b.best.s:0)-(a.best?a.best.s:0));
  const cpu=byBest('cpu');
  h+=recSec('cpu',t('stg.cpu'),recSum(cpu),(cpu.length?recNotes(cpu,'cpu'):empty)+(stats.profW?`<div class="pnotes">${recFact(t('recProfW'),stats.profW)}</div>`:''));
  /* with friends: one device, several devices, duels, real dice */
  const fm=['pp','online','corr','duel','table'],mt={pp:t('modePP'),online:t('modeOnline'),corr:t('corrT'),duel:t('modeDuel'),table:t('modeTable')};
  const fr=recs.filter(r=>fm.includes(r.mode));
  h+=recSec('friends',t('stg.friends'),recSum(fr),fr.length?fm.map(m=>{const l=byBest(m);return l.length?`<h4 class="stg">${esc(mt[m])}</h4>${recNotes(l,m)}`:'';}).join(''):empty);
  /* the Daily */
  const dl=byBest('daily'),streak=Math.max(stats.daily.maxStreak||0,stats.daily.streak||0,av?av.maxStreak:0);
  h+=recSec('daily',t('daily'),recSum(dl),(dl.length?recNotes(dl,'daily'):'')+`<div class="pnotes">${recFact(t('recStreak'),streak)}${stats.dailyN?recFact(t('recDailyN'),stats.dailyN):''}</div>`);
  /* stories and puzzles */
  let sb='<div class="pnotes">',done=0,all=0;
  for(const id in CAMPS){
    const c=CAMPS[id],st=campState(id),n=st.done?c.ch.length:st.ch;done+=n;all+=c.ch.length;
    sb+=`<div class="pnote fact"><span class="pr">${esc(t(c.title))}</span><b>${n}/${c.ch.length}</b></div>`;
  }
  const pzN=(stats.pzWins||[]).length;
  sb+=recFact(t('recPzN'),pzN)+'</div>';
  h+=recSec('stories',t('stg.stories'),t('recStSum',{a:done,b:all,n:pzN}),sb);
  h+=`<button type="button" class="btnInk wallbtn" data-act="open" data-k="wall">${esc(t('wallTitle'))}</button>`;
  return h+`</div>`+(where?`<div class="slip">${where}</div>`:'');
}
/* the sections remember whether they were open */
document.addEventListener('toggle',e=>{
  const d=e.target;if(!d||!d.classList||!d.classList.contains('rsec'))return;
  prefs.recOpen=Object.assign({st:1},prefs.recOpen);prefs.recOpen[d.dataset.sec]=d.open?1:0;savePrefs();
},true);

/* ---------- table mode ---------- */
function tableDie(i){if(!mayAct())return;ui.pick=ui.pick===i?-1:i;ui.sel=null;ui.tip=null;ui.tipText='';A.tap();renderTray();}
function tableVal(v){
  if(ui.pick<0)return;
  G.turn.dice[ui.pick]=v;
  const nxt=G.turn.dice.findIndex((x,i)=>x===0&&i>ui.pick);
  ui.pick=nxt>=0?nxt:G.turn.dice.findIndex(x=>x===0);
  ui.sel=null;ui.tip=null;ui.tipText='';A.hold();saveGame();render();
}
function tableRoll(n){
  if(!mayAct())return;
  if(G.turn.announced&&n<1)return;
  G.turn.roll=n;ui.sel=null;ui.tip=null;ui.tipText='';
  if(n>1&&!G.turn.announced&&!E.hasLater(G.rules,cur().sheet))G.turn.roll=1;
  saveGame();render();
}

/* ---------- online: two to six phones. Every phone joins the game's channel on our own server (Supabase Realtime in
   Frankfurt) and every message goes through it, so there is no direct line between two phones that a network or
   a phone can block. One phone is the referee: the host's, until it goes quiet in the middle of a game; then the
   first player at the table whose phone is still here takes over (v12.8). Who is at the table comes from the channel's
   presence list; the messages are addressed: to the referee ('h'), to one phone, or to everyone ('*'). ---------- */
let online=null;
const MAX_PLAYERS=6;
const net={ch:null,conn:null,conns:[],state:'idle',retryT:0,away:null,skip:new Set(),me:'',joined:false,hostHere:false,downAt:0,kc:{},lastPing:0,lastCur:-1,curSince:0,refEp:0,refKey:'',goneAt:0,told:{}};
const PV=4;   /* how the phones talk to each other; phones on another version are asked to reopen the game */
const RELAY_TOPIC='yamb-game-',CODE_CHARS='ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const RELAY=Object.assign({url:'https://ovyoybgtoaahkrcylrkw.supabase.co',key:'sb_publishable_KGd1nYui7gP1uP4-RQPcyw_49D9no_F'},window.JAMB_RELAY||{});
let relaySb=null;
const PAGE_TAG=Math.random().toString(36).slice(2,6);
const hasPeer=()=>!!(RELAY.url&&window.supabase&&typeof window.supabase.createClient==='function');
function relayClient(){
  if(!relaySb&&hasPeer()){
    try{relaySb=window.supabase.createClient(RELAY.url,RELAY.key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:'yamb-relay'},realtime:{heartbeatIntervalMs:15000,params:{eventsPerSecond:20}}});}
    catch(e){relaySb=null;reportError('net','relay client: '+String(e&&e.message||e).slice(0,160),'');}
  }
  return relaySb;
}
const onlineReady=()=>G&&G.mode==='online'&&!!online&&typeof G.code==='string'&&G.code===online.code&&validG(G);
function loadOnline(){
  const o=jget(OKEY,null);
  if(!o||typeof o.code!=='string'||!/^[A-Z0-9]{5}$/.test(o.code))return null;
  if(typeof o.host!=='boolean')o.host=o.seat===0;
  return o;
}
function saveOnline(){if(online)store.set(OKEY,JSON.stringify({code:online.code,host:online.host,ep:online.ep||0,G:onlineReady()?G:null}));}
function clearOnline(){store.del(OKEY);}
function makeCode(){let s='';const b=new Uint8Array(5);try{crypto.getRandomValues(b);}catch(e){for(let i=0;i<5;i++)b[i]=Math.random()*256;}b.forEach(x=>{s+=CODE_CHARS[x%CODE_CHARS.length];});return s;}
const cleanCode=s=>String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,5);
const shareUrl=()=>online?location.origin+'/g/?game='+online.code:baseUrl();
const openConns=()=>net.conns.filter(c=>c.open);
function setNet(s){net.state=s;if(screen==='game'&&G&&G.mode==='online')render();if(ui.modal&&ui.modal.kind==='online')renderModal();}
const bgLately=()=>document.visibilityState==='hidden'||(net.bgAt&&Date.now()-net.bgAt<5000);   /* for the error list: was the phone just in the background? */
function retryLater(fn,ms){clearTimeout(net.retryT);net.retryT=setTimeout(fn,ms||3000);}
/* Messages leave in order. JAMB_NET_DELAY and JAMB_NET_DROP are only set by the automated tests (a slow or a cut network). */
let relayAt=0;
function relaySend(to,d,but){
  const ch=net.ch;if(!ch||!net.joined||window.JAMB_NET_DROP)return;
  const p={f:net.me,to,d:JSON.parse(JSON.stringify(d))};if(but)p.x=but;if(online&&online.host)p.r=online.ep||0;
  const ms=window.JAMB_NET_DELAY||0;
  const go=()=>{if(net.ch===ch)try{ch.send({type:'broadcast',event:'m',payload:p}).catch(()=>{});}catch(e){}};
  if(!ms){go();return;}
  const at=Math.max(Date.now()+ms,relayAt);relayAt=at;setTimeout(go,at-Date.now());   /* each one late by the same delay, still in order */
}
function destroyPeer(){
  clearTimeout(net.retryT);
  const all=net.conns.concat(net.conn?[net.conn]:[]);net.conns=[];net.conn=null;
  all.forEach(c=>{c.open=false;});
  const ch=net.ch,sb=relaySb;net.ch=null;net.joined=false;net.hostHere=false;
  /* The client keeps a channel in its list until the server answers the leave, and asking it for the same game in
     that moment hands back the old channel, which then never joins (seen as "Connecting…" that hangs after a drop).
     So the old client is dropped as a whole: it says goodbye on its old line and closes it, and the next join gets a
     new client with its own line and its own channel. */
  relaySb=null;
  if(sb){const bye=()=>{try{sb.realtime.disconnect();}catch(e){}};
    if(ch){try{Promise.resolve(sb.removeChannel(ch)).then(bye,bye);}catch(e){bye();}}else bye();}
}
function sendTo(c,m){if(c&&c.open){try{c.send(m);}catch(e){}}}
/* One message to every guest (but one): a single send that the channel hands to each phone. */
function sendAll(m,but){if(online&&online.host&&openConns().some(c=>c!==but))relaySend('*',m,but&&but.key);}
/* A game on its way to another phone. "now" lets the receiver turn the turn clock into its own time,
   so phones with wrong clocks still count down together. */
const wire=x=>Object.assign({t:'state',pv:PV,now:Date.now(),G},x||{});
function fixClock(g,sent){if(g&&g.deadline&&typeof sent==='number')g.deadline+=Date.now()-sent;return g;}
function sendState(){
  if(!onlineReady())return;
  const m=wire();
  if(online.host)sendAll(m);
  else sendTo(net.conn,m);
}
/* A small stand-in for a connection, so the game code above can stay the same: open, send, close, _cid, _seen. */
function fakeConn(key,onClose){
  const c={key,open:true,_seen:Date.now(),send(m){relaySend(key,m);},close(){if(!c.open)return;c.open=false;onClose(c);}};
  return c;
}
function guestConn(key){
  let c=net.conns.find(x=>x.key===key);
  if(c&&c.open)return c;
  if(c)net.conns=net.conns.filter(x=>x!==c);
  if(openConns().length>=12)return null;
  c=fakeConn(key,cc=>{net.conns=net.conns.filter(x=>x!==cc);if(online&&online.host&&net.joined)setNet(hostState());});
  if(net.kc[key])c._cid=net.kc[key];   /* the same phone seen again: who it is stays known */
  net.conns.push(c);
  return c;
}
const hostState=()=>openConns().length?'connected':'waiting';
/* Who runs the game can change. The referee marks itself in the channel's presence (ref, and ep: how many times the
   game has changed hands), every message it sends carries that ep (r), and the phones follow the highest one, so an
   old referee coming back from a pocket is simply ignored until it hears the news and sits down as a player.
   Two phones taking over at the same moment: the same ep, and the larger key wins. */
const TAKE_MS=20000;
function presList(st){const out=[];for(const k of Object.keys(st||{})){const ms=st[k];const m=Array.isArray(ms)&&ms.length?ms[ms.length-1]:null;if(m&&typeof m==='object')out.push({key:k,m});}return out;}
const refBetter=(a,b)=>!b||a.ep>b.ep||(a.ep===b.ep&&a.key>b.key);
function bestRef(st){let b=null;presList(st).forEach(x=>{if(x.key!==net.me&&x.m.ref){const c={key:x.key,ep:+x.m.ep||0,away:!!x.m.away};if(refBetter(c,b))b=c;}});return b;}
function trackMe(){
  if(!net.ch||!net.joined||!online)return;
  const m={v:PV,cid:prefs.cid};if(online.host){m.ref=1;m.ep=online.ep||0;}if(document.visibilityState==='hidden')m.away=true;
  try{net.ch.track(m).catch(()=>{});}catch(e){}
}
function refSeat(){if(!onlineReady())return 0;const c=G.ref&&G.ref.cid,i=c?G.players.findIndex(p=>p.cid===c):-1;return i>=0?i:0;}
function guestLink(){net.conn=fakeConn('h',c=>{if(net.conn===c&&online&&!online.host&&net.state!=='full'&&net.state!=='version')setNet(net.joined?'hostAway':'opening');});return net.conn;}
function sendHello(){sendTo(net.conn,{t:'hello',pv:PV,now:Date.now(),cid:prefs.cid,name:myName()||null,pic:publicPortrait()||null,G:onlineReady()?G:null});}
/* This phone was running the game, and another one runs it now: sit down as a player and hand over what it has. */
function becomeGuest(ep,key){
  online.host=false;online.ep=ep;net.refEp=ep;net.refKey=key;net.goneAt=0;
  cancelBot();net.away=null;
  net.conns.forEach(c=>{c.open=false;});net.conns=[];
  guestLink();net.conn._seen=Date.now();net.hostHere=true;
  trackMe();saveOnline();setNet('connected');
  sendHello();
}
/* The referee has been gone for TAKE_MS in the middle of a game: this phone takes over, computers included. */
function becomeReferee(){
  const ep=Math.max(net.refEp||0,online.ep||0,(G.ref&&G.ref.ep)||0)+1;
  online.host=true;online.ep=ep;net.refEp=ep;net.refKey=net.me;net.goneAt=0;
  net.conn=null;net.hostHere=false;net.conns=[];net.lastCur=-1;net.skip=new Set();
  G.ref={cid:prefs.cid,ep};
  trackMe();
  onPresence(net.ch.presenceState());
  saveGame(true);
  toast(t('refMine'));render();maybeBot();
}
function checkTakeover(now){
  if(online.host||!net.joined||!net.ch||!onlineReady()||G.status!=='playing'||G.over||net.state==='full'||net.state==='version'||document.visibilityState==='hidden'||mySeat()<0){net.goneAt=0;return;}
  const st=net.ch.presenceState(),b=bestRef(st);
  if(b&&b.ep>=(net.refEp||0)&&!b.away){net.goneAt=0;return;}
  if(!net.goneAt){net.goneAt=now;return;}
  if(now-net.goneAt<TAKE_MS)return;
  /* the first player at the table whose phone is here: every phone works out the same one */
  const here=new Set(presList(st).filter(x=>!x.m.away&&!x.m.ref&&typeof x.m.cid==='string').map(x=>x.m.cid));here.add(prefs.cid);
  const first=G.players.findIndex(p=>p.kind==='human'&&p.cid&&here.has(p.cid));
  if(first===mySeat())becomeReferee();
}
function relayJoin(force){
  if(!online)return;
  if(!hasPeer()){setNet('off');return;}
  if(net.ch){const s=net.ch.state;if(!force&&(s==='joined'||s==='joining'))return;destroyPeer();}
  net.downAt=net.downAt||Date.now();
  const sb=relayClient();if(!sb){setNet('off');return;}
  const host=online.host;
  net.me='g'+String(prefs.cid||'x').replace(/[^A-Za-z0-9]/g,'').slice(0,20)+'.'+PAGE_TAG;
  net.joined=false;net.hostHere=false;net.goneAt=0;
  if(!host){
    if(net.state!=='full'&&net.state!=='version')setNet('opening');
    guestLink().open=false;
  }else setNet('opening');
  let ch;
  try{ch=sb.channel(RELAY_TOPIC+online.code.toLowerCase(),{config:{broadcast:{self:false,ack:false},presence:{key:net.me}}});}
  catch(e){reportError('net','relay channel: '+String(e&&e.message||e).slice(0,160),host?'host':'guest');retryLater(relayJoin,4000);return;}
  net.ch=ch;
  ch.on('broadcast',{event:'m'},msg=>{if(net.ch===ch)onRelay(msg&&msg.payload);});
  ch.on('presence',{event:'sync'},()=>{if(net.ch===ch)onPresence(ch.presenceState());});
  ch.subscribe((st,err)=>{
    if(net.ch!==ch)return;
    if(st==='SUBSCRIBED'){
      net.joined=true;net.downAt=0;clearTimeout(net.retryT);
      trackMe();
      if(online&&online.host)setNet(hostState());
      else if(!net.hostHere&&net.state!=='full'&&net.state!=='version')setNet('hostAway');
      onPresence(ch.presenceState());
      if(online&&!online.host)setTimeout(()=>{if(net.ch===ch)askJoinPush();},4000);
      return;
    }
    /* the line to the server broke: the client library tries again by itself; we show it and keep watch */
    net.joined=false;if(!net.downAt)net.downAt=Date.now();
    if(st==='CHANNEL_ERROR'||st==='TIMED_OUT')reportError('net','relay '+st.toLowerCase()+': '+String(err&&err.message||'').slice(0,120),(online&&online.host?'host ':'guest ')+net.state+(bgLately()?' bg':''));
    if(online&&online.host){net.conns.slice().forEach(c=>c.close());setNet('opening');}
    else{net.hostHere=false;if(net.conn)net.conn.open=false;if(net.state!=='full'&&net.state!=='version')setNet('opening');}
    if(st==='CLOSED')retryLater(()=>relayJoin(true),2000);
  });
}
function onPresence(st){
  if(!online||!net.joined)return;
  const list=presList(st),b=bestRef(st);
  if(online.host){
    /* two phones running the game (the old referee back from a pocket, or two taking over at once): the higher one stays */
    if(b&&refBetter(b,{key:net.me,ep:online.ep||0})){becomeGuest(b.ep,b.key);return;}
    const now=Date.now();
    list.forEach(({key:k,m})=>{
      if(k===net.me)return;
      const had=net.conns.some(x=>x.key===k&&x.open);
      if(m.away&&!had)return;                                       /* a phone in a pocket is not back until it says so */
      const c=guestConn(k);if(!c)return;if(!m.away)c._seen=now;
      if(!c._cid&&typeof m.cid==='string'&&m.cid){c._cid=m.cid.slice(0,40);net.kc[k]=c._cid;}
      if(!had&&c._cid&&onlineReady())sendTo(c,wire());   /* a phone that was cut off: what it missed, without waiting for it to ask */
    });
    net.conns.slice().forEach(c=>{if(!list.some(x=>x.key===c.key))c.close();});
    setNet(hostState());
    return;
  }
  const here=!!b&&b.ep>=(net.refEp||0);
  if(here&&(!net.hostHere||b.key!==net.refKey)){
    net.hostHere=true;net.refKey=b.key;net.refEp=b.ep;online.ep=b.ep;
    if(!net.conn)guestLink();
    net.conn.open=true;net.conn._seen=Date.now();
    clearTimeout(net.retryT);setNet('connected');
    sendHello();
  }else if(!here&&net.hostHere){
    net.hostHere=false;
    if(net.conn)net.conn.close();
  }else if(!here&&net.state==='opening')setNet('hostAway');
}
function onRelay(p){
  if(!p||typeof p!=='object'||!online||typeof p.f!=='string'||p.f===net.me)return;
  if(p.to!=='*'&&p.to!==net.me&&!(p.to==='h'&&online.host))return;
  if(p.x&&p.x===net.me)return;
  const r=typeof p.r==='number'?p.r:null;
  if(online.host){
    if(r!=null){                                                    /* another phone runs this game too */
      if(refBetter({key:p.f,ep:r},{key:net.me,ep:online.ep||0})){becomeGuest(r,p.f);onRelay(p);return;}
      const at=net.told[p.f]||0;if(Date.now()-at>2000){net.told[p.f]=Date.now();relaySend(p.f,wire());}   /* it hears the news from us */
      return;
    }
    if(p.to!=='h')return;
    const c=guestConn(p.f);if(!c)return;
    c._seen=Date.now();onHostData(c,p.d);if(c._cid)net.kc[p.f]=c._cid;
    return;
  }
  if(r==null||r<(net.refEp||0))return;                              /* only the referee, and not an old one */
  if(r===net.refEp&&net.refKey&&p.f!==net.refKey&&p.f<net.refKey)return;
  if(r>net.refEp||p.f!==net.refKey){net.refEp=r;net.refKey=p.f;online.ep=r;}
  if(net.conn){
    net.conn._seen=Date.now();
    if(!net.conn.open){net.conn.open=true;net.hostHere=true;if(net.state!=='full'&&net.state!=='version')setNet('connected');}
  }
  onGuestData(p.d);
}
function startHost(){if(!online||!online.host)return;relayJoin();waitPush();}
/* "A player is at the table": said on the host's phone when someone joins the waiting room. With the game in the
   background but still running, the phone shows it as a notification too (if notifications are allowed). */
function playerJoined(i){
  if(!G||G.mode!=='online'||G.status!=='waiting'||!G.players[i])return;
  const msg=t('pJoined',{name:name(i)});
  toast(msg);A.turn();
  if(document.visibilityState!=='hidden')return;
  try{if(window.Notification&&Notification.permission==='granted'&&navigator.serviceWorker)navigator.serviceWorker.ready.then(r=>r.showNotification('Yamb Café',{body:msg,icon:'icons/v12/icon-192.png',badge:'icons/v12/badge-96.png',tag:'join',renotify:true,data:{url:'/'}})).catch(()=>{});}catch(e){}
}
/* The host's phone left the game for another app: the others see it in the waiting room's presence, so the first one
   to join asks the server to send the host a notification (waitPush noted the game for the host's account). */
function waitPush(){
  if(!C||!cloud.uid||!online||!online.host||!G||G.status!=='waiting'||net.waitSent===online.code)return;
  net.waitSent=online.code;
  C.rpc('online_wait',{p_code:online.code}).catch(()=>{net.waitSent=null;});
}
function askJoinPush(){
  if(!C||!online||online.host||!net.ch||net.joinAsked===online.code)return;
  if(onlineReady()&&G.status!=='waiting')return;
  const b=bestRef(net.ch.presenceState());
  if(b&&!b.away)return;                                           /* the host is there and sees it */
  net.joinAsked=online.code;
  C.rpc('online_joined',{p_code:online.code,p_name:myName()||''}).then(r=>{if(r&&r.kick)C.pushKick();}).catch(()=>{});
}
function connectGuest(){if(!online||online.host)return;if(net.conn&&net.conn.open&&net.ch&&net.joined)return;relayJoin();}
/* A test or a broken network: drop the line to the server at once (the tests use it to cut a phone off). */
net.kill=()=>{const keep=online;destroyPeer();if(keep&&!keep.host){guestLink().open=false;}setNet('opening');};
const sameGame=x=>validG(x)&&x.code===online.code;
/* The host's phone is the referee. Phones play their own moves at once and send the result; the host takes it only
   if it was built on the game the host has now (hostSubmit), then tells everyone. Anything else is answered with the
   host's game, and the phone falls back to it. That keeps every phone on the same game when two things happen
   at the same moment, a phone was away, or a phone sends something it may not. */
function hostSubmit(conn,d){
  const x=d.G;
  if(!x||!sameGame(x)||!x.pos||typeof x.pos.id!=='string'||!G.pos)return;
  if(x.pos.id===G.pos.id)return;                                   /* nothing new */
  const seat=G.players.findIndex(p=>p.cid&&p.cid===conn._cid);
  const ahead=Array.isArray(x.pos.anc)&&x.pos.anc.includes(G.pos.id);
  const fresh=x.id!==G.id;                                         /* a rematch */
  const may=seat>=0&&G.status!=='waiting'&&(fresh?(G.over&&!x.over&&progress(x)===0&&x.status==='playing'):(!G.over&&(G.current===seat||(!!G.undo&&G.undo.current===seat&&untouched()))));
  const table=Array.isArray(x.players)&&x.players.length===G.players.length&&x.players.every((p,i)=>p&&p.kind===G.players[i].kind&&(fresh||i===seat||JSON.stringify(p.sheet)===JSON.stringify(G.players[i].sheet)));
  if(!(ahead&&may&&table)){sendTo(conn,wire({reject:x.pos.id}));return;}
  fixClock(x,d.now);
  x.players.forEach((p,i)=>{const h=G.players[i];p.cid=h.cid;p.name=h.name;p.char=h.char;});   /* who sits where is the host's call */
  if(G.ref)x.ref=G.ref;else delete x.ref;
  if(G.paused&&!x.over){const moved=fresh||x.current!==G.current;x.paused=G.paused;x.left=moved?timerSec(x)*1000:G.left;x.deadline=null;}
  else{x.paused=null;x.left=null;}
  x.rev=(G.rev||0)+1;
  applyRemote(x);sendState();
  if(fresh)countStart(G);                                          /* a rematch a guest asked for is a new game too */
}
function onHostData(conn,d){
  if(!d||typeof d!=='object'||!online||!onlineReady())return;
  if(d.t==='ping'){
    /* a phone that shows another game than the host's gets the host's game again */
    if(conn._cid&&typeof d.pos==='string'&&G.pos&&(d.pos!==G.pos.id||d.rev!==G.rev))sendTo(conn,wire({sync:true}));
    return;
  }
  if(d.t==='emote'){if(conn._cid)onEmote({t:'emote',cid:conn._cid,e:d.e},conn);return;}
  if(d.t==='pause'||d.t==='ready'){
    const seat=G.players.findIndex(p=>p.cid&&p.cid===conn._cid);if(seat<0)return;
    const ok=d.t==='pause'?(clockGame()&&pauseApply(seat)):readyApply(seat);
    if(ok){saveGame(true);render();if(d.t==='ready'&&!G.paused){A.turn();maybeBot();}}
    return;
  }
  if(d.t==='hello'){
    const cid=typeof d.cid==='string'?d.cid.slice(0,40):'',nm=typeof d.name==='string'?d.name.trim().slice(0,16):'',pic=ALL_PORTRAITS.includes(d.pic)?d.pic:null;
    if(!cid)return;
    if(d.pv!==PV){sendTo(conn,{t:'ver',pv:PV});sendTo(conn,{t:'full'});toast(t('verMismatch'),true);return;}
    conn._cid=cid;net.skip.delete(cid);
    const seat=G.players.findIndex(p=>p.cid===cid);
    const free=G.players.findIndex((p,i)=>i>0&&p.kind==='human'&&!p.cid);
    if(seat<0&&free>=0&&G.status!=='waiting'){G.players[free].cid=cid;saveGame(true);render();}
    else if(seat<0){
      if(G.status!=='waiting'||G.players.length>=(G.maxp||MAX_PLAYERS)){sendTo(conn,{t:'full'});return;}
      G.players.push({name:nm||null,kind:'human',char:null,cid,pic,sheet:E.newSheet(G.rules)});
      saveGame(true);render();playerJoined(G.players.length-1);
    }else if((nm&&!G.players[seat].name)||(pic&&G.players[seat].pic!==pic)){if(nm&&!G.players[seat].name)G.players[seat].name=nm;if(pic)G.players[seat].pic=pic;saveGame(true);render();}
    if(d.G)hostSubmit(conn,d);                                      /* moves the phone made while it was away */
    sendTo(conn,wire());
    return;
  }
  if(d.t==='state')hostSubmit(conn,d);
}
function onGuestData(d){
  if(!d||typeof d!=='object'||!online)return;
  if(d.t==='full'){if(net.state!=='version')setNet('full');return;}
  if(d.t==='ver'){if(net.state!=='version')toast(t('verMismatch'),true);setNet('version');return;}
  if(d.t==='emote'){onEmote(d,null);return;}
  if(d.t==='say'){
    if(!onlineReady()||!Number.isInteger(d.i)||!isBot(d.i)||typeof d.ev!=='string'||!/^[A-Za-z]{2,12}$/.test(d.ev))return;
    const v=d.vars&&typeof d.vars==='object'&&ROWS.includes(d.vars.row)?{row:d.vars.row}:null;
    say(d.i,d.ev,v,true);return;
  }
  if(d.t==='state'&&d.G&&sameGame(d.G)){
    const x=d.G;
    if(d.pv!==PV||!x.pos||typeof x.pos.id!=='string'){if(net.state!=='version')toast(t('verMismatch'),true);setNet('version');return;}
    if(net.state==='version')setNet('connected');
    fixClock(x,d.now);
    const mine=onlineReady()&&G.pos?G.pos:null;
    if(!mine){applyRemote(x);return;}
    const anc=mine.anc||[];
    if(d.reject){if(d.reject===mine.id||anc.includes(d.reject))applyRemote(x);return;}   /* the host did not take my move: back to the host's game */
    if(x.pos.id===mine.id){if((x.rev||0)!==(G.rev||0))applyRemote(x);return;}           /* same game; pause, names and the like may differ */
    if(anc.includes(x.pos.id)){if(d.sync)sendState();return;}                            /* I am a move or two ahead; mine are on their way */
    applyRemote(x);
  }
}
/* Take over the game as another phone sent it. The game object stays the same one, so a roll that is still
   landing on screen finishes normally and then shows the new state. */
function applyRemote(x){
  if(!G||G.mode!=='online')return;
  const old=onlineReady()?Object.assign({},G):null;
  for(const k of Object.keys(G))delete G[k];
  Object.assign(G,x);
  if(old){
    const fresh=G.id!==old.id;
    if(fresh){cancelBot();ui.sel=null;ui.just=null;if(ui.modal&&ui.modal.kind==='result')closeModal();}
    if(fresh||(old.turn.roll===0&&G.turn.roll>0)||(old.status==='waiting'&&G.status==='playing'))ui.view=G.current;
    if(G.turn.roll>0&&(fresh||G.current!==old.current||G.turn.roll>old.turn.roll)){
      const all=fresh||G.current!==old.current||old.turn.roll===0;
      ui.rollNext=G.turn.dice.map((v,i)=>i).filter(i=>all||!old.turn.held[i]);
      if(ui.rolling){if(!ui.holdTurn)ui.holdTurn=old.turn;}else setTimeout(rollChain,0);
    }else if(fresh||G.current!==old.current||G.turn.roll===0){ui.rollNext=null;ui.holdTurn=null;}   /* that turn is over: nothing left to show of it */
    if(!fresh)for(let p=0;p<G.players.length;p++)for(const c of G.rules.cols)for(const r of ROWS){
      if(old.players[p]&&old.players[p].sheet[c]&&old.players[p].sheet[c][r]===null&&G.players[p].sheet[c][r]!==null){ui.just={p,c,r};noteWrote(p,c,r,G.players[p].sheet[c][r]);A.write();setTimeout(()=>{ui.just=null;},700);if(online.host)react(p,r,G.players[p].sheet[c][r]);}
    }
    if(G.over&&!old.over)finishGame();
    if(G.ref&&G.ref.cid!==prefs.cid&&(!old.ref||old.ref.cid!==G.ref.cid)){const i=G.players.findIndex(p=>p.cid===G.ref.cid);if(i>=0)toast(t('refBy',{name:name(i)}));}
  }
  if(ui.view==null||!G.players[ui.view])ui.view=G.current;
  if(old&&G.current!==old.current){peekEnds();if(G.status==='playing')sheetSoon();}
  if(ui.peek!=null&&!G.players[ui.peek])ui.peek=null;
  if(ui.sel&&!canWriteUI(G.current,ui.sel.c,ui.sel.r))ui.sel=null;
  saveOnline();render();
  if(!ui.rolling&&!bot.live)maybeBot();
}
setInterval(()=>{
  if(!online||!G||G.mode!=='online')return;
  const now=Date.now();
  /* Every message costs on the server, so a guest says it is there every 5 s only on its own turn, and every 15 s
     otherwise. The host lets go of the phone whose turn it is after 16 s of silence (it gets those 16 s from the moment
     its turn starts), of the others after 45 s. A phone that closes the game properly is seen leaving at once. */
  if(online.host){
    if(onlineReady()&&G.current!==net.lastCur){net.lastCur=G.current;net.curSince=now;}
    openConns().forEach(c=>{
      const seat=onlineReady()?G.players.findIndex(p=>p.cid&&p.cid===c._cid):-1,cur=seat>=0&&seat===G.current&&G.status==='playing'&&!G.over;
      const since=Math.max(c._seen||0,cur?(net.curSince||0):0);
      if(since&&now-since>(cur?16000:45000))c.close();
    });
  }
  else checkTakeover(now);
  if(!online.host&&net.conn&&net.conn.open&&now-net.lastPing>=(onlineReady()&&G.status==='playing'&&!G.over&&G.current===mySeat()?4500:14500)){
    net.lastPing=now;
    sendTo(net.conn,onlineReady()&&G.pos?{t:'ping',pos:G.pos.id,rev:G.rev||0}:{t:'ping'});   /* a guest says what it is showing */
  }
  /* Not on the channel for 10 s while the game is on screen: start again on a new line, whatever the library is doing. */
  if(!net.joined&&net.state!=='off'&&document.visibilityState==='visible'){
    if(!net.downAt)net.downAt=now;
    else if(now-net.downAt>10000){net.downAt=now;relayJoin(true);}
    if(!net.lostAt)net.lostAt=now;
    else if(now-net.lostAt>30000&&!net.lostSaid){net.lostSaid=true;reportError('net','relay still down after 30 s on screen',(online.host?'host ':'guest ')+net.state+(navigator.onLine===false?' offline':''));}
  }else if(net.joined)net.lostAt=0;
},5000);
function hostGame(rules){
  if(!hasPeer()){toast(t('onNoLib'),true);return;}
  if(!rules)takeName();
  if(G&&G.mode==='online')destroyPeer();
  const code=makeCode();
  online={code,host:true,ep:0};net.state='idle';net.refEp=0;net.refKey='';
  const sec=prefs.onlineTimer==null?60:prefs.onlineTimer;
  const g=makeGame('online',rules||prefs.rules,[{name:myName()||null,cid:prefs.cid,pic:publicPortrait()||null}],{code,status:'waiting',rev:1,timer:sec?{sec}:null});
  openGame(g);saveOnline();startHost();
}
/* ---------- v15.12 the lobby: play with whoever is in the café ----------
   Every phone with the Igraj online page open (and anyone waiting for a table) sits in one presence channel per version.
   Before v15.17 the home screen joined too, which would have used up the server's 200 lines on a busy day. Phones
   that can't play together never meet. "Sit at a free table" marks the phone as waiting. Every phone works out the
   same match: a table already being set (a host showing its code) is joined first; otherwise, once two phones wait,
   the one that sat down first sets a Quick table and shows its code, and the others join it. The host starts the game
   from the waiting room as usual; the table leaves the lobby once it starts or is full. */
const LOBBY_TOPIC='yamb-lobby-'+VERSION.replace(/[^a-z0-9]/gi,'').toLowerCase();
const lobby={ch:null,joined:false,want:0,at:0,code:'',list:[],key:''};
function lobbyNeeded(){
  if(lobby.want||lobby.code)return true;
  return !!(ui.modal&&ui.modal.kind==='match')&&document.visibilityState==='visible';
}
function lobbyTick(){
  if(lobby.code&&!(G&&G.mode==='online'&&online&&online.host&&G.code===lobby.code&&G.status==='waiting'&&G.players.length<(G.maxp||MAX_PLAYERS))){lobby.code='';lobby.want=0;lobbyTrack();}
  if(lobby.code&&G&&lobby.n!==G.players.length){lobby.n=G.players.length;lobbyTrack();}
  if(lobbyNeeded()){if(!lobby.ch)lobbyJoin();}
  else if(lobby.ch)lobbyLeave();
}
function lobbyJoin(){
  if(!hasPeer())return;
  const sb=relayClient();if(!sb)return;
  lobby.key='l'+String(prefs.cid||'x').replace(/[^A-Za-z0-9]/g,'').slice(0,20)+'.'+PAGE_TAG;
  let ch;try{ch=sb.channel(LOBBY_TOPIC,{config:{broadcast:{self:false,ack:false},presence:{key:lobby.key}}});}catch(e){return;}
  lobby.ch=ch;lobby.joined=false;
  ch.on('presence',{event:'sync'},()=>{if(lobby.ch===ch)lobbySync();});
  ch.subscribe(st=>{
    if(lobby.ch!==ch)return;
    if(st==='SUBSCRIBED'){lobby.joined=true;lobbyTrack();lobbySync();}
    else{lobby.joined=false;if(st==='CLOSED'||st==='CHANNEL_ERROR'||st==='TIMED_OUT'){lobby.ch=null;try{sb.removeChannel(ch);}catch(e){}}}   /* let go first: removeChannel reports CLOSED straight back here */
  });
}
function lobbyLeave(){const ch=lobby.ch;lobby.ch=null;lobby.joined=false;lobby.list=[];if(ch){try{relayClient().removeChannel(ch);}catch(e){}}}
function lobbyTrack(){
  if(!lobby.ch||!lobby.joined)return;
  const w=lobby.want?mmWish():null,st=lobby.code&&G&&G.mm?G.mm:null;
  try{lobby.ch.track({cid:prefs.cid,v:VERSION,want:lobby.want?1:0,at:lobby.at||0,w,code:lobby.code||'',n:lobby.code&&G?G.players.length:0,s:st?{r:st.r,t:st.t,max:st.max}:null}).catch(()=>{});}catch(e){}
}
/* v15.13 Igraj online: each player says what they want (rules, two or more players, turn timer), and the café pairs
   people whose wishes overlap. A wish of "any" fits everything. Everyone works out the same answer from the presence list:
   an open table that fits is joined first; otherwise the earliest seeker who has a partner sets a table with what both
   want, and shows it in the list for the partner (and anyone else who fits) to join. The table starts by itself 10 s
   after the second player sits down, at once when it is full. */
const MM_RULES=['quick','classic'];
function mmWish(){const w=prefs.mm||{};return {r:['quick','classic','any'].includes(w.r)?w.r:'quick',p:w.p===4?4:2,t:[30,60,0].includes(w.t)?w.t:60};}
const mmCleanW=w=>w&&typeof w==='object'?{r:['quick','classic','any'].includes(w.r)?w.r:'any',p:w.p===4?4:2,t:[30,60,0].includes(+w.t)?+w.t:0}:null;
const mmCleanS=s=>s&&typeof s==='object'&&MM_RULES.includes(s.r)?{r:s.r,t:[30,60].includes(+s.t)?+s.t:60,max:Math.max(2,Math.min(4,+s.max||2))}:null;
const mmFit=(a,b)=>(a.r==='any'||b.r==='any'||a.r===b.r)&&(!a.t||!b.t||a.t===b.t);
const mmFitTable=(w,s,n)=>n<s.max&&(w.r==='any'||w.r===s.r)&&(!w.t||w.t===s.t)&&(w.p===4||s.max===2);
const mmSetup=(a,b)=>({r:a.r!=='any'?a.r:b.r!=='any'?b.r:'quick',t:a.t||b.t||60,max:Math.min(a.p,b.p)});
function lobbySync(){
  const seen=new Map();
  presList(lobby.ch.presenceState()).forEach(x=>{const m=x.m;if(m&&typeof m.cid==='string'&&m.v===VERSION){const o=seen.get(m.cid);if(!o||(m.want&&!o.want)||(m.code&&!o.code)){
    const code=typeof m.code==='string'&&/^[A-Z0-9]{5}$/.test(m.code)?m.code:'';
    seen.set(m.cid,{cid:m.cid,want:!!m.want,at:+m.at||0,w:m.want?mmCleanW(m.w)||mmCleanW({}):null,code,n:+m.n||0,s:code?mmCleanS(m.s):null});}}});
  if(!seen.has(prefs.cid))seen.set(prefs.cid,{cid:prefs.cid,want:!!lobby.want,at:lobby.at,w:lobby.want?mmWish():null,code:lobby.code,n:0,s:null});
  lobby.list=[...seen.values()];
  lobbyMatch();
  if(ui.modal&&ui.modal.kind==='match')renderModal();
}
function lobbyMatch(){
  if(!lobby.want||lobby.code||!lobby.joined)return;
  const first=(a,b)=>a.at-b.at||(a.cid<b.cid?-1:a.cid>b.cid?1:0),me=mmWish();
  const table=lobby.list.filter(x=>x.cid!==prefs.cid&&x.code&&x.s&&mmFitTable(me,x.s,x.n)).sort(first)[0];
  if(table){
    lobby.want=0;lobbyTrack();
    if(ui.modal)closeModal();
    toast(t('lbFound'));joinGame(table.code);
    return;
  }
  const seek=lobby.list.filter(x=>x.want&&!x.code&&x.w).sort(first);
  for(const x of seek){
    const y=seek.find(o=>o!==x&&mmFit(x.w,o.w));
    if(!y)continue;
    if(x.cid!==prefs.cid)return;   /* someone earlier sets the table; it shows up in the list soon */
    const st=mmSetup(x.w,y.w);
    if(ui.modal)closeModal();
    toast(t('lbFound'));
    const keep=prefs.onlineTimer;prefs.onlineTimer=st.t;hostGame(E.presetRules(st.r));prefs.onlineTimer=keep;
    if(online&&online.host&&G){G.mm={r:st.r,t:st.t,max:st.max,go:0};G.maxp=st.max;lobby.code=online.code;lobby.want=0;saveGame(true);lobbyTrack();}
    else{lobby.want=0;lobbyTrack();}
    return;
  }
}
function lobbySit(on){
  lobby.want=on?1:0;lobby.at=on?Date.now():0;
  if(on){takeName();if(!lobby.ch)lobbyJoin();}
  lobbyTrack();lobbySync0();
}
function lobbySync0(){if(lobby.ch&&lobby.joined)lobbySync();else if(ui.modal&&ui.modal.kind==='match')renderModal();}
const mmRulesL=r=>r==='any'?t('mmAny'):t('p_'+r);
const mmLine=(r,p,tm)=>[mmRulesL(r),p===4?t('mmP4'):t('mmP2'),tm?tm+' s':t('mmAnyT')].join(' · ');
function matchHTML(m){
  if(!lobby.ch)lobbyJoin();
  let h=head(t('mmTitle'))+`<p class="frsub">${esc(t('mmLead'))}</p>`;
  if(!hasPeer())return h+`<p class="fine">${esc(t('onNoLib'))}</p>`;
  const w=mmWish(),n=lobby.list.length||1,seeking=lobby.list.filter(x=>x.want&&x.cid!==prefs.cid).length;
  const tables=lobby.list.filter(x=>x.cid!==prefs.cid&&x.code&&x.s&&x.n<x.s.max);
  if(lobby.want){
    const sec=Math.max(0,Math.round((Date.now()-lobby.at)/1000)),wide=w.r==='any'&&w.p===4&&!w.t;
    h+=`<div class="lobbyc wait mmwait"><b>${esc(t('mmSearching'))}</b><span class="md">${esc(mmLine(w.r,w.p,w.t))}</span><span class="md">${esc(t('lbHere',{n}))}${seeking?' · '+esc(t('mmSeekN',{n:seeking})):''}</span>
      <span class="md mmsec" data-at="${lobby.at}">${esc(t('mmSec',{s:sec}))}</span></div>`;
    if(sec>=120)h+=`<p class="fine">${esc(t('mmLong'))}</p><nav class="mlines">${mline('cpu',t('playChar'),t('mmCpu'))}</nav>`;
    h+=(wide?'':`<button type="button" class="btnInk" data-act="mmwide">${esc(t('mmWide'))}</button>`)+`<button type="button" class="btnInk" data-act="lobbysit" data-v="0">${esc(t('lbCancel'))}</button>`;
    return h;
  }
  h+=`<h3>${esc(t('mmRules'))}</h3>`+seg('mmset',[['r:quick',t('p_quick')],['r:classic',t('p_classic')],['r:any',t('mmAny')]],'r:'+w.r);
  h+=`<h3>${esc(t('mmPlayers'))}</h3>`+seg('mmset',[['p:2',t('mmP2')],['p:4',t('mmP4')]],'p:'+w.p);
  h+=`<h3>${esc(t('tTimer'))}</h3>`+seg('mmset',[['t:30','30 s'],['t:60','60 s'],['t:0',t('mmAnyT')]],'t:'+w.t);
  h+=`<button type="button" class="btnRed" data-act="lobbysit" data-v="1">${esc(t('mmGo'))}</button>`;
  h+=`<p class="fine mmhere"><i class="frdot" aria-hidden="true"></i> ${esc(n>1?t('lbHere',{n}):t('lbNone'))}${seeking?' · '+esc(t('mmSeekN',{n:seeking})):''}</p>`;
  if(tables.length)h+=`<h3>${esc(t('mmTables'))}</h3><ul class="pcrules mmtables">${tables.map(x=>`<li><span>${esc(mmRulesL(x.s.r))} · ${x.s.t} s</span><small>${esc(t('mmSeats',{n:x.n,m:x.s.max}))}</small></li>`).join('')}</ul>`;
  return h;
}
function mmSet(v){
  const [k,x]=String(v).split(':'),w=mmWish();
  if(k==='r')w.r=x;else if(k==='p')w.p=+x===4?4:2;else if(k==='t')w.t=+x;
  prefs.mm=w;savePrefs();renderModal();
}
function mmWide(){prefs.mm={r:'any',p:4,t:0};savePrefs();lobbyTrack();lobbySync0();}
/* the matched table's clock: the host starts it; everyone sees the seconds */
function mmClock(){
  if(!G||G.mode!=='online'||G.status!=='waiting'||!G.mm)return;
  if(online&&online.host){
    const n=G.players.length,max=G.mm.max||2,now=Date.now();let go=G.mm.go||0;
    if(n<2)go=0;else if(!go)go=now+(n>=max?3000:10000);else if(n>=max&&go-now>3000)go=now+3000;
    if(go!==(G.mm.go||0)){G.mm.go=go;saveGame(true);render();return;}
    if(go&&now>=go){startOnlineGame();return;}
  }
  const el=document.querySelector('.mmcd');
  if(el&&G.mm.go)el.textContent=String(Math.max(0,Math.ceil((G.mm.go-Date.now())/1000)));
}
setInterval(mmClock,1000);
setInterval(()=>{const el=document.querySelector('.mmsec');if(el&&lobby.want){const s=Math.round((Date.now()-lobby.at)/1000);el.textContent=t('mmSec',{s});if(s===120)renderModal();}},1000);
setInterval(lobbyTick,3000);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&lobby.want&&!lobby.code){lobby.want=0;lobbyTrack();}setTimeout(lobbyTick,50);});
function joinGame(raw){
  const code=cleanCode(raw);
  if(code.length!==5){toast(t('errCode'),true);return;}
  if(!hasPeer()){toast(t('onNoLib'),true);return;}
  takeName();
  if(G&&G.mode==='online')destroyPeer();
  online={code,host:false,ep:0};net.state='idle';net.refEp=0;net.refKey='';
  openGame(makeGame('online',prefs.rules,[{name:myName()||null,cid:prefs.cid}],{code:'',status:'waiting'}));saveOnline();connectGuest();
}
function resumeOnline(s){
  online={code:s.code,host:!!s.host,ep:+s.ep||0};net.state='idle';net.refEp=online.ep;net.refKey='';
  const g=validG(s.G)&&s.G.code===s.code?s.G:makeGame('online',prefs.rules,[{name:myName()||null,cid:prefs.cid}],{code:'',status:'waiting'});
  if(typeof s.seat==='number'&&g.players[s.seat]&&!g.players.some(p=>p.cid===prefs.cid))g.players[s.seat].cid=prefs.cid;
  if(g.code&&!g.pos)stampPos(g);
  openGame(g);
  const go=()=>{if(!hasPeer())setNet('off');else if(online.host)startHost();else connectGuest();};
  if(hasPeer())go();else window.addEventListener('load',go,{once:true});
}
function startOnlineGame(){
  if(!onlineReady()||!online.host||G.status!=='waiting'||G.players.length<2)return;
  G.status='playing';G.current=0;G.starter=0;G.turn=freshTurn(G);ui.view=0;startClock(G);
  saveGame();render();
  countStart(G);
  const b=someBot(-1);if(b>=0)setTimeout(()=>say(b,'greet'),600);
  maybeBot();
}
function statusText(){
  switch(net.state){
    case 'connected':return online.host?t('connectedN',{n:openConns().length}):t('connected',{name:onlineReady()?name(refSeat()):t('player',{n:1})});
    case 'waiting':return online.host?t('waitingPhones'):t('waitingPhone');
    case 'hostAway':return onlineReady()?t('hostAway',{name:name(refSeat())}):t('hostLook');   /* never reached the game yet: say what to check */
    case 'full':return t('tableFull');
    case 'version':return t('verMismatch');
    case 'unsupported':case 'off':return t('notConnected');
    default:return t('opening');
  }
}
function onlineBanner(){
  if(!G||G.mode!=='online'||!online)return '';
  if(G.status!=='waiting'&&net.state==='connected')return '';   /* the code and the end of the game are under Settings */
  const dot=net.state==='connected'?'var(--ok)':(net.state==='waiting'||net.state==='hostAway'||net.state==='version')?'var(--warn)':'var(--cream-dim)';
  return `<div class="tagcard" style="margin-bottom:8px"><span style="width:10px;height:10px;border-radius:50%;background:${dot};flex:none"></span><span class="tt"><span class="tm"${net.state==='version'?' style="white-space:normal"':''}>${esc(statusText())}${net.state==='version'?'':' · '+esc(online.code)}</span></span><button type="button" class="sbtn" data-act="open" data-k="online">${esc(online.host&&G.status==='waiting'?t('shareShort'):t('gameBtn'))}</button></div>`;
}
function onlineModalHTML(m){
  let h=head(t('modeOnline'));const nameVal=esc(m.fName!=null?m.fName:(prefs.name||''));
  if(G&&G.mode==='online'&&online&&screen==='game'){
    h+=`<p class="fine">${esc(t('sessCode'))}</p><div style="font:700 44px/1.1 var(--f-hand);letter-spacing:.14em;color:var(--ink)">${esc(online.code)}</div><p><b>${esc(statusText())}</b> · ${esc(t('playersN',{n:G.players.length}))}</p>`;
    if(online.host&&G.status==='waiting')h+=`<p>${esc(t('sendLink'))}</p><input class="linkbox" id="linkBox" readonly value="${esc(shareUrl())}" aria-label="${esc(t('shareLink'))}"><button type="button" class="btnRed" data-act="share">${esc(t('shareLink'))}</button>`+(G.players.length>=2?`<button type="button" class="btnRed" style="background:var(--ink);box-shadow:none" data-act="startonline">${esc(t('startNow'))}</button>`:'')+frInviteHTML();
    h+=`<button type="button" class="btnInk" data-act="endsaved" data-m="online">${esc(t('endOnline'))}</button>`;
    return h;
  }
  if(!hasPeer())h+=`<p class="err">${esc(t('onNoLib'))}</p>`;
  h+=`<p>${esc(t('onlineIntro'))}</p>${nameField(nameVal)}`;
  if(!m.joinOnly)h+=`<h3>${esc(t('tTimer'))}</h3>`+seg('tsecon',[[0,t('tOff')],[30,'30 s'],[60,'60 s'],[90,'90 s']],prefs.onlineTimer==null?60:prefs.onlineTimer)+rulesRow()+`<button type="button" class="btnRed" data-act="host">${esc(t('startOnline'))}</button><h3>${esc(t('orJoin'))}</h3>`;
  h+=`<div class="pl"><input id="joinCode" class="linkbox" maxlength="5" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="${esc(t('codeLabel'))}" value="${esc(m.code||'')}" style="font:700 22px var(--f-ui);letter-spacing:.2em;text-transform:uppercase"><button type="button" class="sbtn ink" data-act="join">${esc(t('joinBtn'))}</button></div>`;
  return h;
}

/* ---------- misc ---------- */
function toast(msg,bad){
  const el=$('toast');el.textContent=msg;el.className='toast'+(bad?' bad':'');el.hidden=false;
  clearTimeout(ui.msgT);ui.msgT=setTimeout(()=>{el.hidden=true;},Math.max(3200,1600+String(msg).length*45));
}
async function shareText(text,url){
  try{if(navigator.share){await navigator.share({title:'Yamb Café',text,url});return;}}catch(e){if(e&&e.name==='AbortError')return;}
  const all=url&&!text.includes(url)?text+'\n'+url:text;
  try{await navigator.clipboard.writeText(all);toast(t('copied'));}catch(e){toast(all);}
}
let installEvt=null;
const isStandalone=()=>{try{return matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;}catch(e){return false;}};
const isIOS=()=>/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
function doInstall(){
  if(installEvt){const e=installEvt;installEvt=null;try{e.prompt();}catch(err){openModal('install');}return;}
  openModal('install');
}
function setupMotion(){
  A.motion.stop();
  if(!prefs.shake||!A.motion.supported()||screen!=='game')return;
  A.motion.start(()=>{if(canRoll()){ui.shaking=true;A.rattleStart();cupStart(freeIdx());const g=document.querySelector('.glass');if(g)g.classList.add('shaking');}},()=>{if(ui.shaking){ui.shaking=false;A.rattleStop();doRoll();if(!ui.rolling)cupCancel();}});
}
/* iPhones ask for motion only from a tap (a click or the end of a touch), once per visit; if it was not a tap, ask again at the next one */
async function askMotion(){
  if(ui.motionAsked||!prefs.shake||!A.motion.supported())return;ui.motionAsked=true;
  const r=await A.motion.request();
  if(r==='granted')setupMotion();else if(r==='later')ui.motionAsked=false;
}
function syncPlayers(m){(m.players||[]).forEach((p,i)=>{if(p.kind!=='cpu'){const el=$('pl'+i);if(el)p.name=el.value.trim().slice(0,16);}});return m.players;}
function nextChar(list,from){const used=list.filter(p=>p.kind==='cpu').map(p=>p.char);let i=from?ALL_CHARS.indexOf(from):-1;for(let k=0;k<ALL_CHARS.length;k++){i=(i+1)%ALL_CHARS.length;if(!charLocked(ALL_CHARS[i])&&!used.includes(ALL_CHARS[i])||ALL_CHARS[i]===from)return ALL_CHARS[i];}return ALL_CHARS[(i+1)%ALL_CHARS.length];}

/* ---------- events ---------- */
['touchend','click','keydown'].forEach(ev=>document.addEventListener(ev,()=>{A.unlock();if(ev!=='keydown'&&screen==='game')askMotion();},{capture:true,passive:true}));
document.addEventListener('pointerdown',e=>{
  A.unlock();
  const btn=e.target.closest('button');
  if(btn&&!btn.disabled&&!btn.matches('.die,.cell,.glass,.picker button'))A.press();
  const gl=e.target.closest('.glass[data-act="roll"]');
  if(gl&&canRoll()){
    ui.shaking=true;ui.pressAt=Date.now();A.rattleStart();gl.classList.add('shaking');cupStart(freeIdx());
    try{gl.setPointerCapture(e.pointerId);}catch(err){}
  }
},{passive:true});
document.addEventListener('pointerup',e=>{
  if(!ui.shaking||!ui.pressAt)return;
  const gl=e.target.closest('.glass');ui.pressAt=0;
  ui.shaking=false;A.rattleStop();if(gl)gl.classList.remove('shaking');
  ui.skipClick=true;setTimeout(()=>{ui.skipClick=false;},400);
  doRoll();if(!ui.rolling)cupCancel();
});
document.addEventListener('pointercancel',()=>{if(ui.shaking){ui.shaking=false;ui.pressAt=0;A.rattleStop();cupCancel();}});
const SOFT=new Set(['exit','results','daily','resume','endask','endno','endsaved','pickchar','open','close','editrules','pladd','pladdbot','plrm','plchar',
  'startcpu','startpp','starttable','startonline','startduel','acceptduel','rematch','host','join','setlang','saverules','userules','loadset','preset']);
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]');
  if(ui.emoOpen&&(!el||!['emo','emosend','emomute'].includes(el.dataset.act))){ui.emoOpen=false;if(screen==='game')renderTray();}
  if(!el)return;
  const d=el.dataset;
  if(C&&(el.classList.contains('tile')||el.classList.contains('newsbtn'))){const k=el.classList.contains('newsbtn')?'news':el.classList.contains('tdaily')?'daily':el.classList.contains('tpuzzle')?'puzzle':'stories';C.stats([['tap',k,1]]);}
  if(SOFT.has(d.act)&&!(d.act==='open'&&(d.k==='scan'||d.k==='install'))&&!FX.reduce){
    if(el._soft)return;el._soft=true;
    setTimeout(()=>{el._soft=false;act(el,d);},90);
    return;
  }
  act(el,d);
});
function act(el,d){
  switch(d.act){
    case 'roll':if(ui.skipClick){ui.skipClick=false;break;}doRoll();break;
    case 'hold':toggleHold(+d.i);break;
    case 'pause':doPause();break;
    case 'emo':ui.emoOpen=!ui.emoOpen;renderTray();break;
    case 'emosend':sendEmote(d.e);tally('emo');break;
    case 'emomute':ui.emoMute=!(ui.emoMute||prefs.emotes===false);if(!ui.emoMute&&prefs.emotes===false){prefs.emotes=true;savePrefs();}renderTray();break;
    case 'ready':doReady(G&&G.mode==='online'?mySeat():+d.i);break;
    case 'resumenow':doReady(null,true);break;
    case 'tsecpp':prefs.ppTimer=+d.v;savePrefs();renderModal();break;
    case 'tsecon':prefs.onlineTimer=+d.v;savePrefs();renderModal();break;
    case 'tseclobby':if(G&&G.mode==='online'&&online&&online.host&&G.status==='waiting'){prefs.onlineTimer=+d.v;savePrefs();G.timer=+d.v?{sec:+d.v}:null;saveGame(true);render();}break;
    case 'zoom':{prefs.zoom=ZOOMS[(ZOOMS.indexOf(zoomMode())+1)%ZOOMS.length];savePrefs();render();if(prefs.zoom==='fit')try{window.scrollTo({top:0,behavior:'smooth'});}catch(e){}break;}
    case 'cell':onCell(d.c,d.r);break;
    case 'write':if(ui.sel)writeCore(ui.sel.c,ui.sel.r);break;
    case 'announce':if(ui.sel)doAnnounce(ui.sel.r);break;
    case 'cancel':ui.sel=null;render();break;
    case 'undo':doUndo();break;
    case 'skipaway':if(awayNow()&&!ui.rolling){net.skip.add(G.players[G.current].cid);forceTimeout(true);}break;
    case 'hint':showHint();break;
    case 'view':{
      const p=+d.p;
      /* in the lobby the host taps a computer to swap it for another character */
      if(G.mode==='online'&&online&&online.host&&G.status==='waiting'&&isBot(p)){G.players[p].char=nextChar(G.players,G.players[p].char);A.tap();saveGame();render();break;}
      /* tapping a seat pins its sheet; tapping it again (or your own seat on your own turn) follows the game again */
      ui.peek=ui.peek===p||(p===G.current&&mayAct())?null:p;
      A.tap();render();break;
    }
    case 'peekoff':ui.peek=null;render();break;
    case 'onaddbot':{
      if(!onlineReady()||!online.host||G.status!=='waiting'||G.players.length>=MAX_PLAYERS)break;
      const first=!botSeats().length;
      G.players.push({name:null,kind:'cpu',char:nextChar(G.players),cid:null,sheet:E.newSheet(G.rules)});
      saveGame();render();if(first)toast(t('botSwap'));break;
    }
    case 'onrmbot':{
      if(!onlineReady()||!online.host||G.status!=='waiting')break;
      const b=botSeats().pop();if(b==null)break;
      G.players.splice(b,1);if(Array.isArray(G.stats))G.stats.splice(b,1);
      saveGame();render();break;
    }
    case 'exit':goHome();break;
    case 'results':openModal('result');break;
    case 'tdie':tableDie(+d.i);break;
    case 'tval':tableVal(+d.v);break;
    case 'troll':tableRoll(+d.n);break;
    case 'daily':startDaily();break;
    case 'dailypage':pushBack();openModal('daily',{day:dailyToday().day});break;
    case 'ftshare':if(C)C.stats([['share','stol',1]]);shareText(t('ftShareText',{name:d.name}),ftUrl(d.ref));break;
    case 'dailyp':{if(G&&G.mode==='dailyp'&&G.over)clearSlot('dailyp');startPractice(d.day);break;}
    case 'resume':resumeSaved(d.m);break;
    case 'endask':ui.endAsk=d.m;renderHome();break;
    case 'endno':ui.endAsk=null;renderHome();break;
    case 'endsaved':endSaved(d.m);break;
    case 'pickchar':openModal('cpu',{chars:[d.ch],focus:d.ch});break;
    case 'setchar':{const m=ui.modal,ch=d.ch;if(storyLocked(ch)){m.focus=ch;renderModal();break;}if(charLocked(ch)){pushBack();openModal('plus');break;}m.chars=m.chars||[];const i=m.chars.indexOf(ch);
      if(i>=0){if(m.chars.length>1)m.chars.splice(i,1);}else if(m.chars.length<5)m.chars.push(ch);
      m.focus=m.chars.includes(ch)?ch:m.chars[m.chars.length-1];prefs.char=m.chars[0];prefs.chars=m.chars.slice();savePrefs();renderModal();break;}
    case 'open':{
      const k=d.k;
      if(ui.modal&&ui.modal.kind!==k)pushBack();
      if(k==='pp')openModal('pp',{players:[{kind:'human',name:myName()},{kind:'human',name:''}]});
      else if(k==='table')openModal('table',{players:[{kind:'human',name:myName()}]});
      else if(k==='rules')openModal('rules');
      else if(k==='puzzle'){prefs.seenNew=Object.assign({},prefs.seenNew,{puzzle:1});savePrefs();if(!ui.pzBusy){const tl=document.querySelector('#home .tile.tpuzzle');if(tl)tl.classList.add('busy');startPuzzle();}}
      else if(k==='guided')startGuided();
      else if(k==='camp')openModal('camp',{id:d.id||'ema'});
      else if(k==='stories'){prefs.seenNew=Object.assign({},prefs.seenNew,{camp2:1});savePrefs();openModal('stories');}
      else{
        openModal(k);
        if((k==='records'||k==='account')&&cloud.uid&&(!cloud.state||Date.now()-cloud.state.at>60000))syncCloud();
      }
      break;}
    case 'close':if(ui.backs.length)back();else if(pzLeave())goHome();else closeModal();break;
    case 'pzsheet':closeModal();break;
    case 'editrules':{if(!ui.modal&&screen==='game'&&G&&G.mode==='online')useRules('rulesF');if(ui.modal&&ui.modal.kind!=='rules')pushBack();openModal('rules');break;}
    case 'pladd':{const m=ui.modal;syncPlayers(m);if(m.players.length<6)m.players.push({kind:'human',name:''});renderModal();break;}
    case 'pladdbot':{const m=ui.modal;syncPlayers(m);if(m.players.length<6)m.players.push({kind:'cpu',char:nextChar(m.players)});renderModal();break;}
    case 'plchar':{const m=ui.modal;syncPlayers(m);const p=m.players[+d.i];if(p&&p.kind==='cpu')p.char=nextChar(m.players,p.char);renderModal();break;}
    case 'plrm':{const m=ui.modal;syncPlayers(m);m.players.splice(+d.i,1);renderModal();break;}
    case 'startcpu':{
      takeName();
      let chars=(ui.modal.chars&&ui.modal.chars.length?ui.modal.chars:[prefs.char]).filter(k=>CHARS[k]&&!charLocked(k)).slice(0,5);if(!chars.length)chars=['ema'];prefs.char=chars[0];savePrefs();
      openGame(makeGame('cpu',prefs.rules,[{name:myName()||null,kind:'human'}].concat(chars.map(ch=>({kind:'cpu',char:ch}))),{}));break;}
    case 'startpp':case 'starttable':{const list=syncPlayers(ui.modal),first=list.find(p=>p.kind!=='cpu');if(first&&first.name)prefs.name=first.name;savePrefs();
      {const g=makeGame(d.act==='startpp'?'pp':'table',prefs.rules,list.map(p=>p.kind==='cpu'?{kind:'cpu',char:p.char}:{name:p.name||null}),d.act==='startpp'&&prefs.ppTimer?{timer:{sec:prefs.ppTimer}}:{});startClock(g);openGame(g);}break;}
    case 'startonline':closeModal();startOnlineGame();break;
    case 'duelfmt':ui.modal.fmt=d.v;renderModal();break;
    case 'startduel':{takeName();startDuel((ui.modal.fmt||'quick')==='quick');break;}
    case 'pasteduel':{const v=$('duelCode').value;const mm=v.match(/duel=([A-Za-z0-9_.-]+)/)||[null,v.trim()];const o=readDuel(mm[1]);if(o&&o.i&&o.r!=null)openModal('duelIn',{o});else toast(t('badLink'),true);break;}
    case 'acceptduel':{takeName();acceptDuel(ui.modal.o);break;}
    case 'shareduel':if(C)C.stats([['share','duel',1]]);shareText(G.duel.from?t('duelShareBack',{a:E.total(G.rules,G.players[0].sheet),b:G.duel.from.s}):t('duelShareText',{s:E.total(G.rules,G.players[0].sheet)}),duelLink());break;
    case 'sharedaily':if(C)C.stats([['share','daily',1]]);shareDaily(d.day);break;
    case 'boardtab':ui.boardTab=['a','w','d'].includes(d.v)?d.v:'a';renderModal();break;
    case 'signin':case 'signout':case 'acsave':case 'acdel':case 'acdelno':case 'acdelyes':accountAct(d.act);break;
    case 'plusamt':case 'plusbuy':case 'plusWall':case 'plusShow':plusAct(d);break;
    case 'wallpin':wallPin();break;
    case 'ftmake':case 'ftjoin':case 'ftsit':case 'ftleave':case 'ftleaveyes':case 'ftleaveno':case 'ftinvite':ftAct(d);break;
    case 'ftopen':pushBack();openModal('stol',{id:d.id});break;
    case 'frshare':case 'frrm':case 'frrmno':case 'frrmyes':case 'frcall':case 'fradd':case 'frlink':case 'fryes':case 'frno':case 'frask':frAct(d);break;
    case 'invans':frAnswer(d.v);break;
    case 'corropen':corrOpen(d.id);break;
    case 'corrlist':goHome();openModal('corr');break;
    case 'corrleave':if(ui.modal){ui.modal.leave=d.id;renderModal();}break;
    case 'corrleaveno':if(ui.modal){ui.modal.leave=null;renderModal();}break;
    case 'corrleaveyes':if(ui.modal)ui.modal.leave=null;corrLeave(d.id);break;
    case 'corrpick':{const m=ui.modal;if(!m)break;m.pick=m.pick||[];const i=m.pick.indexOf(d.r);if(i>=0)m.pick.splice(i,1);else if(m.pick.length<CORR_FRIENDS)m.pick.push(d.r);A.tap();renderModal();break;}
    case 'corrstart':{const m=ui.modal;if(m&&m.pick&&m.pick.length)corrNew(m.pick.slice(),prefs.rules);break;}
    case 'frpanel':openModal('frpanel');frSchedule();break;
    case 'frtall':if(ui.modal){ui.modal.tall=!ui.modal.tall;renderModal();}break;
    case 'frpick':if(ui.modal){ui.modal.pick=ui.modal.pick===d.r?null:d.r;ui.modal.pickT=null;renderModal();}break;
    case 'frinv':frInvite(d);break;
    case 'invgo':{const x=(frData()&&frData().invites||[]).find(v=>String(v.id)===String(d.id));if(x)frAnswer(d.v,x);break;}
    case 'who':{const f=d.f||'';pushBack();openModal('who',{p:{name:d.n||'',avatar:d.a||null,plus:f.includes('p'),heart:f.includes('h'),host:f.includes('s'),key:d.c||''}});break;}
    case 'fbkind':case 'fbstar':case 'fbsend':case 'fbagain':fbAct(d);break;
    case 'duelsok':duelsSeen().then(()=>{if(screen==='home')renderHome();});renderHome();break;
    case 'ntdaily':case 'nthour':case 'ntduels':case 'nttest':case 'ntduelask':notifAct(d);break;
    case 'ntaskno':prefs.ntAskNo=true;savePrefs();renderModal();break;
    case 'fttab':ui.ftTab=d.v==='w'?'w':'d';renderModal();break;
    case 'pickava':{
      const v=d.v;if(!ALL_PORTRAITS.includes(v))break;
      if(!okPortrait(v)){pushBack();openModal('plus');break;}
      prefs.avatar=v;prefs.painted=v;savePrefs();A.hold(true);
      const st=acctOn()&&acctState();if(st&&st.profile)st.profile.avatar=v;
      if(st&&cloudLive())C.rpc('save_profile',{p_name:acctName()||myName()||'',p_avatar:v}).then(p=>{const s2=acctState();if(s2&&p)s2.profile=p;saveCloud();acctUI();}).catch(()=>{});
      renderModal();if(screen==='home')renderHome();break;}
    case 'photo':
      if(myPhoto()&&prefs.avatar!=='photo'){prefs.avatar='photo';savePrefs();A.hold(true);renderModal();if(screen==='home')renderHome();}
      else{const fi=$('photoIn');if(fi)fi.click();}
      break;
    case 'rmphoto':
      try{localStorage.removeItem(PHOTO_KEY);}catch(e){}
      if(prefs.avatar==='photo'){prefs.avatar=PORTRAITS.includes(prefs.painted)?prefs.painted:'';savePrefs();}
      renderModal();if(screen==='home')renderHome();break;
    case 'rematch':rematch();break;
    case 'host':hostGame();break;
    case 'statsvis':setStatsVis(d.v);break;
    case 'mmset':mmSet(d.v);break;
    case 'mmwide':mmWide();break;
    case 'lobbysit':lobbySit(d.v==='1');break;
    case 'join':joinGame($('joinCode').value);break;
    case 'share':if(C)C.stats([['share','table',1]]);shareText(G&&G.mode==='online'?t('shareInvite',{name:myName()||t('player',{n:1}),rules:rulesBrief(G.rules).split(' · ')[0],len:lenLine(G.rules)}):t('shareText'),shareUrl());break;
    case 'install':doInstall();break;
    case 'colinfo':toast(colName(d.v)+': '+t('colD.'+d.v));break;
    case 'tipok':prefs.guideSeen=Object.assign({},prefs.guideSeen,{[d.k]:true});savePrefs();renderTray();break;
    case 'guideagain':prefs.guideSeen={};prefs.guideDone=false;savePrefs();closeModal();toast(t('guideOn'));break;
    case 'nudgeyes':prefs.nudged=true;savePrefs();renderHome();doInstall();break;
    case 'guestpick':toast(t('guestPicD'));{const b=$('panel').querySelector('.gbtn,[data-act="signin"]');if(b){try{b.scrollIntoView({behavior:'smooth',block:'center'});b.focus({preventScroll:true});}catch(e){}}}break;
    case 'pzshow':openModal('puzzle');break;
    case 'campplay':startCamp(d.id,+d.ch);break;
    case 'nudgeno':prefs.nudged=true;savePrefs();renderHome();break;
    case 'pref':{const k=d.k;prefs[k]=!prefs[k];savePrefs();applyAudio();if(k==='shake'){ui.motionAsked=false;if(prefs.shake)askMotion();else A.motion.stop();}if(k==='sound'&&prefs.sound)A.tap();renderModal();break;}
    case 'setlang':prefs.lang=d.v;savePrefs();notifRefresh(true);document.documentElement.lang=I.locale(prefs.lang);closeModal();if(screen==='home')renderHome();else render();break;
    case 'preset':{prefs.rules=E.presetRules(d.v);ui.draft=clone(prefs.rules);ui.rulesOwn=false;savePrefs();toast(t('rulesSet',{name:t('p_'+d.v)}));lobbyRules();
      if(ui.backs.length)back();else if(screen==='game')closeModal();else{renderModal();if(screen==='home')renderHome();}break;}
    case 'rulesown':ui.rulesOwn=!(ui.rulesOwn||!Object.keys(E.PRESETS).some(k=>E.sameRules(prefs.rules,E.presetRules(k))));renderModal();break;
    case 'togcol':{const c=d.v,cols=ui.draft.cols.slice();const i=cols.indexOf(c);if(i>=0){if(cols.length>1)cols.splice(i,1);}else cols.push(c);ui.draft.cols=cols;renderModal();break;}
    case 'maint':toast(t('mtD'));break;
    case 'togrow':{const off=(ui.draft.off||[]).filter(r=>r!==d.v);if(off.length===(ui.draft.off||[]).length)off.push(d.v);if(off.length>=LOWER.length){toast(t('rowsOne'),true);break;}ui.draft.off=off;renderModal();break;}
    case 'rdice':ui.draft.dice=+d.v;renderModal();break;
    case 'rkenta':ui.draft.kenta=d.v;renderModal();break;
    case 'rmid':ui.draft.mid=d.v;renderModal();break;
    case 'step':{const k=d.k;ui.draft[k]=Math.max(0,(ui.draft[k]||0)+(+d.d));renderModal();break;}
    case 'saverules':prefs.rules=E.normRules(ui.draft);ui.rulesOwn=false;savePrefs();toast(t('rulesSaved'));lobbyRules();if(ui.backs.length)back();else{closeModal();if(screen==='home')renderHome();}break;
    case 'sharerules':if(C)C.stats([['share','rules',1]]);shareText(t('rulesShareText',{r:rulesBrief(ui.draft)}),baseUrl()+'?rules='+rulesCode(ui.draft));break;
    case 'saveset':{const nm=($('setName').value||'').trim().slice(0,24);if(!nm){toast(t('setName'),true);break;}prefs.sets=(prefs.sets||[]).filter(s=>s.name!==nm);prefs.sets.unshift({name:myName()||null,rules:E.normRules(ui.draft)});prefs.sets=prefs.sets.slice(0,10);savePrefs();renderModal();break;}
    case 'loadset':{const s=prefs.sets[+d.i];if(s){ui.draft=E.normRules(s.rules);renderModal();}break;}
    case 'delset':prefs.sets.splice(+d.i,1);savePrefs();renderModal();break;
    case 'userules':prefs.rules=E.normRules(ui.modal.rules);prefs.rulesCpu=prefs.rulesF=E.normRules(ui.modal.rules);savePrefs();toast(t('rulesSaved'));closeModal();renderHome();break;
    case 'scannow':{
      const v=$('scanV'),c=$('scanC');if(!v||!v.videoWidth){toast(t('scanNoCam'),true);break;}
      const img=SC.capture(v,c),res=SC.detect(img);
      const nd=G?G.rules.dice:5;
      ui.modal.found=res.values.slice(0,nd);ui.modal.msg=res.values.length?(res.values.length===nd?'':t('scanCount',{n:res.values.length,m:nd})):t('scanNone');
      const f=$('scanFound');if(f)f.innerHTML=ui.modal.found.map(mdie).join('');const mg=$('scanMsg');if(mg)mg.textContent=ui.modal.msg;
      const P=$('panel'),row=P.querySelector('.btnRow');if(row&&ui.modal.found.length&&!row.querySelector('[data-act=scanuse]'))row.insertAdjacentHTML('beforeend',`<button type="button" class="btnRed" style="background:var(--ink);box-shadow:none" data-act="scanuse">${esc(t('scanUse'))}</button>`);
      break;}
    case 'scanuse':{
      if(G&&G.mode==='table'&&ui.modal.found){const f=ui.modal.found;G.turn.dice=G.turn.dice.map((v,i)=>f[i]||v);ui.pick=G.turn.dice.findIndex(x=>x===0);saveGame();}
      closeModal();render();break;}
  }
}
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&ui.modal){if(ui.backs.length)back();else closeModal();return;}
  if(screen!=='game'||ui.modal||e.ctrlKey||e.metaKey||e.altKey||/INPUT|TEXTAREA|SELECT/.test((e.target&&e.target.tagName)||''))return;
  const press=sel=>{const b=document.querySelector(sel);if(b&&!b.disabled){e.preventDefault();b.click();return true;}return false;};
  if(e.key===' '||e.key==='r'||e.key==='R')press('#tray [data-act=roll]');
  else if(/^[1-6]$/.test(e.key))press(`#tray [data-act=hold][data-i="${+e.key-1}"]`);
  else if(e.key==='Enter')press('#tray [data-act=write]')||press('#tray [data-act=announce]');
  else if(e.key==='Escape')press('#tray [data-act=cancel]');
});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;});
window.addEventListener('appinstalled',()=>{if(window.JambCloud)window.JambCloud.event('install');});
/* Back from the background (the code shared in another app, the screen locked): phones close or freeze the line to the
   server meanwhile, and a frozen one can still look open. After more than 15 s away, or with the line down, the game
   joins again on a new line; the phones then swap the game, so nothing that happened meanwhile is lost. */
function relayBack(why){
  if(!G||G.mode!=='online'||!online||!hasPeer()||document.visibilityState!=='visible')return;
  const away=net.hidAt?Date.now()-net.hidAt:0;net.hidAt=0;
  if(!net.ch||!net.joined||away>15000||why==='net')relayJoin(true);
}
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='hidden'){net.hidAt=Date.now();net.bgAt=net.hidAt;trackMe();return;}
  net.bgAt=Date.now();trackMe();relayBack('vis');
});
window.addEventListener('pageshow',e=>{if(e.persisted){net.hidAt=net.hidAt||1;relayBack('show');}});
window.addEventListener('online',()=>{if(!net.joined)relayBack('net');});
window.addEventListener('resize',()=>{const tr=$('tray');if(tr&&!tr.hidden)document.documentElement.style.setProperty('--tray-h',tr.offsetHeight+'px');});

/* ---------- account: Google sign-in, records that follow the player, Daily Yamb high scores ----------
   None of this is needed to play. Signed out, or with no connection, everything stays on this device as before.
   Signed in: each finished game goes into an outbox and up to the account; what this device had before its first
   sign-in goes up once, as it was; and a finished Daily Yamb is sent as a list of moves, which the database plays
   again with that day's dice. The score on the high scores is the one the database counted. */
const C=window.JambCloud||null;
const CKEY='jamb4-cloud';
let cloud=Object.assign({uid:null,me:null,outbox:[],snap:null,carriedBy:null,state:null},jget(CKEY,{}));
if(!Array.isArray(cloud.outbox))cloud.outbox=[];
const boards={};
let syncing=false,syncAgain=false,sendingDaily=false;
function saveCloud(){store.set(CKEY,JSON.stringify(cloud));}
const acctOn=()=>!!cloud.uid;
const cloudLive=()=>!!(C&&C.user&&C.user.id===cloud.uid);
const acctState=()=>cloud.uid&&cloud.state&&cloud.state.u===cloud.uid&&cloud.state.d?cloud.state.d:null;
/* Signed in, the account's name is the player's name everywhere, so the setup sheets don't ask for it.
   Pass and play still asks for every name, with the first one filled in. */
function myName(){return (acctOn()&&acctName())||prefs.name||'';}
function nameField(v){
  if(acctOn()&&acctName())return `<p class="fine asname">${esc(t('playingAs',{name:acctName()}))}</p>`;
  return `<label class="field"><span>${esc(t('yourName'))}</span><input id="fName" maxlength="16" autocomplete="off" value="${v}"></label>`;
}
function takeName(){const f=$('fName');if(f){prefs.name=f.value.trim().slice(0,16)||null;savePrefs();}}
/* Your portrait: one of the twelve painted regulars (art/regulars), kept on the device and, signed in, on the account. */
const PORTRAITS=['r01','r02','r03','r04','r05','r06','r07','r08','r09','r10','r11','r12'];
const PLUS_PORTRAITS=['p01','p02','p03','p04','p05','p06','p07','p08','p09','p10','p11','p12'];
const ALL_PORTRAITS=PORTRAITS.concat(PLUS_PORTRAITS);
/* every portrait is everyone's while Plus is off; with Plus on, the Plus ones only while you have it */
const okPortrait=id=>PORTRAITS.includes(id)||(PLUS_PORTRAITS.includes(id)&&(!PLUS_ON||hasPlus()));
/* Your own photo stays on this device (a 256px square in localStorage): you see it wherever you appear, while other
   players see the painted portrait you picked, so nobody's picture reaches the public high scores unchecked. */
const PHOTO_KEY='jamb4-photo';
function myPhoto(){try{return localStorage.getItem(PHOTO_KEY)||'';}catch(e){return '';}}
const portraitSrc=id=>id==='photo'?myPhoto():id===GUEST?'art/guest.svg':ALL_PORTRAITS.includes(id)?`art/${id[0]==='p'?'plus':'regulars'}/${id.slice(1)}.webp`:'';
/* 13 Dec: nobody is a letter in a circle. v14: a guest who isn't signed in sits as the guest's chair (a sketch) until they
   sign in and pick a portrait; someone signed in who never picked one gets one of the twelve regulars at random. */
const GUEST='guest';
/* v14.2: anyone shown without a picture of their own (never picked one, or an old account) sits as the guest's chair */
const faceOf=id=>portraitSrc(id)?id:GUEST;
function dfltPortrait(){if(!acctOn())return GUEST;if(!PORTRAITS.includes(prefs.dflt)){prefs.dflt=PORTRAITS[Math.floor(Math.random()*PORTRAITS.length)];savePrefs();}return prefs.dflt;}
function publicPortrait(){const d=acctOn()&&acctState(),a=d&&d.profile&&d.profile.avatar;return okPortrait(a)?a:(okPortrait(prefs.painted)?prefs.painted:(okPortrait(prefs.avatar)?prefs.avatar:dfltPortrait()));}
function myPortrait(){return prefs.avatar==='photo'&&myPhoto()?'photo':publicPortrait();}
function loadImg(f){return new Promise((res,rej)=>{const u=URL.createObjectURL(f),im=new Image();im.onload=()=>{URL.revokeObjectURL(u);res(im);};im.onerror=e=>{URL.revokeObjectURL(u);rej(e);};im.src=u;});}
async function takePhoto(f){
  if(!f)return;
  try{
    const im=await loadImg(f),w=im.naturalWidth,h=im.naturalHeight,s=Math.min(w,h);
    const c=document.createElement('canvas');c.width=c.height=256;
    /* the middle square, a little above centre on a tall picture, where faces usually are */
    c.getContext('2d').drawImage(im,(w-s)/2,Math.max(0,(h-s)*0.35),s,s,0,0,256,256);
    localStorage.setItem(PHOTO_KEY,c.toDataURL('image/jpeg',0.86));
    prefs.avatar='photo';savePrefs();A.hold(true);
    renderModal();if(screen==='home')renderHome();
  }catch(e){toast(t('photoFail'),true);}
}
document.addEventListener('change',e=>{const el=e.target;if(el&&el.id==='photoIn'){takePhoto(el.files&&el.files[0]);el.value='';}});
function portraitHTML(id,name,cls){
  /* in a taped print a painted regular is shown whole, head to shoulders (art/regulars/full) */
  const src=cls&&/\bfull\b/.test(cls)&&ALL_PORTRAITS.includes(id)?`art/${id[0]==='p'?'plus':'regulars'}/full/${id.slice(1)}.webp`:portraitSrc(id);
  return `<span class="ptr${cls?' '+cls:''}" aria-hidden="true">${src?`<img src="${src}" alt="" decoding="async">`:`<b>${esc(String(name||'?').slice(0,1).toUpperCase())}</b>`}</span>`;
}
function acctName(){const d=acctState();return (d&&d.profile&&d.profile.name)||(cloud.me&&cloud.me.name)||'';}
const rulesOfKey=k=>k==='classic'?E.normRules({}):(E.decodeRules(k)||E.normRules({}));
function statsSnapshot(){
  return{played:stats.played||0,wins:stats.wins||0,best:stats.best||0,maxStreak:Math.max(stats.daily.maxStreak||0,stats.daily.streak||0),
    records:Object.values(stats.records||{}).map(r=>({mode:r.mode,rk:rulesKey(r.rules),games:r.games||0,wins:r.wins||0,sum:r.sum||0,best:r.best?r.best.s:null,name:r.best?r.best.name:null,day:r.best?r.best.day:null}))};
}
/* the signed-in player's records: what each device carried over, the games saved since, and the ones still waiting to go up */
function acctView(){
  const d=acctState();if(!d)return null;
  const recs={};let played=0,wins=0,best=0,maxStreak=0;
  const add=(mode,rk,games,w,sum,b,nm,day)=>{
    if(!mode||!rk)return;
    const k=mode+'|'+rk,r=recs[k]||(recs[k]={mode,rk,games:0,wins:0,sum:0,best:null});
    r.games+=+games||0;r.wins+=+w||0;r.sum+=+sum||0;
    if(b!=null&&(!r.best||+b>r.best.s))r.best={s:+b,name:nm||acctName()||t('youName'),day:day||null};
  };
  (Array.isArray(d.carried)?d.carried:[]).forEach(c=>{
    if(!c)return;
    played+=+c.played||0;wins+=+c.wins||0;best=Math.max(best,+c.best||0);maxStreak=Math.max(maxStreak,+c.maxStreak||0);
    (Array.isArray(c.records)?c.records:[]).forEach(r=>add(r.mode,r.rk,r.games,r.wins,r.sum,r.best,r.name,r.day));
  });
  (Array.isArray(d.records)?d.records:[]).forEach(r=>add(r.mode,r.rules,r.games,r.wins,r.sum,r.best,r.best_name,r.best_day));
  const tt=d.totals||{};played+=+tt.games||0;wins+=+tt.wins||0;best=Math.max(best,+tt.best||0);
  cloud.outbox.forEach(x=>{
    if(x.u!==cloud.uid)return;
    played++;if(x.won&&x.mine&&x.players>1)wins++;if(x.mine)best=Math.max(best,x.score);
    add(x.mode,x.rules,1,x.won?1:0,x.score,x.score,x.name,x.day);
  });
  return{played,wins,best,maxStreak,recs:Object.values(recs).map(r=>({mode:r.mode,rules:rulesOfKey(r.rk),games:r.games,wins:r.wins,sum:r.sum,best:r.best}))};
}
function acctUI(){
  if(ui.modal&&['account','settings','records','daily','result','plus','wall','cpu','stoli','stol','stolIn','dar','dvoboji','obavijesti','duel','prijatelji','prIn'].includes(ui.modal.kind)){
    const f=document.activeElement;if(!(ui.modal.kind==='account'&&f&&f.id==='acName'))renderModal();
  }
  if(screen==='home')renderHome();
}
function queueResult(g,seat,score,won,humans){
  if(!cloud.uid||!g.id)return;
  const shared=(g.mode==='pp'||g.mode==='table')&&humans.length>1;      /* several people on one device: a record, but not "mine" */
  cloud.outbox.push({u:cloud.uid,id:g.id,mode:g.mode,rules:rulesKey(g.rules),score,won:!!won,mine:!shared,players:g.players.length,
    name:isYou(g,seat)?null:String(pname(g,seat)||'').slice(0,16),at:Date.now(),day:E.localDay(new Date())});
  while(cloud.outbox.length>400)cloud.outbox.shift();
  saveCloud();syncCloud();
}
async function syncCloud(fresh){
  if(!cloudLive())return;
  if(syncing){syncAgain=true;return;}
  syncing=true;
  const me=cloud.uid,hello=()=>{if(fresh)toast(t('acHello',{name:acctName()||String(C.user&&C.user.name||'').split(/\s+/)[0]||t('playerAnon')}));};
  try{
    const mine=cloud.outbox.filter(x=>x.u===me).slice(0,300);
    const snap=cloud.snap&&cloud.snap.u===me?cloud.snap.stats:null;
    const d=await C.rpc('sync_up',{p_device:prefs.cid,p_carried:snap,p_results:mine.map(x=>({id:x.id,mode:x.mode,rules:x.rules,score:x.score,won:x.won,mine:x.mine,players:x.players,name:x.name,at:x.at,day:x.day}))});
    if(cloud.uid!==me)return;
    const ids=new Set(mine.map(x=>x.id));
    cloud.outbox=cloud.outbox.filter(x=>!(x.u===me&&ids.has(x.id)));
    if(snap)cloud.snap=null;
    cloud.state={u:me,at:Date.now(),d};
    if(d&&d.profile&&!d.profile.name){
      /* first sign-in: the name already used in games, or the first name from Google; it can be changed in Account */
      const nm=String(prefs.name||String(C.user&&C.user.name||'').split(/\s+/)[0]||'').trim().slice(0,16);
      if(nm){try{d.profile=await C.rpc('save_profile',{p_name:nm,p_avatar:publicPortrait()||null});}catch(e){}}
    }
    if(cloud.uid!==me)return;
    if(cloud.me)cloud.me.name=(d&&d.profile&&d.profile.name)||'';
    saveCloud();
    importDailies(d&&d.dailies);
    syncExtras(d&&d.extras);
    hello();
    await sendDailies();
    acctUI();
  }catch(e){hello();}
  finally{syncing=false;if(syncAgain){syncAgain=false;syncCloud();}}
}
/* a Daily finished on another device shows as done here too, rebuilt from its moves */
/* v14.1: stamps, first wins, stories and puzzle answers follow the account. Phone and account are merged (the earliest
   day for a stamp or a first win, the furthest chapter of a story) and the result goes back up when it differs. */
function extrasOf(){return{st:stats.stamps||{},bt:stats.beat||{},cp:stats.camp||{},pz:stats.puzzle||{}};}
function mergeExtras(r){
  r=r&&typeof r==='object'?r:{};
  const day=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v);
  const minDay=(a,b,ok)=>{const o=Object.assign({},a);if(b&&typeof b==='object')for(const k in b){if(!ok(k)||!day(b[k]))continue;if(!o[k]||b[k]<o[k])o[k]=b[k];}return o;};
  stats.stamps=minDay(stats.stamps,r.st,k=>STAMPS.includes(k));
  stats.beat=minDay(stats.beat,r.bt,k=>!!CHARS[k]);
  const cp=Object.assign({},stats.camp),sc=x=>x&&typeof x==='object'?(x.done?1e6:0)+(+x.ch||0)*100+(+x.w||0):-1;
  if(r.cp&&typeof r.cp==='object')for(const id in r.cp){
    const b=r.cp[id],c=CAMPS[id];if(!c||sc(b)<=sc(cp[id]))continue;
    cp[id]={ch:Math.max(0,Math.min(c.ch.length-1,+b.ch||0)),w:Math.max(0,+b.w||0),done:day(b.done)?b.done:null,lost:b.lost?1:0};
  }
  stats.camp=cp;
  const pz=Object.assign({},stats.puzzle);
  if(r.pz&&typeof r.pz==='object')for(const w in r.pz){const x=r.pz[w];if(!pz[w]&&day(w)&&x&&typeof x==='object'&&E.ROWS.includes(x.r)&&E.COLS[x.c])pz[w]=x;}
  const ks=Object.keys(pz).sort();while(ks.length>8)delete pz[ks.shift()];
  stats.puzzle=pz;
  saveStats();
}
function syncExtras(r){
  const was=JSON.stringify(r||{});
  mergeExtras(r);
  backfillStamps();saveStats();
  const now=extrasOf();
  if(cloudLive()&&JSON.stringify(now)!==was)Promise.resolve(C.rpc('save_extras',{p:now})).catch(()=>{});
}
function importDailies(list){
  if(!Array.isArray(list))return;
  const rules=dailyRules(),today=E.localDay(),oldest=E.localDay(new Date(Date.now()-55*864e5));let changed=false;
  list.forEach(x=>{
    if(!x||typeof x.day!=='string'||x.day<oldest)return;
    const have=stats.daily.results[x.day];
    if(have&&have.done)return;
    const seed=keepSeed(x.day,x.seed)||seedOf(x.day)||'daily:'+x.day;
    const rp=E.replayMoves(rules,seed,x.moves);if(!rp)return;
    stats.daily.results[x.day]={done:true,score:rp.total,n:E.dailyNumber(x.day),grid:qualityGrid(rules,rp.sheet),prof:null,moves:x.moves,sent:cloud.uid};
    changed=true;
    if(x.day===today){
      const g=loadSlot('daily');
      if(g&&g.daily&&g.daily.day===today&&!(G&&G.mode==='daily'&&screen==='game'))clearSlot('daily');
      profPlay(seed,rules,sc=>{const r=stats.daily.results[today];if(r){r.prof=sc;saveStats();}acctUI();});
    }
  });
  if(!changed)return;
  const days=Object.keys(stats.daily.results).filter(k=>stats.daily.results[k].done).sort(),last=days[days.length-1];
  let n=1;
  for(let i=days.length-1;i>0;i--){if(Math.round((new Date(days[i]+'T12:00:00')-new Date(days[i-1]+'T12:00:00'))/864e5)===1)n++;else break;}
  stats.daily.streak=Math.max(n,last===stats.daily.last?(stats.daily.streak||0):0);stats.daily.last=last;
  stats.daily.maxStreak=Math.max(stats.daily.maxStreak||0,stats.daily.streak);
  const all=Object.keys(stats.daily.results).sort();while(all.length>60)delete stats.daily.results[all.shift()];
  saveStats();
}
/* the player's turns in a finished Daily, read from the game's log: [row, kept before the 2nd roll, kept before the 3rd] */
function dailyMoves(g){
  const out=[];let kept=[];
  for(const ev of g.log||[]){
    if(ev.p!==0)continue;
    if(ev.k==='roll'){if(ev.turn.roll>=1)kept.push(ev.turn.held.reduce((a,h,i)=>a|(h?1<<i:0),0));else kept=[];}
    else if(ev.k==='write'){out.push([ROWS.indexOf(ev.r)].concat(kept));kept=[];}
  }
  return out;
}
async function sendDailies(){
  if(!cloudLive()||sendingDaily)return;
  sendingDaily=true;
  try{
    const me=cloud.uid;
    for(const day of [E.localDay(new Date(Date.now()-864e5)),E.localDay()]){
      const r=stats.daily.results[day];
      if(!r||!r.done||!Array.isArray(r.moves)||r.sent||r.bad)continue;
      try{
        /* the new seed goes with the new form, so the server knows these moves were played on the secret dice */
        const b=await C.rpc('submit_daily',{p_day:day,p_moves:r.seed&&r.seed!=='daily:'+day?{v:2,moves:r.moves}:r.moves});
        if(cloud.uid!==me)return;
        r.sent=me;saveStats();boards['d'+day]={at:Date.now(),data:b,err:false};delete boards['w'+day];delete boards['a'+day];ftForget();frAfterDaily(day);
        /* a game just finished that takes the day's top place from someone else: the till rings */
        const top=b&&b.top||[];
        if(day===E.localDay()&&Date.now()-(r.at||0)<120000&&b.me&&b.me.rank===1&&top.length>1&&r.score>top[1].score)A.cash();
      }catch(e){if(/YC_(MOVES|DAY)/.test(String(e&&e.message))){r.bad=true;saveStats();}}
    }
  }finally{sendingDaily=false;}
}
async function loadBoard(kind,day,force){
  if(!C||!C.available())return;
  const k=kind+day,b=boards[k];
  if(b&&b.loading)return;
  if(b&&!force&&Date.now()-b.at<(b.err?20000:90000))return;
  boards[k]={at:b?b.at:0,data:b?b.data:null,err:false,loading:true};
  try{const data=kind==='a'?await C.rpc('alltime_board',{}):await C.rpc(kind==='w'?'week_board':'daily_board',{p_day:day});boards[k]={at:Date.now(),data,err:false};}
  catch(e){boards[k]={at:Date.now(),data:b?b.data:null,err:true};}
  if(ui.modal&&(ui.modal.kind==='daily'||ui.modal.kind==='result'))renderModal();
  else if(screen==='home'&&!ui.modal)renderHome();
}
const GLOGO='<svg viewBox="0 0 18 18" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"/><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"/><path fill="#FBBC05" d="M3.97 10.72A5.4 5.4 0 0 1 3.68 9c0-.6.1-1.18.29-1.72V4.95H.96A9 9 0 0 0 0 9c0 1.45.35 2.83.96 4.05l3.01-2.33z"/><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"/></svg>';
const gbtn=()=>`<button type="button" class="gbtn" data-act="signin"${C&&C.available()?'':' disabled'}>${GLOGO}<span>${esc(t('acGoogle'))}</span></button>`;
/* the day's and the week's high scores, shown with the Daily's receipt */
function boardHTML(day){
  /* v15.11: all time first (each player's best single Daily, with its day), so a small café's table never looks empty */
  /* until the database has the all-time table (schema not pasted yet), today's table opens instead */
  const aErr=boards['a'+day]&&boards['a'+day].err&&!boards['a'+day].data;
  const tab=['d','w'].includes(ui.boardTab)?ui.boardTab:(aErr&&ui.boardTab!=='a'?'d':'a'),r=stats.daily.results[day];
  let h=`<h3>${esc(t('board'))}</h3>`+seg('boardtab',[['a',t('boardAll')],['d',t('boardToday')],['w',t('boardWeek')]],tab);
  if(!C||!C.available())return h+`<p class="fine bnote">${esc(t('boardOff'))}</p>`;
  loadBoard(tab,day);
  const b=boards[tab+day],d=b&&b.data;
  if(!d)h+=`<p class="fine bnote">${esc(b&&b.err?t('boardOff'):t('boardWait'))}</p>`;
  else if(!d.top||!d.top.length)h+=`<p class="fine bnote">${esc(t('boardNone'))}</p>`;
  else{
    const rows=d.top.slice(0,10),mine=d.top.find(x=>x.me);if(mine&&!rows.includes(mine))rows.push(mine);
    h+=`<table class="scores board">${rows.map(x=>`<tr${x.me?' class="me"':''}><td class="rk">${x.rank}.</td><td>${whoBtn(x)}${tab==='w'?` <small>${esc(t('boardDays',{n:x.days}))}</small>`:tab==='a'&&x.day?` <small>${esc(dateLabel(x.day))}</small>`:''}</td><td class="n">${fmt(x.score)}</td></tr>`).join('')}</table>
      <p class="fine bnote">${esc(t('boardCount',{n:d.count}))}${d.me&&!rows.some(x=>x.me)?' · '+esc(t('boardPlace',{r:d.me.rank,n:d.count})):''}</p>`;
  }
  if(!acctOn())h+=`<p class="fine bnote">${esc(t('boardSignIn'))}</p>`+gbtn();
  else if(r&&r.done&&!r.sent&&!r.bad&&Array.isArray(r.moves))h+=`<p class="fine bnote">${esc(t('boardPending'))}</p>`;
  else if(tab==='d'&&d&&d.me&&r&&r.done&&d.me.score!==r.score)h+=`<p class="fine bnote">${esc(t('boardFirst',{s:fmt(d.me.score)}))}</p>`;
  return h;
}
function portraitPicker(){
  const cur=myPortrait(),ph=myPhoto();
  const list=ALL_PORTRAITS;
  /* v14: signed out, the portraits are shown but picking one asks for a sign-in first (a portrait picked earlier stays) */
  if(!acctOn()&&C&&C.available())return `<h3>${esc(t('pickPortrait'))}</h3><p class="fine">${esc(t('guestPicD'))}</p><div class="ppick guestoff">${list.filter(okPortrait).map(id=>`<button type="button" data-act="guestpick" aria-pressed="${cur===id}" aria-label="${esc(t('guestPicD'))}"><img src="${portraitSrc(id)}" alt="" decoding="async" loading="lazy"></button>`).join('')}</div>`;
  return `<h3>${esc(t('pickPortrait'))}</h3><div class="ppick">${list.map(id=>{const lk=!okPortrait(id);return `<button type="button" data-act="pickava" data-v="${id}" aria-pressed="${cur===id}"${lk?' class="locked"':''} aria-label="${esc(t('pickPortrait'))} ${+id.slice(1)}${lk?' · Plus':''}"><img src="${portraitSrc(id)}" alt="" decoding="async" loading="lazy">${lk?'<i class="pmark xs" aria-hidden="true">Plus</i>':''}</button>`;}).join('')}
    <button type="button" class="phototile" data-act="photo" aria-pressed="${cur==='photo'}" aria-label="${esc(t('usePhoto'))}">${ph?`<img src="${ph}" alt="">`:CAMERA}</button></div>
    <input type="file" id="photoIn" accept="image/*" hidden>
    ${ph?`<p class="fine rmphoto"><button type="button" class="lnk" data-act="rmphoto">${esc(t('removePhoto'))}</button></p>`:''}`;
}
const CAMERA='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.6"/></svg>';
function profileTop(name){return `<div class="proftop"><span class="print big">${portraitHTML(myPortrait(),name,'full')}${pinOnPrint(myPin())}${plusOnPrint(hasPlus())}</span>${myHost()?plaque():''}<b>${esc(name)}</b></div>`;}
/* ---------- friends' tables (Stol prijatelja) and Šef sale ----------
   A private Daily league: friends at one table play the same Daily and see who got furthest today and this week.
   Everyone at a table has an invite code of their own (yambcafe.com/?stol=CODE). Bringing three friends who keep
   playing, three games a week for three weeks in a row, earns the Šef sale badge: a brass plaque under the portrait.
   Plus is never given for inviting. Gift links (?dar=CODE) put Plus on a tester's account. */
const FT_MAX=5;
function ftForget(){delete boards.ft;Object.keys(boards).forEach(k=>{if(k.startsWith('ftb:'))delete boards[k];});}
function ftRedraw(){if(ui.modal&&['stoli','stol','daily','result'].includes(ui.modal.kind))renderModal();}
async function loadFT(force){
  if(!C||!C.available()||!acctOn())return;
  const b=boards.ft;
  if(b&&b.loading)return;
  if(b&&!force&&Date.now()-b.at<(b.err?20000:60000))return;
  boards.ft={at:b?b.at:0,data:b?b.data:null,loading:true};
  try{boards.ft={at:Date.now(),data:await C.rpc('my_friend_tables',{p_day:dailyToday().day})};}
  catch(e){boards.ft={at:Date.now(),data:b?b.data:null,err:true};}
  ftRedraw();
}
async function loadFTB(id,day,force){
  if(!C||!C.available()||!acctOn())return;
  const k='ftb:'+id+day,b=boards[k];
  if(b&&b.loading)return;
  if(b&&!force&&Date.now()-b.at<(b.err?20000:60000))return;
  boards[k]={at:b?b.at:0,data:b?b.data:null,loading:true};
  try{boards[k]={at:Date.now(),data:await C.rpc('friend_table_board',{p_table:id,p_day:day})};}
  catch(e){boards[k]={at:Date.now(),data:b?b.data:null,err:true,gone:/YC_NOTABLE/.test(String(e&&e.message||e))};}
  ftRedraw();
}
const ftUrl=ref=>location.origin+'/s/?stol='+ref;
const ftErr=e=>{const s=String(e&&e.message||e);return /YC_TOOMANY/.test(s)?t('ftTooMany'):/YC_FULL/.test(s)?t('ftFull'):/YC_NOTABLE/.test(s)?t('ftBadCode'):/YC_NAME/.test(s)?t('ftNeedName'):t('acNoNet');};
const ftStanding=x=>x.mine!=null&&x.place?t('ftPlace',{r:x.place,n:x.played}):t('ftPlayedN',{n:x.played});
/* the list of your tables: open one, set a new one, sit down with a code; and how far you are from Šef sale */
function ftListHTML(m){
  let h=head(t('ftTitle'))+`<p class="fine">${esc(t('ftIntro'))}</p>`;
  if(!C||!C.available())return h+`<p class="fine">${esc(t('boardOff'))}</p>`;
  if(!acctOn())return h+`<p class="fine">${esc(t('ftSignIn'))}</p>`+gbtn();
  loadFT();
  const d=boards.ft&&boards.ft.data;
  if(!d)return h+`<p class="fine">${esc(boards.ft&&boards.ft.err?t('boardOff'):t('boardWait'))}</p>`;
  if(d.tables.length)h+=`<nav class="mlines ftlist">${d.tables.map(x=>`<button type="button" class="mline" data-act="ftopen" data-id="${esc(x.id)}"><span class="ml1"><span class="mt">${esc(x.name)}</span><span class="dots" aria-hidden="true"></span><span class="pr">${ICON.chev}</span></span><span class="md">${esc(t('ftSeats',{n:x.seats}))} · ${esc(ftStanding(x))}</span></button>`).join('')}</nav>`;
  else h+=`<p class="fine ftnone">${esc(t('ftNone'))}</p>`;
  if(d.tables.length<FT_MAX)h+=`<h3>${esc(t('ftNew'))}</h3><label class="field"><span>${esc(t('ftNameLabel'))}</span><input id="ftName" maxlength="24" autocomplete="off" autocapitalize="sentences" placeholder="${esc(t('ftNamePh'))}" value="${esc(m.ftName||'')}"></label>
    <button type="button" class="btnRed" data-act="ftmake"${m.busy?' disabled':''}>${esc(t('ftMake'))}</button>`;
  h+=`<h3>${esc(t('ftJoinLabel'))}</h3><div class="ftjoin"><input id="ftCode" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="K7M2QX" value="${esc(m.ftCode||'')}" aria-label="${esc(t('ftJoinLabel'))}"><button type="button" class="btnInk" data-act="ftjoin"${m.busy?' disabled':''}>${esc(t('ftJoin'))}</button></div>`;
  return h+hostHTML(d.host);
}
/* Šef sale: the friends you brought and their weeks in a row (three dots each) */
function hostHTML(hp){
  if(!hp)return '';
  let h=`<div class="slip hostcard">${plaque()}`;
  if(hp.badge)return h+`<p>${esc(t('hostHave'))}</p></div>`;
  h+=`<div class="h333" role="img" aria-label="${esc(t('whoHost'))}">${['host3a','host3b','host3c'].map(k=>`<span><b>3</b><small>${esc(t(k))}</small></span>`).join('')}</div><p class="hgoal">${esc(t('hostGoal'))}</p>`;
  if(hp.friends&&hp.friends.length)h+=`<ul class="hostfr">${hp.friends.map(f=>`<li><span>${esc(f.name||t('playerAnon'))}</span><span class="wk" role="img" aria-label="${esc(t('hostWeeks',{w:f.weeks}))}">${[0,1,2].map(i=>`<i${i<f.weeks?' class="on"':''}></i>`).join('')}</span></li>`).join('')}</ul>
    <p class="fine">${esc(t('hostCount',{n:hp.friends.filter(f=>f.weeks>=3).length}))}</p>`;
  else h+=`<p class="fine">${esc(t('hostNoOne'))}</p>`;
  return h+`</div>`;
}
/* one table: today's Daily or the week, everyone at it, an invite to share, and a way to get up */
function ftTableHTML(m){
  const day=dailyToday().day,k='ftb:'+m.id+day;
  if(!acctOn())return head(t('ftTitle'))+`<p class="fine">${esc(t('ftSignIn'))}</p>`+gbtn();
  loadFTB(m.id,day);
  const b=boards[k],d=b&&b.data;
  let h=head(d?d.name:t('ftTitle'));
  if(b&&b.gone)return h+`<p class="fine">${esc(t('ftGone'))}</p>`;
  if(!d)return h+`<p class="fine">${esc(b&&b.err?t('boardOff'):t('boardWait'))}</p>`;
  const tab=ui.ftTab==='w'?'w':'d',r=stats.daily.results[day];
  h+=seg('fttab',[['d',t('boardToday')],['w',t('boardWeek')]],tab);
  const rows=d.seats.slice();if(tab==='w')rows.sort((a,b)=>(b.week||0)-(a.week||0));
  let rank=0,prev=null;
  h+=`<table class="scores board ftboard">${rows.map((x,i)=>{
    const v=tab==='w'?x.week:x.today;if(v!=null&&v!==prev){rank=i+1;prev=v;}
    return `<tr${x.me?' class="me"':''}><td class="rk">${v!=null?rank+'.':''}</td><td>${whoBtn(x,x.host?plaque(true):'')}${tab==='w'&&x.days?` <small>${esc(t('boardDays',{n:x.days}))}</small>`:''}</td><td class="n">${v!=null?fmt(v):'–'}</td></tr>`;
  }).join('')}</table>`;
  if(!(r&&r.done))h+=`<button type="button" class="btnRed" data-act="daily">${esc(t('dailyPlay'))}</button>`;
  else if(!r.sent&&!r.bad)h+=`<p class="fine">${esc(t('boardPending'))}</p>`;
  h+=`<button type="button" class="btnInk" data-act="ftinvite">${esc(t('ftInvite'))}</button><p class="fine ftcode">${esc(t('ftCodeLine'))} <b>${esc(d.ref)}</b></p>`;
  if(m.leave)h+=`<div class="slip"><p>${esc(t('ftLeaveSure',{name:d.name}))}</p><div class="btnRow"><button type="button" class="btnRed" data-act="ftleaveyes"${m.busy?' disabled':''}>${esc(t('ftLeaveYes'))}</button><button type="button" class="btnInk" style="margin-top:0" data-act="ftleaveno">${esc(t('cancel'))}</button></div></div>`;
  else h+=`<button type="button" class="linkbtn" data-act="ftleave">${esc(t('ftLeave'))}</button>`;
  return h;
}
/* an invite link: whose table it is, then sign in and sit down */
function ftInHTML(m){
  let h=head(t('ftTitle'));
  if(!C||!C.available())return h+`<p class="fine">${esc(t('boardOff'))}</p>`;
  if(!m.peek&&!m.peeking){
    m.peeking=true;
    C.rpc('peek_friend_table',{p_ref:m.ref}).then(p=>{m.peek=p||{none:true};}).catch(()=>{m.peek={err:true};}).finally(()=>{m.peeking=false;if(ui.modal===m)renderModal();});
  }
  const p=m.peek;
  if(!p)return h+`<p class="fine">${esc(t('boardWait'))}</p>`;
  if(p.none)return h+`<p class="fine">${esc(t('ftBadCode'))}</p><button type="button" class="btnInk" data-act="open" data-k="stoli">${esc(t('ftTitle'))}</button>`;
  if(p.err)return h+`<p class="fine">${esc(t('boardOff'))}</p>`;
  h+=`<div class="ftinvite"><span class="print">${portraitHTML(faceOf(p.avatar),p.by,'full')}</span>
    <p class="fine">${esc(p.by?t('ftInvited',{name:p.by}):t('ftInvitedNoName'))}</p><h2 class="ftname">${esc(p.name)}</h2>
    <p class="fine">${esc(t('ftSeats',{n:p.seats}))}</p><p>${esc(t('ftIntro'))}</p></div>`;
  if(!acctOn())return h+`<p class="fine">${esc(t('ftSignIn'))}</p>`+gbtn();
  if(m.auto&&!m.tried){m.tried=true;setTimeout(()=>{if(ui.modal===m)ftAct({act:'ftsit'});},0);}
  return h+`<button type="button" class="btnRed" data-act="ftsit"${m.busy?' disabled':''}>${esc(t('ftSit'))}</button>`;
}
/* your tables under the Daily's high scores, in the newspaper and on the Daily's bill */
function ftNewsHTML(){
  if(!C||!C.available())return '';
  const top=`<h3>${esc(t('ftTitle'))}</h3>`;
  if(!acctOn())return `<section class="nfriends">${top}<p class="nsub">${esc(t('ftIntro'))}</p><button type="button" class="nft add" data-act="open" data-k="stoli">${esc(t('ftStart'))}</button></section>`;
  loadFT();
  const d=boards.ft&&boards.ft.data,list=(d&&d.tables)||[],hp=d&&d.host;
  let h=`<section class="nfriends">${top}`;
  if(!d)return h+`<p class="nsub">${esc(boards.ft&&boards.ft.err?t('boardOff'):t('boardWait'))}</p></section>`;
  if(!list.length)h+=`<p class="nsub">${esc(t('ftIntro'))}</p>`;
  h+=list.map(x=>`<div class="nftrow"><button type="button" class="nft" data-act="ftopen" data-id="${esc(x.id)}"><span>${esc(x.name)}</span><b>${esc(ftStanding(x))}</b></button><button type="button" class="nftinv" data-act="ftshare" data-ref="${esc(x.ref)}" data-name="${esc(x.name)}" aria-label="${esc(t('ftInvite'))}: ${esc(x.name)}">${esc(t('frInvite'))}</button></div>`).join('');
  h+=`<button type="button" class="nft add" data-act="open" data-k="stoli">${esc(list.length<FT_MAX?t('ftNew'):t('ftAll'))}</button>`;
  if(hp&&!hp.badge)h+=`<p class="nsub nhost"><b>${esc(t('hostName'))}:</b> ${esc(t('hostHow'))}</p>`;
  return h+`</section>`;
}
async function ftAct(d){
  const m=ui.modal;if(!m||m.busy)return;
  const day=dailyToday().day;
  if(d.act==='ftinvite'){
    const b=boards['ftb:'+m.id+day],x=b&&b.data;if(!x)return;
    if(C)C.stats([['share','stol',1]]);
    shareText(t('ftShareText',{name:x.name}),ftUrl(x.ref));return;
  }
  if(d.act==='ftleave'||d.act==='ftleaveno'){m.leave=d.act==='ftleave';renderModal();return;}
  let call=null;
  if(d.act==='ftmake'){
    const nm=(($('ftName')||{}).value||'').trim();m.ftName=nm;
    if(!nm){toast(t('ftNeedName'),true);return;}
    call=['make_friend_table',{p_name:nm,p_day:day}];
  }
  if(d.act==='ftjoin'){
    const c=String(($('ftCode')||{}).value||'').toUpperCase().replace(/[^A-Z0-9]/g,'');m.ftCode=c;
    if(c.length!==6){toast(t('ftBadCode'),true);return;}
    call=['join_friend_table',{p_ref:c,p_day:day}];
  }
  if(d.act==='ftsit')call=['join_friend_table',{p_ref:m.ref,p_day:day}];
  if(d.act==='ftleaveyes')call=['leave_friend_table',{p_table:m.id,p_day:day}];
  if(!call||!C||!acctOn())return;
  m.busy=true;renderModal();
  try{
    const r=await C.rpc(call[0],call[1]);
    ftForget();boards.ft={at:Date.now(),data:r};
    m.busy=false;
    if(d.act==='ftsit'){delete prefs.stolRef;savePrefs();}
    const id=r.made||r.joined;
    if(ui.modal!==m)return;
    if(id){
      if(d.act==='ftsit')ui.modal=null;else{m.ftName='';m.ftCode='';pushBack();}
      openModal('stol',{id});
      if(d.act!=='ftmake')toast(t('ftJoined'));else A.cash();
      return;
    }
    if(d.act==='ftleaveyes'){back();return;}
  }catch(e){m.busy=false;toast(ftErr(e),true);}
  if(ui.modal===m)renderModal();
}
/* ---------- friends: who is in the café now, and invites to a game (v12.5) ----------
   Friends come from a friend's link (yambcafe.com/?pr=CODE), from a code typed in, or from a friends' table (asked, then
   a yes). While the game is open it tells the café about once a minute, so friends see a green dot. A host in the waiting
   room can call a friend to the game: the friend gets a card (and a notification, when they are on), with three fixed
   answers and no free text. */
const FR_SLOW=60000,FR_HOME=20000,FR_FAST=10000;   /* on the home menu every 20 s, so a call to a game now is not a minute late */
const frUrl=ref=>location.origin+'/p/?pr='+ref;   /* /p/, /s/, /d/, /g/: each invite link has its own preview picture and line (v12.7) */
const frErr=e=>{const s=String(e&&e.message||e);return /YC_SELF/.test(s)?t('frSelf'):/YC_TOOMANY/.test(s)?t('frTooMany'):/YC_NOFRIEND/.test(s)?t('frBadCode'):t('acNoNet');};
const frData=()=>boards.fr&&boards.fr.data;
function frWaiting(){return !!(G&&G.mode==='online'&&online&&online.host&&G.status==='waiting');}
/* the friends' state: asked now and then while the game is open (sooner while a host waits for answers) */
async function frLoad(force){
  if(!C||!C.available()||!acctOn())return;
  const b=boards.fr;if(b&&b.loading)return;
  if(b&&!force&&Date.now()-b.at<(b.err?20000:FR_FAST-500))return;
  boards.fr={at:b?b.at:0,data:b?b.data:null,loading:true};
  try{frTake(await C.rpc('friends_state',{p_here:document.visibilityState!=='hidden'}));}
  catch(e){boards.fr={at:Date.now(),data:b?b.data:null,err:true};}
}
function frTake(d){
  if(!d)return;
  boards.fr={at:Date.now(),data:d};
  ui.frSeen=ui.frSeen||{};
  /* answers to my invites: a short line each, once */
  (d.answers||[]).forEach(a=>{
    const nm=a.name||t('playerAnon'),k=a.answer==='yes'?'frAnsYes':a.answer==='later'?'frAnsLater':'frAnsNo';
    ui.frAnswers=ui.frAnswers||{};ui.frAnswers[a.code+':'+a.ref]=a.answer;
    if(!G||G.mode!=='online'||!online||online.code===a.code)toast(t(k,{name:nm}),a.answer==='no');
  });
  /* an invite for me: the card, unless I'm already in that game or in the middle of another online game */
  if(!ui.frCard){
    /* a call to a game now may come over a game on this phone (not an online game in play); the others wait off the table */
    const busy=G&&G.mode==='online'&&G.status==='playing'&&!G.over,atTable=screen==='game'&&G&&!G.over;
    const iv=(d.invites||[]).find(x=>!ui.frSeen[x.id]&&!(ui.frDone||{})[x.id]&&(x.kind&&x.kind!=='game'?!atTable:!(online&&online.code===x.code)&&!busy));
    if(iv){ui.frSeen[iv.id]=1;ui.frCard=iv;frCardShow();frRing(iv);}
  }
  /* someone asks to be friends: the bell once, then it waits at the top of the home menu */
  const rung=prefs.askRung||[],asks=(d.asks||[]).map(x=>x.ref);
  if(asks.join()!==rung.join()){
    if(asks.some(r=>!rung.includes(r))&&!ui.frCard&&screen==='home')A.invite();
    if(screen==='home'||!asks.length){prefs.askRung=asks;savePrefs();}
  }
  /* correspondence Jamb: a game that newly waits for my move is told once; the home menu shows how many wait */
  const cids=d.corr&&Array.isArray(d.corr.mine)?d.corr.mine:[],prevC=ui.corrMine;ui.corrMine=cids.join(',');
  if(prevC!==ui.corrMine){
    const was=prevC?prevC.split(','):[],now=cids.filter(x=>!was.includes(x)&&!(screen==='game'&&G&&G.mode==='corr'&&G.corr&&G.corr.id===x));
    if(prevC!=null&&now.length){toast(t('corrTurnToast'));A.turn();}
    if(screen==='home'&&!ui.modal)renderHome();
  }
  if(ui.modal&&['prijatelji','online','prIn','frpanel','corr','friends'].includes(ui.modal.kind)&&!frTyping())renderModal();
  if(screen==='home')frDot();
  frFab();
}
const frTyping=()=>{const f=document.activeElement;return !!(f&&(f.id==='frCode'));};
function frSchedule(){
  clearTimeout(ui.frT);
  if(!C||!acctOn()||document.visibilityState==='hidden')return;
  const fast=frWaiting()||(ui.modal&&['prijatelji','frpanel'].includes(ui.modal.kind));
  ui.frT=setTimeout(async()=>{await frLoad(true);frSchedule();},window.JAMB_FR_MS||(fast?FR_FAST:screen==='home'?FR_HOME:FR_SLOW));
}
function frStart(){frLoad(true).then(frSchedule);}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&acctOn())frStart();else clearTimeout(ui.frT);});
/* the green dot beside "Prijatelji" on the home screen: someone is here, or someone asked */
function frDot(){
  const el=document.querySelector('.mline[data-k=prijatelji] .frnow');if(!el)return;
  const d=frData(),n=d?d.friends.filter(f=>f.here).length:0,a=d?d.asks.length:0;
  el.innerHTML=a?`<i class="frask">${esc(t('frAsksN',{n:a}))}</i>`:n?`<i class="frdot" aria-hidden="true"></i>${esc(t('frHereN',{n}))}`:'';
}
const frHereHTML=f=>f.here?`<span class="frst on"><i class="frdot" aria-hidden="true"></i>${esc(t('frHere'))}</span>`:`<span class="frst">${esc(f.seen?frAgo(f.seen):t('frAway'))}</span>`;
function frAgo(s){
  const m=Math.max(1,Math.round((Date.now()-Date.parse(s))/60000));
  if(m<60)return t('frAgoM',{n:m});const h=Math.round(m/60);if(h<24)return t('frAgoH',{n:h});return t('frAgoD',{n:Math.round(h/24)});
}
/* the friends' page */
function frHTML(m){
  let h=head(t('frTitle'))+`<p class="fine">${esc(t('frIntro'))}</p>`;
  if(!C||!C.available())return h+`<p class="fine">${esc(t('boardOff'))}</p>`;
  if(!acctOn())return h+`<p class="fine">${esc(t('frSignIn'))}</p>`+gbtn();
  if(!boards.fr||Date.now()-boards.fr.at>FR_FAST)frLoad();
  const d=frData();
  if(!d)return h+`<p class="fine">${esc(boards.fr&&boards.fr.err?t('boardOff'):t('boardWait'))}</p>`;
  if(d.asks.length)h+=`<h3>${esc(t('frAsks'))}</h3><ul class="frlist">${d.asks.map(x=>`<li>${whoBtn(x)}<span class="frbtns"><button type="button" class="sbtn" data-act="fryes" data-r="${esc(x.ref)}"${m.busy?' disabled':''}>${esc(t('frYes'))}</button><button type="button" class="sbtn ghost" data-act="frno" data-r="${esc(x.ref)}"${m.busy?' disabled':''}>${esc(t('frNo'))}</button></span></li>`).join('')}</ul>`;
  h+=`<h3>${esc(t('frList'))}</h3>`;
  if(d.friends.length)h+=`<ul class="frlist">${d.friends.map(f=>`<li class="${f.here?'here':''}">${whoBtn(f)}${frHereHTML(f)}${m.rm===f.ref
      ?`<span class="frbtns"><button type="button" class="sbtn" data-act="frrmyes" data-r="${esc(f.ref)}"${m.busy?' disabled':''}>${esc(t('frRemoveYes'))}</button><button type="button" class="sbtn ghost" data-act="frrmno">${esc(t('cancel'))}</button></span>`
      :`<button type="button" class="frrm" data-act="frrm" data-r="${esc(f.ref)}" aria-label="${esc(t('frRemove',{name:f.name||t('playerAnon')}))}">×</button>`}</li>`).join('')}</ul>`;
  else h+=`<p class="fine">${esc(t('frNone'))}</p>`;
  h+=`<button type="button" class="btnRed" data-act="frshare">${esc(t('frShare'))}</button><p class="fine ftcode">${esc(t('frCodeLine'))} <b>${esc(d.ref)}</b></p>`;
  h+=`<h3>${esc(t('frAddLabel'))}</h3><div class="ftjoin"><input id="frCode" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="K7M2QX" value="${esc(m.frCode||'')}" aria-label="${esc(t('frAddLabel'))}"><button type="button" class="btnInk" data-act="fradd"${m.busy?' disabled':''}>${esc(t('frAdd'))}</button></div>`;
  if(d.suggest.length||d.asked.length){
    const asked=new Set(d.asked);
    h+=`<h3>${esc(t('frSuggest'))}</h3><p class="fine">${esc(t('frSuggestD'))}</p><ul class="frlist">${d.suggest.map(x=>`<li>${whoBtn(x)}${asked.has(x.ref)?`<span class="frst">${esc(t('frAsked'))}</span>`:`<button type="button" class="sbtn" data-act="frask" data-r="${esc(x.ref)}"${m.busy?' disabled':''}>${esc(t('frAsk'))}</button>`}</li>`).join('')}</ul>`;
    if(d.asked.length)h+=`<p class="fine">${esc(t('frAskedN',{n:d.asked.length}))}</p>`;
  }
  return h;
}
/* a friend's link: whose it is, then sign in and say yes */
function prInHTML(m){
  let h=head(t('frTitle'));
  if(!C||!C.available())return h+`<p class="fine">${esc(t('boardOff'))}</p>`;
  if(!m.peek&&!m.peeking){
    m.peeking=true;
    C.rpc('friend_peek',{p_ref:m.ref}).then(p=>{m.peek=p||{none:true};}).catch(()=>{m.peek={err:true};}).finally(()=>{m.peeking=false;if(ui.modal===m)renderModal();});
  }
  const p=m.peek;
  if(!p)return h+`<p class="fine">${esc(t('boardWait'))}</p>`;
  if(p.none)return h+`<p class="fine">${esc(t('frBadCode'))}</p>`;
  if(p.err)return h+`<p class="fine">${esc(t('boardOff'))}</p>`;
  h+=`<div class="ftinvite"><span class="print">${portraitHTML(faceOf(p.avatar),p.name,'full')}</span>
    <h2 class="ftname">${esc(p.name||t('playerAnon'))}</h2><p>${esc(p.me?t('frMine'):p.friends?t('frAlready',{name:p.name||t('playerAnon')}):t('frWants',{name:p.name||t('playerAnon')}))}</p></div>`;
  if(p.me||p.friends)return h+`<button type="button" class="btnInk" data-act="open" data-k="prijatelji">${esc(t('frTitle'))}</button>`;
  if(!acctOn())return h+`<p class="fine">${esc(t('frSignIn'))}</p>`+gbtn();
  if(m.auto&&!m.tried){m.tried=true;setTimeout(()=>{if(ui.modal===m)frAct({act:'frlink'});},0);}
  return h+`<button type="button" class="btnRed" data-act="frlink"${m.busy?' disabled':''}>${esc(t('frAccept'))}</button>`;
}
/* the waiting room: call a friend to this game */
function frInviteHTML(){
  if(!frWaiting()||!C||!C.available())return '';
  let h=`<h3>${esc(t('frCall'))}</h3>`;
  if(!acctOn())return h+`<p class="fine">${esc(t('frCallSignIn'))}</p>`;
  if(!boards.fr||Date.now()-boards.fr.at>FR_FAST)frLoad();
  const d=frData();if(!d)return h+`<p class="fine">${esc(t('boardWait'))}</p>`;
  if(!d.friends.length)return h+`<p class="fine">${esc(t('frCallNone'))}</p><button type="button" class="btnInk" data-act="open" data-k="prijatelji">${esc(t('frTitle'))}</button>`;
  const sent=ui.frSent||{},ans=ui.frAnswers||{};
  return h+`<ul class="frlist">${d.friends.map(f=>{
    const k=online.code+':'+f.ref,a=ans[k];
    const st=a?`<span class="frst${a==='yes'?' on':''}">${esc(t(a==='yes'?'frSaidYes':a==='later'?'frSaidLater':'frSaidNo'))}</span>`:sent[k]?`<span class="frst">${esc(t('frCalled'))}</span>`
      :`<button type="button" class="sbtn" data-act="frcall" data-r="${esc(f.ref)}">${esc(t('frCallBtn'))}</button>`;
    return `<li class="${f.here?'here':''}">${whoBtn(f)}${f.here&&!a&&!sent[k]?`<span class="frst on"><i class="frdot" aria-hidden="true"></i></span>`:''}${st}</li>`;}).join('')}</ul>`;
}
/* an invite for me, as a card over whatever is on screen */
function frCardShow(){
  const iv=ui.frCard;let el=$('invcard');
  if(!iv){if(el)el.remove();return;}
  if(!el){el=document.createElement('div');el.id='invcard';el.className='invcard';el.setAttribute('role','dialog');el.setAttribute('aria-live','polite');document.body.appendChild(el);}
  const av=portraitHTML(faceOf(iv.avatar),iv.name||'?','inv');
  const [l1,l2]=frInvLine(iv),game=!iv.kind||iv.kind==='game';
  el.innerHTML=`<div class="invtop">${av}<p><b>${esc(l1)}</b><small>${esc(l2||'')}</small></p></div>
    <div class="invbtns"><button type="button" class="sbtn go" data-act="invans" data-v="yes">${esc(frGoWord(iv))}</button><button type="button" class="sbtn" data-act="invans" data-v="later">${esc(game?t('frGoLater'):t('frGoLater2'))}</button><button type="button" class="sbtn ghost" data-act="invans" data-v="no">${esc(game?t('frGoNo'):t('frGoNo2'))}</button></div>`;
}
/* the door bell, and once more if the card is still there a little later */
function frRing(iv){
  try{A.invite();}catch(e){}
  clearTimeout(ui.frRingT);ui.frRingT=setTimeout(()=>{if(ui.frCard===iv&&document.visibilityState!=='hidden')A.invite();},window.JAMB_FR_RING||12000);
}
async function frAnswer(v,from){
  const iv=from||ui.frCard;if(!iv)return;
  if(ui.frCard&&ui.frCard.id===iv.id){ui.frCard=null;frCardShow();A.inviteOff();}
  const game=!iv.kind||iv.kind==='game';
  if(!game&&v==='later'){frFab();return;}   /* it waits in the friends panel */
  ui.frDone=ui.frDone||{};ui.frDone[iv.id]=1;frFab();if(ui.modal&&ui.modal.kind==='frpanel')renderModal();
  try{await C.rpc('invite_answer',{p_id:iv.id,p_answer:v});}catch(e){}
  if(v==='yes'){
    if(ui.modal)closeModal();
    if(game)joinGame(iv.code);
    else if(iv.kind==='duel'){const o=readDuel(iv.extra);if(o&&o.i&&o.r!=null)acceptDuel(o);else toast(t('badLink'),true);}
    else if(iv.kind==='daily')startDaily();
    else if(iv.kind==='table'){prefs.stolRef=iv.extra;savePrefs();openModal('stolIn',{ref:iv.extra,auto:true});}
  }
  else if(game)toast(t(v==='later'?'frToldLater':'frToldNo',{name:iv.name||t('playerAnon')}));
  setTimeout(()=>{const d=frData();if(d)frTake(Object.assign({},d,{answers:[]}));},400);   /* a second invite waiting gets its turn */
}
async function frAct(d){
  const m=ui.modal;
  if(d.act==='frshare'){const x=frData();if(!x)return;if(C)C.stats([['share','friend',1]]);shareText(t('frShareText',{name:myName()||''}),frUrl(x.ref));return;}
  if(d.act==='frrm'||d.act==='frrmno'){if(m){m.rm=d.act==='frrm'?d.r:null;renderModal();}return;}
  if(d.act==='frcall'){
    if(!frWaiting())return;
    const k=online.code+':'+d.r;ui.frSent=ui.frSent||{};if(ui.frSent[k])return;ui.frSent[k]=1;renderModal();
    try{const r=await C.rpc('game_invite',{p_ref:d.r,p_code:online.code,p_rules:rulesBrief(G.rules).split(' · ')[0]});if(r&&!r.again&&C)C.stats([['share','invite',1]]);}
    catch(e){delete ui.frSent[k];toast(frErr(e),true);}
    if(ui.modal)renderModal();frSchedule();return;
  }
  let call=null;
  if(d.act==='fradd'){
    const c=String(($('frCode')||{}).value||'').toUpperCase().replace(/[^A-Z0-9]/g,'');if(m)m.frCode=c;
    if(c.length!==6){toast(t('frBadCode'),true);return;}
    call=['friend_add',{p_ref:c}];
  }
  if(d.act==='frlink'&&m)call=['friend_add',{p_ref:m.ref}];
  if(d.act==='fryes'||d.act==='frno')call=['friend_answer',{p_ref:d.r,p_yes:d.act==='fryes'}];
  if(d.act==='frask')call=['friend_ask',{p_ref:d.r}];
  if(d.act==='frrmyes')call=['friend_remove',{p_ref:d.r}];
  if(!call||!C||!acctOn()||(m&&m.busy))return;
  if(m){m.busy=true;renderModal();}
  try{
    const r=await C.rpc(call[0],call[1]);
    if(m)m.busy=false;
    frTake(Object.assign({},r,{answers:[]}));
    if(d.act==='fradd'||d.act==='frlink'){
      const f=r.friends.find(x=>x.ref===r.added);toast(t('frAdded',{name:f&&f.name||t('playerAnon')}));
      if(d.act==='frlink'){delete prefs.prRef;savePrefs();if(ui.modal===m){ui.modal=null;openModal('prijatelji');}return;}
      if(m)m.frCode='';
    }
    if(d.act==='fryes')toast(t('frAdded',{name:(r.friends.find(x=>x.ref===d.r)||{}).name||t('playerAnon')}));
    if(m)m.rm=null;
  }catch(e){if(m)m.busy=false;toast(frErr(e),true);}
  if(ui.modal&&ui.modal===m)renderModal();
}
/* ---------- v12.6 the friends panel: a button in the corner of the home screen and the menus, a sheet that slides up
   with who is in the café, and invites from a friend's row: a game now, a duel, today's Daily, a friends' table ---------- */
/* what waits for an answer (invites put off, people who ask to be friends) stands first on the home menu, above everything */
function frWaitHTML(){
  const d=acctOn()&&frData();if(!d)return '';
  const row=(face,a,b,btns)=>`<div class="tagcard invnote">${face}<span class="tt"><span class="tm"><b>${esc(a)}</b></span>${b?`<span class="ts2">${esc(b)}</span>`:''}</span><span class="tb">${btns}</span></div>`;
  const face=x=>portraitHTML(faceOf(x.avatar),x.name||'?','inv');
  return frOpenInvites(d).filter(x=>!(ui.frCard&&ui.frCard.id===x.id)).map(x=>{const [a,b]=frInvLine(x);
      return row(face(x),a,b,`<button type="button" class="sbtn" data-act="invgo" data-id="${x.id}" data-v="yes">${esc(frGoWord(x))}</button><button type="button" class="sbtn ghost" data-act="invgo" data-id="${x.id}" data-v="no" aria-label="${esc(t('frGoNo2'))}">×</button>`);})
    .concat((d.asks||[]).map(x=>row(face(x),t('frWants',{name:x.name||t('playerAnon')}).split('. ')[0],'',`<button type="button" class="sbtn" data-act="fryes" data-r="${esc(x.ref)}">${esc(t('frYes'))}</button><button type="button" class="sbtn ghost" data-act="frno" data-r="${esc(x.ref)}" aria-label="${esc(t('frNo'))}">×</button>`))).join('');
}
function frFab(){
  const w=$('homeInv');if(w){const h=frWaitHTML();if(w.innerHTML!==h)w.innerHTML=h;w.hidden=!h;}
  let el=$('frfab');
  /* on the home menu and the pages about playing with others only (13 Dec: on settings, records and the rest it covered switches and text) */
  const show=!!(C&&C.available())&&screen==='home'&&(!ui.modal||['friends','online','stoli','duel','dvoboji'].includes(ui.modal.kind));
  if(!show){if(el)el.hidden=true;return;}
  if(!el){el=document.createElement('button');el.type='button';el.id='frfab';el.className='frfab';el.dataset.act='frpanel';document.body.appendChild(el);}
  const d=acctOn()&&frData(),here=d?d.friends.filter(f=>f.here):[],asks=d?d.asks.length:0,inv=d?frOpenInvites(d).length:0;
  const faces=here.slice(0,2).map(f=>portraitHTML(faceOf(f.avatar),f.name||'?','fab')).join('');
  /* a round bubble like the chat heads of other games: the face of a friend who is here (or the two people), how many are here, and a red number for what waits */
  el.innerHTML=`<span class="fabin">${faces?`<span class="fabfaces n${Math.min(here.length,2)}">${faces}</span>`:ICON.friends}</span>`+(here.length?`<i class="fabhere"><i class="frdot" aria-hidden="true"></i>${here.length}</i>`:'')+(asks+inv?`<i class="fabbadge">${asks+inv}</i>`:'');
  el.setAttribute('aria-label',t('frTitle')+(here.length?' · '+t('frHereN',{n:here.length}):'')+(asks+inv?' · '+(asks+inv):''));
  el.hidden=false;
  if(!frFab.wired){frFab.wired=true;fabScroll();}
}
/* the bubble steps aside while the page scrolls down, so nothing stays under it, and comes back on the way up or when scrolling stops */
function fabScroll(){
  let last=new WeakMap(),t0=0;
  document.addEventListener('scroll',e=>{
    const el=$('frfab');if(!el||el.hidden)return;
    const sc=e.target===document?document.scrollingElement:e.target;if(!sc||typeof sc.scrollTop!=='number')return;
    const y=sc.scrollTop,py=last.get(sc)||0;last.set(sc,y);
    if(y>py+4)el.classList.add('away');else if(y<py-4)el.classList.remove('away');
    clearTimeout(t0);t0=setTimeout(()=>el.classList.remove('away'),1200);
  },{capture:true,passive:true});
}
/* invites for me that wait in the panel (a duel, the Daily, a table); a game call is answered on its card */
const frOpenInvites=d=>(d&&d.invites||[]).filter(x=>x.kind&&x.kind!=='game'&&!(ui.frDone||{})[x.id]);
function frInvLine(x){
  const nm=x.name||t('playerAnon');
  if(x.kind==='duel')return [t('frInvDuelT',{name:nm}),t('frInvDuelS',{s:x.rules})];
  if(x.kind==='daily')return [t('frInvDailyT',{name:nm,s:x.rules}),t('frInvDailyS')];
  if(x.kind==='table')return [t('frInvTableT',{name:nm}),x.rules];
  return [t('frInvT',{name:nm}),[x.rules,t('frInvCode',{code:x.code})].filter(Boolean).join(' · ')];
}
const frGoWord=x=>x.kind==='table'?t('frGoSit'):x.kind==='game'?t('frGoYes'):t('frGoPlay');
/* a friend's row with Pozovi; tapped, the row opens the four invites */
function frRowHTML(m,f,extra){
  const open=m.pick===f.ref;
  let h=`<li class="${f.here?'here':''}${open?' open':''}">${whoBtn(f)}${frHereHTML(f)}<button type="button" class="sbtn${open?' ghost':''}" data-act="frpick" data-r="${esc(f.ref)}" aria-expanded="${open}">${esc(t('frInvite'))}</button>${extra||''}</li>`;
  if(!open)return h;
  const tabs=(boards.ft&&boards.ft.data&&boards.ft.data.tables)||[];
  const b=(k,label,sub,id)=>`<button type="button" class="frpk" data-act="frinv" data-k="${k}" data-r="${esc(f.ref)}"${id?` data-id="${esc(id)}"`:''}><b>${esc(label)}</b><small>${esc(sub)}</small></button>`;
  const dr=stats.daily.results[dailyToday().day];
  let g=b('game',t('frGame'),frWaiting()?t('frGameHere',{code:online.code}):t('frGameD'))+b('corr',t('corrT'),t('frCorrD'))+b('duel',t('frDuel'),t('frDuelD'))+b('daily',t('daily'),dr&&dr.done?t('frDailyDone',{s:fmt(dr.score)}):t('frDailyD'));
  if(m.pickT===f.ref)g+=tabs.map(x=>b('table',x.name,t('ftSeats',{n:x.seats}),x.id)).join('');
  else if(tabs.length===1)g+=b('table',t('ftTitle'),tabs[0].name,tabs[0].id);
  else if(tabs.length>1)g+=b('tablepick',t('ftTitle'),t('frPickTable'));
  return h+`<li class="frpicks"><div>${g}</div></li>`;
}
function frPanelHTML(m){
  let h=`<button type="button" class="frgrip" data-act="frtall" aria-label="${esc(t(m.tall?'frLess':'frMore'))}"><i></i></button>`+head(t('frTitle'))+`<p class="frsub">${esc(t('frLine'))}</p>`;
  if(!C||!C.available())return h+`<p class="fine">${esc(t('boardOff'))}</p>`;
  if(!acctOn())return h+`<p class="fine">${esc(t('frIntro'))}</p><p class="fine">${esc(t('frSignIn'))}</p>`+gbtn();
  if(!boards.fr||Date.now()-boards.fr.at>FR_FAST)frLoad();
  loadFT();
  const d=frData();
  if(!d)return h+`<p class="fine">${esc(boards.fr&&boards.fr.err?t('boardOff'):t('boardWait'))}</p>`;
  const iv=frOpenInvites(d);
  if(iv.length)h+=`<h3>${esc(t('frForYou'))}</h3><ul class="frlist frin">${iv.map(x=>{const [a,b]=frInvLine(x);return `<li><span class="frinT"><b>${esc(a)}</b><small>${esc(b||'')}</small></span><span class="frbtns"><button type="button" class="sbtn go" data-act="invgo" data-id="${x.id}" data-v="yes">${esc(frGoWord(x))}</button><button type="button" class="frrm" data-act="invgo" data-id="${x.id}" data-v="no" aria-label="${esc(t('frGoNo'))}">×</button></span></li>`;}).join('')}</ul>`;
  /* v15.13: the hub holds everything with friends: correspondence games in progress come first */
  corrLoad();
  const cl=(boards.corr&&boards.corr.data||[]).filter(x=>x.status==='play').sort((a,b)=>(b.turn===b.me)-(a.turn===a.me));
  if(cl.length)h+=`<h3>${esc(t('frGamesNow'))}</h3><ul class="frlist corrlist">${cl.slice(0,3).map(x=>corrRowHTML(x,m)).join('')}</ul>`+(cl.length>3?`<button type="button" class="lnk" data-act="open" data-k="corr">${esc(t('frAllCorr',{n:cl.length}))}</button>`:'');
  if(d.asks.length)h+=`<button type="button" class="frasks" data-act="open" data-k="prijatelji">${esc(t('frAsksN',{n:d.asks.length}))} · ${esc(t('frAsks'))}</button>`;
  if(d.friends.length)h+=`<ul class="frlist">${d.friends.map(f=>frRowHTML(m,f)).join('')}</ul>`;
  else h+=`<p class="fine">${esc(t('frNone'))}</p><button type="button" class="btnRed" data-act="frshare">${esc(t('frShare'))}</button>`;
  return h+`<button type="button" class="btnInk" data-act="open" data-k="prijatelji">${esc(t('frAddMore'))}</button>`;
}
/* sending an invite from the panel */
async function frSend(ref,kind,code,extra,label,quiet){
  const f=(frData()&&frData().friends.find(x=>x.ref===ref))||{},nm=f.name||t('playerAnon');
  try{
    const r=await C.rpc('friend_invite',{p_ref:ref,p_kind:kind,p_code:code||'',p_extra:extra||'',p_label:label||''});
    if(r&&!r.again&&C)C.stats([['share','inv-'+kind,1]]);
    if(!quiet)toast(t('frSentTo',{name:nm}));
    frSchedule();return true;
  }catch(e){const s=String(e&&e.message||e);
    toast(/YC_SEATED/.test(s)?t('frSeated',{name:nm}):/YC_NODAILY/.test(s)?t('frDailyWait'):frErr(e),true);return false;}
}
async function frInvite(d){
  const m=ui.modal,ref=d.r;if(!ref||!acctOn())return;
  if(d.k==='tablepick'){if(m){m.pickT=m.pickT===ref?null:ref;renderModal();}return;}
  if(d.k==='game'){
    if(frWaiting()){const k=online.code+':'+ref;ui.frSent=ui.frSent||{};ui.frSent[k]=1;if(m)m.pick=null;frSend(ref,'game',online.code,'',rulesBrief(G.rules).split(' · ')[0]);if(ui.modal)renderModal();return;}
    if(G&&G.mode==='online'&&!G.over&&G.status==='playing'){toast(t('frInGame'),true);return;}
    closeModal();hostGame();
    if(!frWaiting())return;
    const k=online.code+':'+ref;ui.frSent=ui.frSent||{};ui.frSent[k]=1;
    frSend(ref,'game',online.code,'',rulesBrief(G.rules).split(' · ')[0]);return;
  }
  /* v15.13: a correspondence game with this friend: the Dopisni page opens with them picked */
  if(d.k==='corr'){closeModal();openModal('corr',{pick:[ref]});return;}
  if(d.k==='duel'){
    closeModal();startDuel(false);if(G&&G.duel){G.duel.for=[ref];saveGame(true);}
    toast(t('frDuelAfter',{name:(frData().friends.find(x=>x.ref===ref)||{}).name||t('playerAnon')}));return;
  }
  if(d.k==='daily'){
    const day=dailyToday().day,r=stats.daily.results[day];
    if(r&&r.done&&r.sent){if(m)m.pick=null;await frSend(ref,'daily','',day,'');if(ui.modal===m)renderModal();return;}
    prefs.frDaily={day,refs:[...new Set([...((prefs.frDaily&&prefs.frDaily.day===day&&prefs.frDaily.refs)||[]),ref])]};savePrefs();
    if(r&&r.done){toast(t('frDailyWait'));return;}
    closeModal();startDaily();toast(t('frDailyAfter',{name:(frData().friends.find(x=>x.ref===ref)||{}).name||t('playerAnon')}));return;
  }
  if(d.k==='table'){if(m){m.pick=null;m.pickT=null;}await frSend(ref,'table','',d.id,'');if(ui.modal===m)renderModal();}
}
/* after a duel I played for friends: its link goes to them (after duel_post, so the link says the result comes back) */
function frAfterDuel(g){
  if(!g||!g.duel||g.duel.from||!g.duel.for||!g.duel.for.length||!acctOn())return;
  if(G!==g)return;
  const code=duelLink().split('?duel=')[1]||'',s=String(E.total(g.rules,g.players[0].sheet));
  const refs=g.duel.for;g.duel.for=[];saveGame(true);
  refs.forEach(r=>frSend(r,'duel','',code,s));
}
/* after today's Daily reaches the server: the friends I promised it to */
function frAfterDaily(day){
  const p=prefs.frDaily;if(!p||p.day!==day||!acctOn())return;
  delete prefs.frDaily;savePrefs();
  (p.refs||[]).forEach(r=>frSend(r,'daily','',day,''));
}
/* a gift link: sign in and Plus is put on the account (a tester's thank-you) */
function giftHTML(m){
  let h=head(t(PLUS_ON?'giftTitle':'tsTitle'))+(PLUS_ON?`<div class="slip plusask"><i class="pmark sm">Plus</i><b>Yamb Café Plus</b><p>${esc(t('giftLead'))}</p></div>`:`<div class="slip plusask"><b>${esc(t('giftFreeT'))}</b><p>${esc(t('giftFreeD'))}</p></div>`);
  if(!C||!C.available())return h+`<p class="fine">${esc(t('acNoNet'))}</p>`;
  if(m.done)return h+`<p class="fine" style="text-align:center">${esc(!PLUS_ON?t('giftFreeDone'):plusPending()?t('giftLater',{date:dateLabel(String(plusOf().from).slice(0,10))}):t('giftDone'))}</p>${testerOn()?`<button type="button" class="btnRed" data-act="open" data-k="testeri">${esc(t('tsLine'))}</button>`:''}${PLUS_ON?`<button type="button" class="btnInk" data-act="open" data-k="plus">${esc(t('giftSee'))}</button>`:''}`;
  if(m.bad)return h+`<p class="fine" style="text-align:center">${esc(t('giftBad'))}</p>`;
  if(!acctOn())return h+`<p class="fine">${esc(t(PLUS_ON?'giftSignIn':'giftFreeSignIn'))}</p>`+gbtn();
  if(!m.tried){m.tried=true;setTimeout(()=>{if(ui.modal===m)giftAct();},0);}
  if(m.err)return h+`<p class="fine">${esc(t('acNoNet'))}</p>`;
  return h+`<p class="fine" style="text-align:center">${esc(t(PLUS_ON?'plusWait':'boardWait'))}</p>`;
}
async function giftAct(){
  const m=ui.modal;if(!m||m.kind!=='dar'||m.busy)return;
  if(!prefs.gift){m.bad=true;renderModal();return;}
  m.busy=true;
  try{
    const p=await C.rpc('redeem_gift',{p_code:prefs.gift});
    const st=acctState();if(st){st.plus=p;saveCloud();}
    delete prefs.gift;savePrefs();m.done=true;
    if(!p.had)setTimeout(()=>FX.confetti(true),200);
  }catch(e){if(/YC_GIFT/.test(String(e&&e.message||e))){m.bad=true;delete prefs.gift;savePrefs();}else m.err=true;}
  m.busy=false;if(ui.modal===m)renderModal();acctUI();
}
/* ---------- feedback ("Pošalji dojam") and the testers' guide ----------
   Feedback goes to the database with the game's version, language and device type (and the account, if signed in);
   the café's owner reads it on the Numbers page. Testers get a four-week guide, one week open at a time. */
const FB_KINDS=[['bug','fbBug'],['idea','fbIdea'],['like','fbLike'],['other','fbOther']];
function devLabel(){
  const u=navigator.userAgent||'';
  const os=/iPhone/.test(u)?'iPhone':/iPad|Macintosh.*Mobile/.test(u)||(/Macintosh/.test(u)&&navigator.maxTouchPoints>1)?'iPad':/Android/.test(u)?'Android':/Mac OS X|Macintosh/.test(u)?'Mac':/Windows/.test(u)?'Windows':/Linux/.test(u)?'Linux':'other';
  const br=/SamsungBrowser/.test(u)?'Samsung':/Edg\//.test(u)?'Edge':/Firefox|FxiOS/.test(u)?'Firefox':/CriOS|Chrome/.test(u)?'Chrome':/Safari/.test(u)?'Safari':'other';
  const app=(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone?' · app':'';
  return os+' · '+br+app;
}
function feedbackHTML(m){
  let h=head(t('fbTitle'))+`<p class="fine">${esc(t('fbLead'))}</p>`;
  if(m.sent)return h+`<div class="slip plusask"><b>${esc(t('fbThanks'))}</b><p>${esc(t('fbThanksD'))}</p></div><button type="button" class="btnInk" data-act="fbagain">${esc(t('fbAgain'))}</button>`;
  h+=`<div class="fbkinds" role="group" aria-label="${esc(t('fbTitle'))}">${FB_KINDS.map(([k,l])=>`<button type="button" data-act="fbkind" data-v="${k}" aria-pressed="${(m.fk||'')===k}">${esc(t(l))}</button>`).join('')}</div>
    <label class="field"><span>${esc(t('fbText'))}</span><textarea id="fbText" rows="6" maxlength="2000" placeholder="${esc(t('fbPh'))}">${esc(m.text||'')}</textarea></label>
    <p class="fine">${esc(t('fbStars'))}</p><div class="fbstars">${[1,2,3,4,5].map(n=>`<button type="button" data-act="fbstar" data-v="${n}" aria-pressed="${(m.stars||0)>=n}" aria-label="${n}/5">★</button>`).join('')}</div>
    <button type="button" class="btnRed" data-act="fbsend"${m.busy?' disabled':''}>${esc(t('fbSend'))}</button>
    <p class="fine">${esc(acctOn()?t('fbWho'):t('fbAnon'))}</p>`;
  return h;
}
async function fbAct(d){
  const m=ui.modal;if(!m||m.kind!=='dojam'||m.busy)return;
  const ta=$('fbText');if(ta)m.text=ta.value;
  if(d.act==='fbkind'){m.fk=m.fk===d.v?'':d.v;renderModal();return;}
  if(d.act==='fbstar'){const n=+d.v;m.stars=m.stars===n?0:n;renderModal();return;}
  if(d.act==='fbagain'){m.sent=false;m.fk='';m.stars=0;m.text='';renderModal();return;}
  const body=(m.text||'').trim();
  if(!body){toast(t('fbNeedText'),true);return;}
  if(!C||!C.available()){toast(t('acNoNet'),true);return;}
  m.busy=true;renderModal();
  try{
    await C.rpc('send_feedback',{p:{kind:m.fk||'other',stars:m.stars||null,body,version:VERSION,lang:prefs.lang,device:devLabel(),screen:innerWidth+'x'+innerHeight}});
    m.sent=true;m.text='';
  }catch(e){toast(/YC_LIMIT/.test(String(e&&e.message||e))?t('fbLimit'):t('acNoNet'),true);}
  m.busy=false;if(ui.modal===m)renderModal();
}
/* the testers' four weeks, from the public start */
const TEST_START='2026-11-30',TEST_END='2027-01-10',TEST_WEEKS=3;   /* testers keep their access until 10 Jan (the launch itself counts from 1 Jan); three guide weeks, Monday to Sunday (shortened from four on 13 Dec); testers' Plus starts on 14 Dec (the gift code's own date) */
/* a tester: given Plus by a gift link (it may start later, in the third week), or, before the sale, anyone with Plus */
const testerOn=()=>{const p=plusOf();return !!(p&&(p.gift||(p.plus&&!PLUS_LIVE)))&&E.localDay()<=TEST_END;};
const testEndLabel=()=>{const d=new Date(TEST_END+'T12:00:00');return prefs.lang==='en'?d.getDate()+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]:d.getDate()+'. '+(d.getMonth()+1)+'.';};
function testWeek(){const d=Math.floor((Date.parse(E.localDay()+'T12:00:00')-Date.parse(TEST_START+'T12:00:00'))/864e5);return d<0?0:Math.min(TEST_WEEKS,Math.floor(d/7)+1);}
function testersHTML(){
  const w=testWeek(),loc=prefs.lang==='en'?'en-GB':prefs.lang;
  const dd=k=>{const x=new Date(Date.parse(TEST_START+'T12:00:00')+k*864e5);try{return x.toLocaleDateString(loc,{day:'numeric',month:'short'});}catch(e){return x.getDate()+'.'+(x.getMonth()+1)+'.';}};
  let h=head(t('tsTitle'))+`<p class="fine">${esc(t('tsLead'))}</p>`;
  for(let i=1;i<=TEST_WEEKS;i++){
    const open=i===Math.max(1,w);
    h+=`<details class="tsweek"${open?' open':''}><summary><b>${esc(t('tsWeek',{n:i}))}</b><small>${esc(dd((i-1)*7))} – ${esc(dd(i*7-1))}</small>${i===w?`<i class="tsnow">${esc(t('tsNow'))}</i>`:''}</summary>
      <ul>${(i===TEST_WEEKS?t('tsW'+i).split('|').concat(t('tsW4').split('|').slice(-1)):t('tsW'+i).split('|')).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></details>`;
  }
  return h+`<button type="button" class="btnRed" data-act="open" data-k="dojam">${esc(t('fbTitle'))}</button>`;
}
/* ---------- errors on players' phones reach the Numbers page ----------
   What failed and where (trimmed), the game's version, the phone type and the random device code; nothing personal.
   Each message once per visit, at most eight a visit; the database caps it again (log_error). */
const errSeen=new Set();let errN=0;
function reportError(kind,msg,src){
  try{
    const m=String(msg||'').slice(0,300);
    if(!m||/^Script error\.?$/.test(m)||errN>=8||!C||!C.available())return;
    const k=kind+'|'+m;if(errSeen.has(k))return;errSeen.add(k);errN++;
    Promise.resolve(C.rpc('log_error',{p:{kind,msg:m,src:String(src||'').slice(0,300),ver:VERSION,dev:devLabel(),device:String(prefs.cid||'').slice(0,40)}})).catch(()=>{});
  }catch(e){}
}
window.addEventListener('error',e=>{
  if(!e||!e.message)return;
  const f=String(e.filename||'').replace(location.origin,'');
  if(f&&!/^\/|^\.?\/?[a-z]+\.js/.test(f))return;                       /* only the game's own files, not extensions */
  const st=e.error&&e.error.stack?String(e.error.stack).split('\n').slice(1,3).map(x=>x.trim()).join(' | '):'';
  reportError('error',e.message,(f+':'+(e.lineno||0)+':'+(e.colno||0)+' '+st).replace(location.origin,''));
});
window.addEventListener('unhandledrejection',e=>{
  const r=e&&e.reason,m=r&&r.message||String(r);
  if(/YC_|Failed to fetch|NetworkError|Load failed|AbortError/.test(m))return;   /* refusals and lost connections are expected */
  reportError('error','promise: '+m,r&&r.stack?String(r.stack).split('\n').slice(1,3).map(x=>x.trim()).join(' | ').replace(location.origin,''):'');
});
/* ---------- notifications (web push) ----------
   Switched on for one device by a signed-in player: a Daily Yamb reminder at the hour they pick (sent only while that
   day's Daily is not played yet) and a note when a friend has played their duel. The browser gives an address for the
   messages; the database keeps it (push_save) and the Edge Function push sends them, also when the game is closed.
   On an iPhone this works only in the game added to the home screen (iOS 16.4 and newer). */
const NOTIF_HOURS=[8,12,17,20];
const notifOK=()=>'serviceWorker' in navigator&&'PushManager' in window&&typeof Notification!=='undefined';
const notifHome=()=>isIOS()&&!isStandalone();          /* an iPhone tab: first the home screen */
const tzName=()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC';}catch(e){return 'UTC';}};
const b64uOf=a=>btoa(String.fromCharCode.apply(null,Array.from(a))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
function b64uBytes(s){const x=String(s).replace(/-/g,'+').replace(/_/g,'/').replace(/=+$/,'');const b=atob(x+'==='.slice((x.length+3)%4));return Uint8Array.from(b,c=>c.charCodeAt(0));}
const hourLabel=h=>{try{return new Date(2026,0,1,h).toLocaleTimeString(I.locale(prefs.lang),{hour:'numeric',minute:'2-digit'});}catch(e){return h+':00';}};
async function notifReg(){
  let r=await navigator.serviceWorker.getRegistration();
  if(!r)r=await navigator.serviceWorker.register('sw.js');
  if(!r.active)r=await navigator.serviceWorker.ready;
  return r;
}
/* this browser's subscription, made with the game's current public key */
async function notifSub(){
  const reg=await notifReg(),key=await C.pushKey();
  let s=await reg.pushManager.getSubscription();
  if(s){const k=s.options&&s.options.applicationServerKey;if(k&&b64uOf(new Uint8Array(k))!==String(key).replace(/=+$/,'')){try{await s.unsubscribe();}catch(e){}s=null;}}
  if(!s)s=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64uBytes(key)});
  return s;
}
/* switch on or change; both off switches this device off. The browser asks for permission the first time. */
async function notifSet(want){
  if(want.daily_at==null&&!want.duels)return notifOff();
  if(!acctOn())throw new Error('signin');
  if(!notifOK()||!C||!C.available())throw new Error('nosupport');
  const perm=Notification.permission==='granted'?'granted':await Notification.requestPermission();
  if(perm!=='granted')throw new Error('denied');
  const s=await notifSub(),j=s.toJSON();
  await C.rpc('push_save',{p:{endpoint:j.endpoint,p256dh:j.keys.p256dh,auth:j.keys.auth,lang:prefs.lang,tz:tzName(),daily_at:want.daily_at==null?null:+want.daily_at,duels:!!want.duels,test:!!want.test}});
  prefs.notif={daily_at:want.daily_at==null?null:+want.daily_at,duels:!!want.duels,ep:j.endpoint,at:Date.now(),lang:prefs.lang};savePrefs();
}
async function notifOff(){
  const n=prefs.notif;
  try{const reg=await navigator.serviceWorker.getRegistration();const s=reg&&await reg.pushManager.getSubscription();if(s)await s.unsubscribe();}catch(e){}
  if(n&&n.ep&&acctOn()&&C)try{await C.rpc('push_drop',{p_endpoint:n.ep});}catch(e){}
  delete prefs.notif;savePrefs();
}
/* kept fresh without asking: the language, the time zone, a new address from the browser; dropped when the phone's
   settings took the permission away */
async function notifRefresh(now){
  const n=prefs.notif;if(!n||!acctOn()||!notifOK()||!C||!C.available())return;
  if(Notification.permission!=='granted'){delete prefs.notif;savePrefs();return;}
  if(!now&&n.lang===prefs.lang&&Date.now()-(n.at||0)<7*864e5)return;
  try{await notifSet({daily_at:n.daily_at,duels:n.duels});}catch(e){}
}
async function notifCheck(m){
  const n=prefs.notif;if(!n||!n.ep||!C||!C.available())return;
  if(Notification.permission!=='granted'){delete prefs.notif;savePrefs();}
  else try{const r=await C.rpc('push_mine',{p_endpoint:n.ep});if(r==null)delete prefs.notif;else{n.daily_at=r.daily_at;n.duels=!!r.duels;}savePrefs();}catch(e){}
  if(ui.modal===m)renderModal();
}
function notifHTML(m){
  let h=head(t('ntTitle'))+`<p class="fine">${esc(t('ntLead'))}</p>`;
  if(notifHome())return h+`<div class="slip ntios"><b>${esc(t('ntIOS'))}</b><span>${esc(t('ntIOSD'))}</span></div><button type="button" class="btnRed" data-act="open" data-k="install">${esc(t('installT'))}</button>`;
  if(!notifOK()||!C||!C.available())return h+`<p>${esc(t('ntNo'))}</p>`;
  if(!acctOn())return h+`<p>${esc(t('ntSignIn'))}</p>`+gbtn();
  if(!m.checked){m.checked=true;prefs.ntAskNo=true;savePrefs();setTimeout(()=>notifCheck(m),0);}
  const n=prefs.notif||{},dOn=n.daily_at!=null,dis=m.busy?' disabled':'';
  if(!prefs.notif&&Notification.permission==='denied')h+=`<p class="ntwarn">${esc(t('ntBlocked'))}</p>`;
  h+=`<div class="toggle"><span>${esc(t('ntDaily'))}<small>${esc(t('ntDailyD'))}</small></span><button type="button" class="sw" role="switch" data-act="ntdaily" aria-checked="${dOn}" aria-label="${esc(t('ntDaily'))}"${dis}></button></div>`;
  if(dOn)h+=`<div class="nthours">${seg('nthour',NOTIF_HOURS.map(x=>[x,hourLabel(x)]),n.daily_at)}</div>`;
  h+=`<div class="toggle"><span>${esc(t('ntDuels'))}<small>${esc(t('ntDuelsD'))}</small></span><button type="button" class="sw" role="switch" data-act="ntduels" aria-checked="${!!n.duels}" aria-label="${esc(t('ntDuels'))}"${dis}></button></div>`;
  if(prefs.notif)h+=`<button type="button" class="btnInk" data-act="nttest"${dis}>${esc(t('ntTest'))}</button>`;
  return h+`<p class="fine" style="margin-top:12px">${esc(t('ntFine'))}</p>`;
}
async function notifAct(d){
  const m=ui.modal&&ui.modal.kind==='obavijesti'?ui.modal:null;if(m&&m.busy)return;
  if(d.act==='ntduelask'&&(notifHome()||!notifOK())){openModal('obavijesti');return;}
  const n=prefs.notif||{daily_at:null,duels:false};
  const want=d.act==='ntdaily'?{daily_at:n.daily_at!=null?null:20,duels:!!n.duels}
    :d.act==='nthour'?{daily_at:+d.v,duels:!!n.duels}
    :d.act==='ntduels'?{daily_at:n.daily_at,duels:!n.duels}
    :d.act==='nttest'?{daily_at:n.daily_at,duels:!!n.duels,test:true}
    :{daily_at:n.daily_at,duels:true};
  if(m){m.busy=true;renderModal();}
  try{
    await notifSet(want);
    if(want.test){C.pushKick();toast(t('ntTestSent'));}
    else if(d.act==='ntduelask'){toast(t('ntOnToast'));if(ui.modal&&ui.modal.kind==='result')renderModal();}
  }catch(e){const x=String(e&&e.message||e);toast(t(/denied/.test(x)?'ntDenied':/signin/.test(x)?'ntSignIn':/nosupport/.test(x)?'ntNo':'ntFail'),true);}
  if(m){m.busy=false;if(ui.modal===m)renderModal();}
}
/* offered on the Daily's newspaper until it is set up or declined */
function ntAskDailyHTML(){
  if(!acctOn()||prefs.ntAskNo||(prefs.notif&&prefs.notif.daily_at!=null)||!(notifOK()||notifHome()))return '';
  return `<div class="slip ntask"><b>${esc(t('ntAskDailyT'))}</b><p>${esc(t('ntAskDailyD'))}</p><div class="btnRow"><button type="button" class="btnInk" data-act="open" data-k="obavijesti">${esc(t('ntAskYes'))}</button><button type="button" class="btnInk ghost" data-act="ntaskno">${esc(t('notNow'))}</button></div></div>`;
}
/* a tap on a notification while the game is open: the service worker passes it here */
if('serviceWorker' in navigator)try{navigator.serviceWorker.addEventListener('message',e=>{
  const x=e.data;if(!x||x.yamb!=='open')return;
  if(x.d==='duels'){if(ui.modal&&ui.modal.kind!=='dvoboji')pushBack();openModal('dvoboji');}
  else if(x.d==='corr'){if(ui.modal)closeModal();if(x.c)corrOpen(String(x.c).replace(/[^a-z0-9]/g,'').slice(0,10));else openModal('corr');}
  else if(x.d==='daily'&&screen!=='game'){if(ui.modal)closeModal();startDaily();}
  else if(x.game){const s=loadOnline();if(s&&s.code===x.game&&!(screen==='game'&&G&&G.mode==='online'&&online&&online.code===x.game)){if(ui.modal)closeModal();resumeOnline(s);}}
});}catch(e){}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&screen==='home')loadDuels();});
/* ---------- v15: correspondence Jamb (dopisni jamb) ----------
   A game with 2 to 4 friends where each plays their turn whenever they have time. The database keeps the moves (box
   and score) and whose turn it is (corr_* in server/schema.sql); this phone rolls the dice, as in a duel. A turn started
   here keeps its dice on this phone (KKEY), so closing the game doesn't give a new roll. A move that could not be sent
   waits here and goes as soon as there is a connection. The friends' state asked every minute says whose turn it is. */
const KKEY='jamb4-corr',CORR_FRIENDS=3,CORR_MS=15000;
let corrStore=jget(KKEY,{});
function corrSave(){
  const old=Date.now()-70*864e5;for(const k of Object.keys(corrStore))if(!corrStore[k]||(corrStore[k].at||0)<old)delete corrStore[k];
  store.set(KKEY,JSON.stringify(corrStore));
}
const corrBrief=()=>{const d=frData();return d&&d.corr||null;};
const corrMineN=()=>{const b=corrBrief();return b&&Array.isArray(b.mine)?b.mine.length:0;};
/* the boxes the others wrote since my last move: they are marked on the sheet until I play */
function corrFresh(d){
  const mv=d.moves||[];let i=mv.length-1;while(i>=0&&mv[i].s!==d.me)i--;
  return mv.slice(i+1).filter(m=>m.s!==d.me).map(m=>m.s+'|'+m.c+'|'+m.r);
}
/* the next seat to play after the current one: still at the table, with boxes left (as the database decides it) */
function corrNext(g){
  const n=g.players.length;
  for(let k=1;k<=n;k++){const i=(g.current+k)%n,p=g.players[i];if(p&&!p.left&&!E.full(g.rules,p.sheet))return i;}
  return -1;
}
/* the game as the database sent it, laid onto G (or a new game object) */
function corrApply(g,d){
  const me=d.me,by={};(d.players||[]).forEach(p=>{by[p.seat]=p;});
  const n0=g.corr?g.corr.n:-1,pend=g.corr&&g.corr.pend;
  g.players.forEach((pl,i)=>{
    const p=by[i];pl.sheet=E.newSheet(g.rules);pl.left=!p||!!p.left;
    if(p){pl.name=p.name||(i===me?(myName()||t('youName')):t('playerAnon'));pl.pic=p.avatar||'';pl.cid=p.ref||null;}
  });
  (d.moves||[]).forEach(m=>{const pl=g.players[m.s];if(pl&&pl.sheet[m.c]&&m.r in pl.sheet[m.c])pl.sheet[m.c][m.r]=m.v;});
  g.corr=Object.assign(g.corr||{},{id:d.id,n:d.n,me,status:d.status,moved:d.moved,fresh:corrFresh(d),pend:null});
  g.over=d.status!=='play';
  if(!g.over)g.current=d.turn;
  if(n0>=0&&n0!==d.n)g.turn=freshTurn(g);
  if(pend&&pend.n===d.n&&d.status==='play'&&d.turn===me)corrPend(g,pend);
}
/* a move written on this phone that the database doesn't have yet */
function corrPend(g,k,written){
  const pl=g.players[g.corr.me];if(!pl||!pl.sheet[k.c]||(!written&&pl.sheet[k.c][k.r]!==null))return;
  pl.sheet[k.c][k.r]=k.v;g.corr.pend=k;g.turn=freshTurn(g);
  const nx=corrNext(g);if(nx<0)g.over=true;else g.current=nx;
}
function corrBuild(d){
  const n=Math.max(2,...(d.players||[]).map(p=>p.seat+1));
  const g=makeGame('corr',d.rules,Array.from({length:n},()=>({kind:'human'})),{id:'c'+d.id,created:Date.parse(d.created)||Date.now()});
  corrApply(g,d);
  const k=corrStore[d.id],mine=d.status==='play'&&d.turn===d.me;
  if(k){
    if(Array.isArray(k.stats))g.stats=k.stats;
    if(k.pend&&k.pend.n===d.n&&mine)corrPend(g,k.pend);
    else if(k.turn&&k.n===d.n&&mine&&Array.isArray(k.turn.dice)&&k.turn.dice.length===g.rules.dice)g.turn=k.turn;
  }
  return g;
}
/* kept on this phone instead of a saved slot: the turn in progress, the game's stats, a move not sent yet */
function corrKeep(g){
  if(!g||!g.corr)return;
  corrStore[g.corr.id]={n:g.corr.n,turn:g.turn,stats:g.stats||[],pend:g.corr.pend||null,at:Date.now()};
  const keep=g.over?null:g.corr.id;   /* a reload goes back to an open game, not a finished one */
  if(prefs.corrId!==keep){prefs.corrId=keep;savePrefs();}
  corrSave();
}
async function corrOpen(id,tries){
  if(!id)return;
  /* opened from a notification or a reload: the sign-in is still being checked */
  if(!acctOn()||!C.ready||!C.user){
    if(C&&(C.remembered()||!C.ready)&&(tries||0)<30){setTimeout(()=>corrOpen(id,(tries||0)+1),400);return;}
    if(!ui.modal||ui.modal.kind!=='corr')openModal('corr');return;
  }
  if(ui.corrBusy)return;ui.corrBusy=true;
  try{corrPlay(await C.rpc('corr_get',{p_id:id}));}
  catch(e){toast(t(/YC_NOGAME/.test(e.message)?'corrGone':'boardOff'),true);if(screen!=='game'&&(!ui.modal||ui.modal.kind!=='corr'))openModal('corr');}
  finally{ui.corrBusy=false;}
}
function corrPlay(d){
  if(screen==='game'&&G&&G.mode==='corr'&&G.corr.id===d.id){corrUpdate(G,d);return;}
  const g=corrBuild(d);
  openGame(g);
  if(g.over&&g.corr.status==='done'&&!(stats.recIds||[]).includes(g.id))finishGame();
  if(g.corr.pend)corrSend();
  corrPoll();frLoad(true);
}
/* news from the database about the game on screen: the others' moves, my turn, the end */
function corrUpdate(g,d){
  if(!g.corr||g.corr.pend)return;
  if(d.n===g.corr.n&&d.status===g.corr.status&&(g.over||d.turn===g.current))return;
  const was=mayAct(),wasOver=g.over;
  corrApply(g,d);
  if(G!==g)return;
  if(!was&&mayAct()){A.write();toast(t('corrNowYou'));setView(g.corr.me);ui.peek=null;}
  saveGame();render();
  if(!wasOver&&g.over&&g.corr.status==='done')finishGame();
}
/* my move goes to the database; without a connection it waits and is tried again */
async function corrSend(){
  const g=G;if(!g||g.mode!=='corr'||!g.corr.pend||g.corr.sending)return;
  const k=g.corr.pend;g.corr.sending=true;
  try{
    const d=await C.rpc('corr_move',{p_id:g.corr.id,p_n:k.n,p_c:k.c,p_r:k.r,p_v:k.v});
    g.corr.sending=false;g.corr.err=false;g.corr.pend=null;
    const wasOver=g.over;corrApply(g,d);corrKeep(g);
    if(G===g&&screen==='game')render();
    if(G===g&&!wasOver&&g.over&&g.corr.status==='done')finishGame();
    frLoad(true);
  }catch(e){
    g.corr.sending=false;
    if(/YC_CORRTURN|YC_MOVES|YC_NOGAME/.test(e.message||'')){
      /* the database knows better (another phone of mine played, or the game was closed): take its game */
      g.corr.pend=null;corrKeep(g);toast(t('corrStale'),true);
      try{const d=await C.rpc('corr_get',{p_id:g.corr.id});if(G===g){const n=corrBuild(d);g.corr=null;corrApply(g,d);g.turn=n.turn;corrKeep(g);render();}}catch(x){}
    }else{g.corr.err=true;if(G===g&&screen==='game')renderTray();clearTimeout(ui.corrSendT);ui.corrSendT=setTimeout(corrSend,8000);}
  }
}
/* while the others play, the open game asks now and then whether anything happened */
function corrPoll(){
  clearTimeout(ui.corrT);
  ui.corrT=setTimeout(async()=>{
    const g=G;
    if(screen!=='game'||!g||g.mode!=='corr'||document.visibilityState==='hidden')return;
    if(g.corr.pend){if(!g.corr.sending)corrSend();}
    else if(!g.over&&!mayAct()){try{const d=await C.rpc('corr_get',{p_id:g.corr.id});if(G===g)corrUpdate(g,d);}catch(e){}}
    corrPoll();
  },window.JAMB_CORR_MS||CORR_MS);
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&screen==='game'&&G&&G.mode==='corr'){clearTimeout(ui.corrT);window.setTimeout(()=>{if(G&&G.mode==='corr'&&!G.corr.pend&&!G.over&&!mayAct())C.rpc('corr_get',{p_id:G.corr.id}).then(d=>{if(G&&G.mode==='corr'&&G.corr.id===d.id)corrUpdate(G,d);}).catch(()=>{});corrPoll();},300);}});
async function corrLoad(force){
  if(!C||!C.available()||!acctOn())return;
  const b=boards.corr;if(b&&b.loading)return;
  if(b&&!force&&Date.now()-b.at<20000)return;
  boards.corr={at:b?b.at:0,data:b?b.data:null,loading:true};
  try{boards.corr={at:Date.now(),data:await C.rpc('corr_list')};}
  catch(e){boards.corr={at:Date.now(),data:b?b.data:null,err:true};}
  if(ui.modal&&(ui.modal.kind==='corr'||(ui.modal.kind==='frpanel'&&!frTyping())))renderModal();
}
/* the café's server must know about left-out rows (corr_brief says rows:1); until it does, by post is played with all of them */
const corrRows=()=>!!(corrBrief()&&corrBrief().rows);
function corrRules(r){r=E.normRules(r);if(!corrRows())r.off=[];return r;}
async function corrNew(refs,rules){
  if(ui.corrBusy||!refs.length)return;ui.corrBusy=true;if(ui.modal&&ui.modal.kind==='corr')renderModal();
  try{const d=await C.rpc('corr_new',{p_refs:refs.slice(0,CORR_FRIENDS),p_rules:corrRules(rules)});boards.corr=null;ui.corrBusy=false;corrPlay(d);}
  catch(e){const m=String(e.message||'');ui.corrBusy=false;toast(t(/YC_CORRMAX/.test(m)?'corrMax':/YC_CORRFULL/.test(m)?'corrFull':/YC_LIMIT/.test(m)?'corrLimit':/YC_NOFRIEND/.test(m)?'corrNoFriend':'boardOff'),true);if(ui.modal&&ui.modal.kind==='corr')renderModal();}
}
async function corrLeave(id){
  try{await C.rpc('corr_leave',{p_id:id});}catch(e){toast(t('boardOff'),true);return;}
  delete corrStore[id];corrSave();boards.corr=null;corrLoad(true);frLoad(true);
}
/* the scores of a game from its moves, by seat */
function corrTotals(d){
  const rules=E.normRules(d.rules),sh=(d.players||[]).map(()=>E.newSheet(rules)),by={};
  (d.players||[]).forEach((p,i)=>{by[p.seat]=i;});
  (d.moves||[]).forEach(m=>{const s=sh[by[m.s]];if(s&&s[m.c]&&m.r in s[m.c])s[m.c][m.r]=m.v;});
  return sh.map(s=>E.total(rules,s));
}
function corrAgo(s){const ms=Date.now()-Date.parse(s);return ms<90000?t('corrJust'):frAgo(s);}
function corrRowHTML(d,m){
  const others=d.players.filter(p=>p.seat!==d.me),mine=d.status==='play'&&d.turn===d.me;
  const turnP=d.players.find(p=>p.seat===d.turn),tot=corrTotals(d);
  let st;
  if(d.status==='play')st=mine?`<b class="corrmine">${esc(t('corrYourTurn'))}</b>`:esc(t('corrTheirTurn',{name:turnP&&turnP.name||t('playerAnon')}))+' · '+esc(corrAgo(d.moved));
  else if(d.status==='done'){
    const best=Math.max(...tot),wins=d.players.filter((p,i)=>tot[i]===best),meI=d.players.findIndex(p=>p.seat===d.me);
    st=esc(wins.length>1?t('draw'):wins[0].seat===d.me?t('youWin'):t('wins',{name:wins[0].name||t('playerAnon')}))+' · '+d.players.map((p,i)=>(i===meI?t('dnYou'):(p.name||'?'))+' '+fmt(tot[i])).map(esc).join(' · ');
  }else st=esc(t('corrClosed'));
  const faces=others.slice(0,3).map(p=>`<span class="rface${p.left?' gone':''}">${portraitHTML(faceOf(p.avatar),p.name,'sm')}</span>`).join('');
  const names=others.map(p=>p.name||t('playerAnon')).join(', ');
  const btns=m.leave===d.id
    ?`<span class="frbtns"><button type="button" class="sbtn red" data-act="corrleaveyes" data-id="${d.id}">${esc(t('corrLeaveYes'))}</button><button type="button" class="sbtn ghost" data-act="corrleaveno">${esc(t('cancel'))}</button></span>`
    :`<span class="frbtns"><button type="button" class="sbtn${mine?'':' ghost'}" data-act="corropen" data-id="${d.id}">${esc(mine?t('corrPlay'):t('open'))}</button>${d.status==='play'?`<button type="button" class="frrm" data-act="corrleave" data-id="${d.id}" aria-label="${esc(t('corrLeave'))}">×</button>`:''}</span>`;
  return `<li class="corrrow${mine?' mine':''}"><span class="corrfaces">${faces}</span><span class="corrtxt"><b>${esc(names)}</b><small>${esc(rulesLabel(E.normRules(d.rules)))}${m.leave===d.id?' · '+esc(t('corrLeaveQ')):''}</small><small>${st}</small></span>${btns}</li>`;
}
function corrHTML(m){
  let h=head(t('corrT'))+`<p class="fine">${esc(t('corrIntro'))}</p>`;
  if(!C||!C.available())return h+`<p class="fine">${esc(t('boardOff'))}</p>`;
  if(!acctOn())return h+`<p class="fine">${esc(t('corrSignIn'))}</p>`+gbtn();
  corrLoad();if(!frData())frLoad();
  const b=boards.corr,list=b&&b.data;
  h+=`<h3>${esc(t('corrGames'))}</h3>`;
  if(!list)h+=`<p class="fine">${esc(b&&b.err?t('boardOff'):t('boardWait'))}</p>`;
  else if(!list.length)h+=`<p class="fine">${esc(t('corrNone'))}</p>`;
  else h+=`<ul class="frlist corrlist">${list.map(d=>corrRowHTML(d,m)).join('')}</ul>`;
  /* a new game: friends to ask (up to three) and the rules */
  const d=frData(),fr=d?d.friends:[];m.pick=(m.pick||[]).filter(r=>fr.some(f=>f.ref===r));
  h+=`<h3>${esc(t('corrNew'))}</h3>`;
  if(!d)h+=`<p class="fine">${esc(t('boardWait'))}</p>`;
  else if(!fr.length)h+=`<p class="fine">${esc(t('corrNoFriends'))}</p><button type="button" class="btnInk" data-act="open" data-k="prijatelji">${esc(t('frTitle'))}</button>`;
  else{
    h+=`<p class="fine">${esc(t('corrPick',{n:CORR_FRIENDS}))}</p><ul class="frlist corrpick">${fr.map(f=>{const on=m.pick.includes(f.ref);
      return `<li class="${on?'on':''}"><button type="button" class="corrsel" data-act="corrpick" data-r="${esc(f.ref)}" aria-pressed="${on}"${!on&&m.pick.length>=CORR_FRIENDS?' disabled':''}>${rowFace(f)}<span class="wn">${esc(f.name||t('playerAnon'))}</span><i class="ck" aria-hidden="true">${on?'✓':''}</i></button></li>`;}).join('')}</ul>`;
    h+=rulesRow()+(prefs.rules.off.length&&!corrRows()?`<p class="fine">${esc(t('rowsPost'))}</p>`:'')+`<button type="button" class="btnRed" data-act="corrstart"${m.pick.length&&!ui.corrBusy?'':' disabled'}>${esc(t('corrStart'))}</button>`;
    h+=`<p class="fine">${esc(t('corrHow'))}</p>`;
    if(!(prefs.notif&&prefs.notif.duels))h+=`<button type="button" class="lnk ntask" data-act="open" data-k="obavijesti">${esc(t('corrNotif'))}</button>`;
  }
  return h;
}
/* ---------- Yamb Café Plus ----------
   A one-time unlock bought through Polar (the merchant of record) and kept on the player's account. While it is being
   tested it shows only after opening the game once with ?plus=test (or on this computer's own test server). */
const PLUS_AMTS=[499,699,899,1299];
/* Plus is shown to everyone (locked where it is not bought); it can be bought once it is on sale (PLUS_LIVE), and before
   that only on a device opened once with ?plus=test (the test shop). Until then the button says it is coming soon. */
/* v13: the game is free, everything in it is open to everyone, and Plus is out of sight (its page, marks, heart and
   offers). The shop code stays, so a later Plus with NEW extras is one switch away: set PLUS_ON and bring the text back. */
const PLUS_ON=false;
const plusOpen=()=>PLUS_ON;
const plusBuy=()=>PLUS_LIVE||!!prefs.plusTest;
const plusPending=()=>{const p=plusOf();return !!(p&&!p.plus&&p.gift&&p.from);};
const plusLocked=()=>plusOpen()&&!hasPlus();
const storyLocked=k=>GIGANT.includes(k)&&!campDone('gigant');
const charLocked=k=>storyLocked(k)||(k==='profesor'&&plusLocked());
const pinOnPrint=on=>on&&PLUS_ON?`<i class="ppin onprint" title="${esc(t('whoHeart'))}"></i>`:'';
const plusOnPrint=on=>on&&PLUS_ON?'<i class="pmark xs onprint" title="Yamb Café Plus">Plus</i>':'';
const myPin=()=>PLUS_ON&&hasPlus()&&!!plusOf().pin;
const myHost=()=>{const d=acctState();return !!(d&&d.host);};
const KEY='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="7.5" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M11.5 12H21M17.5 12v3.5M20.5 12v2.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
const plaque=sm=>`<span class="plaque${sm?' sm':''}" title="${esc(t('hostName'))}">${KEY}<span>${esc(t('hostName'))}</span></span>`;
/* a small portrait in a list, with the thank-you pin as a dot on it */
function rowFace(x){
  const av=faceOf(x.me&&myPortrait()==='photo'?'photo':x.avatar);
  return `<span class="rface">${portraitHTML(av,x.name,'sm')}${x.pin&&PLUS_ON?'<i class="pdot" aria-hidden="true"></i>':''}</span>`;
}
/* a player in a list: portrait and name as one button that opens their card; extra marks go after the name */
function whoBtn(x,extra){
  const av=x.me&&myPortrait()==='photo'?'photo':(x.avatar||'');
  const f=(x.plus&&PLUS_ON?'p':'')+(x.pin&&PLUS_ON?'h':'')+(x.host?'s':'');
  return `<button type="button" class="who" data-act="who" data-n="${esc(x.name||'')}" data-a="${esc(av)}" data-f="${f}"${x.card?` data-c="${esc(x.card)}"`:''}>${rowFace(x)}<span class="wn">${esc(x.name||t('playerAnon'))}</span>${extra||''}</button>`;
}
/* the player's card: the portrait as a print, the heart and Plus on it, Šef sale under it */
function whoHTML(m){
  const p=m.p||{};
  const marks=[p.plus&&PLUS_ON?`<li><i class="pmark xs">Plus</i><span>Yamb Café Plus</span></li>`:'',p.heart&&PLUS_ON?`<li><i class="ppin inl" aria-hidden="true"></i><span>${esc(t('whoHeart'))}</span></li>`:'',
    p.host?`<li>${plaque(true)}<span>${esc(t('whoHost'))}</span></li>`:''].join('');
  return head(p.name||t('playerAnon'))+`<div class="whocard"><span class="print big">${portraitHTML(faceOf(p.avatar),p.name||'?','full')}${pinOnPrint(p.heart)}${plusOnPrint(p.plus)}</span>${p.host?plaque():''}
    <b class="whoname">${esc(p.name||t('playerAnon'))}</b>${marks?`<ul class="whomarks">${marks}</ul>`:''}</div>`+cardHTML(p.key);
}
/* v15.13 player cards: what the server lets this player see, by the owner's privacy choice and the relationship */
function openCard(p){pushBack();openModal('who',{p:{name:p.name||'',avatar:p.avatar||null,key:p.key||''}});}
async function loadCard(key){
  const k='card:'+key,b=boards[k];if(b&&(b.busy||Date.now()-b.at<60000))return;
  boards[k]={busy:true,at:Date.now(),data:b&&b.data};
  try{boards[k]={at:Date.now(),data:await C.rpc('player_card',{p_key:key})};}catch(e){boards[k]={at:Date.now(),err:true,data:b&&b.data};}
  if(ui.modal&&ui.modal.kind==='who'&&ui.modal.p&&ui.modal.p.key===key)renderModal();
}
function cardHTML(key){
  if(!key||!C||!C.available())return '';
  loadCard(key);
  const b=boards['card:'+key],c=b&&b.data;
  if(!c)return b&&b.err?'':`<p class="fine pcwait">${esc(t('boardWait'))}</p>`;
  const n=(v)=>fmt(Number(v)||0),cell=(v,l)=>`<span><b>${v}</b><small>${esc(l)}</small></span>`;
  const since=c.since?t('pcSince',{date:dateLabel(String(c.since).slice(0,10))}):'';
  let h=`<div class="pcard">${since?`<p class="fine pcsince">${esc(since)}</p>`:''}`;
  const dl=c.daily||{};
  h+=`<h3>${esc(t('daily'))}</h3><div class="pcnums">${cell(dl.best!=null?n(dl.best):'–',t('pcBest'))}${cell(n(dl.days),t('pcDays'))}${cell(n(dl.streak),t('pcStreak'))}</div>`;
  const nw=(c.newest||[]).filter(id=>typeof id==='string'&&/^[a-z0-9-]{1,24}$/.test(id));
  h+=`<h3>${esc(t('pcStamps',{n:Number(c.stamps)||0}))}</h3>`+(nw.length?`<div class="pcstamps stamps">${nw.map(id=>{const ch=stampChar(id);return stampSeal(id,ch);}).join('')}</div>`:'');
  if(c.together&&Number(c.together.games)>0){const g=c.together;
    h+=`<h3>${esc(t('pcTogether'))}</h3><div class="pcnums">${cell(n(g.games),t('pcGames'))}${cell(n(g.mine),t('pcYouWon'))}${cell(n(g.theirs),t('pcTheyWon',{name:c.name||t('playerAnon')}))}</div>`;}
  if(c.open){
    h+=`<h3>${esc(t('pcGamesT'))}</h3><div class="pcnums">${cell(n(c.games),t('pcGames'))}${cell(n(c.wins),t('pcWins'))}</div>`;
    const rs=(c.rules||[]).map(x=>{let l='';try{l=rulesLabel(rulesOfKey(x.rules));}catch(e){l=String(x.rules||'');}return `<li><span>${esc(l)}</span><small>${esc(t('pcRuleLine',{n:Number(x.games)||0,s:n(x.best)}))}</small></li>`;}).join('');
    if(rs)h+=`<ul class="pcrules">${rs}</ul>`;
    const rc=(c.recent||[]).map(x=>`<li><span>${esc(dateLabel(String(x.day)))}</span><b>${n(x.score)}</b></li>`).join('');
    if(rc)h+=`<h3>${esc(t('pcRecent'))}</h3><ul class="pcrules">${rc}</ul>`;
  }else h+=`<p class="fine pcpriv">${esc(t(c.vis==='me'?'pcPrivMe':'pcPrivFr'))}</p>`;
  if(c.rel==='me')h+=`<button type="button" class="lnk" data-act="open" data-k="account">${esc(t('pcMine',{who:t('vis_'+(c.vis||'friends'))}))}</button>`;
  return h+'</div>';
}
const plusOf=()=>{const d=acctState();return d&&d.plus?d.plus:null;};
const PLUS_LIVE=false;   /* true once live payments are on: Plus is on sale to everyone */
const hasPlus=()=>!!(plusOf()&&plusOf().plus);
const eur=c=>{try{return new Intl.NumberFormat(I.locale(prefs.lang),{style:'currency',currency:'EUR'}).format(c/100);}catch(e){return (c/100).toFixed(2)+' €';}};
const PLUS_ITEMS=[['plusProf','plusProfD','<img src="art/cast/profesor.webp" alt="">'],
  ['plusDaily','plusDailyD','<img src="art/daily-800.webp" alt="" style="object-position:50% 30%">'],
  ['plusFaces','plusFacesD','<img src="art/plus/01.webp" alt="">'],
  ['plusWall','plusWallD','<i class="wpin" aria-hidden="true"></i>'],
  ['plusMark','plusMarkD','<span class="pmarks"><i class="pmark sm" aria-hidden="true">Plus</i><i class="ppin inl" aria-hidden="true"></i></span>']];
async function loadWall(){
  const b=boards.wall;if(b&&(b.busy||Date.now()-b.at<60000))return;
  boards.wall={busy:true,at:Date.now(),data:b&&b.data};
  try{boards.wall={at:Date.now(),data:await C.rpc('regulars_wall',{})};}catch(e){boards.wall={at:Date.now(),err:true,data:b&&b.data};}
  if(ui.modal&&ui.modal.kind==='wall')renderModal();
}
function wallHTML(){
  let h=head(t('wallTitle'))+`<div class="cork wall"><p class="pnote none" style="font-size:19px">${esc(t('wallIntro'))}</p>`;
  if(!C||!C.available())return h+`<p class="pnote none">${esc(t('boardOff'))}</p></div>`;
  loadWall();
  const w=boards.wall&&boards.wall.data;
  if(!w)h+=`<p class="pnote none">${esc(boards.wall&&boards.wall.err?t('boardOff'):t('boardWait'))}</p>`;
  else if(!w.length)h+=`<p class="pnote none">${esc(t('wallEmpty'))}</p>`;
  else h+=`<div class="wallgrid">${w.map((x,i)=>`<figure style="--tilt:${((i*37)%7)-3}deg"><button type="button" class="who wallwho" data-act="who" data-n="${esc(x.name||'')}" data-a="${esc(x.avatar||'')}" data-f="${PLUS_ON?'p':''}${x.pin&&PLUS_ON?'h':''}${x.host?'s':''}"><span class="print">${portraitHTML(faceOf(x.avatar),x.name,'full')}${pinOnPrint(x.pin)}</span><figcaption>${esc(x.name||t('playerAnon'))}</figcaption></button></figure>`).join('')}</div>`;
  if(PLUS_ON){if(hasPlus()&&!(acctState().profile&&acctState().profile.wall))h+=`<button type="button" class="btnInk" data-act="open" data-k="plus">${esc(t('wallSwitch'))}</button>`;}
  else if(acctOn()&&acctState()){const on=!!(acctState().profile&&acctState().profile.wall);
    h+=`<button type="button" class="btnInk" data-act="wallpin"${ui.modal&&ui.modal.busy?' disabled':''}>${esc(t(on?'wallOff':'wallSwitch'))}</button>`;}
  else if(C&&C.available())h+=`<p class="pnote none">${esc(t('wallSignIn'))}</p>`+gbtn();
  return h+`</div>`;
}
/* on or off the regulars' wall, from the wall itself (free for everyone) */
async function wallPin(){
  const m=ui.modal,st=acctState();if(!m||m.kind!=='wall'||m.busy||!st)return;
  const on=!(st.profile&&st.profile.wall);
  m.busy=true;renderModal();
  try{const r=await C.rpc('set_wall',{p_on:on});st.profile=Object.assign({},st.profile||{},{wall:!!(r&&r.wall)});saveCloud();
    Object.keys(boards).forEach(k=>delete boards[k]);}catch(e){toast(t('acFail'),true);}
  m.busy=false;if(ui.modal===m)renderModal();
}
function plusHTML(m){
  if(!m.seen){m.seen=true;if(C)C.event('plus_view');}
  const p=plusOf(),amt=m.amt||PLUS_AMTS[0];
  let h=head('Yamb Café Plus')+`<div class="plustop"><i class="pmark" aria-hidden="true">Plus</i><p>${esc(t('plusLead'))}</p></div>
    <ul class="plist">${PLUS_ITEMS.map(([a,b,ic])=>`<li><span class="pic">${ic}</span><span><b>${esc(t(a))}</b><small>${esc(t(b))}</small></span></li>`).join('')}</ul>
    <div class="pfaces" aria-hidden="true">${[2,5,8,11,4,9].map(i=>`<img src="art/plus/${String(i).padStart(2,'0')}.webp" alt="" loading="lazy">`).join('')}</div>`;
  const wallLink=`<button type="button" class="btnInk" data-act="open" data-k="wall">${esc(t('wallTitle'))}</button>`;
  if(p&&p.plus){const st=acctState(),on=!!(st&&st.profile&&st.profile.wall),shown=!(st&&st.profile&&st.profile.show_plus===false);
    return h+`<div class="slip plusyes"><b>${esc(t('plusYours'))}</b><span>${esc(t('plusSince',{date:dateLabel(String(p.since||'').slice(0,10))}))}${p.pin?' · '+esc(t('plusPinHave')):''}</span></div>
      <div class="toggle"><span>${esc(t('showSwitch'))}<small>${esc(t('showSwitchD'))}</small></span><button type="button" class="sw" role="switch" data-act="plusShow" aria-checked="${shown}" aria-label="${esc(t('showSwitch'))}"${m.busy?' disabled':''}></button></div>
      <div class="toggle"><span>${esc(t('wallSwitch'))}<small>${esc(t('wallSwitchD'))}</small></span><button type="button" class="sw" role="switch" data-act="plusWall" aria-checked="${on}" aria-label="${esc(t('wallSwitch'))}"${m.busy?' disabled':''}></button></div>`+wallLink;}
  if(m.waiting)return h+`<div class="slip plusyes wait"><b>${esc(t('plusWait'))}</b><span>${esc(t('plusWaitD'))}</span></div>`;
  if(plusPending())return h+`<div class="slip plusyes wait"><b>${esc(t('plusComing',{date:dateLabel(String(p.from).slice(0,10))}))}</b><span>${esc(t('plusComingD'))}</span></div>`+wallLink;
  h+=`<h3>${esc(t('plusPrice'))}</h3><div class="pamts">${PLUS_AMTS.map(c=>`<button type="button" data-act="plusamt" data-v="${c}" aria-pressed="${c===amt}">${esc(eur(c))}</button>`).join('')}</div>
    <p class="fine">${esc(t('plusPinNote',{min:eur(PLUS_AMTS[0])}))}</p>`;
  if(!plusBuy())h+=`<button type="button" class="btnRed soon" disabled>${esc(t('plusSoon'))}</button><p class="fine" style="text-align:center">${esc(t('plusSoonD'))}</p>`;
  else if(acctOn())h+=`<button type="button" class="btnRed" data-act="plusbuy"${m.busy?' disabled':''}>${esc(t('plusBuy',{price:eur(amt)}))}</button>`;
  else h+=`<p>${esc(t('plusSignIn'))}</p>`+gbtn();
  return h+wallLink+`<p class="fine" style="margin-top:12px">${esc(t('plusFine'))} ${siteLinks()}</p>`;
}
async function plusAct(d){
  const m=ui.modal;if(!m||m.kind!=='plus')return;
  if(d.act==='plusamt'){const v=+d.v;if(PLUS_AMTS.includes(v)){m.amt=v;renderModal();}return;}
  if(d.act==='plusShow'){
    const st=acctState();if(!st||m.busy)return;const on=st.profile&&st.profile.show_plus===false;
    m.busy=true;renderModal();
    try{const r=await C.rpc('set_show_plus',{p_on:on});st.profile=Object.assign({},st.profile||{},{show_plus:r&&r.show_plus!==false});saveCloud();Object.keys(boards).forEach(k=>delete boards[k]);}
    catch(e){toast(t('acFail'),true);}
    m.busy=false;renderModal();return;
  }
  if(d.act==='plusWall'){
    const st=acctState();if(!st||m.busy)return;const on=!(st.profile&&st.profile.wall);
    m.busy=true;renderModal();
    try{const r=await C.rpc('set_wall',{p_on:on});st.profile=Object.assign({},st.profile||{},{wall:!!(r&&r.wall)});saveCloud();delete boards.wall;
      Object.keys(boards).forEach(k=>delete boards[k]);}catch(e){toast(t('acFail'),true);}
    m.busy=false;renderModal();return;
  }
  if(m.busy||!plusBuy())return;
  if(!acctOn()){accountAct('signin');return;}
  m.busy=true;renderModal();
  try{const j=await C.buyPlus(m.amt||PLUS_AMTS[0],prefs.lang);location.href=j.url;}
  catch(e){m.busy=false;renderModal();toast(t(/signin/.test(e&&e.message)?'acNoNet':'plusFail'),true);}
}
/* back from the payment page: Polar tells the database a moment later, so ask a few times */
async function plusWait(){
  const t0=Date.now();
  while(Date.now()-t0<120000){
    await new Promise(r=>setTimeout(r,2500));
    const m=ui.modal;if(!m||m.kind!=='plus'||!m.waiting)return;
    if(!C||!C.ready||!cloud.uid)continue;
    try{
      const p=await C.rpc('my_plus',{});
      if(p&&p.plus){
        const d=acctState();if(d)d.plus=p;saveCloud();
        m.waiting=false;renderModal();toast(t('plusThanks'));FX.confetti(true);if(C)C.event('plus_buy');
        return;
      }
    }catch(e){}
  }
  const m=ui.modal;if(m&&m.kind==='plus'&&m.waiting){m.waiting=false;renderModal();toast(t('plusLate'),true);}
}
const statsVis=()=>{const st=acctState(),v=st&&st.profile&&st.profile.stats_vis;return v==='all'||v==='me'?v:'friends';};
async function setStatsVis(v){
  const st=acctState(),m=ui.modal;if(!st||!m||m.busy||!['all','friends','me'].includes(v)||statsVis()===v)return;
  m.busy=true;renderModal();
  try{const r=await C.rpc('set_stats_vis',{p:v});st.profile=Object.assign({},st.profile||{},{stats_vis:r&&r.stats_vis||v});saveCloud();Object.keys(boards).filter(k=>k.startsWith('card:')).forEach(k=>delete boards[k]);}
  catch(e){toast(t('acFail'),true);}
  m.busy=false;if(ui.modal===m)renderModal();
}
function accountHTML(m){
  let h=head(t('profile'));
  if(!acctOn()){
    h+=profileTop(myName()||t('youName'))+portraitPicker()+`<h3>${esc(t('account'))}</h3><p>${esc(t('acIntro'))}</p>`+gbtn()+
      (plusOpen()?`<nav class="mlines" style="margin-top:14px">${mline('plus','Yamb Café Plus',t('plusLine'))}</nav>`:'');
    if(!C||!C.available())h+=`<p class="fine" style="margin-top:10px">${esc(t('acNoNet'))}</p>`;
    return h+`<button type="button" class="btnInk" data-act="close">${esc(t('close'))}</button><p class="fine" style="margin-top:14px;text-align:center">${siteLinks()}</p>`;
  }
  if(m.del)return h+`<p><b>${esc(t('acDelQ'))}</b></p><p>${esc(t('acDelD'))}</p><button type="button" class="btnRed" data-act="acdelyes"${m.busy?' disabled':''}>${esc(t('acDelYes'))}</button><button type="button" class="btnInk" data-act="acdelno">${esc(t('keep'))}</button>`;
  const nm=m.acName!=null?m.acName:acctName(),shown=acctName()||t('playerAnon');
  const waiting=!acctState()||cloud.outbox.some(x=>x.u===cloud.uid)||!!(cloud.snap&&cloud.snap.u===cloud.uid);
  return h+profileTop(shown)+`<p class="fine profmail">${esc(cloud.me&&cloud.me.email||'')}</p>`+portraitPicker()+`
    <label class="field"><span>${esc(t('acName'))}</span><input id="acName" maxlength="16" autocomplete="nickname" autocapitalize="words" value="${esc(nm)}"></label>
    <button type="button" class="btnRed" data-act="acsave"${m.busy?' disabled':''}>${esc(t('acSave'))}</button>
    <p class="fine" style="margin-top:12px">${esc(waiting?t('acSyncWait'):t('acSyncOk'))}</p>
    <h3>${esc(t('visT'))}</h3><p class="fine">${esc(t('visD'))}</p><div class="seg vis" style="--n:3">${['all','friends','me'].map(v=>`<button type="button" data-act="statsvis" data-v="${v}" aria-pressed="${statsVis()===v}"${m.busy?' disabled':''}>${esc(t('vis_'+v))}</button>`).join('')}</div>
    ${plusOpen()?`<nav class="mlines" style="margin-top:14px">${mline('plus','Yamb Café Plus',hasPlus()?t('plusHave'):t('plusLine'))}</nav>`:''}
    <button type="button" class="btnInk" data-act="signout">${esc(t('acSignOut'))}</button>
    <button type="button" class="linkbtn" data-act="acdel">${esc(t('acDelete'))}</button>`;
}
function cloudIn(u,fresh){
  if(!C.mine&&!ui.adminAsked){ui.adminAsked=true;Promise.resolve(C.rpc('am_admin')).then(x=>{if(x===true)C.markMine();},()=>{});}   /* the admin's own play stays out of the numbers */
  if(cloud.uid!==u.id){
    cloud.uid=u.id;if(!(cloud.state&&cloud.state.u===u.id))cloud.state=null;
    /* what this device had before anyone signed in goes to the first account, once */
    if(!cloud.carriedBy){cloud.carriedBy=u.id;cloud.snap={u:u.id,stats:statsSnapshot()};}
    cloud.me=null;
  }
  cloud.me={id:u.id,email:u.email,name:(cloud.me&&cloud.me.name)||''};
  saveCloud();
  if(fresh){
    const after=store.get('jamb4-after');store.del('jamb4-after');
    const d=dailyToday(),res=stats.daily.results[d.day];
    if((after==='daily'||after==='result')&&res&&res.done)openModal('daily',{day:d.day});
    else if(after==='records')openModal('records');
    else if(after==='plus'&&plusOpen())openModal('plus');
    else if(after==='stolIn'&&prefs.stolRef)openModal('stolIn',{ref:prefs.stolRef,auto:true});
    else if(after==='prIn'&&prefs.prRef)openModal('prIn',{ref:prefs.prRef,auto:true});
    else if(after==='prijatelji')openModal('prijatelji');
    else if(after==='frpanel')openModal('frpanel');
    else if(after==='dar'&&prefs.gift)openModal('dar');
    else if(after==='stoli'||after==='stol')openModal('stoli');
    else if(after==='dvoboji'||after==='obavijesti'||after==='corr')openModal(after);
    else if(after)openModal('account');
  }
  acctUI();syncCloud(fresh);notifRefresh();frStart();
}
function cloudOut(){
  if(!cloud.uid)return;
  cloud.uid=null;cloud.me=null;cloud.state=null;saveCloud();
  Object.keys(boards).forEach(k=>delete boards[k]);
  clearTimeout(ui.frT);ui.frCard=null;frCardShow();delete boards.fr;frFab();
  if(ui.modal&&['stol','stoli','prijatelji','prIn'].includes(ui.modal.kind))renderModal();
  acctUI();
}
function cloudEvent(why){
  const u=C.user;
  if(why==='ready'){
    if(C.takeError())toast(t('acErr'),true);
    const fresh=!!u&&C.takeJustIn();
    if(fresh)C.event('signin');
    if(!fresh)store.del('jamb4-after');
    if(u)cloudIn(u,fresh);
    else if(cloud.uid&&!C.remembered())cloudOut();
    else acctUI();
  }else if(why==='in'){if(u)cloudIn(u,false);}
  else if(why==='out')cloudOut();
}
async function accountAct(act){
  const m=ui.modal;
  if(act==='signin'){
    if(!C||!C.available()){toast(t('acNoNet'),true);return;}
    store.set('jamb4-after',m?m.kind:'account');
    try{await C.signIn();}catch(e){store.del('jamb4-after');toast(t('acNoNet'),true);}
    return;
  }
  if(act==='signout'){if(prefs.notif)await notifOff();if(C)await C.signOut();cloudOut();closeModal();toast(t('acBye'));return;}
  if(!m||m.kind!=='account')return;
  if(act==='acdel'){m.del=true;renderModal();return;}
  if(act==='acdelno'){m.del=false;renderModal();return;}
  if(m.busy)return;
  if(act==='acsave'){
    const nm=String(($('acName')||{}).value||'').trim().slice(0,16);
    if(!nm){toast(t('acFail'),true);return;}
    m.busy=true;renderModal();
    try{
      const d=acctState(),p=await C.rpc('save_profile',{p_name:nm,p_avatar:publicPortrait()||null});
      if(d)d.profile=p;if(cloud.me)cloud.me.name=p&&p.name||nm;saveCloud();
      Object.keys(boards).forEach(k=>delete boards[k]);
      m.acName=null;toast(t('acSaved'));
    }catch(e){
      /* v15.11: the name belongs to another player; the database suggests a free one, put in the box to keep or change */
      const tk=/YC_NAME_TAKEN:([^\n"]{1,16})/.exec(String(e&&e.message||e));
      if(tk){m.acName=tk[1].trim();const ib=$('acName');if(ib)ib.value=m.acName;toast(t('acTaken',{name:m.acName}),true);}else toast(t('acFail'),true);
    }
    m.busy=false;acctUI();return;
  }
  if(act==='acdelyes'){
    m.busy=true;renderModal();
    try{
      const me=cloud.uid;await C.rpc('delete_my_account',{});
      cloud.outbox=cloud.outbox.filter(x=>x.u!==me);if(cloud.snap&&cloud.snap.u===me)cloud.snap=null;if(cloud.carriedBy===me)cloud.carriedBy=null;
      Object.values(stats.daily.results).forEach(r=>{if(r&&r.sent===me)delete r.sent;});saveStats();
      await C.signOut();cloudOut();closeModal();toast(t('acDeleted'));
    }catch(e){m.busy=false;renderModal();toast(t('acFail'),true);}
  }
}
if(C){
  C.on(cloudEvent);
  if(C.ready)cloudEvent('ready');
  window.addEventListener('online',()=>{syncCloud();});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&cloud.uid&&(!cloud.state||Date.now()-cloud.state.at>10*60000))syncCloud();});
}

/* ---------- start ---------- */
/* where this visit came from, for the visitor numbers: a game link, a ref= tag on a shared link, another site, or none */
function visitSource(q,gameCode,duel,rules){
  if(q.get&&q.get('d'))return 'push';
  if(gameCode)return 'link:table';if(duel)return 'link:duel';if(rules)return 'link:rules';if(q.get&&q.get('daily'))return 'link:daily';
  if(q.get&&q.get('stol'))return 'link:stol';if(q.get&&q.get('pr'))return 'link:friend';if(q.get&&q.get('inv'))return 'push';if(q.get&&q.get('dar'))return 'link:dar';
  /* the rules pages tag their link with #ref= (v12.9), so search engines only ever see the plain home page; older links use ?ref= */
  const hr=/^#ref=/.test(location.hash)?location.hash.slice(5):'';
  const ref=String(q.get&&q.get('ref')||hr||'').toLowerCase().replace(/[^a-z0-9_-]/g,'').slice(0,40);if(ref)return 'ref:'+ref;
  try{const r=document.referrer&&new URL(document.referrer);if(r&&r.hostname&&r.hostname!==location.hostname)return r.hostname.replace(/^www\./,'').slice(0,60);}catch(e){}
  return 'direct';
}
function start(){
  document.documentElement.lang=I.locale(prefs.lang);
  let q;try{q=new URLSearchParams(location.search);}catch(e){q=new Map();}
  const gameCode=cleanCode(q.get&&q.get('game')),duel=q.get&&q.get('duel'),rules=q.get&&q.get('rules'),plusQ=q.get&&q.get('plus');
  if(plusQ==='test'){prefs.plusTest=true;savePrefs();}
  const stolQ=String(q.get&&q.get('stol')||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6),darQ=String(q.get&&q.get('dar')||'').toUpperCase().replace(/[^A-Z0-9-]/g,'').slice(0,32);
  if(C)C.count('game',visitSource(q,gameCode,duel,rules),prefs.lang,isStandalone());
  if(FIRST_VISIT)firstStep('visit');
  const tagHash=/^#ref=/.test(location.hash);
  if(location.search||tagHash){try{history.replaceState(null,'',location.pathname+(tagHash?'':location.hash));}catch(e){}}
  const prQ=String(q.get&&q.get('pr')||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);
  if(prQ.length===6){prefs.prRef=prQ;savePrefs();showScreen('home');openModal('prIn',{ref:prQ});return;}
  if(stolQ.length===6){prefs.stolRef=stolQ;savePrefs();showScreen('home');openModal('stolIn',{ref:stolQ});return;}
  if(darQ.length>=6){prefs.gift=darQ;savePrefs();showScreen('home');openModal('dar');return;}
  const sess=loadOnline();
  if(gameCode&&gameCode.length===5&&!(sess&&sess.code===gameCode)){showScreen('home');openModal('online',{joinOnly:true,code:gameCode});return;}
  if(gameCode&&sess&&sess.code===gameCode){resumeOnline(sess);return;}
  if(duel){const o=readDuel(duel);showScreen('home');if(o&&o.i&&o.r!=null)openModal('duelIn',{o});else toast(t('badLink'),true);return;}
  if(rules){const r=readRules(rules);showScreen('home');if(r)openModal('rulesIn',{rules:r});return;}
  if(q.get&&q.get('daily')){showScreen('home');openModal('daily',{day:dailyToday().day});return;}   /* v15.17: from a shared Daily result */
  const dQ=q.get&&q.get('d');   /* opened from a notification */
  if(dQ==='duels'){showScreen('home');openModal('dvoboji');return;}
  if(dQ==='corr'){const id=String(q.get('c')||'').replace(/[^a-z0-9]/g,'').slice(0,10);showScreen('home');if(id)corrOpen(id);else openModal('corr');return;}
  if(dQ==='daily'){showScreen('home');startDaily();return;}
  if(plusOpen()&&(plusQ==='done'||plusQ==='back'||plusQ==='test')){showScreen('home');openModal('plus',{waiting:plusQ==='done'});if(plusQ==='done')plusWait();return;}
  if(prefs.screen==='game'&&prefs.mode){
    if(prefs.mode==='online'&&sess){resumeOnline(sess);return;}
    if(prefs.mode==='corr'&&prefs.corrId){showScreen('home');corrOpen(prefs.corrId);return;}
    const g=loadSlot(prefs.mode);if(g&&!g.over){openGame(g);return;}
  }
  showScreen('home');
}
start();
/* The newest version is fetched whenever the game is opened with a connection. A phone that keeps the game open for days
   asks again when it comes back to the front, and reloads on the home screen (never in the middle of a game). */
if('serviceWorker' in navigator&&location.protocol==='https:')window.addEventListener('load',()=>{
  const had=!!navigator.serviceWorker.controller;let asked=Date.now();
  navigator.serviceWorker.register('sw.js').then(reg=>{
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&Date.now()-asked>20*60000){asked=Date.now();try{reg.update().catch(()=>{});}catch(e){}}});
  }).catch(()=>{});
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!had||ui.fresh)return;ui.fresh=true;if(screen==='home'&&!ui.modal)location.reload();});
});
window.__jamb={maintForTest:n=>maintWindow(n),lobbyForTest:()=>({joined:lobby.joined,list:lobby.list.slice(),want:lobby.want,code:lobby.code}),mergeExtrasForTest:r=>mergeExtras(r),writeForTest:(c,r)=>writeCore(c,r),rollForTest:()=>rollCore(),sayForTest:(i,s,ms)=>sayText(i,s,ms),shownVersion,closeForTest:()=>closeModal(),frNow:()=>frLoad(true),takeOverForTest:()=>becomeReferee(),duelLinkForTest:()=>duelLink(),readDuelForTest:c=>readDuel(c),rulesCodeForTest:r=>rulesCode(r),get G(){return G;},get online(){return online;},net,ui,prefs,stats,get cloud(){return cloud;},boards};
})();

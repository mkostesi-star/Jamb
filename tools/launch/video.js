/* Launch video, 1080x1920, 30 pictures a second, only the game's own sounds.
   First film the game into tools/launch/film-<hr|en> with film.js, then: node tools/launch/video.js <hr|en> <out.mp4> [still seconds, comma separated] */
const {chromium}=require('playwright'),fs=require('fs'),os=require('os'),path=require('path'),{execFileSync}=require('child_process');
(async()=>{
  const [L,out,stills]=process.argv.slice(2),dir=fs.mkdtempSync(path.join(os.tmpdir(),'vid-')),b=await chromium.launch();
  const open=async()=>{const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.log(e.message));await p.goto('http://localhost:8090/tools/launch/video.html?l='+L);await p.evaluate(()=>ready());return p;};
  const p=await open(),{END,C,EV}=await p.evaluate(()=>({END:window.END,C:window.CUES,EV:window.EV}));
  if(stills){for(const s of stills.split(',')){await p.evaluate(t=>draw(t),+s);await p.screenshot({path:`${out}-${s}.jpg`,type:'jpeg',quality:88});}await b.close();return;}
  const N=Math.round(END*30),pages=[p,await open()];
  await Promise.all(pages.map(async(pg,k)=>{for(let i=k;i<N;i+=pages.length){await pg.evaluate(t=>draw(t),i/30);await pg.screenshot({path:`${dir}/${String(i).padStart(4,'0')}.jpg`,type:'jpeg',quality:94});}}));
  await b.close();
  /* sounds: [file, second, loudness] */
  const at=n=>C.T2+(n-C.F0)/30,S=[['bell',.35,.5],['page',C.T2,.5]];
  for(const e of EV){const t=at(e.n);
    if(e.name==='open'||e.name==='play')S.push(['woodtap',t,.4],['page',t+.05,.45]);
    if(e.name==='roll'){S.push(['spin-end',t+.03,.85]);[0,.09,.18].forEach((d,i)=>S.push(['clink',t+.79+d,i?.35:.65]));}
    if(e.name==='keep')S.push(['saucer',t,.7]);
    if(e.name==='cell')S.push(['tap',t,.4]);
    if(e.name==='write')S.push(['write',t,.55],['cheer-short',t+.25,.55]);}
  S.push(['page',C.T3,.5],['saucer',C.T3+.62,.8],['bell',C.T3+.85,.4]);
  const sfx=path.join(__dirname,'../../audio/sfx/'),f=S.map(([n,t,g],i)=>`[${i+1}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${g},adelay=${Math.round(t*1000)}:all=1[a${i}]`).join(';');
  execFileSync('ffmpeg',['-y','-loglevel','error','-framerate','30','-i',dir+'/%04d.jpg',...S.flatMap(s=>['-i',sfx+s[0]+'.mp3']),'-filter_complex',f+';'+S.map((_,i)=>`[a${i}]`).join('')+`amix=inputs=${S.length}:normalize=0,alimiter=limit=0.9,apad[a]`,'-map','0:v','-map','[a]','-t',String(N/30),'-c:v','libx264','-preset','medium','-crf','19','-pix_fmt','yuv420p','-c:a','aac','-b:a','160k','-movflags','+faststart',out],{stdio:'inherit'});
  fs.rmSync(dir,{recursive:true});console.log(out,N/30+' s');
})();

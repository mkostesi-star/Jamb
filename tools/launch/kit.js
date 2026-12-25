// The launch kit's pictures, from tools/launch/kit.html. Run in the repo root:
//   python3 -m http.server 8090 &  node tools/launch/kit.js <output folder> [piece]
const {chromium}=require('playwright'),fs=require('fs'),out=process.argv[2]||'/tmp/kit',only=process.argv[3];
const J=[];const j=(f,p,l,w,h,o={})=>J.push({f,p,l,w,h,...o});
for(const l of ['hr','en']){
  j(`1-otvorenje/teaser-post-${l}`,'teaser',l,1080,1350);j(`1-otvorenje/teaser-story-${l}`,'teaser',l,1080,1920);
  j(`1-otvorenje/open-post-${l}`,'open',l,1080,1350);j(`1-otvorenje/open-story-${l}`,'open',l,1080,1920);
  for(const n of [1,2,3])j(`2-kocke-dana/roll-${n}-post-${l}`,'roll',l,1080,1350,{n});
  j(`2-kocke-dana/roll-1-story-${l}`,'roll',l,1080,1920,{n:1});
  for(const [n,f] of [['mira','teta-mira'],['nono','djed-ivo'],['ema','mala-ema'],['joza','kum-ante'],['profesor','profesor']])j(`3-stalni-gosti/${f}-${l}`,'reg',l,1080,1350,{n});
  j(`4-objave/same-dice-${l}`,'same',l,1080,1080);j(`4-objave/real-jamb-${l}`,'real',l,1080,1080);
  j(`5-tisak/poster-A3-${l}`,'poster',l,1191,1684,{pdf:['297mm','420mm']});j(`5-tisak/coaster-${l}`,'coaster',l,1080,1080,{pdf:['94mm','94mm']});
}
j('6-profili/facebook-naslovna-v3','cover','hr',1640,855);j('6-profili/profilna-v3','avatar','hr',1024,1024);
(async()=>{const b=await chromium.launch();const pg=await b.newPage();
for(const x of J){if(only&&!x.f.includes(only))continue;
  await pg.setViewportSize({width:x.w,height:x.h});
  await pg.goto(`http://localhost:8090/tools/launch/kit.html?p=${x.p}&l=${x.l}&w=${x.w}&h=${x.h}${x.n?'&n='+x.n:''}`);await pg.waitForSelector('body[data-ready]');
  fs.mkdirSync(require('path').dirname(`${out}/${x.f}`),{recursive:true});
  await pg.screenshot({path:`${out}/${x.f}.jpg`,type:'jpeg',quality:92});
  if(x.pdf){await pg.addStyleTag({content:`@page{size:${x.pdf[0]} ${x.pdf[1]};margin:0}#c{zoom:${(parseFloat(x.pdf[0])/25.4*96/x.w).toFixed(5)}}`});await pg.pdf({path:`${out}/${x.f}.pdf`,width:x.pdf[0],height:x.pdf[1],printBackground:true,pageRanges:'1'});}
}await b.close();})();

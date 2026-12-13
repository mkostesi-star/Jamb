// Home pages per language (13 Dec 2026): /hr/, /sr/, /bs/, /sl/, /de/ are copies of index.html with their own title,
// description and text for search engines, links between them (hreflang), and the game opening in that language on a
// first visit. The game itself is the same: <base href="/"> makes every file come from the site's root.
// Run after every change to index.html (each release bumps ?v=):   node tools/home-pages.js
const fs=require('fs'),path=require('path');
const ROOT=path.join(__dirname,'..'),SITE='https://yambcafe.com/';
const L={
  en:{title:'Yamb Café · Jamb online, the classic dice game',
      desc:'Yamb Café: Yamb (Jamb), the classic dice game. Daily dice, fair duels, house rules, characters, a coach and a real-dice score sheet.',
      og:"The same dice for everyone each day, duels with friends, friends' tables and house rules. Free, in the browser.",
      ns:'Yamb (Jamb), the classic dice game: the Daily Yamb with the same dice for everyone, games against characters, with friends at one table or online, and house rules. Free to play, with everything open to everyone and nothing to buy.',
      js:'Yamb Café needs JavaScript to run.',loc:'en_GB'},
  hr:{title:'Jamb online · Yamb Café, klasična igra s kockama',
      desc:'Jamb online, besplatno: Dnevni Jamb s istim kockama za sve, igra protiv računala ili s prijateljima, dvoboji i kućna pravila. Najava, Ručna, Max i Min.',
      og:'Iste kocke za sve svaki dan, dvoboji s prijateljima, stolovi prijatelja i kućna pravila. Besplatno, u pregledniku.',
      ns:'Jamb, klasična igra s pet kocaka i listićem sa stupcima: Dnevni Jamb s istim kockama za sve, igra protiv likova, s prijateljima za jednim stolom ili svatko sa svog mobitela, i kućna pravila. Besplatno, sve otvoreno za sve, ništa se ne kupuje.',
      js:'Za Yamb Café treba uključiti JavaScript.',loc:'hr_HR'},
  sr:{title:'Jamb online · Yamb Café, klasična igra sa kockicama',
      desc:'Jamb online, besplatno: Dnevni Jamb sa istim kockicama za sve, igra protiv računara ili sa prijateljima, dvoboji i kućna pravila. Najava, Ručna, Maks i Min.',
      og:'Iste kockice za sve svakog dana, dvoboji sa prijateljima, stolovi prijatelja i kućna pravila. Besplatno, u pregledaču.',
      ns:'Jamb, klasična igra sa pet kockica i listićem sa kolonama: Dnevni Jamb sa istim kockicama za sve, igra protiv likova, sa prijateljima za jednim stolom ili svako sa svog telefona, i kućna pravila. Besplatno, sve otvoreno za sve, ništa se ne kupuje.',
      js:'Za Yamb Café treba uključiti JavaScript.',loc:'sr_RS'},
  bs:{title:'Jamb online · Yamb Café, klasična igra s kockicama',
      desc:'Jamb online, besplatno: Dnevni Jamb s istim kockicama za sve, igra protiv računara ili s prijateljima, dvoboji i kućna pravila. Najava, Ručna, Max i Min.',
      og:'Iste kockice za sve svaki dan, dvoboji s prijateljima, stolovi prijatelja i kućna pravila. Besplatno, u pregledniku.',
      ns:'Jamb, klasična igra s pet kockica i listićem s kolonama: Dnevni Jamb s istim kockicama za sve, igra protiv likova, s prijateljima za jednim stolom ili svako sa svog mobitela, i kućna pravila. Besplatno, sve otvoreno za sve, ništa se ne kupuje.',
      js:'Za Yamb Café treba uključiti JavaScript.',loc:'bs_BA'},
  sl:{title:'Jamb na spletu · Yamb Café, klasična igra s kockami',
      desc:'Jamb na spletu, brezplačno: Dnevni Jamb z enakimi kockami za vse, igra proti računalniku ali s prijatelji, dvoboji in hišna pravila.',
      og:'Enake kocke za vse vsak dan, dvoboji s prijatelji, mize prijateljev in hišna pravila. Brezplačno, v brskalniku.',
      ns:'Jamb, klasična igra s petimi kockami in listom s stolpci: Dnevni Jamb z enakimi kockami za vse, igra proti likom, s prijatelji za isto mizo ali vsak s svoje naprave, in hišna pravila. Brezplačno, vse odprto za vse, nič se ne kupuje.',
      js:'Yamb Café potrebuje JavaScript.',loc:'sl_SI'},
  de:{title:'Yamb online · Yamb Café, das klassische Würfelspiel',
      desc:'Yamb (Jamb) online und kostenlos: Tages-Yamb mit denselben Würfeln für alle, gegen den Computer oder mit Freunden, Duelle und Hausregeln.',
      og:'Jeden Tag dieselben Würfel für alle, Duelle mit Freunden, Freundestische und Hausregeln. Kostenlos, im Browser.',
      ns:'Yamb (Jamb), das klassische Würfelspiel mit fünf Würfeln und einem Block mit Spalten: Tages-Yamb mit denselben Würfeln für alle, gegen Figuren, mit Freunden an einem Gerät oder jeder an seinem eigenen, und Hausregeln. Kostenlos, alles offen für alle, nichts zu kaufen.',
      js:'Yamb Café braucht JavaScript.',loc:'de_DE'}
};
const url=l=>l==='en'?SITE:SITE+l+'/';
const alts=Object.keys(L).map(l=>`<link rel="alternate" hreflang="${l}" href="${url(l)}">`).join('\n')+`\n<link rel="alternate" hreflang="x-default" href="${SITE}">`;
const esc=s=>s.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
const one=(s,re,to,what)=>{if(!re.test(s))throw new Error('index.html: no '+what);return s.replace(re,to);};
let src=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
// the root page carries the links to the others, between markers so this can run again
const block=`<!-- hreflang (tools/home-pages.js) -->\n${alts}\n<!-- /hreflang -->`;
if(src.includes('<!-- hreflang (tools/home-pages.js) -->'))src=src.replace(/<!-- hreflang \(tools\/home-pages\.js\) -->[\s\S]*?<!-- \/hreflang -->/,block);
else src=one(src,/(<link rel="canonical" href="https:\/\/yambcafe\.com\/">)/,`$1\n${block}`,'canonical');
fs.writeFileSync(path.join(ROOT,'index.html'),src);
for(const l of Object.keys(L)){
  if(l==='en')continue;
  const x=L[l];let s=src;
  s=one(s,/<html lang="en">/,`<html lang="${l}">`,'html lang');
  s=one(s,/<meta charset="utf-8">/,`<meta charset="utf-8">\n<base href="/">\n<script>window.JAMB_LANG='${l}'</script>`,'charset');
  s=one(s,/<meta name="description" content="[^"]*">/,`<meta name="description" content="${esc(x.desc)}">`,'description');
  s=one(s,/<title>[^<]*<\/title>/,`<title>${esc(x.title)}</title>`,'title');
  s=one(s,/<link rel="canonical" href="[^"]*">/,`<link rel="canonical" href="${url(l)}">`,'canonical');
  s=one(s,/<meta property="og:title" content="[^"]*">/,`<meta property="og:title" content="${esc(x.title)}">\n<meta property="og:locale" content="${x.loc}">`,'og:title');
  s=one(s,/<meta property="og:description" content="[^"]*">/,`<meta property="og:description" content="${esc(x.og)}">`,'og:description');
  s=one(s,/<meta property="og:url" content="[^"]*">/,`<meta property="og:url" content="${url(l)}">`,'og:url');
  s=one(s,/(<noscript><div[^>]*>\s*<h1[^>]*>Yamb Café<\/h1>\s*)<p>[^<]*<\/p>\s*<p>[^<]*<\/p>/,`$1<p>${esc(x.ns)}</p>\n<p>${esc(x.js)}</p>`,'noscript text');
  s=s.replace(/href="(privacy|terms|rules)\/"/g,`href="$1/${l}/"`);
  fs.mkdirSync(path.join(ROOT,l),{recursive:true});
  fs.writeFileSync(path.join(ROOT,l,'index.html'),`<!-- Made by tools/home-pages.js from index.html: change index.html and run it again, never this file. -->\n`+s);
}
// the sitemap lists them
const sm=path.join(ROOT,'sitemap.xml');let x=fs.readFileSync(sm,'utf8');
for(const l of Object.keys(L))if(l!=='en'&&!x.includes(`<loc>${url(l)}</loc>`))x=x.replace(`<url><loc>${SITE}</loc></url>`,m=>m+`\n  <url><loc>${url(l)}</loc></url>`);
fs.writeFileSync(sm,x);
console.log('home pages written: '+Object.keys(L).filter(l=>l!=='en').map(l=>'/'+l+'/').join(' '));

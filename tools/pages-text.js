// The words of the privacy and terms pages, in English and Croatian. tools/pages.js turns them into pages.
// {{game}}, {{privacy}}, {{terms}} and {{rules}} become links to those pages in the same language.
module.exports={
privacy:{
en:{title:'Privacy · Yamb Café',h1:'Privacy',desc:'What Yamb Café keeps about you, where, and why.',date:'Yamb Café · updated 13 December 2026',back:'Back to the game',body:`
<p>Yamb Café is a dice game made by Ivan Kostešić, Croatia. This page says what the game keeps about you, where, and why. For questions or requests, write to <a href="mailto:hello@yambcafe.com">hello@yambcafe.com</a>.</p>

<div class="short">
<strong>In short</strong>
<ul>
<li>You can play without an account. Then your games stay on your device.</li>
<li>If you sign in with Google, the game keeps your name, your finished games and your scores, so they follow you to other devices and your best Daily Yamb scores can appear on the high scores.</li>
<li>Visits are counted without cookies and without knowing who you are.</li>
<li>No ads, no tracking cookies, and your data is never sold.</li>
</ul>
</div>

<h2>Playing without an account</h2>
<p>The game saves your games in progress, your settings and your records in your browser's storage on this device. They are not sent to us. Clearing the browser's data for yambcafe.com deletes them.</p>

<h2>Signing in with Google</h2>
<p>Sign-in is optional. When you sign in, we keep:</p>
<ul>
<li>your Google account's identifier, email address, name and profile picture link, which Google passes on when you sign in;</li>
<li>the name you choose for the high scores;</li>
<li>the painted portrait you pick for your profile, if you pick one, and whether you pinned yourself on the regulars' wall;</li>
<li>the friends' tables you sit at, your invite code for each, and whose invite code first brought you to a table;</li>
<li>your friends in the game, your friend code, and when you last had the game open;</li>
<li>your finished games: when, which mode and rules, the score, and whether you won;</li>
<li>the records this device had before you first signed in, so they are not lost;</li>
<li>for the Daily Yamb, your moves, so that the server can check your score is possible with that day's dice.</li>
</ul>
<p>When you send feedback from the game, we keep the message, the kind and stars you picked, the game's version, language and device type (such as iPhone · Safari), and your account if you are signed in. Only the café's owner reads it; it is kept for up to a year, and if you delete your account it stays without your name.</p>
<p>When something in the game breaks, or two phones cannot reach each other, the game sends us what failed and where, its version, the device type and its random device code (only to limit how many reports one device sends). No name and no account. We keep these 60 days, to find and fix faults.</p>
<p>On the high scores, other players see the name you chose, the painted portrait you picked (never your own photo) and your Daily Yamb scores. Tapping a player opens their portrait card, with the Šef sale badge if they earned it. If you switch on the regulars' wall, your name and portrait are also pinned on a wall that anyone who opens the game can see; switch it off and they come down at once. At a friends' table, only the people sitting there see each other's names, portraits and Daily Yamb scores for the day and the week. The friends who sat down with your code see their own progress towards your badge only as part of yours: you see their names and how many weeks in a row they have played. Your email address is never shown.</p>
<p>We use this to run the game you signed in for. The legal basis is providing the service you asked for (Article 6(1)(b) of the GDPR).</p>

<h2>Friend duels</h2>
<p>If you are signed in when you finish a duel, we keep it for 30 days: its random code, your score and the rules. Whoever plays it from your link, signed in or not, leaves the name they typed and their score under it, so that you see the result in the game. Of a friend who is not signed in we keep nothing else: only the game's random code for their device, so that playing the same duel twice counts once. Duels without signing in still travel only in the links you send.</p>

<h2>Friends</h2>
<p>When you are signed in you have a friend code of your own. Someone becomes your friend when they open your friend link or type your code and say yes, or when you both say yes after meeting at a friends' table. Your friends see your name, your portrait and whether you are in the café now: while the game is open, it tells our server about once a minute, and we keep only the time of the last one. When a friend calls you to a game, or sends you a duel, their score in today's Daily Yamb or a seat at their friends' table, we keep who sent what to whom, the code it needs, the rules, score or table name shown on it, and your answer (one of a few fixed answers, never a message you write), and delete it after two days. You can remove a friend at any time, and it removes you from their list too. Deleting your account removes all of it.</p>

<h2>Notifications</h2>
<p>Notifications are off until you switch them on, on each device separately. When you do, we keep, with your account: the address your browser gives for messages and its two keys, the game's language, your time zone, the hour you picked for the Daily Yamb reminder, and whether you want duel results. When a friend calls you to a game, a notification tells you who and which game. The messages go through your browser's own push service (Google for Chrome and Android, Apple for Safari and iPhone, Mozilla for Firefox, Microsoft for Edge), which sees only the address and a locked message it cannot read. Switch notifications off, or delete your account, and we delete all of this; if you block them in your phone's settings, we delete it the next time a message cannot be delivered.</p>

<h2>Games on several devices</h2>
<p>The moves of a game on several devices pass through our server at Supabase in Frankfurt, which hands each one to the other devices in that game. Nothing of it is stored there: when the game ends, nothing of it is left on the server. The devices in the game see the names the players typed and their portraits.</p>

<h2>Visitor numbers</h2>
<p>To know how many people play and which parts they use, the website counts visits and a few things done in the game:</p>
<ul>
<li>which page was opened, the site you came from (or that you came through a game link), the game's language, and whether it runs installed;</li>
<li>your country (only the country, taken from your internet address), whether the device is a phone, a tablet or a desktop, and the hour of the day;</li>
<li>games started and finished in each mode, and for a game: the rule set, the number of players, the computer opponents, how long it took, and how many hints and reactions were used;</li>
<li>installing the game, signing in and sharing a link.</li>
</ul>
<p>No cookies are set for this. To count each visitor only once a day, the counter in our database mixes your internet address and browser name with a random key that changes every day, and keeps only the resulting one-way code. The code cannot be turned back into your address. The next day the codes and the key are deleted, so visits on different days cannot be linked, and only the day's totals stay. The counts are never linked to your account, even when you are signed in.</p>
<p>For signed-in players we also count, from the finished games their accounts already keep, how many play again the following week. Only the totals are looked at.</p>
<p>To know whether players come back, the game also keeps, with its own scores on your device, the week of your first and of your last game, and which first steps are already behind you (a first game, a first finished game and so on). The first time you play in a week, it sends only one of three words: first time, again since last week, or again after a break, and how many weeks ago the first game was. Nothing that tells your device apart from others is sent. When a game is ended before its end, it also sends how much of the sheet was filled. Clearing the site's data removes these too.</p>
<p>The legal basis is our legitimate interest in knowing how the game is used, so that we can improve it (Article 6(1)(f) of the GDPR).</p>

<h2>Services the website uses</h2>
<ul>
<li><strong>Cloudflare</strong> hosts the website and answers for the yambcafe.com address. Like any web host, it sees your internet address when you open a page.</li>
<li><strong>Supabase</strong> stores accounts, scores and the visitor counts, on servers in Frankfurt, Germany, and passes on the moves of games on several devices. The game also asks it for the day's high scores, signed in or not, so it sees your internet address.</li>
<li><strong>Google</strong> handles the sign-in itself, under <a href="https://policies.google.com/privacy" rel="noopener">Google's privacy policy</a>.</li>
</ul>

<h2>How long we keep it</h2>
<p>Account data is kept until you delete your account. Deleting it removes your profile, your saved games and your scores at once. Visitor codes are deleted the next day; the daily totals are kept. What is stored on your device stays there until you clear it.</p>

<h2>Your rights</h2>
<p>You can ask for a copy of your data, ask us to correct or delete it, or object to how it is used, by writing to <a href="mailto:hello@yambcafe.com">hello@yambcafe.com</a>. You can also delete your account yourself in the game: Settings, Account, Delete my account. If you think your data is handled wrongly, you can complain to the Croatian data protection agency, <a href="https://azop.hr" rel="noopener">AZOP</a>, or to the agency in your own country.</p>

<h2>Children</h2>
<p>Signing in is for people aged 16 and over. Anyone can play without an account.</p>

<h2>Changes</h2>
<p>If anything here changes, we update this page and the date at the top. The <a href="{{terms}}">terms of use</a> are on their own page.</p>
`},

hr:{title:'Privatnost · Yamb Café',h1:'Privatnost',desc:'Što Yamb Café čuva o tebi, gdje i zašto.',date:'Yamb Café · ažurirano 13. prosinca 2026.',back:'Natrag u igru',body:`
<p>Yamb Café je igra s kockama koju je napravio Ivan Kostešić, Hrvatska. Ova stranica govori što igra čuva o tebi, gdje i zašto. Za pitanja i zahtjeve piši na <a href="mailto:hello@yambcafe.com">hello@yambcafe.com</a>.</p>

<div class="short">
<strong>Ukratko</strong>
<ul>
<li>Možeš igrati bez računa. Tada tvoje igre ostaju na tvom uređaju.</li>
<li>Ako se prijaviš Googleom, igra čuva tvoje ime, završene igre i rezultate, da te prate na drugim uređajima i da se tvoji najbolji rezultati Dnevnog Jamba mogu pojaviti na ljestvici.</li>
<li>Posjeti se broje bez kolačića i bez znanja tko si.</li>
<li>Nema oglasa ni kolačića za praćenje, a tvoji se podaci nikad ne prodaju.</li>
</ul>
</div>

<h2>Igra bez računa</h2>
<p>Igra sprema započete igre, postavke i rekorde u spremište preglednika na ovom uređaju. Ništa od toga ne šalje se nama. Brisanjem podataka preglednika za yambcafe.com sve se to briše.</p>

<h2>Prijava Googleom</h2>
<p>Prijava nije obavezna. Kad se prijaviš, čuvamo:</p>
<ul>
<li>oznaku tvog Google računa, adresu e-pošte, ime i poveznicu na profilnu sliku, koje Google prosljeđuje pri prijavi;</li>
<li>ime koje odabereš za ljestvicu;</li>
<li>naslikani portret koji odabereš za profil, ako ga odabereš, i jesi li se prikvačio na zid stalnih gostiju;</li>
<li>stolove prijatelja za kojima sjediš, tvoj kod za svaki od njih i čiji te kod prvi doveo za stol;</li>
<li>tvoje prijatelje u igri, tvoj kod za prijatelje i kad si zadnji put imao otvorenu igru;</li>
<li>tvoje završene igre: kada, koji način i pravila, rezultat i jesi li pobijedio;</li>
<li>rekorde koje je ovaj uređaj imao prije prve prijave, da se ne izgube;</li>
<li>za Dnevni Jamb tvoje poteze, da poslužitelj provjeri je li rezultat moguć s kockama tog dana.</li>
</ul>
<p>Kad pošalješ dojam iz igre, čuvamo poruku, vrstu i zvjezdice koje odabereš, verziju igre, jezik i vrstu uređaja (npr. iPhone · Safari) te tvoj račun ako si prijavljen. Dojmove čita samo vlasnik kafića; čuvaju se do godinu dana, a ako obrišeš račun, ostaju bez tvog imena.</p>
<p>Kad se u igri nešto pokvari ili se dva mobitela ne mogu povezati, igra nam šalje što nije uspjelo i gdje, svoju verziju, vrstu uređaja i nasumični kod uređaja (samo da ograniči koliko prijava šalje jedan uređaj). Bez imena i bez računa. Čuvamo ih 60 dana, da pronađemo i popravimo greške.</p>
<p>Na ljestvici drugi igrači vide ime koje si odabrao, naslikani portret koji si izabrao (nikad tvoju fotografiju) i tvoje rezultate Dnevnog Jamba. Dodir na igrača otvara njegov portret, sa značkom šefa sale ako ju je zaslužio. Ako uključiš zid stalnih gostiju, tvoje ime i portret prikvačeni su i na zid koji vidi svatko tko otvori igru; kad ga isključiš, odmah se skidaju. Za stolom prijatelja samo oni koji za njim sjede vide međusobno imena, portrete i rezultate Dnevnog Jamba za dan i tjedan. Kad prijatelji sjednu s tvojim kodom, ti vidiš njihova imena i koliko su tjedana zaredom igrali, kao dio svog puta do značke. Tvoja adresa e-pošte nikad se ne prikazuje.</p>
<p>To koristimo za igru za koju si se prijavio. Pravna osnova je pružanje usluge koju si zatražio (članak 6. stavak 1. točka (b) GDPR-a).</p>

<h2>Dvoboji</h2>
<p>Ako si prijavljen kad završiš dvoboj, čuvamo ga 30 dana: njegov nasumični kod, tvoj rezultat i pravila. Tko ga odigra s tvoje poveznice, prijavljen ili ne, ostavi uz njega ime koje je upisao i svoj rezultat, da ti rezultat vidiš u igri. Za prijatelja koji nije prijavljen ne čuvamo ništa drugo: samo nasumični kod igre za njegov uređaj, da se isti dvoboj odigran dvaput broji jednom. Dvoboji bez prijave i dalje putuju samo u poveznicama koje šalješ.</p>

<h2>Prijatelji</h2>
<p>Kad si prijavljen, imaš svoj kod za prijatelje. Netko ti postaje prijatelj kad otvori tvoj link za prijatelje ili upiše tvoj kod i kaže da, ili kad oboje kažete da nakon što ste se sreli za stolom prijatelja. Tvoji prijatelji vide tvoje ime, tvoj portret i jesi li sad u kafiću: dok je igra otvorena, javlja se našem serveru otprilike jednom u minuti, a čuvamo samo vrijeme zadnjeg javljanja. Kad te prijatelj pozove na partiju ili ti pošalje dvoboj, svoj rezultat u današnjem Dnevnom Jambu ili mjesto za svojim stolom prijatelja, čuvamo tko je što kome poslao, kod koji za to treba, pravila, rezultat ili ime stola koje piše na pozivu i tvoj odgovor (jedan od nekoliko gotovih odgovora, nikad poruku koju napišeš) i brišemo to nakon dva dana. Prijatelja možeš ukloniti kad god želiš, a time nestaješ i s njegove liste. Brisanjem računa briše se sve to.</p>

<h2>Obavijesti</h2>
<p>Obavijesti su isključene dok ih ne uključiš, na svakom uređaju posebno. Kad ih uključiš, uz tvoj račun čuvamo: adresu koju tvoj preglednik daje za poruke i njezina dva ključa, jezik igre, tvoju vremensku zonu, sat koji si odabrao za podsjetnik Dnevnog Jamba i želiš li rezultate dvoboja. Kad te prijatelj pozove na partiju, obavijest ti kaže tko te zove i u koju igru. Poruke idu preko servisa za obavijesti tvog preglednika (Google za Chrome i Android, Apple za Safari i iPhone, Mozilla za Firefox, Microsoft za Edge), koji vidi samo adresu i zaključanu poruku koju ne može pročitati. Isključiš li obavijesti ili obrišeš račun, sve to brišemo; blokiraš li ih u postavkama mobitela, brišemo ih kad sljedeća poruka ne može stići.</p>

<h2>Igre na više uređaja</h2>
<p>Potezi igre na više uređaja idu preko našeg poslužitelja kod Supabasea u Frankfurtu, koji svaki potez predaje ostalim uređajima u toj igri. Tamo se ništa ne sprema: kad igra završi, na poslužitelju od nje ne ostaje ništa. Uređaji u igri vide imena koja su igrači upisali i njihove portrete.</p>

<h2>Broj posjetitelja</h2>
<p>Da znamo koliko ljudi igra i koje dijelove koriste, stranica broji posjete i nekoliko radnji u igri:</p>
<ul>
<li>koja je stranica otvorena, s koje si stranice došao (ili da si došao preko poveznice na igru), jezik igre i radi li igra instalirana;</li>
<li>tvoju državu (samo državu, prema internetskoj adresi), je li uređaj mobitel, tablet ili računalo te sat u danu;</li>
<li>započete i završene igre u svakom načinu, a za igru: pravila, broj igrača, računalne protivnike, trajanje te broj korištenih savjeta i reakcija;</li>
<li>instaliranje igre, prijavu i dijeljenje poveznice.</li>
</ul>
<p>Za to se ne postavljaju kolačići. Da se svaki posjetitelj broji samo jednom dnevno, brojač u našoj bazi miješa tvoju internetsku adresu i naziv preglednika sa slučajnim ključem koji se mijenja svaki dan i čuva samo dobiveni jednosmjerni kod. Iz koda se tvoja adresa ne može vratiti. Sutradan se kodovi i ključ brišu, pa se posjeti iz različitih dana ne mogu povezati, a ostaju samo dnevni zbrojevi. Brojke se nikad ne povezuju s tvojim računom, ni kad si prijavljen.</p>
<p>Za prijavljene igrače iz završenih igara koje njihovi računi već čuvaju brojimo i koliko ih igra ponovno sljedećeg tjedna. Gledaju se samo zbrojevi.</p>
<p>Da znamo vraćaju li se igrači, igra uz svoje rezultate na tvom uređaju čuva i tjedan tvoje prve i tvoje zadnje igre te koji su prvi koraci već za tobom (prva igra, prva završena igra i slično). Prvi put kad u tjednu igraš, šalje samo jednu od tri riječi: prvi put, opet od prošlog tjedna ili opet nakon pauze, i prije koliko je tjedana bila prva igra. Ne šalje se ništa po čemu bi se tvoj uređaj razlikovao od drugih. Kad se igra prekine prije kraja, šalje i koliko je listić bio popunjen. Kad izbrišeš podatke stranice, brišu se i ovi.</p>
<p>Pravna osnova je naš legitimni interes da znamo kako se igra koristi, kako bismo je poboljšali (članak 6. stavak 1. točka (f) GDPR-a).</p>

<h2>Usluge koje stranica koristi</h2>
<ul>
<li><strong>Cloudflare</strong> poslužuje stranicu i adresu yambcafe.com. Kao svaki web poslužitelj, vidi tvoju internetsku adresu kad otvoriš stranicu.</li>
<li><strong>Supabase</strong> čuva račune, rezultate i broj posjetitelja na poslužiteljima u Frankfurtu, u Njemačkoj, i prenosi poteze igara na više uređaja. Igra ga pita i za dnevnu ljestvicu, bio ti prijavljen ili ne, pa vidi tvoju internetsku adresu.</li>
<li><strong>Google</strong> obavlja samu prijavu, prema <a href="https://policies.google.com/privacy?hl=hr" rel="noopener">Googleovim pravilima o privatnosti</a>.</li>
</ul>

<h2>Koliko dugo čuvamo</h2>
<p>Podaci računa čuvaju se dok ne izbrišeš račun. Brisanjem se odmah uklanjaju profil, spremljene igre i rezultati. Kodovi posjetitelja brišu se sutradan, a dnevni zbrojevi ostaju. Ono što je spremljeno na tvom uređaju ostaje dok ga ne izbrišeš.</p>

<h2>Tvoja prava</h2>
<p>Možeš zatražiti kopiju svojih podataka, njihov ispravak ili brisanje, ili se usprotiviti načinu na koji se koriste, pišući na <a href="mailto:hello@yambcafe.com">hello@yambcafe.com</a>. Račun možeš i sam izbrisati u igri: Postavke, Račun, Izbriši moj račun. Ako misliš da se s tvojim podacima postupa pogrešno, možeš se požaliti Agenciji za zaštitu osobnih podataka, <a href="https://azop.hr" rel="noopener">AZOP</a>, ili agenciji u svojoj zemlji.</p>

<h2>Djeca</h2>
<p>Prijava je za osobe od 16 godina naviše. Bez računa može igrati svatko.</p>

<h2>Promjene</h2>
<p>Ako se ovdje nešto promijeni, ažuriramo stranicu i datum na vrhu. <a href="{{terms}}">Uvjeti korištenja</a> nalaze se na zasebnoj stranici.</p>
`}
},

terms:{
en:{title:'Terms of use · Yamb Café',h1:'Terms of use',desc:'The few rules for playing Yamb Café, which is free.',date:'Yamb Café · updated 11 December 2026',back:'Back to the game',body:`
<p>Yamb Café is a dice game made by Ivan Kostešić, Croatia (“we” on this page). For anything here, write to <a href="mailto:hello@yambcafe.com">hello@yambcafe.com</a>.</p>

<div class="short">
<strong>In short</strong>
<ul>
<li>The game is free, and you can play without an account.</li>
<li>Everything in the game is free. There is nothing to buy and no ads.</li>
<li>If paid extras ever come, they will be new things; what is free now stays free.</li>
</ul>
</div>

<h2>The game</h2>
<p>Yamb Café is free to play in the browser on any device. We keep improving it, so parts of it may change. We do our best to keep it running, but cannot promise it is never interrupted.</p>

<h2>Accounts</h2>
<p>Signing in is optional and is for people aged 16 and over, one person per account. Choose a name others may see on the high scores: a name that insults someone or pretends to be someone else may be changed or removed. The same goes for the names of friends' tables. Inviting friends can earn the Šef sale badge, which has no other effect in the game. You can delete your account at any time in the game. How we handle your data is on the <a href="{{privacy}}">privacy page</a>.</p>

<h2>Fair play</h2>
<p>Daily Yamb scores are checked by playing your moves again with that day's dice. Scores or accounts that get around this may be removed from the high scores.</p>

<h2>Free to play</h2>
<p>Everything in Yamb Café is free: every way to play, the computer players, the Daily Yamb and its replays, the portraits and the regulars' wall. There is nothing to buy, no subscription and no ads. If we ever add paid extras, they will be new things; nothing that is free today will be taken away or put behind a payment.</p>

<h2>If the game closes</h2>
<p>If we ever decide to close Yamb Café, we will say so in the game at least 30 days before.</p>

<h2>Liability</h2>
<p>Yamb Café is offered as it is, for fun. As far as the law allows, we are not liable for losses from using it or from it being unavailable. Your rights as a consumer under the law of your country stay as they are.</p>

<h2>Law and disputes</h2>
<p>These terms follow Croatian law. If something goes wrong, please write to us first; we answer within a few days. You can also turn to the consumer protection bodies and courts of your own country.</p>

<h2>Changes</h2>
<p>If these terms change, we update this page and its date.</p>`},

hr:{title:'Uvjeti korištenja · Yamb Café',h1:'Uvjeti korištenja',desc:'Nekoliko pravila za igru Yamb Café, koja je besplatna.',date:'Yamb Café · ažurirano 11. prosinca 2026.',back:'Natrag u igru',body:`
<p>Yamb Café je igra s kockama koju je napravio Ivan Kostešić, Hrvatska („mi“ na ovoj stranici). Za sve ovdje piši na <a href="mailto:hello@yambcafe.com">hello@yambcafe.com</a>.</p>

<div class="short">
<strong>Ukratko</strong>
<ul>
<li>Igra je besplatna i možeš je igrati bez računa.</li>
<li>Sve u igri je besplatno. Nema se što kupiti i nema reklama.</li>
<li>Ako ikad stignu plaćeni dodaci, bit će to nove stvari; ono što je sad besplatno, ostaje besplatno.</li>
</ul>
</div>

<h2>Igra</h2>
<p>Yamb Café se besplatno igra u pregledniku na bilo kojem uređaju. Stalno je poboljšavamo, pa se dijelovi mogu mijenjati. Trudimo se da radi bez prekida, ali to ne možemo obećati.</p>

<h2>Računi</h2>
<p>Prijava nije obavezna i namijenjena je osobama od 16 godina naviše, jedan račun po osobi. Odaberi ime koje drugi smiju vidjeti na ljestvici: ime koje nekoga vrijeđa ili se predstavlja kao netko drugi može se promijeniti ili ukloniti. Isto vrijedi za imena stolova prijatelja. Pozivanje prijatelja može donijeti značku šefa sale, koja u igri ništa drugo ne mijenja. Račun možeš izbrisati u igri kad god želiš. Kako postupamo s podacima, piše na <a href="{{privacy}}">stranici o privatnosti</a>.</p>

<h2>Poštena igra</h2>
<p>Rezultati Dnevnog Jamba provjeravaju se tako da se tvoji potezi odigraju ponovno s kockama tog dana. Rezultati ili računi koji to zaobilaze mogu se ukloniti s ljestvice.</p>

<h2>Besplatna igra</h2>
<p>Sve u Yamb Caféu je besplatno: svi načini igre, računalni igrači, Dnevni Jamb i njegova ponavljanja, portreti i zid stalnih gostiju. Nema se što kupiti, nema pretplate ni reklama. Ako ikad dodamo plaćene dodatke, bit će to nove stvari; ništa što je danas besplatno neće se oduzeti niti staviti iza plaćanja.</p>

<h2>Ako se igra zatvori</h2>
<p>Ako ikad odlučimo zatvoriti Yamb Café, javit ćemo to u igri najmanje 30 dana prije.</p>

<h2>Odgovornost</h2>
<p>Yamb Café nudi se takav kakav jest, za zabavu. Koliko zakon dopušta, ne odgovaramo za štetu zbog korištenja igre ili njezine nedostupnosti. Tvoja potrošačka prava prema zakonu tvoje zemlje ostaju netaknuta.</p>

<h2>Pravo i sporovi</h2>
<p>Na ove uvjete primjenjuje se hrvatsko pravo. Ako nešto pođe po zlu, molimo te da nam se prvo javiš; odgovaramo u nekoliko dana. Možeš se obratiti i tijelima za zaštitu potrošača i sudovima u svojoj zemlji.</p>

<h2>Promjene</h2>
<p>Ako se ovi uvjeti promijene, ažuriramo stranicu i datum.</p>`}
}
};

/* NAOMIX Lernen: forms of every verb, adjective and noun in the lessons, built by rule.
   Verbs: Präsens, Präteritum, Perfekt, Plusquamperfekt, Futur I, Konjunktiv II, Imperativ.
   Irregular verbs come from the list below; prefixes (separable / inseparable), -ieren, sich, e-insertion are handled by rule.
   Adjectives: comparison and the three declension tables. Nouns: the four cases (with n-declension). */
var KJ=(function(){
'use strict';
// base infinitive: [du, er, Präteritum, Partizip II, aux (h/s)]  (du/er only when the stem changes)
var ST={
 sprechen:['sprichst','spricht','sprach','gesprochen','h'],stehen:['','','stand','gestanden','h'],sehen:['siehst','sieht','sah','gesehen','h'],
 bitten:['','','bat','gebeten','h'],bieten:['','','bot','geboten','h'],fahren:['fährst','fährt','fuhr','gefahren','s'],kommen:['','','kam','gekommen','s'],
 gehen:['','','ging','gegangen','s'],lesen:['liest','liest','las','gelesen','h'],schreiben:['','','schrieb','geschrieben','h'],essen:['isst','isst','aß','gegessen','h'],
 trinken:['','','trank','getrunken','h'],schlafen:['schläfst','schläft','schlief','geschlafen','h'],finden:['','','fand','gefunden','h'],
 nehmen:['nimmst','nimmt','nahm','genommen','h'],geben:['gibst','gibt','gab','gegeben','h'],sitzen:['','','saß','gesessen','h'],rufen:['','','rief','gerufen','h'],
 fangen:['fängst','fängt','fing','gefangen','h'],laden:['lädst','lädt','lud','geladen','h'],fliegen:['','','flog','geflogen','s'],laufen:['läufst','läuft','lief','gelaufen','s'],
 bleiben:['','','blieb','geblieben','s'],treffen:['triffst','trifft','traf','getroffen','h'],ziehen:['','','zog','gezogen','h'],waschen:['wäschst','wäscht','wusch','gewaschen','h'],
 schließen:['','','schloss','geschlossen','h'],helfen:['hilfst','hilft','half','geholfen','h'],steigen:['','','stieg','gestiegen','s'],fallen:['fällst','fällt','fiel','gefallen','s'],
 schwimmen:['','','schwamm','geschwommen','s'],hängen:['','','hing','gehangen','h'],liegen:['','','lag','gelegen','h'],tragen:['trägst','trägt','trug','getragen','h'],
 tun:['','','tat','getan','h'],sterben:['stirbst','stirbt','starb','gestorben','s'],wachsen:['wächst','wächst','wuchs','gewachsen','s'],verlieren:['','','verlor','verloren','h'],
 leihen:['','','lieh','geliehen','h'],halten:['hältst','hält','hielt','gehalten','h'],lassen:['lässt','lässt','ließ','gelassen','h'],messen:['misst','misst','maß','gemessen','h'],
 wiegen:['','','wog','gewogen','h'],binden:['','','band','gebunden','h'],empfehlen:['empfiehlst','empfiehlt','empfahl','empfohlen','h'],schieben:['','','schob','geschoben','h'],
 beginnen:['','','begann','begonnen','h'],gewinnen:['','','gewann','gewonnen','h'],weisen:['','','wies','gewiesen','h'],heben:['','','hob','gehoben','h'],
 gleichen:['','','glich','geglichen','h'],singen:['','','sang','gesungen','h'],reiten:['','','ritt','geritten','s'],genießen:['','','genoss','genossen','h'],
 scheinen:['','','schien','geschienen','h'],brechen:['brichst','bricht','brach','gebrochen','h'],streiten:['','','stritt','gestritten','h'],werben:['wirbst','wirbt','warb','geworben','h'],
 scheiden:['','','schied','geschieden','h'],riechen:['','','roch','gerochen','h'],schneiden:['','','schnitt','geschnitten','h'],braten:['brätst','brät','briet','gebraten','h'],biegen:['','','bog','gebogen','s'],
 schlagen:['schlägst','schlägt','schlug','geschlagen','h'],heißen:['','','hieß','geheißen','h'],vergessen:['vergisst','vergisst','vergaß','vergessen','h'],
 bringen:['','','brachte','gebracht','h'],denken:['','','dachte','gedacht','h'],kennen:['','','kannte','gekannt','h'],nennen:['','','nannte','genannt','h'],
 rennen:['','','rannte','gerannt','s'],wissen:['weißt','weiß','wusste','gewusst','h'],backen:['','','backte','gebacken','h'],
 haben:['hast','hat','hatte','gehabt','h'],werden:['wirst','wird','wurde','geworden','s'],sein:['bist','ist','war','gewesen','s'],
 können:['kannst','kann','konnte','gekonnt','h'],müssen:['musst','muss','musste','gemusst','h'],wollen:['willst','will','wollte','gewollt','h'],
 dürfen:['darfst','darf','durfte','gedurft','h'],sollen:['sollst','soll','sollte','gesollt','h'],mögen:['magst','mag','mochte','gemocht','h']};
var MOD={können:'kann',müssen:'muss',wollen:'will',dürfen:'darf',sollen:'soll',mögen:'mag',wissen:'weiß'};
// Konjunktiv II as one word (others use würde + infinitive)
var K2={haben:'hätte',sein:'wäre',werden:'würde',können:'könnte',müssen:'müsste',dürfen:'dürfte',sollen:'sollte',wollen:'wollte',mögen:'möchte',wissen:'wüsste',möchten:'möchte'};
// whole verbs whose aux differs from their base verb
var AUX={bekommen:'h',verstehen:'h',bestehen:'h',aufstehen:'s',gefallen:'h',ausziehen:'h',anziehen:'h',umziehen:'s',hochziehen:'h',reisen:'s',abreisen:'s',passieren:'s',
 stürzen:'s',begegnen:'s',folgen:'s',einschlafen:'s',aufwachen:'s',wandern:'s',joggen:'s',flüchten:'s',ausfallen:'s',umsteigen:'s',zurückkommen:'s',runterkommen:'s',
 abbiegen:'s',vergleichen:'h',überweisen:'h',übernehmen:'h',erfinden:'h',verschieben:'h',empfehlen:'h',weiterempfehlen:'h',verlieren:'h',vergessen:'h',unterhalten:'h'};
var SEP=['zusammen','zurück','herunter','weiter','kennen','runter','statt','fern','fest','hoch','krank','teil','nach','frei','ein','mit','weg','her','hin','los','auf','aus','ab','an','bei','vor','zu','um','weh'];
var INSEP=['be','ge','er','ver','zer','ent','emp','miss','über','unter','wieder','hinter'];
var PAST={sollte:'sollen',mochte:'mögen',war:'sein',hatte:'haben',konnte:'können',musste:'müssen',durfte:'dürfen',wollte:'wollen',ging:'gehen',kam:'kommen',fuhr:'fahren',sah:'sehen',las:'lesen',schrieb:'schreiben',
 sprach:'sprechen',aß:'essen',trank:'trinken',schlief:'schlafen',fand:'finden',gab:'geben',nahm:'nehmen',blieb:'bleiben',lief:'laufen',saß:'sitzen',stand:'stehen',half:'helfen',
 traf:'treffen',begann:'beginnen',wurde:'werden',wusste:'wissen',dachte:'denken',brachte:'bringen',gemacht:'machen',gekommen:'kommen',geblieben:'bleiben',gearbeitet:'arbeiten',
 gefahren:'fahren',gegangen:'gehen',gegessen:'essen',getrunken:'trinken',gesehen:'sehen',geschlafen:'schlafen',gekauft:'kaufen',getroffen:'treffen',angerufen:'anrufen',
 gefunden:'finden',verloren:'verlieren',angefangen:'anfangen',aufgestanden:'aufstehen',krankgeschrieben:'krankschreiben'};
var DATREFL=['wehtun','leisten','ansehen','brechen'];
var P=['ich','du','er/sie/es','wir','ihr','sie/Sie'],RA=['mich','dich','sich','uns','euch','sich'],RD=['mir','dir','sich','uns','euch','sich'];

var NOSEP=['antworten','beantworten','angeln','umarmen'],NOINS=['erben','beten'],WEAKINS=['bereiten'],GEINS=['gehören','gewöhnen','gefallen','gelingen'];
function parse(raw){var s=String(raw).trim(),refl=false,tail='';
  if(PAST[s])s=PAST[s];
  if(/^sich /.test(s)){refl=true;s=s.slice(5);}
  var w=s.split(/\s+/);
  if(w.length>1){
    if(w.length===2&&/^(aus|in|bei|auf|an|für|mit|von|zu|über|um)$/.test(w[1])){tail=w[1];s=w[0];}
    else if(/^(können|lassen)$/.test(w[w.length-1]))return null;
    else{var last=w[w.length-1];if(!/(en|ern|eln|tun)$/.test(last))return null;return{inf:last,refl:refl,tail:'',obj:w.slice(0,-1).join(' '),dat:refl};}
  }
  return{inf:s,refl:refl,tail:tail,obj:'',dat:refl&&DATREFL.some(function(x){return s===x||s.length>x.length&&s.slice(-x.length)===x;})};}
function split(inf){var sep='',ins='',inner=inf;
  if(!ST[inf]&&NOSEP.indexOf(inf)<0)for(var i=0;i<SEP.length;i++){var p=SEP[i];if(inf.indexOf(p)===0&&inf.length>=p.length+3){var rest=inf.slice(p.length);if(/^(en|ern|eln|n)$/.test(rest))continue;sep=p;inf=rest;break;}}
  inner=inf;
  if(!ST[inf]&&NOINS.indexOf(inf)<0){
    if(GEINS.indexOf(inf)>=0){ins='ge';inner=inf.slice(2);}
    else for(var j=0;j<INSEP.length;j++){var q=INSEP[j];if(q!=='ge'&&inf.indexOf(q)===0&&inf.length>q.length+3&&NOINS.indexOf(inf.slice(q.length))<0){ins=q;inner=inf.slice(q.length);break;}}}
  return{sep:sep,ins:ins,inf:inf,inner:inner};}
function stemOf(inf){return inf.replace(/(e?n)$/,'');}
function needE(stem){return /[dt]$/.test(stem)||/[^aeiouäöülrh][mn]$/.test(stem)&&!/(mm|nn)$/.test(stem);}
function presentWeak(inf){var st=stemOf(inf);
  if(/eln$/.test(inf)){var b=inf.slice(0,-1);return[b.slice(0,-2)+'le',b+'st',b+'t',inf,b+'t',inf];}
  if(/ern$/.test(inf)){var c=inf.slice(0,-1);return[c+'e',c+'st',c+'t',inf,c+'t',inf];}
  if(/tun$/.test(inf)){var t0=inf.slice(0,-3);return[t0+'tue',t0+'tust',t0+'tut',t0+'tun',t0+'tut',t0+'tun'];}
  var e=needE(st)?'e':'',s2=/(s|ß|z|x)$/.test(st)?'':'s';
  return[st+'e',st+e+s2+'t',st+e+'t',inf,st+e+'t',inf];}
function present(base){
  if(base==='sein')return['bin','bist','ist','sind','seid','sind'];
  if(base==='möchten')return['möchte','möchtest','möchte','möchten','möchtet','möchten'];
  if(base==='haben')return['habe','hast','hat','haben','habt','haben'];
  if(base==='werden')return['werde','wirst','wird','werden','werdet','werden'];
  var f=presentWeak(base),x=ST[base];
  if(MOD[base]){var m=MOD[base];return[m,x[0],m,f[3],stemOf(base)+'t',f[5]];}
  if(x&&x[0]){f[1]=x[0];f[2]=x[1];}
  return f;}
function praet(base){var x=ST[base];if(base==='möchten')return praet('wollen');
  if(x&&!/te$/.test(x[2])){var p=x[2],e=/[dt]$/.test(p)?'e':'',es=/[dt]$/.test(p)||/(s|ß|z)$/.test(p)?'e':'';
    return[p,p+es+'st',p,p+'en',p+e+'t',p+'en'];}
  var t=x?x[2]:(function(){var st=stemOf(base);if(/(eln|ern)$/.test(base))st=base.slice(0,-1);return st+(needE(st)?'e':'')+'te';})();
  return[t,t+'st',t,t+'n',t+'t',t+'n'];}
function partizipWeak(base,ins){var st=stemOf(base);if(/(eln|ern)$/.test(base))st=base.slice(0,-1);
  return(/ieren$/.test(base)||ins?'':'ge')+st+(needE(st)?'e':'')+'t';}
function impDu(v){ // the du-imperative of a plain (unprefixed) verb
  if(v==='sein')return 'sei';if(v==='haben')return 'hab';if(v==='werden')return 'werde';if(/tun$/.test(v))return v.slice(0,-3)+'tu';
  var x=ST[v],st=stemOf(v);
  if(x&&x[0]&&/i/.test(x[0])&&!/[äöü]/.test(x[0])&&/e/.test(st))return /(s|ß|z)en$/.test(v)?x[0].slice(0,-1):x[0].slice(0,-2);
  if(/eln$/.test(v))return v.slice(0,-3)+'le';if(/ern$/.test(v))return v.slice(0,-1)+'e';
  return st+(needE(st)?'e':'');}
function conj(raw){var p0=parse(raw);if(!p0)return null;
  var full=p0.inf,sp=split(full),base=sp.inf,ins=sp.ins,inner=sp.inner,strongInner=ins&&ST[inner]&&WEAKINS.indexOf(sp.inf)<0?inner:null,key=ST[base]?base:strongInner||base;
  var pres,pt,pII;
  if(strongInner){pres=present(inner).map(function(f){return ins+f;});pt=praet(inner).map(function(f){return ins+f;});pII=ins+ST[inner][3].replace(/^ge/,'');}
  else{pres=present(base);pt=praet(base);pII=ST[base]?ST[base][3]:base==='möchten'?'gewollt':partizipWeak(base,ins);}
  if(sp.sep)pII=sp.sep+pII;
  var aux=AUX[full]||(ST[key]?ST[key][4]:'h');if(p0.refl)aux='h';
  var R=p0.refl?(p0.dat?RD:RA):null,obj=p0.obj?' '+p0.obj:'',sep=sp.sep?' '+sp.sep:'',tail=p0.tail?' '+p0.tail+' …':'',infFull=base==='möchten'?'wollen':full;
  function pr(i){return R?' '+R[i]:'';}
  function main(f,i){return f+pr(i)+obj+tail+sep;}
  var habe=present(aux==='s'?'sein':'haben'),hatte=praet(aux==='s'?'sein':'haben'),werde=present('werden');
  var k2w=K2[key]||K2[base],k2=key==='sein'?['wäre','wärst','wäre','wären','wärt','wären']:k2w?[k2w,k2w+'st',k2w,k2w+'n',k2w+'t',k2w+'n']:null;
  var rows=P.map(function(pn,i){return[pn,main(pres[i],i),main(pt[i],i),habe[i]+pr(i)+obj+tail+' '+pII,hatte[i]+pr(i)+obj+tail+' '+pII,werde[i]+pr(i)+obj+tail+' '+infFull,
    k2&&!sp.sep?k2[i]+pr(i)+obj+tail:['würde','würdest','würde','würden','würdet','würden'][i]+pr(i)+obj+tail+' '+infFull];});
  var imp=null;
  if(!MOD[key]&&key!=='möchten'){var d=strongInner?ins+impDu(inner):ins&&!ST[base]?impDu(base):impDu(key);
    var sie=key==='sein'?'seien':sp.sep?base:full;
    imp=[['du',d+(R?' '+R[1]:'')+obj+tail+sep+'!'],['ihr',(key==='sein'?'seid':pres[4])+(R?' '+R[4]:'')+obj+tail+sep+'!'],['Sie',sie+' Sie'+(R?' sich':'')+obj+tail+sep+'!']];}
  return{inf:(p0.refl?'sich ':'')+(p0.obj?p0.obj+' ':'')+full+(p0.tail?' '+p0.tail:''),rows:rows,pII:pII,aux:aux==='s'?'sein':'haben',praet:pt[0],sep:sp.sep,irregular:!!ST[key],imp:imp,refl:p0.refl};}

/* ---------- adjectives ---------- */
var UML={alt:'ält',arm:'ärm',dumm:'dümm',groß:'größ',hart:'härt',jung:'jüng',kalt:'kält',klug:'klüg',krank:'kränk',kurz:'kürz',lang:'läng',scharf:'schärf',schwach:'schwäch',stark:'stärk',warm:'wärm',nah:'näh',oft:'öft',gesund:'gesünd',grob:'gröb',rot:'röt',schwarz:'schwärz'};
var IRR={gut:['besser','am besten'],viel:['mehr','am meisten'],gern:['lieber','am liebsten'],gerne:['lieber','am liebsten'],hoch:['höher','am höchsten'],nah:['näher','am nächsten'],groß:['größer','am größten'],bald:['eher','am ehesten']};
var NOTADJ=['zuerst','trotzdem','bisher','damit','entlang','gerade','früher','später','außer','gegenüber','genauso','mehr','besser','vorbei','stattdessen','halb','beide','lieber','geradeaus','zurück','weiter','irgendwann','nachher','vorher','sofort','dort','hier','oben','unten','draußen','drinnen','unterwegs','immer','etwa','überall','fast','sogar','dabei','dafür','deshalb','deswegen','also','eigentlich','natürlich','wirklich','vielleicht','wahrscheinlich','leider','zusammen','allein','alleine','stopp','ab','schade','super','lila','rosa','beige','bar','sonst','endlich','teurer','billiger','größer','kleiner','wärmer','kälter','schlechter','weniger','obwohl','bevor','nachdem','seitdem','sollte','mochte','zweihundert','passiert','anders','damals','niemals'];
function adjBase(a){return a==='hoch'?'hoh':/[^e]e$/.test(a)?a.slice(0,-1):/[^e]el$/.test(a)?a.slice(0,-2)+'l':/euer$|euer$/.test(a)?a.slice(0,-2)+'r':a;}
function comp(a){if(IRR[a])return[a,IRR[a][0],IRR[a][1]];var u=UML[a]||(/[^e]e$/.test(a)?a.slice(0,-1):a),b=/(el|er)$/.test(u)&&!/(eer)$/.test(u)?(u==='teuer'?'teur':/el$/.test(u)?u.slice(0,-2)+'l':u):u;
  var sup=/(d|t|s|ß|z|x|sch|tz)$/.test(u)&&!/(end)$/.test(u)?u+'esten':u+'sten';return[a,b+'er','am '+sup];}
var CASES=['Nominativ','Akkusativ','Dativ','Genitiv'];
var DEF={m:['der','den','dem','des'],f:['die','die','der','der'],n:['das','das','dem','des'],p:['die','die','den','der']};
var DEFE={m:['e','en','en','en'],f:['e','e','en','en'],n:['e','e','en','en'],p:['en','en','en','en']};
var IND={m:['ein','einen','einem','eines'],f:['eine','eine','einer','einer'],n:['ein','ein','einem','eines'],p:['keine','keine','keinen','keiner']};
var INDE={m:['er','en','en','en'],f:['e','e','en','en'],n:['es','es','en','en'],p:['en','en','en','en']};
var STRE={m:['er','en','em','en'],f:['e','e','er','er'],n:['es','es','em','en'],p:['e','e','en','er']};
function adj(a){a=String(a).trim();if(/\s/.test(a)||NOTADJ.indexOf(a)>=0||/(weise|mal|s)$/.test(a)&&!/(los|ös|is|aus|ass|uss|ess)$/.test(a))return null;
  var b=adjBase(a),c=comp(a);
  var t=function(art,end){return CASES.map(function(cs,i){return[cs].concat(['m','f','n','p'].map(function(g){return(art?art[g][i]+' ':'')+b+end[g][i];}));});};
  return{a:a,comp:c,def:t(DEF,DEFE),ind:t(IND,INDE),str:t(null,STRE)};}

/* ---------- nouns ---------- */
var NDEK=['Junge','Kollege','Kunde','Name','Mensch','Herr','Nachbar','Bauer','Held','Student','Praktikant','Assistent','Patient','Präsident','Journalist','Tourist','Polizist','Kandidat','Soldat','Löwe','Affe','Hase','Bär','Neffe','Franzose','Grieche','Bulgare','Experte','Kroate','Pole','Russe','Türke','Biologe','Psychologe','Elefant'];
function noun(raw){var m=String(raw).trim().match(/^(der|die|das) (.+)$/);if(!m)return null;var g={der:'m',die:'f',das:'n'}[m[1]],n=m[2],w=n.split(/\s+/).pop();
  var nd=g==='m'&&(NDEK.indexOf(w)>=0||/(ent|ant|ist|oge|at)$/.test(w)&&w.length>4&&!/(rat|at)$/.test(w.slice(-3))&&/(ent|ant|ist|oge)$/.test(w));
  var gen=g==='f'?n:/Bus$/.test(w)?n+'ses':nd?(w==='Herr'?n+'n':w==='Name'?n+'ns':/e$/.test(w)?n+'n':n+'en'):/(s|ß|x|z|sch)$/.test(w)?n+'es':/[^aeiou]$/.test(w)&&w.length<=4?n+'es':n+'s';
  var acc=nd?(w==='Herr'?n+'n':/e$/.test(w)?n+'n':n+'en'):n,dat=acc,plural=g==='f'&&false;
  return{g:g,art:m[1],n:n,nd:nd,rows:[['Nominativ (кој? што?)',DEF[g][0]+' '+n,IND[g][0]+' '+n,(g==='m'?'kein':g==='f'?'keine':'kein')+' '+n],
    ['Akkusativ (кого? што?)',DEF[g][1]+' '+acc,IND[g][1]+' '+acc,(g==='m'?'keinen':g==='f'?'keine':'kein')+' '+acc],
    ['Dativ (кому? каде?)',DEF[g][2]+' '+dat,IND[g][2]+' '+dat,(g==='f'?'keiner':'keinem')+' '+dat],
    ['Genitiv (чиј?)',DEF[g][3]+' '+gen,IND[g][3]+' '+gen,(g==='f'?'keiner':'keines')+' '+gen]]};}
return{conj:conj,adj:adj,noun:noun,P:P};
})();

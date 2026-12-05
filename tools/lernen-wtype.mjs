// Word class guess (noun/verb/adj/phrase/func/num/name). Same rules as wtype() in app.js: keep both in step.
var FUNC='an auf aus bei bis durch für gegen hinter in mit nach neben ohne seit über um unter von vor während wegen zu zwischen und oder aber denn sondern weil dass wenn ob als wie wann wo wohin woher warum was wer wen wem wessen welche welcher welches nicht nie immer oft manchmal meistens selten schon noch erst nur auch sehr ganz zu viel viele wenig hier dort da heute gestern morgen jetzt bald später spät früh dann danach vorher gleich sofort ja nein bitte danke doch mal etwa ungefähr inklusive minus plus werktags gleichzeitig vielleicht leider gern gerne lieber am im zum zur vom beim ich du er sie es wir ihr mein dein sein unser euer kein keine man jemand niemand alles nichts etwas oben unten links rechts vorne hinten draußen drinnen zusammen allein wieder schon fast genug dort drüben überall nirgends heraus hinein übermorgen vorgestern obwohl bevor nachdem seitdem stopp sonst alleine'.split(' ');
var MKNUM=['нула','еден','една','едно','два','две','три','четири','пет','шест','седум','осум','девет','десет','сто','илјада','милион','двапати','трипати','еднаш','прв','прва','втор','втора','трет','трета','двесте','триста','петстотини'];
var NOT_VERB=['übermorgen','vorgestern','gestern','morgen','oben','unten','hinten','neben','zwischen','gegen','wegen','sieben','eben','selten','offen','trocken','golden','eigen','verboten','geschlossen','gebrochen','gestohlen','verheiratet'];
function wtype(w){var de=String(w.de).trim(),mk=String(w.mk||'').trim(),lo=de.toLowerCase();
  if(/^(der|die|das) /.test(de))return 'noun';
  if(/[.!?…]$/.test(de)||/^[A-ZÄÖÜ]/.test(de)&&/\s/.test(de))return 'phrase';
  if(/^[A-ZÄÖÜ]/.test(de))return 'name';
  var words=lo.replace(/^sich /,'').split(/\s+/),head=words[0];
  var m0=mk.toLowerCase().split(/[\s\/(]/)[0];if(words.length===1&&(MKNUM.indexOf(m0)>=0||/(есет|наесет|стотини)$/.test(m0)||/^\d+$/.test(lo)))return 'num';
  if(/^(sollte|mochte|wollte|konnte|musste|durfte|hatte|war|wurde|wusste|dachte|brachte)$/.test(lo))return 'verb';
  if(words.length===1&&FUNC.indexOf(head)>=0)return 'func';
  var mk1=mk.toLowerCase().replace(/^се /,'').split(/[\s\/(]/)[0];
  if((/^sich /.test(lo)||words.length<=2&&(words.length===1||FUNC.indexOf(words[1])>=0))&&(/(en|ern|eln|tun)$/.test(head)||head==='sein')&&NOT_VERB.indexOf(head)<0&&(/(а|е|и)$/.test(mk1)||/^(му|ми|се|го|ја) /.test(mk.toLowerCase()))&&!/о$/.test(mk1))return 'verb';
  if(words.length===1&&((/(ев|ав|ов)$/.test(mk1)&&['нов','убав','здрав','крив','жив','прав','готов','лов'].indexOf(mk1)<0)||(/^ge/.test(lo)&&/(ил|ал|ел|ла|ло)$/.test(mk1))||(/en$/.test(lo)&&/(ил|ал|ол|ел)$/.test(mk1))))return 'verb';
  if(words.length>1)return 'phrase';
  return 'adj';}
export default wtype;

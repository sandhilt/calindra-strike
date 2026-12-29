import { readFileSync, writeFileSync } from 'node:fs';
let s=readFileSync('base3d-v19.html','utf8');
const r=(a,b,m=1)=>{const n=s.split(a).length-1;if(n!==m)throw Error(n+' x '+a.slice(0,90));s=s.split(a).join(b)};
const cut=(a,b,t)=>{const i=s.indexOf(a),j=s.indexOf(b,i);if(i<0||j<0||s.indexOf(a,i+1)>=0)throw Error('cut '+a);s=s.slice(0,i)+t+s.slice(j)};
// [x, z, floor, height over it, where people say they saw it]
r("const doors=[],RM=",`const CARD={azul:{nm:'azul',c:'#2f8bff',s:'■',opens:'armazém e arsenal',spots:[[880,-262,0,58,'no reator'],[-880,262,0,58,'no laboratório'],[-1070,-730,0,50,'no alojamento oeste'],[1070,730,0,50,'no alojamento leste']]},
 vermelho:{nm:'vermelho',c:'#e8352a',s:'✚',opens:'enfermaria e necrotério',spots:[[-1070,-730,0,50,'no alojamento oeste'],[1070,730,0,50,'no alojamento leste'],[400,110,-200,50,'no S1, lado leste'],[-400,-110,-200,50,'no S1, lado oeste']]},
 amarelo:{nm:'amarelo',c:'#e0a800',s:'▲',opens:'reator, laboratório e elevador até o S3',spots:[[1560,100,0,50,'no armazém'],[-1560,-100,0,50,'no arsenal'],[300,-250,-420,50,'no S2, lado leste'],[-300,250,-420,50,'no S2, lado oeste']]},
 comando:{nm:'de comando',c:'#a35bff',s:'★',opens:'todas as portas e o elevador até o S4',spots:[[-120,1190,0,50,'no necrotério'],[350,200,-640,50,'no S3, lado leste'],[-350,-200,-640,50,'no S3, lado oeste']]}};
const doors=[],RM=`);
r("[1008,-328,96,112,'x',16,'panel',null,m]","[1008,-328,96,112,'x',16,'card','amarelo',m]");
r("[-292,-1176,80,112,'z',16,'auto',null,e]","[-292,-1176,80,112,'z',16,k>0?'auto':'card',k>0?null:'vermelho',e]");
r("[1560,-352,100,112,'x',16,'auto',null,a]","[1560,-352,100,112,'x',16,'card','azul',a]");
r("color:key==='azul'?'#2f8bff':'#ff3426'","color:CARD[key].c");
cut("both(k=>{for(const[c,x,y,z]of[['azul',880","const lifts=[]","");
cut(" for(const c of cardM){c.g.rotation.y=t*1.5"," for(const l of lifts){const mv","");
r("const cs=Object.keys(cards);if(cs.length)h.push('Cartões: '+cs.join(' e '));","");
r("d.kind==='auto'?'#4fb4ff':'#ff3426')","d.kind==='auto'?'#4fb4ff':d.key&&!(d.no>0)?CARD[d.key].c:d.no>0&&Math.sin(t*30)<0?'#300':'#ff3426')");
r("if(d.seal||d.key||d.kind==='panel'||d.kind==='gate')","if(d.seal||d.kind==='panel'||d.kind==='gate')");
r("'E fecha a porta '+d.nm:d.key&&!cards[d.key]?'Porta '+d.nm+': precisa do cartão '+d.key:'E abre a porta '+d.nm","'E fecha a porta '+d.nm:'E abre a porta '+d.nm");
r("else if(!d.key||cards[d.key])d.want=1;else say('Acesso negado: falta o cartão '+d.key,3)","else d.want=1");
r("zapUse(it);","zapUse(it);cardUse(it);");
r("send=i=>{if(power>.5","send=i=>{if(here&&i>n&&power>.5&&!civWait(l)&&!liftPass(i))return;if(power>.5");
r("'E desce ao '+nm(n+1)","'E desce ao '+nm(n+1)+liftTag(n+1)");
r("const roundStart=who=>{roundOff();civReset();","const roundStart=who=>{roundOff();civReset();cardsDeal();");
r("conTick(dt,t);","conTick(dt,t);cardTick(dt,t);");r("conTick(1/30,t);","conTick(1/30,t);cardTick(1/30,t);");
r("let last=0;const frame=ms=>",readFileSync('v20-cards.js','utf8')+"let last=0;const frame=ms=>");
r("window.preview={consoles,","window.preview={CARD,cardM,cardsDeal,hasCard,swipe,inRoomOf,rooms,consoles,");
writeFileSync('base3d.html',s);

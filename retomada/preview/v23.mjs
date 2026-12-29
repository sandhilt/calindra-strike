// v23: loosens the helicopter escape. Reads the v22 page, writes the v23 page.
import { readFileSync, writeFileSync } from 'node:fs';
let s=readFileSync('base3d-v22.html','utf8');
const r=(a,b,m=1)=>{const n=s.split(a).length-1;if(n!==m)throw Error(n+' x '+a.slice(0,90));s=s.split(a).join(b)};
// fuel: one can is enough, and what was poured passes on to the replacement helicopter
r('const FUEL = { START: 40,','const FUEL = { START: 70,');
r("  const arriving = HC.s === 'called' || HC.s === 'landing';\n  if (arriving && !tankF.arriving) tankF.v = FUEL.START;\n  tankF.arriving = arriving;\n\n",'');
r('  tankF.arriving = false;\n','');
r('job: null, arriving: false, tanks','job: null, tanks');
r('abasteça o helicóptero com dois galões','abasteça o helicóptero com um galão');
// breakdowns: later after a landing, and fewer of them explode at once
r("heliSet('ok');HC.next=150+Math.random()*90;","heliSet('ok');HC.next=240+Math.random()*120;");
r('Math.random()<.65?heliBreak():heliFail()','Math.random()<.85?heliBreak():heliFail()');
// the first rescue of a round always arrives
r('const rescueFalls = () => Math.random()<.12;','let firstRescue = true;\nconst rescueFalls = () => {\n  if (firstRescue) { firstRescue = false; return false; }\n  return Math.random()<.12;\n};');
r('  tankF.v = FUEL.START;\n','  tankF.v = FUEL.START;\n  firstRescue = true;\n');
// satellite: fails less often, and bad weather only doubles the rate
r('const SAT = { MIN: 150, MAX: 260,','const SAT = { MIN: 240, MAX: 400,');
r('sat.next -= dt * (storm ? 3 : 1);','sat.next -= dt * (storm ? 2 : 1);');
writeFileSync('base3d.html',s);

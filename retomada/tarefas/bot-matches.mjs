const {Game}=await import('../../server/src/game.ts');const {seededRandom}=await import('../../server/test/helpers.ts');
const seed=+process.argv[2];const g=new Game({maxPlayers:12,matchMs:900000,podiumMs:5000,warmupMinPlayers:1,modes:'zumbi',maps:['base'],botFill:12,random:seededRandom(seed)});
const t0=performance.now();let last='',stay=new Map(),stuck=0,worst=0;const evs=new Set();
const me=g.join('H',0,0,()=>{});let tick=0;for(;tick<60*900&&performance.now()-t0<50000;tick++){const a=performance.now();g.update();worst=Math.max(worst,performance.now()-a);
 const ph=g.elimination.kind+'/'+g.zombieObjective.phase;const ps=[...g.players.values()];
 if(ph!==last){console.log(seed,(tick/60).toFixed(0)+'s',ph,'teams',ps.map(p=>p.team+(p.alive?'':'x')).join(' '),JSON.stringify(g.elimination).slice(0,140));last=ph}
 if(tick%600===0&&g.elimination.kind==='playing')for(const p of ps){const o=stay.get(p.id);if(o&&p.alive&&p.team===o.team&&Math.hypot(o.x-p.state.x,o.z-p.state.z,o.y-p.state.y)<20)stuck++;stay.set(p.id,{x:p.state.x,y:p.state.y,z:p.state.z,team:p.team})}
}
console.log(seed,'end',(tick/60).toFixed(0)+'s','ms/tick',((performance.now()-t0)/tick).toFixed(2),'worst',worst.toFixed(0),'stood10s',stuck);

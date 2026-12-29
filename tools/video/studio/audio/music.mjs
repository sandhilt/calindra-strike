import { work } from '../work.mjs'
work('daniel/music')
import { readFileSync, writeFileSync } from 'node:fs'
const {total,blocks:all,cues,silence,sounds,lines}=JSON.parse(readFileSync('../timeline.json'))
// a breath (b_x) belongs to the music of the block after it, so the theme starts before the voice
const blocks=all.flatMap((b,i)=>b.id.startsWith('b_')?[]:[{...b,start:all[i-1]?.id.startsWith('b_')?all[i-1].start:b.start}])
const R=48000, frame=t=>Math.round(t*R)
let N=frame(total), limit=N, mix=new Float32Array(2*N)
const {sin,exp,PI}=Math, tau=2*PI, hz=n=>440*2**((n-69)/12)
let seed=0xca11d2a, count=0
function rand(){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  return seed/4294967296
}
// Advance the original noise sequence without synthesizing replaced sections.
let skip=false
function voice(s,d,a,p,rise,fn){
  if(skip) return
  const start=Math.round(s*R), len=Math.round(d*R)
  if(start>=limit || len<=0) return
  for(let i=0;i<len && start+i<limit;i++){
    const t=i/R, x=Math.min(1,t/rise,(limit-start-i)/240,(len-i)/Math.min(.4*len,.24*R))
    const v=a*x*x*(3-2*x)*fn(t), j=2*(start+i)
    mix[j]+=v*Math.sqrt(1-p)
    mix[j+1]+=v*Math.sqrt(1+p)
  }
  count++
}
function tone(s,d,f,a,p=0,k=3,b=.2,slide=0,r=.004){
  voice(s,d,a,p,r,t=>{
    const q=tau*(f*t+.04*slide*(1-exp(-25*t)))
    return exp(-k*t)*(sin(q)+b*exp(-4*t)*(sin(2*q)+.45*sin(3*q)))
  })
}
function air(s,d,a,p,l,h,r=.003,k=0){
  if(skip){
    const n=Math.min(frame(d),limit-frame(s))
    for(let i=0;i<n;i++) rand()
    return
  }
  let u=0,v=0,w=0
  const fast=1-exp(-tau*h/R), slow=1-exp(-tau*l/R)
  voice(s,d,a*Math.sqrt(.5/fast),p,r,t=>{
    const z=2*rand()-1
    u+=fast*(z-u)
    v+=slow*(z-v)
    w+=fast*(u-v-w)
    return w*exp(-k*t)
  })
}
function bell(s,f,a,p,d=1){
  for(const [m,g] of [[1,1],[2.01,.22],[3.96,.08],[5.39,.035]])
    tone(s,d,f*m,a*g,p,3*Math.sqrt(m)/d,0)
}
function save(name){
  if(name!=='cover') for(const {from,to} of silence){
    fade(from)
    mix.fill(0,2*frame(from),2*frame(to))
    for(let i=0;i<480 && frame(to)+i<N;i++){
      const j=2*(frame(to)+i)
      mix[j]*=i/480
      mix[j+1]*=i/480
    }
  }
  const wav=Buffer.alloc(44+4*N)
  wav.write('RIFF')
  wav.write('WAVEfmt ',8)
  wav.write('data',36)
  for(const [i,v] of [[4,wav.length-8],[16,16],[24,R],[28,4*R],[40,4*N]])
    wav.writeUInt32LE(v,i)
  for(const [i,v] of [[20,1],[22,2],[32,4],[34,16]]) wav.writeUInt16LE(v,i)
  let peak=0
  for(let i=0;i<mix.length;i++){
    mix[i]*=Math.min(1,(mix.length-1-i)/(name==="cover"?480:19200))
    peak=Math.max(peak,Math.abs(mix[i]))
  }
  if(!(peak>0 && Number.isFinite(peak))) throw Error('Invalid mix')
  // Preserve the original LMS peak reference for all untouched sections.
  if(name==='music'||name==='cover') peak=Math.max(peak,2.1313650608062744)
  // Match the montage reference after the shared master gain.
  const closingBlock=blocks.find(b=>b.id==='close')
  const from=2*frame(closingBlock.start), to=2*frame(closingBlock.end)
  let max=0
  for(let i=0;i<mix.length;i++){
    const pcm=Math.round(mix[i]*22200/peak)
    let sample=pcm
    if(i>=from&&i<to){
      const v=Math.abs(pcm)*1.413
      // Round off only the highest transients below the score's PCM ceiling.
      sample=Math.round(Math.sign(pcm)*(v<=20000?v:20000+2200*Math.tanh((v-20000)/2200)))
    }
    wav.writeInt16LE(sample,44+i*2)
    max=Math.max(max,Math.abs(wav.readInt16LE(44+i*2)))
  }
  const seconds=wav.readUInt32LE(40)/wav.readUInt32LE(28)
  console.log(name+" before reference splice",seconds,20*Math.log10(max/32768),count,'voices')
  if(max>22200||max===0) throw Error('Invalid peak')
  // The delivered master peaks at 26540, beyond the generator's 22200 ceiling.
  // Preserve its mastering outside the montage and blend inside both cuts.
  const reference=readFileSync('music.v12a.wav')
  if(!wav.subarray(0,44).equals(reference.subarray(0,44))||reference.length!==wav.length)
    throw Error('Reference format or duration changed')
  reference.copy(wav,44,44,44+2*from)
  reference.copy(wav,44+2*to,44+2*to)
  const edge=frame(.01)
  for(let i=0;i<edge;i++){
    const weight=sin(.5*PI*i/(edge-1))**2
    for(const offset of [from+2*i,to-2-2*i]) for(const channel of [0,1]){
      const j=44+2*(offset+channel)
      wav.writeInt16LE(Math.round(reference.readInt16LE(j)*(1-weight)+wav.readInt16LE(j)*weight),j)
    }
  }
  writeFileSync(name+'.wav',wav)
  mix.fill(0)
  count=0

}

const chords={d:[38,53,57,60,64],b:[34,53,57,62,65],g:[31,53,58,62,69],
  a:[33,52,55,57,61],f:[29,52,57,60,65],c:[36,52,55,58,62],x:[38,50,57,62,65]}
const phrase=[69,72,74,77,76,72], answer=[69,67,65,64,62]
function hook(s,notes,g=1){
  notes.forEach((n,i)=>{
    const t=s+[0,.375,.5,.875,1.25,1.75][i]
    tone(t,.52,hz(n),.14*g,-.18,4)
    tone(t+.375,.45,hz(n)*1.003,.047*g,.56,5)
  })
}
function kick(t,a){tone(t,.39,51,a,0,9,.24,113)}
function snap(t,a){
  tone(t,.16,181,a*.53,-.09,21,.32,49)
  air(t,.21,a,.13,650,4700,.003,14)
}
function part(s,end,seq,style){
  const origin=s
  for(let j=0;s<end;s+=2,j++){
    const [root,...keys]=chords[seq[j%seq.length]]
    const span=Math.min(2,end-s), build=style==='build'
    const g=build?.5+.95*(s-origin)/(end-origin):1
    if(style==='pad'){
      for(const [i,n] of [root,...keys].entries())
        for(const p of [-.7,.7]) tone(s,span+1.6,hz(n)*(1+p*.004),i?.046:.09,p,.18,.14,0,1.1)
      bell(s+.45,hz(keys[j%4]+12),.068,j%2?.5:-.5,3)
      continue
    }
    const light=style==='toy', chip=style==='chip', heavy=style==='heavy'
    const sparse=style==='tick', drive=style==='drive'||build
    for(let i=0;i<8*span;i++){
      const t=s+i/8, n=keys[[0,2,1,3,2,1,3,0][((i>>1)+j%2)%8]]
      const p=i%4?.48:-.48
      if((light?[0,10]:heavy?[0,3,6,8,12]:sparse?[0,10]:drive?[0,4,8,12]:[0,6,8,14]).includes(i)){
        kick(t,(light||sparse?.23:.48)*g)
        tone(t,.36,hz(root+(i===6?12:0)),.24*g,0,2,heavy?.78:.32)
      }
      if(chip){
        if(i%8!==7) voice(t,.105,.107,p,.002,u=>Math.tanh(3*sin(tau*hz(n+(i%2?12:0))*u))*exp(-11*u))
      }else if(light||sparse){
        if(i%2===0) tone(t+(light&&i%4?.04:0),.21,hz(n+(light?12:0)),light?.13:.072,p,10,.45,light?65:0)
      }else if([0,6,11].includes(i)&&(!heavy||i===0)){
        keys.forEach((v,k)=>tone(t+k*.009,heavy?1.8:.55,hz(v),.075*g,(k-1.5)*.35,heavy?.6:3,.27))
      }
      if(!light&&!sparse&&(heavy?i===8:i%8===4)) snap(t,.25*g)
      if(!sparse&&i%2===0) air(t,.105,.1*g,p,4600,10500,.002,16)
      if(style==='snow'&&i%2===0) bell(t,2900+rand()*900,.029,p,.18)
      if(build&&i%(g<.8?4:g<1.1?2:1)===0) snap(t,.15*g)
    }
    if(span===2&&!chip&&!sparse&&!heavy&&j%4<2) hook(s,j%4?answer:phrase,g)
  }
}
function fade(end){
  for(let i=0;i<720 && i<frame(end);i++){
    const j=2*(frame(end)-1-i)
    mix[j]*=i/720
    mix[j+1]*=i/720
  }
}
function rise(t,d,a){
  if(d<=0) return
  for(const p of [-.68,.68]) air(t,d,a,p,380,6400,d*.84)
  voice(t,d,a*.35,0,d*.85,u=>sin(tau*(100*u+310*u*u/d)))
}
function impact(t){
  kick(t,.58)
  air(t,.84,.31,.18,2600,11200,.002,4)
  tone(t,.78,79,.21,0,5,.45,150)
}
function clap(t,g){
  for(const p of [-.6,0,.6]) air(t+.016*(p+1),.2,.24*g,p,730,4400,.002,19)
}
function reed(t,n,d,a,p,drive){
  voice(t,d,a,p,.024,u=>{
    const q=tau*hz(n)*u+.12*sin(32*u)
    return Math.tanh(drive*(sin(q)+.46*sin(2*q)+.26*sin(3*q)))*exp(-1.7*u)
  })
}
// Sixteenth-note grids. Each variation can restart on a cue between bars.
const modes={
  ctf:[152,41,[0,-2,-5,-7]], almoco:[108,36,[0,5,2,-5]],
  defuse:[120,28,[0,0,1,-2]], bf:[196,28,[0,1]], fix:[96,28,[0,5,7,0]],
  telas:[112,28,[0,3,5,1]], carrapeta:[96,34,[0,5,7,3]],
  lms:[72,33,[0,0,-4,-2]], gincana:[128,31,[0,5,7,0]]
}
const reveals=new Set(['ctf','almoco','defuse','carrapeta','lms','gincana'])
function theme(id,start,end,origin,variant=false){
  const [bpm,key,changes]=modes[id], step=15/bpm/(variant?2:1)
  for(let k=0;start+k*step<end;k++){
    const t=start+k*step,i=k%16,j=k>>4,r=key+changes[j%changes.length]
    const g=t-origin<6||id==='bf'?1:variant?.88:.59
    const p=i%4?.54:-.54, on=(...beats)=>beats.includes(i)
    const bass=(n=0,d=.31,b=.28)=>tone(t,d,hz(r+n),.29*g,0,2,b)
    const hat=()=>air(t,.085,.12*g,p,4500,11200,.001,21)
    if(id==='ctf'){
      if(on(0,3,6,10,12)) kick(t,.49*g)
      if(on(0,3,7,10,13,15)) bass(on(7,15)?12:0,step*1.65,.7)
      if(on(4,12)) snap(t,.33*g)
      if(i%2||on(6,14)) hat()
      if(on(0,2,5,9,11,14)){
        const f=hz(r+36+[0,7,3,10][(i+j)%4])
        voice(t,.115,.115*g,p,.003,u=>Math.tanh(4*sin(tau*f*u))*exp(-13*u))
      }
    }else if(id==='almoco'){
      if(i%4===0){
        tone(t,.38,i%8?66:91,(i%8?.52:.34)*g,0,8,.31,47)
        bass(i%8?0:7,3*step)
      }
      if(on(0,2,3,5,7,8,10,13,14)){
        air(t,.07,.22*g,-.38,1500,8200,.002,40)
        tone(t,.085,382,.16*g,-.38,34,.5,140)
      }
      if(on(0,3,6,10,12)) bell(t,on(3,10)?810:540,.14*g,.63,.18)
      if(on(1,4,7,9,12,15))
        tone(t,.24,hz(r+24+[4,7,9,12][(i+j)%4]),.16*g,-.21,13,.8,35)
    }else if(id==='carrapeta'){
      if(on(0,3,6,8,14)){kick(t,.56*g);bass(0,.46,variant?1:.42)}
      if(on(4,12)) snap(t,.42*g)
      if(on(0,6,12)) for(const n of [12,19,24])
        reed(t,r+n,.47,.102*g,(n-18)/10,variant?7:1.35)
      if(!i) for(const a of [-.76,.76]) for(const n of [24,28,31])
        tone(t,16*step,hz(r+n)*(1+a*.005),.047*g,a,.32,.35,0,.34)
    }else if(id==='lms'){
      if(on(0,8)) kick(t,.61*g)
      if(i%4<2) tone(t,.24,i%4?58:46,(i%4?.28:.43)*g,0,14,.2,22)
      if(!i) bass(0,1.7,.12)
      if(on(0,6,11)){
        const f=hz(r+(i===6?19:i?15:12))
        tone(t,.84,f,.21*g,-.3,4,1.08,57)
        tone(t+.29,.88,f*.996,.08*g,.76,3,.6,12)
      }
    }else if(id==='gincana'){
      if(on(0,2,8,10)){
        kick(t,.53*g);bass(i%8?7:0,.23,.52)
        air(t,.29,.44*g,0,80,560,.005,11)
      }
      if(on(4,12,15)) clap(t,g)
      if(on(0,3,8,10,12)) for(const det of [-.09,0,.09])
        reed(t,r+24+(i<8?i?7:0:i===12?0:5)+det,.26,.063*g,(i<8?-.52:.52)+det,1.7)
    }else{
      const calm=id==='fix', clicks=id==='telas'
      if(i%(calm?4:2)===0||id==='bf'){
        hat()
        tone(t,.118,hz(r+24+(i%4?7:0)),.145*g,p,19,.38)
        if(clicks) clack(t,p,.14)
      }
      if(on(0,6,8,14)){
        kick(t,(calm||clicks?.28:.49)*g)
        bass(0,.65,.09)
      }
      if(on(0,2,10,12)){
        const f=hz(r+36+(i%4?(calm?4:1):0))
        if(calm||clicks) bell(t,f*2,.13*g,p,calm?.8:.21)
        else tone(t,.22,f,.135*g,p,5,.72,-22)
      }
      if(id==='bf'&&i%4===2) snap(t,.36)
    }
  }
}
const styles={
  open:['dbgax','keys'],shop:['dbfcga','drive'],life:['fcbadbg','toy'],
  natal:['bgcad','snow'],zpc:['fcbgga','toy'],detail:['xdbga','tick'],
  reload:['xga','heavy'],move:['dbfcga','drive'],fun:['fc','toy'],
  agents:['xbgaxfga','chip'],day:['fbcdg','pad'],sky:['gxbdgba','pad'],
  sons:['f','keys'],lojas:['fcbadbg','toy'],miudos:['cfgb','toy'],pecas:['dbxa','drive'],poder:['xga','heavy'],chao:['xd','tick'],locutor:['dbx','heavy'],
  radio:['fcga','tick'],plateia:['fbcd','toy'],graficos:['xbga','chip'],forja:['xgbx','heavy'],konami:['fcga','chip'],mais:['dbfc','drive'],mapas:['dbfcga','drive'],
  vulcao:['xgbga','heavy'],erupcao:['xgxba','heavy'],trajes:['fcbgda','toy'],molhado:['gbdga','pad'],close:['dbfgbaa','build']
}
function section({id,start:s,end:e}){
  const cue=kind=>cues.find(c=>c.kind===kind&&c.time>=s&&c.time<e)?.time??e
  limit=frame(e)
  if(reveals.has(id)) impact(s)
  if(modes[id]){
    const cut=id==='almoco'?Math.max(s,e-4):id==='carrapeta'?cue('fire'):id==='defuse'?cue('boom'):e
    limit=frame(cut)
    theme(id,s,cut,s)
    if(cut<e){
      fade(cut)
      limit=frame(e)
      if(id!=='defuse') theme(id,cut,e,s,true)
    }
  }else if(id==='arsenal'){
    const beat=1 // one gun per second, the breath before them included
    for(let j=0;s+j*beat<e;j++){
      const t=s+j*beat
      kick(t,.64)
      tone(t,.72,hz([38,34,31,33][(j>>3)%4]),.34,0,2,.76)
      clack(t,.34,.32)
      snap(t+beat/2,.31)
      for(let k=0;k<4;k++) air(t+k*beat/4,.1,.11,-.42,3200,9000,.002,17)
      if(j%4===3) snap(t+beat*.875,.19)
    }
  }else if(id==='fx'){
    for(let t=s,j=0;t<e;t+=4,j++){
      kick(t,.38)
      tone(t,3.9,hz([38,34,31,33][j%4]),.28,0,.57,.27)
      for(const p of [-.84,.84]) tone(t+1+p*.28,3,146+p*.5,.09,p,.61,.12,0,.52)
      air(t+2,.88,.16,.48,300,1800,.015,4)
    }
  }else if(id==='jam'){
    const t=cue('bolt')
    part(s,t,'xd','tick')
    skip=true
    impact(t)
    part(t,e,'xa','heavy')
  }else if(id==='end'){
    impact(s)
    hook(s,[69,72,74,77,76,74])
    for(const [i,n] of [38,50,57,62,65,69,76].entries())
      tone(s+i*.027,e-s,hz(n),i?.104:.28,i?(i-3)*.19:0,1,.22)
    bell(s+1.75,hz(74),.112,.21,3)
    // Answer the hook on A7, then let D minor ring into the final fade.
    for(const [j,n] of [45,52,61,67].entries())
      tone(s+3+j*.06,1.5,hz(n),.108,(j-1.5)*.35,1,.15)
    for(const [j,n] of [38,50,57,65,69,74].entries())
      tone(s+4.5+j*.05,3.45-j*.05,hz(n),j?.114:.23,j?(j-3)*.32:0,1.05,.18)
    bell(s+5,hz(86),.055,.32,2.9)
  }else{
    part(s,e,...(styles[id]??['dbga','keys']))
    if(id==='sky'||id==='close'){
      const d=Math.min(e-s,id==='sky'?8:6)
      rise(e-d,d,id==='sky'?.2:.45)
      if(id==='close') hook(Math.max(s,e-2),[64,67,69,73,76])
    }
  }
  fade(e)
}
// BPM, pedal, extra drum strokes, point where the pulse doubles.
const march={
  defuse:[96,28,[],.62], lms:[112,33,[3,11,14],.26],
  arsenal:[60,30,[],.66], poder:[92,31,[6,14],.55],
  reload:[116,34,[3,10],.4], forja:[100,29,[6,7,14],.48],
  vulcao:[108,28,[3,6,11,15],.2], erupcao:[116,28,[3,7,10,14],.38], locutor:[88,33,[],.8],
  jam:[120,32,[3,7,10],.32]
}
const slam={carrapeta:[123,34],fx:[120,30],sky:[92,31],close:[120,33]}

function pulse(t,n,d,a){
  const f=hz(n)
  voice(t,d,a,0,.012,u=>{
    const q=tau*f*u+.12*sin(32*u)
    const grit=Math.tanh(2.6*(sin(5*q)+.48*sin(8*q)+.28*sin(11*q)))
    return (.54*sin(q)+.63*grit)*exp(-1.7*u)
  })
}
function skin(t,a,p){
  tone(t,.31,222,a*.67,p,9,.35,74,.002)
  air(t,.082,a*2,p,1900,4300,.001,38)
}
function strike(t,a){
  kick(t,a*.54)
  skin(t+.006,a,0)
}
function brass(t,d,f,a,p){
  const h=Math.ceil(320/f)
  voice(t,d,a,p,.045,u=>{
    const q=tau*f*u+.35*sin(18*u)
    const buzz=sin(h*q)+.58*sin((h+1)*q)+.34*sin((2*h+1)*q)
    return (.55*sin(q)+Math.tanh(1.6*buzz))*exp(-.44*u)
  })
}
function pressure(id,s,e,hunt=false){
  const tactical=march[id], [bpm,key,fills,double]=tactical||slam[id]
  const step=15/bpm, guns=id==='arsenal', timer=id==='defuse'
  for(let k=0;s+k*step<e;k++){
    const t=s+k*step,i=k%16,bar=k>>4,x=(t-s)/(e-s),p=k%4<2?-.6:.6
    const tick=(level)=> {
      const a=level*1.85
      air(t,.064,a,p,5200,13500,.001,30)
      tone(t,.048,i%4?6890:4830,a*.29,-p,52,0)
    }
    if(hunt){
      if(e-t<.45) break
      if(!i){
        for(const side of [-.82,.82]){
          tone(t,Math.min(3.5,e-t-.4),hz(key+19)*(.998+side*.006),.065,side,.28,.1,0,.88)
          tone(t,Math.min(2,e-t-.4),4620+side*5,.008,side,.55,0,-60,.65)
        }
        strike(t,.42)
        pulse(t,key,.42,.32)
        brass(t,1.8,hz(key+19),.14,.3)
        tone(t+.39,.45,85,.09,.7,7,.1,30)
      }
      if(x>.38&&i%(x>.83?2:4)===0) pulse(t,key,.17,.21*x)
      if(i===10) tick(.12)
      continue
    }
    if(tactical){
      const g=(id==='locutor'?.68:1)*(timer?.45+.7*x:.86+.24*x)
      const stomp=i%4===0&&(!timer||x>.29||!i)
      if(stomp){
        strike(t,.54*g)
        tone(t+.018,.5,guns?96:77,.19*g,0,7,.32,67)
        if(guns) clack(t,.34,.36)
      }
      if(fills.includes(i)&&x>.18){
        tone(t,.32,i%2?114:89,.19*g,p,10,.45,52)
        skin(t,.34*g,p)
      }
      if(i%2===0||x>double){
        const a=i%2?.14:i%4?.29:.23
        pulse(t+(stomp?.048:0),key,step*(i%2||x>double?.81:1.38),a*g)
      }
      if(i%(x>double?1:2)===0) tick((i%4?.16:.3)*g)
      if((id==='forja'&&fills.includes(i))||(id==='reload'&&i===15)) tick(.48)
      if((i===8||(!i&&id==='vulcao'))&&(x>.2||id==='jam')){
        for(const side of [-.7,.7])
          brass(t,step*8,hz(key+(side<0?12:bar%2?15:19))*(1+side*.005),.135*g,side)
      }
      continue
    }
    // Leave the last two subdivisions empty before alternate downbeats.
    const lift=x>(id==='close'?.33:.7), stop=bar%2===1||id==='fx'
    if(stop&&i>=14) continue
    const g=(id==='sky'?.72:id==='fx'?.84:1)*(lift?1.12:.92)
    const drums=id==='close'?.32*g:g
    const root=key+(lift?[3,5,7,7][bar%4]:0)
    if(!i){
      for(const side of [-.74,.74]){
        const n=root+(side<0?12:lift?19:7)
        brass(t,step*12,hz(n)*(1+side*.006),.19*g,side)
        if(lift) tone(t,step*12,hz(root+16),.065*g,side,.42,.16,0,.43)
        else air(t,step*10,.064,side,4900,11500,step*5)
      }
    }
    if([0,6,8].includes(i)||(!stop&&i===14)){
      strike(t,.61*drums)
      pulse(t+.048,root,step*(i===0?3.35:1.48),.37*g)
    }
    if(i===4||i===12){
      tone(t,.34,220,.34*drums,0,11,.28,75)
      for(const side of [-.65,.65]) air(t+.009*(1+side),.23,.54*drums,side,4100,13200,.002,15)
    }
    if((lift&&i%2)||i===10) tick(.22*drums)
    if(id==='fx'&&i===11) tick(.36)
  }
}
// Three successive crests at 120 BPM, then a quarter-note pickup into speech.
function closing(s){
 // Lowercase denotes minor. E is Eb and H is E natural. Each digit pair is a MIDI pitch.
 const speech=lines.filter(l=>l.block==="close")
 const cuts=[0,11.8,22.6,30.3,41.6,52.5,60.5]
 const roots={d:38,B:34,g:31,A:33,F:29,C:36,D:38,E:39,c:36,f:41,G:31,a:33,H:40}
 const tunes=[
 ['dBgAdd','626569 706965 676270 696461 626569 746965'],
 ['FCBgCF','727769 676472 706562 676970 727664 656972'],
 ['gEcD','6770 7570 7267 6669'],
 ['cEfGcG','636772 757267 686572 716774 757267 717477'],
 ['aFGHaa','697276 777269 747167 687176 797672 767269'],
 ['dBgA','6965 7065 6762 646973']]
 for(const [p,[seq,line]] of tunes.entries()){
   const d=(cuts[p+1]-cuts[p])/seq.length
   for(const [i,ch] of [...seq].entries()){
     const t=s+cuts[p]+i*d,r=roots[ch],third=ch===ch.toLowerCase()?3:4
     const gain=[1,1.08,.54,.8+.08*i,1.17+.04*i,i===3?1.12:.62][p]
     const triad=[r+12,r+12+third,r+19]
     triad.forEach((n,j)=>{
       const pan=(j-1)*.65
       if(p===3||p===4||(!p&&!j)) brass(t,d*.92,hz(n),.139*gain,pan)
       else tone(t,d,hz(n),.17*gain,pan,.43,.24,0,.068)
     })
     const notes=line.split(' ')[i].match(/../g).map(Number)
     const on=notes.length===2?[0,5,8]:i%2?[0,2,5,8]:[0,3,4,8]
     notes.forEach((n,j)=>{
       const u=t+d*on[j]/8,len=d*(on[j+1]-on[j])/8
       const lead=speech.some(l=>u<l.end&&u+len>l.time)?.54:1
       if(p===1||p===2) bell(u,hz(n),.27*gain,.29,len*1.25)
       else tone(u,len,hz(n),.205*gain*lead,-.32,.75,.27,0,.022)
     })
     for(const k of [[0,4],[0,3,5],[0],[0,3,4,6],[0,2,4,6,7],[0,4]][p]){
       const u=t+d*k/8
       if(p!==2) strike(u,.49*gain)
       tone(u,k?.34:.8,hz(r),.39*gain,0,1.6,.53)
     }
     for(const k of [[6],[2,6],[5],[4,7],[2,5,6],[6]][p]) skin(t+d*k/8,.31*gain,.27)
     if(p===1||p===3||p===4) for(let k=1;k<8;k+=p===4?1:2)
       tone(t+d*k/8,.27,hz(triad[(k+i)%3]+12),.104*gain,.52,5,.37)
     if(p===4) tone(t+.25*d,.7*d,hz([64,65,67,68,69,72][i]),.128*gain,.55,.48)
   }
 }
 rise(s+39.1,2.5,.19)
 rise(s+58.5,2,.15)
}
function carrapeta(s,e,lines){
  const saved=seed, ceiling=limit
  const [bpm,key]=slam.carrapeta, step=15/bpm
  const [intro,armed,hunt,drop,race,hot]=lines
  const motif=[0,7,10,7,3,5]
  const space=t=>lines.some(l=>t>=l.time&&t<l.end)?.31:1
  // Let the final two notes ring out in each short breath.
  function answer(line,base,side){
    const gap=lines[lines.indexOf(line)+1].time-line.end
    bell(line.end,hz(base+3),.21,side,gap*.8)
    bell(line.end+gap*.45,hz(base+5),.24,-side,gap*.55)
  }
  function phrase(t,base,offsets,notes,side){
    notes.forEach((n,j)=>{
      const at=t+step*offsets[j]
      bell(at,hz(base+n),.29*space(at),side,j===notes.length-1?.81:.42)
    })
  }
  // Sixteenth positions for kick, backbeat and bass. The launcher uses 2/4.
  const sections=[
    [s,armed.time,16, [0,9],[6],[],[]],
    [armed.time,hunt.time,8, [0,5],[4],[0,3,6],[0,-4,3,-2,5,1,-4,-5]],
    [hunt.time,drop.time,16, [0,3,6,10,14],[4,12],[0,2,5,8,11,13],[0,3,5,7]],
    [drop.time,race.time,16, [0,11],[8],[0,7,12],[0,-2,-4,-5,-4,-3]],
    [race.time,hot.time,16, [0,4,8,12],[6,14],[0,3,7,10,14],[2,0,-2,5,7,-3,2]]
  ]
  const counter=[19,17,15,14,12,10,12,14,15,19,17,14,12,12]
  for(const [part,[from,to,size,kicks,snares,bass,roots]] of sections.entries()){
    limit=frame(to)
    for(let k=0;from+k*step<to;k++){
      const t=from+k*step, i=k%size, bar=Math.floor(k/size)
      const side=bar%2?.58:-.58, fill=bar%4===3
      const root=key+roots[Math.min(bar,roots.length-1)]
      const build=part===3&&bar>=3
      if(part===4&&to-t<.45) break
      if(kicks.includes(i)||i===size-2-bar%3){
        kick(t,i?.51:.69)
        tone(t,.36,90+part*4,i?.21:.32,0,8,.17,66)
      }
      if(snares.includes(i)) snap(t,part?.54:.28)
      if((fill&&i>=size-3)||(build&&i%(bar===3?4:2)===0))
        tone(t,.19,168-i*4,.27,side,10,.25,53)
      if(part&&i%[0,4,2,8,2][part]===bar%2)
        air(t,.084,.32,side,6200,14200,.001,24)
      if(bass.includes(i)){
        const n=root+(i===bass.at(-1)?[0,7,12,7,12][part]:0)
        const d=step*[0,2.4,1.7,5,2.6][part]
        tone(t,d,hz(n+12),.32,0,1.6,.12)
        pulse(t+.024,n,d,.18)
      }
      if(i===0&&part===1){
        const third=[3,4,4,4,3,4,4,4][bar]??4
        tone(t,7*step,hz(root+12+third),.14,side,.9,.06)
        tone(t,6*step,hz(root+19),.11,-side,.7,.04)
      }
      if(i===0&&part===2){
        const head=motif.slice(0,3), tail=motif.slice(3)
        phrase(t,root+24,[0,3,5],bar%2?tail:head,side)
        phrase(t,root+36,[8,10+bar%2,13],bar%2?head:tail,-side)
      }
      if(i===0&&part===4){
        brass(t,step*7,hz(root+12),.095,side)
        for(const j of [0,1]) reed(t+step*(j?9:1),key+14+counter[2*bar+j],.72,.068,-side,1.35)
      }
    }
    if(part===0){
      phrase(s+.12,key+36,[0,3,5,8,10,14],motif,-.32)
      phrase(s+18*step,key+36,[0,2,6,9,12,15], [0,7,10,12,7,3],.42)
      phrase(intro.time+step*7,key+24,[0,6,9,16,19,26],motif,.25)
    }
    if(part===1) phrase(from+step*3,key+24,[0,8,14,24,33,42],motif,-.4)
    if(part===3){
      phrase(from,key+36,[0,6,10,16,22,28],motif.map(n=>-n),-.45)
      phrase(from+step*49,key+36,[0,5,8,12,15,17],[0,-7,-10,-7,-5,-3],.48)
      rise(to-1.6,1.6,.17)
    }
    if(part===4){
      phrase(from,key+26,[0,3,6,10,13,18],motif,.49)
      phrase(from+34*step,key+38,[0,2,5,8,10,14],[0,7,10,12,10,7],-.49)
      phrase(from+65*step,key+26,[0,4,7,10,14,16],[3,5,7,10,12,15],.42)
    }
    answer(lines[part],key+[36,24,36,24,26][part],.52)
  }
  // Leave headroom for the wide brass entrance after the breath.
  for(let j=2*frame(s);j<2*frame(hot.time);j++) mix[j]*=.74
  // Keep the pressure lift's wide fifth, slow third and alternating rests.
  const start=hot.time, last=e-4*step
  limit=frame(last)
  for(let k=0;start+k*step<last;k++){
    const t=start+k*step,i=k%16,bar=k>>4,root=key+[3,5,7,7][bar%4]
    const side=bar%2?.65:-.65
    if(!i) for(const p of [-.74,.74]){
      brass(t,12*step,hz(root+(p<0?12:19))*(1+p*.006),.213,p)
      tone(t,12*step,hz(root+16),.073,p,.42,.16,0,.43)
    }
    if([0,6,8].includes(i)||(!(bar%2)&&i===14)){
      strike(t,.68)
      pulse(t+.048,root,step*(i?1.48:3.35),.414)
    }
    if(i===4||i===12){
      tone(t,.34,220,.38,0,11,.28,75)
      for(const p of [-.65,.65]) air(t+.009*(1+p),.23,.605,p,4100,13200,.002,15)
    }
    if(i===10+bar%3||bar%4===3&&i===13) snap(t,.29)
    if(i===8) bell(t,hz(root+24+[0,4,7,12][Math.min(3,bar>>1)]),.18*space(t),side,.56)
  }
  for(let stage=0;start+5*stage<last;stage++){
    const from=start+5*stage
    for(let j=0;from+j*step*4/2**stage<Math.min(last,from+5);j++){
      const t=from+j*step*4/2**stage,p=j%2?.62:-.62
      air(t,.056,.44,p,5200,13500,.001,30)
      tone(t,.048,4830+stage*540+(j%2)*650,.12,-p,52,0)
    }
  }
  answer(hot,key+36,.56)
  limit=ceiling
  strike(last,.74)
  pulse(last+.035,key+7,3*step,.43)
  fade(e)
  seed=saved
}
function rescore({id,start,end}){
  const cue=kind=>cues.find(c=>c.block===id&&c.kind===kind)?.time??end
  const s=id==='jam'?cue('bolt'):start, e=id==='defuse'?cue('boom'):end
  limit=frame(e)
  if(id==='jam') impact(s)
  if(id==='carrapeta') carrapeta(s,e,lines.filter(l=>l.block===id))
  else if(id==='close') closing(s)
  else pressure(id,s,e)
  // Second-order Butterworth high-pass, reset at each cut.
  const gain=id==="sky"?1.95:id==="close"?1.1:id==="arsenal"?1.8:1.5
  const k=Math.tan(PI*66/R), a=1/(1+Math.SQRT2*k+k*k)
  for(let c=0;c<2;c++){
    let z1=0,z2=0
    for(let j=2*frame(s)+c;j<2*limit;j+=2){
      const v=mix[j]*a,y=v+z1
      z1=z2-2*v+2*(1-k*k)*a*y
      z2=v-(1-Math.SQRT2*k+k*k)*a*y
      mix[j]=2*Math.tanh(gain*y/2)
    }
  }
  fade(e)
}
// The opening theme: electro rock in A minor at 150 BPM. The cover plays Am F C G in 8-step chords with the full lead
// and a fill on E; under the voice (voiced) chords last a bar and the lead only answers now and then.
const LEAD=[[[0,69,3],[3,72,2],[6,74,2],[8,77,3],[11,76,2],[14,72,2]],[[0,72,3],[3,76,2],[6,79,2],[8,74,3],[11,71,2],[14,74,2]]]
const CHORDS=[[33,[12,15,19]],[29,[16,19,24]],[36,[12,16,19]],[31,[16,19,24]]]
function anthem(s,e,voiced=false,offset=0,stage="theme"){
  const step=.1, per=voiced?16:8
  const bass=(t,n,d,a)=>voice(t,d,a,0,.004,u=>{const q=tau*hz(n)*u;return Math.tanh(1.5*(sin(q)+.45*sin(2*q)+.22*sin(3*q)))*exp(-2.5*u/d)})
  const saw=(t,d,n,a,p,drive,partials,soft)=>voice(t,d,a,p,.005,u=>{let x=0;for(const det of [.997,1.003])for(let h=1;h<=partials;h++)x+=sin(tau*hz(n)*det*h*u)/h**soft;return Math.tanh(drive*x*.6)*exp(-1.9*u/d)})
  for(let k=0;s+k*step<e-.01;k++){
    const t=s+k*step,phase=voiced?k+offset:k,i=phase%16,bar=phase>>4,half=Math.floor(phase/per),turn=!voiced&&phase%40>=32
    const [r,ch]=turn?[28,[16,19,24]]:CHORDS[half%4], fill=turn?phase%40-32:voiced&&bar%4===3&&i>=12?i-8:-1
    const drum=(k+offset)%16
    if(stage==='break'||(stage==='build'&&bar<32)){
      const build=stage==='build'
      if(!i||i===8){
        bass(t,r,.76,.36)
        if(!i||build) kick(t,build?.54:.35)
        for(const [j,n] of ch.entries()) saw(t,.77,r+n,.056,(j-1)*.72,1,3,1.7)
      }
      if(build?i%2===0:i%4===2)
        tone(t,.44,hz(r+ch[(bar+(i>>1))%3]+24),.063,i%4?.6:-.6,5,.2)
      if(build&&i===12) snap(t,.27)
      continue
    }
    if(stage==='return'){
      for(const [at,n,len] of LEAD[bar%2]) if(at===i)
        saw(t,len*step+.06,n,.092,at%4?.2:-.2,1.5,4,1.35)
      if(bar>=40&&[2,5,10,13].includes(i))
        tone(t,.33,hz(r+ch[[2,1,0,1][[2,5,10,13].indexOf(i)]]+36),.054,-.55,6,.23)
    }
    if((bar%4===3?[0,6,8,12,14,15]:[0,6,8,14]).includes(drum)&&fill<4){ kick(t,.68); tone(t,.1,1400,.022,0,90,0) }
    if((drum===4||drum===12)&&fill<0){ snap(t,.42); clap(t,.38) }
    if(bar%2&&drum===15&&fill<0) snap(t,.16)
    if(fill>=4){ tone(t,.2,[180,150,120,95][fill-4],.34,(fill-5.5)*.3,12,.35,50); snap(t,.16+.07*(fill-4)) }
    if(drum%4===2&&fill<4) air(t,.12,.14,.3,4500,9500,.001,16)
    if(drum%2&&fill<4) air(t,.05,.075,-.35,5000,9000,.001,40)
    if([0,2,3,6,8,10,12,14].includes(i)&&fill<4){ const d=[0,6,8,12].includes(i)?.2:.11, n=r+(i===6||i===14?12:0); bass(t,n,d,.4); if(r<33&&i!==6&&i!==14) bass(t,r+12,d,.13) }
    if(([0,6,12].includes(i)||(per===8&&i===8))&&fill<4) for(const [j,n] of ch.entries()) saw(t,turn?.32:i===12?.42:.34,r+n,voiced?.045:.085,(j-1)*.7,1.3,4,1.4)
    if(!voiced&&fill<0) for(const [at,n,len] of LEAD[bar%2]) if(at===i) saw(t,len*step+.08,n,.16,at%4?.18:-.18,1.6,4,1.3)
    if(!voiced&&fill===0) saw(t,.36,76,.16,0,1.6,4,1.3)
    if(voiced&&bar>=3&&i%2===0&&fill<0)
      tone(t,.24,hz(r+ch[[0,1,2,1][(i>>1)%4]]+24),.037,i%4?.55:-.55,9,.28)
    if(voiced&&bar>=7&&bar%4<2&&[9,11,14].includes(i))
      saw(t,.21,r+ch[[9,11,14].indexOf(i)]+24,.042,.24,1.3,4,1.4)
    if(voiced&&bar%4>1&&fill<0&&[0,6,8].includes(i)) saw(t,.28,r+(i===6?43:36),.045,i%4?.18:-.18,1.4,4,1.4)
  }
}
let openingSeed
for(const [i,b] of blocks.entries()){
  skip=!!(march[b.id]||slam[b.id]||b.id==='open'||b.id==='shop'||b.id==='lojas')&&b.id!=='jam'
  section(b)
  if(skip){
    skip=false
    const nextSeed=seed
    if(b.id==='open') openingSeed=seed
    else if(b.id!=='shop'&&b.id!=='lojas') rescore(b)
    seed=nextSeed
  }
  if(reveals.has(blocks[i+1]?.id)){
    const t=Math.max(b.start,b.end-.22),d=Math.min(1.64,t-b.start)
    limit=frame(t)
    rise(t-d,d,.32)
    for(let k=0;k<12;k++) snap(t-d*(1-k/12)**1.5,.09+k*.019)
    fade(t)
    mix.fill(0,2*limit,2*frame(b.end))
  }
}
// Blend back to dry at full bandwidth so the ends of a sweep are transparent.
function lowPass(){
  let y=0
  return (v,x)=>{
    y+=(1-exp(-tau*240*80**x/R))*(v-y)
    return y+(v-y)*x**6
  }
}
function opening(){
  const open=blocks.find(b=>b.id==='open'), shop=all.find(b=>b.id==='shop')
  const lojas=blocks.find(b=>b.id==='lojas'), life=blocks.find(b=>b.id==='life'), cut=frame(life.start)
  // Finish on the last complete 150 BPM beat. Only the swell reaches the cut.
  const beat=60/150
  const end=open.start+Math.floor((life.start-open.start)/beat)*beat
  const bed=mix, nextSeed=seed
  limit=frame(end)
  mix=new Float32Array(2*limit)
  seed=openingSeed
  // Keep note releases across the breath and resume on the original drum grid.
  anthem(open.start,open.end,true)
  anthem(open.end,shop.start,false,Math.round((open.end-open.start)*10))
  anthem(shop.start,lojas.start,true,Math.round((shop.start-open.start)*10))
  const bar=4*beat, build=open.start+28*bar, reprise=build+8*bar
  anthem(lojas.start,build,true,Math.round((lojas.start-open.start)*10),'break')
  anthem(build,reprise,true,28*16,'build')
  rise(reprise-2*bar,2*bar,.17)
  anthem(reprise,reprise+8*bar,true,36*16,'return')
  kick(end-beat,.54)
  for(const n of [45,57,60,64]) tone(end-beat,beat,hz(n),.13,0,4,.3)
  fade(end)
  bed.fill(0,2*limit,2*cut)
  bed.set(mix)
  mix=bed
  limit=cut
  for(const p of [-.68,.68]) air(life.start-2*beat,2*beat,.32,p,380,8500,1.6*beat)
  // Keep the original grid and noise sequence after the kitchen showcase.
  const resume=Math.max(life.start,...sounds.filter(x=>x.label&&x.from>=life.start&&x.from<life.end).map(x=>x.to))
  mix.fill(0,2*cut,2*frame(resume))
  for(let i=0;i<frame(2);i++){
    const j=2*(frame(resume)+i), g=sin(PI*i/frame(4))**2
    mix[j]*=g
    mix[j+1]*=g
  }
  limit=frame(resume)
  for(const [n,a,p] of [[45,.21,0],[57,.14,-.35],[60,.13,.4],[64,.13,-.15],[69,.07,.55]])
    tone(life.start,3.5,hz(n),a,p,1,.25,0,.018)
  seed=nextSeed
}
function beatFrames(id){
  return frame(60/((march[id]??slam[id]??modes[id])?.[0]??120))
}
function transition(prev,next){
  const cut=frame(next.start), delay=beatFrames(prev.id)
  // Release the echo within the faster beat, even when the pulse doubles.
  const wet=Math.min(delay,beatFrames(next.id),frame(.3))
  const out=frame(1.2), attack=frame(1.4)
  for(let c=0;c<2;c++){
    const close=lowPass(), reveal=lowPass()
    const loop=new Float32Array(delay)
    let bass=0
    for(let i=-out;i<attack;i++){
      const j=2*(cut+i)+c,k=(i+out)%delay
      if(i<0){
        bass+=(1-exp(-tau*260/R))*(mix[j]-bass)
        if(i>=-delay) loop[k]=(mix[j]-bass)*Math.min(1,(i+delay)/480)
        mix[j]=close(mix[j],-i/out)
      }else{
        mix[j]=reveal(mix[j],i/attack)
        if(i<wet) mix[j]+=.48*loop[k]*Math.min(1,i/480)*(1-i/wet)**2
      }
    }
  }
}
opening()
for(let i=1;i<blocks.length;i++){
  const prev=blocks[i-1],next=blocks[i]
  if(['shop','lojas','life'].includes(next.id)||prev.id==='defuse'||reveals.has(next.id)) continue
  if(silence.some(({from,to})=>from<=next.start&&next.start<=to)) continue
  transition(prev,next)
}
// Carry the sparse percussion rests across breath and narration boundaries.
const effectsSeed=seed
limit=N
for(const {id,start} of all){
  if(['arsenal','fx','jam','sky','forja'].includes(id)){
    for(const p of [-.65,.65]) air(start-1.35,3,.095,p,420,2100,.52)
  }
}
// Carry the long sky rests into every other downbeat without adding harmony.
const sky=blocks.find(b=>b.id==="sky")
const cycle=8*60/slam.sky[0]
for(let t=sky.start+cycle;t<sky.end;t+=cycle) air(t-.48,.48,.085,0,460,4600,.36)
// Frame the station showcase without bleeding into its separate stem.
const station=blocks.find(b=>b.id==="estacao")
air(station.start-.8,.8,.21,-.4,380,6800,.64)
air(station.end,.56,.17,.4,380,6800,.004,6)
seed=effectsSeed
save('music')
// This standalone score only exports the music bed.
function clack(s,p,a){
  air(s,.096,a,p,440,5600,.002,36)
  tone(s,.115,162+rand()*80,a*.52,p,29,.59,92)
  bell(s+.009,910+rand()*330,a*.15,-p,.165)
}

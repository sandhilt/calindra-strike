// box(x1,y1,z1,x2,y2,z2,colour,{roof,look,ghost})
const K=1.4;let placed=1;const recentre=q=>{const x=(q.a+q.d)/2*(K-1),z=(q.c+q.f)/2*(K-1);q.a+=x;q.d+=x;q.c+=z;q.f+=z},grow=q=>{q.a*=K;q.d*=K;q.c*=K;q.f*=K};
const box=(a,b,c,d,e,f,col,o={})=>{const q={a:Math.min(a,d),b,c:Math.min(c,f),d:Math.max(a,d),e,f:Math.max(c,f),col,done:1};o.ghost?recentre(q):grow(q);if(!o.look)solids.push(q);if(!o.ghost&&!o.hid)(o.pal?pals:o.roof?roofs:drawn).push(q)};const pals=[];
const both=f=>{f(1);f(-1)};
const CON='#8b9184',DARK='#59614f',STEEL='#b98a3e',SHEET='#d0a04c',YEL='#ffd023',BLK='#17170f',GREEN='#5b6b3b',WHITE='#c9d3cf';
const FL='#4b5248';for(const[a,c,d,f]of[[-X,-Z,X,-702],[-X,-534,X,-338],[-X,-702,-547,-534],[-497,-702,X,-534],[-X,-338,-748,-242],[-652,-338,X,-242],[-X,-242,X,242],[-X,242,652,338],[748,242,X,338],[-X,702,X,Z],[-X,338,X,534],[-X,534,497,702],[547,534,X,702]])box(a,-40,c,d,0,f,FL);const LVL=[-200,-420,-640,-860],STOP=[0,...LVL],RUN=370/13;{const lh=[1,-1].flatMap(k=>[[654*k,244*k,746*k,336*k]]);const du=d=>[1,-1].map(k=>[90*d*k,-194*k,290*d*k,-150*k]);LVL.forEach((y,n)=>{const H=n===3?[1,-1].map(k=>[Math.min(70*k,235*k),Math.min(170*k,285*k),Math.max(70*k,235*k),Math.max(170*k,285*k)]):n<3?[...lh,...du(n===1?-1:1)].map(([a,c,d,f])=>[Math.min(a,d),Math.min(c,f),Math.max(a,d),Math.max(c,f)]):[],xs=[...new Set([-790,790,...H.flatMap(h=>[h[0],h[2]])])].sort((a,b)=>a-b),zs=[...new Set([-380,380,...H.flatMap(h=>[h[1],h[3]])])].sort((a,b)=>a-b);for(let j=0;j<zs.length-1;j++){let u=null;for(let i=0;i<xs.length;i++){const x=(xs[i]+xs[i+1])/2,z=(zs[j]+zs[j+1])/2,free=i<xs.length-1&&!H.some(h=>x>h[0]&&x<h[2]&&z>h[1]&&z<h[3]);if(free&&u===null)u=xs[i];if(!free&&u!==null){box(u,y-(n<3?60:16),zs[j],xs[i],y,zs[j+1],n===3?'#4a3c33':FL);u=null}}}})}box(-24,-200,-24,24,-150,24,DARK);
both(k=>{
 const b=(a,y,c,d,e,f,col,o)=>box(a*k,y,c*k,d*k,e,f*k,col,o);
 // perimeter
 b(-X-32,0,-Z-32,X+32,240,-Z,CON);b(X,0,-Z,X+32,240,670,CON);b(X,0,930,X+32,240,Z,CON);for(const z of[646,930])b(X-14,0,z,X+46,268,z+24,DARK);b(X-8,244,646,X+40,268,954,DARK);b(X-11,250,660,X-8,262,940,YEL,{look:1});b(X+40,250,660,X+43,262,940,YEL,{look:1});b(-X,232,-Z,X,240,-Z+6,YEL,{look:1});
 // door with lintel and hazard stripes along x or z
 const stripes=(x1,z1,x2,z2,y)=>{const n=8;for(let i=0;i<n;i++){const u=i/n,v=(i+1)/n;b(x1+(x2-x1)*(x1===x2?0:u),y,z1+(z2-z1)*(z1===z2?0:u),x1===x2?x1+3:x1+(x2-x1)*v,y+14,z1===z2?z1+3:z1+(z2-z1)*v,i%2?YEL:BLK,{look:1})}};
 // bunker
 b(-288,0,-264,-168,160,-240,CON);b(-72,0,-264,288,160,-240,CON);b(-168,112,-264,-72,160,-240,CON);stripes(-168,-267,-72,-267,114);
 b(288,0,-264,312,160,-48,CON);b(288,0,48,312,160,150,CON);b(288,0,194,312,160,264,CON);b(288,40,150,312,160,194,CON);b(288,96,-48,312,160,48,CON);
 b(144,0,-144,192,160,-96,DARK);b(-312,160,-264,0,176,264,DARK,{roof:1});
 b(4,0,-218,92,62,-162,'#33414a',{ghost:1});
 // duct bunker to machine house, with branch to the yard
 b(312,0,-56,496,96,-48,SHEET);b(608,0,-56,816,96,-48,SHEET);b(312,0,48,816,96,56,SHEET);b(496,0,-432,504,96,-48,SHEET);b(600,0,-432,608,96,-48,SHEET);
 b(312,96,-56,816,104,56,STEEL,{roof:1});b(496,96,-432,608,104,-56,STEEL,{roof:1});stripes(496,-435,608,-435,96);
 // storm gallery
 for(const[u,v]of[[-672,-384],[-288,288],[384,672]])b(u,0,-960,v,96,-952,SHEET);b(-672,96,-1064,672,104,-952,STEEL,{roof:1});b(-672,0,-1064,150,96,-1056,SHEET);b(194,0,-1064,672,96,-1056,SHEET);b(150,40,-1064,194,96,-1056,SHEET);
 stripes(-384,-952,-288,-952,96);stripes(288,-952,384,-952,96);stripes(-675,-1056,-675,-956,96);stripes(672,-1056,672,-956,96);
 // machine house
 b(816,0,-336,960,176,-320,CON);b(1056,0,-336,1200,176,-320,CON);b(960,112,-336,1056,176,-320,CON);stripes(960,-339,1056,-339,114);
 b(816,0,320,960,176,336,CON);b(1056,0,320,1200,176,336,CON);b(960,112,320,1056,176,336,CON);stripes(960,336,1056,336,114);
 for(const[x,h,q]of[[816,96,150],[1184,112,110]]){b(x,0,-320,x+16,176,-48,CON);b(x,0,48,x+16,176,q,CON);b(x,0,q+44,x+16,176,320,CON);b(x,40,q,x+16,176,q+44,CON);b(x,h,-48,x+16,176,48,CON)}
 b(816,176,-336,1200,192,336,DARK,{roof:1});
 b(936,0,-84,1080,150,84,CON,{ghost:1});b(924,0,-96,1092,14,96,YEL,{look:1});b(932,14,-88,1084,20,88,BLK,{look:1});
 b(1146.3,0,201.4,1177.7,50,258.6,'#39443f');
 // lab benches with glassware
 for(const[x,z]of[[880,-281],[880,281],[1136,-281]])b(x-40,0,z-19,x+40,38,z+19,WHITE,{ghost:1});
 // barracks
 b(-1296,0,-1008,-900,144,-992,CON);b(-856,0,-1008,-816,144,-992,CON);b(-900,40,-1008,-856,144,-992,CON);b(-1296,0,-992,-1280,144,-624,CON);b(-1280,0,-640,-1104,144,-624,CON);b(-1008,0,-640,-816,144,-624,CON);b(-1104,112,-640,-1008,144,-624,CON);
 b(-832,0,-992,-816,144,-864,CON);b(-832,0,-768,-816,144,-640,CON);b(-832,112,-864,-816,144,-768,CON);b(-1296,144,-1008,-816,160,-624,DARK,{roof:1});
 for(const x of[-1240,-1150])for(const y of[22,68])b(x,y,-980,x+64,y+8,-890,'#6a7a4b',{ghost:1});
 // watchtower with stairs
 b(1008,0,-912,1200,96,-720,CON);for(let i=0;i<6;i++)b(1008,0,-720+i*32,1104,96-i*16,-688+i*32,DARK);
 // cover
 for(const[x1,z1,x2,z2]of[[-480,-624,-240,-528],[-72,-792,168,-696],[288,-720,384,-528],[-744,-576,-648,-400]])b(x1,0,z1,x2,96,z2,GREEN);b(672,0,-760,768,72,-664,GREEN);
 b(-216,0,-416,24,44,-392,'#a8976a');b(672,0,-470,860,44,-446,'#a8976a');
 for(let i=0;i<11;i++)b(24+i*24,0,-330,48+i*24,16*(i+1),-264,DARK);
 for(const[x1,z1,x2,z2,h]of[[-565,-458,-295,-322,74],[-1247,-616,-1133,-344,132],[796,-640,944,-560,64],[1210,-1264,1290,-1116,64],[-740,-812,-590,-748,78]])b(x1,0,z1,x2,h,z2,GREEN,{ghost:1});
 for(const[x,z,h]of[[92,-600,40],[134,-596,40],[112,-598,78],[620,-700,40],[-900,-420,40],[-862,-424,40],[1240,-960,44]])b(x-19,h-38,z-19,x+19,h,z+19,'#6d5a34',{pal:1});
 for(const x of[-1072,-1037,-1002])b(x,0,-990,x+30,84,-962,'#4c5a58',{ghost:1});
 for(const x of[-280,-236,-192])b(x,0,196,x+38,92,236,'#1d2529',{ghost:1});
 b(-286,118,-236,-278,126,236,'#7f98a3',{look:1});b(-286,132,-236,-278,138,236,'#c8472f',{look:1});
 for(const z of[-44,40])b(312,84,z,816,88,z+4,'#1c1c1a',{look:1});
 // crawl vents: 44 wide and 40 high inside, so only a crouched player fits
 const VT='#9aa3a0',vx=(x1,x2,z,gaps=[])=>{let u=x1;for(const[a,c]of[...gaps,[x2,x2]]){if(a>u)b(u,0,z+44,a,40,z+47,VT);u=c}b(x1,0,z-3,x2,40,z,VT);b(x1,40,z-3,x2,43,z+47,VT,{roof:1});for(let x=x1+40;x<x2;x+=72){b(x,43,z-5,x+4,46,z+49,'#6f7a77',{look:1,roof:1});b(x,0,z-6,x+4,46,z-3,'#6f7a77',{look:1});b(x,0,z+47,x+4,46,z+50,'#6f7a77',{look:1})}};
 vx(312,816,150);vx(1200,1424,110);
 b(-903,0,-1290,-900,40,-1008,VT);b(-856,0,-1246,-853,40,-1008,VT);b(-903,40,-1293,-853,43,-1008,VT,{roof:1});vx(-856,-300,-1290,[[-560,-516]]);b(-903,0,-1293,-856,40,-1290,VT);
 b(147,0,-1104,150,40,-1064,VT);b(194,0,-1104,197,40,-1064,VT);b(147,40,-1104,197,43,-1064,VT,{roof:1});
 // infirmary (north) and morgue (south): same solids, different dressing
 const W='#c3ccc6';b(-300,0,-1320,300,144,-1304,W);b(-300,0,-1120,150,144,-1104,W);b(194,0,-1120,300,144,-1104,W);b(150,40,-1120,194,144,-1104,W);
 b(-300,0,-1304,-284,144,-1290,W);b(-300,40,-1290,-284,144,-1246,W);b(-300,0,-1246,-284,144,-1216,W);b(-300,112,-1216,-284,144,-1136,W);b(-300,0,-1136,-284,144,-1120,W);
 b(284,0,-1304,300,144,-1216,W);b(284,112,-1216,300,144,-1136,W);b(284,0,-1136,300,144,-1120,W);b(-300,144,-1320,300,158,-1104,DARK,{roof:1});stripes(-303,-1216,-303,-1136,114);stripes(300,-1216,300,-1136,114);
 for(const x of[-190,-90,10,110]){b(x,0,-1300,x+40,k>0?26:34,-1222,k>0?'#dfe5e0':'#8d9a9c',{ghost:1});}
 b(210,0,-1302,276,100,-1270,k>0?'#d5dcd6':'#6e7c80',{ghost:1});b(-120,0,-1140,-20,36,-1122,'#9fb0a8');
 // warehouse (east) and armoury (west)
 b(1424,0,-360,1510,160,-344,CON);b(1610,0,-360,1696,160,-344,CON);b(1510,112,-360,1610,160,-344,CON);b(1424,0,344,1696,160,360,CON);b(1680,0,-344,1696,160,344,CON);
 b(1424,0,-344,1440,160,-48,CON);b(1424,0,48,1440,160,110,CON);b(1424,40,110,1440,160,154,CON);b(1424,0,154,1440,160,344,CON);b(1424,112,-48,1440,160,48,CON);b(1424,160,-360,1696,176,360,DARK,{roof:1});stripes(1510,-363,1610,-363,114);stripes(1421,-48,1421,48,114);
 for(const z of[-250,-140,60,220]){b(1510,0,z,1664,104,z+34,'#3a4038',{ghost:1});for(const y of[4,38,72,102])b(1510,y,z,1664,y+3,z+34,'#6c7265',{look:1});for(const x of[1510,1584,1660])b(x,0,z,x+4,104,z+34,'#6c7265',{look:1});for(let i=0;i<9;i++)b(1518+i%3*50,7+(i/3|0)*34,z+5,1550+i%3*50+i%2*8,25+(i/3|0)*34+i%2*6,z+29,['#6d5a34','#5b6b3b','#8a7b45','#4a5558'][(i+z/10&3)],{look:1})}
 b(250,-200,-346,266,-40,234,CON);b(266,-200,218,772,-40,234,CON);b(250,-200,346,500,-40,362,CON);b(544,-200,346,772,-40,362,CON);b(500,-140,346,544,-40,362,CON);for(let i=0;i<12;i++){const y=-200*(i+1)/12,z2=702-28*i,z1=i===11?346:z2-28,o=y+60>0?{roof:1}:{};b(500,y-10,z1,544,y,z2,'#9aa3a0',{hid:1});b(500,y+60,z1,544,y+63,z2,'#9aa3a0',{hid:1});if(i&&y+60>-60)b(500,y+63,z2-2,544,y+60+200/12,z2,'#9aa3a0',{hid:1});for(const x of[497,544])b(x,y-10,z1,x+3,y+63,z2,'#9aa3a0',{hid:1});if(i>2&&i<6){b(497,Math.min(-1,y+63),z1,547,0,z2,FL,{hid:1});b(497,-6,z1,547,0,z2,FL,{look:1})};}b(494,0,700,500,66,706,'#6f7a77');b(544,0,700,550,66,706,'#6f7a77');b(494,60,700,550,66,706,YEL);b(-266,-200,346,250,-40,362,CON);b(756,-200,234,772,-40,346,CON);
 b(110,-200,70,150,-40,110,DARK);b(-210,-200,190,-70,-196,300,YEL,{look:1});b(-200,-200,200,-80,-120,290,GREEN,{ghost:1});b(250,-66,250,756,-54,262,'#7f98a3',{look:1});b(250,-66,268,756,-54,280,'#c8472f',{look:1});b(-250,-70,-150,250,-56,-136,'#7f98a3',{look:1});
 for(const u of[-54,54])for(const v of[-54,54])b(700+u-4,0,290+v-4,700+u+4,124,290+v+4,YEL);b(638,124,228,762,132,352,DARK,{roof:1});for(const[x1,z1,x2,z2]of[[644,234,756,242],[644,338,756,346],[644,242,652,338],[748,242,756,338]])b(x1,.2,z1,x2,1.2,z2,YEL,{look:1});
 for(const[x,z]of[[1570,-500],[-1080,-1180],[-1330,-1180]])b(x-136,0,z-57,x+136,132,z+57,GREEN,{ghost:1});
 b(-60,-200,-316,60,-176,-256,STEEL);b(-40,-200,270,60,-176,320,STEEL);b(596,-200,236,646,-176,286,STEEL);b(330,-200,296,390,-176,345,STEEL);
 // levels S2 to S4: shell, partitions with two openings, lift shaft
 LVL.slice(1).forEach((y,n)=>{const M=[W,CON,'#4a3c33'][n],T0=y+160;if(n<2){}if(n<2)b(-788,y,-362,788,T0,-346,M);if(n<2)b(772,y,-346,788,T0,346,M);for(const[a,c]of[[-346,-215],[-130,130],[215,346]])b(250,y,a,266,T0,c,M);b(640,y,234,772,T0,240,M);if(n===0)b(-770,y+150,-344,770,y+160,-338,'#7f98a3',{look:1})});
 for(const v of[238,338])b(640,0,v,760,60,v+4,YEL);b(756,0,238,760,60,342,YEL);
 // crawl ducts between the levels
 const VT2='#9aa3a0',slope=(L,dir)=>{for(let i=0;i<13;i++){const y=L-220*(i+1)/13,x1=dir*(90+RUN*i),x2=dir*(90+RUN*(i+1)),up=y+63-L;b(x1,y-10,-194,x2,y,-150,VT2,{hid:1});b(x1,y+60,-194,x2,y+63,-150,VT2,{hid:1});if(i)b(x1,y+63,-194,x1+dir*2,y+60+17,-150,VT2,{hid:1});for(const z of[-197,-150])b(x1,y-10,z,x2,y+63,z+3,VT2,{hid:1});if(up<=0&&up>-60)b(x1,L-6,-197,x2,L,-147,FL,{look:1});if(up<=0&&up>-60)b(x1,y+63,-197,x2,L,-147,FL,{hid:1});}for(const z of[-200,-150])b(dir*86,L,z,dir*91,L+66,z+6,'#6f7a77');b(dir*86,L+62,-200,dir*91,L+68,-144,YEL)};
 slope(-200,1);slope(-420,-1);slope(-640,1);
 // yard stores in the new outer strip
 for(const[x1,z1,x2,z2,h]of[[1430,-900,1526,-660,96],[1560,-880,1656,-640,96],[1480,620,1576,860,96],[700,-1290,940,-1194,96],[1000,-1270,1096,-1174,72],[-1600,-760,-1504,-520,96]])b(x1,0,z1,x2,h,z2,GREEN);
 for(const[x,z]of[[1470,470],[1512,476],[1490,512],[560,-1240],[520,-1236],[-1480,-1000],[-1440,-1010]])b(x-19,0,z-19,x+19,38,z+19,'#6d5a34');
 // painted lanes and worn patches
 for(let x=-560;x<560;x+=110)b(x,.2,-506,x+56,.9,-500,'#b9a03a',{look:1});for(let z=-620;z<-360;z+=70)b(1010,.2,z,1016,.9,z+36,'#b9a03a',{look:1});
 for(const[x,z,w,d]of[[-420,-700,130,90],[430,-330,90,60],[900,-520,120,70],[-1000,-540,140,60]])b(x,.1,z,x+w,.5,z+d,'#2b2f2a',{look:1});
 // roof plant on the machine houses
 b(860,192,-280,950,226,-200,'#7b8580',{roof:1});b(1060,192,120,1160,232,200,'#7b8580',{roof:1});b(990,192,-250,1010,330,-230,DARK,{roof:1});
 // overhead pipes and their brackets
 for(const z of[-150,-174,-198])b(312,128,z-6,816,140,z+6,z===-174?'#c8472f':'#7f98a3',{look:1});
 for(const x of[1250,1274])b(x-7,140,-640,x+7,154,620,'#7f98a3',{look:1});for(const z of[-600,-300,0,300,600])b(1240,0,z-5,1246,160,z+5,DARK,{look:1});
});
for(const k of[1,-1]){const c='#3d4a47',B=(a,y,z,d,e,f)=>box(a*k,y,z*k,d*k,e,f*k,c);B(62,-944,162,243,-924,293);B(62,-924,162,70,-860.2,293);B(235,-924,162,243,-860.2,293);B(70,-924,162,235,-860.2,170);B(70,-924,285,235,-860.2,293);for(let i=0;i<4;i++)B(70+i*15,-924,170,85+i*15,-873-i*13,285)}const SUMP=[1,-1].flatMap(k=>[[220,460,760,560],[1220,150,1430,250]].map(([a,c,d,f])=>[Math.min(a*k,d*k),Math.min(c*k,f*k),Math.max(a*k,d*k),Math.max(c*k,f*k)])),dry=p=>!SUMP.some(s=>p[0]>s[0]*K-10&&p[0]<s[2]*K+10&&p[2]>s[1]*K-20&&p[2]<s[3]*K+20);const lanterns=[],MINE=[1,-1].flatMap(k=>[[772,-230,1200,-130],[1100,-230,1200,560],[0,460,1200,560],[-50,346,50,560],[1200,150,1520,250],[772,20,1100,110]].map(([a,c,d,f])=>[Math.min(a*k,d*k),Math.min(c*k,f*k),Math.max(a*k,d*k),Math.max(c*k,f*k)]));{const ro='#4a3c33',R=[[-772,-346,772,346],...MINE],T1=20,cu=i=>[...new Set(R.flatMap(q=>[q[i]-T1,q[i],q[i+2],q[i+2]+T1]))].sort((a,b)=>a-b),xs=cu(0),zs=cu(1),inn=(x,z,e)=>R.some(q=>x>q[0]-e&&x<q[2]+e&&z>q[1]-e&&z<q[3]+e);for(let j=0;j<zs.length-1;j++){let u=null;for(let i=0;i<xs.length;i++){const x=(xs[i]+xs[i+1])/2,z=(zs[j]+zs[j+1])/2,w=i<xs.length-1&&!inn(x,z,0)&&inn(x,z,T1);if(w&&u===null)u=xs[i];if(!w&&u!==null){box(u,-860,zs[j],xs[i],-700,zs[j+1],ro);u=null}}}for(const s of SUMP){const N=7,L=s[2]-s[0],w=Math.min(15,L/21),E=w*N+28;for(let i=0;i<N;i++){const y=-860-16*(i+1);box(s[0]+w*i,-990,s[1],s[0]+w*(i+1),y,s[3],ro);box(s[2]-w*(i+1),-990,s[1],s[2]-w*i,y,s[3],ro)}box(s[0]+w*N,-990,s[1],s[2]-w*N,-972,s[3],ro);box(s[0]+E,-886,s[1],s[2]-E,-732,s[3],ro);box(s[0]-10,-990,s[1]-20,s[2]+10,-860,s[1],ro);box(s[0]-10,-990,s[3],s[2]+10,-860,s[3]+20,ro);box(s[0]-10,-990,s[1],s[0],-876,s[3],ro);box(s[2],-990,s[1],s[2]+10,-876,s[3],ro)}
for(const q of MINE){const s=SUMP.find(s=>s[0]>=q[0]&&s[2]<=q[2]&&s[1]>=q[1]&&s[3]<=q[3]);if(s){box(q[0],-876,q[1],s[0],-860,q[3],ro);box(s[2],-876,q[1],q[2],-860,q[3],ro)}else box(q[0],-876,q[1],q[2],-860,q[3],ro);box(q[0],-732,q[1],q[2],-716,q[3],ro)}}
const U=SF.surfaces,surf={[CON]:U.concrete,[DARK]:U.darkConcrete,[STEEL]:U.ductSteel,[SHEET]:U.sheetSteel,[GREEN]:U.container,'#a8976a':U.sandbag,'#c3ccc6':U.benchWhite,[WHITE]:U.benchWhite,'#9aa3a0':U.ductSteel,'#7f98a3':U.pipePaint,'#4b5248':U.floor};
for(const m of Object.values(U))for(const k of['map','normalMap','roughnessMap'])if(m[k])m[k].anisotropy=8;
const plain=new T.MeshStandardMaterial({roughness:.8,metalness:.12,vertexColors:true}),cube=new T.BoxGeometry(1,1,1),cp=cube.attributes.position.array,cn=cube.attributes.normal.array,ci=cube.index.array,C=new T.Color();
const inst=list=>{const by=new Map(),g=new T.Group();for(const q of list){const m=surf[q.col]||plain;by.has(m)||by.set(m,[]);by.get(m).push(q)}
 for(const[m,l]of by){const p=[],n=[],u=[],c=[],ix=[],tl=m.userData.tile||192;for(const q of l){const o=p.length/3;C.set(q.col).convertSRGBToLinear();for(let i=0;i<24;i++){const x=q.a+(cp[i*3]+.5)*(q.d-q.a),y=q.b+(cp[i*3+1]+.5)*(q.e-q.b),z=q.c+(cp[i*3+2]+.5)*(q.f-q.c),nx=cn[i*3],ny=cn[i*3+1];p.push(x,y,z);n.push(nx,ny,cn[i*3+2]);u.push((nx?z*-nx:x*(ny?1:cn[i*3+2]))/tl,(ny?-z*ny:y)/tl);if(m===plain)c.push(C.r,C.g,C.b)}for(const i of ci)ix.push(o+i)}
  const e=new T.BufferGeometry();e.setAttribute('position',new T.Float32BufferAttribute(p,3));e.setAttribute('normal',new T.Float32BufferAttribute(n,3));e.setAttribute('uv',new T.Float32BufferAttribute(u,2));if(m===plain)e.setAttribute('color',new T.Float32BufferAttribute(c,3));e.setIndex(ix);g.add(new T.Mesh(e,m))}S.add(g);return g};
inst(drawn);const roofG=inst(roofs);
const PI=Math.PI,dummy=0;
const add=(geo,mat,x,y,z,p=S)=>{const m=new T.Mesh(geo,mat);m.position.set(x,y,z);p.add(m);return m};
const std=(c,o={})=>new T.MeshStandardMaterial({color:c,roughness:.7,...o}),lit=c=>{const m=new T.MeshBasicMaterial({color:c});lits.push([m,m.color.clone()]);return m},air=(c,o)=>new T.MeshBasicMaterial({color:c,transparent:true,opacity:o,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide});
const lamps=[],pool=Array.from({length:14},()=>{const l=new T.PointLight('#fff',0,400,1.4);S.add(l);return l}),lamp=(c,i,d,x,y,z)=>{const l={c:new T.Color(c),intensity:i,d,p:new T.Vector3(x,y,z)};lamps.push(l);return l};
const relight=o=>{for(const l of lamps)l.k=Math.max(0,l.p.distanceTo(o)-l.d);lamps.sort((a,b)=>a.k-b.k||a.p.distanceToSquared(o)-b.p.distanceToSquared(o));pool.forEach((q,i)=>{const l=lamps[i];q.color.copy(l.c);q.intensity=l.intensity*(l.em?1-power:power);q.distance=l.d;q.position.copy(l.p)})};
const tubes=[],tube=(x,y,z,w,d,c,i,dist,mode=0)=>{const m=add(new T.BoxGeometry(w,3,d),lit(c),x,y,z);tubes.push({m,i,mode,on:new T.Color(c),l:lamp(c,i,dist,x,y-8,z),s:tubes.length*1.7})};

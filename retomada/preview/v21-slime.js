// radioactive slime: thick streams that run down a wall and pool on the floor, shaded with the melt of the Forja volcano in green
const SLIME_GLSL=GP.LAVA_GLSL+`
varying vec2 vUv;varying vec3 vP;uniform float uT,uO,uS;uniform vec2 uZ;
float hh(float n){return fract(sin(n*127.1+uS*31.7)*43758.5);}
vec3 slime(vec2 p,float h,float e){float px=length(vP-cameraPosition)*.002;vec3 c=lavaColour(p,uT*.8,.9,px);float l=clamp(dot(c,vec3(.55,.4,.05)),0.,1.);vec3 g=mix(vec3(.025,.09,.004),vec3(.36,.86,.05),smoothstep(.22,1.08,l));g=mix(g,vec3(.55,.95,.16),smoothstep(.86,1.,l)*.35);
 vec3 n=normalize(vec3(-dFdx(h),-dFdy(h),.035));g+=vec3(.75,1.,.6)*pow(max(dot(n,normalize(vec3(-.35,.62,.7))),0.),26.)*.75;g*=.55+.45*smoothstep(0.,.5,e);return g;}
`;
function slimeMat(kind,W,H,o,seed){const m=new T.ShaderMaterial({uniforms:{uT:slimeT,uO:{value:o},uS:{value:seed%97},uZ:{value:new T.Vector2(W,H)}},defines:{LAVA_DETAIL:1},transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
 vertexShader:'varying vec2 vUv;varying vec3 vP;void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
 fragmentShader:SLIME_GLSL+(kind==='wall'?`
void main(){float u=(vUv.x-.5)*uZ.x,y=(1.-vUv.y)*uZ.y,f=exp(-(length(vec2(u*.5,(y-17.)*1.1))-8.)*.34*min(1.,uO*4.))*step(.01,uO);
 for(int i=0;i<6;i++){float a=float(i),r=hh(a+1.),x0=(a-2.5)*uZ.x*.125+(hh(a+9.)-.5)*5.,w=2.1+2.6*hh(a+17.),li=8.+(uZ.y+10.)*(.5+.6*r)*clamp(uO*1.35-.25*hh(a+5.),0.,1.);
  float cx=x0*(.55+.45*smoothstep(12.,42.,y))+sin(y*.055+a*2.1+uS)*2.6,b=1.+.32*sin(y*.13-uT*(1.6+r)+a*3.),bead=exp(-pow((y-li)/6.,2.))*.75;
  float d=y<15.?9.:y<li?abs(u-cx)-w*(b*.8+bead):length(vec2(u-cx,(y-li)*.8))-w*(.8+bead);f+=exp(-d*.62);}
 float e=f-1.;if(e<0.)discard;float h=1.-exp(-e*.7);gl_FragColor=vec4(pow(slime(vec2(u*1.5,y*.6-uT*13.),h,e),vec3(2.2)),smoothstep(0.,.22,e)*min(1.,uO*5.));`:`
void main(){vec2 p=(vUv-.5)*uZ;float a=atan(p.y,p.x),R=uZ.x*.5,d=length(p),e=(R*(.72+.1*sin(a*3.+uS)+.07*sin(a*5.+uS*2.+.4*sin(uT*.6))+.045*sin(a*9.-uS))-d)/R*4.;if(e<0.)discard;
 float h=1.-exp(-e*1.6)+.05*sin(d*.42-uT*2.6);gl_FragColor=vec4(pow(slime(p*.9+vec2(uS*9.),h,e),vec3(2.2)),smoothstep(0.,.3,e)*uO);`)+`
#include <tonemapping_fragment>
#include <encodings_fragment>
}`});m.opacity=o;m.emissiveIntensity=1;return m}
const slimeSync=(r,s,c,g,m)=>{m.uniforms.uO.value=m.opacity;m.uniformsNeedUpdate=true};

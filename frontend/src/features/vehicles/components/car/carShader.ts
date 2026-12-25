/**
 * 차를 그리는 셰이더. 문 틈·램프·유리는 그물이 아니라 여기서 자리로 계산해 그림(크게 봐도 또렷하고 그물이 가벼움)
 * 설명은 문자열 밖에. 문자열 안의 주석은 배포본에 그대로 나감
 */
export const VERTEX_SHADER = `#version 300 es
in vec3 aPosition;in vec3 aNormal;in vec3 aParam;uniform mat4 uViewProjection;out vec3 P;out vec3 N;out vec3 Q;
void main(){P=aPosition;N=aNormal;Q=aParam;gl_Position=uViewProjection*vec4(aPosition,1.);}`

export const FRAGMENT_SHADER = [
  // 머리말. uWheel 앞·뒤 x, 반지름, 파낸 반지름 / uGlass 옆 유리의 뒤·앞·아래·위 / uPillar 기둥 둘, 뒷유리 아래, 뒷문이 휘는 정도
  // uDoor 문 틈 셋과 손잡이 높이 / uLamp 앞·뒤 램프, 짐칸 판 여부, 범퍼 / uBody 길이, 폭, 문턱, 문 네 짝 여부 / uRoof·uBed 지붕 유리·짐칸
  `#version 300 es
precision highp float;
in vec3 P;in vec3 N;in vec3 Q;out vec4 O;
uniform vec3 uEye,uPaint;uniform int uMaterial;uniform float uDark;
uniform vec4 uWheel;
uniform vec4 uGlass;
uniform vec4 uPillar;
uniform vec4 uDoor;
uniform vec4 uLamp;
uniform vec4 uBody;
uniform vec3 uRoof;
uniform vec3 uBed;`,
  // 둥근 사각형까지의 거리(rb)와, 그 거리로 가장자리가 매끈한 칠(fill)·선(line)
  `float rb(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float fill(float d){return 1.-smoothstep(-.7,.7,d/max(fwidth(d),1e-5));}
float line(float d,float w){return fill(abs(d)-w);}
float soft(float x,float a,float b){return smoothstep(a,b,x);}`,
  // 차에 비치는 스튜디오. 어두운 벽, 머리 위의 긴 등, 옆의 낮은 띠 등
  `vec3 env(vec3 d,float ro){
 float e=.02+ro*.55,up=d.y;
 vec3 c=mix(vec3(.16,.165,.18),vec3(.50,.52,.56),soft(up,-.02-e,.95+e*.3));
 c=mix(vec3(.085,.086,.092),c,soft(up,-.05-e,.015+e));
 if(up>.02){vec2 q=vec2(d.x,abs(d.z)-.55*up)/max(up,.08);
  float a=rb(q,vec2(3.4,.30),.2);c+=vec3(2.3,2.33,2.4)*(1.-smoothstep(-e,e+.10,a))*soft(up,.05,.3);}
 float az=atan(d.z,d.x);
 c+=vec3(.95,.97,1.)*smoothstep(.055+e,.0,abs(up-.20))*(1.-smoothstep(.45,1.40,abs(abs(az)-1.5708)))*(1.-ro*.6);
 return c;
}`,
  // 밝은 곳이 하얗게 날아가지 않게 누르는 곡선
  `vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}`,
  // 바닥 그림자와 바퀴 자리의 속
  `void main(){
 if(uMaterial==6){
  float a=rb(P.xz,vec2(uBody.x*.5-.14,uBody.y*.5-.10),.35);
  float s=.70*(1.-smoothstep(-.42,.62,a));
  float w=9.;for(int i=0;i<2;i++)w=min(w,rb(vec2(P.x-uWheel[i],abs(P.z)-uBody.y*.5+.12),vec2(.16,.11),.05));
  s=max(s,.85*(1.-smoothstep(-.05,.22,w)));
  s*=mix(.62,.95,uDark);O=vec4(0,0,0,s);return;}
 if(uMaterial==7){O=vec4(.008,.008,.01,1);return;}`,
  // 보는 방향과 재질의 기본값
  ` vec3 V=normalize(uEye-P),n=normalize(N);
 bool inside=dot(n,V)<0.&&uMaterial<=1;
 if(dot(n,V)<0.)n=-n;
 vec3 base=uPaint;float rough=.0,gloss=1.,spec=.045,metal=0.,car=0.;vec3 glow=vec3(0);
 float az=abs(P.z),hx=uBody.x*.5,ws=uBody.y/1.925;
 float mt=0.;`,
  // 차체. 바퀴 자리를 파내고 문 틈·손잡이·보닛 틈을 그림. u 는 앞뒤 모서리를 따라 도는 가로 자리
  ` if(uMaterial==0){
  car=1.;
  float d0=min(length(P.xy-vec2(uWheel.x,uWheel.z)),length(P.xy-vec2(uWheel.y,uWheel.z)));
  if(d0<uWheel.w&&az>uBody.y*.5-.42)discard;
  if(inside){O=vec4(.008,.008,.01,1);return;}
  float dark=0.,gap=0.,fr=soft(P.x,hx-.95,hx-.93),rr=soft(-P.x,hx-.95,hx-.93);
  float sideF=soft(abs(n.z),.45,.6),topF=soft(n.y,.35,.5);
  dark=max(dark,fill(d0-uWheel.w-.012)*step(uBody.y*.5-.42,az));
  float sill=uBody.z;
  dark=max(dark,fill(P.y-sill));
  mt=max(mt,line(P.y-sill-.030,.0055)*sideF*step(uWheel.w+.05,d0)*step(P.x,uWheel.x)*step(uWheel.y,P.x));
  float ds=sill+.075,inY=step(ds,P.y)*sideF,W=.0028;
  float k=clamp((uDoor.w-P.y)/.5,0.,1.);
  gap=max(gap,line(P.x-uDoor.x-.05*k*k,W)*inY);
  gap=max(gap,line(P.x-uDoor.y+.015*k,W)*inY);
  float rx=uDoor.z+uPillar.w*pow(clamp((uDoor.w-.04-P.y)/(uDoor.w-.04-ds),0.,1.),1.7);
  gap=max(gap,line(P.x-rx,W)*inY*step(uWheel.w+.03,d0)*uBody.w);
  rx=mix(uDoor.y,rx,uBody.w);
  gap=max(gap,line(P.y-ds,W)*sideF*step(rx,P.x)*step(P.x,uDoor.x+.05*k*k));
  float h=min(rb(P.xy-vec2(uDoor.y+.15,uDoor.w),vec2(.105,.0125),.012),rb(P.xy-vec2(uDoor.z+.17,uDoor.w-.004),vec2(.105,.0125),.012)+9.*(1.-uBody.w));
  gap=max(gap,.75*line(h,.0022)*sideF);
  gap=max(gap,line(az-(.79-.10*soft(P.x,hx-1.3,hx-.1))*ws,W)*topF*step(uWheel.x-.5,P.x)*step(P.x,hx-.22));
  float u=az/ws+.75*(hx-abs(P.x));`,
  // 앞 얼굴. 아래의 넓은 흡입구, 앞을 가로지르는 빛 한 줄과 양 끝의 작은 램프, 번호판
  `  if(P.x>0.){
   float gy=uLamp.w+.050;
   float g=rb(vec2(az/ws+(P.y-gy)*.55,P.y-gy),vec2(.70,.072),.035);
   float gm=fill(g)*fr;
   float sl=(P.y-gy)*34.;float sw0=fwidth(sl);
   float net=mix(smoothstep(.16+sw0,.16-sw0,abs(fract(sl)-.5)),.32,soft(sw0,.3,.8));
   dark=max(dark,gm);glow+=gm*net*vec3(.030,.031,.034);
   float yy=P.y-uLamp.x-.03*u*u;
   float ln=rb(vec2(u,yy),vec2(1.22,.0055),.005);
   float hs=rb(vec2(u-.93,yy+.024-.012*(u-.93)),vec2(.27,.030+.012*(u-.93)),.018);
   float hm=fill(hs)*fr;
   dark=max(dark,max(hm,fill(ln-.006)*fr));
   float cx=(u-.93)/.135;float cell=rb(vec2((fract(cx+.5)-.5)*.135,yy+.028-.012*(u-.93)),vec2(.050,.011),.006);
   glow+=fill(cell)*hm*step(abs(cx),1.5)*vec3(.62,.65,.70);
   glow+=fill(ln)*fr*vec3(1.05,1.10,1.18)*mix(.55,1.,soft(u,.55,.70));
   gap*=1.-max(hm,fill(ln-.006)*fr);
   float pl=rb(vec2(P.z,P.y-uLamp.w-.060),vec2(.255,.052),.010),pm=fill(pl)*fr;gap=max(gap,.8*line(pl-.004,.003)*fr);
   dark*=1.-pm;mt*=1.-pm;glow*=1.-pm;base=mix(base,vec3(.80),pm);car*=1.-pm;gap*=1.-pm;`,
  // 뒤 얼굴. 끝으로 갈수록 두꺼운 빛 한 줄, 트렁크 틈, 번호판, 배기구
  `  }else{
   float yy=P.y-uLamp.y-.012*u*u;
   float th=.0075+.016*soft(u,.45,1.0);
   float ln=rb(vec2(u,yy),vec2(1.30,th),.007);
   dark=max(dark,fill(ln-.009)*rr);
   glow+=fill(ln)*rr*vec3(1.2,.03,.045)*mix(.75,1.,soft(u,.45,.7));
   gap=max(gap,line(rb(vec2(P.z,P.y-uLamp.y+.02),vec2(.74*ws,.17),.05),W)*rr*step(P.y,uLamp.y-.05)*(1.-uLamp.z));
   float cy=uLamp.w+.20;
   float pr=rb(vec2(P.z,P.y-cy),vec2(.33,.078),.02),pl=rb(vec2(P.z,P.y-cy),vec2(.255,.054),.010),pm=fill(pl)*rr;
   gap=max(gap,line(pr,W)*rr);
   dark=max(dark,fill(P.y-uLamp.w-.055)*rr*step(d0,9.));
   mt=max(mt,line(P.y-uLamp.w-.058,.0045)*rr*step(uWheel.w+.06,d0));
   float ex=rb(vec2(az-.60*ws,P.y-uLamp.w-.005),vec2(.125,.028),.012);
   mt=max(mt,line(ex,.006)*rr*(1.-uLamp.z));
   dark*=1.-pm;base=mix(base,vec3(.80),pm);car*=1.-pm;gap*=1.-pm;
  }`,
  // 짐칸 덮개·바닥, 그다음 틈과 어두운 곳을 차체 색에 섞기
  `  float bd=rb(vec2(P.x-(uBed.x+uBed.y)*.5,P.z),vec2((uBed.y-uBed.x)*.5,uBed.z),.04);
  dark=max(dark,fill(bd)*soft(n.y,.7,.85));
  gap=max(gap,line(P.x-uBed.y-.05,W)*inY*step(.1,uBed.z)*(1.-uLamp.z));
  dark*=1.-mt;
  base=mix(base,vec3(.012),dark);car*=1.-dark;rough=mix(rough,.4,dark);gloss=mix(gloss,.45,dark);
  base*=1.-.95*gap;car*=1.-.9*gap;gloss*=1.-.92*gap;`,
  // 유리와 지붕. 옆 유리의 크롬 테, 앞뒤 유리, 검은 유리 지붕, 기둥
  ` }else if(uMaterial==1){
  if(inside){O=vec4(.008,.008,.01,1);return;}
  car=1.;
  float t=(Q.y+1.)*.5,lat=step(abs(Q.x),abs(Q.z)),top=step(.985,Q.y);
  vec2 wp=vec2(Q.x-(uGlass.x+uGlass.y)*.5,(t-(uGlass.z+uGlass.w)*.5)*.42);
  float sw=rb(wp,vec2((uGlass.y-uGlass.x)*.5,(uGlass.w-uGlass.z)*.21),.035);
  float offTop=1.-top;
  float sm=fill(sw)*lat*offTop;
  mt=max(mt,(fill(sw-.0095)*lat*offTop-sm));
  float fz=rb(vec2(Q.z,(t-.56)*.9),vec2(.915,.345),.05);
  float bz=rb(vec2(Q.z,(t-(uPillar.z+.93)*.5)*.9),vec2(.885,(.93-uPillar.z)*.45),.07);
  float fw0=Q.x>0.?fz:bz,fm=fill(fw0)*(1.-lat)*offTop;
  float edge=fm*(1.-fill(fw0+.030));
  float rf=rb(vec2(P.x-(uRoof.x+uRoof.y)*.5,P.z),vec2((uRoof.x-uRoof.y)*.5,uRoof.z),.06);
  float rm=fill(rf)*soft(n.y,.8,.9);
  float glass=max(max(sm,fm),rm);
  float pil=max(fill(abs(Q.x-uPillar.x)-.017),fill(abs(Q.x-uPillar.y)-.015))*sm;
  base=mix(base,vec3(.0075,.0085,.010),glass);car*=1.-glass;spec=mix(spec,.055,glass);
  base*=1.-.8*max(pil,edge);gloss*=1.-.5*pil;
  gloss*=1.-.35*rm;`,
  // 나머지 재질. 타이어, 금속, 브레이크, 차체 색 부품, 검은 플라스틱
  ` }else if(uMaterial==2){base=vec3(.016);rough=.7;gloss=.30;
 }else if(uMaterial==3){base=vec3(.70,.71,.73);rough=.16;metal=1.;
 }else if(uMaterial==8){base=vec3(.20,.20,.21);rough=.35;metal=1.;
 }else if(uMaterial==5){car=1.;
 }else if(uMaterial==4){base=vec3(.012);rough=.5;gloss=.35;}`,
  // 빛. 색 있는 넓은 반사 위에 투명막의 또렷한 반사를 얹음
  ` vec3 R=reflect(-V,n);
 float nv=max(dot(n,V),0.);
 float F=spec+(1.-spec)*pow(1.-nv,5.);
 vec3 irr=mix(vec3(.16),vec3(.98),soft(n.y,-.75,1.))+.34*max(dot(n,normalize(vec3(.45,.40,.80))),0.)+.26*max(dot(n,normalize(vec3(-.3,.35,-.88))),0.);
 float ao=soft(P.y,-.12,.62);irr*=mix(.32,1.,ao);
 vec3 rf=env(R,rough)*mix(.4,1.,ao);
 vec3 c;
 if(metal>.5)c=base*(rf*.95+irr*.20);
 else{
  vec3 flake=base*env(R,.55)*1.05*mix(.5,1.,ao);
  c=mix(base*irr*.8,base*irr*.62+flake*.52,car)+rf*F*gloss*1.05;
 }
 c=mix(c,vec3(.80,.81,.83)*(rf*.9+irr*.28),clamp(mt,0.,1.));
 c+=glow;
 O=vec4(pow(aces(c*1.02),vec3(1./2.2)),1.);
}`,
].join('\n')

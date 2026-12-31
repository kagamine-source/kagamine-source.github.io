/* Interactive optical studies. A small WebGL 2 renderer, no network requests. */
(() => {
const surface=document.querySelector('.object');
if(!surface)return;
const canvas=surface.querySelector('canvas');
const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:false,antialias:false,powerPreference:'high-performance'});
if(!gl)return;
const vert=`#version 300 es
out vec2 uv;
void main(){
  vec2 pos=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  uv=pos;
  gl_Position=vec4(pos*2.-1.,0.,1.);
}`;
const frag=`#version 300 es
precision highp float;
in vec2 uv;
out vec4 outColor;
uniform vec3 angles;
uniform vec3 sun;
uniform float radius;
uniform float mode;
uniform sampler2D lettering;
uniform float scale;
uniform float animate;
mat3 world;
const vec3 paper=vec3(.952,.948,.931);
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float sq(float n){return n*n;}
float band(float n,float center,float width){return exp(-sq((n-center)/width));}
float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
// Twisted optical solid, alternate lobed lens and spiral.
float map(vec3 p){
  vec3 q=world*p;
  float r=max(.001,length(q.xy));
  vec2 sc=q.xy/r;
  float s=sc.x*sc.y*2., c=sc.x*sc.x-sc.y*sc.y;
  float s3=s*sc.x+c*sc.y;
  if(mode<.5){
    vec2 u=vec2(r-1.01-.08*s,q.z-.46*c);
    return (length(u)-.41-.09*s3)*.71;
  }else if(mode<1.5){
    float f=length(q);
    return (f-1.23-.167*c*q.y-.057*sin(12.*q.x+q.y*2.)*.65)*.64;
  }
  vec2 u=vec2(r-.96-.2*s3,q.z-.19*s3);
  u=mat2(c,s,-s,c)*u;
  vec2 b=abs(u)-vec2(.235,.18);
  return (length(max(b,vec2(0)))+min(0.,max(b.x,b.y))-.147)*.54;
}
vec3 normalAt(vec3 p){
  vec2 k=vec2(1.,-1.)*.0017;
  return normalize(k.xyy*map(p+k.xyy)+k.yyx*map(p+k.yyx)+k.yxy*map(p+k.yxy)+k.xxx*map(p+k.xxx));
}
float ball(vec3 p,vec3 d){
  vec3 q=p-sun;
  float b=dot(d,q),h=b*b-dot(q,q)+radius*radius;
  return h>0.?-b-sqrt(h):-1.;
}
vec3 vermilion(vec3 p,vec3 d,float t){
  vec3 n=normalize(p+d*t-sun);
  float l=dot(n,normalize(vec3(-.45,.82,.4)))*.5+.5;
  vec3 col=mix(vec3(.48,.038,.006),vec3(1.,.205,.022),smoothstep(.10,.67,l));
  col+=vec3(.12,.18,.12)*pow(l,6.);
  col+=vec3(.13,.11,.057)*pow(1.-abs(dot(n,d)),3.);
  return col+vec3(.034*(hash(gl_FragCoord.xy)-.5));
}
vec3 studio(vec3 p,vec3 d){
  float a=ball(p,d);
  if(a>.001)return vermilion(p,d,a);
  float x=d.x,y=d.y,z=d.z;
  float h=y+.22*x-.12*z;
  float u=x-.35*y+.2*z;
  vec3 col=mix(vec3(.54,.575,.61),vec3(1.),smoothstep(-.68,.03,h));
  col=mix(col,vec3(.085,.075,.084),smoothstep(.04,.13,h)*(1.-smoothstep(.15,.49,h)));
  col=mix(col,vec3(.022),smoothstep(.7,.78,u)*(1.-smoothstep(.82,.97,u)));
  col=mix(col,vec3(.08,.10,.145),smoothstep(-.98,-.94,u)*(1.-smoothstep(-.91,-.68,u)));
  col+=vec3(.54,.62,.67)*(band(h,-.41,.13)+band(u,.69,.028)+band(h,.54,.053));
  col+=vec3(1.)*(.68*band(u,-.79,.024)+.75*band(h,.43,.01)+.43*band(h,-.73,.036));
  col*=1.-.89*band(h,-.51,.018)-.48*band(u,.59,.032);
  col+=vec3(.23,.13,.06)*band(h,-.33,.11);
  col+=vec3(.03,.16,.22)*band(h,.046,.048);
  if(z<-.08){
    vec2 coord=.5+(p.xy+d.xy*(-2.4-p.z)/z)/(2.*scale);
    float mask=texture(lettering,coord).r;
    if(any(lessThan(coord,vec2(0)))||any(greaterThan(coord,vec2(1))))mask=0.;
    col=mix(col,paper,.85*smoothstep(.10,.94,-z));
    col=mix(col,vec3(.063),mask*.98);
  }
  return col;
}
// The exit angle is different for each spectral channel.
vec3 dispersion(vec3 p,vec3 d,vec3 n){
  vec3 central=refract(d,n,1.458);
  vec3 a=refract(d,n,1.437),b=refract(d,n,1.49);
  if(dot(central,central)<.1)return studio(p,reflect(d,n));
  if(dot(b,b)<.1)b=reflect(d,n);
  vec3 ca=studio(p,a),cb=studio(p,b),cc=studio(p,central);
  vec3 rgb=vec3(ca.r,cc.g,cb.b);
  return mix(rgb,cc,.22);
}
void main(){
  vec2 st=(uv-.5)*scale*2.;
  vec3 o=vec3(st,2.1),d=vec3(0,0,-1);
  vec3 c0=vec3(1,0,0),c1=vec3(0,1,0),c2=vec3(0,0,1);
  mat2 ax=rot(angles.x),ay=rot(angles.y),az=rot(angles.z);
  world=mat3(az[0],0.,az[1],0.,0.,0.,1.);
  world=mat3(vec3(ay[0].x,0.,ay[0].y),c1,vec3(ay[1].x,0.,ay[1].y))*world;
  world=mat3(c0,vec3(0.,ax[0]),vec3(0.,ax[1]))*world;
  float hit=ball(o,d),t=.36;
  for(int i=0;i<55;i++){
    float h=map(o+t*d);
    if(h<.0013)break;
    t+=h;
    if(t>4.)break;
  }
  vec3 p=o+t*d;
  if(hit>0.&&(hit<t||map(p)>.004)){outColor=vec4(vermilion(o,d,hit),1.);return;}
  if(t>4.||map(p)>.004){outColor=vec4(0.);return;}
  vec3 n=normalAt(p),rd=reflect(d,n);
  float cosine=clamp(dot(n,-d),0.,1.);
  float fresnel=.057+.94*pow(1.-cosine,4.);
  vec3 spec=studio(p,rd);
  vec3 inside=refract(d,n,1./1.455);
  vec3 q=p;
  vec3 col=vec3(0.);
  float dist=0.,remaining=1.;
  for(int j=0;j<3;j++){
    float travel=.014;
    for(int i=0;i<30;i++){
      float h=-map(q+travel*inside);
      if(h<.001)break;
      travel+=h;
    }
    q+=travel*inside;
    dist+=travel;
    vec3 normal=-normalAt(q);
    float a=abs(dot(inside,normal));
    float k=smoothstep(.694,.764,a);
    vec3 outDir=refract(inside,normal,1.458);
    if(k>.0){
      vec3 exitCol=dispersion(q,inside,normal);
      vec3 attenuation=exp(-vec3(.175,.112,.076)*dist);
      col+=remaining*exitCol*k*attenuation;
    }
    remaining*=1.-k;
    if(remaining<.005)break;
    inside=reflect(inside,normal);
  }
  col+=remaining*vec3(.028,.039,.058);
  col=mix(col,spec,fresnel);
  col+=max(spec-.77,0.)*.45;
  col+=vec3(.51,.55,.56)*pow(max(.0,rd.y*.8-rd.x*.6),60.);
  col+=vec3(.009*(hash(gl_FragCoord.xy)-.5));
  outColor=vec4(col,smoothstep(.0,.075,cosine));
}`;
function shader(kind,src){
 const s=gl.createShader(kind);gl.shaderSource(s,src);gl.compileShader(s);
 if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
 return s;
}
const program=gl.createProgram();
gl.attachShader(program,shader(gl.VERTEX_SHADER,vert));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,frag));
gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
gl.useProgram(program);
const id=name=>gl.getUniformLocation(program,name);
const u=Object.fromEntries(['angles','sun','mode','scale','radius','animate'].map(k=>[k,id(k)]));
const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);

const title=document.querySelector('.word');
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
let dirty=true,last=0,life=0,tick=0,show=true,drag=null;
let dx=0,dy=0,yaw=0,pitch=0,px=0,py=0,targetX=0,targetY=0;
let choice=Number(surface.dataset.start||0),switching=0,next=choice;
const configs=[
  [.66,-.32,-.31,-.105,-.045,.0,.39,1.76],
  [.11,-.2,.24,.75,-.38,1.35,.26,1.7],
  [.37,.36,.24,-.11,.16,.05,.35,1.79]
];
const sample=document.createElement('canvas');
function resize(){
  const bounds=canvas.getBoundingClientRect();
  if(!bounds.width)return;
  const size=Math.ceil(Math.min(1160,bounds.width*Math.max(1.66,devicePixelRatio)));
  if(canvas.width!==size){canvas.width=canvas.height=size;gl.viewport(0,0,size,size)}
  sample.width=sample.height=1024;
  const ctx=sample.getContext('2d');
  if(title){
    const r=title.getBoundingClientRect(),sty=getComputedStyle(title);
    const factor=1024/bounds.width;
    ctx.scale(factor,factor);
    ctx.font=sty.fontWeight+' '+sty.fontSize+' InterTight, Arial';
    ctx.letterSpacing=sty.letterSpacing;
    ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillStyle='#fff';
    ctx.fillText(title.textContent,r.left+r.width/2-bounds.left,r.top+r.height/2-bounds.top);
  }
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,sample);
  gl.generateMipmap(gl.TEXTURE_2D);
  dirty=true; request();
}
function request(){if(!tick&&show&&!document.hidden)tick=requestAnimationFrame(render)}
function render(now){
  tick=0;
  const dt=Math.min((now-last)/1000,.08);
  if(dt<.028&&!dirty&&!drag&&!switching){request();return}
  last=now;life+=dt;
  const damp=reduce.matches?1:1-Math.exp(-10*dt);
  yaw+=(dx-yaw)*damp;pitch+=(dy-pitch)*damp;
  px+=(targetX-px)*damp;py+=(targetY-py)*damp;
  const idle=reduce.matches?0:1;
  if(switching){switching=Math.max(0,switching-dt*1.8);if(switching<.5)choice=next}
  let [a,b,c,x,y,z,r,size]=configs[choice];
  let tr=Math.sin(switching*Math.PI);
  const scroll=Math.max(0,Math.min(1,scrollY/innerHeight))*idle;
  gl.uniform3f(u.angles,a+pitch+py*.20+.09*Math.sin(life*.52)*idle,
    b+yaw+px*.26+.17*Math.sin(life*.44)*idle+scroll*1.7+tr*1.8,
    c+.075*Math.sin(life*.57)*idle+.56*scroll);
  gl.uniform3f(u.sun,x+px*.18,y+py*.18+Math.sin(life)*.052*idle,z);
  gl.uniform1f(u.radius,r);
  gl.uniform1f(u.mode,choice);
  gl.uniform1f(u.scale,size*(1+tr*tr*1.65));
  gl.drawArrays(gl.TRIANGLES,0,3);
  surface.classList.add('active');
  dirty=false;
  if(!reduce.matches||switching)request();
}
function choose(i){
  next=(i+3)%3;
  if(reduce.matches)choice=next;else switching=1;
  dx=dy=0;
  const output=document.querySelector('.study output');
  if(output)output.innerHTML='<em>0'+(next+1)+'</em> / 03';
  request()
}
document.querySelectorAll('[data-delta]').forEach(el=>el.onclick=()=>choose(next+Number(el.dataset.delta)));
window.addEventListener('pointermove',e=>{
  if(drag){
    dx+=(e.clientX-drag.x)*5/canvas.clientWidth;
    dy+=(e.clientY-drag.y)*5/canvas.clientHeight;
    drag.x=e.clientX; drag.y=e.clientY;
    request();
  }else if(!reduce.matches&&e.pointerType==='mouse'){
    targetX=e.clientX/innerWidth*2-1;targetY=1-e.clientY/innerHeight*2;
  }
});
canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;
  drag={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('lostpointercapture',()=>{drag=null});
canvas.addEventListener('keydown',e=>{
  if(e.key==='ArrowLeft')dx-=.26;
  else if(e.key==='ArrowRight')dx+=.26;
  else if(e.key==='Home')dx=dy=0;
  else return;
  e.preventDefault();request();
});
new ResizeObserver(resize).observe(surface);
new IntersectionObserver(([e])=>{show=e.isIntersecting;request()}).observe(surface);
document.addEventListener('visibilitychange',request);
reduce.addEventListener('change',request);
canvas.addEventListener('webglcontextlost',()=>{surface.classList.remove('active');show=false});
document.fonts.ready.then(resize);
resize();
})();

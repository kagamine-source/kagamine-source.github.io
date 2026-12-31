/* A parametric, exploded lens. The glass shader is illustrative, not a ray trace. */
(() => {
  'use strict';
  const stage = document.querySelector('.stage');
  if (!stage || !window.THREE) return;
  const T = window.THREE, PI = Math.PI, TAU = PI * 2;
  const canvas = stage.querySelector('canvas');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  let renderer;
  try {
    const context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
    if(!context)return;
    renderer = new T.WebGLRenderer({canvas, context, alpha:true, antialias:true});
  } catch { return; }
  const scene = new T.Scene(), model = new T.Group();
  const camera = new T.PerspectiveCamera(26,1,.1,50);
  camera.position.set(0,0,7.2);
  scene.add(model);
  const groups = [];
  function group(offset) {
    const g = new T.Group();
    model.add(g); groups.push([g, offset]); return g;
  }
  function add(parent,geo,mat,z=0) {
    const m = new T.Mesh(geo,mat);
    m.position.z=z; parent.add(m); return m;
  }
  const vertexShader = /* glsl */`
    varying vec3 n,v,p;
    varying vec2 tex;
    void main() {
      vec4 view = modelViewMatrix * vec4(position,1.);
      p=position; n=normalize(normalMatrix*normal); v=-view.xyz;
      tex=uv;
      gl_Position=projectionMatrix*view;
    }
  `;
  // A studio light field shared by the anodised rings, polished edges and glass.
  const field = `
    varying vec3 n,v,p;
    varying vec2 tex;
    float sq(float x){return x*x;}
    float bell(float x,float width){return exp(-sq(x/width));}
    float grain(vec2 x){return fract(52.982*fract(dot(x,vec2(.06711056,.00583715))));}
    vec3 studio(vec3 R) {
      float a=atan(R.y,R.x);
      vec3 c=vec3(.055,.075,.11)*(.55+.45*R.y);
      c+=vec3(.6,.77,1.)*(.72*bell(a-2.05,.34)+.58*bell(a-2.45,.056)+.26*bell(a-2.25,.09));
      c+=vec3(.83,.92,1.)*(.63*bell(a-.82,.12)+.35*bell(a-.58,.048));
      c+=vec3(.1,.43,1.)*(1.24*bell(a+.38,.45)+.7*bell(a+.80,.12)+.43*bell(a+2.95,.12));
      c+=vec3(.35,.23,.85)*(.7*bell(a+1.15,.19)+.42*bell(a+2.17,.085));
      c+=vec3(.05,.26,1.)*.6*bell(a-1.5,.41);
      return c;
    }
  `;
  function metal(bright=1, ridges=0, tint=[1,1,1]) {
    return new T.ShaderMaterial({vertexShader, side:T.DoubleSide,
      uniforms:{light:{value:bright},teeth:{value:ridges},tint:{value:new T.Vector3(...tint)}},
      fragmentShader:field+`
        uniform float light, teeth;
        uniform vec3 tint;
        void main(){
          vec3 N=normalize(n),V=normalize(v);
          if(dot(N,V)<0.) N=-N;
          float a=atan(p.y,p.x);
          float band=sin(a*teeth);
          float r=length(p.xy);
          float factor=1.;
          if(teeth>0.) {
            factor=.37+.54*smoothstep(-.6,.1,band)+.26*bell(band-.12,.23);
            factor+=.07*cos(a*teeth*2.);
          }
          vec3 R=reflect(-V,N);
          float rim=pow(1.-abs(dot(N,V)),3.);
          vec3 spec=studio(R);
          float top=max(0.,dot(N,normalize(vec3(-.4,.9,.25))));
          vec3 base=vec3(.066,.076,.098)*(.67+.65*top);
          vec3 c=base+spec*(.45+.4*rim)+vec3(.26,.48,.91)*rim*.57;
          c+=vec3(.12,.35,.98)*(.24*bell(R.z+.86,.17)+.15*bell(R.z-.3,.15));
          c+=.014*(grain(gl_FragCoord.xy)-.5);
          c*=.985+.015*sin(1500.*(r+p.z));
          gl_FragColor=vec4(c*tint*light*factor,1.);
        }`});
  }
  const black=metal(.46), dark=metal(.75), steel=metal(1.28), edge=metal(2.18),
        cobalt=metal(2.6,0,[.14,.56,1.6]), knurl=metal(1.13,164), fine=metal(1.36,236);
  const flat=c=>new T.MeshBasicMaterial({color:c,side:T.DoubleSide});
  const azure=flat(0x4abfff), ink=flat(0x030815), white=flat(0xddeeff);
  const front=group(.99), glassGroup=group(.46), barrel=group(.04), middle=group(-.5),
        aperture=group(-.99), mount=group(-1.51);
  function lathe(g,profile,m,count=180){
    const geo=new T.LatheGeometry(profile.map(([r,z])=>new T.Vector2(r,z)),count);
    geo.rotateX(PI/2); return add(g,geo,m);
  }
  function band(g,z0,z1,r,m,inset=.03,bevel=.009){
    const b=Math.min(bevel,(z1-z0)*.45,inset*.48),i=r-inset;
    return lathe(g,[[i,z0],[r-b,z0],[r,z0+b],[r,z1-b],[r-b,z1],[i,z1],[i,z0]],m);
  }
  function rim(g,z,r,t,m){
    return add(g,new T.TorusGeometry(r,t,8,180),m,z);
  }
  // Blackened baffles and retaining ring.
  band(front,.690,.812,1.003,dark,.205,.018);
  band(front,.716,.774,1.009,fine,.014);
  rim(front,.8,.999,.007,edge);
  rim(front,.812,.975,.004,steel);
  band(front,.81,.823,.96,black,.137);
  rim(front,.824,.823,.005,edge);
  rim(front,.824,.81,.004,black);
  for(let i=0;i<6;i++) rim(front,.712+i*.016,.790+i*.002,.007,i%2?dark:black);
  band(front,.673,.69,1.002,cobalt);
  band(front,.654,.674,1.001,black);
  // Focus ring and scale, rear barrel, mount and contacts.
  band(barrel,-.158,.655,.99,dark,.185);
  band(barrel,.573,.646,1.014,steel);
  band(barrel,.593,.623,1.017,cobalt);
  rim(barrel,.609,1.017,.004,azure);
  band(barrel,.52,.57,1.011,dark);
  band(barrel,.048,.519,1.027,knurl,.057,.018);
  rim(barrel,.045,1.012,.007,steel);
  band(barrel,.003,.044,1.014,black);
  band(barrel,-.162,.001,1.007,dark,.081);
  band(middle,-.45,-.166,.965,black,.23);
  band(middle,-.21,-.17,.993,steel,.06);
  band(middle,-.4,-.218,.989,fine);
  band(middle,-.454,-.402,.978,dark);
  rim(middle,-.421,.978,.005,edge);
  band(aperture,-.67,-.459,.927,dark,.3,.024);
  band(aperture,-.62,-.59,.943,cobalt,.06);
  band(aperture,-.56,-.51,.936,steel,.05);
  band(mount,-.748,-.673,.866,black,.25);
  band(mount,-.78,-.743,.83,edge,.15);
  band(mount,-.88,-.78,.797,steel,.23);
  band(mount,-.91,-.88,.75,edge,.24);
  band(mount,-.942,-.909,.72,black,.31);
  rim(mount,-.942,.48,.016,steel);
  for(let i=0;i<9;i++){
    const a=i*.101-.39;
    const contact=add(mount,new T.BoxGeometry(.037,.087,.028),flat(0xd8ab63),-.946);
    contact.position.set(.59*Math.sin(a),-.59*Math.cos(a),-.948); contact.rotation.z=a;
  }
  function pin(g,a,z,r,size,mat){
    const d=add(g,new T.CylinderGeometry(size,size,.009,32),mat);
    d.rotation.z=a-PI/2; d.position.set(r*Math.cos(a),r*Math.sin(a),z);
  }
  pin(middle,2.1,-.429,.98,.02,flat(0xff4f27));
  pin(barrel,2.1,.545,1.011,.016,white);
  // Canvas typography is baked onto the actual surfaces and moves with them.
  function label(w,h,draw){
    const c=document.createElement('canvas'); c.width=w; c.height=h;
    const ctx=c.getContext('2d'); ctx.fillStyle='#e7edf7'; draw(ctx);
    const map=new T.CanvasTexture(c); map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide});
  }
  const lettering=label(2048,2048,c=>{
    c.translate(1024,1024); c.textAlign='center'; c.textBaseline='middle';
    function arc(str,start,step,size,color,reverse=false){
      c.fillStyle=color; c.font='bold '+size+'px Arial';
      [...str].forEach((letter,i)=>{
        c.save(); c.rotate(start+(i-(str.length-1)*.5)*step*(reverse?-1:1));
        c.translate(0,-901);
        if(reverse)c.rotate(PI);
        c.fillText(letter,0,0); c.restore();
      });
    }
    arc('ZIZHAN   OPTICS',-.42,.058,54,'#e4e9f7');
    arc('1 : 1.4    50 mm',.97,.049,50,'#ced8e4');
    arc('ASPHERICAL',3.48,.054,49,'#c0cce2',true);
    arc('Ø 77',4.55,.06,50,'#c0cce2',true);
    arc('K  •  01',2.37,.055,49,'#64bdff',true);
    for(let i=0;i<360;i++){
      c.rotate(TAU/360);
      if(i%45<33 || i%45>41)continue;
      c.fillStyle='#6591bf'; c.fillRect(-1,-972,2,12);
    }
    c.fillStyle='#47bbff'; c.beginPath();c.arc(-852,-298,16,0,TAU);c.fill();
  });
  add(front,new T.PlaneGeometry(2.02,2.02),lettering,.827);
  const scale=label(4096,112,c=>{
    c.font='bold 33px Arial'; c.textAlign='center';
    for(let i=0;i<256;i++){
      const x=i*16+8;
      c.fillStyle=i===42?'#ff4b25':'#c5d2e0';
      c.fillRect(x,3,i%8?2:4,i%8?12:32);
      if(i%8===0)c.fillText(['1.4','2','2.8','4','5.6','8','11','16','22','•','50','35','24','16','11','∞'][i/8%16],x,69);
    }
  });
  const tube=add(barrel,new T.CylinderGeometry(1.009,1.009,.148,180,1,true),scale,-.079);
  tube.rotation.x=PI/2;


  // Multiple displaced reflections mimic the coatings at several curved interfaces.
  const glassShader = field+`
    uniform float rad;
    uniform float layer;
    uniform float focus;
    float arc(vec2 xy,float dist,float thickness,float angle,float width){
      float a=atan(xy.y,xy.x)-angle;
      return bell(length(xy)-dist,thickness)*exp(-sq((1.-cos(a))/(width*width)));
    }
    float spot(vec2 p, vec2 center, float angle, vec2 size){
      vec2 q=p-center;
      q=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*q;
      return exp(-dot(q/size,q/size));
    }
    void main(){
      vec2 uv=p.xy/rad;
      vec3 V=normalize(v);
      vec3 N=normalize(n);
      vec3 R=reflect(-V,N);
      float r=length(uv);
      vec2 shift=vec2(V.x,V.y)-N.xy+uv*.285;
      vec2 xy=uv-shift*.23;
      float d=length(xy);
      float a=atan(xy.y,xy.x);
      vec3 blue=vec3(.045,.28,1.),cyan=vec3(.09,.87,1.),violet=vec3(.47,.13,1.);
      vec3 color=vec3(.016,.026,.063)+studio(R)*(.085+.23*r*r);
      color+=blue*(.27*bell(d-.64,.25)+.23*bell(d-.8,.07));
      color+=violet*(.11*bell(d-.44,.045)+.21*bell(d-.91,.032));
      color+=cyan*(.11*bell(d-.68,.02)+.17*bell(d-.52,.067));
      color*=.65+.23*sin(a*3.-.4)+.16*cos(2.*a+.4);
      // Diaphragm with nine overlapping blades.
      vec2 pt=uv-shift*.32;
      float phi=atan(pt.y,pt.x)+focus*.6;
      float blade=mod(phi+.349066,.698132)-.349066;
      float stop=length(pt)*cos(blade)-focus;
      float h=length(pt);
      vec3 iris=vec3(.024,.047,.106)+vec3(.04,.10,.17)*(blade+.35);
      iris+=blue*(.4*bell(stop,.008)+.15*bell(stop-.035,.02));
      iris+=cyan*.2*bell(stop-.006,.003);
      iris*=smoothstep(-.008,.001,stop);
      iris+=vec3(.007,.012,.041);
      color=mix(iris,color,smoothstep(.39,.43,h));
      for(int i=0;i<12;i++){
        float j=float(i);
        float rr=.424+j*.046;
        vec2 m=uv-shift*(.32-j*.02);
        color+=(mix(violet,cyan,.5+.5*cos(j*2.7)))*(.06+.16*sq(cos(a+j*.45)))*bell(length(m)-rr,.0035);
        color*=1.-.25*bell(length(m)-rr+.014,.009);
      }
      color+=cyan*(.52*arc(xy,.586,.022,-.62,.48)+.75*arc(xy,.615,.006,-.62,.61));
      color+=blue*(.94*arc(xy,.68,.079,-.9,.72)+.57*arc(xy,.55,.025,-1.6,.35));
      color+=violet*(.8*arc(xy,.73,.072,-2.08,.6)+.5*arc(xy,.55,.045,1.13,.54));
      color+=vec3(.08,.91,.87)*(.56*arc(xy,.72,.06,2.52,.49)+.5*arc(xy,.79,.014,2.75,.41));
      color+=vec3(.97,.26,.61)*.36*arc(xy,.79,.034,-2.57,.33);
      color+=vec3(.52,.8,1.)*.66*arc(uv,.94,.016,2.15,.46);
      color+=vec3(.6,.85,1.)*.74*arc(uv,.976,.006,-.73,.87);
      color+=vec3(.31,.52,1.)*.7*arc(pt,.43,.014,2.6,.6);
      color+=vec3(.58,.11,1.)*.4*arc(pt,.37,.024,-.82,.58);
      vec2 q=uv+shift*.38;
      color+=blue*.53*spot(q,vec2(-.34,.54),.56,vec2(.48,.23));
      color+=vec3(.38,.88,1.)*.58*spot(q,vec2(-.31,.58),.57,vec2(.36,.05));
      color+=vec3(.92,.99,1.)*.84*arc(q,.675,.029,2.10,.21);
      color+=cyan*.85*arc(q,.74,.009,2.02,.29);
      color+=vec3(.8,.89,1.)*.7*spot(q,vec2(-.18,.36),.48,vec2(.102,.027));
      color+=vec3(.7,.53,1.)*.86*spot(q,vec2(.28,-.3),.71,vec2(.062,.019));
      color+=blue*.48*spot(q,vec2(.23,-.29),.71,vec2(.24,.098));
      color+=violet*.59*spot(q,vec2(.44,.49),-.6,vec2(.17,.054));
      color+=vec3(.40,.46,1.)*.3*arc(q,.55,.15,.47,.39);
      color+=vec3(.43,.73,1.)*.54*arc(q,.86,.015,.15,.34);
      color+=blue*.7*bell(r-.989,.009);
      color+=.013*(grain(gl_FragCoord.xy)-.5);
      gl_FragColor=vec4(color,1.);
    }`;
  const focus={value:.226};
  function optic(g,z,r){
    const profile=Array.from({length:31},(_,i)=>[r*i/30,z+.13*r*(1-(i/30)**2)]);
    const m=new T.ShaderMaterial({vertexShader,fragmentShader:glassShader,side:T.DoubleSide,
      uniforms:{rad:{value:r},layer:{value:1},focus}});
    lathe(g,profile,m);
    lathe(g,profile.map(([x,y])=>[x,2*z-y-.065]),m);
    band(g,z-.075,z+.004,r+.019,cobalt,.025);
    rim(g,z+.009,r,.009,edge);
  }
  optic(glassGroup,.656,.793); optic(middle,-.272,.727); optic(mount,-.811,.557);
  band(aperture,-.546,-.503,.692,black,.44);
  for(let i=0;i<9;i++){
    const blade=add(aperture,new T.RingGeometry(.25,.65,18,1,i*TAU/9,TAU/9),i%2?dark:steel,-.497);
    blade.rotation.z=.23;
  }
  const state={yaw:0,pitch:0,split:0};
  let x=0,y=0,split=0,t=0,frame=0,last=0,drag=null,near=true,lost=false;
  function size(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio*1.54,2,1650/w));
    renderer.setSize(w,h,false); camera.aspect=w/h;camera.updateProjectionMatrix();
    request();
  }
  function request(){if(!frame && near && !document.hidden) frame=requestAnimationFrame(render);}
  function render(now){
    frame=0;
    if(lost)return;
    if(!reduced.matches && !drag && now-last<30 && Math.abs(x-state.yaw)+Math.abs(y-state.pitch)+Math.abs(split-state.split)<.0002){request();return;}
    const dt=Math.min((now-last)/1000,.06); last=now;t+=dt;
    const s=reduced.matches?1:1-Math.exp(-dt*9);
    x+=(state.yaw-x)*s; y+=(state.pitch-y)*s; split+=(state.split-split)*s;
    const idle=!reduced.matches&&!drag;
    const f=idle?.034:0;
    model.rotation.order='YXZ';
    model.rotation.set(.36+y+f*Math.cos(t*.76)-split*.13,-.59+x+f*Math.sin(t*.72)-split*.51,-.12+f*Math.sin(t*.49));
    model.position.set(.098-.126*split,.047*Math.sin(t*1.1)*Number(idle)+.061,.02);
    model.scale.setScalar(Math.min(1,camera.aspect/1.15)*1.078/(1.+.55*split));
    groups.forEach(([g,offset])=>{g.position.z=(offset+.26)*split;});
    focus.value=.20+.044*Math.sin(t*.58)*Number(idle)+.08*split;
    renderer.render(scene,camera);
    stage.classList.add('ready');
    if(!reduced.matches || Math.abs(x-state.yaw)+Math.abs(y-state.pitch)+Math.abs(split-state.split)>.0002) request();
  }
  const box=stage.closest('.instrument'), expand=box.querySelector('.expand'), reset=box.querySelector('.reset');
  function resetAngles(){ state.yaw=state.pitch=0; request(); }
  expand.onclick=()=>{
    state.split=1-state.split;
    expand.setAttribute('aria-pressed',String(!!state.split));
    expand.querySelector('span').textContent=state.split?'组装镜头':'拆解镜头';
    resetAngles();
  };
  reset.onclick=()=>{if(state.split) expand.click();else resetAngles();};
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    state.yaw+=(e.clientX-drag.x)*6/canvas.clientWidth;
    state.pitch=Math.max(-1.7,Math.min(1.1,state.pitch+(e.clientY-drag.y)*5/canvas.clientHeight));
    drag.x=e.clientX;drag.y=e.clientY;request();
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null;request();});
  canvas.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return;
    e.preventDefault();
    if(e.key==='Home')reset.click();
    if(e.key==='ArrowLeft')state.yaw-=.18;
    if(e.key==='ArrowRight')state.yaw+=.18;
    if(e.key==='ArrowUp')state.pitch=Math.max(-1.7,state.pitch-.15);
    if(e.key==='ArrowDown')state.pitch=Math.min(1.1,state.pitch+.15);
    request();
  });
  canvas.addEventListener('webglcontextlost',()=>{lost=true; stage.classList.remove('ready');});
  canvas.addEventListener('webglcontextrestored',()=>{lost=false;request();});
  new ResizeObserver(size).observe(stage);
  new IntersectionObserver(([entry])=>{near=entry.isIntersecting;request();}).observe(stage);
  document.addEventListener('visibilitychange',request);
  reduced.addEventListener('change',request);
  size();
})();


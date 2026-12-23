// Visor de maquetas 3D (three.js). Se abre adentro de la sección "Maquetas 3D" del portal y no trae ningún dato:
// el modelo, la foto del suelo y las fotos de inspección se los pasa el portal (window.parent.maquetaAbierta),
// que los lee de la base con la sesión y los permisos del usuario. Este archivo es público; los datos no.
//   Ejes: [norte, oeste, alto] en metros. Pieza: {t: tipo, m: material, g: capa, id: elemento, ...}
const $=s=>document.querySelector(s);
const avisar=t=>{$('#car').hidden=false;$('#car').textContent=t};
const D=(()=>{try{return window.parent!==window&&window.parent.maquetaAbierta||null}catch(e){return null}})();
if(!D)avisar('Las maquetas se abren desde el portal, en la sección Maquetas 3D.');
else if(!window.THREE)avisar('No se pudo cargar el visor 3D. Revisá la conexión y volvé a abrir la maqueta.');
else arrancar().catch(e=>{console.warn(e);avisar('No se pudo abrir la maqueta: '+(e&&e.message||e))});

async function arrancar(){
document.documentElement.dataset.theme=D.oscuro?'dark':'light';
$('h1').textContent=D.nombre;$('#llena').onclick=()=>{$('#llena').textContent=D.pantallaCompleta()?'Achicar':'Pantalla completa'};
const [modelo,urlSuelo,urlMini]=await Promise.all([D.modelo(),D.archivo('suelo').catch(()=>''),D.archivo('mini').catch(()=>'')]);
if(!modelo)throw new Error('falta cargar el modelo.');
if(urlMini){const e=document.createElement('style');e.textContent='#tira button{background-image:url('+urlMini+')}';document.head.append(e)}
const V3=(p)=>new THREE.Vector3(p[0],p[2],-p[1]);   // [norte, oeste, alto] -> escena
const {P,E}=modelo;
const R=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:false});
R.setPixelRatio(Math.min(devicePixelRatio,2));R.outputEncoding=THREE.sRGBEncoding;R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;
$('#v').append(R.domElement);R.domElement.setAttribute('role','img');R.domElement.setAttribute('aria-label','Maqueta 3D de la estación');
const S=new THREE.Scene(), cam=new THREE.PerspectiveCamera(38,1,.5,900), ctl=new THREE.OrbitControls(cam,R.domElement);
ctl.enableDamping=true;ctl.dampingFactor=.09;ctl.maxPolarAngle=1.55;ctl.minDistance=3;ctl.maxDistance=420;ctl.screenSpacePanning=false;
S.add(new THREE.HemisphereLight(0xffffff,0x9aa58a,.8));
const sol=new THREE.DirectionalLight(0xfff3dc,.85);sol.position.set(70,120,-85);sol.castShadow=true;sol.shadow.mapSize.set(4096,4096);
Object.assign(sol.shadow.camera,{left:-105,right:105,top:85,bottom:-85,near:10,far:330});sol.shadow.bias=-.0006;sol.shadow.normalBias=.06;S.add(sol);
let sucio=true;const pedir=()=>{sucio=true};

// base con la foto aérea ya limpia
const [U0,U1,W0,W1]=D.base;
const suelo=new THREE.Mesh(new THREE.PlaneGeometry(U1-U0,W1-W0),new THREE.MeshLambertMaterial({color:0x7f9a4e}));
suelo.rotation.x=-Math.PI/2;suelo.position.set((U0+U1)/2,0,-(W0+W1)/2);suelo.receiveShadow=true;S.add(suelo);
const base=new THREE.Mesh(new THREE.BoxGeometry(U1-U0+3,3,W1-W0+3),new THREE.MeshLambertMaterial({color:0x1c201e}));base.position.set((U0+U1)/2,-1.56,-(W0+W1)/2);S.add(base);
const canto=new THREE.Mesh(new THREE.BoxGeometry(U1-U0+3.2,.35,W1-W0+3.2),new THREE.MeshLambertMaterial({color:0xe88f00}));canto.position.set((U0+U1)/2,-.35,-(W0+W1)/2);S.add(canto);
const fin=()=>{$('#car').hidden=true;pedir()};
urlSuelo?new THREE.TextureLoader().load(urlSuelo,t=>{t.encoding=THREE.sRGBEncoding;t.anisotropy=R.capabilities.getMaxAnisotropy();suelo.material.map=t;suelo.material.color.set(0xffffff);suelo.material.needsUpdate=true;fin()},undefined,fin):fin();

// piezas agrupadas por forma, material y capa
const COL={horm:0xb9b4a8,viga:0xcfccc4,galv:0x9ca3a4,porc:0xc9ccca,marr:0x5a2f25,pared:0xdfe9ec,pared2:0xdcdad2,techo:0xc4bfb8,muro:0x8d8a83,tcel:0x8fb3c9,tverde:0x9db8a6,rojo:0xb4432e};
const aLin=c=>new THREE.Color(c).convertSRGBToLinear(), lam=c=>new THREE.MeshLambertMaterial({color:aLin(c)}), mats={};for(const k in COL)mats[k]=lam(COL[k]);
const capas={port:new THREE.Group(),eq:new THREE.Group(),traf:new THREE.Group(),edif:new THREE.Group(),cond:new THREE.Group(),otro:new THREE.Group(),cerco:new THREE.Group(),arbol:new THREE.Group()};
for(const k in capas)S.add(capas[k]);
const lotes={}, geos={}, q=new THREE.Quaternion(), Y=new THREE.Vector3(0,1,0), hilos={};
const lote=(k,geo,p,mt)=>{const c=k+'|'+p.m+'|'+p.g;(lotes[c]=lotes[c]||{geo,m:p.m,g:p.g,l:[]}).l.push([mt,p.id])};
const eje=(p,ra)=>{const a=V3(p.a),b=V3(p.b),d=b.clone().sub(a),L=d.length();q.setFromUnitVectors(Y,d.divideScalar(L));return new THREE.Matrix4().compose(a.add(b).multiplyScalar(.5),q,new THREE.Vector3(ra,L,ra))};
for(const p of P){
  if(p.t=='cyl'){const k='c'+(Math.round(p.r1/p.r0*20)/20);geos[k]=geos[k]||new THREE.CylinderGeometry(+k.slice(1),1,1,10);lote(k,geos[k],p,eje(p,p.r0))}
  else if(p.t=='ais'){const L=Math.hypot(...p.a.map((x,i)=>x-p.b[i])),n=Math.max(4,Math.round(L/.15)),k='a'+n;
    if(!geos[k]){const pt=[new THREE.Vector2(.001,-.5)];for(let i=0;i<n;i++){const y=-.5+i/n;pt.push(new THREE.Vector2(.45,y+.05/n),new THREE.Vector2(1,y+.4/n),new THREE.Vector2(.45,y+.75/n))}pt.push(new THREE.Vector2(.45,.5),new THREE.Vector2(.001,.5));geos[k]=new THREE.LatheGeometry(pt,9)}
    lote(k,geos[k],p,eje(p,p.r))}
  else if(p.t=='box'){geos.b=geos.b||new THREE.BoxGeometry(1,1,1);lote('b',geos.b,p,new THREE.Matrix4().compose(V3(p.c),new THREE.Quaternion(),new THREE.Vector3(p.s[0],p.s[2],p.s[1])))}
  else if(p.t=='hilo'){const a=V3(p.a),b=V3(p.b),h=hilos[p.g]=hilos[p.g]||[];let ant=a;for(let i=1;i<=14;i++){const t=i/14,c=a.clone().lerp(b,t);c.y-=4*p.f*t*(1-t);h.push(ant,c);ant=c}}
  else if(p.t=='malla'){const a=V3(p.a),b=V3(p.b),L=a.distanceTo(b),m=new THREE.Mesh(new THREE.PlaneGeometry(L,p.h),new THREE.MeshBasicMaterial({color:0xdfe3df,transparent:true,opacity:.2,side:2,depthWrite:false}));m.position.copy(a.add(b).multiplyScalar(.5)).setY(p.h/2);m.rotation.y=-Math.atan2(V3(p.b).z-V3(p.a).z,V3(p.b).x-V3(p.a).x);capas.cerco.add(m)}
  else if(p.t=='arbol'){const g=new THREE.IcosahedronGeometry(1,2),v=g.attributes.position;for(let i=0;i<v.count;i++){const s=.86+.2*Math.sin(v.getX(i)*7+p.a[0])*Math.cos(v.getZ(i)*6+p.a[1])+.08*Math.sin(v.getY(i)*11);v.setXYZ(i,v.getX(i)*s,v.getY(i)*s,v.getZ(i)*s)}g.computeVertexNormals();
    const m=new THREE.Mesh(g,lam([0x5c7d3a,0x6b8a42,0x4f7238][Math.abs(Math.round(p.a[0]))%3]));m.scale.set(p.r,p.h*.42,p.r);m.position.copy(V3([p.a[0],p.a[1],p.h*.56]));m.castShadow=true;capas.arbol.add(m);
    if(p.h>4){const t=new THREE.Mesh(new THREE.CylinderGeometry(.18,.28,p.h*.4,7),lam(0x6b5a48));t.position.copy(V3([p.a[0],p.a[1],p.h*.2]));capas.arbol.add(t)}}
}
const tocables=[suelo];
for(const c in lotes){const o=lotes[c],m=new THREE.InstancedMesh(o.geo,mats[o.m],o.l.length);o.l.forEach(([t],i)=>m.setMatrixAt(i,t));m.userData.ids=o.l.map(x=>x[1]);m.castShadow=m.receiveShadow=true;m.frustumCulled=false;capas[o.g].add(m);tocables.push(m);
  const b=new THREE.Color(1,1,1);o.l.forEach((_,i)=>m.setColorAt(i,b))}
for(const g in hilos)capas.cond.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(hilos[g]),new THREE.LineBasicMaterial({color:0x3b403e,transparent:true,opacity:.85})));

// selección
let FO=[];const porZona=z=>z=='*'?FO:z=='!'?FO.filter(f=>f.o):FO.filter(f=>f.z.includes(z));
const blanco=new THREE.Color(1,1,1), marca=new THREE.Color(2.2,1.3,.05);let sel=-1;
const elegir=i=>{for(const m of tocables)if(m.instanceColor){m.userData.ids.forEach((d,k)=>{if(d==sel||d==i)m.setColorAt(k,d==i?marca:blanco)});m.instanceColor.needsUpdate=true}
  sel=i;const e=E[i];$('#ficha').hidden=!e;if(e){$('#ficha b').textContent=e.n;$('#ficha p').textContent=e.txt||'';const n=porZona(e.n).length,b=$('#ficha .ver');b.hidden=!n;b.textContent=n==1?'Ver 1 foto':'Ver '+n+' fotos';b.onclick=()=>abrir(porZona(e.n),0,e.n)}pedir()};
$('#ficha .x').onclick=()=>elegir(-1);

// carteles
const conCartel=D.carteles||[];
const rot=[];const cartel=(t,pos,cls)=>{const d=document.createElement('div');d.textContent=t;if(cls)d.className=cls;$('#rot').append(d);const r={d,pos,cls};rot.push(r);return r};
for(const n of conCartel){const e=E.find(x=>x.n==n);if(e)cartel(n,V3([e.u,e.v,e.h+1]))}
let verNombres=innerWidth>640;
const ubicar=()=>{const w=R.domElement.clientWidth,h=R.domElement.clientHeight,v=new THREE.Vector3(),usados=[];
  for(const r of [...rot].sort((a,b)=>(b.cls?1:0)-(a.cls?1:0)||a.pos.distanceTo(cam.position)-b.pos.distanceTo(cam.position))){v.copy(r.pos).project(cam);const an=r.d.offsetWidth||110,x=(v.x+1)/2*w-an/2,y=(1-v.y)/2*h-28;
    const ok=(r.cls||verNombres)&&v.z<1&&x>-an&&x<w&&y>0&&y<h&&!usados.some(o=>Math.abs(o[0]-x)<(o[2]+an)/2+4&&Math.abs(o[1]-y)<28);
    r.d.style.visibility=ok?'':'hidden';if(ok){usados.push([x,y,an]);r.d.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`}}};

// medir
let midiendo=false,pts=[],medida=null;const gm=new THREE.Group();S.add(gm);
const limpiar=()=>{pts=[];while(gm.children.length)gm.remove(gm.children[0]);if(medida){medida.d.remove();rot.splice(rot.indexOf(medida),1);medida=null}pedir()};
const punto=p=>{if(pts.length==2)limpiar();pts.push(p);const s=new THREE.Mesh(new THREE.SphereGeometry(.28,14,10),new THREE.MeshBasicMaterial({color:0xf5c400,depthTest:false}));s.position.copy(p);s.renderOrder=9;gm.add(s);
  if(pts.length==2){const l=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:0xf5c400,depthTest:false}));l.renderOrder=8;gm.add(l);
    const f=x=>x.toFixed(1).replace('.',','),d=pts[0].distanceTo(pts[1]),dh=Math.abs(pts[0].y-pts[1].y);medida=cartel(f(d)+' m'+(dh>.5&&d-dh>.2?' (desnivel '+f(dh)+' m)':''),pts[0].clone().lerp(pts[1],.5),'med');aviso('Distancia: '+f(d)+' m','Tocá otros dos puntos para medir de nuevo.')}
  else aviso('Medir','Ahora tocá el segundo punto.');pedir()};
const aviso=(a,b)=>{$('#ficha').hidden=false;$('#ficha b').textContent=a;$('#ficha p').textContent=b;$('#ficha .ver').hidden=true};
const ray=new THREE.Raycaster();let ab=null;
R.domElement.addEventListener('pointerdown',e=>ab=[e.clientX,e.clientY]);
R.domElement.addEventListener('pointerup',e=>{if(!ab||Math.hypot(e.clientX-ab[0],e.clientY-ab[1])>6)return;const b=R.domElement.getBoundingClientRect();
  ray.setFromCamera({x:(e.clientX-b.left)/b.width*2-1,y:1-(e.clientY-b.top)/b.height*2},cam);
  const h=ray.intersectObjects(tocables.filter(o=>o==suelo||o.parent.visible))[0];if(midiendo){if(h)punto(h.point.clone());return}
  elegir(h&&h.object.userData.ids?h.object.userData.ids[h.instanceId]:-1)});

// vistas
const VI=D.vistas;
let vuelo=null;const volar=(p,t,f)=>{vuelo={t0:quieto?-1e9:performance.now(),a:cam.position.clone(),b:p,c:ctl.target.clone(),d:t,f0:cam.fov,f1:f}};const quieto=matchMedia('(prefers-reduced-motion:reduce)').matches;
const ir=(n,ya)=>{let [p,t]=VI[n].map(a=>new THREE.Vector3(...a));const f=Math.max(1,1.45/cam.aspect);if(n=='General'||n=='Desde arriba')p=t.clone().add(p.clone().sub(t).multiplyScalar(Math.min(f,2.1)));
  document.querySelectorAll('#vistas button').forEach(b=>b.setAttribute('aria-pressed',b.textContent==n));
  if(ya||quieto){cam.position.copy(p);ctl.target.copy(t);cam.fov=38;cam.updateProjectionMatrix();vuelo=null}else volar(p,t,38);pedir()};
for(const n in VI){const b=document.createElement('button');b.textContent=n;b.onclick=()=>ir(n);$('#vistas').append(b)}
ctl.addEventListener('start',()=>{vuelo=null;document.querySelectorAll('#vistas button').forEach(b=>b.setAttribute('aria-pressed',false))});ctl.addEventListener('change',pedir);
const llave=(n,on,f)=>{const b=document.createElement('button');b.textContent=n;b.setAttribute('aria-pressed',on);b.onclick=()=>{on=!on;b.setAttribute('aria-pressed',on);f(on);R.shadowMap.needsUpdate=true;pedir()};$('#capas').append(b);return b};
llave('Medir',false,o=>{midiendo=o;elegir(-1);limpiar();if(o)aviso('Medir','Tocá el primer punto sobre la maqueta.')});$('#capas').append(document.createElement('i'));
llave('Fotos',true,o=>{verPines=o;lin.visible=o});llave('Nombres',verNombres,o=>verNombres=o);llave('Cables',true,o=>capas.cond.visible=o);llave('Equipos',true,o=>capas.eq.visible=o);llave('Edificios',true,o=>capas.edif.visible=o);llave('Árboles',true,o=>capas.arbol.visible=o);

const ancho=()=>!$('#pan').hidden&&innerWidth>760?$('#pan').offsetWidth:0;
const medirPantalla=()=>{const w=innerWidth-ancho(),h=innerHeight;cam.aspect=w/h;cam.updateProjectionMatrix();R.setSize(w,h);pedir()};
addEventListener('resize',medirPantalla);medirPantalla();ir('General',true);R.shadowMap.autoUpdate=false;R.shadowMap.needsUpdate=true;

// fotos de inspección
let verPines=true,L=[],K=0;const lin=new THREE.Group(),mira=new THREE.Group(),pines=[];S.add(lin,mira);
const pin=(g)=>{const b=document.createElement('button'),s=document.createElement('span');s.textContent=g.l.length;b.append(s);b.setAttribute('aria-label',g.l.length+' fotos desde este punto');if(g.l.some(f=>f.o))b.className='obs';
  b.onclick=()=>{const k=g.l.findIndex(f=>f.o);abrir(g.l,Math.max(0,k),'')};$('#pines').append(b);pines.push({b,g,pos:V3(g.p)})};
const ponerPines=()=>{const w=R.domElement.clientWidth,h=R.domElement.clientHeight,v=new THREE.Vector3();for(const p of pines){v.copy(p.pos).project(cam);const ok=verPines&&v.z<1&&Math.abs(v.x)<1.02&&Math.abs(v.y)<1.02&&p.pos.distanceTo(cam.position)>1.5;
  p.b.style.visibility=ok?'':'hidden';if(ok){p.b.style.transform=`translate(${((v.x+1)/2*w).toFixed(1)}px,${((1-v.y)/2*h).toFixed(1)}px)`;p.b.style.zIndex=Math.round((1-v.z)*1e5)}p.b.classList.toggle('act',!$('#pan').hidden&&p.g.l.includes(L[K]))}};
const abrir=(l,k,z)=>{if(!l.length)return;L=l;$('#ficha').hidden=true;if(midiendo)$('#capas button').click();const o=$('#zona');[...o.querySelectorAll('.pto')].forEach(x=>x.remove());if(!z){const x=new Option('Este punto ('+l.length+')','');x.className='pto';o.prepend(x)}o.value=z;
  $('#pan').hidden=false;document.documentElement.style.setProperty('--pw',ancho()+'px');medirPantalla();
  $('#tira').replaceChildren(...l.map((f,i)=>{const b=document.createElement('button');b.style.backgroundPosition=`-${f.n%12*80}px -${Math.floor(f.n/12)*60}px`;b.setAttribute('aria-label','Foto '+(i+1));b.onclick=()=>foto(i);return b}));foto(k)};
const cerrar=()=>{$('#pan').hidden=true;document.documentElement.style.setProperty('--pw','0px');while(mira.children.length)mira.remove(mira.children[0]);medirPantalla()};
const ponerFoto=(sel,clave)=>{const im=$(sel),fig=im.parentElement;im.dataset.k=clave;im.removeAttribute('src');fig.dataset.estado='cargando';
  D.archivo(clave).then(u=>{if(im.dataset.k!=clave)return;if(!u){fig.dataset.estado='falta';return}im.src=u;fig.dataset.estado='lista'}).catch(()=>{if(im.dataset.k==clave)fig.dataset.estado='falta'})};
const foto=k=>{K=(k+L.length)%L.length;const f=L[K],nn=String(f.i).padStart(3,'0');ponerFoto('#fv','v'+nn);ponerFoto('#ft','t'+nn);$('#fv').alt=f.c;$('#ft').alt=f.c+', térmica';
  $('#ptit').textContent=f.c;$('#pmeta').textContent=f.z.join(' · ')+' · '+f.h.slice(0,5)+' h · '+f.v;$('#pobs').hidden=!f.o;$('#pobs').textContent=f.o||'';$('#pcu').textContent=(K+1)+' de '+L.length;
  [...$('#tira').children].forEach((b,i)=>b.setAttribute('aria-pressed',i==K));const a=$('#tira').children[K];if(a)$('#tira').scrollLeft=a.offsetLeft-$('#tira').clientWidth/2+40;
  while(mira.children.length)mira.remove(mira.children[0]);const m=new THREE.MeshBasicMaterial({color:0xf5c400,depthTest:false,transparent:true,opacity:.9}),A=V3(f.p),B=V3(f.q),d=B.clone().sub(A),n=d.length(),c=new THREE.Mesh(new THREE.CylinderGeometry(.07,.07,n,6),m);
  c.position.copy(A).addScaledVector(d,.5);c.quaternion.setFromUnitVectors(Y,d.divideScalar(n));c.renderOrder=7;const e=new THREE.Mesh(new THREE.SphereGeometry(.4,16,12),m);e.position.copy(B);e.renderOrder=7;mira.add(c,e);mira.visible=true;pedir()};
const desdeAca=()=>{const f=L[K],a=V3(f.p),b=V3(f.q);if(Math.hypot(a.x-b.x,a.z-b.z)<1)a.z=b.z+.8;if(a.distanceTo(b)<4)b.sub(a).setLength(4).add(a);mira.visible=false;if(innerWidth<=760)cerrar();document.querySelectorAll('#vistas button').forEach(x=>x.setAttribute('aria-pressed',false));volar(a,b,Math.min(60,Math.max(14,2*Math.atan(.375/f.F)*180/Math.PI)));pedir()};
$('#pcer').onclick=cerrar;$('#pant').onclick=()=>foto(K-1);$('#psig').onclick=()=>foto(K+1);$('#pver').onclick=desdeAca;$('#zona').onchange=e=>abrir(porZona(e.target.value),0,e.target.value);
addEventListener('keydown',e=>{if($('#pan').hidden||$('#gran').open||e.target.id=='zona')return;if(e.key=='ArrowLeft')foto(K-1);else if(e.key=='ArrowRight')foto(K+1);else if(e.key=='Escape')cerrar()});
for(const i of['#fv','#ft'])$(i).onclick=e=>{if(!e.target.src)return;const g=$('#gran img');g.src=e.target.src;g.alt=e.target.alt;g.className='';$('#gran').showModal()};
$('#gran img').onclick=e=>e.target.classList.toggle('g');$('#gran button').onclick=()=>$('#gran').close();
{const j=D.fotos;FO=j;const gr=[];for(const f of FO){let g=gr.find(g=>Math.hypot(...g.p.map((x,i)=>x-f.p[i]))<3);if(!g)gr.push(g={p:f.p,l:[]});g.l.push(f)}gr.forEach(pin);
  const pt=[];for(const g of gr){pt.push(V3(g.p),V3([g.p[0],g.p[1],0]))}lin.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pt),new THREE.LineBasicMaterial({color:0xd8a800,transparent:true,opacity:.55})));
  const o=$('#zona');o.append(new Option('Todas las fotos ('+FO.length+')','*'),new Option('Para revisar ('+porZona('!').length+')','!'));[...new Set(FO.flatMap(f=>f.z))].sort((a,b)=>a.localeCompare(b,'es',{numeric:true})).forEach(z=>o.append(new Option(z+' ('+porZona(z).length+')',z)));pedir()}
const cuadro=t=>{requestAnimationFrame(cuadro);
  if(vuelo){const k=Math.min(1,(t-vuelo.t0)/1100),s=k<0?0:k*k*(3-2*k);cam.position.lerpVectors(vuelo.a,vuelo.b,s);ctl.target.lerpVectors(vuelo.c,vuelo.d,s);cam.fov=vuelo.f0+(vuelo.f1-vuelo.f0)*s;cam.updateProjectionMatrix();sucio=true;if(k>=1)vuelo=null}
  ctl.update();if(cam.position.y<.6)cam.position.y=.6;if(!sucio)return;sucio=false;R.render(S,cam);ubicar();ponerPines()};
requestAnimationFrame(cuadro);window.maqueta={abrir,porZona,desdeAca,ir,elegir};
}

/* Matchapizza concert visualizer. Photo-informed, illustrative show geometry.
 * Three.js r160 (MIT). See THREE-LICENSE.txt. All texture artwork is procedural.
 */
(()=>{
'use strict';
function create(host){
  const T=window.THREE;if(!T)return null;
  let renderer;
  try{renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});}catch{return null;}
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75));
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.domElement.className='sv-webgl-canvas';renderer.domElement.setAttribute('aria-hidden','true');
  host.appendChild(renderer.domElement);
  const camera=new T.PerspectiveCamera(50,1,.12,500),scene=new T.Scene();
  scene.background=new T.Color('#0b0d16');scene.fog=new T.FogExp2('#151426',.004);
  let building=false,contextLost=false;
  const showAssets=new Set();
  const assets=new Set(),roof=new T.Group(),venue=new T.Group(),show=new T.Group();
  scene.add(venue,roof,show);
  const own=v=>{assets.add(v);if(building)showAssets.add(v);return v;};
  const mat=(color,roughness=.7,metalness=.05,extra={})=>own(new T.MeshStandardMaterial({color,roughness,metalness,...extra}));
  const basic=(color,extra={})=>own(new T.MeshBasicMaterial({color,...extra}));
  const cube=own(new T.BoxGeometry(1,1,1));
  const mesh=(geometry,material,x=0,y=0,z=0,parent=show)=>{const m=new T.Mesh(geometry,material);m.position.set(x,y,z);parent.add(m);return m;};
  const box=(x,y,z,w,h,d,material,parent=show)=>{const m=mesh(cube,material,x+w/2,y+h/2,z+d/2,parent);m.scale.set(w,h,d);m.receiveShadow=true;return m;};
  const cylinderGeometry=own(new T.CylinderGeometry(1,1,1,8));
  const tubeBatches=new Map();
  function tube(a,b,r,material,parent=show){const start=new T.Vector3(...a),end=new T.Vector3(...b),delta=end.clone().sub(start),m=new T.Object3D();m.position.copy(start.clone().add(end).multiplyScalar(.5));m.scale.set(r,delta.length(),r);m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());m.updateMatrix();const key=parent.uuid+material.uuid;if(!tubeBatches.has(key))tubeBatches.set(key,{parent,material,matrices:[]});tubeBatches.get(key).matrices.push(m.matrix.clone());return m;}
  function flushTubes(){for(const batch of tubeBatches.values()){const inst=new T.InstancedMesh(cylinderGeometry,batch.material,batch.matrices.length);batch.matrices.forEach((matrix,i)=>inst.setMatrixAt(i,matrix));inst.receiveShadow=true;batch.parent.add(inst);}tubeBatches.clear();}
  const steel=mat('#5e6575',.36,.78),black=mat('#10131c',.7,.22),deck=mat('#282937',.5,.25),concrete=mat('#3a3d4c',.95),seatMat=mat('#303a50',.48,.08),fabric=mat('#292536',.95);
  const ledWhite=basic('#e8e2ff',{toneMapped:false});
  const hemi=new T.HemisphereLight('#b8c2ed','#1e1425',1.05);scene.add(hemi);
  const key=new T.DirectionalLight('#ddd9ff',2.2);key.position.set(-25,40,15);scene.add(key);
  const pink=new T.PointLight('#ea48d1',1800,125,2);pink.position.set(-19,13,-40);scene.add(pink);
  const blue=new T.PointLight('#7e9dff',1900,130,2);blue.position.set(22,14,-46);scene.add(blue);
  const front=new T.SpotLight('#fff0e9',20000,120,.65,.7,2);front.position.set(0,24,-22);front.target.position.set(0,1,-44);front.castShadow=true;front.shadow.mapSize.set(1024,1024);front.shadow.bias=-.0004;front.shadow.normalBias=.08;scene.add(front,front.target);

  // Texture maps retain detail under oblique lighting, without image downloads.
  const tex=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=own(new T.CanvasTexture(c));t.colorSpace=T.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t;};
  let seed=51;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  const floorTex=tex(512,512,(c,w,h)=>{c.fillStyle='#333441';c.fillRect(0,0,w,h);for(let n=0;n<18000;n++){const v=30+rand()*45;c.fillStyle=`rgba(${v},${v},${v},.3)`;c.fillRect(rand()*w,rand()*h,1,1);}c.strokeStyle='#1e202a';c.lineWidth=2;for(let x=0;x<=w;x+=128){c.beginPath();c.moveTo(x,0);c.lineTo(x,h);c.stroke();}for(let y=0;y<=h;y+=128){c.beginPath();c.moveTo(0,y);c.lineTo(w,y);c.stroke();}});
  floorTex.wrapS=floorTex.wrapT=T.RepeatWrapping;floorTex.repeat.set(5,3);deck.map=floorTex;
  const grille=tex(128,128,(c)=>{c.fillStyle='#15171c';c.fillRect(0,0,128,128);c.fillStyle='#40434b';for(let y=2;y<128;y+=5)for(let x=2;x<128;x+=5){c.beginPath();c.arc(x,y,1,0,7);c.fill();}});
  grille.wrapS=grille.wrapT=T.RepeatWrapping;grille.repeat.set(3,5);
  const speakerMat=mat('#777780',.77,.22,{map:grille});
  const ledTex=tex(2048,768,(c,w,h)=>{
    const bg=c.createLinearGradient(0,h,w,0);bg.addColorStop(0,'#151e64');bg.addColorStop(.4,'#5639a7');bg.addColorStop(.7,'#ab4ca6');bg.addColorStop(1,'#1a2869');c.fillStyle=bg;c.fillRect(0,0,w,h);
    for(let n=0;n<90;n++){const x=rand()*w,y=rand()*h,r=50+rand()*230,g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,n%2?'rgba(126,149,255,.16)':'rgba(255,117,220,.19)');g.addColorStop(1,'rgba(20,20,70,0)');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);}
    for(let n=0;n<550;n++){const x=rand()*w,y=rand()*h,r=.5+rand()*2;c.fillStyle=`rgba(240,235,255,${.2+rand()*.7})`;c.beginPath();c.arc(x,y,r,0,7);c.fill();}
    c.strokeStyle='rgba(209,196,255,.17)';c.lineWidth=2;for(let i=0;i<6;i++){c.beginPath();c.ellipse(w*.5,h*1.3,w*(.32+i*.1),h*(.3+i*.1),-.1,Math.PI,Math.PI*2);c.stroke();}
    c.textAlign='center';c.fillStyle='#fff3ff';c.font='600 115px Arial, sans-serif';c.fillText('STELLAR SEVEN',w/2,h*.51);c.font='500 31px Arial, sans-serif';c.fillStyle='#d3d1ff';c.fillText('D O M E   L I V E',w/2,h*.63);
    c.fillStyle='rgba(4,7,21,.15)';for(let y=0;y<h;y+=4)c.fillRect(0,y,w,1);
  });
  const ledMat=basic('#ffffff',{map:ledTex,toneMapped:false});
  const glowTex=tex(128,128,(c)=>{const g=c.createRadialGradient(64,64,0,64,64,63);g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.12,'rgba(255,255,255,.65)');g.addColorStop(.45,'rgba(255,255,255,.15)');g.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=g;c.fillRect(0,0,128,128);});
  const glowMaterial=(color,opacity=.65)=>own(new T.SpriteMaterial({map:glowTex,color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
  function glow(x,y,z,size,color,parent=show){const s=new T.Sprite(glowMaterial(color));s.position.set(x,y,z);s.scale.set(size,size,1);parent.add(s);return s;}
  const beamGeo=own(new T.CylinderGeometry(.08,1,1,24,1,true));
  function beam(from,to,width,color,opacity=.035){const a=new T.Vector3(...from),b=new T.Vector3(...to),d=b.clone().sub(a);const material=basic(color,{transparent:true,opacity,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,toneMapped:false});const m=mesh(beamGeo,material,...a.clone().add(b).multiplyScalar(.5).toArray());m.scale.set(width,d.length(),width);m.quaternion.setFromUnitVectors(new T.Vector3(0,-1,0),d.normalize());return m;}
  function truss(a,b,width=.8,parent=show){const delta=new T.Vector3(...b).sub(new T.Vector3(...a)),length=delta.length(),axis=delta.clone().normalize(),side=new T.Vector3(0,0,1);if(Math.abs(axis.z)>.8)side.set(1,0,0);const up=new T.Vector3().crossVectors(axis,side).normalize();const offset=[side.clone().multiplyScalar(width/2).add(up.clone().multiplyScalar(width/2)),side.clone().multiplyScalar(-width/2).add(up.clone().multiplyScalar(width/2)),side.clone().multiplyScalar(width/2).add(up.clone().multiplyScalar(-width/2)),side.clone().multiplyScalar(-width/2).add(up.clone().multiplyScalar(-width/2))];const p=(t,o)=>new T.Vector3(...a).addScaledVector(axis,t).add(o).toArray();offset.forEach(o=>tube(p(0,o),p(length,o),.075,steel,parent));for(let n=0;n<length;n+=2)for(const [u,v] of [[0,1],[0,2],[1,3],[2,3]])tube(p(n,offset[u]),p(Math.min(length,n+2),offset[v]),.035,steel,parent);}

  // Dome shell, concourse bands and individual chairs establish human scale.
  box(-98,-.35,-116,196,.35,202,mat('#282935',.9),venue);
  const dome=mesh(own(new T.SphereGeometry(1,48,20,0,Math.PI*2,0,Math.PI/2)),mat('#242837',.8,.12,{side:T.BackSide}),0,25,-17,roof);dome.scale.set(98,35,103);
  for(let k=0;k<20;k++){const a=k/20*Math.PI*2,pts=[];for(let j=0;j<=12;j++){const t=j/12*Math.PI/2;pts.push([Math.sin(a)*96*Math.cos(t),25+33*Math.sin(t),Math.cos(a)*101*Math.cos(t)-17]);}for(let j=0;j<pts.length-1;j++)tube(pts[j],pts[j+1],.12,steel,roof);}
  for(let j=1;j<5;j++){const t=j/6*Math.PI/2;for(let k=0;k<64;k++){const a=k/64*Math.PI*2,b=(k+1)/64*Math.PI*2;tube([Math.sin(a)*96*Math.cos(t),25+33*Math.sin(t),Math.cos(a)*101*Math.cos(t)-17],[Math.sin(b)*96*Math.cos(t),25+33*Math.sin(t),Math.cos(b)*101*Math.cos(t)-17],.07,steel,roof);}}
  function ringMesh(rx,rz,y,depth,rise,parent=venue){const positions=[];for(let k=0;k<96;k++){const a=k/96*Math.PI*2,b=(k+1)/96*Math.PI*2;const p=[Math.sin(a)*rx,y,Math.cos(a)*rz-17],q=[Math.sin(b)*rx,y,Math.cos(b)*rz-17],r=[Math.sin(a)*(rx+depth),y+rise,Math.cos(a)*(rz+depth)-17],s=[Math.sin(b)*(rx+depth),y+rise,Math.cos(b)*(rz+depth)-17];positions.push(...p,...q,...r,...r,...q,...s);}const g=own(new T.BufferGeometry());g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.computeVertexNormals();mesh(g,concrete,0,0,0,parent);}
  const seatShape=new T.Shape();seatShape.moveTo(-.39,-.3);seatShape.lineTo(.39,-.3);seatShape.lineTo(.39,.16);seatShape.quadraticCurveTo(.39,.36,.22,.38);seatShape.lineTo(-.22,.38);seatShape.quadraticCurveTo(-.39,.36,-.39,.16);seatShape.closePath();
  const backGeo=own(new T.ExtrudeGeometry(seatShape,{depth:.12,bevelEnabled:true,bevelThickness:.05,bevelSize:.045,bevelSegments:2,steps:1}));
  const padGeo=own(new T.BoxGeometry(.78,.12,.63));
  function chairs(positions,parent){const back=new T.InstancedMesh(backGeo,seatMat,positions.length),pad=new T.InstancedMesh(padGeo,seatMat,positions.length),leg=new T.InstancedMesh(cube,steel,positions.length*2),obj=new T.Object3D();positions.forEach((p,i)=>{const [x,y,z,angle=0]=p;obj.position.set(x,y+.83,z);obj.rotation.set(-.08,angle,0);obj.scale.set(1,1,1);obj.updateMatrix();back.setMatrixAt(i,obj.matrix);obj.position.set(x+Math.sin(angle)*-.27,y+.45,z+Math.cos(angle)*-.27);obj.rotation.set(0,angle,0);obj.updateMatrix();pad.setMatrixAt(i,obj.matrix);for(let k=0;k<2;k++){obj.position.set(x+Math.cos(angle)*(k?-.3:.3),y+.22,z);obj.scale.set(.04,.44,.04);obj.updateMatrix();leg.setMatrixAt(i*2+k,obj.matrix);}const c=new T.Color(i%11===0?'#52576d':i%4===0?'#3d4963':'#303a50');back.setColorAt(i,c);pad.setColorAt(i,c);});back.receiveShadow=pad.receiveShadow=true;parent.add(back,pad,leg);}
  const bowlSeats=[];for(let tier=0;tier<2;tier++){for(let row=0;row<13;row++){const r=(tier?77:61)+row*.85,y=(tier?14:1.7)+row*.7;ringMesh(r,r+5,y,.85,.7);for(let n=0;n<280;n++){if(n%28<3)continue;const a=n/280*Math.PI*2;bowlSeats.push([Math.sin(a)*(r+.25),y,Math.cos(a)*(r+5+.25)-17,a+Math.PI]);}}ringMesh(tier?89:73,tier?94:78,tier?24:11,3,0);}
  chairs(bowlSeats,venue);
  // Warm aisle marker lights and dark concourse portals.
  for(let n=0;n<24;n++){const a=n/24*Math.PI*2,x=Math.sin(a)*76,z=Math.cos(a)*81-17;box(x-1.8,11.4,z-.2,3.6,2.1,.3,black,venue);const sign=box(x-.55,13.3,z+.02,1.1,.22,.05,basic('#83d0b0',{toneMapped:false}),venue);sign.rotation.y=a;}

  flushTubes();
  let settingsKey='',previousSize='',disposed=false;
  const sphere=own(new T.SphereGeometry(1,12,8)),capsule=own(new T.CapsuleGeometry(.2,.6,4,8));
  function limb(a,b,r,material){return tube(a,b,r,material);}
  function rebuild(settings){
    // Geometries and materials are shared; detached meshes carry no GPU buffers.
    show.traverse(object=>{if(object.isInstancedMesh)object.dispose();});show.clear();showAssets.forEach(a=>{a.dispose?.();assets.delete(a);});showAssets.clear();building=true;const thrust=settings.layout==='thrust';
    box(-26,0,-60,52,1.8,18,deck);box(-26,1.7,-42.1,52,.11,.15,basic('#ae73be',{toneMapped:false}));
    const screen=mesh(own(new T.PlaneGeometry(46,15)),ledMat,0,9.3,-58.6);screen.renderOrder=0;
    box(-23.3,1.55,-59.2,46.6,15.6,.5,black);
    for(const sign of [-1,1]){const x=sign*32;mesh(own(new T.PlaneGeometry(10,12)),ledMat,x,8,-54.7);box(x-5.2,1.8,-55.2,10.4,12.4,.35,black);box(sign<0?-25.3:23.8,1.9,-58,1.5,15.4,.12,basic('#e7599d',{toneMapped:false}));truss([sign*29,0,-58],[sign*29,21,-58],1);for(let k=0;k<9;k++){const m=box(sign*27.5-1.05,10+k*.82,-46.7+(8-k)**2*.018,2.1,.75,1.3,speakerMat);m.rotation.x=-(8-k)*.035;}tube([sign*27.5,18,-47],[sign*27.5,23,-47],.045,steel);}
    truss([-30,20,-56],[30,20,-56],1.1);truss([-30,24,-38],[30,24,-38],.8);
    for(let n=0;n<12;n++){const x=-25+n*4.5;box(x-.3,18.6,-55.3,.6,.7,.65,black);glow(x,18.6,-54.9,2.2,n%2?'#aaa9ff':'#ff8fdb');beam([x,18.5,-55],[x*.32+(n%2?9:-9),1.85,-34],1.6,n%2?'#adc4ff':'#ff99dd',.035);}
    for(let n=0;n<6;n++){const x=-23+n*9;glow(x,23.3,-37.8,1.4,'#f7edff');beam([x,23.3,-38],[-x*.7,2,-64],2.2,'#c0ceff',.025);}
    if(thrust){box(-3,0,-42,6,1.4,30,deck);box(-15,0,-16,30,1.4,8,deck);for(const x of [-3,3])box(x-.03,1.42,-42,.06,.025,26,ledWhite);box(-15,1.42,-8.1,30,.025,.06,ledWhite);}
    const floorSeats=[];for(let row=0;row<25;row++)for(let col=0;col<36;col++){const x=-42+col*2.4,z=-34+row*2.9;if(thrust&&((Math.abs(x)<5&&z<-7)||(Math.abs(x)<17&&z>-19&&z<-6)))continue;if(Math.abs(x)<2.6||Math.abs(Math.abs(x)-21)<1.7)continue;floorSeats.push([x+.55,0,z+.6,0]);}chairs(floorSeats,show);
    if(settings.equipment!==false)for(const sign of [-1,1]){const x=sign<0?-15:10;box(x-.8,0,-16.8,6.6,.25,5.6,black);for(const dx of [.1,4.9])for(const dz of [-15.9,-12.1])tube([x+dx,0,dz],[x+dx,12,dz],.12,steel);for(let y=0;y<12;y+=2){tube([x+.1,y,-12.1],[x+4.9,y+2,-12.1],.065,steel);tube([x+.1,y+2,-12.1],[x+4.9,y,-12.1],.065,steel);}for(let n=0;n<8;n++){const m=box(x+.13,2.3+n*1.12,-15.85,4.74,1.02,3.7,speakerMat);m.castShadow=true;}box(x,0,-15.8,5,2.1,3.6,speakerMat);}
    // Human proportions and clothing, with a different, quiet pose per member.
    for(let n=0;n<settings.members;n++){const x=(n-(settings.members-1)/2)*2.8,z=thrust?-12:-44,y=thrust?1.4:1.8;const outfit=mat(['#eeedf6','#d6cfdf','#f1e4ed','#e2e7f4'][n%4],.9),pants=mat('#252736',.86),skin=mat('#d8ae97',.85),hair=mat('#24202a',.95);const torso=mesh(capsule,outfit,x,y+1.08,z+.1);torso.scale.set(1.25,.68,.7);torso.castShadow=true;for(const side of [-1,1]){limb([x+side*.12,y+.8,z+.1],[x+side*.16,y+.1,z+.17],.095,pants);const shoe=mesh(sphere,black,x+side*.16,y+.065,z+.1);shoe.scale.set(.11,.07,.2);const raised=n%3===0&&side===1;limb([x+side*.27,y+1.3,z+.1],[x+side*.37,y+(raised?1.65:.8),z+.12],.068,outfit);const hand=mesh(sphere,skin,x+side*.37,y+(raised?1.7:.78),z+.12);hand.scale.set(.068,.083,.065);}const head=mesh(sphere,skin,x,y+1.64,z+.1);head.scale.set(.16,.21,.16);const h=mesh(sphere,hair,x,y+1.76,z+.075);h.scale.set(.17,.12,.17);limb([x,y+1.34,z+.1],[x,y+1.49,z+.1],.065,skin);}
    for(let n=0;n<8;n++){const monitor=box(-23+n*6.2,1.8,-43.6,1.2,.55,.85,speakerMat);monitor.rotation.x=-.23;}
    front.target.position.z=thrust?-12:-44;
    flushTubes();renderer.shadowMap.needsUpdate=true;building=false;
  }
  function render(state){
    if(disposed||contextLost)return false;
    const visible=state.mode==='seat'||state.mode==='overview';renderer.domElement.hidden=!visible;if(!visible)return true;
    const key=JSON.stringify(state.settings);if(key!==settingsKey){settingsKey=key;rebuild(state.settings);}
    const {width,height}=state;if(!width||!height)return true;
    const size=width+'x'+height;if(size!==previousSize){previousSize=size;renderer.setSize(width,height,false);}
    roof.visible=state.mode!=='overview';
    const eye=state.mode==='seat'?state.details.position:state.scene.overview;
    const target=state.mode==='seat'?state.scene.target:[0,0,-12];
    const dx=target[0]-eye[0],dy=target[1]-eye[1],dz=target[2]-eye[2],len=Math.hypot(dx,dy,dz),yaw=Math.atan2(dx,dz)+state.yaw,pitch=Math.asin(dy/len)+state.pitch;
    camera.position.set(...eye);camera.fov=state.fov;camera.aspect=width/height;camera.updateProjectionMatrix();camera.lookAt(eye[0]+Math.sin(yaw)*Math.cos(pitch),eye[1]+Math.sin(pitch),eye[2]+Math.cos(yaw)*Math.cos(pitch));
    renderer.render(scene,camera);return true;
  }
  renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();contextLost=true;renderer.domElement.hidden=true;});
  return {render,setVisible(visible){renderer.domElement.hidden=!visible;},dispose(){disposed=true;scene.traverse(object=>{if(object.isInstancedMesh)object.dispose();});assets.forEach(a=>a.dispose?.());renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();}};
}
window.MatchaConcertRenderer=Object.freeze({create});
})();

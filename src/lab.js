import * as T from 'three'
import R from 'rapier'
import {GLTFLoader} from 'loader'
import {mergeGeometries} from '../utils/BufferGeometryUtils.js'
const $=s=>document.getElementById(s),V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),Q=()=>new T.Quaternion(),C=x=>new T.Color(x),{min,max,abs,cos,sin,PI,sqrt,exp,atan2}=Math
const clamp=(x,a,b)=>min(max(x,a),b),rand=(a,b)=>a+Math.random()*(b-a),X=V(1),Y=V(0,1),Z=V(0,0,1),negZ=V(0,0,-1)
const canvas=$('screen'),renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false})
renderer.xr.enabled=true;renderer.xr.setFramebufferScaleFactor(.89);renderer.xr.setReferenceSpaceType('local-floor')
const scene=new T.Scene(),rig=new T.Group(),cam=new T.PerspectiveCamera(72,1,.032,48)
scene.background=C(0x0e2222);scene.fog=new T.FogExp2(0x102627,.042);scene.add(rig);rig.add(cam)
function resize(){cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();renderer.setPixelRatio(min(devicePixelRatio,1.4,1920/innerWidth));renderer.setSize(innerWidth,innerHeight,false)}
onresize=resize;resize()
const flat=(color,opt={})=>new T.MeshBasicMaterial({color,...opt}),lit=(color,opt={})=>new T.MeshLambertMaterial({color,...opt})
const materials=new Map(),cube=new T.BoxGeometry(),sphere=new T.SphereGeometry(1,14,10),pipe=new T.CylinderGeometry(1,1,1,14)
function material(c){if(c.isMaterial)return c;if(!materials.has(c))materials.set(c,lit(c));return materials.get(c)}
function group(parent=scene){let g=new T.Group();parent.add(g);return g}
const room=group()
function obj(g,c,p=V(),s=V(1,1,1),parent=room){let m=new T.Mesh(g,material(c));m.position.copy(p);m.scale.copy(s);parent.add(m);return m}
const box=(p,s,c,g)=>obj(cube,c,p,s,g),ball=(p,r,c,g)=>obj(sphere,c,p,typeof r==='number'?V(r,r,r):r,g)
function tube(a,b,r,c,parent){let d=b.clone().sub(a),l=d.length(),m=obj(pipe,c,a.clone().lerp(b,.5),V(r,l,r),parent);m.quaternion.setFromUnitVectors(Y,d.normalize());return m}
function tex(w,h,draw){let el=document.createElement('canvas');el.width=w;el.height=h;draw(el.getContext('2d'),w,h);let t=new T.CanvasTexture(el);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t}
function panel(p,w,h,t,parent=room){return obj(new T.PlaneGeometry(w,h),flat(0xffffff,{map:t,transparent:true,depthWrite:false}),p,V(1,1,1),parent)}
function label(t,bg='#112422',fg='#b4ffdb',ratio=5){
 return tex(128*ratio,128,(g,w,h)=>{if(bg){g.fillStyle=bg;g.fillRect(0,0,w,h)}g.fillStyle=fg;g.font='900 83px Arial';g.textBaseline='middle';g.textAlign='center';g.fillText(t,w/2,68,w*.91)})
}
function sign(t,x,y,z,w,h,rot=0,bg,fg,parent=room){let a=panel(V(x,y,z),w,h,label(t,bg,fg,Math.ceil(w/h)),parent);a.rotation.y=rot;return a}
const glowMap=tex(128,128,g=>{let grad=g.createRadialGradient(64,64,0,64,64,64);for(let [a,b] of [[0,1],[.21,.48],[.53,.14],[1,0]])grad.addColorStop(a,'rgba(255,255,255,'+b+')');g.fillStyle=grad;g.fillRect(0,0,128,128)})
function halo(p,w,h,c,o=.32,parent=room){let m=new T.Sprite(new T.SpriteMaterial({map:glowMap,color:c,depthWrite:false,blending:T.AdditiveBlending,opacity:o}));m.position.copy(p);m.scale.set(w,h,1);parent.add(m);return m}
const shadowMat=flat(0x000000,{map:glowMap,transparent:true,opacity:.9,depthWrite:false})
function shadow(x,y,z,w,h,parent=room){let m=obj(new T.PlaneGeometry(w,h),shadowMat,V(x,y+.008,z),V(1,1,1),parent);m.rotation.x=-PI/2;return m}
let world,staticBody,models=[],mode='title',clock=0,paused=false,monster=false,flight=false,slow=false,lowG=false,damageFX=true,vhs=true,emergency=false,freeze=false,menuOpen=false,long=false,strong=false
let statics=[],dynamics=[],dummies=[],hands=[],buttons=[],keys={},avatar,display,terminal,readout='',pending='',msgTTL=0,spawn=V(0,0,3.65),vel=V(),yaw=0,pitch=-.09,head=V(),look=V(),face=Q(),mouseReach=.76,frameNo=0,fps=0
const steel=0x344546,rim=0x162020,silver=0x90a59f,orange=0xdb5723,white=flat(0xdbfff5),ice=flat(0x83ffd8),warning=flat(0xff6127),black=0x070d0f
function fixed(p,s,c=steel,visible=true){
 statics.push({p,s,lo:p.clone().addScaledVector(s,-.5),hi:p.clone().addScaledVector(s,.5)})
 world.createCollider(R.ColliderDesc.cuboid(s.x/2,s.y/2,s.z/2).setTranslation(...p.toArray()).setFriction(.83),staticBody)
 return visible?box(p,s,c):null
}
function batch(){
 let bins=new Map()
 for(let m of [...room.children]){
  if(!m.isMesh||m.material.transparent||m.material.map)continue
  if(!bins.has(m.material))bins.set(m.material,[])
  m.updateMatrix();bins.get(m.material).push(m.geometry.clone().applyMatrix4(m.matrix));room.remove(m)
 }
 for(let [mat,list] of bins){let g=mergeGeometries(list);obj(g,mat);for(let a of list)a.dispose()}
}
const light=(p,c,i,r)=>{let l=new T.PointLight(c,i,r,1.6);l.position.copy(p);scene.add(l);return l}
const ambient=new T.HemisphereLight(0xc8fff3,0x6a7776,1.02);scene.add(ambient)
const keylight=new T.DirectionalLight(0xd9fff8,1.06);keylight.position.set(-4,9,5);scene.add(keylight)
let redLamp=light(V(0,3.4,-3),0xff3209,0,15)
function tile(floor){
 let t=tex(512,512,(g,w,h)=>{
 g.fillStyle=floor?'#46595a':'#778884';g.fillRect(0,0,w,h)
 for(let i=0;i<44000;i++){g.fillStyle=i%2?'#ffffff12':'#05070915';g.fillRect(Math.random()*w,Math.random()*w,rand(1,3),rand(1,4))}
 g.strokeStyle='#14201fcc';g.lineWidth=5;g.strokeRect(0,0,w,h);g.strokeStyle='#aaffee40';g.lineWidth=2;g.strokeRect(4,4,w-8,h-8)
 for(let a of [16,496])for(let b of [16,496]){g.fillStyle='#152628';g.beginPath();g.arc(a,b,4,0,7);g.fill()}
 if(!floor){g.fillStyle='#232c2c69';for(let j=0;j<9;j++)g.fillRect(337,400+j*8,134,4)}
 })
 t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(floor?12:10,floor?12:3);return lit(0xffffff,{map:t})
}
function buildRoom(){
 const wall=tile(false),floor=tile(true)
 fixed(V(0,-.18,0),V(20,.36,20),floor)
 fixed(V(0,6.25,0),V(20,.5,20),rim)
 for(let s of [-1,1]){
  fixed(V(s*10.18,3,0),V(.36,6,20),wall)
  fixed(V(0,3,s*10.18),V(20,6,.36),wall)
  for(let j of [.18,1.14,4.83])for(let a of [0,1]){
   let d=j===1.14?.18:.31
   box(a?V(s*9.97,j,0):V(0,j,s*9.97),a?V(.085,d,20):V(20,d,.085),j===1.14?orange:steel)
  }
  for(let i=-8;i<=8;i+=4){
   fixed(V(i,2.98,9.82*s),V(.34,5.96,.38))
   fixed(V(s*9.82,2.98,i),V(.38,5.96,.34))
   box(V(i,3,9.618*s),V(.07,1.65,.026),ice)
   box(V(s*9.618,3,i),V(.026,1.65,.07),ice)
   for(let u of [-.2,.2])tube(V(s*8+u,5.39,-10),V(s*8+u,5.39,10),.12,u<0?orange:steel)
  }
  for(let i=-9;i<=9;i+=2)box(V(i,.008,s*2.38),V(1.3,.009,.072),0xeeb651)
  box(V(s*2.52,.007,0),V(.065,.01,20),0xeeb651)
  for(let i=-9;i<9;i+=.62)box(V(s*2.77,.01,i),V(.29,.01,.09),orange).rotation.y=s*.56
 }
 for(let z of [-8,-4,0,4,8]){
  box(V(0,5.69,z),V(20,.38,.26),steel)
  for(let x of [-6,0,6]){
   box(V(x,5.44,z),V(3.55,.21,.66),black)
   for(let d of [-.17,.17])box(V(x,5.313,z+d),V(3.3,.065,.096),white)
   halo(V(x,5.26,z),5,1.55,0xbbfff4,.26)
   let pool=obj(new T.PlaneGeometry(6,4),flat(0x9bfff5,{map:glowMap,transparent:true,opacity:.16,depthWrite:false,blending:T.AdditiveBlending}),V(x,.014,z));pool.rotation.x=-PI/2
  }
 }
 light(V(-3,3.35,2.3),0x76ffd1,19,8)
 light(V(2.1,3.45,-2.5),0xff744c,23,8)
 light(V(5,3,5),0x57cfff,17,8)
 light(V(.4,4.25,1.3),0xe5fffd,15,7)
 // Observation bay and containment booth
 for(let x of [-6,6]){
  fixed(V(x,1.97,-9.44),V(3.5,3.94,.77),rim)
  box(V(x,2.29,-9),V(3.23,2.48,.1),0x0a2126)
  for(let u of [-1.5,-.5,.5,1.5])box(V(x+u,2.29,-8.91),V(.055,2.46,.075),silver)
  for(let y of [1.1,3.48])box(V(x,y,-8.92),V(3.2,.068,.12),ice)
  sign(x<0?'03   /   OBSERVATION':'04   /   CONTAINMENT',x,4.38,-9.72,3.4,.44)
 }
 sign('07',0,4.29,-9.58,2.3,1.75,0,null,'#eaf0e2')
 sign('MOVEMENT   /   02',9.58,4.44,0,4.1,.59,-PI/2)
 sign('01   /   PHYSICS',-9.58,4.5,0,4,.58,PI/2)
 sign('SECTOR   07',0,4.36,9.58,4,.65,PI)
 for(let s of [-1,1]){
  for(let i=0;i<4;i++){
   let p=V(s*(1.2+i*.37),.014,-3.7);box(p,V(.18,.012,2.5),i%2?rim:0xffa442).rotation.y=.22
  }
  fixed(V(s*1.87,2,-5.46),V(.35,4,.48),steel)
  box(V(s*1.87,2,-5.2),V(.08,3.5,.022),warning)
  box(V(s*1.83,2,-7),V(.05,4,3),flat(0x78e7d5,{transparent:true,opacity:.13,depthWrite:false}))
  fixed(V(s*1.83,2,-7),V(.1,4,3),0,false)
 }
 fixed(V(0,2,-5.44),V(3.5,4,.095),flat(0x83decb,{transparent:true,opacity:.07,depthWrite:false}))
 fixed(V(0,4.05,-5.44),V(4.1,.55,.62),rim)
 sign('⚠   GRINNER   /   09',0,4.05,-5.115,3.7,.37,0,'#371813','#ff8248')
 for(let z of [-6.2,-7.45,-8.7])box(V(0,3.61,z),V(3.4,.07,.11),warning)
 light(V(0,2.5,-6.2),0xff3417,16,5)
 shadow(0,0,-6.7,3,2)
 // Vaults and elevated course
 for(let i=0;i<7;i++){
  let h=.36+i*.39,x=6.55+(i%2?1.34:0),z=6-i*1.84
  fixed(V(x,h-.17,z),V(2.96,.34,1.54),steel)
  box(V(x,h-.041,z+.778),V(2.97,.08,.027),warning)
  box(V(x,h-.05,z-.776),V(2.97,.08,.028),ice)
  tube(V(x,0,z),V(x,h-.3,z),.136,rim);shadow(x,0,z,3,2)
  sign('0'+(i+1),x,h-.216,z+.78,.51,.18)
 }
 fixed(V(5.67,2.89,-7.42),V(4.4,.23,2.44))
 for(let i=0;i<8;i++){
  let x=4.18-i*1.1
  fixed(V(x,3.68,7.2),V(.115,.115,2.06),orange)
 }
 for(let z of [6.16,8.24])fixed(V(.33,3.68,z),V(9,.19,.16))
 for(let s of [-1,1]){
  let x=-6.34+s*1.34
  fixed(V(x,1.06,-3.88),V(.38,2.12,3.3),steel)
  box(V(x,2.13,-3.88),V(.41,.05,3.3),warning)
 }
 for(let i=0;i<5;i++){
  fixed(V(-6.3,i*.23+.16,5.6+i*.73),V(4,.32,.73),steel)
  box(V(-6.3,i*.23+.31,5.23+i*.73),V(4,.056,.04),ice)
 }
 fixed(V(-6.2,1.78,9.4),V(3.5,.23,.96),rim)
 desk()
 batch()
}

const loader=new GLTFLoader()
async function model(id){
 let bytes=Uint8Array.from(atob($(id).textContent.trim()),s=>s.charCodeAt(0))
 let root=(await loader.parseAsync(bytes.buffer,'')).scene
 root.traverse(m=>{
  if(m.isMesh){m.frustumCulled=false;m.material.side=T.DoubleSide;m.material.roughness=.81}
 })
 root.updateMatrixWorld(true);return root
}
function boneMap(root){
 let bones={}
 root.traverse(o=>{if(o.isBone)bones[o.name.toLowerCase().replace(/_\d+$/,'').replace(/[_.]/g,'')]=o})
 return bones
}
const wp=o=>o.getWorldPosition(V()),wq=o=>o.getWorldQuaternion(Q())
function orient(bone,from,to){
 if(!bone||to.lengthSq()<1e-8)return
 let q=Q().setFromUnitVectors(from.normalize(),to.normalize()).multiply(wq(bone))
 bone.quaternion.copy(wq(bone.parent).invert().multiply(q));bone.updateWorldMatrix(true,true)
}
async function playerModel(mon){
 let root=await model(mon?'grinner':'ape'),b=boneMap(root),arms=[]
 let center=wp(b.head)
 root.traverse(o=>{
  if(!o.isSkinnedMesh)return
  let g=o.geometry,idx=g.index.array,keep=[],attr=g.attributes.skinIndex
  for(let i=0;i<idx.length;i+=3){
   let name=o.skeleton.bones[attr.getX(idx[i])].name
   if(!/head|eye|jaw|neck/i.test(name))keep.push(idx[i],idx[i+1],idx[i+2])
  }
  g.setIndex(keep)
 })
 for(let s of ['l','r']){
  let a=b['upperarm'+s],e=b['lowerarm'+s],h=b['hand'+s],tip=b[(mon?'index1':'pointer1')+s]
  let fingers=Object.entries(b).filter(([n])=>/pointer|thumb|ring|index|pinkie/.test(n)&&!n.includes('end')&&n.endsWith(s)).map(([name,o])=>({name,o,q:o.quaternion.clone()}))
  let fit=[]
  for(let [joint,next] of [[a,e],[e,h]]){
   let base=wp(joint),axis=wp(next).sub(base),length=axis.length(),turn=new T.Matrix4().makeRotationFromQuaternion(Q().setFromUnitVectors(X,axis.normalize()))
   let origin=new T.Matrix4().makeTranslation(...base.toArray()).multiply(turn),back=origin.clone().invert()
   let inv=[]
   root.traverse(o=>{if(o.isSkinnedMesh){let idx=o.skeleton.bones.indexOf(joint);if(idx>=0){let x=o.skeleton.boneInverses[idx];inv.push([x,x.clone().multiply(origin)])}}})
   fit.push((dist,k)=>{let scale=new T.Matrix4().makeScale(dist/(k*length),1,1).multiply(back);for(let [x,bind] of inv)x.copy(bind).multiply(scale)})
  }
  arms.push({a,e,h,tip,fingers,fit,rest:[a,e,h].map(o=>[o.position.clone(),o.quaternion.clone()])})
 }
 scene.add(root);root.visible=false
 return {root,b,center,arms,mon}
}
function animatePlayer(){
 let m=models[monster?1:0],{root,arms,center}=m
 for(let p of models)p.root.visible=p===m&&mode!=='title'
 if(mode==='pc'&&menuOpen)root.visible=false
 if(!root.visible)return
 let k=monster?.95:1.21,heading=atan2(look.x,look.z)
 root.rotation.y=heading-(monster?PI/2:0);root.scale.setScalar(k)
 root.position.copy(head).addScaledVector(V(look.x,0,look.z).normalize(),-.15).addScaledVector(center.clone().applyQuaternion(root.quaternion),-k)
 root.position.y-=.15
 root.updateMatrixWorld(true)
 let side=V(-look.z,0,look.x).normalize()
 arms.forEach(({a,e,h,tip,rest,fingers,fit},i)=>{
  let hand=hands[i],s=i===0?-1:1
  ;[a,e,h].forEach((o,j)=>{o.position.copy(rest[j][0]);o.quaternion.copy(rest[j][1])})
  for(let f of fingers)f.o.quaternion.copy(f.q)
  a.updateWorldMatrix(true,true)
  let start=wp(a),target=hand.p,dir=target.clone().sub(start),len=max(.06,dir.length())
  dir.normalize()
  let bend=side.clone().multiplyScalar(s*.66).add(V(0,-1,0))
  bend.addScaledVector(dir,-bend.dot(dir)).normalize()
  let elbow=start.clone().lerp(target,.46).addScaledVector(bend,clamp(.46-len*.29,.065,.34))
  fit[0](elbow.distanceTo(start),k);fit[1](elbow.distanceTo(target),k)
  orient(a,wp(e).sub(start),elbow.clone().sub(start))
  e.position.copy(a.worldToLocal(elbow.clone()))
  e.updateWorldMatrix(true,true)
  orient(e,wp(h).sub(elbow),target.clone().sub(elbow))
  h.position.copy(e.worldToLocal(target.clone()));h.updateWorldMatrix(true,true)
  let along=hand.forward.clone();if(mode==="pc"&&!hand.held)along.addScaledVector(side,-s*.52).addScaledVector(Y,.29).normalize()
  if(hand.normal&&hand.normal.lengthSq()){
   along.addScaledVector(hand.normal,-hand.normal.dot(along))
   if(along.length()<.18)along.copy(side).multiplyScalar(s)
  }
  orient(h,wp(tip).sub(target),along)
  let up=hand.normal||hand.up
  let axis=along.clone().normalize(),u=Y.clone().applyQuaternion(wq(h)),v=up.clone()
  let pink=m.b[(monster?'pinkie1':'ring1')+(i?'r':'l')]
  if(pink){
   u.crossVectors(wp(tip).sub(wp(pink)),axis).multiplyScalar(-s).normalize()
   v.addScaledVector(axis,-v.dot(axis)).normalize()
   if(v.length()>.1){
    let turn=atan2(axis.dot(V().crossVectors(u,v)),u.dot(v))
    h.quaternion.copy(wq(h.parent).invert().multiply(Q().setFromAxisAngle(axis,turn)).multiply(wq(h)));h.updateWorldMatrix(true,true)
   }
  }
  for(let f of fingers){
   let isIndex=/pointer|index/.test(f.name),amt=isIndex?hand.trigger:hand.grip
   let ax=V().crossVectors(axis,up.clone().negate()).normalize()
   if(f.name.includes('thumb')){amt*=.42;ax.copy(up).multiplyScalar(s)}
   ax.applyQuaternion(wq(f.o.parent).invert());f.o.quaternion.premultiply(Q().setFromAxisAngle(ax,amt*1.25))
  }
  let end=m.b[(monster?'index3':'pointer3')+(i?'r':'l')]
  hand.tip.copy(wp(end)).addScaledVector(axis,.033)
 })
}
function makeParts(root){
 let sets={},b=boneMap(root)
 let at={L:V(-.1,.25,0),R:V(.1,.25,0),head:V(0,.66,.025)}
 for(let s of [-1,1]){
  at['u'+s]=V(.345*s,.41,-.022);at['f'+s]=V(.85*s,.397,-.023);at['h'+s]=V(1.214*s,.39,-.022)
 }
 let bounds=new T.Box3()
 root.traverse(o=>{
  if(!o.isSkinnedMesh)return
  const g=o.geometry,ids=g.index.array,uv=g.attributes.uv
  o.skeleton.update()
  let pp=Array.from({length:g.attributes.position.count},(_,i)=>o.getVertexPosition(i,V()).applyMatrix4(o.matrixWorld))
  pp.forEach(p=>bounds.expandByPoint(p))
  for(let i=0;i<ids.length;i+=3){
   let p=pp[ids[i]].clone().add(pp[ids[i+1]]).add(pp[ids[i+2]]).multiplyScalar(1/3),x=abs(p.x),s=Math.sign(p.x)
   let part=p.y>.492||o.material.name==='Eyes'?'head':x>.195&&p.y>.278?(x>.99&&x>1.11?'h':x>.56?'f':'u')+s:p.x<0?'L':'R'
   let set=sets[part]??={}
   let data=set[o.material.uuid]??={m:o.material,verts:[],uv:[]}
   for(let j=i;j<i+3;j++){
    data.verts.push(...pp[ids[j]].clone().sub(at[part]).toArray())
    data.uv.push(uv.getX(ids[j]),uv.getY(ids[j]))
   }
  }
 })
 console.log('SAMG geometry',bounds.min.toArray(),bounds.max.toArray(),Object.keys(sets))
 return sets
}
let parts
const rbPos=o=>V().copy(o.rb.translation()),rbRot=o=>Q().copy(o.rb.rotation()),speedOf=o=>V().copy(o.rb.linvel())
function dynamic(p,s,type,mass=1,shape='box',rot=Q()){
 let rb=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(...p.toArray()).setRotation(rot).setCcdEnabled(true).setLinearDamping(.13).setAngularDamping(.7))
 let desc=shape==='ball'?R.ColliderDesc.ball(s.x/2):shape==='drum'?R.ColliderDesc.cylinder(s.y/2,s.x/2):R.ColliderDesc.cuboid(s.x/2,s.y/2,s.z/2)
 let col=world.createCollider(desc.setMass(mass).setFriction(.78).setRestitution(type==='ball'?.57:.07),rb)
 let node=group();node.position.copy(p);node.quaternion.copy(rot)
 let o={rb,col,node,s,type,shape,mass,shadow:shadow(p.x,0,p.z,s.x*2.6,s.z*2.6,scene),oldSpeed:0,lastHit:-3}
 dynamics.push(o);return o
}
function disposeBody(o){
 for(let h of hands)if(h.held===o)h.held=null
 scene.remove(o.node,o.shadow)
 o.node.traverse(m=>{if(m.userData.unique)m.geometry.dispose()})
 world.removeRigidBody(o.rb);dynamics.splice(dynamics.indexOf(o),1)
}
function prop(type,p){
 let props=dynamics.filter(o=>!o.dummy)
 if(props.length>30)disposeBody(props.find(o=>!hands.some(h=>h.held===o)))
 let s=({ball:V(.33,.33,.33),box:V(.44,.44,.44),drum:V(.47,.68,.47),plank:V(1.4,.105,.31),chair:V(.5,.57,.51)})[type]
 let o=dynamic(p,s,type,type==='ball'?.46:type==='drum'?3.1:1.2,type==='ball'||type==='drum'?type:'box'),g=o.node
 if(type==='ball'){
  ball(V(),.165,orange,g);obj(new T.TorusGeometry(.161,.009,5,24),rim,V(),V(1,1,1),g).userData.unique=true
 }else if(type==='drum'){
  obj(pipe,0x8b3526,V(),V(.234,.68,.234),g)
  for(let h of [-.3,0,.3])obj(pipe,h?rim:0xf1b358,V(0,h,0),V(.24,.042,.24),g)
 }else if(type==='chair'){
  box(V(0,.02,0),V(.5,.09,.49),orange,g);box(V(0,.16,.21),V(.5,.26,.08),orange,g)
  for(let a of [-1,1])for(let b of [-1,1])box(V(.19*a,-.14,.19*b),V(.04,.28,.04),silver,g)
 }else{
  box(V(),s,type==='box'?0x789183:0xa28858,g)
  for(let j of [-1,1])box(V(j*s.x*.34,0,0),V(.048,s.y+.005,s.z+.006),type==='box'?rim:orange,g)
 }
 return o
}
const marrow=lit(0x94182b),fiber=lit(0xefab76),core=lit(0x6c0d22)
function fill(o){
 let g=group(o.node);o.inner=g;g.visible=false;o.open=false
 ball(V(),o.s.clone().multiplyScalar(.315),core,g)
 for(let i=-1;i<=1;i++)ball(V(i*o.s.x*.135,0,o.s.z*.14),V(.021,o.s.y*.29,.023),i?marrow:fiber,g)
 if(o.type==='L'||o.type==='R')for(let i=-1;i<=1;i++)ball(V(.02,.1*i,.03),V(.052,.059,.059),marrow,g)
}
function joint(d,a,b,point,kind,rigid=false){
 let local=o=>point.clone().sub(rbPos(o)).applyQuaternion(rbRot(o).invert())
 let settings=rigid?R.JointData.fixed(local(a),Q(),local(b),Q()):R.JointData.spherical(local(a),local(b))
 let j=world.createImpulseJoint(settings,a.rb,b.rb,true);j.setContactsEnabled(false)
 d.links.push({j,a,b,kind,broken:false})
}
function dummy(pos){
 if(dummies.length>=5)removeDummy(dummies[0])
 let d={parts:{},links:[],dead:false,hp:100,spawn:clock}
 dummies.push(d)
 const put=(id,p,s,m,r=Q())=>{
  let o=dynamic(pos.clone().add(p),s,id,m,'box',r);o.dummy=d;d.parts[id]=o;if(freeze)o.rb.setBodyType(R.RigidBodyType.Fixed,true)
  for(let {m,verts,uv} of Object.values(parts[id]||{})){
   let g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals()
   let skin=obj(g,m,V(),V(1,1,1),o.node);skin.userData.unique=true;skin.userData.skin=true
  }
  fill(o);return o
 }
 let A=put('L',V(-.091,.25,0),V(.182,.48,.29),2.25),B=put('R',V(.091,.25,0),V(.182,.48,.29),2.25)
 let head=put('head',V(0,.66,.025),V(.32,.32,.32),1.46)
 joint(d,A,B,pos.clone().add(V(0,.25,0)),'split',true)
 joint(d,A,head,pos.clone().add(V(0,.49,0)),'head',true)
 for(let s of [-1,1]){
  let r=Q().setFromAxisAngle(Z,-s*1.39),p=V(s*.199,.41,-.02),loc=x=>p.clone().add(V(s*x,0,0).applyQuaternion(r))
  let u=put('u'+s,loc(.169),V(.37,.151,.156),.83,r)
  let f=put('f'+s,loc(.673),V(.54,.15,.148),.81,r)
  let h=put('h'+s,loc(1.04),V(.197,.139,.158),.39,r)
  joint(d,s<0?A:B,u,pos.clone().add(p),'arm'+s)
  joint(d,u,f,pos.clone().add(loc(.39)),'elbow'+s)
  joint(d,f,h,pos.clone().add(loc(.95)),'hand'+s)
 }
 return d
}
function removeDummy(d){for(let o of Object.values(d.parts))disposeBody(o);dummies.splice(dummies.indexOf(d),1)}
let drops=[]
function spray(p,n=8){
 if(!damageFX)return
 for(let i=0;i<n;i++){
  if(drops.length>65)scene.remove(drops.shift().m)
  let m=ball(p,rand(.009,.03),marrow,scene);drops.push({m,v:V(rand(-2,2),rand(.7,3),rand(-2,2)),life:rand(.7,2.4)})
 }
}
function sever(d,link){
 if(!link||link.broken)return
 link.a.open=link.b.open=true;link.a.inner.visible=link.b.inner.visible=damageFX
 link.broken=true;world.removeImpulseJoint(link.j,true)
 if(['split','head'].includes(link.kind))d.dead=true
 spray(rbPos(link.b),16);beep(71,.14)
 link.b.rb.applyImpulse(V(rand(-1,1),1.5,.34),true)
}
function dent(o,pt,force){
 let local=pt.clone().sub(rbPos(o)).applyQuaternion(rbRot(o).invert())
 let closest=1,mark
 for(let m of o.node.children)if(m.userData.skin){
  let a=m.geometry.attributes.position
  for(let i=0;i<a.count;i++){
   let q=V().fromBufferAttribute(a,i),dist=q.distanceTo(local)
   if(dist<closest){mark=q.clone();closest=dist}
   if(dist<.137){q.multiplyScalar(1-.26*(1-dist/.137));a.setXYZ(i,q.x,q.y,q.z)}
  }
  a.needsUpdate=true;m.geometry.computeVertexNormals()
 }
 if(mark&&damageFX){
  o.open=true;o.inner.visible=true
  if(force>4.2)for(let m of o.node.children)if(m.userData.skin){
   let a=m.geometry.attributes.position
   for(let i=0;i<a.count;i+=3){
    let q=V().fromBufferAttribute(a,i)
    if(q.distanceTo(mark)<.067)for(let j=1;j<=2;j++)a.setXYZ(i+j,q.x,q.y,q.z)
   }
   a.needsUpdate=true
  }
  if(o.inner.children.length<17)ball(mark.multiplyScalar(.91),.041,marrow,o.inner)
  spray(pt)
 }
}
function hit(o,pt,dir,force){
 if(clock-o.lastHit<.21)return
 o.lastHit=clock
 let f=min(force,11)*(strong||monster?1.55:1)
 o.rb.applyImpulseAtPoint(dir.clone().multiplyScalar(min(16,f*1.35)),pt,true)
 beep(86,.11)
 if(!o.dummy)return
 let d=o.dummy
 dent(o,pt,f);d.hp-=f*3
 if(d.hp<=0)d.dead=true
 o.wear=(o.wear||0)+f
 if(o.wear>(o.type==='head'?19:o.type.length===1?32:15)){
  let kind=o.type==='head'?'head':o.type.length===1?'split':'arm'+(o.type.includes('-')?-1:1)
  sever(d,d.links.find(l=>l.kind===kind))
 }
}

function sound(){if(!audio){audio=new AudioContext()}if(audio.state==='suspended')audio.resume()}
let audio
function beep(f,d=.062){
 if(!audio)return
 let o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime
 o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(max(28,f*.6),t+d)
 g.gain.setValueAtTime(.064,t);g.gain.exponentialRampToValueAtTime(.0001,t+d)
 o.connect(g).connect(audio.destination);o.start();o.stop(t+d)
}
function note(s){$('status').textContent=s;pending=s;msgTTL=clock+2;refresh()}
function pointAhead(m=1.45){
 let p=head.clone().addScaledVector(V(look.x,0,look.z).normalize(),m)
 p.y=max(.89,head.y-.34)
 p.x=clamp(p.x,-8.7,8.7);p.z=clamp(p.z,-8.7,8.7)
 return p
}
function resetLab(){
 for(let d of [...dummies])removeDummy(d)
 for(let o of [...dynamics])disposeBody(o)
 for(let o of drops)scene.remove(o.m);drops=[]
 for(let h of hands){h.held=null;h.anchor=null}
 dummy(V(.18,.76,.64))
 for(let i=0;i<4;i++)prop('box',V(-3.69,.36+i*.48,1.5))
 for(let i=0;i<3;i++)prop('drum',V(3.43,.38,-.85+i*.68))
 prop('ball',V(-.91,.57,1.3));prop('box',V(1.47,.32,1.57));prop('plank',V(-1.13,.31,-1.63));prop('chair',V(-3.44,.34,3.85))
}
function action(id){
 beep(603)
 let p=pointAhead()
 switch(id){
 case 'split':case 'arm':case 'decap':{
  let d=dummies.slice().sort((a,b)=>rbPos(a.parts.L).distanceTo(head)-rbPos(b.parts.L).distanceTo(head))[0]
  if(!d)break
  let link=d.links.find(l=>!l.broken&&(id==='arm'?l.kind.startsWith('arm'):l.kind===(id==='decap'?'head':'split')))
  if(link){sever(d,link);link.a.rb.applyImpulse(V(-2,0,0),true);link.b.rb.applyImpulse(V(2,.7,0),true)}
  break
 }
 case 'spawn':p.y=max(.77,p.y-.36);dummy(p);break
 case 'flight':flight=!flight;vel.set(0,0,0);break
 case 'form':monster=!monster;break
 case 'gravity':lowG=!lowG;world.gravity=V(0,lowG?-2.1:-9.81,0);break
 case 'slow':slow=!slow;break
 case 'lights':emergency=!emergency;break
 case 'fx':damageFX=!damageFX;for(let o of dynamics)if(o.inner)o.inner.visible=damageFX&&o.open
 if(!damageFX){for(let o of drops)scene.remove(o.m);drops=[]}break
 case 'tape':vhs=!vhs;$('tape').hidden=!vhs;break
 case 'fix':for(let d of [...dummies]){let p=rbPos(d.parts.L);p.y=max(.8,p.y-.14);removeDummy(d);dummy(p)}break
 case 'clear':for(let d of [...dummies])removeDummy(d);break
 case 'strength':strong=!strong;break
 case 'long':long=!long;break
 case 'freeze':freeze=!freeze;for(let o of dynamics)if(o.dummy)o.rb.setBodyType(freeze?R.RigidBodyType.Fixed:R.RigidBodyType.Dynamic,true);break
 case 'reset':freeze=false;resetLab();break
 case 'home':home();break
 case 'close':toggleMenu();break
 default:prop(id,p)
 }
 note(options.find(a=>a[0]===id)?.[1]||id);updateOptions()
}
const options=[['spawn','+ МАНЕКЕН'],['flight','ПОЛЁТ',()=>flight],['form','GRINNER',()=>monster],['box','+ КУБ'],['ball','+ МЯЧ'],['drum','+ БОЧКА'],['plank','+ ДОСКА'],['chair','+ СТУЛ'],['gravity','ЛУНА',()=>lowG],['slow','ЗАМЕДЛИТЬ',()=>slow],['strength','СИЛА',()=>strong],['long','ДЛИННЫЕ РУКИ',()=>long],['lights','ТРЕВОГА',()=>emergency],['tape','VHS',()=>vhs],['fx','КРОВЬ',()=>damageFX],['freeze','ЗАМОРОЗИТЬ',()=>freeze],['fix','ВОССТАНОВИТЬ'],['clear','УБРАТЬ ВСЕХ'],['arm','СУСТАВ'],['decap','ГОЛОВА'],['split','РАЗДЕЛИТЬ'],['home','НА СТАРТ'],['reset','СБРОС'],['close','ЗАКРЫТЬ']]
let wrist=group(),menuButtons=[],meterLabel
wrist.visible=false
function button(parent,p,w,h,title,fn,color=0x234643,depth=.016){
 let a=group(parent);a.position.copy(p)
 let m=box(V(),V(w,h,depth),lit(color),a)
 let txt=panel(V(0,0,depth*.5+.001),w*.98,h*.72,label(title,null,'#f3fff7',max(2,Math.ceil(w/h*1.5))),a)
 let b={a,m,fn,base:p.clone(),timer:0,latch:false,w,h,txt,depth,color}
 buttons.push(b);return b
}
function buildMenu(){
 box(V(),V(.465,.456,.017),0x0d1a1d,wrist)
 box(V(-.223,0,.012),V(.005,.432,.004),warning,wrist)
 sign('PRIMAL  /  DEV',-.103,.203,.011,.191,.028,0,null,'#8dffcf',wrist)
 meterLabel=panel(V(.124,.203,.012),.164,.024,label('XR',null),wrist)
 options.forEach(([id,t],i)=>{
  let b=button(wrist,V((i%3-1)*.141,.149-Math.floor(i/3)*.048,.02),.132,.041,t,()=>action(id),0x264442)
  b.id=id;menuButtons.push(b)
 })
 updateOptions()
}
function updateOptions(){
 menuButtons.forEach((b,i)=>{
  b.color=options[i][2]?.()?0x16775c:i===23?0xaf4320:0x28403f
  b.m.material.color.set(b.color)
  if(b.id==='form'){b.txt.material.map.dispose();b.txt.material.map=label(monster?'ОБЕЗЬЯНА':'GRINNER',null,'#ffffff',5)}
 })
}
function toggleMenu(){menuYaw=yaw;menuPitch=clamp(pitch,-.65,.65);menuOpen=!menuOpen;wrist.visible=menuOpen;beep(menuOpen?530:312);if(menuOpen)for(let b of menuButtons)b.latch=true}
function desk(){
 let x=-2.98,z=1.22
 fixed(V(x,.86,z),V(2.32,.12,1.06),silver)
 for(let s of [-1,1])fixed(V(x+s*.99,.4,z),V(.16,.8,.92),steel)
 fixed(V(x,1.44,z-.23),V(1.23,.81,.39),rim)
 box(V(x,.995,z-.27),V(.7,.15,.23),steel)
 terminal=tex(640,360,()=>{})
 panel(V(x,1.45,z-.026),1.075,.625,terminal)
 box(V(x,1.095,z-.016),V(.15,.014,.02),ice)
 halo(V(x,1.43,z+.065),1.92,1.2,0x29ff93,.14)
 sign('P–07     /     CONTROL',x,1.939,z-.19,1.2,.128)
 fixed(V(x,.941,z+.308),V(1.27,.058,.398),rim)
 let layout=['1234567890','QWERTYUIOP','ASDFGHJKL←','ZXCVBNM.OK']
 let tileGroup=group()
 layout.forEach((row,j)=>[...row].forEach((k,i)=>{
  let holder=group(tileGroup);holder.position.set(x+(i-4.5)*.118,.991,z+.173+j*.089);holder.rotation.x=-PI/2
  button(holder,V(),.108,.077,k,()=>{
   if(k==='←')readout=readout.slice(0,-1)
   else if(k==='K'&&readout.endsWith('O')){readout='';action('spawn')}
   else readout=(readout+k).slice(-20)
   refresh()
  },0x394849,.032)
 }))
 for(let s of [-1,1])for(let i=0;i<3;i++){
  let holder=group();holder.position.set(x+s*.861,.98,z-.26+i*.29);holder.rotation.x=-PI/2
  let id=(s<0?['spawn','gravity','lights']:['ball','box','reset'])[i]
  button(holder,V(),.326,.197,options.find(a=>a[0]===id)[1],()=>action(id),i===2?0xbc441f:0x197865,.08)
 }
 refresh()
}
function refresh(){
 if(!terminal)return
 let g=terminal.image.getContext('2d')
 g.fillStyle='#031912';g.fillRect(0,0,640,360)
 g.fillStyle='#94ffb4';g.font='bold 33px monospace';g.fillText('PRIMAL OS   //   LAB 07',24,47)
 g.fillRect(24,65,590,3);g.font='25px monospace'
 let rows=['SUBJECTS  '+dummies.length+'   OBJECTS  '+dynamics.filter(o=>!o.dummy).length,'GRAVITY   '+(lowG?'02.1':'09.8')+'   '+(monster?'GRINNER':'SAMG'),'STATUS    '+(pending||'ONLINE'),'TYPE OK TO SPAWN','> '+readout+(Math.floor(clock*2)%2?'_':'')]
 rows.forEach((t,i)=>g.fillText(t,25,111+i*51))
 g.fillStyle='#0003';for(let i=0;i<360;i+=5)g.fillRect(0,i,640,2)
 terminal.needsUpdate=true
}
function press(b){
 if(b.timer>clock)return
 b.timer=clock+.16;b.latch=true;beep(439,.04);b.fn()
 hands[1].pad?.hapticActuators?.[0]?.pulse(.28,55)
}
const ray=new T.Raycaster()
function controls(tap=false){
 if(menuOpen){
  if(mode==='vr'){
   wrist.position.copy(hands[0].p).add(V(0,.226,0)).addScaledVector(look,.075)
   wrist.lookAt(head)
  }else{
   wrist.position.copy(head).addScaledVector(negZ.clone().applyEuler(new T.Euler(menuPitch,menuYaw,0,"YXZ")),.61)
   wrist.position.y-=.05;wrist.rotation.set(menuPitch,menuYaw,0,"YXZ")
  }
  wrist.updateMatrixWorld(true)
 }
 let valid=buttons.filter(b=>menuOpen?b.id:!b.id)
 let touched=false
 for(let b of valid){
  let locked=b.timer>clock
  b.a.position.z=b.base.z-(locked?.008:0)
  b.m.material.color.set(locked?0xff7029:b.color)
  if(mode!=='vr')continue
  let inside=false
  for(let h of (menuOpen?[hands[1]]:hands)){
   if(!h.tracked)continue
   let p=b.a.worldToLocal(h.tip.clone())
   if(abs(p.x)<b.w*.5&&abs(p.y)<b.h*.5&&p.z>-.032&&p.z<b.depth*.5+.018){
    inside=true;if(!b.latch&&!touched){press(b);touched=true}
   }
  }
  if(!inside)b.latch=false
 }
 if(mode!=='pc')return
 ray.set(head,look);ray.far=menuOpen?1.3:1.85
 let hit=ray.intersectObjects(valid.map(b=>b.m),false)[0]
 let b=hit&&valid.find(b=>b.m===hit.object)
 if(b){b.m.material.color.set(0xb15725);if(tap)press(b)}
 return !!b
}

const dt=1/90
let baseHeight=1.16,originY=0,grounded=false,previousX=false,menuYaw=0,menuPitch=0,desktopHit=0,mouseDown=false
const xr=renderer.xr
for(let i=0;i<2;i++)hands.push({i,s:i?1:-1,p:V(),prev:V(),raw:V(),tip:V(),up:Y.clone(),forward:negZ.clone(),rot:Q(),grip:0,trigger:0,tracked:false,pad:null,anchor:null,held:null,normal:null,velocity:V(),swing:V(),fresh:true})
function home(){
 rig.position.copy(spawn);if(mode==="vr"&&originY!==null)rig.position.y=-originY;vel.set(0,0,0);yaw=0;pitch=-.09
 for(let h of hands){h.held=null;h.anchor=null;h.fresh=true}
}
function resolve(p,r){
 let normal=null
 for(let b of statics){
  if(p.x<b.lo.x-r||p.x>b.hi.x+r||p.y<b.lo.y-r||p.y>b.hi.y+r||p.z<b.lo.z-r||p.z>b.hi.z+r)continue
  let d=p.clone().sub(p.clone().clamp(b.lo,b.hi)),l=d.length()
  if(l>=r)continue
  if(l<.000001){
   let f=p.clone().sub(b.p),ds=b.s.clone().multiplyScalar(.5).sub(V(abs(f.x),abs(f.y),abs(f.z)))
   let ax=ds.y<ds.x&&ds.y<ds.z?'y':ds.x<ds.z?'x':'z';d[ax]=Math.sign(f[ax])||1;l=-ds[ax]
  }
  d.normalize();p.addScaledVector(d,r-l+.00001);normal=d
 }
 return normal
}
function sweep(p,dest,r){
 let n=clamp(Math.ceil(p.distanceTo(dest)/(.68*r)),1,36),step=dest.clone().sub(p).divideScalar(n),normal=null
 for(let i=0;i<n;i++){p.add(step);normal=resolve(p,r)||normal}
 return normal
}
function pollInput(frame){
 if(mode==='vr'){
  const ref=xr.getReferenceSpace(),pose=frame.getViewerPose(ref)
  if(!pose)return false
  let pos=V().copy(pose.transform.position)
  if(originY===null){originY=pos.y-1.12;rig.position.y=-originY}
  baseHeight=clamp(pos.y-originY,.36,2.1)
  head.copy(pos).add(rig.position);face.copy(pose.transform.orientation);look.copy(negZ).applyQuaternion(face)
  for(let h of hands){h.tracked=false;h.pad=null}
  for(let src of xr.getSession().inputSources){
   if(!src.gripSpace||!src.gamepad||!['left','right'].includes(src.handedness))continue
   let gp=frame.getPose(src.gripSpace,ref)
   if(!gp)continue
   let h=hands[src.handedness==='left'?0:1],b=src.gamepad.buttons
   h.pad=src.gamepad;h.tracked=true;h.rot.copy(gp.transform.orientation)
   h.grip=b[1]?.value||0;h.trigger=b[0]?.value||0
   let pointer=src.targetRaySpace?frame.getPose(src.targetRaySpace,ref):null
   h.forward.copy(negZ).applyQuaternion(pointer?Q().copy(pointer.transform.orientation):h.rot)
   h.up.copy(Y).applyQuaternion(h.rot)
   h.raw.copy(gp.transform.position).add(rig.position)
   let factor=menuOpen?1:long?1.73:monster?1.43:1.26
   h.raw.sub(head).multiplyScalar(factor).add(head)
  }
  let x=!!hands[0].pad?.buttons[4]?.pressed
  if(x&&!previousX)toggleMenu()
  previousX=x
 }else{
  face.setFromEuler(new T.Euler(pitch,yaw,0,'YXZ'));look.copy(negZ).applyQuaternion(face)
  head.copy(rig.position).add(V(0,baseHeight,0));cam.position.set(0,baseHeight,0);cam.quaternion.copy(face)
  for(let h of hands){
   h.tracked=true;h.grip=(h.i?mouseDown:keys.KeyE)?1:0
   h.trigger=desktopHit>clock&&h.i?1:h.grip;h.up.copy(Y).applyQuaternion(face);h.rot.copy(face);h.forward.copy(look)
   h.raw.copy(head).add(V(h.s*(h.held?.065:.259),-.268,-.53).applyQuaternion(face))
   if(h.held||h.grip)h.raw.copy(head).addScaledVector(look,mouseReach).add(V(.085*h.s,0,0).applyQuaternion(face))
   if(h.i&&desktopHit>clock)h.raw.copy(head).addScaledVector(look,1.1)
  }
 }
 return true
}
function aimBody(distance){
 ray.set(head,look);ray.far=distance
 let closest=distance,selected=null
 for(let o of dynamics){
  let box3=new T.Box3().setFromCenterAndSize(V(),o.s),inv=rbRot(o).invert()
  let r=new T.Ray(head.clone().sub(rbPos(o)).applyQuaternion(inv),look.clone().applyQuaternion(inv))
  let pt=r.intersectBox(box3,V())
  if(pt&&pt.distanceTo(r.origin)<closest){
   closest=pt.distanceTo(r.origin);selected={o,point:pt.applyQuaternion(rbRot(o)).add(rbPos(o))}
  }
 }
 for(let s of statics){
  let pt=ray.ray.intersectBox(new T.Box3(s.lo,s.hi),V())
  if(pt&&pt.distanceTo(head)<closest-.04)return null
 }
 return selected
}
function nearHand(h){
 let best=.126,res=null
 for(let o of dynamics){
  let inv=rbRot(o).invert(),u=h.p.clone().sub(rbPos(o)).applyQuaternion(inv)
  let p=u.clone().clamp(o.s.clone().multiplyScalar(-.5),o.s.clone().multiplyScalar(.5)),dist=p.distanceTo(u)
  if(dist<best){
   best=dist;res={o,point:p.applyQuaternion(rbRot(o)).add(rbPos(o))}
  }
 }
 return res
}
function release(h,toss=false){
 if(!h.held)return
 let o=h.held
 if(toss)o.rb.setLinvel(look.clone().multiplyScalar(strong||monster?13:8.9).add(V(0,1,0)),true)
 else if(h.swing.length()>1.22)o.rb.setLinvel(speedOf(o).lerp(h.swing,.54).clampLength(0,11),true)
 h.held=null
}
function grip(h,contact){
 let {o,point}=contact
 h.held=o;h.offset=point.clone().sub(rbPos(o)).applyQuaternion(rbRot(o).invert())
 h.rel=h.rot.clone().invert().multiply(rbRot(o));h.anchor=null;h.pad?.hapticActuators?.[0]?.pulse(.35,60);beep(209)
}
function handleHands(delta){
 let correction=V(),count=0,newVel=V()
 for(let h of hands){
  if(!h.tracked){h.grip=0;h.trigger=0;release(h);h.anchor=null;h.fresh=true;h.p.copy(head).add(V(.28*h.s,-.51,-.14).applyQuaternion(face));continue}
  if(h.fresh){h.p.copy(h.raw);h.prev.copy(h.raw);h.fresh=false}
  h.velocity.copy(h.raw).sub(h.prev).multiplyScalar(1/delta).clampLength(0,12)
  h.swing.lerp(h.velocity,.45)
  h.prev.copy(h.raw)
  
  let normal=sweep(h.p,h.raw,.078)
  if(!h.anchor)h.normal=normal
  if(h.grip<.32||menuOpen){release(h);h.unGrip=false}
  if(!h.held&&!menuOpen){
   let other=nearHand(h)
   if(other&&h.trigger>.62&&h.grip>.56&&h.velocity.length()>1.65){
    hit(other.o,other.point,h.velocity.clone().normalize(),h.velocity.length());h.pad?.hapticActuators?.[0]?.pulse(.55,88)
   }else if(h.grip>.55&&h.trigger<.55&&!h.unGrip){
    let contact=mode==='pc'?aimBody(long?3.8:2.1):other
    if(contact){grip(h,contact);if(mode==='pc')mouseReach=min(1.52,head.distanceTo(contact.point))}
   }else if(mode==='pc'&&h.grip>.55&&!h.unGrip&&desktopHit<clock){
    let contact=aimBody(long?3.8:2.1)
    if(contact){grip(h,contact);mouseReach=min(1.52,head.distanceTo(contact.point))}
   }
  }
  if(h.held){
   let contact=rbPos(h.held).add(h.offset.clone().applyQuaternion(rbRot(h.held)))
   let resistance=contact.clone().sub(h.raw)
   h.p.copy(contact)
   if(resistance.length()>1.65)release(h)
   else if(mode==='vr'&&resistance.length()>.065){
    let o=h.held,obstacle=false
    world.contactPairsWith(o.col,co=>{if(co.parent()===staticBody||co.parent()?.isFixed())obstacle=true})
    if(obstacle){correction.add(resistance.clampLength(0,.112));count++;newVel.addScaledVector(h.velocity,-.77)}
   }
   continue
  }
  if(mode!=='vr'||flight||menuOpen){h.anchor=null;continue}
  if(normal&&!h.anchor){
   h.anchor=h.p.clone();h.normal=normal;h.pad?.hapticActuators?.[0]?.pulse(.19,32)
  }
  if(h.anchor){
   let dif=h.anchor.clone().sub(h.raw),n=h.normal||Y
   if(dif.length()>.66||dif.dot(n)<-.042&&!h.grip||(!normal&&h.grip<.36&&dif.dot(n)<-.012)){h.anchor=null;continue}
   correction.add(dif.clampLength(0,.134));h.p.copy(h.anchor);count++
   newVel.addScaledVector(h.velocity,-1.16)
  }
 }
 if(count){
  correction.divideScalar(count)
  rig.position.add(correction);head.add(correction)
  vel.lerp(newVel.divideScalar(count).clampLength(0,6.6),.43)
  for(let h of hands)h.prev.add(correction)
 }
 return count
}
function playerStep(delta,frame){
 if(!pollInput(frame))return
 let held=handleHands(delta)
 if(mode==='pc'){
  let dir=V(+!!keys.KeyD- +!!keys.KeyA,0,+!!keys.KeyS- +!!keys.KeyW).normalize().applyAxisAngle(Y,yaw).multiplyScalar(keys.ShiftLeft?5:2.7)
  vel.x=dir.x;vel.z=dir.z
  if(flight)vel.y=3*(+!!keys.Space- +!!keys.ControlLeft)
  else if(keys.Space&&grounded)vel.y=4.7
 }else if(flight)vel.lerp(hands[1].pad?.buttons[4]?.pressed?hands[1].forward.clone().multiplyScalar(4.8):V(),.17)
 if(!flight&&!held)vel.y=max(-12,vel.y-(lowG?2.1:9.81)*delta)
 let deltaPos=held?V():vel.clone().multiplyScalar(delta)
 if(mode==='vr'&&!flight&&!held){vel.x*=exp(-delta*(grounded?8:.32));vel.z*=exp(-delta*(grounded?8:.32))}
 let now=head.clone().add(deltaPos),feet=now.y-baseHeight
 grounded=false
 for(let b of statics){
  if(now.x<b.lo.x-.15||now.x>b.hi.x+.15||now.z<b.lo.z-.15||now.z>b.hi.z+.15)continue
  if(feet<=b.hi.y&&head.y-baseHeight>=b.hi.y-.06&&vel.y<=0){
   now.y=b.hi.y+baseHeight;grounded=true;vel.y=0
  }
 }
 for(let y of [0,-.28,-min(.62,baseHeight*.67)]){
  let a=now.clone().add(V(0,y,0)),n=resolve(a,.167)
  if(n){now.copy(a).sub(V(0,y,0));if(n.y<-.5)vel.y=min(0,vel.y)}
 }
 if(now.y<baseHeight){now.y=baseHeight;grounded=true;vel.y=max(vel.y,0)}
 now.x=clamp(now.x,-9.77,9.77);now.z=clamp(now.z,-9.77,9.77);now.y=min(5.81,now.y)
 rig.position.add(now.clone().sub(head));head.copy(now);rig.updateMatrixWorld(true)
 animatePlayer();controls()
}
function physical(){
 for(let h of hands)if(h.held){
  let o=h.held,rot=rbRot(o),offset=h.offset.clone().applyQuaternion(rot)
  let gap=h.raw.clone().sub(rbPos(o)).sub(offset)
  let desired=gap.multiplyScalar(24).addScaledVector(h.swing,.48).clampLength(0,10)
  o.rb.setLinvel(speedOf(o).lerp(desired,.43),true)
  let diff=h.rot.clone().multiply(h.rel).multiply(rot.invert())
  o.rb.setAngvel(V(diff.x,diff.y,diff.z).multiplyScalar(Math.sign(diff.w)*19),true)
 }
 for(let d of dummies){
  if(freeze)continue
  let grabs=hands.filter(h=>h.held?.dummy===d)
  if(grabs.length===2&&grabs[0].held!==grabs[1].held){
   let a=grabs[0],b=grabs[1],span=a.raw.distanceTo(b.raw)-a.p.distanceTo(b.p)
   if(span>(strong||monster?.085:.19)){
    let ids=grabs.map(h=>h.held.type)
    let kind=ids.includes('head')?'head':ids.includes('L')&&ids.includes('R')?'split':'arm'+(ids.find(id=>id.length>1)?.includes('-')?-1:1)
    sever(d,d.links.find(l=>l.kind===kind))
   }
  }
  if(d.dead||grabs.length)continue
  for(let o of [d.parts.L,d.parts.R]){
   let p=rbPos(o),v=speedOf(o),q=rbRot(o)
   if(p.y<2.35&&v.length()<4.1){
    o.rb.applyImpulse(V(-v.x*4,clamp((1.01-p.y)*95-13*v.y+17,-30,62),-v.z*4).multiplyScalar(o.mass*dt),true)
    o.rb.setAngvel(V(-q.x,-q.y,-q.z).multiplyScalar(Math.sign(q.w)*8),true)
   }
  }
  for(let s of [-1,1]){
   let o=d.parts['h'+s],base=rbPos(d.parts.L).lerp(rbPos(d.parts.R),.5)
   if(!d.links.find(l=>l.kind==='arm'+s)?.broken){
    let diff=base.add(V(.43*s,-1,.23)).sub(rbPos(o))
    o.rb.applyImpulse(diff.multiplyScalar(10).addScaledVector(speedOf(o),-1.35).multiplyScalar(dt),true)
   }
  }
 }
 world.step()
 for(let o of dynamics){
  let p=rbPos(o),v=speedOf(o).length()
  if(o.dummy&&!o.dummy.dead&&o.oldSpeed>4.6&&o.oldSpeed-v>3.15&&clock-o.dummy.spawn>.5){
   let impact=false;world.contactPairsWith(o.col,b=>{if(b.parent()?.isFixed())impact=true})
   if(impact){o.dummy.dead=true;spray(p);beep(56,.2)}
  }
  o.oldSpeed=v;o.node.position.copy(p);o.node.quaternion.copy(rbRot(o))
  o.shadow.position.set(p.x,.012,p.z);o.shadow.visible=p.y<1.85
 }
 for(let i=drops.length-1;i>=0;i--){
  let a=drops[i];a.life-=dt;a.v.y-=9*dt
  if(a.m.position.y>.023)a.m.position.addScaledVector(a.v,dt)
  if(a.m.position.y<=.023){a.m.position.y=.018;a.m.scale.y=.002}
  if(a.life<0){scene.remove(a.m);drops.splice(i,1)}
 }
}

function desktop(){
 mode='pc';$('menu').hidden=true;$('hud').hidden=false
 sound();if(!paused){baseHeight=1.22;home()}paused=false
 canvas.requestPointerLock?.()?.catch(()=>note('Кликни по экрану для обзора'))
}
function leave(){
 if(mode==='title')return
 paused=mode==='pc';mode='title';$('hud').hidden=true;$('menu').hidden=false
 $('pc').textContent=paused?'ПРОДОЛЖИТЬ':'ИГРАТЬ НА ПК'
 for(let h of hands){release(h);h.anchor=null}
 mouseDown=false;keys={};wrist.visible=menuOpen=false
 for(let o of models)o.root.visible=false
}
async function enterVR(){
 try{
  sound()
  if(!navigator.xr)throw Error('Открой сайт в браузере Quest 3S по HTTPS и разреши VR.')
  const session=await navigator.xr.requestSession('immersive-vr',{requiredFeatures:['local-floor'],optionalFeatures:['bounded-floor','high-refresh-rate']})
  session.addEventListener('end',()=>{leave();cam.fov=72;resize()})
  await xr.setSession(session);xr.setFoveation(.62)
  if(session.supportedFrameRates?.includes(72))session.updateTargetFrameRate(72).catch(()=>{})
  originY=null;previousX=false;mode='vr';home();$('menu').hidden=$('hud').hidden=true
 }catch(e){$('feedback').textContent='VR не запущен. Открой HTTPS-ссылку в браузере Quest и разреши VR. '+e.message}
}
$('info').onclick=()=>$('help').hidden=false;$('close').onclick=()=>$('help').hidden=true
$('pc').onclick=desktop;$('vr').onclick=enterVR
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&mode==='pc')leave()})
onblur=()=>{keys={};mouseDown=false}
onkeydown=e=>{
 if(mode!=='pc'||e.repeat)return
 keys[e.code]=true
 if(e.code==='KeyX')toggleMenu()
 if(e.code==='Escape'){document.exitPointerLock();leave()}
 if(e.code==='KeyR')home()
 if(e.code==='KeyF')action('flight')
}
onkeyup=e=>keys[e.code]=false
onmousemove=e=>{
 if(mode==='pc'&&(document.pointerLockElement===canvas||e.buttons&4)){
  yaw-=e.movementX*.0025;pitch=clamp(pitch-e.movementY*.0025,-1.51,1.49)
 }
}
canvas.onwheel=e=>mouseReach=clamp(mouseReach-e.deltaY*.001,.31,long?2.9:1.62)
canvas.oncontextmenu=e=>e.preventDefault()
canvas.onmousedown=e=>{
 if(mode!=='pc')return
 if(!document.pointerLockElement){canvas.requestPointerLock?.()?.catch(()=>{});return}
 if(e.button===2)mouseDown=true
 if(e.button===0){
  if(controls(true)||menuOpen)return
  if(hands[1].held){release(hands[1],true);hands[1].unGrip=true;return}
  let pick=aimBody(long?3.6:1.88)
  desktopHit=clock+.135;if(pick)hit(pick.o,pick.point,look,5.2)
 }
}
onmouseup=e=>{if(e.button===2)mouseDown=false}
const tapeLayer=obj(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
 uniforms:{time:{value:0},weight:{value:.08}},transparent:true,depthTest:false,depthWrite:false,
 vertexShader:'varying vec2 t;void main(){t=uv;gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:`varying vec2 t;uniform float time,weight;
 void main(){
 float n=fract(sin(dot(floor(gl_FragCoord.xy*.62)+floor(time*19.),vec2(12.9898,78.233)))*43758.5453);
 float band=1.-smoothstep(0.,.014,abs(fract(time*.088)-t.y));
 float line=.5+.5*cos(gl_FragCoord.y*2.09);
 gl_FragColor=vec4(vec3(n*.89+.03,n,.84*n),weight*(.35+.48*line+.55*band));
 }`}),V(),V(1,1,1),scene)
tapeLayer.frustumCulled=false;tapeLayer.renderOrder=5000
let bootApe,booth,stepTime=0,prev=0,frames=0,check=0
function title(){
 rig.position.set(0,0,0);rig.updateMatrixWorld()
 cam.position.set(-1.68+.13*sin(clock*.32),1.37+.055*cos(clock*.33),-.48)
 cam.lookAt(-2.02,1.76,-4.84);cam.fov=53;cam.updateProjectionMatrix()
 $('counter').textContent=[Math.floor(clock/3600),Math.floor(clock/60)%60,Math.floor(clock)%60,Math.floor(clock*25)%25].map(x=>String(x).padStart(2,'0')).join(':')
}
function frame(ms,xrf){
 let delta=clamp((ms-prev)*.001,.001,.04);prev=ms;clock+=delta
 tapeLayer.visible=vhs;tapeLayer.material.uniforms.time.value=clock;tapeLayer.material.uniforms.weight.value=mode==='vr'?.029:mode==='title'?.094:.052
 ambient.intensity=emergency?.43:1.04;redLamp.intensity=emergency?17+11*sin(clock*3.2):0
 keylight.intensity=emergency?.35:1.04
 booth.rotation.y=-PI/2+.18*sin(clock*.67);booth.position.y=.018+.027*sin(clock*2)
 bootApe.visible=mode==='title';booth.visible=mode!=='title'
 if(mode==='title')title()
 else{
  if(mode==='pc'&&cam.fov!==72){cam.fov=72;cam.updateProjectionMatrix()}
  if(mode!=='vr'||xrf)playerStep(delta,xrf)
  stepTime+=delta*(slow?.36:1)
  while(stepTime>=dt){physical();stepTime-=dt}
  $('form').textContent=monster?'GRINNER':'SAMG'
  $('hint').textContent=menuOpen?'Наведи точку и нажми ЛКМ  ·  X закрыть':'X  Меню     /     ПКМ  Захват     /     ЛКМ  Удар     /     R  Старт'
  if(clock>msgTTL)$('status').textContent=''
 }
 frames++;frameNo++
 if(clock-check>.56){
  fps=Math.round(frames/(clock-check));frames=0;check=clock
  $('fps').textContent=fps+' FPS';refresh()
  if(menuOpen){meterLabel.material.map.dispose();meterLabel.material.map=label(fps+' FPS  /  '+dummies.length,null,'#ffaf7e',6)}
 }
 renderer.render(scene,cam)
}
async function init(){
 await R.init();world=new R.World(V(0,-9.81,0));world.timestep=dt;world.numSolverIterations=7
 staticBody=world.createRigidBody(R.RigidBodyDesc.fixed())
 let [ape,grinner,a,m]=await Promise.all([model('ape'),model('grinner'),playerModel(false),playerModel(true)])
 models=[a,m];parts=makeParts(ape)
 bootApe=ape;booth=grinner;scene.add(ape,grinner)
 grinner.position.set(0,.025,-6.88);grinner.rotation.y=-PI/2;grinner.scale.setScalar(1.54)
 let b=boneMap(ape)
 for(let s of ['l','r']){
  let arm=b['upperarm'+s],el=b['lowerarm'+s],hand=b['hand'+s]
  orient(arm,wp(el).sub(wp(arm)),V(s==='l'?.46:-.46,-1,.15));orient(el,wp(hand).sub(wp(el)),V(s==='l'?.24:-.24,-1,.59))
 }
 ape.scale.setScalar(1.78);ape.position.set(-.91,.99,-2.81);ape.rotation.y=-.47
 buildRoom();buildMenu();home();resetLab()
 for(let i=0;i<60;i++)physical()
 $('feedback').textContent='Контроллеры Touch  /  X — меню  /  ? — управление'
 $('pc').disabled=$('vr').disabled=false
 if(location.hash==='#test')window.lab={world,dynamics,dummies,action,hands,rig,cam,scene,parts,controls,playerStep,physical,hit,grip,release,buttons,wrist,get state(){return {mode,fps,frameNo,flight,monster,menuOpen,head,vel}}}
 renderer.setAnimationLoop(frame)
}
init().catch(e=>{console.error(e);$('feedback').textContent='Ошибка запуска · '+e.message})
